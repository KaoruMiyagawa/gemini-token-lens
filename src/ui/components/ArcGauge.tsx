import { useState } from 'react';
import type { RollingBurnWindow } from '../../contracts/usage';
import {
  formatResetCountdown,
  formatTokens,
  formatUsd,
} from '../format';
import { messages, type WidgetLanguage } from '../i18n';

interface ArcGaugeProps {
  title: string;
  windowHours: 5 | 168;
  quota?: { percentUsed: number; resetAt: number };
  rolling: RollingBurnWindow;
  warnThreshold?: number;
  dangerThreshold?: number;
  interactive?: boolean;
  selected?: boolean;
  onClick?: () => void;
  lang?: WidgetLanguage;
}

/**
 * Computes elapsed fraction [0, 1] of the current rolling window from resetAt.
 * Used to render a CodexBar-inspired pace marker along the arc.
 */
function computeElapsedRatio(resetAt: number, windowHours: 5 | 168, now: number): number | null {
  const windowMs = windowHours * 3_600_000;
  const remaining = resetAt - now;
  if (!Number.isFinite(remaining)) return null;
  const elapsed = windowMs - remaining;
  if (elapsed < 0 || elapsed > windowMs) return null;
  return Math.max(0, Math.min(1, elapsed / windowMs));
}

export function ArcGauge({
  title,
  windowHours,
  quota,
  rolling,
  warnThreshold = 75,
  dangerThreshold = 90,
  interactive = false,
  selected = false,
  onClick,
  lang = 'zh',
}: ArcGaugeProps) {
  const [hovered, setHovered] = useState(false);
  const copy = messages[lang];
  const now = Date.now();

  const hasQuota = quota !== undefined && Number.isFinite(quota.percentUsed);
  const pct = hasQuota ? Math.max(0, Math.min(100, quota.percentUsed)) : 0;
  const severity = hasQuota
    ? pct >= dangerThreshold
      ? 'danger'
      : pct >= warnThreshold
        ? 'amber'
        : 'normal'
    : 'normal';
  const elapsedRatio = hasQuota
    ? computeElapsedRatio(quota.resetAt, windowHours, now)
    : null;

  // 240-degree open arc geometry (from 150deg to 390deg)
  const size = 96;
  const cx = size / 2;
  const cy = size / 2 + 4;
  const r = 36;
  const startAngleDeg = 150;
  const sweepDeg = 240;

  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const polar = (angleDeg: number, radius = r) => ({
    x: cx + radius * Math.cos(toRad(angleDeg)),
    y: cy + radius * Math.sin(toRad(angleDeg)),
  });

  const start = polar(startAngleDeg);
  const end = polar(startAngleDeg + sweepDeg);
  const trackPath = `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 1 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;

  const arcLength = (sweepDeg / 360) * 2 * Math.PI * r;
  const fillLength = hasQuota ? (pct / 100) * arcLength : 0;
  const dashOffset = arcLength - fillLength;

  // Pace tick position along the arc
  const pacePoint =
    elapsedRatio !== null
      ? {
          inner: polar(startAngleDeg + elapsedRatio * sweepDeg, r - 5),
          outer: polar(startAngleDeg + elapsedRatio * sweepDeg, r + 5),
        }
      : null;

  const paceDiff =
    hasQuota && elapsedRatio !== null ? pct - elapsedRatio * 100 : null;
  const pace =
    paceDiff === null
      ? null
      : paceDiff > 12
        ? 'fast'
        : paceDiff < -12
          ? 'ample'
          : 'steady';

  const Tag = interactive ? 'button' : 'div';

  return (
    <Tag
      type={interactive ? 'button' : undefined}
      className="gtl-arc-card"
      data-interactive={interactive}
      data-selected={selected}
      data-severity={severity}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={interactive ? onClick : undefined}
      aria-pressed={interactive ? selected : undefined}
    >
      <div className="gtl-arc-svg-wrap">
        <svg
          className="gtl-arc-svg"
          viewBox={`0 0 ${size} ${size - 8}`}
          role="img"
          aria-label={
            hasQuota
              ? copy.quotaUsed(title, Math.round(pct))
              : copy.quotaUnavailable(title)
          }
        >
          {/* Background arc track */}
          <path
            d={trackPath}
            fill="none"
            stroke="var(--gtl-track)"
            strokeWidth={5.5}
            strokeLinecap="round"
          />

          {/* Active arc fill */}
          {hasQuota && pct > 0 ? (
            <path
              className="gtl-arc-fill"
              data-severity={severity}
              d={trackPath}
              fill="none"
              strokeWidth={5.5}
              strokeLinecap="round"
              strokeDasharray={`${arcLength.toFixed(2)} ${arcLength.toFixed(2)}`}
              strokeDashoffset={dashOffset.toFixed(2)}
            />
          ) : null}

          {/* CodexBar-inspired Time Pace Tick */}
          {pacePoint ? (
            <line
              x1={pacePoint.inner.x.toFixed(2)}
              y1={pacePoint.inner.y.toFixed(2)}
              x2={pacePoint.outer.x.toFixed(2)}
              y2={pacePoint.outer.y.toFixed(2)}
              stroke="var(--gtl-pace-tick)"
              strokeWidth={1.6}
              strokeLinecap="round"
            />
          ) : null}
        </svg>

        <div className="gtl-arc-center">
          <span
            className="gtl-arc-pct"
            data-severity={severity}
            data-empty={!hasQuota}
          >
            {hasQuota ? `${Math.round(pct)}%` : '—'}
          </span>
          <span className="gtl-arc-title">{title}</span>
        </div>
      </div>

      <div className="gtl-arc-foot">
        {hovered && rolling.totalTokens > 0 ? (
          <span className="gtl-arc-burn">
            {formatTokens(rolling.totalTokens)} · {formatUsd(rolling.totalCostUsd)}
          </span>
        ) : hasQuota ? (
          <span className="gtl-arc-meta">
            <span title={formatResetCountdown(quota.resetAt, now, lang)}>
              {formatResetCountdown(quota.resetAt, now, lang, true)}
            </span>
            {pace ? (
              <>
                <span className="gtl-dot-sep">·</span>
                <span className="gtl-pace-tag" data-pace={pace}>
                  {copy[pace]}
                </span>
              </>
            ) : null}
          </span>
        ) : (
          <span className="gtl-arc-meta">{copy.noQuota}</span>
        )}
      </div>
    </Tag>
  );
}
