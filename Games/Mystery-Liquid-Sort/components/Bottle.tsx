import React from 'react';
import type { BottleData, BottleSkinId, LiquidSkinId } from '../types.ts';
import type { PourPreview } from '../utils/pourPreview.ts';
import { publicAsset } from '../utils/backgrounds.ts';

interface BottleProps {
  bottle: BottleData;
  isSelected: boolean;
  isValidTarget?: boolean;
  /** True when this target would trigger a colour mix (distinct from merge). */
  isMixTarget?: boolean;
  /** Brief mix-reaction flash after a mixing pour lands here. */
  isMixingFlash?: boolean;
  /** Next-step hint highlight (source or target). */
  isHinted?: boolean;
  isFlying?: boolean;
  /** Source bottle mid-pour: tilts toward target. */
  isPouringSource?: boolean;
  /** Target bottle receiving a stream. */
  isPouringTarget?: boolean;
  /** Tilt direction for the pouring source. */
  pourTilt?: 'left' | 'right' | null;
  /** Color of liquid being poured. */
  pourStreamColor?: string;
  /** Live pour projection preview if this bottle is a valid target. */
  preview?: PourPreview | null;
  /** Brief seal celebration when a bottle just completed. */
  isCelebrating?: boolean;
  /** Skip transform animations (prefers-reduced-motion). */
  reduceMotion?: boolean;
  bottleSkin?: BottleSkinId;
  liquidSkin?: LiquidSkinId;
  /** Numeric keyboard shortcut index (1-based, e.g. 1..9). */
  tubeNumber?: number;
  /** Visible keyboard badge string, e.g. "1".."9", "0", "-", "=" */
  keyBadge?: string;
  onClick: () => void;
}

const SEAL_SPARKLE_VECTORS: ReadonlyArray<{ sx: string; sy: string; delay: string; left: string; top: string }> = [
  { sx: '-24px', sy: '-22px', delay: '0ms', left: '42%', top: '8%' },
  { sx: '24px', sy: '-22px', delay: '45ms', left: '58%', top: '8%' },
  { sx: '-32px', sy: '-6px', delay: '80ms', left: '30%', top: '16%' },
  { sx: '32px', sy: '-6px', delay: '110ms', left: '70%', top: '16%' },
  { sx: '-14px', sy: '-32px', delay: '65ms', left: '46%', top: '4%' },
  { sx: '16px', sy: '-30px', delay: '130ms', left: '54%', top: '4%' },
];

function frameClass(
  skin: BottleSkinId | undefined,
  isValidTarget: boolean,
  isMixTarget: boolean,
  isCapped: boolean,
): string {
  const border = isCapped
    ? 'border-amber-300/75 shadow-[0_0_22px_rgba(245,196,81,0.42),inset_0_0_14px_rgba(253,224,71,0.2)]'
    : isValidTarget && isMixTarget
      ? 'border-amber-400/90 shadow-[0_0_20px_rgba(251,191,36,0.55)]'
      : isValidTarget
        ? 'border-cyan-300/90 shadow-[0_0_20px_rgba(56,189,248,0.5)]'
        : 'border-white/30 shadow-[0_14px_30px_rgba(0,0,0,0.55)]';
  switch (skin) {
    case 'amber':
      return `${border} bg-gradient-to-b from-amber-900/25 via-amber-950/20 to-amber-900/35`;
    case 'frost':
      return `${border} bg-gradient-to-b from-sky-100/20 via-white/15 to-cyan-100/20`;
    case 'obsidian':
      return `${border} bg-gradient-to-b from-slate-900/55 via-black/45 to-indigo-950/55`;
    default:
      return `${border} bg-gradient-to-b from-white/12 via-slate-900/18 to-white/8`;
  }
}

function liquidBackground(color: string, skin: LiquidSkinId | undefined): string {
  if (skin === 'prism') {
    return `linear-gradient(115deg, ${color} 0%, ${color}ee 28%, rgba(255,255,255,0.45) 46%, ${color}ee 62%, ${color} 100%)`;
  }
  if (skin === 'shimmer') {
    return `linear-gradient(90deg, ${color}dd 0%, ${color} 22%, rgba(255,255,255,0.34) 48%, ${color} 72%, ${color}cc 100%)`;
  }
  return `linear-gradient(90deg, rgba(0,0,0,0.22) 0%, transparent 18%, rgba(255,255,255,0.2) 34%, transparent 56%, rgba(0,0,0,0.26) 100%), linear-gradient(180deg, ${color}f5 0%, ${color} 55%, ${color}dd 100%)`;
}

export const Bottle: React.FC<BottleProps> = ({
  bottle,
  isSelected,
  isValidTarget = false,
  isMixTarget = false,
  isMixingFlash = false,
  isHinted = false,
  isFlying = false,
  isPouringSource = false,
  isPouringTarget = false,
  pourTilt = null,
  pourStreamColor,
  preview = null,
  isCelebrating = false,
  reduceMotion = false,
  bottleSkin = 'classic',
  liquidSkin = 'plain',
  tubeNumber,
  keyBadge,
  onClick,
}) => {
  const layerHeight = 100 / bottle.capacity;
  const isCapped = bottle.isCompleted;
  const isBlocked = Boolean(bottle.isBlocked);
  const glassTexUrl = publicAsset('glass-texture.jpg');

  const bottomVisibleColor =
    bottle.layers.length > 0 && !bottle.layers[0].isHidden ? bottle.layers[0].color : undefined;
  const topVisibleColor =
    bottle.layers.length > 0 && !bottle.layers[bottle.layers.length - 1].isHidden
      ? bottle.layers[bottle.layers.length - 1].color
      : undefined;
  const isPureMonochrome =
    bottle.layers.length > 0 &&
    bottle.layers.every((l) => !l.isHidden && l.color === bottle.layers[0].color);
  const isBubbleActive = isSelected || isCapped || isPureMonochrome || isPouringTarget;

  const tiltTransform = (() => {
    if (reduceMotion || !isPouringSource || !pourTilt) return undefined;
    return pourTilt === 'left'
      ? 'rotate(-55deg) translateY(-24px) translateX(-12px)'
      : 'rotate(55deg) translateY(-24px) translateX(12px)';
  })();

  const previewLayersCount = preview
    ? Math.min(preview.movedCount, bottle.capacity - bottle.layers.length)
    : 0;
  const previewHeight = (previewLayersCount * 100) / bottle.capacity;

  return (
    <div
      role="button"
      tabIndex={isCapped || isBlocked || isFlying ? -1 : 0}
      aria-label={`試管 ${tubeNumber ?? bottle.id}${isCapped ? '，已封存' : isSelected ? '，已選取' : isBlocked ? '，尚未解鎖' : ''}`}
      aria-pressed={isSelected}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        event.stopPropagation();
        if (!isCapped && !isBlocked && !isFlying) onClick();
      }}
      onClick={isCapped || isBlocked ? undefined : onClick}
      className={`
        relative flex flex-col items-center justify-end touch-target
        ${reduceMotion ? '' : 'transition-all duration-300 ease-in-out'} touch-active
        ${isFlying ? 'z-50 pointer-events-none' : ''}
        ${isCapped && !isFlying ? 'cursor-not-allowed opacity-95' : isBlocked ? 'cursor-not-allowed' : 'cursor-pointer'}
        ${isSelected && !isCapped && !isFlying && !isBlocked ? '-translate-y-4 md:-translate-y-6 scale-105 drop-shadow-[0_22px_26px_rgba(56,189,248,0.35)]' : ''}
        ${isValidTarget && !isSelected && isMixTarget ? 'ring-2 md:ring-[3px] ring-amber-400/90 ring-offset-2 md:ring-offset-4 ring-offset-[#070812] scale-[1.03]' : ''}
        ${isValidTarget && !isSelected && !isMixTarget ? 'ring-2 md:ring-[3px] ring-cyan-400/80 ring-offset-2 md:ring-offset-4 ring-offset-[#070812] scale-[1.03]' : ''}
        ${isHinted && !isSelected ? 'ring-2 md:ring-[3px] ring-amber-300/95 ring-offset-2 md:ring-offset-4 ring-offset-[#070812]' : ''}
        ${isMixingFlash && !reduceMotion ? 'animate-mix-flash' : ''}
        ${isCelebrating && !reduceMotion ? 'animate-bottle-celebrate' : ''}
        ${!isSelected && !isCapped && !isFlying && !isValidTarget && !isBlocked ? 'hover:-translate-y-1 active:scale-95 active:-translate-y-0.5' : ''}
        ${isPouringSource ? 'z-40' : ''}
      `}
      style={{
        width: 'var(--tube-width, 68px)',
        height: 'var(--tube-height, 185px)',
        flexShrink: 0,
        transform: isFlying
          ? 'translateY(-60vh) scale(0.3)'
          : tiltTransform,
        opacity: isFlying ? 0 : isBlocked ? 0.72 : 1,
        transition: reduceMotion ? undefined : 'transform 0.35s ease, opacity 0.35s ease',
      }}
      aria-disabled={isBlocked || isCapped}
    >
      {/* Selected Indicator */}
      {isSelected && !isCapped && !isFlying && !isBlocked && (
        <div className={`absolute -top-10 flex flex-col items-center z-50 ${reduceMotion ? '' : 'animate-bounce'}`}>
          <div className="w-4 h-4 bg-gradient-to-br from-amber-200 via-yellow-400 to-amber-500 rounded-full shadow-[0_0_14px_#facc15] border border-white/70" />
          <div className="w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-t-[10px] border-t-amber-300 mt-1" />
        </div>
      )}

      {/* Target Preview Badge */}
      {preview && !isCapped && !isBlocked && (
        <div className={`absolute -top-10 z-50 flex flex-col items-center whitespace-nowrap pointer-events-none ${reduceMotion ? '' : 'animate-bounce-short'}`}>
          {preview.willComplete ? (
            <div className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-300 via-yellow-300 to-amber-400 text-slate-950 font-black text-[10px] shadow-[0_0_16px_rgba(250,204,21,0.65)] border border-white/70">
              ✦ 滿瓶封存！
            </div>
          ) : preview.isMix ? (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#090b18]/95 text-amber-100 font-bold text-[11px] shadow-[0_0_18px_rgba(251,191,36,0.4)] border border-amber-300/80 ring-2 ring-amber-400/25">
              <span
                className="w-3 h-3 rounded-full border border-white/90 shadow-sm inline-block shrink-0"
                style={{ backgroundColor: preview.resultingColor }}
              />
              <span>混色：{preview.mixFormula}</span>
            </div>
          ) : (
            <div className="px-2 py-0.5 rounded-full bg-gradient-to-r from-cyan-500 to-emerald-500 text-slate-950 font-black text-[10px] shadow-[0_0_12px_rgba(34,211,238,0.5)] border border-white/40 tabular-nums">
              +{preview.movedCount} 格
            </div>
          )}
          <div className={`w-0 h-0 border-l-[5px] border-l-transparent border-r-[5px] border-r-transparent border-t-[8px] mt-0.5 ${
            preview.willComplete ? 'border-t-amber-300' : preview.isMix ? 'border-t-amber-400' : 'border-t-cyan-400'
          }`} />
        </div>
      )}

      {/* Target fallback indicator when no preview object */}
      {isValidTarget && !preview && (
        <div className={`absolute -top-10 flex flex-col items-center z-50 opacity-85 ${reduceMotion ? '' : 'animate-bounce'}`}>
          <div className={`w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-t-[10px] ${isMixTarget ? 'border-t-amber-400' : 'border-t-cyan-300'}`} />
        </div>
      )}

      {/* Mix reaction particles and sparkles */}
      {isMixingFlash && !reduceMotion && (
        <>
          <div className="alchemy-swirl z-30" aria-hidden />
          <div className="absolute inset-0 z-30 pointer-events-none mix-spark rounded-b-[2.5rem]" aria-hidden />
        </>
      )}

      {/* Celebratory 4/4 Tube Completion: Dual Arcane Ring Burst + Golden Cork-Seal Sparkles */}
      {isCelebrating && !reduceMotion && (
        <div className="absolute inset-0 z-45 pointer-events-none" aria-hidden>
          <div className="absolute inset-0 bottle-celebrate-burst rounded-b-[2.5rem]" />
          <div className="mls-arcane-ring" />
          <div className="mls-arcane-ring-2" />
          {SEAL_SPARKLE_VECTORS.map((sp, i) => (
            <span
              key={i}
              className="mls-seal-sparkle"
              style={
                {
                  left: sp.left,
                  top: sp.top,
                  animationDelay: sp.delay,
                  '--sx': sp.sx,
                  '--sy': sp.sy,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      )}

      {/* Pour stream into target */}
      {isPouringTarget && !reduceMotion && (
        <div className="absolute -top-10 left-1/2 -translate-x-1/2 z-40 pointer-events-none flex flex-col items-center" aria-hidden>
          <div
            className="pour-stream"
            style={{
              background: `linear-gradient(180deg, #ffffff 0%, ${pourStreamColor || '#38bdf8'} 48%, ${pourStreamColor || '#38bdf8'}dd 100%)`,
              boxShadow: `0 0 18px ${pourStreamColor || '#38bdf8'}, 0 0 6px #ffffff`,
            }}
          />
          <div className="splash-ripple" style={{ borderColor: pourStreamColor || '#38bdf8' }} />
          <div className="splash-ripple-outer" />
        </div>
      )}

      {isBlocked && (
        <div className="absolute -top-6 z-40 w-full flex justify-center" aria-hidden>
          <div className="px-2 py-0.5 rounded-md bg-[#0b0e1f]/95 border border-amber-300/45 text-[10px] font-black text-amber-200 tracking-wider shadow-[0_0_10px_rgba(245,196,81,0.28)]">
            封鎖
          </div>
        </div>
      )}

      {/* Sculpted Golden Alchemist Cork-Seal on Completed Tube */}
      {isCapped && (
        <div className={`absolute -top-5 z-40 w-full flex justify-center ${reduceMotion ? '' : 'animate-drop-in'}`}>
          <div className="relative w-[82%] max-w-[56px] h-8 bg-gradient-to-b from-[#d6a34e] via-[#8c6239] to-[#4b331d] rounded-t-md rounded-b-lg shadow-[0_6px_16px_rgba(0,0,0,0.65),0_0_14px_rgba(245,196,81,0.45)] border border-amber-200/75 flex items-center justify-center overflow-hidden">
            {/* Molten-gold collar band */}
            <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-amber-200 via-yellow-100 to-amber-300" />
            <div className="absolute inset-x-1 bottom-1.5 h-[1.5px] bg-amber-300/55 rounded-full" />
            {!reduceMotion && <div className="absolute inset-0 mls-cork-shimmer pointer-events-none" />}
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-amber-100 drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)] relative z-10" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z" clipRule="evenodd" />
            </svg>
          </div>
        </div>
      )}

      {/* Borosilicate Flared Glass Rim Lip */}
      <div
        className={`w-[108%] h-[7px] -mb-[4px] rounded-full z-25 pointer-events-none border shadow-[0_2px_8px_rgba(0,0,0,0.45)] ${
          isCapped
            ? 'bg-gradient-to-r from-amber-300/45 via-amber-100/70 to-amber-300/45 border-amber-200/80'
            : isSelected
              ? 'bg-gradient-to-r from-cyan-300/35 via-white/65 to-amber-200/45 border-white/60'
              : 'bg-gradient-to-r from-white/20 via-white/45 to-white/15 border-white/40'
        }`}
        aria-hidden
      />

      {/* Main Borosilicate Glass Bottle Cylinder */}
      <div
        className={`
          relative w-full h-full overflow-hidden flex flex-col-reverse backdrop-blur-[3px] z-10
          rounded-b-[2.5rem] rounded-t-md border-[2.5px]
          ${reduceMotion ? '' : 'transition-colors duration-300'}
          ${frameClass(bottleSkin, isValidTarget, isMixTarget, isCapped)}
        `}
      >
        {/* Subtle Real Borosilicate Glass Micro-Texture */}
        <div
          className="absolute inset-0 pointer-events-none opacity-[0.09] mix-blend-screen bg-cover bg-center z-20"
          style={{ backgroundImage: `url("${glassTexUrl}")` }}
          aria-hidden
        />

        {/* Subtle Inner Tube Glow when Pure/Selected/Completed */}
        {(isCapped || isSelected) && topVisibleColor && (
          <div
            className="absolute inset-0 pointer-events-none opacity-25 z-5"
            style={{
              background: `radial-gradient(circle at 50% 60%, ${topVisibleColor} 0%, transparent 72%)`,
            }}
            aria-hidden
          />
        )}

        {/* Existing Liquid Layers */}
        {bottle.layers.map((layer, index) => {
          const isTopLayer = index === bottle.layers.length - 1;
          return (
            <div
              key={layer.id}
              className={`w-full relative border-b border-black/10 ${reduceMotion ? '' : 'transition-all duration-500 ease-in-out'} ${liquidSkin === 'shimmer' && !layer.isHidden && !reduceMotion ? 'liquid-shimmer' : ''}`}
              style={{
                height: `${layerHeight}%`,
                background: layer.isHidden
                  ? 'linear-gradient(180deg, #1e2235 0%, #111322 100%)'
                  : liquidBackground(layer.color, liquidSkin),
              }}
            >
              {/* Glowing Liquid Meniscus Wave & Specular Shimmer on Top Layer */}
              {isTopLayer && !layer.isHidden && (
                <div className="absolute -top-2 inset-x-0 h-3.5 overflow-hidden pointer-events-none z-10">
                  <svg viewBox="0 0 72 14" className="w-full h-full fill-current" style={{ color: layer.color }}>
                    <path d="M0,7 Q18,2 36,7 T72,7 L72,14 L0,14 Z" className={reduceMotion ? '' : 'animate-liquid-wave'} />
                  </svg>
                  {/* Luminous curved meniscus rim highlight */}
                  <div
                    className={`absolute top-[4px] inset-x-1.5 h-[2px] rounded-full ${reduceMotion ? 'bg-white/60' : 'mls-meniscus-shimmer'}`}
                    style={{ boxShadow: `0 0 8px ${layer.color}` }}
                  />
                </div>
              )}

              {/* Subtle Rising Bioluminescent Micro-Bubbles */}
              {!layer.isHidden && !reduceMotion && (
                <div
                  className={`absolute inset-0 overflow-hidden pointer-events-none ${
                    isBubbleActive ? 'opacity-70' : 'opacity-40'
                  }`}
                >
                  <span className="absolute bottom-1 left-[22%] w-1.5 h-1.5 rounded-full bg-white/85 shadow-[0_0_5px_rgba(255,255,255,0.8)] animate-bubble-1" />
                  <span className="absolute bottom-2 right-[24%] w-1 h-1 rounded-full bg-white/75 animate-bubble-2" />
                  <span className="absolute bottom-0 left-[52%] w-1 h-1 rounded-full bg-amber-100/75 animate-bubble-3" />
                  {isBubbleActive && (
                    <span className="absolute bottom-1 right-[42%] w-[3px] h-[3px] rounded-full bg-cyan-100/90 animate-bubble-4" />
                  )}
                </div>
              )}

              {/* Hidden Layer Arcane Fog Pattern */}
              {layer.isHidden && (
                <div className="w-full h-full relative overflow-hidden bg-[#14172a]">
                  <div
                    className="absolute inset-0 opacity-20"
                    style={{
                      backgroundImage:
                        'repeating-linear-gradient(45deg, rgba(245,196,81,0.35) 0, rgba(245,196,81,0.35) 6px, transparent 6px, transparent 14px)',
                    }}
                  />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="text-amber-200/75 font-black text-xl md:text-2xl select-none font-mono drop-shadow-[0_0_8px_rgba(245,196,81,0.45)]">
                      ?
                    </span>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {/* Ghost Projection Preview Layer */}
        {preview && previewLayersCount > 0 && !isCapped && !isBlocked && (
          <div
            className={`w-full relative border-2 border-dashed border-white/85 animate-ghost-pulse pointer-events-none z-15 ${reduceMotion ? '' : 'transition-all duration-300'}`}
            style={{
              height: `${previewHeight}%`,
              background: `linear-gradient(180deg, ${preview.resultingColor}95 0%, ${preview.resultingColor}38 100%)`,
              boxShadow: `inset 0 0 14px ${preview.resultingColor}88`,
            }}
          >
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-[10px] font-black text-white drop-shadow tabular-nums">
                {preview.isMix ? '✦' : `+${preview.movedCount}`}
              </span>
            </div>
          </div>
        )}

        {/* Cylindrical Inner Shadow + Bottom Liquid Caustic Glow */}
        <div
          className="absolute inset-0 rounded-b-[2.5rem] pointer-events-none z-18"
          style={{
            boxShadow: bottomVisibleColor
              ? `inset 0 -12px 22px rgba(0,0,0,0.32), inset 0 -4px 14px ${bottomVisibleColor}55`
              : 'inset 0 -10px 20px rgba(0,0,0,0.28)',
          }}
        />

        {isCapped && (
          <div className="absolute inset-0 bg-gradient-to-t from-amber-500/10 via-transparent to-amber-200/12 pointer-events-none z-20" />
        )}
        {isBlocked && (
          <div className="absolute inset-0 z-25 pointer-events-none bg-[repeating-linear-gradient(-45deg,rgba(4,6,14,0.48)_0,rgba(4,6,14,0.48)_6px,transparent_6px,transparent_12px)]" />
        )}
      </div>

      {/* Crisp Borosilicate Specular Vertical Glass Highlights & Caustic Rim */}
      <div
        className="absolute top-3 left-[6px] w-[2.5px] h-[84%] bg-gradient-to-b from-white/75 via-white/30 to-transparent rounded-full pointer-events-none z-25"
        aria-hidden
      />
      <div
        className="absolute top-3 left-[10px] w-[5px] h-[80%] bg-gradient-to-b from-white/22 via-white/8 to-transparent rounded-full pointer-events-none z-25 blur-[1.5px]"
        aria-hidden
      />
      <div
        className="absolute top-3 right-[5px] w-[1.5px] h-[84%] bg-gradient-to-b from-cyan-100/50 via-white/18 to-transparent rounded-full pointer-events-none z-25"
        aria-hidden
      />
      <div
        className="absolute bottom-2.5 left-3.5 right-3.5 h-3.5 bg-gradient-to-t from-white/28 to-transparent rounded-full pointer-events-none z-25 blur-[4px]"
        aria-hidden
      />

      {/* Numeric Shortcut Key Badge */}
      {(keyBadge != null || tubeNumber != null) && (
        <div className="absolute -bottom-5 z-20 flex items-center justify-center pointer-events-none">
          <span
            className={`
              px-1.5 py-0.5 rounded-full font-mono text-[9px] font-black border transition-all duration-200 tabular-nums
              ${
                isSelected
                  ? 'bg-gradient-to-r from-amber-300 to-yellow-400 text-slate-950 border-white shadow-[0_0_12px_rgba(250,204,21,0.9)] scale-110'
                  : isValidTarget
                    ? isMixTarget
                      ? 'bg-amber-500 text-slate-950 border-amber-200 shadow-[0_0_10px_rgba(245,158,11,0.85)] scale-105'
                      : 'bg-cyan-400 text-slate-950 border-cyan-100 shadow-[0_0_10px_rgba(34,211,238,0.85)] scale-105'
                    : isHinted
                      ? 'bg-amber-400 text-slate-950 border-white shadow-[0_0_10px_rgba(251,191,36,0.9)] scale-105'
                      : isCapped
                        ? 'bg-amber-500/25 text-amber-200 border-amber-300/50'
                        : 'bg-[#080a16]/85 text-slate-200/80 border-amber-300/25'
              }
            `}
          >
            {keyBadge ?? tubeNumber}
          </span>
        </div>
      )}
    </div>
  );
};
