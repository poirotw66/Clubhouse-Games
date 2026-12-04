import type { ReactElement } from 'react';
import type { Piece } from '../utils/reversiLogic';

export interface StoneTrayProps {
  side: Piece;
  label: string;
  subLabel?: string;
  count: number;
  isActive: boolean;
  /** Compact horizontal tray for mobile/tablet vs sculpted tabletop dish for desktop. */
  variant?: 'tabletop' | 'compact';
}

export function StoneTray({
  side,
  label,
  subLabel,
  count,
  isActive,
  variant = 'tabletop',
}: StoneTrayProps): ReactElement {
  const isBlack = side === 'black';
  const swatchClass = isBlack ? 'rv-mini-disc-black' : 'rv-mini-disc-white';

  if (variant === 'compact') {
    return (
      <div
        className={`rv-stone-tray flex-1 flex items-center justify-between gap-2.5 px-3 py-2 rounded-2xl ${
          isActive ? 'rv-stone-tray--active' : ''
        }`}
        data-active-turn={isActive ? 'true' : 'false'}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="rv-stone-well w-8 h-8 rounded-full flex items-center justify-center shrink-0">
            <span className={`w-5 h-5 rounded-full ${swatchClass}`} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#f4ead8] truncate leading-tight">{label}</p>
            <p className="text-[10px] text-[#c7b08e] leading-tight mt-0.5">
              {isActive ? '輪到落子' : subLabel ?? (isBlack ? '先手黑子' : '後手白子')}
            </p>
          </div>
        </div>
        <span className="rv-mono text-xl font-semibold text-[#fbf3e4] tabular-nums pr-0.5">
          {count}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`rv-stone-tray w-[152px] xl:w-[164px] rounded-[22px] p-4 flex flex-col items-center text-center gap-3 ${
        isActive ? 'rv-stone-tray--active -translate-y-0.5' : 'opacity-90'
      }`}
      data-active-turn={isActive ? 'true' : 'false'}
    >
      {/* Active turn brass lamp indicator */}
      <div className="flex items-center gap-1.5 min-h-[18px]">
        <span
          className={`w-2 h-2 rounded-full transition-all duration-300 ${
            isActive
              ? 'bg-[#e8c37c] shadow-[0_0_10px_rgba(232,195,124,0.9)]'
              : 'bg-[#6b5239]/55'
          }`}
          aria-hidden="true"
        />
        <span
          className={`text-[11px] font-medium tracking-wider ${
            isActive ? 'text-[#f3d69d]' : 'text-[#9d8568]'
          }`}
        >
          {isActive ? '輪到落子' : subLabel ?? (isBlack ? '黑棋席位' : '白棋席位')}
        </span>
      </div>

      {/* Recessed carved wooden stone dish */}
      <div className="rv-stone-well w-[74px] h-[74px] rounded-full flex items-center justify-center relative">
        <span
          className={`w-[50px] h-[50px] rounded-full ${swatchClass} relative`}
          aria-hidden="true"
        />
      </div>

      {/* Player name & stone count */}
      <div className="space-y-0.5">
        <p className="text-xs font-medium text-[#d4bfa0]">{label}</p>
        <p className="rv-mono text-3xl font-semibold text-[#fbf3e4] tabular-nums leading-none tracking-tight">
          {count}
        </p>
        <p className="text-[10px] text-[#9b8366]">枚棋子</p>
      </div>
    </div>
  );
}
