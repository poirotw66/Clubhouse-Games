import { GRID_H, GRID_W, TOWER_DEFS } from './constants.ts';
import type {
  Enemy,
  Footman,
  GameState,
  Projectile,
  ScorchDecal,
  ShatterDebris,
  SoundEvent,
  Tower,
  TowerType,
} from './types.ts';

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
  towerType: TowerType,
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
  } else if (towerType === 'guard') {
    // Armored footman melee strike
    const netMultiplier = Math.max(0.25, 1.0 - enemy.armor * 0.6);
    return Math.round(baseDamage * netMultiplier);
  }
  return baseDamage;
}

/**
 * Selects best target for a tower based on range, air capability, and proximity to exit.
 */
export function findTargetForTower(tower: Tower, enemies: Enemy[]): Enemy | null {
  if (tower.type === 'guard') {
    // Guard posts deploy melee footmen rather than firing ranged projectiles
    return null;
  }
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
            : enemy.type === 'scarab'
              ? '#eab308'
              : enemy.type === 'spider'
                ? '#4ade80'
                : enemy.type === 'necromancer'
                  ? '#c084fc'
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

/**
 * Creates 2 armored clockwork footmen for a newly built Guard Post.
 * Footmen station on adjacent walkable path tiles.
 */
export function createFootmenForTower(tower: Tower, occupancy: boolean[][]): Footman[] {
  const def = TOWER_DEFS.guard;
  const footmen: Footman[] = [];
  const candidates: { x: number; y: number }[] = [];

  const candidateOffsets = [
    { dx: 1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 },
    { dx: 0, dy: -1 },
    { dx: 1, dy: 1 },
    { dx: -1, dy: 1 },
    { dx: 1, dy: -1 },
    { dx: -1, dy: -1 },
  ];

  for (const off of candidateOffsets) {
    const nx = tower.x + off.dx;
    const ny = tower.y + off.dy;
    if (nx >= 0 && nx < GRID_W && ny >= 0 && ny < GRID_H && !occupancy[ny][nx]) {
      candidates.push({ x: nx, y: ny });
    }
  }

  const hpTiers = [220, 380, 640];
  const maxHp = hpTiers[tower.level - 1] ?? 220;

  for (let i = 0; i < 2; i++) {
    const targetCell = candidates[i % Math.max(1, candidates.length)] ?? {
      x: tower.x,
      y: tower.y,
    };
    const shiftX = i === 0 ? -0.15 : 0.15;
    const shiftY = i === 0 ? 0.12 : -0.12;
    const posX = targetCell.x + shiftX;
    const posY = targetCell.y + shiftY;

    footmen.push({
      id: `footman_${tower.id}_${i}`,
      towerId: tower.id,
      index: i,
      x: posX,
      y: posY,
      targetX: posX,
      targetY: posY,
      hp: maxHp,
      maxHp,
      damage: tower.damage,
      attackCooldown: i * 0.35,
      attackInterval: def.fireInterval[tower.level - 1],
      respawnTimer: 0,
      engagedEnemyId: null,
      isAlive: true,
    });
  }

  return footmen;
}

/**
 * Upgrades health and combat stats of footmen belonging to an upgraded Guard Post.
 */
export function updateFootmenStats(footmen: Footman[], tower: Tower): void {
  const def = TOWER_DEFS.guard;
  const hpTiers = [220, 380, 640];
  const maxHp = hpTiers[tower.level - 1] ?? 220;

  for (const f of footmen) {
    if (f.towerId === tower.id) {
      const addedHp = maxHp - f.maxHp;
      f.maxHp = maxHp;
      f.hp = Math.min(maxHp, f.hp + Math.max(0, addedHp));
      f.damage = tower.damage;
      f.attackInterval = def.fireInterval[tower.level - 1];
    }
  }
}

/**
 * Steps footman interception, melee combat, ground enemy stalling, and auto-repair respawn.
 */
export function stepFootmen(state: GameState, dt: number): void {
  for (const footman of state.footmen) {
    if (!footman.isAlive) {
      footman.respawnTimer -= dt;
      if (footman.respawnTimer <= 0) {
        footman.isAlive = true;
        footman.hp = footman.maxHp;
        footman.x = footman.targetX;
        footman.y = footman.targetY;
        footman.engagedEnemyId = null;
        footman.attackCooldown = 0.2;
        state.soundEvents.push({ type: 'build', x: footman.x, y: footman.y });
      }
      continue;
    }

    // If currently engaging an enemy
    if (footman.engagedEnemyId) {
      const targetEnemy = state.enemies.find((e) => e.id === footman.engagedEnemyId);
      if (targetEnemy && targetEnemy.hp > 0 && !targetEnemy.isAir) {
        const dist = distance2D(footman.x, footman.y, targetEnemy.x, targetEnemy.y);
        if (dist <= 1.2) {
          // Footman attacks enemy
          footman.attackCooldown -= dt;
          if (footman.attackCooldown <= 0) {
            footman.attackCooldown = footman.attackInterval;
            const dmg = calculateDamage('guard', footman.damage, targetEnemy);
            targetEnemy.hp -= dmg;
            targetEnemy.hitFlashTime = 0.15;

            // Credit damage to guard tower
            const guardTower = state.towers.find((t) => t.id === footman.towerId);
            if (guardTower) {
              guardTower.totalDamage += dmg;
            }
            state.soundEvents.push({ type: 'footman_strike', x: footman.x, y: footman.y });
          }

          // Enemy strikes back at footman
          let enemyDps = 22;
          if (targetEnemy.type === 'runner') enemyDps = 28;
          else if (targetEnemy.type === 'golem') enemyDps = 52;
          else if (targetEnemy.type === 'boss') enemyDps = 95;
          else if (targetEnemy.type === 'scarab') enemyDps = 18;
          else if (targetEnemy.type === 'spider') enemyDps = 16;
          else if (targetEnemy.type === 'necromancer') enemyDps = 25;

          footman.hp -= enemyDps * dt;
          if (footman.hp <= 0) {
            footman.hp = 0;
            footman.isAlive = false;
            footman.respawnTimer = 6.0; // 6 seconds repair/reassemble cycle
            footman.engagedEnemyId = null;
            state.soundEvents.push({ type: 'footman_death', x: footman.x, y: footman.y });
          }
        } else {
          // Out of engagement reach
          footman.engagedEnemyId = null;
        }
      } else {
        // Enemy defeated or vanished
        footman.engagedEnemyId = null;
      }
    }

    // If not engaged, look for incoming ground enemy within interception radius
    if (footman.isAlive && !footman.engagedEnemyId) {
      let candidate: Enemy | null = null;
      let closestDist = 0.95;

      for (const enemy of state.enemies) {
        if (enemy.hp <= 0 || enemy.isAir) continue;
        const d = distance2D(footman.x, footman.y, enemy.x, enemy.y);
        if (d < closestDist) {
          closestDist = d;
          candidate = enemy;
        }
      }

      if (candidate) {
        footman.engagedEnemyId = candidate.id;
      } else {
        // Slowly return toward station target position
        const toTargetX = footman.targetX - footman.x;
        const toTargetY = footman.targetY - footman.y;
        const distToStation = Math.sqrt(toTargetX * toTargetX + toTargetY * toTargetY);
        if (distToStation > 0.05) {
          const moveStep = Math.min(distToStation, 1.2 * dt);
          footman.x += (toTargetX / distToStation) * moveStep;
          footman.y += (toTargetY / distToStation) * moveStep;
        }
      }
    }
  }
}
