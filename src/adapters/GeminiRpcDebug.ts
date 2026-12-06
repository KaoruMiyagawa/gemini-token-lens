type RpcId = 'StreamGenerate' | 'qpEbW';

// These are wire schema names. Never enumerate names from the response.
const safeFields = [
  'candidates', 'content', 'contextLimit', 'conversationId', 'model', 'modelVersion',
  'responseId', 'result', 'text', 'turnId', 'usageMetadata',
] as const;
const numericFields = [
  'cachedContentTokenCount', 'candidatesTokenCount', 'percentUsed', 'promptTokenCount',
  'resetAt', 'thoughtsTokenCount', 'toolUsePromptTokenCount', 'totalTokenCount',
] as const;
const maxArrayItems = 8;
const maxDepth = 6;
const maxNodes = 64;

type Shape =
  | { type: 'array'; length: number; items?: Shape[] }
  | { type: 'object'; fields?: Partial<Record<(typeof safeFields | typeof numericFields)[number], Shape>> }
  | { type: 'string' | 'number' | 'boolean' | 'null' | 'undefined' | 'bigint' | 'symbol' | 'function' };

function describeShape(value: unknown, budget: { remaining: number }, depth = 0): Shape {
  budget.remaining--;
  if (Array.isArray(value)) {
    const shape: Shape = { type: 'array', length: value.length };
    if (depth < maxDepth) {
      const items: Shape[] = [];
      for (let index = 0; index < Math.min(value.length, maxArrayItems) && budget.remaining > 0; index++) {
        items.push(describeShape(value[index], budget, depth + 1));
      }
      shape.items = items;
    }
    return shape;
  }
  if (value === null) return { type: 'null' };
  if (typeof value !== 'object') return { type: typeof value };
  if (depth >= maxDepth) return { type: 'object' };

  const fields: NonNullable<Extract<Shape, { type: 'object' }>['fields']> = {};
  const record = value as Record<string, unknown>;
  if (depth === 0) {
    for (const field of safeFields) {
      if (budget.remaining === 0) break;
      if (Object.hasOwn(record, field)) fields[field] = describeShape(record[field], budget, depth + 1);
    }
  }
  for (const field of numericFields) {
    if (budget.remaining === 0) break;
    if (Object.hasOwn(record, field)) fields[field] = describeShape(record[field], budget, depth + 1);
  }
  return Object.keys(fields).length > 0 ? { type: 'object', fields } : { type: 'object' };
}

export class GeminiRpcDebug {
  private readonly samples: unknown[] = [];

  constructor(private readonly isEnabled: () => boolean, private rpc?: RpcId) {}

  observe(rpc: RpcId, payload: unknown): void {
    this.rpc = rpc;
    // Retain the first and latest matching payloads, even on a long stream.
    this.samples[this.samples.length === 0 ? 0 : 1] = payload;
  }

  log(): void {
    try {
      if (!this.rpc || !this.isEnabled()) return;
      const samples = this.samples.length > 0
        ? this.samples.map(payload => describeShape(payload, { remaining: maxNodes }))
        : [{ type: 'string' }]; // Only the response body type is known when the envelope could not be read.
      console.debug('[Gemini Token Lens] RPC response structure', { rpc: this.rpc, samples });
    } catch {
      // Diagnostics must never affect the capture result or its error.
    }
  }
}
