import type { PlatformId, TurnTokenUsage } from '../contracts/usage';

export type CapturedTurn = Omit<TurnTokenUsage, 'costUsd'> & {
  conversationId: string;
  contextLimit: number | null;
};

export interface SiteAdapter<Endpoint extends string> {
  readonly platform: PlatformId;
  matchEndpoint(url: URL): Endpoint | 'changed' | null;
  parse(endpoint: Endpoint, body: string, timestamp: number): CapturedTurn[];
}
