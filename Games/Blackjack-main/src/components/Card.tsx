import React from 'react';
import type { Card as CardType, Suit } from '../types';

interface CardProps {
  card: CardType;
}

const SuitIcon: React.FC<{ suit: Suit; className?: string }> = ({ suit, className = 'w-4 h-4' }) => {
  switch (suit) {
    case 'hearts':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 21.3 3.6 13C-2.2 6.9 6.1-.9 12 5.4 17.9-.9 26.2 6.9 20.4 13Z" />
        </svg>
      );
    case 'diamonds':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2.4L20.4 12 12 21.6 3.6 12 12 2.4z" />
        </svg>
      );
    case 'spades':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2.4C8.4 6.8 3.8 10.2 3.8 14c0 2.5 1.9 4.3 4.3 4.3 1.4 0 2.6-.6 3.3-1.6-.2 1.8-.9 3.3-2.3 4.4h5.8c-1.4-1.1-2.1-2.6-2.3-4.4.7 1 1.9 1.6 3.3 1.6 2.4 0 4.3-1.8 4.3-4.3 0-3.8-4.6-7.2-8.2-11.6z" />
        </svg>
      );
    case 'clubs':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 3.2a3.7 3.7 0 0 0-3.3 5.3 3.7 3.7 0 1 0 2.6 6.8c-.2 2-.9 3.6-2.2 4.9h5.8c-1.3-1.3-2-2.9-2.2-4.9a3.7 3.7 0 1 0 2.6-6.8A3.7 3.7 0 0 0 12 3.2z" />
        </svg>
      );
  }
};

// Coordinates on the inset pip field, with the bottom half inverted.
const PIPS: Record<string, [number, number][]> = {
  '2': [[50, 10], [50, 90]],
  '3': [[50, 10], [50, 50], [50, 90]],
  '4': [[20, 10], [80, 10], [20, 90], [80, 90]],
  '5': [[20, 10], [80, 10], [50, 50], [20, 90], [80, 90]],
  '6': [[20, 10], [80, 10], [20, 50], [80, 50], [20, 90], [80, 90]],
  '7': [[20, 10], [80, 10], [50, 30], [20, 50], [80, 50], [20, 90], [80, 90]],
  '8': [[20, 10], [80, 10], [50, 30], [20, 50], [80, 50], [50, 70], [20, 90], [80, 90]],
  '9': [[20, 10], [80, 10], [20, 37], [80, 37], [50, 50], [20, 63], [80, 63], [20, 90], [80, 90]],
  '10': [[20, 10], [80, 10], [50, 23], [20, 37], [80, 37], [20, 63], [80, 63], [50, 77], [20, 90], [80, 90]],
};
const SUITS = { spades: '黑桃', hearts: '紅心', diamonds: '方塊', clubs: '梅花' };

const COURT_RANKS = new Set(['A', 'J', 'Q', 'K']);

export const Card: React.FC<CardProps> = ({ card }) => {
  if (card.isHidden) {
    return (
      <div
        className="bj-hidden-card w-[4.6rem] h-[6.7rem] sm:w-[5.5rem] sm:h-[8rem] md:w-[6.25rem] md:h-[9rem] rounded-xl bg-[#faf6ee] p-[4px] sm:p-[5px] shadow-xl touch-manipulation select-none"
        style={{
          boxShadow:
            '0 12px 24px -6px rgba(0, 0, 0, 0.56), 0 3px 8px -2px rgba(0, 0, 0, 0.38)',
        }}
        aria-label="隱藏牌"
      >
        <div className="w-full h-full rounded-[8px] bj-card-back relative flex items-center justify-center overflow-hidden">
          <div className="w-8 h-11 sm:w-10 sm:h-14 rounded-md border border-[#c8a45c]/60 bg-[#4b1218]/85 flex items-center justify-center shadow-inner">
            <div className="w-4 h-4 sm:w-5 sm:h-5 rotate-45 border border-[#e4c680]/80 flex items-center justify-center">
              <div className="w-1.5 h-1.5 bg-[#e4c680]/90" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
  const inkClass = isRed ? 'text-[#b2242a]' : 'text-[#1c1917]';
  const isCourt = COURT_RANKS.has(card.rank);

  return (
    <div
      role="img" aria-label={SUITS[card.suit] + card.rank}
      className="bj-linen-card w-[4.6rem] h-[6.7rem] sm:w-[5.5rem] sm:h-[8rem] md:w-[6.25rem] md:h-[9rem] rounded-xl p-1.5 sm:p-2 relative border border-[#dfd2bc] touch-manipulation select-none flex flex-col justify-between overflow-hidden"
    >
      {/* Subtle inner linen border */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[4px] rounded-[8px] border border-[#c8a45c]/22"
      />

      {/* Top-left corner index */}
      <div className={`flex flex-col items-center self-start leading-none relative z-10 ${inkClass}`}>
        <span
          className="text-[15px] sm:text-lg md:text-[20px] font-bold tracking-tight"
          style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
        >
          {card.rank}
        </span>
        <SuitIcon suit={card.suit} className="w-3 h-3 sm:w-3.5 sm:h-3.5 mt-0.5" />
      </div>

      {/* Center pip / heritage court medallion */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 flex items-center justify-center ${inkClass}`}
      >
        {isCourt ? (
          <div className="bj-court w-10 h-12 sm:w-12 sm:h-16 md:w-14 md:h-[4.5rem] rounded-lg border border-[#c8a45c]/45 bg-[#f4ebda]/70 flex flex-col items-center justify-center gap-0.5 shadow-inner">
            <SuitIcon suit={card.suit} className="w-5 h-5 sm:w-6 sm:h-6 md:w-7 md:h-7 opacity-90" />
            <span
              className="text-[10px] sm:text-xs font-bold tracking-widest opacity-70"
              style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
            >
              {card.rank}
            </span>
          </div>
        ) : (
          <div className="bj-pips">
            {PIPS[card.rank].map(([x, y]) => (
              <span key={x + '-' + y} style={{ left: x + '%', top: y + '%', rotate: y > 50 ? '180deg' : '0deg' }}>
                <SuitIcon suit={card.suit} className="w-full h-full" />
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Bottom-right corner index */}
      <div className={`flex flex-col items-center self-end rotate-180 leading-none relative z-10 ${inkClass}`}>
        <span
          className="text-[15px] sm:text-lg md:text-[20px] font-bold tracking-tight"
          style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
        >
          {card.rank}
        </span>
        <SuitIcon suit={card.suit} className="w-3 h-3 sm:w-3.5 sm:h-3.5 mt-0.5" />
      </div>
    </div>
  );
};
