/**
 * Collision profile for obstacles — drives jump / dash reading.
 * - solid: must lane-change or absorb with shield; dash i-frames do NOT bypass solid obstacles
 * - jumpable: cleared while airborne
 * - slideable: cleared while dashing (low profile)
 */

export type ObstacleKind =
  | 'barrier'
  | 'cone'
  | 'drone'
  | 'lowBarrier'
  | 'highGate'
  | 'slideBar'
  | 'sweepDrone'
  | 'traffic';

export type CollisionProfile = 'solid' | 'jumpable' | 'slideable';

export function collisionProfile(kind: ObstacleKind): CollisionProfile {
  switch (kind) {
    case 'cone':
    case 'lowBarrier':
      return 'jumpable';
    case 'slideBar':
      return 'slideable';
    case 'barrier':
    case 'highGate':
    case 'drone':
    case 'sweepDrone':
    case 'traffic':
    default:
      return 'solid';
  }
}

/**
 * Whether dash i-frames can bypass the obstacle.
 * Dash i-frames can clear low hazards, but strictly cannot bypass solid obstacles
 * (barrier, highGate, drone, sweepDrone, traffic). Solid obstacles require lane change or shield.
 */
export function dashCanBypassObstacle(kind: ObstacleKind): boolean {
  return collisionProfile(kind) !== 'solid';
}

/** Whether a mid-air fast-fall slam shockwave shatters the obstacle. */
export function isSmashableBySlam(kind: ObstacleKind): boolean {
  return collisionProfile(kind) === 'jumpable';
}

export function canClearObstacle(
  kind: ObstacleKind,
  action: { jumping?: boolean; dashing?: boolean },
): boolean {
  const profile = collisionProfile(kind);
  if (profile === 'jumpable' && action.jumping) return true;
  if (profile === 'slideable' && action.dashing) return true;
  return false;
}

export function hitsObstacle(
  kind: ObstacleKind,
  action: { jumping?: boolean; dashing?: boolean },
): boolean {
  return !canClearObstacle(kind, action);
}

export function pickObstacleKind(rng: () => number, progress: number): ObstacleKind {
  const roll = rng();
  // Later distance introduces more profile variety so players must read ahead.
  if (progress < 0.2) {
    if (roll < 0.4) return 'cone';
    if (roll < 0.7) return 'barrier';
    return 'drone';
  }
  if (progress < 0.45) {
    if (roll < 0.22) return 'cone';
    if (roll < 0.4) return 'lowBarrier';
    if (roll < 0.55) return 'slideBar';
    if (roll < 0.78) return 'barrier';
    return 'drone';
  }
  if (roll < 0.14) return 'cone';
  if (roll < 0.28) return 'lowBarrier';
  if (roll < 0.42) return 'slideBar';
  if (roll < 0.55) return 'highGate';
  if (roll < 0.78) return 'barrier';
  return 'drone';
}
