import { ENEMY_DEFS } from './constants.ts';
import type { BiomeId, Enemy, EnemyType } from './types.ts';

export interface WaveSpawnItem {
  type: EnemyType;
  delay: number; // Delay in seconds from wave start
}

export interface WaveConfig {
  waveNumber: number;
  biome: BiomeId;
  isBoss: boolean;
  bossName?: string;
  spawns: WaveSpawnItem[];
}

export function getBiomeForWave(waveNumber: number): BiomeId {
  // Waves 1–5: Ashen Pass, Waves 6–10: Frostfall, Waves 11–15: Ashen Pass, etc.
  const cycleIndex = Math.floor((waveNumber - 1) / 5);
  return cycleIndex % 2 === 0 ? 'ashen_pass' : 'frostfall';
}

export function isBossWave(waveNumber: number): boolean {
  return waveNumber % 5 === 0;
}

export function getWaveConfig(waveNumber: number): WaveConfig {
  const biome = getBiomeForWave(waveNumber);
  const isBoss = isBossWave(waveNumber);
  const spawns: WaveSpawnItem[] = [];

  let bossName: string | undefined;
  if (isBoss) {
    bossName = biome === 'ashen_pass' ? '灰燼巨像 (Ash Colossus)' : '霜落巨人 (Frost Jotun)';
  }

  // Design structured waves
  if (waveNumber === 1) {
    // Wave 1: Introductory grunts
    for (let i = 0; i < 8; i++) {
      spawns.push({ type: 'grunt', delay: i * 0.9 });
    }
  } else if (waveNumber === 2) {
    // Wave 2: Grunts + swift runners
    for (let i = 0; i < 6; i++) {
      spawns.push({ type: 'grunt', delay: i * 0.8 });
    }
    for (let i = 0; i < 5; i++) {
      spawns.push({ type: 'runner', delay: 5.0 + i * 0.6 });
    }
  } else if (waveNumber === 3) {
    // Wave 3: Introducing Armored Golems!
    for (let i = 0; i < 6; i++) {
      spawns.push({ type: 'grunt', delay: i * 0.7 });
    }
    spawns.push({ type: 'golem', delay: 4.5 });
    for (let i = 0; i < 4; i++) {
      spawns.push({ type: 'runner', delay: 6.0 + i * 0.7 });
    }
    spawns.push({ type: 'golem', delay: 9.0 });
  } else if (waveNumber === 4) {
    // Wave 4: Introducing Flying Gargoyles!
    for (let i = 0; i < 4; i++) {
      spawns.push({ type: 'grunt', delay: i * 0.7 });
    }
    for (let i = 0; i < 4; i++) {
      spawns.push({ type: 'gargoyle', delay: 3.0 + i * 1.0 });
    }
    spawns.push({ type: 'golem', delay: 6.5 });
    for (let i = 0; i < 4; i++) {
      spawns.push({ type: 'runner', delay: 7.5 + i * 0.6 });
    }
  } else if (waveNumber === 5) {
    // Wave 5: Ashen Pass Boss Wave!
    for (let i = 0; i < 5; i++) {
      spawns.push({ type: 'grunt', delay: i * 0.6 });
    }
    spawns.push({ type: 'boss', delay: 3.5 });
    for (let i = 0; i < 3; i++) {
      spawns.push({ type: 'gargoyle', delay: 6.0 + i * 1.2 });
    }
    for (let i = 0; i < 4; i++) {
      spawns.push({ type: 'runner', delay: 9.0 + i * 0.7 });
    }
  } else {
    // Wave 6+: Scaling procedural waves with biome flavor
    const cycle = Math.floor((waveNumber - 1) / 5);
    const waveInCycle = ((waveNumber - 1) % 5) + 1;
    const countMult = 1 + cycle * 0.25;

    const gruntCount = Math.floor((6 + waveInCycle * 2) * countMult);
    const runnerCount = Math.floor((3 + waveInCycle * 2) * countMult);
    const golemCount = Math.floor((1 + Math.floor(waveInCycle / 2)) * countMult);
    const gargoyleCount = Math.floor((2 + waveInCycle) * countMult);

    let t = 0;
    for (let i = 0; i < gruntCount; i++) {
      spawns.push({ type: 'grunt', delay: t });
      t += 0.6;
    }
    for (let i = 0; i < gargoyleCount; i++) {
      spawns.push({ type: 'gargoyle', delay: t });
      t += 0.8;
    }
    for (let i = 0; i < golemCount; i++) {
      spawns.push({ type: 'golem', delay: t });
      t += 1.5;
    }
    for (let i = 0; i < runnerCount; i++) {
      spawns.push({ type: 'runner', delay: t });
      t += 0.5;
    }

    if (isBoss) {
      spawns.push({ type: 'boss', delay: 4.0 });
    }
  }

  return { waveNumber, biome, isBoss, bossName, spawns };
}

export function instantiateEnemy(
  id: string,
  type: EnemyType,
  waveNumber: number,
  startX: number,
  startY: number,
): Enemy {
  const def = ENEMY_DEFS[type];
  // Health scales with wave number
  const hpMultiplier = 1.0 + (waveNumber - 1) * 0.18;
  const hp = Math.round(def.baseHp * hpMultiplier);

  const biome = getBiomeForWave(waveNumber);
  let name = def.name;
  if (type === 'boss') {
    name = biome === 'ashen_pass' ? '灰燼巨像 (Ash Colossus)' : '霜落巨人 (Frost Jotun)';
  }

  return {
    id,
    type,
    name,
    x: startX,
    y: startY,
    z: def.isAir ? 1.2 : 0,
    hp,
    maxHp: hp,
    armor: def.armor,
    speed: def.speed,
    goldReward: Math.round(def.goldReward * (1 + (waveNumber - 1) * 0.05)),
    isAir: def.isAir,
    pathIndex: 0,
    path: [],
    progress: 0,
    slowFactor: 1.0,
    slowTimer: 0,
    isBoss: type === 'boss',
    hitFlashTime: 0,
  };
}
