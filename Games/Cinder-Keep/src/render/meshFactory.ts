import * as THREE from 'three';
import { getStoneTexture } from './proceduralTextures.ts';
import { RiverShader } from './shaders.ts';
import type { BiomeId, BossId, EnemyType, TowerType } from '../game/types.ts';

/**
 * Procedural mesh builder for Cinder Keep diorama assets.
 * Pure Three.js geometries and procedural materials with ZERO external assets or CDN.
 */

// Shared reusable geometries
const boxGeom = new THREE.BoxGeometry(1, 1, 1);
const cylinderGeom = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
const sphereGeom = new THREE.SphereGeometry(0.5, 16, 16);
const torusGeom = new THREE.TorusGeometry(0.4, 0.1, 12, 24);
const coneGeom = new THREE.ConeGeometry(0.5, 1, 16);
const cliffGeom = new THREE.IcosahedronGeometry(1, 0);
const pavingShape = new THREE.Shape();
pavingShape.moveTo(-0.38, -0.43);
pavingShape.lineTo(0.37, -0.43);
pavingShape.lineTo(0.43, -0.36);
pavingShape.lineTo(0.43, 0.37);
pavingShape.lineTo(0.35, 0.43);
pavingShape.lineTo(-0.37, 0.43);
pavingShape.lineTo(-0.43, 0.35);
pavingShape.lineTo(-0.43, -0.34);
pavingShape.closePath();
const tileGeometry = new THREE.ExtrudeGeometry(pavingShape, {
  depth: 0.21, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.044, bevelSegments: 1,
}).translate(0, 0, -0.098);
const tileUv = tileGeometry.attributes.uv;
for (let index = 0; index < tileUv.count; index++) {
  tileUv.setXY(index, tileUv.getX(index) + 0.5, tileUv.getY(index) + 0.5);
}

export function createTileMesh(isFrost: boolean): THREE.Mesh {
  const texture = getStoneTexture(isFrost);
  const mat = new THREE.MeshStandardMaterial({
    color: isFrost ? 0x94a3b8 : 0x9c888b,
    map: texture,
    roughness: 0.75,
    metalness: 0.1,
  });
  const mesh = new THREE.Mesh(tileGeometry, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function createRockMesh(isFrost: boolean): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: isFrost ? 0x334155 : 0x3e3133,
    roughness: 0.9,
    metalness: 0.15,
  });

  const b1 = new THREE.Mesh(cliffGeom, mat);
  b1.scale.set(0.43, 0.4, 0.52);
  b1.position.set(0, 0, 0.4);
  b1.rotation.set(0.1, 0.2, 0.15);
  b1.castShadow = true;
  b1.receiveShadow = true;
  group.add(b1);

  const b2 = new THREE.Mesh(cliffGeom, mat);
  b2.scale.set(0.3, 0.25, 0.31);
  b2.position.set(0.2, -0.15, 0.25);
  b2.rotation.set(-0.2, 0.3, -0.1);
  b2.castShadow = true;
  b2.receiveShadow = true;
  group.add(b2);

  return group;
}

export function createEntranceArch(isFrost: boolean): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    color: isFrost ? 0x657e94 : 0x655a62,
    roughness: 0.8,
  });
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0x827369, roughness: 0.86 });
  const runeMat = new THREE.MeshBasicMaterial({
    color: isFrost ? 0x38bdf8 : 0xf97316,
  });
  for (const side of [-1, 1]) {
    for (let level = 0; level < 4; level++) {
      const column = new THREE.Mesh(boxGeom, level % 3 === 0 ? edgeMat : stoneMat);
      column.scale.set(0.36 + (level === 0 ? 0.13 : 0), 0.20, 0.26);
      column.position.set(level % 2 === 0 ? 0.02 : -0.015, side * 0.4, 0.13 + level * 0.255);
      column.castShadow = true;
      column.receiveShadow = true;
      group.add(column);
    }
    const torch = new THREE.Mesh(cliffGeom, runeMat);
    torch.position.set(-0.22, side * 0.48, 0.77);
    torch.scale.set(0.034, 0.055, 0.085);
    group.add(torch);
    const buttress = new THREE.Mesh(cliffGeom, stoneMat);
    buttress.position.set(0.06, side * 0.52, 0.13);
    buttress.scale.set(0.28, 0.20, 0.23);
    group.add(buttress);
  }
  for (let piece = 0; piece < 7; piece++) {
    const angle = piece * Math.PI / 6;
    const cap = new THREE.Mesh(boxGeom, piece === 3 ? edgeMat : stoneMat);
    cap.position.set(0, Math.cos(angle) * 0.402, 0.95 + Math.sin(angle) * 0.435);
    cap.rotation.x = angle;
    cap.scale.set(piece === 3 ? 0.46 : 0.33, 0.205, 0.223);
    cap.castShadow = true;
    cap.receiveShadow = true;
    group.add(cap);
  }
  const keystone = new THREE.Mesh(cliffGeom, runeMat);
  keystone.scale.set(0.014, 0.046, 0.066);
  keystone.position.set(-0.237, 0, 1.40);
  group.add(keystone);

  return group;
}

export function createBeaconSpire(isFrost: boolean): THREE.Group {
  const group = new THREE.Group();
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    metalness: 0.8,
    roughness: 0.3,
  });
  const crystalMat = new THREE.MeshBasicMaterial({
    color: isFrost ? 0x38bdf8 : 0xf97316,
  });

  // Base stone pedestal
  const base = new THREE.Mesh(cylinderGeom, brassMat);
  base.rotation.x = Math.PI / 2;
  base.scale.set(0.8, 0.26, 0.8);
  base.position.set(0, 0, 0.15);
  base.castShadow = true;
  group.add(base);

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x555160, roughness: 0.89 });
  for (let index = 0; index < 5; index++) {
    const angle = index * Math.PI * 2 / 5;
    const brace = new THREE.Mesh(boxGeom, stoneMat);
    brace.position.set(Math.cos(angle) * 0.32, Math.sin(angle) * 0.32, 0.38);
    brace.scale.set(0.145, 0.18, 0.65);
    brace.rotation.set(Math.sin(angle) * 0.23, -Math.cos(angle) * 0.23, angle);
    brace.castShadow = true;
    group.add(brace);
    const light = new THREE.Mesh(cliffGeom, crystalMat);
    light.scale.set(0.041, 0.041, 0.12);
    light.position.set(Math.cos(angle) * 0.347, Math.sin(angle) * 0.347, 0.72);
    group.add(light);
  }

  // Ring 1
  const ring1 = new THREE.Mesh(torusGeom, brassMat);
  ring1.name = 'beaconRing1';
  ring1.scale.set(0.9, 0.9, 0.9);
  ring1.position.set(0, 0, 0.85);
  ring1.rotation.x = Math.PI / 3;
  group.add(ring1);

  // Ring 2
  const ring2 = new THREE.Mesh(torusGeom, brassMat);
  ring2.name = 'beaconRing2';
  ring2.scale.set(0.7, 0.7, 0.7);
  ring2.position.set(0, 0, 0.85);
  ring2.rotation.y = Math.PI / 4;
  group.add(ring2);

  // Floating glowing crystal core
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.35), crystalMat);
  crystal.name = 'beaconCrystal';
  crystal.position.set(0, 0, 0.85);
  group.add(crystal);

  return group;
}

/**
 * Creates 3D Tower mesh based on type and level.
 */
export function createTowerMesh(type: TowerType, level: number): THREE.Group {
  const root = new THREE.Group();

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xb45309,
    metalness: 0.85,
    roughness: 0.35,
  });
  const darkIronMat = new THREE.MeshStandardMaterial({
    color: 0x27272a,
    metalness: 0.7,
    roughness: 0.5,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x78350f,
    roughness: 0.8,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x52525b,
    roughness: 0.85,
    metalness: 0.2,
  });
  const glowMat = new THREE.MeshBasicMaterial({
    color:
      type === 'coil'
        ? 0x38bdf8
        : type === 'mortar'
          ? 0xf97316
          : type === 'guard'
            ? 0xf59e0b
            : 0xfacc15,
  });

  // Tower Base Pedestal
  const basePedestal = new THREE.Mesh(cylinderGeom, darkIronMat);
  basePedestal.scale.set(0.75 + level * 0.05, 0.75 + level * 0.05, 0.35);
  basePedestal.position.set(0, 0, 0.175);
  basePedestal.castShadow = true;
  basePedestal.receiveShadow = true;
  root.add(basePedestal);

  // Rotating Turret Head Group
  const turretHead = new THREE.Group();
  turretHead.name = 'turretHead';
  turretHead.position.set(0, 0, 0.35);

  if (type === 'crossbow') {
    // Crossbow Ballista with articulated arms and gear spool
    const body = new THREE.Mesh(boxGeom, woodMat);
    body.scale.set(0.65 + level * 0.1, 0.22, 0.18);
    body.position.set(0.15, 0, 0.15);
    body.castShadow = true;
    turretHead.add(body);

    const bowArms = new THREE.Mesh(boxGeom, brassMat);
    bowArms.scale.set(0.12, 0.75 + level * 0.15, 0.15);
    bowArms.position.set(0.35, 0, 0.15);
    bowArms.castShadow = true;
    turretHead.add(bowArms);

    const bolt = new THREE.Mesh(cylinderGeom, brassMat);
    bolt.scale.set(0.04, 0.04, 0.5);
    bolt.rotation.y = Math.PI / 2;
    bolt.position.set(0.25, 0, 0.22);
    turretHead.add(bolt);

    // Rotating winding gear
    const gear = new THREE.Mesh(cylinderGeom, brassMat);
    gear.name = 'crossbowGear';
    gear.scale.set(0.32 + level * 0.04, 0.32 + level * 0.04, 0.08);
    gear.position.set(0, 0, 0.06);
    turretHead.add(gear);

    if (level === 3) {
      // Dual glowing tips on ballista wings
      const tipL = new THREE.Mesh(sphereGeom, glowMat);
      tipL.scale.set(0.08, 0.08, 0.08);
      tipL.position.set(0.35, 0.45, 0.15);
      turretHead.add(tipL);

      const tipR = new THREE.Mesh(sphereGeom, glowMat);
      tipR.scale.set(0.08, 0.08, 0.08);
      tipR.position.set(0.35, -0.45, 0.15);
      turretHead.add(tipR);
    }
  } else if (type === 'mortar') {
    // Heavy Mortar Cannon
    const mount = new THREE.Mesh(boxGeom, brassMat);
    mount.scale.set(0.4, 0.4, 0.25);
    mount.position.set(0, 0, 0.12);
    mount.castShadow = true;
    turretHead.add(mount);

    // Angled cannon tube
    const cannonGroup = new THREE.Group();
    cannonGroup.name = 'cannonTube';
    cannonGroup.position.set(0, 0, 0.2);
    cannonGroup.rotation.y = -Math.PI / 6; // ~30 deg elevation

    const barrel = new THREE.Mesh(cylinderGeom, darkIronMat);
    barrel.scale.set(0.35 + level * 0.06, 0.35 + level * 0.06, 0.7 + level * 0.12);
    barrel.position.set(0.25, 0, 0);
    barrel.rotation.z = Math.PI / 2;
    barrel.castShadow = true;
    cannonGroup.add(barrel);

    // Glowing combustion chamber
    const emberGlow = new THREE.Mesh(sphereGeom, glowMat);
    emberGlow.scale.set(0.2, 0.2, 0.2);
    emberGlow.position.set(0.45, 0, 0);
    cannonGroup.add(emberGlow);

    turretHead.add(cannonGroup);
  } else if (type === 'coil') {
    // Storm Tesla Coil with stacked induction rings
    const stem = new THREE.Mesh(cylinderGeom, darkIronMat);
    stem.scale.set(0.18, 0.18, 0.8 + level * 0.15);
    stem.position.set(0, 0, 0.4);
    stem.castShadow = true;
    turretHead.add(stem);

    const ringCount = 2 + level;
    for (let i = 0; i < ringCount; i++) {
      const ring = new THREE.Mesh(torusGeom, brassMat);
      const ringScale = 0.55 - i * 0.06;
      ring.scale.set(ringScale, ringScale, ringScale);
      ring.position.set(0, 0, 0.25 + i * 0.2);
      ring.castShadow = true;
      turretHead.add(ring);
    }

    // Top crackling sphere
    const orb = new THREE.Mesh(sphereGeom, glowMat);
    orb.name = 'coilOrb';
    orb.scale.set(0.28, 0.28, 0.28);
    orb.position.set(0, 0, 0.85 + level * 0.15);
    turretHead.add(orb);
  } else if (type === 'guard') {
    // Brazier Guard Barracks
    const barracks = new THREE.Group();
    barracks.name = 'guardBarracks';

    // Fortified stone watchpost
    const stoneWalls = new THREE.Mesh(boxGeom, stoneMat);
    stoneWalls.scale.set(0.68, 0.68, 0.55);
    stoneWalls.position.set(0, 0, 0.28);
    stoneWalls.castShadow = true;
    stoneWalls.receiveShadow = true;
    barracks.add(stoneWalls);

    // Corner battlements / crenellations
    const cornerOffsets = [
      { x: -0.3, y: -0.3 },
      { x: 0.3, y: -0.3 },
      { x: -0.3, y: 0.3 },
      { x: 0.3, y: 0.3 },
    ];
    for (const off of cornerOffsets) {
      const crenel = new THREE.Mesh(boxGeom, stoneMat);
      crenel.scale.set(0.16, 0.16, 0.2);
      crenel.position.set(off.x, off.y, 0.62);
      crenel.castShadow = true;
      barracks.add(crenel);
    }

    // Central Fire Brazier Bowl
    const brazierBowl = new THREE.Mesh(cylinderGeom, darkIronMat);
    brazierBowl.scale.set(0.3, 0.3, 0.15);
    brazierBowl.position.set(0, 0, 0.62);
    barracks.add(brazierBowl);

    // Blazing Brazier Flame
    const brazierFlame = new THREE.Mesh(coneGeom, glowMat);
    brazierFlame.name = 'brazierFlame';
    brazierFlame.scale.set(0.22, 0.3, 0.22);
    brazierFlame.rotation.x = Math.PI; // point upward
    brazierFlame.position.set(0, 0, 0.78);
    barracks.add(brazierFlame);

    // Crossed weapons rack on front face
    const spear1 = new THREE.Mesh(cylinderGeom, brassMat);
    spear1.scale.set(0.03, 0.03, 0.65);
    spear1.rotation.z = Math.PI / 4;
    spear1.position.set(0.36, 0, 0.35);
    barracks.add(spear1);

    const spear2 = new THREE.Mesh(cylinderGeom, brassMat);
    spear2.scale.set(0.03, 0.03, 0.65);
    spear2.rotation.z = -Math.PI / 4;
    spear2.position.set(0.36, 0, 0.35);
    barracks.add(spear2);

    if (level >= 2) {
      // Golden roof crest
      const roofBand = new THREE.Mesh(boxGeom, brassMat);
      roofBand.scale.set(0.74, 0.74, 0.08);
      roofBand.position.set(0, 0, 0.55);
      barracks.add(roofBand);
    }

    turretHead.add(barracks);
  }

  root.add(turretHead);
  return root;
}

/**
 * Creates Armored Clockwork Footman 3D mesh figure.
 */
export function createFootmanMesh(level: number): THREE.Group {
  const root = new THREE.Group();

  const brassMat = new THREE.MeshStandardMaterial({
    color: level === 3 ? 0xf59e0b : level === 2 ? 0xd97706 : 0xb45309,
    metalness: 0.85,
    roughness: 0.3,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x3f3f46,
    metalness: 0.7,
    roughness: 0.45,
  });
  const visorMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

  // 1. Armored Torso
  const torso = new THREE.Mesh(boxGeom, ironMat);
  torso.scale.set(0.22, 0.16, 0.28);
  torso.position.set(0, 0, 0.32);
  torso.castShadow = true;
  root.add(torso);

  // 2. Brass Helmet with visor slit
  const helm = new THREE.Mesh(boxGeom, brassMat);
  helm.scale.set(0.18, 0.18, 0.18);
  helm.position.set(0, 0, 0.52);
  helm.castShadow = true;
  root.add(helm);

  const visor = new THREE.Mesh(boxGeom, visorMat);
  visor.scale.set(0.06, 0.12, 0.04);
  visor.position.set(0.08, 0, 0.52);
  root.add(visor);

  // 3. Spinning Wind-up Key on back
  const keyGroup = new THREE.Group();
  keyGroup.name = 'windupKey';
  keyGroup.position.set(-0.14, 0, 0.35);

  const keyStem = new THREE.Mesh(cylinderGeom, brassMat);
  keyStem.scale.set(0.02, 0.02, 0.08);
  keyStem.rotation.y = Math.PI / 2;
  keyGroup.add(keyStem);

  const keyWing = new THREE.Mesh(torusGeom, brassMat);
  keyWing.scale.set(0.12, 0.12, 0.12);
  keyWing.position.set(-0.04, 0, 0);
  keyGroup.add(keyWing);
  root.add(keyGroup);

  // 4. Armored Kite Shield (left arm)
  const shield = new THREE.Mesh(boxGeom, brassMat);
  shield.name = 'footmanShield';
  shield.scale.set(0.06, 0.22, 0.35);
  shield.position.set(0.06, 0.16, 0.32);
  shield.castShadow = true;
  root.add(shield);

  // 5. Sword Arm with Blade (right arm)
  const swordArm = new THREE.Group();
  swordArm.name = 'footmanSwordArm';
  swordArm.position.set(0.05, -0.16, 0.32);

  const blade = new THREE.Mesh(boxGeom, ironMat);
  blade.scale.set(0.35, 0.05, 0.08);
  blade.position.set(0.18, 0, 0.05);
  blade.castShadow = true;
  swordArm.add(blade);

  const hilt = new THREE.Mesh(cylinderGeom, brassMat);
  hilt.scale.set(0.03, 0.03, 0.14);
  hilt.position.set(0.02, 0, 0.05);
  swordArm.add(hilt);
  root.add(swordArm);

  // 6. Armored Legs (swing during movement)
  const legL = new THREE.Mesh(boxGeom, ironMat);
  legL.name = 'footmanLegL';
  legL.scale.set(0.08, 0.08, 0.18);
  legL.position.set(0, 0.06, 0.09);
  root.add(legL);

  const legR = new THREE.Mesh(boxGeom, ironMat);
  legR.name = 'footmanLegR';
  legR.scale.set(0.08, 0.08, 0.18);
  legR.position.set(0, -0.06, 0.09);
  root.add(legR);

  return root;
}

/**
 * Creates 3D Enemy mesh based on archetype and boss identity.
 */
export function createEnemyMesh(
  type: EnemyType,
  isBoss: boolean,
  bossId?: BossId,
): THREE.Group {
  const root = new THREE.Group();

  if (type === 'grunt') {
    // Skeleton Grunt with ribbed skull, ribs, scythe and bone buckler
    const boneMat = new THREE.MeshStandardMaterial({ color: 0xcdc7b7, roughness: 0.83 });
    const rustMat = new THREE.MeshStandardMaterial({ color: 0x713f12, roughness: 0.6 });
    const shadowMat = new THREE.MeshStandardMaterial({ color: 0x282633, roughness: 1 });

    const torso = new THREE.Mesh(boxGeom, boneMat);
    torso.scale.set(0.15, 0.19, 0.28);
    torso.position.set(0, 0, 0.35);
    torso.castShadow = true;
    root.add(torso);

    // Rib cage ridges
    for (let r = 0; r < 3; r++) {
      const rib = new THREE.Mesh(boxGeom, boneMat);
      rib.scale.set(0.28, 0.18, 0.04);
      rib.position.set(0, 0, 0.28 + r * 0.08);
      root.add(rib);
    }

    const skull = new THREE.Mesh(boxGeom, boneMat);
    skull.scale.set(0.22, 0.2, 0.22);
    skull.position.set(0, 0, 0.62);
    skull.castShadow = true;
    root.add(skull);

    const eyes = new THREE.Mesh(boxGeom, shadowMat);
    eyes.scale.set(0.024, 0.139, 0.044);
    eyes.position.set(0.111, 0, 0.64);
    root.add(eyes);
    for (const side of [-1, 1]) {
      const leg = new THREE.Group();
      leg.name = side === 1 ? 'strideL' : 'strideR';
      leg.position.set(-0.02, side * 0.074, 0.255);
      const shin = new THREE.Mesh(boxGeom, boneMat);
      shin.scale.set(0.049, 0.053, 0.23);
      shin.position.z = -0.095;
      const foot = new THREE.Mesh(boxGeom, rustMat);
      foot.scale.set(0.13, 0.058, 0.046);
      foot.position.set(0.021, 0, -0.22);
      leg.add(shin, foot);
      root.add(leg);
    }

    // Curved scythe/blade
    const blade = new THREE.Mesh(boxGeom, rustMat);
    blade.scale.set(0.38, 0.05, 0.06);
    blade.position.set(0.18, 0.16, 0.35);
    root.add(blade);

    // Bone buckler
    const buckler = new THREE.Mesh(cylinderGeom, boneMat);
    buckler.scale.set(0.18, 0.18, 0.04);
    buckler.rotation.y = Math.PI / 2;
    buckler.position.set(0, -0.16, 0.35);
    root.add(buckler);
  } else if (type === 'runner') {
    // Dire Wolf Runner with articulated spine, ears, and glowing eye slits
    const furMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

    const body = new THREE.Mesh(boxGeom, furMat);
    body.scale.set(0.55, 0.26, 0.28);
    body.position.set(0, 0, 0.28);
    body.castShadow = true;
    root.add(body);

    // Spine ridge
    const spine = new THREE.Mesh(boxGeom, furMat);
    spine.scale.set(0.48, 0.08, 0.08);
    spine.position.set(0, 0, 0.44);
    root.add(spine);

    const head = new THREE.Mesh(boxGeom, furMat);
    head.scale.set(0.28, 0.2, 0.2);
    head.position.set(0.32, 0, 0.38);
    root.add(head);

    // Pointed ears
    const earL = new THREE.Mesh(coneGeom, furMat);
    earL.scale.set(0.08, 0.16, 0.08);
    earL.position.set(0.28, 0.08, 0.52);
    root.add(earL);

    const earR = new THREE.Mesh(coneGeom, furMat);
    earR.scale.set(0.08, 0.16, 0.08);
    earR.position.set(0.28, -0.08, 0.52);
    root.add(earR);

    // Glowing Eyes
    const eyes = new THREE.Mesh(sphereGeom, eyeMat);
    eyes.scale.set(0.08, 0.18, 0.06);
    eyes.position.set(0.42, 0, 0.42);
    root.add(eyes);
    for (const front of [-1, 1]) {
      for (const side of [-1, 1]) {
        const leg = new THREE.Group();
        leg.name = front * side === 1 ? 'strideL' : 'strideR';
        leg.position.set(front * 0.16, side * 0.105, 0.27);
        const paw = new THREE.Mesh(boxGeom, furMat);
        paw.scale.set(0.068, 0.066, 0.23);
        paw.position.z = -0.10;
        leg.add(paw);
        root.add(leg);
      }
    }
  } else if (type === 'golem') {
    // Heavy Armored Stone Golem
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.9,
      metalness: 0.2,
    });
    const armorPlateMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.8,
      roughness: 0.3,
    });
    const runeGlow = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

    const chest = new THREE.Mesh(boxGeom, stoneMat);
    chest.scale.set(0.55, 0.65, 0.55);
    chest.position.set(0, 0, 0.55);
    chest.castShadow = true;
    root.add(chest);

    const plate = new THREE.Mesh(boxGeom, armorPlateMat);
    plate.scale.set(0.2, 0.5, 0.45);
    plate.position.set(0.25, 0, 0.55);
    root.add(plate);

    // Glowing chest rune core
    const core = new THREE.Mesh(sphereGeom, runeGlow);
    core.scale.set(0.12, 0.12, 0.12);
    core.position.set(0.28, 0, 0.55);
    root.add(core);

    const armL = new THREE.Mesh(boxGeom, stoneMat);
    armL.scale.set(0.28, 0.28, 0.6);
    armL.position.set(0, 0.48, 0.4);
    armL.castShadow = true;
    root.add(armL);

    const armR = new THREE.Mesh(boxGeom, stoneMat);
    armR.scale.set(0.28, 0.28, 0.6);
    armR.position.set(0, -0.48, 0.4);
    armR.castShadow = true;
    root.add(armR);
  } else if (type === 'gargoyle') {
    // Flying Gargoyle with articulated wings
    const gargoyleMat = new THREE.MeshStandardMaterial({ color: 0x6b21a8, roughness: 0.6 });
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0x581c87,
      roughness: 0.5,
      side: THREE.DoubleSide,
    });

    const body = new THREE.Mesh(boxGeom, gargoyleMat);
    body.scale.set(0.32, 0.24, 0.4);
    body.position.set(0, 0, 0);
    body.castShadow = true;
    root.add(body);

    const head = new THREE.Mesh(boxGeom, gargoyleMat);
    head.scale.set(0.2, 0.18, 0.18);
    head.position.set(0.2, 0, 0.18);
    root.add(head);

    // Flapping Wings
    const wingL = new THREE.Mesh(boxGeom, wingMat);
    wingL.name = 'wingL';
    wingL.scale.set(0.1, 0.65, 0.35);
    wingL.position.set(-0.05, 0.42, 0.1);
    root.add(wingL);

    const wingR = new THREE.Mesh(boxGeom, wingMat);
    wingR.name = 'wingR';
    wingR.scale.set(0.1, 0.65, 0.35);
    wingR.position.set(-0.05, -0.42, 0.1);
    root.add(wingR);
  } else if (type === 'scarab') {
    // Fast Desert Scarab
    const shellMat = new THREE.MeshStandardMaterial({
      color: 0xca8a04,
      metalness: 0.7,
      roughness: 0.35,
    });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

    const shell = new THREE.Mesh(sphereGeom, shellMat);
    shell.scale.set(0.42, 0.32, 0.22);
    shell.position.set(0, 0, 0.15);
    shell.castShadow = true;
    root.add(shell);

    // Mandibles / pincers
    const pincerL = new THREE.Mesh(coneGeom, shellMat);
    pincerL.scale.set(0.08, 0.2, 0.08);
    pincerL.rotation.z = Math.PI / 3;
    pincerL.position.set(0.25, 0.1, 0.12);
    root.add(pincerL);

    const pincerR = new THREE.Mesh(coneGeom, shellMat);
    pincerR.scale.set(0.08, 0.2, 0.08);
    pincerR.rotation.z = -Math.PI / 3;
    pincerR.position.set(0.25, -0.1, 0.12);
    root.add(pincerR);

    const venom = new THREE.Mesh(sphereGeom, glowMat);
    venom.scale.set(0.1, 0.1, 0.1);
    venom.position.set(-0.18, 0, 0.16);
    root.add(venom);
  } else if (type === 'spider') {
    // Fast Brood Spider
    const spiderMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.7 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });

    const abdomen = new THREE.Mesh(sphereGeom, spiderMat);
    abdomen.scale.set(0.38, 0.34, 0.28);
    abdomen.position.set(-0.12, 0, 0.18);
    root.add(abdomen);

    const head = new THREE.Mesh(sphereGeom, spiderMat);
    head.scale.set(0.22, 0.22, 0.18);
    head.position.set(0.15, 0, 0.15);
    root.add(head);

    // Spider eye clusters
    const eyes = new THREE.Mesh(sphereGeom, eyeMat);
    eyes.scale.set(0.06, 0.12, 0.06);
    eyes.position.set(0.24, 0, 0.18);
    root.add(eyes);
  } else if (type === 'necromancer') {
    // Dark Robed Necromancer
    const robeMat = new THREE.MeshStandardMaterial({ color: 0x3b0764, roughness: 0.85 });
    const staffMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.5 });
    const orbGlow = new THREE.MeshBasicMaterial({ color: 0x22c55e });

    const robe = new THREE.Mesh(coneGeom, robeMat);
    robe.scale.set(0.28, 0.65, 0.28);
    robe.rotation.x = Math.PI;
    robe.position.set(0, 0, 0.35);
    robe.castShadow = true;
    root.add(robe);

    const hood = new THREE.Mesh(sphereGeom, robeMat);
    hood.scale.set(0.18, 0.18, 0.2);
    hood.position.set(0, 0, 0.68);
    root.add(hood);

    // Floating ceremonial staff
    const staff = new THREE.Mesh(cylinderGeom, staffMat);
    staff.scale.set(0.03, 0.03, 0.85);
    staff.position.set(0.2, 0.16, 0.45);
    root.add(staff);

    const orb = new THREE.Mesh(sphereGeom, orbGlow);
    orb.name = 'necroOrb';
    orb.scale.set(0.12, 0.12, 0.12);
    orb.position.set(0.2, 0.16, 0.92);
    root.add(orb);
  } else if (type === 'boss') {
    // 5 Distinct Boss Silhouettes
    const effectiveBossId: BossId = bossId ?? 'ash_colossus';

    if (effectiveBossId === 'frost_jotun') {
      // Glacial Frost Jotun
      const iceMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        metalness: 0.6,
        roughness: 0.3,
      });
      const frostGlow = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

      const body = new THREE.Mesh(boxGeom, iceMat);
      body.scale.set(1.1, 1.25, 1.3);
      body.position.set(0, 0, 1.05);
      body.castShadow = true;
      root.add(body);

      // Jagged ice horns
      const hornL = new THREE.Mesh(coneGeom, frostGlow);
      hornL.scale.set(0.3, 0.9, 0.3);
      hornL.position.set(0.1, 0.5, 1.9);
      hornL.rotation.z = -0.3;
      root.add(hornL);

      const hornR = new THREE.Mesh(coneGeom, frostGlow);
      hornR.scale.set(0.3, 0.9, 0.3);
      hornR.position.set(0.1, -0.5, 1.9);
      hornR.rotation.z = 0.3;
      root.add(hornR);

      const core = new THREE.Mesh(sphereGeom, frostGlow);
      core.scale.set(0.5, 0.5, 0.5);
      core.position.set(0.35, 0, 1.05);
      root.add(core);
    } else if (effectiveBossId === 'brood_queen') {
      // Brood Queen with swollen egg sac and chitin crown
      const chitinMat = new THREE.MeshStandardMaterial({ color: 0x064e3b, roughness: 0.65 });
      const venomGlow = new THREE.MeshBasicMaterial({ color: 0x4ade80 });

      const eggSac = new THREE.Mesh(sphereGeom, chitinMat);
      eggSac.scale.set(1.5, 1.4, 1.1);
      eggSac.position.set(-0.5, 0, 0.85);
      eggSac.castShadow = true;
      root.add(eggSac);

      const thorax = new THREE.Mesh(boxGeom, chitinMat);
      thorax.scale.set(0.8, 0.9, 0.8);
      thorax.position.set(0.4, 0, 0.9);
      root.add(thorax);

      const mandibles = new THREE.Mesh(torusGeom, venomGlow);
      mandibles.scale.set(0.5, 0.5, 0.5);
      mandibles.position.set(0.85, 0, 0.9);
      root.add(mandibles);
    } else if (effectiveBossId === 'magma_colossus') {
      // Magma Colossus with radiant volcanic vents
      const basaltMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.85 });
      const lavaGlow = new THREE.MeshBasicMaterial({ color: 0xef4444 });

      const body = new THREE.Mesh(boxGeom, basaltMat);
      body.scale.set(1.2, 1.3, 1.25);
      body.position.set(0, 0, 1.05);
      body.castShadow = true;
      root.add(body);

      // Dorsal lava vents
      const vent1 = new THREE.Mesh(cylinderGeom, lavaGlow);
      vent1.scale.set(0.25, 0.25, 0.6);
      vent1.position.set(-0.35, 0.35, 1.7);
      root.add(vent1);

      const vent2 = new THREE.Mesh(cylinderGeom, lavaGlow);
      vent2.scale.set(0.25, 0.25, 0.6);
      vent2.position.set(-0.35, -0.35, 1.7);
      root.add(vent2);

      const heart = new THREE.Mesh(sphereGeom, lavaGlow);
      heart.scale.set(0.65, 0.65, 0.65);
      heart.position.set(0.4, 0, 1.05);
      root.add(heart);
    } else if (effectiveBossId === 'buried_king') {
      // Buried King with Nemes headdress and golden breastplate
      const boneMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
      const goldMat = new THREE.MeshStandardMaterial({
        color: 0xeab308,
        metalness: 0.9,
        roughness: 0.25,
      });
      const amberGlow = new THREE.MeshBasicMaterial({ color: 0xfde047 });

      const body = new THREE.Mesh(boxGeom, boneMat);
      body.scale.set(1.0, 1.15, 1.2);
      body.position.set(0, 0, 1.0);
      body.castShadow = true;
      root.add(body);

      const breastplate = new THREE.Mesh(boxGeom, goldMat);
      breastplate.scale.set(0.25, 0.9, 0.9);
      breastplate.position.set(0.4, 0, 1.05);
      root.add(breastplate);

      const crown = new THREE.Mesh(coneGeom, goldMat);
      crown.scale.set(0.5, 0.8, 0.5);
      crown.position.set(0, 0, 1.85);
      root.add(crown);

      const eye = new THREE.Mesh(sphereGeom, amberGlow);
      eye.scale.set(0.2, 0.35, 0.15);
      eye.position.set(0.45, 0, 1.55);
      root.add(eye);
    } else {
      // Default Ash Colossus
      const rockMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.8 });
      const coreGlow = new THREE.MeshBasicMaterial({ color: 0xf97316 });

      const body = new THREE.Mesh(boxGeom, rockMat);
      body.scale.set(1.1, 1.2, 1.2);
      body.position.set(0, 0, 1.0);
      body.castShadow = true;
      root.add(body);

      const heart = new THREE.Mesh(sphereGeom, coreGlow);
      heart.scale.set(0.55, 0.55, 0.55);
      heart.position.set(0.35, 0, 1.0);
      root.add(heart);

      const hornL = new THREE.Mesh(boxGeom, rockMat);
      hornL.scale.set(0.25, 0.25, 0.7);
      hornL.position.set(0, 0.45, 1.8);
      hornL.rotation.x = 0.3;
      root.add(hornL);

      const hornR = new THREE.Mesh(boxGeom, rockMat);
      hornR.scale.set(0.25, 0.25, 0.7);
      hornR.position.set(0, -0.45, 1.8);
      hornR.rotation.x = -0.3;
      root.add(hornR);
    }
  }

  return root;
}

/**
 * Creates 3D Torque Link Brass Conduit between two towers.
 */
export function createTorqueLinkMesh(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
): THREE.Group {
  const group = new THREE.Group();

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    metalness: 0.85,
    roughness: 0.25,
  });
  const energyGlow = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
  });

  const dx = toX - fromX;
  const dy = toY - fromY;
  const length = Math.sqrt(dx * dx + dy * dy);
  const midX = (fromX + toX) / 2;
  const midY = (fromY + toY) / 2;
  const angle = Math.atan2(dy, dx);

  const pipe = new THREE.Mesh(cylinderGeom, brassMat);
  pipe.scale.set(0.08, 0.08, length * 0.85);
  pipe.rotation.x = Math.PI / 2;
  pipe.rotation.y = angle;
  pipe.position.set(midX, midY, 0.25);
  pipe.castShadow = true;
  group.add(pipe);

  const bead = new THREE.Mesh(sphereGeom, energyGlow);
  bead.name = 'energyPulse';
  bead.scale.set(0.12, 0.12, 0.12);
  bead.position.set(midX, midY, 0.25);
  group.add(bead);

  return group;
}

/**
 * Creates procedural River Ribbon along diorama perimeter.
 */
export function createRiverRibbonMesh(gridW: number): THREE.Mesh {
  const geom = new THREE.PlaneGeometry(gridW + 1.8, 1.45, 48, 6);
  const positions = geom.attributes.position;
  for (let index = 0; index < positions.count; index++) {
    const x = positions.getX(index);
    const proportion = THREE.MathUtils.clamp(x / (gridW + 1.8) + 0.5, 0, 1);
    const edges = Math.sin(proportion * Math.PI) ** 0.52;
    const curve = Math.sin(proportion * 10) * 0.25 + Math.sin(proportion * 23) * 0.11;
    positions.setXYZ(index, x, positions.getY(index) * (0.31 + 0.74 * edges) + curve,
      -(Math.max(0, (proportion - 0.885) * 8) ** 1.7));
  }
  geom.computeVertexNormals();
  const mat = new THREE.ShaderMaterial({
    ...RiverShader,
    transparent: true,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.name = 'riverRibbon';
  // Position along southern edge of diorama plateau
  mesh.position.set(gridW / 2 - 0.5, -1.12, -0.65);
  mesh.receiveShadow = true;
  return mesh;
}
