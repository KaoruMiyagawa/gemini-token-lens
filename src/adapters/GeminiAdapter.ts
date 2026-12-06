import type { CapturedTurn, SiteAdapter } from './SiteAdapter';

type GeminiEndpoint = 'StreamGenerate' | 'batchexecute';
type WireContext = {
  conversationId?: unknown;
  turnId?: unknown;
  model?: unknown;
  contextLimit?: unknown;
};
type UsageRecord = { kind: 'usage'; metadata: unknown; context: WireContext };

export const GEMINI_ORIGIN = 'https://gemini.google.com';

export function geminiConversationId(pathname: string): string | null {
  return /^\/(?:u\/\d+\/)?app\/([\w-]+)\/?$/.exec(pathname)?.[1] ?? null;
}

export class GeminiAdapter implements SiteAdapter<GeminiEndpoint> {
  readonly platform = 'gemini';

  matchEndpoint(url: URL): GeminiEndpoint | 'changed' | null {
    if (url.origin !== GEMINI_ORIGIN || !url.pathname.includes('/_/BardChatUi/data/')) return null;
    const name = url.pathname.split('/').at(-1);
    if (name === 'StreamGenerate' || name === 'batchexecute') return name;
    return /^(?:StreamGenerate|batchexecute)[\w.-]+$/i.test(name ?? '') ? 'changed' : null;
  }

  parse(endpoint: GeminiEndpoint, body: string, timestamp: number): CapturedTurn[] {
    try {
      const records = new Map<string, UsageRecord>();
      let streamContext: WireContext = {};
      let rpcCount = 0;
      for (const document of readFrames(body)) {
        for (const row of rpcRows(document)) {
          if (row[0] !== 'wrb.fr') continue;
          rpcCount++;
          if (typeof row[2] !== 'string') throw new Error('wrb.fr payload is missing or is not a JSON string');
          const payload = parseJson(row[2], 'wrb.fr payload');
          if (!Array.isArray(payload) && !isRecord(payload)) throw new Error('wrb.fr payload must be an object or array');

          const inherited = streamContext;
          if (endpoint === 'StreamGenerate') streamContext = readContext(payload, inherited);
          let generation = false;
          let hasUsage = false;
          for (const record of scanPayload(payload, inherited)) {
            if (record.kind === 'generation') {
              generation = true;
              continue;
            }
            const { conversationId, turnId } = turnIdentity(record.context);
            records.set(`${conversationId}:${turnId}`, record);
            hasUsage = true;
          }
          if (endpoint === 'batchexecute' && generation && !hasUsage) {
            throw new Error('Generation RPC is missing usageMetadata');
          }
        }
      }
      if (rpcCount === 0) throw new Error('Response is missing a wrb.fr RPC result');
      if (endpoint === 'StreamGenerate' && records.size === 0) throw new Error('Generation response is missing usageMetadata');
      return [...records.values()].map(({ metadata, context }) => readUsage(metadata, context, timestamp));
    } catch (cause) {
      throw Object.assign(new Error(`${endpoint}: ${errorMessage(cause)}`, { cause }), { code: 'PARSE_FAILED' as const });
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

function* rpcRows(node: unknown): Generator<unknown[]> {
  if (!Array.isArray(node) || node.length === 0) throw new Error('RPC envelope must be a nonempty array');
  if (typeof node[0] === 'string') {
    if (!['wrb.fr', 'di', 'af.httprm', 'e'].includes(node[0])) throw new Error('Unknown RPC envelope record');
    yield node;
    return;
  }
  for (const child of node) yield* rpcRows(child);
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
      if (Object.hasOwn(node, 'responseId') || Object.hasOwn(node, 'turnId')) yield { kind: 'generation' };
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
