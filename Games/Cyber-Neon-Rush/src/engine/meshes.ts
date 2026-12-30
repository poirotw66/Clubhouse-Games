import * as THREE from 'three';
import { ROAD_HALF_WIDTH, TRACK_SEGMENT_LENGTH, type PowerupKind } from './constants.ts';
import {
  COSMETIC_CATALOG,
  type CosmeticId,
} from './progress.ts';
import type { ObstacleKind } from './obstacleProfile.ts';
import { trackOffset, trackHeading } from './trackPath.ts';
import {
  getBarrierMap,
  getBuildingMap,
  getCarMap,
  getConeMap,
  getDroneMap,
  getRoadMap,
} from './textures.ts';

export type { ObstacleKind, PowerupKind };

const NEON_CYAN = 0x22d3ee;
const NEON_MAGENTA = 0xf472b6;
const NEON_LIME = 0xa3e635;
const STRIPE = 0x67e8f9;
const LANE_STRIPE = 1.2;

// Semantic obstacle profile palettes:
// - jumpable: warm amber / gold (cone, lowBarrier)
// - slideable: cyan overhead bars (slideBar)
// - solid: crimson / magenta warning silhouettes (barrier, highGate, drone, sweepDrone, traffic)
const JUMPABLE_AMBER = 0xfbbf24;
const JUMPABLE_GOLD_EMISSIVE = 0xf59e0b;
const JUMPABLE_TIP = 0xfef08a;

const SLIDEABLE_CYAN = 0x67e8f9;
const SLIDEABLE_CYAN_EMISSIVE = 0x22d3ee;

const SOLID_CRIMSON = 0xf43f5e;
const SOLID_CRIMSON_EMISSIVE = 0xe11d48;
const SOLID_MAGENTA_EMISSIVE = 0xf472b6;
const SOLID_VIOLET_EMISSIVE = 0xa855f7;

export interface RoadPalette {
  leftRail: number;
  rightRail: number;
}

export interface CityPalette {
  primary: number;
  secondary: number;
}

/**
 * Helper to create a glowing plasma thruster nozzle + afterburner flame core.
 * The afterburner flame pivot sits at the nozzle exit and points toward -Z so
 * GameWorld can scale `flame.scale.z` cleanly on dash / boost / overdrive.
 */
function addThrusterAssembly(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  radius: number,
  color: number,
  nozzleMat: THREE.Material,
  thrusterMeshes: THREE.Mesh[],
  tiltX = 0,
  tiltY = 0,
): void {
  const mount = new THREE.Group();
  mount.position.set(x, y, z);
  mount.rotation.set(tiltX, tiltY, 0);

  const nozzle = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 1.12, radius * 1.28, 0.22, 10),
    nozzleMat,
  );
  nozzle.rotation.x = Math.PI / 2;
  mount.add(nozzle);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 1.06, radius * 0.16, 6, 12),
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 2.6,
    }),
  );
  ring.position.z = -0.11;
  mount.add(ring);

  // Flame cone points along -Z with base anchored at z = 0 of the mount.
  const flameGeo = new THREE.ConeGeometry(radius * 0.9, 0.72, 10);
  flameGeo.rotateX(-Math.PI / 2);
  flameGeo.translate(0, 0, -0.36);
  const flame = new THREE.Mesh(
    flameGeo,
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: color,
      emissiveIntensity: 3.4,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    }),
  );
  flame.position.z = -0.1;
  mount.add(flame);
  thrusterMeshes.push(flame);

  parent.add(mount);
}

/** High-detail lightweight cyberpunk wedge supercar with chassis-specific aero kits. */
export function createCarMesh(cosmeticId: CosmeticId = 'cyan'): THREE.Group {
  const cosmetic = COSMETIC_CATALOG[cosmeticId] ?? COSMETIC_CATALOG.cyan;
  const g = new THREE.Group();
  g.userData.cosmeticId = cosmeticId;
  g.userData.trailColor = cosmetic.trail;

  const bodyMat = new THREE.MeshPhysicalMaterial({
    map: getCarMap(),
    color: cosmetic.body,
    metalness: 0.72,
    roughness: 0.22,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
    emissive: cosmetic.emissive,
    emissiveIntensity: 0.44,
  });
  g.userData.bodyMat = bodyMat;

  const armorMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1120,
    metalness: 0.78,
    roughness: 0.26,
    clearcoat: 0.42,
    clearcoatRoughness: 0.22,
  });

  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x081020,
    metalness: 0.9,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    emissive: 0x0284c7,
    emissiveIntensity: 0.42,
    transparent: true,
    opacity: 0.9,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: cosmetic.trail,
    emissive: cosmetic.trail,
    emissiveIntensity: 2.9,
  });

  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xff2a6d,
    emissive: 0xff1e56,
    emissiveIntensity: 3.3,
  });

  const headLightMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xe0f2fe,
    emissiveIntensity: 3.0,
  });

  // ── 1) Sculpted Wedge Chassis & Widebody Haunches ─────────────────────────
  const underbody = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.24, 2.58), armorMat);
  underbody.position.set(0, 0.32, 0);
  g.add(underbody);

  const mainHull = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.24, 2.12), bodyMat);
  mainHull.position.set(0, 0.50, -0.14);
  g.add(mainHull);

  // Sloped wedge nose / hood
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.20, 0.94), bodyMat);
  nose.position.set(0, 0.43, 0.94);
  nose.rotation.x = 0.21;
  g.add(nose);

  // Front nose bumper & glowing front splitter
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.14, 0.24), armorMat);
  frontBumper.position.set(0, 0.30, 1.38);
  g.add(frontBumper);

  const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.05, 0.28), accentMat);
  splitter.position.set(0, 0.20, 1.44);
  g.add(splitter);

  // Cyber grille lightbar + twin recessed angular headlights
  const grilleBar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.045, 0.06), accentMat);
  grilleBar.position.set(0, 0.32, 1.49);
  g.add(grilleBar);

  for (const side of [-1, 1] as const) {
    const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.08), headLightMat);
    headlight.position.set(side * 0.48, 0.38, 1.41);
    headlight.rotation.y = side * -0.18;
    g.add(headlight);

    // Sculpted rear muscular haunch + front fender
    const rearFender = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.30, 1.12), bodyMat);
    rearFender.position.set(side * 0.70, 0.48, -0.62);
    g.add(rearFender);

    const frontFender = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.92), bodyMat);
    frontFender.position.set(side * 0.69, 0.44, 0.72);
    g.add(frontFender);

    // Side air intake & neon sill accent
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.74), armorMat);
    intake.position.set(side * 0.72, 0.40, 0.02);
    g.add(intake);

    const sillGlow = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, 1.66), accentMat);
    sillGlow.position.set(side * 0.80, 0.23, 0.0);
    g.add(sillGlow);
  }

  // ── 2) Swept Tinted Cockpit Canopy & Emissive Trim ────────────────────────
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.28, 1.0), canopyMat);
  roof.position.set(0, 0.74, -0.14);
  g.add(roof);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.09, 0.62), canopyMat);
  windshield.position.set(0, 0.70, 0.48);
  windshield.rotation.x = 0.48;
  g.add(windshield);

  const fastback = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.09, 0.74), canopyMat);
  fastback.position.set(0, 0.71, -0.78);
  fastback.rotation.x = -0.34;
  g.add(fastback);

  for (const side of [-1, 1] as const) {
    const canopyTrim = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, 1.06), accentMat);
    canopyTrim.position.set(side * 0.54, 0.86, -0.14);
    g.add(canopyTrim);

    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.62), accentMat);
    aPillar.position.set(side * 0.51, 0.73, 0.48);
    aPillar.rotation.x = 0.48;
    g.add(aPillar);
  }

  // ── 3) Rear Diffuser, Taillight Strip & Thruster Nozzles ──────────────────
  const rearFascia = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.28, 0.14), armorMat);
  rearFascia.position.set(0, 0.44, -1.32);
  g.add(rearFascia);

  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.14, 0.24), armorMat);
  diffuser.position.set(0, 0.22, -1.34);
  g.add(diffuser);

  for (const fx of [-0.42, 0, 0.42]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.28), armorMat);
    fin.position.set(fx, 0.22, -1.38);
    g.add(fin);
  }

  // Full-width cyberpunk taillight strip + vertical corner blades
  const tailStrip = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.085, 0.07), tailMat);
  tailStrip.position.set(0, 0.54, -1.40);
  g.add(tailStrip);

  for (const side of [-1, 1] as const) {
    const tailTick = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.16, 0.07), tailMat);
    tailTick.position.set(side * 0.73, 0.48, -1.40);
    g.add(tailTick);
  }

  const thrusterMeshes: THREE.Mesh[] = [];
  if (cosmeticId === 'gold') {
    // Overlord: quad hypercar thrusters
    for (const tx of [-0.48, -0.20, 0.20, 0.48]) {
      addThrusterAssembly(g, tx, 0.35, -1.38, 0.095, cosmetic.trail, armorMat, thrusterMeshes);
    }
  } else {
    // Twin standard thrusters
    for (const tx of [-0.36, 0.36]) {
      addThrusterAssembly(g, tx, 0.35, -1.38, 0.115, cosmetic.trail, armorMat, thrusterMeshes);
    }
  }
  g.userData.thrusterMeshes = thrusterMeshes;

  // ── 4) Emissive Neon Underglow Plane ──────────────────────────────────────
  const underglow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 2.9),
    new THREE.MeshBasicMaterial({
      color: cosmetic.trail,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  underglow.rotation.x = -Math.PI / 2;
  underglow.position.set(0, 0.05, 0);
  g.add(underglow);

  const underglowCore = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 2.05),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  underglowCore.rotation.x = -Math.PI / 2;
  underglowCore.position.set(0, 0.055, 0);
  g.add(underglowCore);

  // ── 5) 4 Stylized Wheels with Glowing Neon Rim Rings ──────────────────────
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.88, metalness: 0.15 });
  const hubMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.25 });
  for (const side of [-1, 1] as const) {
    for (const wz of [-0.88, 0.88]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.24, 12), tireMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(side * 0.76, 0.30, wz);
      g.add(wheel);

      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.26, 8), hubMat);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(side * 0.76, 0.30, wz);
      g.add(hub);

      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.032, 6, 14), accentMat);
      rim.rotation.y = Math.PI / 2;
      rim.position.set(side * 0.885, 0.30, wz);
      g.add(rim);
    }
  }

  // ── 6) Distinct Chassis-Specific Aero Silhouette per Cosmetic ─────────────
  if (cosmeticId === 'cyan') {
    // Interceptor: balanced twin-strut rear GT wing + dorsal light strip
    for (const side of [-1, 1] as const) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.34, 0.22), armorMat);
      strut.position.set(side * 0.46, 0.76, -1.24);
      strut.rotation.x = -0.18;
      g.add(strut);

      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.44), armorMat);
      endplate.position.set(side * 0.85, 0.94, -1.28);
      g.add(endplate);

      const plateGlow = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.045, 0.46), accentMat);
      plateGlow.position.set(side * 0.86, 1.03, -1.28);
      g.add(plateGlow);
    }
    const gtWing = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.06, 0.34), bodyMat);
    gtWing.position.set(0, 0.95, -1.28);
    gtWing.rotation.x = -0.10;
    g.add(gtWing);

    const dorsalStrip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 2.28), accentMat);
    dorsalStrip.position.set(0, 0.90, -0.05);
    g.add(dorsalStrip);
  } else if (cosmeticId === 'magenta') {
    // Drift Blade: razor-sharp swept forward canards + split twin tail blades
    for (const side of [-1, 1] as const) {
      const canard = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.46), armorMat);
      canard.position.set(side * 0.88, 0.34, 1.02);
      canard.rotation.set(0.12, side * -0.45, side * 0.14);
      g.add(canard);

      const canardEdge = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.045, 0.07), accentMat);
      canardEdge.position.set(side * 0.90, 0.35, 1.22);
      canardEdge.rotation.y = side * -0.45;
      g.add(canardEdge);

      // Split twin angled tail blades
      const tailBlade = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.44, 0.56), bodyMat);
      tailBlade.position.set(side * 0.68, 0.84, -1.24);
      tailBlade.rotation.set(-0.24, side * 0.14, side * -0.42);
      g.add(tailBlade);

      const bladeNeon = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.60), accentMat);
      bladeNeon.position.set(side * 0.77, 1.02, -1.28);
      bladeNeon.rotation.set(-0.24, side * 0.14, side * -0.42);
      g.add(bladeNeon);
    }
  } else if (cosmeticId === 'lime') {
    // Hopper: elevated cyber-buggy roll cage + twin angled jump-thruster pods
    for (const side of [-1, 1] as const) {
      const cageRail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 1.38), armorMat);
      cageRail.position.set(side * 0.56, 1.02, -0.18);
      g.add(cageRail);

      const cageFrontPost = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.44, 0.065), armorMat);
      cageFrontPost.position.set(side * 0.58, 0.82, 0.56);
      cageFrontPost.rotation.x = 0.44;
      g.add(cageFrontPost);

      const cageRearPost = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.54, 0.065), armorMat);
      cageRearPost.position.set(side * 0.58, 0.80, -0.98);
      cageRearPost.rotation.x = -0.42;
      g.add(cageRearPost);

      // Twin angled jump-thruster pods on rear flanks
      const podBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.64), bodyMat);
      podBody.position.set(side * 0.88, 0.66, -0.88);
      podBody.rotation.set(-0.22, side * 0.16, 0);
      g.add(podBody);

      addThrusterAssembly(
        g,
        side * 0.92,
        0.60,
        -1.18,
        0.09,
        cosmetic.trail,
        armorMat,
        thrusterMeshes,
        -0.22,
        side * 0.16,
      );
    }
    for (const cz of [0.38, -0.18, -0.78]) {
      const crossBar = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.065, 0.07), accentMat);
      crossBar.position.set(0, 1.03, cz);
      g.add(crossBar);
    }
  } else if (cosmeticId === 'ice') {
    // Chrono: wide aerodynamic side skirts + twin cryo-fin dorsal stabilizers
    for (const side of [-1, 1] as const) {
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 2.22), armorMat);
      skirt.position.set(side * 0.90, 0.20, -0.02);
      g.add(skirt);

      const skirtGlow = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 2.28), accentMat);
      skirtGlow.position.set(side * 1.02, 0.21, -0.02);
      g.add(skirtGlow);

      // Twin cryo-fin dorsal stabilizers
      const cryoFin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 1.18), bodyMat);
      cryoFin.position.set(side * 0.34, 0.86, -0.86);
      cryoFin.rotation.x = -0.08;
      g.add(cryoFin);

      const cryoEdge = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 1.22), accentMat);
      cryoEdge.position.set(side * 0.34, 1.00, -0.88);
      cryoEdge.rotation.x = -0.08;
      g.add(cryoEdge);
    }
  } else if (cosmeticId === 'gold') {
    // Overlord: central hypercar shark-fin + aggressive tri-element rear wing
    const sharkFin = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.34, 1.22), bodyMat);
    sharkFin.position.set(0, 0.92, -0.78);
    g.add(sharkFin);

    const sharkCrest = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 1.26), accentMat);
    sharkCrest.position.set(0, 1.10, -0.78);
    g.add(sharkCrest);

    for (const side of [-1, 1] as const) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.26), armorMat);
      pylon.position.set(side * 0.52, 0.84, -1.26);
      pylon.rotation.x = -0.15;
      g.add(pylon);

      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.38, 0.52), armorMat);
      endplate.position.set(side * 0.90, 1.00, -1.30);
      g.add(endplate);

      const goldTrim = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.54), accentMat);
      goldTrim.position.set(side * 0.91, 1.18, -1.30);
      g.add(goldTrim);
    }
    // Tri-element stacked hypercar wing
    for (let tier = 0; tier < 3; tier++) {
      const wMesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.76 - tier * 0.06, 0.045, 0.26 - tier * 0.03),
        tier === 1 ? accentMat : bodyMat,
      );
      wMesh.position.set(0, 0.87 + tier * 0.11, -1.25 - tier * 0.06);
      wMesh.rotation.x = -0.12 - tier * 0.06;
      g.add(wMesh);
    }
  }

  // ── 7) Preserved Rear Trail Mesh, Shield Bubble & New Overdrive Aura ──────
  const trail = new THREE.Mesh(
    new THREE.BoxGeometry(0.96, 0.08, 0.68),
    new THREE.MeshStandardMaterial({
      color: cosmetic.trail,
      emissive: cosmetic.trail,
      emissiveIntensity: 3.1,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    }),
  );
  trail.position.set(0, 0.34, -1.56);
  g.add(trail);
  g.userData.trailMesh = trail;

  // Shield bubble (toggled visible when shield is active).
  const shield = new THREE.Mesh(
    new THREE.SphereGeometry(1.62, 16, 12),
    new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.4,
      transparent: true,
      opacity: 0.22,
      metalness: 0.2,
      roughness: 0.35,
      depthWrite: false,
    }),
  );
  shield.position.y = 0.68;
  shield.visible = false;
  g.add(shield);
  g.userData.shieldMesh = shield;

  // Overdrive Aura: sleek translucent golden/magenta wireframe energy shell.
  const overdriveGeo = new THREE.IcosahedronGeometry(1.36, 1);
  overdriveGeo.scale(1.06, 0.66, 1.48);
  const overdriveAura = new THREE.Mesh(
    overdriveGeo,
    new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf472b6,
      emissiveIntensity: 2.8,
      wireframe: true,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    }),
  );
  overdriveAura.position.set(0, 0.62, 0);
  overdriveAura.visible = false;
  g.add(overdriveAura);
  g.userData.overdriveAuraMesh = overdriveAura;

  return g;
}

export function createTrailSpark(color: number): THREE.Mesh {
  return new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.11, 0.92),
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 3.5,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    }),
  );
}

/** Sleek elongated neon speed-tail ribbon for dash / boost / overdrive streaks. */
export function createAfterimageRibbon(color: number): THREE.Mesh {
  return new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.08, 2.75),
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 3.6,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    }),
  );
}

export function createObstacleMesh(
  kind: ObstacleKind | 'sweepDrone' | 'traffic',
): THREE.Group {
  const g = new THREE.Group();
  const k: string = kind;
  g.userData.kind = kind;

  if (k === 'barrier') {
    // Solid barrier: crimson warning block with crimson hazard bar (no ambiguous lime)
    const block = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 1.1, 0.7),
      new THREE.MeshStandardMaterial({
        map: getBarrierMap(),
        color: 0xffffff,
        metalness: 0.45,
        roughness: 0.35,
        emissive: SOLID_CRIMSON_EMISSIVE,
        emissiveIntensity: 0.85,
      }),
    );
    block.position.y = 0.55;
    g.add(block);
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 0.12, 0.12),
      new THREE.MeshStandardMaterial({
        color: SOLID_CRIMSON,
        emissive: SOLID_CRIMSON_EMISSIVE,
        emissiveIntensity: 2.2,
      }),
    );
    bar.position.y = 1.2;
    g.add(bar);
  } else if (k === 'cone') {
    // Jumpable cone: warm amber/gold body and glowing gold base ring
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.45, 1.1, 10),
      new THREE.MeshStandardMaterial({
        map: getConeMap(),
        color: 0xffffff,
        emissive: JUMPABLE_GOLD_EMISSIVE,
        emissiveIntensity: 0.95,
      }),
    );
    cone.position.y = 0.55;
    g.add(cone);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.38, 0.06, 8, 16),
      new THREE.MeshStandardMaterial({
        color: JUMPABLE_AMBER,
        emissive: JUMPABLE_GOLD_EMISSIVE,
        emissiveIntensity: 1.8,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.15;
    g.add(ring);
  } else if (k === 'drone') {
    // Solid drone: crimson warning silhouette with crimson/magenta warning rotor
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 0.28, 1.2),
      new THREE.MeshStandardMaterial({
        map: getDroneMap(),
        color: 0xffffff,
        metalness: 0.75,
        roughness: 0.2,
        emissive: SOLID_CRIMSON_EMISSIVE,
        emissiveIntensity: 0.8,
      }),
    );
    body.position.y = 1.6;
    g.add(body);
    const rotor = new THREE.Mesh(
      new THREE.TorusGeometry(0.55, 0.05, 8, 20),
      new THREE.MeshStandardMaterial({
        color: SOLID_CRIMSON,
        emissive: SOLID_MAGENTA_EMISSIVE,
        emissiveIntensity: 1.8,
      }),
    );
    rotor.rotation.x = Math.PI / 2;
    rotor.position.y = 1.6;
    g.add(rotor);
    g.userData.spin = rotor;
  } else if (k === 'lowBarrier') {
    // Jumpable low barrier: warm amber body and gold glowing tip
    const block = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 0.55, 0.65),
      new THREE.MeshStandardMaterial({
        color: JUMPABLE_AMBER,
        metalness: 0.4,
        roughness: 0.4,
        emissive: JUMPABLE_GOLD_EMISSIVE,
        emissiveIntensity: 0.95,
      }),
    );
    block.position.y = 0.28;
    g.add(block);
    const tip = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.1, 0.1),
      new THREE.MeshStandardMaterial({
        color: JUMPABLE_TIP,
        emissive: JUMPABLE_AMBER,
        emissiveIntensity: 2.0,
      }),
    );
    tip.position.y = 0.62;
    g.add(tip);
  } else if (k === 'highGate') {
    // Solid high gate: crimson posts, lintel and hazard force beam
    const postL = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 2.4, 0.28),
      new THREE.MeshStandardMaterial({
        color: SOLID_CRIMSON,
        emissive: SOLID_MAGENTA_EMISSIVE,
        emissiveIntensity: 1.2,
      }),
    );
    postL.position.set(-0.75, 1.2, 0);
    g.add(postL);
    const postR = postL.clone();
    postR.position.x = 0.75;
    g.add(postR);
    const lintel = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.35, 0.35),
      new THREE.MeshStandardMaterial({
        color: SOLID_CRIMSON,
        emissive: SOLID_CRIMSON_EMISSIVE,
        emissiveIntensity: 1.7,
      }),
    );
    lintel.position.y = 2.15;
    g.add(lintel);
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 1.1, 0.25),
      new THREE.MeshStandardMaterial({
        color: 0x881337,
        emissive: SOLID_CRIMSON_EMISSIVE,
        emissiveIntensity: 1.0,
        transparent: true,
        opacity: 0.85,
      }),
    );
    beam.position.y = 1.0;
    g.add(beam);
  } else if (k === 'slideBar') {
    // Slideable overhead bar: high-visibility cyan bar and ground guide
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.35, 0.35),
      new THREE.MeshStandardMaterial({
        color: SLIDEABLE_CYAN,
        emissive: SLIDEABLE_CYAN_EMISSIVE,
        emissiveIntensity: 1.8,
      }),
    );
    bar.position.y = 1.35;
    g.add(bar);
    const hint = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.08, 0.08),
      new THREE.MeshStandardMaterial({
        color: SLIDEABLE_CYAN,
        emissive: SLIDEABLE_CYAN_EMISSIVE,
        emissiveIntensity: 2.0,
      }),
    );
    hint.position.y = 0.35;
    g.add(hint);
  } else if (k === 'sweepDrone') {
    // Angular hunter drone with dual crimson/violet wing blades, scanner eye, rotor, & ground telegraph arrow
    const hullMat = new THREE.MeshStandardMaterial({
      color: 0x1e1b4b,
      metalness: 0.78,
      roughness: 0.22,
      emissive: SOLID_VIOLET_EMISSIVE,
      emissiveIntensity: 0.65,
    });
    const bladeGlowMat = new THREE.MeshStandardMaterial({
      color: SOLID_CRIMSON,
      emissive: SOLID_CRIMSON_EMISSIVE,
      emissiveIntensity: 2.8,
    });
    const violetGlowMat = new THREE.MeshStandardMaterial({
      color: 0xd8b4fe,
      emissive: SOLID_VIOLET_EMISSIVE,
      emissiveIntensity: 2.6,
    });

    const coreGeo = new THREE.OctahedronGeometry(0.54, 0);
    coreGeo.scale(1.15, 0.52, 1.38);
    const core = new THREE.Mesh(coreGeo, hullMat);
    core.position.y = 1.55;
    g.add(core);

    // Dual angular swept wing blades
    for (const side of [-1, 1] as const) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.10, 0.42), hullMat);
      wing.position.set(side * 0.74, 1.56, 0.06);
      wing.rotation.set(0, side * -0.34, side * -0.16);
      g.add(wing);

      const wingEdge = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.06, 0.08), bladeGlowMat);
      wingEdge.position.set(side * 0.76, 1.56, -0.14);
      wingEdge.rotation.set(0, side * -0.34, side * -0.16);
      g.add(wingEdge);

      const wingTip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.52), violetGlowMat);
      wingTip.position.set(side * 1.08, 1.50, 0.16);
      wingTip.rotation.y = side * -0.22;
      g.add(wingTip);
    }

    // Pulsing central scanner eye facing the player (-Z)
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 10, 10),
      new THREE.MeshStandardMaterial({
        color: 0xff2a6d,
        emissive: 0xff0044,
        emissiveIntensity: 3.6,
      }),
    );
    eye.position.set(0, 1.52, -0.64);
    g.add(eye);
    g.userData.eyeMesh = eye;

    // Spinning violet/crimson hunter rotor ring
    const rotor = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.055, 8, 20),
      violetGlowMat,
    );
    rotor.rotation.x = Math.PI / 2;
    rotor.position.y = 1.66;
    g.add(rotor);
    g.userData.spin = rotor;

    // Ground-projected lane-sweep telegraph arrow (points along +X by default, visible = false initially)
    const arrowGroup = new THREE.Group();
    arrowGroup.position.set(0, 0.12, 0);
    arrowGroup.visible = false;

    const arrowMat = new THREE.MeshStandardMaterial({
      color: 0xff3366,
      emissive: 0xff1e56,
      emissiveIntensity: 3.2,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });

    const shaft = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.04, 0.22), arrowMat);
    shaft.position.set(0.15, 0, 0);
    arrowGroup.add(shaft);

    // Double chevron arrowheads pointing toward +X
    for (const cx of [0.58, 1.02]) {
      for (const s of [-1, 1] as const) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.045, 0.14), arrowMat);
        arm.position.set(cx - 0.14, 0.01, s * 0.22);
        arm.rotation.y = s * 0.68;
        arrowGroup.add(arm);
      }
    }

    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 1.05),
      new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.set(0.35, -0.02, 0);
    arrowGroup.add(halo);

    g.add(arrowGroup);
    g.userData.arrowMesh = arrowGroup;
  } else if (k === 'traffic') {
    // Moving cyberpunk cruiser / delivery van: boxy silhouette, dark metallic hull,
    // unmistakable glowing red twin tail-lights facing the player (-Z), cyan/amber windshield & side strips.
    const hullMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      metalness: 0.66,
      roughness: 0.34,
      emissive: 0x0f172a,
      emissiveIntensity: 0.35,
    });
    const upperMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.6,
      roughness: 0.32,
    });
    const tailMat = new THREE.MeshStandardMaterial({
      color: 0xff1e42,
      emissive: 0xff0033,
      emissiveIntensity: 3.8,
    });
    const windMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.9,
      metalness: 0.4,
      roughness: 0.15,
    });
    const sideNeonMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.5,
    });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.9 });

    // Lower armored chassis
    const lower = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.62, 3.36), hullMat);
    lower.position.set(0, 0.56, 0);
    g.add(lower);

    // Boxy futuristic van cabin / cargo shell
    const upper = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.66, 2.58), upperMat);
    upper.position.set(0, 1.15, -0.18);
    g.add(upper);

    // Sloped front cab brow
    const noseCap = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.46, 0.62), upperMat);
    noseCap.position.set(0, 0.98, 1.24);
    noseCap.rotation.x = 0.34;
    g.add(noseCap);

    // Glowing cyan wrap-around windshield + roof visor bar
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.34, 0.10), windMat);
    windshield.position.set(0, 1.08, 1.44);
    windshield.rotation.x = 0.32;
    g.add(windshield);

    const roofVisor = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.08, 0.24), windMat);
    roofVisor.position.set(0, 1.50, 0.92);
    g.add(roofVisor);

    // Bright glowing red twin tail-lights facing the player (-Z) + upper brake bar
    for (const side of [-1, 1] as const) {
      const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.09), tailMat);
      tailLight.position.set(side * 0.54, 0.68, -1.69);
      g.add(tailLight);

      const roofMarker = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.09, 0.09), sideNeonMat);
      roofMarker.position.set(side * 0.58, 1.46, -1.46);
      g.add(roofMarker);

      // Side amber neon strips along van flanks
      const sideStrip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 3.06), sideNeonMat);
      sideStrip.position.set(side * 0.86, 0.56, 0);
      g.add(sideStrip);

      // Front headlights (+Z)
      const head = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.14, 0.08),
        new THREE.MeshStandardMaterial({
          color: 0xfef9c3,
          emissive: 0xfef08a,
          emissiveIntensity: 2.4,
        }),
      );
      head.position.set(side * 0.54, 0.52, 1.69);
      g.add(head);

      // 4 wheels
      for (const wz of [-1.06, 1.06]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.24, 10), tireMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(side * 0.82, 0.30, wz);
        g.add(wheel);
      }
    }

    const brakeBar = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.09, 0.08), tailMat);
    brakeBar.position.set(0, 1.38, -1.48);
    g.add(brakeBar);
  }

  return g;
}

/** Collectible neon ring — drive through for a speed burst. */
export function createBoostRing(): THREE.Group {
  const g = new THREE.Group();
  const tor = new THREE.Mesh(
    new THREE.TorusGeometry(1.05, 0.12, 10, 28),
    new THREE.MeshStandardMaterial({
      color: 0xa3e635,
      emissive: NEON_LIME,
      emissiveIntensity: 2.2,
      metalness: 0.4,
      roughness: 0.25,
    }),
  );
  tor.rotation.y = Math.PI / 2;
  tor.position.y = 1.1;
  g.add(tor);
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 12, 12),
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: 2.5,
    }),
  );
  core.position.y = 1.1;
  g.add(core);
  g.userData.spin = tor;
  g.userData.pickupKind = 'boost';
  return g;
}

const POWERUP_COLORS: Record<PowerupKind, { body: number; emissive: number }> = {
  shield: { body: 0x67e8f9, emissive: 0x22d3ee },
  magnet: { body: 0xfbbf24, emissive: 0xf59e0b },
  multiplier: { body: 0xf0abfc, emissive: 0xf472b6 },
  slowmo: { body: 0xbef264, emissive: 0xa3e635 },
};

/** Distinct floating orb for run power-ups. */
export function createPowerupMesh(kind: PowerupKind): THREE.Group {
  const g = new THREE.Group();
  const palette = POWERUP_COLORS[kind];
  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.55, 0),
    new THREE.MeshStandardMaterial({
      color: palette.body,
      emissive: palette.emissive,
      emissiveIntensity: 2.0,
      metalness: 0.35,
      roughness: 0.25,
    }),
  );
  core.position.y = 1.05;
  g.add(core);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.75, 0.07, 8, 24),
    new THREE.MeshStandardMaterial({
      color: palette.body,
      emissive: palette.emissive,
      emissiveIntensity: 1.6,
    }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 1.05;
  g.add(ring);
  g.userData.spin = ring;
  g.userData.pickupKind = kind;
  return g;
}

// ── New Track Interactables & 3D VFX Factories ──────────────────────────────

/** Glowing floor overcharge strip lying flush on the road at y = 0.08. */
export function createChargeStrip(length = 14): THREE.Group {
  const g = new THREE.Group();
  g.userData.length = length;

  const pad = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, length),
    new THREE.MeshBasicMaterial({
      color: NEON_CYAN,
      transparent: true,
      opacity: 0.30,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(0, 0.08, 0);
  g.add(pad);

  const railMat = new THREE.MeshStandardMaterial({
    color: NEON_LIME,
    emissive: NEON_LIME,
    emissiveIntensity: 2.9,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  for (const side of [-1, 1] as const) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.035, length), railMat);
    rail.position.set(side * 0.92, 0.085, 0);
    g.add(rail);
  }

  const cyanChevronMat = new THREE.MeshStandardMaterial({
    color: 0x67e8f9,
    emissive: NEON_CYAN,
    emissiveIntensity: 3.1,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const limeChevronMat = new THREE.MeshStandardMaterial({
    color: 0xd9f99d,
    emissive: NEON_LIME,
    emissiveIntensity: 3.1,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });

  const step = 2.0;
  const count = Math.max(2, Math.floor(length / step));
  const startZ = -((count - 1) * step) / 2;
  for (let i = 0; i < count; i++) {
    const cz = startZ + i * step;
    const mat = i % 2 === 0 ? cyanChevronMat : limeChevronMat;
    for (const side of [-1, 1] as const) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.035, 0.16), mat);
      arm.position.set(side * 0.36, 0.095, cz);
      // Apex points toward +Z (direction of travel)
      arm.rotation.y = side * 0.52;
      g.add(arm);
    }
  }

  return g;
}

/** Glowing holographic wedge jump ramp (length ~4.5m, width ~1.9m, rises toward +Z). */
export function createHoloRamp(): THREE.Group {
  const g = new THREE.Group();
  const rampLen = 4.5;
  const rampWidth = 1.9;
  const peakY = 1.14;
  const baseY = 0.04;
  const rise = peakY - baseY;
  const slopeLen = Math.hypot(rampLen, rise);
  const pitch = Math.atan2(rise, rampLen);

  // Translucent cyan holographic sloped deck (negative X rotation elevates +Z)
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(rampWidth - 0.08, 0.07, slopeLen),
    new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: NEON_CYAN,
      emissiveIntensity: 2.3,
      transparent: true,
      opacity: 0.54,
      depthWrite: false,
    }),
  );
  deck.position.set(0, baseY + rise / 2, 0);
  deck.rotation.x = -pitch;
  g.add(deck);

  // Pulsing gold side guide rails + rear holographic vertical supports
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfbbf24,
    emissiveIntensity: 3.1,
  });

  for (const side of [-1, 1] as const) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.14, slopeLen), goldMat);
    rail.position.set(side * (rampWidth / 2), baseY + rise / 2 + 0.04, 0);
    rail.rotation.x = -pitch;
    g.add(rail);

    const pillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.10, rise, 0.12),
      new THREE.MeshStandardMaterial({
        color: NEON_CYAN,
        emissive: NEON_CYAN,
        emissiveIntensity: 2.2,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    );
    pillar.position.set(side * (rampWidth / 2), baseY + rise / 2, rampLen / 2 - 0.06);
    g.add(pillar);
  }

  // Launch lip energy bar at top (+Z)
  const lip = new THREE.Mesh(new THREE.BoxGeometry(rampWidth + 0.14, 0.10, 0.14), goldMat);
  lip.position.set(0, peakY + 0.02, rampLen / 2);
  g.add(lip);

  // Climbing holographic chevrons along the ramp deck pointing toward +Z
  for (const t of [0.22, 0.50, 0.78]) {
    const cz = -rampLen / 2 + rampLen * t;
    const cy = baseY + rise * t + 0.06;
    for (const side of [-1, 1] as const) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.045, 0.14), goldMat);
      arm.position.set(side * 0.30, cy, cz);
      arm.rotation.set(-pitch, side * 0.52, 0);
      g.add(arm);
    }
  }

  return g;
}

/** Bright neon torus shockwave ring lying flat (rotation.x = Math.PI / 2) for EMP & air-slam. */
export function createEmpRing(color = NEON_CYAN): THREE.Mesh {
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.0, 0.14, 10, 32),
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 3.4,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    }),
  );
  ring.rotation.x = Math.PI / 2;
  return ring;
}

/** Small glowing octahedral crystal shard for obstacle shatter explosions. */
export function createDebrisShard(color: number): THREE.Mesh {
  const geo = new THREE.OctahedronGeometry(0.24, 0);
  geo.scale(0.85, 1.35, 0.65);
  return new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 2.6,
      metalness: 0.45,
      roughness: 0.22,
      transparent: true,
      opacity: 0.95,
    }),
  );
}

/** Dramatic overhead neon highway portal arch spanning all 3 lanes cleanly outside the rails. */
export function createZonePortal(
  primaryColor = NEON_CYAN,
  accentColor = NEON_MAGENTA,
): THREE.Group {
  const g = new THREE.Group();
  const pillarX = ROAD_HALF_WIDTH + 0.9; // 4.5m from center — safely outside road rails (±3.85)
  const archHeight = 8.8;

  const darkFrameMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.72,
    roughness: 0.32,
  });
  const primaryMat = new THREE.MeshStandardMaterial({
    color: primaryColor,
    emissive: primaryColor,
    emissiveIntensity: 3.0,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 2.9,
  });
  const holoMat = new THREE.MeshBasicMaterial({
    color: primaryColor,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });

  // Twin vertical cyber pillars + plinth bases + neon channels + holographic chevron fins
  for (const side of [-1, 1] as const) {
    const px = side * pillarX;
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.72, archHeight, 0.95), darkFrameMat);
    pillar.position.set(px, archHeight / 2, 0);
    g.add(pillar);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.9, 1.35), darkFrameMat);
    plinth.position.set(px, 0.45, 0);
    g.add(plinth);

    const innerStrip = new THREE.Mesh(new THREE.BoxGeometry(0.14, archHeight - 0.6, 0.22), primaryMat);
    innerStrip.position.set(px - side * 0.38, archHeight / 2, 0);
    g.add(innerStrip);

    const frontStrip = new THREE.Mesh(new THREE.BoxGeometry(0.16, archHeight - 0.8, 0.12), accentMat);
    frontStrip.position.set(px, archHeight / 2, -0.50);
    g.add(frontStrip);

    // Rooftop crown spire
    const spire = new THREE.Mesh(new THREE.BoxGeometry(0.20, 1.6, 0.20), accentMat);
    spire.position.set(px, archHeight + 0.8, 0);
    g.add(spire);

    // Holographic chevron fins framing the portal (safely clear of the 3 lanes)
    for (const fy of [2.6, 4.6, 6.6]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.16, 0.38), accentMat);
      fin.position.set(px - side * 0.72, fy, 0);
      fin.rotation.z = side * 0.38;
      g.add(fin);
    }
  }

  // Overhead spanning crossbar & twin neon lightbars
  const span = pillarX * 2 + 0.9;
  const crossbar = new THREE.Mesh(new THREE.BoxGeometry(span, 0.72, 0.95), darkFrameMat);
  crossbar.position.set(0, archHeight, 0);
  g.add(crossbar);

  const lowerBar = new THREE.Mesh(new THREE.BoxGeometry(span - 0.4, 0.18, 0.28), primaryMat);
  lowerBar.position.set(0, archHeight - 0.42, -0.34);
  g.add(lowerBar);

  const upperBar = new THREE.Mesh(new THREE.BoxGeometry(span + 0.3, 0.14, 0.22), accentMat);
  upperBar.position.set(0, archHeight + 0.40, -0.38);
  g.add(upperBar);

  // Translucent holographic portal curtain high overhead
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(pillarX * 2 - 0.8, 1.8), holoMat);
  curtain.position.set(0, archHeight - 1.35, 0);
  g.add(curtain);

  return g;
}

/** High-visibility pulsing crimson danger ring + crosshair flat on the road at y = 0.12. */
export function createAirstrikeReticle(): THREE.Group {
  const g = new THREE.Group();

  const crimsonMat = new THREE.MeshStandardMaterial({
    color: 0xff1e42,
    emissive: 0xff0033,
    emissiveIntensity: 3.5,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });

  const innerMat = new THREE.MeshStandardMaterial({
    color: 0xfda4af,
    emissive: 0xf43f5e,
    emissiveIntensity: 3.0,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });

  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.085, 8, 28), crimsonMat);
  outerRing.rotation.x = Math.PI / 2;
  outerRing.position.y = 0.12;
  g.add(outerRing);

  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.60, 0.055, 8, 24), innerMat);
  innerRing.rotation.x = Math.PI / 2;
  innerRing.position.y = 0.13;
  g.add(innerRing);

  // 4-way rotating tactical crosshair
  const crosshair = new THREE.Group();
  crosshair.position.y = 0.13;
  for (const s of [-1, 1] as const) {
    const barX = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.04, 0.10), crimsonMat);
    barX.position.set(s * 0.96, 0, 0);
    crosshair.add(barX);

    const barZ = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.04, 0.88), crimsonMat);
    barZ.position.set(0, 0, s * 0.96);
    crosshair.add(barZ);
  }
  g.add(crosshair);
  g.userData.spin = crosshair;

  const coreDisc = new THREE.Mesh(
    new THREE.CircleGeometry(1.12, 24),
    new THREE.MeshBasicMaterial({
      color: 0xe11d48,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  coreDisc.rotation.x = -Math.PI / 2;
  coreDisc.position.y = 0.11;
  g.add(coreDisc);
  g.userData.coreMesh = coreDisc;

  return g;
}

// ── Zone-Reactive Road & Dynamic Neon Skyline ────────────────────────────────

/** Helper to connect two 2D rib vertices cleanly in an arch's local XY plane. */
function addArchRibSegment(
  parent: THREE.Group,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  thickness: number,
  depth: number,
  frameMat: THREE.Material,
  stripMat: THREE.Material,
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 0.01) return;

  const midX = (x1 + x2) * 0.5;
  const midY = (y1 + y2) * 0.5;
  const angle = Math.atan2(dy, dx);

  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(len + thickness * 0.42, thickness, depth),
    frameMat,
  );
  frame.position.set(midX, midY, 0);
  frame.rotation.z = angle;
  parent.add(frame);

  // Compute inward-facing normal toward highway centerline (0, 2.8)
  const nx1 = -dy / len;
  const ny1 = dx / len;
  const toCenterX = -midX;
  const toCenterY = 2.8 - midY;
  const sign = nx1 * toCenterX + ny1 * toCenterY >= 0 ? 1 : -1;
  const inX = nx1 * sign;
  const inY = ny1 * sign;

  const stripOffset = thickness * 0.54;
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(len * 0.92, 0.1, depth * 0.42),
    stripMat,
  );
  strip.position.set(midX + inX * stripOffset, midY + inY * stripOffset, 0);
  strip.rotation.z = angle;
  parent.add(strip);
}

/**
 * Sleek octagonal cyberpunk highway tunnel rib spanning cleanly outside all 3 lanes
 * (base x = ±4.22, shoulder y = 6.2, high-vaulted crown y = 7.62 > CAMERA_HEIGHT = 7.2
 * so it never obstructs driver vision).
 */
function createTunnelArch(
  archZ: number,
  leftHue: number,
  rightHue: number,
  archIndex: number,
): THREE.Group {
  const arch = new THREE.Group();
  arch.position.set(trackOffset(archZ), 0, archZ);
  arch.rotation.y = trackHeading(archZ);

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x0c1428,
    metalness: 0.78,
    roughness: 0.28,
  });
  const leftStripMat = new THREE.MeshStandardMaterial({
    color: leftHue,
    emissive: leftHue,
    emissiveIntensity: 3.1,
  });
  const rightStripMat = new THREE.MeshStandardMaterial({
    color: rightHue,
    emissive: rightHue,
    emissiveIntensity: 3.1,
  });
  const crownStripMat = archIndex % 2 === 0 ? leftStripMat : rightStripMat;
  const facetMat = new THREE.MeshBasicMaterial({
    color: archIndex % 2 === 0 ? leftHue : rightHue,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });

  for (const side of [-1, 1] as const) {
    const sideStrip = side < 0 ? leftStripMat : rightStripMat;

    // Ground anchor plinth outside the road rail (±3.85)
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.56, 0.68), frameMat);
    plinth.position.set(side * 4.22, 0.28, 0);
    arch.add(plinth);

    // Lower outward-angled tunnel wall rib
    addArchRibSegment(
      arch,
      side * 4.22,
      0.15,
      side * 4.68,
      2.85,
      0.26,
      0.44,
      frameMat,
      sideStrip,
    );

    // Upper inward-angled octagonal shoulder rib reaching y = 6.2
    addArchRibSegment(
      arch,
      side * 4.68,
      2.85,
      side * 3.32,
      6.2,
      0.24,
      0.42,
      frameMat,
      sideStrip,
    );

    // High-vaulted upper canopy arm rising strictly above CAMERA_HEIGHT (7.2)
    addArchRibSegment(
      arch,
      side * 3.32,
      6.2,
      side * 1.55,
      7.62,
      0.2,
      0.36,
      frameMat,
      crownStripMat,
    );

    // Subtle faceted translucent holographic side fin echoing the iconic cyber tunnel
    const fin = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 2.4), facetMat);
    fin.position.set(side * 4.78, 2.55, 0);
    fin.rotation.y = Math.PI / 2;
    fin.rotation.x = side * 0.14;
    arch.add(fin);
  }

  // Sleek overhead crown lightbar (y = 7.62, well above camera sightline)
  addArchRibSegment(arch, -1.55, 7.62, 1.55, 7.62, 0.18, 0.34, frameMat, crownStripMat);

  return arch;
}

/** One road chunk: ribbon + stripes + rails + periodic tunnel arches, tagged with userData.maxZ. */
export function createRoadChunk(
  fromZ: number,
  toZ: number,
  palette?: RoadPalette,
): THREE.Group {
  const leftHue = palette?.leftRail ?? NEON_CYAN;
  const rightHue = palette?.rightRail ?? NEON_MAGENTA;
  const group = new THREE.Group();
  group.userData.maxZ = toZ;
  group.userData.minZ = fromZ;

  group.add(createTrackRibbon(fromZ, toZ, palette));
  group.add(createLaneStripes(fromZ, toZ, palette));

  const dx = trackOffset(toZ) - trackOffset(fromZ);
  const dz = Math.max(0.5, toZ - fromZ);
  const segLen = Math.hypot(dx, dz) + 0.15;
  const mid = (fromZ + toZ) / 2;
  const ox = trackOffset(mid);
  const heading = Math.atan2(dx, dz);
  const lx = Math.cos(heading);
  const lz = -Math.sin(heading);

  for (const side of [-1, 1] as const) {
    const hue = side < 0 ? leftHue : rightHue;
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.48, segLen),
      new THREE.MeshStandardMaterial({
        color: hue,
        emissive: hue,
        emissiveIntensity: 2.05,
      }),
    );
    rail.position.set(ox + lx * side * 3.85, 0.24, mid + lz * side * 3.85);
    rail.rotation.y = heading;
    group.add(rail);

    // Outer glow rail — additive-feeling intensity without postprocessing.
    const glow = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.18, segLen),
      new THREE.MeshStandardMaterial({
        color: hue,
        emissive: hue,
        emissiveIntensity: 3.2,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      }),
    );
    glow.position.set(ox + lx * side * 3.95, 0.52, mid + lz * side * 3.95);
    glow.rotation.y = heading;
    group.add(glow);
  }

  // Periodic Neon Tunnel Light Arches every 24m aligned with track +heading
  const archInterval = 24;
  const fromBucket = Math.floor(fromZ / archInterval);
  const toBucket = Math.floor(toZ / archInterval);
  if (fromBucket !== toBucket) {
    const archZ = toBucket * archInterval;
    group.add(createTunnelArch(archZ, leftHue, rightHue, Math.abs(toBucket)));
  }

  return group;
}

function createTrackRibbon(
  fromZ: number,
  toZ: number,
  palette?: RoadPalette,
): THREE.Mesh {
  const steps = Math.max(2, Math.ceil((toZ - fromZ) / (TRACK_SEGMENT_LENGTH * 0.35)));
  const half = ROAD_HALF_WIDTH + 0.35;
  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const span = Math.max(0.001, toZ - fromZ);

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const z = fromZ + span * t;
    const ox = trackOffset(z);
    const heading = trackHeading(z);
    const lx = Math.cos(heading);
    const lz = Math.sin(heading);
    const y = 0.02;
    positions.push(ox - lx * half, y, z - lz * half);
    positions.push(ox + lx * half, y, z + lz * half);

    // Subtle rain-slick variation preserving crisp photorealistic wet-asphalt map contrast
    const sheen = i % 2 === 0 ? 0.82 : 0.92;
    colors.push(sheen * 0.9, sheen * 0.94, sheen);
    colors.push(sheen * 0.94, sheen * 0.9, sheen);

    const v = (z - fromZ) / span;
    uvs.push(0, v, 1, v);
  }

  for (let i = 0; i < steps; i++) {
    const a = i * 2;
    // CCW when viewed from +Y so road normals point upward.
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const map = getRoadMap().clone();
  map.needsUpdate = true;
  map.repeat.set(1.2, Math.max(1, span / 8));

  const roadEmissive = palette
    ? new THREE.Color(0x09172a)
        .lerp(new THREE.Color(palette.leftRail), 0.18)
        .lerp(new THREE.Color(palette.rightRail), 0.08)
    : new THREE.Color(0x0b2540);

  return new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      map,
      vertexColors: true,
      metalness: 0.62,
      roughness: 0.24,
      emissive: roadEmissive,
      emissiveIntensity: 0.5,
      side: THREE.FrontSide,
    }),
  );
}

function createLaneStripes(
  fromZ: number,
  toZ: number,
  palette?: RoadPalette,
): THREE.Group {
  const group = new THREE.Group();
  const stripeColor = palette
    ? new THREE.Color(palette.leftRail).lerp(new THREE.Color(0xffffff), 0.5).getHex()
    : STRIPE;
  const mat = new THREE.MeshStandardMaterial({
    color: stripeColor,
    emissive: stripeColor,
    emissiveIntensity: 2.15,
  });
  const step = 3.0;
  for (let z = fromZ; z < toZ; z += step) {
    const ox = trackOffset(z);
    const heading = trackHeading(z);
    const lx = Math.cos(heading);
    const lz = Math.sin(heading);
    for (const laneEdge of [-LANE_STRIPE, LANE_STRIPE]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 1.65), mat);
      stripe.position.set(ox + lx * laneEdge, 0.07, z - lz * laneEdge * 0.02);
      stripe.rotation.y = heading;
      group.add(stripe);
    }
  }
  return group;
}

/** Dynamic cyberpunk neon skyline with spires, vertical trims, & floating holo-billboards. */
export function createCityBlocks(seedZ: number, palette?: CityPalette): THREE.Group {
  const primary = palette?.primary ?? NEON_CYAN;
  const secondary = palette?.secondary ?? NEON_MAGENTA;
  const buildingMap = getBuildingMap();
  const group = new THREE.Group();
  group.userData.maxZ = seedZ + 80;
  const rng = mulberry32(Math.floor(seedZ * 17) + 91);

  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 5; i++) {
      const z = seedZ + i * 15 + rng() * 5;
      const h = 10 + rng() * 26;
      const w = 3.6 + rng() * 4.2;
      const d = 3.8 + rng() * 5.0;
      const hue = rng() > 0.5 ? primary : secondary;
      const accentHue = hue === primary ? secondary : primary;
      const ox = trackOffset(z);
      // Keep skyline and billboards strictly clear of the driveable lanes.
      const bx = ox + side * (18 + rng() * 12);

      const buildingEmissive = new THREE.Color(0x94a3b8).lerp(new THREE.Color(hue), 0.62);
      const building = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({
          map: buildingMap,
          emissiveMap: buildingMap,
          color: 0xdbeafe,
          metalness: 0.65,
          roughness: 0.32,
          emissive: buildingEmissive,
          emissiveIntensity: 0.95,
        }),
      );
      building.position.set(bx, h / 2, z);
      group.add(building);

      // Vertical neon trim strip on the highway-facing front corner
      const vertTrim = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, h * 0.94, 0.16),
        new THREE.MeshStandardMaterial({
          color: hue,
          emissive: hue,
          emissiveIntensity: 2.6,
        }),
      );
      vertTrim.position.set(bx - side * (w * 0.5 + 0.04), h * 0.48, z - d * 0.5);
      group.add(vertTrim);

      // Horizontal glowing window bands
      const bandCount = 2 + Math.floor(rng() * 3);
      for (let b = 0; b < bandCount; b++) {
        const band = new THREE.Mesh(
          new THREE.BoxGeometry(w * 0.94, 0.18, d * 0.94),
          new THREE.MeshStandardMaterial({
            color: hue,
            emissive: hue,
            emissiveIntensity: 2.4 + rng() * 1.1,
            transparent: true,
            opacity: 0.85,
            depthWrite: false,
          }),
        );
        band.position.set(
          bx,
          1.4 + b * Math.max(1.8, h / (bandCount + 1)),
          z,
        );
        group.add(band);
      }

      // Stepped upper crown + glowing rooftop spire / beacon on taller skyscrapers
      let topY = h;
      if (h > 19 && rng() > 0.35) {
        const crownH = 3.2 + rng() * 4.5;
        const crownEmissive = new THREE.Color(0x94a3b8).lerp(new THREE.Color(accentHue), 0.68);
        const crown = new THREE.Mesh(
          new THREE.BoxGeometry(w * 0.62, crownH, d * 0.62),
          new THREE.MeshStandardMaterial({
            map: buildingMap,
            emissiveMap: buildingMap,
            color: 0xdbeafe,
            metalness: 0.68,
            roughness: 0.3,
            emissive: crownEmissive,
            emissiveIntensity: 0.82,
          }),
        );
        crown.position.set(bx, h + crownH / 2, z);
        group.add(crown);
        topY += crownH;
      }

      if (rng() > 0.42) {
        const spireH = 3.5 + rng() * 5.5;
        const spire = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, spireH, 0.16),
          new THREE.MeshStandardMaterial({
            color: accentHue,
            emissive: accentHue,
            emissiveIntensity: 2.2,
          }),
        );
        spire.position.set(bx, topY + spireH / 2, z);
        group.add(spire);

        const beacon = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 0.42, 0.42),
          new THREE.MeshStandardMaterial({
            color: 0xffffff,
            emissive: accentHue,
            emissiveIntensity: 3.6,
          }),
        );
        beacon.position.set(bx, topY + spireH + 0.16, z);
        group.add(beacon);
      }

      // Floating holographic billboard mounted off tall towers (facing oncoming traffic)
      if (h > 16 && rng() > 0.52) {
        const billW = 2.8 + rng() * 1.8;
        const billH = 3.4 + rng() * 2.4;
        const billY = h * (0.52 + rng() * 0.24);
        // Project slightly toward the highway but always keep |x - ox| >= 12m
        const billX = bx - side * (w * 0.5 + billW * 0.45 + 0.6);

        const panel = new THREE.Mesh(
          new THREE.BoxGeometry(billW, billH, 0.12),
          new THREE.MeshStandardMaterial({
            color: accentHue,
            emissive: accentHue,
            emissiveIntensity: 2.4,
            transparent: true,
            opacity: 0.46,
            depthWrite: false,
          }),
        );
        panel.position.set(billX, billY, z - d * 0.15);
        panel.rotation.y = side * 0.22;
        group.add(panel);

        const bar = new THREE.Mesh(
          new THREE.BoxGeometry(billW * 0.84, 0.24, 0.16),
          new THREE.MeshStandardMaterial({
            color: 0xffffff,
            emissive: hue,
            emissiveIntensity: 3.2,
          }),
        );
        bar.position.set(billX, billY + billH * 0.22, z - d * 0.15);
        bar.rotation.y = side * 0.22;
        group.add(bar);
      }
    }
  }
  return group;
}

function mulberry32(a: number): () => number {
  return () => {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
