import { useEffect, useState } from 'react';
import { relicImageUrl } from '../artUrls';
import { RELIC_BY_ID, type Rarity } from '../game/relics';
import type { RelicId } from '../game/types';

interface RelicIconProps {
  id: RelicId;
  className?: string;
  fallbackClassName?: string;
  /** Wrap the relic emblem in an ornate gilded dark-fantasy medallion frame. */
  framed?: boolean;
  /** Optional rarity to tint the gilded medallion frame (defaults to relic definition rarity). */
  rarity?: Rarity;
}

const FRAME_GRADIENT: Record<Rarity, string> = {
  common: 'from-amber-200/45 via-slate-400/50 to-amber-700/50 shadow-[0_0_16px_rgba(148,163,184,0.18)]',
  rare: 'from-sky-300/80 via-amber-300/60 to-indigo-500/80 shadow-[0_0_20px_rgba(56,189,248,0.3)]',
  legendary: 'from-amber-200 via-yellow-500 to-amber-700 shadow-[0_0_26px_rgba(251,191,36,0.45)]',
  consumable: 'from-emerald-300/85 via-amber-300/55 to-teal-600/85 shadow-[0_0_20px_rgba(52,211,153,0.3)]',
};

/** Renders a relic's illustrated icon, falling back cleanly to its glyph if an asset is missing. */
export function RelicIcon({
  id,
  className = 'w-12 h-12 rounded-xl object-cover',
  fallbackClassName = 'text-2xl',
  framed = false,
  rarity,
}: RelicIconProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [id]);

  const resolvedRarity = rarity ?? RELIC_BY_ID[id]?.rarity ?? 'common';

  const core = failed ? (
    <span
      className={`${className} inline-flex items-center justify-center bg-slate-950/95 border border-amber-400/20 ${fallbackClassName}`}
      aria-hidden
    >
      {RELIC_BY_ID[id]?.icon ?? '◆'}
    </span>
  ) : (
    <img
      src={relicImageUrl(id)}
      alt=""
      className={`${className} bg-slate-950`}
      draggable={false}
      aria-hidden
      onError={() => setFailed(true)}
    />
  );

  if (!framed) {
    return core;
  }

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center rounded-2xl p-[2.5px] bg-gradient-to-br ${FRAME_GRADIENT[resolvedRarity]}`}
      aria-hidden
    >
      <span className="relative inline-flex overflow-hidden rounded-[13px] bg-slate-950 ring-1 ring-inset ring-white/15">
        {core}
        <span className="pointer-events-none absolute inset-0 rounded-[13px] bg-gradient-to-b from-white/15 via-transparent to-black/25" />
      </span>
      <span className="pointer-events-none absolute -top-0.5 -left-0.5 w-2 h-2 border-t border-l border-amber-200/80 rounded-tl-[3px]" />
      <span className="pointer-events-none absolute -top-0.5 -right-0.5 w-2 h-2 border-t border-r border-amber-200/80 rounded-tr-[3px]" />
      <span className="pointer-events-none absolute -bottom-0.5 -left-0.5 w-2 h-2 border-b border-l border-amber-200/80 rounded-bl-[3px]" />
      <span className="pointer-events-none absolute -bottom-0.5 -right-0.5 w-2 h-2 border-b border-r border-amber-200/80 rounded-br-[3px]" />
    </span>
  );
}
