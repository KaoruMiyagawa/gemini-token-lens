export const WIDGET_STYLES = /* css */ `
:host {
  all: initial;
  display: block;
  width: 100%;
  box-sizing: border-box;
  position: relative;
  z-index: 50;
  font-family: -apple-system, BlinkMacSystemFont, "Google Sans", "Segoe UI", Roboto, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

*, *::before, *::after {
  box-sizing: border-box;
}

.gtl-root {
  --gtl-font-sans: -apple-system, BlinkMacSystemFont, "Google Sans", "Segoe UI", Roboto, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --gtl-font-mono: "JetBrains Mono", "SF Mono", "Cascadia Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;

  --gtl-spring: cubic-bezier(0.34, 1.48, 0.64, 1);
  --gtl-spring-soft: cubic-bezier(0.22, 1.24, 0.36, 1);
  --gtl-ease-out: cubic-bezier(0.22, 1, 0.36, 1);

  /* Light Theme (Gemini Alabaster / Optical Instrument) */
  --gtl-surface: rgba(248, 250, 253, 0.92);
  --gtl-surface-solid: #f8fafd;
  --gtl-surface-elevated: rgba(255, 255, 255, 0.96);
  --gtl-surface-subtle: rgba(15, 23, 42, 0.042);
  --gtl-surface-hover: rgba(15, 23, 42, 0.07);
  --gtl-border: rgba(15, 23, 42, 0.1);
  --gtl-border-strong: rgba(15, 23, 42, 0.16);
  --gtl-rim: inset 0 1px 0 rgba(255, 255, 255, 0.85);
  --gtl-shadow-pill: 0 2px 10px rgba(15, 23, 42, 0.06), 0 1px 2px rgba(15, 23, 42, 0.04);
  --gtl-shadow-card: 0 18px 44px -8px rgba(15, 23, 42, 0.16), 0 4px 12px -2px rgba(15, 23, 42, 0.07);

  --gtl-ink: #1f1f1f;
  --gtl-ink-secondary: #5f6368;
  --gtl-ink-muted: #80868b;
  --gtl-track: rgba(15, 23, 42, 0.09);

  /* Semantic Token Colors */
  --gtl-seg-input: #2563eb;
  --gtl-seg-thinking: #7c3aed;
  --gtl-seg-output: #0d9488;

  /* Threshold Palettes */
  --gtl-amber-1: #b45309;
  --gtl-amber-2: #d97706;
  --gtl-amber-3: #f59e0b;
  --gtl-amber-bg: rgba(217, 119, 6, 0.11);
  --gtl-amber-ink: #b45309;

  --gtl-danger-1: #b91c1c;
  --gtl-danger-2: #dc2626;
  --gtl-danger-3: #f87171;
  --gtl-danger-bg: rgba(220, 38, 38, 0.1);
  --gtl-danger-ink: #b91c1c;

  /* Status Dots */
  --gtl-live: #10b981;
  --gtl-live-glow: rgba(16, 185, 129, 0.45);
  --gtl-idle: #9aa0a6;
  --gtl-error: #dc2626;
  --gtl-error-glow: rgba(220, 38, 38, 0.35);

  /* Accent & Chart */
  --gtl-accent: #1a73e8;
  --gtl-accent-bg: rgba(26, 115, 232, 0.1);
  --gtl-good: #0f766e;
  --gtl-good-bg: rgba(13, 148, 136, 0.11);
  --gtl-chart-bar: rgba(37, 99, 235, 0.24);
  --gtl-chart-bar-active: #2563eb;
  --gtl-chart-line: #1a73e8;
  --gtl-chart-grid: rgba(15, 23, 42, 0.07);

  font-family: var(--gtl-font-sans);
  color: var(--gtl-ink);
  width: 100%;
  max-width: 780px;
  margin: 0 auto 6px auto;
  padding: 0 4px;
  display: flex;
  justify-content: flex-end;
  position: relative;
  pointer-events: none;
}

.gtl-root[data-theme="dark"] {
  --gtl-surface: rgba(30, 31, 32, 0.88);
  --gtl-surface-solid: #1e1f20;
  --gtl-surface-elevated: rgba(26, 27, 30, 0.96);
  --gtl-surface-subtle: rgba(255, 255, 255, 0.055);
  --gtl-surface-hover: rgba(255, 255, 255, 0.095);
  --gtl-border: rgba(255, 255, 255, 0.1);
  --gtl-border-strong: rgba(255, 255, 255, 0.18);
  --gtl-rim: inset 0 1px 0 rgba(255, 255, 255, 0.08);
  --gtl-shadow-pill: 0 4px 14px rgba(0, 0, 0, 0.36), 0 1px 2px rgba(0, 0, 0, 0.25);
  --gtl-shadow-card: 0 24px 52px -10px rgba(0, 0, 0, 0.65), 0 6px 18px -4px rgba(0, 0, 0, 0.42);

  --gtl-ink: #e8eaed;
  --gtl-ink-secondary: #9aa0a6;
  --gtl-ink-muted: #70757a;
  --gtl-track: rgba(255, 255, 255, 0.11);

  --gtl-seg-input: #60a5fa;
  --gtl-seg-thinking: #a78bfa;
  --gtl-seg-output: #34d399;

  --gtl-amber-1: #d97706;
  --gtl-amber-2: #f59e0b;
  --gtl-amber-3: #fcd34d;
  --gtl-amber-bg: rgba(245, 158, 11, 0.15);
  --gtl-amber-ink: #fbbf24;

  --gtl-danger-1: #dc2626;
  --gtl-danger-2: #ef4444;
  --gtl-danger-3: #fca5a5;
  --gtl-danger-bg: rgba(239, 68, 68, 0.16);
  --gtl-danger-ink: #f87171;

  --gtl-live: #34d399;
  --gtl-live-glow: rgba(52, 211, 153, 0.55);
  --gtl-idle: #6e7378;
  --gtl-error: #f87171;
  --gtl-error-glow: rgba(248, 113, 113, 0.45);

  --gtl-accent: #8ab4f8;
  --gtl-accent-bg: rgba(138, 180, 248, 0.14);
  --gtl-good: #34d399;
  --gtl-good-bg: rgba(52, 211, 153, 0.13);
  --gtl-chart-bar: rgba(138, 180, 248, 0.24);
  --gtl-chart-bar-active: #8ab4f8;
  --gtl-chart-line: #8ab4f8;
  --gtl-chart-grid: rgba(255, 255, 255, 0.07);
}

.gtl-anchor {
  position: relative;
  display: inline-flex;
  flex-direction: column;
  align-items: flex-end;
  pointer-events: auto;
}

/* ==========================================================================
   Collapsed State: Dynamic Capsule
   ========================================================================== */
.gtl-capsule {
  appearance: none;
  border: 1px solid var(--gtl-border);
  background: var(--gtl-surface);
  color: var(--gtl-ink);
  box-shadow: var(--gtl-shadow-pill), var(--gtl-rim);
  backdrop-filter: blur(14px) saturate(140%);
  -webkit-backdrop-filter: blur(14px) saturate(140%);
  border-radius: 999px;
  height: 28px;
  padding: 0 11px 0 9px;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  outline: none;
  user-select: none;
  transition:
    transform 240ms var(--gtl-spring),
    border-color 180ms ease,
    background-color 180ms ease,
    box-shadow 220ms ease;
}

.gtl-capsule:hover {
  border-color: var(--gtl-border-strong);
  transform: translateY(-1px);
}

.gtl-capsule:active {
  transform: scale(0.975);
}

.gtl-capsule:focus-visible {
  box-shadow: 0 0 0 2px var(--gtl-accent), var(--gtl-shadow-pill);
}

.gtl-capsule[data-open="true"] {
  border-color: var(--gtl-border-strong);
}

.gtl-capsule[data-severity="amber"] {
  border-color: rgba(245, 158, 11, 0.38);
}

.gtl-capsule[data-severity="danger"],
.gtl-capsule[data-status="error"] {
  border-color: rgba(239, 68, 68, 0.44);
}

/* Status Dot */
.gtl-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  flex-shrink: 0;
  position: relative;
  background: var(--gtl-idle);
  transition: background-color 220ms ease;
}

.gtl-dot[data-state="live"] {
  background: var(--gtl-live);
  box-shadow: 0 0 6px var(--gtl-live-glow);
}

.gtl-dot[data-state="live"]::after {
  content: "";
  position: absolute;
  inset: -3px;
  border-radius: 999px;
  background: var(--gtl-live);
  opacity: 0.35;
  animation: gtl-breathe 2.6s ease-in-out infinite;
}

.gtl-dot[data-state="error"] {
  background: var(--gtl-error);
  box-shadow: 0 0 7px var(--gtl-error-glow);
}

@keyframes gtl-breathe {
  0%, 100% {
    transform: scale(0.85);
    opacity: 0.2;
  }
  50% {
    transform: scale(1.65);
    opacity: 0.48;
  }
}

/* Ultra-thin Segmented Context Bar in Capsule */
.gtl-mini-bar {
  width: 78px;
  height: 4px;
  border-radius: 999px;
  background: var(--gtl-track);
  overflow: hidden;
  display: flex;
  align-items: stretch;
  gap: 1px;
  flex-shrink: 0;
}

.gtl-mini-seg {
  height: 100%;
  min-width: 0;
  transition: width 380ms var(--gtl-ease-out), background-color 260ms ease;
}

.gtl-mini-seg:first-child {
  border-top-left-radius: 999px;
  border-bottom-left-radius: 999px;
}

.gtl-mini-seg:last-child {
  border-top-right-radius: 999px;
  border-bottom-right-radius: 999px;
}

/* Normal segment colors */
.gtl-seg-input { background: var(--gtl-seg-input); }
.gtl-seg-thinking { background: var(--gtl-seg-thinking); }
.gtl-seg-output { background: var(--gtl-seg-output); }

/* Amber threshold (>= 75%) */
[data-severity="amber"] .gtl-seg-input { background: var(--gtl-amber-1); }
[data-severity="amber"] .gtl-seg-thinking { background: var(--gtl-amber-2); }
[data-severity="amber"] .gtl-seg-output { background: var(--gtl-amber-3); }

/* Danger threshold (>= 90%) */
[data-severity="danger"] .gtl-seg-input { background: var(--gtl-danger-1); }
[data-severity="danger"] .gtl-seg-thinking { background: var(--gtl-danger-2); }
[data-severity="danger"] .gtl-seg-output { background: var(--gtl-danger-3); }

/* Capsule USD Badge */
.gtl-capsule-usd {
  font-family: var(--gtl-font-mono);
  font-size: 11.5px;
  font-weight: 600;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
  line-height: 1;
  color: var(--gtl-ink);
}

.gtl-capsule-err {
  font-family: var(--gtl-font-mono);
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--gtl-danger-ink);
  line-height: 1;
}

/* ==========================================================================
   Expanded State: Spring-Physics Instrument Card
   ========================================================================== */
.gtl-popover-shell {
  position: absolute;
  bottom: calc(100% + 9px);
  right: 0;
  width: 352px;
  max-width: calc(100vw - 24px);
  transform-origin: bottom right;
  opacity: 0;
  transform: translateY(10px) scale(0.92);
  pointer-events: none;
  visibility: hidden;
  transition:
    transform 340ms var(--gtl-spring),
    opacity 200ms var(--gtl-ease-out),
    visibility 0ms linear 340ms;
}

.gtl-popover-shell[data-open="true"] {
  opacity: 1;
  transform: translateY(0) scale(1);
  pointer-events: auto;
  visibility: visible;
  transition:
    transform 420ms var(--gtl-spring),
    opacity 180ms var(--gtl-ease-out),
    visibility 0ms linear 0ms;
}

.gtl-card {
  background: var(--gtl-surface-elevated);
  border: 1px solid var(--gtl-border);
  border-radius: 16px;
  box-shadow: var(--gtl-shadow-card), var(--gtl-rim);
  backdrop-filter: blur(22px) saturate(150%);
  -webkit-backdrop-filter: blur(22px) saturate(150%);
  padding: 14px 15px 13px;
  display: flex;
  flex-direction: column;
  gap: 13px;
  overflow: hidden;
}

/* Staggered internal entrance when card opens */
.gtl-section {
  opacity: 0;
  transform: translateY(6px);
  transition:
    opacity 260ms var(--gtl-ease-out),
    transform 360ms var(--gtl-spring-soft);
}

.gtl-popover-shell[data-open="true"] .gtl-section {
  opacity: 1;
  transform: translateY(0);
}

.gtl-popover-shell[data-open="true"] .gtl-section:nth-child(2) { transition-delay: 40ms; }
.gtl-popover-shell[data-open="true"] .gtl-section:nth-child(3) { transition-delay: 80ms; }
.gtl-popover-shell[data-open="true"] .gtl-section:nth-child(4) { transition-delay: 115ms; }

.gtl-divider {
  height: 1px;
  background: var(--gtl-border);
  margin: 0 -15px;
}

/* Header / Break-Even Meter */
.gtl-meter-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.gtl-meter-label {
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--gtl-ink-muted);
  margin-bottom: 3px;
  display: flex;
  align-items: center;
  gap: 6px;
}

.gtl-meter-figure {
  font-family: var(--gtl-font-mono);
  font-size: 26px;
  font-weight: 700;
  line-height: 1.05;
  letter-spacing: -0.04em;
  font-variant-numeric: tabular-nums;
  color: var(--gtl-ink);
}

.gtl-plan-btn {
  appearance: none;
  border: 1px solid var(--gtl-border);
  background: var(--gtl-surface-subtle);
  color: var(--gtl-ink-secondary);
  border-radius: 999px;
  padding: 4px 9px;
  font-family: var(--gtl-font-mono);
  font-size: 10.5px;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
  transition: background-color 160ms ease, border-color 160ms ease, color 160ms ease, transform 200ms var(--gtl-spring);
}

.gtl-plan-btn:hover {
  background: var(--gtl-surface-hover);
  border-color: var(--gtl-border-strong);
  color: var(--gtl-ink);
}

.gtl-plan-btn:active {
  transform: scale(0.96);
}

.gtl-plan-btn[aria-expanded="true"] {
  border-color: var(--gtl-accent);
  color: var(--gtl-accent);
  background: var(--gtl-accent-bg);
}

.gtl-payback-row {
  margin-top: 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.gtl-payback-pill {
  font-size: 11.5px;
  font-weight: 500;
  padding: 3px 8px;
  border-radius: 7px;
  background: var(--gtl-surface-subtle);
  color: var(--gtl-ink-secondary);
  font-variant-numeric: tabular-nums;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.gtl-payback-pill[data-state="recovered"] {
  background: var(--gtl-good-bg);
  color: var(--gtl-good);
  font-weight: 600;
}

.gtl-payback-pill[data-state="unconfigured"] {
  cursor: pointer;
  border: 1px dashed var(--gtl-border-strong);
  background: transparent;
}

.gtl-payback-pill[data-state="unconfigured"]:hover {
  border-color: var(--gtl-accent);
  color: var(--gtl-accent);
}

/* Inline Plan Switcher */
.gtl-plan-drawer {
  margin-top: 9px;
  padding: 10px;
  border-radius: 11px;
  background: var(--gtl-surface-subtle);
  border: 1px solid var(--gtl-border);
  display: flex;
  flex-direction: column;
  gap: 8px;
  animation: gtl-drawer-in 260ms var(--gtl-spring);
}

@keyframes gtl-drawer-in {
  from {
    opacity: 0;
    transform: translateY(-5px) scale(0.98);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.gtl-preset-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}

.gtl-preset-chip {
  appearance: none;
  border: 1px solid var(--gtl-border);
  background: var(--gtl-surface-solid);
  color: var(--gtl-ink);
  border-radius: 8px;
  padding: 6px 6px;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  text-align: left;
  transition: border-color 150ms ease, background-color 150ms ease, transform 200ms var(--gtl-spring);
}

.gtl-preset-chip:hover {
  border-color: var(--gtl-border-strong);
  transform: translateY(-1px);
}

.gtl-preset-chip[data-active="true"] {
  border-color: var(--gtl-accent);
  background: var(--gtl-accent-bg);
}

.gtl-preset-name {
  font-size: 11px;
  font-weight: 600;
  color: var(--gtl-ink);
}

.gtl-preset-meta {
  font-family: var(--gtl-font-mono);
  font-size: 9.5px;
  color: var(--gtl-ink-secondary);
}

.gtl-custom-plan {
  display: grid;
  grid-template-columns: 1fr 1fr auto;
  gap: 6px;
  align-items: end;
}

.gtl-field {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.gtl-field label {
  font-size: 9.5px;
  color: var(--gtl-ink-muted);
  font-weight: 500;
}

.gtl-input {
  width: 100%;
  height: 26px;
  border-radius: 6px;
  border: 1px solid var(--gtl-border);
  background: var(--gtl-surface-solid);
  color: var(--gtl-ink);
  font-family: var(--gtl-font-mono);
  font-size: 11px;
  padding: 0 7px;
  outline: none;
}

.gtl-input:focus {
  border-color: var(--gtl-accent);
}

.gtl-apply-btn {
  height: 26px;
  padding: 0 10px;
  border-radius: 6px;
  border: none;
  background: var(--gtl-accent);
  color: #ffffff;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  transition: opacity 150ms ease, transform 180ms var(--gtl-spring);
}

.gtl-root[data-theme="dark"] .gtl-apply-btn {
  color: #0b1220;
}

.gtl-apply-btn:hover { opacity: 0.9; }
.gtl-apply-btn:active { transform: scale(0.95); }

/* ==========================================================================
   Context Breakdown Section
   ========================================================================== */
.gtl-sec-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}

.gtl-sec-title {
  font-size: 11px;
  font-weight: 600;
  color: var(--gtl-ink-secondary);
  display: flex;
  align-items: center;
  gap: 6px;
}

.gtl-model-tag {
  font-family: var(--gtl-font-mono);
  font-size: 10px;
  font-weight: 500;
  color: var(--gtl-ink-muted);
  background: var(--gtl-surface-subtle);
  padding: 1px 6px;
  border-radius: 4px;
  max-width: 140px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gtl-ratio-badge {
  font-family: var(--gtl-font-mono);
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--gtl-ink-secondary);
  padding: 2px 6px;
  border-radius: 5px;
  background: var(--gtl-surface-subtle);
}

.gtl-ratio-badge[data-severity="amber"] {
  background: var(--gtl-amber-bg);
  color: var(--gtl-amber-ink);
}

.gtl-ratio-badge[data-severity="danger"] {
  background: var(--gtl-danger-bg);
  color: var(--gtl-danger-ink);
}

/* Segmented Interactive Bar */
.gtl-breakdown-bar {
  height: 9px;
  border-radius: 999px;
  background: var(--gtl-track);
  display: flex;
  align-items: stretch;
  gap: 2px;
  padding: 1px;
  overflow: hidden;
  position: relative;
}

.gtl-breakdown-seg {
  height: 100%;
  border-radius: 999px;
  cursor: pointer;
  min-width: 3px;
  transition:
    width 420ms var(--gtl-ease-out),
    opacity 160ms ease,
    filter 160ms ease,
    transform 180ms var(--gtl-spring);
}

.gtl-breakdown-bar[data-hovering="true"] .gtl-breakdown-seg {
  opacity: 0.38;
}

.gtl-breakdown-bar[data-hovering="true"] .gtl-breakdown-seg[data-active="true"] {
  opacity: 1;
  filter: brightness(1.1);
}

/* Precision Hover Readout / Legend */
.gtl-breakdown-footer {
  margin-top: 8px;
  min-height: 22px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.gtl-legend {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.gtl-legend-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 10.5px;
  color: var(--gtl-ink-secondary);
  cursor: pointer;
  padding: 2px 4px;
  margin: -2px -4px;
  border-radius: 5px;
  transition: background-color 140ms ease, color 140ms ease;
}

.gtl-legend-item:hover,
.gtl-legend-item[data-active="true"] {
  background: var(--gtl-surface-subtle);
  color: var(--gtl-ink);
}

.gtl-legend-swatch {
  width: 7px;
  height: 7px;
  border-radius: 2px;
  flex-shrink: 0;
}

.gtl-legend-val {
  font-family: var(--gtl-font-mono);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  color: var(--gtl-ink);
}

.gtl-hover-readout {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 11px;
  padding: 2px 7px;
  border-radius: 6px;
  background: var(--gtl-surface-subtle);
  animation: gtl-readout-in 150ms var(--gtl-ease-out);
}

@keyframes gtl-readout-in {
  from { opacity: 0; transform: translateY(2px); }
  to { opacity: 1; transform: translateY(0); }
}

.gtl-hover-readout-left {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 600;
  color: var(--gtl-ink);
}

.gtl-hover-readout-right {
  font-family: var(--gtl-font-mono);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
  color: var(--gtl-ink-secondary);
}

.gtl-empty-note {
  font-size: 11px;
  color: var(--gtl-ink-muted);
  padding: 4px 0 2px;
}

/* ==========================================================================
   5h / 7d Real Burn Chart
   ========================================================================== */
.gtl-seg-tabs {
  display: inline-flex;
  background: var(--gtl-surface-subtle);
  border-radius: 7px;
  padding: 2px;
  gap: 2px;
}

.gtl-tab {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--gtl-ink-secondary);
  font-family: var(--gtl-font-mono);
  font-size: 10.5px;
  font-weight: 600;
  padding: 3px 8px;
  border-radius: 5px;
  cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease;
}

.gtl-tab[data-active="true"] {
  background: var(--gtl-surface-solid);
  color: var(--gtl-ink);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
}

.gtl-burn-totals {
  font-family: var(--gtl-font-mono);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--gtl-ink-secondary);
  display: flex;
  align-items: center;
  gap: 6px;
}

.gtl-burn-totals strong {
  color: var(--gtl-ink);
  font-weight: 600;
}

.gtl-chart-wrap {
  position: relative;
  width: 100%;
  height: 76px;
  margin-top: 2px;
}

.gtl-chart-svg {
  width: 100%;
  height: 100%;
  display: block;
  overflow: visible;
}

.gtl-chart-bar {
  fill: var(--gtl-chart-bar);
  transition: fill 150ms ease, opacity 150ms ease;
  cursor: pointer;
}

.gtl-chart-bar[data-active="true"] {
  fill: var(--gtl-chart-bar-active);
}

.gtl-chart-tick {
  font-family: var(--gtl-font-mono);
  font-size: 9px;
  fill: var(--gtl-ink-muted);
  text-anchor: middle;
  user-select: none;
}

.gtl-chart-footnote {
  margin-top: 5px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 10px;
  color: var(--gtl-ink-muted);
  min-height: 16px;
}

.gtl-chart-bucket-readout {
  font-family: var(--gtl-font-mono);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
  color: var(--gtl-ink);
  font-weight: 500;
}

/* ==========================================================================
   Honest Error Panel
   ========================================================================== */
.gtl-error-box {
  border-radius: 11px;
  border: 1px solid rgba(239, 68, 68, 0.34);
  background: var(--gtl-danger-bg);
  padding: 12px 13px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.gtl-error-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.gtl-error-title {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--gtl-danger-ink);
  display: flex;
  align-items: center;
  gap: 6px;
}

.gtl-error-code {
  font-family: var(--gtl-font-mono);
  font-size: 10px;
  font-weight: 700;
  padding: 2px 6px;
  border-radius: 5px;
  background: rgba(220, 38, 38, 0.14);
  color: var(--gtl-danger-ink);
  letter-spacing: 0.03em;
}

.gtl-error-hint {
  font-size: 11.5px;
  line-height: 1.5;
  color: var(--gtl-ink);
}

.gtl-error-raw {
  font-family: var(--gtl-font-mono);
  font-size: 10px;
  line-height: 1.45;
  color: var(--gtl-ink-secondary);
  background: var(--gtl-surface-solid);
  border: 1px solid var(--gtl-border);
  border-radius: 7px;
  padding: 7px 9px;
  word-break: break-word;
}

/* Reduced motion support */
@media (prefers-reduced-motion: reduce) {
  .gtl-capsule,
  .gtl-popover-shell,
  .gtl-section,
  .gtl-mini-seg,
  .gtl-breakdown-seg,
  .gtl-plan-drawer {
    transition-duration: 0.01ms !important;
    animation-duration: 0.01ms !important;
  }
  .gtl-dot[data-state="live"]::after {
    animation: none !important;
  }
}
`;
