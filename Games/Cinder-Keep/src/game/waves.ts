import { BIOME_ORDER, ENEMY_DEFS } from './constants.ts';
import type { BiomeId, BossId, Enemy, EnemyType } from './types.ts';

export interface WaveSpawnItem {
  type: EnemyType;
  delay: number; // Delay in seconds from wave start
}

export interface WaveConfig {
  waveNumber: number;
  biome: BiomeId;
  isBoss: boolean;
  bossName?: string;
  bossId?: BossId;
  spawns: WaveSpawnItem[];
}

export function getBiomeForWave(waveNumber: number): BiomeId {
  // Waves 1–5: ashen_pass
  // Waves 6–10: frostfall
  // Waves 11–15: mirefen
  // Waves 16–20: emberscar
  // Waves 21–25: duskmesa
  // Waves 26+: cycles through BIOME_ORDER
  const cycleIndex = Math.floor((waveNumber - 1) / 5);
  return BIOME_ORDER[cycleIndex % BIOME_ORDER.length];
}

export function isBossWave(waveNumber: number): boolean {
  return waveNumber % 5 === 0;
}

export function getBossInfoForBiome(biome: BiomeId): { bossId: BossId; name: string } {
  switch (biome) {
    case 'ashen_pass':
      return { bossId: 'ash_colossus', name: '灰燼巨像 (Ash Colossus)' };
    case 'frostfall':
      return { bossId: 'frost_jotun', name: '霜落巨人 (Frost Jotun)' };
    case 'mirefen':
      return { bossId: 'brood_queen', name: '蟲巢女皇 (Brood Queen)' };
    case 'emberscar':
      return { bossId: 'magma_colossus', name: '熔岩巨像 (Magma Colossus)' };
    case 'duskmesa':
      return { bossId: 'buried_king', name: '沙墓古王 (Buried King)' };
  }
}

export function getWaveConfig(waveNumber: number): WaveConfig {
  const biome = getBiomeForWave(waveNumber);
  const isBoss = isBossWave(waveNumber);
  const spawns: WaveSpawnItem[] = [];

  let bossName: string | undefined;
  let bossId: BossId | undefined;

  if (isBoss) {
    const bossInfo = getBossInfoForBiome(biome);
    bossName = bossInfo.name;
    bossId = bossInfo.bossId;
  }

  // Curated wave compositions for the 5 biomes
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
    // Wave 3: Introducing Armored Golems
    for (let i = 0; i < 6; i++) {
      spawns.push({ type: 'grunt', delay: i * 0.7 });
    }
    spawns.push({ type: 'golem', delay: 4.5 });
    for (let i = 0; i < 4; i++) {
      spawns.push({ type: 'runner', delay: 6.0 + i * 0.7 });
    }
    spawns.push({ type: 'golem', delay: 9.0 });
  } else if (waveNumber === 4) {
    // Wave 4: Introducing Flying Gargoyles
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
    // Wave 5: Ashen Pass Boss Wave (Ash Colossus)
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
  } else if (waveNumber >= 6 && waveNumber <= 9) {
    // Frostfall (Waves 6-9): Introduces Necromancers and Golems
    const subWave = waveNumber - 5;
    for (let i = 0; i < 6 + subWave * 2; i++) {
      spawns.push({ type: 'grunt', delay: i * 0.6 });
    }
    for (let i = 0; i < 2 + subWave; i++) {
      spawns.push({ type: 'gargoyle', delay: 3.0 + i * 1.1 });
    }
    spawns.push({ type: 'necromancer', delay: 5.0 });
    for (let i = 0; i < 2 + subWave; i++) {
      spawns.push({ type: 'golem', delay: 7.0 + i * 1.8 });
    }
    for (let i = 0; i < 4 + subWave; i++) {
      spawns.push({ type: 'runner', delay: 9.0 + i * 0.5 });
    }
  } else if (waveNumber === 10) {
    // Wave 10: Frostfall Boss Wave (Frost Jotun)
    for (let i = 0; i < 6; i++) {
      spawns.push({ type: 'grunt', delay: i * 0.5 });
    }
    spawns.push({ type: 'boss', delay: 3.0 });
    spawns.push({ type: 'necromancer', delay: 5.5 });
    for (let i = 0; i < 4; i++) {
      spawns.push({ type: 'gargoyle', delay: 7.0 + i * 1.0 });
    }
    for (let i = 0; i < 2; i++) {
      spawns.push({ type: 'golem', delay: 9.0 + i * 2.0 });
    }
  } else if (waveNumber >= 11 && waveNumber <= 14) {
    // Mirefen (Waves 11-14): Fast brood spiders + necromancers
    const subWave = waveNumber - 10;
    for (let i = 0; i < 8 + subWave * 2; i++) {
      spawns.push({ type: 'spider', delay: i * 0.45 });
    }
    for (let i = 0; i < 2 + subWave; i++) {
      spawns.push({ type: 'necromancer', delay: 4.0 + i * 1.5 });
    }
    for (let i = 0; i < 3 + subWave; i++) {
      spawns.push({ type: 'runner', delay: 6.0 + i * 0.6 });
    }
    for (let i = 0; i < 3 + subWave; i++) {
      spawns.push({ type: 'gargoyle', delay: 8.0 + i * 0.9 });
    }
  } else if (waveNumber === 15) {
    // Wave 15: Mirefen Boss Wave (Brood Queen)
    for (let i = 0; i < 10; i++) {
      spawns.push({ type: 'spider', delay: i * 0.4 });
    }
    spawns.push({ type: 'boss', delay: 3.5 });
    spawns.push({ type: 'necromancer', delay: 5.0 });
    for (let i = 0; i < 4; i++) {
      spawns.push({ type: 'gargoyle', delay: 7.0 + i * 1.1 });
    }
    for (let i = 0; i < 5; i++) {
      spawns.push({ type: 'runner', delay: 9.0 + i * 0.5 });
    }
  } else if (waveNumber >= 16 && waveNumber <= 19) {
    // Emberscar (Waves 16-19): Armored golems, runners, gargoyles
    const subWave = waveNumber - 15;
    for (let i = 0; i < 6 + subWave * 2; i++) {
      spawns.push({ type: 'grunt', delay: i * 0.5 });
    }
    for (let i = 0; i < 3 + subWave; i++) {
      spawns.push({ type: 'golem', delay: 3.5 + i * 1.5 });
    }
    for (let i = 0; i < 4 + subWave; i++) {
      spawns.push({ type: 'gargoyle', delay: 6.5 + i * 0.8 });
    }
    for (let i = 0; i < 5 + subWave; i++) {
      spawns.push({ type: 'runner', delay: 8.5 + i * 0.5 });
    }
  } else if (waveNumber === 20) {
    // Wave 20: Emberscar Boss Wave (Magma Colossus)
    for (let i = 0; i < 8; i++) {
      spawns.push({ type: 'grunt', delay: i * 0.4 });
    }
    spawns.push({ type: 'boss', delay: 3.0 });
    for (let i = 0; i < 3; i++) {
      spawns.push({ type: 'golem', delay: 5.5 + i * 1.8 });
    }
    for (let i = 0; i < 5; i++) {
      spawns.push({ type: 'gargoyle', delay: 7.5 + i * 0.9 });
    }
  } else if (waveNumber >= 21 && waveNumber <= 24) {
    // Duskmesa (Waves 21-24): Swarms of fast scarabs + golems + necromancers
    const subWave = waveNumber - 20;
    for (let i = 0; i < 12 + subWave * 3; i++) {
      spawns.push({ type: 'scarab', delay: i * 0.35 });
    }
    for (let i = 0; i < 3 + subWave; i++) {
      spawns.push({ type: 'necromancer', delay: 4.5 + i * 1.5 });
    }
    for (let i = 0; i < 3 + subWave; i++) {
      spawns.push({ type: 'golem', delay: 6.0 + i * 1.6 });
    }
    for (let i = 0; i < 4 + subWave; i++) {
      spawns.push({ type: 'gargoyle', delay: 8.0 + i * 0.8 });
    }
  } else if (waveNumber === 25) {
    // Wave 25: Duskmesa Boss Wave (Buried King)
    for (let i = 0; i < 12; i++) {
      spawns.push({ type: 'scarab', delay: i * 0.3 });
    }
    spawns.push({ type: 'boss', delay: 3.5 });
    spawns.push({ type: 'necromancer', delay: 5.0 });
    for (let i = 0; i < 3; i++) {
      spawns.push({ type: 'golem', delay: 7.0 + i * 1.8 });
    }
    for (let i = 0; i < 5; i++) {
      spawns.push({ type: 'gargoyle', delay: 8.5 + i * 0.8 });
    }
  } else {
    // Wave 26+: Scaling procedural waves with biome rotation
    const cycle = Math.floor((waveNumber - 1) / 5);
    const waveInCycle = ((waveNumber - 1) % 5) + 1;
    const countMult = 1 + cycle * 0.22;

    const gruntCount = Math.floor((8 + waveInCycle * 2) * countMult);
    const runnerCount = Math.floor((5 + waveInCycle * 2) * countMult);
    const golemCount = Math.floor((2 + Math.floor(waveInCycle / 2)) * countMult);
    const gargoyleCount = Math.floor((3 + waveInCycle) * countMult);
    const specialCount = Math.floor((4 + waveInCycle * 2) * countMult);

    let t = 0;
    for (let i = 0; i < gruntCount; i++) {
      spawns.push({ type: 'grunt', delay: t });
      t += 0.5;
    }
    for (let i = 0; i < gargoyleCount; i++) {
      spawns.push({ type: 'gargoyle', delay: t });
      t += 0.7;
    }
    for (let i = 0; i < golemCount; i++) {
      spawns.push({ type: 'golem', delay: t });
      t += 1.4;
    }
    for (let i = 0; i < runnerCount; i++) {
      spawns.push({ type: 'runner', delay: t });
      t += 0.45;
    }

    // Biome-specific swarm
    const specialType: EnemyType =
      biome === 'duskmesa' ? 'scarab' : biome === 'mirefen' ? 'spider' : 'necromancer';
    for (let i = 0; i < specialCount; i++) {
      spawns.push({ type: specialType, delay: t });
      t += 0.4;
    }

    if (isBoss) {
      spawns.push({ type: 'boss', delay: 3.5 });
    }
  }

  return { waveNumber, biome, isBoss, bossName, bossId, spawns };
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
  let bossId: BossId | undefined;

  if (type === 'boss') {
    const bossInfo = getBossInfoForBiome(biome);
    name = bossInfo.name;
    bossId = bossInfo.bossId;
  }

  return {
    id,
    type,
    bossId,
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
    thresholdsPassed: [],
    abilityTimer: 0,
    auraRadius: bossId === 'magma_colossus' ? 3.2 : undefined,
  };
}
