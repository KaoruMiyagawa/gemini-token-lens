import type { UsageEvent } from '../core/storage';

export const APPEND_USAGE = 'gemini-token-lens:append:v1';
export type AppendUsage = { type: typeof APPEND_USAGE; events: UsageEvent[] };
export type AppendResult = { ok: true } | { ok: false; message: string };
