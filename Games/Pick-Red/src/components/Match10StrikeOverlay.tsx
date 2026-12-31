import React, { useEffect, useState } from 'react';
import { publicAssetUrl } from '../artBackground';
import { CardView } from './CardView';
import { cardLabel, isRed } from '../game/cards';
import { playMatch10Collision } from '../game/audio';
import { haptic, particles } from '@clubhouse/shared/juice';
import type { Card, Seat } from '../game/types';

export interface StrikeData {
  id: number;
  played: Card;
  target: Card;
  points: number;
  by: Seat;
  byName: string;
  isAce: boolean;
  isRedFive: boolean;
  isRedNine?: boolean;
  combo: number;
  isToolConversion: boolean;
  blackAces: boolean;
}

interface Props {
  strike: StrikeData;
  onComplete: () => void;
}

export function Match10StrikeOverlay({ strike, onComplete }: Props): React.ReactElement {
  const [phase, setPhase] = useState<'attracting' | 'colliding' | 'absorbing'>('attracting');

  const {
    played,
    target,
    points,
    byName,
    isAce,
    isRedFive,
    isRedNine = false,
    combo,
    isToolConversion,
    blackAces,
  } = strike;

  useEffect(() => {
    playMatch10Collision(points, isAce, combo);
    haptic(isAce ? 'win' : combo >= 2 ? 'combo' : 'impact');

    const tCollide = setTimeout(() => {
      setPhase('colliding');
      particles('burst', { strength: isAce ? 1.2 : 0.85 });
    }, 180);

    const tAbsorb = setTimeout(() => {
      setPhase('absorbing');
    }, 440);

    const tDone = setTimeout(() => {
      onComplete();
    }, 660);

    return () => {
      clearTimeout(tCollide);
      clearTimeout(tAbsorb);
      clearTimeout(tDone);
    };
  }, [points, isAce, combo, onComplete]);

  const hasRedHeartAce =
    (played.suit === 'hearts' && played.rank === 1) ||
    (target.suit === 'hearts' && target.rank === 1);
  const hasAnyRedAce =
    (isRed(played) && played.rank === 1) || (isRed(target) && target.rank === 1);

  let badgeTitle = '合十大吃';
  let badgeColor =
    'from-rose-700 via-amber-400 to-amber-500 text-stone-950 border-amber-200';
  let badgeImage = 'badges/badge-match-ten.jpg';

  if (hasRedHeartAce) {
    badgeTitle = '紅桃A 天王奪分';
    badgeColor =
      'from-rose-600 via-amber-300 to-rose-700 text-stone-950 border-amber-100';
    badgeImage = 'badges/badge-red-ace.jpg';
  } else if (isAce || hasAnyRedAce) {
    badgeTitle = '天王A 合十絕殺';
    badgeColor =
      'from-rose-600 via-amber-300 to-rose-700 text-stone-950 border-amber-100';
    badgeImage = 'badges/badge-red-ace.jpg';
  } else if (isRedFive) {
    badgeTitle = '五大喜・過紅五';
    badgeColor =
      'from-red-600 via-amber-400 to-amber-300 text-stone-950 border-amber-200';
    badgeImage = 'badges/badge-big-five.jpg';
  } else if (isRedNine || combo >= 2) {
    badgeTitle = combo >= 2 ? `黃金九・${combo}連撿` : '黃金九・金鑰合十';
    badgeColor =
      'from-amber-500 via-yellow-300 to-amber-600 text-stone-950 border-amber-100';
    badgeImage = 'badges/badge-golden-nine.jpg';
  } else if (isToolConversion) {
    badgeTitle = '以黑換紅・妙手';
    badgeColor =
      'from-emerald-400 via-amber-300 to-emerald-500 text-stone-950 border-amber-200';
    badgeImage = 'badges/badge-tool-conversion.jpg';
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md transition-opacity duration-200 select-none cursor-pointer"
      onClick={onComplete}
      role="dialog"
      aria-label="合十絕殺碰撞演出"
    >
      {/* Central Taiwanese Lacquer Collision Chamber */}
      <div className="pr-parlor-glass-crimson relative flex flex-col items-center justify-center p-6 rounded-3xl w-80 sm:w-96">
        {/* Dynamic Strike Title & Point Popup */}
        <div
          className={`flex flex-col items-center gap-1.5 transition-all duration-200 ${
            phase === 'colliding'
              ? 'scale-105 opacity-100 translate-y-0'
              : phase === 'absorbing'
                ? 'scale-95 opacity-45 -translate-y-3'
                : 'scale-90 opacity-0 translate-y-2'
          }`}
        >
          <div className="pr-badge-ring">
            <img
              src={publicAssetUrl(badgeImage)}
              alt={badgeTitle}
              className="w-14 h-14 rounded-full object-cover block"
            />
          </div>
          <span
            className={`px-4 py-1 rounded-full text-xs sm:text-sm font-black tracking-wider bg-gradient-to-r shadow-xl border ${badgeColor}`}
          >
            {badgeTitle}
          </span>
          <div className="flex items-baseline gap-1 mt-0.5">
            <span className="text-3xl sm:text-4xl font-black text-amber-200 font-mono tabular-nums tracking-tight drop-shadow-[0_2px_14px_rgba(251,191,36,0.7)]">
              +{points}
            </span>
            <span className="text-xs sm:text-sm font-bold text-rose-200">紅點</span>
          </div>
          <span className="text-[11px] text-amber-100/80 font-medium">
            {byName} · {cardLabel(played)} 碰 {cardLabel(target)}
          </span>
        </div>

        {/* Magnetic Clash Arena */}
        <div className="relative w-full h-36 flex items-center justify-center mt-2">
          {/* Shockwave Rings on Collision */}
          {phase !== 'attracting' && (
            <>
              <div className="absolute w-36 h-36 rounded-full border-2 border-amber-300/85 pr-strike-shockwave pointer-events-none" />
              <div className="absolute w-48 h-48 rounded-full border border-rose-500/70 pr-strike-shockwave-delayed pointer-events-none" />
              <div className="absolute w-28 h-28 rounded-full bg-rose-500/25 blur-2xl pointer-events-none" />
            </>
          )}

          {/* Left / Played Card */}
          <div
            className={`absolute transition-all duration-200 ease-out ${
              phase === 'attracting'
                ? '-translate-x-20 rotate-[-12deg] scale-100'
                : phase === 'colliding'
                  ? '-translate-x-3 rotate-[-4deg] scale-110'
                  : '-translate-x-1 rotate-0 scale-75 opacity-20'
            }`}
          >
            <div className="shadow-2xl rounded-lg ring-2 ring-amber-300/85">
              <CardView card={played} size="md" blackAces={blackAces} />
            </div>
          </div>

          {/* Magnetic Attraction Spark / Line */}
          {phase === 'attracting' && (
            <div className="absolute h-0.5 w-24 bg-gradient-to-r from-amber-300 via-rose-500 to-amber-300 animate-pulse pointer-events-none" />
          )}

          {/* Right / Target Card */}
          <div
            className={`absolute transition-all duration-200 ease-out ${
              phase === 'attracting'
                ? 'translate-x-20 rotate-[12deg] scale-100'
                : phase === 'colliding'
                  ? 'translate-x-3 rotate-[4deg] scale-110'
                  : 'translate-x-1 rotate-0 scale-75 opacity-20'
            }`}
          >
            <div className="shadow-2xl rounded-lg ring-2 ring-rose-400/85">
              <CardView card={target} size="md" blackAces={blackAces} />
            </div>
          </div>
        </div>

        {/* Tactile prompt */}
        <div className="text-[10px] text-amber-100/55 mt-1">
          點選任意處快速略過
        </div>
      </div>
    </div>
  );
}
