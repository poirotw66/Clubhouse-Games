import React from 'react';
import { publicAssetUrl } from '../artBackground';

export type MilestoneId =
  | 'red-ace'
  | 'match-ten'
  | 'golden-nine'
  | 'big-five'
  | 'tool-conversion';

export interface MilestoneDef {
  id: MilestoneId;
  title: string;
  subtitle: string;
  image: string;
}

export const MILESTONE_BADGES: readonly MilestoneDef[] = [
  {
    id: 'red-ace',
    title: '紅桃A',
    subtitle: '搶紅A奪20分',
    image: 'badges/badge-red-ace.jpg',
  },
  {
    id: 'match-ten',
    title: '合十大吃',
    subtitle: '單手大獲20+',
    image: 'badges/badge-match-ten.jpg',
  },
  {
    id: 'golden-nine',
    title: '黃金九',
    subtitle: '紅9金鑰連勢',
    image: 'badges/badge-golden-nine.jpg',
  },
  {
    id: 'big-five',
    title: '五大喜',
    subtitle: '過紅五賞籌碼',
    image: 'badges/badge-big-five.jpg',
  },
  {
    id: 'tool-conversion',
    title: '以黑換紅',
    subtitle: '黑牌智奪紅點',
    image: 'badges/badge-tool-conversion.jpg',
  },
] as const;

interface Props {
  earned?: ReadonlySet<MilestoneId>;
  variant?: 'showcase' | 'compact';
  heading?: string;
  caption?: string;
}

export function MilestoneBadges({
  earned,
  variant = 'showcase',
  heading = '茶閣鎏金徽章',
  caption,
}: Props): React.ReactElement {
  const earnedCount = earned ? earned.size : MILESTONE_BADGES.length;

  if (variant === 'compact') {
    return (
      <section
        className="pr-parlor-glass rounded-2xl p-3 text-amber-50"
        aria-label="本局徽章榮譽"
      >
        <div className="flex items-center justify-between pb-2 border-b border-amber-400/15">
          <div className="flex items-center gap-1.5">
            <span className="text-sm" aria-hidden="true">🏅</span>
            <span className="text-xs font-black tracking-wide text-amber-100">{heading}</span>
          </div>
          <span className="text-[10px] font-mono tabular-nums text-amber-300/80">
            {earnedCount}/{MILESTONE_BADGES.length}
          </span>
        </div>

        <div className="mt-2.5 grid grid-cols-5 gap-1.5">
          {MILESTONE_BADGES.map((badge) => {
            const active = !earned || earned.has(badge.id);
            return (
              <div
                key={badge.id}
                className="flex flex-col items-center text-center gap-1"
                title={`${badge.title} — ${badge.subtitle}`}
              >
                <div
                  className={`transition-transform duration-200 ${
                    active ? 'pr-badge-ring scale-100' : 'pr-badge-ring-locked opacity-45 grayscale'
                  }`}
                >
                  <img
                    src={publicAssetUrl(badge.image)}
                    alt={badge.title}
                    className="w-9 h-9 rounded-full object-cover block"
                    loading="lazy"
                  />
                </div>
                <span
                  className={`text-[9px] font-bold leading-tight truncate max-w-full ${
                    active ? 'text-amber-200' : 'text-stone-400'
                  }`}
                >
                  {badge.title}
                </span>
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  return (
    <section
      className="pr-parlor-glass rounded-2xl p-4"
      aria-label="茶閣鎏金徽章櫥窗"
    >
      <div className="flex items-baseline justify-between gap-2 mb-3">
        <div className="flex items-center gap-1.5">
          <span className="text-sm" aria-hidden="true">🏅</span>
          <h2 className="text-sm font-black tracking-wide text-amber-200">{heading}</h2>
        </div>
        <span className="text-[11px] font-mono tabular-nums text-amber-100/60">
          {caption ?? `${earnedCount} / ${MILESTONE_BADGES.length} 枚`}
        </span>
      </div>

      <div className="grid grid-cols-5 gap-2">
        {MILESTONE_BADGES.map((badge) => {
          const active = !earned || earned.has(badge.id);
          return (
            <div
              key={badge.id}
              className="flex flex-col items-center text-center gap-1.5"
              title={`${badge.title}：${badge.subtitle}`}
            >
              <div
                className={`transition-all duration-200 ${
                  active ? 'pr-badge-ring' : 'pr-badge-ring-locked opacity-55 grayscale-[60%]'
                }`}
              >
                <img
                  src={publicAssetUrl(badge.image)}
                  alt={badge.title}
                  className="w-11 h-11 sm:w-12 sm:h-12 rounded-full object-cover block"
                  loading="lazy"
                />
              </div>
              <div className="leading-tight">
                <div
                  className={`text-[11px] font-bold ${
                    active ? 'text-amber-100' : 'text-stone-300/70'
                  }`}
                >
                  {badge.title}
                </div>
                <div className="text-[9px] text-amber-100/50 hidden sm:block mt-0.5">
                  {badge.subtitle}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
