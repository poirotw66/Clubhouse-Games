import React from 'react';
import { publicAssetUrl } from '../artBackground';
import { SUIT_SYMBOL, rankLabel } from '../game/cards';
import type { Card } from '../game/types';

interface Props {
  card: Card;
  size?: 'sm' | 'md';
  selected?: boolean;
  hinted?: boolean;
  focused?: boolean;
  fanTilt?: number;
  fanArc?: number;
  onClick?: () => void;
}

const SIZES = {
  sm: 'w-9 h-13 text-xs rounded-md',
  md: 'w-11 h-16 text-base rounded-lg sm:w-[3.25rem] sm:h-[4.75rem]',
};

function faceBackgroundFor(red: boolean, isSpadeTwo: boolean): string {
  const plate = publicAssetUrl('face-plate.jpg');
  if (isSpadeTwo) {
    return `linear-gradient(155deg, rgba(255, 251, 235, 0.94), rgba(248, 224, 152, 0.72)), url("${plate}")`;
  }
  return red
    ? `linear-gradient(160deg, rgba(255, 250, 246, 0.92), rgba(255, 231, 232, 0.76)), url("${plate}")`
    : `linear-gradient(160deg, rgba(252, 252, 249, 0.92), rgba(229, 235, 242, 0.78)), url("${plate}")`;
}

export function CardView({
  card,
  size = 'md',
  selected,
  hinted,
  focused,
  fanTilt = 0,
  fanArc = 0,
  onClick,
}: Props): React.ReactElement {
  const red = card.suit === 'hearts' || card.suit === 'diamonds';
  const isDeuce = card.rank === 2;
  const isSpadeTwo = isDeuce && card.suit === 'spades';
  const suitIcon = publicAssetUrl(`suits/${card.suit}.jpg`);

  const className = [
    'bt-card relative flex flex-col items-center justify-center font-black tabular-nums select-none shrink-0 border shadow-md',
    SIZES[size],
    'bg-cover bg-center',
    red ? 'text-rose-700' : 'text-slate-900',
    selected
      ? 'bt-card-selected border-amber-300 ring-2 ring-amber-300/90'
      : isSpadeTwo
        ? 'border-amber-400/90 shadow-amber-950/50'
        : isDeuce
          ? 'border-amber-300/65'
          : 'border-stone-300/80',
    hinted && !selected ? 'ring-2 ring-emerald-300 shadow-[0_0_16px_rgba(52,211,153,0.45)]' : '',
    focused && !selected ? 'ring-2 ring-amber-200 ring-offset-2 ring-offset-[#04100d] shadow-lg' : '',
    focused && selected ? 'ring-3 ring-amber-200 ring-offset-2 ring-offset-[#04100d]' : '',
    onClick ? 'cursor-pointer touch-manipulation' : 'cursor-default',
  ]
    .filter(Boolean)
    .join(' ');

  const label = `${SUIT_SYMBOL[card.suit]}${rankLabel(card.rank)}`;
  const style = {
    backgroundImage: faceBackgroundFor(red, isSpadeTwo),
    '--bt-tilt': `${fanTilt}deg`,
    '--bt-arc': `${fanArc}px`,
  } as React.CSSProperties;

  const body = (
    <>
      {isSpadeTwo && (
        <span
          aria-hidden="true"
          className="absolute top-0.5 right-0.5 text-[8px] leading-none text-amber-700 drop-shadow-sm"
        >
          ★
        </span>
      )}
      <span className="leading-none tracking-tight">{rankLabel(card.rank)}</span>
      <img
        src={suitIcon}
        alt={SUIT_SYMBOL[card.suit]}
        className={`leading-none rounded-[2px] ${size === 'sm' ? 'w-3 h-3 mt-0.5' : 'w-4 h-4 mt-1'}`}
        aria-hidden="true"
      />
    </>
  );

  if (!onClick) {
    return (
      <div className={className} role="img" aria-label={label} style={style}>
        {body}
      </div>
    );
  }

  return (
    <button
      type="button"
      className={className}
      onClick={onClick}
      aria-label={label}
      aria-pressed={selected}
      style={style}
    >
      {body}
    </button>
  );
}

/** A face-down card using the ornate VIP card-back artwork. */
export function CardBack({ size = 'sm' }: { size?: 'sm' | 'md' }): React.ReactElement {
  return (
    <div
      className={`${SIZES[size]} bg-cover bg-center border border-amber-300/50 shadow-md flex items-center justify-center shrink-0`}
      style={{ backgroundImage: `url("${publicAssetUrl('card-back.jpg')}")` }}
      aria-hidden="true"
    >
      <span className="sr-only">牌背</span>
    </div>
  );
}
