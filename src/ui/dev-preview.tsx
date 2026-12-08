import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { CaptureStatus, RollingBurnWindow, WidgetSnapshot } from '../contracts/usage';
import { mountWidget, type PushWidgetStore } from './mount';

function buildBuckets(
  windowHours: 5 | 168,
  now: number,
  seedTokens: number[],
  estimated = false,
): RollingBurnWindow {
  const count = windowHours === 5 ? 5 : 7;
  const bucketMs = (windowHours === 5 ? 1 : 24) * 3_600_000;
  const alignedEnd = Math.ceil(now / bucketMs) * bucketMs;

  const buckets = Array.from({ length: count }, (_, idx) => {
    const startTimestamp = alignedEnd - (count - idx) * bucketMs;
    const endTimestamp = startTimestamp + bucketMs;
    const totalTokens = seedTokens[idx] ?? 0;
    const totalCostUsd = Number((totalTokens * 0.0000048).toFixed(4));
    return { startTimestamp, endTimestamp, totalTokens, totalCostUsd };
  });

  const totalTokens = buckets.reduce((acc, b) => acc + b.totalTokens, 0);
  const totalCostUsd = Number(
    buckets.reduce((acc, b) => acc + b.totalCostUsd, 0).toFixed(4),
  );

  return {
    windowHours,
    totalTokens,
    totalCostUsd,
    ...(estimated ? { estimated: true } : {}),
    buckets,
  };
}

function createInitialSnapshot(): WidgetSnapshot {
  const now = Date.now();
  const rolling5h = buildBuckets(5, now, [42_000, 118_500, 74_200, 196_000, 148_300]);
  const rolling7d = buildBuckets(168, now, [
    310_000,
    580_000,
    420_000,
    890_000,
    760_000,
    1_120_000,
    579_000,
  ]);

  return {
    platform: 'gemini',
    subscriptionMonthlyUsd: 20,
    status: { state: 'live' },
    conversation: {
      conversationId: 'conv-demo-01',
      contextLimit: 1_000_000,
      totalInputTokens: 184_200,
      totalThinkingTokens: 42_600,
      totalOutputTokens: 19_850,
      totalCostUsd: 1.48,
      lastTurn: {
        turnId: 'turn-06',
        timestamp: now,
        model: 'gemini-2.5-pro',
        inputTokens: 184_200,
        thinkingTokens: 42_600,
        outputTokens: 19_850,
        costUsd: 0.92,
      },
    },
    rolling5h,
    rolling7d,
    monthToDateCostUsd: 37.04,
    monthToDateTokens: 7_840_000,
    allTimeTokens: 24_620_000,
    allTimeCostUsd: 118.45,
    trackingSince: now - 42 * 24 * 3_600_000,
    quota: {
      window5h: {
        percentUsed: 38,
        resetAt: now + (2 * 60 + 24) * 60_000,
      },
      weekly: {
        percentUsed: 62,
        resetAt: now + (3 * 24 + 14) * 3_600_000,
      },
      observedAt: now - 120_000,
      lastTurnDelta: null,
    },
  };
}

function createEstimatedSnapshot(): WidgetSnapshot {
  const now = Date.now();
  const rolling5h = buildBuckets(5, now, [640, 1_820, 950, 2_410, 4_280], true);
  const rolling7d = buildBuckets(
    168,
    now,
    [12_400, 18_200, 9_600, 24_100, 15_800, 21_500, 10_100],
    true,
  );

  return {
    platform: 'gemini',
    subscriptionMonthlyUsd: 20,
    status: { state: 'live' },
    conversation: {
      conversationId: 'conv-gemini-web-est',
      contextLimit: 1_000_000,
      totalInputTokens: 3_420,
      totalThinkingTokens: 0,
      totalOutputTokens: 860,
      totalCostUsd: 0.0129,
      estimated: true,
      lastTurn: {
        turnId: 'turn-est-01',
        timestamp: now,
        model: 'gemini-2.5-pro',
        inputTokens: 3_420,
        thinkingTokens: 0,
        outputTokens: 860,
        costUsd: 0.0129,
        estimated: true,
      },
    },
    rolling5h,
    rolling7d,
    monthToDateCostUsd: 0.84,
    monthToDateTokens: 168_400,
    allTimeTokens: 542_800,
    allTimeCostUsd: 2.61,
    trackingSince: now - 14 * 24 * 3_600_000,
    quota: {
      window5h: {
        percentUsed: 39,
        resetAt: now + (2 * 60 + 18) * 60_000,
      },
      weekly: {
        percentUsed: 62.05,
        resetAt: now + (3 * 24 + 13) * 3_600_000,
      },
      observedAt: now - 15_000,
      lastTurnDelta: {
        weeklyDeltaPct: 0.0521,
        window5hDeltaPct: 1,
        observedAt: now - 15_000,
      },
    },
  };
}

function createPreviewStore(initial: WidgetSnapshot) {
  let current = initial;
  const listeners = new Set<(s: WidgetSnapshot) => void>();

  const emit = (next: WidgetSnapshot) => {
    current = next;
    for (const cb of listeners) cb(current);
  };

  const store: PushWidgetStore = {
    subscribe(cb) {
      listeners.add(cb);
      cb(current);
      return () => {
        listeners.delete(cb);
      };
    },
    setPlan(limit, monthlyUsd) {
      emit({
        ...current,
        subscriptionMonthlyUsd: monthlyUsd,
        conversation: current.conversation
          ? { ...current.conversation, contextLimit: limit }
          : null,
      });
    },
    async refreshQuota() {
      await new Promise((resolve) => window.setTimeout(resolve, 650));
      const now = Date.now();
      const baseQuota = current.quota ?? createInitialSnapshot().quota!;
      emit({
        ...current,
        quota: {
          ...baseQuota,
          window5h: baseQuota.window5h
            ? {
                ...baseQuota.window5h,
                percentUsed: Math.min(100, baseQuota.window5h.percentUsed + 1),
              }
            : undefined,
          weekly: baseQuota.weekly
            ? {
                ...baseQuota.weekly,
                percentUsed: Number(
                  Math.min(100, baseQuota.weekly.percentUsed + 0.0521).toFixed(4),
                ),
              }
            : undefined,
          observedAt: now,
          lastTurnDelta: {
            weeklyDeltaPct: 0.0521,
            window5hDeltaPct: 1,
            observedAt: now,
          },
        },
      });
    },
  };

  return {
    store,
    get: () => current,
    emit,
  };
}

function DevPreviewApp() {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [statusMode, setStatusMode] = useState<
    'live' | 'estimated' | 'quota_only' | 'idle' | 'ENDPOINT_CHANGED' | 'PARSE_FAILED'
  >('live');
  const [hasQuota, setHasQuota] = useState(true);
  const [autoStream, setAutoStream] = useState(false);

  const storeRef = useRef<ReturnType<typeof createPreviewStore> | null>(null);
  if (!storeRef.current) {
    storeRef.current = createPreviewStore(createInitialSnapshot());
  }

  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    document.body.style.margin = '0';
    document.body.style.overflowX = 'hidden';
  }, []);

  useEffect(() => {
    const hostEl = hostRef.current;
    if (!hostEl || !storeRef.current) return;
    const shadow = hostEl.shadowRoot ?? hostEl.attachShadow({ mode: 'open' });
    const unmount = mountWidget(shadow, storeRef.current.store);
    return () => {
      unmount();
    };
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.body.setAttribute('data-theme', theme);
  }, [theme]);

  const applyStatus = (
    mode:
      | 'live'
      | 'estimated'
      | 'quota_only'
      | 'idle'
      | 'ENDPOINT_CHANGED'
      | 'PARSE_FAILED',
  ) => {
    setStatusMode(mode);
    const ctrl = storeRef.current;
    if (!ctrl) return;
    const prev = ctrl.get();

    if (mode === 'estimated') {
      setHasQuota(true);
      ctrl.emit(createEstimatedSnapshot());
      return;
    }

    if (mode === 'quota_only') {
      const now = Date.now();
      setHasQuota(true);
      const baseQuota = prev.quota ?? createInitialSnapshot().quota!;
      ctrl.emit({
        ...prev,
        status: { state: 'idle' },
        conversation: null,
        rolling5h: buildBuckets(5, now, [0, 0, 0, 0, 0]),
        rolling7d: buildBuckets(168, now, [0, 0, 0, 0, 0, 0, 0]),
        monthToDateCostUsd: 0,
        monthToDateTokens: 0,
        allTimeTokens: 0,
        allTimeCostUsd: 0,
        trackingSince: null,
        quota: {
          ...baseQuota,
          observedAt: now - 180_000,
          lastTurnDelta: {
            weeklyDeltaPct: 0.0521,
            observedAt: now - 180_000,
          },
        },
      });
      return;
    }

    if (mode === 'live') {
      setHasQuota(true);
      ctrl.emit(createInitialSnapshot());
      return;
    }

    let nextStatus: CaptureStatus;
    if (mode === 'idle') {
      nextStatus = { state: 'idle' };
    } else if (mode === 'ENDPOINT_CHANGED') {
      nextStatus = {
        state: 'error',
        code: 'ENDPOINT_CHANGED',
        message: 'POST /_/BardChatUi/data/assistant.lamda.BardFrontendService/StreamGenerate returned 404',
      };
    } else {
      nextStatus = {
        state: 'error',
        code: 'PARSE_FAILED',
        message: 'Missing candidatesTokenCount in wrb.fr frame #4 (schema mismatch)',
      };
    }

    const seed = createInitialSnapshot();
    ctrl.emit({
      ...prev,
      status: nextStatus,
      conversation: mode === 'idle' ? null : prev.conversation ?? seed.conversation,
    });
  };

  const toggleQuota = () => {
    const ctrl = storeRef.current;
    if (!ctrl) return;
    const prev = ctrl.get();
    const nextHasQuota = !hasQuota;
    setHasQuota(nextHasQuota);
    ctrl.emit({
      ...prev,
      quota: nextHasQuota ? createInitialSnapshot().quota : null,
    });
  };

  const simulateTurn = (
    addInput = 48_000,
    addThinking = 18_500,
    addOutput = 9_200,
  ) => {
    const ctrl = storeRef.current;
    if (!ctrl) return;
    const prev = ctrl.get();
    const baseConv = prev.conversation ?? createInitialSnapshot().conversation!;
    const addedTokens = addInput + addThinking + addOutput;
    const addedCost = Number(
      (addInput * 0.00000125 + (addThinking + addOutput) * 0.00001).toFixed(4),
    );

    const nextInput = baseConv.lastTurn.inputTokens + addInput;
    const nextThinking = baseConv.lastTurn.thinkingTokens + addThinking;
    const nextOutput = baseConv.lastTurn.outputTokens + addOutput;

    const bumpLastBucket = (win: RollingBurnWindow): RollingBurnWindow => {
      if (win.buckets.length === 0) return win;
      const nextBuckets = win.buckets.map((b, idx) =>
        idx === win.buckets.length - 1
          ? {
              ...b,
              totalTokens: b.totalTokens + addedTokens,
              totalCostUsd: Number((b.totalCostUsd + addedCost).toFixed(4)),
            }
          : b,
      );
      return {
        ...win,
        totalTokens: win.totalTokens + addedTokens,
        totalCostUsd: Number((win.totalCostUsd + addedCost).toFixed(4)),
        buckets: nextBuckets,
      };
    };

    const nextQuota = prev.quota
      ? {
          window5h: prev.quota.window5h
            ? {
                ...prev.quota.window5h,
                percentUsed: Math.min(100, prev.quota.window5h.percentUsed + 7),
              }
            : undefined,
          weekly: prev.quota.weekly
            ? {
                ...prev.quota.weekly,
                percentUsed: Math.min(100, prev.quota.weekly.percentUsed + 2),
              }
            : undefined,
        }
      : null;

    setStatusMode('live');
    ctrl.emit({
      ...prev,
      status: { state: 'live' },
      monthToDateCostUsd: Number((prev.monthToDateCostUsd + addedCost).toFixed(4)),
      monthToDateTokens: (prev.monthToDateTokens ?? 0) + addedTokens,
      allTimeTokens: (prev.allTimeTokens ?? 0) + addedTokens,
      allTimeCostUsd: Number(((prev.allTimeCostUsd ?? 0) + addedCost).toFixed(4)),
      trackingSince: prev.trackingSince ?? Date.now(),
      rolling5h: bumpLastBucket(prev.rolling5h),
      rolling7d: bumpLastBucket(prev.rolling7d),
      quota: nextQuota,
      conversation: {
        ...baseConv,
        totalInputTokens: baseConv.totalInputTokens + addInput,
        totalThinkingTokens: baseConv.totalThinkingTokens + addThinking,
        totalOutputTokens: baseConv.totalOutputTokens + addOutput,
        totalCostUsd: Number((baseConv.totalCostUsd + addedCost).toFixed(4)),
        lastTurn: {
          ...baseConv.lastTurn,
          turnId: `turn-${Date.now()}`,
          timestamp: Date.now(),
          inputTokens: nextInput,
          thinkingTokens: nextThinking,
          outputTokens: nextOutput,
          costUsd: Number((baseConv.lastTurn.costUsd + addedCost).toFixed(4)),
        },
      },
    });
  };

  const setUtilizationTarget = (targetRatio: number) => {
    const ctrl = storeRef.current;
    if (!ctrl) return;
    const prev = ctrl.get();
    const baseConv = prev.conversation ?? createInitialSnapshot().conversation!;
    const limit = baseConv.contextLimit ?? 1_000_000;
    const targetTotal = Math.round(limit * targetRatio);
    const inputTokens = Math.round(targetTotal * 0.68);
    const thinkingTokens = Math.round(targetTotal * 0.22);
    const outputTokens = targetTotal - inputTokens - thinkingTokens;
    const pct = Math.round(targetRatio * 100);

    setStatusMode('live');
    ctrl.emit({
      ...prev,
      status: { state: 'live' },
      quota: prev.quota
        ? {
            window5h: prev.quota.window5h
              ? { ...prev.quota.window5h, percentUsed: pct }
              : undefined,
            weekly: prev.quota.weekly
              ? { ...prev.quota.weekly, percentUsed: Math.min(100, Math.round(pct * 0.85)) }
              : undefined,
          }
        : null,
      conversation: {
        ...baseConv,
        contextLimit: limit,
        lastTurn: {
          ...baseConv.lastTurn,
          timestamp: Date.now(),
          inputTokens,
          thinkingTokens,
          outputTokens,
        },
      },
    });
  };

  useEffect(() => {
    if (!autoStream) return;
    const id = window.setInterval(() => {
      simulateTurn(26_000, 11_400, 6_200);
    }, 1500);
    return () => window.clearInterval(id);
  }, [autoStream]);

  const isDark = theme === 'dark';

  return (
    <div
      style={{
        minHeight: '100vh',
        position: 'relative',
        background: isDark
          ? 'radial-gradient(50% 42% at 72% 62%, rgba(56, 130, 246, 0.28) 0%, rgba(15, 17, 22, 0) 68%), radial-gradient(45% 38% at 52% 48%, rgba(168, 85, 247, 0.18) 0%, rgba(15, 17, 22, 0) 68%), #111216'
          : 'radial-gradient(52% 44% at 72% 62%, rgba(59, 130, 246, 0.24) 0%, rgba(245, 248, 253, 0) 68%), radial-gradient(46% 38% at 48% 45%, rgba(168, 85, 247, 0.16) 0%, rgba(245, 248, 253, 0) 68%), #f3f6fc',
        color: isDark ? '#e8ecf2' : '#1b1f26',
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Google Sans", "Segoe UI", Roboto, sans-serif',
        display: 'flex',
        flexDirection: 'column',
        transition: 'background 260ms ease, color 240ms ease',
      }}
    >
      {/* Floating Liquid Glass Debug Bar */}
      <div
        style={{
          position: 'sticky',
          top: 12,
          zIndex: 20,
          display: 'flex',
          justifyContent: 'center',
          padding: '0 16px',
          pointerEvents: 'none',
        }}
      >
        <nav aria-label="预览调试控制栏" style={barStyle(isDark)}>
          <button
            type="button"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            style={chipStyle(isDark, false)}
          >
            {isDark ? '深色' : '浅色'}
          </button>
          <span style={sepStyle(isDark)} />
          {(
            [
              'live',
              'estimated',
              'quota_only',
              'idle',
              'ENDPOINT_CHANGED',
              'PARSE_FAILED',
            ] as const
          ).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => applyStatus(m)}
              style={chipStyle(isDark, statusMode === m)}
            >
              {m === 'live'
                ? 'Live'
                : m === 'estimated'
                  ? '估算态'
                  : m === 'quota_only'
                    ? '仅额度'
                    : m === 'idle'
                      ? 'Idle'
                      : m === 'ENDPOINT_CHANGED'
                        ? 'Err:协议'
                        : 'Err:解析'}
            </button>
          ))}
          <span style={sepStyle(isDark)} />
          <button type="button" onClick={() => simulateTurn()} style={chipStyle(isDark, false)}>
            +1 轮
          </button>
          <button
            type="button"
            onClick={() => setUtilizationTarget(0.78)}
            style={chipStyle(isDark, false)}
          >
            78%
          </button>
          <button
            type="button"
            onClick={() => setUtilizationTarget(0.94)}
            style={chipStyle(isDark, false)}
          >
            94%
          </button>
          <button
            type="button"
            onClick={toggleQuota}
            style={chipStyle(isDark, !hasQuota)}
          >
            {hasQuota ? '无限额' : '有额度'}
          </button>
          <button
            type="button"
            onClick={() => setAutoStream((v) => !v)}
            style={chipStyle(isDark, autoStream)}
          >
            {autoStream ? '暂停' : '自动'}
          </button>
          <button
            type="button"
            onClick={() => {
              setAutoStream(false);
              setStatusMode('live');
              setHasQuota(true);
              storeRef.current?.emit(createInitialSnapshot());
            }}
            style={chipStyle(isDark, false)}
          >
            重置
          </button>
        </nav>
      </div>

      {/* Rich Mock Gemini Conversation (extends behind the floating glass so true transparency & edge refraction are visible!) */}
      <main
        style={{
          flex: 1,
          width: '100%',
          maxWidth: 740,
          margin: '0 auto',
          padding: '28px 20px 24px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: 20,
          boxSizing: 'border-box',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div
            style={{
              alignSelf: 'flex-end',
              maxWidth: '72%',
              padding: '12px 18px',
              borderRadius: '20px 20px 6px 20px',
              background: isDark ? 'rgba(42, 46, 54, 0.82)' : 'rgba(255, 255, 255, 0.86)',
              fontSize: 14,
              lineHeight: 1.6,
            }}
          >
            帮我对比一下 Gemini 2.5 Pro 在 1M 上下文下的推理吞吐与 API 等效费用，并给一段计费示例代码。
          </div>

          <div
            style={{
              maxWidth: '94%',
              fontSize: 14.5,
              lineHeight: 1.75,
              color: isDark ? '#d8dce4' : '#2d323b',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            <p style={{ margin: 0 }}>
              在长上下文场景下，输入 Token 随对话轮次线性累积，而思考（Thinking）Token
              按输出费率计价，通常是单轮等效成本变化的主要来源。
            </p>

            {/* Colorful code & metric card behind the Liquid Glass popover to showcase genuine refraction */}
            <div
              style={{
                borderRadius: 16,
                padding: '14px 16px',
                background: isDark
                  ? 'linear-gradient(135deg, rgba(37, 99, 235, 0.22) 0%, rgba(124, 58, 237, 0.18) 50%, rgba(16, 185, 129, 0.16) 100%)'
                  : 'linear-gradient(135deg, rgba(59, 130, 246, 0.18) 0%, rgba(168, 85, 247, 0.16) 50%, rgba(16, 185, 129, 0.16) 100%)',
                border: `1px solid ${isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)'}`,
                fontFamily: '"SF Mono", "JetBrains Mono", ui-monospace, monospace',
                fontSize: 12,
                lineHeight: 1.7,
              }}
            >
              <div style={{ color: isDark ? '#93c5fd' : '#1d4ed8', fontWeight: 600 }}>
                // Gemini 2.5 Pro Standard Pricing Tiers
              </div>
              <div>
                <span style={{ color: isDark ? '#c4b5fd' : '#6d28d9' }}>const</span>{' '}
                promptTier = tokens &gt; 200_000 ?{' '}
                <span style={{ color: isDark ? '#6ee7b7' : '#047857' }}>2.50</span> :{' '}
                <span style={{ color: isDark ? '#6ee7b7' : '#047857' }}>1.25</span>;
              </div>
              <div>
                <span style={{ color: isDark ? '#c4b5fd' : '#6d28d9' }}>const</span>{' '}
                outputTier = tokens &gt; 200_000 ?{' '}
                <span style={{ color: isDark ? '#fcd34d' : '#b45309' }}>15.00</span> :{' '}
                <span style={{ color: isDark ? '#fcd34d' : '#b45309' }}>10.00</span>;
              </div>
              <div style={{ marginTop: 6, color: isDark ? '#9ca3af' : '#4b5563' }}>
                → 建议在超过 200K 上下文后开启新会话以保持最低输入单价。
              </div>
            </div>

            <p style={{ margin: 0, color: isDark ? '#9aa3b2' : '#4b5563', fontSize: 13.5 }}>
              你可以把鼠标在液态玻璃卡片表面移动，观察边缘曲面折射与随光标流动的镜面高光；点击顶部「浅色」可对比浅色陶瓷液态玻璃。
            </p>
          </div>
        </div>

        {/* Simulated Gemini Composer with Shadow DOM Widget */}
        <div style={{ width: '100%', paddingBottom: 14 }}>
          <div ref={hostRef} id="gemini-token-lens-preview-host" />

          <div
            style={{
              borderRadius: 28,
              background: isDark ? 'rgba(30, 32, 38, 0.82)' : 'rgba(255, 255, 255, 0.82)',
              backdropFilter: 'blur(16px)',
              boxShadow: isDark
                ? '0 0 0 0.5px rgba(255,255,255,0.1)'
                : '0 4px 16px rgba(15,23,42,0.06), 0 0 0 0.5px rgba(15,23,42,0.06)',
              padding: '16px 20px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            <span style={{ fontSize: 15, color: isDark ? '#8e95a3' : '#5f6368' }}>
              问问 Gemini...
            </span>
            <span
              style={{
                width: 32,
                height: 32,
                borderRadius: 999,
                background: isDark ? 'rgba(255,255,255,0.09)' : '#e6ecf5',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 13,
                color: isDark ? '#d1d5db' : '#444746',
              }}
            >
              ↑
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}

function barStyle(isDark: boolean): React.CSSProperties {
  return {
    pointerEvents: 'auto',
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    padding: '4px 7px',
    borderRadius: 999,
    background: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.45)',
    backdropFilter: 'blur(20px) saturate(200%)',
    WebkitBackdropFilter: 'blur(20px) saturate(200%)',
    boxShadow: isDark
      ? '0 8px 24px rgba(0,0,0,0.36), inset 0 1px 0 rgba(255,255,255,0.24)'
      : '0 8px 20px rgba(15,23,42,0.08), inset 0 1px 0 rgba(255,255,255,0.9)',
  };
}

function chipStyle(isDark: boolean, active: boolean): React.CSSProperties {
  return {
    appearance: 'none',
    border: 'none',
    background: active
      ? isDark
        ? 'rgba(255,255,255,0.18)'
        : 'rgba(255,255,255,0.85)'
      : 'transparent',
    color: active
      ? isDark
        ? '#ffffff'
        : '#11141a'
      : isDark
        ? 'rgba(240,245,255,0.72)'
        : '#4e5664',
    boxShadow: active && !isDark ? '0 1px 4px rgba(15,23,42,0.08)' : 'none',
    borderRadius: 999,
    padding: '4px 9px',
    fontSize: 11.5,
    fontWeight: active ? 600 : 500,
    cursor: 'pointer',
    transition: 'background-color 140ms ease, color 140ms ease',
  };
}

function sepStyle(isDark: boolean): React.CSSProperties {
  return {
    width: 1,
    height: 12,
    background: isDark ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.12)',
    margin: '0 2px',
  };
}

const rootEl = document.getElementById('preview-app');
if (rootEl) {
  createRoot(rootEl).render(<DevPreviewApp />);
}
