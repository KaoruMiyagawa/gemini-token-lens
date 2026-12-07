export type PlatformId = 'gemini' | 'claude' | 'chatgpt';

export type CaptureStatus =
  | { state: 'live' }
  | { state: 'idle' }
  | { state: 'error'; code: 'PARSE_FAILED' | 'ENDPOINT_CHANGED' | 'STORAGE_ERROR'; message: string };

export interface TurnTokenUsage {
  turnId: string;
  timestamp: number;
  model: string;
  inputTokens: number;
  thinkingTokens: number;
  outputTokens: number;
  costUsd: number;
  estimated?: boolean;
}

export interface ConversationMetrics {
  conversationId: string;
  contextLimit: number | null;
  totalInputTokens: number;
  totalThinkingTokens: number;
  totalOutputTokens: number;
  totalCostUsd: number;
  lastTurn: TurnTokenUsage;
  estimated?: boolean;
}

export interface RollingBurnWindow {
  windowHours: 5 | 168;
  totalTokens: number;
  totalCostUsd: number;
  estimated?: boolean;
  buckets: {
    startTimestamp: number;
    endTimestamp: number;
    totalTokens: number;
    totalCostUsd: number;
  }[];
}

export interface WidgetSnapshot {
  platform: PlatformId;
  subscriptionMonthlyUsd: number | null;
  status: CaptureStatus;
  conversation: ConversationMetrics | null;
  rolling5h: RollingBurnWindow;
  rolling7d: RollingBurnWindow;
  monthToDateCostUsd: number;
  monthToDateTokens?: number;
  allTimeTokens?: number;
  allTimeCostUsd?: number;
  trackingSince?: number | null;
  quota?: {
    window5h?: { percentUsed: number; resetAt: number };
    weekly?: { percentUsed: number; resetAt: number };
    observedAt?: number;
    lastTurnDelta?: { weeklyDeltaPct: number; window5hDeltaPct?: number; observedAt: number } | null;
  } | null;
}
