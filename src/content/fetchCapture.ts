import { geminiAccountId, isGeminiQuotaRequest } from '../adapters/GeminiAdapter';
import type { CapturedQuota, SiteAdapter } from '../adapters/SiteAdapter';
import { CAPTURE_CHANNEL, type CaptureFailure, type CaptureMessage } from './captureProtocol';

export function wrapFetch<Endpoint extends string>(
  originalFetch: typeof fetch,
  adapter: SiteAdapter<Endpoint>,
  getBaseUrl: string | (() => string),
  report: (message: CaptureMessage) => void,
  getPageUrl?: () => string,
): typeof fetch {
  return function (this: unknown, ...args: Parameters<typeof fetch>) {
    const pending = Reflect.apply(originalFetch, this, args);
    const [input] = args;
    const base = typeof getBaseUrl === 'string' ? getBaseUrl : getBaseUrl();
    const target = input instanceof Request ? input.url : input;
    const url = URL.parse(target, base);
    const match = url && adapter.matchEndpoint(url);
    if (!match) return pending;
    const { endpoint, required } = match;
    const account = geminiAccountId(url) ?? geminiAccountId(new URL(getPageUrl?.() ?? base)) ?? '0';
    const quotaRequested = required && isGeminiQuotaRequest(url);
    const reportQuota = (quota: CapturedQuota, observedAt: number) =>
      report({ channel: CAPTURE_CHANNEL, type: 'quota', account, quota, observedAt });
    const reportFailure = (code: CaptureFailure['code'], message: string, observedAt: number, inQuota = quotaRequested) => {
      const error = { code, message: message.slice(0, 300) };
      if (inQuota) report({ channel: CAPTURE_CHANNEL, type: 'quota', account, observedAt, quota: null, error });
      else report({ channel: CAPTURE_CHANNEL, type: 'error', ...error });
    };

    void pending.then(async response => {
      const timestamp = Date.now();
      if (endpoint === 'changed' || response.status === 404 || response.status === 410 ||
          (response.url && adapter.matchEndpoint(new URL(response.url))?.endpoint !== endpoint)) {
        if (required) reportFailure('ENDPOINT_CHANGED', `Gemini RPC endpoint changed or redirected (HTTP ${response.status})`, timestamp);
        return;
      }
      if (!response.ok) {
        if (required) reportFailure('PARSE_FAILED', `${endpoint}: Gemini returned HTTP ${response.status}`, timestamp);
        return;
      }

      let body: string;
      try {
        // Clone before the page can lock the original body. Only this detached branch reads the clone.
        body = await response.clone().text();
      } catch (cause) {
        const method = args[1]?.method ?? (input instanceof Request ? input.method : 'GET');
        if (endpoint !== 'executeQuery' || !quotaRequested || method.toUpperCase() !== 'GET' ||
            !(cause instanceof DOMException) || cause.name !== 'AbortError') {
          if (required) reportFailure('PARSE_FAILED', `${endpoint}: unable to read the response clone`, timestamp);
          return;
        }
        try {
          // A page abort can cancel the clone after the usage GET has already succeeded.
          const retry = await Reflect.apply(originalFetch, this, [input, {
            ...args[1], signal: AbortSignal.timeout(8_000), redirect: 'error',
          }]);
          if (!retry.ok) {
            reportFailure('PARSE_FAILED', `${endpoint}: quota read retry returned HTTP ${retry.status}`, timestamp);
            return;
          }
          body = await retry.text();
        } catch {
          reportFailure('PARSE_FAILED', `${endpoint}: unable to read quota after the response clone aborted`, timestamp);
          return;
        }
      }
      try {
        const { turns, quota } = adapter.parse(endpoint, body, timestamp, required);
        if (turns.length > 0) report({ channel: CAPTURE_CHANNEL, type: 'usage', turns });
        if (quota !== undefined) reportQuota(quota, timestamp);
      } catch (cause) {
        const scoped = cause instanceof Error && 'quotaFailure' in cause ? cause.quotaFailure === true : quotaRequested;
        reportFailure('PARSE_FAILED', cause instanceof Error ? cause.message : `${endpoint}: unable to parse the response`, timestamp, scoped);
      }
    }, () => {
      if (required) reportFailure('PARSE_FAILED', `${endpoint}: Gemini fetch rejected before a response could be read`, Date.now());
    });
    return pending;
  };
}
