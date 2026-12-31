import React, { useMemo } from 'react';
import { Card as CardType, YakuId } from '../types';
import { calculateYakuDetail } from '../utils/gameLogic';
import { Card as CardComponent } from './Card';

const YAKU_ACCENT: Record<YakuId, string> = {
  gokou: 'border-gold/75 bg-gradient-to-r from-gold/18 to-amber-500/8 shadow-[inset_0_1px_0_rgba(253,224,71,0.22)]',
  shikou: 'border-gold/70 bg-gradient-to-r from-gold/16 to-amber-500/8',
  ame_shikou: 'border-gold/65 bg-gradient-to-r from-gold/14 to-amber-500/6',
  sankou: 'border-gold/60 bg-gold/12',
  ino_shika_cho: 'border-emerald-400/55 bg-emerald-500/12',
  tsukimi_zake: 'border-sky-400/55 bg-sky-500/12',
  hanami_zake: 'border-pink-400/55 bg-pink-500/12',
  tane: 'border-emerald-400/45 bg-emerald-500/10',
  akatan: 'border-vermillion/70 bg-vermillion/15',
  aotan: 'border-blue-400/55 bg-blue-500/12',
  tanzaku: 'border-vermillion-light/55 bg-vermillion/12',
  kasu: 'border-gold/30 bg-cream/6',
};

interface CapturedPanelProps {
  captured: CardType[];
  label?: string;
  className?: string;
}

export const CapturedPanel: React.FC<CapturedPanelProps> = ({
  captured,
  label = '獲得牌',
  className = '',
}) => {
  const detail = useMemo(() => calculateYakuDetail(captured), [captured]);
  const cardById = useMemo(
    () => new Map(captured.map(card => [card.id, card])),
    [captured],
  );

  if (captured.length === 0) {
    return (
      <div className={`${className}`}>
        <p className="text-xs font-display font-semibold text-gold/80 mb-1.5">{label}</p>
        <p className="text-[11px] text-cream/40">尚無獲得牌</p>
      </div>
    );
  }

  const otherCards = detail.unassignedCardIds
    .map(id => cardById.get(id))
    .filter((card): card is CardType => card !== undefined);

  return (
    <div className={`${className}`}>
      <div className="flex items-center justify-between gap-2 mb-2">
        <p className="text-xs font-display font-semibold text-gold/85">{label}</p>
        {detail.totalPoints > 0 && (
          <p className="kk-num text-[10px] px-2 py-0.5 rounded-full border border-gold/50 bg-gold/15 text-gold-light font-display font-bold">
            本局 {detail.totalPoints} 文
          </p>
        )}
      </div>

      <div className="kk-capture-list">
        {detail.yaku.map(entry => {
          const cards = entry.cardIds
            .map(id => cardById.get(id))
            .filter((card): card is CardType => card !== undefined);

          return (
            <div
              key={entry.id}
              className={`rounded-xl border px-2 py-1.5 backdrop-blur-xs ${YAKU_ACCENT[entry.id]}`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <p className="text-[10px] font-display font-bold text-cream/95 leading-tight">{entry.name}</p>
                <span className="kk-num text-[10px] font-bold text-gold-light shrink-0">{entry.points} 文</span>
              </div>
              <div className="flex gap-0.5 flex-wrap">
                {cards.map(card => (
                  <CardComponent
                    key={`${entry.id}-${card.id}`}
                    card={card}
                    className="kk-playing-card--thumb"
                  />
                ))}
              </div>
            </div>
          );
        })}

        {otherCards.length > 0 && (
          <div className="rounded-xl border border-gold/20 bg-indigo-deep/45 px-2 py-1.5">
            <p className="kk-num text-[10px] text-cream/55 mb-1">其他（{otherCards.length} 張）</p>
            <div className="flex gap-0.5 flex-wrap">
              {otherCards.map(card => (
                <CardComponent
                  key={card.id}
                  card={card}
                  className="kk-playing-card--thumb"
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
