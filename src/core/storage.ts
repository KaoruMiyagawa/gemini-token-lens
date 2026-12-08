import { z } from 'zod/mini';
import type { CapturedQuota } from '../adapters/SiteAdapter';
import type { ConversationMetrics, RollingBurnWindow, TurnTokenUsage, WidgetSnapshot } from '../contracts/usage';

export interface UsageEvent {
  conversationId: string;
  contextLimit: number | null;
  turn: TurnTokenUsage;
}

export type BackupMergeResult = { added: number; upgraded: number; skipped: number };

type StorageArea = {
  get(keys?: string | string[] | null): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
};

type AppendOptions = {
  now?: number;
  activeConversations?: () => ReadonlySet<string> | Promise<ReadonlySet<string>>;
};

const logPrefix = 'gemini-token-lens:v1:turn:';
const feeKey = 'gemini-token-lens:v1:subscriptionMonthlyUsd';
const allTimeKey = 'gemini-token-lens:v1:allTime';
const quotaPrefix = 'gemini-token-lens:v1:quota:';
const backupFormat = 'gemini-token-lens:backup:v1';
const maxTimestamp = 8_640_000_000_000_000;
const hourMs = 3_600_000;
const resetToleranceMs = 60_000;
const quotaWindows = ['window5h', 'weekly'] as const;

const count = z.int().check(z.nonnegative());
const cost = z.number().check(z.nonnegative());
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
    costUsd: cost,
    estimated: z.optional(z.boolean()),
  }),
});

const contributionSchema = z.strictObject({
  tokens: count,
  costUsd: cost,
  timestamp: count,
  estimated: z.boolean(),
});
const allTimeSchema = z.strictObject({
  allTimeTokens: count,
  allTimeCostUsd: cost,
  trackingSince: z.nullable(count),
});
type TurnContribution = z.infer<typeof contributionSchema>;
type StoredTurn = UsageEvent | TurnContribution;
type AllTimeUsage = z.infer<typeof allTimeSchema>;

const backupEntrySchema = z.strictObject({
  key: z.string().check(z.refine(key =>
    key.startsWith(logPrefix) && /^[\w-]{1,128}:[\w-]{1,128}$/.test(key.slice(logPrefix.length)))),
  record: z.union([eventSchema, contributionSchema]),
}).check(
  z.refine(({ key, record }) => !('turn' in record) || key === turnStorageKey(record),
    { error: 'Storage key does not match the turn identity' }),
  z.refine(({ record }) => {
    const { tokens, timestamp } = contributionOf(record);
    return Number.isSafeInteger(tokens) && timestamp <= maxTimestamp;
  }, { error: 'Turn exceeds supported token count or timestamp bounds' }),
);
const backupSchema = z.strictObject({
  schema: z.literal(backupFormat),
  entries: z.array(backupEntrySchema),
  trackingSince: z.optional(z.nullable(count.check(z.lte(maxTimestamp)))),
}).check(z.refine(({ entries, trackingSince }) => {
  if (trackingSince === undefined) return true;
  if (entries.length === 0) return trackingSince === null;
  return trackingSince !== null && entries.every(({ record }) => trackingSince <= contributionOf(record).timestamp);
}, { error: 'Tracking start disagrees with the turn timestamps', path: ['trackingSince'] }));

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

function turnStorageKey(event: UsageEvent): string {
  return `${logPrefix}${event.conversationId}:${event.turn.turnId}`;
}

function readStoredTurns(items: Record<string, unknown>): Map<string, StoredTurn> {
  const turns = new Map<string, StoredTurn>();
  for (const [key, value] of Object.entries(items)) {
    if (!key.startsWith(logPrefix)) continue;
    const isDetail = typeof value === 'object' && value !== null && 'turn' in value;
    const parsed = (isDetail ? eventSchema : contributionSchema).safeParse(value);
    if (!parsed.success) {
      throw new Error(`Stored turn has an invalid ${parsed.error.issues[0]?.path.join('.') || 'event record'}`);
    }
    turns.set(key, parsed.data);
  }
  return turns;
}

function contributionOf(record: StoredTurn): TurnContribution {
  if (!('turn' in record)) return record;
  const { inputTokens, thinkingTokens, outputTokens, costUsd, timestamp, estimated } = record.turn;
  return { tokens: inputTokens + thinkingTokens + outputTokens, costUsd, timestamp, estimated: estimated === true };
}

function contributionDifference(next: TurnContribution, previous?: TurnContribution) {
  return {
    tokens: next.tokens - (previous?.tokens ?? 0),
    costUsd: next.costUsd - (previous?.costUsd ?? 0),
  };
}

function addContribution(totals: AllTimeUsage, next: TurnContribution, previous?: TurnContribution): AllTimeUsage {
  const difference = contributionDifference(next, previous);
  return {
    allTimeTokens: totals.allTimeTokens + difference.tokens,
    allTimeCostUsd: Math.max(0, totals.allTimeCostUsd + difference.costUsd),
    trackingSince: Math.min(totals.trackingSince ?? next.timestamp, next.timestamp),
  };
}

function backfillAllTime(turns: Iterable<StoredTurn>): AllTimeUsage {
  let totals: AllTimeUsage = { allTimeTokens: 0, allTimeCostUsd: 0, trackingSince: null };
  for (const turn of turns) totals = addContribution(totals, contributionOf(turn));
  return totals;
}

function readAllTime(items: Record<string, unknown>): AllTimeUsage | undefined {
  if (!Object.hasOwn(items, allTimeKey)) return undefined;
  const parsed = allTimeSchema.safeParse(items[allTimeKey]);
  if (!parsed.success) throw new Error('Stored Gemini all-time usage has an invalid total record');
  return parsed.data;
}

function validateBackup(value: unknown): z.infer<typeof backupSchema> {
  const result = backupSchema.safeParse(value);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const path = issue?.path.join('.');
  throw new Error(`Invalid Gemini usage backup${path ? ` at ${path}` : ''}: ${issue?.message ?? 'invalid format'}`);
}

export function validateSubscriptionFee(value: unknown): number | null {
  const result = feeSchema.safeParse(value);
  if (!result.success) throw new Error('Subscription monthly fee must be a finite, nonnegative dollar amount or null');
  return result.data;
}

export function isUsageStorageKey(key: string): boolean {
  return key === feeKey || key === allTimeKey || key.startsWith(logPrefix);
}

export function createUsageLog(area: StorageArea, requestAllTimeInitialization?: () => Promise<void>) {
  // The worker serializes edits to usage events, their totals, and quota windows.
  let writeTail: Promise<void> = Promise.resolve();

  function enqueue<Result>(write: () => Promise<Result>): Promise<Result> {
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

  function initializeAllTime(): Promise<void> {
    return enqueue(async () => {
      const items = await area.get(null);
      if (!readAllTime(items)) {
        await area.set({ [allTimeKey]: backfillAllTime(readStoredTurns(items).values()) });
      }
    });
  }

  return {
    async read() {
      let items = await area.get(null);
      let allTime = readAllTime(items);
      if (!allTime) {
        await (requestAllTimeInitialization ?? initializeAllTime)();
        items = await area.get(null);
        allTime = readAllTime(items);
      }
      if (!allTime) throw new Error('Gemini all-time usage initialization did not persist');
      const events: UsageEvent[] = [];
      for (const record of readStoredTurns(items).values()) {
        if ('turn' in record) events.push(record);
      }
      return { events, subscriptionMonthlyUsd: validateSubscriptionFee(items[feeKey] ?? null), ...allTime };
    },
    exportBackup(): Promise<string> {
      return enqueue(async () => {
        const items = await area.get(null);
        const turns = readStoredTurns(items);
        const { trackingSince } = readAllTime(items) ?? backfillAllTime(turns.values());
        const entries = Array.from(turns, ([key, record]) => ({ key, record }));
        return JSON.stringify(validateBackup({ schema: backupFormat, entries, trackingSince }));
      });
    },
    async importBackup(rawJson: string): Promise<BackupMergeResult> {
      let value: unknown;
      try {
        value = JSON.parse(rawJson);
      } catch (cause) {
        throw new Error('Invalid JSON in the Gemini usage backup', { cause });
      }
      const backup = validateBackup(value);
      const entries = new Map<string, StoredTurn>();
      for (const { key, record } of backup.entries) {
        const previous = entries.get(key);
        if (!previous) entries.set(key, record);
        else if (contributionOf(previous).estimated && !contributionOf(record).estimated) {
          entries.set(key, 'turn' in record ? officialReplacement(record) : record);
        }
      }

      return enqueue(async () => {
        const items = await area.get(null);
        const storedTurns = readStoredTurns(items);
        const current = readAllTime(items) ?? backfillAllTime(storedTurns.values());
        let trackingSince = current.trackingSince;
        let tokensDelta = 0n;
        let costUsdDelta = 0;
        const changes: Record<string, StoredTurn> = {};
        const result = { added: 0, upgraded: 0, skipped: backup.entries.length - entries.size };
        for (const [key, record] of entries) {
          const stored = storedTurns.get(key);
          const previous = stored && contributionOf(stored);
          const contribution = contributionOf(record);
          if (previous && (!previous.estimated || contribution.estimated)) {
            result.skipped++;
            continue;
          }
          if (previous && !Number.isSafeInteger(previous.tokens)) {
            throw new Error('Gemini usage backup cannot correct an invalid stored token count');
          }

          if (stored) {
            result.upgraded++;
            // Corrections to a compacted turn must leave it out of live aggregates.
            changes[key] = 'turn' in stored && 'turn' in record ? officialReplacement(record) : contribution;
          } else {
            result.added++;
            changes[key] = record;
          }
          const difference = contributionDifference(contribution, previous);
          tokensDelta += BigInt(difference.tokens);
          costUsdDelta += difference.costUsd;
          trackingSince = Math.min(trackingSince ?? contribution.timestamp, contribution.timestamp);
        }

        if (result.added || result.upgraded) {
          // A later official correction can move the timestamp of the earliest retained turn.
          if (backup.trackingSince != null) {
            trackingSince = Math.min(trackingSince ?? backup.trackingSince, backup.trackingSince);
          }
          const costUsd = current.allTimeCostUsd + costUsdDelta;
          // Previously rounded additions and corrections can leave a tiny negative residue.
          const roundingTolerance = Number.EPSILON * (storedTurns.size + entries.size) *
            Math.max(current.allTimeCostUsd, Math.abs(costUsdDelta));
          if (!Number.isSafeInteger(current.allTimeTokens) || !Number.isFinite(costUsd) || costUsd < -roundingTolerance) {
            throw new Error('Gemini usage backup would produce invalid all-time totals');
          }
          const totals: AllTimeUsage = {
            allTimeTokens: Number(BigInt(current.allTimeTokens) + tokensDelta),
            allTimeCostUsd: Math.max(0, costUsd),
            trackingSince,
          };
          if (!allTimeSchema.safeParse(totals).success) {
            throw new Error('Gemini usage backup would produce invalid all-time totals');
          }
          await area.set({ ...changes, [allTimeKey]: totals });
        }
        return result;
      });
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
      if (events.length === 0) return initializeAllTime();
      const entries = new Map<string, UsageEvent>();
      for (const event of events) {
        const key = turnStorageKey(event);
        const previous = entries.get(key);
        if (!previous) entries.set(key, event);
        else if (previous.turn.estimated && !event.turn.estimated) entries.set(key, officialReplacement(event));
      }
      return enqueue(async () => {
        const now = options.now ?? Date.now();
        const cutoff = Math.min(localMonthStart(now), now - 168 * hourMs);
        const existing = await area.get(null);
        const storedTurns = readStoredTurns(existing);
        const storedTotals = readAllTime(existing);
        let totals = storedTotals ?? backfillAllTime(storedTurns.values());
        let initializing = storedTotals === undefined;
        const expiredEntries: [key: string, event: UsageEvent][] = [];
        for (const [key, record] of storedTurns) {
          if ('turn' in record && record.turn.timestamp < cutoff) expiredEntries.push([key, record]);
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
          const archived = Object.fromEntries(expiredEntries
            .filter(([, event]) => !active?.has(event.conversationId))
            .map(([key, event]) => [key, contributionOf(event)]));
          if (Object.keys(archived).length) {
            try {
              // Compact old records in place before appending. The key still guards against retries.
              await area.set(initializing ? { ...archived, [allTimeKey]: totals } : archived);
              initializing = false;
            } catch (cause) {
              cleanupError = new Error('Unable to compact expired Gemini turns', { cause });
            }
          }
        }

        const changes: Record<string, StoredTurn> = {};
        for (const [key, event] of entries) {
          const stored = storedTurns.get(key);
          const previous = stored && contributionOf(stored);
          if (previous && (!previous.estimated || event.turn.estimated)) continue;
          const keepDetail = !!cleanupError || event.turn.timestamp >= cutoff || active?.has(event.conversationId) === true;
          if (!stored && !keepDetail) continue;
          const next = stored ? officialReplacement(event) : event;
          const contribution = contributionOf(next);
          changes[key] = keepDetail && (!stored || 'turn' in stored) ? next : contribution;
          totals = addContribution(totals, contribution, previous);
        }
        if (initializing || Object.keys(changes).length) {
          await area.set({ ...changes, [allTimeKey]: totals });
        }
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
