import { GeminiAdapter, GEMINI_ORIGIN } from '../adapters/GeminiAdapter';
import { wrapFetch } from './fetchCapture';
import { handleQuotaRefresh, QUOTA_REFRESH_CHANNEL } from './quotaRefresh';
import { watchProcessSession } from './sessionCapture';
import type { CaptureMessage } from './captureProtocol';

function isRpcDebugEnabled(): boolean {
  try {
    return window.localStorage.getItem('gemini-token-lens:debug') === '1';
  } catch {
    return false;
  }
}

// Arm the probe on page load so the default capture path has no per-response flag lookup.
const adapter = new GeminiAdapter(isRpcDebugEnabled() ? isRpcDebugEnabled : undefined);
const originalFetch = window.fetch;
const report = (message: CaptureMessage) => window.postMessage(message, GEMINI_ORIGIN);
const pageUrl = () => window.location.href;
window.fetch = wrapFetch(originalFetch, adapter, () => document.baseURI, report, pageUrl);
watchProcessSession(XMLHttpRequest.prototype, pageUrl, report);

const fetchQuota = originalFetch.bind(window);
let refreshing = false;
window.addEventListener('message', event => {
  if (refreshing || event.data?.channel !== QUOTA_REFRESH_CHANNEL) return;
  refreshing = true;
  void handleQuotaRefresh(event, window, new URL(pageUrl()), fetchQuota, adapter, report).finally(() => {
    refreshing = false;
  });
});
