import {
  calculateDamage,
  createFootmenForTower,
  createScorchDecal,
  distance2D,
  findTargetForTower,
  fireTower,
  spawnShatterDebris,
  stepFootmen,
  updateFootmenStats,
} from './combat.ts';
import {
  BIOME_CONFIGS,
  ENTRANCES,
  EXIT,
  GRID_H,
  GRID_W,
  INITIAL_GOLD,
  INITIAL_LIVES,
  INITIAL_ROCKS,
  PRIMARY_ENTRANCE,
  TOWER_DEFS,
} from './constants.ts';
import {
  cloneOccupancy,
  computeFlowField,
  distanceToExit,
  inBounds,
  makeEmptyOccupancy,
  reconstructFlowPath,
  reconstructPath,
} from './pathfinding.ts';
import { resolveTorqueNetwork } from './torque.ts';
import type {
  Cell,
  Enemy,
  GameState,
  SoundEvent,
  Tower,
  TowerType,
} from './types.ts';
import { getBiomeForWave, getWaveConfig, instantiateEnemy, isBossWave } from './waves.ts';

export function createInitialState(): GameState {
  const occupancy = makeEmptyOccupancy(GRID_W, GRID_H);
  const rocks: Cell[] = [...INITIAL_ROCKS];

  for (const rock of rocks) {
    if (inBounds(rock.x, rock.y)) {
      occupancy[rock.y][rock.x] = true;
    }
  }

  const flowField = computeFlowField(occupancy, GRID_W, GRID_H, EXIT);
  const torqueNetwork = resolveTorqueNetwork([]);

  return {
    wave: 0,
    gold: INITIAL_GOLD,
    lives: INITIAL_LIVES,
    maxLives: INITIAL_LIVES,
    score: 0,
    speed: 1,
    isPaused: false,
    isManual: false, // Starts in autonomous AI demo mode!
    inWave: false,
    pendingSpawns: [],
    commanderCooldown: 0.5,
    timeUntilNextWave: 4.0, // Auto-starts wave 1 after 4s
    towers: [],
    footmen: [],
    enemies: [],
    projectiles: [],
    scorchDecals: [],
    shatterDebris: [],
    occupancy,
    rocks,
    flowField,
    torqueNetwork,
    biome: {
      id: 'ashen_pass',
      name: BIOME_CONFIGS.ashen_pass.name,
      waveCycle: 1,
      transitionPhase: 'idle',
      transitionProgress: 0,
    },
    selectedCell: null,
    selectedTowerId: null,
    buildMenuSelection: null,
    stats: {
      totalKills: 0,
      wavesCleared: 0,
      goldEarned: INITIAL_GOLD,
      bossesDefeated: 0,
    },
    gameOver: false,
    victory: false,
    soundEvents: [],
  };
}

export function inspectPlacement(state: GameState, type: TowerType, x: number, y: number) {
  if (state.gameOver || state.biome.transitionPhase !== 'idle') return { kind: 'transition' } as const;
  if (!Number.isInteger(x) || !Number.isInteger(y) || !inBounds(x, y) || state.occupancy[y][x]
      || [EXIT, ...ENTRANCES].some((cell) => cell.x === x && cell.y === y)) {
    return { kind: 'blocked' } as const;
  }
  const occupiedByEnemy = state.enemies.some((enemy) => !enemy.isAir
    && Math.round(enemy.x) === x && Math.round(enemy.y) === y);
  if (occupiedByEnemy) return { kind: 'occupied' } as const;

  const trial = cloneOccupancy(state.occupancy);
  trial[y][x] = true;
  const flowField = computeFlowField(trial, GRID_W, GRID_H, EXIT);
  const origins = ENTRANCES.concat(state.enemies.filter((enemy) => !enemy.isAir)
    .map((enemy) => ({ x: Math.round(enemy.x), y: Math.round(enemy.y) })));
  if (origins.some((cell) => distanceToExit(flowField, cell.x, cell.y) === Infinity)) {
    return { kind: 'sealed' } as const;
  }
  if (state.gold < TOWER_DEFS[type].cost[0]) return { kind: 'unaffordable' } as const;
  return { kind: 'ready', flowField } as const;
}

export function placeTower(state: GameState, type: TowerType, x: number, y: number): boolean {
  const placement = inspectPlacement(state, type, x, y);
  if (placement.kind !== 'ready') return false;

  const def = TOWER_DEFS[type];
  state.gold -= def.cost[0];
  state.occupancy[y][x] = true;
  state.flowField = placement.flowField;

  const newTower: Tower = {
    id: `tower_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type,
    level: 1,
    x,
    y,
    damage: def.damage[0],
    range: def.range[0],
    fireInterval: def.fireInterval[0],
    cooldown: Math.random() * 0.2, // Small stagger
    rotation: 0,
    kills: 0,
    totalDamage: 0,
    torqueSynergy: 1.0,
    targetId: null,
    muzzleFlashTime: 0,
  };

  state.towers.push(newTower);

  if (type === 'guard') {
    const footmen = createFootmenForTower(newTower, state.occupancy);
    state.footmen.push(...footmen);
  }

  // Recalculate torque network
  state.torqueNetwork = resolveTorqueNetwork(state.towers);
  for (const t of state.towers) {
    t.torqueSynergy = state.torqueNetwork.towerBoosts.get(t.id) ?? 1.0;
  }

  // Recalculate paths for existing ground enemies
  for (const enemy of state.enemies) {
    if (!enemy.isAir) {
      const curCell = { x: Math.round(enemy.x), y: Math.round(enemy.y) };
      const newPath = reconstructFlowPath(state.flowField, curCell);
      if (newPath) {
        enemy.path = newPath;
        enemy.pathIndex = 0;
      }
    }
  }

  state.soundEvents.push({ type: 'build', x, y });
  return true;
}

export function upgradeTower(state: GameState, towerId: string): boolean {
  const tower = state.towers.find((t) => t.id === towerId);
  if (!tower || tower.level >= 3) return false;

  const def = TOWER_DEFS[tower.type];
  const nextLevel = (tower.level + 1) as 2 | 3;
  const cost = def.cost[nextLevel - 1];

  if (state.gold < cost) return false;

  state.gold -= cost;
  tower.level = nextLevel;
  tower.damage = def.damage[nextLevel - 1];
  tower.range = def.range[nextLevel - 1];
  tower.fireInterval = def.fireInterval[nextLevel - 1];

  if (tower.type === 'guard') {
    updateFootmenStats(state.footmen, tower);
  }

  state.soundEvents.push({ type: 'upgrade', x: tower.x, y: tower.y });
  return true;
}

export function sellTower(state: GameState, towerId: string): boolean {
  const index = state.towers.findIndex((t) => t.id === towerId);
  if (index === -1) return false;

  const tower = state.towers[index];
  const def = TOWER_DEFS[tower.type];

  // Calculate invested gold
  let totalInvested = 0;
  for (let l = 1; l <= tower.level; l++) {
    totalInvested += def.cost[l - 1];
  }

  const refund = Math.floor(totalInvested * 0.7);
  state.gold += refund;

  // Free cell
  state.occupancy[tower.y][tower.x] = false;
  state.towers.splice(index, 1);

  if (tower.type === 'guard') {
    state.footmen = state.footmen.filter((f) => f.towerId !== towerId);
  }

  if (state.selectedTowerId === towerId) {
    state.selectedTowerId = null;
  }

  // Update pathfinding & torque network
  state.flowField = computeFlowField(state.occupancy, GRID_W, GRID_H, EXIT);
  state.torqueNetwork = resolveTorqueNetwork(state.towers);
  for (const t of state.towers) {
    t.torqueSynergy = state.torqueNetwork.towerBoosts.get(t.id) ?? 1.0;
  }

  for (const enemy of state.enemies) {
    if (!enemy.isAir) {
      const curCell = { x: Math.round(enemy.x), y: Math.round(enemy.y) };
      const newPath = reconstructPath(state.occupancy, GRID_W, GRID_H, curCell, EXIT);
      if (newPath) {
        enemy.path = newPath;
        enemy.pathIndex = 0;
      }
    }
  }

  state.soundEvents.push({ type: 'sell', x: tower.x, y: tower.y });
  return true;
}

export function startNextWave(state: GameState, earlyCall: boolean = false): void {
  if (state.gameOver || state.inWave || state.isPaused || state.biome.transitionPhase !== 'idle') return;

  if (earlyCall && state.timeUntilNextWave > 0) {
    // Early wave bonus!
    const earlyBonus = Math.round(state.timeUntilNextWave * 6);
    state.gold += earlyBonus;
    state.stats.goldEarned += earlyBonus;
  }

  state.wave += 1;
  state.inWave = true;
  state.timeUntilNextWave = 0;

  const waveCfg = getWaveConfig(state.wave);
  state.pendingSpawns = waveCfg.spawns.map((s) => ({
    type: s.type,
    timeRemaining: s.delay,
  }));

  if (waveCfg.isBoss) {
    state.soundEvents.push({ type: 'boss_roar', x: 0, y: 3 });
  } else {
    state.soundEvents.push({ type: 'wave_start', x: 0, y: 3 });
  }
}

export function triggerBiomeTransition(state: GameState): void {
  state.biome.transitionPhase = 'crumble';
  state.biome.transitionProgress = 0;
  state.soundEvents.push({ type: 'biome_crumble' });
}

export function stepGame(state: GameState, rawDt: number): SoundEvent[] {
  if (state.isPaused || state.gameOver) return state.soundEvents.splice(0);

  const dt = Math.min(rawDt, 0.1) * state.speed;

  // 1. Biome Transition Animation Update
  if (state.biome.transitionPhase !== 'idle') {
    state.biome.transitionProgress += dt * 0.8; // ~1.25s per phase

    if (state.biome.transitionPhase === 'crumble' && state.biome.transitionProgress >= 1.0) {
      // Switch biome at bottom of crumble!
      state.biome.transitionPhase = 'rise';
      state.biome.transitionProgress = 0;
      const nextBiomeId = getBiomeForWave(state.wave + 1);
      state.biome.id = nextBiomeId;
      state.biome.name = BIOME_CONFIGS[nextBiomeId].name;
      state.biome.waveCycle = Math.floor(state.wave / 5) + 1;
      state.soundEvents.push({ type: 'biome_rise' });
    } else if (state.biome.transitionPhase === 'rise' && state.biome.transitionProgress >= 1.0) {
      state.biome.transitionPhase = 'idle';
      state.biome.transitionProgress = 0;
    }
  }

  // 2. Wave Timer & Spawn Management
  if (state.biome.transitionPhase !== 'idle') {
    return state.soundEvents.splice(0);
  } else if (!state.inWave) {
    if (state.timeUntilNextWave > 0) {
      state.timeUntilNextWave -= dt;
      if (state.timeUntilNextWave <= 0) {
        startNextWave(state, false);
      }
    }
  } else {
    // Process pending spawns
    const pendingSpawns = state.pendingSpawns;
    for (let i = pendingSpawns.length - 1; i >= 0; i--) {
      pendingSpawns[i].timeRemaining -= dt;
      if (pendingSpawns[i].timeRemaining <= 0) {
        const item = pendingSpawns.splice(i, 1)[0];
        // Alternate between primary and secondary entrances
        const entrance = ENTRANCES[Math.floor(Math.random() * ENTRANCES.length)];
        const enemy = instantiateEnemy(
          `enemy_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          item.type,
          state.wave,
          entrance.x,
          entrance.y,
        );

        if (!enemy.isAir) {
          const path = reconstructPath(state.occupancy, GRID_W, GRID_H, entrance, EXIT);
          enemy.path = path ?? [{ x: entrance.x, y: entrance.y }, { x: EXIT.x, y: EXIT.y }];
        } else {
          // Flying gargoyles fly straight to exit!
          enemy.path = [{ x: entrance.x, y: entrance.y }, { x: EXIT.x, y: EXIT.y }];
        }

        state.enemies.push(enemy);
      }
    }
  }

  // 3. Footmen Melee & Interception Update
  stepFootmen(state, dt);

  // 4. Boss Special Mechanics & Ground/Air Enemy Movement
  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const enemy = state.enemies[i];

    // Decrement hit flash
    if (enemy.hitFlashTime > 0) {
      enemy.hitFlashTime -= dt;
    }

    // Decrement slow
    if (enemy.slowTimer > 0) {
      enemy.slowTimer -= dt;
      if (enemy.slowTimer <= 0) {
        enemy.slowFactor = 1.0;
      }
    }

    // Boss special unique traits
    if (enemy.isBoss && enemy.hp > 0 && enemy.bossId) {
      if (enemy.bossId === 'frost_jotun') {
        // Frost Jotun chills nearby towers' cooldown
        for (const tower of state.towers) {
          const dist = distance2D(enemy.x, enemy.y, tower.x, tower.y);
          if (dist <= 3.8) {
            tower.cooldown += dt * 1.5;
          }
        }
      } else if (enemy.bossId === 'brood_queen') {
        // Brood Queen spawns fast mini-spiders on 66% and 33% HP thresholds
        const hpPct = enemy.hp / enemy.maxHp;
        const thresholds = [0.66, 0.33];
        for (const th of thresholds) {
          if (hpPct <= th && !(enemy.thresholdsPassed ?? []).includes(th)) {
            enemy.thresholdsPassed = [...(enemy.thresholdsPassed ?? []), th];
            for (let s = 0; s < 3; s++) {
              const spider = instantiateEnemy(
                `spider_${Date.now()}_${s}_${Math.random().toString(36).slice(2, 5)}`,
                'spider',
                state.wave,
                enemy.x,
                enemy.y,
              );
              const curCell = { x: Math.round(enemy.x), y: Math.round(enemy.y) };
              spider.path = reconstructPath(state.occupancy, GRID_W, GRID_H, curCell, EXIT) ?? [];
              state.enemies.push(spider);
            }
            state.soundEvents.push({ type: 'boss_roar', x: enemy.x, y: enemy.y });
          }
        }
      } else if (enemy.bossId === 'magma_colossus') {
        // Magma Colossus explosive ember aura
        enemy.abilityTimer = (enemy.abilityTimer ?? 0) + dt;
        if (enemy.abilityTimer >= 2.5) {
          enemy.abilityTimer = 0;
          state.scorchDecals.push(createScorchDecal(enemy.x, enemy.y, 1.8));
          state.soundEvents.push({ type: 'mortar_hit', x: enemy.x, y: enemy.y });
          // Burn nearby footmen in magma radius
          for (const f of state.footmen) {
            if (f.isAlive && distance2D(enemy.x, enemy.y, f.x, f.y) <= 2.2) {
              f.hp -= 35;
              if (f.hp <= 0) {
                f.hp = 0;
                f.isAlive = false;
                f.respawnTimer = 6.0;
                f.engagedEnemyId = null;
                state.soundEvents.push({ type: 'footman_death', x: f.x, y: f.y });
              }
            }
          }
        }
      } else if (enemy.bossId === 'buried_king') {
        // Buried King summons desert scarabs
        enemy.abilityTimer = (enemy.abilityTimer ?? 0) + dt;
        if (enemy.abilityTimer >= 4.0) {
          enemy.abilityTimer = 0;
          for (let s = 0; s < 2; s++) {
            const scarab = instantiateEnemy(
              `scarab_${Date.now()}_${s}_${Math.random().toString(36).slice(2, 5)}`,
              'scarab',
              state.wave,
              enemy.x,
              enemy.y,
            );
            const curCell = { x: Math.round(enemy.x), y: Math.round(enemy.y) };
            scarab.path = reconstructPath(state.occupancy, GRID_W, GRID_H, curCell, EXIT) ?? [];
            state.enemies.push(scarab);
          }
          state.soundEvents.push({ type: 'boss_roar', x: enemy.x, y: enemy.y });
        }
      }
    }

    const currentSpeed = enemy.speed * enemy.slowFactor;

    if (enemy.isAir) {
      // Direct flight toward exit
      const dx = EXIT.x - enemy.x;
      const dy = EXIT.y - enemy.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist < 0.25) {
        // Breached exit!
        state.lives -= enemy.isBoss ? 5 : 1;
        state.soundEvents.push({ type: 'beacon_hit', x: EXIT.x, y: EXIT.y });
        state.enemies.splice(i, 1);
        continue;
      }

      const stepDist = Math.min(dist, currentSpeed * dt);
      enemy.x += (dx / dist) * stepDist;
      enemy.y += (dy / dist) * stepDist;
      enemy.progress += stepDist;
    } else {
      // Check if enemy is physically intercepted/blocked by an alive footman
      const isBlockedByFootman = state.footmen.some(
        (f) => f.isAlive && f.engagedEnemyId === enemy.id,
      );
      if (isBlockedByFootman) {
        // Ground enemy is physically stalled by footman! Stays in place
        continue;
      }

      // Follow path
      if (!enemy.path || enemy.path.length === 0) {
        const nextCell = { x: Math.round(enemy.x), y: Math.round(enemy.y) };
        enemy.path = reconstructPath(state.occupancy, GRID_W, GRID_H, nextCell, EXIT) ?? [];
        enemy.pathIndex = 0;
      }

      if (enemy.pathIndex < enemy.path.length) {
        const targetCell = enemy.path[enemy.pathIndex];
        const dx = targetCell.x - enemy.x;
        const dy = targetCell.y - enemy.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist <= currentSpeed * dt) {
          enemy.x = targetCell.x;
          enemy.y = targetCell.y;
          enemy.pathIndex += 1;
          enemy.progress += 1;

          if (enemy.pathIndex >= enemy.path.length) {
            // Reached exit beacon!
            state.lives -= enemy.isBoss ? 5 : 1;
            state.soundEvents.push({ type: 'beacon_hit', x: EXIT.x, y: EXIT.y });
            state.enemies.splice(i, 1);
            continue;
          }
        } else {
          enemy.x += (dx / dist) * currentSpeed * dt;
          enemy.y += (dy / dist) * currentSpeed * dt;
          enemy.progress += currentSpeed * dt;
        }
      }
    }
  }

  // Check Game Over
  if (state.lives <= 0) {
    state.lives = 0;
    state.gameOver = true;
    state.soundEvents.push({ type: 'defeat' });
    return state.soundEvents.splice(0);
  }

  // 4. Tower Cooldown & Firing
  for (const tower of state.towers) {
    if (tower.muzzleFlashTime > 0) {
      tower.muzzleFlashTime -= dt;
    }

    if (tower.cooldown > 0) {
      tower.cooldown -= dt;
    }

    if (tower.cooldown <= 0) {
      const target = findTargetForTower(tower, state.enemies);
      if (target) {
        tower.targetId = target.id;
        const effectiveInterval = tower.fireInterval / tower.torqueSynergy;
        tower.cooldown = effectiveInterval;
        tower.muzzleFlashTime = 0.12;

        const result = fireTower(tower, target, state.enemies, state.soundEvents);
        tower.rotation = result.rotation;

        if (result.projectile) {
          state.projectiles.push(result.projectile);
        }
      } else {
        tower.targetId = null;
      }
    }
  }

  // 5. Projectiles Movement & Collisions
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const p = state.projectiles[i];

    if (p.type === 'chain_lightning') {
      if (p.lifetime !== undefined) {
        p.lifetime -= dt;
        if (p.lifetime <= 0) {
          state.projectiles.splice(i, 1);
        }
      }
      continue;
    }

    // Parabolic mortar or straight bolt
    const dx = p.targetX - p.sourceX;
    const dy = p.targetY - p.sourceY;
    const totalDist = Math.sqrt(dx * dx + dy * dy);

    p.progress += (p.speed * dt) / Math.max(0.1, totalDist);

    if (p.progress >= 1.0) {
      p.progress = 1.0;
      p.currentX = p.targetX;
      p.currentY = p.targetY;
      p.currentZ = p.targetZ;

      // Projectile Impact!
      if (p.type === 'mortar_shell') {
        state.soundEvents.push({ type: 'mortar_hit', x: p.targetX, y: p.targetY });
        state.scorchDecals.push(createScorchDecal(p.targetX, p.targetY, p.splashRadius));

        // Area splash damage
        for (const enemy of state.enemies) {
          if (enemy.hp <= 0 || enemy.isAir) continue;
          const dist = distance2D(p.targetX, p.targetY, enemy.x, enemy.y);
          if (dist <= p.splashRadius) {
            const falloff = 1.0 - (dist / p.splashRadius) * 0.4;
            const dmg = Math.round(calculateDamage('mortar', p.damage, enemy) * falloff);
            enemy.hp -= dmg;
            enemy.hitFlashTime = 0.15;
          }
        }
      } else if (p.type === 'bolt') {
        const target = state.enemies.find((e) => e.id === p.targetEnemyId);
        if (target && target.hp > 0) {
          const dmg = calculateDamage('crossbow', p.damage, target);
          target.hp -= dmg;
          target.hitFlashTime = 0.15;
        }
      }

      state.projectiles.splice(i, 1);
    } else {
      p.currentX = p.sourceX + dx * p.progress;
      p.currentY = p.sourceY + dy * p.progress;

      if (p.arcHeight > 0) {
        // Parabolic arc: 4 * h * p * (1 - p)
        p.currentZ = p.sourceZ + 4 * p.arcHeight * p.progress * (1 - p.progress);
      } else {
        p.currentZ = p.sourceZ + (p.targetZ - p.sourceZ) * p.progress;
      }
    }
  }

  // 6. Handle Enemy Deaths
  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const enemy = state.enemies[i];
    if (enemy.hp <= 0) {
      state.gold += enemy.goldReward;
      state.score += enemy.goldReward * 10;
      state.stats.goldEarned += enemy.goldReward;
      state.stats.totalKills += 1;
      if (enemy.isBoss) {
        state.stats.bossesDefeated += 1;
      }

      state.soundEvents.push({ type: 'kill', x: enemy.x, y: enemy.y });
      const debris = spawnShatterDebris(enemy);
      state.shatterDebris.push(...debris);

      state.enemies.splice(i, 1);
    }
  }

  // 7. Update Shatter Debris
  for (let i = state.shatterDebris.length - 1; i >= 0; i--) {
    const d = state.shatterDebris[i];
    d.age += dt;
    if (d.age >= d.maxAge) {
      state.shatterDebris.splice(i, 1);
      continue;
    }

    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.z += d.vz * dt;
    d.vz -= 9.8 * dt; // Gravity

    if (d.z < 0) {
      d.z = 0;
      d.vz = -d.vz * 0.4; // Bounce
      d.vx *= 0.7;
      d.vy *= 0.7;
    }
  }

  // 8. Update Scorch Decals
  for (let i = state.scorchDecals.length - 1; i >= 0; i--) {
    const s = state.scorchDecals[i];
    s.age += dt;
    if (s.age >= s.maxAge) {
      state.scorchDecals.splice(i, 1);
    }
  }

  // 9. Wave Completion Check
  if (state.inWave && state.pendingSpawns.length === 0 && state.enemies.length === 0) {
    state.inWave = false;
    state.stats.wavesCleared += 1;
    state.score += state.wave * 100;
    const waveClearBonus = 50 + state.wave * 10;
    state.gold += waveClearBonus;
    state.stats.goldEarned += waveClearBonus;
    state.timeUntilNextWave = 8.0;

    // Check if 5-wave boss cleared -> trigger animated slab transition!
    if (isBossWave(state.wave)) {
      triggerBiomeTransition(state);
    }
  }

  return state.soundEvents.splice(0);
}
