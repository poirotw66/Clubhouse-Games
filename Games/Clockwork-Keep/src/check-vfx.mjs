/**
 * Headless checks for battlefield VFX and wave-tier biome progression:
 *  - 5-wave biome cycle (Ash Workshop -> Frost Clocktower -> Ember Forge -> Void Foundry)
 *  - parabolic mortar arc elevation and ground shadow scale separation
 *  - enemy hit-flash ~80ms timer decay and clamped 1-3px micro camera shake
 *  - persistent floor decal pool capping (max 80) and fade-out lifecycle
 *
 * Run: node --experimental-strip-types Games/Clockwork-Keep/src/check-vfx.mjs
 */
import assert from 'node:assert/strict';
import {
  BIOMES,
  formatBiomeWaveRange,
  getBiomeForWave,
  getBiomeTierIndex,
} from './game/biomes.ts';
import { createInitialState } from './game/engine.ts';
import {
  HIT_FLASH_DURATION,
  MAX_CAMERA_SHAKE_PX,
  MAX_FLOOR_DECALS,
  computeMortarShadowScale,
  computeParabolicArcOffset,
  createVfxManager,
  spawnCombatVfx,
  spawnFloorDecal,
  spawnOverdriveVfx,
  triggerCameraShake,
  updateTowerAimAngles,
  updateVfx,
} from './components/battlefieldVfx.ts';

function makeEnemy(overrides = {}) {
  return {
    id: 1,
    type: 'grunt',
    hp: 100,
    maxHp: 100,
    armor: 0,
    baseSpeed: 1,
    flying: false,
    killReward: 5,
    lifeCost: 1,
    cellX: 2,
    cellY: 4,
    dirX: 1,
    dirY: 0,
    progress: 0.5,
    flightProgress: 0,
    entranceX: 0,
    entranceY: 4,
    slowEffects: [],
    distanceToExit: 8,
    worldX: 2.5,
    worldY: 4.5,
    reachedExit: false,
    dead: false,
    spawnOrder: 1,
    ...overrides,
  };
}

// ── 1) 5-wave biome progression & cycling ───────────────────────────────────
{
  assert.equal(BIOMES.length, 4, 'expected 4 distinct 5-wave biomes');
  assert.equal(getBiomeForWave(0).id, 'ash-workshop', 'wave 0 prep uses tier 0 biome');
  assert.equal(getBiomeForWave(1).id, 'ash-workshop', 'wave 1 uses Ash Workshop');
  assert.equal(getBiomeForWave(5).id, 'ash-workshop', 'wave 5 stays in Ash Workshop');
  assert.equal(getBiomeForWave(6).id, 'frost-clocktower', 'wave 6 advances to Frost Clocktower');
  assert.equal(getBiomeForWave(10).id, 'frost-clocktower', 'wave 10 stays in Frost Clocktower');
  assert.equal(getBiomeForWave(11).id, 'ember-forge', 'wave 11 advances to Ember Forge');
  assert.equal(getBiomeForWave(15).id, 'ember-forge', 'wave 15 stays in Ember Forge');
  assert.equal(getBiomeForWave(16).id, 'void-foundry', 'wave 16 advances to Void Foundry');
  assert.equal(getBiomeForWave(20).id, 'void-foundry', 'wave 20 stays in Void Foundry');
  assert.equal(getBiomeTierIndex(21), 0, 'wave 21 cycles back to tier 0');
  assert.equal(getBiomeForWave(21).id, 'ash-workshop', 'wave 21 cycles cleanly to Ash Workshop');
  assert.equal(formatBiomeWaveRange(7), '第 6–10 波');
  assert.equal(formatBiomeWaveRange(18), '第 16–20 波');
}

// ── 2) Parabolic mortar height & ground shadow separation ───────────────────
{
  assert.equal(computeParabolicArcOffset(0, 50), 0, 'arc height is 0 at launch');
  assert.equal(computeParabolicArcOffset(1, 50), 0, 'arc height returns to 0 at impact');
  assert.equal(computeParabolicArcOffset(-0.5, 50), 0, 'negative progress clamps to 0');
  assert.equal(computeParabolicArcOffset(1.5, 50), 0, 'progress > 1 clamps to 0');
  assert.equal(computeParabolicArcOffset(0.5, 50), 50, 'arc peaks exactly at progress 0.5');

  const quarter = computeParabolicArcOffset(0.25, 50);
  const threeQuarter = computeParabolicArcOffset(0.75, 50);
  assert.ok(Math.abs(quarter - threeQuarter) < 1e-9, 'parabolic arc must be symmetric');
  assert.ok(quarter > 0 && quarter < 50, 'quarter arc should rise between 0 and peak');

  const groundScale = computeMortarShadowScale(0);
  const midAirScale = computeMortarShadowScale(0.5);
  const impactScale = computeMortarShadowScale(1);
  assert.equal(groundScale, 1);
  assert.equal(impactScale, 1);
  assert.ok(midAirScale < groundScale && midAirScale > 0.5, 'shadow shrinks at apex');
}

// ── 3) Hit-flash ~80ms decay & clamped 1-3px camera shake ───────────────────
{
  const vfx = createVfxManager();
  const boss = makeEnemy({ id: 42, type: 'boss', hp: 900, maxHp: 1000 });
  const state = {
    ...createInitialState('standard', 'open', false),
    wave: 10,
    enemies: [boss],
  };
  const prevEnemies = new Map([[boss.id, 1000]]);
  spawnCombatVfx(vfx, state, new Map(), prevEnemies);

  const flash = vfx.hitFlashes.get(boss.id);
  assert.ok(flash !== undefined && Math.abs(flash - HIT_FLASH_DURATION) < 1e-9, 'hit flash starts at 80ms');
  assert.ok(vfx.shakeTime > 0, 'boss hit triggers micro camera shake');
  assert.ok(
    Math.abs(vfx.shakeOffsetX) <= MAX_CAMERA_SHAKE_PX &&
      Math.abs(vfx.shakeOffsetY) <= MAX_CAMERA_SHAKE_PX,
    'camera shake offset stays within 3px clamp',
  );

  // Halfway through 80ms hit-flash
  updateVfx(vfx, 0.04, state.wave);
  const halfFlash = vfx.hitFlashes.get(boss.id);
  assert.ok(halfFlash !== undefined && halfFlash > 0 && halfFlash < HIT_FLASH_DURATION);

  // Past 80ms hit-flash
  updateVfx(vfx, 0.05, state.wave);
  assert.equal(vfx.hitFlashes.has(boss.id), false, 'hit flash expires after ~80ms');

  // Extreme shake request must still clamp to 3px
  triggerCameraShake(vfx, 25, 0.1);
  assert.ok(vfx.shakeIntensity <= MAX_CAMERA_SHAKE_PX, 'shake intensity clamps to <= 3px');
  assert.ok(
    Math.abs(vfx.shakeOffsetX) <= MAX_CAMERA_SHAKE_PX &&
      Math.abs(vfx.shakeOffsetY) <= MAX_CAMERA_SHAKE_PX,
  );
  updateVfx(vfx, 0.25, state.wave);
  assert.equal(vfx.shakeOffsetX, 0);
  assert.equal(vfx.shakeOffsetY, 0);
}

// ── 4) Floor decal pool capping, death shatter, and fade lifecycle ──────────
{
  const vfx = createVfxManager();

  // Enemy death spawns directional shatter particles and persistent floor decals
  const dying = makeEnemy({ id: 77, hp: 0, dead: true, dirX: 1, dirY: 0 });
  const state = {
    ...createInitialState('standard', 'open', false),
    enemies: [dying],
  };
  spawnCombatVfx(vfx, state, new Map(), new Map([[dying.id, 30]]));
  assert.ok(vfx.particles.length >= 9, 'enemy death emits directional shatter particles');
  assert.ok(vfx.particles.some((p) => p.shape === 'gear'), 'enemy death includes spinning gear shards');
  assert.ok(vfx.decals.length >= 2, 'enemy death leaves floor decals beneath units');

  // Fill beyond MAX_FLOOR_DECALS and verify oldest eviction
  vfx.decals.length = 0;
  for (let i = 0; i < MAX_FLOOR_DECALS + 15; i++) {
    spawnFloorDecal(vfx, {
      x: i * 4,
      y: 20,
      kind: i % 2 === 0 ? 'gear' : 'oil',
      radius: 8,
      rotation: 0,
      teeth: 6,
      color: '#b45309',
      life: 5,
      maxLife: 5,
      initialAlpha: 0.6,
    });
  }
  assert.equal(vfx.decals.length, MAX_FLOOR_DECALS, `decal pool must cap at ${MAX_FLOOR_DECALS}`);
  assert.equal(vfx.decals[0].x, 15 * 4, 'oldest decals are evicted first when pool overflows');

  // Verify fade-out removal and biome ambient particle switch
  updateVfx(vfx, 2.5, 6);
  assert.equal(vfx.decals.length, MAX_FLOOR_DECALS);
  assert.ok(Math.abs(vfx.decals[0].life - 2.5) < 1e-9, 'decal life decays with dt');
  assert.equal(vfx.ambientBiomeId, 'frost-clocktower', 'ambient particles switch with wave biome');
  assert.ok(vfx.ambientParticles.length > 0, 'ambient particles populate for active biome');

  updateVfx(vfx, 2.6, 6);
  assert.equal(vfx.decals.length, 0, 'expired decals are pruned cleanly');
}

// ── 5) isAttract zero-camera-shake and audio suppression guard ───────────────
{
  const attractVfx = createVfxManager(true);
  assert.equal(attractVfx.isAttract, true, 'vfx manager flags isAttract');

  // Direct triggerCameraShake must be completely suppressed
  triggerCameraShake(attractVfx, 3.0, 0.2);
  assert.equal(attractVfx.shakeIntensity, 0, 'shake intensity must stay 0 under attract mode');
  assert.equal(attractVfx.shakeTime, 0, 'shake time must stay 0 under attract mode');
  assert.equal(attractVfx.shakeOffsetX, 0, 'shake offset X must stay 0');
  assert.equal(attractVfx.shakeOffsetY, 0, 'shake offset Y must stay 0');

  // Combat events (boss damage, hammer strikes, overdrives) must not trigger shake
  const boss = makeEnemy({ id: 99, type: 'boss', hp: 500, maxHp: 1000, dead: true });
  const hammerTower = {
    id: 10,
    type: 'hammer',
    x: 2,
    y: 4,
    level: 0,
    branch: null,
    investedGold: 100,
    cooldown: 1.5,
  };
  const state = {
    ...createInitialState('standard', 'open', false),
    wave: 10,
    enemies: [boss],
    towers: [hammerTower],
  };

  spawnCombatVfx(
    attractVfx,
    state,
    new Map([[hammerTower.id, 0.1]]),
    new Map([[boss.id, 600]]),
    0,
    true,
  );
  assert.equal(attractVfx.shakeIntensity, 0, 'combat events under attract mode must not cause screen shake');
  assert.equal(attractVfx.shakeOffsetX, 0);

  // Overdrive under attract mode must also suppress shake
  spawnOverdriveVfx(attractVfx, state, true);
  assert.equal(attractVfx.shakeIntensity, 0, 'overdrive under attract mode must not shake');

  // Mortar impact projectile under attract mode must not shake
  attractVfx.projectiles.push({
    id: attractVfx.nextId++,
    startX: 0,
    startY: 0,
    currentX: 100,
    currentY: 100,
    targetX: 100,
    targetY: 100,
    progress: 1.0,
    speed: 2,
    type: 'mortar',
    color: '#ea580c',
    splashRadius: 40,
  });
  updateVfx(attractVfx, 0.05, 10, true);
  assert.equal(attractVfx.shakeIntensity, 0, 'mortar impact under attract mode must not shake');
}

// ── 6) Tower dynamic aim angle, recoil offset, and muzzle flash visual state ──
{
  const vfx = createVfxManager(false);
  const target = makeEnemy({ id: 5, cellX: 4, cellY: 2, worldX: 4.2, worldY: 2.8 });
  const tower = {
    id: 101,
    type: 'crossbow',
    x: 2,
    y: 2,
    level: 2,
    branch: 'a',
    investedGold: 200,
    cooldown: 0.8,
  };
  const state = {
    ...createInitialState('standard', 'open', false),
    wave: 3,
    enemies: [target],
    towers: [tower],
  };

  // Continuous tracking
  updateTowerAimAngles(vfx, state.towers, state.enemies);
  const vis = vfx.towerVisuals.get(tower.id);
  assert.ok(vis !== undefined, 'tower visual state entry created');
  assert.ok(vis.targetAimAngle !== 0, 'target aim angle points toward enemy');

  // Firing recoil and muzzle flash trigger
  spawnCombatVfx(vfx, state, new Map([[tower.id, 0.1]]), new Map(), 0);
  assert.ok(vis.recoilOffset > 0, 'firing sets recoil offset > 0');
  assert.ok(vis.muzzleFlashLife > 0, 'firing sets muzzle flash life > 0');

  // Decays on update
  const initialRecoil = vis.recoilOffset;
  const initialFlash = vis.muzzleFlashLife;
  updateVfx(vfx, 0.05, state.wave);
  assert.ok(vis.recoilOffset < initialRecoil, 'recoil offset decays over time');
  assert.ok(vis.muzzleFlashLife < initialFlash, 'muzzle flash decays over time');

  // Fully resets after decay duration
  updateVfx(vfx, 0.3, state.wave);
  assert.equal(vis.recoilOffset, 0, 'recoil returns to 0');
  assert.equal(vis.muzzleFlashLife, 0, 'muzzle flash returns to 0');
}

console.log('check-vfx: ok');
