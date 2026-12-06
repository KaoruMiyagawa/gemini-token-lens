import { GeminiAdapter, GEMINI_ORIGIN } from '../adapters/GeminiAdapter';
import { wrapFetch } from './fetchCapture';

function isRpcDebugEnabled(): boolean {
  try {
    return window.localStorage.getItem('gemini-token-lens:debug') === '1';
  } catch {
    return false;
  }
}

// Arm the probe on page load so the default capture path has no per-response flag lookup.
const adapter = new GeminiAdapter(isRpcDebugEnabled() ? isRpcDebugEnabled : undefined);
window.fetch = wrapFetch(window.fetch, adapter, () => document.baseURI, message => {
  window.postMessage(message, GEMINI_ORIGIN);
}, () => window.location.href);
