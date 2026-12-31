// Three.js 3D Wuxia Miniature Diorama Stage for Kuang-Zhan (狂戰).
// Pure Three.js core module: 5 dynamic arenas, 12 interactive 3x2 grid tiles,
// subtle orbit drag vs click raycasting, squad syncing, cinematic camera + shake,
// atmospheric particles, and 18 stylized martial-arts VFX bursts.

import * as THREE from 'three';
import { ARENAS, HEROES, FORMATIONS, TOWER_MUTATORS } from '../data/roster.js';
import { createHeroModel, createGlowDotTexture, createTaijiTexture } from './hero-models.js';

const COL_Z = [-2.3, 0, 2.3];
const ROW_X_PLAYER = [-2.1, -4.2];
const ROW_X_ENEMY = [2.1, 4.2];

const DEFAULT_CAM_POS = new THREE.Vector3(0, 5.5, 12.2);
const DEFAULT_CAM_LOOK = new THREE.Vector3(0, 1.05, 0);
const MAX_ACTIVE_VFX = 40;

export function getSlotWorldPosition(side, row, col) {
  const safeRow = row === 1 ? 1 : 0;
  const safeCol = col >= 0 && col <= 2 ? col : 1;
  const x = side === 'enemy' ? ROW_X_ENEMY[safeRow] : ROW_X_PLAYER[safeRow];
  const z = COL_Z[safeCol];
  return new THREE.Vector3(x, 0, z);
}

function noShadow(mesh, name) {
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  if (name) mesh.name = name;
  return mesh;
}

function disposeObjectTree(root) {
  if (!root) return;
  const geos = new Set();
  const mats = new Set();
  const texs = new Set();
  root.traverse((obj) => {
    if (obj.geometry) geos.add(obj.geometry);
    if (obj.material) {
      const list = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of list) {
        mats.add(m);
        if (m.userData?.ownedTexture && m.map) texs.add(m.map);
      }
    }
  });
  for (const g of geos) g.dispose();
  for (const t of texs) t.dispose();
  for (const m of mats) m.dispose();
}

function createSkyGradientTexture(topHex, bottomHex, glowHex) {
  const w = 16;
  const h = 128;
  const data = new Uint8Array(w * h * 4);
  const top = new THREE.Color(topHex);
  const bot = new THREE.Color(bottomHex);
  const glow = new THREE.Color(glowHex || bottomHex);
  const tmp = new THREE.Color();

  for (let y = 0; y < h; y++) {
    const v = y / (h - 1); // 0 bottom, 1 top
    if (v < 0.48) {
      tmp.copy(bot).lerp(glow, Math.sin((v / 0.48) * Math.PI) * 0.25);
    } else {
      const t = (v - 0.48) / 0.52;
      tmp.copy(bot).lerp(top, Math.pow(t, 0.85));
    }
    const r = Math.round(Math.min(1, Math.max(0, tmp.r)) * 255);
    const g = Math.round(Math.min(1, Math.max(0, tmp.g)) * 255);
    const b = Math.round(Math.min(1, Math.max(0, tmp.b)) * 255);
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createBaguaTexture(stoneHex = '#8a857c', accentHex = '#f59eb8') {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const c = size / 2;
  const stone = new THREE.Color(stoneHex);
  const ink = new THREE.Color('#272b28');
  const gold = new THREE.Color(accentHex);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - c;
      const dy = y + 0.5 - c;
      const r = Math.sqrt(dx * dx + dy * dy);
      const idx = (y * size + x) * 4;

      if (r > c * 0.96) {
        data[idx + 3] = 0;
        continue;
      }

      const nr = r / (c * 0.96);
      let col = stone;
      let alpha = 235;

      // Outer carved octagonal-ish ring & inner dividers
      if (nr > 0.91 || (nr > 0.54 && nr < 0.58)) {
        col = gold;
        alpha = 225;
      } else if (nr > 0.62 && nr < 0.87) {
        // 8 trigram sectors
        const ang = Math.atan2(dy, dx) + Math.PI;
        const sector = Math.floor((ang / (Math.PI * 2)) * 8);
        const localAng = ((ang / (Math.PI * 2)) * 8) - sector;
        if (localAng > 0.18 && localAng < 0.82) {
          const band = Math.floor(((nr - 0.62) / 0.25) * 3);
          const bit = ((sector >> band) & 1);
          const gap = bit === 1 && localAng > 0.44 && localAng < 0.56;
          const inBar = ((nr - 0.62) / 0.25) * 3 - band;
          if (!gap && inBar > 0.18 && inBar < 0.78) {
            col = ink;
            alpha = 240;
          }
        }
      } else if (nr <= 0.42) {
        // Central delicate Taiji motif
        const half = 0.21;
        const dTop = Math.sqrt((dx / (c * 0.96)) ** 2 + (dy / (c * 0.96) - half) ** 2);
        const dBot = Math.sqrt((dx / (c * 0.96)) ** 2 + (dy / (c * 0.96) + half) ** 2);
        let white = dx < 0;
        if (dTop < half) white = true;
        if (dBot < half) white = false;
        if (dTop < 0.06) white = false;
        if (dBot < 0.06) white = true;
        col = white ? new THREE.Color('#eae4d8') : ink;
        alpha = 220;
      }

      data[idx] = Math.round(col.r * 255);
      data[idx + 1] = Math.round(col.g * 255);
      data[idx + 2] = Math.round(col.b * 255);
      data[idx + 3] = alpha;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createBambooGrove(x, z, count, seedOffset) {
  const grp = new THREE.Group();
  grp.position.set(x, 0, z);
  const stalkMat = new THREE.MeshStandardMaterial({ color: '#397848', roughness: 0.62, flatShading: true });
  const nodeMat = new THREE.MeshStandardMaterial({ color: '#70ab63', roughness: 0.55, flatShading: true });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#2b633d', roughness: 0.72, side: THREE.DoubleSide, flatShading: true });

  const stalkGeo = new THREE.CylinderGeometry(0.08, 0.11, 1, 6);
  const nodeGeo = new THREE.TorusGeometry(0.1, 0.02, 4, 7);
  const leafGeo = new THREE.ConeGeometry(0.45, 1.15, 4);
  const swayers = [];

  for (let i = 0; i < count; i++) {
    const s = seedOffset + i * 17.3;
    const ox = Math.sin(s * 1.7) * 1.15;
    const oz = Math.cos(s * 2.3) * 0.95;
    const h = 4.2 + (Math.abs(Math.sin(s)) * 2.4);

    const pole = new THREE.Group();
    pole.position.set(ox, 0, oz);
    const body = noShadow(new THREE.Mesh(stalkGeo, stalkMat));
    body.scale.set(1, h, 1);
    body.position.y = h / 2;
    pole.add(body);

    for (let k = 1; k < 4; k++) {
      const node = noShadow(new THREE.Mesh(nodeGeo, nodeMat));
      node.rotation.x = Math.PI / 2;
      node.position.y = (h / 4) * k;
      pole.add(node);
    }

    const crown = noShadow(new THREE.Mesh(leafGeo, leafMat));
    crown.scale.set(1.2, 0.7, 0.4);
    crown.position.set(0.18, h - 0.35, 0);
    crown.rotation.z = -0.5;
    const crown2 = noShadow(new THREE.Mesh(leafGeo, leafMat));
    crown2.scale.set(1.1, 0.65, 0.38);
    crown2.position.set(-0.22, h - 0.75, 0.1);
    crown2.rotation.z = 0.55;
    pole.add(crown, crown2);

    pole.rotation.z = Math.sin(s * 3.1) * 0.06;
    grp.add(pole);
    swayers.push({ obj: pole, baseZ: pole.rotation.z, phase: s });
  }
  return { group: grp, swayers };
}

function createPeachTree(x, z, scale = 1) {
  const grp = new THREE.Group();
  grp.position.set(x, 0, z);
  grp.scale.setScalar(scale);

  const barkMat = new THREE.MeshStandardMaterial({ color: '#47302a', roughness: 0.9, flatShading: true });
  const petalMatA = new THREE.MeshStandardMaterial({ color: '#f294b1', roughness: 0.62, flatShading: true });
  const petalMatB = new THREE.MeshStandardMaterial({ color: '#ffc2d4', roughness: 0.6, flatShading: true });

  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.25, 1.4, 0.1),
    new THREE.Vector3(-0.18, 2.7, -0.15),
    new THREE.Vector3(0.32, 3.6, 0.12),
  ]);
  grp.add(noShadow(new THREE.Mesh(new THREE.TubeGeometry(trunkCurve, 10, 0.24, 6, false), barkMat)));

  const branchCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.02, 2.1, 0),
    new THREE.Vector3(1.15, 2.75, 0.45),
    new THREE.Vector3(1.9, 2.95, 0.3),
  ]);
  grp.add(noShadow(new THREE.Mesh(new THREE.TubeGeometry(branchCurve, 6, 0.11, 5, false), barkMat)));

  const blobs = [
    [0.35, 3.9, 0.1, 1.05, petalMatA],
    [-0.55, 3.4, -0.2, 0.88, petalMatB],
    [1.65, 3.25, 0.32, 0.92, petalMatA],
    [1.05, 3.6, -0.35, 0.72, petalMatB],
    [-0.1, 4.15, 0.55, 0.68, petalMatB],
  ];
  const blobGeo = new THREE.IcosahedronGeometry(1, 0);
  for (const [bx, by, bz, r, m] of blobs) {
    const p = noShadow(new THREE.Mesh(blobGeo, m));
    p.position.set(bx, by, bz);
    p.scale.set(r * 1.15, r * 0.72, r);
    grp.add(p);
  }
  return grp;
}

function buildArenaBackdrop(arena) {
  const group = new THREE.Group();
  group.name = `arena_${arena.id}`;
  const animCallbacks = [];

  const groundMat = new THREE.MeshStandardMaterial({ color: arena.groundColor, roughness: 0.86, flatShading: true });
  const slabMat = new THREE.MeshStandardMaterial({ color: arena.slabColor, roughness: 0.74, flatShading: true });
  const accentMat = new THREE.MeshStandardMaterial({
    color: arena.accentColor,
    roughness: 0.38,
    metalness: 0.45,
    emissive: arena.accentColor,
    emissiveIntensity: 0.16,
    flatShading: true,
  });

  // Main diorama deck base + floating foundation cliff skirt
  if (arena.id === 'guangming') {
    const topDisc = noShadow(new THREE.Mesh(new THREE.CylinderGeometry(7.9, 8.2, 0.4, 24), slabMat), 'sanctumFloor');
    topDisc.position.y = -0.2;
    const midTier = noShadow(new THREE.Mesh(new THREE.CylinderGeometry(8.5, 8.9, 0.55, 24), groundMat));
    midTier.position.y = -0.66;
    const rim = noShadow(new THREE.Mesh(new THREE.TorusGeometry(7.95, 0.12, 6, 36), accentMat));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.01;
    group.add(topDisc, midTier, rim);
  } else if (arena.id === 'heimuya') {
    // Timber-and-iron suspension cliff bridge deck
    const deck = noShadow(new THREE.Mesh(new THREE.BoxGeometry(13.6, 0.45, 7.6), groundMat), 'bridgeDeck');
    deck.position.y = -0.225;
    group.add(deck);
    const plankMat = new THREE.MeshStandardMaterial({ color: '#4d3234', roughness: 0.88, flatShading: true });
    for (let i = -6; i <= 6; i++) {
      const plank = noShadow(new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.06, 7.72), plankMat));
      plank.position.set(i * 1.0, -0.02, 0);
      group.add(plank);
    }
    const girderMat = new THREE.MeshStandardMaterial({ color: '#261e24', roughness: 0.5, metalness: 0.65 });
    for (const sz of [-3.86, 3.86]) {
      const beam = noShadow(new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.34, 0.28), girderMat));
      beam.position.set(0, -0.18, sz);
      group.add(beam);
    }
  } else {
    const deck = noShadow(new THREE.Mesh(new THREE.BoxGeometry(13.6, 0.48, 8.4), groundMat), 'arenaDeck');
    deck.position.y = -0.24;
    const skirt = noShadow(new THREE.Mesh(new THREE.CylinderGeometry(8.2, 6.2, 2.2, 8), slabMat));
    skirt.scale.set(1.18, 1, 0.72);
    skirt.rotation.y = Math.PI / 8;
    skirt.position.y = -1.55;
    const trim = noShadow(new THREE.Mesh(new THREE.BoxGeometry(13.85, 0.14, 8.65), slabMat));
    trim.position.y = -0.06;
    group.add(deck, skirt, trim);
  }

  // Subtle center battle divider line separating Player (left) & Enemy (right)
  const dividerMat = new THREE.MeshBasicMaterial({
    color: arena.accentColor,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const divider = noShadow(new THREE.Mesh(new THREE.PlaneGeometry(0.08, 6.9), dividerMat), 'centerLine');
  divider.rotation.x = -Math.PI / 2;
  divider.position.y = 0.012;
  group.add(divider);

  // Arena-specific dramatic landmarks
  if (arena.id === 'xiangyang') {
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#5c544b', roughness: 0.9, flatShading: true });
    const darkStoneMat = new THREE.MeshStandardMaterial({ color: '#3f3833', roughness: 0.92, flatShading: true });
    const wall = noShadow(new THREE.Mesh(new THREE.BoxGeometry(18.5, 4.1, 1.5), stoneMat), 'cityWall');
    wall.position.set(0, 1.85, -6.2);
    group.add(wall);

    // Battlement crenellations
    const merlonGeo = new THREE.BoxGeometry(1.05, 0.78, 0.85);
    for (let x = -8.4; x <= 8.4; x += 2.1) {
      const m = noShadow(new THREE.Mesh(merlonGeo, darkStoneMat));
      m.position.set(x, 4.28, -5.85);
      group.add(m);
    }

    // Arched Xiangyang gate recess + heavy wooden doors
    const gateFrame = noShadow(new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.3, 1.8), darkStoneMat));
    gateFrame.position.set(0, 1.5, -6.0);
    const gateDoor = noShadow(new THREE.Mesh(new THREE.BoxGeometry(3.1, 2.55, 0.35), new THREE.MeshStandardMaterial({ color: '#4d271c', roughness: 0.85 })));
    gateDoor.position.set(0, 1.25, -5.18);
    const gateSign = noShadow(new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.56, 0.25), new THREE.MeshStandardMaterial({ color: '#2b1b16', roughness: 0.5, emissive: '#5e3410', emissiveIntensity: 0.4 })));
    gateSign.position.set(0, 3.12, -5.08);
    group.add(gateFrame, gateDoor, gateSign);

    // Side watch pilasters & warm lanterns
    for (const sx of [-6.8, 6.8]) {
      const tower = noShadow(new THREE.Mesh(new THREE.BoxGeometry(2.2, 5.4, 2.2), stoneMat));
      tower.position.set(sx, 2.4, -6.1);
      const roof = noShadow(new THREE.Mesh(new THREE.ConeGeometry(2.15, 1.25, 4), darkStoneMat));
      roof.rotation.y = Math.PI / 4;
      roof.position.set(sx, 5.65, -6.1);
      group.add(tower, roof);
    }

    // Dual swaying crimson-and-gold war banners flanking arena
    const bannerMat = new THREE.MeshStandardMaterial({
      color: '#b0282a',
      emissive: '#3d090a',
      emissiveIntensity: 0.25,
      roughness: 0.72,
      side: THREE.DoubleSide,
    });
    const poleMat = new THREE.MeshStandardMaterial({ color: '#3b281d', roughness: 0.8 });
    const banners = [];
    for (const sx of [-6.0, 6.0]) {
      const pole = noShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.9, 6), poleMat));
      pole.position.set(sx, 2.45, -3.55);
      const fin = noShadow(new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), accentMat));
      fin.position.set(sx, 5.02, -3.55);
      const flag = noShadow(new THREE.Mesh(new THREE.PlaneGeometry(1.15, 2.6, 1, 3), bannerMat));
      flag.position.set(sx, 3.45, -3.38);
      const trim = noShadow(new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.12, 0.06), accentMat));
      trim.position.set(sx, 4.72, -3.38);
      group.add(pole, fin, flag, trim);
      banners.push({ flag, phase: sx });
    }

    // Gate lanterns
    const lanternMat = new THREE.MeshBasicMaterial({ color: '#ffb85c' });
    for (const lx of [-2.2, 2.2]) {
      const l = noShadow(new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), lanternMat));
      l.position.set(lx, 2.85, -4.95);
      group.add(l);
    }

    animCallbacks.push((t) => {
      for (const b of banners) {
        b.flag.rotation.y = Math.sin(t * 2.1 + b.phase) * 0.22;
        b.flag.rotation.z = Math.sin(t * 1.4 + b.phase) * 0.06;
      }
    });
  } else if (arena.id === 'taohua') {
    // Central carved Bagua medallion
    const baguaTex = createBaguaTexture(arena.slabColor, '#e89bb5');
    const baguaMat = new THREE.MeshBasicMaterial({
      map: baguaTex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    baguaMat.userData.ownedTexture = true;
    const bagua = noShadow(new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), baguaMat), 'baguaMedallion');
    bagua.rotation.x = -Math.PI / 2;
    bagua.position.y = 0.015;
    group.add(bagua);

    // Tall emerald bamboo groves flanking the courtyard
    const groveL = createBambooGrove(-7.4, -2.5, 9, 1.1);
    const groveR = createBambooGrove(7.4, -2.5, 9, 4.7);
    const groveBL = createBambooGrove(-4.8, -5.5, 7, 8.2);
    const groveBR = createBambooGrove(4.8, -5.5, 7, 11.4);
    group.add(groveL.group, groveR.group, groveBL.group, groveBR.group);

    // Twisting pink peach-blossom trees
    group.add(createPeachTree(-2.4, -5.9, 1.15));
    group.add(createPeachTree(2.8, -6.1, 1.05));

    // Distant garden pavilion arch behind center
    const pavilionMat = new THREE.MeshStandardMaterial({ color: '#6b3e36', roughness: 0.72, flatShading: true });
    for (const px of [-1.8, 1.8]) {
      const col = noShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 3.6, 8), pavilionMat));
      col.position.set(px, 1.8, -5.2);
      group.add(col);
    }
    const eaves = noShadow(new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.28, 1.4), pavilionMat));
    eaves.position.set(0, 3.65, -5.2);
    const roof = noShadow(new THREE.Mesh(new THREE.ConeGeometry(3.4, 1.1, 4), new THREE.MeshStandardMaterial({ color: '#39574a', roughness: 0.7, flatShading: true })));
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.25, 1, 0.5);
    roof.position.set(0, 4.25, -5.2);
    group.add(eaves, roof);

    const allSwayers = [...groveL.swayers, ...groveR.swayers, ...groveBL.swayers, ...groveBR.swayers];
    animCallbacks.push((t) => {
      for (const sw of allSwayers) {
        sw.obj.rotation.z = sw.baseZ + Math.sin(t * 1.4 + sw.phase) * 0.032;
      }
      bagua.rotation.z = t * 0.03;
    });
  } else if (arena.id === 'heimuya') {
    const cliffMat = new THREE.MeshStandardMaterial({ color: '#24151e', roughness: 0.94, flatShading: true });
    const ironMat = new THREE.MeshStandardMaterial({ color: '#3a3038', roughness: 0.44, metalness: 0.78 });
    const glowRed = new THREE.MeshBasicMaterial({ color: '#ff3b5c' });

    // Steep jagged dark cliff pillars framing abyss
    const cliffSpecs = [
      [-9.4, -1.0, -3.5, 2.8, 11.5, 3.2],
      [9.4, -1.0, -3.5, 2.8, 11.5, 3.2],
      [-7.2, -3.2, -7.8, 4.2, 13.0, 3.8],
      [7.2, -3.2, -7.8, 4.2, 13.0, 3.8],
      [0, -4.4, -9.8, 6.6, 12.2, 4.2],
    ];
    for (const [cx, cy, cz, sx, sy, sz] of cliffSpecs) {
      const rock = noShadow(new THREE.Mesh(new THREE.CylinderGeometry(sx * 0.58, sx, sy, 6), cliffMat));
      rock.scale.z = sz / sx;
      rock.position.set(cx, cy, cz);
      group.add(rock);
    }

    // Iron stanchions + drooping iron suspension chains
    for (const sz of [-3.9, 3.9]) {
      for (const px of [-6.4, 6.4]) {
        const post = noShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 2.6, 6), ironMat));
        post.position.set(px, 1.3, sz);
        const cap = noShadow(new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), ironMat));
        cap.position.set(px, 2.75, sz);
        group.add(post, cap);
      }
      const chainCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-6.4, 2.25, sz),
        new THREE.Vector3(-3.2, 1.18, sz),
        new THREE.Vector3(0, 0.92, sz),
        new THREE.Vector3(3.2, 1.18, sz),
        new THREE.Vector3(6.4, 2.25, sz),
      ]);
      const chain = noShadow(new THREE.Mesh(new THREE.TubeGeometry(chainCurve, 18, 0.085, 6, false), ironMat));
      group.add(chain);
    }

    // Crimson shrine gate arch in background
    const archMat = new THREE.MeshStandardMaterial({ color: '#591728', roughness: 0.68, flatShading: true });
    for (const ax of [-2.4, 2.4]) {
      const pillar = noShadow(new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.4, 0.55), archMat));
      pillar.position.set(ax, 2.2, -5.8);
      group.add(pillar);
    }
    const lintel = noShadow(new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.52, 0.72), archMat));
    lintel.position.set(0, 4.2, -5.8);
    const sunEmblem = noShadow(new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.1, 6, 20), glowRed));
    sunEmblem.position.set(0, 5.2, -5.8);
    group.add(lintel, sunEmblem);

    const lanterns = [];
    for (const lx of [-2.4, 2.4, -6.4, 6.4]) {
      const bulb = noShadow(new THREE.Mesh(new THREE.SphereGeometry(0.22, 7, 6), glowRed));
      bulb.position.set(lx, lx === -2.4 || lx === 2.4 ? 3.4 : 2.95, lx === -2.4 || lx === 2.4 ? -5.1 : -3.9);
      group.add(bulb);
      lanterns.push(bulb);
    }

    animCallbacks.push((t) => {
      for (let i = 0; i < lanterns.length; i++) {
        lanterns[i].scale.setScalar(0.92 + Math.sin(t * 4.2 + i) * 0.14);
      }
      sunEmblem.rotation.z = t * 0.25;
    });
  } else if (arena.id === 'guangming') {
    // Central inlaid Taiji emblem on the white-jade terrace
    const taijiMat = new THREE.MeshBasicMaterial({
      map: createTaijiTexture(),
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const taijiFloor = noShadow(new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6), taijiMat), 'sanctumTaiji');
    taijiFloor.rotation.x = -Math.PI / 2;
    taijiFloor.position.y = 0.016;
    group.add(taijiFloor);

    // 4 blazing sacred-fire braziers positioned cleanly outside the combat grid
    const bronzeMat = new THREE.MeshStandardMaterial({ color: '#5c4128', roughness: 0.42, metalness: 0.68, flatShading: true });
    const flameOuterMat = new THREE.MeshBasicMaterial({
      color: '#ff6a1a',
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const flameInnerMat = new THREE.MeshBasicMaterial({
      color: '#ffe066',
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const flames = [];
    const brazierCoords = [
      [-5.9, -3.9],
      [5.9, -3.9],
      [-5.9, 3.6],
      [5.9, 3.6],
    ];
    for (const [bx, bz] of brazierCoords) {
      const stand = new THREE.Group();
      stand.position.set(bx, 0, bz);
      const base = noShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.58, 0.42, 6), bronzeMat));
      base.position.y = 0.21;
      const stem = noShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 1.1, 6), bronzeMat));
      stem.position.y = 0.9;
      const bowl = noShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.36, 0.44, 8), bronzeMat));
      bowl.position.y = 1.6;
      const outer = noShadow(new THREE.Mesh(new THREE.ConeGeometry(0.48, 1.25, 6), flameOuterMat));
      outer.position.y = 2.3;
      const inner = noShadow(new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.88, 6), flameInnerMat));
      inner.position.y = 2.15;
      stand.add(base, stem, bowl, outer, inner);
      group.add(stand);
      flames.push({ outer, inner, phase: bx + bz });
    }

    // Carved jade balustrade ring behind sanctum + sacred peak arch
    const postGeo = new THREE.CylinderGeometry(0.14, 0.16, 1.15, 6);
    const jadeMat = new THREE.MeshStandardMaterial({ color: '#dcd3bf', roughness: 0.55, flatShading: true });
    for (let i = 0; i < 7; i++) {
      const ang = Math.PI * 0.18 + (i / 6) * Math.PI * 0.64;
      const post = noShadow(new THREE.Mesh(postGeo, jadeMat));
      post.position.set(Math.cos(ang) * 7.6, 0.58, -Math.sin(ang) * 7.6);
      group.add(post);
    }

    const backMonument = noShadow(new THREE.Mesh(new THREE.OctahedronGeometry(1.5, 0), accentMat));
    backMonument.scale.set(0.65, 2.2, 0.35);
    backMonument.position.set(0, 2.8, -7.8);
    group.add(backMonument);

    animCallbacks.push((t) => {
      taijiFloor.rotation.z = -t * 0.08;
      backMonument.position.y = 2.8 + Math.sin(t * 1.6) * 0.2;
      for (const f of flames) {
        const flick = 0.88 + Math.sin(t * 8.5 + f.phase) * 0.18 + Math.cos(t * 13.0 + f.phase) * 0.08;
        f.outer.scale.set(0.95 + Math.sin(t * 6 + f.phase) * 0.08, flick, 0.95);
        f.inner.scale.set(0.9, 0.84 + Math.cos(t * 10.5 + f.phase) * 0.2, 0.9);
      }
    });
  } else {
    // huashan — snow-dusted summit deck, jagged mountain ring, crooked pine, sword-qi light pillars
    const rockMat = new THREE.MeshStandardMaterial({ color: '#53677d', roughness: 0.9, flatShading: true });
    const snowMat = new THREE.MeshStandardMaterial({ color: '#eef6fc', roughness: 0.72, flatShading: true });

    const peaks = [
      [-10.5, -9.8, 4.4, 10.2],
      [-5.2, -12.6, 5.2, 13.0],
      [0.4, -14.2, 5.8, 15.2],
      [6.4, -12.2, 4.8, 12.6],
      [11.2, -9.4, 4.2, 9.8],
    ];
    for (const [px, pz, r, h] of peaks) {
      const mtn = noShadow(new THREE.Mesh(new THREE.ConeGeometry(r, h, 5), rockMat));
      mtn.position.set(px, h * 0.34 - 2.6, pz);
      mtn.rotation.y = px * 0.4;
      const cap = noShadow(new THREE.Mesh(new THREE.ConeGeometry(r * 0.42, h * 0.34, 5), snowMat));
      cap.position.set(px, h * 0.67 - 2.6, pz);
      cap.rotation.y = px * 0.4;
      group.add(mtn, cap);
    }

    // Stylized crooked summit pine (迎客松)
    const pine = new THREE.Group();
    pine.position.set(6.8, 0, -4.4);
    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(-0.35, 1.8, 0.2),
      new THREE.Vector3(-1.1, 3.1, 0.05),
      new THREE.Vector3(-1.95, 3.85, 0.3),
    ]);
    pine.add(noShadow(new THREE.Mesh(new THREE.TubeGeometry(trunkCurve, 10, 0.22, 6, false), new THREE.MeshStandardMaterial({ color: '#453530', roughness: 0.9 }))));
    const padMat = new THREE.MeshStandardMaterial({ color: '#264d47', roughness: 0.8, flatShading: true });
    for (const [lx, ly, lz, s] of [
      [-1.9, 4.0, 0.3, 1.15],
      [-0.85, 3.45, -0.2, 0.95],
      [-0.1, 2.75, 0.45, 0.8],
      [-1.35, 4.35, 0.05, 0.72],
    ]) {
      const foliage = noShadow(new THREE.Mesh(new THREE.CylinderGeometry(s * 0.72, s, 0.34, 7), padMat));
      foliage.position.set(lx, ly, lz);
      const capSnow = noShadow(new THREE.Mesh(new THREE.CylinderGeometry(s * 0.56, s * 0.74, 0.14, 7), snowMat));
      capSnow.position.set(lx, ly + 0.2, lz);
      pine.add(foliage, capSnow);
    }
    group.add(pine);

    // Ancient carved sword-monolith stones behind arena
    const monoMat = new THREE.MeshStandardMaterial({ color: '#78899c', roughness: 0.82, flatShading: true });
    for (const mx of [-5.8, 0, 4.0]) {
      const stone = noShadow(new THREE.Mesh(new THREE.BoxGeometry(0.92, 2.4, 0.42), monoMat));
      stone.position.set(mx, 1.0, -4.9);
      stone.rotation.z = mx * 0.025;
      group.add(stone);
    }

    // 3 pale-cyan vertical sword-qi light pillars pulsing softly
    const pillarMat = new THREE.MeshBasicMaterial({
      color: '#9ceeff',
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const pillars = [];
    for (const lx of [-4.2, 0, 4.2]) {
      const p = noShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.52, 11, 10, 1, true), pillarMat));
      p.position.set(lx, 5.2, -6.5);
      group.add(p);
      pillars.push({ p, phase: lx });
    }

    animCallbacks.push((t) => {
      for (const item of pillars) {
        item.p.scale.x = 0.85 + Math.sin(t * 2.1 + item.phase) * 0.2;
        item.p.scale.z = item.p.scale.x;
      }
    });
  }

  return { group, animCallbacks };
}

function buildAtmosphereParticles(particleType, accentColor) {
  const count = 95;
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  const phases = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 18;
    positions[i * 3 + 1] = Math.random() * 8.5 + 0.2;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 12;
    speeds[i] = 0.45 + Math.random() * 0.9;
    phases[i] = Math.random() * Math.PI * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  let color = accentColor;
  let size = 0.28;
  if (particleType === 'petals') {
    color = '#ffb5cc';
    size = 0.34;
  } else if (particleType === 'embers') {
    color = '#ff574d';
    size = 0.28;
  } else if (particleType === 'sparks') {
    color = '#ffd26a';
    size = 0.25;
  } else if (particleType === 'snow') {
    color = '#eaf6ff';
    size = 0.26;
  } else {
    color = '#f0be7a';
    size = 0.22;
  }

  const mat = new THREE.PointsMaterial({
    color,
    size,
    map: createGlowDotTexture(),
    transparent: true,
    opacity: particleType === 'embers' || particleType === 'sparks' ? 0.9 : 0.72,
    blending: particleType === 'embers' || particleType === 'sparks' ? THREE.AdditiveBlending : THREE.NormalBlending,
    depthWrite: false,
  });

  const points = new THREE.Points(geo, mat);
  points.name = 'atmosphereParticles';

  function update(dt, time) {
    const pos = geo.attributes.position;
    for (let i = 0; i < count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      const sp = speeds[i];
      const ph = phases[i];

      if (particleType === 'petals' || particleType === 'snow') {
        y -= dt * (particleType === 'snow' ? 0.65 : 0.52) * sp;
        x += Math.sin(time * 0.9 + ph) * dt * 0.55;
        z += Math.cos(time * 0.7 + ph) * dt * 0.3;
        if (y < 0.05) {
          y = 8.4;
          x = (Math.random() - 0.5) * 18;
        }
      } else if (particleType === 'embers' || particleType === 'sparks') {
        y += dt * (particleType === 'sparks' ? 1.2 : 0.9) * sp;
        x += Math.sin(time * 1.4 + ph) * dt * 0.4;
        if (y > 8.6) {
          y = 0.2;
          x = (Math.random() - 0.5) * 15;
        }
      } else {
        x += dt * 0.42 * sp;
        y += Math.sin(time * 0.8 + ph) * dt * 0.14;
        if (x > 9.5) x = -9.5;
      }

      pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;
  }

  return { points, update };
}

function addFlatSigilBar(parent, x1, z1, x2, z2, width, mat, y = 0.01) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len <= 0.0001) return null;
  const mesh = noShadow(new THREE.Mesh(new THREE.PlaneGeometry(len, width), mat));
  mesh.rotation.order = 'YXZ';
  mesh.rotation.x = -Math.PI / 2;
  mesh.rotation.y = -Math.atan2(dz, dx);
  mesh.position.set((x1 + x2) * 0.5, y, (z1 + z2) * 0.5);
  parent.add(mesh);
  return mesh;
}

function makeSigilMat(color, opacity = 0.7) {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
}

function buildFormationSigil(side, formationId) {
  const def = FORMATIONS[formationId];
  if (!def || formationId === 'none') return null;

  const group = new THREE.Group();
  group.name = `formation_${side}_${formationId}`;
  group.position.set(side === 'enemy' ? 3.15 : -3.15, 0.03, 0);
  if (side === 'enemy') group.rotation.y = Math.PI;
  const spinDir = side === 'enemy' ? -1 : 1;

  if (formationId === 'spearhead') {
    const chevrons = [
      { tipX: 1.98, tailX: 0.32, spanZ: 2.86, width: 0.16, color: '#ff9642', baseOp: 0.78 },
      { tipX: 0.96, tailX: -0.74, spanZ: 2.28, width: 0.13, color: '#ffbe55', baseOp: 0.62 },
      { tipX: -0.14, tailX: -1.78, spanZ: 1.66, width: 0.11, color: '#ff7728', baseOp: 0.48 },
    ];
    const items = [];
    for (let i = 0; i < chevrons.length; i++) {
      const c = chevrons[i];
      const mat = makeSigilMat(c.color, c.baseOp);
      const sub = new THREE.Group();
      addFlatSigilBar(sub, c.tailX, -c.spanZ, c.tipX, 0, c.width, mat, 0.008 + i * 0.002);
      addFlatSigilBar(sub, c.tailX, c.spanZ, c.tipX, 0, c.width, mat, 0.008 + i * 0.002);
      group.add(sub);
      items.push({ sub, mat, baseOp: c.baseOp, phase: i * 1.15 });
    }
    const shaftMat = makeSigilMat('#ffd26a', 0.42);
    addFlatSigilBar(group, -1.85, 0, 1.92, 0, 0.1, shaftMat, 0.006);
    const tipMat = makeSigilMat('#ffe48f', 0.85);
    const tip = noShadow(new THREE.Mesh(new THREE.CircleGeometry(0.32, 4), tipMat));
    tip.rotation.x = -Math.PI / 2;
    tip.scale.set(1.25, 0.72, 1);
    tip.position.set(1.98, 0.014, 0);
    group.add(tip);

    return {
      group,
      updateFn: (t) => {
        for (const it of items) {
          const wave = 0.5 + 0.5 * Math.sin(t * 3.8 - it.phase);
          it.sub.position.x = wave * 0.09;
          it.mat.opacity = it.baseOp * (0.62 + wave * 0.52);
        }
        const tipPulse = 0.5 + 0.5 * Math.sin(t * 4.4);
        tip.scale.set(1.15 + tipPulse * 0.22, 0.68 + tipPulse * 0.14, 1);
        tipMat.opacity = 0.65 + tipPulse * 0.32;
        shaftMat.opacity = 0.28 + tipPulse * 0.24;
      },
    };
  }

  if (formationId === 'bagua') {
    const outerSpin = new THREE.Group();
    const innerSpin = new THREE.Group();
    group.add(outerSpin, innerSpin);

    const outerMat = makeSigilMat('#62d2f0', 0.66);
    const outerRing = noShadow(new THREE.Mesh(new THREE.RingGeometry(2.58, 2.74, 8), outerMat));
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.008;
    outerSpin.add(outerRing);

    const rimMat = makeSigilMat('#a6f0ff', 0.44);
    const rimRing = noShadow(new THREE.Mesh(new THREE.RingGeometry(2.8, 2.86, 8), rimMat));
    rimRing.rotation.x = -Math.PI / 2;
    rimRing.position.y = 0.006;
    outerSpin.add(rimRing);

    const barMat = makeSigilMat('#9ae8ff', 0.72);
    const nodeGeo = new THREE.BoxGeometry(0.14, 0.04, 0.14);
    const trigramBits = [7, 3, 5, 1, 6, 2, 4, 0];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const trigram = new THREE.Group();
      trigram.rotation.y = a;
      const bits = trigramBits[i];
      for (let b = 0; b < 3; b++) {
        const r = 1.98 + b * 0.17;
        if ((bits >> b) & 1) {
          addFlatSigilBar(trigram, r, -0.34, r, 0.34, 0.075, barMat, 0.012);
        } else {
          addFlatSigilBar(trigram, r, -0.34, r, -0.07, 0.075, barMat, 0.012);
          addFlatSigilBar(trigram, r, 0.07, r, 0.34, 0.075, barMat, 0.012);
        }
      }
      outerSpin.add(trigram);

      const va = (i / 8) * Math.PI * 2;
      const node = noShadow(new THREE.Mesh(nodeGeo, rimMat));
      node.position.set(Math.cos(va) * 2.66, 0.02, Math.sin(va) * 2.66);
      node.rotation.y = -va + Math.PI / 4;
      outerSpin.add(node);
    }

    const innerMat = makeSigilMat('#4fb4d6', 0.56);
    const innerOct = noShadow(new THREE.Mesh(new THREE.RingGeometry(1.36, 1.48, 8), innerMat));
    innerOct.rotation.x = -Math.PI / 2;
    innerOct.position.y = 0.01;
    const coreOct = noShadow(new THREE.Mesh(new THREE.RingGeometry(0.56, 0.65, 8), innerMat));
    coreOct.rotation.x = -Math.PI / 2;
    coreOct.position.y = 0.012;
    innerSpin.add(innerOct, coreOct);

    return {
      group,
      updateFn: (t) => {
        outerSpin.rotation.y = t * 0.22 * spinDir;
        innerSpin.rotation.y = -t * 0.18 * spinDir;
        const pulse = 0.5 + 0.5 * Math.sin(t * 2.1);
        outerMat.opacity = 0.5 + pulse * 0.24;
        barMat.opacity = 0.55 + pulse * 0.28;
        innerMat.opacity = 0.4 + (1 - pulse) * 0.25;
      },
    };
  }

  if (formationId === 'cloudstep') {
    const backAnchor = new THREE.Group();
    backAnchor.position.set(-1.05, 0, 0);
    group.add(backAnchor);

    const spinA = new THREE.Group();
    const spinB = new THREE.Group();
    backAnchor.add(spinA, spinB);

    const arcMats = [
      makeSigilMat('#c89cff', 0.72),
      makeSigilMat('#e8d4ff', 0.64),
      makeSigilMat('#a36eff', 0.56),
    ];
    const arcSpecs = [
      { parent: spinA, rIn: 1.56, rOut: 1.78, start: 0.15, len: Math.PI * 0.85, y: 0.012, mat: arcMats[0] },
      { parent: spinA, rIn: 1.56, rOut: 1.78, start: Math.PI + 0.15, len: Math.PI * 0.72, y: 0.012, mat: arcMats[1] },
      { parent: spinB, rIn: 2.02, rOut: 2.18, start: 0.7, len: Math.PI * 0.65, y: 0.018, mat: arcMats[2] },
      { parent: spinB, rIn: 1.12, rOut: 1.24, start: Math.PI * 1.1, len: Math.PI * 0.9, y: 0.016, mat: arcMats[1] },
    ];
    for (const s of arcSpecs) {
      const arc = noShadow(new THREE.Mesh(new THREE.RingGeometry(s.rIn, s.rOut, 20, 1, s.start, s.len), s.mat));
      arc.rotation.x = -Math.PI / 2;
      arc.position.y = s.y;
      s.parent.add(arc);
    }

    // Elongated wind crescents framing the full 3-column backline
    const wingMat = makeSigilMat('#d8b8ff', 0.52);
    for (const dirZ of [-1, 1]) {
      const wing = noShadow(new THREE.Mesh(new THREE.RingGeometry(1.12, 1.28, 14, 1, 0.25, Math.PI * 0.72), wingMat));
      wing.rotation.order = 'YXZ';
      wing.rotation.x = -Math.PI / 2;
      wing.rotation.y = dirZ > 0 ? Math.PI * 0.25 : -Math.PI * 0.75;
      wing.position.set(0, 0.008, dirZ * 1.85);
      backAnchor.add(wing);
    }

    const moteGeo = new THREE.OctahedronGeometry(0.11, 0);
    const moteMat = makeSigilMat('#f0e4ff', 0.85);
    const motes = [];
    for (let i = 0; i < 6; i++) {
      const m = noShadow(new THREE.Mesh(moteGeo, moteMat));
      backAnchor.add(m);
      motes.push({ m, phase: (i / 6) * Math.PI * 2 });
    }

    return {
      group,
      updateFn: (t) => {
        spinA.rotation.y = t * 0.95 * spinDir;
        spinB.rotation.y = -t * 0.62 * spinDir;
        const breeze = 0.5 + 0.5 * Math.sin(t * 2.8);
        wingMat.opacity = 0.34 + breeze * 0.28;
        arcMats[0].opacity = 0.52 + breeze * 0.28;
        arcMats[1].opacity = 0.44 + (1 - breeze) * 0.28;
        for (const it of motes) {
          const a = t * 1.35 * spinDir + it.phase;
          it.m.position.set(Math.cos(a) * 1.05, 0.14 + Math.sin(a * 2) * 0.12, Math.sin(a) * 2.85);
          it.m.rotation.y = t * 2.6 + it.phase;
          it.m.scale.setScalar(0.85 + 0.25 * Math.sin(t * 4 + it.phase));
        }
      },
    };
  }

  if (formationId === 'yinyang') {
    const outerRingMat = makeSigilMat('#5de8a6', 0.68);
    const midRingMat = makeSigilMat('#b8ffe0', 0.52);
    const innerRingMat = makeSigilMat('#3fd690', 0.72);
    const petalMatA = makeSigilMat('#5de8a6', 0.52);
    const petalMatB = makeSigilMat('#c4ffe4', 0.44);

    const ringOuter = noShadow(new THREE.Mesh(new THREE.RingGeometry(2.44, 2.6, 28), outerRingMat));
    ringOuter.rotation.x = -Math.PI / 2;
    ringOuter.position.y = 0.008;
    const ringMid = noShadow(new THREE.Mesh(new THREE.RingGeometry(1.72, 1.82, 24), midRingMat));
    ringMid.rotation.x = -Math.PI / 2;
    ringMid.position.y = 0.01;
    const ringInner = noShadow(new THREE.Mesh(new THREE.RingGeometry(0.84, 0.96, 24), innerRingMat));
    ringInner.rotation.x = -Math.PI / 2;
    ringInner.position.y = 0.012;
    group.add(ringOuter, ringMid, ringInner);

    const lotusPivot = new THREE.Group();
    const petalGeo = new THREE.CircleGeometry(0.46, 4);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const petal = noShadow(new THREE.Mesh(petalGeo, i % 2 === 0 ? petalMatA : petalMatB));
      petal.rotation.order = 'YXZ';
      petal.rotation.x = -Math.PI / 2;
      petal.rotation.y = a;
      petal.scale.set(1.62, 0.62, 1);
      petal.position.set(Math.cos(a) * 1.66, 0.011, -Math.sin(a) * 1.66);
      lotusPivot.add(petal);

      const ba = a + Math.PI / 8;
      const bud = noShadow(new THREE.Mesh(petalGeo, petalMatB));
      bud.rotation.order = 'YXZ';
      bud.rotation.x = -Math.PI / 2;
      bud.rotation.y = ba;
      bud.scale.set(0.85, 0.36, 1);
      bud.position.set(Math.cos(ba) * 2.18, 0.014, -Math.sin(ba) * 2.18);
      lotusPivot.add(bud);
    }
    group.add(lotusPivot);

    return {
      group,
      updateFn: (t) => {
        lotusPivot.rotation.y = t * 0.14 * spinDir;
        const breathe = 0.5 + 0.5 * Math.sin(t * 2.0);
        const s = 0.965 + breathe * 0.06;
        group.scale.set(s, 1, s);
        outerRingMat.opacity = 0.48 + breathe * 0.28;
        innerRingMat.opacity = 0.5 + (1 - breathe) * 0.3;
        midRingMat.opacity = 0.36 + breathe * 0.24;
        petalMatA.opacity = 0.38 + breathe * 0.24;
        petalMatB.opacity = 0.28 + (1 - breathe) * 0.24;
      },
    };
  }

  // 'dipper' — 7-star Big Dipper constellation
  const stars = [
    [1.22, 2.18],   // 天樞
    [0.18, 2.38],   // 天璇
    [-0.45, 1.24],  // 天璣
    [0.64, 1.02],   // 天權
    [0.48, -0.22],  // 玉衡
    [-0.08, -1.42], // 開陽
    [-1.08, -2.52], // 搖光
  ];
  const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]];

  const faintRingMat = makeSigilMat('#ffd966', 0.24);
  const faintRing = noShadow(new THREE.Mesh(new THREE.RingGeometry(2.68, 2.75, 24), faintRingMat));
  faintRing.rotation.x = -Math.PI / 2;
  faintRing.position.y = 0.005;
  group.add(faintRing);

  const lineMat = makeSigilMat('#ffd966', 0.62);
  for (const [a, b] of edges) {
    addFlatSigilBar(group, stars[a][0], stars[a][1], stars[b][0], stars[b][1], 0.075, lineMat, 0.01);
  }

  const starNodes = [];
  const coreGeo = new THREE.OctahedronGeometry(0.16, 0);
  const haloGeo = new THREE.RingGeometry(0.19, 0.32, 6);
  for (let i = 0; i < stars.length; i++) {
    const [sx, sz] = stars[i];
    const node = new THREE.Group();
    node.position.set(sx, 0.018, sz);

    const coreMat = makeSigilMat('#fff2b8', 0.94);
    const core = noShadow(new THREE.Mesh(coreGeo, coreMat));
    core.scale.set(1, 0.35, 1);

    const haloMat = makeSigilMat('#ffd966', 0.68);
    const halo = noShadow(new THREE.Mesh(haloGeo, haloMat));
    halo.rotation.x = -Math.PI / 2;

    addFlatSigilBar(node, -0.36, 0, 0.36, 0, 0.04, haloMat, 0.004);
    addFlatSigilBar(node, 0, -0.36, 0, 0.36, 0.04, haloMat, 0.004);

    node.add(core, halo);
    group.add(node);
    starNodes.push({ core, halo, coreMat, haloMat, phase: i * 0.62 });
  }

  return {
    group,
    updateFn: (t) => {
      for (const sn of starNodes) {
        const twinkle = 0.5 + 0.5 * Math.sin(t * 3.4 - sn.phase);
        const s = 0.86 + twinkle * 0.34;
        sn.halo.scale.setScalar(s);
        sn.halo.rotation.z = t * 0.6 * spinDir + sn.phase;
        sn.core.scale.set(0.9 + twinkle * 0.25, 0.35, 0.9 + twinkle * 0.25);
        sn.coreMat.opacity = 0.72 + twinkle * 0.28;
        sn.haloMat.opacity = 0.42 + twinkle * 0.42;
      }
      lineMat.opacity = 0.44 + 0.22 * (0.5 + 0.5 * Math.sin(t * 2.2));
      faintRingMat.opacity = 0.16 + 0.12 * (0.5 + 0.5 * Math.cos(t * 1.6));
    },
  };
}

export function createWuxiaStage(canvas, callbacks = {}) {
  const { onSlotClick, onSlotHover, onFrame } = callbacks;

  let width = 1280;
  let height = 720;
  if (canvas) {
    width = canvas.clientWidth || canvas.width || (canvas.parentElement?.clientWidth) || 1280;
    height = canvas.clientHeight || canvas.height || (canvas.parentElement?.clientHeight) || 720;
  }

  let renderer = null;
  if (canvas) {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = false;
    renderer.setPixelRatio(Math.min(typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setSize(width, height, false);
  }

  let visualStyle = 'model';
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(ARENAS.xiangyang.fogColor, 0.022);

  const camera = new THREE.PerspectiveCamera(40, width / Math.max(1, height), 0.1, 140);
  camera.position.copy(DEFAULT_CAM_POS);
  camera.lookAt(DEFAULT_CAM_LOOK);

  // Atmospheric lights (zero shadows for SwiftShader speed — punchy key + rim for 3D fighters)
  const hemiLight = new THREE.HemisphereLight('#ffe0be', '#5e4c3f', 1.12);
  const sunLight = new THREE.DirectionalLight('#ffba73', 1.78);
  sunLight.position.set(6, 12, 8);
  const rimLight = new THREE.DirectionalLight('#86d4ff', 1.15);
  rimLight.position.set(-5, 6.5, -9);
  const accentLight = new THREE.PointLight('#f5c060', 1.55, 24);
  accentLight.position.set(0, 3.8, -2.5);
  scene.add(hemiLight, sunLight, rimLight, accentLight);

  // Sky dome sphere (shown in 3D miniature mode; hidden in HD-2D painted backdrop mode)
  const skyGeo = new THREE.SphereGeometry(62, 20, 14);
  const skyMat = new THREE.MeshBasicMaterial({
    map: createSkyGradientTexture(ARENAS.xiangyang.skyTop, ARENAS.xiangyang.skyBottom),
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  skyMat.userData.ownedTexture = true;
  const skyDome = noShadow(new THREE.Mesh(skyGeo, skyMat), 'skyDome');
  skyDome.visible = false;
  scene.add(skyDome);

  // Subtle distant sun/moon disc behind horizon
  const moonMat = new THREE.MeshBasicMaterial({
    color: '#ffe3b3',
    transparent: true,
    opacity: 0.85,
    fog: false,
    depthWrite: false,
  });
  const moon = noShadow(new THREE.Mesh(new THREE.CircleGeometry(3.4, 24), moonMat), 'skyOrb');
  moon.position.set(0, 11.5, -36);
  moon.visible = false;
  scene.add(moon);

  // Interactive 3x2 grid tiles (12 slots total)
  const tileGroup = new THREE.Group();
  tileGroup.name = 'gridTiles';
  scene.add(tileGroup);

  const tiles = [];
  const hitMeshes = [];
  let hoveredSlot = null;
  let selectedSlot = null;
  const highlightedSlotKeys = new Set();

  function slotKey(side, row, col) {
    return `${side}_${row}_${col}`;
  }

  for (const side of ['player', 'enemy']) {
    const baseBorderHex = side === 'player' ? '#4fb4d6' : '#d6556e';
    const tileSlabHex = side === 'player' ? '#2c3d4a' : '#4a2b34';
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 3; col++) {
        const pos = getSlotWorldPosition(side, row, col);
        const grp = new THREE.Group();
        grp.position.copy(pos);
        grp.name = `tile_${side}_${row}_${col}`;

        // Inner carved tile slab
        const slabMat = new THREE.MeshStandardMaterial({
          color: tileSlabHex,
          roughness: 0.65,
          metalness: 0.14,
          transparent: true,
          opacity: 0.56,
        });
        const slab = noShadow(new THREE.Mesh(new THREE.PlaneGeometry(1.66, 1.72), slabMat));
        slab.rotation.x = -Math.PI / 2;
        slab.position.y = 0.01;
        grp.add(slab);

        // Glowing crisp border frame (4 edge bars)
        const borderMat = new THREE.MeshBasicMaterial({
          color: baseBorderHex,
          transparent: true,
          opacity: 0.6,
          depthWrite: false,
        });
        const bTop = noShadow(new THREE.Mesh(new THREE.PlaneGeometry(1.74, 0.075), borderMat));
        bTop.rotation.x = -Math.PI / 2;
        bTop.position.set(0, 0.018, -0.86);
        const bBot = bTop.clone();
        bBot.position.z = 0.86;
        const bLeft = noShadow(new THREE.Mesh(new THREE.PlaneGeometry(0.075, 1.78), borderMat));
        bLeft.rotation.x = -Math.PI / 2;
        bLeft.position.set(-0.85, 0.018, 0);
        const bRight = bLeft.clone();
        bRight.position.x = 0.85;
        grp.add(bTop, bBot, bLeft, bRight);

        // Front-row sword/shield edge chevron accent facing opponent
        let frontEdgeMat = null;
        if (row === 0) {
          frontEdgeMat = new THREE.MeshBasicMaterial({
            color: side === 'player' ? '#f5c555' : '#ff8a9e',
            transparent: true,
            opacity: 0.72,
            depthWrite: false,
          });
          const edgeBar = noShadow(new THREE.Mesh(new THREE.PlaneGeometry(0.09, 1.05), frontEdgeMat));
          edgeBar.rotation.x = -Math.PI / 2;
          edgeBar.position.set(side === 'player' ? 0.78 : -0.78, 0.022, 0);
          grp.add(edgeBar);
        }

        // Invisible raised raycast hitbox
        const hitMat = new THREE.MeshBasicMaterial({ visible: false });
        const hit = noShadow(new THREE.Mesh(new THREE.PlaneGeometry(1.88, 1.96), hitMat));
        hit.rotation.x = -Math.PI / 2;
        hit.position.y = 0.04;
        hit.userData = { side, row, col };
        grp.add(hit);
        hitMeshes.push(hit);

        tileGroup.add(grp);
        tiles.push({
          side,
          row,
          col,
          key: slotKey(side, row, col),
          baseBorderHex,
          slabMat,
          borderMat,
          frontEdgeMat,
        });
      }
    }
  }

  function updateTileHighlights(time) {
    for (const t of tiles) {
      const isHovered = hoveredSlot && hoveredSlot.side === t.side && hoveredSlot.row === t.row && hoveredSlot.col === t.col;
      const isSelected = selectedSlot && selectedSlot.side === t.side && selectedSlot.row === t.row && selectedSlot.col === t.col;
      const isHL = highlightedSlotKeys.has(t.key);

      if (isSelected) {
        t.borderMat.color.set('#ffe26a');
        t.borderMat.opacity = 0.96;
        t.slabMat.opacity = 0.78 + Math.sin(time * 5.0) * 0.08;
      } else if (isHovered) {
        t.borderMat.color.set('#7ef7c9');
        t.borderMat.opacity = 0.95;
        t.slabMat.opacity = 0.72;
      } else if (isHL) {
        t.borderMat.color.set(t.side === 'player' ? '#63f0c8' : '#ff9eb2');
        t.borderMat.opacity = 0.85;
        t.slabMat.opacity = 0.68;
      } else {
        t.borderMat.color.set(t.baseBorderHex);
        t.borderMat.opacity = 0.56;
        t.slabMat.opacity = 0.48;
      }
    }
  }

  // Formation ground sigils container (one optional sigil per side)
  const formationGroup = new THREE.Group();
  formationGroup.name = 'formationSigils';
  scene.add(formationGroup);
  const formationEntries = { player: null, enemy: null };

  function setFormationVisual(side, formationId) {
    const safeSide = side === 'enemy' ? 'enemy' : 'player';
    const safeId = FORMATIONS[formationId] ? formationId : 'none';
    const prev = formationEntries[safeSide];
    if ((prev?.id || 'none') === safeId) return;
    if (prev) {
      formationGroup.remove(prev.group);
      disposeObjectTree(prev.group);
      formationEntries[safeSide] = null;
    }
    if (safeId === 'none') return;
    const built = buildFormationSigil(safeSide, safeId);
    if (!built) return;
    formationGroup.add(built.group);
    formationEntries[safeSide] = { id: safeId, group: built.group, updateFn: built.updateFn };
  }

  // Arena container & particle system
  let arenaGroup = null;
  let arenaAnims = [];
  let particleSys = null;
  let currentArenaId = null;

  // Base arena lighting colors (restored when mutator mood resets to 'calm')
  const baseFogColor = new THREE.Color(ARENAS.xiangyang.fogColor);
  const baseRimColor = new THREE.Color('#8fd2ff');
  const baseAccentColor = new THREE.Color(ARENAS.xiangyang.accentColor);
  const baseMoonColor = new THREE.Color('#ffe3ad');
  let currentMutatorId = 'calm';

  function setMutatorMood(mutatorId) {
    const mutator = TOWER_MUTATORS[mutatorId] || TOWER_MUTATORS.calm;
    currentMutatorId = mutator.id;
    const tintHex = mutator.tint;

    if (!tintHex) {
      scene.fog.color.copy(baseFogColor);
      scene.fog.density = 0.024;
      rimLight.color.copy(baseRimColor);
      rimLight.intensity = 0.9;
      accentLight.color.copy(baseAccentColor);
      accentLight.intensity = 1.35;
      moonMat.color.copy(baseMoonColor);
      return;
    }

    const tintColor = new THREE.Color(tintHex);
    scene.fog.color.copy(baseFogColor).lerp(tintColor, 0.28);
    scene.fog.density = visualStyle === 'model'
      ? (mutator.id === 'blood_moon' ? 0.029 : mutator.id === 'gale_winds' ? 0.027 : 0.026)
      : 0.0;
    rimLight.color.copy(baseRimColor).lerp(tintColor, 0.62);
    rimLight.intensity = mutator.id === 'blood_moon' ? 1.18 : 1.08;
    accentLight.color.copy(baseAccentColor).lerp(tintColor, 0.58);
    accentLight.intensity = mutator.id === 'qi_boil' || mutator.id === 'rapid_clash' ? 1.65 : 1.5;
    moonMat.color.copy(baseMoonColor).lerp(tintColor, mutator.id === 'blood_moon' ? 0.72 : 0.35);
  }

  function syncBackdropVisibility() {
    const show3DEnv = visualStyle === 'model';
    skyDome.visible = show3DEnv;
    moon.visible = show3DEnv;
    if (arenaGroup) arenaGroup.visible = show3DEnv;
    if (scene.fog) {
      scene.fog.density = show3DEnv
        ? (currentMutatorId === 'blood_moon' ? 0.029 : currentMutatorId === 'gale_winds' ? 0.027 : 0.024)
        : 0.0;
    }
  }

  function setArena(arenaId) {
    const arena = ARENAS[arenaId] || ARENAS.xiangyang;
    if (arena.id === currentArenaId && arenaGroup) {
      if (currentMutatorId !== 'calm') setMutatorMood('calm');
      syncBackdropVisibility();
      return;
    }
    currentArenaId = arena.id;

    if (arenaGroup) {
      scene.remove(arenaGroup);
      disposeObjectTree(arenaGroup);
      arenaGroup = null;
      arenaAnims = [];
    }
    if (particleSys) {
      scene.remove(particleSys.points);
      particleSys.points.geometry.dispose();
      particleSys.points.material.dispose();
      particleSys = null;
    }

    // Update atmospheric sky, fog, lights
    if (skyMat.map) skyMat.map.dispose();
    skyMat.map = createSkyGradientTexture(arena.skyTop, arena.skyBottom, arena.accentColor);
    skyMat.needsUpdate = true;

    baseFogColor.set(arena.fogColor);
    baseRimColor.set(arena.id === 'heimuya' ? '#ff6384' : arena.id === 'taohua' ? '#ffc2d9' : arena.id === 'huashan' ? '#9be8ff' : '#8fd2ff');
    baseAccentColor.set(arena.accentColor);
    baseMoonColor.set(arena.id === 'heimuya' ? '#ff5c72' : arena.id === 'huashan' ? '#e8f7ff' : '#ffe3ad');

    hemiLight.color.set(arena.ambientColor);
    hemiLight.groundColor.set(arena.groundColor);
    sunLight.color.set(arena.sunColor);
    setMutatorMood('calm');

    const built = buildArenaBackdrop(arena);
    arenaGroup = built.group;
    arenaAnims = built.animCallbacks;
    scene.add(arenaGroup);
    syncBackdropVisibility();

    particleSys = buildAtmosphereParticles(arena.particleType, arena.accentColor);
    scene.add(particleSys.points);
  }

  // Unit models container
  const unitsGroup = new THREE.Group();
  unitsGroup.name = 'units';
  scene.add(unitsGroup);

  const unitEntries = new Map(); // uid -> { model, homePos, side, row, col, heroId }

  function normalizePlacementList(list, side) {
    if (!Array.isArray(list)) return [];
    const out = [];
    for (const item of list) {
      if (!item || !item.heroId) continue;
      const row = item.row === 1 ? 1 : 0;
      const col = item.col >= 0 && item.col <= 2 ? item.col : 1;
      const uid = item.uid || `${side}_${row}_${col}_${item.heroId}`;
      out.push({ ...item, side, row, col, uid });
    }
    return out;
  }

  function setVisualStyle(style = 'model') {
    visualStyle = style === 'standee' ? 'standee' : 'model';
    syncBackdropVisibility();
    for (const entry of unitEntries.values()) {
      entry.model.setVisualStyle?.(visualStyle);
    }
  }

  function getVisualStyle() {
    return visualStyle;
  }

  function syncSquads(playerPlacements = [], enemyPlacements = []) {
    const incoming = [
      ...normalizePlacementList(playerPlacements, 'player'),
      ...normalizePlacementList(enemyPlacements, 'enemy'),
    ];
    const nextKeys = new Set();

    for (const p of incoming) {
      nextKeys.add(p.uid);
      const pos = getSlotWorldPosition(p.side, p.row, p.col);
      const faceYaw = p.side === 'player' ? Math.PI * 0.38 : -Math.PI * 0.38;

      const existing = unitEntries.get(p.uid);
      if (existing && existing.heroId === p.heroId) {
        existing.homePos.copy(pos);
        existing.side = p.side;
        existing.row = p.row;
        existing.col = p.col;
        existing.model.root.position.copy(pos);
        existing.model.root.rotation.y = faceYaw;
        existing.model.setVisualStyle?.(visualStyle);
        existing.model.setDefeated(Boolean(p.defeated || (typeof p.hp === 'number' && p.hp <= 0)));
      } else {
        if (existing) {
          unitsGroup.remove(existing.model.root);
          existing.model.dispose();
        }
        const heroDef = HEROES[p.heroId] || { id: p.heroId, weapon: 'qingfeng_sword' };
        const model = createHeroModel(heroDef, p.side, { visualStyle });
        model.root.position.copy(pos);
        model.root.rotation.y = faceYaw;
        model.root.userData.uid = p.uid;
        if (p.scale && Number.isFinite(p.scale)) {
          const visualScale = THREE.MathUtils.clamp(0.92 + (p.scale - 0.85) * 0.35, 0.88, 1.18);
          model.root.scale.setScalar(visualScale);
        }
        if (p.defeated || (typeof p.hp === 'number' && p.hp <= 0)) {
          model.setDefeated(true);
        }
        unitsGroup.add(model.root);
        unitEntries.set(p.uid, {
          model,
          homePos: pos.clone(),
          side: p.side,
          row: p.row,
          col: p.col,
          heroId: p.heroId,
        });
      }
    }

    for (const [uid, entry] of unitEntries.entries()) {
      if (!nextKeys.has(uid)) {
        unitsGroup.remove(entry.model.root);
        entry.model.dispose();
        unitEntries.delete(uid);
      }
    }
  }

  function getUnitModel(uid) {
    return unitEntries.get(uid)?.model || null;
  }

  function getUnitHomePos(uid) {
    const entry = unitEntries.get(uid);
    return entry ? entry.homePos.clone() : null;
  }

  function getAllModels() {
    const map = new Map();
    for (const [uid, entry] of unitEntries.entries()) {
      map.set(uid, entry.model);
    }
    return map;
  }

  // VFX System (pure core Three.js transient animated bursts)
  const vfxGroup = new THREE.Group();
  vfxGroup.name = 'vfx';
  scene.add(vfxGroup);
  const activeVfx = [];

  function registerVfx(group, duration, updateFn) {
    if (activeVfx.length >= MAX_ACTIVE_VFX) {
      const oldest = activeVfx.shift();
      vfxGroup.remove(oldest.group);
      disposeObjectTree(oldest.group);
    }
    vfxGroup.add(group);
    activeVfx.push({ group, elapsed: 0, duration, updateFn });
  }

  function addRing(parent, innerR, outerR, color, y = 0.08) {
    const m = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = noShadow(new THREE.Mesh(new THREE.RingGeometry(innerR, outerR, 28), m));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = y;
    parent.add(ring);
    return ring;
  }

  function addSlashArc(parent, radius, tube, color, arc = Math.PI * 0.85) {
    const m = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const slash = noShadow(new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 5, 22, arc), m));
    parent.add(slash);
    return slash;
  }

  function spawnVfx(vfxType, fromPos, toPos, options = {}) {
    const src = fromPos ? new THREE.Vector3(fromPos.x, fromPos.y || 0, fromPos.z) : new THREE.Vector3(-2, 0, 0);
    const dst = toPos ? new THREE.Vector3(toPos.x, toPos.y || 0, toPos.z) : src.clone();
    const scaleMult = options.crit ? 1.32 : 1.0;

    const grp = new THREE.Group();
    grp.name = `vfx_${vfxType}`;

    if (vfxType === 'dragon_palm' || vfxType === 'dragon_sweep') {
      grp.position.set(dst.x, 0, dst.z);
      const ring = addRing(grp, 0.35, 0.65, '#ffc94d', 0.12);
      const innerRing = addRing(grp, 0.15, 0.35, '#fff1a6', 0.25);
      const orb = noShadow(new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.45 * scaleMult, 0),
        new THREE.MeshBasicMaterial({ color: '#ffae2b', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
      ));
      orb.position.y = 1.05;
      grp.add(orb);

      const arc = vfxType === 'dragon_sweep' ? addSlashArc(grp, 1.45 * scaleMult, 0.12, '#ffd966', Math.PI * 1.1) : null;
      if (arc) {
        arc.position.y = 1.05;
        arc.rotation.x = Math.PI * 0.45;
      }

      const motes = [];
      const moteGeo = new THREE.OctahedronGeometry(0.08, 0);
      for (let i = 0; i < 8; i++) {
        const m = noShadow(new THREE.Mesh(moteGeo, new THREE.MeshBasicMaterial({ color: '#ffea99', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })));
        grp.add(m);
        motes.push({ m, a: (i / 8) * Math.PI * 2 });
      }

      registerVfx(grp, vfxType === 'dragon_sweep' ? 0.68 : 0.56, (t) => {
        const e = 1 - Math.pow(1 - t, 3);
        const startX = THREE.MathUtils.lerp(src.x - dst.x, 0, Math.min(1, t * 2.4));
        const startZ = THREE.MathUtils.lerp(src.z - dst.z, 0, Math.min(1, t * 2.4));
        orb.position.set(startX, 1.05 + e * 0.25, startZ);
        orb.scale.setScalar(0.7 + e * 1.25);
        orb.material.opacity = 1 - t;
        ring.scale.setScalar(0.6 + e * (vfxType === 'dragon_sweep' ? 3.2 : 2.3) * scaleMult);
        ring.material.opacity = (1 - t) * 0.95;
        innerRing.scale.setScalar(0.4 + e * 1.8 * scaleMult);
        innerRing.material.opacity = (1 - t) * 0.8;
        if (arc) {
          arc.rotation.z = -1.2 + t * 2.6;
          arc.material.opacity = 1 - t;
        }
        for (const mt of motes) {
          mt.m.position.set(Math.cos(mt.a + t * 2) * (0.4 + e * 1.5), 0.3 + e * 2.2, Math.sin(mt.a + t * 2) * (0.4 + e * 1.5));
          mt.m.material.opacity = 1 - t;
        }
      });
    } else if (vfxType === 'golden_guard') {
      grp.position.set(dst.x, 0, dst.z);
      const dome = noShadow(new THREE.Mesh(
        new THREE.IcosahedronGeometry(1.02 * scaleMult, 1),
        new THREE.MeshBasicMaterial({ color: '#ffd966', wireframe: true, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false })
      ));
      dome.position.y = 1.05;
      const shell = noShadow(new THREE.Mesh(
        new THREE.SphereGeometry(0.95 * scaleMult, 12, 8),
        new THREE.MeshBasicMaterial({ color: '#f5b83d', transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false })
      ));
      shell.position.y = 1.05;
      const ring = addRing(grp, 0.7, 0.96, '#ffe694', 0.08);
      grp.add(dome, shell);

      registerVfx(grp, 0.65, (t) => {
        const pop = t < 0.25 ? t / 0.25 : 1;
        dome.scale.setScalar(0.55 + pop * 0.55);
        dome.rotation.y = t * 1.8;
        dome.material.opacity = (1 - t) * 0.9;
        shell.material.opacity = (1 - t) * 0.32;
        ring.scale.setScalar(0.8 + t * 0.9);
        ring.material.opacity = (1 - t) * 0.85;
      });
    } else if (vfxType === 'azure_slash' || vfxType === 'azure_flurry' || vfxType === 'parry_flash') {
      grp.position.set(dst.x, 1.05, dst.z);
      const count = vfxType === 'azure_flurry' ? 3 : vfxType === 'parry_flash' ? 2 : 1;
      const arcs = [];
      for (let i = 0; i < count; i++) {
        const col = vfxType === 'parry_flash' && i === 1 ? '#ffe680' : '#7ae8ff';
        const arc = addSlashArc(grp, (1.0 + i * 0.14) * scaleMult, 0.075, col, Math.PI * 0.95);
        arc.rotation.set(i === 1 ? 0.9 : 0.35, i * 0.9, -0.6 + i * 1.15);
        arcs.push({ arc, delay: i * 0.14 });
      }
      const flash = noShadow(new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32 * scaleMult, 0),
        new THREE.MeshBasicMaterial({ color: '#e6fcff', transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false })
      ));
      grp.add(flash);
      const ring = addRing(grp, 0.25, 0.52, vfxType === 'parry_flash' ? '#ffd966' : '#66dcff', -0.92);

      registerVfx(grp, vfxType === 'azure_flurry' ? 0.62 : 0.45, (t) => {
        for (const a of arcs) {
          const lt = Math.max(0, Math.min(1, (t - a.delay) / 0.6));
          a.arc.visible = t >= a.delay;
          a.arc.rotation.z += 0.16;
          a.arc.scale.setScalar(0.75 + lt * 0.65);
          a.arc.material.opacity = 1 - lt;
        }
        flash.scale.setScalar(0.4 + Math.sin(t * Math.PI) * 1.65);
        flash.material.opacity = 1 - t;
        ring.scale.setScalar(0.7 + t * 2.0);
        ring.material.opacity = (1 - t) * 0.85;
      });
    } else if (vfxType === 'crimson_needles' || vfxType === 'crimson_pierce') {
      const count = vfxType === 'crimson_needles' ? 10 : 3;
      const needleGeo = new THREE.ConeGeometry(vfxType === 'crimson_pierce' ? 0.065 : 0.04, 1.05, 5);
      needleGeo.rotateX(Math.PI / 2);
      const items = [];
      for (let i = 0; i < count; i++) {
        const m = new THREE.MeshBasicMaterial({
          color: i % 3 === 0 ? '#ffc966' : '#ff2e63',
          transparent: true,
          opacity: 1,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const needle = noShadow(new THREE.Mesh(needleGeo, m));
        const spreadZ = vfxType === 'crimson_needles' ? (i - (count - 1) / 2) * 0.34 : (i - 1) * 0.14;
        const spreadY = (Math.sin(i * 2.1) * 0.25);
        grp.add(needle);
        items.push({ needle, spreadZ, spreadY, delay: i * 0.025 });
      }
      const burst = addRing(grp, 0.25, 0.55, '#ff3366', 0.15);
      burst.position.set(dst.x, 0.95, dst.z);
      burst.rotation.y = Math.PI / 2;

      registerVfx(grp, 0.5, (t) => {
        for (const it of items) {
          const lt = Math.max(0, Math.min(1, (t - it.delay) / 0.65));
          const sx = src.x;
          const sy = 1.1 + it.spreadY;
          const sz = src.z + it.spreadZ * 0.35;
          const ex = dst.x;
          const ey = 1.05 + it.spreadY * 0.5;
          const ez = dst.z + it.spreadZ;
          it.needle.position.set(
            THREE.MathUtils.lerp(sx, ex, lt),
            THREE.MathUtils.lerp(sy, ey, lt),
            THREE.MathUtils.lerp(sz, ez, lt)
          );
          it.needle.lookAt(ex, ey, ez);
          it.needle.material.opacity = t > 0.72 ? (1 - t) / 0.28 : 1;
        }
        burst.scale.setScalar(t < 0.35 ? 0.1 : (t - 0.35) * 3.1 * scaleMult);
        burst.material.opacity = t < 0.35 ? 0 : Math.max(0, 1 - (t - 0.35) / 0.65);
      });
    } else if (vfxType === 'phantom_dash') {
      grp.position.set(dst.x, 0, dst.z);
      const echoes = [];
      for (let i = 0; i < 4; i++) {
        const echo = noShadow(new THREE.Mesh(
          new THREE.OctahedronGeometry(0.45, 0),
          new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#ff3366' : '#ff8fb1', transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false })
        ));
        echo.scale.set(0.65, 1.85, 0.4);
        echo.position.set((i - 1.5) * 0.32, 0.95, Math.sin(i * 1.4) * 0.25);
        grp.add(echo);
        echoes.push(echo);
      }
      const ring = addRing(grp, 0.35, 0.62, '#ff4d7d', 0.12);
      registerVfx(grp, 0.48, (t) => {
        for (let i = 0; i < echoes.length; i++) {
          echoes[i].position.x += (i - 1.5) * 0.04;
          echoes[i].material.opacity = (1 - t) * 0.75;
        }
        ring.scale.setScalar(0.7 + t * 2.1);
        ring.material.opacity = 1 - t;
      });
    } else if (vfxType === 'heavy_cleave' || vfxType === 'violet_palm') {
      grp.position.set(dst.x, 0, dst.z);
      const arc = addSlashArc(grp, 1.55 * scaleMult, 0.16, '#a870ff', Math.PI * 1.05);
      arc.position.y = 1.15;
      arc.rotation.set(0.25, 0.4, 0.8);
      const fissure = noShadow(new THREE.Mesh(
        new THREE.PlaneGeometry(vfxType === 'heavy_cleave' ? 3.8 : 2.1, 0.42),
        new THREE.MeshBasicMaterial({ color: '#9955ff', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false })
      ));
      fissure.rotation.x = -Math.PI / 2;
      fissure.position.y = 0.04;
      const ring = addRing(grp, 0.35, 0.78, '#c299ff', 0.08);
      grp.add(fissure);

      registerVfx(grp, 0.62, (t) => {
        const e = 1 - Math.pow(1 - t, 3);
        arc.rotation.z = 0.8 - e * 2.3;
        arc.material.opacity = 1 - t;
        fissure.scale.set(0.4 + e * 1.05 * scaleMult, 1, 1);
        fissure.material.opacity = 1 - t;
        ring.scale.setScalar(0.5 + e * 2.5 * scaleMult);
        ring.material.opacity = 1 - t;
      });
    } else if (vfxType === 'jade_ribbon') {
      grp.position.set(dst.x, 1.05, dst.z);
      const r1 = addSlashArc(grp, 1.15 * scaleMult, 0.09, '#dffbff', Math.PI * 1.45);
      const r2 = addSlashArc(grp, 1.38 * scaleMult, 0.07, '#7ce8f0', Math.PI * 1.35);
      r1.rotation.x = Math.PI * 0.42;
      r2.rotation.x = -Math.PI * 0.38;
      registerVfx(grp, 0.58, (t) => {
        r1.rotation.z = t * 5.2;
        r2.rotation.z = -t * 4.4;
        r1.scale.setScalar(0.65 + t * 0.9);
        r2.scale.setScalar(0.6 + t * 1.05);
        r1.material.opacity = 1 - t;
        r2.material.opacity = 1 - t;
      });
    } else if (vfxType === 'peach_blossom') {
      const petals = [];
      const petalGeo = new THREE.PlaneGeometry(0.18, 0.12);
      for (let i = 0; i < 16; i++) {
        const m = new THREE.MeshBasicMaterial({
          color: i % 4 === 0 ? '#5cf0a8' : '#ff9ebc',
          transparent: true,
          opacity: 0.95,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const p = noShadow(new THREE.Mesh(petalGeo, m));
        grp.add(p);
        petals.push({ p, a: (i / 16) * Math.PI * 2, lift: 0.35 + Math.random() * 1.25 });
      }
      const jadeOrb = noShadow(new THREE.Mesh(
        new THREE.OctahedronGeometry(0.28 * scaleMult, 0),
        new THREE.MeshBasicMaterial({ color: '#61f5ad', transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })
      ));
      grp.add(jadeOrb);
      registerVfx(grp, 0.62, (t) => {
        jadeOrb.position.set(THREE.MathUtils.lerp(src.x, dst.x, Math.min(1, t * 2)), 1.15, THREE.MathUtils.lerp(src.z, dst.z, Math.min(1, t * 2)));
        jadeOrb.scale.setScalar(0.8 + t * 1.1);
        jadeOrb.material.opacity = 1 - t;
        for (const it of petals) {
          const r = 0.25 + t * 1.95 * scaleMult;
          it.p.position.set(dst.x + Math.cos(it.a + t * 3.1) * r, 0.6 + it.lift * t * 1.4, dst.z + Math.sin(it.a + t * 3.1) * r);
          it.p.rotation.set(t * 5, it.a, t * 4);
          it.p.material.opacity = 1 - t;
        }
      });
    } else if (vfxType === 'taiji_ring') {
      grp.position.set(dst.x, 0.14, dst.z);
      const discMat = new THREE.MeshBasicMaterial({
        map: createTaijiTexture(),
        transparent: true,
        opacity: 0.94,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const disc = noShadow(new THREE.Mesh(new THREE.PlaneGeometry(1.9 * scaleMult, 1.9 * scaleMult), discMat));
      disc.rotation.x = -Math.PI / 2;
      const goldRing = addRing(grp, 0.85, 1.05, '#f5c555', 0.06);
      grp.add(disc);
      registerVfx(grp, 0.68, (t) => {
        const e = 1 - Math.pow(1 - t, 3);
        disc.rotation.z = t * 4.2;
        disc.scale.setScalar(0.45 + e * 1.35);
        disc.material.opacity = 1 - t;
        goldRing.scale.setScalar(0.6 + e * 2.0);
        goldRing.material.opacity = 1 - t;
      });
    } else if (vfxType === 'solar_blast') {
      grp.position.set(dst.x, 0, dst.z);
      const sun = noShadow(new THREE.Mesh(
        new THREE.SphereGeometry(0.65 * scaleMult, 12, 8),
        new THREE.MeshBasicMaterial({ color: '#ffae33', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
      ));
      sun.position.y = 1.05;
      const r1 = addRing(grp, 0.4, 0.8, '#ff7722', 0.12);
      const r2 = addRing(grp, 0.18, 0.4, '#ffe875', 0.5);
      grp.add(sun);
      registerVfx(grp, 0.65, (t) => {
        const e = 1 - Math.pow(1 - t, 3);
        sun.scale.setScalar(0.5 + e * 2.2);
        sun.material.opacity = 1 - t;
        r1.scale.setScalar(0.5 + e * 3.1 * scaleMult);
        r1.material.opacity = 1 - t;
        r2.scale.setScalar(0.5 + e * 2.4 * scaleMult);
        r2.material.opacity = 1 - t;
      });
    } else if (vfxType === 'heal_lotus' || vfxType === 'jade_mist') {
      grp.position.set(dst.x, 0, dst.z);
      const isMist = vfxType === 'jade_mist';
      const ring = addRing(grp, 0.35, 0.62, isMist ? '#6cf0a8' : '#96ffca', 0.08);
      const petals = [];
      const geo = isMist ? new THREE.IcosahedronGeometry(0.35, 0) : new THREE.ConeGeometry(0.18, 0.42, 4);
      const count = isMist ? 9 : 8;
      for (let i = 0; i < count; i++) {
        const m = new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? '#78f5b8' : '#d8ffea',
          transparent: true,
          opacity: isMist ? 0.55 : 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const item = noShadow(new THREE.Mesh(geo, m));
        grp.add(item);
        petals.push({ item, a: (i / count) * Math.PI * 2 });
      }
      registerVfx(grp, 0.72, (t) => {
        ring.scale.setScalar(0.55 + t * (isMist ? 3.0 : 1.9));
        ring.material.opacity = 1 - t;
        for (const it of petals) {
          const rad = isMist ? 0.4 + t * 2.2 : 0.65 - Math.sin(t * Math.PI) * 0.15;
          it.item.position.set(Math.cos(it.a + t * 2.0) * rad, 0.2 + t * 1.95, Math.sin(it.a + t * 2.0) * rad);
          it.item.rotation.y = t * 2.4 + it.a;
          it.item.material.opacity = (1 - t) * (isMist ? 0.55 : 0.95);
        }
      });
    } else if (vfxType === 'meridian_beams') {
      const palette = ['#ffd95e', '#5ee8ff', '#be7aff', '#66f5b0', '#ff7ab8', '#f7fbff'];
      const beamGeo = new THREE.CylinderGeometry(0.032, 0.056, 1.55, 5);
      beamGeo.rotateX(Math.PI / 2);
      const beams = [];
      for (let i = 0; i < 6; i++) {
        const bm = new THREE.MeshBasicMaterial({
          color: palette[i],
          transparent: true,
          opacity: 0.96,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const beam = noShadow(new THREE.Mesh(beamGeo, bm));
        const offZ = (i - 2.5) * 0.28;
        const offY = Math.sin(i * 1.4) * 0.36;
        grp.add(beam);
        beams.push({ beam, offZ, offY, delay: i * 0.045 });
      }
      const impactRing = addRing(grp, 0.28, 0.62, '#9ee8ff', 0.14);
      impactRing.position.set(dst.x, 1.05, dst.z);
      impactRing.rotation.set(0, Math.PI / 2, 0);
      const flashCore = noShadow(new THREE.Mesh(
        new THREE.OctahedronGeometry(0.36 * scaleMult, 0),
        new THREE.MeshBasicMaterial({ color: '#f7fbff', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
      ));
      flashCore.position.set(dst.x, 1.05, dst.z);
      grp.add(flashCore);

      registerVfx(grp, 0.58, (t) => {
        for (const it of beams) {
          const lt = Math.max(0, Math.min(1, (t - it.delay) / 0.62));
          it.beam.visible = t >= it.delay;
          const sx = src.x;
          const sy = 1.15 + it.offY * 0.4;
          const sz = src.z + it.offZ * 0.45;
          const ex = dst.x;
          const ey = 1.05 + it.offY * 0.55;
          const ez = dst.z + it.offZ;
          it.beam.position.set(
            THREE.MathUtils.lerp(sx, ex, lt),
            THREE.MathUtils.lerp(sy, ey, lt),
            THREE.MathUtils.lerp(sz, ez, lt)
          );
          it.beam.lookAt(ex, ey, ez);
          it.beam.scale.set(1, 1, 0.8 + lt * 0.85 * scaleMult);
          it.beam.material.opacity = t > 0.72 ? (1 - t) / 0.28 : 0.96;
        }
        const burst = Math.max(0, (t - 0.3) / 0.7);
        impactRing.scale.setScalar(0.35 + burst * 2.8 * scaleMult);
        impactRing.material.opacity = (1 - burst) * (t >= 0.3 ? 0.95 : 0);
        flashCore.scale.setScalar(0.2 + Math.sin(burst * Math.PI) * 1.65);
        flashCore.material.opacity = t >= 0.3 ? (1 - burst) : 0;
        flashCore.rotation.y = t * 5.0;
      });
    } else if (vfxType === 'wuji_barrier') {
      grp.position.set(dst.x, 0, dst.z);
      const dome = noShadow(new THREE.Mesh(
        new THREE.SphereGeometry(1.18 * scaleMult, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.65),
        new THREE.MeshBasicMaterial({ color: '#62e6ff', transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false })
      ));
      dome.position.y = 0.08;
      const cage = noShadow(new THREE.Mesh(
        new THREE.IcosahedronGeometry(1.22 * scaleMult, 1),
        new THREE.MeshBasicMaterial({ color: '#ffd966', wireframe: true, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, depthWrite: false })
      ));
      cage.position.y = 1.02;
      const taijiDisc = noShadow(new THREE.Mesh(
        new THREE.PlaneGeometry(2.15 * scaleMult, 2.15 * scaleMult),
        new THREE.MeshBasicMaterial({ map: createTaijiTexture(), transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false })
      ));
      taijiDisc.rotation.x = -Math.PI / 2;
      taijiDisc.position.y = 0.06;
      const hexRings = [];
      for (let i = 0; i < 3; i++) {
        const hex = noShadow(new THREE.Mesh(
          new THREE.TorusGeometry(0.95 * scaleMult, 0.032, 5, 6),
          new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#6eeaff' : '#ffd866', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
        ));
        hex.rotation.x = Math.PI / 2;
        grp.add(hex);
        hexRings.push({ hex, offset: i * 0.22 });
      }
      grp.add(dome, cage, taijiDisc);

      registerVfx(grp, 0.78, (t) => {
        const e = 1 - Math.pow(1 - t, 3);
        dome.scale.setScalar(0.55 + e * 0.72);
        dome.material.opacity = (1 - t) * 0.34;
        cage.scale.setScalar(0.5 + e * 0.78);
        cage.rotation.y = t * 1.65;
        cage.material.opacity = (1 - t) * 0.85;
        taijiDisc.rotation.z = t * 2.8;
        taijiDisc.scale.setScalar(0.65 + e * 0.75);
        taijiDisc.material.opacity = (1 - t) * 0.9;
        for (let i = 0; i < hexRings.length; i++) {
          const lt = Math.max(0, Math.min(1, (t - hexRings[i].offset) / 0.75));
          const hr = hexRings[i].hex;
          hr.visible = t >= hexRings[i].offset;
          hr.position.y = 0.14 + lt * 2.25;
          hr.rotation.z = (i % 2 === 0 ? 1 : -1) * t * 3.0;
          hr.scale.setScalar(0.75 + lt * 0.55);
          hr.material.opacity = (1 - lt) * 0.92;
        }
      });
    } else if (vfxType === 'lime_cloud') {
      grp.position.set(dst.x, 0, dst.z);
      const puffColors = ['#eef8d6', '#d8ebb0', '#f5f7e6', '#c5de95'];
      const puffGeo = new THREE.IcosahedronGeometry(0.42 * scaleMult, 0);
      const puffs = [];
      for (let i = 0; i < 12; i++) {
        const m = new THREE.MeshBasicMaterial({
          color: puffColors[i % puffColors.length],
          transparent: true,
          opacity: 0.72,
          depthWrite: false,
        });
        const puff = noShadow(new THREE.Mesh(puffGeo, m));
        const a = (i / 12) * Math.PI * 2;
        const speedR = 0.75 + (i % 3) * 0.45;
        const hBase = 0.45 + (i % 4) * 0.34;
        grp.add(puff);
        puffs.push({ puff, a, speedR, hBase });
      }
      const dustRing = addRing(grp, 0.35, 0.72, '#d8ebb0', 0.08);
      const sparkGeo = new THREE.OctahedronGeometry(0.068, 0);
      const sparks = [];
      for (let i = 0; i < 8; i++) {
        const sp = noShadow(new THREE.Mesh(
          sparkGeo,
          new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#fff49c' : '#ffffff', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
        ));
        grp.add(sp);
        sparks.push({ sp, a: (i / 8) * Math.PI * 2 });
      }

      registerVfx(grp, 0.74, (t) => {
        const e = 1 - Math.pow(1 - t, 3);
        dustRing.scale.setScalar(0.6 + e * 2.5 * scaleMult);
        dustRing.material.opacity = (1 - t) * 0.65;
        for (const it of puffs) {
          const rad = 0.18 + e * it.speedR * 1.4 * scaleMult;
          it.puff.position.set(Math.cos(it.a + t * 0.9) * rad, it.hBase + e * 0.65, Math.sin(it.a + t * 0.9) * rad);
          it.puff.scale.setScalar(0.65 + e * 1.15);
          it.puff.rotation.y = t * 1.4 + it.a;
          it.puff.material.opacity = (1 - Math.pow(t, 1.5)) * 0.72;
        }
        for (const it of sparks) {
          const sr = 0.42 + e * 0.65;
          it.sp.position.set(Math.cos(it.a + t * 5.2) * sr, 1.65 + Math.sin(t * 7.0 + it.a) * 0.25, Math.sin(it.a + t * 5.2) * sr);
          it.sp.rotation.y = t * 6.0;
          it.sp.material.opacity = 1 - t;
        }
      });
    } else if (
      vfxType === 'bond_xialv' ||
      vfxType === 'bond_shendiao' ||
      vfxType === 'bond_xiaoao' ||
      vfxType === 'bond_mingjiao' ||
      vfxType === 'bond_tianlong' ||
      vfxType === 'bond_wudang'
    ) {
      const BOND_STYLES = {
        bond_xialv: { a: '#ffbe3b', b: '#ff94bc', accent: '#ffe694' },
        bond_shendiao: { a: '#8f54ff', b: '#eef9ff', accent: '#c9a6ff' },
        bond_xiaoao: { a: '#3ad9ff', b: '#ff295b', accent: '#fff0b3' },
        bond_mingjiao: { a: '#ffbe33', b: '#5ff5ac', accent: '#fff2bd' },
        bond_tianlong: { a: '#ff8b24', b: '#5ee8ff', accent: '#ffd95e' },
        bond_wudang: { a: '#5ce2ff', b: '#e4ed9c', accent: '#ffd966' },
      };
      const st = BOND_STYLES[vfxType];
      const mid = src.clone().lerp(dst, 0.35);

      // Twin-color rising energy pillars centered on the duo focal point
      const pillarA = noShadow(new THREE.Mesh(
        new THREE.CylinderGeometry(1.05, 1.45, 7.6, 12, 1, true),
        new THREE.MeshBasicMaterial({ color: st.a, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false })
      ));
      pillarA.position.set(src.x, 3.6, src.z);
      const pillarB = noShadow(new THREE.Mesh(
        new THREE.CylinderGeometry(0.65, 1.95, 6.8, 12, 1, true),
        new THREE.MeshBasicMaterial({ color: st.b, transparent: true, opacity: 0.36, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false })
      ));
      pillarB.position.set(src.x, 3.2, src.z);
      grp.add(pillarA, pillarB);

      // Giant expanding ground shockwave rings sweeping across battlefield
      const ringA = addRing(grp, 0.65, 1.15, st.a, 0.09);
      ringA.position.set(mid.x, 0.09, mid.z);
      const ringB = addRing(grp, 0.35, 0.72, st.b, 0.16);
      ringB.position.set(src.x, 0.16, src.z);

      // Signature sweeping centerpiece & particle spiral per Bond
      const spiralItems = [];
      let centerpiece = null;
      let taijiMid = null;
      let extraDome = null;
      let extraArcs = [];

      if (vfxType === 'bond_xialv') {
        const waveArc = addSlashArc(grp, 2.0 * scaleMult, 0.18, '#ffbe3b', Math.PI * 1.25);
        waveArc.position.set(src.x, 1.15, src.z);
        waveArc.rotation.x = Math.PI * 0.44;
        const orb = noShadow(new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.7 * scaleMult, 0),
          new THREE.MeshBasicMaterial({ color: '#ffd95e', transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false })
        ));
        orb.position.set(src.x, 1.25, src.z);
        grp.add(orb);
        centerpiece = orb;
        extraArcs.push(waveArc);
        const petalGeo = new THREE.PlaneGeometry(0.26, 0.17);
        for (let i = 0; i < 18; i++) {
          const m = new THREE.MeshBasicMaterial({ color: i % 3 === 0 ? '#ffd966' : '#ff94bc', transparent: true, opacity: 0.94, side: THREE.DoubleSide, depthWrite: false });
          const p = noShadow(new THREE.Mesh(petalGeo, m));
          grp.add(p);
          spiralItems.push({ obj: p, a: (i / 18) * Math.PI * 2, mode: 'spiral_sweep' });
        }
      } else if (vfxType === 'bond_shendiao') {
        const gArc = addSlashArc(grp, 2.35 * scaleMult, 0.24, '#8f54ff', Math.PI * 1.15);
        gArc.position.set(dst.x, 1.35, dst.z);
        gArc.rotation.set(0.2, 0.35, 0.9);
        extraArcs.push(gArc);
        for (let i = 0; i < 3; i++) {
          const silk = addSlashArc(grp, (1.45 + i * 0.32) * scaleMult, 0.1, '#eef9ff', Math.PI * 1.6);
          silk.position.set(mid.x, 0.75 + i * 0.75, mid.z);
          silk.rotation.x = Math.PI * 0.48;
          extraArcs.push(silk);
        }
        const fissure = noShadow(new THREE.Mesh(
          new THREE.PlaneGeometry(6.2, 0.7),
          new THREE.MeshBasicMaterial({ color: '#9c6bff', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false })
        ));
        fissure.rotation.x = -Math.PI / 2;
        fissure.position.set(mid.x, 0.05, mid.z);
        grp.add(fissure);
        centerpiece = fissure;
        const shardGeo = new THREE.OctahedronGeometry(0.11, 0);
        for (let i = 0; i < 16; i++) {
          const m = new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#eef9ff' : '#b88cff', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
          const sh = noShadow(new THREE.Mesh(shardGeo, m));
          grp.add(sh);
          spiralItems.push({ obj: sh, a: (i / 16) * Math.PI * 2, mode: 'cyclone' });
        }
      } else if (vfxType === 'bond_xiaoao') {
        for (let i = 0; i < 3; i++) {
          const sArc = addSlashArc(grp, (1.75 + i * 0.25) * scaleMult, 0.13, i === 1 ? '#fff0b3' : '#3ad9ff', Math.PI * 1.1);
          sArc.position.set(dst.x, 1.25, dst.z);
          sArc.rotation.set(0.35 + i * 0.42, i * 0.8, -0.7 + i * 1.1);
          extraArcs.push(sArc);
        }
        const nGeo = new THREE.ConeGeometry(0.058, 1.35, 5);
        nGeo.rotateX(Math.PI / 2);
        for (let i = 0; i < 16; i++) {
          const m = new THREE.MeshBasicMaterial({ color: i % 3 === 0 ? '#3ad9ff' : '#ff295b', transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, depthWrite: false });
          const nd = noShadow(new THREE.Mesh(nGeo, m));
          grp.add(nd);
          spiralItems.push({ obj: nd, a: (i / 16) * Math.PI * 2, mode: 'needle_vortex' });
        }
      } else if (vfxType === 'bond_mingjiao') {
        const sun = noShadow(new THREE.Mesh(
          new THREE.SphereGeometry(0.95 * scaleMult, 12, 8),
          new THREE.MeshBasicMaterial({ color: '#ffbe33', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
        ));
        sun.position.set(src.x, 2.05, src.z);
        grp.add(sun);
        centerpiece = sun;
        taijiMid = noShadow(new THREE.Mesh(
          new THREE.PlaneGeometry(3.8 * scaleMult, 3.8 * scaleMult),
          new THREE.MeshBasicMaterial({ map: createTaijiTexture(), transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })
        ));
        taijiMid.rotation.x = -Math.PI / 2;
        taijiMid.position.set(mid.x, 0.08, mid.z);
        grp.add(taijiMid);
        const lotusGeo = new THREE.ConeGeometry(0.32, 0.95, 4);
        for (let i = 0; i < 14; i++) {
          const m = new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#5ff5ac' : '#fff0b3', transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false });
          const lp = noShadow(new THREE.Mesh(lotusGeo, m));
          grp.add(lp);
          spiralItems.push({ obj: lp, a: (i / 14) * Math.PI * 2, mode: 'lotus_canopy' });
        }
      } else if (vfxType === 'bond_tianlong') {
        const dArc = addSlashArc(grp, 2.2 * scaleMult, 0.18, '#ff8b24', Math.PI * 1.25);
        dArc.position.set(mid.x, 1.2, mid.z);
        dArc.rotation.x = Math.PI * 0.45;
        extraArcs.push(dArc);
        const core = noShadow(new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.75 * scaleMult, 0),
          new THREE.MeshBasicMaterial({ color: '#ffae33', transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })
        ));
        core.position.set(src.x, 1.25, src.z);
        grp.add(core);
        centerpiece = core;
        const hues = ['#ffd95e', '#5ee8ff', '#be7aff', '#66f5b0', '#ff7ab8', '#f7fbff'];
        const bGeo = new THREE.CylinderGeometry(0.036, 0.072, 2.3, 5);
        bGeo.rotateX(Math.PI / 2);
        for (let i = 0; i < 12; i++) {
          const m = new THREE.MeshBasicMaterial({ color: hues[i % 6], transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, depthWrite: false });
          const bm = noShadow(new THREE.Mesh(bGeo, m));
          grp.add(bm);
          spiralItems.push({ obj: bm, a: (i / 12) * Math.PI * 2, mode: 'starburst' });
        }
      } else {
        // bond_wudang
        extraDome = noShadow(new THREE.Mesh(
          new THREE.SphereGeometry(1.9 * scaleMult, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.65),
          new THREE.MeshBasicMaterial({ color: '#5ce2ff', transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false })
        ));
        extraDome.position.set(src.x, 0.08, src.z);
        grp.add(extraDome);
        taijiMid = noShadow(new THREE.Mesh(
          new THREE.PlaneGeometry(3.4 * scaleMult, 3.4 * scaleMult),
          new THREE.MeshBasicMaterial({ map: createTaijiTexture(), transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false })
        ));
        taijiMid.rotation.x = -Math.PI / 2;
        taijiMid.position.set(src.x, 0.07, src.z);
        grp.add(taijiMid);
        const hArc = new THREE.Mesh(
          new THREE.TorusGeometry(1.8 * scaleMult, 0.06, 5, 6),
          new THREE.MeshBasicMaterial({ color: '#ffd966', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
        );
        noShadow(hArc);
        hArc.rotation.x = Math.PI / 2;
        hArc.position.set(src.x, 0.4, src.z);
        extraArcs.push(hArc);
        grp.add(hArc);
        const mistGeo = new THREE.IcosahedronGeometry(0.48 * scaleMult, 0);
        for (let i = 0; i < 14; i++) {
          const m = new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#e4ed9c' : '#c6f0e8', transparent: true, opacity: 0.62, depthWrite: false });
          const mf = noShadow(new THREE.Mesh(mistGeo, m));
          grp.add(mf);
          spiralItems.push({ obj: mf, a: (i / 14) * Math.PI * 2, mode: 'mist_swirl' });
        }
      }

      registerVfx(grp, 1.08, (t) => {
        const e = 1 - Math.pow(1 - t, 3);
        const fade = t > 0.65 ? (1 - t) / 0.35 : 1;

        pillarA.scale.set(0.65 + e * 1.1, 0.8 + e * 0.4, 0.65 + e * 1.1);
        pillarA.material.opacity = fade * 0.42;
        pillarB.scale.set(0.55 + e * 1.35, 0.7 + e * 0.55, 0.55 + e * 1.35);
        pillarB.material.opacity = fade * 0.36;

        ringA.scale.setScalar(0.55 + e * 5.2 * scaleMult);
        ringA.material.opacity = (1 - t) * 0.92;
        ringB.scale.setScalar(0.4 + e * 4.4 * scaleMult);
        ringB.material.opacity = (1 - t) * 0.85;

        if (taijiMid) {
          taijiMid.rotation.z = t * 3.2;
          taijiMid.scale.setScalar(0.5 + e * 1.15);
          taijiMid.material.opacity = (1 - t) * 0.92;
        }
        if (extraDome) {
          extraDome.scale.setScalar(0.5 + e * 1.3);
          extraDome.material.opacity = (1 - t) * 0.34;
        }
        if (centerpiece) {
          if (vfxType === 'bond_xialv' || vfxType === 'bond_tianlong') {
            centerpiece.position.set(THREE.MathUtils.lerp(src.x, dst.x, e), 1.25 + Math.sin(t * Math.PI) * 0.5, THREE.MathUtils.lerp(src.z, dst.z, e));
            centerpiece.scale.setScalar(0.8 + e * 1.45);
          } else if (vfxType === 'bond_mingjiao') {
            centerpiece.position.y = 1.6 + e * 1.65;
            centerpiece.scale.setScalar(0.75 + e * 1.25);
          } else if (vfxType === 'bond_shendiao') {
            centerpiece.scale.set(0.5 + e * 1.3, 1 + e * 0.5, 1);
          }
          centerpiece.material.opacity = (1 - t) * 0.9;
        }
        for (let i = 0; i < extraArcs.length; i++) {
          const arc = extraArcs[i];
          if (vfxType === 'bond_wudang') {
            arc.position.y = 0.25 + e * 2.8;
            arc.rotation.z = t * 3.4;
            arc.scale.setScalar(0.7 + e * 0.85);
          } else if (vfxType === 'bond_shendiao' && i > 0) {
            arc.rotation.z = (i % 2 === 0 ? 1 : -1) * t * 5.2;
            arc.scale.setScalar(0.6 + e * 1.2);
          } else {
            arc.rotation.z += 0.12 * (i % 2 === 0 ? 1 : -1);
            arc.scale.setScalar(0.65 + e * 1.25);
          }
          arc.material.opacity = (1 - t) * 0.92;
        }
        for (const it of spiralItems) {
          if (it.mode === 'spiral_sweep' || it.mode === 'cyclone') {
            const rad = 0.45 + e * 3.4 * scaleMult;
            const cx = THREE.MathUtils.lerp(src.x, mid.x, e);
            const cz = THREE.MathUtils.lerp(src.z, mid.z, e);
            it.obj.position.set(cx + Math.cos(it.a + t * 5.0) * rad, 0.4 + e * 3.4, cz + Math.sin(it.a + t * 5.0) * rad);
            it.obj.rotation.set(t * 5, it.a, t * 4);
            it.obj.material.opacity = (1 - t) * 0.94;
          } else if (it.mode === 'needle_vortex') {
            const lt = Math.min(1, t * 1.25);
            const r = (1 - lt) * 2.6;
            const bx = THREE.MathUtils.lerp(src.x, dst.x, lt);
            const bz = THREE.MathUtils.lerp(src.z, dst.z, lt);
            it.obj.position.set(bx + Math.cos(it.a + t * 6.0) * r, 1.15 + Math.sin(it.a * 2) * 0.65, bz + Math.sin(it.a + t * 6.0) * r);
            it.obj.lookAt(dst.x, 1.1, dst.z);
            it.obj.material.opacity = (1 - t) * 0.96;
          } else if (it.mode === 'lotus_canopy') {
            const rad = 0.8 + e * 3.2 * scaleMult;
            it.obj.position.set(mid.x + Math.cos(it.a + t * 1.8) * rad, 0.35 + e * 2.4, mid.z + Math.sin(it.a + t * 1.8) * rad);
            it.obj.rotation.y = it.a;
            it.obj.rotation.z = -0.3 - e * 0.8;
            it.obj.material.opacity = (1 - t) * 0.88;
          } else if (it.mode === 'starburst') {
            const rad = 0.3 + e * 4.5 * scaleMult;
            it.obj.position.set(src.x + Math.cos(it.a) * rad, 1.2 + Math.sin(it.a * 3) * 0.6, src.z + Math.sin(it.a) * rad);
            it.obj.lookAt(src.x + Math.cos(it.a) * (rad + 2), 1.2, src.z + Math.sin(it.a) * (rad + 2));
            it.obj.material.opacity = (1 - t) * 0.96;
          } else {
            // mist_swirl
            const rad = 0.5 + e * 3.5 * scaleMult;
            const bx = THREE.MathUtils.lerp(src.x, dst.x, e);
            const bz = THREE.MathUtils.lerp(src.z, dst.z, e);
            it.obj.position.set(bx + Math.cos(it.a + t * 2.8) * rad, 0.5 + Math.sin(t * 3 + it.a) * 0.5 + e * 0.9, bz + Math.sin(it.a + t * 2.8) * rad);
            it.obj.scale.setScalar(0.6 + e * 1.3);
            it.obj.material.opacity = (1 - t) * 0.62;
          }
        }
      });
    } else if (vfxType === 'stratagem_burst') {
      grp.position.set(dst.x, 0, dst.z);
      const goldRing = addRing(grp, 0.72, 1.18, '#ffd966', 0.08);
      const jadeRing = addRing(grp, 0.45, 0.84, '#5de8a6', 0.14);
      const coreRing = addRing(grp, 0.18, 0.42, '#fff4c4', 0.2);

      // Unrolling imperial edict scroll plane + twin golden scroll rods
      const edictMat = new THREE.MeshBasicMaterial({
        color: '#ffe07d',
        transparent: true,
        opacity: 0.38,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const edict = noShadow(new THREE.Mesh(new THREE.PlaneGeometry(3.6 * scaleMult, 1.35 * scaleMult), edictMat));
      edict.rotation.x = -Math.PI / 2;
      edict.position.y = 0.22;
      const rodGeo = new THREE.CylinderGeometry(0.08, 0.08, 3.8 * scaleMult, 8);
      rodGeo.rotateX(Math.PI / 2);
      const rodMat = new THREE.MeshBasicMaterial({
        color: '#ffd966',
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const rodL = noShadow(new THREE.Mesh(rodGeo, rodMat));
      const rodR = noShadow(new THREE.Mesh(rodGeo, rodMat));
      rodL.position.set(-0.2, 0.24, 0);
      rodR.position.set(0.2, 0.24, 0);
      grp.add(edict, rodL, rodR);

      // Central imperial pillar + 6 rising golden/jade beams across the 3x2 grid
      const centerPillar = noShadow(new THREE.Mesh(
        new THREE.CylinderGeometry(0.88, 1.32, 6.8, 10, 1, true),
        new THREE.MeshBasicMaterial({ color: '#ffd966', transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false })
      ));
      centerPillar.position.y = 3.4;
      grp.add(centerPillar);

      const beams = [];
      const beamOffsets = [
        [-1.05, -2.2], [-1.05, 0], [-1.05, 2.2],
        [1.05, -2.2], [1.05, 0], [1.05, 2.2],
      ];
      const beamGeo = new THREE.CylinderGeometry(0.16, 0.3, 5.4, 8, 1, true);
      for (let i = 0; i < beamOffsets.length; i++) {
        const [bx, bz] = beamOffsets[i];
        const bMat = new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? '#ffd966' : '#5de8a6',
          transparent: true,
          opacity: 0.56,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const beam = noShadow(new THREE.Mesh(beamGeo, bMat));
        beam.position.set(bx, 1.8, bz);
        grp.add(beam);
        beams.push({ beam, delay: i * 0.04 });
      }

      const moteGeo = new THREE.OctahedronGeometry(0.12, 0);
      const motes = [];
      for (let i = 0; i < 10; i++) {
        const m = noShadow(new THREE.Mesh(
          moteGeo,
          new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#fff2b8' : '#7ef5be', transparent: true, opacity: 0.94, blending: THREE.AdditiveBlending, depthWrite: false })
        ));
        grp.add(m);
        motes.push({ m, a: (i / 10) * Math.PI * 2 });
      }

      registerVfx(grp, 0.95, (t) => {
        const e = 1 - Math.pow(1 - t, 3);
        const fade = t > 0.6 ? (1 - t) / 0.4 : 1;
        goldRing.scale.setScalar(0.5 + e * 4.4 * scaleMult);
        goldRing.material.opacity = (1 - t) * 0.94;
        jadeRing.scale.setScalar(0.4 + e * 3.8 * scaleMult);
        jadeRing.material.opacity = (1 - t) * 0.88;
        coreRing.scale.setScalar(0.45 + e * 2.6 * scaleMult);
        coreRing.material.opacity = (1 - t) * 0.82;

        edict.scale.set(0.15 + e * 1.15, 1 + e * 0.55, 1);
        edict.position.y = 0.22 + e * 0.55;
        edictMat.opacity = fade * 0.42;
        const spread = (0.25 + e * 1.95) * scaleMult;
        rodL.position.set(-spread, 0.24 + e * 0.55, 0);
        rodR.position.set(spread, 0.24 + e * 0.55, 0);
        rodMat.opacity = fade * 0.92;

        centerPillar.scale.set(0.65 + e * 0.95, 0.5 + e * 0.75, 0.65 + e * 0.95);
        centerPillar.material.opacity = fade * 0.36;

        for (const it of beams) {
          const lt = Math.max(0, Math.min(1, (t - it.delay) / 0.76));
          it.beam.visible = t >= it.delay;
          it.beam.position.y = 0.8 + lt * 2.8;
          it.beam.scale.set(0.75 + lt * 0.6, 0.4 + Math.sin(lt * Math.PI) * 0.9, 0.75 + lt * 0.6);
          it.beam.material.opacity = (1 - lt) * 0.62;
        }
        for (const it of motes) {
          const r = 0.6 + e * 2.9 * scaleMult;
          it.m.position.set(Math.cos(it.a + t * 2.8) * r, 0.35 + e * 3.6, Math.sin(it.a + t * 2.8) * r);
          it.m.rotation.y = t * 4.5 + it.a;
          it.m.material.opacity = (1 - t) * 0.95;
        }
      });
    } else if (vfxType === 'frost_nova') {
      grp.position.set(dst.x, 0, dst.z);
      const outerRing = addRing(grp, 0.42, 0.74, '#7ee8ff', 0.09);
      const innerHex = noShadow(new THREE.Mesh(
        new THREE.TorusGeometry(0.75 * scaleMult, 0.048, 4, 6),
        new THREE.MeshBasicMaterial({ color: '#e6fbff', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
      ));
      innerHex.rotation.x = Math.PI / 2;
      innerHex.position.y = 0.14;
      grp.add(innerHex);

      const core = noShadow(new THREE.Mesh(
        new THREE.OctahedronGeometry(0.42 * scaleMult, 0),
        new THREE.MeshBasicMaterial({ color: '#d8f8ff', transparent: true, opacity: 0.94, blending: THREE.AdditiveBlending, depthWrite: false })
      ));
      core.scale.set(0.85, 1.45, 0.85);
      core.position.y = 0.95;
      grp.add(core);

      const spikeGeo = new THREE.ConeGeometry(0.14 * scaleMult, 0.86 * scaleMult, 4);
      const spikes = [];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const m = new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? '#66dcff' : '#eefaff',
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const sp = noShadow(new THREE.Mesh(spikeGeo, m));
        sp.rotation.order = 'YXZ';
        sp.rotation.y = -a;
        sp.rotation.z = -1.05;
        grp.add(sp);
        spikes.push({ sp, a });
      }

      const shardGeo = new THREE.OctahedronGeometry(0.085, 0);
      const shards = [];
      for (let i = 0; i < 8; i++) {
        const sh = noShadow(new THREE.Mesh(
          shardGeo,
          new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#a8f0ff' : '#ffffff', transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })
        ));
        grp.add(sh);
        shards.push({ sh, a: (i / 8) * Math.PI * 2 });
      }

      registerVfx(grp, 0.62, (t) => {
        const e = 1 - Math.pow(1 - t, 3);
        outerRing.scale.setScalar(0.55 + e * 3.1 * scaleMult);
        outerRing.material.opacity = (1 - t) * 0.92;
        innerHex.scale.setScalar(0.55 + e * 2.55 * scaleMult);
        innerHex.rotation.z = t * 1.6;
        innerHex.material.opacity = (1 - t) * 0.95;
        core.scale.set(0.65 + e * 0.85, 1.15 + e * 0.9, 0.65 + e * 0.85);
        core.rotation.y = t * 3.6;
        core.material.opacity = (1 - t) * 0.92;
        for (const it of spikes) {
          const r = 0.25 + e * 1.68 * scaleMult;
          it.sp.position.set(Math.cos(it.a) * r, 0.35 + Math.sin(t * Math.PI) * 0.35, Math.sin(it.a) * r);
          it.sp.scale.setScalar(0.6 + e * 0.72);
          it.sp.material.opacity = (1 - t) * 0.94;
        }
        for (const it of shards) {
          const r = 0.35 + e * 2.1 * scaleMult;
          it.sh.position.set(Math.cos(it.a + t * 2.1) * r, 0.55 + e * 1.8, Math.sin(it.a + t * 2.1) * r);
          it.sh.rotation.set(t * 4, it.a, t * 3);
          it.sh.material.opacity = (1 - t) * 0.92;
        }
      });
    } else if (vfxType === 'lotus_seal') {
      // Golden-amber Buddhist lotus sigil ring + descending seal pillars around target (#f2c652 / #ff9b42)
      grp.position.set(dst.x, 0, dst.z);
      const outerSigil = addRing(grp, 0.72 * scaleMult, 1.05 * scaleMult, '#f2c652', 0.08);
      const innerSigil = addRing(grp, 0.36 * scaleMult, 0.56 * scaleMult, '#ff9b42', 0.12);
      const bindBand = noShadow(new THREE.Mesh(
        new THREE.TorusGeometry(0.76 * scaleMult, 0.048, 5, 20),
        new THREE.MeshBasicMaterial({ color: '#f2c652', transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })
      ));
      bindBand.rotation.x = Math.PI / 2;
      bindBand.position.y = 1.05;
      grp.add(bindBand);

      const petalGeo = new THREE.ConeGeometry(0.18 * scaleMult, 0.48 * scaleMult, 4);
      const sigilPetals = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const p = noShadow(new THREE.Mesh(
          petalGeo,
          new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#f2c652' : '#ff9b42', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
        ));
        p.rotation.order = 'YXZ';
        p.rotation.y = -a;
        p.rotation.z = -Math.PI / 2;
        p.scale.set(0.45, 1, 0.9);
        p.position.set(Math.cos(a) * 0.78 * scaleMult, 0.1, Math.sin(a) * 0.78 * scaleMult);
        grp.add(p);
        sigilPetals.push({ p, a });
      }

      const pillarGeo = new THREE.CylinderGeometry(0.11 * scaleMult, 0.15 * scaleMult, 2.8, 6, 1, true);
      const pillars = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        const pl = noShadow(new THREE.Mesh(
          pillarGeo,
          new THREE.MeshBasicMaterial({
            color: i % 2 === 0 ? '#ff9b42' : '#f2c652',
            transparent: true,
            opacity: 0.78,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        ));
        grp.add(pl);
        pillars.push({ pl, a });
      }

      registerVfx(grp, 0.74, (t) => {
        const drop = Math.min(1, t / 0.42);
        const dropEase = 1 - Math.pow(1 - drop, 3);
        const fade = t > 0.65 ? (1 - t) / 0.35 : 1;

        outerSigil.scale.setScalar(0.65 + dropEase * 0.65);
        outerSigil.rotation.z = t * 1.4;
        outerSigil.material.opacity = fade * 0.92;
        innerSigil.scale.setScalar(0.55 + dropEase * 0.75);
        innerSigil.rotation.z = -t * 2.0;
        innerSigil.material.opacity = fade * 0.86;

        bindBand.scale.setScalar(1.38 - dropEase * 0.48);
        bindBand.position.y = 1.95 - dropEase * 0.9;
        bindBand.rotation.z = t * 3.2;
        bindBand.material.opacity = fade * 0.94;

        for (const it of sigilPetals) {
          const r = (0.55 + dropEase * 0.42) * scaleMult;
          it.p.position.set(Math.cos(it.a + t * 0.9) * r, 0.1, Math.sin(it.a + t * 0.9) * r);
          it.p.rotation.y = -(it.a + t * 0.9);
          it.p.material.opacity = fade * 0.88;
        }
        for (const it of pillars) {
          const r = (1.18 - dropEase * 0.28) * scaleMult;
          it.pl.position.set(Math.cos(it.a) * r, 3.3 - dropEase * 2.1, Math.sin(it.a) * r);
          it.pl.scale.set(1, 0.65 + dropEase * 0.45, 1);
          it.pl.material.opacity = fade * 0.76;
        }
      });
    } else if (vfxType === 'lotus_palm') {
      // Expanding golden Buddha palm shockwave ring + ascending lotus petals (#ffd866)
      grp.position.set(dst.x, 0, dst.z);
      const waveOuter = addRing(grp, 0.38, 0.74, '#ffd866', 0.1);
      const waveInner = addRing(grp, 0.18, 0.4, '#fff4bd', 0.22);
      const palmCore = noShadow(new THREE.Mesh(
        new THREE.OctahedronGeometry(0.46 * scaleMult, 0),
        new THREE.MeshBasicMaterial({ color: '#ffd866', transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })
      ));
      palmCore.position.y = 1.05;
      grp.add(palmCore);

      const palmArc = addSlashArc(grp, 1.32 * scaleMult, 0.11, '#ffd866', Math.PI * 1.3);
      palmArc.position.y = 1.02;
      palmArc.rotation.x = Math.PI * 0.46;

      const petalGeo = new THREE.ConeGeometry(0.17 * scaleMult, 0.44 * scaleMult, 4);
      const petals = [];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const m = new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? '#ffd866' : '#fff0aa',
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const pt = noShadow(new THREE.Mesh(petalGeo, m));
        pt.scale.set(0.95, 1.0, 0.35);
        grp.add(pt);
        petals.push({ pt, a, rise: 1.5 + (i % 3) * 0.45 });
      }

      registerVfx(grp, 0.64, (t) => {
        const e = 1 - Math.pow(1 - t, 3);
        const sx = THREE.MathUtils.lerp(src.x - dst.x, 0, Math.min(1, t * 2.5));
        const sz = THREE.MathUtils.lerp(src.z - dst.z, 0, Math.min(1, t * 2.5));
        palmCore.position.set(sx, 1.05 + e * 0.28, sz);
        palmCore.scale.setScalar(0.65 + e * 1.35);
        palmCore.rotation.y = t * 4.2;
        palmCore.material.opacity = (1 - t) * 0.92;

        waveOuter.scale.setScalar(0.55 + e * 2.75 * scaleMult);
        waveOuter.material.opacity = (1 - t) * 0.94;
        waveInner.scale.setScalar(0.42 + e * 2.0 * scaleMult);
        waveInner.material.opacity = (1 - t) * 0.85;

        palmArc.rotation.z = t * 3.8;
        palmArc.scale.setScalar(0.65 + e * 0.95);
        palmArc.material.opacity = (1 - t) * 0.88;

        for (const it of petals) {
          const r = (0.42 + e * 1.55) * scaleMult;
          it.pt.position.set(Math.cos(it.a + t * 2.4) * r, 0.25 + e * it.rise, Math.sin(it.a + t * 2.4) * r);
          it.pt.rotation.set(0.35 + t * 1.4, it.a + t * 2.4, Math.sin(t * 4 + it.a) * 0.35);
          it.pt.material.opacity = (1 - t) * 0.92;
        }
      });
    } else if (vfxType === 'golden_lotus') {
      // Protective translucent golden dome / 3-foot Qi wall (三尺氣牆) barrier ring (#ffdf7e)
      grp.position.set(dst.x, 0, dst.z);
      const dome = noShadow(new THREE.Mesh(
        new THREE.SphereGeometry(1.18 * scaleMult, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.64),
        new THREE.MeshBasicMaterial({
          color: '#ffdf7e',
          transparent: true,
          opacity: 0.28,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      ));
      dome.position.y = 0.08;

      const lattice = noShadow(new THREE.Mesh(
        new THREE.IcosahedronGeometry(1.22 * scaleMult, 1),
        new THREE.MeshBasicMaterial({
          color: '#ffdf7e',
          wireframe: true,
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      ));
      lattice.position.y = 1.02;

      const wallRingA = noShadow(new THREE.Mesh(
        new THREE.TorusGeometry(1.06 * scaleMult, 0.044, 6, 24),
        new THREE.MeshBasicMaterial({ color: '#ffdf7e', transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })
      ));
      wallRingA.rotation.x = Math.PI / 2;
      wallRingA.position.y = 0.75;

      const wallRingB = noShadow(new THREE.Mesh(
        new THREE.TorusGeometry(0.92 * scaleMult, 0.032, 6, 20),
        new THREE.MeshBasicMaterial({ color: '#fff3c4', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
      ));
      wallRingB.rotation.x = Math.PI / 2;
      wallRingB.position.y = 1.32;

      const baseRing = addRing(grp, 0.86 * scaleMult, 1.16 * scaleMult, '#ffdf7e', 0.08);
      grp.add(dome, lattice, wallRingA, wallRingB);

      registerVfx(grp, 0.76, (t) => {
        const e = 1 - Math.pow(1 - t, 3);
        const fade = t > 0.6 ? (1 - t) / 0.4 : 1;
        dome.scale.setScalar(0.58 + e * 0.56);
        dome.material.opacity = fade * 0.32;
        lattice.scale.setScalar(0.56 + e * 0.58);
        lattice.rotation.y = t * 1.4;
        lattice.material.opacity = fade * 0.8;
        wallRingA.scale.setScalar(0.68 + e * 0.48);
        wallRingA.position.y = 0.35 + e * 0.95;
        wallRingA.rotation.z = t * 2.2;
        wallRingA.material.opacity = fade * 0.92;
        wallRingB.scale.setScalar(0.75 + e * 0.42);
        wallRingB.position.y = 1.65 - e * 0.75;
        wallRingB.rotation.z = -t * 2.4;
        wallRingB.material.opacity = fade * 0.84;
        baseRing.scale.setScalar(0.75 + e * 0.55);
        baseRing.material.opacity = (1 - t) * 0.88;
      });
    } else if (vfxType === 'lotus_revive') {
      // Dramatic ascending golden pillar of light + blooming 6-petal low-poly lotus at ground (#ffe58a / #fff6cf)
      grp.position.set(dst.x, 0, dst.z);
      const outerPillar = noShadow(new THREE.Mesh(
        new THREE.CylinderGeometry(0.82 * scaleMult, 1.24 * scaleMult, 7.2, 12, 1, true),
        new THREE.MeshBasicMaterial({
          color: '#ffe58a',
          transparent: true,
          opacity: 0.46,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      ));
      outerPillar.position.y = 3.6;

      const innerPillar = noShadow(new THREE.Mesh(
        new THREE.CylinderGeometry(0.38 * scaleMult, 0.62 * scaleMult, 7.6, 10, 1, true),
        new THREE.MeshBasicMaterial({
          color: '#fff6cf',
          transparent: true,
          opacity: 0.64,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      ));
      innerPillar.position.y = 3.8;
      grp.add(outerPillar, innerPillar);

      const groundRing = addRing(grp, 0.52 * scaleMult, 0.95 * scaleMult, '#ffe58a', 0.08);
      const haloRing = noShadow(new THREE.Mesh(
        new THREE.TorusGeometry(0.95 * scaleMult, 0.042, 6, 24),
        new THREE.MeshBasicMaterial({ color: '#fff6cf', transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })
      ));
      haloRing.rotation.x = Math.PI / 2;
      grp.add(haloRing);

      // Blooming 6-petal low-poly lotus ring at ground level
      const lotusGroup = new THREE.Group();
      lotusGroup.position.y = 0.1;
      const lotusPetalGeo = new THREE.ConeGeometry(0.36 * scaleMult, 1.05 * scaleMult, 4);
      lotusPetalGeo.translate(0, 0.52 * scaleMult, 0);
      const lotusPetals = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const pivot = new THREE.Group();
        pivot.rotation.y = a;
        pivot.position.set(Math.cos(a) * 0.45 * scaleMult, 0, Math.sin(a) * 0.45 * scaleMult);
        const mesh = noShadow(new THREE.Mesh(
          lotusPetalGeo,
          new THREE.MeshBasicMaterial({
            color: i % 2 === 0 ? '#ffe58a' : '#fff6cf',
            transparent: true,
            opacity: 0.92,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        ));
        mesh.scale.set(0.9, 1.0, 0.34);
        pivot.add(mesh);
        lotusGroup.add(pivot);
        lotusPetals.push({ pivot, mesh });
      }
      grp.add(lotusGroup);

      // Ascending golden light motes
      const moteGeo = new THREE.OctahedronGeometry(0.085, 0);
      const motes = [];
      for (let i = 0; i < 8; i++) {
        const m = noShadow(new THREE.Mesh(
          moteGeo,
          new THREE.MeshBasicMaterial({
            color: i % 2 === 0 ? '#fff6cf' : '#ffe58a',
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        ));
        grp.add(m);
        motes.push({ m, a: (i / 8) * Math.PI * 2, h: 2.2 + (i % 3) * 0.9 });
      }

      registerVfx(grp, 0.92, (t) => {
        const e = 1 - Math.pow(1 - t, 3);
        const fade = t > 0.62 ? (1 - t) / 0.38 : 1;

        outerPillar.scale.set(0.55 + e * 0.85, 0.35 + e * 0.78, 0.55 + e * 0.85);
        outerPillar.material.opacity = fade * 0.48;
        innerPillar.scale.set(0.45 + e * 0.72, 0.4 + e * 0.8, 0.45 + e * 0.72);
        innerPillar.material.opacity = fade * 0.68;

        groundRing.scale.setScalar(0.5 + e * 2.25 * scaleMult);
        groundRing.material.opacity = (1 - t) * 0.92;

        haloRing.position.y = 0.2 + e * 2.85;
        haloRing.scale.setScalar(0.6 + e * 0.95);
        haloRing.rotation.z = t * 2.6;
        haloRing.material.opacity = fade * 0.92;

        lotusGroup.rotation.y = t * 0.85;
        for (const lp of lotusPetals) {
          lp.pivot.rotation.z = -(0.22 + e * 0.92);
          lp.mesh.scale.set(0.75 + e * 0.35, 0.6 + e * 0.65, 0.34);
          lp.mesh.material.opacity = fade * 0.92;
        }
        for (const it of motes) {
          const r = (0.45 + e * 0.9) * scaleMult;
          it.m.position.set(Math.cos(it.a + t * 2.8) * r, 0.25 + e * it.h, Math.sin(it.a + t * 2.8) * r);
          it.m.rotation.y = t * 5.0 + it.a;
          it.m.material.opacity = fade * 0.95;
        }
      });
    } else if (vfxType === 'silver_slash' || vfxType === 'silver_storm') {
      // Crisp silver-azure crescent sword slashes & swirling blade arcs (#8ee4ff / #e8f8ff)
      const isStorm = vfxType === 'silver_storm';
      grp.position.set(dst.x, 1.05, dst.z);
      const count = isStorm ? 4 : 2;
      const arcs = [];
      for (let i = 0; i < count; i++) {
        const col = i % 2 === 0 ? '#e8f8ff' : '#8ee4ff';
        const radius = (isStorm ? 1.15 + i * 0.24 : 1.08 + i * 0.16) * scaleMult;
        const arc = addSlashArc(grp, radius, isStorm ? 0.088 : 0.078, col, Math.PI * (isStorm ? 1.15 : 0.92));
        arc.rotation.set(0.28 + i * 0.44, i * 0.85, -0.75 + i * 1.1);
        arcs.push({ arc, delay: i * 0.09, dir: i % 2 === 0 ? 1 : -1 });
      }

      const glint = noShadow(new THREE.Mesh(
        new THREE.OctahedronGeometry((isStorm ? 0.44 : 0.32) * scaleMult, 0),
        new THREE.MeshBasicMaterial({ color: '#e8f8ff', transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, depthWrite: false })
      ));
      grp.add(glint);

      const groundRing = addRing(grp, 0.3, 0.62, '#8ee4ff', -0.94);

      const bladeShards = [];
      if (isStorm) {
        const shardGeo = new THREE.ConeGeometry(0.055 * scaleMult, 0.64 * scaleMult, 4);
        shardGeo.rotateX(Math.PI / 2);
        for (let i = 0; i < 8; i++) {
          const sh = noShadow(new THREE.Mesh(
            shardGeo,
            new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#e8f8ff' : '#8ee4ff', transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })
          ));
          grp.add(sh);
          bladeShards.push({ sh, a: (i / 8) * Math.PI * 2, yOff: ((i % 3) - 1) * 0.38 });
        }
      }

      registerVfx(grp, isStorm ? 0.68 : 0.48, (t) => {
        const e = 1 - Math.pow(1 - t, 3);
        for (const a of arcs) {
          const lt = Math.max(0, Math.min(1, (t - a.delay) / 0.66));
          a.arc.visible = t >= a.delay;
          a.arc.rotation.z += 0.2 * a.dir;
          a.arc.scale.setScalar(0.7 + lt * (isStorm ? 0.95 : 0.68));
          a.arc.material.opacity = (1 - lt) * 0.96;
        }
        glint.scale.setScalar(0.35 + Math.sin(t * Math.PI) * (isStorm ? 1.85 : 1.5));
        glint.rotation.y = t * 6.0;
        glint.material.opacity = 1 - t;
        groundRing.scale.setScalar(0.65 + e * (isStorm ? 2.85 : 2.05) * scaleMult);
        groundRing.material.opacity = (1 - t) * 0.86;
        for (const it of bladeShards) {
          const ang = it.a + t * 5.2;
          const r = (0.45 + e * 1.95) * scaleMult;
          it.sh.position.set(Math.cos(ang) * r, it.yOff + e * 0.4, Math.sin(ang) * r);
          it.sh.lookAt(Math.cos(ang + 0.4) * (r + 1), it.yOff + e * 0.4, Math.sin(ang + 0.4) * (r + 1));
          it.sh.material.opacity = (1 - t) * 0.92;
        }
      });
    } else if (vfxType === 'twin_fists') {
      // Dual counter-rotating Yin-Yang gold & indigo shockwave spirals (#f5d376 & #5488f5)
      grp.position.set(dst.x, 0, dst.z);
      const goldRing = addRing(grp, 0.36, 0.66, '#f5d376', 0.1);
      const indigoRing = addRing(grp, 0.2, 0.46, '#5488f5', 0.18);

      const goldArc = addSlashArc(grp, 1.15 * scaleMult, 0.095, '#f5d376', Math.PI * 1.35);
      goldArc.position.y = 1.05;
      goldArc.rotation.x = Math.PI * 0.44;
      const indigoArc = addSlashArc(grp, 1.35 * scaleMult, 0.095, '#5488f5', Math.PI * 1.35);
      indigoArc.position.y = 1.05;
      indigoArc.rotation.x = -Math.PI * 0.44;

      const orbGeo = new THREE.OctahedronGeometry(0.11 * scaleMult, 0);
      const spiralOrbs = [];
      for (let i = 0; i < 10; i++) {
        const isGold = i % 2 === 0;
        const orb = noShadow(new THREE.Mesh(
          orbGeo,
          new THREE.MeshBasicMaterial({
            color: isGold ? '#f5d376' : '#5488f5',
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        ));
        grp.add(orb);
        spiralOrbs.push({ orb, a: (i / 10) * Math.PI * 2, dir: isGold ? 1 : -1 });
      }

      registerVfx(grp, 0.64, (t) => {
        const e = 1 - Math.pow(1 - t, 3);
        goldRing.scale.setScalar(0.55 + e * 2.55 * scaleMult);
        goldRing.material.opacity = (1 - t) * 0.92;
        indigoRing.scale.setScalar(0.45 + e * 2.9 * scaleMult);
        indigoRing.material.opacity = (1 - t) * 0.9;

        goldArc.rotation.z = t * 5.6;
        goldArc.scale.setScalar(0.65 + e * 0.95);
        goldArc.material.opacity = (1 - t) * 0.94;
        indigoArc.rotation.z = -t * 5.6;
        indigoArc.scale.setScalar(0.6 + e * 1.05);
        indigoArc.material.opacity = (1 - t) * 0.94;

        for (const it of spiralOrbs) {
          const ang = it.a + it.dir * t * 4.8;
          const r = (0.35 + e * 1.75) * scaleMult;
          it.orb.position.set(Math.cos(ang) * r, 0.38 + e * 1.65 + Math.sin(t * 6 + it.a) * 0.16, Math.sin(ang) * r);
          it.orb.rotation.y = it.dir * t * 6.0;
          it.orb.material.opacity = (1 - t) * 0.95;
        }
      });
    } else {
      // 'qi_aura' and clean fallback burst
      grp.position.set(dst.x, 0, dst.z);
      const col = options.color || '#7ae6ff';
      const pillar = noShadow(new THREE.Mesh(
        new THREE.CylinderGeometry(0.58, 0.82, 3.6, 12, 1, true),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.48, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false })
      ));
      pillar.position.y = 1.8;
      const ring = addRing(grp, 0.45, 0.72, col, 0.08);
      grp.add(pillar);
      registerVfx(grp, 0.6, (t) => {
        pillar.scale.set(0.8 + t * 0.5, 0.7 + t * 0.65, 0.8 + t * 0.5);
        pillar.material.opacity = (1 - t) * 0.55;
        ring.scale.setScalar(0.65 + t * 2.2);
        ring.material.opacity = 1 - t;
      });
    }
  }

  // Camera control, subtle orbit drag, shake
  const camTargetPos = DEFAULT_CAM_POS.clone();
  const camTargetLook = DEFAULT_CAM_LOOK.clone();
  let camLerpSpeed = 4.2;
  let cinematicActive = false;

  let orbitYaw = 0;
  let orbitPitch = 0;
  let orbitZoom = 1;

  let shakeIntensity = 0;
  let shakeDuration = 0;
  let shakeTime = 0;

  function computeResponsiveDefaultPos(out = new THREE.Vector3()) {
    const aspect = width / Math.max(1, height);
    const zoomFactor = aspect < 1.15 ? THREE.MathUtils.clamp(1.22 / Math.max(0.52, aspect), 1.0, 1.85) : 1.0;
    return out.set(
      DEFAULT_CAM_POS.x,
      DEFAULT_CAM_POS.y * (0.94 + zoomFactor * 0.06),
      DEFAULT_CAM_POS.z * zoomFactor
    );
  }

  function setCameraTarget(posVec3, lookAtVec3, lerpSpeed = 4.5) {
    cinematicActive = true;
    camLerpSpeed = Math.max(0.5, lerpSpeed);
    if (posVec3) camTargetPos.set(posVec3.x, posVec3.y, posVec3.z);
    if (lookAtVec3) camTargetLook.set(lookAtVec3.x, lookAtVec3.y, lookAtVec3.z);
  }

  function resetCamera() {
    cinematicActive = false;
    camLerpSpeed = 4.2;
    computeResponsiveDefaultPos(camTargetPos);
    camTargetLook.copy(DEFAULT_CAM_LOOK);
  }

  function shake(intensity = 0.2, duration = 0.2) {
    shakeIntensity = Math.max(shakeIntensity, intensity);
    shakeDuration = Math.max(0.05, duration);
    shakeTime = shakeDuration;
  }

  // Raycasting & pointer controls (drag vs click threshold = 6px)
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const currentLook = DEFAULT_CAM_LOOK.clone();

  let pointerDown = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let lastPointerX = 0;
  let lastPointerY = 0;
  let dragDistance = 0;

  function pickSlotAtClient(clientX, clientY) {
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(hitMeshes, false);
    if (hits.length > 0) {
      const { side, row, col } = hits[0].object.userData;
      return { side, row, col };
    }
    return null;
  }

  function handlePointerDown(ev) {
    pointerDown = true;
    dragStartX = ev.clientX;
    dragStartY = ev.clientY;
    lastPointerX = ev.clientX;
    lastPointerY = ev.clientY;
    dragDistance = 0;
  }

  function handlePointerMove(ev) {
    if (pointerDown) {
      const dx = ev.clientX - lastPointerX;
      const dy = ev.clientY - lastPointerY;
      lastPointerX = ev.clientX;
      lastPointerY = ev.clientY;
      dragDistance = Math.max(dragDistance, Math.hypot(ev.clientX - dragStartX, ev.clientY - dragStartY));
      if (dragDistance >= 6 && !cinematicActive) {
        orbitYaw = THREE.MathUtils.clamp(orbitYaw - dx * 0.0045, -0.55, 0.55);
        orbitPitch = THREE.MathUtils.clamp(orbitPitch + dy * 0.0035, -0.18, 0.32);
      }
      return;
    }
    const slot = pickSlotAtClient(ev.clientX, ev.clientY);
    const changed = (slot?.side !== hoveredSlot?.side) || (slot?.row !== hoveredSlot?.row) || (slot?.col !== hoveredSlot?.col);
    if (changed) {
      hoveredSlot = slot;
      if (onSlotHover) onSlotHover(slot);
    }
  }

  function handlePointerUp(ev) {
    if (!pointerDown) return;
    pointerDown = false;
    if (dragDistance < 6) {
      const slot = pickSlotAtClient(ev.clientX, ev.clientY);
      if (slot && onSlotClick) {
        onSlotClick(slot.side, slot.row, slot.col);
      }
    }
  }

  function handlePointerLeave() {
    pointerDown = false;
    if (hoveredSlot) {
      hoveredSlot = null;
      if (onSlotHover) onSlotHover(null);
    }
  }

  function handleWheel(ev) {
    if (cinematicActive) return;
    orbitZoom = THREE.MathUtils.clamp(orbitZoom + Math.sign(ev.deltaY) * 0.06, 0.78, 1.32);
  }

  function resize() {
    if (!canvas) return;
    const rect = canvas.parentElement?.getBoundingClientRect() || canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width || canvas.clientWidth || 1280));
    const h = Math.max(1, Math.round(rect.height || canvas.clientHeight || 720));
    width = w;
    height = h;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (renderer) {
      renderer.setPixelRatio(Math.min(typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1, 2));
      renderer.setSize(w, h, false);
    }
    if (!cinematicActive) {
      computeResponsiveDefaultPos(camTargetPos);
    }
  }

  function worldToScreen(vec3) {
    if (!vec3) return { x: 0, y: 0, visible: false };
    const projected = new THREE.Vector3(vec3.x, vec3.y, vec3.z).project(camera);
    const visible = projected.z >= -1 && projected.z <= 1;
    const cw = canvas?.clientWidth || width;
    const ch = canvas?.clientHeight || height;
    return {
      x: (projected.x * 0.5 + 0.5) * cw,
      y: (-projected.y * 0.5 + 0.5) * ch,
      visible,
    };
  }

  // Loop & lifecycle
  let paused = false;
  let rafId = null;
  let lastTimestamp = 0;
  let elapsedTime = 0;
  let disposed = false;

  const desiredCamPos = new THREE.Vector3();
  const shakeOffset = new THREE.Vector3();

  function stepFrame(dt) {
    if (!paused) {
      elapsedTime += dt;
      for (const fn of arenaAnims) fn(elapsedTime);
      if (formationEntries.player?.updateFn) formationEntries.player.updateFn(elapsedTime);
      if (formationEntries.enemy?.updateFn) formationEntries.enemy.updateFn(elapsedTime);
      if (particleSys) particleSys.update(dt, elapsedTime);
      for (const entry of unitEntries.values()) {
        entry.model.update(dt, elapsedTime);
      }

      // Advance transient VFX & dispose expired ones
      for (let i = activeVfx.length - 1; i >= 0; i--) {
        const vfx = activeVfx[i];
        vfx.elapsed += dt;
        const progress = Math.min(1, vfx.elapsed / vfx.duration);
        vfx.updateFn(progress, vfx.elapsed);
        if (vfx.elapsed >= vfx.duration) {
          vfxGroup.remove(vfx.group);
          disposeObjectTree(vfx.group);
          activeVfx.splice(i, 1);
        }
      }

      if (onFrame) onFrame(dt, elapsedTime);
    }

    updateTileHighlights(elapsedTime);

    // Camera lerp with optional user orbit offset & decaying shake
    if (cinematicActive) {
      orbitYaw = THREE.MathUtils.lerp(orbitYaw, 0, Math.min(1, dt * 4));
      orbitPitch = THREE.MathUtils.lerp(orbitPitch, 0, Math.min(1, dt * 4));
      orbitZoom = THREE.MathUtils.lerp(orbitZoom, 1, Math.min(1, dt * 4));
      desiredCamPos.copy(camTargetPos);
    } else {
      const offset = camTargetPos.clone().sub(camTargetLook).multiplyScalar(orbitZoom);
      const radiusXZ = Math.hypot(offset.x, offset.z);
      const baseAng = Math.atan2(offset.x, offset.z) + orbitYaw;
      desiredCamPos.set(
        camTargetLook.x + Math.sin(baseAng) * radiusXZ,
        Math.max(3.0, camTargetLook.y + offset.y + orbitPitch * 6.5),
        camTargetLook.z + Math.cos(baseAng) * radiusXZ
      );
    }

    const camDamp = Math.min(1, dt * camLerpSpeed);
    camera.position.lerp(desiredCamPos, camDamp);
    currentLook.lerp(camTargetLook, camDamp);

    if (shakeTime > 0) {
      shakeTime = Math.max(0, shakeTime - dt);
      const decay = shakeTime / shakeDuration;
      const amp = shakeIntensity * decay;
      shakeOffset.set(
        Math.sin(elapsedTime * 71.3) * amp,
        Math.cos(elapsedTime * 89.7) * amp * 0.7,
        Math.sin(elapsedTime * 57.1) * amp * 0.4
      );
      camera.lookAt(currentLook.x + shakeOffset.x, currentLook.y + shakeOffset.y, currentLook.z + shakeOffset.z);
      if (shakeTime === 0) shakeIntensity = 0;
    } else {
      camera.lookAt(currentLook);
    }

    // Update animated 3D matchup arcs (gliding energy beads + pulse)
    for (let i = 0; i < matchupArcEntries.length; i++) {
      const entry = matchupArcEntries[i];
      const u = (elapsedTime * entry.speed + entry.phase) % 1;
      const pt = entry.curve.getPoint(u);
      entry.bead.position.copy(pt);
      const nextPt = entry.curve.getPoint(Math.min(1, u + 0.04));
      entry.bead.lookAt(nextPt);
      const pulse = 0.78 + Math.sin(elapsedTime * 6 + i) * 0.22;
      entry.tubeMat.opacity = entry.baseOpacity * pulse;
    }

    if (renderer) renderer.render(scene, camera);
  }

  function loop(ts) {
    if (disposed) return;
    const rawDt = lastTimestamp ? (ts - lastTimestamp) / 1000 : 1 / 60;
    lastTimestamp = ts;
    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    stepFrame(dt);
    rafId = requestAnimationFrame(loop);
  }

  function startLoop() {
    if (disposed || rafId !== null || typeof requestAnimationFrame === 'undefined') return;
    lastTimestamp = 0;
    rafId = requestAnimationFrame(loop);
  }

  function stopLoop() {
    if (rafId !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function setPaused(flag) {
    paused = Boolean(flag);
  }

  function setSelectedSlot(side, row, col) {
    if (side === null || side === undefined) {
      selectedSlot = null;
    } else {
      selectedSlot = { side, row, col };
    }
  }

  function setHighlightedSlots(slots = []) {
    highlightedSlotKeys.clear();
    for (const s of slots) {
      if (s) highlightedSlotKeys.add(slotKey(s.side, s.row, s.col));
    }
  }

  function clearSlotHighlights() {
    highlightedSlotKeys.clear();
  }

  // ── 3D Tactical Matchup Arcs (Prep Phase Counter / Threat / Bond Indicators) ──
  const matchupArcGroup = new THREE.Group();
  matchupArcGroup.name = 'matchupArcGroup';
  scene.add(matchupArcGroup);
  const matchupArcEntries = [];
  const ARC_COLORS = {
    counter: '#4ef2a1',
    threat: '#ff4d6d',
    column_warn: '#ff7038',
    bond: '#ffd86b',
  };

  function setMatchupArcs(arcs = []) {
    while (matchupArcGroup.children.length > 0) {
      const child = matchupArcGroup.children[0];
      matchupArcGroup.remove(child);
      disposeObjectTree(child);
    }
    matchupArcEntries.length = 0;

    if (!Array.isArray(arcs) || arcs.length === 0) return;

    arcs.forEach((arc, idx) => {
      const fromPos = getSlotWorldPosition(arc.fromSide, arc.fromRow, arc.fromCol);
      const toPos = getSlotWorldPosition(arc.toSide, arc.toRow, arc.toCol);
      fromPos.y = 1.05;
      toPos.y = 1.05;

      const dist = fromPos.distanceTo(toPos);
      const mid = fromPos.clone().add(toPos).multiplyScalar(0.5);
      const lift = arc.kind === 'bond'
        ? Math.max(1.35, dist * 0.34)
        : Math.max(1.85, dist * 0.28) + (idx % 3) * 0.22;
      mid.y += lift;

      const curve = new THREE.QuadraticBezierCurve3(fromPos, mid, toPos);
      const colorHex = ARC_COLORS[arc.kind] || '#ffd86b';
      const radius = arc.emphasize ? 0.055 : 0.036;
      const baseOpacity = arc.emphasize ? 0.88 : (arc.kind === 'column_warn' ? 0.85 : 0.62);

      const holder = new THREE.Group();
      const tubeGeo = new THREE.TubeGeometry(curve, 18, radius, 5, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: baseOpacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const tubeMesh = noShadow(new THREE.Mesh(tubeGeo, tubeMat));
      holder.add(tubeMesh);

      // Animated directional arrowhead / glowing qi bead sliding along the curve
      const beadGeo = new THREE.ConeGeometry(arc.emphasize ? 0.14 : 0.105, arc.emphasize ? 0.34 : 0.26, 6);
      beadGeo.rotateX(Math.PI / 2);
      const beadMat = new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const bead = noShadow(new THREE.Mesh(beadGeo, beadMat));
      const halo = noShadow(new THREE.Mesh(
        new THREE.OctahedronGeometry(arc.emphasize ? 0.15 : 0.11, 0),
        new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      ));
      bead.add(halo);
      holder.add(bead);

      matchupArcGroup.add(holder);
      matchupArcEntries.push({
        curve,
        bead,
        tubeMat,
        baseOpacity,
        speed: arc.kind === 'column_warn' ? 0.95 : arc.kind === 'bond' ? 0.45 : 0.68,
        phase: (idx * 0.27) % 1,
      });
    });
  }

  if (canvas) {
    canvas.addEventListener('pointerdown', handlePointerDown);
    canvas.addEventListener('pointermove', handlePointerMove);
    canvas.addEventListener('pointerup', handlePointerUp);
    canvas.addEventListener('pointerleave', handlePointerLeave);
    canvas.addEventListener('wheel', handleWheel, { passive: true });
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', resize);
  }

  // Initialize default arena & responsive framing
  computeResponsiveDefaultPos(camTargetPos);
  camera.position.copy(camTargetPos);
  camera.lookAt(DEFAULT_CAM_LOOK);
  setArena('xiangyang');

  function dispose() {
    if (disposed) return;
    disposed = true;
    stopLoop();

    if (canvas) {
      canvas.removeEventListener('pointerdown', handlePointerDown);
      canvas.removeEventListener('pointermove', handlePointerMove);
      canvas.removeEventListener('pointerup', handlePointerUp);
      canvas.removeEventListener('pointerleave', handlePointerLeave);
      canvas.removeEventListener('wheel', handleWheel);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', resize);
    }

    for (const entry of unitEntries.values()) {
      unitsGroup.remove(entry.model.root);
      entry.model.dispose();
    }
    unitEntries.clear();

    for (const vfx of activeVfx) {
      vfxGroup.remove(vfx.group);
      disposeObjectTree(vfx.group);
    }
    activeVfx.length = 0;

    setMatchupArcs([]);
    if (arenaGroup) disposeObjectTree(arenaGroup);
    if (particleSys) {
      particleSys.points.geometry.dispose();
      particleSys.points.material.dispose();
    }
    disposeObjectTree(formationGroup);
    formationEntries.player = null;
    formationEntries.enemy = null;
    disposeObjectTree(tileGroup);
    disposeObjectTree(skyDome);
    disposeObjectTree(moon);

    if (renderer) renderer.dispose();
  }

  return {
    scene,
    camera,
    renderer,
    setArena,
    setFormationVisual,
    setMutatorMood,
    setMatchupArcs,
    setVisualStyle,
    getVisualStyle,
    syncSquads,
    getUnitModel,
    getUnitHomePos,
    getAllModels,
    setCameraTarget,
    resetCamera,
    shake,
    spawnVfx,
    spawnSkillVfx: spawnVfx,
    worldToScreen,
    setSelectedSlot,
    setHighlightedSlots,
    clearSlotHighlights,
    resize,
    setPaused,
    startLoop,
    stopLoop,
    stepFrame,
    dispose,
  };
}
