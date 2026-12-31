import React, { useState } from 'react';
import { Card as CardType } from '../types';
import { CARD_BACK_IMAGE_URL, getCardImageUrl } from '../cardImages';

interface Props {
  card: CardType;
  onClick?: () => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
  selected?: boolean;
  highlighted?: boolean;
  /** Subtle warm gold-leaf glow when this field card matches the hovered/focused hand card. */
  matchPreview?: boolean;
  /** Subtle gold glint on hand cards that can match at least one card currently on the field. */
  hasFieldMatch?: boolean;
  /** Soft gold ring for hint recommendations (distinct from match highlight). */
  hint?: boolean;
  hidden?: boolean;
  className?: string;
  /** Optional keyboard hotkey number (1-8) badge displayed on top-left */
  hotkeyIndex?: number;
}

export const Card: React.FC<Props> = ({
  card,
  onClick,
  onMouseEnter,
  onMouseLeave,
  onFocus,
  onBlur,
  selected,
  highlighted,
  matchPreview,
  hasFieldMatch,
  hint,
  hidden,
  className = '',
  hotkeyIndex,
}) => {
  const [imageFailed, setImageFailed] = useState(false);

  if (hidden) {
    return (
      <div
        className={`kk-playing-card kk-playing-card--back rounded-sm border-2 border-lacquer shadow-md overflow-hidden ${className}`}
        aria-hidden="true"
      >
        <img
          src={CARD_BACK_IMAGE_URL}
          alt=""
          className="h-full w-full object-cover"
          draggable={false}
        />
      </div>
    );
  }

  const monthNames = ['松', '梅', '櫻', '藤', '菖蒲', '牡丹', '萩', '芒', '菊', '紅葉', '柳', '桐'];
  const Container = onClick ? 'button' : 'div';

  const stateClasses = [
    selected ? 'kk-card-selected' : 'border-lacquer/85',
    highlighted ? 'kk-card-match-active' : '',
    matchPreview && !highlighted ? 'kk-card-match-preview' : '',
    hint && !highlighted && !selected && !matchPreview ? 'kk-card-hint' : '',
    hasFieldMatch && !selected && !hint ? 'kk-card-playable-match' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <Container
      onClick={onClick}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onFocus={onFocus}
      onBlur={onBlur}
      type={onClick ? 'button' : undefined}
      aria-pressed={onClick && selected !== undefined ? selected : undefined}
      title={`${card.month}月 ${monthNames[card.month - 1]} · ${card.name}`}
      className={`kk-playing-card kk-card-surface relative rounded-[5px] border-2 overflow-hidden shadow-md bg-washi ${stateClasses} ${className}`}
    >
      {hotkeyIndex !== undefined && (
        <span
          className="kk-num absolute top-0.5 left-0.5 z-10 px-1 py-0.2 rounded text-[9px] bg-lacquer/88 text-gold-light font-mono font-bold border border-gold/50 shadow-xs pointer-events-none"
          title={`快捷鍵 ${hotkeyIndex}`}
        >
          {hotkeyIndex}
        </span>
      )}
      {(hasFieldMatch || matchPreview) && !highlighted && (
        <span className="kk-card-match-dot" aria-hidden="true" />
      )}
      {imageFailed ? (
        <div className="flex h-full w-full flex-col items-center justify-center p-1 text-center text-[10px] font-bold leading-tight text-gray-700">
          <span>{card.month}月</span>
          <span className="mt-1">{card.name}</span>
        </div>
      ) : (
        <img
          src={getCardImageUrl(card.id)}
          alt={`${card.month}月 ${card.name}`}
          className="h-full w-full object-cover"
          draggable={false}
          onError={() => setImageFailed(true)}
        />
      )}
    </Container>
  );
};
