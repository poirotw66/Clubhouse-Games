import React from 'react';
import { personalityForSeat } from '../game/cpu';
import { isSeriesMode } from '../game/match';
import { opponentById } from '../game/opponents';
import type { MatchState } from '../game/types';
import { HUMAN } from '../game/types';

const SEAT_NAMES = ['你', '對家甲', '對家乙', '對家丙'];

interface Props {
  match: MatchState;
  progress: string;
}

export function MatchScoreboard({ match, progress }: Props): React.ReactElement | null {
  if (!isSeriesMode(match.config.mode)) return null;

  const target = match.config.mode === 'target' ? match.config.target : null;
  const maxAbs = Math.max(1, ...match.balances.map((n) => Math.abs(n)));
  const cols = match.balances.length;
  const ladderOpp = match.config.ladderOpponentId
    ? opponentById(match.config.ladderOpponentId)
    : null;
  const heading =
    match.config.mode === 'daily' ? '每日牌桌' : ladderOpp ? '對手挑戰' : '系列賽';

  return (
    <section
      className="pr-parlor-glass rounded-2xl px-3.5 py-2.5"
      aria-label="系列賽計分板"
    >
      <div className="mb-2 flex items-center justify-between text-[11px] text-amber-200/80">
        <span className="font-black tracking-wide">{heading}</span>
        <span className="font-mono tabular-nums text-amber-100/70">{progress}</span>
      </div>
      <div
        className="grid gap-1.5"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      >
        {match.balances.map((chips, seat) => {
          const person = personalityForSeat(seat);
          const name =
            ladderOpp && seat === 1 ? ladderOpp.name : SEAT_NAMES[seat];
          const leading =
            chips === Math.max(...match.balances) &&
            match.balances.some((c) => c !== chips || chips !== 0);
          const pct = Math.min(100, (Math.abs(chips) / maxAbs) * 100);
          const bar =
            chips >= 0
              ? 'bg-gradient-to-r from-emerald-500 to-amber-300'
              : 'bg-gradient-to-r from-rose-700 to-rose-400';
          return (
            <div
              key={seat}
              className={`rounded-xl px-2 py-1.5 text-center border transition-colors ${
                seat === HUMAN
                  ? 'bg-emerald-950/55 border-amber-400/35 ring-1 ring-amber-300/25'
                  : 'bg-stone-950/45 border-amber-200/10'
              }`}
            >
              <div className="truncate text-[10px] font-bold text-amber-50">
                {name}
                {person && !(ladderOpp && seat === 1) ? (
                  <span className="block truncate font-normal text-amber-200/50">
                    {person.name}
                  </span>
                ) : ladderOpp && seat === 1 ? (
                  <span className="block truncate font-normal text-amber-200/50">
                    {ladderOpp.tagline}
                  </span>
                ) : null}
              </div>
              <div
                className={`mt-0.5 font-mono text-sm font-black tabular-nums ${
                  chips > 0
                    ? 'text-emerald-300'
                    : chips < 0
                      ? 'text-rose-300'
                      : 'text-amber-100/75'
                }`}
              >
                {chips > 0 ? '+' : ''}
                {chips}
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-stone-900/90">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${bar}`}
                  style={{ width: `${leading || chips !== 0 ? pct : 0}%` }}
                />
              </div>
              {target !== null && (
                <div className="mt-0.5 text-[9px] font-mono tabular-nums text-amber-100/45">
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
