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

  const svgWidth = 296;
  const svgHeight = 74;
  const padTop = 6;
  const padBottom = 18;
  const plotHeight = svgHeight - padTop - padBottom;

  const maxTokens = Math.max(1, ...buckets.map((b) => b.totalTokens));
  const count = Math.max(1, buckets.length);
  const slotWidth = svgWidth / count;
  const barWidth = Math.min(26, Math.max(12, slotWidth * 0.48));

  const hoveredBucket =
    hoveredIndex !== null && hoveredIndex < buckets.length
      ? buckets[hoveredIndex]
      : null;

  return (
    <div className="gtl-section">
      <div className="gtl-sec-head">
        <div className="gtl-text-tabs" role="tablist" aria-label="真实燃烧时间窗口">
          <button
            type="button"
            role="tab"
            aria-selected={windowKey === '5h'}
            className="gtl-text-tab"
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
            className="gtl-text-tab"
            data-active={windowKey === '7d'}
            onClick={() => {
              setWindowKey('7d');
              setHoveredIndex(null);
            }}
          >
            7d 燃烧
          </button>
        </div>

        <div className="gtl-burn-summary">
          {hoveredBucket ? (
            <>
              <span>
                {formatBucketLabel(
                  hoveredBucket.startTimestamp,
                  hoveredBucket.endTimestamp,
                  activeWindow.windowHours,
                )}
              </span>
              {' · '}
              <strong>
                {activeWindow.estimated ? '~' : ''}
                {formatTokens(hoveredBucket.totalTokens)}
              </strong>
              {' · '}
              <span>
                {activeWindow.estimated ? '~' : ''}
                {formatUsd(hoveredBucket.totalCostUsd)}
              </span>
            </>
          ) : (
            <>
              <strong>
                {activeWindow.estimated ? '~' : ''}
                {formatTokens(activeWindow.totalTokens)}
              </strong>
              {' · '}
              <span>
                {activeWindow.estimated ? '~' : ''}
                {formatUsd(activeWindow.totalCostUsd)}
              </span>
            </>
          )}
        </div>
      </div>

      <div className="gtl-chart-wrap" onMouseLeave={() => setHoveredIndex(null)}>
        <svg
          className="gtl-chart-svg"
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={`${windowKey} 真实 Token 燃烧趋势`}
        >
          {buckets.map((bucket, i) => {
            const cx = i * slotWidth + slotWidth / 2;
            const ratio = bucket.totalTokens / maxTokens;
            const isEmpty = bucket.totalTokens <= 0;
            const h = isEmpty ? 3 : Math.max(5, ratio * plotHeight);
            const y = padTop + (plotHeight - h);
            const active = hoveredIndex === i;

            return (
              <g
                key={bucket.startTimestamp}
                onMouseEnter={() => setHoveredIndex(i)}
              >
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
                  data-active={active}
                  data-empty={isEmpty}
                  x={cx - barWidth / 2}
                  y={y}
                  width={barWidth}
                  height={h}
                  rx={4}
                />
                <text
                  className="gtl-chart-tick"
                  data-active={active}
                  x={cx}
                  y={svgHeight - 2}
                >
                  {formatBucketShortTick(
                    bucket.startTimestamp,
                    activeWindow.windowHours,
                  )}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
