import type { CaptureStatus } from '../contracts/usage';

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

export function formatResetCountdown(resetAt: number, now = Date.now()): string {
  const diffMs = resetAt - now;
  if (!Number.isFinite(diffMs) || diffMs <= 0) return '即将重置';
  const totalMinutes = Math.ceil(diffMs / 60_000);
  if (totalMinutes < 60) return `${totalMinutes}m 后重置`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours < 24) {
    return mins > 0 ? `${hours}h ${mins}m 后重置` : `${hours}h 后重置`;
  }
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `${days}天 ${remHours}h 后重置` : `${days}天 后重置`;
}

export function formatSyncAge(observedAt: number, now = Date.now()): string {
  const diffMs = now - observedAt;
  if (!Number.isFinite(diffMs) || diffMs < 60_000) return '刚刚同步';
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 60) return `${diffMin}分钟前`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}小时前`;
  return `${Math.floor(diffHr / 24)}天前`;
}

export function formatQuotaDeltaPct(deltaPct: number): string {
  if (!Number.isFinite(deltaPct) || deltaPct <= 0) return '+0%';
  if (deltaPct < 0.1) return `+${deltaPct.toFixed(3)}%`;
  if (deltaPct < 1) return `+${deltaPct.toFixed(2)}%`;
  if (deltaPct < 10) return `+${Number(deltaPct.toFixed(1))}%`;
  return `+${Math.round(deltaPct)}%`;
}

export function formatTrackingSince(timestamp: number): string {
  const d = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `自 ${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} 起`;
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

export function formatBucketLabel(startTs: number, endTs: number, windowHours: 5 | 168): string {
  const start = new Date(startTs);
  const end = new Date(endTs);
  if (windowHours === 5) {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(start.getHours())}:00–${pad(end.getHours())}:00`;
  }
  const month = start.getMonth() + 1;
  const day = start.getDate();
  return `${month}/${day}`;
}

export function formatBucketShortTick(startTs: number, windowHours: 5 | 168): string {
  const d = new Date(startTs);
  if (windowHours === 5) {
    return `${String(d.getHours()).padStart(2, '0')}h`;
  }
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export interface PaybackSummary {
  state: 'unconfigured' | 'free' | 'recovered' | 'in_progress';
  headline: string;
  percent: number | null;
}

export function computePaybackSummary(
  monthToDateCostUsd: number,
  subscriptionMonthlyUsd: number | null,
): PaybackSummary {
  if (subscriptionMonthlyUsd === null) {
    return {
      state: 'unconfigured',
      headline: '未配置月费 · 点击设置套餐',
      percent: null,
    };
  }
  if (subscriptionMonthlyUsd <= 0) {
    return {
      state: 'free',
      headline: `免费档 · 等效 API ${formatUsd(monthToDateCostUsd)}`,
      percent: null,
    };
  }

  const ratio = monthToDateCostUsd / subscriptionMonthlyUsd;
  const pct = Math.round(ratio * 100);
  const delta = monthToDateCostUsd - subscriptionMonthlyUsd;

  if (delta >= 0) {
    return {
      state: 'recovered',
      headline: `已回本 ${pct}% · 省下 ${formatUsd(delta)}`,
      percent: pct,
    };
  }

  return {
    state: 'in_progress',
    headline: `已回本 ${pct}% · 距回本差 ${formatUsd(Math.abs(delta))}`,
    percent: pct,
  };
}

export function getErrorGuidance(
  status: Extract<CaptureStatus, { state: 'error' }>,
): { title: string; hint: string } {
  switch (status.code) {
    case 'ENDPOINT_CHANGED':
      return {
        title: '采集端点失效',
        hint: 'Google 网页端 RPC 协议或路径可能已变更，已暂停估算以避免失真。请刷新页面或更新扩展适配器。',
      };
    case 'PARSE_FAILED':
      return {
        title: '用量解析失败',
        hint: '响应体缺少可验证的 Token 元数据或结构发生变化，拒绝虚构数字。请查看模型响应格式或稍后重试。',
      };
    case 'STORAGE_ERROR':
      return {
        title: '本地存储异常',
        hint: '扩展读写本地用量日志失败，请检查浏览器存储空间或在扩展管理页重新加载。',
      };
  }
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
