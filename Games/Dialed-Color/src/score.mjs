/**
 * Score from HSL distance: identical colors → 999; farther → lower.
 * dh is circular on the hue wheel (0–360), normalized by 180.
 * Euclidean distance across 3D normalized HSL (dh, ds, dl) is divided by Math.sqrt(3)
 * so distance stays bounded within [0, 1] and smoothly approaches 0 at opposite extremes.
 */

/** @typedef {{ h: number, s: number, l: number }} Color */

/**
 * @param {Color} c1
 * @param {Color} c2
 */
export function hueDelta(c1, c2) {
  return Math.min(Math.abs(c1.h - c2.h), 360 - Math.abs(c1.h - c2.h));
}

/** Chroma fades near shared black and white endpoints. */
function chromaVisibility(c1, c2) {
  const fromBlack = Math.max(c1.l, c2.l);
  const fromWhite = 100 - Math.min(c1.l, c2.l);
  return Math.pow(Math.min(1, Math.min(fromBlack, fromWhite) / 10), 1.5);
}

export function perceptualHueWeight(c1, c2) {
  const saturation = Math.min(1, Math.max(c1.s, c2.s) / 20);
  return Math.pow(saturation, 1.5) * chromaVisibility(c1, c2);
}

/**
 * @param {Color} c1
 * @param {Color} c2
 */
export function distanceComponents(c1, c2) {
  const dh = hueDelta(c1, c2) / 180;
  const ds = Math.abs(c1.s - c2.s) / 100;
  const dl = Math.abs(c1.l - c2.l) / 100;
  const hueWeight = perceptualHueWeight(c1, c2);
  const effectiveDh = dh * hueWeight;
  const effectiveDs = ds * chromaVisibility(c1, c2);
  const distance = Math.min(1, Math.sqrt((effectiveDh * effectiveDh + effectiveDs * effectiveDs + dl * dl) / 3));
  return {
    hueNorm: dh,
    effectiveHueNorm: effectiveDh,
    hueWeight,
    satNorm: ds,
    effectiveSatNorm: effectiveDs,
    lightNorm: dl,
    hueDeg: hueDelta(c1, c2),
    satPct: Math.abs(c1.s - c2.s),
    lightPct: Math.abs(c1.l - c2.l),
    distance,
  };
}

/**
 * @param {Color} c1
 * @param {Color} c2
 */
export function calculateScore(c1, c2) {
  const { distance } = distanceComponents(c1, c2);
  return Math.max(0, Math.min(999, Math.floor(999 * (1 - distance))));
}

/** Recommend the change that addresses the largest visible part of the error. */
export function calibrationHint(target, guess) {
  const d = distanceComponents(target, guess);
  if (d.distance === 0) return { axis: null, text: '兩色已吻合，可以換一個新目標。' };
  if (d.lightNorm >= Math.max(d.effectiveHueNorm, d.effectiveSatNorm)) {
    return { axis: 'l', text: target.l > guess.l ? '猜色偏暗，先提高明度。' : '猜色偏亮，先降低明度。' };
  }
  if (d.effectiveSatNorm >= d.effectiveHueNorm) {
    return { axis: 's', text: target.s > guess.s ? '猜色偏灰，先提高飽和度。' : '猜色太鮮豔，先降低飽和度。' };
  }
  const forward = (target.h - guess.h + 360) % 360;
  return { axis: 'h', text: forward <= 180 ? '先調高色相角度，經過 360° 可從 0° 接續。' : '先調低色相角度，經過 0° 可從 360° 接續。' };
}

/** Wordle-style emoji band for a 0–999 score. */
export function scoreEmoji(score) {
  if (score >= 900) return '🟩';
  if (score >= 750) return '🟨';
  if (score >= 550) return '🟧';
  return '⬛';
}

export function scoreBandLabel(score) {
  if (score >= 900) return '精準';
  if (score >= 750) return '不錯';
  if (score >= 550) return '尚可';
  return '偏離';
}

/** Accuracy percent from average score (0–999 → 0–100). */
export function scoreToAccuracy(score) {
  return Math.round((score / 999) * 100);
}

export const MAX_PEEKS_PER_RUN = 1;
export const PEEK_PENALTY = 150;

/** Apply score penalty when the player used a peek hint on this round. */
export function applyPeekPenalty(score, usedPeek) {
  if (!usedPeek) return score;
  return Math.max(0, score - PEEK_PENALTY);
}
