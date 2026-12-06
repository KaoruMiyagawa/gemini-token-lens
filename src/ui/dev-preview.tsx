import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { CaptureStatus, RollingBurnWindow, WidgetSnapshot } from '../contracts/usage';
import { mountWidget, type PushWidgetStore } from './mount';

function buildBuckets(
  windowHours: 5 | 168,
  now: number,
  seedTokens: number[],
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

  return { windowHours, totalTokens, totalCostUsd, buckets };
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
    quota: null,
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
    'live' | 'idle' | 'ENDPOINT_CHANGED' | 'PARSE_FAILED' | 'STORAGE_ERROR'
  >('live');
  const [autoStream, setAutoStream] = useState(false);
  const [leakTest, setLeakTest] = useState(false);

  const storeRef = useRef<ReturnType<typeof createPreviewStore> | null>(null);
  if (!storeRef.current) {
    storeRef.current = createPreviewStore(createInitialSnapshot());
  }

  const hostRef = useRef<HTMLDivElement | null>(null);

  // Mount real Shadow DOM widget once
  useEffect(() => {
    const hostEl = hostRef.current;
    if (!hostEl || !storeRef.current) return;
    const shadow = hostEl.shadowRoot ?? hostEl.attachShadow({ mode: 'open' });
    const unmount = mountWidget(shadow, storeRef.current.store);
    return () => {
      unmount();
    };
  }, []);

  // Sync host document theme so WidgetApp auto-detects it just like on gemini.google.com
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.body.setAttribute('data-theme', theme);
  }, [theme]);

  const applyStatus = (
    mode: 'live' | 'idle' | 'ENDPOINT_CHANGED' | 'PARSE_FAILED' | 'STORAGE_ERROR',
  ) => {
    setStatusMode(mode);
    const ctrl = storeRef.current;
    if (!ctrl) return;
    const prev = ctrl.get();

    let nextStatus: CaptureStatus;
    if (mode === 'live') {
      nextStatus = { state: 'live' };
    } else if (mode === 'idle') {
      nextStatus = { state: 'idle' };
    } else if (mode === 'ENDPOINT_CHANGED') {
      nextStatus = {
        state: 'error',
        code: 'ENDPOINT_CHANGED',
        message: 'POST /_/BardChatUi/data/assistant.lamda.BardFrontendService/StreamGenerate returned 404',
      };
    } else if (mode === 'PARSE_FAILED') {
      nextStatus = {
        state: 'error',
        code: 'PARSE_FAILED',
        message: 'Missing candidatesTokenCount in wrb.fr frame #4 (schema mismatch)',
      };
    } else {
      nextStatus = {
        state: 'error',
        code: 'STORAGE_ERROR',
        message: 'chrome.storage.local quota exceeded while appending turn usage',
      };
    }

    ctrl.emit({
      ...prev,
      status: nextStatus,
      conversation: mode === 'idle' ? null : prev.conversation ?? createInitialSnapshot().conversation,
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

    setStatusMode('live');
    ctrl.emit({
      ...prev,
      status: { state: 'live' },
      monthToDateCostUsd: Number((prev.monthToDateCostUsd + addedCost).toFixed(4)),
      rolling5h: bumpLastBucket(prev.rolling5h),
      rolling7d: bumpLastBucket(prev.rolling7d),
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
          costUsd: addedCost,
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

    setStatusMode('live');
    ctrl.emit({
      ...prev,
      status: { state: 'live' },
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
        background: isDark ? '#131314' : '#ffffff',
        color: isDark ? '#e3e3e3' : '#1f1f1f',
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "Google Sans", "Segoe UI", Roboto, sans-serif',
        display: 'flex',
        flexDirection: 'column',
        transition: 'background-color 240ms ease, color 240ms ease',
      }}
    >
      {leakTest ? (
        <style>{`
          button { border: 3px dashed magenta !important; font-family: "Comic Sans MS", cursive !important; }
          div { letter-spacing: 0.14em; }
        `}</style>
      ) : null}

      {/* Top Debug Control Dock */}
      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 20,
          padding: '12px 20px',
          borderBottom: `1px solid ${isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)'}`,
          background: isDark ? 'rgba(19,19,20,0.9)' : 'rgba(255,255,255,0.92)',
          backdropFilter: 'blur(12px)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <strong style={{ fontSize: 14, letterSpacing: '-0.01em' }}>
            Gemini Token Lens · Dev Preview
          </strong>
          <span
            style={{
              fontSize: 11,
              padding: '2px 8px',
              borderRadius: 999,
              background: isDark ? 'rgba(138,180,248,0.14)' : 'rgba(26,115,232,0.1)',
              color: isDark ? '#8ab4f8' : '#1a73e8',
              fontFamily: 'ui-monospace, SFMono-Regular, monospace',
            }}
          >
            Shadow DOM Isolated
          </span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          {/* Theme switch */}
          <button
            type="button"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            style={btnStyle(isDark, false)}
          >
            背景: {isDark ? 'Gemini Dark' : 'Gemini Light'}
          </button>

          {/* Status switches */}
          {(['live', 'idle', 'ENDPOINT_CHANGED', 'PARSE_FAILED', 'STORAGE_ERROR'] as const).map(
            (m) => (
              <button
                key={m}
                type="button"
                onClick={() => applyStatus(m)}
                style={btnStyle(isDark, statusMode === m)}
              >
                {m === 'live'
                  ? 'live'
                  : m === 'idle'
                    ? 'idle'
                    : `err:${m.split('_')[0]}`}
              </button>
            ),
          )}

          {/* Token animation triggers */}
          <button
            type="button"
            onClick={() => simulateTurn()}
            style={btnStyle(isDark, false)}
          >
            +1 轮增长
          </button>
          <button
            type="button"
            onClick={() => setUtilizationTarget(0.78)}
            style={btnStyle(isDark, false)}
          >
            78% 琥珀
          </button>
          <button
            type="button"
            onClick={() => setUtilizationTarget(0.94)}
            style={btnStyle(isDark, false)}
          >
            94% 红线
          </button>
          <button
            type="button"
            onClick={() => setAutoStream((v) => !v)}
            style={btnStyle(isDark, autoStream)}
          >
            {autoStream ? '停止自动增长' : '自动流式增长'}
          </button>
          <button
            type="button"
            onClick={() => {
              setAutoStream(false);
              setStatusMode('live');
              storeRef.current?.emit(createInitialSnapshot());
            }}
            style={btnStyle(isDark, false)}
          >
            重置
          </button>
          <button
            type="button"
            onClick={() => setLeakTest((v) => !v)}
            style={btnStyle(isDark, leakTest)}
            title="向宿主页面注入破坏性 CSS，验证 Shadow DOM 内微件完全不受影响"
          >
            {leakTest ? '关闭 CSS 污染' : 'CSS 泄露测试'}
          </button>
        </div>
      </header>

      {/* Mock Gemini Conversation Area */}
      <main
        style={{
          flex: 1,
          width: '100%',
          maxWidth: 780,
          margin: '0 auto',
          padding: '44px 20px 24px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: 32,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
          <div
            style={{
              alignSelf: 'flex-end',
              maxWidth: '72%',
              padding: '12px 18px',
              borderRadius: '20px 20px 6px 20px',
              background: isDark ? '#282a2c' : '#f0f4f9',
              fontSize: 14,
              lineHeight: 1.6,
            }}
          >
            帮我对比一下 Gemini 2.5 Pro 在 1M 上下文下的推理吞吐与 API 等效费用，给出精简结论。
          </div>

          <div
            style={{
              maxWidth: '88%',
              fontSize: 14.5,
              lineHeight: 1.75,
              color: isDark ? '#d8dce0' : '#333639',
            }}
          >
            <p style={{ margin: '0 0 10px' }}>
              好的。在长上下文场景下，输入 Token 随对话轮次线性累积，而思考（Thinking）Token
              按输出费率计价，往往是单轮成本波动的主要来源。
            </p>
            <p style={{ margin: 0, color: isDark ? '#9aa0a6' : '#5f6368', fontSize: 13 }}>
              提示：将鼠标悬停或点击下方输入框右上角的「灵动胶囊」即可触发表盘的弹簧展开效果，并测试分段悬停、套餐切换与 5h/7d 真实燃烧曲线。
            </p>
          </div>
        </div>

        {/* Simulated Gemini Composer Area with Shadow DOM Widget right above it */}
        <div style={{ width: '100%', paddingBottom: 16 }}>
          <div ref={hostRef} id="gemini-token-lens-preview-host" />

          <div
            style={{
              borderRadius: 28,
              border: `1px solid ${isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.12)'}`,
              background: isDark ? '#1e1f20' : '#f0f4f9',
              padding: '16px 20px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            <span style={{ fontSize: 15, color: isDark ? '#9aa0a6' : '#5f6368' }}>
              问问 Gemini...
            </span>
            <span
              style={{
                width: 32,
                height: 32,
                borderRadius: 999,
                background: isDark ? '#2f3133' : '#e1e7ef',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 13,
                color: isDark ? '#c4c7c5' : '#444746',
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

function btnStyle(isDark: boolean, active: boolean): React.CSSProperties {
  return {
    appearance: 'none',
    border: `1px solid ${
      active
        ? isDark
          ? '#8ab4f8'
          : '#1a73e8'
        : isDark
          ? 'rgba(255,255,255,0.14)'
          : 'rgba(15,23,42,0.14)'
    }`,
    background: active
      ? isDark
        ? 'rgba(138,180,248,0.18)'
        : 'rgba(26,115,232,0.12)'
      : isDark
        ? '#1e1f20'
        : '#f8fafd',
    color: active
      ? isDark
        ? '#8ab4f8'
        : '#1a73e8'
      : isDark
        ? '#e3e3e3'
        : '#1f1f1f',
    borderRadius: 8,
    padding: '5px 10px',
    fontSize: 12,
    fontWeight: 500,
    cursor: 'pointer',
  };
}

const rootEl = document.getElementById('preview-app');
if (rootEl) {
  createRoot(rootEl).render(<DevPreviewApp />);
}
