import { GEMINI_ORIGIN, errorMessage, geminiConversationId } from '../adapters/GeminiAdapter';
import { createUsageLog } from '../core/storage';
import { APPEND_USAGE, SAVE_QUOTA, type AppendUsage, type SaveQuota, type StorageWriteResult } from './protocol';

const log = createUsageLog(chrome.storage.local);

async function activeConversations(senderUrl: string | undefined): Promise<Set<string>> {
  const tabs = await chrome.tabs.query({ url: `${GEMINI_ORIGIN}/*` });
  const conversations = new Set<string>();
  for (const value of [senderUrl, ...tabs.flatMap(tab => [tab.url, tab.pendingUrl])]) {
    const url = value && URL.parse(value);
    if (!url || url.origin !== GEMINI_ORIGIN) continue;
    const id = geminiConversationId(url.pathname);
    if (id) conversations.add(id);
  }
  return conversations;
}

chrome.runtime.onMessage.addListener((message: AppendUsage | SaveQuota, sender, respond: (result: StorageWriteResult) => void) => {
  if (sender.id !== chrome.runtime.id || sender.origin !== GEMINI_ORIGIN || sender.frameId !== 0) return;
  const write = message?.type === APPEND_USAGE
    ? log.append(message.events, { activeConversations: () => activeConversations(sender.url) })
    : message?.type === SAVE_QUOTA ? log.saveQuota(message.account, message.observedAt, message.quota) : null;
  if (!write) return;
  void write.then(
    () => respond({ ok: true }),
    cause => respond({ ok: false, message: errorMessage(cause) }),
  );
  return true;
});
