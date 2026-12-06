import type { CaptureResult, CapturedQuota, CapturedTurn, SiteAdapter } from './SiteAdapter';

type GeminiEndpoint = 'StreamGenerate' | 'batchexecute';
type WireContext = {
  conversationId?: unknown;
  turnId?: unknown;
  model?: unknown;
  contextLimit?: unknown;
};
type UsageRecord = { kind: 'usage'; metadata: unknown; context: WireContext };

export const GEMINI_ORIGIN = 'https://gemini.google.com';
const quotaRpc = 'qpEbW';
// History RPCs can contain the same c_/r_ IDs as a generation response.
const historyRpcs = new Set(['MaZiqc', 'hNvQHb', 'EqPOKe']);

export function geminiConversationId(pathname: string): string | null {
  return /^\/(?:u\/\d+\/)?app\/([\w-]+)\/?$/.exec(pathname)?.[1] ?? null;
}

export function geminiAccountId(url: URL): string | undefined {
  return /^\/u\/(\d+)(?:\/|$)/.exec(url.pathname)?.[1] ?? /^(\d+)$/.exec(url.searchParams.get('authuser') ?? '')?.[1];
}

export function isGeminiQuotaRequest(url: URL): boolean {
  return ['rpcids', 'rpcid'].some(key => url.searchParams.getAll(key)
    .some(ids => ids.split(',').some(id => id.trim() === quotaRpc)));
}

export class GeminiAdapter implements SiteAdapter<GeminiEndpoint> {
  readonly platform = 'gemini';

  matchEndpoint(url: URL): ReturnType<SiteAdapter<GeminiEndpoint>['matchEndpoint']> {
    if (url.origin !== GEMINI_ORIGIN || !url.pathname.includes('/_/BardChatUi/data/')) return null;
    const name = url.pathname.split('/').at(-1) ?? '';
    if (name === 'StreamGenerate') return { endpoint: name, required: true };
    const quotaRequested = isGeminiQuotaRequest(url);
    if (name === 'batchexecute') return { endpoint: name, required: quotaRequested };
    if (/^StreamGenerate[\w.-]+$/i.test(name) || (quotaRequested && /^batchexecute[\w.-]+$/i.test(name))) {
      return { endpoint: 'changed', required: true };
    }
    return null;
  }

  parse(endpoint: GeminiEndpoint, body: string, timestamp: number, required = false): CaptureResult {
    const stream = endpoint === 'StreamGenerate';
    let confirmed = stream || required;
    let readingQuota = false;
    let quota: CaptureResult['quota'];
    try {
      const records = new Map<string, UsageRecord>();
      let streamContext: WireContext = {};
      let rpcCount = 0;
      for (const document of readFrames(body)) {
        for (const row of rpcRows(document, stream)) {
          if (row[0] !== 'wrb.fr') continue;
          rpcCount++;
          if (!stream && row[1] === quotaRpc) {
            confirmed = true;
            readingQuota = true;
            const reading = row[2] === null ? null : readQuota(readRpcPayload(row[2], quotaRpc), timestamp);
            quota = reading === null ? quota ?? null : { ...quota, ...reading };
            readingQuota = false;
            continue;
          }
          if (!stream && typeof row[1] === 'string' && historyRpcs.has(row[1])) continue;
          const payload = stream ? readRpcPayload(row[2], 'wrb.fr') : readUnclassifiedPayload(row[2]);

          const inherited = streamContext;
          if (stream) streamContext = readContext(payload, inherited);
          let generation = false;
          let hasUsage = false;
          for (const record of scanPayload(payload, inherited)) {
            confirmed = true;
            if (record.kind === 'generation') {
              generation = true;
              continue;
            }
            const { conversationId, turnId } = turnIdentity(record.context);
            records.set(`${conversationId}:${turnId}`, record);
            hasUsage = true;
          }
          if (!stream && generation && !hasUsage) {
            throw new Error('Generation RPC is missing usageMetadata');
          }
        }
      }
      if (stream && rpcCount === 0) throw new Error('Response is missing a wrb.fr RPC result');
      if (stream && records.size === 0) throw new Error('Generation response is missing usageMetadata');
      if (!stream && required && quota === undefined) throw new Error('Response is missing the qpEbW RPC result');
      const turns = [...records.values()].map(({ metadata, context }) => readUsage(metadata, context, timestamp));
      return quota === undefined ? { turns } : { turns, quota };
    } catch (cause) {
      if (!confirmed) return { turns: [] };
      throw Object.assign(new Error(`${endpoint}: ${errorMessage(cause)}`, { cause }), {
        code: 'PARSE_FAILED' as const, quotaFailure: readingQuota || (!stream && required && quota === undefined),
      });
    }
  }
}

export function errorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseJson(json: string, label: string): unknown {
  try {
    return JSON.parse(json);
  } catch (cause) {
    // Native JSON errors can quote private response text.
    throw new Error(`${label} contains invalid JSON`, { cause });
  }
}

function readRpcPayload(value: unknown, rpc: string): unknown {
  if (typeof value !== 'string') throw new Error(`${rpc} payload is missing or is not a JSON string`);
  const payload = parseJson(value, `${rpc} payload`);
  if (!Array.isArray(payload) && !isRecord(payload)) throw new Error(`${rpc} payload must be an object or array`);
  return payload;
}

function readUnclassifiedPayload(value: unknown): unknown {
  if (typeof value !== 'string') return undefined;
  try {
    return JSON.parse(value);
  } catch {
    // An opaque, unrecognized RPC has no reliable generation signal.
    return undefined;
  }
}

function readQuota(payload: unknown, timestamp: number): CapturedQuota {
  if (!Array.isArray(payload)) throw new Error('qpEbW payload is missing its quota rows');
  if (payload.length === 0 || payload[0] === null) return null;
  if (!Array.isArray(payload[0])) throw new Error('qpEbW payload has invalid quota rows');
  const quota: NonNullable<CapturedQuota> = {};
  for (const row of payload[0]) {
    if (!Array.isArray(row) || !Array.isArray(row[0]) || row[0][1] !== 2) continue;
    if (!Number.isInteger(row[1])) throw new Error('qpEbW compute row has an invalid window unit');
    const window = row[1] === 1 ? 'window5h' : row[1] === 2 ? 'weekly' : null;
    if (window === null) continue;
    const percentUsed: unknown = row[2];
    if (typeof percentUsed !== 'number' || !Number.isFinite(percentUsed) || percentUsed < 0 || percentUsed > 100) {
      throw new Error(`qpEbW ${window} has an invalid percentUsed`);
    }
    if (row[3] === null) continue;
    if (!Array.isArray(row[3])) throw new Error(`qpEbW ${window} is missing its reset timestamp`);
    const [seconds, nanos = 0] = row[3];
    if (!Number.isSafeInteger(seconds) || seconds < 0 || seconds > 8_640_000_000_000 ||
        !Number.isInteger(nanos) || nanos < 0 || nanos >= 1_000_000_000) {
      throw new Error(`qpEbW ${window} has an invalid reset timestamp`);
    }
    if (seconds === 0) continue;
    const resetAt = seconds * 1000 + Math.floor(nanos / 1_000_000);
    if (resetAt > 8_640_000_000_000_000) throw new Error(`qpEbW ${window} has an invalid reset timestamp`);
    // A reset farther away cannot be a five-hour window, even if the unit changes upstream.
    if (window === 'window5h' && resetAt - timestamp > 5 * 3_600_000) continue;
    quota[window] = { percentUsed, resetAt };
  }
  return quota.window5h || quota.weekly ? quota : null;
}

function* readFrames(body: string): Generator<unknown> {
  const text = body.trimStart().replace(/^\)\]\}'(?:\r?\n|$)/, '').trimStart();
  if (!text) throw new Error('Empty RPC response');
  if (!/^\d/.test(text)) {
    try {
      yield parseJson(text, 'RPC response');
    } catch (cause) {
      const lines = text.trim().split(/\r?\n/).map(line => line.trim()).filter(Boolean);
      if (lines.length < 2 || !lines.every(line => line.startsWith('['))) throw cause;
      for (const [index, line] of lines.entries()) yield parseJson(line, `RPC line ${index + 1}`);
    }
    return;
  }

  try {
    yield* [...readLengthFrames(text, false)];
  } catch (utf16Error) {
    try {
      yield* [...readLengthFrames(text, true)];
    } catch (utf8Error) {
      throw new Error(errorMessage(utf16Error), { cause: utf8Error });
    }
  }
}

function* readLengthFrames(text: string, utf8: boolean): Generator<unknown> {
  const lengthMarker = /\s*(\d+)(?=\r?\n)/y;
  let cursor = 0;
  let index = 0;
  while (cursor < text.length && /\S/.test(text.slice(cursor))) {
    lengthMarker.lastIndex = cursor;
    const match = lengthMarker.exec(text);
    const length = Number(match?.[1]);
    const start = lengthMarker.lastIndex;
    index++;
    if (!Number.isSafeInteger(length) || length <= 0 || length > (text.length - start) * 3) {
      throw new Error(`RPC frame ${index} has an invalid or truncated length`);
    }
    // The counted frame includes the newline before the JSON.
    const end = utf8 ? endOfUtf8Frame(text, start, length) : start + length;
    if (end < 0 || end > text.length) {
      throw new Error(`RPC frame ${index} has an invalid or truncated length`);
    }
    yield parseJson(text.slice(start, end), `RPC frame ${index}`);
    cursor = end;
  }
}

function endOfUtf8Frame(text: string, start: number, length: number): number {
  let index = start;
  let remaining = length;
  while (remaining > 0 && index < text.length) {
    const point = text.codePointAt(index)!;
    remaining -= point < 0x80 ? 1 : point < 0x800 ? 2 : point < 0x10000 ? 3 : 4;
    index += point < 0x10000 ? 1 : 2;
  }
  return remaining === 0 ? index : -1;
}

function* rpcRows(node: unknown, strict: boolean): Generator<unknown[]> {
  if (!Array.isArray(node) || node.length === 0) {
    if (strict) throw new Error('RPC envelope must be a nonempty array');
    return;
  }
  if (typeof node[0] === 'string') {
    if (strict && !['wrb.fr', 'di', 'af.httprm', 'e'].includes(node[0])) throw new Error('Unknown RPC envelope record');
    yield node;
    return;
  }
  for (const child of node) yield* rpcRows(child, strict);
}

function readContext(node: unknown, parent: WireContext): WireContext {
  if (Array.isArray(node)) {
    const ids: unknown = node[1];
    if (Array.isArray(ids) && typeof ids[0] === 'string' && ids[0].startsWith('c_') &&
        typeof ids[1] === 'string' && ids[1].startsWith('r_')) {
      return mergeContext(parent, { conversationId: ids[0], turnId: ids[1] });
    }
  }
  if (!isRecord(node)) return parent;
  const own: WireContext = {};
  if (Object.hasOwn(node, 'conversationId')) own.conversationId = node.conversationId;
  if (Object.hasOwn(node, 'turnId') || Object.hasOwn(node, 'responseId')) {
    own.turnId = Object.hasOwn(node, 'turnId') ? node.turnId : node.responseId;
  }
  if (Object.hasOwn(node, 'modelVersion') || Object.hasOwn(node, 'model')) {
    own.model = Object.hasOwn(node, 'modelVersion') ? node.modelVersion : node.model;
  }
  if (Object.hasOwn(node, 'contextLimit')) own.contextLimit = node.contextLimit;
  return mergeContext(parent, own);
}

function mergeContext(parent: WireContext, own: WireContext): WireContext {
  const normalize = (id: unknown) => typeof id === 'string' ? id.replace(/^c_/, '') : id;
  const newConversation = own.conversationId !== undefined && parent.conversationId !== undefined &&
    normalize(own.conversationId) !== normalize(parent.conversationId);
  const newTurn = own.turnId !== undefined && parent.turnId !== undefined && own.turnId !== parent.turnId;
  if (newConversation) return own;
  if (newTurn) return { conversationId: parent.conversationId, ...own };
  return { ...parent, ...own };
}

function* scanPayload(node: unknown, parent: WireContext): Generator<UsageRecord | { kind: 'generation' }> {
  const context = readContext(node, parent);
  if (Array.isArray(node)) {
    if (context !== parent && context.turnId !== undefined) yield { kind: 'generation' };
    for (const child of node) yield* scanPayload(child, context);
  } else if (isRecord(node)) {
    if (Object.hasOwn(node, 'usageMetadata')) {
      yield { kind: 'usage', metadata: node.usageMetadata, context };
    } else {
      const turnId = node.turnId ?? node.responseId;
      const model = node.modelVersion ?? node.model;
      if (typeof node.conversationId === 'string' && typeof turnId === 'string' &&
          (turnId.startsWith('r_') || (typeof model === 'string' && /^(?:models\/)?gemini-/.test(model)))) {
        yield { kind: 'generation' };
      }
      for (const [key, child] of Object.entries(node)) {
        if (key !== 'candidates' && key !== 'content' && key !== 'text') yield* scanPayload(child, context);
      }
    }
  }
}

function tokenCount(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${label} is missing or is not a nonnegative integer`);
  }
  return value;
}

function identifier(value: unknown, label: string, pattern = /^[\w-]{1,128}$/): string {
  if (typeof value !== 'string' || !pattern.test(value)) throw new Error(`${label} is missing or invalid`);
  return value;
}

function turnIdentity(context: WireContext) {
  const conversationId = identifier(context.conversationId, 'conversationId').replace(/^c_/, '');
  if (!conversationId) throw new Error('conversationId is empty');
  return { conversationId, turnId: identifier(context.turnId, 'responseId/turnId') };
}

function readUsage(metadata: unknown, context: WireContext, timestamp: number): CapturedTurn {
  if (!isRecord(metadata)) throw new Error('usageMetadata must be an object');
  const inputTokens = tokenCount(metadata.promptTokenCount, 'usageMetadata.promptTokenCount');
  const outputTokens = tokenCount(metadata.candidatesTokenCount, 'usageMetadata.candidatesTokenCount');
  const toolTokens = Object.hasOwn(metadata, 'toolUsePromptTokenCount')
    ? tokenCount(metadata.toolUsePromptTokenCount, 'usageMetadata.toolUsePromptTokenCount') : 0;
  const total = Object.hasOwn(metadata, 'totalTokenCount')
    ? tokenCount(metadata.totalTokenCount, 'usageMetadata.totalTokenCount') : undefined;
  const thinkingTokens = !Object.hasOwn(metadata, 'thoughtsTokenCount') && total === inputTokens + outputTokens + toolTokens
    ? 0 : tokenCount(metadata.thoughtsTokenCount, 'usageMetadata.thoughtsTokenCount');
  if (total !== undefined && total !== inputTokens + thinkingTokens + outputTokens + toolTokens) {
    throw new Error('usageMetadata.totalTokenCount disagrees with the reported component counts');
  }
  if (toolTokens > 0) throw new Error('usageMetadata includes tool-use input tokens outside the three supported counters');

  const contextLimit = context.contextLimit == null ? null : tokenCount(context.contextLimit, 'contextLimit');
  if (contextLimit === 0) throw new Error('contextLimit must be positive when present');
  return {
    ...turnIdentity(context), contextLimit, timestamp,
    model: identifier(context.model, 'modelVersion/model', /^(?:models\/)?gemini-[a-z0-9.-]{1,100}$/).replace(/^models\//, ''),
    inputTokens, thinkingTokens, outputTokens,
  };
}
