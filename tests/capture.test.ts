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
});
