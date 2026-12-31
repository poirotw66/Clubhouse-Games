import type { ReactElement } from 'react';

const HOWTO_KEY = 'clubhouse-big-two-howto-seen';

export function hasSeenFirstRunGuide(): boolean {
  try {
    return localStorage.getItem(HOWTO_KEY) === '1';
  } catch {
    return false;
  }
}

export function markFirstRunGuideSeen(): void {
  try {
    localStorage.setItem(HOWTO_KEY, '1');
  } catch {
    /* ignore quota / private mode */
  }
}

interface Props {
  onClose: () => void;
}

/** Soft first-session overlay: enough to open, not a full rules dump. */
export function FirstRunGuide({ onClose }: Props): ReactElement {
  const dismiss = () => {
    markFirstRunGuideSeen();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#020a08]/84 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="big-two-first-run-title"
      onClick={dismiss}
    >
      <div
        className="bt-glass-panel relative w-full max-w-sm rounded-3xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-8 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-amber-300/75 to-transparent"
        />
        <p className="text-center text-xs font-bold tracking-[0.28em] text-amber-200/85">
          VIP 首局引導
        </p>
        <h2 id="big-two-first-run-title" className="mt-1 text-center text-2xl font-black text-amber-50">
          三步上手
        </h2>
        <p className="mt-2 text-center text-sm text-emerald-100/65">先記住這三件事，細節在開局畫面</p>

        <ul className="mt-5 space-y-2.5 text-sm text-emerald-50">
          <li className="rounded-xl border border-amber-200/18 bg-emerald-950/65 px-3.5 py-2.5">
            <p className="font-bold text-amber-200">♣3 開局</p>
            <p className="mt-0.5 text-xs text-emerald-100/70">持梅花 3 的人先出，且第一手必須含 ♣3。</p>
          </li>
          <li className="rounded-xl border border-amber-200/18 bg-emerald-950/65 px-3.5 py-2.5">
            <p className="font-bold text-amber-200">張數要一樣</p>
            <p className="mt-0.5 text-xs text-emerald-100/70">只出 1／2／5 張；壓牌時張數必須跟檯面相同。</p>
          </li>
          <li className="rounded-xl border border-amber-200/18 bg-emerald-950/65 px-3.5 py-2.5">
            <p className="font-bold text-amber-200">系列賽＋提示</p>
            <p className="mt-0.5 text-xs text-emerald-100/70">牌分會累積整場；提示會說明為什麼這樣出。</p>
          </li>
        </ul>

        <button
          type="button"
          onClick={dismiss}
          className="bt-brass-btn mt-6 w-full rounded-xl py-3 font-black tracking-wide min-h-[48px] touch-manipulation"
        >
          知道了
        </button>
      </div>
    </div>
  );
}
