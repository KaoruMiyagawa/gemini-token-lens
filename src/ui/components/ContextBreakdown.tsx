import { useState } from 'react';
import type { ConversationMetrics } from '../../contracts/usage';
import {
  formatExactTokens,
  formatPercent,
  formatTokens,
  getContextSeverity,
} from '../format';
import { messages, type WidgetLanguage } from '../i18n';

interface ContextBreakdownProps {
  conversation: ConversationMetrics | null;
  effectiveLimit: number | null;
  lang?: WidgetLanguage;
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
  lang = 'zh',
}: ContextBreakdownProps) {
  const [hovered, setHovered] = useState<SegmentKey | null>(null);
  const copy = messages[lang];

  if (!conversation) {
    return (
      <div className="gtl-section">
        <div className="gtl-sec-head">
          <span className="gtl-sec-title">{copy.turnContext}</span>
          <span className="gtl-ratio-text">{copy.awaitingData}</span>
        </div>
        <div className="gtl-breakdown-bar" aria-hidden="true" />
        <div className="gtl-empty-note">{copy.emptyContext}</div>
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
  const barScale = usageRatio !== null ? Math.min(1, usageRatio) * 100 : 100;

  const segments: SegmentInfo[] = [
    {
      key: 'input',
      label: copy.input,
      tokens: lastTurn.inputTokens,
      shareOfTurn: lastTurn.inputTokens / denom,
      widthPct: (lastTurn.inputTokens / denom) * barScale,
      className: 'gtl-seg-input',
    },
    {
      key: 'thinking',
      label: copy.thinking,
      tokens: lastTurn.thinkingTokens,
      shareOfTurn: lastTurn.thinkingTokens / denom,
      widthPct: (lastTurn.thinkingTokens / denom) * barScale,
      className: 'gtl-seg-thinking',
    },
    {
      key: 'output',
      label: copy.output,
      tokens: lastTurn.outputTokens,
      shareOfTurn: lastTurn.outputTokens / denom,
      widthPct: (lastTurn.outputTokens / denom) * barScale,
      className: 'gtl-seg-output',
    },
  ];

  const activeSegment = segments.find((s) => s.key === hovered) ?? null;
  const segmentSummary = segments
    .map((segment) => `${segment.label} ${formatExactTokens(segment.tokens)}`)
    .join(', ');

  return (
    <div className="gtl-section" data-severity={severity}>
      <div className="gtl-sec-head">
        <span className="gtl-sec-title">
          <span>{copy.context}</span>
          <span className="gtl-model-subtle" title={lastTurn.model}>
            {lastTurn.model}
          </span>
        </span>
        <span className="gtl-ratio-text" data-severity={severity}>
          {effectiveLimit
            ? `${formatTokens(turnTotal)} / ${formatTokens(effectiveLimit)} · ${formatPercent(usageRatio ?? 0)}`
            : `${formatTokens(turnTotal)} ${copy.tokens}`}
        </span>
      </div>

      <div
        className="gtl-breakdown-bar"
        data-hovering={hovered !== null}
        onMouseLeave={() => setHovered(null)}
        role="img"
        aria-label={segmentSummary}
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
              {formatExactTokens(activeSegment.tokens)} {copy.tokens} · {formatPercent(activeSegment.shareOfTurn)}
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
