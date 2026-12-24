// Three.js 3D Wuxia Miniature Diorama Stage for Kuang-Zhan (狂戰).
// Pure Three.js core module: 5 dynamic arenas, 12 interactive 3x2 grid tiles,
// subtle orbit drag vs click raycasting, squad syncing, cinematic camera + shake,
// atmospheric particles, and 18 stylized martial-arts VFX bursts.

import * as THREE from 'three';
import { ARENAS, HEROES } from '../data/roster.js';
import { createHeroModel, createGlowDotTexture, createTaijiTexture } from './hero-models.js';

const COL_Z = [-2.3, 0, 2.3];
const ROW_X_PLAYER = [-2.1, -4.2];
const ROW_X_ENEMY = [2.1, 4.2];

const DEFAULT_CAM_POS = new THREE.Vector3(0, 7.6, 10.6);
const DEFAULT_CAM_LOOK = new THREE.Vector3(0, 0.9, 0);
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
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.shadowMap.enabled = false;
    renderer.setPixelRatio(Math.min(typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setSize(width, height, false);
  }

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(ARENAS.xiangyang.fogColor, 0.024);

  const camera = new THREE.PerspectiveCamera(40, width / Math.max(1, height), 0.1, 140);
  camera.position.copy(DEFAULT_CAM_POS);
  camera.lookAt(DEFAULT_CAM_LOOK);

  // Atmospheric lights (zero shadows for SwiftShader speed)
  const hemiLight = new THREE.HemisphereLight('#ffcf9e', '#574536', 0.95);
  const sunLight = new THREE.DirectionalLight('#ffaa5e', 1.55);
  sunLight.position.set(6, 12, 8);
  const rimLight = new THREE.DirectionalLight('#7cc7ff', 0.9);
  rimLight.position.set(-5, 6.5, -9);
  const accentLight = new THREE.PointLight('#f5b855', 1.35, 22);
  accentLight.position.set(0, 3.8, -2.5);
  scene.add(hemiLight, sunLight, rimLight, accentLight);

  // Sky dome sphere
  const skyGeo = new THREE.SphereGeometry(62, 20, 14);
  const skyMat = new THREE.MeshBasicMaterial({
    map: createSkyGradientTexture(ARENAS.xiangyang.skyTop, ARENAS.xiangyang.skyBottom),
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  skyMat.userData.ownedTexture = true;
  const skyDome = noShadow(new THREE.Mesh(skyGeo, skyMat), 'skyDome');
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

  // Arena container & particle system
  let arenaGroup = null;
  let arenaAnims = [];
  let particleSys = null;
  let currentArenaId = null;

  function setArena(arenaId) {
    const arena = ARENAS[arenaId] || ARENAS.xiangyang;
    if (arena.id === currentArenaId && arenaGroup) return;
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

    scene.fog.color.set(arena.fogColor);
    hemiLight.color.set(arena.ambientColor);
    hemiLight.groundColor.set(arena.groundColor);
    sunLight.color.set(arena.sunColor);
    accentLight.color.set(arena.accentColor);
    rimLight.color.set(arena.id === 'heimuya' ? '#ff6384' : arena.id === 'taohua' ? '#ffc2d9' : arena.id === 'huashan' ? '#9be8ff' : '#8fd2ff');
    moonMat.color.set(arena.id === 'heimuya' ? '#ff5c72' : arena.id === 'huashan' ? '#e8f7ff' : '#ffe3ad');

    const built = buildArenaBackdrop(arena);
    arenaGroup = built.group;
    arenaAnims = built.animCallbacks;
    scene.add(arenaGroup);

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

  function syncSquads(playerPlacements = [], enemyPlacements = []) {
    const incoming = [
      ...normalizePlacementList(playerPlacements, 'player'),
      ...normalizePlacementList(enemyPlacements, 'enemy'),
    ];
    const nextKeys = new Set();

    for (const p of incoming) {
      nextKeys.add(p.uid);
      const pos = getSlotWorldPosition(p.side, p.row, p.col);
      const faceYaw = p.side === 'player' ? Math.PI / 2 : -Math.PI / 2;

      const existing = unitEntries.get(p.uid);
      if (existing && existing.heroId === p.heroId) {
        existing.homePos.copy(pos);
        existing.side = p.side;
        existing.row = p.row;
        existing.col = p.col;
        existing.model.root.position.copy(pos);
        existing.model.root.rotation.y = faceYaw;
        existing.model.setDefeated(Boolean(p.defeated || (typeof p.hp === 'number' && p.hp <= 0)));
      } else {
        if (existing) {
          unitsGroup.remove(existing.model.root);
          existing.model.dispose();
        }
        const heroDef = HEROES[p.heroId] || { id: p.heroId, weapon: 'qingfeng_sword' };
        const model = createHeroModel(heroDef, p.side);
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

    if (arenaGroup) disposeObjectTree(arenaGroup);
    if (particleSys) {
      particleSys.points.geometry.dispose();
      particleSys.points.material.dispose();
    }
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
    syncSquads,
    getUnitModel,
    getUnitHomePos,
    getAllModels,
    setCameraTarget,
    resetCamera,
    shake,
    spawnVfx,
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
