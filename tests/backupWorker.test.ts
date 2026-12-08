import { afterEach, expect, it, vi } from 'vitest';
import { createUsageLog, type UsageEvent } from '../src/core/storage';

const allowedSender = { id: 'extension-id', origin: 'https://gemini.google.com', frameId: 0 };

function memoryArea() {
  const items: Record<string, unknown> = {};
  return {
    get: async () => ({ ...items }),
    set: async (changes: Record<string, unknown>) => { Object.assign(items, changes); },
  };
}

async function loadWorker(area: ReturnType<typeof memoryArea>) {
  const addListener = vi.fn<typeof chrome.runtime.onMessage.addListener>();
  vi.stubGlobal('chrome', { storage: { local: area }, runtime: { id: allowedSender.id, onMessage: { addListener } } });
  vi.resetModules();
  await import('../src/background/worker');
  return addListener.mock.calls[0]![0];
}

afterEach(() => {
  vi.unstubAllGlobals();
});

it('routes backup imports through the trusted worker and returns merge counts', async () => {
  const area = memoryArea();
  const listener = await loadWorker(area);
  const { IMPORT_USAGE_BACKUP } = await import('../src/background/protocol');
  const entry: UsageEvent = {
    conversationId: 'chat-1',
    contextLimit: null,
    turn: {
      turnId: 'r_1', timestamp: Date.now(), model: 'gemini-2.5-flash',
      inputTokens: 3, thinkingTokens: 1, outputTokens: 2, costUsd: 0.01,
    },
  };
  const source = createUsageLog(memoryArea());
  await source.append([entry]);
  const rawJson = await source.exportBackup();
  const message = { type: IMPORT_USAGE_BACKUP, rawJson };

  const ignored = vi.fn();
  expect(listener(message, { ...allowedSender, frameId: 1 }, ignored)).toBeUndefined();
  expect(ignored).not.toHaveBeenCalled();
  expect(await area.get()).toEqual({});

  const reply = Promise.withResolvers<unknown>();
  expect(listener(message, allowedSender, reply.resolve)).toBe(true);
  await expect(reply.promise).resolves.toEqual({ ok: true, result: { added: 1, upgraded: 0, skipped: 0 } });
  await expect(createUsageLog(area).read()).resolves.toMatchObject({ events: [entry], allTimeTokens: 6 });
});

it('rejects malformed import messages without calling the usage storage writer', async () => {
  const area = memoryArea();
  const listener = await loadWorker(area);
  const { IMPORT_USAGE_BACKUP } = await import('../src/background/protocol');
  const reply = vi.fn();

  listener({ type: IMPORT_USAGE_BACKUP, rawJson: { entries: [] } }, allowedSender, reply);

  expect(reply).toHaveBeenCalledExactlyOnceWith({ ok: false, message: expect.any(String) });
  expect(await area.get()).toEqual({});
});
