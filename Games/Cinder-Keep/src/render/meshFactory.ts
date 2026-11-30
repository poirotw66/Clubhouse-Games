import * as THREE from 'three';
import { getStoneTexture } from './proceduralTextures.ts';
import type { BiomeId, EnemyType, TowerType } from '../game/types.ts';

/**
 * Procedural mesh builder for Cinder Keep diorama assets.
 * Pure Three.js geometries and procedural materials with ZERO external assets or CDN.
 */

// Shared reusable geometries
const boxGeom = new THREE.BoxGeometry(1, 1, 1);
const cylinderGeom = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
const sphereGeom = new THREE.SphereGeometry(0.5, 16, 16);
const torusGeom = new THREE.TorusGeometry(0.4, 0.1, 12, 24);

export function createTileMesh(isFrost: boolean): THREE.Mesh {
  const geom = new THREE.BoxGeometry(0.94, 0.94, 0.35);
  const texture = getStoneTexture(isFrost);
  const mat = new THREE.MeshStandardMaterial({
    color: isFrost ? 0x94a3b8 : 0x9c888b,
    map: texture,
    roughness: 0.75,
    metalness: 0.1,
  });
  const mesh = new THREE.Mesh(geom, mat);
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

  const b1 = new THREE.Mesh(boxGeom, mat);
  b1.scale.set(0.7, 0.7, 0.8);
  b1.position.set(0, 0, 0.4);
  b1.rotation.set(0.1, 0.2, 0.15);
  b1.castShadow = true;
  b1.receiveShadow = true;
  group.add(b1);

  const b2 = new THREE.Mesh(boxGeom, mat);
  b2.scale.set(0.5, 0.5, 0.5);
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
    color: isFrost ? 0x475569 : 0x443336,
    roughness: 0.8,
  });
  const runeMat = new THREE.MeshBasicMaterial({
    color: isFrost ? 0x38bdf8 : 0xf97316,
  });

  // Left pillar
  const p1 = new THREE.Mesh(boxGeom, stoneMat);
  p1.scale.set(0.25, 0.25, 1.4);
  p1.position.set(0, -0.4, 0.7);
  p1.castShadow = true;
  group.add(p1);

  // Right pillar
  const p2 = new THREE.Mesh(boxGeom, stoneMat);
  p2.scale.set(0.25, 0.25, 1.4);
  p2.position.set(0, 0.4, 0.7);
  p2.castShadow = true;
  group.add(p2);

  // Top lintel
  const lintel = new THREE.Mesh(boxGeom, stoneMat);
  lintel.scale.set(0.35, 1.15, 0.3);
  lintel.position.set(0, 0, 1.45);
  lintel.castShadow = true;
  group.add(lintel);

  // Glowing gate rune
  const rune = new THREE.Mesh(sphereGeom, runeMat);
  rune.scale.set(0.18, 0.18, 0.18);
  rune.position.set(0.1, 0, 1.45);
  group.add(rune);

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
  base.scale.set(0.7, 0.7, 0.5);
  base.position.set(0, 0, 0.25);
  base.castShadow = true;
  group.add(base);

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
  const glowMat = new THREE.MeshBasicMaterial({
    color: type === 'coil' ? 0x38bdf8 : type === 'mortar' ? 0xf97316 : 0xfacc15,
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
    // Crossbow Ballista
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

    if (level >= 2) {
      // Dual bowstrings / brass reinforcement
      const gear = new THREE.Mesh(cylinderGeom, brassMat);
      gear.scale.set(0.35, 0.35, 0.08);
      gear.position.set(0, 0, 0.06);
      turretHead.add(gear);
    }
    if (level === 3) {
      // Glowing tips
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
    // Storm Tesla Coil
    const stem = new THREE.Mesh(cylinderGeom, darkIronMat);
    stem.scale.set(0.18, 0.18, 0.8 + level * 0.15);
    stem.position.set(0, 0, 0.4);
    stem.castShadow = true;
    turretHead.add(stem);

    // Stacked toroidal rings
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
  }

  root.add(turretHead);
  return root;
}

/**
 * Creates 3D Enemy mesh based on archetype.
 */
export function createEnemyMesh(type: EnemyType, isBoss: boolean): THREE.Group {
  const root = new THREE.Group();

  if (type === 'grunt') {
    // Skeleton Grunt
    const boneMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7 });
    const rustMat = new THREE.MeshStandardMaterial({ color: 0x713f12, roughness: 0.6 });

    // Torso & Pelvis
    const torso = new THREE.Mesh(boxGeom, boneMat);
    torso.scale.set(0.24, 0.14, 0.35);
    torso.position.set(0, 0, 0.35);
    torso.castShadow = true;
    root.add(torso);

    // Skull
    const skull = new THREE.Mesh(boxGeom, boneMat);
    skull.scale.set(0.22, 0.2, 0.22);
    skull.position.set(0, 0, 0.62);
    skull.castShadow = true;
    root.add(skull);

    // Dagger
    const blade = new THREE.Mesh(boxGeom, rustMat);
    blade.scale.set(0.35, 0.05, 0.06);
    blade.position.set(0.18, 0.16, 0.35);
    root.add(blade);
  } else if (type === 'runner') {
    // Dire Wolf Runner
    const furMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

    // Body
    const body = new THREE.Mesh(boxGeom, furMat);
    body.scale.set(0.55, 0.26, 0.28);
    body.position.set(0, 0, 0.28);
    body.castShadow = true;
    root.add(body);

    // Head
    const head = new THREE.Mesh(boxGeom, furMat);
    head.scale.set(0.26, 0.2, 0.2);
    head.position.set(0.28, 0, 0.38);
    root.add(head);

    // Glowing Eyes
    const eyes = new THREE.Mesh(sphereGeom, eyeMat);
    eyes.scale.set(0.08, 0.18, 0.06);
    eyes.position.set(0.38, 0, 0.42);
    root.add(eyes);
  } else if (type === 'golem') {
    // Armored Golem
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9, metalness: 0.2 });
    const armorPlateMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.3 });

    // Massive chest block
    const chest = new THREE.Mesh(boxGeom, stoneMat);
    chest.scale.set(0.55, 0.65, 0.55);
    chest.position.set(0, 0, 0.55);
    chest.castShadow = true;
    root.add(chest);

    // Steel chestplate
    const plate = new THREE.Mesh(boxGeom, armorPlateMat);
    plate.scale.set(0.2, 0.5, 0.45);
    plate.position.set(0.25, 0, 0.55);
    root.add(plate);

    // Heavy boulder arms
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
    // Flying Gargoyle
    const gargoyleMat = new THREE.MeshStandardMaterial({ color: 0x6b21a8, roughness: 0.6 });
    const wingMat = new THREE.MeshStandardMaterial({ color: 0x581c87, roughness: 0.5, side: THREE.DoubleSide });

    // Torso
    const body = new THREE.Mesh(boxGeom, gargoyleMat);
    body.scale.set(0.32, 0.24, 0.4);
    body.position.set(0, 0, 0);
    body.castShadow = true;
    root.add(body);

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
  } else if (type === 'boss') {
    // Colossus Boss
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.8 });
    const coreGlow = new THREE.MeshBasicMaterial({ color: 0xf97316 });

    // Colossal body
    const body = new THREE.Mesh(boxGeom, rockMat);
    body.scale.set(1.1, 1.2, 1.2);
    body.position.set(0, 0, 1.0);
    body.castShadow = true;
    root.add(body);

    // Glowing Molten Heart
    const heart = new THREE.Mesh(sphereGeom, coreGlow);
    heart.scale.set(0.55, 0.55, 0.55);
    heart.position.set(0.35, 0, 1.0);
    root.add(heart);

    // Huge horns / crest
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

  // Brass Pipe
  const pipe = new THREE.Mesh(cylinderGeom, brassMat);
  pipe.scale.set(0.08, 0.08, length * 0.85);
  pipe.rotation.x = Math.PI / 2;
  pipe.rotation.y = angle;
  pipe.position.set(midX, midY, 0.25);
  pipe.castShadow = true;
  group.add(pipe);

  // Animated pulse bead
  const bead = new THREE.Mesh(sphereGeom, energyGlow);
  bead.name = 'energyPulse';
  bead.scale.set(0.12, 0.12, 0.12);
  bead.position.set(midX, midY, 0.25);
  group.add(bead);

  return group;
}
