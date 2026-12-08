export const WIDGET_STYLES = /* css */ `
:host {
  all: initial;
  display: block;
  width: 100%;
  box-sizing: border-box;
  position: relative;
  z-index: 50;
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Google Sans", "Segoe UI", Roboto, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

*, *::before, *::after {
  box-sizing: border-box;
}

.gtl-svg-defs {
  position: absolute;
  width: 0;
  height: 0;
  pointer-events: none;
}

.gtl-root {
  --gtl-font-sans: -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Google Sans", "Segoe UI", Roboto, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --gtl-font-mono: "SF Mono", "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;

  --gtl-spring: cubic-bezier(0.28, 1.42, 0.56, 1);
  --gtl-ease-out: cubic-bezier(0.22, 1, 0.36, 1);

  /* ========================================================================
     Light Theme — True Apple Liquid Glass (Ultra-Clear, High Specular Bevel)
     ======================================================================== */
  --gtl-capsule-bg: linear-gradient(
    180deg,
    rgba(255, 255, 255, 0.42) 0%,
    rgba(255, 255, 255, 0.18) 100%
  );
  --gtl-capsule-hover: linear-gradient(
    180deg,
    rgba(255, 255, 255, 0.58) 0%,
    rgba(255, 255, 255, 0.28) 100%
  );

  /* Very low opacity tint so background clearly refracts through! */
  --gtl-card-bg: linear-gradient(
    160deg,
    rgba(255, 255, 255, 0.36) 0%,
    rgba(255, 255, 255, 0.16) 52%,
    rgba(240, 246, 255, 0.26) 100%
  );
  --gtl-card-solid: rgba(255, 255, 255, 0.72);
  --gtl-glass-rim: linear-gradient(
    140deg,
    rgba(255, 255, 255, 0.96) 0%,
    rgba(255, 255, 255, 0.22) 32%,
    rgba(255, 255, 255, 0.08) 58%,
    rgba(255, 255, 255, 0.78) 100%
  );
  --gtl-sheen-color: rgba(255, 255, 255, 0.42);
  --gtl-backdrop-filter: url(#gtl-liquid-refract) blur(12px) saturate(210%) brightness(1.06);
  --gtl-capsule-filter: blur(14px) saturate(200%) brightness(1.05);

  --gtl-sub-bg: rgba(255, 255, 255, 0.22);
  --gtl-sub-hover: rgba(255, 255, 255, 0.38);
  --gtl-sub-rim:
    inset 0 1px 0.5px rgba(255, 255, 255, 0.85),
    inset 0 -0.5px 0.5px rgba(255, 255, 255, 0.3),
    0 2px 10px rgba(15, 23, 42, 0.04);

  --gtl-pill-track: rgba(255, 255, 255, 0.2);
  --gtl-pill-thumb: linear-gradient(180deg, rgba(255, 255, 255, 0.82) 0%, rgba(255, 255, 255, 0.52) 100%);
  --gtl-pill-thumb-shadow:
    0 2px 8px rgba(15, 23, 42, 0.09),
    inset 0 1px 0.5px rgba(255, 255, 255, 0.95);
  --gtl-hairline: rgba(15, 23, 42, 0.09);

  --gtl-shadow-pill:
    0 6px 20px rgba(15, 23, 42, 0.08),
    inset 0 1px 1px rgba(255, 255, 255, 0.92),
    inset 0 -1px 1px rgba(255, 255, 255, 0.35),
    0 0 0 0.5px rgba(255, 255, 255, 0.65);

  --gtl-shadow-card:
    0 28px 64px -14px rgba(15, 23, 42, 0.16),
    0 8px 24px -6px rgba(15, 23, 42, 0.07),
    inset 0 1.5px 1.5px rgba(255, 255, 255, 0.95),
    inset 0 -1.5px 2px rgba(255, 255, 255, 0.45),
    inset 0 0 24px rgba(255, 255, 255, 0.18);

  --gtl-ink: #11141a;
  --gtl-ink-secondary: #3f4754;
  --gtl-ink-muted: #6e7787;
  --gtl-track: rgba(15, 23, 42, 0.1);
  --gtl-pace-tick: rgba(17, 20, 26, 0.72);

  --gtl-accent: #1d63eb;
  --gtl-seg-input: #1d63eb;
  --gtl-seg-thinking: #6998f2;
  --gtl-seg-output: #aecaf8;

  --gtl-amber: #d47e06;
  --gtl-amber-2: #e8ae10;
  --gtl-amber-3: #f9db80;
  --gtl-danger: #d93025;
  --gtl-danger-2: #ef5350;
  --gtl-danger-3: #f5a6a6;
  --gtl-danger-bg: rgba(217, 48, 37, 0.12);

  --gtl-live: #24a154;
  --gtl-live-halo: rgba(36, 161, 84, 0.32);
  --gtl-idle: #8f98a6;
  --gtl-good: #168544;

  --gtl-bar: rgba(29, 99, 235, 0.28);
  --gtl-bar-hover: #1d63eb;
  --gtl-bar-empty: rgba(15, 23, 42, 0.08);

  font-family: var(--gtl-font-sans);
  color: var(--gtl-ink);
  width: 100%;
  max-width: 780px;
  margin: 0 auto 8px auto;
  padding: 0 4px;
  display: flex;
  justify-content: flex-end;
  position: relative;
  pointer-events: none;
}

.gtl-root[data-theme="dark"] {
  /* ========================================================================
     Dark Theme — True Apple Liquid Glass (Crystal Clear, Refractive Bevel)
     ======================================================================== */
  --gtl-capsule-bg: linear-gradient(
    180deg,
    rgba(255, 255, 255, 0.13) 0%,
    rgba(255, 255, 255, 0.05) 100%
  );
  --gtl-capsule-hover: linear-gradient(
    180deg,
    rgba(255, 255, 255, 0.2) 0%,
    rgba(255, 255, 255, 0.09) 100%
  );

  /* Ultra-transparent crystal glass — lets underlying chat & color shine through */
  --gtl-card-bg: linear-gradient(
    160deg,
    rgba(255, 255, 255, 0.12) 0%,
    rgba(255, 255, 255, 0.035) 48%,
    rgba(165, 200, 255, 0.08) 100%
  );
  --gtl-card-solid: rgba(24, 28, 36, 0.72);
  --gtl-glass-rim: linear-gradient(
    138deg,
    rgba(255, 255, 255, 0.62) 0%,
    rgba(255, 255, 255, 0.12) 28%,
    rgba(255, 255, 255, 0.04) 55%,
    rgba(210, 228, 255, 0.42) 100%
  );
  --gtl-sheen-color: rgba(255, 255, 255, 0.16);
  --gtl-backdrop-filter: url(#gtl-liquid-refract) blur(12px) saturate(200%) brightness(1.08);
  --gtl-capsule-filter: blur(14px) saturate(190%) brightness(1.08);

  --gtl-sub-bg: rgba(255, 255, 255, 0.055);
  --gtl-sub-hover: rgba(255, 255, 255, 0.11);
  --gtl-sub-rim:
    inset 0 1px 0.8px rgba(255, 255, 255, 0.24),
    inset 0 -0.5px 0.8px rgba(255, 255, 255, 0.08),
    0 4px 16px rgba(0, 0, 0, 0.16);

  --gtl-pill-track: rgba(255, 255, 255, 0.07);
  --gtl-pill-thumb: linear-gradient(180deg, rgba(255, 255, 255, 0.26) 0%, rgba(255, 255, 255, 0.12) 100%);
  --gtl-pill-thumb-shadow:
    0 2px 10px rgba(0, 0, 0, 0.26),
    inset 0 1px 0.5px rgba(255, 255, 255, 0.48);
  --gtl-hairline: rgba(255, 255, 255, 0.12);

  --gtl-shadow-pill:
    0 8px 24px rgba(0, 0, 0, 0.34),
    inset 0 1px 1px rgba(255, 255, 255, 0.38),
    inset 0 -1px 1px rgba(255, 255, 255, 0.1),
    0 0 0 0.5px rgba(255, 255, 255, 0.18);

  --gtl-shadow-card:
    0 30px 72px -12px rgba(0, 0, 0, 0.58),
    0 10px 26px -6px rgba(0, 0, 0, 0.32),
    inset 0 1.5px 1.5px rgba(255, 255, 255, 0.42),
    inset 0 -1.5px 2px rgba(255, 255, 255, 0.14),
    inset 0 0 28px rgba(255, 255, 255, 0.05);

  --gtl-ink: #ffffff;
  --gtl-ink-secondary: rgba(240, 245, 255, 0.78);
  --gtl-ink-muted: rgba(220, 230, 248, 0.52);
  --gtl-track: rgba(255, 255, 255, 0.14);
  --gtl-pace-tick: rgba(255, 255, 255, 0.92);

  --gtl-accent: #82b0ff;
  --gtl-seg-input: #74a6ff;
  --gtl-seg-thinking: #a8c9ff;
  --gtl-seg-output: #dceaff;

  --gtl-amber: #f5b942;
  --gtl-amber-2: #f8d078;
  --gtl-amber-3: #fce6b0;
  --gtl-danger: #ff7a76;
  --gtl-danger-2: #ff9f9c;
  --gtl-danger-3: #ffcac8;
  --gtl-danger-bg: rgba(255, 105, 97, 0.16);

  --gtl-live: #58d686;
  --gtl-live-halo: rgba(88, 214, 134, 0.36);
  --gtl-idle: rgba(255, 255, 255, 0.42);
  --gtl-good: #6be095;

  --gtl-bar: rgba(130, 176, 255, 0.34);
  --gtl-bar-hover: #82b0ff;
  --gtl-bar-empty: rgba(255, 255, 255, 0.1);
}

.gtl-anchor {
  position: relative;
  display: inline-flex;
  flex-direction: column;
  align-items: flex-end;
  pointer-events: auto;
  touch-action: none;
}

.gtl-anchor[data-floating="true"] {
  position: fixed;
  z-index: 2147483000;
}

/* ==========================================================================
   Cat-Only Trigger: Living Purple Gemini Pixel Cat Perched on Chat Bar
   ========================================================================== */
.gtl-cat-trigger {
  appearance: none;
  border: none;
  background: transparent;
  padding: 2px 4px 0;
  margin: 0 0 -10px 0;
  display: inline-flex;
  align-items: flex-end;
  justify-content: center;
  cursor: grab;
  outline: none;
  user-select: none;
  touch-action: none;
}

.gtl-cat-trigger[data-dragging="true"] {
  cursor: grabbing;
}

.gtl-cat-trigger:focus-visible .gtl-cat-wrap {
  filter: drop-shadow(0 0 8px var(--gtl-accent));
}

.gtl-cat-wrap {
  display: inline-flex;
  align-items: flex-end;
  transform-origin: bottom center;
  image-rendering: pixelated;
  filter: drop-shadow(0 3px 8px rgba(159, 143, 242, 0.34));
  transition: transform 200ms var(--gtl-spring), filter 220ms ease;
}

.gtl-cat-svg {
  display: block;
  image-rendering: pixelated;
  transition: transform 140ms ease;
}

.gtl-cat-wrap[data-facing="left"] .gtl-cat-svg {
  transform: scaleX(-1);
}

.gtl-cat-trigger:hover .gtl-cat-wrap {
  transform: translateY(-2px) scale(1.04);
}

.gtl-cat-wrap[data-action="jump"] {
  animation: gtl-cat-jump 680ms cubic-bezier(0.28, 0.84, 0.42, 1) forwards;
}

.gtl-cat-wrap[data-action="drag"] {
  animation: gtl-cat-dangle 420ms ease-in-out infinite alternate;
  filter: drop-shadow(0 10px 16px rgba(130, 108, 240, 0.5));
}

.gtl-cat-wrap[data-severity="amber"] {
  filter: drop-shadow(0 0 9px rgba(245, 185, 66, 0.78));
}

.gtl-cat-wrap[data-severity="danger"] {
  filter: drop-shadow(0 0 11px rgba(255, 105, 97, 0.9));
}

.gtl-cat-wrap[data-status="live"] .gtl-cat-eyes {
  transform-origin: 6px 5px;
  animation: gtl-cat-blink 4.6s steps(2) infinite;
}

.gtl-cat-zzz {
  animation: gtl-zzz-float 2.2s steps(2) infinite;
}

@keyframes gtl-cat-jump {
  0% { transform: translateY(0) scale(1, 1); }
  18% { transform: translateY(2px) scale(1.08, 0.9); }
  48% { transform: translateY(-16px) scale(0.95, 1.07); }
  78% { transform: translateY(2px) scale(1.08, 0.92); }
  100% { transform: translateY(0) scale(1, 1); }
}

@keyframes gtl-cat-dangle {
  0% { transform: translateY(-4px) rotate(-6deg); }
  100% { transform: translateY(-4px) rotate(6deg); }
}

@keyframes gtl-cat-blink {
  0%, 46%, 50%, 100% { transform: scaleY(1); }
  48% { transform: scaleY(0.25); }
}

@keyframes gtl-zzz-float {
  0%, 100% { opacity: 0.35; transform: translateY(0); }
  50% { opacity: 0.95; transform: translateY(-1.5px); }
}

/* ==========================================================================
   Collapsed Liquid Glass Droplet Capsule
   ========================================================================== */
.gtl-capsule {
  appearance: none;
  border: none;
  background: var(--gtl-capsule-bg);
  color: var(--gtl-ink);
  box-shadow: var(--gtl-shadow-pill);
  backdrop-filter: var(--gtl-capsule-filter);
  -webkit-backdrop-filter: var(--gtl-capsule-filter);
  border-radius: 999px;
  height: 30px;
  padding: 0 12px 0 10px;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  outline: none;
  user-select: none;
  transition: transform 280ms var(--gtl-spring), background 180ms ease, box-shadow 220ms ease;
}

.gtl-capsule:hover {
  background: var(--gtl-capsule-hover);
  transform: translateY(-1px) scale(1.015);
}

.gtl-capsule:active {
  transform: scale(0.97);
}

.gtl-dot {
  width: 5.5px;
  height: 5.5px;
  border-radius: 999px;
  flex-shrink: 0;
  position: relative;
  background: var(--gtl-idle);
}

.gtl-dot[data-state="live"] { background: var(--gtl-live); }
.gtl-dot[data-state="live"]::after {
  content: "";
  position: absolute;
  inset: -3.5px;
  border-radius: 999px;
  background: var(--gtl-live-halo);
  animation: gtl-breathe 2.8s ease-in-out infinite;
}
.gtl-dot[data-state="error"] { background: var(--gtl-danger); }

@keyframes gtl-breathe {
  0%, 100% { transform: scale(0.75); opacity: 0.25; }
  50% { transform: scale(1.5); opacity: 0.7; }
}

.gtl-mini-bar {
  width: 60px;
  height: 3.5px;
  border-radius: 999px;
  background: var(--gtl-track);
  overflow: hidden;
  display: flex;
  gap: 1px;
  flex-shrink: 0;
}

.gtl-mini-seg {
  height: 100%;
  transition: width 420ms var(--gtl-ease-out), background-color 240ms ease;
}

.gtl-seg-input { background: var(--gtl-seg-input); }
.gtl-seg-thinking { background: var(--gtl-seg-thinking); }
.gtl-seg-output { background: var(--gtl-seg-output); }

[data-severity="amber"] .gtl-seg-input { background: var(--gtl-amber); }
[data-severity="amber"] .gtl-seg-thinking { background: var(--gtl-amber-2); }
[data-severity="amber"] .gtl-seg-output { background: var(--gtl-amber-3); }

[data-severity="danger"] .gtl-seg-input { background: var(--gtl-danger); }
[data-severity="danger"] .gtl-seg-thinking { background: var(--gtl-danger-2); }
[data-severity="danger"] .gtl-seg-output { background: var(--gtl-danger-3); }

.gtl-capsule-val {
  font-family: var(--gtl-font-mono);
  font-size: 11.5px;
  font-weight: 500;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
  line-height: 1;
}

.gtl-capsule-err {
  font-family: var(--gtl-font-mono);
  font-size: 10.5px;
  font-weight: 600;
  color: var(--gtl-danger);
}

/* ==========================================================================
   Expanded True Apple Liquid Glass Card (Refractive + Pointer Specular)
   ========================================================================== */
.gtl-popover-shell {
  position: absolute;
  bottom: calc(100% + 11px);
  right: 0;
  width: 312px;
  max-width: calc(100vw - 24px);
  transform-origin: bottom right;
  opacity: 0;
  transform: translateY(10px) scale(0.92);
  pointer-events: none;
  visibility: hidden;
  transition:
    transform 360ms var(--gtl-spring),
    opacity 200ms var(--gtl-ease-out),
    visibility 0ms linear 360ms;
}

.gtl-popover-shell[data-open="true"] {
  opacity: 1;
  transform: translateY(0) scale(1);
  pointer-events: auto;
  visibility: visible;
  transition:
    transform 460ms var(--gtl-spring),
    opacity 190ms var(--gtl-ease-out),
    visibility 0ms linear 0ms;
}

.gtl-popover-shell[data-placement="below"] {
  bottom: auto;
  top: calc(100% + 11px);
  transform-origin: top right;
  transform: translateY(-10px) scale(0.92);
}

.gtl-popover-shell[data-placement="below"][data-open="true"] {
  transform: translateY(0) scale(1);
}

.gtl-popover-shell[data-align="left"] {
  right: auto;
  left: 0;
  transform-origin: bottom left;
}

.gtl-popover-shell[data-placement="below"][data-align="left"] {
  transform-origin: top left;
}

.gtl-card {
  --mx: 50%;
  --my: 15%;
  position: relative;
  background: var(--gtl-card-bg);
  border-radius: 28px;
  box-shadow: var(--gtl-shadow-card);
  backdrop-filter: var(--gtl-backdrop-filter);
  -webkit-backdrop-filter: var(--gtl-backdrop-filter);
  padding: 15px 18px 14px;
  max-height: min(var(--gtl-card-max-h, 78vh), calc(100dvh - 24px));
  display: flex;
  flex-direction: column;
  gap: 12px;
  isolation: isolate;
  overflow: hidden;
}

.gtl-card-body {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.gtl-card-body::-webkit-scrollbar {
  display: none;
  width: 0;
  height: 0;
}

@media (max-height: 760px) {
  .gtl-card {
    padding: 13px 16px 12px;
    gap: 10px;
  }
  .gtl-card-body {
    gap: 10px;
  }
}

/* Thick Curved Specular Fresnel Rim (1.5px glass bevel) */
.gtl-card::before {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  padding: 1.5px;
  background: var(--gtl-glass-rim);
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  pointer-events: none;
  z-index: 2;
}

/* Pointer-Reactive Liquid Specular Sheen */
.gtl-card::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: radial-gradient(
    220px circle at var(--mx) var(--my),
    var(--gtl-sheen-color) 0%,
    transparent 65%
  );
  opacity: 0;
  transition: opacity 260ms ease;
  pointer-events: none;
  z-index: 1;
}

.gtl-card:hover::after {
  opacity: 1;
}

.gtl-card > * {
  position: relative;
  z-index: 3;
}

/* Top Bar: Sliding Liquid Glass Scope Pill (本轮 / 今日 / 本月) */
.gtl-top-bar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.gtl-top-popover-slot {
  flex-shrink: 0;
  max-height: min(320px, calc(var(--gtl-card-max-h, 78vh) - 74px));
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
}

.gtl-scope-pill {
  position: relative;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  align-items: center;
  background: var(--gtl-pill-track);
  border-radius: 999px;
  padding: 3px;
  box-shadow:
    inset 0 1px 1.5px rgba(0, 0, 0, 0.1),
    0 0.5px 0 rgba(255, 255, 255, 0.25);
}

.gtl-scope-thumb {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 3px;
  width: calc((100% - 6px) / 3);
  border-radius: 999px;
  background: var(--gtl-pill-thumb);
  box-shadow: var(--gtl-pill-thumb-shadow);
  transition: transform 340ms var(--gtl-spring);
  pointer-events: none;
}

.gtl-scope-btn {
  position: relative;
  z-index: 1;
  appearance: none;
  border: none;
  background: transparent;
  color: var(--gtl-ink-muted);
  font-family: var(--gtl-font-sans);
  font-size: 11px;
  font-weight: 500;
  padding: 4px 11px;
  border-radius: 999px;
  cursor: pointer;
  white-space: nowrap;
  transition: color 160ms ease;
}

.gtl-scope-btn:hover { color: var(--gtl-ink-secondary); }
.gtl-scope-btn[data-active="true"] {
  color: var(--gtl-ink);
  font-weight: 600;
}

.gtl-limit-btn {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--gtl-ink-muted);
  font-family: var(--gtl-font-mono);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
  padding: 3px 7px;
  margin: -3px -7px;
  border-radius: 999px;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease;
}

.gtl-limit-btn:hover,
.gtl-limit-btn[aria-expanded="true"] {
  background: var(--gtl-sub-bg);
  color: var(--gtl-ink);
}

.gtl-limit-btn[data-severity="amber"] { color: var(--gtl-amber); }
.gtl-limit-btn[data-severity="danger"] { color: var(--gtl-danger); }

/* Centered Optical Hero */
.gtl-hero {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 4px 0 2px;
}

.gtl-hero-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 10.5px;
  font-weight: 500;
  color: var(--gtl-ink-muted);
  margin-bottom: 5px;
}

.gtl-hero-tokens-row {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
}

.gtl-hero-tokens {
  font-family: var(--gtl-font-mono);
  font-size: 42px;
  font-weight: 600;
  line-height: 1;
  letter-spacing: -0.055em;
  font-variant-numeric: tabular-nums;
  color: var(--gtl-ink);
  text-shadow: 0 1px 12px rgba(0, 0, 0, 0.08);
}

.gtl-hero-unit {
  font-size: 12px;
  font-weight: 500;
  color: var(--gtl-ink-muted);
}

.gtl-hero-usd {
  margin-top: 7px;
  font-family: var(--gtl-font-mono);
  font-size: 12.5px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  color: var(--gtl-ink-secondary);
  display: inline-flex;
  align-items: center;
  gap: 7px;
}

.gtl-dot-sep { opacity: 0.45; }

/* Ultra-thin Optical Spectrum Line */
.gtl-spectrum-wrap {
  width: 100%;
  margin-top: 12px;
}

.gtl-spectrum-bar {
  height: 3.5px;
  border-radius: 999px;
  background: var(--gtl-track);
  display: flex;
  gap: 2px;
  overflow: hidden;
}

.gtl-spectrum-seg {
  height: 100%;
  border-radius: 999px;
  cursor: pointer;
  min-width: 3px;
  transition: width 440ms var(--gtl-ease-out), opacity 150ms ease;
}

.gtl-spectrum-bar[data-hovering="true"] .gtl-spectrum-seg { opacity: 0.28; }
.gtl-spectrum-bar[data-hovering="true"] .gtl-spectrum-seg[data-active="true"] { opacity: 1; }

.gtl-spectrum-hover {
  margin-top: 6px;
  font-family: var(--gtl-font-mono);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
  color: var(--gtl-ink-secondary);
  min-height: 15px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}

/* ==========================================================================
   Quota-Only Mode Header & Footnote
   ========================================================================== */
.gtl-quota-header {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 11.5px;
  font-weight: 500;
  color: var(--gtl-ink-secondary);
  letter-spacing: 0.01em;
}

.gtl-arcs-grid[data-hero="true"] {
  padding: 4px 0 2px;
}

.gtl-arcs-grid[data-hero="true"] .gtl-arc-card {
  padding: 14px 10px 12px;
}

.gtl-quota-footnote {
  font-size: 10px;
  line-height: 1.45;
  color: var(--gtl-ink-muted);
  text-align: center;
  padding: 0 4px;
}

/* Refresh Button & Spin Animation */
.gtl-refresh-btn {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--gtl-ink-muted);
  width: 24px;
  height: 24px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease, opacity 160ms ease;
}

.gtl-refresh-btn:hover:not(:disabled) {
  background: var(--gtl-sub-bg);
  color: var(--gtl-ink);
}

.gtl-refresh-btn:disabled {
  cursor: default;
  opacity: 0.45;
}

.gtl-refresh-btn[data-state="done"] {
  color: var(--gtl-good);
  opacity: 0.95;
}

.gtl-refresh-icon {
  width: 13px;
  height: 13px;
  display: block;
}

.gtl-refresh-btn[data-state="loading"] .gtl-refresh-icon {
  animation: gtl-spin 760ms linear infinite;
}

@keyframes gtl-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

/* Official Quota Delta & Sync Meta Strip */
.gtl-quota-meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 0 3px;
  font-size: 10px;
  line-height: 1.35;
  color: var(--gtl-ink-muted);
  font-variant-numeric: tabular-nums;
}

.gtl-quota-delta {
  font-family: var(--gtl-font-mono);
  font-size: 10px;
  color: var(--gtl-ink-secondary);
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.gtl-quota-delta strong {
  color: var(--gtl-accent);
  font-weight: 600;
}

.gtl-sync-age {
  white-space: nowrap;
  flex-shrink: 0;
  margin-left: auto;
}

/* Subtle Bottom Footnote for Local Estimation */
.gtl-est-note {
  font-size: 9.5px;
  line-height: 1.45;
  color: var(--gtl-ink-muted);
  text-align: center;
  opacity: 0.82;
}

/* ==========================================================================
   Side-by-Side Clear Glass Lens Arc Gauges (5h & Weekly)
   ========================================================================== */
.gtl-arcs-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.gtl-arc-card {
  appearance: none;
  border: none;
  background: var(--gtl-sub-bg);
  box-shadow: var(--gtl-sub-rim);
  color: var(--gtl-ink);
  border-radius: 20px;
  padding: 10px 8px 9px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  transition: background-color 180ms ease, transform 240ms var(--gtl-spring);
}

.gtl-arc-card:hover {
  background: var(--gtl-sub-hover);
  transform: translateY(-1px);
}

.gtl-arc-svg-wrap {
  position: relative;
  width: 96px;
  height: 82px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.gtl-arc-svg {
  width: 96px;
  height: 88px;
  overflow: visible;
}

.gtl-arc-fill {
  stroke: var(--gtl-accent);
  transition: stroke-dashoffset 520ms var(--gtl-ease-out), stroke 240ms ease;
}

.gtl-arc-fill[data-severity="amber"] { stroke: var(--gtl-amber); }
.gtl-arc-fill[data-severity="danger"] { stroke: var(--gtl-danger); }

.gtl-arc-center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding-top: 6px;
}

.gtl-arc-pct {
  font-family: var(--gtl-font-mono);
  font-size: 20px;
  font-weight: 600;
  line-height: 1.05;
  letter-spacing: -0.04em;
  font-variant-numeric: tabular-nums;
  color: var(--gtl-ink);
}

.gtl-arc-pct[data-severity="amber"] { color: var(--gtl-amber); }
.gtl-arc-pct[data-severity="danger"] { color: var(--gtl-danger); }
.gtl-arc-pct[data-empty="true"] { color: var(--gtl-ink-muted); font-weight: 400; }

.gtl-arc-title {
  margin-top: 3px;
  font-size: 10.5px;
  font-weight: 500;
  color: var(--gtl-ink-secondary);
}

.gtl-arc-foot {
  min-height: 15px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.gtl-arc-meta {
  font-size: 10px;
  color: var(--gtl-ink-muted);
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-variant-numeric: tabular-nums;
}

.gtl-arc-burn {
  font-family: var(--gtl-font-mono);
  font-size: 10px;
  color: var(--gtl-ink-secondary);
  font-variant-numeric: tabular-nums;
}

.gtl-pace-tag[data-pace="ample"] { color: var(--gtl-good); }
.gtl-pace-tag[data-pace="fast"] { color: var(--gtl-amber); }

/* ==========================================================================
   Spring-Expandable Detailed Drawer
   ========================================================================== */
.gtl-detail-collapse {
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  transition:
    grid-template-rows 340ms var(--gtl-spring),
    opacity 220ms var(--gtl-ease-out);
}

.gtl-detail-collapse[data-open="true"] {
  grid-template-rows: 1fr;
  opacity: 1;
}

.gtl-detail-inner {
  overflow: hidden;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.gtl-detail-block {
  padding-top: 12px;
  border-top: 0.5px solid var(--gtl-hairline);
  display: flex;
  flex-direction: column;
  gap: 11px;
}

.gtl-tri-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}

.gtl-tri-cell {
  background: var(--gtl-sub-bg);
  box-shadow: var(--gtl-sub-rim);
  border-radius: 13px;
  padding: 7px 8px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.gtl-tri-head {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 10px;
  color: var(--gtl-ink-muted);
}

.gtl-swatch {
  width: 5px;
  height: 5px;
  border-radius: 999px;
  flex-shrink: 0;
}

.gtl-tri-val {
  font-family: var(--gtl-font-mono);
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--gtl-ink);
}

.gtl-tri-pct {
  font-family: var(--gtl-font-mono);
  font-size: 9.5px;
  color: var(--gtl-ink-muted);
}

.gtl-rate-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: var(--gtl-sub-bg);
  box-shadow: var(--gtl-sub-rim);
  border-radius: 13px;
  padding: 8px 10px;
  font-size: 11px;
}

.gtl-rate-label { color: var(--gtl-ink-secondary); font-weight: 500; }
.gtl-rate-val {
  font-family: var(--gtl-font-mono);
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--gtl-ink);
}

/* Minimal Bar Chart inside Detailed Drawer */
.gtl-sec-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}

.gtl-text-tabs { display: inline-flex; gap: 10px; }

.gtl-text-tab {
  appearance: none;
  border: none;
  background: transparent;
  padding: 0;
  font-family: var(--gtl-font-sans);
  font-size: 11px;
  font-weight: 500;
  color: var(--gtl-ink-muted);
  cursor: pointer;
}

.gtl-text-tab[data-active="true"] {
  color: var(--gtl-ink);
  font-weight: 600;
}

.gtl-burn-summary {
  font-family: var(--gtl-font-mono);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
  color: var(--gtl-ink-secondary);
}
.gtl-burn-summary strong { color: var(--gtl-ink); font-weight: 600; }

.gtl-chart-wrap { width: 100%; height: 62px; }
.gtl-chart-svg { width: 100%; height: 100%; display: block; overflow: visible; }
.gtl-chart-bar { fill: var(--gtl-bar); transition: fill 150ms ease; cursor: pointer; }
.gtl-chart-bar[data-empty="true"] { fill: var(--gtl-bar-empty); }
.gtl-chart-bar[data-active="true"] { fill: var(--gtl-bar-hover); }
.gtl-chart-tick {
  font-family: var(--gtl-font-mono);
  font-size: 9px;
  fill: var(--gtl-ink-muted);
  text-anchor: middle;
  user-select: none;
}
.gtl-chart-tick[data-active="true"] { fill: var(--gtl-ink); }

.gtl-footer-btn {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--gtl-ink-muted);
  font-family: var(--gtl-font-sans);
  font-size: 11px;
  font-weight: 500;
  padding: 2px 0 0;
  width: 100%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  cursor: pointer;
  transition: color 140ms ease;
}
.gtl-footer-btn:hover { color: var(--gtl-ink); }

/* Inline Plan Switcher */
.gtl-plan-drawer {
  padding: 10px;
  border-radius: 16px;
  background: var(--gtl-sub-bg);
  box-shadow: var(--gtl-sub-rim);
  display: flex;
  flex-direction: column;
  gap: 8px;
  animation: gtl-drawer-in 240ms var(--gtl-spring);
}

@keyframes gtl-drawer-in {
  from { opacity: 0; transform: translateY(-4px) scale(0.985); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

.gtl-preset-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }

.gtl-preset-chip {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--gtl-ink);
  border-radius: 10px;
  padding: 6px 7px;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 2px;
  text-align: left;
}
.gtl-preset-chip:hover { background: var(--gtl-sub-hover); }
.gtl-preset-chip[data-active="true"] {
  background: var(--gtl-card-solid);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.14);
}
.gtl-preset-name { font-size: 11px; font-weight: 600; }
.gtl-preset-meta { font-family: var(--gtl-font-mono); font-size: 9.5px; color: var(--gtl-ink-secondary); }

.gtl-custom-plan { display: grid; grid-template-columns: 1fr 1fr auto; gap: 6px; align-items: end; }
.gtl-field { display: flex; flex-direction: column; gap: 3px; }
.gtl-field label { font-size: 9.5px; color: var(--gtl-ink-muted); }
.gtl-input {
  width: 100%;
  height: 26px;
  border-radius: 8px;
  border: none;
  background: var(--gtl-card-solid);
  color: var(--gtl-ink);
  font-family: var(--gtl-font-mono);
  font-size: 11px;
  padding: 0 7px;
  outline: none;
  box-shadow: inset 0 0 0 0.5px var(--gtl-hairline);
}
.gtl-input:focus { box-shadow: inset 0 0 0 1.5px var(--gtl-accent); }
.gtl-apply-btn {
  height: 26px;
  padding: 0 10px;
  border-radius: 8px;
  border: none;
  background: var(--gtl-ink);
  color: var(--gtl-card-solid);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}

.gtl-top-actions {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  margin-left: auto;
}

.gtl-icon-btn {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--gtl-ink-muted);
  width: 24px;
  height: 24px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease, transform 200ms var(--gtl-spring);
}

.gtl-icon-btn:hover,
.gtl-icon-btn[aria-expanded="true"] {
  background: var(--gtl-sub-bg);
  color: var(--gtl-ink);
}

.gtl-icon-btn[aria-expanded="true"] {
  transform: rotate(35deg);
}

/* Threshold Alert Strip */
.gtl-alert-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 11px;
  border-radius: 13px;
  font-size: 11px;
  font-weight: 500;
  background: rgba(245, 185, 66, 0.14);
  color: var(--gtl-amber);
  box-shadow: inset 0 0.5px 0 rgba(255, 255, 255, 0.25);
}

.gtl-alert-strip[data-severity="danger"] {
  background: var(--gtl-danger-bg);
  color: var(--gtl-danger);
}

/* Remaining Turns & Thinking Diagnosis Grid */
.gtl-diag-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}

.gtl-diag-cell {
  background: var(--gtl-sub-bg);
  box-shadow: var(--gtl-sub-rim);
  border-radius: 13px;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.gtl-diag-label {
  font-size: 10px;
  color: var(--gtl-ink-muted);
}

.gtl-diag-val {
  font-family: var(--gtl-font-mono);
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--gtl-ink);
}

.gtl-diag-sub {
  font-size: 9.5px;
  color: var(--gtl-ink-secondary);
}

/* Preferences Drawer */
.gtl-prefs-drawer {
  padding: 11px 12px;
  border-radius: 16px;
  background: var(--gtl-sub-bg);
  box-shadow: var(--gtl-sub-rim);
  display: flex;
  flex-direction: column;
  gap: 10px;
  animation: gtl-drawer-in 240ms var(--gtl-spring);
}

.gtl-pref-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 11.5px;
  color: var(--gtl-ink);
}

.gtl-pref-select {
  max-width: 62%;
  min-height: 27px;
  padding: 3px 6px;
  border: 0.5px solid var(--gtl-hairline);
  border-radius: 8px;
  color: var(--gtl-ink);
  background: var(--gtl-card-solid);
  font: inherit;
  cursor: pointer;
}

.gtl-backup-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 8px;
  border-top: 0.5px solid var(--gtl-hairline);
}

.gtl-backup-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.gtl-backup-actions > button { flex: 1 0 auto; }
.gtl-backup-actions > button[aria-disabled="true"] { opacity: 0.55; cursor: wait; }

.gtl-backup-status {
  color: var(--gtl-ink-secondary);
  font-size: 10.5px;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.gtl-backup-status:empty { margin-top: -6px; }
.gtl-backup-status[data-error="true"] { color: var(--gtl-danger); }

.gtl-switch {
  appearance: none;
  border: none;
  width: 34px;
  height: 19px;
  border-radius: 999px;
  background: var(--gtl-track);
  position: relative;
  cursor: pointer;
  transition: background-color 180ms ease;
}

.gtl-switch::after {
  content: "";
  position: absolute;
  top: 2px;
  left: 2px;
  width: 15px;
  height: 15px;
  border-radius: 999px;
  background: #ffffff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
  transition: transform 240ms var(--gtl-spring);
}

.gtl-switch[aria-checked="true"] {
  background: #8c66ff;
}

.gtl-switch[aria-checked="true"]::after {
  transform: translateX(15px);
}

.gtl-slider-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.gtl-slider-head {
  display: flex;
  justify-content: space-between;
  font-size: 10.5px;
  color: var(--gtl-ink-secondary);
}

.gtl-slider {
  width: 100%;
  accent-color: var(--gtl-accent);
  height: 4px;
  cursor: pointer;
}

.gtl-pref-action {
  appearance: none;
  border: none;
  background: var(--gtl-sub-hover);
  color: var(--gtl-ink);
  border-radius: 9px;
  padding: 6px 10px;
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  transition: opacity 150ms ease;
}

.gtl-pref-action:hover:not([aria-disabled="true"]) { opacity: 0.85; }

/* Honest Error Panel */
.gtl-error-panel {
  border-radius: 16px;
  background: var(--gtl-danger-bg);
  padding: 13px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.gtl-error-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.gtl-error-title { font-size: 12.5px; font-weight: 600; color: var(--gtl-danger); display: inline-flex; align-items: center; gap: 7px; }
.gtl-error-code { font-family: var(--gtl-font-mono); font-size: 10px; font-weight: 600; color: var(--gtl-danger); }
.gtl-error-hint { font-size: 11.5px; line-height: 1.55; color: var(--gtl-ink); }
.gtl-error-raw {
  font-family: var(--gtl-font-mono);
  font-size: 10px;
  line-height: 1.45;
  color: var(--gtl-ink-secondary);
  background: var(--gtl-sub-bg);
  border-radius: 8px;
  padding: 7px 9px;
  word-break: break-word;
}

@media (prefers-reduced-motion: reduce) {
  .gtl-capsule,
  .gtl-popover-shell,
  .gtl-detail-collapse,
  .gtl-scope-thumb,
  .gtl-mini-seg,
  .gtl-spectrum-seg,
  .gtl-arc-fill {
    transition-duration: 0.01ms !important;
    animation-duration: 0.01ms !important;
  }
  .gtl-dot[data-state="live"]::after { animation: none !important; }
}
`;
