import { describe, expect, it } from 'vitest';
import {
  aggregateConversation, aggregateMonthToDate, aggregateMonthToDateTokens, aggregateRollingWindow,
  createUsageLog, currentQuota, quotaStorageKey,
} from '../src/core/storage';
import type { UsageEvent } from '../src/core/storage';
import { createWidgetStore } from '../src/core/widgetStore';

const hour = 3_600_000;
const now = new Date(2026, 11, 6, 12, 37).getTime();

function event(turnId: string, timestamp: number, conversationId = 'a'): UsageEvent {
  return {
    conversationId, contextLimit: null,
    turn: { turnId, timestamp, model: 'gemini-2.5-flash', inputTokens: 7, thinkingTokens: 3, outputTokens: 5, costUsd: 0.25 },
  };
}

const totalsKey = 'gemini-token-lens:v1:allTime';
const turnKey = (entry: UsageEvent) => `gemini-token-lens:v1:turn:${entry.conversationId}:${entry.turn.turnId}`;

function memoryStorage() {
  const items: Record<string, unknown> = {};
  return {
    items,
    async get(keys?: string | string[] | null) {
      if (keys == null) return { ...items };
      return Object.fromEntries([keys].flat().filter(key => Object.hasOwn(items, key)).map(key => [key, items[key]]));
    },
    async set(values: Record<string, unknown>) { Object.assign(items, values); },
    async remove(keys: string | string[]) { for (const key of [keys].flat()) delete items[key]; },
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

  it('sums input, thinking and output tokens from official and estimated turns across conversations', () => {
    const official = event('official', now - hour);
    const estimated = event('estimated', now, 'b');
    estimated.turn = { ...estimated.turn, inputTokens: 10, thinkingTokens: 0, outputTokens: 4, estimated: true };

    expect(aggregateMonthToDateTokens([official, estimated], now)).toBe(29);
  });

  it('counts tokens from local month start through now and excludes timestamps outside that range', () => {
    const start = new Date(2026, 11, 1).getTime();
    const events = [event('old', start - 1), event('start', start), event('now', now), event('future', now + 1)];

    expect(aggregateMonthToDateTokens(events, now)).toBe(30);
  });

  it('returns zero month-to-date tokens for an empty log', () => {
    expect(aggregateMonthToDateTokens([], now)).toBe(0);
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

  it('marks aggregates only when they include an estimated turn', () => {
    const source = event('estimate', now - 6 * hour);
    const estimated = { ...source, turn: { ...source.turn, estimated: true } };
    const legacy = event('legacy', now);
    const events = [estimated, legacy, event('foreign', now, 'b')];

    expect(aggregateConversation(events, 'a')).toMatchObject({ estimated: true, lastTurn: legacy.turn });
    expect(aggregateConversation(events, 'b')).not.toHaveProperty('estimated');
    expect(aggregateRollingWindow(events, 5, now)).not.toHaveProperty('estimated');
    expect(aggregateRollingWindow(events, 168, now)).toMatchObject({ estimated: true, totalTokens: 45 });
  });
});

describe('the storage event log', () => {
  it('serializes overlapping writes and keeps the first persisted version of each turn', async () => {
    const log = createUsageLog(memoryStorage());
    const first = event('first', now);
    const second = event('second', now + 1);
    await Promise.all([log.append([first], { now }), log.append([event('first', now + 2), second], { now })]);
    expect((await log.read()).events).toEqual([first, second]);
  });

  it('replaces a persisted estimate once with official usage for the same conversation and turn', async () => {
    const area = memoryStorage();
    const log = createUsageLog(area);
    const original = event('turn', now);
    const estimated = { ...original, turn: { ...original.turn, inputTokens: 100, estimated: true } };
    const otherConversation = event('turn', now, 'other');
    await log.append([estimated, estimated, otherConversation], { now });
    expect((await log.read()).events).toEqual([estimated, otherConversation]);

    await Promise.all([
      log.append([original], { now }),
      log.append([estimated, { ...original, turn: { ...original.turn, inputTokens: 9 } }], { now }),
    ]);
    const { events } = await createUsageLog(area).read();
    expect(events).toEqual([{ ...original, turn: { ...original.turn, estimated: false } }, otherConversation]);
    expect(aggregateConversation(events, 'a')).toMatchObject({ totalInputTokens: 7 });
    expect(aggregateConversation(events, 'a')).not.toHaveProperty('estimated');
    expect(aggregateRollingWindow(events, 5, now)).toMatchObject({ totalTokens: 30 });
  });

  it('prefers official usage in the same batch while leaving existing legacy records intact', async () => {
    const log = createUsageLog(memoryStorage());
    const original = event('turn', now);
    const legacy = event('legacy', now);
    await log.append([legacy], { now });
    await log.append([
      { ...original, turn: { ...original.turn, inputTokens: 100, estimated: true } },
      original,
      { ...legacy, turn: { ...legacy.turn, inputTokens: 50, estimated: true } },
    ], { now });

    expect((await log.read()).events).toEqual([legacy, { ...original, turn: { ...original.turn, estimated: false } }]);
  });

  it('rejects a write failure and still allows the next turn to be saved', async () => {
    let fail = true;
    const area = {
      ...memoryStorage(),
      async set() { if (fail) throw new Error('QUOTA_BYTES'); },
    };
    const log = createUsageLog(area);
    await expect(log.append([event('first', now)])).rejects.toThrow('QUOTA_BYTES');
    fail = false;
    await expect(log.append([event('second', now)])).resolves.toBeUndefined();
  });

  it('prunes before the seven-day cutoff at month start while retaining the boundary and all active conversations', async () => {
    const monthStart = new Date(2026, 11, 1).getTime();
    const cutoff = monthStart - 168 * hour;
    const expired = event('expire', cutoff - 1, 'closed');
    const boundary = event('boundary', cutoff, 'closed');
    const previousMonth = event('november', monthStart - 1, 'closed');
    const active = event('active', cutoff - 2, 'open');
    const fresh = event('new', monthStart, 'new');
    const log = createUsageLog(memoryStorage());
    await log.append([expired, boundary, previousMonth, active], { now: cutoff });
    await log.append([fresh], { now: monthStart, activeConversations: async () => new Set(['open']) });
    const { events } = await log.read();
    expect(events).toEqual([boundary, previousMonth, active, fresh]);
    const before = [expired, boundary, previousMonth, active, fresh];
    expect(aggregateMonthToDate(events, monthStart)).toEqual(aggregateMonthToDate(before, monthStart));
    for (const hours of [5, 168] as const) {
      expect(aggregateRollingWindow(events, hours, monthStart)).toEqual(aggregateRollingWindow(before, hours, monthStart));
    }
  });

  it('preserves turns on the month boundary, deduplicates retries and never restores a pruned historical event', async () => {
    const monthStart = new Date(2026, 11, 1).getTime();
    const later = new Date(2026, 11, 20).getTime();
    const area = memoryStorage();
    const log = createUsageLog(area);
    const expired = event('expired', monthStart - 1, 'closed');
    const boundary = event('boundary', monthStart, 'closed');
    await log.append([expired, boundary], { now: monthStart });
    const updatedBoundary = { ...boundary, turn: { ...boundary.turn, inputTokens: 88 } };
    await Promise.all([
      log.append([updatedBoundary, expired], { now: later }),
      log.append([event('new', later)], { now: later }),
    ]);
    await log.append([expired], { now: later });
    expect((await log.read()).events).toEqual([boundary, event('new', later)]);
  });

  it('uses the active conversation snapshot taken after the storage scan', async () => {
    const area = memoryStorage();
    const log = createUsageLog(area);
    const old = event('old', now - 1_000 * hour, 'opens-during-scan');
    await log.append([old], { now: old.turn.timestamp });
    const active = new Set<string>();
    const read = area.get;
    area.get = async keys => {
      const items = await read(keys);
      active.add(old.conversationId);
      return items;
    };
    const fresh = event('new', now);
    await log.append([fresh], { now, activeConversations: () => new Set(active) });
    expect((await log.read()).events).toEqual([old, fresh]);
  });

  it('reports a failed cleanup without dropping an otherwise valid incoming turn', async () => {
    const log = createUsageLog(memoryStorage());
    const old = event('old', now - 1_000 * hour, 'maybe-open');
    const fresh = event('fresh', now);
    await log.append([old], { now: old.turn.timestamp });
    await expect(log.append([fresh], { now, activeConversations: async () => { throw new Error('tabs unavailable'); } }))
      .rejects.toThrow('Unable to identify active Gemini conversations');
    expect((await log.read()).events).toEqual([old, fresh]);
  });
});

describe('persistent all-time usage', () => {
  const earlier = new Date(2026, 9, 1).getTime();
  const old = event('old', earlier);
  const recent = event('recent', now);

  it('backfills totals and the earliest timestamp from existing events on the first read', async () => {
    const area = memoryStorage();
    await area.set({ [turnKey(recent)]: recent, [turnKey(old)]: old });
    const expected = { allTimeTokens: 30, allTimeCostUsd: 0.5, trackingSince: earlier };

    expect(await createUsageLog(area).read()).toMatchObject(expected);
    expect(area.items[totalsKey]).toEqual(expected);
  });

  it('initializes an empty log with zero totals and no start timestamp', async () => {
    const area = memoryStorage();
    const expected = { allTimeTokens: 0, allTimeCostUsd: 0, trackingSince: null };

    expect(await createUsageLog(area).read()).toMatchObject(expected);
    expect(area.items[totalsKey]).toEqual(expected);
  });

  it('adds new turns across writes and deduplicates retries by conversation and turn ID', async () => {
    const area = memoryStorage();
    const log = createUsageLog(area);
    const other = event('recent', now - 1, 'b');
    await Promise.all([log.append([recent, recent], { now }), log.append([recent, other], { now })]);

    expect(await createUsageLog(area).read()).toMatchObject({
      allTimeTokens: 30, allTimeCostUsd: 0.5, trackingSince: now - 1,
    });
  });

  it('applies official replacements by difference and keeps the original tracking start', async () => {
    const area = memoryStorage();
    const log = createUsageLog(area);
    const estimate = { ...recent, turn: { ...recent.turn, inputTokens: 40, costUsd: 0.6, estimated: true } };
    const official = { ...recent, turn: { ...recent.turn, timestamp: now + 1, costUsd: 0.1 } };
    await log.append([estimate, event('other', now, 'b')], { now });
    await log.append([official, official, estimate], { now: now + 1 });
    await log.append([{ ...official, turn: { ...official.turn, inputTokens: 88, costUsd: 1 } }], { now: now + 1 });

    const result = await createUsageLog(area).read();
    expect(result).toMatchObject({ allTimeTokens: 30, trackingSince: now });
    expect(result.allTimeCostUsd).toBeCloseTo(0.35);
    expect(result.events[0]?.turn).toEqual({ ...official.turn, estimated: false });
  });

  it('clamps a negative floating-point residue after corrections to zero cost', async () => {
    const log = createUsageLog(memoryStorage());
    const second = event('second', now);
    await log.append([
      { ...recent, turn: { ...recent.turn, costUsd: 0.1, estimated: true } },
      { ...second, turn: { ...second.turn, costUsd: 0.01, estimated: true } },
    ], { now });
    await log.append([
      { ...recent, turn: { ...recent.turn, costUsd: 0 } },
      { ...second, turn: { ...second.turn, costUsd: 0 } },
    ], { now });

    expect(await log.read()).toMatchObject({ allTimeTokens: 30, allTimeCostUsd: 0 });
  });

  it('backfills on the first append before pruning and does not recount pruned turns', async () => {
    const area = memoryStorage();
    const log = createUsageLog(area);
    await area.set({ [turnKey(old)]: old });
    await log.append([recent], { now });
    const reopened = { ...old, turn: { ...old.turn, timestamp: now + 1 } };
    await createUsageLog(area).append([reopened], { now: now + 1, activeConversations: () => new Set(['a']) });

    expect(await log.read()).toMatchObject({
      events: [recent], allTimeTokens: 30, allTimeCostUsd: 0.5, trackingSince: earlier,
    });
    expect(area.items[turnKey(old)]).not.toHaveProperty('turn');
  });

  it('corrects a pruned estimate without restoring its detail or counting the official turn twice', async () => {
    const area = memoryStorage();
    const log = createUsageLog(area);
    const estimate = { ...old, turn: { ...old.turn, inputTokens: 60, costUsd: 0.625, estimated: true } };
    await log.append([estimate], { now: earlier });
    await log.append([recent], { now });
    await log.append([old, old], { now });

    expect(await createUsageLog(area).read()).toMatchObject({
      events: [recent], allTimeTokens: 30, allTimeCostUsd: 0.5, trackingSince: earlier,
    });
  });

  it('preserves totals if cleanup succeeds and the new write is retried after a failure', async () => {
    const area = memoryStorage();
    const log = createUsageLog(area);
    await log.append([old], { now: earlier });
    const set = area.set;
    area.set = async changes => {
      if (Object.hasOwn(changes, turnKey(recent))) throw new Error('QUOTA_BYTES');
      await set(changes);
    };

    await expect(log.append([recent], { now })).rejects.toThrow('QUOTA_BYTES');
    expect(await log.read()).toMatchObject({ events: [], allTimeTokens: 15, allTimeCostUsd: 0.25, trackingSince: earlier });
    area.set = set;
    await log.append([recent], { now });
    expect(await log.read()).toMatchObject({ events: [recent], allTimeTokens: 30, allTimeCostUsd: 0.5, trackingSince: earlier });
  });

  it('delegates read migration to the append queue across multiple readers', async () => {
    const area = memoryStorage();
    const writer = createUsageLog(area);
    await area.set({ [turnKey(old)]: old });
    const initialize = () => writer.append([]);
    const firstTab = createUsageLog(area, initialize);
    const secondTab = createUsageLog(area, initialize);
    await Promise.all([firstTab.read(), writer.append([recent], { now }), secondTab.read()]);

    expect(await firstTab.read()).toMatchObject({ allTimeTokens: 30, allTimeCostUsd: 0.5, trackingSince: earlier });
    expect(area.items[totalsKey]).toEqual({ allTimeTokens: 30, allTimeCostUsd: 0.5, trackingSince: earlier });
  });
});

describe('usage backups', () => {
  const schema = 'gemini-token-lens:backup:v1';
  const earlier = new Date(2026, 9, 1).getTime();
  const recent = event('recent', now);
  const backupEntry = (record: UsageEvent) => ({ key: turnKey(record), record });

  it('round-trips live and archived turns with the original tracking start', async () => {
    const source = createUsageLog(memoryStorage());
    const old = event('old', earlier);
    await source.append([{ ...old, turn: { ...old.turn, estimated: true } }], { now: earlier });
    await source.append([recent], { now });
    await source.append([{ ...old, turn: { ...old.turn, timestamp: now - 1 } }], { now });
    await source.setSubscriptionMonthlyUsd(20);
    await source.saveQuota('0', now, { weekly: { percentUsed: 50, resetAt: now + hour } }, now);

    const backup = await source.exportBackup();
    expect(JSON.parse(backup)).toEqual({
      schema, trackingSince: earlier,
      entries: [
        { key: turnKey(old), record: { tokens: 15, costUsd: 0.25, timestamp: now - 1, estimated: false } },
        backupEntry(recent),
      ],
    });

    const destination = createUsageLog(memoryStorage());
    const weekly = { percentUsed: 10, resetAt: now + hour };
    await destination.setSubscriptionMonthlyUsd(40);
    await destination.saveQuota('0', now, { weekly }, now);
    await expect(destination.importBackup(backup)).resolves.toEqual({ added: 2, upgraded: 0, skipped: 0 });
    const restored = await destination.read();
    expect(restored).toEqual({
      events: [recent], allTimeTokens: 30, allTimeCostUsd: 0.5,
      trackingSince: earlier, subscriptionMonthlyUsd: 40,
    });
    expect(aggregateMonthToDateTokens(restored.events, now)).toBe(15);
    expect(aggregateRollingWindow(restored.events, 168, now)).toMatchObject({ totalTokens: 15 });
    expect(await destination.readQuota('0')).toEqual({ weekly: { ...weekly, observedAt: now } });
  });

  it('deduplicates a file before merging and leaves an identical reimport unchanged', async () => {
    const area = memoryStorage();
    const log = createUsageLog(area);
    const other = event('recent', now, 'b');
    const newConversation = event('recent', now, 'c');
    const estimate = { ...recent, turn: { ...recent.turn, estimated: true, inputTokens: 101, costUsd: 0.625 } };
    const conflicting = { ...recent, turn: { ...recent.turn, inputTokens: 44 } };
    const oldOfficial = event('recent', earlier, 'b');
    await log.append([estimate, other], { now });
    const entries = [estimate, recent, conflicting, oldOfficial, newConversation].map(backupEntry);
    const backup = JSON.stringify({ schema, entries });

    await expect(log.importBackup(backup)).resolves.toEqual({ added: 1, upgraded: 1, skipped: 3 });
    const merged = {
      events: [{ ...recent, turn: { ...recent.turn, estimated: false } }, other, newConversation],
      allTimeTokens: 45, allTimeCostUsd: 0.75, trackingSince: now,
    };
    expect(await log.read()).toMatchObject(merged);

    const duplicateBackup = JSON.stringify({ schema, entries, trackingSince: earlier - 1 });
    await expect(log.importBackup(duplicateBackup)).resolves.toEqual({ added: 0, upgraded: 0, skipped: 5 });
    expect(await log.read()).toMatchObject(merged);
  });

  it('corrects an archived local estimate without restoring live detail', async () => {
    const log = createUsageLog(memoryStorage());
    const old = event('old', earlier);
    const official = { ...old, turn: { ...old.turn, timestamp: now } };
    await log.append([{ ...old, turn: { ...old.turn, estimated: true, inputTokens: 90, costUsd: 1 } }], { now: earlier });
    await log.append([recent], { now });

    const backup = JSON.stringify({ schema, entries: [backupEntry(official)] });
    await expect(log.importBackup(backup)).resolves.toEqual({ added: 0, upgraded: 1, skipped: 0 });
    expect(await log.read()).toMatchObject({ events: [recent], allTimeTokens: 30, allTimeCostUsd: 0.5, trackingSince: earlier });
  });

  it('preserves exact token totals when additions temporarily cross the safe integer boundary', async () => {
    const log = createUsageLog(memoryStorage());
    const estimate = { ...recent, turn: {
      ...recent.turn, inputTokens: Number.MAX_SAFE_INTEGER, thinkingTokens: 0, outputTokens: 0, estimated: true,
    } };
    await log.append([estimate], { now });
    const added = event('added', now);
    const addedWithSixOutputTokens = { ...added, turn: { ...added.turn, outputTokens: 6 } };
    const official = { ...recent, turn: { ...recent.turn, inputTokens: 0, thinkingTokens: 0, outputTokens: 0 } };
    const backup = JSON.stringify({ schema, entries: [addedWithSixOutputTokens, official].map(backupEntry) });

    await expect(log.importBackup(backup)).resolves.toEqual({ added: 1, upgraded: 1, skipped: 0 });
    expect(await log.read()).toMatchObject({ allTimeTokens: 16 });
  });

  it('updates initialized totals by the official correction difference', async () => {
    const area = memoryStorage();
    const estimate = { ...recent, turn: { ...recent.turn, inputTokens: 17, costUsd: 0.5, estimated: true } };
    await area.set({
      [turnKey(estimate)]: estimate,
      [totalsKey]: { allTimeTokens: 100, allTimeCostUsd: 1, trackingSince: earlier },
    });
    const log = createUsageLog(area);

    await log.importBackup(JSON.stringify({ schema, entries: [backupEntry(recent)] }));

    expect(await log.read()).toMatchObject({ allTimeTokens: 90, allTimeCostUsd: 0.75, trackingSince: earlier });
  });

  it.each([
    ['invalid JSON', '{'],
    ['wrong schema version', JSON.stringify({ schema: 'gemini-token-lens:backup:v2', entries: [backupEntry(recent)] })],
    ['supplied aggregate totals', JSON.stringify({ schema, entries: [backupEntry(recent)], allTimeTokens: 900 })],
    ['tracking start after a record', JSON.stringify({ schema, entries: [backupEntry(recent)], trackingSince: now + 1 })],
    ['missing tracking start in a nonempty file', JSON.stringify({ schema, entries: [backupEntry(recent)], trackingSince: null })],
    ['a detail with a mismatched key', JSON.stringify({ schema, entries: [backupEntry(recent), { key: turnKey(event('other', now)), record: recent }] })],
    ['an archived entry under a quota key', JSON.stringify({ schema, entries: [backupEntry(recent), {
      key: quotaStorageKey('0'), record: { tokens: 15, costUsd: 0.25, timestamp: now, estimated: false },
    }] })],
    ['a negative archived token count', JSON.stringify({ schema, entries: [backupEntry(recent), {
      key: turnKey(event('other', now)), record: { tokens: -1, costUsd: 0.25, timestamp: now, estimated: false },
    }] })],
    ['a detailed record with an unsafe token sum', JSON.stringify({ schema, entries: [backupEntry(recent),
      backupEntry({ ...recent, turn: { ...recent.turn, turnId: 'overflow', inputTokens: Number.MAX_SAFE_INTEGER } }),
    ] })],
    ['merged turns whose aggregate token count overflows', JSON.stringify({ schema, entries: [backupEntry(recent), {
      key: turnKey(event('other', now)), record: { tokens: Number.MAX_SAFE_INTEGER, costUsd: 0, timestamp: now, estimated: false },
    }] })],
    ['merged turns whose aggregate cost overflows', JSON.stringify({ schema, entries: ['over1', 'over2'].map(turnId => ({
      key: turnKey(event(turnId, now)), record: { tokens: 1, costUsd: Number.MAX_VALUE, timestamp: now, estimated: false },
    })) })],
  ])('rejects %s before writing a valid prefix of the file', async (_label, backup) => {
    const area = memoryStorage();
    await expect(createUsageLog(area).importBackup(backup)).rejects.toThrow(/backup/i);
    expect(area.items).toEqual({});
  });

  it('backfills legacy data and serializes a retried import with a concurrent append', async () => {
    const area = memoryStorage();
    const legacy = event('legacy', now - 2);
    const appended = event('appended', now + 1);
    await area.set({ [turnKey(legacy)]: legacy });
    const log = createUsageLog(area);
    const backup = JSON.stringify({ schema, entries: [backupEntry(recent)] });
    const set = area.set;
    area.set = async values => {
      if (Object.hasOwn(values, turnKey(recent))) throw new Error('QUOTA_BYTES');
      await set(values);
    };
    await expect(log.importBackup(backup)).rejects.toThrow('QUOTA_BYTES');
    expect(area.items).toEqual({ [turnKey(legacy)]: legacy });
    area.set = set;

    const [merge] = await Promise.all([log.importBackup(backup), log.append([appended], { now: now + 1 })]);
    expect(merge).toEqual({ added: 1, upgraded: 0, skipped: 0 });
    expect(await log.read()).toMatchObject({
      events: [legacy, recent, appended], allTimeTokens: 45, allTimeCostUsd: 0.75, trackingSince: now - 2,
    });
  });
});

describe('persistent account quota', () => {
  it('hydrates by account and hides windows at or after their exact reset time', async () => {
    const area = memoryStorage();
    const writer = createUsageLog(area);
    const window5h = { percentUsed: 0, resetAt: now + hour };
    const weekly = { percentUsed: 45.5, resetAt: now + 168 * hour };
    await writer.saveQuota('1', now, { window5h, weekly }, now);
    const reloaded = createUsageLog(area);
    expect(currentQuota(await reloaded.readQuota('1'), now)).toEqual({ window5h, weekly, observedAt: now });
    expect(currentQuota(await reloaded.readQuota('1'), now + hour)).toEqual({ weekly, observedAt: now });
    expect(currentQuota(await reloaded.readQuota('1'), now + 168 * hour)).toBeNull();
    expect(currentQuota(await reloaded.readQuota('0'), now)).toBeNull();
    expect(Object.keys(area.items)).toEqual([quotaStorageKey('1')]);
    expect((await reloaded.read()).events).toEqual([]);
  });

  it('serializes concurrent partial readings, keeps each newest valid window and skips empty or expired writes', async () => {
    const area = memoryStorage();
    const log = createUsageLog(area);
    const window5h = { percentUsed: 17, resetAt: now + hour };
    const weekly = { percentUsed: 32, resetAt: now + 168 * hour };
    await Promise.all([
      log.saveQuota('2', now + 2, { window5h }, now + 2),
      log.saveQuota('2', now + 1, { window5h: { ...window5h, percentUsed: 99 }, weekly }, now + 2),
      log.saveQuota('2', now + 3, null, now + 3),
      log.saveQuota('2', now + 3, { window5h: { percentUsed: 55, resetAt: now } }, now + 3),
    ]);
    expect(currentQuota(await log.readQuota('2'), now + 3)).toEqual({ window5h, weekly, observedAt: now + 2 });
    expect(currentQuota(await log.readQuota('2'), now + hour)).toEqual({ weekly, observedAt: now + 1 });
    await log.saveQuota('3', now, null, now);
    expect(Object.keys(area.items)).toEqual([quotaStorageKey('2')]);
  });

  it('rejects a future observation without preventing a subsequent valid write', async () => {
    const log = createUsageLog(memoryStorage());
    const weekly = { percentUsed: 24, resetAt: now + 168 * hour };
    await expect(log.saveQuota('2', now + hour, { weekly }, now)).rejects.toThrow('Invalid Gemini quota observation time');
    await log.saveQuota('2', now, { weekly }, now);
    expect(currentQuota(await log.readQuota('2'), now)).toEqual({ weekly, observedAt: now });
  });

  it('rounds same-cycle increases and retains the last delta across unchanged, stale and partial readings', async () => {
    const area = memoryStorage();
    const log = createUsageLog(area);
    const weekly = { percentUsed: 24, resetAt: now + 168 * hour };
    const window5h = { percentUsed: 10, resetAt: now + hour };
    await area.set({ [quotaStorageKey('2')]: { weekly: { ...weekly, observedAt: now }, window5h: { ...window5h, observedAt: now } } });

    const nextWeekly = { percentUsed: 25.123456, resetAt: weekly.resetAt + 60_000 };
    const next5h = { percentUsed: 10.345678, resetAt: window5h.resetAt - 60_000 };
    await log.saveQuota('2', now + 10, { weekly: nextWeekly, window5h: next5h }, now + 10);
    await log.saveQuota('2', now + 9, { weekly: { ...weekly, percentUsed: 99 } }, now + 10);
    await log.saveQuota('2', now + 11, { weekly: nextWeekly }, now + 11);
    await log.saveQuota('2', now + 12, { window5h: next5h }, now + 12);

    const reloaded = createUsageLog(area);
    const entry = await reloaded.readQuota('2');
    expect(currentQuota(entry, now + 12)).toEqual({
      weekly: nextWeekly, window5h: next5h, observedAt: now + 12,
      lastTurnDelta: { weeklyDeltaPct: 1.1235, window5hDeltaPct: 0.3457, observedAt: now + 10 },
    });
    expect(currentQuota(entry, next5h.resetAt)).toEqual({
      weekly: nextWeekly, observedAt: now + 11,
      lastTurnDelta: { weeklyDeltaPct: 1.1235, observedAt: now + 10 },
    });
  });

  it.each([
    { percentUsed: 23, resetShift: 0 },
    { percentUsed: 35, resetShift: 60_001 },
  ])('clears a prior weekly delta after a decrease or reset change ($resetShift ms)', async ({ percentUsed, resetShift }) => {
    const log = createUsageLog(memoryStorage());
    const weekly = { percentUsed: 24, resetAt: now + 168 * hour };
    await log.saveQuota('2', now, { weekly }, now);
    await log.saveQuota('2', now + 1, { weekly: { ...weekly, percentUsed: 30 } }, now + 1);
    expect(currentQuota(await log.readQuota('2'), now + 1)?.lastTurnDelta).toEqual({ weeklyDeltaPct: 6, observedAt: now + 1 });

    const changed = { percentUsed, resetAt: weekly.resetAt + resetShift };
    await log.saveQuota('2', now + 2, { weekly: changed }, now + 2);
    const quota = currentQuota(await log.readQuota('2'), now + 2);
    expect(quota?.weekly).toEqual(changed);
    expect(quota?.lastTurnDelta).toBeNull();
  });

  it.each([
    { percentUsed: 8, resetShift: 0 },
    { percentUsed: 12, resetShift: 60_001 },
  ])('excludes the 5h delta after a decrease or reset change ($resetShift ms)', async ({ percentUsed, resetShift }) => {
    const log = createUsageLog(memoryStorage());
    const weekly = { percentUsed: 24, resetAt: now + 168 * hour };
    const window5h = { percentUsed: 10, resetAt: now + hour };
    await log.saveQuota('2', now, { weekly, window5h }, now);
    await log.saveQuota('2', now + 1, {
      weekly: { ...weekly, percentUsed: 30 }, window5h: { percentUsed, resetAt: window5h.resetAt + resetShift },
    }, now + 1);

    expect(currentQuota(await log.readQuota('2'), now + 1)?.lastTurnDelta).toEqual({ weeklyDeltaPct: 6, observedAt: now + 1 });
  });
});

it('exposes quota refresh on widget stores created with a refresh action', async () => {
  const initial = {
    platform: 'gemini', subscriptionMonthlyUsd: null, status: { state: 'idle' }, conversation: null,
    rolling5h: aggregateRollingWindow([], 5, now), rolling7d: aggregateRollingWindow([], 168, now), monthToDateCostUsd: 0,
  } as const;
  const { store, publish } = createWidgetStore(initial, async () => {}, async () => {
    publish({ ...initial, quota: { observedAt: now, weekly: { percentUsed: 1, resetAt: now + hour } } });
  });

  await store.refreshQuota?.();
  expect(store.getSnapshot().quota).toMatchObject({ observedAt: now });
});
