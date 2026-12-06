import { GEMINI_ORIGIN, errorMessage } from '../adapters/GeminiAdapter';
import { createUsageLog } from '../core/storage';
import { APPEND_USAGE, type AppendResult, type AppendUsage } from './protocol';

const log = createUsageLog(chrome.storage.local);

chrome.runtime.onMessage.addListener((message: AppendUsage, sender, respond: (result: AppendResult) => void) => {
  if (sender.id !== chrome.runtime.id || sender.origin !== GEMINI_ORIGIN || sender.frameId !== 0 ||
      message?.type !== APPEND_USAGE) return;
  void log.append(message.events).then(
    () => respond({ ok: true }),
    cause => respond({ ok: false, message: errorMessage(cause) }),
  );
  return true;
});
