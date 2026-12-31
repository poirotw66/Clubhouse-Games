import React from 'react';
import { publicAssetUrl } from '../artBackground';
import { avatarForSeat } from '../game/opponents';
import type { TacticalRadar } from '../game/tactics';
import type { MatchState } from '../game/types';

interface Props {
  radar: TacticalRadar;
  match: MatchState | null;
  seatLabel: (seat: number) => string;
  className?: string;
}

export function OpponentDossierPanel({
  radar,
  match,
  seatLabel,
  className = '',
}: Props): React.ReactElement {
  const { opponents, masterTip } = radar;

  return (
    <aside
      aria-label="對手情報與大師錦囊"
      className={`bt-glass-panel rounded-2xl p-3.5 flex flex-col gap-3 text-xs ${className}`}
    >
      <header className="flex items-center justify-between border-b border-amber-300/20 pb-2">
        <div className="flex items-center gap-1.5 font-black text-amber-200">
          <span className="text-sm">🗂️</span>
          <span className="tracking-wide">對手檔案與錦囊</span>
        </div>
        <span className="text-[10px] text-emerald-200/70 font-semibold">
          動態記牌推論
        </span>
      </header>

      {/* Big-Two Master Advisory Wisdom */}
      <section className="rounded-xl border border-emerald-300/30 bg-gradient-to-r from-emerald-500/14 via-emerald-950/60 to-amber-400/8 p-2.5">
        <div className="flex items-center gap-1.5 font-bold text-amber-200">
          <span className="text-sm">💡</span>
          <span>大老二大師錦囊</span>
        </div>
        <p className="mt-1 text-[11px] text-emerald-50/90 leading-relaxed font-medium">
          {masterTip}
        </p>
      </section>

      {/* Opponent Dossiers */}
      <section className="flex flex-col gap-2">
        <div className="text-[11px] text-amber-100/75 font-semibold">
          對手出牌習慣與過牌推論
        </div>
        <div className="flex flex-col gap-2">
          {opponents.map((op) => {
            const isCritical = op.count === 1;
            const isHighThreat = op.count > 1 && op.count <= 3;
            return (
              <div
                key={op.seat}
                className={`rounded-xl border p-2.5 flex flex-col gap-1.5 transition-colors ${
                  isCritical
                    ? 'border-rose-400/60 bg-rose-950/35'
                    : isHighThreat
                      ? 'border-amber-300/45 bg-amber-400/10'
                      : 'border-amber-200/15 bg-emerald-950/55'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className="bt-gilded-ring w-9 h-9 shrink-0"
                      data-state={isCritical ? 'critical' : undefined}
                    >
                      <div className="w-full h-full rounded-full overflow-hidden bg-emerald-950">
                        <img
                          src={publicAssetUrl(avatarForSeat(op.seat, match?.config.ladderOpponentId))}
                          alt={seatLabel(op.seat)}
                          className="w-full h-full object-cover object-top"
                        />
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-amber-50 truncate">
                          {seatLabel(op.seat)}
                        </span>
                        {op.isNextSeat && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-amber-400/20 text-amber-200 font-semibold border border-amber-300/30">
                            下家
                          </span>
                        )}
                      </div>
                      <span className="inline-block mt-0.5 text-[10px] px-1.5 py-0.2 rounded bg-emerald-500/16 text-emerald-200 border border-emerald-400/20">
                        {op.personalityName}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`tabular-nums font-black px-2 py-0.5 rounded-full border text-[11px] shrink-0 ${
                      isCritical
                        ? 'border-rose-400 bg-rose-500/30 text-rose-100 animate-pulse'
                        : isHighThreat
                          ? 'border-amber-300/55 bg-amber-400/20 text-amber-200'
                          : 'border-amber-200/20 bg-emerald-950/80 text-emerald-100/85'
                    }`}
                  >
                    剩 {op.count} 張
                  </span>
                </div>

                {/* Pass Inferences */}
                <div className="text-[10px] text-emerald-100/75 flex flex-wrap gap-1 items-center">
                  <span className="text-emerald-200/55">過牌紀錄：</span>
                  {op.passInferences.length === 0 ? (
                    <span className="text-emerald-200/40 italic">無</span>
                  ) : (
                    op.passInferences.map((inf, idx) => (
                      <span
                        key={idx}
                        className="px-1.5 py-0.5 rounded bg-emerald-950/85 border border-amber-200/18 text-amber-100/90"
                      >
                        {inf}
                      </span>
                    ))
                  )}
                  {op.deucesPlayed > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-400/18 border border-amber-300/35 text-amber-200 tabular-nums">
                      已出 {op.deucesPlayed} 張 2
                    </span>
                  )}
                </div>

                {op.personalityBlurb && (
                  <p className="text-[10px] text-emerald-100/55 leading-tight">
                    {op.personalityBlurb}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Series Momentum */}
      {match && match.history.length > 0 && (
        <section className="rounded-xl border border-amber-200/18 bg-emerald-950/60 p-2.5 flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-amber-100/80">
            <span>系列賽籌碼動能</span>
            <span className="tabular-nums text-amber-200">
              第 {match.handIndex + 1} 局進行中
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1 text-center">
            {match.balances.map((balance, seat) => (
              <div
                key={seat}
                className={`rounded-lg p-1 border text-[10px] ${
                  seat === 0
                    ? 'border-amber-300/45 bg-amber-400/14 font-bold text-amber-100'
                    : 'border-amber-200/12 bg-emerald-950/55 text-emerald-100/65'
                }`}
              >
                <div>{seatLabel(seat)}</div>
                <div
                  className={`font-black tabular-nums mt-0.5 ${
                    balance > 0
                      ? 'text-emerald-300'
                      : balance < 0
                        ? 'text-rose-300'
                        : 'text-emerald-100/70'
                  }`}
                >
                  {balance >= 0 ? `+${balance}` : balance}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </aside>
  );
}
