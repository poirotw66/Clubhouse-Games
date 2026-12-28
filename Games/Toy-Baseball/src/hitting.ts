/**
 * Contact resolution: timing + swing direction → launch vector + quality.
 * Uses injected RNG so checks stay deterministic.
 */

import { MOUND, PLATE_Y, type BallVector, type PitchLoc } from './pitching.ts';
import type { Rng } from './rng.ts';

export type SwingDir = 'left' | 'center' | 'right';
export type SwingMode = 'normal' | 'power' | 'contact';

export function contactRadiusForMode(
  baseRadius: number,
  mode: SwingMode = 'normal',
  onFire = false,
): number {
  const modeMul = mode === 'power' ? 0.86 : mode === 'contact' ? 1.24 : 1;
  return baseRadius * modeMul * (onFire ? 1.12 : 1);
}

export function canBatContact(ball: BallVector, radius: number): boolean {
  return Math.hypot(ball.x - MOUND.x, ball.y - PLATE_Y) < radius;
}

export interface HitLaunch {
  vel: { x: number; y: number; z: number };
  contactQuality: number;
  /** Peak height hint for flight-time estimate. */
  peakZ: number;
}

/**
 * Convert plate contact into a batted-ball launch.
 * `swingTime` is plate-relative timing error: 0 = ball at the plate,
 * negative = early, positive = late. Matching swingDir to pitchLoc
 * rewards gap aiming; timing drives power and launch angle.
 */
export function computeHitLaunch(opts: {
  swingTime: number;
  swingDir: SwingDir;
  pitchLoc: PitchLoc | null;
  rng: Rng;
  swingMode?: SwingMode;
  onFire?: boolean;
}): HitLaunch {
  const {
    swingTime,
    swingDir,
    pitchLoc,
    rng,
    swingMode = 'normal',
    onFire = false,
  } = opts;

  let dirBias = 0;
  if (swingDir === 'left') dirBias = -0.48;
  if (swingDir === 'right') dirBias = 0.48;

  const locMatch = pitchLoc && swingDir === pitchLoc ? 0.12 : 0;
  // Slight early bias feels better than late (classic arcade bat sweet spot).
  const timing = swingTime + 0.03;
  const angleOffset = timing * 4.2 + dirBias + (rng() - 0.5) * 0.07;
  // Wider sweet spot (~±0.18) so "swing when it's near" still plays.
  const timingSlope =
    swingMode === 'power' ? 3.8 : swingMode === 'contact' ? 2.4 : 3.2;
  const powerFloor = swingMode === 'contact' ? 0.24 : 0.12;
  const powerFactor = Math.max(powerFloor, 1 - Math.abs(timing) * timingSlope);
  const jitter = rng() * 0.1;
  let hitScore = Math.min(1, powerFactor * 0.8 + jitter + locMatch);
  if (swingMode === 'power' && Math.abs(timing) < 0.12) {
    hitScore = Math.min(1, hitScore + 0.08);
  }
  if (onFire) {
    hitScore = Math.min(1, hitScore + 0.06);
  }

  // Enough carry that perfect contact can clear ~FENCE_DIST; weak stays short.
  let speed = 360 + hitScore * 520;
  const baseAngle = -Math.PI / 2;
  const finalAngle = baseAngle + angleOffset;
  let vz = 110 + hitScore * 310;

  if (swingMode === 'power') {
    speed *= 1.14;
    vz *= 1.18;
  } else if (swingMode === 'contact') {
    speed *= 0.9;
    vz *= 0.86;
  }
  if (onFire) {
    speed *= 1.06;
    vz *= 1.05;
  }

  return {
    vel: {
      x: Math.cos(finalAngle) * speed,
      y: Math.sin(finalAngle) * speed,
      z: vz,
    },
    contactQuality: hitScore,
    peakZ: vz * 0.55,
  };
}
