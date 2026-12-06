import type { ContextSeverity } from '../format';

export type CatAction =
  | 'stand'
  | 'walk'
  | 'sit'
  | 'stretch'
  | 'jump'
  | 'sleep'
  | 'drag';

interface GeminiCatProps {
  status: 'live' | 'idle' | 'error';
  severity: ContextSeverity;
  action: CatAction;
  facing: 'left' | 'right';
  frame: number; // 0 or 1 toggled by animation ticker
}

/**
 * 1:1 pixel-art recreation of the iconic purple Gemini pixel cat with full
 * multi-action pixel frames: stand, walk (2-frame trot), sit, stretch, jump,
 * sleep (with pixel z), drag (dangling/kicking legs), and error (!).
 */
export function GeminiCat({
  status,
  severity,
  action,
  facing,
  frame,
}: GeminiCatProps) {
  const effectiveAction: CatAction =
    action === 'drag'
      ? 'drag'
      : status === 'idle' && action !== 'jump'
        ? 'sleep'
        : action;

  const isWalking = effectiveAction === 'walk';
  const isSleeping = effectiveAction === 'sleep';
  const isSitting = effectiveAction === 'sit';
  const isStretching = effectiveAction === 'stretch';
  const isJumping = effectiveAction === 'jump';
  const isDragging = effectiveAction === 'drag';

  // Crisp pixel leg offsets per action & frame
  const legAOffsetY =
    isWalking || isDragging ? (frame === 0 ? 0 : -1) : isJumping ? -1 : 0;
  const legBOffsetY =
    isWalking || isDragging ? (frame === 0 ? -1 : 0) : isJumping ? -1 : 0;

  // Body vertical pixel shift for walk bob / sleep flatten / stretch dip
  const bodyShiftY = isSleeping
    ? 1
    : isWalking && frame === 1
      ? -0.5
      : 0;

  return (
    <span
      className="gtl-cat-wrap"
      data-status={status}
      data-severity={severity}
      data-action={effectiveAction}
      data-facing={facing}
      aria-hidden="true"
    >
      <svg
        className="gtl-cat-svg"
        viewBox="0 0 16 13"
        width="48"
        height="39"
        shapeRendering="crispEdges"
        xmlns="http://www.w3.org/2000/svg"
      >
        <g transform={`translate(1, ${1 + bodyShiftY})`}>
          {/* Stepped Pixel Ears */}
          <rect x="0" y={isStretching ? 1 : 0} width="1" height="1" fill="#a798f6" />
          <rect x="11" y={isStretching ? 1 : 0} width="1" height="1" fill="#a798f6" />
          <rect x="0" y={isStretching ? 2 : 1} width="2" height="1" fill="#9f8ff2" />
          <rect x="10" y={isStretching ? 2 : 1} width="2" height="1" fill="#9f8ff2" />

          {/* Blocky Rectangular Pixel Body */}
          {isSleeping ? (
            <>
              <rect x="0" y="2" width="12" height="6" fill="#9f8ff2" />
              <rect x="0" y="2" width="12" height="1" fill="#a697f6" />
              <rect x="0" y="7" width="12" height="1" fill="#9685ea" />
            </>
          ) : isStretching ? (
            <>
              {/* Cute downward pixel stretch */}
              <rect x="0" y="3" width="13" height="6" fill="#9f8ff2" />
              <rect x="0" y="3" width="13" height="1" fill="#a697f6" />
              <rect x="0" y="8" width="13" height="1" fill="#9685ea" />
            </>
          ) : (
            <>
              <rect x="0" y="2" width="12" height="7" fill="#9f8ff2" />
              <rect x="0" y="2" width="12" height="1" fill="#a697f6" />
              <rect x="0" y="8" width="12" height="1" fill="#9685ea" />
            </>
          )}

          {/* Pixel Eyes per expression */}
          {status === 'error' ? (
            /* Wide startled pixel eyes */
            <g>
              <rect x="2" y="4" width="2" height="2" fill="#ffffff" />
              <rect x="8" y="4" width="2" height="2" fill="#ffffff" />
              <rect x="3" y="4" width="1" height="2" fill="#1c1917" />
              <rect x="9" y="4" width="1" height="2" fill="#1c1917" />
            </g>
          ) : isDragging ? (
            /* Surprised O O dangling eyes */
            <g fill="#1c1917">
              <rect x="2" y="4" width="2" height="2" />
              <rect x="8" y="4" width="2" height="2" />
              <rect x="2" y="4" width="1" height="1" fill="#ffffff" />
              <rect x="8" y="4" width="1" height="1" fill="#ffffff" />
            </g>
          ) : isSleeping ? (
            /* Peaceful closed pixel slits */
            <g fill="#1c1917">
              <rect x="2" y="5" width="2" height="1" />
              <rect x="8" y="5" width="2" height="1" />
            </g>
          ) : isJumping ? (
            /* Happy ^ ^ pixel eyes */
            <g fill="#1c1917">
              <rect x="2" y="4" width="1" height="1" />
              <rect x="3" y="5" width="1" height="1" />
              <rect x="9" y="4" width="1" height="1" />
              <rect x="8" y="5" width="1" height="1" />
            </g>
          ) : (
            /* Iconic 1x2 vertical dark pixel eyes (blinks when standing) */
            <g className="gtl-cat-eyes" fill="#1c1917">
              <rect x="2" y={isStretching ? 5 : 4} width="1" height="2" />
              <rect x="9" y={isStretching ? 5 : 4} width="1" height="2" />
            </g>
          )}

          {/* Right-side Pixel Tail (animated wag / curl) */}
          <g
            transform={`translate(${isStretching ? 1 : 0}, ${
              isSleeping ? 1 : frame === 1 && !isSitting ? -1 : 0
            })`}
          >
            <rect x="12" y="6" width="1" height="1" fill="#8878de" />
            <rect x="12" y="7" width="1" height="1" fill="#9f8ff2" />
            <rect
              x="13"
              y={isSitting ? 3 : 4}
              width="1"
              height={isSitting ? 4 : 3}
              fill="#a798f6"
            />
          </g>

          {/* 4 Pixel Legs (tucked when sleeping/sitting, kicking when dragging/walking) */}
          {isSleeping ? (
            <g fill="#9685ea">
              <rect x="1" y="8" width="2" height="1" />
              <rect x="9" y="8" width="2" height="1" />
            </g>
          ) : isSitting ? (
            <g fill="#9f8ff2">
              <rect x="1" y="9" width="2" height="2" />
              <rect x="9" y="9" width="2" height="2" />
            </g>
          ) : (
            <>
              <g transform={`translate(0, ${legAOffsetY})`} fill="#9f8ff2">
                <rect x="1" y="9" width="1" height="2" />
                <rect x="8" y="9" width="1" height="2" />
              </g>
              <g transform={`translate(0, ${legBOffsetY})`} fill="#a798f6">
                <rect x="3" y="9" width="1" height="2" />
                <rect x="10" y="9" width="1" height="2" />
              </g>
            </>
          )}
        </g>

        {/* Sleepy Pixel 'z' when sleeping */}
        {isSleeping && status !== 'error' ? (
          <g className="gtl-cat-zzz" fill="#d0c4ff">
            <rect x="13" y="0" width="2" height="1" />
            <rect x="14" y="1" width="1" height="1" />
            <rect x="13" y="2" width="2" height="1" />
          </g>
        ) : null}

        {/* Pixel Red '!' when error */}
        {status === 'error' ? (
          <g className="gtl-cat-alert" fill="#ff5a5f">
            <rect x="14" y="0" width="1" height="2" />
            <rect x="14" y="3" width="1" height="1" />
          </g>
        ) : null}
      </svg>
    </span>
  );
}
