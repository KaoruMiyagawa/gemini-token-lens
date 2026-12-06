import type { SiteAdapter } from '../adapters/SiteAdapter';
import { CAPTURE_CHANNEL, type CaptureMessage } from './captureProtocol';

export function wrapFetch<Endpoint extends string>(
  originalFetch: typeof fetch,
  adapter: SiteAdapter<Endpoint>,
  getBaseUrl: string | (() => string),
  report: (message: CaptureMessage) => void,
): typeof fetch {
  return function (this: unknown, ...args: Parameters<typeof fetch>) {
    const pending = Reflect.apply(originalFetch, this, args);
    const [input] = args;
    const base = typeof getBaseUrl === 'string' ? getBaseUrl : getBaseUrl();
    const target = input instanceof Request ? input.url : input;
    const url = URL.parse(target, base);
    const endpoint = url && adapter.matchEndpoint(url);
    if (!endpoint) return pending;

    void pending.then(async response => {
      if (endpoint === 'changed' || response.status === 404 || response.status === 410 ||
          (response.url && adapter.matchEndpoint(new URL(response.url)) !== endpoint)) {
        report({ channel: CAPTURE_CHANNEL, type: 'error', code: 'ENDPOINT_CHANGED',
          message: `Gemini RPC endpoint changed or redirected (HTTP ${response.status})` });
        return;
      }
      if (!response.ok) {
        report({ channel: CAPTURE_CHANNEL, type: 'error', code: 'PARSE_FAILED',
          message: `${endpoint}: Gemini returned HTTP ${response.status}` });
        return;
      }

      const timestamp = Date.now();
      try {
        // Clone before the page can lock the original body. Only this detached branch reads the clone.
        const body = await response.clone().text();
        const turns = adapter.parse(endpoint, body, timestamp);
        if (turns.length > 0) report({ channel: CAPTURE_CHANNEL, type: 'usage', turns });
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : `${endpoint}: unable to read the response clone`;
        report({ channel: CAPTURE_CHANNEL, type: 'error', code: 'PARSE_FAILED', message: message.slice(0, 300) });
      }
    }, () => {
      report({ channel: CAPTURE_CHANNEL, type: 'error', code: 'PARSE_FAILED',
        message: `${endpoint}: Gemini fetch rejected before a response could be read` });
    });
    return pending;
  };
}
