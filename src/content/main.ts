import { GeminiAdapter, GEMINI_ORIGIN } from '../adapters/GeminiAdapter';
import { wrapFetch } from './fetchCapture';

window.fetch = wrapFetch(window.fetch, new GeminiAdapter(), () => document.baseURI, message => {
  window.postMessage(message, GEMINI_ORIGIN);
});
