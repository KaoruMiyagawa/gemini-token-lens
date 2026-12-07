import type { CaptureResult, CapturedQuota, CapturedTurn, SiteAdapter } from './SiteAdapter';
import { GeminiRpcDebug } from './GeminiRpcDebug';

type GeminiEndpoint = 'StreamGenerate' | 'batchexecute' | 'executeQuery';
type WireContext = {
  conversationId?: unknown;
  turnId?: unknown;
  model?: unknown;
  contextLimit?: unknown;
};
type UsageRecord = { metadata: unknown; context: WireContext };

export const GEMINI_ORIGIN = 'https://gemini.google.com';
const quotaRpc = 'qpEbW';
const graphqlExecutionPath = /^\/(?:u\/\d+\/)?_\/BardChatUi\/graphql\/schemas\/GEMINI_WEB_GRAPHQL\/(executeQuery[\w.-]*)$/;
const xssiPrefix = /^\)\]\}'(?:\r?\n|$)/;
// Allow an hour of clock skew when comparing the five-hour reset to the local clock.
const maxFiveHourLeadMs = 6 * 3_600_000;
// History RPCs can contain the same c_/r_ IDs as a generation response.
const historyRpcs = new Set(['MaZiqc', 'hNvQHb', 'EqPOKe']);

export function geminiConversationId(pathname: string): string | null {
  return /^\/(?:u\/\d+\/)?app\/([\w-]+)\/?$/.exec(pathname)?.[1] ?? null;
}

export function geminiAccountId(url: URL): string | undefined {
  return /^\/u\/(\d{1,10})(?:\/|$)/.exec(url.pathname)?.[1] ?? /^(\d{1,10})$/.exec(url.searchParams.get('authuser') ?? '')?.[1];
}

export function isGeminiQuotaRequest(url: URL): boolean {
  if (url.origin !== GEMINI_ORIGIN) return false;
  if (graphqlExecutionPath.test(url.pathname)) {
    try {
      const variables: unknown = JSON.parse(url.searchParams.get('variables') ?? '');
      return isRecord(variables) && variables.includeUsageLimits === true;
    } catch {
      return false;
    }
  }
  if (!url.pathname.includes('/_/BardChatUi/data/') || !/^batchexecute[\w.-]*$/i.test(url.pathname.split('/').at(-1) ?? '')) {
    return false;
  }
  return ['rpcids', 'rpcid'].some(key => url.searchParams.getAll(key)
    .some(ids => ids.split(',').some(id => id.trim() === quotaRpc)));
}

export class GeminiAdapter implements SiteAdapter<GeminiEndpoint> {
  readonly platform = 'gemini';

  constructor(private readonly isRpcDebugEnabled?: () => boolean) {}

  matchEndpoint(url: URL): ReturnType<SiteAdapter<GeminiEndpoint>['matchEndpoint']> {
    if (url.origin !== GEMINI_ORIGIN) return null;
    const query = graphqlExecutionPath.exec(url.pathname);
    if (query) {
      const required = isGeminiQuotaRequest(url);
      if (query[1] === 'executeQuery') return { endpoint: 'executeQuery', required };
      return required ? { endpoint: 'changed', required: true } : null;
    }
    if (!url.pathname.includes('/_/BardChatUi/data/')) return null;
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
    const rpc = endpoint === 'batchexecute' ? quotaRpc : endpoint;
    const debug = this.isRpcDebugEnabled?.()
      ? new GeminiRpcDebug(this.isRpcDebugEnabled, stream || required ? rpc : undefined)
      : undefined;
    if (endpoint === 'executeQuery') return parseGraphqlQuota(body, timestamp, required, debug);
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
            const payload = readRpcPayload(row[2], quotaRpc, debug);
            const reading = payload === null ? null : readQuota(payload, timestamp);
            quota = reading === null ? quota ?? null : { ...quota, ...reading };
            readingQuota = false;
            continue;
          }
          if (!stream && typeof row[1] === 'string' && historyRpcs.has(row[1])) continue;
          const payload = stream ? readRpcPayload(row[2], 'wrb.fr', debug) : readUnclassifiedPayload(row[2]);

          const inherited = streamContext;
          if (stream) streamContext = readContext(payload, inherited);
          // Batch mutations can echo turn IDs. Only usageMetadata identifies accounting data.
          for (const record of scanPayload(payload, inherited)) {
            confirmed = true;
            const { conversationId, turnId } = turnIdentity(record.context);
            records.set(`${conversationId}:${turnId}`, record);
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
    } finally {
      debug?.log();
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

function readRpcPayload(value: unknown, rpc: 'wrb.fr' | typeof quotaRpc, debug?: GeminiRpcDebug): unknown {
  let payload = value;
  try {
    if (rpc === quotaRpc && value === null) return null;
    if (typeof value !== 'string') throw new Error(`${rpc} payload is missing or is not a JSON string`);
    payload = parseJson(value, `${rpc} payload`);
    if (!Array.isArray(payload) && !isRecord(payload)) throw new Error(`${rpc} payload must be an object or array`);
    return payload;
  } finally {
    debug?.observe(rpc === quotaRpc ? quotaRpc : 'StreamGenerate', payload);
  }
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

function parseGraphqlQuota(body: string, timestamp: number, required: boolean, debug?: GeminiRpcDebug): CaptureResult {
  let confirmed = required;
  let sawLimits = false;
  let sawErrors = false;
  const quota: NonNullable<CapturedQuota> = {};
  try {
    const payload = parseJson(body.trimStart().replace(xssiPrefix, ''), 'GraphQL response');
    if (!Array.isArray(payload) && !isRecord(payload)) throw new Error('GraphQL response must be an object or array');

    for (const entry of Array.isArray(payload) ? payload : [payload]) {
      if (!isRecord(entry)) continue;
      if (Array.isArray(entry.errors) && entry.errors.length > 0) sawErrors = true;
      if (!isRecord(entry.data) || !isRecord(entry.data.viewer)) continue;
      const viewer = entry.data.viewer;
      if (!Object.hasOwn(viewer, 'if_can_see_usage_limits')) continue;
      confirmed = true;
      sawLimits = true;
      const limits = viewer.if_can_see_usage_limits;
      if (limits == null) continue;
      const info = isRecord(limits) && isRecord(limits.rpcs) ? limits.rpcs.getUsageInfo : undefined;
      const pools = isRecord(info) ? info.pools : undefined;
      debug?.observe('executeQuery', pools);
      if (!Array.isArray(pools)) throw new Error('GraphQL usage info has invalid pools');

      for (const pool of pools) {
        if (!isRecord(pool)) continue;
        const window = pool.poolType === 'GXU_FIVE_HOURLY' ? 'window5h' : pool.poolType === 'GXU_WEEKLY' ? 'weekly' : null;
        if (window === null || pool.gxu == null) continue;
        if (!isRecord(pool.gxu)) throw new Error('GraphQL ' + window + ' has invalid gxu');
        const refresh = pool.gxu.windowRefreshesAt;
        if (refresh == null) continue;
        const resetAt = readResetTime(refresh);
        if (!Number.isFinite(resetAt) || resetAt <= 0) {
          throw new Error('GraphQL ' + window + ' has an invalid windowRefreshesAt');
        }
        const ratio = pool.percentageUsed;
        if (typeof ratio !== 'number' || !Number.isFinite(ratio) || ratio < 0 || ratio > 1) {
          throw new Error('GraphQL ' + window + ' has an invalid percentageUsed');
        }
        if (window === 'window5h' && resetAt - timestamp > maxFiveHourLeadMs) continue;
        quota[window] = { percentUsed: Number((ratio * 100).toFixed(4)), resetAt };
      }
    }
    if (required && sawErrors && !sawLimits) throw new Error('GraphQL usage query returned errors without usage limits');
    if (!confirmed) return { turns: [] };
    return { turns: [], quota: quota.window5h || quota.weekly ? quota : null };
  } catch (cause) {
    if (!confirmed) return { turns: [] };
    throw Object.assign(new Error('executeQuery: ' + errorMessage(cause), { cause }), {
      code: 'PARSE_FAILED' as const, quotaFailure: true,
    });
  } finally {
    debug?.log();
  }
}

function readResetTime(value: unknown): number {
  if (typeof value !== 'string') return NaN;
  const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?(Z|[+-]\d{2}(?::?\d{2})?)$/.exec(value);
  if (!match) return NaN;
  const [, wallTime, fraction = '', zone = ''] = match;
  const civilTime = Date.parse(wallTime + 'Z');
  // Date.parse can silently roll an invalid calendar date into the next month.
  if (!Number.isFinite(civilTime) || new Date(civilTime).toISOString().slice(0, 19) !== wallTime) return NaN;
  const offset = zone.length === 3 ? zone + ':00' : zone;
  return Date.parse(wallTime + '.' + fraction.slice(0, 3).padEnd(3, '0') + offset);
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
    if (window === 'window5h' && resetAt - timestamp > maxFiveHourLeadMs) continue;
    quota[window] = { percentUsed, resetAt };
  }
  return quota.window5h || quota.weekly ? quota : null;
}

function* readFrames(body: string): Generator<unknown> {
  const text = body.trimStart().replace(xssiPrefix, '').trimStart();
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

function* scanPayload(node: unknown, parent: WireContext): Generator<UsageRecord> {
  const context = readContext(node, parent);
  if (Array.isArray(node)) {
    for (const child of node) yield* scanPayload(child, context);
  } else if (isRecord(node)) {
    if (Object.hasOwn(node, 'usageMetadata')) {
      yield { metadata: node.usageMetadata, context };
    } else {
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
