import type { CapturedQuota } from '../adapters/SiteAdapter';
import type { UsageEvent } from '../core/storage';

export const APPEND_USAGE = 'gemini-token-lens:append:v1';
export const SAVE_QUOTA = 'gemini-token-lens:quota:v1';
export type AppendUsage = { type: typeof APPEND_USAGE; events: UsageEvent[] };
export type SaveQuota = { type: typeof SAVE_QUOTA; account: string; observedAt: number; quota: NonNullable<CapturedQuota> };
export type StorageWriteResult = { ok: true } | { ok: false; message: string };
