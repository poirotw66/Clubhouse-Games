import { TOWER_DEFS } from './constants.ts';
import type { Enemy, Projectile, ScorchDecal, ShatterDebris, SoundEvent, Tower } from './types.ts';

export function distance2D(x1: number, y1: number, x2: number, y2: number): number {
  const dx = x1 - x2;
  const dy = y1 - y2;
  return Math.sqrt(dx * dx + dy * dy);
}

export function distance3D(
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
): number {
  const dx = x1 - x2;
  const dy = y1 - y2;
  const dz = z1 - z2;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * Calculates raw and armor-adjusted damage based on tower and enemy archetypes.
 * Armored Golems resist crossbow bolts (high armor), but coil lightning ignores armor and deals 1.8x bonus damage!
 */
export function calculateDamage(
  towerType: 'crossbow' | 'mortar' | 'coil',
  baseDamage: number,
  enemy: Enemy,
): number {
  if (towerType === 'crossbow') {
    // Physical bolt reduced by armor
    const netMultiplier = Math.max(0.15, 1.0 - enemy.armor);
    return Math.round(baseDamage * netMultiplier);
  } else if (towerType === 'mortar') {
    // High explosive shell: ignores half of armor
    const netMultiplier = Math.max(0.3, 1.0 - enemy.armor * 0.5);
    return Math.round(baseDamage * netMultiplier);
  } else if (towerType === 'coil') {
    // Arc lightning: ignores armor completely! Deals 1.8x bonus damage vs Armored Golems!
    if (enemy.type === 'golem') {
      return Math.round(baseDamage * 1.8);
    }
    return baseDamage;
  }
  return baseDamage;
}

/**
 * Selects best target for a tower based on range, air capability, and proximity to exit.
 */
export function findTargetForTower(tower: Tower, enemies: Enemy[]): Enemy | null {
  const def = TOWER_DEFS[tower.type];
  let bestTarget: Enemy | null = null;
  let highestProgress = -1;

  for (const enemy of enemies) {
    if (enemy.hp <= 0) continue;
    if (enemy.isAir && !def.canHitAir) continue;

    const dist = distance2D(tower.x, tower.y, enemy.x, enemy.y);
    if (dist <= tower.range) {
      // Prioritize enemies closest to the exit (highest progress)
      if (enemy.progress > highestProgress) {
        highestProgress = enemy.progress;
        bestTarget = enemy;
      }
    }
  }

  return bestTarget;
}

/**
 * Fires a projectile from tower toward target enemy.
 */
export function fireTower(
  tower: Tower,
  target: Enemy,
  enemies: Enemy[],
  soundEvents: SoundEvent[],
): { projectile?: Projectile; rotation: number } {
  const def = TOWER_DEFS[tower.type];
  const dx = target.x - tower.x;
  const dy = target.y - tower.y;
  const rotation = Math.atan2(dy, dx);

  const rawDamage = tower.damage;

  if (tower.type === 'crossbow') {
    soundEvents.push({ type: 'bolt', x: tower.x, y: tower.y });
    const projectile: Projectile = {
      id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: 'bolt',
      sourceX: tower.x,
      sourceY: tower.y,
      sourceZ: 0.6,
      currentX: tower.x,
      currentY: tower.y,
      currentZ: 0.6,
      targetX: target.x,
      targetY: target.y,
      targetZ: target.z,
      targetEnemyId: target.id,
      damage: rawDamage,
      splashRadius: 0,
      progress: 0,
      speed: 12.0, // High speed bolt
      arcHeight: 0,
    };
    return { projectile, rotation };
  } else if (tower.type === 'mortar') {
    soundEvents.push({ type: 'mortar_fire', x: tower.x, y: tower.y });
    const projectile: Projectile = {
      id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: 'mortar_shell',
      sourceX: tower.x,
      sourceY: tower.y,
      sourceZ: 0.7,
      currentX: tower.x,
      currentY: tower.y,
      currentZ: 0.7,
      targetX: target.x,
      targetY: target.y,
      targetZ: 0,
      targetEnemyId: null, // Mortar targets location, splash hits area!
      damage: rawDamage,
      splashRadius: def.splashRadius,
      progress: 0,
      speed: 3.5, // Parabolic shell
      arcHeight: 2.8,
    };
    return { projectile, rotation };
  } else if (tower.type === 'coil') {
    // Chain lightning fires instantly and arcs across nearby targets
    soundEvents.push({ type: 'lightning', x: tower.x, y: tower.y });
    const maxChains = def.chainTargets?.[tower.level - 1] ?? 3;
    const hitList: Enemy[] = [target];
    const hitIds = new Set<string>([target.id]);

    let lastHit = target;
    for (let c = 1; c < maxChains; c++) {
      let nextTarget: Enemy | null = null;
      let closestDist = 2.8;

      for (const candidate of enemies) {
        if (candidate.hp <= 0 || hitIds.has(candidate.id)) continue;
        const dist = distance2D(lastHit.x, lastHit.y, candidate.x, candidate.y);
        if (dist < closestDist) {
          closestDist = dist;
          nextTarget = candidate;
        }
      }

      if (nextTarget) {
        hitList.push(nextTarget);
        hitIds.add(nextTarget.id);
        lastHit = nextTarget;
      } else {
        break;
      }
    }

    const branches: { fromX: number; fromY: number; fromZ: number; toX: number; toY: number; toZ: number }[] = [];
    branches.push({
      fromX: tower.x,
      fromY: tower.y,
      fromZ: 1.0,
      toX: target.x,
      toY: target.y,
      toZ: target.z + 0.3,
    });

    for (let i = 0; i < hitList.length - 1; i++) {
      branches.push({
        fromX: hitList[i].x,
        fromY: hitList[i].y,
        fromZ: hitList[i].z + 0.3,
        toX: hitList[i + 1].x,
        toY: hitList[i + 1].y,
        toZ: hitList[i + 1].z + 0.3,
      });
    }

    // Apply damage to all chain targets immediately
    for (const enemy of hitList) {
      const dmg = calculateDamage('coil', rawDamage, enemy);
      enemy.hp -= dmg;
      enemy.hitFlashTime = 0.15;
      tower.totalDamage += dmg;
    }

    const projectile: Projectile = {
      id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: 'chain_lightning',
      sourceX: tower.x,
      sourceY: tower.y,
      sourceZ: 1.0,
      currentX: target.x,
      currentY: target.y,
      currentZ: target.z,
      targetX: target.x,
      targetY: target.y,
      targetZ: target.z,
      targetEnemyId: target.id,
      damage: rawDamage,
      splashRadius: 0,
      progress: 0,
      speed: 1,
      arcHeight: 0,
      targetsHit: Array.from(hitIds),
      branches,
      lifetime: 0.22, // Visible lightning flash duration
    };

    return { projectile, rotation };
  }

  return { rotation };
}

/**
 * Creates 3D shatter debris cubes when an enemy is destroyed.
 */
export function spawnShatterDebris(enemy: Enemy): ShatterDebris[] {
  const count = enemy.isBoss ? 24 : 8;
  const debrisList: ShatterDebris[] = [];

  const color =
    enemy.type === 'grunt'
      ? '#e2e8f0'
      : enemy.type === 'runner'
        ? '#38bdf8'
        : enemy.type === 'golem'
          ? '#94a3b8'
          : enemy.type === 'gargoyle'
            ? '#a855f7'
            : '#f97316';

  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 1.5 + Math.random() * 3.5;
    debrisList.push({
      id: `deb_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      x: enemy.x + (Math.random() - 0.5) * 0.4,
      y: enemy.y + (Math.random() - 0.5) * 0.4,
      z: enemy.z + 0.2 + Math.random() * 0.4,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      vz: 2.0 + Math.random() * 3.0,
      color,
      size: (enemy.isBoss ? 0.18 : 0.1) + Math.random() * 0.08,
      age: 0,
      maxAge: 0.8 + Math.random() * 0.5,
    });
  }

  return debrisList;
}

/**
 * Creates a scorch mark decal on ground for mortar explosions.
 */
export function createScorchDecal(x: number, y: number, radius: number): ScorchDecal {
  return {
    id: `scorch_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    x,
    y,
    size: radius * 1.2,
    age: 0,
    maxAge: 12.0, // Fades over 12 seconds
  };
}
