import React from 'react';
import type { ShoeState } from '../utils/shoe';
import { cardsRemaining, dealtRatio } from '../utils/shoe';

interface ShoeMeterProps {
  shoe: ShoeState;
}

export const ShoeMeter: React.FC<ShoeMeterProps> = ({ shoe }) => {
  const dealt = Math.min(1, Math.max(0, dealtRatio(shoe)));
  const remaining = cardsRemaining(shoe);
  const cutPct = Math.round((1 - shoe.cutAt / Math.max(shoe.capacity, 1)) * 100);

  return (
    <div
      className="w-full text-left"
      title={`牌靴 ${shoe.deckCount} 副｜切牌約 ${cutPct}%｜剩餘 ${remaining}`}
    >
      <div className="flex justify-between text-[11px] text-[#d6c7ae] font-bold tracking-wider mb-1">
        <span>牌靴餘量</span>
        <span className="font-mono text-[#f5ead4]">
          {remaining} / {shoe.capacity}
        </span>
      </div>
      <div className="h-2 rounded-full bg-[#150c07] border border-[#c8a45c]/30 overflow-hidden relative">
        <div
          className="h-full bg-gradient-to-r from-[#2c7a58] to-[#c8a45c] transition-[width] duration-300"
          style={{ width: `${dealt * 100}%` }}
        />
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-[#d9625d]"
          style={{ left: `${cutPct}%` }}
          aria-hidden="true"
        />
      </div>
      <div className="text-[10px] text-[#b4a186] mt-1">
        {shoe.needsReshuffle ? '切牌已過，下局將重新洗牌' : `洗牌切點：穿透 ${Math.round(shoe.penetration * 100)}%`}
      </div>
    </div>
  );
};
