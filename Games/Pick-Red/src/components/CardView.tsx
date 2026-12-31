import React from 'react';
import { publicAssetUrl } from '../artBackground';
import { SUIT_SYMBOL, isRed, pointsOf, rankLabel } from '../game/cards';
import type { Card } from '../game/types';

interface Props {
  card: Card;
  size?: 'sm' | 'md';
  selected?: boolean;
  hinted?: boolean;
  target?: boolean;
  matchPreview?: boolean;
  matchPoints?: number;
  landed?: boolean;
  dimmed?: boolean;
  softDimmed?: boolean;
  blackAces?: boolean;
  onClick?: () => void;
  onHoverStart?: () => void;
  onHoverEnd?: () => void;
  label?: string;
  targetIndex?: number;
  hotkeyBadge?: string;
  dangerType?: 'ace' | 'nine' | 'red_five' | null;
  resonance?: boolean;
}

const SIZES = {
  sm: 'w-10 h-14 text-sm rounded-md',
  md: 'w-14 h-20 text-lg rounded-lg sm:w-16 sm:h-24 sm:text-xl',
};

function suitIconUrl(card: Card): string {
  return publicAssetUrl(`suits/${card.suit}.jpg`);
}

function faceBackgroundFor(red: boolean): string {
  const plateUrl = publicAssetUrl('face-plate.jpg');
  return red
    ? `linear-gradient(160deg, rgba(255, 241, 242, 0.86), rgba(254, 215, 170, 0.24)), url("${plateUrl}")`
    : `linear-gradient(160deg, rgba(241, 245, 249, 0.86), rgba(203, 213, 225, 0.22)), url("${plateUrl}")`;
}

/**
 * One playing card.
 *
 * The point value is printed on every red card. Nothing is gained by making the
 * player memorise that a red ace is 20 and a red king is 10 — the game is the
 * arithmetic of pairing to ten, not a recall test for the scoring table.
 */
export function CardView({
  card,
  size = 'md',
  selected,
  hinted,
  target,
  matchPreview = false,
  matchPoints,
  landed,
  dimmed,
  softDimmed,
  blackAces = false,
  onClick,
  onHoverStart,
  onHoverEnd,
  label,
  targetIndex,
  hotkeyBadge,
  dangerType,
  resonance = false,
}: Props): React.ReactElement {
  const red = isRed(card);
  const points = pointsOf(card, blackAces);
  const interactive = Boolean(onClick);
  const suitIcon = suitIconUrl(card);
  const isHighlightedTarget = Boolean(target || matchPreview);

  const className = [
    'pr-card relative flex flex-col items-center justify-center font-bold select-none shadow-md border',
    SIZES[size],
    'bg-cover bg-center',
    red ? 'text-rose-700 border-rose-200/80' : 'text-slate-800 border-slate-200/75',
    selected ? 'pr-card-selected ring-2 ring-amber-300' : '',
    hinted && !selected ? 'ring-4 ring-sky-400' : '',
    target ? 'pr-card-target ring-2 ring-amber-300' : '',
    matchPreview && !target ? 'pr-card-match-preview ring-2 ring-amber-300' : '',
    dangerType && !isHighlightedTarget ? 'pr-card-danger' : '',
    resonance && !selected && !isHighlightedTarget ? 'pr-card-resonance ring-2 ring-amber-400/90' : '',
    landed ? 'pr-land' : '',
    dimmed ? 'opacity-40' : softDimmed ? 'opacity-65' : '',
    interactive ? 'cursor-pointer' : 'cursor-default',
  ]
    .filter(Boolean)
    .join(' ');

  const backgroundImage = faceBackgroundFor(red);

  const name = `${red ? '紅' : '黑'}${SUIT_SYMBOL[card.suit]}${rankLabel(card.rank)}${
    points > 0 ? `，${points} 分` : ''
  }`;

  const dangerBadgeText =
    dangerType === 'ace'
      ? `👑 ${points}分天王`
      : dangerType === 'nine'
        ? '🔑 吃A金鑰'
        : dangerType === 'red_five'
          ? '⚡ 過紅五'
          : null;

  const matchPillText =
    isHighlightedTarget && size === 'md'
      ? matchPoints && matchPoints > 0
        ? `${card.rank >= 10 ? '同點' : '合十'} +${matchPoints}`
        : card.rank >= 10
          ? '同點可撿'
          : '合十可撿'
      : null;

  const content = (
    <>
      {/* Danger Sonar Waves if on table */}
      {dangerType && (
        <>
          <span className="pr-sonar-ring" aria-hidden="true" />
          <span className="pr-sonar-ring pr-sonar-ring-delayed" aria-hidden="true" />
        </>
      )}

      <span className="leading-none">{rankLabel(card.rank)}</span>
      <img
        src={suitIcon}
        alt={SUIT_SYMBOL[card.suit]}
        className={`leading-none rounded-xs ${size === 'sm' ? 'w-3 h-3 mt-0.5' : 'w-4 h-4 mt-0.5'}`}
        aria-hidden="true"
      />
      {points > 0 && (
        <span className="absolute top-0.5 right-1 text-[10px] font-black tabular-nums text-rose-600/95">
          {points}
        </span>
      )}
      {targetIndex !== undefined && targetIndex > 0 && (
        <span className="absolute -top-2 -left-2 z-20 flex items-center justify-center w-5 h-5 rounded-full bg-gradient-to-br from-amber-300 to-amber-500 text-stone-950 text-[10px] font-black shadow-md border border-amber-100">
          {targetIndex}
        </span>
      )}
      {hotkeyBadge && (
        <span className="absolute bottom-0.5 left-1 text-[9px] font-bold text-slate-600/80">
          {hotkeyBadge}
        </span>
      )}

      {/* Luminous Golden-Crimson Pair-Match Tag on Hover / Selection */}
      {matchPillText && (
        <span
          className="absolute -top-2.5 z-20 px-1.5 py-0.5 rounded-full bg-gradient-to-r from-rose-700 via-crimson-600 to-amber-500 bg-rose-700 text-amber-100 text-[9px] leading-none font-black tabular-nums border border-amber-200/90 shadow-[0_2px_10px_rgba(225,29,72,0.65)] whitespace-nowrap pointer-events-none"
          style={{
            backgroundImage: 'linear-gradient(90deg, #9f1239 0%, #be123c 48%, #d97706 100%)',
          }}
        >
          {matchPillText}
        </span>
      )}

      {/* Danger Sonar Badge for table prize cards */}
      {dangerBadgeText && size === 'md' && (
        <span
          className={`absolute -bottom-2 z-10 px-1.5 py-0.2 rounded-full text-[8px] font-black tracking-tight border shadow-md whitespace-nowrap pointer-events-none ${
            dangerType === 'ace'
              ? 'bg-rose-700 text-amber-100 border-amber-200/80'
              : dangerType === 'nine'
                ? 'bg-amber-700 text-amber-100 border-amber-300/80'
                : 'bg-red-700 text-amber-100 border-amber-300/80'
          }`}
        >
          {dangerBadgeText}
        </span>
      )}

      {/* Resonance Link tag for hand cards that match a table prize */}
      {resonance && !selected && !isHighlightedTarget && size === 'md' && (
        <span className="absolute -top-1.5 z-10 px-1.5 py-0.2 rounded-full bg-gradient-to-r from-amber-300 to-amber-400 text-stone-950 text-[9px] leading-3 font-black border border-amber-100 shadow-md whitespace-nowrap pointer-events-none">
          {card.rank >= 10 ? '同點可撿' : '可合十'}
        </span>
      )}
    </>
  );

  if (!interactive) {
    return (
      <div
        className={className}
        role="img"
        aria-label={name}
        style={{ backgroundImage }}
        onMouseEnter={onHoverStart}
        onMouseLeave={onHoverEnd}
      >
        {content}
      </div>
    );
  }

  return (
    <button
      type="button"
      className={className}
      onClick={onClick}
      onMouseEnter={onHoverStart}
      onMouseLeave={onHoverEnd}
      onFocus={onHoverStart}
      onBlur={onHoverEnd}
      aria-label={label ?? name}
      aria-pressed={target ? undefined : Boolean(selected)}
      style={{ backgroundImage }}
    >
      {content}
    </button>
  );
}

/** A face-down card, for the pile, framed in warm gilded crimson lacquer. */
export function CardBack({ size = 'md' }: { size?: 'sm' | 'md' }): React.ReactElement {
  const backUrl = publicAssetUrl('card-back.jpg');
  return (
    <div
      className={`${SIZES[size]} bg-cover bg-center border-2 border-amber-400/55 shadow-[0_4px_14px_rgba(0,0,0,0.5)] flex items-center justify-center`}
      style={{ backgroundImage: `url("${backUrl}")` }}
      aria-hidden="true"
    >
      <span className="sr-only">牌背</span>
    </div>
  );
}
