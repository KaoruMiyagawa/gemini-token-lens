import { GEMINI_ORIGIN, geminiAccountId, type GeminiAdapter } from '../adapters/GeminiAdapter';
import { CAPTURE_CHANNEL, type CaptureMessage } from './captureProtocol';

export const QUOTA_REFRESH_CHANNEL = 'gemini-token-lens:quota-refresh:v1';
export const QUOTA_REFRESH_TIMEOUT_MS = 8_000;
export type QuotaRefreshKind = 'manual' | 'automatic';
export type QuotaRefreshCommand = {
  channel: typeof QUOTA_REFRESH_CHANNEL;
  type: 'refresh';
  account: string;
  requestId: string;
};

const appPath = /^\/(?:u\/\d{1,10}\/)?app(?:\/[\w-]+)?\/?$/;
const accountSlot = /^\d{1,10}$/;
const requestToken = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

export function appAccount(url: URL): string | undefined {
  if (url.origin === GEMINI_ORIGIN && appPath.test(url.pathname)) return geminiAccountId(url) ?? '0';
}

export function isQuotaRefreshId(value: unknown): value is string {
  return typeof value === 'string' && requestToken.test(value);
}

function readCommand(value: unknown, expectedAccount: string): QuotaRefreshCommand | undefined {
  if (!value || typeof value !== 'object' || Object.keys(value).length !== 4) return;
  const { channel, type, account, requestId } = value as Partial<QuotaRefreshCommand>;
  if (channel === QUOTA_REFRESH_CHANNEL && type === 'refresh' && account === expectedAccount && isQuotaRefreshId(requestId)) {
    return { channel, type, account, requestId };
  }
}

function quotaUrl(page: URL, account: string): URL {
  const prefix = page.pathname.startsWith('/u/') || page.searchParams.has('authuser') ? `/u/${account}` : '';
  const url = new URL(`${prefix}/_/BardChatUi/graphql/schemas/GEMINI_WEB_GRAPHQL/executeQuery`, GEMINI_ORIGIN);
  // Verified against the first-party Usage page. The signature and variables are public query metadata.
  url.searchParams.set('query_signature', '2/5lDNmBrHIZkSoin7wYb4bP/STTnKMgWgTsrorauoKeg=');
  url.searchParams.set('variables', JSON.stringify({
    includeUsageLimits: true,
    g1Request: {
      entrypoints: [
        'GEMINI_USAGE_SETTINGS_UPGRADE_BANNER',
        'GEMINI_USAGE_SETTINGS_AI_CREDITS_UPSELL_CARD',
        'GEMINI_USAGE_SETTINGS_UPGRADE_AND_CREDITS_BANNER',
      ],
    },
    workspaceRequest: {
      recommendationsForSurfaceRequests: [{
        recommendationSurface: { rpOnramp: 'GEMINI_CHAT_USAGE_LIMITS_UPSELL', version: '1' },
        maxRecommendationCount: 1,
      }],
    },
  }));
  return url;
}

export async function handleQuotaRefresh(
  event: Pick<MessageEvent, 'origin' | 'source' | 'data'>,
  pageWindow: Window,
  page: URL,
  originalFetch: typeof fetch,
  adapter: GeminiAdapter,
  report: (message: CaptureMessage) => void,
): Promise<void> {
  if (event.source !== pageWindow || event.origin !== GEMINI_ORIGIN) return;
  const account = appAccount(page);
  const command = account && readCommand(event.data, account);
  if (!command) return;

  const envelope = { channel: CAPTURE_CHANNEL, type: 'quota', account: command.account, requestId: command.requestId } as const;
  const fail = (message: string, code: 'PARSE_FAILED' | 'ENDPOINT_CHANGED' = 'PARSE_FAILED') => {
    report({ ...envelope, quota: null, observedAt: Date.now(), error: { code, message } });
  };
  let response: Response;
  let body: string;
  try {
    response = await originalFetch(quotaUrl(page, command.account), {
      credentials: 'same-origin', redirect: 'error', signal: AbortSignal.timeout(QUOTA_REFRESH_TIMEOUT_MS),
    });
    if (!response.ok) {
      fail(`executeQuery: quota refresh returned HTTP ${response.status}`,
        response.status === 404 || response.status === 410 ? 'ENDPOINT_CHANGED' : 'PARSE_FAILED');
      return;
    }
    body = await response.text();
  } catch (cause) {
    fail(cause instanceof DOMException && cause.name === 'TimeoutError'
      ? 'executeQuery: quota refresh timed out' : 'executeQuery: unable to fetch the official quota');
    return;
  }

  const observedAt = Date.now();
  try {
    const { quota } = adapter.parse('executeQuery', body, observedAt, true);
    report({ ...envelope, quota: quota ?? null, observedAt });
  } catch (cause) {
    fail(cause instanceof Error ? cause.message.slice(0, 300) : 'executeQuery: unable to parse the official quota');
  }
}

export function createQuotaRefreshGate() {
  const accounts = new Map<string, { startedAt: number; requestId?: string }>();
  return {
    claim(account: string, kind: QuotaRefreshKind, requestId: string, now = Date.now()): boolean {
      if (!accountSlot.test(account)) return false;
      const last = accounts.get(account);
      if (last) {
        const elapsed = now - last.startedAt;
        const cooldown = kind === 'automatic' ? 15_000 : 6_000;
        if (elapsed < cooldown || (last.requestId && elapsed < QUOTA_REFRESH_TIMEOUT_MS + 2_000)) return false;
      }
      accounts.set(account, { startedAt: now, requestId });
      return true;
    },
    release(account: string, requestId: string) {
      const last = accounts.get(account);
      if (last?.requestId === requestId) delete last.requestId;
    },
  };
}
