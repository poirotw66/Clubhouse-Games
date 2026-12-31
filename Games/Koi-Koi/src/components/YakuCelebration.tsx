import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { resolvePublicAsset } from '../assetUrl';

export type CelebrationKind = 'yaku' | 'koikoi' | 'shobu';

export interface YakuCelebrationPayload {
  kind?: CelebrationKind;
  names: string[];
  yakuId?: string;
  /** Total mon score when the yaku or shobu is announced. */
  points?: number;
  /** Optional speaker/subtitle line for Koi-Koi or Shobu callouts. */
  subtitle?: string;
  /** True when at least one yaku was newly unlocked in the codex. */
  isNewUnlock: boolean;
}

const YAKU_BANNER_IDS = new Set([
  'gokou',
  'shikou',
  'ame_shikou',
  'sankou',
  'ino_shika_cho',
  'hanami_zake',
  'tsukimi_zake',
  'akatan',
  'aotan',
]);

const YAKU_CALLOUT_META: Record<string, { kanji: string; romaji: string }> = {
  gokou: { kanji: '五光', romaji: 'GOKŌ · FIVE BRIGHTS' },
  shikou: { kanji: '四光', romaji: 'SHIKŌ · FOUR BRIGHTS' },
  ame_shikou: { kanji: '雨四光', romaji: 'AME-SHIKŌ · RAINY FOUR BRIGHTS' },
  sankou: { kanji: '三光', romaji: 'SANKŌ · THREE BRIGHTS' },
  ino_shika_cho: { kanji: '豬鹿蝶', romaji: 'INO-SHIKA-CHŌ · BOAR DEER BUTTERFLY' },
  hanami_zake: { kanji: '花見酒', romaji: 'HANAMI-ZAKE · CHERRY BLOSSOM SAKE' },
  tsukimi_zake: { kanji: '月見酒', romaji: 'TSUKIMI-ZAKE · MOON VIEWING SAKE' },
  akatan: { kanji: '赤短', romaji: 'AKATAN · RED POETRY RIBBONS' },
  aotan: { kanji: '青短', romaji: 'AOTAN · BLUE RIBBONS' },
  tane: { kanji: '種', romaji: 'TANE · ANIMALS & TREASURES' },
  tanzaku: { kanji: '短冊', romaji: 'TANZAKU · POETRY RIBBONS' },
  kasu: { kanji: '菓子', romaji: 'KASU · PLAINS COLLECTION' },
};

interface ShimmerParticle {
  kind: 'petal' | 'gold';
  left: string;
  top: string;
  size: number;
  tx: string;
  ty: string;
  rot: string;
  delay: string;
}

const SHIMMER_PARTICLES: ShimmerParticle[] = [
  { kind: 'petal', left: '12%', top: '58%', size: 11, tx: '-46px', ty: '-58px', rot: '140deg', delay: '0ms' },
  { kind: 'gold', left: '18%', top: '42%', size: 7, tx: '-34px', ty: '-44px', rot: '210deg', delay: '60ms' },
  { kind: 'petal', left: '25%', top: '65%', size: 10, tx: '-22px', ty: '-66px', rot: '-125deg', delay: '110ms' },
  { kind: 'gold', left: '33%', top: '36%', size: 8, tx: '-16px', ty: '-52px', rot: '190deg', delay: '40ms' },
  { kind: 'petal', left: '42%', top: '60%', size: 12, tx: '18px', ty: '-70px', rot: '165deg', delay: '90ms' },
  { kind: 'gold', left: '49%', top: '32%', size: 6, tx: '-10px', ty: '-48px', rot: '-210deg', delay: '20ms' },
  { kind: 'petal', left: '57%', top: '62%', size: 11, tx: '28px', ty: '-64px', rot: '-150deg', delay: '130ms' },
  { kind: 'gold', left: '64%', top: '38%', size: 8, tx: '24px', ty: '-56px', rot: '230deg', delay: '75ms' },
  { kind: 'petal', left: '72%', top: '55%', size: 10, tx: '38px', ty: '-60px', rot: '185deg', delay: '50ms' },
  { kind: 'gold', left: '79%', top: '44%', size: 7, tx: '42px', ty: '-46px', rot: '-195deg', delay: '120ms' },
  { kind: 'petal', left: '86%', top: '60%', size: 12, tx: '52px', ty: '-54px', rot: '155deg', delay: '85ms' },
  { kind: 'gold', left: '28%', top: '52%', size: 6, tx: '-40px', ty: '28px', rot: '170deg', delay: '150ms' },
  { kind: 'petal', left: '68%', top: '50%', size: 9, tx: '46px', ty: '24px', rot: '-140deg', delay: '140ms' },
  { kind: 'gold', left: '52%', top: '54%', size: 7, tx: '6px', ty: '34px', rot: '260deg', delay: '100ms' },
];

interface YakuCelebrationProps {
  payload: YakuCelebrationPayload | null;
  onDone: () => void;
}

/**
 * Dramatic Gold-Leaf Brush Banner & Sakura/Gold Petal Shimmer cut-in for iconic
 * Yaku completions and Koi-Koi / Shobu declarations. Respects prefers-reduced-motion.
 */
export const YakuCelebration: React.FC<YakuCelebrationProps> = ({ payload, onDone }) => {
  const reduceMotion = useReducedMotion();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!payload) {
      setVisible(false);
      return;
    }
    setVisible(true);
    const isDecisionCallout = payload.kind === 'koikoi' || payload.kind === 'shobu';
    const ms = reduceMotion ? 900 : isDecisionCallout ? 1350 : 1900;
    const id = window.setTimeout(() => {
      setVisible(false);
      onDone();
    }, ms);
    return () => window.clearTimeout(id);
  }, [payload, onDone, reduceMotion]);

  const kind: CelebrationKind = payload?.kind ?? 'yaku';
  const hasBanner = kind === 'yaku' && Boolean(payload?.yakuId && YAKU_BANNER_IDS.has(payload.yakuId));
  const bannerUrl =
    hasBanner && payload?.yakuId
      ? resolvePublicAsset(`textures/yaku/${payload.yakuId}.jpg`)
      : null;
  const meta = payload?.yakuId ? YAKU_CALLOUT_META[payload.yakuId] : undefined;

  const headline =
    kind === 'koikoi'
      ? '來來！'
      : kind === 'shobu'
        ? '勝負！'
        : meta?.kanji ?? payload?.names[0]?.split(' (')[0] ?? '役成';

  const romaji =
    kind === 'koikoi'
      ? 'KOI-KOI · 戰局再啟'
      : kind === 'shobu'
        ? 'SHŌBU · 落袋結算'
        : meta?.romaji ?? 'YAKU COMPLETE';

  const sealText =
    kind === 'koikoi'
      ? '來來'
      : kind === 'shobu'
        ? '勝負'
        : payload?.isNewUnlock
          ? '新解鎖'
          : '役成';

  const bannerModifier =
    kind === 'koikoi'
      ? 'kk-brush-banner--koikoi'
      : kind === 'shobu'
        ? 'kk-brush-banner--shobu'
        : '';

  return (
    <AnimatePresence>
      {visible && payload && (
        <motion.div
          className="pointer-events-none fixed inset-x-0 top-[14%] sm:top-[16%] z-[60] flex flex-col items-center justify-center px-3"
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 20, scale: 0.94 }}
          animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -14, scale: 0.97 }}
          transition={{ duration: reduceMotion ? 0.18 : 0.36, ease: [0.22, 1, 0.36, 1] }}
          role="status"
          aria-live="polite"
        >
          <div className="relative w-full max-w-2xl flex flex-col items-center">
            {/* Sakura & Gold-Leaf Petal Shimmer (disabled when prefers-reduced-motion) */}
            {!reduceMotion && (
              <div className="pointer-events-none absolute -inset-x-6 -inset-y-8 overflow-visible" aria-hidden="true">
                {SHIMMER_PARTICLES.map((p, idx) => (
                  <span
                    key={idx}
                    className={p.kind === 'petal' ? 'kk-sakura-shimmer-petal' : 'kk-gold-shimmer-flake'}
                    style={
                      {
                        left: p.left,
                        top: p.top,
                        width: `${p.size}px`,
                        height: `${p.kind === 'petal' ? Math.round(p.size * 1.4) : p.size}px`,
                        animationDelay: p.delay,
                        '--tx': p.tx,
                        '--ty': p.ty,
                        '--rot': p.rot,
                      } as React.CSSProperties
                    }
                  />
                ))}
              </div>
            )}

            {/* Dramatic Gold-Leaf Brush Banner */}
            <div className={`kk-brush-banner ${bannerModifier} yaku-celebrate-burst w-full rounded-2xl px-4 py-3.5 sm:px-7 sm:py-4`}>
              {!reduceMotion && <div className="kk-gold-shimmer-sweep" aria-hidden="true" />}

              {/* Brush stroke SVG top & bottom gold hairline flourishes */}
              <svg
                className="pointer-events-none absolute inset-x-0 top-0 h-2 w-full opacity-75"
                viewBox="0 0 600 8"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path d="M0 4 Q150 0 300 3.5 T600 4" fill="none" stroke="#fde047" strokeWidth="1.5" />
              </svg>

              <div className={`relative z-10 flex items-center justify-center gap-4 sm:gap-6 ${bannerUrl ? 'flex-col sm:flex-row' : 'flex-col text-center'}`}>
                {bannerUrl && (
                  <div className="relative w-full sm:w-56 shrink-0 overflow-hidden rounded-xl border-2 border-gold/85 shadow-[0_8px_28px_rgba(0,0,0,0.75)] bg-lacquer">
                    <img
                      src={bannerUrl}
                      alt={payload.names.join(' · ')}
                      className="w-full h-24 sm:h-28 object-cover block"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-gold/10" />
                  </div>
                )}

                <div className={`flex flex-col ${bannerUrl ? 'items-center sm:items-start text-center sm:text-left' : 'items-center text-center'}`}>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="kk-hanko-seal text-[11px]">{sealText}</span>
                    <span className="text-[10px] sm:text-[11px] font-semibold tracking-[0.22em] text-gold-light/90 uppercase">
                      {romaji}
                    </span>
                  </div>

                  <div className="flex items-baseline gap-3 flex-wrap justify-center sm:justify-start">
                    <p className="kk-gold-text-foil font-display text-3xl sm:text-4xl font-extrabold tracking-[0.14em] leading-tight">
                      {headline}
                    </p>
                    {payload.points !== undefined && payload.points > 0 && (
                      <span className="kk-num inline-flex items-baseline gap-0.5 rounded-full border border-gold/60 bg-gold/15 px-2.5 py-0.5 font-display text-sm sm:text-base font-bold text-gold-light shadow-sm">
                        {payload.points}
                        <span className="text-[11px] font-medium text-cream/85">文</span>
                      </span>
                    )}
                  </div>

                  {(payload.subtitle || payload.names.length > 0) && (
                    <p className="mt-1 text-xs sm:text-sm text-cream/90 font-medium tracking-wide">
                      {payload.subtitle ?? payload.names.join(' ＋ ')}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
