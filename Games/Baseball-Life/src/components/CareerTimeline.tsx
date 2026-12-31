import React from 'react';
import type { GameState } from '../game/types';

interface CareerTimelineProps {
  state: GameState;
}

interface MilestoneEra {
  id: string;
  label: string;
  sub: string;
  minAge: number;
  maxAge: number;
}

const ERAS: MilestoneEra[] = [
  { id: 'hs', label: '高中養成', sub: '16-18歲', minAge: 16, maxAge: 18 },
  { id: 'draft', label: '選秀啟程', sub: '18-22歲', minAge: 18, maxAge: 22 },
  { id: 'prime', label: '巔峰全盛', sub: '23-30歲', minAge: 23, maxAge: 30 },
  { id: 'veteran', label: '老將傳奇', sub: '31歲+', minAge: 31, maxAge: 99 },
];

/**
 * Career timeline progress bar showing the player's life stage.
 */
export function CareerTimeline({ state }: CareerTimelineProps): React.ReactElement {
  const age = state.age;

  return (
    <div className="bl-glass-bug w-full rounded-2xl px-3.5 py-3">
      <div className="flex items-center justify-between text-[11px]">
        {ERAS.map((era, index) => {
          const isActive = age >= era.minAge && (index === ERAS.length - 1 || age <= era.maxAge);
          const isPassed = age > era.maxAge;

          return (
            <div key={era.id} className="flex flex-1 flex-col items-center text-center">
              <div className="flex w-full items-center">
                <div
                  className={`h-1 flex-1 rounded-full transition-colors ${
                    index === 0
                      ? 'invisible'
                      : isPassed
                        ? 'bg-emerald-400/80'
                        : isActive
                          ? 'bg-gradient-to-r from-emerald-400/80 to-amber-400'
                          : 'bg-slate-800/90'
                  }`}
                />
                <div
                  className={`bl-num flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-black transition-all ${
                    isActive
                      ? 'bg-gradient-to-br from-amber-300 to-amber-500 text-slate-950 ring-4 ring-amber-400/25 shadow-[0_0_12px_rgba(251,191,36,0.5)]'
                      : isPassed
                        ? 'bg-emerald-500 text-slate-950 shadow-[0_0_8px_rgba(16,185,129,0.4)]'
                        : 'border border-slate-700 bg-[#060c18] text-slate-500'
                  }`}
                >
                  {isPassed ? '✓' : index + 1}
                </div>
                <div
                  className={`h-1 flex-1 rounded-full transition-colors ${
                    index === ERAS.length - 1
                      ? 'invisible'
                      : isPassed
                        ? 'bg-emerald-400/80'
                        : 'bg-slate-800/90'
                  }`}
                />
              </div>
              <span
                className={`mt-1.5 font-extrabold tracking-wide ${
                  isActive ? 'text-amber-300' : isPassed ? 'text-emerald-200/90' : 'text-slate-500'
                }`}
              >
                {era.label}
              </span>
              <span className="bl-num text-[10px] text-slate-400/80">{era.sub}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
