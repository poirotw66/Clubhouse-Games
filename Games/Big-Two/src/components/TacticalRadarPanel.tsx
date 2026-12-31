import React from 'react';
import { publicAssetUrl } from '../artBackground';
import { SUIT_SYMBOL } from '../game/cards';
import type { TacticalRadar } from '../game/tactics';

interface Props {
  radar: TacticalRadar;
  seatLabel: (seat: number) => string;
  className?: string;
}

export function TacticalRadarPanel({
  radar,
  seatLabel,
  className = '',
}: Props): React.ReactElement {
  const {
    deuces,
    spadesTwoStatus,
    unseenDeuceCount,
    lowestCardStatus,
    monsterThreat,
    isNextSeatCritical,
    criticalSeats,
    humanTurns,
    strategyLabel,
  } = radar;

  return (
    <aside
      aria-label="戰情情報雷達"
      className={`bt-glass-panel rounded-2xl p-3.5 flex flex-col gap-3 text-xs ${className}`}
    >
      <header className="flex items-center justify-between border-b border-amber-300/20 pb-2">
        <div className="flex items-center gap-1.5 font-black text-amber-200">
          <span className="text-sm">✦</span>
          <span className="tracking-wide">戰情情資雷達</span>
        </div>
        <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/18 text-emerald-200 font-semibold border border-emerald-300/30">
          {strategyLabel}
        </span>
      </header>

      {/* Spades 2 Supreme King Tracker */}
      <section className="rounded-xl border border-amber-300/38 bg-gradient-to-r from-amber-400/16 via-emerald-950/60 to-amber-500/8 p-2.5">
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1.5 font-bold text-amber-200">
            <img
              src={publicAssetUrl('suits/spades.jpg')}
              alt="黑桃"
              className="w-4 h-4 rounded object-cover shadow-sm ring-1 ring-amber-300/50"
            />
            <span>黑桃 2 至尊動態</span>
          </div>
          {spadesTwoStatus.status === 'inHand' && (
            <span className="text-[10px] font-black text-amber-200 bg-amber-400/22 px-2 py-0.5 rounded-full border border-amber-300/45">
              👑 我方掌控
            </span>
          )}
          {spadesTwoStatus.status === 'played' && (
            <span className="text-[10px] text-emerald-100/60 bg-emerald-950/80 px-2 py-0.5 rounded-full border border-emerald-200/15">
              ⚪ {seatLabel(spadesTwoStatus.playedBy ?? 0)} 已出
            </span>
          )}
          {spadesTwoStatus.status === 'unseen' && (
            <span className="text-[10px] font-bold text-rose-200 bg-rose-500/25 px-2 py-0.5 rounded-full border border-rose-400/45 animate-pulse">
              ⚠️ 潛伏未出
            </span>
          )}
        </div>
        <p className="mt-1.5 text-[11px] text-emerald-100/70 leading-tight">
          {spadesTwoStatus.status === 'inHand'
            ? '握有全副牌最大王牌，擁有絕對奪回領出權。'
            : spadesTwoStatus.status === 'played'
              ? '至尊牌已打出，紅心 2 與方塊 2 晉升為當前最高威懾。'
              : '王牌仍在對手手中，隨時可能發動截斷攔截。'}
        </p>
      </section>

      {/* 4 Deuces Grid */}
      <section className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between text-[11px] text-amber-100/80 font-semibold">
          <span>四張老二分佈</span>
          <span className="tabular-nums text-amber-200/85">未現身 {unseenDeuceCount} 張</span>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {deuces.map((d) => {
            const isSpades = d.suit === 'spades';
            return (
              <div
                key={d.id}
                className={`rounded-lg border p-1.5 flex flex-col items-center justify-center text-center transition-all ${
                  d.status === 'inHand'
                    ? 'border-emerald-300/55 bg-emerald-500/18 text-emerald-100'
                    : d.status === 'played'
                      ? 'border-emerald-900/80 bg-emerald-950/50 text-emerald-100/35 opacity-60'
                      : isSpades
                        ? 'border-amber-300/50 bg-amber-400/14 text-amber-200'
                        : 'border-amber-200/20 bg-emerald-950/65 text-amber-100/85'
                }`}
              >
                <img
                  src={publicAssetUrl(`suits/${d.suit}.jpg`)}
                  alt={SUIT_SYMBOL[d.suit]}
                  className="w-4 h-4 rounded object-cover shadow-sm mb-0.5"
                />
                <span className="text-[10px] font-bold tabular-nums mt-0.5">2</span>
                <span className="text-[9px] mt-0.5">
                  {d.status === 'inHand'
                    ? '你'
                    : d.status === 'played'
                      ? '已出'
                      : '未現'}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Opening ♣3 & Turn Estimate */}
      <section className="grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-amber-200/16 bg-emerald-950/65 p-2">
          <div className="text-[10px] text-amber-200/65 font-semibold">♣3 開局首牌</div>
          <div className="mt-1 text-xs font-bold text-amber-50">
            {lowestCardStatus.status === 'inHand'
              ? '你手持（首出）'
              : lowestCardStatus.status === 'played'
                ? `${seatLabel(lowestCardStatus.playedBy ?? 0)} 已出`
                : '對手持有'}
          </div>
        </div>

        <div className="rounded-xl border border-amber-200/16 bg-emerald-950/65 p-2">
          <div className="text-[10px] text-amber-200/65 font-semibold">清空輪數預估</div>
          <div className="mt-1 text-xs font-bold tabular-nums text-emerald-300">
            約 {humanTurns} 輪出完
          </div>
        </div>
      </section>

      {/* Monster Risk (Quads & Straight Flush) */}
      <section
        className={`rounded-xl border p-2.5 transition-colors ${
          monsterThreat.threatLevel === 'high'
            ? 'border-rose-400/55 bg-rose-500/14 text-rose-200'
            : monsterThreat.threatLevel === 'medium'
              ? 'border-amber-400/45 bg-amber-500/12 text-amber-200'
              : 'border-amber-200/14 bg-emerald-950/55 text-emerald-100/65'
        }`}
      >
        <div className="flex items-center justify-between font-bold">
          <div className="flex items-center gap-1">
            <span>🛡️</span>
            <span>怪物牌型警戒</span>
          </div>
          <span className="text-[10px] font-black uppercase tracking-wider">
            {monsterThreat.threatLevel === 'high'
              ? '高危潛伏'
              : monsterThreat.threatLevel === 'medium'
                ? '中度注意'
                : '安全'}
          </span>
        </div>
        <p className="mt-1 text-[11px] leading-relaxed opacity-90">
          {monsterThreat.summary}
        </p>
      </section>

      {/* Taiwanese Red Alert Line: 頂大保送防禦警戒線 */}
      {isNextSeatCritical && (
        <section className="rounded-xl border-2 border-rose-400/80 bg-gradient-to-r from-rose-950/85 to-rose-900/65 p-2.5 shadow-lg shadow-rose-950/50 animate-pulse">
          <div className="flex items-center gap-1.5 font-black text-rose-200 text-xs">
            <span className="text-sm">🚨</span>
            <span>頂大保送防禦警戒線！</span>
          </div>
          <p className="mt-1 text-[11px] text-rose-100 font-medium leading-relaxed">
            下家僅剩 <strong className="text-amber-200 font-black tabular-nums">1 張牌</strong>
            ！依台灣大老二桌規，任何人領出單張或頂牌時，<strong>必須打出手中最大單張</strong>
            ，嚴禁餵牌保送！
          </p>
        </section>
      )}

      {criticalSeats.length > 0 && !isNextSeatCritical && (
        <section className="rounded-xl border border-amber-400/55 bg-amber-950/45 p-2.5 text-amber-200">
          <div className="flex items-center gap-1 font-bold text-xs">
            <span>⚠️</span>
            <span>對手臨門一腳警戒</span>
          </div>
          <p className="mt-0.5 text-[11px] text-amber-100/80 leading-relaxed">
            已有對手手牌剩 1 張，進入賽末點攻防，切勿輕易送出小單張！
          </p>
        </section>
      )}
    </aside>
  );
}
