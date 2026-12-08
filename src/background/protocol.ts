import type { CapturedQuota } from '../adapters/SiteAdapter';
import type { BackupMergeResult, UsageEvent } from '../core/storage';
import type { QuotaRefreshKind } from '../content/quotaRefresh';

export const APPEND_USAGE = 'gemini-token-lens:append:v1';
export const SAVE_QUOTA = 'gemini-token-lens:quota:v1';
export const IMPORT_USAGE_BACKUP = 'gemini-token-lens:import-backup:v1';
export const CLAIM_QUOTA_REFRESH = 'gemini-token-lens:claim-quota-refresh:v1';
export const RELEASE_QUOTA_REFRESH = 'gemini-token-lens:release-quota-refresh:v1';
export type AppendUsage = { type: typeof APPEND_USAGE; events: UsageEvent[] };
export type SaveQuota = { type: typeof SAVE_QUOTA; account: string; observedAt: number; quota: NonNullable<CapturedQuota> };
export type StorageWriteResult = { ok: true } | { ok: false; message: string };
export type ImportUsageBackup = { type: typeof IMPORT_USAGE_BACKUP; rawJson: string };
export type UsageBackupImportResult = { ok: true; result: BackupMergeResult } | Extract<StorageWriteResult, { ok: false }>;
export type ClaimQuotaRefresh = { type: typeof CLAIM_QUOTA_REFRESH; requestId: string; kind: QuotaRefreshKind };
export type ReleaseQuotaRefresh = { type: typeof RELEASE_QUOTA_REFRESH; requestId: string };
export type QuotaRefreshGrant = { granted: boolean };
