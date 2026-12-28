import React from 'react';
import { craftPortraitUrl } from '../game/assets';
import type { CraftDef } from '../game/crafts';

interface Props {
  craft?: CraftDef;
  craftId?: string;
  name?: string;
  size?: number;
  className?: string;
}

/**
 * Renders the celestial craft portrait artwork for all 4 playable starfighters
 * (迅羽 / 重炮 / 縫影 / 星盾・鏡反).
 */
export function CraftPortrait({
  craft,
  craftId,
  name,
  size,
  className = '',
}: Props): React.ReactElement {
  const id = craft?.id ?? craftId ?? 'swift';
  const label = craft?.name ?? name ?? id;
  return (
    <img
      src={craftPortraitUrl(id)}
      alt={label}
      width={size}
      height={size}
      style={size ? { width: size, height: size } : undefined}
      className={`rounded-lg object-cover shrink-0 border border-white/15 bg-slate-950 ${className}`}
    />
  );
}
