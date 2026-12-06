import { describe, expect, it } from 'vitest';
import { aggregateMonthToDate, aggregateRollingWindow, aggregateConversation, createUsageLog } from '../src/core/storage';
import type { UsageEvent } from '../src/core/storage';

const hour = 3_600_000;
const now = new Date(2026, 11, 6, 12, 37).getTime();

function event(turnId: string, timestamp: number, conversationId = 'a'): UsageEvent {
  return {
    conversationId, contextLimit: null,
    turn: { turnId, timestamp, model: 'gemini-2.5-flash', inputTokens: 7, thinkingTokens: 3, outputTokens: 5, costUsd: 0.25 },
  };
}

describe('usage aggregation', () => {
  it.each([[5, hour, 5], [168, 24 * hour, 7]] as const)('counts real events across the exact %ih window', (windowHours, width, bucketCount) => {
    const start = now - windowHours * hour;
    const events = [event('old', start - 1), event('start', start), event('boundary', start + width),
      event('last', now), event('future', now + 1)];
    const result = aggregateRollingWindow(events, windowHours, now);
    expect(result).toMatchObject({ windowHours, totalTokens: 45, totalCostUsd: 0.75 });
    expect(result.buckets).toHaveLength(bucketCount);
    expect(result.buckets.map(bucket => bucket.totalTokens)).toEqual([15, 15, ...Array(bucketCount - 3).fill(0), 15]);
    expect(result.buckets[0]).toEqual({ startTimestamp: start, endTimestamp: start + width, totalTokens: 15, totalCostUsd: 0.25 });
    expect(result.buckets.at(-1)?.endTimestamp).toBe(now);
  });

  it('counts local month-to-date usage across conversations and excludes future timestamps', () => {
    const start = new Date(2026, 11, 1).getTime();
    expect(aggregateMonthToDate([event('old', start - 1), event('start', start, 'b'), event('now', now), event('future', now + 1)], now)).toBe(0.5);
  });

  it('aggregates only the selected conversation and leaves unknown limits unset', () => {
    const first = { ...event('first', now - 1), contextLimit: 900 };
    const last = event('last', now);
    expect(aggregateConversation([last, first, event('foreign', now, 'b')], 'a')).toEqual({
      conversationId: 'a', contextLimit: null, totalInputTokens: 14, totalThinkingTokens: 6,
      totalOutputTokens: 10, totalCostUsd: 0.5, lastTurn: last.turn,
    });
    expect(aggregateConversation([first], 'new')).toBeNull();
  });
});

describe('the storage event log', () => {
  it('serializes overlapping writes and keeps the first persisted version of each turn', async () => {
    const persisted: Record<string, unknown> = {};
    const area = {
      async get(keys?: string | string[] | null) {
        if (keys == null) return { ...persisted };
        return Object.fromEntries([keys].flat().map(key => [key, persisted[key]]));
      },
      async set(values: Record<string, unknown>) { Object.assign(persisted, values); },
    };
    const log = createUsageLog(area);
    const first = event('first', now);
    const second = event('second', now + 1);
    await Promise.all([log.append([first]), log.append([event('first', now + 2), second])]);
    expect((await log.read()).events).toEqual([first, second]);
  });

  it('rejects a write failure and still allows the next turn to be saved', async () => {
    let fail = true;
    const area = {
      async get() { return {}; },
      async set() { if (fail) throw new Error('QUOTA_BYTES'); },
    };
    const log = createUsageLog(area);
    await expect(log.append([event('first', now)])).rejects.toThrow('QUOTA_BYTES');
    fail = false;
    await expect(log.append([event('second', now)])).resolves.toBeUndefined();
  });
});
