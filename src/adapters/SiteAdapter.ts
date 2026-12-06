import type { PlatformId, TurnTokenUsage, WidgetSnapshot } from '../contracts/usage';

export type CapturedTurn = Omit<TurnTokenUsage, 'costUsd'> & {
  conversationId: string;
  contextLimit: number | null;
};

export type CapturedQuota = Exclude<WidgetSnapshot['quota'], undefined>;

export interface CaptureResult {
  turns: CapturedTurn[];
  quota?: CapturedQuota;
}

export interface SiteAdapter<Endpoint extends string> {
  readonly platform: PlatformId;
  matchEndpoint(url: URL): { endpoint: Endpoint | 'changed'; required: boolean } | null;
  parse(endpoint: Endpoint, body: string, timestamp: number, required?: boolean): CaptureResult;
}
