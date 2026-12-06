import { describe, expect, it } from 'vitest';
import { GeminiAdapter } from '../src/adapters/GeminiAdapter';
import { wrapFetch } from '../src/content/fetchCapture';
import { CAPTURE_CHANNEL, captureMessageSchema } from '../src/content/captureMessage';

const origin = 'https://gemini.google.com';
const endpoint = `${origin}/_/BardChatUi/data/assistant.lamda.BardFrontendService/StreamGenerate`;
const adapter = new GeminiAdapter();

describe('fetch capture', () => {
  it('returns the original promise and lets Gemini consume its first chunk before usage arrives', async () => {
    const encoder = new TextEncoder();
    let streamController!: ReadableStreamDefaultController<Uint8Array>;
    const stream = new ReadableStream<Uint8Array>({ start(controller) { streamController = controller; } });
    const response = new Response(stream);
    const upstream = Promise.resolve(response);
    const reports: unknown[] = [];
    const reported = Promise.withResolvers<void>();
    const fetch = wrapFetch(() => upstream, adapter, origin, message => { reports.push(message); reported.resolve(); });
    const result = fetch(endpoint);
    expect(result).toBe(upstream);
    const reader = (await result).body!.getReader();
    streamController.enqueue(encoder.encode(")]}'\n"));
    expect(await reader.read()).toEqual({ value: encoder.encode(")]}'\n"), done: false });
    expect(reports).toEqual([]);
    const payload = JSON.stringify({ conversationId: 'abc', responseId: 'r_def', modelVersion: 'gemini-3.8-flash',
      usageMetadata: { promptTokenCount: 80, candidatesTokenCount: 20, thoughtsTokenCount: 30 } });
    streamController.enqueue(encoder.encode(JSON.stringify([['wrb.fr', null, payload]])));
    streamController.close();
    await reported.promise;
    expect(reports).toMatchObject([{ type: 'usage', turns: [{ inputTokens: 80, outputTokens: 20, thinkingTokens: 30 }] }]);
  });

  it('reports a moved endpoint while preserving the non-success response', async () => {
    const upstream = new Response('not found', { status: 404 });
    const report = Promise.withResolvers<unknown>();
    const fetch = wrapFetch(async () => upstream, adapter, origin, report.resolve);
    expect(await fetch(new Request(endpoint, { method: 'POST' }))).toBe(upstream);
    await expect(report.promise).resolves.toMatchObject({ type: 'error', code: 'ENDPOINT_CHANGED', message: expect.stringContaining('404') });
  });

  it('reports quota for the requested account without consuming the original batched response', async () => {
    const resetSeconds = Math.floor(Date.now() / 1000) + 3600;
    const wire = JSON.stringify([['wrb.fr', 'ESY5D', null],
      ['wrb.fr', 'qpEbW', JSON.stringify([[[[1, 2], 1, 1.25, [resetSeconds]]]])]]);
    const original = new Response(wire);
    const report = Promise.withResolvers<unknown>();
    const fetch = wrapFetch(async () => original, adapter, origin, report.resolve);
    const result = await fetch(`${origin}/u/2/_/BardChatUi/data/batchexecute?rpcid=qpEbW`);
    expect(result).toBe(original);
    expect(await result.text()).toBe(wire);
    await expect(report.promise).resolves.toMatchObject({ type: 'quota', account: '2', quota: {
      window5h: { percentUsed: 1.25, resetAt: resetSeconds * 1000 },
    } });
  });

  it('keeps ordinary batchexecute network failures out of capture status', async () => {
    const reports: unknown[] = [];
    const res = new Response('unavailable', { status: 503 });
    const fetch = wrapFetch(async () => res, adapter, origin, message => reports.push(message));
    expect(await fetch(`${origin}/_/BardChatUi/data/batchexecute?rpcids=ESY5D`)).toBe(res);
    expect(reports).toEqual([]);
  });

  it('scopes malformed quota to an account and reports later valid quota without an error', async () => {
    const first = Promise.withResolvers<unknown>();
    const second = Promise.withResolvers<unknown>();
    const url = `${origin}/u/2/_/BardChatUi/data/batchexecute?rpcids=qpEbW`;
    const badFetch = wrapFetch(async () => new Response('[["wrb.fr","qpEbW","{"]]'), adapter, origin, first.resolve);
    const goodFetch = wrapFetch(async () => new Response('[["wrb.fr","qpEbW",null]]'), adapter, origin, second.resolve);
    await badFetch(url);
    await expect(first.promise).resolves.toMatchObject({ type: 'quota', account: '2', quota: null, error: { code: 'PARSE_FAILED' } });
    await goodFetch(url);
    const recovered = await second.promise;
    expect(recovered).toMatchObject({ type: 'quota', account: '2', quota: null });
    expect(recovered).not.toHaveProperty('error');
  });
});

describe('page message schema', () => {
  const turn = { conversationId: 'abc', turnId: 'r_def', model: 'gemini-3.8-flash', timestamp: 1_800_000_000_000,
    inputTokens: 80, thinkingTokens: 30, outputTokens: 20, contextLimit: null };

  it('passes only exact, typed usage and page-side capture errors', () => {
    expect(captureMessageSchema.safeParse({ channel: CAPTURE_CHANNEL, type: 'usage', turns: [turn] }).success).toBe(true);
    expect(captureMessageSchema.safeParse({ channel: CAPTURE_CHANNEL, type: 'error', code: 'PARSE_FAILED', message: 'missing field' }).success).toBe(true);
    for (const invalid of [{ ...turn, costUsd: 0 }, { ...turn, inputTokens: '80' }, { ...turn, thinkingTokens: -1 },
      { ...turn, outputTokens: 0.5 }, { ...turn, contextLimit: 0 }, { ...turn, timestamp: Infinity }]) {
      expect(captureMessageSchema.safeParse({ channel: CAPTURE_CHANNEL, type: 'usage', turns: [invalid] }).success).toBe(false);
    }
    expect(captureMessageSchema.safeParse({ channel: CAPTURE_CHANNEL, type: 'error', code: 'STORAGE_ERROR', message: 'fake' }).success).toBe(false);
  });

  it('accepts null or strictly typed quota windows, including an official zero', () => {
    const message = { channel: CAPTURE_CHANNEL, type: 'quota', account: '0', observedAt: 1_800_000_000_000 };
    expect(captureMessageSchema.safeParse({ ...message, quota: null }).success).toBe(true);
    expect(captureMessageSchema.safeParse({ ...message, quota: {
      weekly: { percentUsed: 0, resetAt: 1_800_000_000_000 },
    } }).success).toBe(true);
    for (const invalid of [{}, { weekly: { percentUsed: 101, resetAt: 1 } },
      { window5h: { percentUsed: '10', resetAt: 1 } }, { weekly: { percentUsed: 10, resetAt: 1.5 } }]) {
      expect(captureMessageSchema.safeParse({ ...message, quota: invalid }).success).toBe(false);
    }
  });
});
