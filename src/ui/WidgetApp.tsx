import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { ArcGauge } from './components/ArcGauge';
import { BurnChart } from './components/BurnChart';
import { GeminiCat, type CatAction } from './components/GeminiCat';
import { PlanPopover } from './components/PlanPopover';
import {
  formatExactTokens,
  formatPercent,
  formatQuotaDeltaPct,
  formatSyncAge,
  formatTokens,
  formatUsd,
  getErrorGuidance,
  type ContextSeverity,
} from './format';
import { LIQUID_LENS_MAP_URI } from './liquidGlassFilter';
import {
  applyPlanUpdate,
  canRefreshQuota,
  triggerQuotaRefresh,
  useWidgetSnapshot,
  type MountWidgetStore,
} from './storeAdapter';
import { useAnimatedNumber } from './useAnimatedNumber';

type TimeScope = 'turn' | 'day' | 'month';
type SegmentKey = 'input' | 'thinking' | 'output';

type DockPosition =
  | { mode: 'sill'; offsetX: number }
  | { mode: 'floating'; x: number; y: number };

interface UserPrefs {
  autoRoam: boolean;
  warnPct: number;
  dangerPct: number;
}

const POS_STORAGE_KEY = 'gtl-dock-pos-v2';
const PREFS_STORAGE_KEY = 'gtl-prefs-v2';
const LIMIT_OVERRIDE_STORAGE_KEY = 'gtl-limit-override-v1';

const DEFAULT_POS: DockPosition = { mode: 'sill', offsetX: -12 };
const DEFAULT_PREFS: UserPrefs = { autoRoam: true, warnPct: 75, dangerPct: 90 };

function loadLimitOverride(): number | null {
  try {
    const raw = localStorage.getItem(LIMIT_OVERRIDE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.round(parsed);
    }
  } catch {
    // Ignore storage unavailability
  }
  return null;
}

function loadDockPos(): DockPosition {
  try {
    const raw = localStorage.getItem(POS_STORAGE_KEY);
    if (!raw) return DEFAULT_POS;
    const parsed = JSON.parse(raw) as DockPosition;
    if (parsed.mode === 'sill' && Number.isFinite(parsed.offsetX)) {
      return parsed;
    }
    if (
      parsed.mode === 'floating' &&
      Number.isFinite(parsed.x) &&
      Number.isFinite(parsed.y)
    ) {
      return parsed;
    }
  } catch {
    // Ignore storage unavailability
  }
  return DEFAULT_POS;
}

function loadPrefs(): UserPrefs {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<UserPrefs>;
    return {
      autoRoam: typeof parsed.autoRoam === 'boolean' ? parsed.autoRoam : true,
      warnPct:
        typeof parsed.warnPct === 'number' &&
        parsed.warnPct >= 40 &&
        parsed.warnPct <= 90
          ? parsed.warnPct
          : 75,
      dangerPct:
        typeof parsed.dangerPct === 'number' &&
        parsed.dangerPct >= 60 &&
        parsed.dangerPct <= 99
          ? parsed.dangerPct
          : 90,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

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
  const [scope, setScope] = useState<TimeScope>('turn');
  const [pinnedOpen, setPinnedOpen] = useState(false);
  const [hoverOpen, setHoverOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [hoveredSeg, setHoveredSeg] = useState<SegmentKey | null>(null);
  const [localLimitOverride, setLocalLimitOverride] = useState<number | null>(
    () => loadLimitOverride(),
  );

  // Pet state machine
  const [dockPos, setDockPos] = useState<DockPosition>(() => loadDockPos());
  const [prefs, setPrefs] = useState<UserPrefs>(() => loadPrefs());
  const [isDragging, setIsDragging] = useState(false);
  const [isHoveringPet, setIsHoveringPet] = useState(false);
  const [catAction, setCatAction] = useState<CatAction>('stand');
  const [catFacing, setCatFacing] = useState<'left' | 'right'>('right');
  const [catFrame, setCatFrame] = useState(0);
  const [refreshState, setRefreshState] = useState<
    'idle' | 'loading' | 'done' | 'cooldown'
  >('idle');
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [cardMaxHeight, setCardMaxHeight] = useState<number | null>(null);

  const hoverTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const refreshDoneTimerRef = useRef<number | null>(null);
  const refreshCooldownTimerRef = useRef<number | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const didDragRef = useRef(false);
  const dockPosRef = useRef(dockPos);
  dockPosRef.current = dockPos;

  const isOpen = pinnedOpen || hoverOpen;
  const isError = snapshot.status.state === 'error';
  const hasQuota =
    snapshot.quota?.window5h != null || snapshot.quota?.weekly != null;
  const isActivePet =
    snapshot.status.state === 'live' || (!isError && hasQuota);
  const isQuotaOnlyMode =
    !isError &&
    snapshot.conversation === null &&
    snapshot.rolling7d.totalTokens === 0 &&
    hasQuota;
  const catVisualStatus: 'live' | 'idle' | 'error' = isError
    ? 'error'
    : isActivePet
      ? 'live'
      : 'idle';

  const lastTurn = snapshot.conversation?.lastTurn ?? null;
  const turnTotal = lastTurn
    ? lastTurn.inputTokens + lastTurn.thinkingTokens + lastTurn.outputTokens
    : 0;

  // Trigger a happy jump whenever a new turn arrives!
  const prevTurnIdRef = useRef<string | null>(lastTurn?.turnId ?? null);
  useEffect(() => {
    const id = lastTurn?.turnId ?? null;
    if (id && prevTurnIdRef.current && id !== prevTurnIdRef.current) {
      setCatAction('jump');
      const t = window.setTimeout(() => setCatAction('stand'), 900);
      prevTurnIdRef.current = id;
      return () => clearTimeout(t);
    }
    prevTurnIdRef.current = id;
  }, [lastTurn?.turnId]);

  const todayBucket =
    snapshot.rolling7d.buckets.length > 0
      ? snapshot.rolling7d.buckets[snapshot.rolling7d.buckets.length - 1]
      : null;
  const todayTokens = todayBucket?.totalTokens ?? 0;
  const todayUsd = todayBucket?.totalCostUsd ?? 0;

  const animatedTurnTokens = useAnimatedNumber(turnTotal, 460);
  const animatedTodayTokens = useAnimatedNumber(todayTokens, 460);
  const animatedTurnUsd = useAnimatedNumber(lastTurn?.costUsd ?? 0, 460);
  const animatedTodayUsd = useAnimatedNumber(todayUsd, 460);
  const animatedMonthUsd = useAnimatedNumber(snapshot.monthToDateCostUsd, 460);
  const animated7dTokens = useAnimatedNumber(snapshot.rolling7d.totalTokens, 460);

  const rate5hTokensPerHr = snapshot.rolling5h.totalTokens / 5;
  const rate5hUsdPerHr = snapshot.rolling5h.totalCostUsd / 5;

  // Sprite frame ticker (faster when walking/dragging, gentle when resting)
  useEffect(() => {
    const intervalMs =
      isDragging || catAction === 'walk' ? 210 : 750;
    const id = window.setInterval(() => {
      setCatFrame((f) => (f === 0 ? 1 : 0));
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [catAction, isDragging]);

  // Autonomous pixel pet AI: walks left/right along the composer sill, sits, stretches, jumps, naps
  useEffect(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (
      reducedMotion ||
      !prefs.autoRoam ||
      isDragging ||
      isOpen ||
      isHoveringPet ||
      !isActivePet ||
      dockPosRef.current.mode !== 'sill'
    ) {
      if (!isDragging && catAction === 'walk') {
        setCatAction('stand');
      }
      return;
    }

    let rafId = 0;
    let timerId = 0;
    let cancelled = false;

    const scheduleNext = () => {
      if (cancelled) return;
      const roll = Math.random();

      if (roll < 0.48) {
        // Walk to a new spot along the chat bar sill
        const rootWidth = rootRef.current?.getBoundingClientRect().width ?? 520;
        const maxLeft = -Math.max(40, rootWidth - 68);
        const startX =
          dockPosRef.current.mode === 'sill' ? dockPosRef.current.offsetX : -12;
        const targetX = Math.round(maxLeft * (0.04 + Math.random() * 0.88));
        const dist = targetX - startX;

        if (Math.abs(dist) < 22) {
          setCatAction('sit');
          timerId = window.setTimeout(scheduleNext, 2200 + Math.random() * 2000);
          return;
        }

        setCatFacing(dist < 0 ? 'left' : 'right');
        setCatAction('walk');

        const speedPxPerSec = 52;
        const durationMs = Math.max(700, (Math.abs(dist) / speedPxPerSec) * 1000);
        const startTime = performance.now();

        const step = (now: number) => {
          if (cancelled) return;
          const t = Math.min(1, (now - startTime) / durationMs);
          const nextX = Math.round(startX + dist * t);
          setDockPos({ mode: 'sill', offsetX: nextX });

          if (t < 1) {
            rafId = requestAnimationFrame(step);
          } else {
            const after = Math.random();
            setCatAction(after < 0.5 ? 'sit' : 'stand');
            timerId = window.setTimeout(
              scheduleNext,
              2000 + Math.random() * 2600,
            );
          }
        };
        rafId = requestAnimationFrame(step);
      } else if (roll < 0.65) {
        setCatAction('sit');
        timerId = window.setTimeout(scheduleNext, 2400 + Math.random() * 2200);
      } else if (roll < 0.78) {
        setCatAction('stretch');
        timerId = window.setTimeout(scheduleNext, 1600 + Math.random() * 800);
      } else if (roll < 0.89) {
        setCatAction('jump');
        timerId = window.setTimeout(() => {
          if (!cancelled) {
            setCatAction('stand');
            timerId = window.setTimeout(scheduleNext, 1600 + Math.random() * 1400);
          }
        }, 720);
      } else {
        setCatAction('sleep');
        timerId = window.setTimeout(scheduleNext, 3400 + Math.random() * 2800);
      }
    };

    timerId = window.setTimeout(scheduleNext, 1600);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
    };
  }, [
    prefs.autoRoam,
    isDragging,
    isOpen,
    isHoveringPet,
    isActivePet,
    dockPos.mode,
  ]);

  // Persist dock position (only when not actively mid-walk to avoid spamming storage)
  useEffect(() => {
    if (catAction === 'walk' || isDragging) return;
    try {
      localStorage.setItem(POS_STORAGE_KEY, JSON.stringify(dockPos));
    } catch {
      // ignore
    }
  }, [dockPos, catAction, isDragging]);

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // ignore
    }
  }, [prefs]);

  useEffect(() => {
    try {
      if (
        localLimitOverride !== null &&
        Number.isFinite(localLimitOverride) &&
        localLimitOverride > 0
      ) {
        localStorage.setItem(
          LIMIT_OVERRIDE_STORAGE_KEY,
          String(Math.round(localLimitOverride)),
        );
      } else {
        localStorage.removeItem(LIMIT_OVERRIDE_STORAGE_KEY);
      }
    } catch {
      // ignore
    }
  }, [localLimitOverride]);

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

  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPinnedOpen(false);
        setHoverOpen(false);
        setPlanOpen(false);
        setPrefsOpen(false);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      const path = e.composedPath();
      if (anchorRef.current && !path.includes(anchorRef.current)) {
        setPinnedOpen(false);
        setHoverOpen(false);
        setPlanOpen(false);
        setPrefsOpen(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [isOpen, shadowRoot]);

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current !== null) clearTimeout(hoverTimerRef.current);
      if (closeTimerRef.current !== null) clearTimeout(closeTimerRef.current);
      if (refreshDoneTimerRef.current !== null) {
        clearTimeout(refreshDoneTimerRef.current);
      }
      if (refreshCooldownTimerRef.current !== null) {
        clearTimeout(refreshCooldownTimerRef.current);
      }
    };
  }, []);

  const observedAt = snapshot.quota?.observedAt;

  useEffect(() => {
    if (!isOpen) return;
    if (typeof observedAt !== 'number' || !Number.isFinite(observedAt)) {
      setNowTick(Date.now());
      return;
    }

    let timerId = 0;
    const schedule = () => {
      const now = Date.now();
      setNowTick(now);
      const ageMs = now - observedAt;
      let delayMs: number;
      if (ageMs < 0) {
        delayMs = Math.min(60_000, -ageMs + 60_000 + 50);
      } else if (ageMs < 60_000) {
        delayMs = 60_000 - ageMs + 50;
      } else if (ageMs < 3_600_000) {
        delayMs = 60_000 - (ageMs % 60_000) + 50;
      } else {
        delayMs = Math.min(60_000, 3_600_000 - (ageMs % 3_600_000) + 50);
      }
      timerId = window.setTimeout(schedule, Math.max(50, delayMs));
    };

    schedule();
    return () => window.clearTimeout(timerId);
  }, [isOpen, observedAt]);

  const openBelow = dockPos.mode === 'floating' && dockPos.y < 380;

  useEffect(() => {
    if (!isOpen) return;
    const measure = () => {
      const anchorEl = anchorRef.current;
      if (!anchorEl) return;
      const rect = anchorEl.getBoundingClientRect();
      // Account for 11px popover gap + 16px viewport breathing margin so card top stays >= 16px
      const available = openBelow
        ? window.innerHeight - rect.bottom - 27
        : rect.top - 27;
      setCardMaxHeight(Math.max(220, Math.floor(available)));
    };
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [isOpen, openBelow, detailOpen, planOpen, prefsOpen, dockPos, isQuotaOnlyMode]);

  const supportsRefresh = canRefreshQuota(store);

  const handleRefreshQuota = () => {
    if (!supportsRefresh || refreshState !== 'idle') return;
    setPinnedOpen(true);
    setRefreshState('loading');
    const startedAt = Date.now();
    void triggerQuotaRefresh(store).then((ok) => {
      setNowTick(Date.now());
      const elapsed = Date.now() - startedAt;
      const remainingCooldown = Math.max(1200, 6000 - elapsed);
      setRefreshState(ok ? 'done' : 'cooldown');
      if (ok) {
        refreshDoneTimerRef.current = window.setTimeout(() => {
          setRefreshState((curr) => (curr === 'done' ? 'cooldown' : curr));
        }, 1200);
      }
      refreshCooldownTimerRef.current = window.setTimeout(() => {
        setRefreshState('idle');
      }, remainingCooldown);
    });
  };

  // Drag handler: pick up the cat (kicks legs!), slide on sill or free-float anywhere, magnetic snap back
  const handleCatPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    const anchorEl = anchorRef.current;
    const rootEl = rootRef.current;
    if (!anchorEl || !rootEl) return;

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const startAnchorRect = anchorEl.getBoundingClientRect();
    const startPos = dockPosRef.current;

    didDragRef.current = false;
    let activeDrag = false;
    let lastClientX = startClientX;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startClientX;
      const dy = ev.clientY - startClientY;

      if (!activeDrag && Math.hypot(dx, dy) > 5) {
        activeDrag = true;
        didDragRef.current = true;
        setIsDragging(true);
        setCatAction('drag');
        setHoverOpen(false);
      }
      if (!activeDrag) return;

      if (Math.abs(ev.clientX - lastClientX) > 2) {
        setCatFacing(ev.clientX < lastClientX ? 'left' : 'right');
        lastClientX = ev.clientX;
      }

      const currentRootRect = rootEl.getBoundingClientRect();
      const targetLeft = startAnchorRect.left + dx;
      const targetTop = startAnchorRect.top + dy;
      const distFromSillY = Math.abs(
        targetTop + startAnchorRect.height - currentRootRect.bottom,
      );

      const withinSillX =
        targetLeft + startAnchorRect.width >= currentRootRect.left - 24 &&
        targetLeft <= currentRootRect.right + 24;

      if (distFromSillY <= 44 && withinSillX) {
        const baseRight = currentRootRect.right - 4;
        const maxLeftSlide = -(currentRootRect.width - startAnchorRect.width - 8);
        const rawOffsetX =
          startPos.mode === 'sill'
            ? startPos.offsetX + dx
            : targetLeft + startAnchorRect.width - baseRight;
        const clampedOffset = Math.min(0, Math.max(maxLeftSlide, rawOffsetX));
        setDockPos({ mode: 'sill', offsetX: Math.round(clampedOffset) });
      } else {
        const maxX = Math.max(8, window.innerWidth - startAnchorRect.width - 8);
        const maxY = Math.max(8, window.innerHeight - startAnchorRect.height - 8);
        const clampedX = Math.min(maxX, Math.max(8, targetLeft));
        const clampedY = Math.min(maxY, Math.max(8, targetTop));
        setDockPos({
          mode: 'floating',
          x: Math.round(clampedX),
          y: Math.round(clampedY),
        });
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (activeDrag) {
        setIsDragging(false);
        setCatAction('stand');
        window.setTimeout(() => {
          didDragRef.current = false;
        }, 60);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleMouseEnter = () => {
    setIsHoveringPet(true);
    if (isDragging) return;
    if (closeTimerRef.current !== null) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (!pinnedOpen && !hoverOpen) {
      hoverTimerRef.current = window.setTimeout(() => {
        setHoverOpen(true);
      }, 160);
    }
  };

  const handleMouseLeave = () => {
    setIsHoveringPet(false);
    if (hoverTimerRef.current !== null) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    if (!pinnedOpen) {
      closeTimerRef.current = window.setTimeout(() => {
        setHoverOpen(false);
        setPlanOpen(false);
        setPrefsOpen(false);
      }, 240);
    }
  };

  const handleCardMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    el.style.setProperty('--mx', `${x.toFixed(1)}%`);
    el.style.setProperty('--my', `${y.toFixed(1)}%`);
  };

  const handleCatClick = () => {
    if (didDragRef.current) return;
    if (pinnedOpen) {
      setPinnedOpen(false);
      setHoverOpen(false);
      setPlanOpen(false);
      setPrefsOpen(false);
    } else {
      setPinnedOpen(true);
    }
  };

  const handlePlanSelect = (limit: number, monthlyUsd: number) => {
    setLocalLimitOverride(limit);
    applyPlanUpdate(store, limit, monthlyUsd);
  };

  const effectiveLimit =
    snapshot.conversation?.contextLimit ?? localLimitOverride;
  const contextRatio =
    effectiveLimit && effectiveLimit > 0 && turnTotal > 0
      ? turnTotal / effectiveLimit
      : null;

  const evalSeverity = (pct: number | null): ContextSeverity => {
    if (pct === null || !Number.isFinite(pct)) return 'normal';
    if (pct >= prefs.dangerPct) return 'danger';
    if (pct >= prefs.warnPct) return 'amber';
    return 'normal';
  };

  const contextPct = contextRatio !== null ? contextRatio * 100 : null;
  const q5hPct = snapshot.quota?.window5h?.percentUsed ?? null;
  const q7dPct = snapshot.quota?.weekly?.percentUsed ?? null;

  const highestPct = Math.max(contextPct ?? 0, q5hPct ?? 0, q7dPct ?? 0);
  const overallSeverity: ContextSeverity = isError
    ? 'danger'
    : evalSeverity(highestPct > 0 ? highestPct : null);
  const contextSeverity: ContextSeverity = isError
    ? 'danger'
    : evalSeverity(contextPct);

  const alertMessage =
    overallSeverity === 'normal' || isError
      ? null
      : contextPct !== null && contextPct >= prefs.warnPct
        ? `上下文已达 ${Math.round(contextPct)}%，建议适时新开会话`
        : q5hPct !== null && q5hPct >= prefs.warnPct
          ? `5小时限额已用 ${Math.round(q5hPct)}%，注意控制节奏`
          : q7dPct !== null && q7dPct >= prefs.warnPct
            ? `周限额已用 ${Math.round(q7dPct)}%，已接近预警线`
            : null;

  const remainingTokens =
    effectiveLimit && effectiveLimit > turnTotal
      ? effectiveLimit - turnTotal
      : 0;
  const estRemainingTurns =
    effectiveLimit && turnTotal > 0
      ? Math.max(0, Math.floor(remainingTokens / turnTotal))
      : null;
  const thinkingShare =
    lastTurn && turnTotal > 0 ? lastTurn.thinkingTokens / turnTotal : null;
  const thinkingDiag =
    thinkingShare === null
      ? '等待本轮数据'
      : thinkingShare >= 0.35
        ? '深度思考偏高'
        : thinkingShare >= 0.15
          ? '思考占比适中'
          : '轻量直接回答';

  const barScale =
    turnTotal === 0
      ? 0
      : contextRatio !== null
        ? Math.min(1, contextRatio) * 100
        : 100;
  const denom = Math.max(turnTotal, 1);

  const segments: {
    key: SegmentKey;
    label: string;
    tokens: number;
    share: number;
    widthPct: number;
    className: string;
  }[] = lastTurn
    ? [
        {
          key: 'input',
          label: 'Input',
          tokens: lastTurn.inputTokens,
          share: lastTurn.inputTokens / denom,
          widthPct: (lastTurn.inputTokens / denom) * barScale,
          className: 'gtl-seg-input',
        },
        {
          key: 'thinking',
          label: 'Thinking',
          tokens: lastTurn.thinkingTokens,
          share: lastTurn.thinkingTokens / denom,
          widthPct: (lastTurn.thinkingTokens / denom) * barScale,
          className: 'gtl-seg-thinking',
        },
        {
          key: 'output',
          label: 'Output',
          tokens: lastTurn.outputTokens,
          share: lastTurn.outputTokens / denom,
          widthPct: (lastTurn.outputTokens / denom) * barScale,
          className: 'gtl-seg-output',
        },
      ]
    : [];

  const activeSeg = segments.find((s) => s.key === hoveredSeg) ?? null;
  const scopeIndex = scope === 'turn' ? 0 : scope === 'day' ? 1 : 2;

  // Smart popover placement so the Liquid Glass card never clips off-screen
  const rootWidth = rootRef.current?.getBoundingClientRect().width ?? 600;
  const alignLeft =
    dockPos.mode === 'floating'
      ? dockPos.x < 280
      : Math.abs(dockPos.offsetX) > Math.max(180, rootWidth - 330);

  const isTurnEstimated = Boolean(
    lastTurn?.estimated ?? snapshot.conversation?.estimated,
  );
  const is5hEstimated = Boolean(snapshot.rolling5h.estimated);
  const is7dEstimated = Boolean(snapshot.rolling7d.estimated);
  const isMonthEstimated = is7dEstimated || is5hEstimated || isTurnEstimated;
  const isHeroEstimated =
    scope === 'turn'
      ? isTurnEstimated
      : scope === 'day'
        ? is7dEstimated
        : isMonthEstimated;

  const estPrefix = (estimated: boolean) => (estimated ? '~' : '');

  const lastTurnDelta = snapshot.quota?.lastTurnDelta ?? null;
  const weeklyDelta =
    lastTurnDelta && lastTurnDelta.weeklyDeltaPct > 0
      ? lastTurnDelta.weeklyDeltaPct
      : null;
  const window5hDelta =
    lastTurnDelta &&
    typeof lastTurnDelta.window5hDeltaPct === 'number' &&
    lastTurnDelta.window5hDeltaPct > 0
      ? lastTurnDelta.window5hDeltaPct
      : null;
  const hasQuotaDelta = weeklyDelta !== null || window5hDelta !== null;
  const syncAgeText =
    typeof observedAt === 'number' && Number.isFinite(observedAt)
      ? formatSyncAge(observedAt, nowTick)
      : null;

  const quotaAriaParts: string[] = [];
  if (q5hPct !== null) quotaAriaParts.push(`5h ${Math.round(q5hPct)}%`);
  if (q7dPct !== null) quotaAriaParts.push(`周 ${Math.round(q7dPct)}%`);

  const catAriaLabel =
    snapshot.status.state === 'error'
      ? `Gemini 小猫 · 采集异常 ${snapshot.status.code}`
      : turnTotal > 0
        ? `Gemini 小猫 · ${isTurnEstimated ? '本轮约' : '本轮'} ${formatTokens(turnTotal)} tokens，点击展开，按住可拖动`
        : quotaAriaParts.length > 0
          ? `Gemini 小猫 · 官方限额 ${quotaAriaParts.join(' · ')}，点击展开，按住可拖动`
          : 'Gemini 小猫 · 等待采集，点击展开，按住可拖动';

  const anchorStyle: React.CSSProperties =
    dockPos.mode === 'floating'
      ? { left: dockPos.x, top: dockPos.y }
      : { transform: `translateX(${dockPos.offsetX}px)` };

  return (
    <div ref={rootRef} className="gtl-root" data-theme={theme}>
      {/* Optical Refraction Filter for Chrome 126+ Liquid Glass */}
      <svg className="gtl-svg-defs" aria-hidden="true">
        <defs>
          <filter
            id="gtl-liquid-refract"
            x="0%"
            y="0%"
            width="100%"
            height="100%"
            colorInterpolationFilters="sRGB"
          >
            <feImage
              href={LIQUID_LENS_MAP_URI}
              x="0"
              y="0"
              width="100%"
              height="100%"
              preserveAspectRatio="none"
              result="lensMap"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="lensMap"
              scale="16"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>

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
        data-floating={dockPos.mode === 'floating'}
        style={anchorStyle}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        {/* True Apple Liquid Glass Card */}
        <div
          className="gtl-popover-shell"
          data-open={isOpen && !isDragging}
          data-placement={openBelow ? 'below' : 'above'}
          data-align={alignLeft ? 'left' : 'right'}
          aria-hidden={!isOpen || isDragging}
        >
          <div
            ref={cardRef}
            className="gtl-card"
            role="dialog"
            aria-label="Gemini Token Lens"
            style={
              cardMaxHeight !== null
                ? ({ '--gtl-card-max-h': `${cardMaxHeight}px` } as React.CSSProperties)
                : undefined
            }
            onMouseMove={handleCardMouseMove}
          >
            {snapshot.status.state === 'error' ? (
              (() => {
                const guidance = getErrorGuidance(snapshot.status);
                return (
                  <div className="gtl-error-panel" role="alert">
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
              })()
            ) : (
              <>
                {/* Top Bar: Quota-Only Compact Header OR Full Scope Switcher */}
                <div className="gtl-top-bar">
                  {isQuotaOnlyMode ? (
                    <span className="gtl-quota-header">
                      <span className="gtl-dot" data-state="live" />
                      <span>官方限额实时同步</span>
                    </span>
                  ) : (
                    <div
                      className="gtl-scope-pill"
                      role="tablist"
                      aria-label="统计周期切换"
                    >
                      <span
                        className="gtl-scope-thumb"
                        aria-hidden="true"
                        style={{ transform: `translateX(${scopeIndex * 100}%)` }}
                      />
                      {(
                        [
                          ['turn', '本轮'],
                          ['day', '今日'],
                          ['month', '本月'],
                        ] as const
                      ).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          role="tab"
                          aria-selected={scope === key}
                          className="gtl-scope-btn"
                          data-active={scope === key}
                          onClick={() => {
                            setPinnedOpen(true);
                            setScope(key);
                          }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="gtl-top-actions">
                    {!isQuotaOnlyMode ? (
                      <button
                        type="button"
                        className="gtl-limit-btn"
                        data-severity={contextSeverity}
                        aria-expanded={planOpen}
                        onClick={() => {
                          setPinnedOpen(true);
                          setPrefsOpen(false);
                          setPlanOpen((v) => !v);
                        }}
                      >
                        {effectiveLimit
                          ? `${formatTokens(effectiveLimit)} ▾`
                          : '上限 ▾'}
                      </button>
                    ) : null}

                    {supportsRefresh ? (
                      <button
                        type="button"
                        className="gtl-refresh-btn"
                        data-state={refreshState}
                        disabled={refreshState !== 'idle'}
                        aria-label="刷新官方额度"
                        title={
                          refreshState === 'loading'
                            ? '正在刷新官方额度...'
                            : refreshState === 'done'
                              ? '官方额度已同步'
                              : refreshState === 'cooldown'
                                ? '刚刷新过，请稍候再试'
                                : '立即刷新官方额度'
                        }
                        onClick={handleRefreshQuota}
                      >
                        {refreshState === 'done' ? (
                          <svg
                            className="gtl-refresh-icon"
                            viewBox="0 0 16 16"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d="M3.5 8.5 6.5 11.5 12.5 4.8" />
                          </svg>
                        ) : (
                          <svg
                            className="gtl-refresh-icon"
                            viewBox="0 0 16 16"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.6"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d="M13.5 8a5.5 5.5 0 1 1-1.45-3.73" />
                            <path d="M13.5 2.8v2.7h-2.7" />
                          </svg>
                        )}
                      </button>
                    ) : null}

                    <button
                      type="button"
                      className="gtl-icon-btn"
                      aria-label="偏好设置与预警阈值"
                      aria-expanded={prefsOpen}
                      onClick={() => {
                        setPinnedOpen(true);
                        setPlanOpen(false);
                        setPrefsOpen((v) => !v);
                      }}
                      title="偏好设置 · 小猫漫步 · 预警阈值"
                    >
                      ⚙
                    </button>
                  </div>
                </div>

                {/* Top Popover Slot (outside scrollable body so ⚙ / 上限 ▾ always appear in view) */}
                {(!isQuotaOnlyMode && planOpen) || prefsOpen ? (
                  <div className="gtl-top-popover-slot">
                    {!isQuotaOnlyMode && planOpen ? (
                      <PlanPopover
                        currentLimit={effectiveLimit}
                        currentMonthlyUsd={snapshot.subscriptionMonthlyUsd}
                        onSelectPlan={handlePlanSelect}
                        onClose={() => setPlanOpen(false)}
                      />
                    ) : null}

                    {prefsOpen ? (
                      <div className="gtl-prefs-drawer" role="region" aria-label="微件偏好设置">
                        <div className="gtl-pref-row">
                          <span>小猫自主漫步玩耍</span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={prefs.autoRoam}
                            className="gtl-switch"
                            onClick={() =>
                              setPrefs((p) => ({ ...p, autoRoam: !p.autoRoam }))
                            }
                          />
                        </div>

                        <div className="gtl-slider-row">
                          <div className="gtl-slider-head">
                            <span>琥珀预警线</span>
                            <span className="gtl-rate-val">{prefs.warnPct}%</span>
                          </div>
                          <input
                            className="gtl-slider"
                            type="range"
                            min={50}
                            max={85}
                            step={5}
                            value={prefs.warnPct}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              setPrefs((p) => ({
                                ...p,
                                warnPct: v,
                                dangerPct: Math.max(p.dangerPct, v + 5),
                              }));
                            }}
                          />
                        </div>

                        <div className="gtl-slider-row">
                          <div className="gtl-slider-head">
                            <span>警示红线</span>
                            <span className="gtl-rate-val">{prefs.dangerPct}%</span>
                          </div>
                          <input
                            className="gtl-slider"
                            type="range"
                            min={65}
                            max={95}
                            step={5}
                            value={prefs.dangerPct}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              setPrefs((p) => ({
                                ...p,
                                dangerPct: v,
                                warnPct: Math.min(p.warnPct, v - 5),
                              }));
                            }}
                          />
                        </div>

                        {dockPos.mode === 'floating' ? (
                          <button
                            type="button"
                            className="gtl-reset-pos-btn"
                            onClick={() => setDockPos(DEFAULT_POS)}
                          >
                            让小猫跳回聊天栏
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {/* Scrollable Body (keeps top bar pinned and prevents viewport clipping) */}
                <div className="gtl-card-body">
                  {/* Threshold Alert Banner */}
                  {alertMessage ? (
                    <div
                      className="gtl-alert-strip"
                      data-severity={overallSeverity}
                      role="status"
                    >
                      <span>{alertMessage}</span>
                    </div>
                  ) : null}

                {/* Centered Optical Hero (hidden in Quota-Only Mode) */}
                {!isQuotaOnlyMode ? (
                  <div className="gtl-hero" data-severity={contextSeverity}>
                    <div className="gtl-hero-eyebrow">
                      <span
                        className="gtl-dot"
                        data-state={snapshot.status.state}
                      />
                      <span>
                        {scope === 'turn'
                          ? (lastTurn?.model ?? 'Gemini')
                          : scope === 'day'
                            ? '近 24 小时累计'
                            : '本月累计等效费用'}
                      </span>
                    </div>

                    {scope === 'turn' ? (
                      <>
                        <div className="gtl-hero-tokens-row">
                          <span className="gtl-hero-tokens">
                            {turnTotal > 0
                              ? `${estPrefix(isTurnEstimated)}${formatTokens(animatedTurnTokens)}`
                              : '0'}
                          </span>
                          <span className="gtl-hero-unit">tokens</span>
                        </div>
                        <div className="gtl-hero-usd">
                          <span>
                            {estPrefix(isTurnEstimated)}
                            {formatUsd(animatedTurnUsd)}
                          </span>
                          <span className="gtl-dot-sep">·</span>
                          <span>
                            本月 {estPrefix(isMonthEstimated)}
                            {formatUsd(animatedMonthUsd)}
                          </span>
                        </div>
                      </>
                    ) : scope === 'day' ? (
                      <>
                        <div className="gtl-hero-tokens-row">
                          <span className="gtl-hero-tokens">
                            {todayTokens > 0
                              ? `${estPrefix(is7dEstimated)}${formatTokens(animatedTodayTokens)}`
                              : '0'}
                          </span>
                          <span className="gtl-hero-unit">tokens</span>
                        </div>
                        <div className="gtl-hero-usd">
                          <span>
                            {estPrefix(is7dEstimated)}
                            {formatUsd(animatedTodayUsd)}
                          </span>
                          <span className="gtl-dot-sep">·</span>
                          <span>
                            近7日 {estPrefix(is7dEstimated)}
                            {formatTokens(animated7dTokens)}
                          </span>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="gtl-hero-tokens-row">
                          <span className="gtl-hero-tokens">
                            {estPrefix(isMonthEstimated)}
                            {formatUsd(animatedMonthUsd)}
                          </span>
                        </div>
                        <div className="gtl-hero-usd">
                          <span>
                            近7日 {estPrefix(is7dEstimated)}
                            {formatTokens(animated7dTokens)} tok
                          </span>
                          <span className="gtl-dot-sep">·</span>
                          <span>
                            {estPrefix(is7dEstimated)}
                            {formatUsd(snapshot.rolling7d.totalCostUsd)}
                          </span>
                        </div>
                      </>
                    )}

                    {isHeroEstimated ? (
                      <span
                        className="gtl-est-badge"
                        title="基于可见对话文本估算，不含隐藏系统提示与未展开思考"
                      >
                        ~ 可见文本估算
                      </span>
                    ) : null}

                    {/* Ultra-thin Optical Spectrum Line */}
                    <div className="gtl-spectrum-wrap">
                      <div
                        className="gtl-spectrum-bar"
                        data-hovering={hoveredSeg !== null}
                        onMouseLeave={() => setHoveredSeg(null)}
                      >
                        {segments.map((seg) =>
                          seg.tokens > 0 ? (
                            <div
                              key={seg.key}
                              className={`gtl-spectrum-seg ${seg.className}`}
                              data-active={hoveredSeg === seg.key}
                              style={{ width: `${Math.max(seg.widthPct, 2)}%` }}
                              onMouseEnter={() => setHoveredSeg(seg.key)}
                            />
                          ) : null,
                        )}
                      </div>
                      {activeSeg ? (
                        <div className="gtl-spectrum-hover">
                          <span className={`gtl-swatch ${activeSeg.className}`} />
                          <span>{activeSeg.label}</span>
                          <span>
                            {estPrefix(isTurnEstimated)}
                            {formatExactTokens(activeSeg.tokens)}
                          </span>
                          <span>({formatPercent(activeSeg.share)})</span>
                        </div>
                      ) : null}
                    </div>
                  </div>
                ) : null}

                {/* Side-by-Side Clear Glass Arc Gauges */}
                <div className="gtl-arcs-grid" data-hero={isQuotaOnlyMode}>
                  <ArcGauge
                    title="5小时限额"
                    windowHours={5}
                    quota={snapshot.quota?.window5h}
                    rolling={snapshot.rolling5h}
                    warnThreshold={prefs.warnPct}
                    dangerThreshold={prefs.dangerPct}
                  />
                  <ArcGauge
                    title="周限额"
                    windowHours={168}
                    quota={snapshot.quota?.weekly}
                    rolling={snapshot.rolling7d}
                    warnThreshold={prefs.warnPct}
                    dangerThreshold={prefs.dangerPct}
                  />
                </div>

                {/* Official Last-Turn Measured Delta (ΔGXU) & Sync Age */}
                {hasQuotaDelta || syncAgeText ? (
                  <div className="gtl-quota-meta-row">
                    {hasQuotaDelta ? (
                      <span className="gtl-quota-delta">
                        上轮实测消耗
                        {weeklyDelta !== null ? (
                          <>
                            {' · '}周{' '}
                            <strong>{formatQuotaDeltaPct(weeklyDelta)}</strong>
                          </>
                        ) : null}
                        {window5hDelta !== null ? (
                          <>
                            {' · '}5h{' '}
                            <strong>{formatQuotaDeltaPct(window5hDelta)}</strong>
                          </>
                        ) : null}
                      </span>
                    ) : null}
                    {syncAgeText ? (
                      <span className="gtl-sync-age">{syncAgeText}</span>
                    ) : null}
                  </div>
                ) : null}

                {isQuotaOnlyMode ? (
                  <div className="gtl-quota-footnote">
                    当前网页端未下发单轮 Token 明细，已自动切换为官方限额模式
                  </div>
                ) : (
                  <>
                    {/* One-Click Spring Detailed Drawer */}
                    <div className="gtl-detail-collapse" data-open={detailOpen}>
                      <div className="gtl-detail-inner">
                        <div className="gtl-detail-block">
                          {lastTurn ? (
                            <div className="gtl-tri-grid" data-severity={contextSeverity}>
                              {segments.map((seg) => (
                                <div key={seg.key} className="gtl-tri-cell">
                                  <span className="gtl-tri-head">
                                    <span
                                      className={`gtl-swatch ${seg.className}`}
                                    />
                                    <span>{seg.label}</span>
                                  </span>
                                  <span className="gtl-tri-val">
                                    {estPrefix(isTurnEstimated)}
                                    {formatTokens(seg.tokens)}
                                  </span>
                                  <span className="gtl-tri-pct">
                                    {formatPercent(seg.share)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          ) : null}

                          <div className="gtl-diag-grid">
                            <div className="gtl-diag-cell">
                              <span className="gtl-diag-label">按本轮估算余量</span>
                              <span className="gtl-diag-val">
                                {estRemainingTurns !== null
                                  ? estRemainingTurns === 0
                                    ? '已近上限'
                                    : `约 ${estRemainingTurns} 轮`
                                  : '—'}
                              </span>
                              <span className="gtl-diag-sub">
                                {effectiveLimit
                                  ? `剩余 ${estPrefix(isTurnEstimated)}${formatTokens(remainingTokens)}`
                                  : '未设置上限'}
                              </span>
                            </div>
                            <div className="gtl-diag-cell">
                              <span className="gtl-diag-label">Thinking 占比</span>
                              <span className="gtl-diag-val">
                                {thinkingShare !== null
                                  ? formatPercent(thinkingShare)
                                  : '—'}
                              </span>
                              <span className="gtl-diag-sub">{thinkingDiag}</span>
                            </div>
                          </div>

                          <div className="gtl-rate-strip">
                            <span className="gtl-rate-label">5h 平均速率</span>
                            <span className="gtl-rate-val">
                              {estPrefix(is5hEstimated)}
                              {formatTokens(rate5hTokensPerHr)}/h ·{' '}
                              {estPrefix(is5hEstimated)}
                              {formatUsd(rate5hUsdPerHr)}/h
                            </span>
                          </div>

                          <BurnChart
                            rolling5h={snapshot.rolling5h}
                            rolling7d={snapshot.rolling7d}
                          />

                          {isTurnEstimated || is5hEstimated || is7dEstimated ? (
                            <div className="gtl-est-note">
                              带 ~ 数值基于可见对话文本估算，不含隐藏系统提示与未展开思考
                            </div>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="gtl-footer-btn"
                      aria-expanded={detailOpen}
                      onClick={() => {
                        setPinnedOpen(true);
                        setDetailOpen((v) => !v);
                      }}
                    >
                      <span>{detailOpen ? '收起详细' : '详细速率与诊断'}</span>
                      <span aria-hidden="true">{detailOpen ? '▴' : '▾'}</span>
                    </button>
                  </>
                )}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Cat-Only Trigger: Living, Walking, Draggable Purple Gemini Pixel Cat */}
        <button
          type="button"
          className="gtl-cat-trigger"
          data-open={isOpen}
          data-dragging={isDragging}
          aria-expanded={isOpen}
          aria-label={catAriaLabel}
          title="点击展开面板 · 按住拎起小猫拖拽"
          onPointerDown={handleCatPointerDown}
          onClick={handleCatClick}
        >
          <GeminiCat
            status={catVisualStatus}
            severity={overallSeverity}
            action={catAction}
            facing={catFacing}
            frame={catFrame}
          />
        </button>
      </div>
    </div>
  );
}
