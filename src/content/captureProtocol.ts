import type { CapturedQuota, CapturedTurn } from '../adapters/SiteAdapter';
import type { CaptureStatus } from '../contracts/usage';

export const CAPTURE_CHANNEL = 'gemini-token-lens:capture:v1';

export type CaptureFailure = {
  code: Exclude<Extract<CaptureStatus, { state: 'error' }>['code'], 'STORAGE_ERROR'>;
  message: string;
};

export type CaptureMessage = { channel: typeof CAPTURE_CHANNEL } & (
  | { type: 'usage'; turns: CapturedTurn[] }
  | { type: 'quota'; account: string; observedAt: number; quota: CapturedQuota; error?: CaptureFailure; requestId?: string }
  | { type: 'sessionComplete'; account: string }
  | ({ type: 'error' } & CaptureFailure)
);
