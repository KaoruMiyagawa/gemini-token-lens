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
    expect(adapter.matchEndpoint(new URL('https://gemini.google.com/u/1/_/BardChatUi/data/assistant.lamda.BardFrontendService/StreamGenerate'))).toBe('StreamGenerate');
    expect(adapter.matchEndpoint(new URL('https://gemini.google.com/_/BardChatUi/data/batchexecute?rpcids=abc'))).toBe('batchexecute');
    expect(adapter.matchEndpoint(new URL('https://example.com/_/BardChatUi/data/batchexecute'))).toBeNull();
    expect(adapter.matchEndpoint(new URL('https://gemini.google.com/_/BardChatUi/data/StreamGenerateV2'))).toBe('changed');
  });

  it('extracts exact usage from a Unicode stream with a final accounting frame', () => {
    const wire = `)]}'\n\n${frame([null, ['c_abc', 'r_def'], '你好 🌱'])}${frame({
      modelVersion: identity.modelVersion,
      usageMetadata: { promptTokenCount: 80, candidatesTokenCount: 20, totalTokenCount: 100 },
    })}`;
    expect(adapter.parse('StreamGenerate', wire, timestamp)).toEqual([{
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
    expect(adapter.parse('StreamGenerate', wire, timestamp)).toEqual([{
      conversationId: 'abc', turnId: 'r_def', timestamp, model: 'gemini-3.8-flash',
      inputTokens: 80, thinkingTokens: 30, outputTokens: 20, contextLimit: 900,
    }]);
  });

  it('accepts byte-counted Unicode batchexecute frames and a normal transport trailer', () => {
    const payload = { ...identity, text: '你好 🌱', usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5, thoughtsTokenCount: 1 } };
    const json = `\n${JSON.stringify([['wrb.fr', 'usage', JSON.stringify(payload)], ['e', 4, null, null, 643]])}\n`;
    const byteLength = new TextEncoder().encode(json).length;
    expect(adapter.parse('batchexecute', `)]}'\n${byteLength}${json}`, timestamp)).toMatchObject([
      { inputTokens: 10, outputTokens: 5, thinkingTokens: 1 },
    ]);
  });

  it('extracts nested RPC accounting without treating unrelated valid RPCs as turns', () => {
    const list = frame([[[['c_old', 'name']]]], 'MaZiqc');
    const usage = frame({ result: [[{ ...identity, usageMetadata: {
      promptTokenCount: 8, thoughtsTokenCount: 3, candidatesTokenCount: 0,
    } }]] }, 'usage');
    expect(adapter.parse('batchexecute', `)]}'\n${list}`, timestamp)).toEqual([]);
    expect(adapter.parse('batchexecute', `)]}'\n${list}${usage}`, timestamp)).toMatchObject([
      { inputTokens: 8, thinkingTokens: 3, outputTokens: 0 },
    ]);
  });

  it.each([
    ['StreamGenerate', `)]}'\n53\n[["wrb.fr"]]`, /frame 1/i],
    ['batchexecute', '[["wrb.fr","rpc","{bad JSON"]]', /wrb\.fr/i],
    ['batchexecute', '[["wrb.fr","rpc"]]', /wrb\.fr/i],
    ['StreamGenerate', frame([null, ['c_abc', 'r_def'], 'text only']), /usageMetadata/],
    ['batchexecute', frame([null, ['c_abc', 'r_def'], 'text only'], 'rpc'), /usageMetadata/],
    ['batchexecute', frame({ result: identity }, 'rpc'), /usageMetadata/],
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
