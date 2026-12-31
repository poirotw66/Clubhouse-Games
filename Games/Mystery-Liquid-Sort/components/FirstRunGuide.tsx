import type { ReactElement } from 'react';
import { HOWTO_STORAGE_KEY } from '../constants';

export const HOWTO_KEY = HOWTO_STORAGE_KEY;

export function hasSeenFirstRunGuide(): boolean {
  try {
    return localStorage.getItem(HOWTO_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markFirstRunGuideSeen(): void {
  try {
    localStorage.setItem(HOWTO_STORAGE_KEY, '1');
  } catch {
    /* ignore quota / private mode */
  }
}

interface Props {
  onClose: () => void;
  /** Optional: jump into the orange mix tutorial stage. */
  onStartMixTutorial?: () => void;
}

/** Soft first-session overlay — select → pour → deliver, plus mix teaser. */
export function FirstRunGuide({ onClose, onStartMixTutorial }: Props): ReactElement {
  const dismiss = () => {
    markFirstRunGuideSeen();
    onClose();
  };

  const startTutorial = () => {
    markFirstRunGuideSeen();
    onClose();
    onStartMixTutorial?.();
  };

  return (
    <div
      className="fixed inset-0 z-[105] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mls-first-run-title"
      onClick={dismiss}
    >
      <div
        className="mls-glass-panel w-full max-w-sm rounded-3xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-center text-xs font-black tracking-[0.28em] text-amber-300">鍊金入門引導</p>
        <h2 id="mls-first-run-title" className="mt-1 text-center text-2xl font-black text-white">
          三步精通秘儀
        </h2>
        <p className="mt-1.5 text-center text-xs text-slate-300/75">
          傾倒純化、封存交單；善用不可逆混色鍊金
        </p>

        <ul className="mt-5 space-y-2.5 text-sm text-white/90">
          <li className="rounded-2xl border border-cyan-400/20 bg-black/35 px-3.5 py-2.5">
            <p className="font-black text-cyan-300">1. 選管 → 傾倒</p>
            <p className="mt-0.5 text-xs text-slate-300/75">點來源管，再點發光目標管；同色液體可連續匯合。</p>
          </li>
          <li className="rounded-2xl border border-amber-300/25 bg-black/35 px-3.5 py-2.5">
            <p className="font-black text-amber-300">2. 滿瓶金蠟封存</p>
            <p className="mt-0.5 text-xs text-slate-300/75">試管裝滿單色即自動封蠟並交付委託藥單；全數交付過關。</p>
          </li>
          <li className="rounded-2xl border border-purple-400/25 bg-black/35 px-3.5 py-2.5">
            <p className="font-black text-purple-300">3. 奧術墨水混色</p>
            <p className="mt-0.5 text-xs text-slate-300/75">
              紅+黃→橙、藍+黃→綠、紅+藍→紫。混色不可逆，先對照配方再開倒。
            </p>
          </li>
        </ul>

        <div className="mt-6 space-y-2.5">
          {onStartMixTutorial && (
            <button
              type="button"
              onClick={startTutorial}
              className="w-full rounded-xl bg-gradient-to-r from-amber-400 via-orange-400 to-rose-500 py-3 font-black text-slate-950 shadow-[0_0_18px_rgba(245,158,11,0.35)] transition active:scale-[0.98] min-h-[46px] touch-manipulation"
            >
              試試混色教學關
            </button>
          )}
          <button
            type="button"
            onClick={dismiss}
            className="w-full rounded-xl bg-gradient-to-r from-cyan-400 to-sky-400 py-3 font-black text-slate-950 transition hover:brightness-105 active:scale-[0.98] min-h-[46px] touch-manipulation"
          >
            進入工坊
          </button>
        </div>
      </div>
    </div>
  );
}
