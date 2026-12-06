import { useEffect, useRef, useState } from 'react';

/**
 * Smoothly interpolates numeric values using an ease-out exponential curve
 * so USD badges and meters roll cleanly without jarring jumps.
 */
export function useAnimatedNumber(target: number, durationMs = 460): number {
  const safeTarget = Number.isFinite(target) ? target : 0;
  const [display, setDisplay] = useState(safeTarget);
  const currentRef = useRef(safeTarget);

  useEffect(() => {
    const startVal = currentRef.current;
    const delta = safeTarget - startVal;

    if (Math.abs(delta) < 1e-6) {
      currentRef.current = safeTarget;
      setDisplay(safeTarget);
      return;
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion || typeof requestAnimationFrame !== 'function') {
      currentRef.current = safeTarget;
      setDisplay(safeTarget);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      // Expo ease-out for crisp instrument settling
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      const next = startVal + delta * eased;
      currentRef.current = next;
      setDisplay(next);

      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        currentRef.current = safeTarget;
        setDisplay(safeTarget);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [safeTarget, durationMs]);

  return display;
}
