import { GEMINI_ORIGIN, errorMessage, geminiConversationId } from '../adapters/GeminiAdapter';
import { createUsageLog } from '../core/storage';
import { appAccount, createQuotaRefreshGate, isQuotaRefreshId } from '../content/quotaRefresh';
import {
  APPEND_USAGE, SAVE_QUOTA, IMPORT_USAGE_BACKUP, CLAIM_QUOTA_REFRESH, RELEASE_QUOTA_REFRESH, type AppendUsage, type SaveQuota,
  type ClaimQuotaRefresh, type ImportUsageBackup, type ReleaseQuotaRefresh, type QuotaRefreshGrant, type StorageWriteResult,
  type UsageBackupImportResult,
} from './protocol';

const log = createUsageLog(chrome.storage.local);
const quotaRefreshGate = createQuotaRefreshGate();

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

chrome.runtime.onMessage.addListener((
  message: AppendUsage | SaveQuota | ImportUsageBackup | ClaimQuotaRefresh | ReleaseQuotaRefresh,
  sender,
  respond: (result: StorageWriteResult | UsageBackupImportResult | QuotaRefreshGrant) => void,
) => {
  if (sender.id !== chrome.runtime.id || sender.origin !== GEMINI_ORIGIN || sender.frameId !== 0) return;
  if (message?.type === IMPORT_USAGE_BACKUP) {
    if (typeof message.rawJson !== 'string') {
      respond({ ok: false, message: 'Usage backup must be JSON text' });
      return;
    }
    void log.importBackup(message.rawJson).then(
      result => respond({ ok: true, result }),
      cause => respond({ ok: false, message: errorMessage(cause) }),
    );
    return true;
  }
  if (message?.type === CLAIM_QUOTA_REFRESH || message?.type === RELEASE_QUOTA_REFRESH) {
    const url = sender.url && URL.parse(sender.url);
    const account = url && appAccount(url);
    if (!account || !isQuotaRefreshId(message.requestId)) return;
    if (message.type === RELEASE_QUOTA_REFRESH) {
      quotaRefreshGate.release(account, message.requestId);
      respond({ ok: true });
    } else if (message.kind === 'manual' || message.kind === 'automatic') {
      respond({ granted: quotaRefreshGate.claim(account, message.kind, message.requestId) });
    }
    return;
  }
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
