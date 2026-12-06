import { useState } from 'react';
import type { RollingBurnWindow } from '../../contracts/usage';
import {
  formatBucketLabel,
  formatBucketShortTick,
  formatTokens,
  formatUsd,
} from '../format';

interface BurnChartProps {
  rolling5h: RollingBurnWindow;
  rolling7d: RollingBurnWindow;
}

export function BurnChart({ rolling5h, rolling7d }: BurnChartProps) {
  const [windowKey, setWindowKey] = useState<'5h' | '7d'>('5h');
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const activeWindow = windowKey === '5h' ? rolling5h : rolling7d;
  const buckets = activeWindow.buckets;

  const svgWidth = 320;
  const svgHeight = 76;
  const padTop = 8;
  const padBottom = 18;
  const plotHeight = svgHeight - padTop - padBottom;

  const maxTokens = Math.max(1, ...buckets.map((b) => b.totalTokens));
  const count = Math.max(1, buckets.length);
  const slotWidth = svgWidth / count;
  const barWidth = Math.min(28, Math.max(10, slotWidth * 0.56));

  const points = buckets.map((b, i) => {
    const cx = i * slotWidth + slotWidth / 2;
    const ratio = b.totalTokens / maxTokens;
    const h = b.totalTokens > 0 ? Math.max(3, ratio * plotHeight) : 1.5;
    const y = padTop + (plotHeight - h);
    return { cx, y, h, bucket: b };
  });

  const polylinePoints = points
    .map((p) => `${p.cx.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ');

  const hoveredBucket =
    hoveredIndex !== null && hoveredIndex < buckets.length
      ? buckets[hoveredIndex]
      : null;

  return (
    <div className="gtl-section">
      <div className="gtl-sec-head">
        <div className="gtl-seg-tabs" role="tablist" aria-label="真实燃烧时间窗口">
          <button
            type="button"
            role="tab"
            aria-selected={windowKey === '5h'}
            className="gtl-tab"
            data-active={windowKey === '5h'}
            onClick={() => {
              setWindowKey('5h');
              setHoveredIndex(null);
            }}
          >
            5h 燃烧
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={windowKey === '7d'}
            className="gtl-tab"
            data-active={windowKey === '7d'}
            onClick={() => {
              setWindowKey('7d');
              setHoveredIndex(null);
            }}
          >
            7d 燃烧
          </button>
        </div>

        <div className="gtl-burn-totals">
          <strong>{formatTokens(activeWindow.totalTokens)}</strong>
          <span>·</span>
          <span>{formatUsd(activeWindow.totalCostUsd)}</span>
        </div>
      </div>

      <div className="gtl-chart-wrap" onMouseLeave={() => setHoveredIndex(null)}>
        <svg
          className="gtl-chart-svg"
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={`${windowKey} 真实 Token 燃烧曲线`}
        >
          {/* Baseline hairline */}
          <line
            x1={0}
            y1={padTop + plotHeight}
            x2={svgWidth}
            y2={padTop + plotHeight}
            stroke="var(--gtl-chart-grid)"
            strokeWidth={1}
          />
          <line
            x1={0}
            y1={padTop + plotHeight * 0.5}
            x2={svgWidth}
            y2={padTop + plotHeight * 0.5}
            stroke="var(--gtl-chart-grid)"
            strokeWidth={1}
            strokeDasharray="2 3"
          />

          {/* Bars */}
          {points.map((p, i) => (
            <g
              key={p.bucket.startTimestamp}
              onMouseEnter={() => setHoveredIndex(i)}
            >
              {/* Invisible hit column for effortless hover */}
              <rect
                x={i * slotWidth}
                y={0}
                width={slotWidth}
                height={svgHeight}
                fill="transparent"
                style={{ cursor: 'pointer' }}
              />
              <rect
                className="gtl-chart-bar"
                data-active={hoveredIndex === i}
                x={p.cx - barWidth / 2}
                y={p.y}
                width={barWidth}
                height={p.h}
                rx={3}
              />
              <text
                className="gtl-chart-tick"
                x={p.cx}
                y={svgHeight - 3}
              >
                {formatBucketShortTick(
                  p.bucket.startTimestamp,
                  activeWindow.windowHours,
                )}
              </text>
            </g>
          ))}

          {/* Trend polyline overlay */}
          {points.length > 1 && activeWindow.totalTokens > 0 ? (
            <polyline
              fill="none"
              stroke="var(--gtl-chart-line)"
              strokeWidth={1.6}
              strokeLinecap="round"
              strokeLinejoin="round"
              points={polylinePoints}
              style={{ pointerEvents: 'none', opacity: 0.9 }}
            />
          ) : null}

          {/* Active point highlight */}
          {hoveredIndex !== null && points[hoveredIndex] ? (
            <circle
              cx={points[hoveredIndex].cx}
              cy={points[hoveredIndex].y}
              r={3}
              fill="var(--gtl-chart-line)"
              stroke="var(--gtl-surface-solid)"
              strokeWidth={1.5}
              style={{ pointerEvents: 'none' }}
            />
          ) : null}
        </svg>
      </div>

      <div className="gtl-chart-footnote">
        {hoveredBucket ? (
          <span className="gtl-chart-bucket-readout">
            {formatBucketLabel(
              hoveredBucket.startTimestamp,
              hoveredBucket.endTimestamp,
              activeWindow.windowHours,
            )}
            {' · '}
            {formatTokens(hoveredBucket.totalTokens)} tok ·{' '}
            {formatUsd(hoveredBucket.totalCostUsd)}
          </span>
        ) : (
          <span>仅记录本地真实已烧用量 · 不虚构官方配额</span>
        )}
      </div>
    </div>
  );
}
