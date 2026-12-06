import type { CapturedTurn } from '../adapters/SiteAdapter';
import type { CaptureStatus } from '../contracts/usage';

export const CAPTURE_CHANNEL = 'gemini-token-lens:capture:v1';

export type CaptureMessage = { channel: typeof CAPTURE_CHANNEL } & (
  | { type: 'usage'; turns: CapturedTurn[] }
  | { type: 'error'; code: Exclude<Extract<CaptureStatus, { state: 'error' }>['code'], 'STORAGE_ERROR'>; message: string }
);
