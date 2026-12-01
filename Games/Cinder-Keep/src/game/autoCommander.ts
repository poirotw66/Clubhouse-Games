import { ENTRANCES, EXIT, GRID_H, GRID_W, TOWER_DEFS } from './constants.ts';
import { inspectPlacement, placeTower, startNextWave, upgradeTower } from './engine.ts';
import { reconstructFlowPath } from './pathfinding.ts';
import type { GameState, TowerType } from './types.ts';

/**
 * Autonomous AI Commander that navigates, mazes, and defends the keep automatically.
 * Ensures strictly zero audio playback occurs during autonomous mode.
 */
export function runAutoCommander(state: GameState, dt: number): void {
  // If player has taken manual control, AI stops intervening
  if (state.isManual || state.gameOver || state.isPaused || state.biome.transitionPhase !== 'idle') return;

  state.commanderCooldown -= dt * state.speed;
  if (state.commanderCooldown > 0) return;
  state.commanderCooldown = 0.6;

  // 1. Check if we should call next wave early
  if (!state.inWave && state.timeUntilNextWave > 1.5 && state.towers.length >= 2) {
    startNextWave(state, true);
    state.commanderCooldown = 1.0;
    return;
  }

  // 2. Decide whether to place a tower or upgrade
  const towerCounts: Record<TowerType, number> = {
    crossbow: 0,
    mortar: 0,
    coil: 0,
    guard: 0,
  };
  for (const t of state.towers) {
    towerCounts[t.type] += 1;
  }

  // Pick tower type to build
  let desiredType: TowerType = 'crossbow';
  if (towerCounts.crossbow === 0) {
    desiredType = 'crossbow';
  } else if (towerCounts.guard === 0) {
    desiredType = 'guard';
  } else if (towerCounts.mortar === 0) {
    desiredType = 'mortar';
  } else if (towerCounts.coil === 0) {
    desiredType = 'coil';
  } else {
    // Balanced rotation
    if (towerCounts.guard < towerCounts.crossbow) {
      desiredType = 'guard';
    } else if (towerCounts.mortar < towerCounts.guard) {
      desiredType = 'mortar';
    } else if (towerCounts.coil < towerCounts.mortar) {
      desiredType = 'coil';
    } else {
      desiredType = 'crossbow';
    }
  }

  const cost = TOWER_DEFS[desiredType].cost[0];

  // Try to place new tower if we have enough gold and not overpopulated
  if (state.gold >= cost && state.towers.length < 16) {
    // Current shortest path length
    const currentPath = reconstructFlowPath(state.flowField, ENTRANCES[0], EXIT);
    const currentPathLength = currentPath ? currentPath.length : 0;

    let bestCell: { x: number; y: number } | null = null;
    let bestScore = -Infinity;

    // Scan candidate cells
    // Focus primarily on inner corridors (x: 2 to 9, y: 1 to 6)
    for (let y = 1; y < GRID_H - 1; y++) {
      for (let x = 2; x < GRID_W - 2; x++) {
        const placement = inspectPlacement(state, desiredType, x, y);
        if (placement.kind !== 'ready') continue;
        const trialPath = reconstructFlowPath(placement.flowField, ENTRANCES[0], EXIT);
        if (!trialPath) continue;

        // Path lengthening score
        const pathGain = trialPath.length - currentPathLength;

        // Torque adjacency score: prefer cells adjacent to existing towers
        let neighborTowers = 0;
        const checkDirs = [
          { dx: 1, dy: 0 },
          { dx: -1, dy: 0 },
          { dx: 0, dy: 1 },
          { dx: 0, dy: -1 },
        ];
        for (const d of checkDirs) {
          const nx = x + d.dx;
          const ny = y + d.dy;
          if (state.towers.some((t) => t.x === nx && t.y === ny)) {
            neighborTowers += 1;
          }
        }

        // Central proximity
        const centerDist = Math.abs(x - 5.5) + Math.abs(y - 3.5);

        // Combined tactical score
        const score = pathGain * 10 + neighborTowers * 4 - centerDist * 0.5;

        if (score > bestScore) {
          bestScore = score;
          bestCell = { x, y };
        }
      }
    }

    if (bestCell) {
      const placed = placeTower(state, desiredType, bestCell.x, bestCell.y);
      if (placed) {
        state.commanderCooldown = 0.8;
        return;
      }
    }
  }

  // 3. If cannot or chose not to place, evaluate upgrading existing towers
  const upgradableTowers = state.towers.filter((t) => {
    if (t.level >= 3) return false;
    const upgradeCost = TOWER_DEFS[t.type].cost[t.level as 1 | 2];
    return state.gold >= upgradeCost;
  });

  if (upgradableTowers.length > 0) {
    // Sort by kill count & torque synergy
    upgradableTowers.sort((a, b) => b.kills * 2 + b.torqueSynergy - (a.kills * 2 + a.torqueSynergy));
    const targetTower = upgradableTowers[0];
    upgradeTower(state, targetTower.id);
    state.commanderCooldown = 0.8;
  }
}
