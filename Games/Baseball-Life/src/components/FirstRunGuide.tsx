import { useEffect, useRef } from 'react';
import type { ReactElement } from 'react';

const HOWTO_KEY = 'clubhouse:baseball-life:howto-seen';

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

/** Soft first-session overlay: enough to create a player and pick a training. */
export function FirstRunGuide({ onClose }: Props): ReactElement {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const button = panel.current?.querySelector<HTMLButtonElement>('button');
    button?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        markFirstRunGuideSeen();
        close.current();
      }
      // The guide has one action; keep keyboard focus inside its modal.
      if (event.key === 'Tab') { event.preventDefault(); button?.focus(); }
    };
    window.addEventListener('keydown', handleKey);
    return () => { window.removeEventListener('keydown', handleKey); previous?.focus(); };
  }, []);
  const dismiss = () => {
    markFirstRunGuideSeen();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040812]/82 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="baseball-life-first-run-title"
      onClick={dismiss}
    >
      <div
        ref={panel}
        className="bl-card bl-card-gold w-full max-w-sm p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-center text-[10px] font-black tracking-[0.28em] text-amber-400">FIRST INNING GUIDE · 首局引導</p>
        <h2 id="baseball-life-first-run-title" className="mt-1.5 text-center text-2xl font-black text-amber-50">
          三步上手
        </h2>
        <p className="mt-1.5 text-center text-xs text-slate-300">先記住這三件事，就能走進棒球部開打</p>

        <ul className="mt-5 space-y-2.5 text-sm text-amber-50">
          <li className="rounded-xl border border-amber-400/25 bg-[#060c18]/75 px-3.5 py-3">
            <p className="font-extrabold text-amber-300">01 · 種子決定命運</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              世界種子碼決定天賦與骰運；相同種子＋相同選擇＝相同人生。接著選位置與出身即可開打。
            </p>
          </li>
          <li className="rounded-xl border border-amber-400/25 bg-[#060c18]/75 px-3.5 py-3">
            <p className="font-extrabold text-amber-300">02 · 主課＋副課</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              高中每回合先選主課、再排副課或恢復。疲勞與動機會影響骰子——硬練有風險，休息不是廢招。
            </p>
          </li>
          <li className="rounded-xl border border-amber-400/25 bg-[#060c18]/75 px-3.5 py-3">
            <p className="font-extrabold text-amber-300">03 · 圖鑑、遺產與職業成長</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              特殊能力寫進圖鑑；引退可把師承／血脈傳給下一局。職業春訓仍有成長空間。天命可強行完美訓練骰。
            </p>
          </li>
        </ul>

        <button
          type="button"
          onClick={dismiss}
          className="bl-career-cta mt-6 w-full min-h-[48px] text-sm touch-manipulation"
        >
          知道了，踏上球場 →
        </button>
      </div>
    </div>
  );
}
