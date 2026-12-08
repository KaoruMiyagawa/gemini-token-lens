import { errorMessage, GEMINI_ORIGIN, geminiAccountId, geminiConversationId } from '../adapters/GeminiAdapter';
import {
  APPEND_USAGE, SAVE_QUOTA, IMPORT_USAGE_BACKUP, CLAIM_QUOTA_REFRESH, RELEASE_QUOTA_REFRESH, type AppendUsage, type SaveQuota,
  type ClaimQuotaRefresh, type ImportUsageBackup, type ReleaseQuotaRefresh, type QuotaRefreshGrant, type StorageWriteResult,
  type UsageBackupImportResult,
} from '../background/protocol';
import type { CaptureStatus, WidgetSnapshot } from '../contracts/usage';
import { calculateTurnCostUsd } from '../core/pricing';
import { aggregateConversation, aggregateMonthToDate, aggregateMonthToDateTokens, aggregateRollingWindow,
  createUsageLog, currentQuota, isUsageStorageKey, quotaStorageKey, type QuotaCacheEntry } from '../core/storage';
import { createWidgetStore } from '../core/widgetStore';
import { mountWidget } from '../ui/mount';
import { CAPTURE_CHANNEL, captureMessageSchema } from './captureMessage';
import { appAccount, QUOTA_REFRESH_CHANNEL, QUOTA_REFRESH_TIMEOUT_MS, type QuotaRefreshCommand, type QuotaRefreshKind } from './quotaRefresh';
import { isVisibleReplyStreaming, readLatestVisibleResponseId, readVisibleTurns } from './visibleTurns';

const log = createUsageLog(chrome.storage.local, () => sendWrite({ type: APPEND_USAGE, events: [] }));
let data: Awaited<ReturnType<typeof log.read>> = {
  events: [], subscriptionMonthlyUsd: null, allTimeTokens: 0, allTimeCostUsd: 0, trackingSince: null,
};
let captureStatus: CaptureStatus = { state: 'idle' };
let readError: CaptureStatus | undefined;
let writeError: CaptureStatus | undefined;
let readRevision = 0;
let captureRevision = 0;
let feeRevision = 0;
let quotaReadRevision = 0;
let quotaReadAccount: string | undefined;
let quotaReadError: { account: string; status: CaptureStatus } | undefined;
const quotas = new Map<string, QuotaCacheEntry>();
const transientQuotaStatus = new Map<string, { observedAt: number; status?: CaptureStatus }>();
const refreshTasks = new Map<string, Promise<void>>();
const quotaReplies = new Map<string, { account: string; reply: ReturnType<typeof Promise.withResolvers<void>> }>();
const seenOfficialTurns = new Set<string>();

function currentAccount(): string {
  return geminiAccountId(new URL(location.href)) ?? '0';
}

function snapshot(now: number): WidgetSnapshot {
  const account = currentAccount();
  const quota = quotas.get(account);
  const temporary = transientQuotaStatus.get(account);
  const cachedAt = Math.max(quota?.window5h?.observedAt ?? -1, quota?.weekly?.observedAt ?? -1);
  const quotaError = temporary && temporary.observedAt >= cachedAt ? temporary.status : undefined;
  const quotaStorageError = quotaReadError?.account === account ? quotaReadError.status : undefined;
  return {
    platform: 'gemini', subscriptionMonthlyUsd: data.subscriptionMonthlyUsd,
    status: readError ?? writeError ?? quotaStorageError ?? (captureStatus.state === 'error' ? captureStatus : quotaError ?? captureStatus),
    conversation: aggregateConversation(data.events, geminiConversationId(location.pathname)),
    rolling5h: aggregateRollingWindow(data.events, 5, now),
    rolling7d: aggregateRollingWindow(data.events, 168, now),
    monthToDateCostUsd: aggregateMonthToDate(data.events, now),
    monthToDateTokens: aggregateMonthToDateTokens(data.events, now),
    allTimeTokens: data.allTimeTokens,
    allTimeCostUsd: data.allTimeCostUsd,
    trackingSince: data.trackingSince,
    quota: currentQuota(quota, now),
  };
}

const { store, publish } = createWidgetStore(snapshot(Date.now()), async value => {
  const revision = ++feeRevision;
  try {
    await log.setSubscriptionMonthlyUsd(value);
    if (revision === feeRevision) writeError = undefined;
    await refresh();
  } catch (cause) {
    if (revision === feeRevision) {
      writeError = { state: 'error', code: 'STORAGE_ERROR', message: `Subscription update failed: ${errorMessage(cause)}` };
      publish(snapshot(Date.now()));
    }
    throw cause;
  }
}, () => refreshOfficialQuota('manual'), {
  exportBackup: () => log.exportBackup(),
  async importBackup(rawJson) {
    const request: ImportUsageBackup = { type: IMPORT_USAGE_BACKUP, rawJson };
    const response: UsageBackupImportResult | undefined = await chrome.runtime.sendMessage(request);
    if (!response?.ok) throw new Error(response?.message ?? 'No response from the storage worker');
    await refresh();
    return response.result;
  },
});

async function refresh() {
  const revision = ++readRevision;
  try {
    const stored = await log.read();
    if (revision !== readRevision) return;
    data = stored;
    readError = undefined;
  } catch (cause) {
    if (revision !== readRevision) return;
    readError = { state: 'error', code: 'STORAGE_ERROR', message: `Usage log read failed: ${errorMessage(cause)}` };
  }
  publish(snapshot(Date.now()));
}

async function readCachedQuota() {
  const account = currentAccount();
  quotaReadAccount = account;
  const revision = ++quotaReadRevision;
  try {
    const reading = await log.readQuota(account);
    if (revision !== quotaReadRevision) return;
    quotas.set(account, reading);
    quotaReadError = undefined;
  } catch (cause) {
    if (revision !== quotaReadRevision) return;
    quotaReadError = { account, status: { state: 'error', code: 'STORAGE_ERROR', message: `Quota read failed: ${errorMessage(cause)}` } };
  }
  publish(snapshot(Date.now()));
}

async function sendWrite(request: AppendUsage | SaveQuota | ReleaseQuotaRefresh) {
  const result: StorageWriteResult | undefined = await chrome.runtime.sendMessage(request);
  if (!result?.ok) throw new Error(result?.message ?? 'No response from the storage worker');
}

function noteQuotaStatus(account: string, observedAt: number, status?: CaptureStatus) {
  const update = { observedAt: Math.min(observedAt, Date.now()), status };
  const previous = transientQuotaStatus.get(account);
  if (!previous || update.observedAt >= previous.observedAt) {
    transientQuotaStatus.set(account, update);
    publish(snapshot(Date.now()));
  }
  return update;
}

function refreshOfficialQuota(kind: QuotaRefreshKind): Promise<void> {
  const account = appAccount(new URL(location.href));
  if (account === undefined) return Promise.resolve();
  const active = refreshTasks.get(account);
  if (active) return active;
  const pending = requestOfficialQuota(account, kind).finally(() => refreshTasks.delete(account));
  refreshTasks.set(account, pending);
  return pending;
}

async function requestOfficialQuota(account: string, kind: QuotaRefreshKind) {
  const requestId = crypto.randomUUID();
  const claim: ClaimQuotaRefresh = { type: CLAIM_QUOTA_REFRESH, requestId, kind };
  let grant: QuotaRefreshGrant | undefined;
  try {
    grant = await chrome.runtime.sendMessage(claim);
    if (!grant) throw new Error('No response from the quota refresh worker');
  } catch (cause) {
    noteQuotaStatus(account, Date.now(), { state: 'error', code: 'STORAGE_ERROR', message: errorMessage(cause) });
    throw cause;
  }
  if (!grant.granted) return;

  try {
    if (appAccount(new URL(location.href)) !== account) return;
    const reply = Promise.withResolvers<void>();
    quotaReplies.set(requestId, { account, reply });
    const timeout = window.setTimeout(() => {
      const message = 'executeQuery: no response from the page quota capture';
      noteQuotaStatus(account, Date.now(), { state: 'error', code: 'PARSE_FAILED', message });
      reply.reject(new Error(message));
    }, QUOTA_REFRESH_TIMEOUT_MS + 1_000);
    const command: QuotaRefreshCommand = { channel: QUOTA_REFRESH_CHANNEL, type: 'refresh', account, requestId };
    window.postMessage(command, GEMINI_ORIGIN);
    try {
      await reply.promise;
    } finally {
      window.clearTimeout(timeout);
      quotaReplies.delete(requestId);
    }
  } finally {
    if (appAccount(new URL(location.href)) === account) {
      try {
        await sendWrite({ type: RELEASE_QUOTA_REFRESH, requestId });
      } catch (cause) {
        noteQuotaStatus(account, Date.now(), { state: 'error', code: 'STORAGE_ERROR', message: errorMessage(cause) });
        throw cause;
      }
    }
  }
}

async function saveReading(message: Extract<ReturnType<typeof captureMessageSchema.parse>, { type: 'quota' }>) {
  const { account, observedAt, quota, error, requestId } = message;
  const pending = requestId ? quotaReplies.get(requestId) : undefined;
  if (requestId && pending?.account !== account) return;
  const update = noteQuotaStatus(account, observedAt, error && { state: 'error', ...error });
  if (error) {
    pending?.reply.reject(new Error(error.message));
    return;
  }
  try {
    if (quota) {
      await sendWrite({ type: SAVE_QUOTA, account, observedAt, quota });
      if (pending && currentAccount() === account) await readCachedQuota();
    }
    pending?.reply.resolve();
  } catch (cause) {
    pending?.reply.reject(cause);
    if (transientQuotaStatus.get(account) !== update) return;
    update.status = { state: 'error', code: 'STORAGE_ERROR', message: `Quota write failed: ${errorMessage(cause)}` };
    publish(snapshot(Date.now()));
  }
}

async function appendEvents(events: AppendUsage['events'], revision: number, setLive: boolean) {
  try {
    await sendWrite({ type: APPEND_USAGE, events });
    if (revision === captureRevision && setLive) captureStatus = { state: 'live' };
    await refresh();
  } catch (cause) {
    if (revision !== captureRevision) return;
    captureStatus = { state: 'error', code: 'STORAGE_ERROR', message: `Usage log write failed: ${errorMessage(cause)}` };
    publish(snapshot(Date.now()));
  }
}

window.addEventListener('message', event => {
  if (event.source !== window || event.origin !== GEMINI_ORIGIN || event.data?.channel !== CAPTURE_CHANNEL) return;
  const parsed = captureMessageSchema.safeParse(event.data);
  if (!parsed.success) {
    captureRevision++;
    const issue = parsed.error.issues[0];
    captureStatus = { state: 'error', code: 'PARSE_FAILED',
      message: `Invalid capture message at ${issue?.path.join('.') || 'envelope'} (${issue?.code ?? 'invalid'})` };
    publish(snapshot(Date.now()));
    return;
  }
  if (parsed.data.type === 'quota') {
    void saveReading(parsed.data);
    return;
  }
  if (parsed.data.type === 'sessionComplete') {
    if (parsed.data.account === currentAccount()) syncTurnCompletion();
    return;
  }
  const revision = ++captureRevision;
  if (parsed.data.type === 'error') {
    captureStatus = { state: 'error', code: parsed.data.code, message: parsed.data.message };
    publish(snapshot(Date.now()));
    return;
  }

  const events: AppendUsage['events'] = [];
  let pricingError: string | undefined;
  for (const { conversationId, contextLimit, ...turn } of parsed.data.turns) {
    seenOfficialTurns.add(`${conversationId}:${turn.turnId}`);
    try {
      events.push({ conversationId, contextLimit, turn: { ...turn, costUsd: calculateTurnCostUsd(turn) } });
    } catch (cause) {
      pricingError = errorMessage(cause);
    }
  }
  if (pricingError) {
    captureStatus = { state: 'error', code: 'PARSE_FAILED', message: pricingError };
    publish(snapshot(Date.now()));
  }
  if (events.length) void appendEvents(events, revision, !pricingError);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (Object.hasOwn(changes, quotaStorageKey(currentAccount()))) void readCachedQuota();
  if (Object.keys(changes).some(isUsageStorageKey)) void refresh();
});
void readCachedQuota();
void refresh();

const host = document.createElement('div');
host.id = 'gemini-token-lens';
host.style.display = 'block';
host.style.minInlineSize = '0';
host.style.maxInlineSize = '100%';
const shadowRoot = host.attachShadow({ mode: 'open' });
const composerSelector = 'rich-textarea [contenteditable="true"], [contenteditable="true"][role="textbox"]';
const composerAreaSelector = 'input-area-v2, input-area';
const layoutBoundarySelector = `${composerAreaSelector}, chat-window, main, [role="main"]`;
let mountedComposer: Element | null = null;
let mounted = false;
let idleReply: { account: string; conversationId: string | null; turnId: string | null } | undefined;
let pendingTurn: { account: string; conversationId: string | null; previousTurnId: string | null } | undefined;
let stabilityTimer: number | undefined;
let queuedTurnCheck: number | undefined;

function syncMount() {
  if (host.isConnected && mountedComposer?.isConnected) return;

  const composer = document.querySelector(composerSelector);
  if (!composer) {
    mountedComposer = null;
    host.remove();
    return;
  }

  let anchor = composer.closest(composerAreaSelector) ?? composer.closest('rich-textarea') ?? composer;
  const boundary = anchor.parentElement?.closest(layoutBoundarySelector) ?? document.body;
  // Keep the host above the composer and out of flex rows and grids that size its controls.
  while (anchor.parentElement && anchor.parentElement !== boundary) {
    const layout = getComputedStyle(anchor.parentElement);
    const horizontalFlex = (layout.display === 'flex' || layout.display === 'inline-flex') && layout.flexDirection.startsWith('row');
    if (!horizontalFlex && !['grid', 'inline-grid', 'contents'].includes(layout.display)) break;
    anchor = anchor.parentElement;
  }
  if (anchor.previousElementSibling !== host) anchor.before(host);
  mountedComposer = composer;
  if (!mounted) {
    mountWidget(shadowRoot, store);
    mounted = true;
  }
}

function clearStabilityTimer() {
  window.clearTimeout(stabilityTimer);
  stabilityTimer = undefined;
}

function syncTurnCompletion() {
  const account = appAccount(new URL(location.href));
  const conversationId = geminiConversationId(location.pathname);
  if (pendingTurn && (pendingTurn.account !== account ||
      (pendingTurn.conversationId !== null && pendingTurn.conversationId !== conversationId))) {
    pendingTurn = undefined;
    clearStabilityTimer();
  }
  if (account === undefined) {
    idleReply = undefined;
    return;
  }

  if (isVisibleReplyStreaming(document)) {
    clearStabilityTimer();
    pendingTurn ??= { account, conversationId, previousTurnId:
      idleReply?.account === account && idleReply.conversationId === conversationId ? idleReply.turnId : null };
    pendingTurn.conversationId = conversationId;
    return;
  }

  const turnId = readLatestVisibleResponseId(document);
  if (!pendingTurn) {
    idleReply = { account, conversationId, turnId };
    return;
  }
  if (!conversationId || !turnId || pendingTurn.previousTurnId === turnId || stabilityTimer !== undefined) return;

  const readyAt = Date.now();
  stabilityTimer = window.setTimeout(() => {
    stabilityTimer = undefined;
    if (appAccount(new URL(location.href)) !== account || geminiConversationId(location.pathname) !== conversationId ||
        isVisibleReplyStreaming(document) || readLatestVisibleResponseId(document) !== turnId) return;
    pendingTurn = undefined;
    idleReply = { account, conversationId, turnId };
    const alreadyCaptured = seenOfficialTurns.has(`${conversationId}:${turnId}`) ||
      data.events.some(event => event.conversationId === conversationId && event.turn.turnId === turnId);
    if (!alreadyCaptured) {
      const estimate = readVisibleTurns(document, conversationId, readyAt).find(event => event.turn.turnId === turnId);
      if (estimate) void appendEvents([estimate], captureRevision, captureStatus.state !== 'error');
    }
    window.setTimeout(() => {
      if (appAccount(new URL(location.href)) !== account) return;
      void refreshOfficialQuota('automatic').catch(() => {
        // The request already published its account-scoped capture or storage error.
      });
    }, Math.max(0, readyAt + 2_500 - Date.now()));
  }, 350);
}

function scheduleTurnCheck() {
  if (queuedTurnCheck !== undefined) return;
  queuedTurnCheck = window.setTimeout(() => {
    queuedTurnCheck = undefined;
    syncTurnCompletion();
  }, 50);
}

const observer = new MutationObserver(() => {
  syncMount();
  scheduleTurnCheck();
});
observer.observe(document, { subtree: true, childList: true, attributeFilter: ['contenteditable', 'role', 'aria-busy'] });
syncMount();
scheduleTurnCheck();

const updateTimeAndRoute = () => {
  if (currentAccount() !== quotaReadAccount) void readCachedQuota();
  scheduleTurnCheck();
  publish(snapshot(Date.now()));
};
window.navigation?.addEventListener('currententrychange', updateTimeAndRoute);
window.addEventListener('pageshow', updateTimeAndRoute);
document.addEventListener('visibilitychange', updateTimeAndRoute);
window.setInterval(updateTimeAndRoute, 30_000);
