import { useState } from 'react';
import { relicImageUrl } from '../artUrls';
import { RELIC_BY_ID } from '../game/relics';
import type { RelicId } from '../game/types';

interface RelicIconProps {
  id: RelicId;
  className?: string;
  fallbackClassName?: string;
}

/** Renders a relic's illustrated icon, falling back cleanly to its glyph if an asset is missing. */
export function RelicIcon({ id, className = 'w-12 h-12 rounded-xl object-cover', fallbackClassName = 'text-2xl' }: RelicIconProps) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span
        className={`${className} inline-flex items-center justify-center bg-slate-900/90 border border-white/10 ${fallbackClassName}`}
        aria-hidden
      >
        {RELIC_BY_ID[id]?.icon ?? '◆'}
      </span>
    );
  }
  return (
    <img
      src={relicImageUrl(id)}
      alt=""
      className={className}
      draggable={false}
      aria-hidden
      onError={() => setFailed(true)}
    />
  );
}
