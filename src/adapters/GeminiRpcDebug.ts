type RpcId = 'StreamGenerate' | 'qpEbW' | 'executeQuery';

// These are wire schema names. Never enumerate names from the response.
const safeFields = [
  'candidates', 'content', 'contextLimit', 'conversationId', 'model', 'modelVersion',
  'responseId', 'result', 'text', 'turnId', 'usageMetadata',
] as const;
const numericFields = [
  'cachedContentTokenCount', 'candidatesTokenCount', 'percentUsed', 'promptTokenCount',
  'resetAt', 'thoughtsTokenCount', 'toolUsePromptTokenCount', 'totalTokenCount',
] as const;
const knownFields = [...safeFields, ...numericFields] as const;
type ShapeField = (typeof knownFields)[number] | 'poolType' | 'percentageUsed' | 'windowRefreshesAt';
const maxArrayItems = 24;
const maxDepth = 6;
const maxNodes = 160;

type Shape =
  | { type: 'array'; length: number; items?: Shape[] }
  | { type: 'object'; fields?: Partial<Record<ShapeField, Shape>> }
  | { type: 'number'; value?: number }
  | { type: 'string' | 'boolean' | 'null' | 'undefined' | 'bigint' | 'symbol' | 'function' };

function isQuotaNumber(value: number, path: readonly number[]): boolean {
  // qpEbW stores its rows at payload[0]. Only include numbers in known quota slots.
  const [group, , column, slot] = path;
  if (group !== 0) return false;
  if (path.length === 3 && column === 2) return value >= 0 && value <= 100;
  if (!Number.isSafeInteger(value)) return false;
  if ((path.length === 3 && column === 1) || (path.length === 4 && column === 0 && slot === 1)) {
    return Math.abs(value) <= 255;
  }
  if (path.length !== 4 || column !== 3 || value < 0) return false;
  return slot === 0 ? value <= 8_640_000_000_000 : slot === 1 && value < 1_000_000_000;
}

function describeShape(value: unknown, budget: { remaining: number }, depth = 0, quotaPath?: readonly number[]): Shape {
  budget.remaining--;
  if (Array.isArray(value)) {
    const shape: Shape = { type: 'array', length: value.length };
    if (depth < maxDepth) {
      const items: Shape[] = [];
      for (let index = 0; index < Math.min(value.length, maxArrayItems) && budget.remaining > 0; index++) {
        items.push(describeShape(value[index], budget, depth + 1, quotaPath && [...quotaPath, index]));
      }
      shape.items = items;
    }
    return shape;
  }
  if (value === null) return { type: 'null' };
  if (typeof value === 'number' && quotaPath && isQuotaNumber(value, quotaPath)) return { type: 'number', value };
  if (typeof value !== 'object') return { type: typeof value };
  if (depth >= maxDepth) return { type: 'object' };

  const fields: NonNullable<Extract<Shape, { type: 'object' }>['fields']> = {};
  const record = value as Record<string, unknown>;
  for (const field of knownFields) {
    if (budget.remaining === 0) break;
    if (Object.hasOwn(record, field)) fields[field] = describeShape(record[field], budget, depth + 1);
  }
  return Object.keys(fields).length > 0 ? { type: 'object', fields } : { type: 'object' };
}

function describeType(value: unknown): Shape {
  if (Array.isArray(value)) return { type: 'array', length: value.length };
  if (value === null) return { type: 'null' };
  return { type: typeof value };
}

function describeGraphqlPools(value: unknown): Shape {
  if (!Array.isArray(value)) return describeType(value);
  const items = value.slice(0, maxArrayItems).map((pool: unknown): Shape => {
    if (pool === null || typeof pool !== 'object' || Array.isArray(pool)) return describeType(pool);
    const record = pool as Record<string, unknown>;
    const fields: NonNullable<Extract<Shape, { type: 'object' }>['fields']> = {};
    for (const field of ['poolType', 'percentageUsed'] as const) {
      if (Object.hasOwn(record, field)) fields[field] = describeType(record[field]);
    }
    const gxu = record.gxu;
    if (gxu !== null && typeof gxu === 'object' && Object.hasOwn(gxu, 'windowRefreshesAt')) {
      fields.windowRefreshesAt = describeType((gxu as Record<string, unknown>).windowRefreshesAt);
    }
    return Object.keys(fields).length > 0 ? { type: 'object', fields } : { type: 'object' };
  });
  return { type: 'array', length: value.length, items };
}

export class GeminiRpcDebug {
  private readonly samples: { rpc: RpcId; payload: unknown }[] = [];

  constructor(private readonly isEnabled: () => boolean, private rpc?: RpcId) {}

  observe(rpc: RpcId, payload: unknown): void {
    this.rpc = rpc;
    // Retain the first and latest matching payloads, even on a long stream.
    this.samples[this.samples.length === 0 ? 0 : 1] = { rpc, payload };
  }

  log(): void {
    try {
      if (!this.rpc || !this.isEnabled()) return;
      const samples = this.samples.length > 0
        ? this.samples.map(({ rpc, payload }) => rpc === 'executeQuery' ? describeGraphqlPools(payload)
          : describeShape(payload, { remaining: maxNodes }, 0, rpc === 'qpEbW' ? [] : undefined))
        : [{ type: 'string' }]; // Only the response body type is known when the envelope could not be read.
      console.debug('[Gemini Token Lens] RPC response structure', { rpc: this.rpc, samples });
    } catch {
      // Diagnostics must never affect the capture result or its error.
    }
  }
}
