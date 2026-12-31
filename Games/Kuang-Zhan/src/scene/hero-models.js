// Stylized low-poly 3D Wuxia hero models for Kuang-Zhan (狂戰).
// Pure Three.js core module (no CDN assets, no shadow maps, DataTexture SDFs
// so models work identically in WebGL browsers, SwiftShader, and Node tests).

import * as THREE from 'three';

const DEFAULT_COLORS = {
  primary: '#2c4c6e',
  accent: '#e4b343',
  trim: '#f2e8cf',
  aura: '#66c7ff',
};

// Cache tiny procedural DataTextures across hero instances (< 128 KB total).
const sharedTextures = {
  contactShadow: null,
  taiji: null,
  glowDot: null,
  faceEyes: null,
};

const standeeTextureCache = new Map();
let sharedTextureLoader = null;

function loadStandeeTexture(heroId) {
  if (!heroId || typeof window === 'undefined' || typeof Image === 'undefined') return null;
  if (standeeTextureCache.has(heroId)) return standeeTextureCache.get(heroId);
  if (!sharedTextureLoader) sharedTextureLoader = new THREE.TextureLoader();
  const tex = sharedTextureLoader.load(`./assets/standees/${heroId}.webp`);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  standeeTextureCache.set(heroId, tex);
  return tex;
}

function createContactShadowTexture() {
  if (sharedTextures.contactShadow) return sharedTextures.contactShadow;
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5) / size * 2 - 1;
      const dy = (y + 0.5) / size * 2 - 1;
      const d = Math.sqrt(dx * dx + dy * dy);
      const alpha = Math.max(0, 1 - d);
      const smooth = alpha * alpha * (3 - 2 * alpha);
      const idx = (y * size + x) * 4;
      data[idx] = 10;
      data[idx + 1] = 8;
      data[idx + 2] = 14;
      data[idx + 3] = Math.round(smooth * 175);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  sharedTextures.contactShadow = tex;
  return tex;
}

function createGlowDotTexture() {
  if (sharedTextures.glowDot) return sharedTextures.glowDot;
  const size = 32;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5) / size * 2 - 1;
      const dy = (y + 0.5) / size * 2 - 1;
      const d = Math.sqrt(dx * dx + dy * dy);
      const a = Math.max(0, 1 - d);
      const glow = Math.pow(a, 1.8);
      const idx = (y * size + x) * 4;
      data[idx] = 255;
      data[idx + 1] = 255;
      data[idx + 2] = 255;
      data[idx + 3] = Math.round(glow * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  sharedTextures.glowDot = tex;
  return tex;
}

function createTaijiTexture() {
  if (sharedTextures.taiji) return sharedTextures.taiji;
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const c = size / 2;
  const rMain = size * 0.48;
  const rHalf = rMain * 0.5;
  const rEye = rMain * 0.145;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - c;
      const dy = y + 0.5 - c;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const idx = (y * size + x) * 4;

      if (dist > rMain) {
        data[idx] = 0;
        data[idx + 1] = 0;
        data[idx + 2] = 0;
        data[idx + 3] = 0;
        continue;
      }

      // Soft anti-aliased edge
      const edgeA = Math.min(1, Math.max(0, (rMain - dist) * 0.9));
      const dTop = Math.sqrt(dx * dx + (dy - rHalf) * (dy - rHalf));
      const dBot = Math.sqrt(dx * dx + (dy + rHalf) * (dy + rHalf));

      let isWhite = dx < 0;
      if (dTop < rHalf) isWhite = true;
      if (dBot < rHalf) isWhite = false;
      if (dTop < rEye) isWhite = false;
      if (dBot < rEye) isWhite = true;

      if (dist > rMain - 4.0) {
        // Warm golden rim
        data[idx] = 240;
        data[idx + 1] = 200;
        data[idx + 2] = 95;
        data[idx + 3] = Math.round(edgeA * 255);
      } else if (isWhite) {
        data[idx] = 248;
        data[idx + 1] = 244;
        data[idx + 2] = 228;
        data[idx + 3] = Math.round(edgeA * 242);
      } else {
        data[idx] = 24;
        data[idx + 1] = 30;
        data[idx + 2] = 44;
        data[idx + 3] = Math.round(edgeA * 242);
      }
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  sharedTextures.taiji = tex;
  return tex;
}

function createNoShadowMesh(geometry, material, name) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  if (name) mesh.name = name;
  return mesh;
}

function trackBuilder() {
  const geometries = [];
  const materials = [];
  const flashMaterials = [];

  function geo(g) {
    geometries.push(g);
    return g;
  }

  function mat(m, flashable = false) {
    materials.push(m);
    if (flashable && 'emissive' in m) {
      flashMaterials.push({
        material: m,
        baseEmissive: m.emissive.clone(),
        baseIntensity: m.emissiveIntensity ?? 0,
        baseOpacity: m.opacity ?? 1,
      });
    }
    return m;
  }

  function std(color, opts = {}, flashable = false) {
    const {
      roughness = 0.68,
      metalness = 0.12,
      emissive = 0x000000,
      emissiveIntensity = 0,
      side = THREE.FrontSide,
      transparent = false,
      opacity = 1,
      flatShading = true,
    } = opts;
    return mat(
      new THREE.MeshStandardMaterial({
        color,
        roughness,
        metalness,
        emissive,
        emissiveIntensity,
        side,
        transparent,
        opacity,
        flatShading,
      }),
      flashable
    );
  }

  function basic(color, opts = {}) {
    return mat(new THREE.MeshBasicMaterial({ color, ...opts }), false);
  }

  function dispose() {
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    geometries.length = 0;
    materials.length = 0;
    flashMaterials.length = 0;
  }

  return { geo, mat, std, basic, flashMaterials, dispose };
}

function makeRibbonCurve(points, radius, tubularSegments, radialSegments) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  return new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
}

function buildWeaponAndProps(ctx, heroId, weaponType, colors, parts) {
  const { geo, std, basic } = ctx;
  const { head, torso, leftArm, rightArm, weapon, cape, floatingProp, body } = parts;

  const goldMat = std('#e6b94c', { roughness: 0.3, metalness: 0.72, emissive: '#593b08', emissiveIntensity: 0.2 }, true);
  const darkIronMat = std('#2b2933', { roughness: 0.42, metalness: 0.68 }, true);
  const auraColor = new THREE.Color(colors.aura || '#f5c555');
  const auraGlowMat = basic(auraColor, {
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const updaters = [];

  if (weaponType === 'dragon_gauntlets' || heroId === 'guojing') {
    // Broad heroic Song martial pauldrons
    const pauldronGeo = geo(new THREE.SphereGeometry(0.18, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.58));
    const leftPauldron = createNoShadowMesh(pauldronGeo, goldMat, 'leftPauldron');
    leftPauldron.position.set(0.28, 0.34, 0);
    leftPauldron.rotation.z = -0.35;
    torso.add(leftPauldron);

    const rightPauldron = createNoShadowMesh(pauldronGeo, goldMat, 'rightPauldron');
    rightPauldron.position.set(-0.28, 0.34, 0);
    rightPauldron.rotation.z = 0.35;
    torso.add(rightPauldron);

    // Tall Song topknot + gold warrior circlet
    const band = createNoShadowMesh(geo(new THREE.TorusGeometry(0.19, 0.025, 6, 12)), goldMat, 'headband');
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.1;
    head.add(band);

    // Heavy gauntlets + glowing dragon qi hoops around both fists
    const gauntletGeo = geo(new THREE.CylinderGeometry(0.105, 0.095, 0.22, 8));
    const hoopGeo = geo(new THREE.TorusGeometry(0.165, 0.022, 6, 16));
    const beadGeo = geo(new THREE.OctahedronGeometry(0.036, 0));
    const hoopMat = basic('#ffd15c', {
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const dragonGroups = [];

    for (const [arm, sign] of [[leftArm, 1], [rightArm, -1]]) {
      const g = createNoShadowMesh(gauntletGeo, goldMat, sign > 0 ? 'leftGauntlet' : 'rightGauntlet');
      g.position.set(0, -0.38, 0.04);
      g.rotation.x = 0.3;
      arm.add(g);

      const qiGroup = new THREE.Group();
      qiGroup.position.set(0, -0.44, 0.08);
      const ringA = createNoShadowMesh(hoopGeo, hoopMat);
      ringA.rotation.x = Math.PI / 2;
      const ringB = createNoShadowMesh(hoopGeo, hoopMat);
      ringB.rotation.y = Math.PI / 3;
      qiGroup.add(ringA, ringB);

      for (let i = 0; i < 3; i++) {
        const bead = createNoShadowMesh(beadGeo, basic('#fff0a8', {
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }));
        const a = (i / 3) * Math.PI * 2;
        bead.position.set(Math.cos(a) * 0.18, Math.sin(a) * 0.08, Math.sin(a) * 0.18);
        qiGroup.add(bead);
      }

      arm.add(qiGroup);
      dragonGroups.push(qiGroup);
    }

    // Small golden dragon emblem disk in weapon group
    const seal = createNoShadowMesh(geo(new THREE.TorusGeometry(0.24, 0.02, 6, 16)), hoopMat, 'dragonSeal');
    seal.rotation.x = Math.PI / 2;
    seal.position.set(0, 0.25, 0.36);
    weapon.add(seal);

    // Heroic waist cape trim
    const capeMat = std('#8c2620', { roughness: 0.78, side: THREE.DoubleSide }, true);
    const capePanel = createNoShadowMesh(geo(new THREE.BoxGeometry(0.58, 0.88, 0.04)), capeMat, 'warriorCape');
    capePanel.position.set(0, -0.4, -0.18);
    capePanel.rotation.x = 0.18;
    cape.add(capePanel);

    // Floating golden dragon qi ring behind back
    const backHalo = createNoShadowMesh(geo(new THREE.TorusGeometry(0.46, 0.022, 6, 20)), hoopMat, 'dragonBackHalo');
    backHalo.position.set(0, 1.05, -0.26);
    floatingProp.add(backHalo);

    updaters.push((t) => {
      dragonGroups[0].rotation.y = t * 2.8;
      dragonGroups[0].rotation.z = t * 1.9;
      dragonGroups[1].rotation.y = -t * 2.8;
      dragonGroups[1].rotation.z = -t * 1.9;
      backHalo.rotation.z = t * 0.8;
      backHalo.scale.setScalar(1 + Math.sin(t * 2.8) * 0.05);
    });
  } else if (weaponType === 'qingfeng_sword' || heroId === 'linghuchong') {
    // Flowing azure hair ribbon trailing behind
    const ribbonMat = std('#7ce2ff', { roughness: 0.5, side: THREE.DoubleSide, emissive: '#14445c', emissiveIntensity: 0.25 }, true);
    const rLeft = createNoShadowMesh(makeRibbonCurve([[0, 0.16, -0.14], [0.18, 0.04, -0.34], [0.24, -0.22, -0.46]], 0.026, 8, 5), ribbonMat);
    const rRight = createNoShadowMesh(makeRibbonCurve([[0, 0.16, -0.14], [-0.14, 0.02, -0.32], [-0.18, -0.28, -0.5]], 0.026, 8, 5), ribbonMat);
    cape.add(rLeft, rRight);

    // Iconic wine gourd slung at waist
    const gourdMat = std('#d9913b', { roughness: 0.48, metalness: 0.1 }, true);
    const gourd = new THREE.Group();
    gourd.name = 'wineGourd';
    const gBot = createNoShadowMesh(geo(new THREE.SphereGeometry(0.11, 8, 7)), gourdMat);
    const gTop = createNoShadowMesh(geo(new THREE.SphereGeometry(0.075, 8, 7)), gourdMat);
    gTop.position.y = 0.14;
    const gCord = createNoShadowMesh(geo(new THREE.TorusGeometry(0.06, 0.015, 5, 10)), std('#c93434', {}, true));
    gCord.rotation.x = Math.PI / 2;
    gCord.position.y = 0.085;
    gourd.add(gBot, gTop, gCord);
    gourd.position.set(0.32, 0.64, -0.05);
    gourd.rotation.z = -0.32;
    body.add(gourd);

    // Slender gleaming azure Qingfeng sword
    const bladeMat = std('#bceeff', {
      roughness: 0.15,
      metalness: 0.85,
      emissive: '#35a9db',
      emissiveIntensity: 0.48,
    }, true);
    const hilt = createNoShadowMesh(geo(new THREE.CylinderGeometry(0.026, 0.028, 0.28, 6)), std('#213d4f', {}, true));
    const guard = createNoShadowMesh(geo(new THREE.BoxGeometry(0.24, 0.04, 0.06)), goldMat);
    guard.position.y = 0.15;
    const blade = createNoShadowMesh(geo(new THREE.BoxGeometry(0.062, 1.32, 0.018)), bladeMat, 'qingfengBlade');
    blade.position.y = 0.82;
    const tip = createNoShadowMesh(geo(new THREE.ConeGeometry(0.044, 0.18, 4)), bladeMat);
    tip.rotation.y = Math.PI / 4;
    tip.position.y = 1.56;
    const tassel = createNoShadowMesh(geo(new THREE.ConeGeometry(0.032, 0.16, 6)), basic('#72ddff'));
    tassel.position.y = -0.22;
    tassel.rotation.x = Math.PI;

    weapon.add(hilt, guard, blade, tip, tassel);
    weapon.position.set(-0.02, -0.36, 0.1);
    weapon.rotation.set(Math.PI * 0.36, 0, -0.18);
    rightArm.add(weapon);

    // Orbiting wind-sword glint
    const glint = createNoShadowMesh(geo(new THREE.TorusGeometry(0.55, 0.012, 4, 24, Math.PI * 0.8)), auraGlowMat, 'swordWindArc');
    glint.position.set(0, 1.0, 0);
    glint.rotation.x = Math.PI * 0.42;
    floatingProp.add(glint);

    updaters.push((t) => {
      glint.rotation.z = t * 2.2;
      gourd.rotation.z = -0.32 + Math.sin(t * 2.1) * 0.08;
    });
  } else if (weaponType === 'crimson_needles' || heroId === 'dongfang') {
    // Regal golden phoenix crown on head
    const crown = new THREE.Group();
    const crest = createNoShadowMesh(geo(new THREE.ConeGeometry(0.11, 0.24, 4)), goldMat);
    crest.position.set(0, 0.24, 0.02);
    const wingL = createNoShadowMesh(geo(new THREE.BoxGeometry(0.24, 0.04, 0.04)), goldMat);
    wingL.position.set(0.14, 0.19, 0.01);
    wingL.rotation.z = 0.5;
    const wingR = wingL.clone();
    wingR.position.x = -0.14;
    wingR.rotation.z = -0.5;
    crown.add(crest, wingL, wingR);
    head.add(crown);

    // Twin dramatic floating crimson silk sashes
    const sashMat = std('#e61c46', {
      roughness: 0.35,
      emissive: '#6e0720',
      emissiveIntensity: 0.35,
      side: THREE.DoubleSide,
    }, true);
    const sashL = createNoShadowMesh(makeRibbonCurve([[0.18, 0.1, -0.05], [0.58, 0.38, -0.25], [0.76, -0.15, -0.38], [0.52, -0.68, -0.25]], 0.045, 14, 5), sashMat, 'crimsonSashL');
    const sashR = createNoShadowMesh(makeRibbonCurve([[-0.18, 0.1, -0.05], [-0.58, 0.38, -0.25], [-0.76, -0.15, -0.38], [-0.52, -0.68, -0.25]], 0.045, 14, 5), sashMat, 'crimsonSashR');
    cape.add(sashL, sashR);

    // Orbiting halo of 8 glowing scarlet needles
    const needleMat = basic('#ff3366', {
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const needleGoldMat = std('#f6c85f', { roughness: 0.25, metalness: 0.85, emissive: '#a81235', emissiveIntensity: 0.45 }, true);
    const needleGeo = geo(new THREE.ConeGeometry(0.022, 0.44, 5));
    const haloRing = new THREE.Group();
    haloRing.name = 'needleHalo';
    haloRing.position.set(0, 1.18, -0.2);

    const needles = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const needle = createNoShadowMesh(needleGeo, i % 2 === 0 ? needleMat : needleGoldMat);
      needle.position.set(Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0);
      needle.rotation.z = a - Math.PI / 2;
      haloRing.add(needle);
      needles.push(needle);
    }
    floatingProp.add(haloRing);

    // Hand needle cluster in weapon group
    const fanBlade = createNoShadowMesh(geo(new THREE.ConeGeometry(0.026, 0.56, 5)), needleMat, 'mainNeedle');
    fanBlade.rotation.x = Math.PI * 0.42;
    fanBlade.position.set(0, -0.36, 0.26);
    weapon.add(fanBlade);
    rightArm.add(weapon);

    updaters.push((t) => {
      haloRing.rotation.z = t * 1.35;
      haloRing.rotation.y = Math.sin(t * 0.9) * 0.22;
      sashL.rotation.z = Math.sin(t * 2.4) * 0.08;
      sashR.rotation.z = -Math.sin(t * 2.4) * 0.08;
      for (let i = 0; i < needles.length; i++) {
        needles[i].scale.y = 0.92 + Math.sin(t * 4.5 + i) * 0.14;
      }
    });
  } else if (weaponType === 'xuantie_sword' || heroId === 'yangguo') {
    // Windswept hair with signature silver temple streak
    const silverStreak = createNoShadowMesh(geo(new THREE.ConeGeometry(0.05, 0.22, 5)), std('#cbd0db', { roughness: 0.55 }, true));
    silverStreak.position.set(0.16, 0.08, 0.06);
    silverStreak.rotation.set(0.3, 0, -0.8);
    head.add(silverStreak);

    // Asymmetric dark indigo tattered cloak draping across empty right shoulder cuff
    const cloakMat = std('#242036', { roughness: 0.82, side: THREE.DoubleSide }, true);
    const cloakMain = createNoShadowMesh(geo(new THREE.CylinderGeometry(0.28, 0.54, 1.05, 6, 1, true, Math.PI * 0.45, Math.PI * 1.3)), cloakMat, 'tatteredCloak');
    cloakMain.position.set(-0.04, -0.36, -0.06);
    cloakMain.rotation.x = 0.16;
    cape.add(cloakMain);

    // Dramatic wide obsidian-iron greatsword (玄鐵重劍) with violet qi edges
    const ironBladeMat = std('#1d1b26', { roughness: 0.36, metalness: 0.78, emissive: '#22103d', emissiveIntensity: 0.35 }, true);
    const qiEdgeMat = basic('#b482ff', {
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const grip = createNoShadowMesh(geo(new THREE.CylinderGeometry(0.042, 0.046, 0.4, 6)), std('#40384f', {}, true));
    const heavyGuard = createNoShadowMesh(geo(new THREE.BoxGeometry(0.36, 0.09, 0.11)), darkIronMat);
    heavyGuard.position.y = 0.22;

    const slab = createNoShadowMesh(geo(new THREE.BoxGeometry(0.25, 1.56, 0.075)), ironBladeMat, 'xuantieBlade');
    slab.position.y = 1.02;
    const ridge = createNoShadowMesh(geo(new THREE.BoxGeometry(0.08, 1.48, 0.105)), std('#343045', { roughness: 0.3, metalness: 0.82 }, true));
    ridge.position.y = 1.0;

    // Blunt heavy rounded tip characteristic of 重劍無鋒
    const bluntTip = createNoShadowMesh(geo(new THREE.CylinderGeometry(0.095, 0.125, 0.18, 6)), ironBladeMat);
    bluntTip.scale.z = 0.36;
    bluntTip.position.y = 1.88;

    const edgeL = createNoShadowMesh(geo(new THREE.BoxGeometry(0.032, 1.54, 0.09)), qiEdgeMat);
    edgeL.position.set(0.132, 1.02, 0);
    const edgeR = edgeL.clone();
    edgeR.position.x = -0.132;

    weapon.add(grip, heavyGuard, slab, ridge, bluntTip, edgeL, edgeR);
    weapon.position.set(0.02, -0.34, 0.14);
    weapon.rotation.set(Math.PI * 0.3, 0.08, 0.18);
    leftArm.add(weapon);

    // Swirling violet aura shard
    const shardGeo = geo(new THREE.OctahedronGeometry(0.06, 0));
    const shards = [];
    for (let i = 0; i < 4; i++) {
      const sh = createNoShadowMesh(shardGeo, qiEdgeMat);
      floatingProp.add(sh);
      shards.push(sh);
    }

    updaters.push((t) => {
      for (let i = 0; i < shards.length; i++) {
        const a = t * 1.4 + (i / shards.length) * Math.PI * 2;
        shards[i].position.set(Math.cos(a) * 0.56, 0.85 + Math.sin(t * 2.5 + i) * 0.28, Math.sin(a) * 0.56);
        shards[i].rotation.y = t * 3 + i;
      }
      edgeL.material.opacity = 0.72 + Math.sin(t * 3.8) * 0.2;
    });
  } else if (weaponType === 'silk_ribbons' || heroId === 'xiaolongnv') {
    // Long flowing black hair + white jade hairpin
    const hairBack = createNoShadowMesh(geo(new THREE.BoxGeometry(0.28, 0.82, 0.07)), std('#151722', { roughness: 0.6 }, true));
    hairBack.position.set(0, -0.26, -0.14);
    hairBack.rotation.x = 0.16;
    head.add(hairBack);

    const jadePin = createNoShadowMesh(geo(new THREE.CylinderGeometry(0.015, 0.015, 0.32, 6)), std('#c9faf2', { emissive: '#6ad9d2', emissiveIntensity: 0.4 }, true));
    jadePin.rotation.z = Math.PI / 2;
    jadePin.position.set(0, 0.18, -0.08);
    head.add(jadePin);

    // Twin curved translucent white silk ribbons arcing gracefully
    const silkMat = std('#f0fbff', {
      roughness: 0.25,
      emissive: '#8de5f5',
      emissiveIntensity: 0.3,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    }, true);
    const silkL = createNoShadowMesh(
      makeRibbonCurve([[0.18, 0.05, -0.05], [0.68, 0.45, -0.12], [0.88, 0.05, 0.24], [0.62, -0.52, 0.08]], 0.042, 16, 6),
      silkMat,
      'silkRibbonL'
    );
    const silkR = createNoShadowMesh(
      makeRibbonCurve([[-0.18, 0.05, -0.05], [-0.68, 0.45, -0.12], [-0.88, 0.05, 0.24], [-0.62, -0.52, 0.08]], 0.042, 16, 6),
      silkMat,
      'silkRibbonR'
    );
    cape.add(silkL, silkR);

    // Delicate jade sword
    const jadeBladeMat = std('#c9fff8', { roughness: 0.16, metalness: 0.6, emissive: '#59d2dc', emissiveIntensity: 0.4 }, true);
    const hilt = createNoShadowMesh(geo(new THREE.CylinderGeometry(0.022, 0.024, 0.24, 6)), std('#eef7ff', {}, true));
    const guard = createNoShadowMesh(geo(new THREE.TorusGeometry(0.065, 0.014, 5, 10)), jadeBladeMat);
    guard.position.y = 0.13;
    const blade = createNoShadowMesh(geo(new THREE.BoxGeometry(0.045, 1.15, 0.015)), jadeBladeMat, 'jadeSword');
    blade.position.y = 0.72;
    const tip = createNoShadowMesh(geo(new THREE.ConeGeometry(0.032, 0.16, 4)), jadeBladeMat);
    tip.rotation.y = Math.PI / 4;
    tip.position.y = 1.38;
    weapon.add(hilt, guard, blade, tip);
    weapon.position.set(0, -0.34, 0.1);
    weapon.rotation.set(Math.PI * 0.34, 0, -0.14);
    rightArm.add(weapon);

    // Gentle wind swirl ring floating beneath her hovering feet
    const hoverRing = createNoShadowMesh(geo(new THREE.TorusGeometry(0.46, 0.018, 6, 24)), basic('#c2f6ff', {
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }), 'hoverWindRing');
    hoverRing.rotation.x = Math.PI / 2;
    hoverRing.position.set(0, 0.14, 0);
    floatingProp.add(hoverRing);

    updaters.push((t) => {
      silkL.rotation.y = Math.sin(t * 1.9) * 0.14;
      silkL.position.y = Math.sin(t * 2.2) * 0.06;
      silkR.rotation.y = -Math.sin(t * 1.9) * 0.14;
      silkR.position.y = Math.cos(t * 2.2) * 0.06;
      hoverRing.rotation.z = t * 1.6;
      hoverRing.scale.setScalar(0.95 + Math.sin(t * 3.0) * 0.07);
    });
  } else if (weaponType === 'jade_staff' || heroId === 'huangrong') {
    // Twin looped hair buns with pink peach pins
    const bunGeo = geo(new THREE.SphereGeometry(0.095, 7, 6));
    const hairMat = std('#1d1921', { roughness: 0.65 }, true);
    const bunL = createNoShadowMesh(bunGeo, hairMat);
    bunL.position.set(0.18, 0.18, -0.05);
    const bunR = createNoShadowMesh(bunGeo, hairMat);
    bunR.position.set(-0.18, 0.18, -0.05);
    const blossomMat = std('#ff9ebb', { roughness: 0.45, emissive: '#943055', emissiveIntensity: 0.3 }, true);
    const pinL = createNoShadowMesh(geo(new THREE.OctahedronGeometry(0.045, 0)), blossomMat);
    pinL.position.set(0.22, 0.2, 0.04);
    const pinR = pinL.clone();
    pinR.position.x = -0.22;
    head.add(bunL, bunR, pinL, pinR);

    // Glowing jade Dog-Beating Staff (打狗棒) with bamboo node rings
    const jadeMat = std('#3de095', { roughness: 0.2, metalness: 0.22, emissive: '#107a49', emissiveIntensity: 0.42 }, true);
    const staff = createNoShadowMesh(geo(new THREE.CylinderGeometry(0.036, 0.034, 1.92, 8)), jadeMat, 'dagouStaff');
    staff.position.y = 0.34;
    weapon.add(staff);

    const nodeGeo = geo(new THREE.TorusGeometry(0.043, 0.011, 5, 10));
    for (const ny of [-0.32, 0.0, 0.32, 0.64, 0.96, 1.2]) {
      const node = createNoShadowMesh(nodeGeo, goldMat);
      node.rotation.x = Math.PI / 2;
      node.position.y = ny;
      weapon.add(node);
    }
    const staffTip = createNoShadowMesh(geo(new THREE.SphereGeometry(0.055, 8, 6)), basic('#9effd2'));
    staffTip.position.y = 1.32;
    weapon.add(staffTip);

    weapon.position.set(0, -0.34, 0.08);
    weapon.rotation.set(Math.PI * 0.32, 0, -0.24);
    rightArm.add(weapon);

    // Orbiting pink peach blossom petals
    const petalGeo = geo(new THREE.PlaneGeometry(0.11, 0.075));
    const petalMat = basic('#ffaac4', { side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
    const petals = [];
    for (let i = 0; i < 6; i++) {
      const petal = createNoShadowMesh(petalGeo, petalMat);
      floatingProp.add(petal);
      petals.push(petal);
    }

    updaters.push((t) => {
      for (let i = 0; i < petals.length; i++) {
        const a = t * 1.15 + (i / petals.length) * Math.PI * 2;
        petals[i].position.set(
          Math.cos(a) * (0.58 + Math.sin(t + i) * 0.08),
          0.95 + Math.sin(t * 2.1 + i * 1.4) * 0.32,
          Math.sin(a) * (0.58 + Math.cos(t + i) * 0.08)
        );
        petals[i].rotation.set(t * 2.1 + i, t * 1.7, Math.sin(t * 3 + i) * 0.6);
      }
    });
  } else if (weaponType === 'taiji_orb' || heroId === 'zhangwuji') {
    // Rotating glowing Taiji Yin-Yang disc floating behind shoulders
    const taijiGroup = new THREE.Group();
    taijiGroup.name = 'taijiDisc';
    taijiGroup.position.set(0, 1.24, -0.34);

    const discMat = new THREE.MeshBasicMaterial({
      map: createTaijiTexture(),
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    ctx.mat(discMat, false);

    const disc = createNoShadowMesh(geo(new THREE.PlaneGeometry(1.18, 1.18)), discMat, 'taijiEmblem');
    const rim = createNoShadowMesh(geo(new THREE.TorusGeometry(0.61, 0.025, 6, 28)), goldMat, 'taijiRim');
    const outerGlow = createNoShadowMesh(geo(new THREE.TorusGeometry(0.69, 0.014, 6, 28)), basic('#f5cb5c', {
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    taijiGroup.add(disc, rim, outerGlow);
    floatingProp.add(taijiGroup);

    // Dual subtle yin-yang palm qi orbs
    const orbGeo = geo(new THREE.SphereGeometry(0.085, 8, 7));
    const orbWhite = createNoShadowMesh(orbGeo, basic('#fff2bd', { transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    orbWhite.position.set(0, -0.42, 0.14);
    leftArm.add(orbWhite);

    const orbDark = createNoShadowMesh(orbGeo, basic('#7bc4ff', { transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    orbDark.position.set(0, -0.42, 0.14);
    rightArm.add(orbDark);

    // Subtle Ming gold scarf/cape drape
    const drape = createNoShadowMesh(geo(new THREE.BoxGeometry(0.52, 0.72, 0.04)), std('#232938', { roughness: 0.72, side: THREE.DoubleSide }, true));
    drape.position.set(0, -0.32, -0.17);
    drape.rotation.x = 0.14;
    cape.add(drape);

    // Sacred emblem in weapon node
    const seal = createNoShadowMesh(geo(new THREE.TorusGeometry(0.18, 0.018, 5, 16)), basic('#f7cc5e', {
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    seal.position.set(0, 0.1, 0.45);
    weapon.add(seal);

    updaters.push((t) => {
      disc.rotation.z = -t * 0.9;
      outerGlow.scale.setScalar(1 + Math.sin(t * 2.4) * 0.05);
      orbWhite.scale.setScalar(0.85 + Math.sin(t * 3.2) * 0.18);
      orbDark.scale.setScalar(0.85 + Math.cos(t * 3.2) * 0.18);
      seal.rotation.z = t * 1.4;
    });
  } else if (weaponType === 'qiaofeng_gauntlets' || heroId === 'qiaofeng') {
    // Khitan fur-trimmed broad shoulder mantle (layered warm brown/cream pauldrons & chest sash)
    const furMat = std('#efe0c2', { roughness: 0.92, metalness: 0.02 }, true);
    const leatherMat = std('#6b3b20', { roughness: 0.72, metalness: 0.1 }, true);
    const bronzeMat = std('#d48b35', { roughness: 0.36, metalness: 0.68, emissive: '#4d2204', emissiveIntensity: 0.18 }, true);

    const furCollar = createNoShadowMesh(geo(new THREE.TorusGeometry(0.28, 0.082, 6, 14)), furMat, 'furCollar');
    furCollar.rotation.x = Math.PI / 2;
    furCollar.scale.set(1.18, 0.96, 0.92);
    furCollar.position.set(0, 0.43, -0.02);
    torso.add(furCollar);

    const pauldronGeo = geo(new THREE.SphereGeometry(0.2, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.56));
    const furEdgeGeo = geo(new THREE.TorusGeometry(0.185, 0.036, 5, 10));
    for (const sign of [1, -1]) {
      const pld = createNoShadowMesh(pauldronGeo, leatherMat, sign > 0 ? 'khitanPauldronL' : 'khitanPauldronR');
      pld.position.set(sign * 0.31, 0.36, 0);
      pld.rotation.z = -sign * 0.34;
      const furTrim = createNoShadowMesh(furEdgeGeo, furMat);
      furTrim.rotation.x = Math.PI / 2;
      furTrim.position.y = 0.02;
      pld.add(furTrim);
      const stud = createNoShadowMesh(geo(new THREE.OctahedronGeometry(0.04, 0)), bronzeMat);
      stud.position.set(sign * 0.04, 0.16, 0.11);
      pld.add(stud);
      torso.add(pld);
    }

    // Diagonal leather chest bandolier sash
    const chestSash = createNoShadowMesh(geo(new THREE.BoxGeometry(0.12, 0.62, 0.42)), leatherMat, 'khitanChestSash');
    chestSash.position.set(0, 0.24, 0.05);
    chestSash.rotation.z = 0.56;
    torso.add(chestSash);
    const sashPlate = createNoShadowMesh(geo(new THREE.CylinderGeometry(0.065, 0.065, 0.05, 6)), bronzeMat);
    sashPlate.rotation.x = Math.PI / 2;
    sashPlate.position.set(0.02, 0.25, 0.26);
    torso.add(sashPlate);

    // Windswept dark warrior mane, bronze headband, rugged jaw beard
    const warriorHairMat = std('#1d1714', { roughness: 0.72 }, true);
    const headband = createNoShadowMesh(geo(new THREE.TorusGeometry(0.195, 0.028, 6, 12)), bronzeMat, 'khitanHeadband');
    headband.rotation.x = Math.PI / 2;
    headband.position.y = 0.11;
    head.add(headband);
    for (const [mx, my, mz, rx, rz] of [
      [0, 0.08, -0.22, -0.55, 0],
      [0.14, 0.06, -0.2, -0.4, -0.45],
      [-0.14, 0.06, -0.2, -0.4, 0.45],
    ]) {
      const tuft = createNoShadowMesh(geo(new THREE.ConeGeometry(0.08, 0.28, 5)), warriorHairMat);
      tuft.position.set(mx, my, mz);
      tuft.rotation.set(rx, 0, rz);
      head.add(tuft);
    }
    const beard = createNoShadowMesh(geo(new THREE.BoxGeometry(0.22, 0.09, 0.11)), warriorHairMat, 'warriorBeard');
    beard.position.set(0, -0.02, 0.12);
    head.add(beard);

    // Strapped ceramic wine jar (大酒罈) on his back
    const wineJar = new THREE.Group();
    wineJar.name = 'wineJar';
    wineJar.position.set(0.06, 0.24, -0.34);
    wineJar.rotation.set(-0.22, 0.14, 0.42);
    const ceramicMat = std('#8c4c2a', { roughness: 0.4, metalness: 0.08 }, true);
    const clothSealMat = std('#b82424', { roughness: 0.78 }, true);
    const jarBody = createNoShadowMesh(geo(new THREE.SphereGeometry(0.21, 10, 8)), ceramicMat, 'wineJarBody');
    jarBody.scale.set(1.0, 1.18, 0.96);
    const jarNeck = createNoShadowMesh(geo(new THREE.CylinderGeometry(0.085, 0.12, 0.18, 8)), ceramicMat);
    jarNeck.position.y = 0.25;
    const jarLip = createNoShadowMesh(geo(new THREE.TorusGeometry(0.092, 0.02, 5, 10)), ceramicMat);
    jarLip.rotation.x = Math.PI / 2;
    jarLip.position.y = 0.34;
    const jarSeal = createNoShadowMesh(geo(new THREE.CylinderGeometry(0.098, 0.118, 0.075, 8)), clothSealMat);
    jarSeal.position.y = 0.31;
    const jarCord = createNoShadowMesh(geo(new THREE.TorusGeometry(0.095, 0.016, 5, 10)), furMat);
    jarCord.rotation.x = Math.PI / 2;
    jarCord.position.y = 0.26;
    const strap = createNoShadowMesh(geo(new THREE.TorusGeometry(0.215, 0.018, 5, 12)), leatherMat);
    strap.rotation.y = Math.PI / 2;
    wineJar.add(jarBody, jarNeck, jarLip, jarSeal, jarCord, strap);
    torso.add(wineJar);

    // Rugged fur-trimmed Khitan waist cloak
    const peltCape = createNoShadowMesh(geo(new THREE.BoxGeometry(0.66, 0.88, 0.045)), leatherMat, 'khitanCape');
    peltCape.position.set(0, -0.4, -0.2);
    peltCape.rotation.x = 0.22;
    const peltTrim = createNoShadowMesh(geo(new THREE.BoxGeometry(0.68, 0.13, 0.065)), furMat);
    peltTrim.position.set(0, -0.81, -0.29);
    peltTrim.rotation.x = 0.22;
    cape.add(peltCape, peltTrim);

    // Twin blazing amber-orange dragon-qi rings orbiting both gauntlets
    const gauntletGeo = geo(new THREE.CylinderGeometry(0.118, 0.105, 0.24, 8));
    const knuckleGeo = geo(new THREE.BoxGeometry(0.19, 0.06, 0.11));
    const hoopOuterGeo = geo(new THREE.TorusGeometry(0.2, 0.026, 6, 16));
    const hoopInnerGeo = geo(new THREE.TorusGeometry(0.155, 0.018, 6, 14));
    const emberGeo = geo(new THREE.OctahedronGeometry(0.042, 0));
    const amberOuterMat = basic('#ff7b1a', {
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const amberInnerMat = basic('#ffd45e', {
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const fistQiGroups = [];

    for (const [arm, sign] of [[leftArm, 1], [rightArm, -1]]) {
      const cuff = createNoShadowMesh(gauntletGeo, leatherMat, sign > 0 ? 'leftGauntlet' : 'rightGauntlet');
      cuff.position.set(0, -0.37, 0.04);
      cuff.rotation.x = 0.3;
      const plate = createNoShadowMesh(knuckleGeo, bronzeMat);
      plate.position.set(0, -0.46, 0.09);
      arm.add(cuff, plate);

      const qiGrp = new THREE.Group();
      qiGrp.position.set(0, -0.45, 0.08);
      const rA = createNoShadowMesh(hoopOuterGeo, amberOuterMat);
      rA.rotation.x = Math.PI / 2;
      const rB = createNoShadowMesh(hoopInnerGeo, amberInnerMat);
      rB.rotation.y = Math.PI / 3;
      qiGrp.add(rA, rB);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const bead = createNoShadowMesh(emberGeo, i % 2 === 0 ? amberInnerMat : amberOuterMat);
        bead.position.set(Math.cos(a) * 0.21, Math.sin(a) * 0.09, Math.sin(a) * 0.21);
        qiGrp.add(bead);
      }
      arm.add(qiGrp);
      fistQiGroups.push(qiGrp);
    }

    // Forward blazing dragon seal attached to weapon group
    const dragonSeal = createNoShadowMesh(geo(new THREE.TorusGeometry(0.28, 0.025, 6, 18)), amberOuterMat, 'qiaofengDragonSeal');
    dragonSeal.rotation.x = Math.PI / 2;
    dragonSeal.position.set(0, 0.26, 0.42);
    weapon.add(dragonSeal);

    // Fierce amber halo behind shoulders
    const backHalo = createNoShadowMesh(geo(new THREE.TorusGeometry(0.54, 0.026, 6, 20)), amberOuterMat, 'qiaofengBackHalo');
    backHalo.position.set(0, 1.12, -0.4);
    floatingProp.add(backHalo);
    const haloBeads = [];
    for (let i = 0; i < 4; i++) {
      const b = createNoShadowMesh(emberGeo, amberInnerMat);
      floatingProp.add(b);
      haloBeads.push(b);
    }

    updaters.push((t) => {
      fistQiGroups[0].rotation.y = t * 3.8;
      fistQiGroups[0].rotation.z = t * 2.5;
      fistQiGroups[0].scale.setScalar(1 + Math.sin(t * 5.2) * 0.11);
      fistQiGroups[1].rotation.y = -t * 3.8;
      fistQiGroups[1].rotation.z = -t * 2.5;
      fistQiGroups[1].scale.setScalar(1 + Math.cos(t * 5.2) * 0.11);
      dragonSeal.rotation.z = t * 2.4;
      backHalo.rotation.z = -t * 1.1;
      backHalo.scale.setScalar(1 + Math.sin(t * 3.4) * 0.07);
      wineJar.rotation.z = 0.42 + Math.sin(t * 2.1) * 0.03;
      for (let i = 0; i < haloBeads.length; i++) {
        const a = t * 2.1 + (i / haloBeads.length) * Math.PI * 2;
        haloBeads[i].position.set(Math.cos(a) * 0.56, 1.12 + Math.sin(a) * 0.56, -0.4 + Math.sin(t * 4 + i) * 0.08);
        haloBeads[i].rotation.y = t * 4 + i;
      }
    });
  } else if (weaponType === 'six_meridians' || heroId === 'duanyu') {
    // Regal lavender-and-gold Dali prince robe & shoulder mantle
    const lavenderSilkMat = std('#b697eb', { roughness: 0.42, emissive: '#3f2769', emissiveIntensity: 0.25, side: THREE.DoubleSide }, true);
    const royalTrim = createNoShadowMesh(geo(new THREE.TorusGeometry(0.24, 0.036, 5, 14)), goldMat, 'princeCollar');
    royalTrim.rotation.x = Math.PI / 2;
    royalTrim.position.y = 0.44;
    torso.add(royalTrim);

    const royalBeltPendant = createNoShadowMesh(geo(new THREE.BoxGeometry(0.11, 0.36, 0.04)), goldMat, 'princePendant');
    royalBeltPendant.position.set(0, -0.2, 0.3);
    torso.add(royalBeltPendant);

    // Flowing lavender silk shoulder ribbons trailing behind
    const sashL = createNoShadowMesh(makeRibbonCurve([[0.16, 0.08, -0.06], [0.46, 0.16, -0.3], [0.42, -0.42, -0.44]], 0.034, 10, 5), lavenderSilkMat, 'princeSashL');
    const sashR = createNoShadowMesh(makeRibbonCurve([[-0.16, 0.08, -0.06], [-0.46, 0.16, -0.3], [-0.42, -0.42, -0.44]], 0.034, 10, 5), lavenderSilkMat, 'princeSashR');
    cape.add(sashL, sashR);

    // Jade circlet hairpiece
    const circlet = createNoShadowMesh(geo(new THREE.TorusGeometry(0.195, 0.02, 6, 16)), goldMat, 'jadeCirclet');
    circlet.rotation.x = Math.PI / 2;
    circlet.position.y = 0.125;
    head.add(circlet);
    const jadeGemMat = std('#6af2d2', { roughness: 0.15, metalness: 0.2, emissive: '#22a38a', emissiveIntensity: 0.48 }, true);
    const circletGem = createNoShadowMesh(geo(new THREE.OctahedronGeometry(0.052, 0)), jadeGemMat, 'jadeCrestGem');
    circletGem.position.set(0, 0.135, 0.205);
    head.add(circletGem);
    const hairPin = createNoShadowMesh(geo(new THREE.CylinderGeometry(0.014, 0.014, 0.28, 6)), jadeGemMat);
    hairPin.rotation.z = Math.PI / 2;
    hairPin.position.set(0, 0.34, -0.05);
    head.add(hairPin);

    // Fluttering open silk folding fan in left hand
    const fanGroup = new THREE.Group();
    fanGroup.name = 'silkFan';
    const fanRibMat = std('#593b28', { roughness: 0.55 }, true);
    const fanLeafMat = std('#f0e4ff', {
      roughness: 0.32,
      emissive: '#8f69d9',
      emissiveIntensity: 0.28,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    }, true);
    const fanLeaf = createNoShadowMesh(geo(new THREE.RingGeometry(0.06, 0.36, 10, 1, Math.PI * 0.18, Math.PI * 0.64)), fanLeafMat, 'silkFanLeaf');
    const fanRim = createNoShadowMesh(geo(new THREE.TorusGeometry(0.36, 0.014, 4, 14, Math.PI * 0.64)), goldMat);
    fanRim.rotation.z = Math.PI * 0.18;
    for (let i = 0; i < 4; i++) {
      const ang = Math.PI * 0.18 + (i / 3) * Math.PI * 0.64;
      const spoke = createNoShadowMesh(geo(new THREE.BoxGeometry(0.35, 0.014, 0.014)), fanRibMat);
      spoke.position.set(Math.cos(ang) * 0.175, Math.sin(ang) * 0.175, 0.008);
      spoke.rotation.z = ang;
      fanGroup.add(spoke);
    }
    const fanTassel = createNoShadowMesh(geo(new THREE.ConeGeometry(0.025, 0.14, 5)), basic('#ffd95e'));
    fanTassel.position.set(0, -0.09, 0);
    fanTassel.rotation.x = Math.PI;
    fanGroup.add(fanLeaf, fanRim, fanTassel);
    fanGroup.position.set(0.04, -0.4, 0.15);
    fanGroup.rotation.set(0.45, -0.42, 0.35);
    leftArm.add(fanGroup);

    // Right hand meridian finger focus spark in weapon group
    const focusCore = createNoShadowMesh(geo(new THREE.OctahedronGeometry(0.075, 0)), basic('#d6b8ff', {
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }), 'meridianFocus');
    const focusRay = createNoShadowMesh(geo(new THREE.ConeGeometry(0.032, 0.56, 5)), basic('#7ee8ff', {
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    focusRay.rotation.x = Math.PI / 2;
    focusRay.position.z = 0.28;
    weapon.add(focusCore, focusRay);
    weapon.position.set(0, -0.41, 0.13);
    rightArm.add(weapon);

    // 6 glowing multi-hued sword-qi beams (六脈神劍) orbiting hands/shoulders
    const beamColors = ['#ffd95e', '#5ee8ff', '#be7aff', '#66f5b0', '#ff7ab8', '#f7fbff'];
    const beamGeo = geo(new THREE.CylinderGeometry(0.012, 0.028, 0.72, 5));
    const tipGeo = geo(new THREE.OctahedronGeometry(0.048, 0));
    const meridianBeams = [];
    for (let i = 0; i < 6; i++) {
      const bMat = basic(beamColors[i], {
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const bGrp = new THREE.Group();
      bGrp.name = `meridianBeam_${i}`;
      const shaft = createNoShadowMesh(beamGeo, bMat);
      shaft.rotation.x = Math.PI / 2;
      const hiltGem = createNoShadowMesh(tipGeo, bMat);
      hiltGem.position.z = -0.32;
      bGrp.add(shaft, hiltGem);
      floatingProp.add(bGrp);
      meridianBeams.push({ grp: bGrp, mat: bMat, phase: (i / 6) * Math.PI * 2 });
    }

    updaters.push((t) => {
      fanGroup.rotation.z = 0.35 + Math.sin(t * 3.1) * 0.22;
      fanGroup.rotation.y = -0.42 + Math.cos(t * 2.4) * 0.16;
      sashL.rotation.z = Math.sin(t * 2.2) * 0.09;
      sashR.rotation.z = -Math.sin(t * 2.2) * 0.09;
      focusCore.rotation.y = t * 4.5;
      focusRay.scale.y = 0.88 + Math.sin(t * 6.0) * 0.18;
      for (let i = 0; i < meridianBeams.length; i++) {
        const mb = meridianBeams[i];
        const a = t * 1.45 + mb.phase;
        const rad = 0.62 + Math.sin(t * 2.6 + i) * 0.06;
        mb.grp.position.set(
          Math.cos(a) * rad,
          1.12 + Math.sin(t * 2.8 + i * 1.2) * 0.28,
          Math.sin(a) * rad * 0.72 + 0.06
        );
        mb.grp.rotation.y = Math.sin(a) * 0.25;
        mb.grp.rotation.x = -0.18 + Math.cos(t * 3.1 + i) * 0.12;
        mb.mat.opacity = 0.72 + Math.sin(t * 4.8 + i) * 0.24;
      }
    });
  } else if (weaponType === 'wuji_whisk' || heroId === 'zhangsanfeng') {
    // Tall crane-white & sky-cyan Taoist grandmaster robe stole + flowing cape
    const taoCyanMat = std('#5ed0f0', { roughness: 0.45, emissive: '#10536e', emissiveIntensity: 0.24, side: THREE.DoubleSide }, true);
    const stoleL = createNoShadowMesh(geo(new THREE.BoxGeometry(0.11, 0.92, 0.05)), taoCyanMat, 'taoistStoleL');
    stoleL.position.set(0.13, 0.02, 0.25);
    stoleL.rotation.z = -0.05;
    const stoleR = createNoShadowMesh(geo(new THREE.BoxGeometry(0.11, 0.92, 0.05)), taoCyanMat, 'taoistStoleR');
    stoleR.position.set(-0.13, 0.02, 0.25);
    stoleR.rotation.z = 0.05;
    torso.add(stoleL, stoleR);

    const grandCape = createNoShadowMesh(geo(new THREE.BoxGeometry(0.62, 1.02, 0.04)), std('#dbe9f2', { roughness: 0.65, side: THREE.DoubleSide }, true), 'taoistCape');
    grandCape.position.set(0, -0.44, -0.19);
    grandCape.rotation.x = 0.16;
    const capeTrim = createNoShadowMesh(geo(new THREE.BoxGeometry(0.64, 0.12, 0.055)), taoCyanMat);
    capeTrim.position.set(0, -0.9, -0.27);
    capeTrim.rotation.x = 0.16;
    cape.add(grandCape, capeTrim);

    // Silver beard + long sage brows + Taoist lotus topknot crown
    const silverMat = std('#eef4f8', { roughness: 0.52 }, true);
    const beardMain = createNoShadowMesh(geo(new THREE.ConeGeometry(0.11, 0.52, 7)), silverMat, 'silverBeard');
    beardMain.rotation.x = Math.PI + 0.18;
    beardMain.position.set(0, -0.22, 0.16);
    const stashL = createNoShadowMesh(geo(new THREE.ConeGeometry(0.036, 0.18, 5)), silverMat);
    stashL.position.set(0.09, -0.02, 0.16);
    stashL.rotation.set(0.15, 0, -0.95);
    const stashR = stashL.clone();
    stashR.position.x = -0.09;
    stashR.rotation.z = 0.95;
    const sageBrowL = createNoShadowMesh(geo(new THREE.BoxGeometry(0.11, 0.022, 0.022)), silverMat);
    sageBrowL.position.set(0.09, 0.175, 0.178);
    sageBrowL.rotation.z = -0.18;
    const sageBrowR = sageBrowL.clone();
    sageBrowR.position.x = -0.09;
    sageBrowR.rotation.z = 0.18;
    head.add(beardMain, stashL, stashR, sageBrowL, sageBrowR);

    // Taoist topknot crown (蓮花冠) + jade pin
    const crownBase = createNoShadowMesh(geo(new THREE.CylinderGeometry(0.115, 0.088, 0.18, 6)), std('#233240', { roughness: 0.45 }, true), 'taoistCrown');
    crownBase.position.set(0, 0.36, -0.04);
    const crownRim = createNoShadowMesh(geo(new THREE.TorusGeometry(0.105, 0.018, 5, 12)), goldMat);
    crownRim.rotation.x = Math.PI / 2;
    crownRim.position.set(0, 0.43, -0.04);
    const crownPin = createNoShadowMesh(geo(new THREE.CylinderGeometry(0.015, 0.015, 0.34, 6)), std('#8cf5e8', { emissive: '#38b5c2', emissiveIntensity: 0.4 }, true));
    crownPin.rotation.z = Math.PI / 2;
    crownPin.position.set(0, 0.37, -0.04);
    head.add(crownBase, crownRim, crownPin);

    // Jade-handled flowing horsetail whisk (拂塵) in right hand
    const jadeHandleMat = std('#85f0dc', { roughness: 0.2, metalness: 0.28, emissive: '#218c8a', emissiveIntensity: 0.35 }, true);
    const handle = createNoShadowMesh(geo(new THREE.CylinderGeometry(0.025, 0.028, 0.62, 7)), jadeHandleMat, 'whiskHandle');
    handle.position.y = 0.16;
    const ferrule = createNoShadowMesh(geo(new THREE.CylinderGeometry(0.036, 0.028, 0.07, 7)), goldMat);
    ferrule.position.y = 0.48;
    const pommel = createNoShadowMesh(geo(new THREE.SphereGeometry(0.034, 6, 6)), goldMat);
    pommel.position.y = -0.16;
    const handleTassel = createNoShadowMesh(geo(new THREE.ConeGeometry(0.03, 0.18, 6)), taoCyanMat);
    handleTassel.position.y = -0.27;
    handleTassel.rotation.x = Math.PI;
    weapon.add(handle, ferrule, pommel, handleTassel);

    const whiskHairMat = std('#f4fbff', { roughness: 0.38, emissive: '#6ad9f0', emissiveIntensity: 0.2, side: THREE.DoubleSide }, true);
    const whiskPlume = new THREE.Group();
    whiskPlume.name = 'whiskPlume';
    whiskPlume.position.y = 0.5;
    for (const [ox, oz] of [[0, 0], [0.06, -0.04], [-0.06, -0.04], [0.04, 0.05], [-0.04, 0.05]]) {
      const strand = createNoShadowMesh(
        makeRibbonCurve([[0, 0, 0], [ox * 1.4, 0.22, oz - 0.12], [ox * 2.1, 0.08, oz - 0.34], [ox * 2.4, -0.24, oz - 0.48]], 0.024, 9, 4),
        whiskHairMat
      );
      whiskPlume.add(strand);
    }
    weapon.add(whiskPlume);
    weapon.position.set(-0.02, -0.35, 0.12);
    weapon.rotation.set(Math.PI * 0.35, 0, -0.16);
    rightArm.add(weapon);

    // Dual counter-rotating glowing cyan-gold Wuji Taiji/Bagua rings floating behind back
    const wujiGroup = new THREE.Group();
    wujiGroup.name = 'wujiBackRings';
    wujiGroup.position.set(0, 1.28, -0.4);

    const taijiMat = new THREE.MeshBasicMaterial({
      map: createTaijiTexture(),
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    ctx.mat(taijiMat, false);
    const taijiCore = createNoShadowMesh(geo(new THREE.PlaneGeometry(0.96, 0.96)), taijiMat, 'wujiTaijiDisc');
    wujiGroup.add(taijiCore);

    const cyanRingMat = basic('#6eeaff', {
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const goldRingMat = basic('#ffd86b', {
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const innerCyan = new THREE.Group();
    innerCyan.name = 'wujiInnerRing';
    innerCyan.add(createNoShadowMesh(geo(new THREE.TorusGeometry(0.6, 0.024, 6, 28)), cyanRingMat));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const orb = createNoShadowMesh(geo(new THREE.OctahedronGeometry(0.048, 0)), cyanRingMat);
      orb.position.set(Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0);
      innerCyan.add(orb);
    }

    const outerGold = new THREE.Group();
    outerGold.name = 'wujiOuterRing';
    outerGold.add(createNoShadowMesh(geo(new THREE.TorusGeometry(0.84, 0.022, 6, 32)), goldRingMat));
    const glyphGeo = geo(new THREE.BoxGeometry(0.11, 0.052, 0.022));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const glyph = createNoShadowMesh(glyphGeo, i % 2 === 0 ? goldRingMat : cyanRingMat);
      glyph.position.set(Math.cos(a) * 0.84, Math.sin(a) * 0.84, 0);
      glyph.rotation.z = a + Math.PI / 2;
      outerGold.add(glyph);
    }

    wujiGroup.add(innerCyan, outerGold);
    floatingProp.add(wujiGroup);

    updaters.push((t) => {
      innerCyan.rotation.z = t * 0.95;
      outerGold.rotation.z = -t * 0.62;
      taijiCore.rotation.z = t * 0.34;
      wujiGroup.rotation.y = Math.sin(t * 0.8) * 0.14;
      innerCyan.scale.setScalar(1 + Math.sin(t * 2.2) * 0.045);
      outerGold.scale.setScalar(1 + Math.cos(t * 2.2) * 0.04);
      whiskPlume.rotation.z = Math.sin(t * 2.4) * 0.12;
      whiskPlume.rotation.x = Math.cos(t * 1.9) * 0.08;
    });
  } else if (weaponType === 'trickster_dagger' || heroId === 'weixiaobao') {
    // Imperial purple-gold Manchu duke coat collar, rank badge & capelet
    const dukePurpleMat = std('#4c2152', { roughness: 0.56, metalness: 0.12, side: THREE.DoubleSide }, true);
    const crimsonSilkMat = std('#e01e3c', { roughness: 0.55, emissive: '#66081a', emissiveIntensity: 0.25 }, true);

    const standCollar = createNoShadowMesh(geo(new THREE.CylinderGeometry(0.175, 0.205, 0.11, 8)), goldMat, 'manchuCollar');
    standCollar.position.y = 0.45;
    torso.add(standCollar);
    const rankBadge = createNoShadowMesh(geo(new THREE.BoxGeometry(0.19, 0.17, 0.04)), goldMat, 'dukeRankBadge');
    rankBadge.position.set(0, 0.24, 0.27);
    torso.add(rankBadge);
    const innerGem = createNoShadowMesh(geo(new THREE.OctahedronGeometry(0.055, 0)), crimsonSilkMat);
    innerGem.position.set(0, 0.24, 0.3);
    torso.add(innerGem);

    const dukeCape = createNoShadowMesh(geo(new THREE.BoxGeometry(0.54, 0.72, 0.04)), dukePurpleMat, 'dukeCape');
    dukeCape.position.set(0, -0.32, -0.18);
    dukeCape.rotation.x = 0.18;
    const dukeHem = createNoShadowMesh(geo(new THREE.BoxGeometry(0.56, 0.09, 0.05)), goldMat);
    dukeHem.position.set(0, -0.66, -0.24);
    dukeHem.rotation.x = 0.18;
    cape.add(dukeCape, dukeHem);

    // Iconic crimson-tasseled Manchu official cap (紅頂花翎官帽)
    const capNavyMat = std('#1e1d30', { roughness: 0.62 }, true);
    const hatGroup = new THREE.Group();
    hatGroup.name = 'officialCap';
    hatGroup.position.set(0, 0.2, -0.01);
    const hatBrim = createNoShadowMesh(geo(new THREE.TorusGeometry(0.225, 0.056, 6, 16)), capNavyMat);
    hatBrim.rotation.x = Math.PI / 2;
    const hatDome = createNoShadowMesh(geo(new THREE.ConeGeometry(0.23, 0.2, 12)), capNavyMat);
    hatDome.position.y = 0.09;
    const hatBand = createNoShadowMesh(geo(new THREE.TorusGeometry(0.185, 0.018, 5, 14)), goldMat);
    hatBand.rotation.x = Math.PI / 2;
    hatBand.position.y = 0.06;
    const finialBase = createNoShadowMesh(geo(new THREE.CylinderGeometry(0.032, 0.044, 0.07, 6)), goldMat);
    finialBase.position.y = 0.21;
    const rubyButton = createNoShadowMesh(geo(new THREE.SphereGeometry(0.052, 8, 6)), crimsonSilkMat, 'capRubyTop');
    rubyButton.position.y = 0.27;
    hatGroup.add(hatBrim, hatDome, hatBand, finialBase, rubyButton);
    // Cascading crimson silk fringe tassels around dome
    const tasselStrandGeo = geo(new THREE.ConeGeometry(0.025, 0.19, 4));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const fringe = createNoShadowMesh(tasselStrandGeo, crimsonSilkMat);
      fringe.position.set(Math.cos(a) * 0.13, 0.13, Math.sin(a) * 0.13);
      fringe.rotation.z = -Math.cos(a) * 0.85;
      fringe.rotation.x = Math.sin(a) * 0.85;
      hatGroup.add(fringe);
    }
    // Jaunty emerald peacock feather plume trailing behind cap
    const plume = createNoShadowMesh(geo(new THREE.ConeGeometry(0.045, 0.42, 4)), std('#2de0a8', { roughness: 0.35, emissive: '#0c664a', emissiveIntensity: 0.3 }, true), 'capPlume');
    plume.scale.set(0.35, 1, 1);
    plume.position.set(0, 0.19, -0.22);
    plume.rotation.x = -1.05;
    hatGroup.add(plume);
    head.add(hatGroup);

    // Plump golden trickster pouch (百寶袋) hanging at waist
    const pouchGroup = new THREE.Group();
    pouchGroup.name = 'tricksterPouch';
    pouchGroup.position.set(0.31, 0.66, 0.08);
    const sackMat = std('#f0bf3d', { roughness: 0.36, metalness: 0.38, emissive: '#6e4704', emissiveIntensity: 0.2 }, true);
    const sackBody = createNoShadowMesh(geo(new THREE.SphereGeometry(0.145, 9, 8)), sackMat, 'pouchBody');
    sackBody.scale.set(1.06, 0.92, 0.88);
    const sackNeck = createNoShadowMesh(geo(new THREE.ConeGeometry(0.088, 0.11, 7)), sackMat);
    sackNeck.rotation.x = Math.PI;
    sackNeck.position.y = 0.14;
    const drawCord = createNoShadowMesh(geo(new THREE.TorusGeometry(0.056, 0.015, 5, 10)), crimsonSilkMat);
    drawCord.rotation.x = Math.PI / 2;
    drawCord.position.y = 0.11;
    const coinCharm = createNoShadowMesh(geo(new THREE.TorusGeometry(0.042, 0.012, 5, 10)), goldMat);
    coinCharm.position.set(0.04, 0.02, 0.12);
    pouchGroup.add(sackBody, sackNeck, drawCord, coinCharm);
    body.add(pouchGroup);

    // Gleaming black-iron dagger (玄鐵匕首) held in sneaky reverse grip
    const daggerIronMat = std('#242130', { roughness: 0.24, metalness: 0.88, emissive: '#1e1633', emissiveIntensity: 0.28 }, true);
    const daggerGrip = createNoShadowMesh(geo(new THREE.CylinderGeometry(0.024, 0.028, 0.24, 6)), crimsonSilkMat);
    const daggerPommel = createNoShadowMesh(geo(new THREE.OctahedronGeometry(0.038, 0)), goldMat);
    daggerPommel.position.y = 0.13;
    const daggerGuard = createNoShadowMesh(geo(new THREE.BoxGeometry(0.18, 0.036, 0.05)), goldMat);
    daggerGuard.position.y = -0.12;
    const daggerBlade = createNoShadowMesh(geo(new THREE.ConeGeometry(0.052, 0.62, 4)), daggerIronMat, 'tricksterDaggerBlade');
    daggerBlade.scale.set(0.45, 1, 1);
    daggerBlade.rotation.x = Math.PI;
    daggerBlade.position.y = -0.44;
    const bladeEdgeGlow = createNoShadowMesh(geo(new THREE.BoxGeometry(0.016, 0.48, 0.068)), basic('#ffe699', {
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    bladeEdgeGlow.position.set(0, -0.36, 0);
    weapon.add(daggerGrip, daggerPommel, daggerGuard, daggerBlade, bladeEdgeGlow);
    // Sneaky reverse grip pointing back-downward along forearm
    weapon.position.set(0.01, -0.38, 0.09);
    weapon.rotation.set(-0.42, 0.15, -0.22);
    rightArm.add(weapon);

    // Orbiting playful golden coin-sparks
    const sparkGeo = geo(new THREE.OctahedronGeometry(0.044, 0));
    const sparkMat = basic('#ffd85c', {
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coinSparks = [];
    for (let i = 0; i < 4; i++) {
      const sp = createNoShadowMesh(sparkGeo, sparkMat);
      floatingProp.add(sp);
      coinSparks.push(sp);
    }

    updaters.push((t) => {
      // Jaunty dagger bob & cheeky wrist flick
      weapon.rotation.x = -0.42 + Math.sin(t * 3.8) * 0.16;
      weapon.rotation.z = -0.22 + Math.cos(t * 3.2) * 0.1;
      pouchGroup.rotation.z = -0.14 + Math.sin(t * 3.4) * 0.1;
      plume.rotation.z = Math.sin(t * 2.9) * 0.12;
      for (let i = 0; i < coinSparks.length; i++) {
        const a = t * 1.9 + (i / coinSparks.length) * Math.PI * 2;
        coinSparks[i].position.set(Math.cos(a) * 0.52, 0.85 + Math.sin(t * 3.6 + i * 1.5) * 0.28, Math.sin(a) * 0.52);
        coinSparks[i].rotation.y = t * 4.2 + i;
      }
    });
  } else if (
    weaponType === 'lotus_beads' ||
    weaponType === 'shaolin_broom' ||
    weaponType === 'sweeping_broom' ||
    weaponType === 'lotus_broom' ||
    heroId === 'saodiseng'
  ) {
    // 掃地僧 (Shaolin Sweeping Monk): warm ash-grey robe + saffron kasaya sash (#c88b32),
    // shaved head with Shaolin ordination marks, beaded prayer necklace, floating golden
    // Buddhist halo behind head/shoulders, and bamboo sweeping staff-broom held diagonally.
    const kasayaMat = std('#c88b32', { roughness: 0.62, metalness: 0.08, emissive: '#472806', emissiveIntensity: 0.14, side: THREE.DoubleSide }, true);
    const kasayaEdgeMat = std('#e6b655', { roughness: 0.48, metalness: 0.24 }, true);
    const beadMat = std('#6e3f1c', { roughness: 0.45, metalness: 0.14 }, true);
    const bambooMat = std('#9c7742', { roughness: 0.62, metalness: 0.05 }, true);
    const strawMat = std('#d4b166', { roughness: 0.86, metalness: 0.02 }, true);
    const twineMat = std('#5c3419', { roughness: 0.78 }, true);

    // Subtle Shaolin ordination burn dots (戒疤) on shaved forehead
    const dotGeo = geo(new THREE.SphereGeometry(0.012, 5, 4));
    const dotMat = std('#9e7254', { roughness: 0.7 }, true);
    for (const rowY of [0.215, 0.248]) {
      for (const colX of [-0.042, 0, 0.042]) {
        const dot = createNoShadowMesh(dotGeo, dotMat);
        dot.position.set(colX, rowY, 0.168 - (rowY - 0.215) * 0.45);
        head.add(dot);
      }
    }

    // Diagonal saffron kasaya (袈裟) sash draped from left shoulder across torso to right hip
    const kasayaSash = createNoShadowMesh(geo(new THREE.BoxGeometry(0.18, 0.72, 0.48)), kasayaMat, 'kasayaSash');
    kasayaSash.position.set(0.01, 0.24, 0.03);
    kasayaSash.rotation.z = -0.58;
    torso.add(kasayaSash);

    const kasayaShoulder = createNoShadowMesh(
      geo(new THREE.SphereGeometry(0.18, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.56)),
      kasayaMat,
      'kasayaShoulder'
    );
    kasayaShoulder.position.set(0.24, 0.36, 0);
    kasayaShoulder.rotation.z = -0.34;
    torso.add(kasayaShoulder);

    // Golden kasaya clasp ring on left chest
    const kasayaRing = createNoShadowMesh(geo(new THREE.TorusGeometry(0.055, 0.014, 5, 12)), goldMat, 'kasayaClasp');
    kasayaRing.position.set(0.14, 0.33, 0.24);
    torso.add(kasayaRing);

    // Flowing saffron kasaya back drape
    const kasayaBack = createNoShadowMesh(geo(new THREE.BoxGeometry(0.56, 0.86, 0.04)), kasayaMat, 'kasayaCape');
    kasayaBack.position.set(0.02, -0.38, -0.18);
    kasayaBack.rotation.x = 0.14;
    const kasayaTrim = createNoShadowMesh(geo(new THREE.BoxGeometry(0.58, 0.09, 0.05)), kasayaEdgeMat);
    kasayaTrim.position.set(0.02, -0.78, -0.24);
    kasayaTrim.rotation.x = 0.14;
    cape.add(kasayaBack, kasayaTrim);

    // Beaded Shaolin prayer necklace (佛珠) around neck & upper chest
    const necklaceGroup = new THREE.Group();
    necklaceGroup.name = 'prayerBeads';
    necklaceGroup.position.set(0, 0.44, 0.03);
    const beadGeo = geo(new THREE.SphereGeometry(0.036, 6, 5));
    const beadCount = 12;
    for (let i = 0; i < beadCount; i++) {
      const ang = (i / beadCount) * Math.PI * 2;
      const bx = Math.sin(ang) * 0.21;
      const bz = Math.cos(ang) * 0.21 + 0.02;
      const drop = Math.max(0, Math.cos(ang)) * 0.16;
      const bead = createNoShadowMesh(beadGeo, i === 0 ? goldMat : beadMat);
      bead.position.set(bx, -drop, bz);
      necklaceGroup.add(bead);
    }
    torso.add(necklaceGroup);

    // Bamboo/wood sweeping staff-broom held diagonally across the torso
    const broomShaft = createNoShadowMesh(geo(new THREE.CylinderGeometry(0.028, 0.03, 1.95, 7)), bambooMat, 'broomShaft');
    broomShaft.position.y = 0.22;
    weapon.add(broomShaft);

    const nodeGeo = geo(new THREE.TorusGeometry(0.034, 0.009, 5, 10));
    for (const ny of [-0.42, -0.04, 0.34, 0.72, 1.04]) {
      const node = createNoShadowMesh(nodeGeo, kasayaEdgeMat);
      node.rotation.x = Math.PI / 2;
      node.position.y = ny;
      weapon.add(node);
    }

    // Bound bamboo-straw broom head at lower end of staff
    const broomHead = new THREE.Group();
    broomHead.name = 'broomHead';
    broomHead.position.y = -0.82;
    const bristleMain = createNoShadowMesh(geo(new THREE.ConeGeometry(0.24, 0.44, 6)), strawMat, 'broomBristles');
    bristleMain.scale.set(1.0, 1.0, 0.34);
    const bristleL = createNoShadowMesh(geo(new THREE.ConeGeometry(0.14, 0.38, 5)), strawMat);
    bristleL.scale.set(0.85, 1.0, 0.3);
    bristleL.position.set(0.09, -0.02, 0);
    bristleL.rotation.z = 0.22;
    const bristleR = bristleL.clone();
    bristleR.position.x = -0.09;
    bristleR.rotation.z = -0.22;
    const bindA = createNoShadowMesh(geo(new THREE.TorusGeometry(0.072, 0.015, 5, 10)), twineMat);
    bindA.rotation.x = Math.PI / 2;
    bindA.scale.set(1.15, 0.65, 1);
    bindA.position.y = 0.14;
    const bindB = bindA.clone();
    bindB.scale.set(1.42, 0.72, 1);
    bindB.position.y = 0.05;
    broomHead.add(bristleMain, bristleL, bristleR, bindA, bindB);
    weapon.add(broomHead);

    weapon.position.set(0.06, -0.34, 0.16);
    weapon.rotation.set(0.18, 0.1, -0.82);
    rightArm.add(weapon);

    // Floating golden Buddhist halo ring behind head/shoulders
    const haloGroup = new THREE.Group();
    haloGroup.name = 'buddhistHalo';
    haloGroup.position.set(0, 1.48, -0.32);

    const haloOuterMat = basic('#ffd866', {
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const haloInnerMat = basic('#f2c652', {
      transparent: true,
      opacity: 0.76,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const outerHalo = createNoShadowMesh(geo(new THREE.TorusGeometry(0.56, 0.028, 6, 28)), haloOuterMat, 'haloOuterRing');
    const innerHalo = createNoShadowMesh(geo(new THREE.TorusGeometry(0.41, 0.016, 5, 24)), haloInnerMat, 'haloInnerRing');
    const haloRays = new THREE.Group();
    const rayGeo = geo(new THREE.OctahedronGeometry(0.052, 0));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const ray = createNoShadowMesh(rayGeo, i % 2 === 0 ? haloOuterMat : haloInnerMat);
      ray.scale.set(0.55, 1.45, 0.4);
      ray.position.set(Math.cos(a) * 0.49, Math.sin(a) * 0.49, 0);
      ray.rotation.z = a - Math.PI / 2;
      haloRays.add(ray);
    }
    haloGroup.add(outerHalo, innerHalo, haloRays);
    floatingProp.add(haloGroup);

    updaters.push((t) => {
      haloRays.rotation.z = t * 0.55;
      outerHalo.scale.setScalar(1 + Math.sin(t * 2.2) * 0.04);
      innerHalo.scale.setScalar(1 + Math.cos(t * 2.2) * 0.045);
      haloGroup.position.y = 1.48 + Math.sin(t * 1.8) * 0.03;
    });
  } else if (
    weaponType === 'dugu_sword' ||
    weaponType === 'huashan_sword' ||
    weaponType === 'sword_spirit' ||
    weaponType === 'silver_sword' ||
    heroId === 'fengqingyang'
  ) {
    // 風清揚 (Huashan Sword Saint): cloud-white & ice-azure hermit robe (#d8e6f5 / #58c4f6),
    // long silver beard & flowing silver hair, slender Huashan longsword wrapped in an
    // ethereal translucent cyan sword spirit aura.
    const cloudWhiteMat = std('#d8e6f5', { roughness: 0.58, metalness: 0.06, side: THREE.DoubleSide }, true);
    const iceAzureMat = std('#58c4f6', { roughness: 0.36, metalness: 0.16, emissive: '#145882', emissiveIntensity: 0.28, side: THREE.DoubleSide }, true);
    const silverHairMat = std('#e4ecf5', { roughness: 0.5, flatShading: true }, true);

    // Flowing cloud-white & ice-azure hermit stole + shoulder drape
    const stoleL = createNoShadowMesh(geo(new THREE.BoxGeometry(0.11, 0.94, 0.05)), iceAzureMat, 'hermitStoleL');
    stoleL.position.set(0.12, 0.02, 0.24);
    stoleL.rotation.z = -0.06;
    const stoleR = createNoShadowMesh(geo(new THREE.BoxGeometry(0.11, 0.94, 0.05)), iceAzureMat, 'hermitStoleR');
    stoleR.position.set(-0.12, 0.02, 0.24);
    stoleR.rotation.z = 0.06;
    torso.add(stoleL, stoleR);

    const hermitCape = createNoShadowMesh(geo(new THREE.BoxGeometry(0.64, 1.06, 0.04)), cloudWhiteMat, 'hermitCape');
    hermitCape.position.set(0, -0.45, -0.19);
    hermitCape.rotation.x = 0.16;
    const hermitHem = createNoShadowMesh(geo(new THREE.BoxGeometry(0.66, 0.14, 0.05)), iceAzureMat);
    hermitHem.position.set(0, -0.92, -0.27);
    hermitHem.rotation.x = 0.16;
    const azureRibbonL = createNoShadowMesh(
      geo(makeRibbonCurve([[0.18, 0.08, -0.1], [0.46, 0.04, -0.34], [0.54, -0.46, -0.52]], 0.032, 10, 5)),
      iceAzureMat,
      'hermitRibbonL'
    );
    const azureRibbonR = createNoShadowMesh(
      geo(makeRibbonCurve([[-0.18, 0.08, -0.1], [-0.46, 0.04, -0.34], [-0.54, -0.46, -0.52]], 0.032, 10, 5)),
      iceAzureMat,
      'hermitRibbonR'
    );
    cape.add(hermitCape, hermitHem, azureRibbonL, azureRibbonR);

    // Long flowing silver hair + long silver beard & sage brows
    const hairBack = createNoShadowMesh(geo(new THREE.BoxGeometry(0.32, 0.78, 0.08)), silverHairMat, 'silverHairBack');
    hairBack.position.set(0, -0.22, -0.15);
    hairBack.rotation.x = 0.18;
    const lockL = createNoShadowMesh(geo(new THREE.ConeGeometry(0.05, 0.34, 5)), silverHairMat);
    lockL.rotation.x = Math.PI;
    lockL.position.set(0.16, -0.02, 0.04);
    const lockR = lockL.clone();
    lockR.position.x = -0.16;
    const hermitBand = createNoShadowMesh(geo(new THREE.TorusGeometry(0.198, 0.02, 6, 14)), iceAzureMat, 'hermitBand');
    hermitBand.rotation.x = Math.PI / 2;
    hermitBand.position.y = 0.14;
    const woodPin = createNoShadowMesh(geo(new THREE.CylinderGeometry(0.014, 0.014, 0.32, 6)), iceAzureMat);
    woodPin.rotation.z = Math.PI / 2;
    woodPin.position.set(0, 0.34, -0.05);

    const beardLong = createNoShadowMesh(geo(new THREE.ConeGeometry(0.115, 0.56, 7)), silverHairMat, 'silverBeard');
    beardLong.rotation.x = Math.PI + 0.16;
    beardLong.position.set(0, -0.24, 0.16);
    const mustacheL = createNoShadowMesh(geo(new THREE.ConeGeometry(0.034, 0.17, 5)), silverHairMat);
    mustacheL.position.set(0.088, -0.015, 0.162);
    mustacheL.rotation.set(0.14, 0, -0.98);
    const mustacheR = mustacheL.clone();
    mustacheR.position.x = -0.088;
    mustacheR.rotation.z = 0.98;
    head.add(hairBack, lockL, lockR, hermitBand, woodPin, beardLong, mustacheL, mustacheR);

    // Slender Huashan longsword with translucent cyan sword-spirit aura
    const bladeMat = std('#e8f8ff', { roughness: 0.14, metalness: 0.88, emissive: '#58c4f6', emissiveIntensity: 0.45 }, true);
    const spiritAuraMat = basic('#8ee4ff', {
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const spiritBrightMat = basic('#58c4f6', {
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const hilt = createNoShadowMesh(geo(new THREE.CylinderGeometry(0.024, 0.026, 0.3, 6)), std('#1e4466', {}, true));
    const guard = createNoShadowMesh(geo(new THREE.BoxGeometry(0.26, 0.036, 0.055)), std('#c8dced', { roughness: 0.25, metalness: 0.8 }, true));
    guard.position.y = 0.16;
    const blade = createNoShadowMesh(geo(new THREE.BoxGeometry(0.054, 1.44, 0.016)), bladeMat, 'huashanBlade');
    blade.position.y = 0.89;
    const tip = createNoShadowMesh(geo(new THREE.ConeGeometry(0.038, 0.2, 4)), bladeMat);
    tip.rotation.y = Math.PI / 4;
    tip.position.y = 1.71;
    const bladeAura = createNoShadowMesh(geo(new THREE.BoxGeometry(0.12, 1.56, 0.048)), spiritAuraMat, 'swordSpiritSheath');
    bladeAura.position.y = 0.94;
    const spiritCoil = createNoShadowMesh(
      geo(makeRibbonCurve([[0.09, 0.22, 0.04], [-0.11, 0.65, -0.06], [0.11, 1.12, 0.06], [-0.08, 1.58, -0.04]], 0.022, 14, 5)),
      spiritBrightMat,
      'swordSpiritCoil'
    );
    const swordTassel = createNoShadowMesh(geo(new THREE.ConeGeometry(0.028, 0.18, 5)), basic('#8ee4ff'));
    swordTassel.position.y = -0.23;
    swordTassel.rotation.x = Math.PI;

    weapon.add(hilt, guard, blade, tip, bladeAura, spiritCoil, swordTassel);
    weapon.position.set(-0.02, -0.35, 0.12);
    weapon.rotation.set(Math.PI * 0.35, 0, -0.15);
    rightArm.add(weapon);

    // Floating ethereal translucent cyan sword-spirit aura blades & ring behind shoulders
    const spiritGroup = new THREE.Group();
    spiritGroup.name = 'swordSpiritAura';
    spiritGroup.position.set(0, 1.24, -0.26);

    const spiritRing = createNoShadowMesh(geo(new THREE.TorusGeometry(0.62, 0.018, 5, 24, Math.PI * 1.45)), spiritBrightMat, 'swordSpiritRing');
    spiritGroup.add(spiritRing);

    const miniBladeGeo = geo(new THREE.ConeGeometry(0.042, 0.62, 4));
    const spiritBlades = [];
    for (let i = 0; i < 3; i++) {
      const sb = createNoShadowMesh(miniBladeGeo, i === 1 ? spiritBrightMat : spiritAuraMat, `spiritBlade_${i}`);
      sb.scale.set(0.6, 1, 0.28);
      spiritGroup.add(sb);
      spiritBlades.push(sb);
    }
    floatingProp.add(spiritGroup);

    updaters.push((t) => {
      spiritRing.rotation.z = t * 1.5;
      bladeAura.material.opacity = 0.32 + Math.sin(t * 4.2) * 0.14;
      spiritCoil.rotation.y = t * 2.6;
      azureRibbonL.rotation.z = Math.sin(t * 2.2) * 0.09;
      azureRibbonR.rotation.z = -Math.sin(t * 2.2) * 0.09;
      for (let i = 0; i < spiritBlades.length; i++) {
        const a = t * 1.35 + (i / spiritBlades.length) * Math.PI * 2;
        spiritBlades[i].position.set(Math.cos(a) * 0.62, Math.sin(a) * 0.42, Math.sin(a * 2) * 0.14);
        spiritBlades[i].rotation.z = a - Math.PI / 2;
      }
    });
  } else if (
    weaponType === 'kongming_fists' ||
    weaponType === 'twin_fists' ||
    weaponType === 'yinyang_fists' ||
    weaponType === 'urchin_fists' ||
    heroId === 'zhoubotong'
  ) {
    // 周伯通 (Playful Old Urchin): warm parchment/cream Taoist robe (#e8dec2),
    // playful indigo sash (#4f82e8), twin white-haired buns & messy white beard,
    // and dual glowing Yin-Yang qi orbs (golden-white & indigo-blue) hovering over both fists.
    const creamMat = std('#e8dec2', { roughness: 0.72, metalness: 0.04, side: THREE.DoubleSide }, true);
    const indigoMat = std('#4f82e8', { roughness: 0.48, metalness: 0.12, emissive: '#162d66', emissiveIntensity: 0.22, side: THREE.DoubleSide }, true);
    const whiteHairMat = std('#eef2f7', { roughness: 0.56, flatShading: true }, true);

    // Playful indigo Taoist sash ribbons across torso & fluttering cape tails
    const sashCross = createNoShadowMesh(geo(new THREE.BoxGeometry(0.12, 0.58, 0.44)), indigoMat, 'indigoChestSash');
    sashCross.position.set(0, 0.23, 0.03);
    sashCross.rotation.z = 0.52;
    torso.add(sashCross);

    const lapelAccent = createNoShadowMesh(geo(new THREE.TorusGeometry(0.24, 0.03, 5, 12)), creamMat);
    lapelAccent.rotation.x = Math.PI / 2;
    lapelAccent.position.y = 0.43;
    torso.add(lapelAccent);

    const tailL = createNoShadowMesh(
      geo(makeRibbonCurve([[0.15, -0.02, -0.1], [0.42, -0.14, -0.34], [0.5, -0.58, -0.26]], 0.038, 10, 5)),
      indigoMat,
      'indigoSashL'
    );
    const tailR = createNoShadowMesh(
      geo(makeRibbonCurve([[-0.15, -0.02, -0.1], [-0.42, -0.14, -0.34], [-0.5, -0.58, -0.26]], 0.038, 10, 5)),
      indigoMat,
      'indigoSashR'
    );
    cape.add(tailL, tailR);

    // Distinctive twin white-haired buns + playful indigo ties + messy white beard
    const bunGeo = geo(new THREE.SphereGeometry(0.105, 8, 6));
    const tieGeo = geo(new THREE.TorusGeometry(0.088, 0.02, 5, 10));
    const wispGeo = geo(new THREE.ConeGeometry(0.045, 0.18, 5));
    for (const sign of [1, -1]) {
      const bun = createNoShadowMesh(bunGeo, whiteHairMat, sign > 0 ? 'whiteBunL' : 'whiteBunR');
      bun.position.set(sign * 0.19, 0.25, -0.03);
      const tie = createNoShadowMesh(tieGeo, indigoMat);
      tie.position.set(sign * 0.165, 0.22, -0.03);
      tie.rotation.y = sign * 0.6;
      tie.rotation.x = 0.7;
      const wisp = createNoShadowMesh(wispGeo, whiteHairMat);
      wisp.position.set(sign * 0.24, 0.28, -0.08);
      wisp.rotation.z = -sign * 0.85;
      head.add(bun, tie, wisp);
    }

    // Fluffy messy white beard (multi-tuft urchin silhouette)
    const beardCenter = createNoShadowMesh(geo(new THREE.SphereGeometry(0.115, 7, 6)), whiteHairMat, 'messyBeard');
    beardCenter.scale.set(1.15, 1.35, 0.82);
    beardCenter.position.set(0, -0.08, 0.155);
    const beardTuftL = createNoShadowMesh(geo(new THREE.ConeGeometry(0.065, 0.22, 5)), whiteHairMat);
    beardTuftL.position.set(0.095, -0.06, 0.145);
    beardTuftL.rotation.set(0.2, 0, 2.55);
    const beardTuftR = beardTuftL.clone();
    beardTuftR.position.x = -0.095;
    beardTuftR.rotation.z = -2.55;
    const stache = createNoShadowMesh(geo(new THREE.BoxGeometry(0.22, 0.048, 0.06)), whiteHairMat);
    stache.position.set(0, 0.025, 0.175);
    head.add(beardCenter, beardTuftL, beardTuftR, stache);

    // Dual glowing Yin-Yang qi orbs hovering over left (golden-white) & right (indigo-blue) fists
    const orbCoreGeo = geo(new THREE.SphereGeometry(0.095, 9, 7));
    const orbShellGeo = geo(new THREE.SphereGeometry(0.145, 9, 7));
    const orbRingGeo = geo(new THREE.TorusGeometry(0.185, 0.02, 5, 16));

    const yangCoreMat = basic('#fff6cc', { transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, depthWrite: false });
    const yangShellMat = basic('#f5d376', { transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false });
    const yinCoreMat = basic('#a8ccff', { transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, depthWrite: false });
    const yinShellMat = basic('#4f82e8', { transparent: true, opacity: 0.52, blending: THREE.AdditiveBlending, depthWrite: false });

    const leftOrbGroup = new THREE.Group();
    leftOrbGroup.name = 'yangFistOrb';
    leftOrbGroup.position.set(0, -0.46, 0.15);
    const yangCore = createNoShadowMesh(orbCoreGeo, yangCoreMat);
    const yangShell = createNoShadowMesh(orbShellGeo, yangShellMat);
    const yangRing = createNoShadowMesh(orbRingGeo, yangShellMat);
    yangRing.rotation.x = Math.PI / 2;
    leftOrbGroup.add(yangCore, yangShell, yangRing);
    leftArm.add(leftOrbGroup);

    const rightOrbGroup = new THREE.Group();
    rightOrbGroup.name = 'yinFistOrb';
    rightOrbGroup.position.set(0, -0.46, 0.15);
    const yinCore = createNoShadowMesh(orbCoreGeo, yinCoreMat);
    const yinShell = createNoShadowMesh(orbShellGeo, yinShellMat);
    const yinRing = createNoShadowMesh(orbRingGeo, yinShellMat);
    yinRing.rotation.x = Math.PI / 2;
    rightOrbGroup.add(yinCore, yinShell, yinRing);
    rightArm.add(rightOrbGroup);

    // Floating dual Yin-Yang chase wisps in floatingProp
    const wispOrbGeo = geo(new THREE.OctahedronGeometry(0.068, 0));
    const yangWisp = createNoShadowMesh(wispOrbGeo, yangCoreMat, 'yangSpiritWisp');
    const yinWisp = createNoShadowMesh(wispOrbGeo, yinShellMat, 'yinSpiritWisp');
    floatingProp.add(yangWisp, yinWisp);

    // Forward playful balance ring in weapon group
    const twinSeal = createNoShadowMesh(geo(new THREE.TorusGeometry(0.2, 0.018, 5, 16)), basic('#f5d376', {
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }), 'twinFistsSeal');
    twinSeal.position.set(0, 0.95, 0.42);
    weapon.add(twinSeal);

    updaters.push((t) => {
      leftOrbGroup.rotation.y = t * 3.4;
      leftOrbGroup.rotation.z = t * 2.1;
      leftOrbGroup.position.y = -0.46 + Math.sin(t * 4.2) * 0.04;
      leftOrbGroup.scale.setScalar(0.95 + Math.sin(t * 3.8) * 0.12);

      rightOrbGroup.rotation.y = -t * 3.4;
      rightOrbGroup.rotation.z = -t * 2.1;
      rightOrbGroup.position.y = -0.46 + Math.cos(t * 4.2) * 0.04;
      rightOrbGroup.scale.setScalar(0.95 + Math.cos(t * 3.8) * 0.12);

      const a = t * 2.1;
      yangWisp.position.set(Math.cos(a) * 0.56, 1.05 + Math.sin(a * 2) * 0.22, Math.sin(a) * 0.56);
      yangWisp.rotation.y = t * 4.0;
      yinWisp.position.set(Math.cos(a + Math.PI) * 0.56, 1.05 - Math.sin(a * 2) * 0.22, Math.sin(a + Math.PI) * 0.56);
      yinWisp.rotation.y = -t * 4.0;

      tailL.rotation.z = Math.sin(t * 3.2) * 0.14;
      tailR.rotation.z = -Math.sin(t * 3.2) * 0.14;
      twinSeal.rotation.z = t * 2.4;
    });
  } else {
    // medicine_gourd (程靈素 / Cheng Lingsu)
    const jadePin = createNoShadowMesh(geo(new THREE.SphereGeometry(0.055, 7, 6)), std('#8cf0b4', { emissive: '#227a4d', emissiveIntensity: 0.4 }, true));
    jadePin.position.set(0.12, 0.18, -0.05);
    head.add(jadePin);

    // Golden-trimmed emerald medicine gourd
    const gourdMat = std('#3aa87c', { roughness: 0.28, metalness: 0.2, emissive: '#11543a', emissiveIntensity: 0.35 }, true);
    const bot = createNoShadowMesh(geo(new THREE.SphereGeometry(0.17, 10, 8)), gourdMat, 'medicineGourdBot');
    const top = createNoShadowMesh(geo(new THREE.SphereGeometry(0.115, 10, 8)), gourdMat, 'medicineGourdTop');
    top.position.y = 0.21;
    const belt = createNoShadowMesh(geo(new THREE.TorusGeometry(0.11, 0.02, 6, 14)), goldMat);
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.135;
    const stopper = createNoShadowMesh(geo(new THREE.CylinderGeometry(0.038, 0.03, 0.09, 6)), goldMat);
    stopper.position.y = 0.34;
    const mouthGlow = createNoShadowMesh(geo(new THREE.SphereGeometry(0.055, 8, 6)), basic('#9effc4', {
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    mouthGlow.position.y = 0.4;

    weapon.add(bot, top, belt, stopper, mouthGlow);
    weapon.position.set(0.02, -0.34, 0.18);
    weapon.rotation.x = 0.28;
    rightArm.add(weapon);

    // Herbal sash scarf
    const scarf = createNoShadowMesh(
      makeRibbonCurve([[0.15, 0.05, -0.14], [0.22, -0.25, -0.32], [0.16, -0.58, -0.26]], 0.034, 8, 5),
      std('#9ff0bd', { roughness: 0.5, side: THREE.DoubleSide }, true)
    );
    cape.add(scarf);

    // Floating lotus sparks orbiting around her
    const sparkGeo = geo(new THREE.OctahedronGeometry(0.048, 0));
    const sparkMat = basic('#9effc9', {
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sparks = [];
    for (let i = 0; i < 6; i++) {
      const sp = createNoShadowMesh(sparkGeo, sparkMat);
      floatingProp.add(sp);
      sparks.push(sp);
    }

    updaters.push((t) => {
      mouthGlow.scale.setScalar(0.85 + Math.sin(t * 3.4) * 0.22);
      for (let i = 0; i < sparks.length; i++) {
        const a = t * 1.1 + (i / sparks.length) * Math.PI * 2;
        const cycle = (t * 0.45 + i / sparks.length) % 1;
        sparks[i].position.set(Math.cos(a) * 0.52, 0.28 + cycle * 1.35, Math.sin(a) * 0.52);
        sparks[i].rotation.y = t * 2.5 + i;
        sparks[i].scale.setScalar(0.55 + Math.sin(cycle * Math.PI) * 0.75);
      }
    });
  }

  return updaters;
}

export function createHeroModel(heroDef = {}, side = 'player', options = {}) {
  const ctx = trackBuilder();
  const { geo, std, basic } = ctx;

  const heroId = heroDef.id || 'guojing';
  const heroFallbackColors = heroId === 'saodiseng'
    ? { primary: '#7e7971', accent: '#c88b32', trim: '#d8ccb8', aura: '#ffd866' }
    : heroId === 'fengqingyang'
      ? { primary: '#d8e6f5', accent: '#58c4f6', trim: '#f2f9ff', aura: '#8ee4ff' }
      : heroId === 'zhoubotong'
        ? { primary: '#e8dec2', accent: '#4f82e8', trim: '#f7f2e3', aura: '#f5d376' }
        : null;
  const colors = { ...DEFAULT_COLORS, ...(heroFallbackColors || {}), ...(heroDef.colors || {}) };
  const weaponType = heroDef.weapon || 'qingfeng_sword';

  const isHeavy = heroId === 'guojing' || heroId === 'yangguo' || heroId === 'qiaofeng';
  const isTall = heroId === 'zhangsanfeng' || heroId === 'fengqingyang';
  const isAerial = heroId === 'xiaolongnv' || weaponType === 'silk_ribbons';
  const isFemale = heroId === 'xiaolongnv' || heroId === 'huangrong' || heroId === 'chenglingsu';
  const baseY = isAerial ? 0.28 : 0;

  const root = new THREE.Group();
  root.name = 'root';
  root.userData.heroId = heroId;
  root.userData.side = side;

  // Ground contact shadow (always stays at ground y = 0.015 regardless of hover!)
  const shadowGeo = geo(new THREE.PlaneGeometry(1.42, 1.42));
  const shadowMat = new THREE.MeshBasicMaterial({
    map: createContactShadowTexture(),
    transparent: true,
    opacity: isAerial ? 0.55 : 0.78,
    depthWrite: false,
  });
  ctx.mat(shadowMat, false);
  const contactShadow = createNoShadowMesh(shadowGeo, shadowMat, 'contactShadow');
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.015;
  root.add(contactShadow);

  // Team ring + selection/highlight halo on ground
  const auraRing = new THREE.Group();
  auraRing.name = 'auraRing';
  auraRing.position.y = 0.03;

  const primaryTeamColor = side === 'player' ? '#47c4ff' : '#ff4d6d';
  const accentTeamColor = side === 'player' ? '#f5c555' : '#ff94a8';

  const teamRingMat = basic(primaryTeamColor, {
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const teamRing = createNoShadowMesh(geo(new THREE.RingGeometry(0.56, 0.66, 28)), teamRingMat, 'teamRing');
  teamRing.rotation.x = -Math.PI / 2;
  auraRing.add(teamRing);

  const outerAccentMat = basic(accentTeamColor, {
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const outerAccent = createNoShadowMesh(geo(new THREE.RingGeometry(0.69, 0.73, 28)), outerAccentMat, 'teamAccentRing');
  outerAccent.rotation.x = -Math.PI / 2;
  auraRing.add(outerAccent);

  const highlightMat = basic(side === 'player' ? '#ffe066' : '#ff6b8b', {
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const highlightRing = createNoShadowMesh(geo(new THREE.RingGeometry(0.46, 0.82, 28)), highlightMat, 'highlightRing');
  highlightRing.rotation.x = -Math.PI / 2;
  highlightRing.position.y = 0.008;
  auraRing.add(highlightRing);

  root.add(auraRing);

  // Body pivot (scales/moves with breathing, hover, lunge, defeated collapse)
  const body = new THREE.Group();
  body.name = 'body';
  body.position.y = baseY;
  root.add(body);

  const robeMat = std(colors.primary, { roughness: 0.74, metalness: 0.06, flatShading: true }, true);
  const trimMat = std(colors.trim, { roughness: 0.68, metalness: 0.08, flatShading: true }, true);
  const accentMat = std(colors.accent, { roughness: 0.42, metalness: 0.35, flatShading: true }, true);
  const skinMat = std('#f0ccb0', { roughness: 0.62, metalness: 0.02, flatShading: false }, true);
  const isSilverHair = heroId === 'zhangsanfeng' || heroId === 'fengqingyang' || heroId === 'zhoubotong' || heroId === 'saodiseng';
  const hairMat = std(isSilverHair ? '#e2eaf2' : heroId === 'yangguo' ? '#1c1d24' : '#18141c', { roughness: 0.6, flatShading: true }, true);
  const bootMat = std('#232028', { roughness: 0.8 }, true);

  // Articulated hip-pivoted legs (thigh/shin + wrap + boot) so heroes walk, lunge, kick & dash!
  const legUpperGeo = geo(new THREE.CylinderGeometry(0.082, 0.068, 0.44, 7));
  const legWrapGeo = geo(new THREE.CylinderGeometry(0.072, 0.064, 0.14, 7));
  const bootGeo = geo(new THREE.BoxGeometry(0.15, 0.13, 0.27));
  const trouserMat = std('#1e222e', { roughness: 0.82 }, true);

  const leftLeg = new THREE.Group();
  leftLeg.name = 'leftLeg';
  leftLeg.position.set(0.15, 0.52, 0);
  const shinL = createNoShadowMesh(legUpperGeo, trouserMat, 'shinL');
  shinL.position.y = -0.22;
  const wrapL = createNoShadowMesh(legWrapGeo, trimMat);
  wrapL.position.y = -0.36;
  const bootL = createNoShadowMesh(bootGeo, bootMat, 'bootL');
  bootL.position.set(0, -0.45, 0.06);
  leftLeg.add(shinL, wrapL, bootL);

  const rightLeg = new THREE.Group();
  rightLeg.name = 'rightLeg';
  rightLeg.position.set(-0.15, 0.52, 0);
  const shinR = createNoShadowMesh(legUpperGeo, trouserMat, 'shinR');
  shinR.position.y = -0.22;
  const wrapR = createNoShadowMesh(legWrapGeo, trimMat);
  wrapR.position.y = -0.36;
  const bootR = createNoShadowMesh(bootGeo, bootMat, 'bootR');
  bootR.position.set(0, -0.45, 0.06);
  rightLeg.add(shinR, wrapR, bootR);

  body.add(leftLeg, rightLeg);

  // Flared Wuxia martial robe skirt (open hem pivot so moving legs & kicks read clearly)
  const skirtPivot = new THREE.Group();
  skirtPivot.name = 'skirtPivot';
  skirtPivot.position.y = 0.82;
  body.add(skirtPivot);

  const skirtRadiusBot = isFemale ? 0.45 : isHeavy ? 0.40 : 0.38;
  const skirt = createNoShadowMesh(
    geo(new THREE.CylinderGeometry(0.24, skirtRadiusBot, 0.58, 8, 1, true)),
    robeMat,
    'skirt'
  );
  skirt.material.side = THREE.DoubleSide;
  skirt.position.y = -0.29;
  skirtPivot.add(skirt);

  // Hem band & front robe panel trim
  const hem = createNoShadowMesh(
    geo(new THREE.CylinderGeometry(skirtRadiusBot * 0.96, skirtRadiusBot * 1.03, 0.08, 8, 1, true)),
    trimMat,
    'robeHem'
  );
  hem.material.side = THREE.DoubleSide;
  hem.position.y = -0.56;
  skirtPivot.add(hem);

  const frontTabard = createNoShadowMesh(geo(new THREE.BoxGeometry(0.2, 0.56, 0.05)), accentMat, 'frontTabard');
  frontTabard.position.set(0, -0.30, 0.28);
  frontTabard.rotation.x = -0.24;
  skirtPivot.add(frontTabard);

  // Sculpted upper torso group
  const torso = new THREE.Group();
  torso.name = 'torso';
  torso.position.y = 0.84;
  body.add(torso);

  const torsoW = isHeavy ? 0.56 : isFemale ? 0.42 : 0.48;
  const chestH = isTall ? 0.54 : 0.48;
  const chest = createNoShadowMesh(
    geo(new THREE.CylinderGeometry(torsoW * 0.58, 0.25, chestH, 8)),
    robeMat,
    'chest'
  );
  chest.position.y = isTall ? 0.25 : 0.22;
  torso.add(chest);

  // Crossed martial lapel collar (交領)
  const lapelL = createNoShadowMesh(geo(new THREE.BoxGeometry(0.08, 0.34, 0.07)), trimMat);
  lapelL.position.set(0.09, isTall ? 0.3 : 0.27, 0.22);
  lapelL.rotation.z = -0.52;
  const lapelR = createNoShadowMesh(geo(new THREE.BoxGeometry(0.08, 0.34, 0.07)), trimMat);
  lapelR.position.set(-0.09, isTall ? 0.3 : 0.27, 0.22);
  lapelR.rotation.z = 0.52;
  torso.add(lapelL, lapelR);

  // Wide cloth waist sash + buckle
  const sash = createNoShadowMesh(geo(new THREE.CylinderGeometry(0.275, 0.27, 0.14, 8)), accentMat, 'waistSash');
  sash.position.y = 0.02;
  torso.add(sash);
  const buckle = createNoShadowMesh(geo(new THREE.BoxGeometry(0.14, 0.1, 0.07)), std('#f2cf66', { roughness: 0.25, metalness: 0.72 }, true));
  buckle.position.set(0, 0.02, 0.26);
  torso.add(buckle);

  // Head pivot at neck
  const head = new THREE.Group();
  head.name = 'head';
  head.position.y = isTall ? 1.44 : 1.38;
  body.add(head);

  const neck = createNoShadowMesh(geo(new THREE.CylinderGeometry(0.08, 0.1, 0.14, 8)), skinMat);
  neck.position.y = -0.02;
  head.add(neck);

  const headSphere = createNoShadowMesh(geo(new THREE.SphereGeometry(0.195, 12, 10)), skinMat, 'headSphere');
  headSphere.scale.set(0.95, 1.04, 0.96);
  headSphere.position.y = 0.12;
  head.add(headSphere);

  // Minimalist crisp Wuxia eyes & brows facing +Z
  const eyeMat = basic('#191722');
  const eyeGeo = geo(new THREE.BoxGeometry(0.044, 0.028, 0.022));
  const eyeL = createNoShadowMesh(eyeGeo, eyeMat);
  eyeL.position.set(0.068, 0.12, 0.175);
  const eyeR = createNoShadowMesh(eyeGeo, eyeMat);
  eyeR.position.set(-0.068, 0.12, 0.175);
  head.add(eyeL, eyeR);

  const browGeo = geo(new THREE.BoxGeometry(0.068, 0.018, 0.02));
  const browL = createNoShadowMesh(browGeo, hairMat);
  browL.position.set(0.072, 0.162, 0.175);
  browL.rotation.z = isHeavy ? -0.2 : (heroId === 'weixiaobao' || heroId === 'zhoubotong') ? 0.18 : 0.08;
  const browR = createNoShadowMesh(browGeo, hairMat);
  browR.position.set(-0.072, 0.162, 0.175);
  browR.rotation.z = isHeavy ? 0.2 : (heroId === 'weixiaobao' || heroId === 'zhoubotong') ? -0.18 : -0.08;
  head.add(browL, browR);

  // Stylized hair cap & topknot (omitted for shaved Shaolin monk saodiseng)
  if (heroId !== 'saodiseng') {
    const hairCap = createNoShadowMesh(
      geo(new THREE.SphereGeometry(0.21, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62)),
      hairMat,
      'hairCap'
    );
    hairCap.position.set(0, 0.145, -0.018);
    hairCap.rotation.x = -0.2;
    head.add(hairCap);
  }

  if (
    (!isFemale || heroId === 'chenglingsu') &&
    heroId !== 'weixiaobao' &&
    heroId !== 'saodiseng' &&
    heroId !== 'zhoubotong'
  ) {
    const topknot = createNoShadowMesh(geo(new THREE.CylinderGeometry(0.065, 0.085, 0.14, 7)), hairMat, 'topknot');
    topknot.position.set(0, 0.34, -0.05);
    head.add(topknot);
  }

  // Arms pivoted at shoulders with billowing wide martial sleeves
  const shoulderY = isTall ? 1.26 : 1.21;
  const leftArm = new THREE.Group();
  leftArm.name = 'leftArm';
  leftArm.position.set(torsoW * 0.56, shoulderY, 0);
  body.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.name = 'rightArm';
  rightArm.position.set(-torsoW * 0.56, shoulderY, 0);
  body.add(rightArm);

  const sleeveGeo = geo(new THREE.CylinderGeometry(0.09, 0.145, 0.38, 7));
  const handGeo = geo(new THREE.SphereGeometry(0.075, 7, 6));
  const bracerGeo = geo(new THREE.CylinderGeometry(0.078, 0.072, 0.12, 7));

  const sleeveL = createNoShadowMesh(sleeveGeo, robeMat, 'leftSleeve');
  sleeveL.position.y = -0.17;
  const bracerL = createNoShadowMesh(bracerGeo, accentMat);
  bracerL.position.y = -0.34;
  const handL = createNoShadowMesh(handGeo, skinMat);
  handL.position.y = -0.42;
  leftArm.add(sleeveL, bracerL, handL);

  if (heroId === 'yangguo') {
    // Signature empty pinned right sleeve for Yang Guo (still valid rightArm group!)
    const pinnedSleeve = createNoShadowMesh(geo(new THREE.CylinderGeometry(0.088, 0.06, 0.24, 6)), robeMat, 'pinnedSleeve');
    pinnedSleeve.position.set(0.02, -0.12, 0.04);
    pinnedSleeve.rotation.z = 0.28;
    rightArm.add(pinnedSleeve);
  } else {
    const sleeveR = createNoShadowMesh(sleeveGeo, robeMat, 'rightSleeve');
    sleeveR.position.y = -0.17;
    const bracerR = createNoShadowMesh(bracerGeo, accentMat);
    bracerR.position.y = -0.34;
    const handR = createNoShadowMesh(handGeo, skinMat);
    handR.position.y = -0.42;
    rightArm.add(sleeveR, bracerR, handR);
  }

  // Cape / flowing ribbon pivot behind upper shoulders
  const cape = new THREE.Group();
  cape.name = 'cape';
  cape.position.set(0, 1.24, -0.12);
  body.add(cape);

  // Weapon & Floating Prop named groups
  const weapon = new THREE.Group();
  weapon.name = 'weapon';

  const floatingProp = new THREE.Group();
  floatingProp.name = 'floatingProp';
  body.add(floatingProp);

  // Build hero-specific iconic weapon, cape & aura props
  const propUpdaters = buildWeaponAndProps(ctx, heroId, weaponType, colors, {
    head,
    torso,
    leftArm,
    rightArm,
    weapon,
    cape,
    floatingProp,
    body,
  });

  // Ensure weapon is always attached somewhere under root (fallback if gauntlet/taiji attached directly)
  if (!weapon.parent) {
    body.add(weapon);
  }

  // ── HD-2D Vanillaware Illustrated Standee Assembly (default visual style) ──
  const standeeGroup = new THREE.Group();
  standeeGroup.name = 'hd2dStandee';
  // Counter-rotate root.rotation.y (±PI/2) so portrait faces camera (+Z) with a slight heroic 3/4 inward angle
  standeeGroup.rotation.y = side === 'player' ? -Math.PI / 2 + 0.14 : Math.PI / 2 - 0.14;
  body.add(standeeGroup);

  const standeeTex = loadStandeeTexture(heroId);
  const standeeW = 1.72;
  const standeeH = 2.29;
  const standeeGeo = geo(new THREE.PlaneGeometry(standeeW, standeeH));
  const standeeMat = new THREE.MeshBasicMaterial({
    map: standeeTex,
    color: new THREE.Color('#ffffff'),
    transparent: true,
    opacity: 1,
    alphaTest: 0.04,
    side: THREE.DoubleSide,
  });
  ctx.mat(standeeMat, false);
  const standeePlane = createNoShadowMesh(standeeGeo, standeeMat, 'standeeArt');
  standeePlane.position.set(0, standeeH * 0.5 + 0.08, 0);
  if (side === 'enemy') {
    standeePlane.scale.x = -1;
  }
  standeeGroup.add(standeePlane);

  // Luminous soft backing aura behind the arched portrait (imperial gold vs crimson-rose faction tint)
  const backGlowColor = side === 'enemy' ? '#ff4f6d' : (colors.accent || '#f0c25c');
  const backGlowMat = new THREE.MeshBasicMaterial({
    map: createGlowDotTexture(),
    color: new THREE.Color(backGlowColor),
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  ctx.mat(backGlowMat, false);
  const backGlowPlane = createNoShadowMesh(
    geo(new THREE.PlaneGeometry(standeeW * 1.38, standeeH * 1.18)),
    backGlowMat,
    'standeeAuraGlow'
  );
  backGlowPlane.position.set(0, standeeH * 0.5 + 0.08, -0.05);
  standeeGroup.add(backGlowPlane);

  // Crisp additive hit/evade flash card in front of the portrait
  const flashOverlayMat = new THREE.MeshBasicMaterial({
    map: standeeTex,
    color: new THREE.Color('#ffffff'),
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  ctx.mat(flashOverlayMat, false);
  const flashOverlayPlane = createNoShadowMesh(standeeGeo, flashOverlayMat, 'standeeHitFlash');
  flashOverlayPlane.position.set(0, standeeH * 0.5 + 0.08, 0.02);
  if (side === 'enemy') {
    flashOverlayPlane.scale.x = -1;
  }
  standeeGroup.add(flashOverlayPlane);

  // ── 3D Kinetic Weapon Slash Arc & Palm Qi Wave (synced to martial strikes) ──
  const slashGroup = new THREE.Group();
  slashGroup.name = 'martialSlashVfx';
  slashGroup.position.set(0, 1.05, 0.32);
  slashGroup.visible = false;
  body.add(slashGroup);

  const slashTint = new THREE.Color(colors.aura || colors.accent || '#72e2ff');
  const slashOuterMat = basic(slashTint, {
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const slashCoreMat = basic('#ffffff', {
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const slashOuter = createNoShadowMesh(
    geo(new THREE.RingGeometry(0.52, 1.56, 26, 1, -Math.PI * 0.68, Math.PI * 1.32)),
    slashOuterMat,
    'slashOuterArc'
  );
  const slashCore = createNoShadowMesh(
    geo(new THREE.RingGeometry(1.16, 1.48, 26, 1, -Math.PI * 0.56, Math.PI * 1.1)),
    slashCoreMat,
    'slashCoreArc'
  );
  slashOuter.rotation.x = Math.PI * 0.42;
  slashCore.rotation.x = Math.PI * 0.42;
  slashGroup.add(slashOuter, slashCore);

  const palmWaveMat = basic(slashTint, {
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const palmWaveRing = createNoShadowMesh(
    geo(new THREE.TorusGeometry(0.54, 0.055, 8, 24)),
    palmWaveMat,
    'palmQiWave'
  );
  palmWaveRing.position.set(0, 0.04, 0.28);
  slashGroup.add(palmWaveRing);

  // Determine hero fighting archetype for distinct martial choreography
  const archetype =
    heroId === 'yangguo'
      ? 'greatsword'
      : heroId === 'linghuchong' || heroId === 'fengqingyang' || heroId === 'xiaolongnv'
        ? 'sword'
        : heroId === 'huangrong'
          ? 'staff'
          : heroId === 'dongfang' || heroId === 'weixiaobao'
            ? 'needle'
            : heroId === 'duanyu' || heroId === 'chenglingsu'
              ? 'meridian'
              : 'palm';

  const baseWeaponRot = weapon.rotation.clone();

  // Pose & visual style state machine (default: articulated 3D martial fighter!)
  let visualStyle = options.visualStyle === 'standee' ? 'standee' : 'model';
  let currentPose = 'idle';
  let poseTimer = 0;
  let poseDuration = 0.45;
  let moving = false;
  let movingForward = true;
  let defeated = false;
  let selected = false;
  let highlighted = false;
  let flashTimer = 0;
  let phaseOffset = (heroId.charCodeAt(0) * 1.37 + (side === 'enemy' ? 2.1 : 0)) % (Math.PI * 2);
  let lastWorldPos = new THREE.Vector3();

  function applyVisualStyleVisibility() {
    const isStandee = visualStyle === 'standee';
    for (const child of body.children) {
      if (child === standeeGroup) {
        child.visible = isStandee;
      } else if (child === floatingProp) {
        child.visible = !defeated;
      } else if (child === slashGroup) {
        child.visible = false;
      } else {
        child.visible = !isStandee;
      }
    }
    // Give articulated 3D martial fighters commanding diorama scale
    body.scale.setScalar(isStandee ? 1.0 : 1.18);
  }

  function setVisualStyle(nextStyle) {
    visualStyle = nextStyle === 'standee' ? 'standee' : 'model';
    applyVisualStyleVisibility();
  }

  function setMoving(isMoving, forward = true) {
    moving = Boolean(isMoving);
    movingForward = Boolean(forward);
  }

  // Distinct combat-ready resting arm & leg angles per martial archetype
  const restLeftRotX =
    archetype === 'greatsword' ? -0.68
      : archetype === 'sword' ? -0.45
        : archetype === 'palm' ? -0.62
          : archetype === 'staff' ? -0.52
            : -0.32;
  const restRightRotX =
    archetype === 'greatsword' ? -0.05
      : archetype === 'sword' ? -0.78
        : archetype === 'palm' ? -0.34
          : archetype === 'staff' ? -0.66
            : -0.42;

  function triggerPose(poseName, duration = 0.45) {
    const next = poseName || 'idle';
    if (next === 'defeated') {
      defeated = true;
      moving = false;
      currentPose = 'defeated';
      poseTimer = 0;
      poseDuration = 0.6;
      return;
    }
    if (defeated && next !== 'idle') return;
    currentPose = next;
    poseTimer = 0;
    poseDuration = Math.max(0.18, duration);

    if (next === 'hit') {
      flashTimer = 0.24;
    } else if (next === 'evade') {
      flashTimer = 0.16;
    }
  }

  function setSelected(flag) {
    selected = Boolean(flag);
  }

  function setHighlighted(flag) {
    highlighted = Boolean(flag);
  }

  function setDefeated(flag) {
    const wasDefeated = defeated || currentPose === 'defeated';
    defeated = Boolean(flag);
    if (defeated) {
      moving = false;
      currentPose = 'defeated';
      poseTimer = 0.6;
    } else if (wasDefeated) {
      currentPose = 'idle';
      poseTimer = 0;
      flashTimer = 0;
      moving = false;
      root.visible = true;
      body.visible = true;
      floatingProp.visible = true;
      body.position.set(0, baseY, 0);
      body.rotation.set(0, 0, 0);
      torso.rotation.set(0, 0, 0);
      head.rotation.set(0, 0, 0);
      leftArm.rotation.set(restLeftRotX, 0, 0.22);
      rightArm.rotation.set(restRightRotX, 0, -0.22);
      leftLeg.rotation.set(0.16, 0, 0);
      rightLeg.rotation.set(-0.18, 0, 0);
      skirtPivot.rotation.set(0, 0, 0);
      cape.rotation.set(0.08, 0, 0);
      weapon.rotation.copy(baseWeaponRot);
      slashGroup.visible = false;
      standeeMat.color.set('#ffffff');
      standeeMat.opacity = 1;
      flashOverlayMat.opacity = 0;
      standeeGroup.rotation.x = 0;
      standeeGroup.scale.set(1, 1, 1);
      shadowMat.opacity = isAerial ? 0.55 : 0.78;
      teamRingMat.opacity = selected ? 0.98 : highlighted ? 0.9 : 0.68;
      outerAccentMat.opacity = selected || highlighted ? 0.85 : 0.38;
      for (const entry of ctx.flashMaterials) {
        entry.material.emissive.copy(entry.baseEmissive);
        entry.material.emissiveIntensity = entry.baseIntensity;
        entry.material.opacity = entry.baseOpacity;
      }
      applyVisualStyleVisibility();
    }
  }

  function resetPose() {
    if (!defeated) {
      currentPose = 'idle';
      poseTimer = 0;
    }
    moving = false;
    body.position.set(0, baseY, 0);
    body.rotation.set(0, 0, 0);
    torso.rotation.set(0, 0, 0);
    head.rotation.set(0, 0, 0);
    leftArm.rotation.set(restLeftRotX, 0, 0.22);
    rightArm.rotation.set(restRightRotX, 0, -0.22);
    leftLeg.rotation.set(0.16, 0, 0);
    rightLeg.rotation.set(-0.18, 0, 0);
    skirtPivot.rotation.set(0, 0, 0);
    weapon.rotation.copy(baseWeaponRot);
    slashGroup.visible = false;
    standeeGroup.rotation.x = 0;
    standeeGroup.scale.set(1, 1, 1);
    flashTimer = 0;
    applyVisualStyleVisibility();
  }

  function update(dt, time = 0) {
    const safeDt = Math.min(Math.max(dt || 0, 0), 0.1);
    const t = time + phaseOffset;

    if (currentPose !== 'idle' && currentPose !== 'defeated' && currentPose !== 'victory') {
      poseTimer += safeDt;
      if (poseTimer >= poseDuration) {
        currentPose = 'idle';
        poseTimer = 0;
      }
    } else if (currentPose === 'defeated') {
      poseTimer = Math.min(poseTimer + safeDt, 0.6);
    }

    const p = Math.min(1, poseDuration > 0 ? poseTimer / poseDuration : 1);
    const breathe = Math.sin(t * 2.8) * 0.045;
    const sway = Math.sin(t * 1.65);
    const hover = isAerial ? Math.sin(t * 2.4) * 0.13 : 0;

    // Default living martial-arts combat idle stance (breathing, weight-shift, poised limbs)
    let bY = baseY + breathe + hover;
    let bZ = sway * 0.03;
    let bX = 0;
    let bRotX = archetype === 'palm' ? 0.08 : 0.05;
    let bRotY = (archetype === 'sword' ? -0.24 : archetype === 'greatsword' ? 0.26 : -0.14) + sway * 0.07;
    let bRotZ = sway * 0.03;
    let torsoRotX = Math.sin(t * 2.8) * 0.04;
    let torsoRotY = sway * 0.08;
    let lArmX = restLeftRotX + Math.sin(t * 2.8) * 0.14;
    let lArmZ = (archetype === 'sword' ? 0.42 : 0.24) + Math.sin(t * 2.1) * 0.07;
    let rArmX = restRightRotX - Math.sin(t * 2.8) * 0.14;
    let rArmZ = (archetype === 'sword' ? -0.28 : -0.24) - Math.cos(t * 2.1) * 0.07;
    let lLegX = 0.22 + Math.sin(t * 2.8) * 0.06;
    let rLegX = -0.24 - Math.sin(t * 2.8) * 0.06;
    let skirtRotX = -0.06 + Math.sin(t * 2.8) * 0.05;
    let hRotX = -0.04 + Math.sin(t * 1.9) * 0.05;
    let hRotY = -bRotY * 0.65;
    let capeRotX = 0.14 + Math.sin(t * 3.6) * 0.13;
    let wpnSpinZ = 0;
    let wpnPitchX = 0;
    let slashActive = false;
    let slashAlpha = 0;
    let slashRotZ = 0;
    let slashTiltX = Math.PI * 0.42;
    let slashScale = 1;
    let palmWaveAlpha = 0;
    let palmWaveScale = 0.6;
    let palmWaveZ = 0.3;

    let standeeScaleX = 1;
    let standeeScaleY = 1 + Math.sin(t * 2.4) * 0.016;
    let standeeTiltX = 0;

    // Sprint / Qinggong Dash Stride overlay when moving across the battlefield
    if (moving && !defeated && (currentPose === 'idle' || currentPose === 'guard')) {
      const stride = Math.sin(t * 26);
      const dirSign = movingForward ? 1 : -1;
      bY += Math.abs(Math.cos(t * 26)) * (isAerial ? 0.12 : 0.18);
      bRotX = movingForward ? 0.36 : -0.24;
      torsoRotX = movingForward ? 0.24 : -0.14;
      bRotY = stride * 0.14;
      if (isAerial) {
        lLegX = -0.35;
        rLegX = -0.55;
      } else {
        lLegX = stride * 0.88 * dirSign;
        rLegX = -stride * 0.88 * dirSign;
      }
      lArmX = -0.35 - stride * 0.65 * dirSign;
      rArmX = -0.35 + stride * 0.65 * dirSign;
      lArmZ = 0.38;
      rArmZ = -0.38;
      skirtRotX = movingForward ? 0.32 : -0.24;
      capeRotX = movingForward ? 0.88 + Math.sin(t * 28) * 0.14 : -0.15;
    }

    if (currentPose === 'attack' || currentPose === 'heavy' || currentPose === 'ultimate') {
      const isHeavyHit = currentPose === 'heavy';
      const isUlt = currentPose === 'ultimate';
      // Crisp 3-stage martial arts curve: coil (0..0.24) -> whip strike (0.24..0.68) -> settle (0.68..1)
      let swing;
      if (p < 0.24) {
        swing = -Math.sin((p / 0.24) * Math.PI * 0.5);
      } else if (p < 0.72) {
        swing = Math.sin(((p - 0.24) / 0.48) * Math.PI);
      } else {
        swing = Math.sin(((1 - p) / 0.28) * Math.PI * 0.5) * 0.15;
      }
      const strikeEnv = p >= 0.20 && p <= 0.74 ? Math.sin(((p - 0.20) / 0.54) * Math.PI) : 0;
      const amp = isUlt ? 1.38 : isHeavyHit ? 1.18 : 1.0;

      bZ = swing * 0.58 * amp;
      bY += (isUlt ? Math.sin(p * Math.PI) * 0.92 : isHeavyHit ? Math.sin(p * Math.PI) * 0.42 : Math.max(0, swing) * 0.18);
      lLegX = swing > 0 ? 0.78 * swing : -0.35 * -swing;
      rLegX = swing > 0 ? -0.68 * swing : 0.42 * -swing;
      skirtRotX = 0.22 * swing;
      capeRotX = 0.48 + Math.abs(swing) * 0.48;
      standeeScaleX = 1 + Math.max(0, swing) * 0.12;
      standeeScaleY = 1 + Math.max(0, swing) * 0.09;

      if (archetype === 'greatsword') {
        // Yang Guo: heavy overhead cleave with giant iron slab
        bRotX = swing * 0.46;
        bRotY = isUlt ? p * Math.PI * 2 : 0.48 - swing * 1.15;
        torsoRotY = 0.35 - swing * 0.85;
        lArmX = p < 0.28 ? -2.75 * (p / 0.28) : -2.75 + ((p - 0.28) / 0.72) * 3.1;
        lArmZ = 0.45 * (1 - swing);
        wpnPitchX = swing * 0.75;
        slashActive = strikeEnv > 0.04;
        slashAlpha = strikeEnv * 0.96;
        slashTiltX = 0.18;
        slashRotZ = -1.1 + p * 3.4;
        slashScale = 1.25 * amp;
      } else if (archetype === 'sword') {
        // Linghu Chong / Feng Qingyang / Xiaolongnv: lightning cross-slash + whirlwind spin
        bRotX = 0.28 * swing;
        bRotY = isUlt ? p * Math.PI * 4 : -0.55 + swing * 1.45;
        torsoRotY = -0.35 + swing * 0.95;
        rArmX = -2.35 * swing + restRightRotX;
        rArmZ = -0.95 * swing - 0.2;
        lArmX = 0.65 * swing - 0.35;
        lArmZ = 0.75;
        wpnSpinZ = swing * 1.35;
        slashActive = strikeEnv > 0.04;
        slashAlpha = strikeEnv * 0.95;
        slashTiltX = Math.PI * 0.44 + Math.sin(p * 6) * 0.22;
        slashRotZ = -1.6 + p * 5.2;
        slashScale = 1.12 * amp;
      } else if (archetype === 'staff') {
        // Huang Rong: nimble hop + spinning Dog-Beating Staff twirl & thrust
        bY += Math.sin(p * Math.PI) * 0.34;
        bRotX = 0.24 * swing;
        bRotY = isUlt ? p * Math.PI * 2 : -0.4 + swing * 1.1;
        rArmX = -1.95 * swing + restRightRotX;
        rArmZ = -0.55 * swing;
        lArmX = -1.25 * swing;
        wpnSpinZ = p * Math.PI * 4;
        slashActive = strikeEnv > 0.04;
        slashAlpha = strikeEnv * 0.9;
        slashTiltX = Math.PI * 0.48;
        slashRotZ = p * 8.5;
        slashScale = 1.05 * amp;
      } else if (archetype === 'needle') {
        // Dongfang / Wei Xiaobao: phantom twirl + wide fan-arm volley
        bY += Math.sin(p * Math.PI) * 0.45;
        bRotY = p * Math.PI * (isUlt ? 4 : 2);
        rArmX = -1.65 * swing;
        rArmZ = -1.25 * Math.max(0.2, strikeEnv);
        lArmX = -1.65 * swing;
        lArmZ = 1.25 * Math.max(0.2, strikeEnv);
        slashActive = strikeEnv > 0.04;
        slashAlpha = strikeEnv * 0.95;
        slashTiltX = Math.PI * 0.5;
        slashRotZ = p * 10.0;
        slashScale = 1.08 * amp;
      } else if (archetype === 'meridian') {
        // Duan Yu / Cheng Lingsu: graceful hover + rapid qi-finger / sleeve burst
        bY += Math.sin(p * Math.PI) * 0.28;
        const pulse = Math.sin(p * Math.PI * 3);
        rArmX = -1.55 - pulse * 0.35;
        lArmX = -1.1 + pulse * 0.25;
        bRotY = -0.25 + pulse * 0.25;
        slashActive = strikeEnv > 0.04;
        palmWaveAlpha = strikeEnv * 0.95;
        palmWaveScale = 0.55 + p * 1.45 * amp;
        palmWaveZ = 0.35 + p * 1.1;
      } else {
        // Palm / Fist Masters (Qiao Feng, Guo Jing, Zhang Wuji, Zhang Sanfeng, Saodiseng, Zhou Botong)
        bRotX = swing * 0.36;
        bRotY = isUlt ? p * Math.PI * 2 : 0.42 - swing * 0.95;
        torsoRotY = 0.38 - swing * 0.95;
        // Chamber both palms back at waist -> explosive twin-palm dragon thrust forward!
        const thrust = p < 0.24 ? -0.45 * (p / 0.24) : Math.sin(((p - 0.24) / 0.76) * Math.PI);
        rArmX = -1.78 * thrust + 0.35 * (1 - Math.max(0, thrust));
        lArmX = -1.72 * thrust + 0.35 * (1 - Math.max(0, thrust));
        rArmZ = -0.18 - Math.max(0, thrust) * 0.25;
        lArmZ = 0.18 + Math.max(0, thrust) * 0.25;
        slashActive = strikeEnv > 0.04;
        palmWaveAlpha = strikeEnv * 0.98;
        palmWaveScale = 0.55 + p * 1.65 * amp;
        palmWaveZ = 0.28 + p * 1.25;
        slashAlpha = isUlt || isHeavyHit ? strikeEnv * 0.75 : 0;
        slashTiltX = Math.PI * 0.5;
        slashRotZ = p * 5.0;
        slashScale = 1.15 * amp;
      }
    } else if (currentPose === 'cast') {
      const lift = Math.sin(p * Math.PI);
      bY += lift * 0.32;
      bRotX = -lift * 0.14;
      torsoRotY = Math.sin(p * Math.PI * 2) * 0.28;
      standeeScaleX = 1 + lift * 0.12;
      standeeScaleY = 1 + lift * 0.12;
      lArmX = -1.45 * lift + restLeftRotX;
      lArmZ = 0.85 * lift + 0.2;
      rArmX = -1.45 * lift + restRightRotX;
      rArmZ = -0.85 * lift - 0.2;
      lLegX = -0.25 * lift;
      rLegX = -0.15 * lift;
      hRotX = -lift * 0.22;
      capeRotX = 0.28 + lift * 0.45;
      slashActive = lift > 0.1;
      palmWaveAlpha = lift * 0.82;
      palmWaveScale = 0.6 + p * 1.2;
      palmWaveZ = 0.35 + p * 0.85;
    } else if (currentPose === 'guard') {
      const brace = Math.sin(Math.min(1, p * 2.4) * Math.PI * 0.5) * (1 - Math.max(0, (p - 0.72) / 0.28));
      bY -= brace * 0.14;
      bZ = -brace * 0.18;
      bRotX = brace * 0.2;
      bRotY = -0.35 * brace;
      lLegX = 0.42 * brace;
      rLegX = -0.46 * brace;
      standeeScaleX = 1 + brace * 0.06;
      standeeScaleY = 1 - brace * 0.05;
      lArmX = -1.25 * brace;
      lArmZ = -0.55 * brace;
      rArmX = -1.25 * brace;
      rArmZ = 0.55 * brace;
      capeRotX = 0.25 * brace;
    } else if (currentPose === 'hit') {
      const recoil = Math.sin(p * Math.PI);
      bZ = -recoil * 0.44;
      bY += recoil * 0.08;
      bRotX = -recoil * 0.42;
      bRotZ = Math.sin(p * Math.PI * 4) * 0.18;
      torsoRotX = -recoil * 0.24;
      lLegX = -0.38 * recoil;
      rLegX = 0.28 * recoil;
      standeeScaleX = 1 - recoil * 0.06;
      standeeScaleY = 1 + recoil * 0.06;
      lArmX = -0.75 * recoil;
      lArmZ = 0.65 * recoil;
      rArmX = -0.75 * recoil;
      rArmZ = -0.65 * recoil;
      hRotX = -0.36 * recoil;
      capeRotX = -0.22 * recoil;
    } else if (currentPose === 'evade') {
      const sidestep = Math.sin(p * Math.PI);
      bX = sidestep * 0.62;
      bY += sidestep * 0.32;
      bZ = -sidestep * 0.28;
      bRotZ = -sidestep * 0.34;
      bRotY = p * Math.PI * 2;
      lLegX = -0.45 * sidestep;
      rLegX = 0.55 * sidestep;
      capeRotX = 0.68 * sidestep;
    } else if (currentPose === 'victory') {
      const cheer = Math.abs(Math.sin(t * 4.6));
      bY += cheer * 0.2;
      bRotY = Math.sin(t * 2.3) * 0.22;
      lLegX = cheer * 0.28;
      rLegX = -cheer * 0.28;
      standeeScaleX = 1 + cheer * 0.05;
      standeeScaleY = 1 + cheer * 0.05;
      rArmX = -2.45;
      rArmZ = -0.28;
      lArmX = -2.05;
      lArmZ = 0.38;
      hRotX = -0.18;
      capeRotX = 0.32 + cheer * 0.25;
    } else if (currentPose === 'defeated') {
      const fall = Math.min(1, poseTimer / 0.48);
      const ease = 1 - Math.pow(1 - fall, 3);
      if (visualStyle === 'standee') {
        bY = THREE.MathUtils.lerp(baseY, 0.06, ease);
        standeeTiltX = -ease * 0.95;
        standeeScaleX = 1 - ease * 0.12;
        standeeScaleY = 1 - ease * 0.12;
      } else {
        bY = THREE.MathUtils.lerp(baseY, 0.22, ease);
        bRotX = -ease * (Math.PI * 0.48);
        bZ = -ease * 0.32;
        lArmZ = ease * 0.85;
        rArmZ = -ease * 0.85;
        lLegX = -ease * 0.35;
        rLegX = ease * 0.25;
      }
    }

    const damp = Math.min(1, safeDt * 22 || 1);
    body.position.x = THREE.MathUtils.lerp(body.position.x, bX, damp);
    body.position.y = THREE.MathUtils.lerp(body.position.y, bY, damp);
    body.position.z = THREE.MathUtils.lerp(body.position.z, bZ, damp);
    body.rotation.x = THREE.MathUtils.lerp(body.rotation.x, visualStyle === 'standee' ? bRotX * 0.35 : bRotX, damp);
    body.rotation.y = THREE.MathUtils.lerp(body.rotation.y, visualStyle === 'standee' ? bRotY * 0.22 : bRotY, damp);
    body.rotation.z = THREE.MathUtils.lerp(body.rotation.z, visualStyle === 'standee' ? bRotZ * 0.45 : bRotZ, damp);
    torso.rotation.x = THREE.MathUtils.lerp(torso.rotation.x, torsoRotX, damp);
    torso.rotation.y = THREE.MathUtils.lerp(torso.rotation.y, torsoRotY, damp);
    head.rotation.x = THREE.MathUtils.lerp(head.rotation.x, hRotX, damp);
    head.rotation.y = THREE.MathUtils.lerp(head.rotation.y, hRotY, damp);
    leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, lArmX, damp);
    leftArm.rotation.z = THREE.MathUtils.lerp(leftArm.rotation.z, lArmZ, damp);
    rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, rArmX, damp);
    rightArm.rotation.z = THREE.MathUtils.lerp(rightArm.rotation.z, rArmZ, damp);
    leftLeg.rotation.x = THREE.MathUtils.lerp(leftLeg.rotation.x, lLegX, damp);
    rightLeg.rotation.x = THREE.MathUtils.lerp(rightLeg.rotation.x, rLegX, damp);
    skirtPivot.rotation.x = THREE.MathUtils.lerp(skirtPivot.rotation.x, skirtRotX, damp);
    cape.rotation.x = THREE.MathUtils.lerp(cape.rotation.x, capeRotX, damp);
    weapon.rotation.x = THREE.MathUtils.lerp(weapon.rotation.x, baseWeaponRot.x + wpnPitchX, damp);
    weapon.rotation.z = THREE.MathUtils.lerp(weapon.rotation.z, baseWeaponRot.z + wpnSpinZ, damp);

    // Sync 3D Crescent Weapon Slash & Palm Qi Shockwave VFX
    if (visualStyle === 'model' && slashActive && !defeated) {
      slashGroup.visible = true;
      slashOuter.visible = slashAlpha > 0.02;
      slashCore.visible = slashAlpha > 0.02;
      slashOuterMat.opacity = slashAlpha * 0.78;
      slashCoreMat.opacity = slashAlpha * 0.95;
      slashOuter.rotation.set(slashTiltX, 0, slashRotZ);
      slashCore.rotation.set(slashTiltX, 0, slashRotZ);
      slashOuter.scale.setScalar(slashScale);
      slashCore.scale.setScalar(slashScale);

      palmWaveRing.visible = palmWaveAlpha > 0.02;
      palmWaveMat.opacity = palmWaveAlpha * 0.92;
      palmWaveRing.scale.setScalar(palmWaveScale);
      palmWaveRing.position.z = palmWaveZ;
    } else {
      slashGroup.visible = false;
    }

    // Smooth HD-2D standee breathing, glow, and defeat dimming (if user switches to standee mode)
    standeeGroup.scale.x = THREE.MathUtils.lerp(standeeGroup.scale.x, standeeScaleX, damp);
    standeeGroup.scale.y = THREE.MathUtils.lerp(standeeGroup.scale.y, standeeScaleY, damp);
    standeeGroup.rotation.x = THREE.MathUtils.lerp(standeeGroup.rotation.x, standeeTiltX, damp);
    const targetBackGlow = defeated
      ? 0.04
      : selected
        ? 0.78 + Math.sin(t * 4.6) * 0.16
        : (currentPose === 'attack' || currentPose === 'heavy' || currentPose === 'ultimate' || currentPose === 'cast')
          ? 0.85
          : highlighted
            ? 0.58
            : 0.36 + Math.sin(t * 2.2) * 0.08;
    backGlowMat.opacity = THREE.MathUtils.lerp(backGlowMat.opacity, targetBackGlow, damp);

    if (defeated) {
      standeeMat.color.setRGB(0.36, 0.36, 0.42);
      standeeMat.opacity = THREE.MathUtils.lerp(standeeMat.opacity, 0.42, damp);
    } else {
      standeeMat.color.setRGB(1, 1, 1);
      standeeMat.opacity = THREE.MathUtils.lerp(standeeMat.opacity, 1, damp);
    }

    // Update hero-specific animated props (unless defeated)
    if (!defeated) {
      for (const fn of propUpdaters) fn(t);
    }

    // Contact shadow & aura visibility
    const targetShadowOp = defeated ? 0.26 : isAerial ? 0.48 - hover * 0.4 : 0.78;
    shadowMat.opacity = THREE.MathUtils.lerp(shadowMat.opacity, targetShadowOp, damp);
    floatingProp.visible = !defeated;
    teamRingMat.opacity = defeated ? 0.18 : selected ? 0.98 : highlighted ? 0.9 : 0.68;
    outerAccentMat.opacity = defeated ? 0.08 : selected || highlighted ? 0.85 : 0.38;

    const targetHl = selected ? 0.55 + Math.sin(t * 5.0) * 0.18 : highlighted ? 0.38 : 0.0;
    highlightMat.opacity = THREE.MathUtils.lerp(highlightMat.opacity, targetHl, damp);
    highlightRing.scale.setScalar(selected ? 1.06 + Math.sin(t * 5.0) * 0.04 : 1.0);

    // Hit flash decay
    if (flashTimer > 0) {
      flashTimer = Math.max(0, flashTimer - safeDt);
      const strength = flashTimer / 0.24;
      const flashColor = currentPose === 'evade' ? new THREE.Color('#77eeff') : new THREE.Color('#ffffff');
      flashOverlayMat.color.copy(flashColor);
      flashOverlayMat.opacity = strength * 0.88;
      for (const entry of ctx.flashMaterials) {
        entry.material.emissive.copy(entry.baseEmissive).lerp(flashColor, strength * 0.88);
        entry.material.emissiveIntensity = entry.baseIntensity + strength * 1.1;
      }
    } else if (defeated) {
      flashOverlayMat.opacity = 0;
      for (const entry of ctx.flashMaterials) {
        entry.material.emissive.copy(entry.baseEmissive);
        entry.material.emissiveIntensity = entry.baseIntensity * 0.2;
      }
    } else {
      flashOverlayMat.opacity = 0;
      for (const entry of ctx.flashMaterials) {
        entry.material.emissive.copy(entry.baseEmissive);
        entry.material.emissiveIntensity = entry.baseIntensity;
      }
    }
  }

  function getHeadAnchor(target = new THREE.Vector3()) {
    root.updateMatrixWorld(true);
    lastWorldPos.setFromMatrixPosition(root.matrixWorld);
    const heightOffset = defeated ? 0.85 : baseY + (visualStyle === 'standee' ? 2.48 : 2.38);
    return target.set(lastWorldPos.x, lastWorldPos.y + heightOffset, lastWorldPos.z);
  }

  function dispose() {
    ctx.dispose();
  }

  // Apply initial resting frame cleanly
  resetPose();
  update(0, 0);

  const controller = {
    heroId,
    side,
    baseY,
    root,
    body,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    weapon,
    cape,
    auraRing,
    contactShadow,
    floatingProp,
    standeeGroup,
    slashGroup,
    update,
    triggerPose,
    setMoving,
    setSelected,
    setHighlighted,
    setDefeated,
    setVisualStyle,
    resetPose,
    getHeadAnchor,
    dispose,
  };

  root.userData.controller = controller;
  return controller;
}

export { createGlowDotTexture, createTaijiTexture, createContactShadowTexture };
