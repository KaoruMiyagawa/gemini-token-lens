import { geminiAccountId } from '../adapters/GeminiAdapter';
import { CAPTURE_CHANNEL, type CaptureMessage } from './captureProtocol';

const sessionOrigin = 'https://geminiweb-pa.clients6.google.com';

export function watchProcessSession(
  prototype: XMLHttpRequest,
  getPageUrl: () => string,
  report: (message: CaptureMessage) => void,
) {
  const { open, send } = prototype;
  const accounts = new WeakMap<XMLHttpRequest, string>();
  prototype.open = function (this: XMLHttpRequest, method: string, url: string | URL, ...rest: unknown[]) {
    Reflect.apply(open, this, [method, url, ...rest]);
    accounts.delete(this);
    if (method.toUpperCase() !== 'POST') return;
    const page = new URL(getPageUrl());
    const target = URL.parse(url, page);
    if (target?.origin === sessionOrigin && target.pathname === '/v1/processSession') {
      accounts.set(this, geminiAccountId(target) ?? geminiAccountId(page) ?? '0');
    }
  };
  prototype.send = function (this: XMLHttpRequest, ...args: Parameters<XMLHttpRequest['send']>) {
    const account = accounts.get(this);
    if (account === undefined) return Reflect.apply(send, this, args);
    const complete = () => {
      if (this.status >= 200 && this.status < 300) report({ channel: CAPTURE_CHANNEL, type: 'sessionComplete', account });
    };
    this.addEventListener('loadend', complete, { once: true });
    try {
      return Reflect.apply(send, this, args);
    } catch (cause) {
      this.removeEventListener('loadend', complete);
      throw cause;
    }
  };
}
