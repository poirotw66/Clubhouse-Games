import * as THREE from 'three';
import { CLASSIC_FENCES, SUNSET_FENCES } from './sunset-cup.js';

/**
 * Steeplechase hurdle obstacle manager for Royal Derby.
 * Spawns 3D hurdles along the 50m track, tracks approach timing,
 * handles clearance detection and knockdown animation.
 */
export class SteeplechaseManager {
  constructor() {
    this.hurdlePositions = CLASSIC_FENCES;
    this.hurdles = [];
    this.scene = null;
    this.particles = [];
    this.particleGroup = null;
    this.featureGroup = null;
    this.waterPool = [];
    this.mudPool = [];
    this.archPool = [];
    this.carrotPool = [];
    this.featureParticles = [];
    this.featureMats = null;
    this.hurdleHeight = 0.46;
    this.clearThreshold = 1.34;
    this._animTime = 0;
  }

  init(scene) {
    this.scene = scene;
    this.createHurdles();
    this.createCourseFeaturePools();
    this.reset();
    this.createParticleSystem();
  }

  createHurdles() {
    const postMat = new THREE.MeshStandardMaterial({ color: 0xfbf6ea, roughness: 0.55 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x123828, roughness: 0.62 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xe8bc4c,
      emissive: 0x6b4708,
      emissiveIntensity: 0.28,
      metalness: 0.78,
      roughness: 0.24,
    });
    const brushMat = new THREE.MeshStandardMaterial({ color: 0x24592f, roughness: 0.90 });
    const brushTopMat = new THREE.MeshStandardMaterial({ color: 0x3f7f3c, roughness: 0.86 });
    const takeoffMat = new THREE.MeshBasicMaterial({
      color: 0xf7d469,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const takeoffMarkerMat = new THREE.MeshStandardMaterial({
      color: 0xf4c852,
      emissive: 0x99650a,
      emissiveIntensity: 0.35,
      roughness: 0.35,
      metalness: 0.5,
    });

    // High-contrast championship striped crossbar (progressively enriched by regenerated hurdle.jpg)
    const barTex = this.createStripedTexture(256, 32);
    const barMat = new THREE.MeshStandardMaterial({
      map: barTex,
      roughness: 0.52,
      emissive: 0x261208,
      emissiveIntensity: 0.14,
    });
    if (typeof Image !== 'undefined') {
      const loader = new THREE.TextureLoader();
      loader.load('./textures/hurdle.jpg', (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(3, 1);
        barMat.map = tex;
        barMat.color.setHex(0xffffff);
        barMat.needsUpdate = true;
      }, undefined, () => {});
    }

    const ringGeo = new THREE.RingGeometry(0.45, 0.72, 24);

    this.pool = SUNSET_FENCES.map((x, idx) => {
      const group = new THREE.Group();
      group.position.set(x, 0, 0);

      // Subtle golden take-off sightline at -2.0m (center of the 1.2–2.8m perfect jump window)
      const takeoffLine = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 4.18), takeoffMat.clone());
      takeoffLine.rotation.x = -Math.PI / 2;
      takeoffLine.position.set(-2.0, 0.068, 0);
      group.add(takeoffLine);

      for (const zs of [-2.22, 2.22]) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.24, 6), takeoffMarkerMat);
        cone.position.set(-2.0, 0.14, zs);
        group.add(cone);
      }

      // Two side wings at z = -2.08 and +2.08 with heritage emerald collar & gilded finial
      const postGeo = new THREE.CylinderGeometry(0.072, 0.085, 1.12, 10);
      const collarGeo = new THREE.CylinderGeometry(0.090, 0.090, 0.16, 10);
      const capGeo = new THREE.SphereGeometry(0.098, 10, 8);

      [-2.08, 2.08].forEach(z => {
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(0, 0.56, z);
        post.castShadow = true;
        group.add(post);

        const collar = new THREE.Mesh(collarGeo, trimMat);
        collar.position.set(0, 0.90, z);
        group.add(collar);

        const cap = new THREE.Mesh(capGeo, goldMat);
        cap.position.set(0, 1.16, z);
        group.add(cap);
      });

      // Layered sculpted Derby brush hedge at the base
      const brush = new THREE.Mesh(
        new THREE.BoxGeometry(0.44, 0.28, 4.08),
        brushMat
      );
      brush.position.set(0, 0.14, 0);
      brush.castShadow = true;
      brush.receiveShadow = true;
      group.add(brush);

      // Soft shrub crown tufts along the hedge
      for (let b = -1.6; b <= 1.61; b += 0.64) {
        const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), brushTopMat);
        tuft.position.set(0, 0.26, b);
        tuft.scale.set(1.1, 0.72, 1.55);
        tuft.castShadow = true;
        group.add(tuft);
      }

      // Top knockable crossbar pivot group
      const barPivot = new THREE.Group();
      barPivot.position.set(0, this.hurdleHeight, 0);

      const crossbar = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.18, 4.16),
        barMat
      );
      crossbar.castShadow = true;
      barPivot.add(crossbar);

      // Crisp upper ivory sightline rail for unmistakable clearance readability
      const topRail = new THREE.Mesh(
        new THREE.BoxGeometry(0.15, 0.036, 4.18),
        postMat
      );
      topRail.position.y = 0.095;
      barPivot.add(topRail);

      // Center gilded championship medallion
      const plaque = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.16, 0.52),
        goldMat
      );
      barPivot.add(plaque);

      group.add(barPivot);

      // Expanding golden celebration halo ring on hurdle clear
      const flashMat = new THREE.MeshBasicMaterial({
        color: 0xffe47a,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const flashRing = new THREE.Mesh(ringGeo, flashMat);
      flashRing.rotation.y = Math.PI / 2;
      flashRing.position.set(0.05, 0.95, 0);
      flashRing.visible = false;
      group.add(flashRing);

      // Pennant flags atop the posts (Cream/Gold on left, terracotta on right)
      const flagLeft = this.createFlagMesh(0xfaf3e5);
      flagLeft.position.set(0, 1.06, -2.08);
      group.add(flagLeft);

      const flagRight = this.createFlagMesh(0xd9622b);
      flagRight.position.set(0, 1.06, 2.08);
      group.add(flagRight);

      this.scene.add(group);

      return {
        id: idx + 1,
        x,
        group,
        barPivot,
        takeoffLine,
        flashRing,
        flashAge: -1,
        cleared: false,
        hit: false,
        knockRot: 0,
        knockVel: 0,
      };
    });
  }

  createStripedTexture(w, h) {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext('2d');
    const seg = 16;
    for (let x = 0; x < w; x += seg) {
      ctx.fillStyle = (Math.floor(x / seg) % 2 === 0) ? '#c83e2b' : '#faf3e5';
      ctx.fillRect(x, 0, seg, h);
    }
    // Heritage green border trim
    ctx.fillStyle = '#1b4332';
    ctx.fillRect(0, 0, w, 3);
    ctx.fillRect(0, h - 3, w, 3);

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  createFlagMesh(colorHex) {
    const geo = new THREE.BufferGeometry();
    const vertices = new Float32Array([
      0, 0, 0,
      0.3, 0.12, 0,
      0, 0.24, 0
    ]);
    geo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide });
    return new THREE.Mesh(geo, mat);
  }

  createMudTexture() {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 128;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#4a311d';
    ctx.fillRect(0, 0, 256, 128);
    // Soft organic mud patches and damp sheen streaks
    for (let i = 0; i < 65; i++) {
      const rx = 10 + (i * 37) % 32;
      const ry = 6 + (i * 19) % 18;
      const x = (i * 53) % 256;
      const y = (i * 29) % 128;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(34,21,11,0.55)' : i % 3 === 1 ? 'rgba(104,72,44,0.38)' : 'rgba(130,112,96,0.20)';
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, (i % 5) * 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  createCourseFeaturePools() {
    if (!this.scene) return;
    this.featureGroup = new THREE.Group();
    this.scene.add(this.featureGroup);

    // Shared materials (no extra lights, no shadows cast for fast SwiftShader WebGL)
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x2aa8e8,
      emissive: 0x0b5f8f,
      emissiveIntensity: 0.45,
      roughness: 0.14,
      metalness: 0.25,
      transparent: true,
      opacity: 0.78,
    });
    const rippleMat = new THREE.MeshBasicMaterial({
      color: 0xc2f0ff,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x435159, roughness: 0.85 });
    const postMat = new THREE.MeshStandardMaterial({ color: 0xfaf3e5, roughness: 0.65 });
    const blueCollarMat = new THREE.MeshStandardMaterial({ color: 0x1e88c7, roughness: 0.45 });
    const brushMat = new THREE.MeshStandardMaterial({ color: 0x2d6435, roughness: 0.92 });
    const brushTopMat = new THREE.MeshStandardMaterial({ color: 0x458042, roughness: 0.9 });
    const mudMat = new THREE.MeshStandardMaterial({
      map: this.createMudTexture(),
      color: 0x6b472a,
      roughness: 0.36,
      metalness: 0.14,
    });
    const mudMoundMat = new THREE.MeshStandardMaterial({ color: 0x3b2514, roughness: 0.6 });
    const archFrameMat = new THREE.MeshStandardMaterial({ color: 0x1b4332, roughness: 0.55 });
    const archGoldMat = new THREE.MeshStandardMaterial({
      color: 0xf4c44e,
      emissive: 0xb87a10,
      emissiveIntensity: 0.38,
      metalness: 0.65,
      roughness: 0.25,
    });
    const archRibbonMat = new THREE.MeshBasicMaterial({
      color: 0xffe066,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const carrotBodyMat = new THREE.MeshStandardMaterial({
      color: 0xff7b1c,
      emissive: 0x993400,
      emissiveIntensity: 0.22,
      roughness: 0.48,
    });
    const carrotLeafMat = new THREE.MeshStandardMaterial({ color: 0x3ba644, roughness: 0.72 });
    const carrotHaloMat = new THREE.MeshBasicMaterial({
      color: 0xffe373,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });

    this.featureMats = {
      water: new THREE.MeshBasicMaterial({ color: 0x74dbff }),
      mud: new THREE.MeshBasicMaterial({ color: 0x4f3018 }),
      gold: new THREE.MeshBasicMaterial({ color: 0xffe054 }),
    };

    // Water jump pool (max 2 on any course)
    const rimGeo = new THREE.BoxGeometry(1, 0.032, 0.16);
    const waterGeo = new THREE.BoxGeometry(1, 0.028, 4.24);
    const rippleGeo = new THREE.PlaneGeometry(0.16, 3.9);
    const wPostGeo = new THREE.CylinderGeometry(0.055, 0.068, 0.78, 8);
    const wCollarGeo = new THREE.CylinderGeometry(0.074, 0.074, 0.12, 8);
    const wBrushGeo = new THREE.BoxGeometry(0.32, 0.22, 4.18);
    const wTuftGeo = new THREE.DodecahedronGeometry(0.14, 0);

    for (let i = 0; i < 2; i++) {
      const group = new THREE.Group();
      group.visible = false;
      const slab = new THREE.Mesh(waterGeo, waterMat);
      slab.position.set(0, 0.072, 0);
      group.add(slab);

      const rimL = new THREE.Mesh(rimGeo, rimMat);
      rimL.position.set(0, 0.072, -2.18);
      const rimR = new THREE.Mesh(rimGeo, rimMat);
      rimR.position.set(0, 0.072, 2.18);
      group.add(rimL, rimR);

      const ripples = [];
      for (let r = 0; r < 2; r++) {
        const rip = new THREE.Mesh(rippleGeo, rippleMat);
        rip.rotation.x = -Math.PI / 2;
        rip.position.set((r - 0.5) * 0.5, 0.089, 0);
        group.add(rip);
        ripples.push(rip);
      }

      const hedge = new THREE.Group();
      const hedgeBase = new THREE.Mesh(wBrushGeo, brushMat);
      hedgeBase.position.set(0, 0.14, 0);
      hedge.add(hedgeBase);
      for (let b = -1.5; b <= 1.51; b += 0.75) {
        const tuft = new THREE.Mesh(wTuftGeo, brushTopMat);
        tuft.position.set(0, 0.25, b);
        tuft.scale.set(1.05, 0.65, 1.5);
        hedge.add(tuft);
      }
      group.add(hedge);

      const posts = [];
      [-2.14, 2.14].forEach(z => {
        const post = new THREE.Mesh(wPostGeo, postMat);
        post.position.set(0, 0.39, z);
        const collar = new THREE.Mesh(wCollarGeo, blueCollarMat);
        collar.position.set(0, 0.68, z);
        group.add(post, collar);
        posts.push(post, collar);
      });

      this.featureGroup.add(group);
      this.waterPool.push({ group, slab, rimL, rimR, ripples, hedge, posts });
    }

    // Mud patch pool (max 2 on any course)
    const mudSlabGeo = new THREE.BoxGeometry(1, 0.014, 4.32);
    const mudMoundGeo = new THREE.DodecahedronGeometry(0.16, 0);
    for (let i = 0; i < 2; i++) {
      const group = new THREE.Group();
      group.visible = false;
      const slab = new THREE.Mesh(mudSlabGeo, mudMat);
      slab.position.set(0, 0.066, 0);
      group.add(slab);

      const mounds = [];
      [
        [-0.36, -1.95], [0.28, -1.98], [-0.22, 1.95], [0.34, 1.94],
      ].forEach(([fx, z]) => {
        const m = new THREE.Mesh(mudMoundGeo, mudMoundMat);
        m.scale.set(1.6, 0.42, 0.9);
        m.position.set(fx, 0.078, z);
        group.add(m);
        mounds.push({ mesh: m, fx });
      });

      this.featureGroup.add(group);
      this.mudPool.push({ group, slab, mounds });
    }

    // Speed arch pool (max 2 on any course)
    const archTorusGeo = new THREE.TorusGeometry(2.32, 0.095, 8, 20, Math.PI);
    const archInnerGeo = new THREE.TorusGeometry(2.12, 0.045, 6, 18, Math.PI);
    const archPlinthGeo = new THREE.BoxGeometry(0.32, 0.42, 0.32);
    const archRibbonGeo = new THREE.PlaneGeometry(0.38, 4.2);

    for (let i = 0; i < 2; i++) {
      const group = new THREE.Group();
      group.visible = false;
      const outer = new THREE.Mesh(archTorusGeo, archFrameMat);
      outer.rotation.y = Math.PI / 2;
      outer.position.y = 0.06;
      const inner = new THREE.Mesh(archInnerGeo, archGoldMat);
      inner.rotation.y = Math.PI / 2;
      inner.position.y = 0.06;
      const ribbon = new THREE.Mesh(archRibbonGeo, archRibbonMat.clone());
      ribbon.rotation.x = -Math.PI / 2;
      ribbon.position.y = 0.072;
      const plinthL = new THREE.Mesh(archPlinthGeo, archFrameMat);
      plinthL.position.set(0, 0.21, -2.32);
      const plinthR = new THREE.Mesh(archPlinthGeo, archFrameMat);
      plinthR.position.set(0, 0.21, 2.32);
      group.add(outer, inner, ribbon, plinthL, plinthR);
      this.featureGroup.add(group);
      this.archPool.push({ group, inner, ribbon });
    }

    // Bobbing carrot pickup pool (max 6 on any course)
    const cBodyGeo = new THREE.ConeGeometry(0.115, 0.44, 7);
    const cLeafGeo = new THREE.ConeGeometry(0.055, 0.19, 5);
    const cHaloGeo = new THREE.TorusGeometry(0.26, 0.02, 6, 14);
    for (let i = 0; i < 6; i++) {
      const group = new THREE.Group();
      group.visible = false;
      const spinner = new THREE.Group();
      const body = new THREE.Mesh(cBodyGeo, carrotBodyMat);
      body.rotation.z = Math.PI;
      spinner.add(body);
      for (let l = 0; l < 3; l++) {
        const leaf = new THREE.Mesh(cLeafGeo, carrotLeafMat);
        const ang = (l / 3) * Math.PI * 2;
        leaf.position.set(Math.cos(ang) * 0.045, 0.27, Math.sin(ang) * 0.045);
        leaf.rotation.z = -Math.cos(ang) * 0.42;
        leaf.rotation.x = Math.sin(ang) * 0.42;
        spinner.add(leaf);
      }
      const halo = new THREE.Mesh(cHaloGeo, carrotHaloMat);
      group.add(spinner, halo);
      this.featureGroup.add(group);
      this.carrotPool.push({ group, spinner, halo, baseY: 1.22, phase: i * 0.9 });
    }
  }

  createParticleSystem() {
    this.particleGroup = new THREE.Group();
    this.scene.add(this.particleGroup);

    // Dual-tone golden ember & diamond sparkle pool for hurdle clearances
    const pGeo = new THREE.OctahedronGeometry(0.058, 0);
    const pMatGold = new THREE.MeshBasicMaterial({ color: 0xffeb7a });
    const pMatAmber = new THREE.MeshBasicMaterial({ color: 0xffb636 });

    for (let i = 0; i < 64; i++) {
      const mesh = new THREE.Mesh(pGeo, i % 3 === 0 ? pMatAmber : pMatGold);
      mesh.visible = false;
      this.particleGroup.add(mesh);
      this.particles.push({
        mesh,
        active: false,
        vx: 0,
        vy: 0,
        vz: 0,
        spin: 8 + (i % 5) * 2.2,
        life: 0,
        maxLife: 1,
      });
    }

    // Shared pool for water splash, mud kick, and pickup boost particles
    const fGeo = new THREE.DodecahedronGeometry(0.055, 0);
    const fMat = this.featureMats ? this.featureMats.water : pMatGold;
    for (let i = 0; i < 48; i++) {
      const mesh = new THREE.Mesh(fGeo, fMat);
      mesh.visible = false;
      this.particleGroup.add(mesh);
      this.featureParticles.push({
        mesh,
        active: false,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.6,
        gravity: 9.8,
      });
    }
  }

  reset(sunset = false, customFences = null) {
    this.hurdlePositions = Array.isArray(customFences)
      ? customFences
      : (sunset ? SUNSET_FENCES : CLASSIC_FENCES);
    this.hurdles = this.pool.slice(0, this.hurdlePositions.length);
    for (const [i, h] of this.pool.entries()) {
      h.group.visible = i < this.hurdles.length;
      if (!h.group.visible) continue;
      h.x = this.hurdlePositions[i];
      h.group.position.x = h.x;
      h.grade = null;
      h.frame = null;
      h.cleared = false;
      h.hit = false;
      h.knockRot = 0;
      h.knockVel = 0;
      h.flashAge = -1;
      h.barPivot.rotation.x = 0;
      h.barPivot.position.y = this.hurdleHeight;
      if (h.flashRing) {
        h.flashRing.visible = false;
        h.flashRing.scale.set(1, 1, 1);
      }
      if (h.takeoffLine && h.takeoffLine.material) {
        h.takeoffLine.material.opacity = 0.45;
      }
    }
    for (const p of this.particles) {
      p.active = false;
      p.mesh.visible = false;
    }
    for (const fp of this.featureParticles) {
      fp.active = false;
      fp.mesh.visible = false;
    }
    this.syncCourseFeatures(null);
  }

  syncCourseFeatures(courseState) {
    const enabled = !!(courseState && courseState.enabled);

    this.waterPool.forEach((slot, i) => {
      const w = enabled ? courseState.waterJumps[i] : null;
      slot.group.visible = !!w;
      if (!w) return;
      slot.group.position.set(w.x, 0, 0);
      slot.slab.scale.x = w.width;
      slot.rimL.scale.x = w.width + 0.25;
      slot.rimR.scale.x = w.width + 0.25;
      const hx = w.hedgeX - w.x;
      slot.hedge.position.x = hx;
      slot.posts.forEach(p => { p.position.x = hx; });
    });

    this.mudPool.forEach((slot, i) => {
      const m = enabled ? courseState.mudPatches[i] : null;
      slot.group.visible = !!m;
      if (!m) return;
      slot.group.position.set(m.x, 0, 0);
      slot.slab.scale.x = m.width;
      slot.mounds.forEach(md => { md.mesh.position.x = md.fx * m.width; });
    });

    this.archPool.forEach((slot, i) => {
      const a = enabled ? courseState.speedArches[i] : null;
      slot.group.visible = !!a;
      if (!a) return;
      slot.group.position.set(a.x, 0, 0);
      slot.ribbon.material.opacity = a.triggered ? 0.12 : 0.36;
    });

    this.carrotPool.forEach((slot, i) => {
      const c = enabled ? courseState.carrots[i] : null;
      slot.group.visible = !!(c && !c.collected);
      if (!c) return;
      slot.baseY = c.y;
      slot.group.position.set(c.x, c.y, 0);
    });
  }

  burstFeatureParticles(kind, x, z = 0, count = 12) {
    if (!this.featureMats || !this.featureParticles.length) return;
    const mat = this.featureMats[kind] || this.featureMats.gold;
    let spawned = 0;
    for (const p of this.featureParticles) {
      if (!p.active && spawned < count) {
        p.active = true;
        p.mesh.visible = true;
        p.mesh.material = mat;
        const spreadZ = kind === 'water' ? 2.4 : kind === 'mud' ? 1.4 : 1.6;
        p.mesh.position.set(
          x + (Math.random() - 0.5) * 0.45,
          kind === 'gold' ? 1.0 + Math.random() * 0.5 : 0.14 + Math.random() * 0.18,
          z + (Math.random() - 0.5) * spreadZ
        );
        p.vx = kind === 'gold' ? (Math.random() - 0.5) * 2.2 : (-0.8 - Math.random() * 1.8);
        p.vy = kind === 'water' ? (2.2 + Math.random() * 2.5) : kind === 'mud' ? (1.4 + Math.random() * 1.8) : (1.8 + Math.random() * 2.2);
        p.vz = (Math.random() - 0.5) * (kind === 'water' ? 3.0 : 2.0);
        p.gravity = kind === 'gold' ? 4.8 : 9.8;
        p.life = 0;
        p.maxLife = kind === 'gold' ? (0.48 + Math.random() * 0.25) : (0.42 + Math.random() * 0.24);
        spawned++;
      }
    }
  }

  getNextHurdle(horseX) {
    for (const h of this.hurdles) {
      if (!h.hit && !h.cleared && horseX < h.x + 0.8) {
        return h;
      }
    }
    return null;
  }

  getApproachInfo(horseX) {
    const next = this.getNextHurdle(horseX);
    if (!next) return { active: false, dist: 99, frac: 0 };
    const dist = next.x - horseX;
    if (dist > 7.0 || dist < -0.6) {
      return { active: false, dist, frac: 0, hurdle: next };
    }
    // Window: 6m approach down to 0m
    const frac = THREE.MathUtils.clamp(1 - dist / 6.0, 0, 1);
    const inPerfectZone = dist >= 1.2 && dist <= 2.8;
    const inGreatZone = (dist >= 0.4 && dist < 1.2) || (dist > 2.8 && dist <= 4.0);
    return {
      active: true,
      dist,
      frac,
      hurdle: next,
      inPerfectZone,
      inGreatZone,
    };
  }

  triggerJump(horse) {
    const next = this.getNextHurdle(horse.x);
    if (!next) return { grade: 'free' };
    const dist = next.x - horse.x;

    if (dist >= 1.2 && dist <= 2.8) {
      next.cleared = true;
      next.grade = 'perfect';
      next.flashAge = 0;
      this.burstGoldSparkles(next.x, horse.z || 0, 34);
      return { grade: 'perfect', boost: 0.9, hurdle: next };
    }
    if ((dist >= 0.4 && dist < 1.2) || (dist > 2.8 && dist <= 4.0)) {
      next.cleared = true;
      next.grade = 'great';
      next.flashAge = 0.08;
      this.burstGoldSparkles(next.x, horse.z || 0, 16);
      return { grade: 'great', boost: 0.4, hurdle: next };
    }
    return { grade: 'free' };
  }

  checkPassing(horse) {
    for (const h of this.hurdles) {
      if (h.hit || h.cleared) continue;
      const dist = h.x - horse.x;
      // When horse reaches hurdle footprint
      if (dist <= 0.4 && dist >= -0.5) {
        // If horse body is lower than clearance threshold, it strikes the hurdle
        if (horse.y < this.clearThreshold) {
          h.hit = true;
          h.knockVel = 8.0;
          return { hit: true, hurdle: h };
        } else {
          h.cleared = true;
          h.flashAge = 0.12;
          this.burstGoldSparkles(h.x, horse.z || 0, 12);
          return { cleared: true, hurdle: h };
        }
      }
    }
    return null;
  }

  burstGoldSparkles(x, z, count = 28) {
    let spawned = 0;
    for (const p of this.particles) {
      if (!p.active && spawned < count) {
        p.active = true;
        p.mesh.visible = true;
        p.mesh.position.set(
          x + (Math.random() - 0.5) * 0.55,
          0.65 + Math.random() * 0.9,
          z + (Math.random() - 0.5) * 2.6
        );
        p.vx = (Math.random() - 0.5) * 3.0;
        p.vy = 2.4 + Math.random() * 3.4;
        p.vz = (Math.random() - 0.5) * 3.2;
        p.life = 0;
        p.maxLife = 0.62 + Math.random() * 0.40;
        spawned++;
      }
    }
  }

  update(dt, courseState = null) {
    this._animTime += dt;
    const t = this._animTime;

    // Update knocked hurdles, approach take-off shimmer & clearance golden halo rings
    for (const h of this.hurdles) {
      if (h.hit && h.knockRot < Math.PI * 0.48) {
        h.knockRot += h.knockVel * dt;
        h.barPivot.rotation.x = -h.knockRot;
        h.barPivot.position.y = Math.max(0.12, this.hurdleHeight - h.knockRot * 0.2);
      }
      if (h.takeoffLine && h.takeoffLine.material) {
        h.takeoffLine.material.opacity = (h.cleared || h.hit)
          ? 0.08
          : 0.38 + Math.sin(t * 4.5 + h.id) * 0.14;
      }
      if (h.flashRing && h.flashAge >= 0) {
        h.flashAge += dt;
        const dur = 0.52;
        if (h.flashAge >= dur) {
          h.flashAge = -1;
          h.flashRing.visible = false;
        } else {
          const k = h.flashAge / dur;
          h.flashRing.visible = true;
          const sc = 0.8 + k * 3.1;
          h.flashRing.scale.set(sc, sc, 1);
          h.flashRing.material.opacity = (1 - k) * 0.72;
        }
      }
    }

    // Animate course features if present
    if (courseState && courseState.enabled) {
      for (let i = 0; i < this.waterPool.length; i++) {
        const slot = this.waterPool[i];
        const w = courseState.waterJumps[i];
        if (!slot.group.visible || !w) continue;
        for (let r = 0; r < slot.ripples.length; r++) {
          const phase = ((t * 0.55 + r * 0.5) % 1) - 0.5;
          slot.ripples[r].position.x = phase * (w.width * 0.72);
        }
      }

      for (let i = 0; i < this.archPool.length; i++) {
        const slot = this.archPool[i];
        const a = courseState.speedArches[i];
        if (!slot.group.visible || !a) continue;
        slot.ribbon.material.opacity = a.triggered
          ? 0.08
          : 0.28 + Math.sin(t * 5.2 + i) * 0.12;
      }

      for (let i = 0; i < this.carrotPool.length; i++) {
        const slot = this.carrotPool[i];
        const c = courseState.carrots[i];
        if (!c || c.collected) {
          slot.group.visible = false;
          continue;
        }
        slot.group.visible = true;
        slot.group.position.y = slot.baseY + Math.sin(t * 3.8 + slot.phase) * 0.085;
        slot.spinner.rotation.y = t * 2.1 + slot.phase;
        slot.halo.rotation.z = t * 1.4 + slot.phase;
      }
    }

    // Update gold spark particles
    for (const p of this.particles) {
      if (p.active) {
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          p.mesh.visible = false;
        } else {
          p.vy -= 7.4 * dt;
          p.mesh.position.x += p.vx * dt;
          p.mesh.position.y = Math.max(0.05, p.mesh.position.y + p.vy * dt);
          p.mesh.position.z += p.vz * dt;
          p.mesh.rotation.x += (p.spin || 8) * dt;
          p.mesh.rotation.y += (p.spin || 8) * 0.8 * dt;
          const s = Math.max(0.12, (1 - p.life / p.maxLife) * 1.25);
          p.mesh.scale.set(s, s, s);
        }
      }
    }

    // Update water splash / mud kick / golden pickup particles
    for (const p of this.featureParticles) {
      if (p.active) {
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          p.mesh.visible = false;
        } else {
          p.vy -= p.gravity * dt;
          p.mesh.position.x += p.vx * dt;
          p.mesh.position.y = Math.max(0.05, p.mesh.position.y + p.vy * dt);
          p.mesh.position.z += p.vz * dt;
          const s = Math.max(0.1, 1 - p.life / p.maxLife);
          p.mesh.scale.set(s, s, s);
        }
      }
    }
  }
}
