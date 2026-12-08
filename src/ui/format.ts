import type { CaptureStatus } from '../contracts/usage';
import { messages, type WidgetLanguage } from './i18n';

export type ContextSeverity = 'normal' | 'amber' | 'danger';

export function getContextSeverity(ratio: number | null): ContextSeverity {
  if (ratio === null || !Number.isFinite(ratio)) return 'normal';
  if (ratio >= 0.9) return 'danger';
  if (ratio >= 0.75) return 'amber';
  return 'normal';
}

export function formatUsd(value: number, compact = false): string {
  const safe = Number.isFinite(value) && value >= 0 ? value : 0;
  if (safe > 0 && safe < 0.01) {
    return `$${safe.toFixed(4)}`;
  }
  if (compact && safe >= 1000) {
    return `$${(safe / 1000).toFixed(2)}k`;
  }
  return `$${safe.toFixed(2)}`;
}

export function formatTokens(tokens: number): string {
  const safe = Number.isFinite(tokens) && tokens >= 0 ? tokens : 0;
  if (safe >= 1_000_000) {
    const m = safe / 1_000_000;
    return `${m >= 10 ? m.toFixed(1) : m.toFixed(2)}M`;
  }
  if (safe >= 1_000) {
    const k = safe / 1_000;
    return `${k >= 100 ? k.toFixed(0) : k.toFixed(1)}K`;
  }
  return Math.round(safe).toLocaleString('en-US');
}

export function formatResetCountdown(
  resetAt: number,
  now = Date.now(),
  lang: WidgetLanguage = 'zh',
  compact = false,
): string {
  const copy = messages[lang];
  const diffMs = resetAt - now;
  if (!Number.isFinite(diffMs) || diffMs <= 0) return copy.resetSoon;
  const totalMinutes = Math.ceil(diffMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;

  let duration: string;
  if (hours === 0) {
    duration = `${mins}m`;
  } else if (days === 0) {
    duration = mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  } else {
    const dayLabel = copy.days(days);
    duration = remHours > 0 ? `${dayLabel} ${remHours}h` : dayLabel;
  }
  return compact ? duration : copy.resetsIn(duration);
}

export function formatSyncAge(
  observedAt: number,
  now = Date.now(),
  lang: WidgetLanguage = 'zh',
): string {
  const copy = messages[lang];
  const diffMs = now - observedAt;
  if (!Number.isFinite(diffMs) || diffMs < 60_000) return copy.syncedNow;
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 60) return copy.syncedMinutes(diffMin);
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return copy.syncedHours(diffHr);
  return copy.syncedDays(Math.floor(diffHr / 24));
}

export function formatQuotaDeltaPct(deltaPct: number): string {
  if (!Number.isFinite(deltaPct) || deltaPct <= 0) return '+0%';
  if (deltaPct < 0.1) return `+${deltaPct.toFixed(3)}%`;
  if (deltaPct < 1) return `+${deltaPct.toFixed(2)}%`;
  if (deltaPct < 10) return `+${Number(deltaPct.toFixed(1))}%`;
  return `+${Math.round(deltaPct)}%`;
}

export function formatTrackingSince(timestamp: number, lang: WidgetLanguage = 'zh'): string {
  const d = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}`;
  return messages[lang].trackingSince(date);
}

export function formatExactTokens(tokens: number): string {
  const safe = Number.isFinite(tokens) && tokens >= 0 ? Math.round(tokens) : 0;
  return safe.toLocaleString('en-US');
}

export function formatPercent(ratio: number): string {
  if (!Number.isFinite(ratio) || ratio <= 0) return '0%';
  const pct = ratio * 100;
  if (pct < 0.1) return '<0.1%';
  if (pct >= 100) return `${Math.round(pct)}%`;
  return pct >= 10 ? `${pct.toFixed(1)}%` : `${pct.toFixed(1)}%`;
}

const englishBucketDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
const shortBucketDates = {
  zh: new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric' }),
  en: new Intl.DateTimeFormat('en-US', { month: 'numeric', day: 'numeric' }),
};

export function formatBucketLabel(
  startTs: number,
  endTs: number,
  windowHours: 5 | 168,
  lang: WidgetLanguage = 'zh',
): string {
  const start = new Date(startTs);
  const end = new Date(endTs);
  if (windowHours === 5) {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(start.getHours())}:00–${pad(end.getHours())}:00`;
  }
  if (!Number.isFinite(startTs) || Number.isNaN(start.getTime())) return '—';
  return (lang === 'en' ? englishBucketDate : shortBucketDates.zh).format(start);
}

export function formatBucketShortTick(
  startTs: number,
  windowHours: 5 | 168,
  lang: WidgetLanguage = 'zh',
): string {
  const d = new Date(startTs);
  if (Number.isNaN(d.getTime())) return '—';
  if (windowHours === 5) {
    return `${String(d.getHours()).padStart(2, '0')}h`;
  }
  return shortBucketDates[lang].format(d);
}

export interface PaybackSummary {
  state: 'unconfigured' | 'free' | 'recovered' | 'in_progress';
  headline: string;
  percent: number | null;
}

export function computePaybackSummary(
  monthToDateCostUsd: number,
  subscriptionMonthlyUsd: number | null,
  lang: WidgetLanguage = 'zh',
): PaybackSummary {
  const copy = messages[lang];
  if (subscriptionMonthlyUsd === null) {
    return {
      state: 'unconfigured',
      headline: copy.paybackUnconfigured,
      percent: null,
    };
  }
  if (subscriptionMonthlyUsd <= 0) {
    return {
      state: 'free',
      headline: copy.paybackFree(formatUsd(monthToDateCostUsd)),
      percent: null,
    };
  }

  const ratio = monthToDateCostUsd / subscriptionMonthlyUsd;
  const pct = Math.round(ratio * 100);
  const delta = monthToDateCostUsd - subscriptionMonthlyUsd;

  if (delta >= 0) {
    return {
      state: 'recovered',
      headline: copy.paybackRecovered(pct, formatUsd(delta)),
      percent: pct,
    };
  }

  return {
    state: 'in_progress',
    headline: copy.paybackProgress(pct, formatUsd(Math.abs(delta))),
    percent: pct,
  };
}

export function getErrorGuidance(
  status: Extract<CaptureStatus, { state: 'error' }>,
  lang: WidgetLanguage = 'zh',
): { title: string; hint: string } {
  return messages[lang].errors[status.code];
}

export interface PlanPreset {
  id: string;
  label: string;
  contextLimit: number;
  monthlyUsd: number;
  note: string;
}

export const PLAN_PRESETS: PlanPreset[] = [
  { id: 'free', label: 'Free', contextLimit: 32_000, monthlyUsd: 0, note: '32K · $0' },
  { id: 'pro', label: 'AI Pro', contextLimit: 1_000_000, monthlyUsd: 20, note: '1M · $20' },
  { id: 'ultra', label: 'AI Ultra', contextLimit: 2_000_000, monthlyUsd: 249.99, note: '2M · $250' },
];
