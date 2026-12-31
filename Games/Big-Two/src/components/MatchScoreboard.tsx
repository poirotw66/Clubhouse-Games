import React from 'react';
import { personalityForSeat } from '../game/cpu';
import { isSeriesMode } from '../game/match';
import type { MatchState } from '../game/types';
import { HUMAN } from '../game/types';

const SEAT_NAMES = ['你', '下家', '對家', '上家'];

interface Props {
  match: MatchState;
  progress: string;
}

export function MatchScoreboard({ match, progress }: Props): React.ReactElement | null {
  // Single-hand sessions skip the series strip so the table stays the focus.
  if (!isSeriesMode(match.config.mode)) return null;

  const target =
    match.config.mode === 'target' ? match.config.target : null;
  const maxAbs = Math.max(1, ...match.balances.map((n) => Math.abs(n)));
  const heading =
    match.config.mode === 'daily' ? '每日牌桌' : 'VIP 系列賽';

  return (
    <section
      className="bt-glass-panel rounded-2xl px-3.5 py-2.5"
      aria-label="系列賽計分板"
    >
      <div className="mb-2 flex items-center justify-between text-[11px] text-amber-200/80">
        <span className="font-bold tracking-wider">{heading}</span>
        <span className="tabular-nums text-emerald-100/75">{progress}</span>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {match.balances.map((chips, seat) => {
          const person = personalityForSeat(seat);
          const leading =
            chips === Math.max(...match.balances) &&
            match.balances.some((c) => c !== chips || chips !== 0);
          const pct = Math.min(100, (Math.abs(chips) / maxAbs) * 100);
          const bar =
            chips >= 0
              ? 'bg-gradient-to-r from-emerald-400 to-amber-300'
              : 'bg-gradient-to-r from-rose-500 to-rose-300';
          return (
            <div
              key={seat}
              className={`rounded-xl px-1.5 py-1.5 text-center border transition-colors ${
                seat === HUMAN
                  ? 'border-amber-300/45 bg-amber-400/12 shadow-[inset_0_1px_0_rgba(248,228,174,0.18)]'
                  : 'border-amber-200/12 bg-emerald-950/60'
              }`}
            >
              <div className="truncate text-[10px] font-bold text-amber-50">
                {SEAT_NAMES[seat]}
                {person ? (
                  <span className="block truncate font-normal text-emerald-100/50">
                    {person.name}
                  </span>
                ) : null}
              </div>
              <div
                className={`mt-0.5 font-mono text-sm font-black tabular-nums ${
                  chips > 0
                    ? 'text-emerald-300'
                    : chips < 0
                      ? 'text-rose-300'
                      : 'text-emerald-100/70'
                }`}
              >
                {chips > 0 ? '+' : ''}
                {chips}
              </div>
              <div className="mt-1 h-1 overflow-hidden rounded-full bg-emerald-950/90">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${bar}`}
                  style={{ width: `${leading || chips !== 0 ? pct : 0}%` }}
                />
              </div>
              {target !== null && (
                <div className="mt-0.5 text-[9px] tabular-nums text-emerald-200/45">
                  /{target}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
