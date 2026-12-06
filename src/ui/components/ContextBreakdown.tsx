import { useState } from 'react';
import type { ConversationMetrics } from '../../contracts/usage';
import {
  formatExactTokens,
  formatPercent,
  formatTokens,
  getContextSeverity,
} from '../format';

interface ContextBreakdownProps {
  conversation: ConversationMetrics | null;
  effectiveLimit: number | null;
}

type SegmentKey = 'input' | 'thinking' | 'output';

interface SegmentInfo {
  key: SegmentKey;
  label: string;
  tokens: number;
  shareOfTurn: number;
  widthPct: number;
  className: string;
}

export function ContextBreakdown({
  conversation,
  effectiveLimit,
}: ContextBreakdownProps) {
  const [hovered, setHovered] = useState<SegmentKey | null>(null);

  if (!conversation) {
    return (
      <div className="gtl-section">
        <div className="gtl-sec-head">
          <span className="gtl-sec-title">本轮上下文拆解</span>
          <span className="gtl-ratio-badge">等待采集</span>
        </div>
        <div className="gtl-breakdown-bar" aria-hidden="true" />
        <div className="gtl-empty-note">发送对话后将实时拆解 Input / Thinking / Output 用量。</div>
      </div>
    );
  }

  const { lastTurn } = conversation;
  const turnTotal =
    lastTurn.inputTokens + lastTurn.thinkingTokens + lastTurn.outputTokens;
  const denom = Math.max(turnTotal, 1);

  const usageRatio =
    effectiveLimit && effectiveLimit > 0 ? turnTotal / effectiveLimit : null;
  const severity = getContextSeverity(usageRatio);

  // If we have a context limit, fill the bar proportionally to limit; otherwise fill 100% of turn.
  const barScale = usageRatio !== null ? Math.min(1, usageRatio) * 100 : 100;

  const segments: SegmentInfo[] = [
    {
      key: 'input',
      label: 'Input',
      tokens: lastTurn.inputTokens,
      shareOfTurn: lastTurn.inputTokens / denom,
      widthPct: (lastTurn.inputTokens / denom) * barScale,
      className: 'gtl-seg-input',
    },
    {
      key: 'thinking',
      label: 'Thinking',
      tokens: lastTurn.thinkingTokens,
      shareOfTurn: lastTurn.thinkingTokens / denom,
      widthPct: (lastTurn.thinkingTokens / denom) * barScale,
      className: 'gtl-seg-thinking',
    },
    {
      key: 'output',
      label: 'Output',
      tokens: lastTurn.outputTokens,
      shareOfTurn: lastTurn.outputTokens / denom,
      widthPct: (lastTurn.outputTokens / denom) * barScale,
      className: 'gtl-seg-output',
    },
  ];

  const activeSegment = segments.find((s) => s.key === hovered) ?? null;

  return (
    <div className="gtl-section" data-severity={severity}>
      <div className="gtl-sec-head">
        <span className="gtl-sec-title">
          <span>本轮上下文</span>
          <span className="gtl-model-tag" title={lastTurn.model}>
            {lastTurn.model}
          </span>
        </span>
        <span className="gtl-ratio-badge" data-severity={severity}>
          {effectiveLimit
            ? `${formatTokens(turnTotal)} / ${formatTokens(effectiveLimit)} · ${formatPercent(usageRatio ?? 0)}`
            : `${formatTokens(turnTotal)} tok`}
        </span>
      </div>

      <div
        className="gtl-breakdown-bar"
        data-hovering={hovered !== null}
        onMouseLeave={() => setHovered(null)}
        role="img"
        aria-label={`Input ${formatExactTokens(lastTurn.inputTokens)}, Thinking ${formatExactTokens(lastTurn.thinkingTokens)}, Output ${formatExactTokens(lastTurn.outputTokens)}`}
      >
        {segments.map((seg) =>
          seg.tokens > 0 ? (
            <div
              key={seg.key}
              className={`gtl-breakdown-seg ${seg.className}`}
              data-active={hovered === seg.key}
              style={{ width: `${Math.max(seg.widthPct, 1.5)}%` }}
              onMouseEnter={() => setHovered(seg.key)}
            />
          ) : null,
        )}
      </div>

      <div className="gtl-breakdown-footer">
        {activeSegment ? (
          <div className="gtl-hover-readout">
            <span className="gtl-hover-readout-left">
              <span className={`gtl-legend-swatch ${activeSegment.className}`} />
              <span>{activeSegment.label}</span>
            </span>
            <span className="gtl-hover-readout-right">
              {formatExactTokens(activeSegment.tokens)} tok · {formatPercent(activeSegment.shareOfTurn)}
            </span>
          </div>
        ) : (
          <div className="gtl-legend">
            {segments.map((seg) => (
              <span
                key={seg.key}
                className="gtl-legend-item"
                data-active={hovered === seg.key}
                onMouseEnter={() => setHovered(seg.key)}
                onMouseLeave={() => setHovered(null)}
              >
                <span className={`gtl-legend-swatch ${seg.className}`} />
                <span>{seg.label}</span>
                <span className="gtl-legend-val">{formatTokens(seg.tokens)}</span>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
