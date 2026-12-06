import { useEffect, useRef, useState } from 'react';
import { BurnChart } from './components/BurnChart';
import { ContextBreakdown } from './components/ContextBreakdown';
import { PlanPopover } from './components/PlanPopover';
import {
  computePaybackSummary,
  formatTokens,
  formatUsd,
  getContextSeverity,
  getErrorGuidance,
} from './format';
import {
  applyPlanUpdate,
  useWidgetSnapshot,
  type MountWidgetStore,
} from './storeAdapter';
import { useAnimatedNumber } from './useAnimatedNumber';

interface WidgetAppProps {
  store: MountWidgetStore;
  shadowRoot: ShadowRoot;
}

function detectHostTheme(): 'dark' | 'light' {
  if (typeof document === 'undefined') return 'dark';

  const html = document.documentElement;
  const body = document.body;

  const explicit =
    html.getAttribute('data-theme') ?? body?.getAttribute('data-theme');
  if (explicit === 'dark' || explicit === 'light') return explicit;

  if (
    html.classList.contains('dark') ||
    html.classList.contains('dark-theme') ||
    body?.classList.contains('dark-theme') ||
    body?.classList.contains('dark')
  ) {
    return 'dark';
  }
  if (
    html.classList.contains('light') ||
    html.classList.contains('light-theme') ||
    body?.classList.contains('light-theme')
  ) {
    return 'light';
  }

  // Fallback: inspect computed body background luminance
  if (body && typeof getComputedStyle === 'function') {
    const bg = getComputedStyle(body).backgroundColor;
    const match = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
    if (match) {
      const alpha = match[4] !== undefined ? Number(match[4]) : 1;
      if (alpha > 0.1) {
        const r = Number(match[1]);
        const g = Number(match[2]);
        const b = Number(match[3]);
        const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        return luminance < 0.5 ? 'dark' : 'light';
      }
    }
  }

  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  ) {
    return 'dark';
  }

  return 'light';
}

export function WidgetApp({ store, shadowRoot }: WidgetAppProps) {
  const snapshot = useWidgetSnapshot(store);

  const [theme, setTheme] = useState<'dark' | 'light'>(() => detectHostTheme());
  const [pinnedOpen, setPinnedOpen] = useState(false);
  const [hoverOpen, setHoverOpen] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [localLimitOverride, setLocalLimitOverride] = useState<number | null>(
    null,
  );

  const hoverTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const anchorRef = useRef<HTMLDivElement | null>(null);

  const isOpen = pinnedOpen || hoverOpen;
  const isError = snapshot.status.state === 'error';

  const animatedMonthCost = useAnimatedNumber(snapshot.monthToDateCostUsd, 480);

  // Sync host theme changes (Gemini toggles dark/light class or data-theme on html/body)
  useEffect(() => {
    const sync = () => setTheme(detectHostTheme());
    sync();

    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme', 'style'],
    });
    if (document.body) {
      observer.observe(document.body, {
        attributes: true,
        attributeFilter: ['class', 'data-theme', 'style'],
      });
    }

    const mql =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;
    mql?.addEventListener('change', sync);

    return () => {
      observer.disconnect();
      mql?.removeEventListener('change', sync);
    };
  }, []);

  // Close on Escape or outside click
  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPinnedOpen(false);
        setHoverOpen(false);
        setPlanOpen(false);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      const path = e.composedPath();
      if (anchorRef.current && !path.includes(anchorRef.current)) {
        setPinnedOpen(false);
        setHoverOpen(false);
        setPlanOpen(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [isOpen, shadowRoot]);

  // Clear timers on unmount
  useEffect(() => {
    return () => {
      if (hoverTimerRef.current !== null) clearTimeout(hoverTimerRef.current);
      if (closeTimerRef.current !== null) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const handleMouseEnter = () => {
    if (closeTimerRef.current !== null) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (!pinnedOpen && !hoverOpen) {
      hoverTimerRef.current = window.setTimeout(() => {
        setHoverOpen(true);
      }, 130);
    }
  };

  const handleMouseLeave = () => {
    if (hoverTimerRef.current !== null) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    if (!pinnedOpen) {
      closeTimerRef.current = window.setTimeout(() => {
        setHoverOpen(false);
        setPlanOpen(false);
      }, 220);
    }
  };

  const handleCapsuleClick = () => {
    if (pinnedOpen) {
      setPinnedOpen(false);
      setHoverOpen(false);
      setPlanOpen(false);
    } else {
      setPinnedOpen(true);
    }
  };

  const handlePlanSelect = (limit: number, monthlyUsd: number) => {
    setLocalLimitOverride(limit);
    applyPlanUpdate(store, limit, monthlyUsd);
  };

  // Derive context bar metrics
  const effectiveLimit =
    snapshot.conversation?.contextLimit ?? localLimitOverride;
  const lastTurn = snapshot.conversation?.lastTurn ?? null;
  const turnTotal = lastTurn
    ? lastTurn.inputTokens + lastTurn.thinkingTokens + lastTurn.outputTokens
    : 0;
  const contextRatio =
    effectiveLimit && effectiveLimit > 0 && turnTotal > 0
      ? turnTotal / effectiveLimit
      : null;
  const severity = isError ? 'danger' : getContextSeverity(contextRatio);

  const barScale =
    turnTotal === 0
      ? 0
      : contextRatio !== null
        ? Math.min(1, contextRatio) * 100
        : 100;
  const denom = Math.max(turnTotal, 1);
  const inputPct = lastTurn ? (lastTurn.inputTokens / denom) * barScale : 0;
  const thinkingPct = lastTurn
    ? (lastTurn.thinkingTokens / denom) * barScale
    : 0;
  const outputPct = lastTurn ? (lastTurn.outputTokens / denom) * barScale : 0;

  const payback = computePaybackSummary(
    snapshot.monthToDateCostUsd,
    snapshot.subscriptionMonthlyUsd,
  );

  const planSummaryText =
    snapshot.subscriptionMonthlyUsd !== null
      ? `${effectiveLimit ? formatTokens(effectiveLimit) : 'Auto'} · ${formatUsd(snapshot.subscriptionMonthlyUsd)}`
      : '设置套餐';

  return (
    <div className="gtl-root" data-theme={theme}>
      {/* Keep hidden status output for extension integration tests */}
      <output
        hidden
        data-capture-status={snapshot.status.state}
        data-capture-code={
          snapshot.status.state === 'error' ? snapshot.status.code : undefined
        }
      />

      <div
        ref={anchorRef}
        className="gtl-anchor"
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        {/* Spring-Expanded Instrument Card */}
        <div
          className="gtl-popover-shell"
          data-open={isOpen}
          aria-hidden={!isOpen}
        >
          <div className="gtl-card" role="dialog" aria-label="Gemini Token Lens">
            {snapshot.status.state === 'error' ? (
              <div className="gtl-section">
                {(() => {
                  const guidance = getErrorGuidance(snapshot.status);
                  return (
                    <div className="gtl-error-box" role="alert">
                      <div className="gtl-error-head">
                        <span className="gtl-error-title">
                          <span className="gtl-dot" data-state="error" />
                          <span>{guidance.title}</span>
                        </span>
                        <span className="gtl-error-code">
                          {snapshot.status.code}
                        </span>
                      </div>
                      <div className="gtl-error-hint">{guidance.hint}</div>
                      <div className="gtl-error-raw">
                        {snapshot.status.message}
                      </div>
                    </div>
                  );
                })()}
              </div>
            ) : (
              <>
                {/* 1. Top Break-Even Meter */}
                <div className="gtl-section">
                  <div className="gtl-meter-top">
                    <div>
                      <div className="gtl-meter-label">
                        <span
                          className="gtl-dot"
                          data-state={snapshot.status.state}
                        />
                        <span>本月等效 API 费用</span>
                      </div>
                      <div className="gtl-meter-figure">
                        {formatUsd(animatedMonthCost)}
                      </div>
                    </div>

                    <button
                      type="button"
                      className="gtl-plan-btn"
                      aria-expanded={planOpen}
                      onClick={() => {
                        setPinnedOpen(true);
                        setPlanOpen((v) => !v);
                      }}
                      title="切换套餐上下文上限与月费"
                    >
                      <span>{planSummaryText}</span>
                      <span aria-hidden="true">{planOpen ? '▴' : '▾'}</span>
                    </button>
                  </div>

                  <div className="gtl-payback-row">
                    {payback.state === 'unconfigured' ? (
                      <button
                        type="button"
                        className="gtl-payback-pill"
                        data-state="unconfigured"
                        onClick={() => {
                          setPinnedOpen(true);
                          setPlanOpen(true);
                        }}
                      >
                        {payback.headline}
                      </button>
                    ) : (
                      <span
                        className="gtl-payback-pill"
                        data-state={payback.state}
                      >
                        {payback.headline}
                      </span>
                    )}
                  </div>

                  {planOpen ? (
                    <PlanPopover
                      currentLimit={effectiveLimit}
                      currentMonthlyUsd={snapshot.subscriptionMonthlyUsd}
                      onSelectPlan={handlePlanSelect}
                      onClose={() => setPlanOpen(false)}
                    />
                  ) : null}
                </div>

                <div className="gtl-divider" />

                {/* 2. Context Breakdown Bar */}
                <ContextBreakdown
                  conversation={snapshot.conversation}
                  effectiveLimit={effectiveLimit}
                />

                <div className="gtl-divider" />

                {/* 3. 5h / 7d Real Burn Curve */}
                <BurnChart
                  rolling5h={snapshot.rolling5h}
                  rolling7d={snapshot.rolling7d}
                />
              </>
            )}
          </div>
        </div>

        {/* Collapsed Dynamic Capsule: 3 core elements only */}
        <button
          type="button"
          className="gtl-capsule"
          data-open={isOpen}
          data-severity={severity}
          data-status={snapshot.status.state}
          aria-expanded={isOpen}
          aria-label={
            snapshot.status.state === 'error'
              ? `采集异常: ${snapshot.status.code}`
              : `本月等效费用 ${formatUsd(snapshot.monthToDateCostUsd)}，点击展开详情`
          }
          onClick={handleCapsuleClick}
        >
          {/* 1. Status Indicator Dot */}
          <span className="gtl-dot" data-state={snapshot.status.state} />

          {/* 2. Ultra-thin Segmented Context Bar */}
          <span
            className="gtl-mini-bar"
            data-severity={severity}
            aria-hidden="true"
          >
            {!isError && inputPct > 0 ? (
              <span
                className="gtl-mini-seg gtl-seg-input"
                style={{ width: `${inputPct}%` }}
              />
            ) : null}
            {!isError && thinkingPct > 0 ? (
              <span
                className="gtl-mini-seg gtl-seg-thinking"
                style={{ width: `${thinkingPct}%` }}
              />
            ) : null}
            {!isError && outputPct > 0 ? (
              <span
                className="gtl-mini-seg gtl-seg-output"
                style={{ width: `${outputPct}%` }}
              />
            ) : null}
          </span>

          {/* 3. Rolling Equivalent USD Badge (or Honest Error Badge) */}
          {isError ? (
            <span className="gtl-capsule-err">ERR</span>
          ) : (
            <span className="gtl-capsule-usd">
              {formatUsd(animatedMonthCost, true)}
            </span>
          )}
        </button>
      </div>
    </div>
  );
}
