import { afterEach, describe, expect, it, vi } from 'vitest';
import { GeminiAdapter } from '../src/adapters/GeminiAdapter';
import { wrapFetch } from '../src/content/fetchCapture';
import { CAPTURE_CHANNEL, captureMessageSchema } from '../src/content/captureMessage';
import { QUOTA_REFRESH_CHANNEL, createQuotaRefreshGate, handleQuotaRefresh } from '../src/content/quotaRefresh';
import { watchProcessSession } from '../src/content/sessionCapture';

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

  it('uses the page account as fallback even if the document base omits that account', async () => {
    const report = Promise.withResolvers<unknown>();
    const fetch = wrapFetch(async () => new Response('[["wrb.fr","qpEbW",null]]'), adapter,
      `${origin}/`, report.resolve, () => `${origin}/u/2/app/conversation`);
    await fetch('_/BardChatUi/data/batchexecute?rpcids=qpEbW');
    await expect(report.promise).resolves.toMatchObject({ type: 'quota', account: '2' });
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


const queryPath = '/_/BardChatUi/graphql/schemas/GEMINI_WEB_GRAPHQL/executeQuery';
const queryFlag = '?variables=%7B%22includeUsageLimits%22%3Atrue%7D';

function queryBody(pools: unknown) {
  return JSON.stringify([{ data: { intervention: { html: 'private-card-html', url: 'https://example.com/private' } } },
    { data: { viewer: { if_can_see_usage_limits: { rpcs: { getUsageInfo: { pools } } } } } }]);
}

describe('GraphQL quota fetch capture', () => {
  it('preserves the response and reports GraphQL quota for the request account', async () => {
    const resetAt = Date.now() + 3600_000;
    const wire = queryBody([{ poolType: 'GXU_FIVE_HOURLY', percentageUsed: 0.14,
      gxu: { windowRefreshesAt: new Date(resetAt).toISOString() } }]);
    const original = new Response(wire);
    const report = Promise.withResolvers<unknown>();
    const fetch = wrapFetch(async () => original, adapter, origin, report.resolve, () => `${origin}/u/2/app`);
    expect(await fetch(`${origin}/u/17${queryPath}${queryFlag}`)).toBe(original);
    expect(await original.text()).toBe(wire);
    await expect(report.promise).resolves.toMatchObject({
      type: 'quota', account: '17', quota: { window5h: { percentUsed: 14, resetAt } },
    });
  });

  it('recovers a real-shaped usage GET when reading the clone aborts after HTTP 200', async () => {
    const fiveHourReset = Date.now() + 3_600_000;
    const weeklyReset = Date.now() + 6 * 86_400_000;
    const wire = queryBody([
      { poolType: 'GXU_WEEKLY', percentageUsed: 0.14216252, gxu: { windowRefreshesAt: new Date(weeklyReset).toISOString() } },
      { poolType: 'GXU_FIVE_HOURLY', percentageUsed: 0, gxu: { windowRefreshesAt: new Date(fiveHourReset).toISOString() } },
    ]);
    const page = new AbortController();
    const url = `${origin}/u/1${queryPath}${queryFlag}`;
    const request = new Request(url, { signal: page.signal, credentials: 'include' });
    const original = new Response(wire);
    const cloneWithAbort = new Response(new ReadableStream({
      start(controller) {
        page.signal.addEventListener('abort', () => controller.error(page.signal.reason), { once: true });
      },
    }));
    vi.spyOn(original, 'clone').mockReturnValue(cloneWithAbort);
    const upstream = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(original).mockResolvedValueOnce(new Response(wire));
    const report = Promise.withResolvers<unknown>();
    const fetch = wrapFetch(upstream, adapter, origin, report.resolve);
    expect(await fetch(request)).toBe(original);
    page.abort();

    await expect(report.promise).resolves.toMatchObject({ type: 'quota', account: '1', quota: {
      window5h: { percentUsed: 0, resetAt: fiveHourReset },
      weekly: { percentUsed: 14.2163, resetAt: weeklyReset },
    } });
    expect(await original.text()).toBe(wire);
    expect(upstream).toHaveBeenCalledTimes(2);
    const [input, init] = upstream.mock.calls[1]!;
    const retry = new Request(input, init);
    expect(retry.url).toBe(request.url);
    expect(retry.credentials).toBe('include');
    expect(retry.signal.aborted).toBe(false);
  });

  it.each([
    [queryPath + queryFlag, 'POST', new DOMException('closed', 'AbortError'), 'quota'],
    [queryPath + queryFlag, 'GET', new TypeError('body locked'), 'quota'],
    [endpoint, 'GET', new DOMException('closed', 'AbortError'), 'error'],
  ])('never retries unrelated clone failures on %s %s', async (url, method, cause, type) => {
    const original = new Response('page response');
    vi.spyOn(original, 'clone').mockImplementation(() => { throw cause; });
    const upstream = vi.fn<typeof globalThis.fetch>().mockResolvedValue(original);
    const report = Promise.withResolvers<unknown>();
    const fetch = wrapFetch(upstream, adapter, origin, report.resolve);
    expect(await fetch(url, { method })).toBe(original);
    await expect(report.promise).resolves.toMatchObject({ type });
    expect(upstream).toHaveBeenCalledOnce();
  });

  it.each([[queryPath, 'PARSE_FAILED'], [queryPath + 'V2', 'ENDPOINT_CHANGED']])(
    'routes a required failure for %s to the quota account', async (path, code) => {
      const report = Promise.withResolvers<unknown>();
      const fetch = wrapFetch(async () => new Response('{private-malformed-content'), adapter,
        origin, report.resolve, () => `${origin}/u/2/app`);
      await fetch(`${origin}/u/17${path}${queryFlag}`);
      const message = await report.promise;
      expect(message).toMatchObject({ type: 'quota', account: '17', quota: null, error: { code } });
      expect(JSON.stringify(message)).not.toContain('private-malformed-content');
    });

  it('silently ignores malformed optional GraphQL responses', async () => {
    const optionalAdapter = new GeminiAdapter();
    const parse = vi.spyOn(optionalAdapter, 'parse');
    const report = vi.fn();
    const fetch = wrapFetch(async () => new Response('{private-malformed-content'), optionalAdapter, origin, report);
    await fetch(queryPath + '?variables=%7B%22includeUsageLimits%22%3Afalse%7D');
    await vi.waitFor(() => expect(parse).toHaveBeenCalledOnce());
    expect(report).not.toHaveBeenCalled();
  });
});

describe('active quota refresh', () => {
  const source = {} as Window;
  const page = new URL(`${origin}/u/1/app/abc`);
  const requestId = '2370eeaf-09f4-4da9-a5d6-346806353931';
  const command = { channel: QUOTA_REFRESH_CHANNEL, type: 'refresh', requestId, account: '1' };

  it('accepts only its same-window, same-origin channel on the current account', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const report = vi.fn();
    const event = { origin, source, data: command };
    for (const invalid of [{ ...event, origin: 'https://example.com' }, { ...event, source: null },
      { ...event, data: { ...command, channel: CAPTURE_CHANNEL } }, { ...event, data: { ...command, account: '2' } },
      { ...event, data: { ...command, url: 'https://example.com' } }]) {
      await handleQuotaRefresh(invalid, source, page, fetch, adapter, report);
    }
    await handleQuotaRefresh(event, source, new URL(`${origin}/u/1/usage`), fetch, adapter, report);
    expect(fetch).not.toHaveBeenCalled();
    expect(report).not.toHaveBeenCalled();
  });

  it('fetches the verified same-site persisted query and reports the result through the quota channel', async () => {
    const resetAt = Date.now() + 3_600_000;
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(queryBody([
      { poolType: 'GXU_WEEKLY', percentageUsed: 0.148675, gxu: { windowRefreshesAt: new Date(resetAt).toISOString() } },
    ])));
    const report = vi.fn();
    await handleQuotaRefresh({ origin, source, data: command }, source, page, fetch, adapter, report);
    expect(fetch).toHaveBeenCalledOnce();
    const [input, init] = fetch.mock.calls[0]!;
    const url = new URL(input.toString());
    expect(url.origin + url.pathname).toBe(`${origin}/u/1${queryPath}`);
    expect([...url.searchParams.keys()].sort()).toEqual(['query_signature', 'variables']);
    expect(JSON.parse(url.searchParams.get('variables') ?? '')).toMatchObject({ includeUsageLimits: true,
      g1Request: { entrypoints: expect.any(Array) }, workspaceRequest: { recommendationsForSurfaceRequests: expect.any(Array) } });
    expect(init).toMatchObject({ credentials: 'same-origin', redirect: 'error', signal: expect.any(AbortSignal) });
    expect(report).toHaveBeenCalledWith(expect.objectContaining({ type: 'quota', requestId, account: '1',
      quota: { weekly: { percentUsed: 14.8675, resetAt } } }));
    expect(captureMessageSchema.safeParse(report.mock.calls[0]?.[0]).success).toBe(true);
  });

  it('reports a body with GraphQL errors and absent limits as a scoped failure', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response('[{"data":null,"errors":[{"message":"private"}]}]'));
    const report = vi.fn();
    await handleQuotaRefresh({ origin, source, data: command }, source, page, fetch, adapter, report);
    expect(report).toHaveBeenCalledWith(expect.objectContaining({
      type: 'quota', requestId, account: '1', quota: null, error: { code: 'PARSE_FAILED', message: expect.any(String) },
    }));
    expect(JSON.stringify(report.mock.calls)).not.toContain('private');
  });

  it('separates accounts and enforces shared cooldown and the in-flight grant', () => {
    const gate = createQuotaRefreshGate();
    expect(gate.claim('1', 'automatic', 'a', 100_000)).toBe(true);
    expect(gate.claim('2', 'manual', 'b', 100_000)).toBe(true);
    expect(gate.claim('1', 'manual', 'c', 106_000)).toBe(false);
    gate.release('1', 'c');
    expect(gate.claim('1', 'manual', 'c', 106_000)).toBe(false);
    gate.release('1', 'a');
    expect(gate.claim('1', 'manual', 'c', 105_999)).toBe(false);
    expect(gate.claim('1', 'manual', 'c', 106_000)).toBe(true);
    gate.release('1', 'c');
    expect(gate.claim('1', 'automatic', 'd', 120_999)).toBe(false);
    expect(gate.claim('1', 'automatic', 'd', 121_000)).toBe(true);
    expect(gate.claim('2', 'manual', 'e', 121_000)).toBe(true);
  });
});

it('signals only first-party processSession POST completion without inspecting the body', () => {
  class PageRequest extends EventTarget {
    status = 200;
    open() {}
    send() { this.dispatchEvent(new Event('loadend')); }
    get responseText(): string { throw new Error('private response body'); }
  }
  const report = vi.fn();
  watchProcessSession(PageRequest.prototype as unknown as XMLHttpRequest, () => `${origin}/u/1/app`, report);
  const xhr = new PageRequest() as unknown as XMLHttpRequest;
  const session = 'https://geminiweb-pa.clients6.google.com/v1/processSession?authuser=1';
  xhr.open('GET', session);
  xhr.send();
  xhr.open('POST', 'https://example.com/v1/processSession');
  xhr.send();
  expect(report).not.toHaveBeenCalled();
  xhr.open('POST', session);
  xhr.send('private prompt');
  expect(report).toHaveBeenCalledExactlyOnceWith({ channel: CAPTURE_CHANNEL, type: 'sessionComplete', account: '1' });
});

describe('RPC debug diagnostics', () => {
  const quotaEndpoint = `${origin}/u/2468/_/BardChatUi/data/batchexecute?rpcids=qpEbW&account=private-account`;
  const generationPayload = {
    conversationId: 'c_private-conversation', responseId: 'r_private-response', modelVersion: 'gemini-3.8-flash',
    text: 'private prompt and reply', 'private.email@example.com': 'private cookie',
    usageMetadata: { promptTokenCount: 13579, candidatesTokenCount: 86420, thoughtsTokenCount: 64280 },
  };
  const generationWire = JSON.stringify([['wrb.fr', 'private-rpc-id', JSON.stringify(generationPayload)]]);

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  async function loadPage(flag: string | null) {
    let value = flag;
    const log = vi.spyOn(console, 'debug').mockImplementation(() => {});
    const getItem = vi.fn((key: string) => key === 'gemini-token-lens:debug' ? value : null);
    let response: Response;
    let report: ReturnType<typeof Promise.withResolvers<unknown>>;
    const page = { fetch: async (_url: string) => response, localStorage: { getItem }, location: { href: `${origin}/app` },
      addEventListener: vi.fn(),
      postMessage: (message: unknown) => report.resolve(message) };
    vi.stubGlobal('XMLHttpRequest', class {});
    vi.stubGlobal('window', page);
    vi.stubGlobal('document', { baseURI: origin });
    vi.resetModules();
    await import('../src/content/main');
    return {
      log, getItem,
      setFlag: (newFlag: string | null) => { value = newFlag; },
      async capture(url: string, wire: string) {
        response = new Response(wire);
        report = Promise.withResolvers<unknown>();
        expect(await page.fetch(url)).toBe(response);
        return report.promise;
      },
    };
  }

  it.each([null, '0', 'true', '01', ' 1'])('keeps diagnostics off when the page starts with %s', async flag => {
    const page = await loadPage(flag);
    const parse = vi.spyOn(JSON, 'parse');
    page.setFlag('1');
    await expect(page.capture(endpoint, generationWire)).resolves.toMatchObject({ type: 'usage' });
    expect(parse).toHaveBeenCalledTimes(2);
    expect(page.getItem.mock.calls).toEqual([['gemini-token-lens:debug']]);
    expect(page.log).not.toHaveBeenCalled();
  });

  it('logs one redacted structural summary for generation and for quota', async () => {
    const page = await loadPage('1');
    const resetSeconds = Math.floor(Date.now() / 1000) + 3600;
    const rows = [
      [[1, 2], 1, 31.385, [resetSeconds, 123_456_789]],
      [[987_654_321, 7, 'private quota kind'], 9, '72', [resetSeconds], 'private quota note'],
    ];
    const quotaWire = JSON.stringify([['wrb.fr', 'private-batch-rpc', null],
      ['wrb.fr', 'qpEbW', JSON.stringify([rows])]]);
    await expect(page.capture(endpoint, generationWire)).resolves.toMatchObject({ type: 'usage' });
    await expect(page.capture(quotaEndpoint, quotaWire)).resolves.toMatchObject({ type: 'quota' });

    expect(page.log).toHaveBeenCalledTimes(2);
    const [generation, quota] = page.log.mock.calls.map(([, summary]) => summary);
    expect(generation).toMatchObject({ rpc: 'StreamGenerate', samples: [{ type: 'object', fields: {
      conversationId: { type: 'string' }, usageMetadata: { type: 'object', fields: {
        promptTokenCount: { type: 'number' }, thoughtsTokenCount: { type: 'number' }, candidatesTokenCount: { type: 'number' },
      } },
    } }] });
    expect(quota).toEqual({ rpc: 'qpEbW', samples: [{ type: 'array', length: 1, items: [
      { type: 'array', length: 2, items: [
        { type: 'array', length: 4, items: [
          { type: 'array', length: 2, items: [{ type: 'number' }, { type: 'number', value: 2 }] },
          { type: 'number', value: 1 }, { type: 'number', value: 31.385 },
          { type: 'array', length: 2, items: [
            { type: 'number', value: resetSeconds }, { type: 'number', value: 123_456_789 },
          ] },
        ] },
        { type: 'array', length: 5, items: [
          { type: 'array', length: 3, items: [{ type: 'number' }, { type: 'number', value: 7 }, { type: 'string' }] },
          { type: 'number', value: 9 }, { type: 'string' },
          { type: 'array', length: 1, items: [{ type: 'number', value: resetSeconds }] }, { type: 'string' },
        ] },
      ] },
    ] }] });
    const logged = JSON.stringify(page.log.mock.calls);
    for (const secret of ['private', origin, 'gemini-3.8-flash', '"2468"']) {
      expect(logged).not.toContain(secret);
    }
    expect(JSON.stringify(generation)).not.toMatch(/13579|86420|64280/);
  });

  it('describes allowlisted generation fields in late array slots', async () => {
    const page = await loadPage('1');
    const quotaLikeRows = [[[null, 2], 1, 57.625, [1_912_345_678]]];
    const payload = [quotaLikeRows, ...Array.from({ length: 4 }, () => Array(20).fill('private filler')),
      ...Array(16).fill(null), { result: generationPayload }];
    const wire = JSON.stringify([['wrb.fr', null, JSON.stringify(payload)]]);
    await expect(page.capture(endpoint, wire)).resolves.toMatchObject({ type: 'usage' });

    expect(page.log).toHaveBeenCalledTimes(1);
    const summary = page.log.mock.calls[0]?.[1];
    const fields = 'samples.0.items.21.fields.result.fields';
    expect(summary).toHaveProperty(`${fields}.usageMetadata.fields.promptTokenCount`, { type: 'number' });
    expect(summary).toHaveProperty(`${fields}.text`, { type: 'string' });
    expect(summary).toHaveProperty('samples.0.items.0.items.0.items.2', { type: 'number' });
    expect(JSON.stringify(summary)).not.toMatch(/private|13579/);
  });


  it('logs only allowlisted fields in the GraphQL quota pool summary', async () => {
    const page = await loadPage('1');
    const reset = new Date(Date.now() + 3600_000).toISOString();
    const wire = queryBody([{ poolType: 'GXU_FIVE_HOURLY', percentageUsed: 0.14,
      gxu: { windowRefreshesAt: reset, id: 'private-reset-id' }, account: 'private-account' }]);
    await expect(page.capture(`${origin}/u/2468${queryPath}${queryFlag}`, wire)).resolves.toMatchObject({ type: 'quota' });

    expect(page.log).toHaveBeenCalledExactlyOnceWith('[Gemini Token Lens] RPC response structure', {
      rpc: 'executeQuery', samples: [{ type: 'array', length: 1, items: [{ type: 'object', fields: {
        poolType: { type: 'string' }, percentageUsed: { type: 'number' }, windowRefreshesAt: { type: 'string' },
      } }] }],
    });
    expect(JSON.stringify(page.log.mock.calls)).not.toMatch(/private|2468|https?:/);
  });

  it('stops logging after the flag is removed', async () => {
    const page = await loadPage('1');
    await page.capture(endpoint, generationWire);
    page.setFlag(null);
    await page.capture(endpoint, generationWire);
    expect(page.log).toHaveBeenCalledTimes(1);
  });

  it('skips diagnostics for unrelated batch RPCs', async () => {
    const page = await loadPage('1');
    await expect(page.capture(`${origin}/_/BardChatUi/data/batchexecute?rpcids=other`, generationWire))
      .resolves.toMatchObject({ type: 'usage' });
    expect(page.log).not.toHaveBeenCalled();
  });

  it('keeps the first and last generation samples and bounds wide arrays', async () => {
    const page = await loadPage('1');
    const frames = [[null], [0, 1], { ...generationPayload, candidates: Array(100).fill('private text') }]
      .map(payload => ['wrb.fr', null, JSON.stringify(payload)]);
    await page.capture(endpoint, JSON.stringify(frames));
    const summaries = page.log.mock.calls.map(([, summary]) => summary);
    expect(summaries).toMatchObject([{ samples: [{ type: 'array', length: 1 }, { type: 'object', fields: {
      candidates: { type: 'array', length: 100, items: Array(24).fill({ type: 'string' }) },
    } }] }]);
  });

  it('preserves a parse failure even if the page console throws', async () => {
    const page = await loadPage('1');
    page.log.mockImplementationOnce(() => { throw new Error('console override'); });
    await expect(page.capture(endpoint, '{{')).resolves.toMatchObject({
      type: 'error', code: 'PARSE_FAILED', message: 'StreamGenerate: RPC response contains invalid JSON',
    });
    expect(page.log.mock.calls.map(([, summary]) => summary)).toEqual([
      { rpc: 'StreamGenerate', samples: [{ type: 'string' }] },
    ]);
  });

  it('summarizes malformed target payload types and preserves capture errors', async () => {
    const page = await loadPage('1');
    const quotaWire = JSON.stringify([['wrb.fr', 'qpEbW', '{secret-quota-payload']]);
    const generationWire = JSON.stringify([['wrb.fr', null, '{secret-generation-payload']]);
    await expect(page.capture(quotaEndpoint, quotaWire)).resolves.toMatchObject({ type: 'quota', account: '2468',
      quota: null, error: { code: 'PARSE_FAILED', message: 'batchexecute: qpEbW payload contains invalid JSON' },
    });
    await expect(page.capture(endpoint, generationWire)).resolves.toMatchObject({ type: 'error', code: 'PARSE_FAILED',
      message: 'StreamGenerate: wrb.fr payload contains invalid JSON',
    });
    expect(page.log.mock.calls.map(([, summary]) => summary)).toEqual([
      { rpc: 'qpEbW', samples: [{ type: 'string' }] }, { rpc: 'StreamGenerate', samples: [{ type: 'string' }] },
    ]);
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
