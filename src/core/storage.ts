import { z } from 'zod/mini';
import type { ConversationMetrics, RollingBurnWindow, TurnTokenUsage } from '../contracts/usage';

export interface UsageEvent {
  conversationId: string;
  contextLimit: number | null;
  turn: TurnTokenUsage;
}

type StorageArea = {
  get(keys?: string | string[] | null): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
};

const logPrefix = 'gemini-token-lens:v1:turn:';
const feeKey = 'gemini-token-lens:v1:subscriptionMonthlyUsd';
const hourMs = 3_600_000;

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
  }),
});

const feeSchema = z.nullable(z.number().check(z.nonnegative()));

export function validateSubscriptionFee(value: unknown): number | null {
  const result = feeSchema.safeParse(value);
  if (!result.success) throw new Error('Subscription monthly fee must be a finite, nonnegative dollar amount or null');
  return result.data;
}

export function isUsageStorageKey(key: string): boolean {
  return key === feeKey || key.startsWith(logPrefix);
}

export function createUsageLog(area: StorageArea) {
  // Only the MV3 worker calls append. Serialize its read-before-write deduplication across tabs.
  let writeTail: Promise<void> = Promise.resolve();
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
    append(events: readonly UsageEvent[]): Promise<void> {
      const entries = new Map<string, UsageEvent>();
      for (const event of events) {
        const key = `${logPrefix}${event.conversationId}:${event.turn.turnId}`;
        if (!entries.has(key)) entries.set(key, event);
      }
      const write = writeTail.then(async () => {
        if (entries.size === 0) return;
        const existing = await area.get([...entries.keys()]);
        const newEvents = Object.fromEntries([...entries].filter(([key]) => existing[key] === undefined));
        if (Object.keys(newEvents).length > 0) await area.set(newEvents);
      });
      // Report the failure via the returned original write and release the queue for later turns.
      writeTail = write.then(() => undefined, () => undefined);
      return write;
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
  for (const { turn } of events) {
    if (turn.timestamp < start || turn.timestamp > now) continue;
    const index = Math.min(Math.floor((turn.timestamp - start) / width), buckets.length - 1);
    const bucket = buckets[index]!;
    const tokens = turn.inputTokens + turn.thinkingTokens + turn.outputTokens;
    bucket.totalTokens += tokens;
    bucket.totalCostUsd += turn.costUsd;
    totalTokens += tokens;
    totalCostUsd += turn.costUsd;
  }
  return { windowHours, totalTokens, totalCostUsd, buckets };
}

export function aggregateMonthToDate(events: readonly UsageEvent[], now: number): number {
  const date = new Date(now);
  const start = new Date(date.getFullYear(), date.getMonth(), 1).getTime();
  return events.reduce((total, { turn }) => turn.timestamp >= start && turn.timestamp <= now ? total + turn.costUsd : total, 0);
}

export function aggregateConversation(events: readonly UsageEvent[], conversationId: string | null): ConversationMetrics | null {
  if (conversationId === null) return null;
  let latest: UsageEvent | undefined;
  let totalInputTokens = 0;
  let totalThinkingTokens = 0;
  let totalOutputTokens = 0;
  let totalCostUsd = 0;
  for (const event of events) {
    if (event.conversationId !== conversationId) continue;
    const { turn } = event;
    if (!latest || turn.timestamp > latest.turn.timestamp ||
        (turn.timestamp === latest.turn.timestamp && turn.turnId > latest.turn.turnId)) latest = event;
    totalInputTokens += turn.inputTokens;
    totalThinkingTokens += turn.thinkingTokens;
    totalOutputTokens += turn.outputTokens;
    totalCostUsd += turn.costUsd;
  }
  if (!latest) return null;
  return {
    conversationId, contextLimit: latest.contextLimit, lastTurn: latest.turn,
    totalInputTokens, totalThinkingTokens, totalOutputTokens, totalCostUsd,
  };
}
