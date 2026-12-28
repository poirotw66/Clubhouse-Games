import { useCallback, useState, type ReactElement } from 'react';

interface TouchControlsProps {
  visible: boolean;
  onLeft: () => void;
  onRight: () => void;
  onJump: () => void;
  onDash: () => void;
  dashReady: boolean;
  overclock?: number;
  empReady?: boolean;
  overdriveReady?: boolean;
  overdriveActive?: boolean;
  onOverclock?: () => void;
}

type Side = 'left' | 'right' | 'jump' | 'dash' | 'overclock' | null;

export function TouchControls({
  visible,
  onLeft,
  onRight,
  onJump,
  onDash,
  dashReady,
  overclock = 0,
  empReady = false,
  overdriveReady = false,
  overdriveActive = false,
  onOverclock,
}: TouchControlsProps): ReactElement | null {
  const [pressed, setPressed] = useState<Side>(null);

  const press = useCallback((side: Side, action: () => void) => {
    setPressed(side);
    action();
  }, []);

  const release = useCallback(() => setPressed(null), []);

  if (!visible) return null;

  const showOverclockBtn = Boolean(onOverclock && (empReady || overdriveReady || overdriveActive));
  const overclockStateClass = overdriveActive
    ? 'is-overdrive-active'
    : overdriveReady
      ? 'is-overdrive-ready'
      : 'is-emp-ready';

  return (
    <div className="touch-bar md:hidden" aria-label="觸控操作">
      {showOverclockBtn && onOverclock && (
        <button
          type="button"
          className={`touch-overclock-btn ${overclockStateClass} ${pressed === 'overclock' ? 'is-pressed' : ''}`}
          aria-label={
            overdriveActive
              ? '超頻狂熱作用中'
              : overdriveReady
                ? '釋放超頻狂熱'
                : '釋放 EMP 脈衝'
          }
          disabled={overdriveActive}
          onPointerDown={(e) => {
            e.preventDefault();
            if (overdriveActive) return;
            (e.currentTarget as HTMLButtonElement).setPointerCapture?.(e.pointerId);
            press('overclock', onOverclock);
          }}
          onPointerUp={release}
          onPointerCancel={release}
          onPointerLeave={release}
        >
          {overdriveActive
            ? '⚡ 超頻中'
            : overdriveReady
              ? '⚡ 超頻'
              : `⚡ EMP ${Math.floor(overclock)}%`}
        </button>
      )}
      <button
        type="button"
        className={`touch-btn ${pressed === 'left' ? 'is-pressed' : ''}`}
        aria-label="左切道"
        onPointerDown={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLButtonElement).setPointerCapture?.(e.pointerId);
          press('left', onLeft);
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onPointerLeave={release}
      >
        ←
      </button>
      <div className="touch-mid">
        <button
          type="button"
          className={`touch-btn touch-btn-sm ${pressed === 'jump' ? 'is-pressed' : ''}`}
          aria-label="跳躍"
          onPointerDown={(e) => {
            e.preventDefault();
            (e.currentTarget as HTMLButtonElement).setPointerCapture?.(e.pointerId);
            press('jump', onJump);
          }}
          onPointerUp={release}
          onPointerCancel={release}
          onPointerLeave={release}
        >
          跳
        </button>
        <button
          type="button"
          className={`touch-btn touch-btn-sm ${pressed === 'dash' ? 'is-pressed' : ''} ${dashReady ? '' : 'is-cooling'}`}
          aria-label="衝刺"
          disabled={!dashReady}
          onPointerDown={(e) => {
            e.preventDefault();
            if (!dashReady) return;
            (e.currentTarget as HTMLButtonElement).setPointerCapture?.(e.pointerId);
            press('dash', onDash);
          }}
          onPointerUp={release}
          onPointerCancel={release}
          onPointerLeave={release}
        >
          衝
        </button>
      </div>
      <button
        type="button"
        className={`touch-btn ${pressed === 'right' ? 'is-pressed' : ''}`}
        aria-label="右切道"
        onPointerDown={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLButtonElement).setPointerCapture?.(e.pointerId);
          press('right', onRight);
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onPointerLeave={release}
      >
        →
      </button>
    </div>
  );
}
