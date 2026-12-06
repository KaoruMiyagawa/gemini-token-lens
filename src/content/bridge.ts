import { errorMessage, GEMINI_ORIGIN, geminiAccountId, geminiConversationId } from '../adapters/GeminiAdapter';
import type { CapturedQuota } from '../adapters/SiteAdapter';
import { APPEND_USAGE, type AppendResult, type AppendUsage } from '../background/protocol';
import type { CaptureStatus, WidgetSnapshot } from '../contracts/usage';
import { calculateTurnCostUsd } from '../core/pricing';
import { aggregateConversation, aggregateMonthToDate, aggregateRollingWindow, createUsageLog, isUsageStorageKey } from '../core/storage';
import { createWidgetStore } from '../core/widgetStore';
import { mountWidget } from '../ui/mount';
import { CAPTURE_CHANNEL, captureMessageSchema } from './captureMessage';
import type { CaptureFailure } from './captureProtocol';

const log = createUsageLog(chrome.storage.local);
let data: Awaited<ReturnType<typeof log.read>> = { events: [], subscriptionMonthlyUsd: null };
let captureStatus: CaptureStatus = { state: 'idle' };
let readError: CaptureStatus | undefined;
let writeError: CaptureStatus | undefined;
let readRevision = 0;
let captureRevision = 0;
let feeRevision = 0;
const quotaByAccount = new Map<string, { observedAt: number; quota: CapturedQuota; error?: CaptureFailure }>();

function currentQuota(quota: CapturedQuota | undefined, now: number): CapturedQuota {
  const window5h = quota?.window5h;
  const weekly = quota?.weekly;
  const current: NonNullable<CapturedQuota> = {};
  if (window5h && window5h.resetAt > now) current.window5h = window5h;
  if (weekly && weekly.resetAt > now) current.weekly = weekly;
  return current.window5h || current.weekly ? current : null;
}

function snapshot(now: number): WidgetSnapshot {
  const reading = quotaByAccount.get(geminiAccountId(new URL(location.href)) ?? '0');
  const quotaError: CaptureStatus | undefined = reading?.error && { state: 'error', ...reading.error };
  return {
    platform: 'gemini', subscriptionMonthlyUsd: data.subscriptionMonthlyUsd,
    status: readError ?? writeError ?? (captureStatus.state === 'error' ? captureStatus : quotaError ?? captureStatus),
    conversation: aggregateConversation(data.events, geminiConversationId(location.pathname)),
    rolling5h: aggregateRollingWindow(data.events, 5, now),
    rolling7d: aggregateRollingWindow(data.events, 168, now),
    monthToDateCostUsd: aggregateMonthToDate(data.events, now),
    quota: currentQuota(reading?.quota, now),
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
    const { account, observedAt, quota, error } = parsed.data;
    const previous = quotaByAccount.get(account);
    if (!previous || observedAt >= previous.observedAt) {
      quotaByAccount.set(account, { observedAt, quota, error });
      publish(snapshot(Date.now()));
    }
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
  if (events.length === 0) return;

  const request: AppendUsage = { type: APPEND_USAGE, events };
  void (async () => {
    try {
      const result: AppendResult | undefined = await chrome.runtime.sendMessage(request);
      if (!result?.ok) throw new Error(result?.message ?? 'No response from the usage log worker');
      if (revision === captureRevision && !pricingError) captureStatus = { state: 'live' };
      await refresh();
    } catch (cause) {
      if (revision !== captureRevision) return;
      captureStatus = { state: 'error', code: 'STORAGE_ERROR', message: `Usage log write failed: ${errorMessage(cause)}` };
      publish(snapshot(Date.now()));
    }
  })();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && Object.keys(changes).some(isUsageStorageKey)) void refresh();
});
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

const observer = new MutationObserver(syncMount);
observer.observe(document, { subtree: true, childList: true, attributeFilter: ['contenteditable', 'role'] });
syncMount();

const updateTimeAndRoute = () => publish(snapshot(Date.now()));
window.navigation?.addEventListener('currententrychange', updateTimeAndRoute);
window.addEventListener('pageshow', updateTimeAndRoute);
document.addEventListener('visibilitychange', updateTimeAndRoute);
window.setInterval(updateTimeAndRoute, 30_000);
