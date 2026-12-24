import React from 'react';
import type { CraftDef } from '../game/crafts';

interface Props {
  craft: CraftDef;
  className?: string;
}

/**
 * Craft portrait used in CraftHangarModal and CabinetLeftWing.
 * Renders the existing raster portrait for original crafts and a crisp
 * gold-cyan crystalline emblem for 星盾・鏡反 (aegis) with zero external links.
 */
export function CraftPortrait({ craft, className = '' }: Props): React.ReactElement {
  if (craft.id === 'aegis') {
    return (
      <svg
        viewBox="0 0 64 64"
        role="img"
        aria-label={craft.name}
        className={className}
      >
        <defs>
          <radialGradient id="aegis-bg" cx="50%" cy="42%" r="60%">
            <stop offset="0%" stopColor="#123047" />
            <stop offset="65%" stopColor="#091628" />
            <stop offset="100%" stopColor="#050816" />
          </radialGradient>
          <linearGradient id="aegis-hull" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fef9c3" />
            <stop offset="45%" stopColor="#fbbf24" />
            <stop offset="100%" stopColor="#0891b2" />
          </linearGradient>
          <linearGradient id="aegis-ring" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#67e8f9" />
            <stop offset="50%" stopColor="#fde047" />
            <stop offset="100%" stopColor="#22d3ee" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" fill="url(#aegis-bg)" />
        {/* Outer crystalline mirror-shield hexagon */}
        <polygon
          points="32,6 54,19 54,45 32,58 10,45 10,19"
          fill="rgba(34,211,238,0.12)"
          stroke="url(#aegis-ring)"
          strokeWidth="2.2"
        />
        {/* Inner counter-beam twin lances */}
        <line x1="22" y1="12" x2="22" y2="30" stroke="#67e8f9" strokeWidth="2" strokeLinecap="round" opacity="0.85" />
        <line x1="42" y1="12" x2="42" y2="30" stroke="#67e8f9" strokeWidth="2" strokeLinecap="round" opacity="0.85" />
        {/* Crystalline Aegis hull */}
        <polygon
          points="32,12 46,36 39,46 32,41 25,46 18,36"
          fill="url(#aegis-hull)"
          stroke="#ffffff"
          strokeWidth="1.2"
        />
        <polygon points="32,21 37,33 32,37 27,33" fill="#cffafe" />
      </svg>
    );
  }

  return (
    <img
      src={`${import.meta.env.BASE_URL}crafts/${craft.id}.jpg`}
      alt={craft.name}
      className={className}
    />
  );
}
