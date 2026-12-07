import { z } from 'zod/mini';
import type { CapturedQuota } from '../adapters/SiteAdapter';
import type { ConversationMetrics, RollingBurnWindow, TurnTokenUsage, WidgetSnapshot } from '../contracts/usage';

export interface UsageEvent {
  conversationId: string;
  contextLimit: number | null;
  turn: TurnTokenUsage;
}

type StorageArea = {
  get(keys?: string | string[] | null): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys: string | string[]): Promise<void>;
};

type AppendOptions = {
  now?: number;
  activeConversations?: () => ReadonlySet<string> | Promise<ReadonlySet<string>>;
};

const logPrefix = 'gemini-token-lens:v1:turn:';
const feeKey = 'gemini-token-lens:v1:subscriptionMonthlyUsd';
const quotaPrefix = 'gemini-token-lens:v1:quota:';
const hourMs = 3_600_000;
const resetToleranceMs = 60_000;
const quotaWindows = ['window5h', 'weekly'] as const;

const count = z.int().check(z.nonnegative());
const eventSchema = z.strictObject({
  conversationId: z.string(),
  contextLimit: z.nullable(z.int().check(z.positive())),
  turn: z.strictObject({
    turnId: z.string(),
    timestamp: count,
    model: z.string(),
    inputTokens: count,
    thinkingTokens: count,
    outputTokens: count,
    costUsd: z.number().check(z.nonnegative()),
    estimated: z.optional(z.boolean()),
  }),
});

const feeSchema = z.nullable(z.number().check(z.nonnegative()));
const quotaWindowFields = {
  percentUsed: z.number().check(z.gte(0), z.lte(100)),
  resetAt: count.check(z.positive(), z.lte(8_640_000_000_000_000)),
};
const quotaWindow = z.strictObject(quotaWindowFields);
export const quotaSchema = z.strictObject({
  window5h: z.optional(quotaWindow),
  weekly: z.optional(quotaWindow),
}).check(z.refine(value => value.window5h !== undefined || value.weekly !== undefined));

const observedAtSchema = count.check(z.lte(8_640_000_000_000_000));
const cachedWindow = z.strictObject({ ...quotaWindowFields, observedAt: observedAtSchema });
const quotaDelta = z.strictObject({
  weeklyDeltaPct: z.number().check(z.gt(0), z.lte(100)),
  window5hDeltaPct: z.optional(quotaWindowFields.percentUsed),
  observedAt: observedAtSchema,
});
const cachedQuota = z.strictObject({
  window5h: z.optional(cachedWindow),
  weekly: z.optional(cachedWindow),
  lastTurnDelta: z.optional(z.nullable(quotaDelta)),
});
export type QuotaCacheEntry = z.infer<typeof cachedQuota>;
type CachedWindow = z.infer<typeof cachedWindow>;
type PublicQuota = NonNullable<WidgetSnapshot['quota']>;

export function quotaStorageKey(account: string): string {
  if (!/^\d{1,10}$/.test(account)) throw new Error('Invalid Gemini quota account slot');
  return `${quotaPrefix}${account}`;
}

export function currentQuota(entry: QuotaCacheEntry | undefined, now: number): PublicQuota | null {
  const quota: PublicQuota = {};
  for (const key of quotaWindows) {
    const window = entry?.[key];
    if (!window || window.resetAt <= now) continue;
    quota[key] = { percentUsed: window.percentUsed, resetAt: window.resetAt };
    quota.observedAt = Math.max(quota.observedAt ?? 0, window.observedAt);
  }
  if (quota.weekly && entry?.lastTurnDelta !== undefined) {
    const delta = entry.lastTurnDelta;
    quota.lastTurnDelta = delta && (quota.window5h ? delta : weeklyOnlyDelta(delta));
  }
  return quota.observedAt === undefined ? null : quota;
}

function weeklyOnlyDelta(delta: z.infer<typeof quotaDelta>): z.infer<typeof quotaDelta> {
  return { weeklyDeltaPct: delta.weeklyDeltaPct, observedAt: delta.observedAt };
}

function isSameQuotaCycle(previous: CachedWindow, next: CachedWindow, now: number): boolean {
  return previous.resetAt > now && Math.abs(next.resetAt - previous.resetAt) <= resetToleranceMs;
}

function quotaIncrease(previous: CachedWindow, next: CachedWindow): number {
  return Number((next.percentUsed - previous.percentUsed).toFixed(4));
}

function updateQuotaDelta(previous: QuotaCacheEntry, next: QuotaCacheEntry, observedAt: number, now: number) {
  const oldWeekly = previous.weekly;
  const weekly = next.weekly;
  const old5h = previous.window5h;
  const window5h = next.window5h;
  const updated5h = window5h && window5h !== old5h;

  if (oldWeekly && weekly && weekly !== oldWeekly) {
    if (!isSameQuotaCycle(oldWeekly, weekly, now) || weekly.percentUsed < oldWeekly.percentUsed) {
      if (next.lastTurnDelta) next.lastTurnDelta = null;
      return;
    }
    const weeklyDeltaPct = quotaIncrease(oldWeekly, weekly);
    if (weeklyDeltaPct > 0) {
      next.lastTurnDelta = { weeklyDeltaPct, observedAt };
      if (updated5h && old5h && isSameQuotaCycle(old5h, window5h, now) && window5h.percentUsed >= old5h.percentUsed) {
        next.lastTurnDelta.window5hDeltaPct = quotaIncrease(old5h, window5h);
      }
      return;
    }
  }

  if (next.lastTurnDelta?.window5hDeltaPct !== undefined && updated5h && old5h &&
      (!isSameQuotaCycle(old5h, window5h, now) || window5h.percentUsed < old5h.percentUsed)) {
    next.lastTurnDelta = weeklyOnlyDelta(next.lastTurnDelta);
  }
}

function localMonthStart(now: number): number {
  const date = new Date(now);
  return new Date(date.getFullYear(), date.getMonth(), 1).getTime();
}

function officialReplacement(event: UsageEvent): UsageEvent {
  return { ...event, turn: { ...event.turn, estimated: false } };
}

export function validateSubscriptionFee(value: unknown): number | null {
  const result = feeSchema.safeParse(value);
  if (!result.success) throw new Error('Subscription monthly fee must be a finite, nonnegative dollar amount or null');
  return result.data;
}

export function isUsageStorageKey(key: string): boolean {
  return key === feeKey || key.startsWith(logPrefix);
}

export function createUsageLog(area: StorageArea) {
  // The worker owns read-before-write operations for usage events and quota windows.
  let writeTail: Promise<void> = Promise.resolve();

  function enqueue(write: () => Promise<void>): Promise<void> {
    const pending = writeTail.then(write);
    // The caller receives the original error. Later writes still get a turn.
    writeTail = pending.then(() => undefined, () => undefined);
    return pending;
  }

  async function readQuota(account: string): Promise<QuotaCacheEntry> {
    const key = quotaStorageKey(account);
    const value = (await area.get(key))[key];
    if (value === undefined) return {};
    const parsed = cachedQuota.safeParse(value);
    if (!parsed.success) throw new Error('Stored Gemini quota has an invalid window record');
    return parsed.data;
  }

  return {
    async read() {
      const items = await area.get(null);
      const events: UsageEvent[] = [];
      for (const [key, value] of Object.entries(items)) {
        if (!key.startsWith(logPrefix)) continue;
        const parsed = eventSchema.safeParse(value);
        if (!parsed.success) throw new Error(`Stored turn has an invalid ${parsed.error.issues[0]?.path.join('.') || 'event record'}`);
        events.push(parsed.data);
      }
      return { events, subscriptionMonthlyUsd: validateSubscriptionFee(items[feeKey] ?? null) };
    },
    readQuota,
    saveQuota(account: string, observedAt: number, quota: CapturedQuota, now?: number): Promise<void> {
      if (quota === null) return Promise.resolve();
      return enqueue(async () => {
        const cutoff = now ?? Date.now();
        if (!observedAtSchema.safeParse(observedAt).success || observedAt > cutoff + resetToleranceMs) {
          throw new Error('Invalid Gemini quota observation time');
        }
        const key = quotaStorageKey(account);
        const previous = await readQuota(account);
        const next: QuotaCacheEntry = { ...previous };
        let changed = false;
        const effectiveNow = Math.max(cutoff, observedAt);
        for (const window of quotaWindows) {
          const reading = quota[window];
          const stored = previous[window];
          if (!reading || reading.resetAt <= effectiveNow) continue;
          if (stored && observedAt <= stored.observedAt) continue;
          const parsed = cachedWindow.safeParse({ ...reading, observedAt });
          if (!parsed.success) throw new Error(`Invalid Gemini quota record for ${window}`);
          next[window] = parsed.data;
          changed = true;
        }
        if (changed) {
          updateQuotaDelta(previous, next, observedAt, effectiveNow);
          await area.set({ [key]: next });
        }
      });
    },
    append(events: readonly UsageEvent[], options: AppendOptions = {}): Promise<void> {
      const entries = new Map<string, UsageEvent>();
      for (const event of events) {
        const key = `${logPrefix}${event.conversationId}:${event.turn.turnId}`;
        const previous = entries.get(key);
        if (!previous) entries.set(key, event);
        else if (previous.turn.estimated && !event.turn.estimated) entries.set(key, officialReplacement(event));
      }
      return enqueue(async () => {
        if (entries.size === 0) return;
        const now = options.now ?? Date.now();
        const cutoff = Math.min(localMonthStart(now), now - 168 * hourMs);
        const existing = await area.get(null);
        const expiredEntries: [key: string, conversationId: string][] = [];
        const estimatedKeys = new Set<string>();
        for (const [key, value] of Object.entries(existing)) {
          if (!key.startsWith(logPrefix)) continue;
          const parsed = eventSchema.safeParse(value);
          if (!parsed.success) continue;
          if (parsed.data.turn.estimated) estimatedKeys.add(key);
          if (parsed.data.turn.timestamp < cutoff) expiredEntries.push([key, parsed.data.conversationId]);
        }

        let active: ReadonlySet<string> | undefined;
        let cleanupError: Error | undefined;
        if (options.activeConversations && (expiredEntries.length || [...entries.values()].some(event => event.turn.timestamp < cutoff))) {
          try {
            active = await options.activeConversations();
          } catch (cause) {
            cleanupError = new Error('Unable to identify active Gemini conversations for cleanup', { cause });
          }
        }
        if (!cleanupError) {
          const expiredKeys = expiredEntries.filter(([, conversationId]) => !active?.has(conversationId)).map(([key]) => key);
          if (expiredKeys.length) {
            try {
              // Out-of-window events can be removed even when the subsequent write reaches the storage limit.
              await area.remove(expiredKeys);
            } catch (cause) {
              cleanupError = new Error('Unable to remove expired Gemini turns', { cause });
            }
          }
        }

        const newEvents: Record<string, UsageEvent> = {};
        for (const [key, event] of entries) {
          if (!cleanupError && event.turn.timestamp < cutoff && !active?.has(event.conversationId)) continue;
          if (!Object.hasOwn(existing, key)) newEvents[key] = event;
          else if (estimatedKeys.has(key) && !event.turn.estimated) newEvents[key] = officialReplacement(event);
        }
        if (Object.keys(newEvents).length > 0) await area.set(newEvents);
        if (cleanupError) throw cleanupError;
      });
    },
    async setSubscriptionMonthlyUsd(value: number | null) {
      await area.set({ [feeKey]: validateSubscriptionFee(value) });
    },
  };
}

export function aggregateRollingWindow(events: readonly UsageEvent[], windowHours: 5 | 168, now: number): RollingBurnWindow {
  const bucketHours = windowHours === 5 ? 1 : 24;
  const width = bucketHours * hourMs;
  const start = now - windowHours * hourMs;
  const buckets = Array.from({ length: windowHours / bucketHours }, (_, index) => ({
    startTimestamp: start + index * width,
    endTimestamp: start + (index + 1) * width,
    totalTokens: 0,
    totalCostUsd: 0,
  }));

  let totalTokens = 0;
  let totalCostUsd = 0;
  let estimated = false;
  for (const { turn } of events) {
    if (turn.timestamp < start || turn.timestamp > now) continue;
    const index = Math.min(Math.floor((turn.timestamp - start) / width), buckets.length - 1);
    const bucket = buckets[index]!;
    const tokens = turn.inputTokens + turn.thinkingTokens + turn.outputTokens;
    bucket.totalTokens += tokens;
    bucket.totalCostUsd += turn.costUsd;
    totalTokens += tokens;
    totalCostUsd += turn.costUsd;
    estimated ||= turn.estimated === true;
  }
  return { windowHours, totalTokens, totalCostUsd, buckets, ...(estimated && { estimated }) };
}

function sumMonthToDate(
  events: readonly UsageEvent[],
  now: number,
  valueForTurn: (turn: TurnTokenUsage) => number,
): number {
  const start = localMonthStart(now);
  return events.reduce((total, { turn }) => {
    return turn.timestamp >= start && turn.timestamp <= now ? total + valueForTurn(turn) : total;
  }, 0);
}

export function aggregateMonthToDate(events: readonly UsageEvent[], now: number): number {
  return sumMonthToDate(events, now, turn => turn.costUsd);
}

export function aggregateMonthToDateTokens(events: readonly UsageEvent[], now: number): number {
  return sumMonthToDate(events, now, turn => turn.inputTokens + turn.thinkingTokens + turn.outputTokens);
}

export function aggregateConversation(events: readonly UsageEvent[], conversationId: string | null): ConversationMetrics | null {
  if (conversationId === null) return null;
  let latest: UsageEvent | undefined;
  let totalInputTokens = 0;
  let totalThinkingTokens = 0;
  let totalOutputTokens = 0;
  let totalCostUsd = 0;
  let estimated = false;
  for (const event of events) {
    if (event.conversationId !== conversationId) continue;
    const { turn } = event;
    if (!latest || turn.timestamp > latest.turn.timestamp ||
        (turn.timestamp === latest.turn.timestamp && turn.turnId > latest.turn.turnId)) latest = event;
    totalInputTokens += turn.inputTokens;
    totalThinkingTokens += turn.thinkingTokens;
    totalOutputTokens += turn.outputTokens;
    totalCostUsd += turn.costUsd;
    estimated ||= turn.estimated === true;
  }
  if (!latest) return null;
  return {
    conversationId, contextLimit: latest.contextLimit, lastTurn: latest.turn,
    totalInputTokens, totalThinkingTokens, totalOutputTokens, totalCostUsd, ...(estimated && { estimated }),
  };
}
