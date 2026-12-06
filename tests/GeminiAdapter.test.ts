import { describe, expect, it } from 'vitest';
import { GeminiAdapter } from '../src/adapters/GeminiAdapter';

const timestamp = 1_800_000_000_000;
const identity = { conversationId: 'c_abc', responseId: 'r_def', modelVersion: 'gemini-3.8-flash' };
const adapter = new GeminiAdapter();

function frame(payload: unknown, rpcId: string | null = null) {
  const json = `\n${JSON.stringify([['wrb.fr', rpcId, JSON.stringify(payload)]])}\n`;
  return `${json.length}${json}`;
}

describe('GeminiAdapter', () => {
  it('identifies first-party endpoints, including account-scoped URLs', () => {
    expect(adapter.matchEndpoint(new URL('https://gemini.google.com/u/1/_/BardChatUi/data/assistant.lamda.BardFrontendService/StreamGenerate'))).toEqual({ endpoint: 'StreamGenerate', required: true });
    expect(adapter.matchEndpoint(new URL('https://gemini.google.com/_/BardChatUi/data/batchexecute?rpcids=abc'))).toEqual({ endpoint: 'batchexecute', required: false });
    expect(adapter.matchEndpoint(new URL('https://gemini.google.com/_/BardChatUi/data/batchexecute?rpcids=MaZiqc%2CqpEbW'))).toEqual({ endpoint: 'batchexecute', required: true });
    expect(adapter.matchEndpoint(new URL('https://example.com/_/BardChatUi/data/batchexecute'))).toBeNull();
    expect(adapter.matchEndpoint(new URL('https://gemini.google.com/_/BardChatUi/data/StreamGenerateV2'))).toEqual({ endpoint: 'changed', required: true });
  });

  it('extracts exact usage from a Unicode stream with a final accounting frame', () => {
    const wire = `)]}'\n\n${frame([null, ['c_abc', 'r_def'], '你好 🌱'])}${frame({
      modelVersion: identity.modelVersion,
      usageMetadata: { promptTokenCount: 80, candidatesTokenCount: 20, totalTokenCount: 100 },
    })}`;
    expect(adapter.parse('StreamGenerate', wire, timestamp).turns).toEqual([{
      conversationId: 'abc', turnId: 'r_def', timestamp, model: 'gemini-3.8-flash',
      inputTokens: 80, thinkingTokens: 0, outputTokens: 20, contextLimit: null,
    }]);
  });

  it('uses final cumulative usage rather than adding intermediate frames', () => {
    const wire = `)]}'\n${frame({
      ...identity, usageMetadata: { promptTokenCount: 80 },
    })}${frame({
      result: { ...identity, contextLimit: 900, usageMetadata: {
        promptTokenCount: 80, candidatesTokenCount: 20, thoughtsTokenCount: 30, totalTokenCount: 130,
      } },
    })}`;
    expect(adapter.parse('StreamGenerate', wire, timestamp).turns).toEqual([{
      conversationId: 'abc', turnId: 'r_def', timestamp, model: 'gemini-3.8-flash',
      inputTokens: 80, thinkingTokens: 30, outputTokens: 20, contextLimit: 900,
    }]);
  });

  it('accepts byte-counted Unicode batchexecute frames and a normal transport trailer', () => {
    const payload = { ...identity, text: '你好 🌱', usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5, thoughtsTokenCount: 1 } };
    const json = `\n${JSON.stringify([['wrb.fr', 'usage', JSON.stringify(payload)], ['e', 4, null, null, 643]])}\n`;
    const byteLength = new TextEncoder().encode(json).length;
    expect(adapter.parse('batchexecute', `)]}'\n${byteLength}${json}`, timestamp).turns).toMatchObject([
      { inputTokens: 10, outputTokens: 5, thinkingTokens: 1 },
    ]);
  });

  it('extracts nested RPC accounting without treating unrelated valid RPCs as turns', () => {
    const list = frame([[[['c_old', 'name']]]], 'MaZiqc');
    const usage = frame({ result: [[{ ...identity, usageMetadata: {
      promptTokenCount: 8, thoughtsTokenCount: 3, candidatesTokenCount: 0,
    } }]] }, 'usage');
    expect(adapter.parse('batchexecute', `)]}'\n${list}`, timestamp)).toEqual({ turns: [] });
    expect(adapter.parse('batchexecute', `)]}'\n${list}${usage}`, timestamp).turns).toMatchObject([
      { inputTokens: 8, thinkingTokens: 3, outputTokens: 0 },
    ]);
  });

  it('ignores empty acknowledgements, invalid non-target payloads and history turn IDs in a batch', () => {
    const wire = JSON.stringify([
      ['wrb.fr', 'ESY5D', null], ['wrb.fr', 'other', '{invalid'], ['wrb.fr', 'other'],
      ['wrb.fr', 'other', JSON.stringify({ responseId: 'trace-id' })],
      ['wrb.fr', 'hNvQHb', JSON.stringify([null, ['c_history', 'r_history']])], ['e', 4, null, null, 643],
    ]);
    expect(adapter.parse('batchexecute', wire, timestamp)).toEqual({ turns: [] });
    expect(adapter.parse('batchexecute', 'not a batch', timestamp)).toEqual({ turns: [] });
  });

  it('ignores turn identities without usage metadata in ordinary mutation RPCs', () => {
    const title = frame([null, ['c_abc', 'r_def'], 'Updated title'], 'MUAZcd');
    const feedback = frame({ result: identity }, 'feedback');
    expect(adapter.parse('batchexecute', `${title}${feedback}`, timestamp)).toEqual({ turns: [] });
  });

  it('reads compute windows by unit in qpEbW with exact percentage and millisecond reset times', () => {
    const quota = frame([[
      [[1, 2], 2, 0, [1_800_518_400]],
      [[1, 4], 1, 77, [1_800_001_000]],
      [[1, 2], 1, 37.125, [1_800_003_600, 234_567_891]],
    ]], 'qpEbW');
    expect(adapter.parse('batchexecute', quota, timestamp, true)).toEqual({ turns: [], quota: {
      window5h: { percentUsed: 37.125, resetAt: 1_800_003_600_234 },
      weekly: { percentUsed: 0, resetAt: 1_800_518_400_000 },
    } });
  });

  it('preserves a single weekly window that is about to reset and ignores unavailable quota', () => {
    const weekly = frame([[[[1, 2], 2, 99.4, [1_800_000_020]]]], 'qpEbW');
    expect(adapter.parse('batchexecute', weekly, timestamp).quota).toEqual({
      weekly: { percentUsed: 99.4, resetAt: 1_800_000_020_000 },
    });
    expect(adapter.parse('batchexecute', '[["wrb.fr","qpEbW",null]]', timestamp, true).quota).toBeNull();
    expect(adapter.parse('batchexecute', frame([[]], 'qpEbW'), timestamp).quota).toBeNull();
    expect(adapter.parse('batchexecute', frame([], 'qpEbW'), timestamp).quota).toBeNull();
    expect(adapter.parse('batchexecute', frame([[[[1, 2], 9, 10, [1_800_000_020]]]], 'qpEbW'), timestamp).quota).toBeNull();
  });

  it('retains a five-hour quota when the local clock is 90 seconds behind', () => {
    const quota = frame([[[[1, 2], 1, 22, [1_800_018_090]]]], 'qpEbW');
    expect(adapter.parse('batchexecute', quota, timestamp).quota).toEqual({
      window5h: { percentUsed: 22, resetAt: 1_800_018_090_000 },
    });
  });

  it('withholds a five-hour readout when the reported reset exceeds the six-hour tolerance', () => {
    const quota = frame([[[[1, 2], 1, 22, [1_800_021_601]], [[1, 2], 2, 28, [1_800_000_020]]]], 'qpEbW');
    expect(adapter.parse('batchexecute', quota, timestamp).quota).toEqual({
      weekly: { percentUsed: 28, resetAt: 1_800_000_020_000 },
    });
  });

  it.each([
    ['[["wrb.fr","qpEbW","{bad JSON"]]', /qpEbW/],
    ['[["wrb.fr","qpEbW"]]', /qpEbW/],
    ['[["wrb.fr","ESY5D",null]]', /qpEbW/],
    [frame([[[[1, 2], 1, null, [1_800_003_600]]]], 'qpEbW'), /percentUsed/],
    [frame([[[[1, 2], 1, 20, [1_800_003_600, -1]]]], 'qpEbW'), /reset/],
  ] as const)('reports malformed target quota responses', (body, pattern) => {
    expect(() => adapter.parse('batchexecute', body, timestamp, true)).toThrow(expect.objectContaining({
      code: 'PARSE_FAILED', message: expect.stringMatching(pattern),
    }));
  });

  it.each([
    ['StreamGenerate', `)]}'\n53\n[["wrb.fr"]]`, /frame 1/i],
    ['StreamGenerate', frame([null, ['c_abc', 'r_def'], 'text only']), /usageMetadata/],
    ['batchexecute', frame({ ...identity, usageMetadata: null }, 'usage'), /usageMetadata/],
    ['StreamGenerate', frame({ ...identity, usageMetadata: { candidatesTokenCount: 7 } }), /promptTokenCount/],
    ['StreamGenerate', frame({ ...identity, usageMetadata: { promptTokenCount: 80, candidatesTokenCount: 20, totalTokenCount: 120 } }), /thoughtsTokenCount/],
    ['StreamGenerate', frame({ conversationId: 'abc', responseId: 'r_def', usageMetadata: {
      promptTokenCount: 7, thoughtsTokenCount: 0, candidatesTokenCount: 5,
    } }), /modelVersion/],
    ['StreamGenerate', frame(identity) + frame({ conversationId: 'c_other', responseId: 'r_other', usageMetadata: {
      promptTokenCount: 7, thoughtsTokenCount: 0, candidatesTokenCount: 5,
    } }), /modelVersion/],
  ] as const)('reports PARSE_FAILED for malformed %s payloads', (endpoint, body, message) => {
    expect(() => adapter.parse(endpoint, body, timestamp)).toThrow(expect.objectContaining({
      code: 'PARSE_FAILED', message: expect.stringMatching(message),
    }));
  });
});
