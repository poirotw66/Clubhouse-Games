import { DIFFICULTY } from './difficulty.ts';
import { canBatContact } from './hitting.ts';
import {
  applyBallDrag,
  applyPitchFlight,
  initialPitchVelocity,
  moveBall,
  MOUND,
  PLATE_Y,
  type BallVector,
} from './pitching.ts';

export type PracticePitch = 'fastball' | 'changeup';
export type PracticeMode = PracticePitch | 'mixed';
export type TimingGuess = 'early' | 'late';

export const WINDUP_MS = 500;
const STEP_SECONDS = 1 / 240;
const STEP_MS = STEP_SECONDS * 1000;
const AFTER_PLATE_MS = 320;

function createDelivery(pitch: PracticePitch) {
  const velocity = initialPitchVelocity(pitch, 'center');
  const ball = { ...MOUND };
  const samples: BallVector[] = [{ ...ball }];
  let plateMs = 0;

  for (let step = 1; plateMs === 0 || step * STEP_MS <= plateMs + AFTER_PLATE_MS + STEP_MS; step++) {
    const previousY = ball.y;
    applyBallDrag(velocity, STEP_SECONDS);
    applyPitchFlight(velocity, pitch, step * STEP_SECONDS, STEP_SECONDS, 0);
    moveBall(ball, velocity, STEP_SECONDS);
    samples.push({ ...ball });

    if (plateMs === 0 && ball.y >= PLATE_Y) {
      const crossing = (PLATE_Y - previousY) / (ball.y - previousY);
      plateMs = (step - 1 + crossing) * STEP_MS;
    }
  }

  return { pitch, samples, plateMs: WINDUP_MS + plateMs, endMs: WINDUP_MS + plateMs + AFTER_PLATE_MS };
}

export type PracticeDelivery = ReturnType<typeof createDelivery>;

const deliveries = {
  fastball: createDelivery('fastball'),
  changeup: createDelivery('changeup'),
};

export const PRACTICE_TIMELINE_MS = Math.ceil(deliveries.changeup.endMs / 500) * 500;

export function practiceDelivery(mode: PracticeMode, random: () => number = Math.random): PracticeDelivery {
  if (mode !== 'mixed') return deliveries[mode];
  return random() < 0.5 ? deliveries.fastball : deliveries.changeup;
}

export function practiceBallAt(delivery: PracticeDelivery, elapsedMs: number): BallVector | null {
  if (elapsedMs < WINDUP_MS || elapsedMs > delivery.endMs) return null;
  const index = (elapsedMs - WINDUP_MS) / STEP_MS;
  const sample = Math.floor(index);
  const from = delivery.samples[sample];
  const to = delivery.samples[sample + 1] ?? from;
  const progress = index - sample;
  return {
    x: from.x + (to.x - from.x) * progress,
    y: from.y + (to.y - from.y) * progress,
    z: from.z + (to.z - from.z) * progress,
  };
}

export type PracticeResult =
  | { kind: 'take'; delivery: PracticeDelivery }
  | { kind: 'swing'; delivery: PracticeDelivery; swingMs: number; deltaMs: number; contact: boolean };

export function practiceResult(delivery: PracticeDelivery, swingMs: number | null): PracticeResult {
  if (swingMs === null || swingMs < 0 || swingMs > delivery.endMs) return { kind: 'take', delivery };
  const ball = practiceBallAt(delivery, swingMs);
  return {
    kind: 'swing',
    delivery,
    swingMs,
    deltaMs: Math.round(swingMs - delivery.plateMs),
    contact: ball !== null && canBatContact(ball, DIFFICULTY.normal.hitRadius),
  };
}

export function practiceImprovement(first: PracticeResult, retry: PracticeResult): number | null {
  if (first.kind !== 'swing' || retry.kind !== 'swing' || first.delivery !== retry.delivery) return null;
  return Math.abs(first.deltaMs) - Math.abs(retry.deltaMs);
}
