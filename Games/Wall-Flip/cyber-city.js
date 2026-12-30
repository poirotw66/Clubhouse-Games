/* Deterministic cyber-noir metropolis shared by the WebGL district and Canvas skyline. */
(function (global) {
  'use strict';

  let seed = 9137;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Multi-depth architectural skyline towers (all positioned cleanly behind the flight corridor).
  const towers = Array.from({ length: 108 }, (_, i) => {
    const tier = i % 3;
    const zBase = tier === 0 ? -48 : tier === 1 ? -76 : -118;
    const hBase = tier === 0 ? 22 : tier === 1 ? 38 : 64;
    return {
      x: -1460 + i * 15.2 + random() * 7,
      z: zBase - random() * (tier === 2 ? 42 : 24),
      w: 8 + random() * (tier === 2 ? 15 : 10),
      d: 8 + random() * 12,
      h: hBase + random() * (tier === 2 ? 68 : 44),
      variant: i % 3,
      hasSpire: random() > 0.45,
      spireH: 7 + random() * 15,
      beaconPhase: random() * Math.PI * 2,
      crownColor: i % 2 === 0 ? 0 : 1,
    };
  });

  const rainDrops2d = Array.from({ length: 110 }, () => ({
    x: random(),
    y: random(),
    len: 12 + random() * 20,
    speed: 0.9 + random() * 0.8,
    tint: random() > 0.72 ? 1 : 0,
  }));

  function canvasTexture(THREE, draw, w = 256, h = 512) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    draw(canvas.getContext('2d'), w, h);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }

  function makeNeonMaterial(THREE, hex, boost = 1.45) {
    const color = new THREE.Color(hex).multiplyScalar(boost);
    return new THREE.MeshBasicMaterial({ color, toneMapped: false });
  }

  function build(THREE, scene) {
    const group = new THREE.Group();
    group.name = 'night-district';

    const accentPalette = ['#5be8f8', '#f24c9b', '#f2b866'];
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const cylGeo = new THREE.CylinderGeometry(0.18, 0.34, 1, 6);
    const sphereGeo = new THREE.SphereGeometry(0.45, 8, 6);
    const matrix = new THREE.Matrix4();
    const position = new THREE.Vector3();
    const scale = new THREE.Vector3();
    const rotation = new THREE.Quaternion();

    // 1. Layered neon-lit skyscraper towers with recessed mullions and glowing mechanical bands.
    for (let variant = 0; variant < 3; variant++) {
      const texture = canvasTexture(THREE, (ctx, w, h) => {
        ctx.fillStyle = '#070b17';
        ctx.fillRect(0, 0, w, h);
        // Vertical architectural curtain-wall ribs
        ctx.fillStyle = '#121b30';
        for (let x = 0; x < w; x += 32) ctx.fillRect(x, 0, 3, h);
        // Illuminated office/apartment window bands
        for (let y = 12; y < h - 10; y += 14) {
          const isMechanical = y % 112 < 14;
          if (isMechanical) {
            ctx.fillStyle = '#0d1424';
            ctx.fillRect(0, y, w, 10);
            ctx.fillStyle = accentPalette[variant];
            ctx.globalAlpha = 0.28;
            ctx.fillRect(0, y + 4, w, 2);
            ctx.globalAlpha = 1;
            continue;
          }
          const bandLit = random() > 0.25;
          for (let x = 6; x < w - 6; x += 14) {
            if (bandLit && random() > 0.44) {
              ctx.fillStyle = random() > 0.86 ? '#e8fbff' : accentPalette[variant];
              ctx.globalAlpha = 0.28 + random() * 0.65;
              ctx.fillRect(x, y, random() > 0.78 ? 6 : 9, 4);
            } else {
              ctx.fillStyle = '#162138';
              ctx.globalAlpha = 0.55;
              ctx.fillRect(x, y, 8, 4);
            }
          }
        }
        ctx.globalAlpha = 1;
        // Glowing rooftop crown accent
        ctx.fillStyle = accentPalette[variant];
        ctx.fillRect(0, 0, w, 5);
      });

      const material = new THREE.MeshStandardMaterial({
        map: texture,
        emissiveMap: texture,
        emissive: 0xffffff,
        emissiveIntensity: 1.15,
        roughness: 0.54,
        metalness: 0.48,
      });
      const subset = towers.filter((t) => t.variant === variant);
      const mesh = new THREE.InstancedMesh(boxGeo, material, subset.length);
      subset.forEach((t, i) => {
        matrix.compose(position.set(t.x, t.h / 2, t.z), rotation, scale.set(t.w, t.h, t.d));
        mesh.setMatrixAt(i, matrix);
      });
      group.add(mesh);
    }

    // 2. Rooftop antenna spires & blinking aviation warning beacons.
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x162033, roughness: 0.42, metalness: 0.78 });
    const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x0f1626, roughness: 0.48, metalness: 0.72 });
    const cyanNeon = makeNeonMaterial(THREE, 0x2deeff, 1.72);
    const pinkNeon = makeNeonMaterial(THREE, 0xff3399, 1.72);
    const amberNeon = makeNeonMaterial(THREE, 0xffc65c, 1.55);
    const lampHeadMat = makeNeonMaterial(THREE, 0x9cf6ff, 1.85);

    const spiredTowers = towers.filter((t) => t.hasSpire);
    const spireMesh = new THREE.InstancedMesh(cylGeo, steelMat, spiredTowers.length);
    const beaconMat = makeNeonMaterial(THREE, 0xff3366, 1.85);
    const beaconMesh = new THREE.InstancedMesh(sphereGeo, beaconMat, spiredTowers.length);
    const beaconColor = new THREE.Color();
    spiredTowers.forEach((t, i) => {
      matrix.compose(position.set(t.x, t.h + t.spireH / 2, t.z), rotation, scale.set(1, t.spireH, 1));
      spireMesh.setMatrixAt(i, matrix);
      matrix.compose(position.set(t.x, t.h + t.spireH + 0.35, t.z), rotation, scale.setScalar(1));
      beaconMesh.setMatrixAt(i, matrix);
      beaconMesh.setColorAt(i, beaconColor.setHex(0xff3366));
    });
    group.add(spireMesh, beaconMesh);

    // Batched architectural box helper.
    const boxes = new Map();
    const box = (w, h, d, x, y, z, material) => {
      if (!boxes.has(material)) boxes.set(material, []);
      boxes.get(material).push([w, h, d, x, y, z]);
    };

    // Vertical neon corner edge trims & rooftop lightbars on foreground/midground towers (0 extra draw calls).
    for (let i = 0; i < towers.length; i++) {
      const tw = towers[i];
      if (tw.z < -95) continue;
      const neon = tw.crownColor === 0 ? cyanNeon : pinkNeon;
      const stripH = tw.h * 0.72;
      box(0.24, stripH, 0.24, tw.x - tw.w * 0.5, tw.h - stripH * 0.5, tw.z + tw.d * 0.5 + 0.08, neon);
      box(0.24, stripH, 0.24, tw.x + tw.w * 0.5, tw.h - stripH * 0.5, tw.z + tw.d * 0.5 + 0.08, neon);
      box(tw.w + 0.2, 0.28, 0.26, tw.x, tw.h + 0.14, tw.z + tw.d * 0.5 + 0.08, neon);
    }

    // 3. Elevated transit monorail viaduct behind the runway (z = -38, y = 14).
    const viaductZ = -38;
    const viaductY = 14.2;
    const spanLen = 1520;
    const spanMid = -680;
    // Main twin concrete-steel guideway deck & underside cyan LED strip.
    box(spanLen, 1.35, 3.4, spanMid, viaductY, viaductZ, steelMat);
    box(spanLen, 0.42, 4.1, spanMid, viaductY + 0.72, viaductZ, darkSteelMat);
    box(spanLen, 0.16, 0.18, spanMid, viaductY - 0.65, viaductZ + 1.72, cyanNeon);
    box(spanLen, 0.14, 0.16, spanMid, viaductY + 0.95, viaductZ + 2.02, pinkNeon);

    // Architectural V-frame viaduct piers & mid-ground truss gantries (no solid black blocks!).
    for (let x = -1420; x <= 60; x += 56) {
      // Twin fluted steel pier columns + crossbeam cap
      box(1.1, viaductY, 1.2, x - 1.6, viaductY / 2, viaductZ, darkSteelMat);
      box(1.1, viaductY, 1.2, x + 1.6, viaductY / 2, viaductZ, darkSteelMat);
      box(4.8, 0.9, 2.8, x, viaductY - 1.1, viaductZ, steelMat);
      box(0.18, viaductY - 3, 0.18, x - 1.0, viaductY / 2, viaductZ + 0.68, x % 112 === 0 ? pinkNeon : cyanNeon);
      // Recessed industrial service truss arch behind the shoulder (z = -27)
      if (x % 112 === 0) {
        box(0.55, 11.5, 0.55, x - 9, 5.75, -28, steelMat);
        box(0.55, 11.5, 0.55, x + 9, 5.75, -28, steelMat);
        box(18.6, 0.65, 0.7, x, 11.4, -28, steelMat);
        box(18.6, 0.4, 0.5, x, 9.6, -28, darkSteelMat);
        // Diagonal truss ribs inside the open gantry bay
        for (let bx = -7.5; bx <= 7.5; bx += 3) {
          box(0.18, 1.8, 0.25, x + bx, 10.5, -28, steelMat);
        }
        box(17.8, 0.12, 0.12, x, 11.0, -27.58, cyanNeon);
        box(17.8, 0.09, 0.12, x, 9.4, -27.58, amberNeon);
      }
    }

    // 4. Cantilevered cyber-noir streetlamps lining the far runway apron (z = -14.4).
    const lampPositions = [];
    for (let x = -1390; x <= 25; x += 38) {
      lampPositions.push(x);
      // Tapered upright mast + angled cantilever arm reaching toward the apron
      box(0.24, 9.2, 0.24, x, 4.6, -14.6, steelMat);
      box(0.45, 1.2, 0.45, x, 0.6, -14.6, darkSteelMat);
      box(0.2, 0.22, 3.6, x, 9.15, -13.0, steelMat);
      // Glowing cyan/magenta luminaire head
      const headMat = (Math.abs(Math.round(x / 38)) % 3 === 0) ? pinkNeon : lampHeadMat;
      box(0.45, 0.14, 1.35, x, 9.0, -11.9, headMat);
      // Vertical status strip on mast
      box(0.08, 2.2, 0.08, x, 3.2, -14.44, (Math.abs(Math.round(x / 38)) % 2 === 0) ? cyanNeon : pinkNeon);
    }

    // 5. Animated gliding elevated monorail light trains.
    const trains = [];
    const trainSpecs = [
      { startX: -120, dir: 1, speed: 34, color: 0x4ef0ff, accent: 0xffffff },
      { startX: -640, dir: -1, speed: 42, color: 0xff4fa8, accent: 0xffe6a8 },
      { startX: -1080, dir: 1, speed: 38, color: 0x58e2ff, accent: 0xffd166 },
    ];
    for (const spec of trainSpecs) {
      const trainGroup = new THREE.Group();
      const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(28, 1.75, 2.2), darkSteelMat);
      bodyMesh.position.y = 0.9;
      const windowBand = new THREE.Mesh(
        new THREE.BoxGeometry(26.2, 0.42, 2.28),
        makeNeonMaterial(THREE, spec.color, 1.65),
      );
      windowBand.position.y = 1.05;
      const noseLight = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.55, 1.7),
        makeNeonMaterial(THREE, spec.accent, 2.1),
      );
      noseLight.position.set(spec.dir > 0 ? 14.05 : -14.05, 0.72, 0);
      const tailLight = new THREE.Mesh(
        new THREE.BoxGeometry(0.35, 0.35, 1.7),
        makeNeonMaterial(THREE, 0xff2b6d, 1.9),
      );
      tailLight.position.set(spec.dir > 0 ? -14.05 : 14.05, 0.75, 0);
      trainGroup.add(bodyMesh, windowBand, noseLight, tailLight);
      trainGroup.position.set(spec.startX, viaductY + 0.95, viaductZ + (spec.dir > 0 ? 0.5 : -0.5));
      group.add(trainGroup);
      trains.push({ group: trainGroup, dir: spec.dir, speed: spec.speed });
    }

    // 6. Glowing stylized cyber-noir billboards (Traditional Chinese + cyber typography).
    const billboardConfigs = [
      { x: -460, y: 18.5, z: -26, w: 17, h: 7.0, title: '夜航', sub: 'NIGHT RUN // 09', tag: 'WALL FLIP MOTOR CLUB', accent: '#ef4e9a', edge: '#58def2' },
      { x: -205, y: 18.0, z: -26, w: 16, h: 6.8, title: '極速 165°', sub: 'APEX STUNT ZONE', tag: 'MAGNETIC OVERHANG', accent: '#58def2', edge: '#ffd166' },
      { x: -58, y: 18.8, z: -26.5, w: 17, h: 7.0, title: '電光特技', sub: 'CYBER CIRCUIT', tag: 'FULL THROTTLE LAUNCH', accent: '#ff4298', edge: '#6ff0d0' },
      { x: 54, y: 19.5, z: -27, w: 16, h: 6.6, title: '霓虹車庫', sub: 'STUNT CLUB // 24H', tag: 'CLEAR AIRSPACE', accent: '#ffd166', edge: '#58def2' },
    ];
    const billboardMats = [];
    for (const cfg of billboardConfigs) {
      const tex = canvasTexture(THREE, (ctx, w, h) => {
        const bg = ctx.createLinearGradient(0, 0, w, h);
        bg.addColorStop(0, '#0a0f1f');
        bg.addColorStop(1, '#141129');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);
        // Subtle scanlines
        ctx.fillStyle = 'rgba(255,255,255,0.035)';
        for (let y = 0; y < h; y += 6) ctx.fillRect(0, y, w, 2);
        // Outer double neon border
        ctx.strokeStyle = cfg.accent;
        ctx.lineWidth = 4;
        ctx.strokeRect(6, 6, w - 12, h - 12);
        ctx.strokeStyle = cfg.edge;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(14, 14, w - 28, h - 28);
        // Title glow
        ctx.textAlign = 'center';
        ctx.shadowColor = cfg.accent;
        ctx.shadowBlur = 18;
        ctx.fillStyle = '#f2fbff';
        ctx.font = '700 62px "IBM Plex Sans", "PingFang TC", sans-serif';
        ctx.fillText(cfg.title, w / 2, 92);
        ctx.shadowBlur = 10;
        ctx.shadowColor = cfg.edge;
        ctx.fillStyle = cfg.edge;
        ctx.font = '600 19px "IBM Plex Mono", monospace';
        ctx.fillText(cfg.sub, w / 2, 130);
        ctx.shadowBlur = 0;
        ctx.fillStyle = cfg.accent;
        ctx.fillRect(28, 148, w - 56, 3);
        ctx.fillStyle = '#a7bbd4';
        ctx.font = '500 14px "IBM Plex Mono", monospace';
        ctx.fillText(cfg.tag, w / 2, 178);
      }, 512, 208);

      const signMat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, toneMapped: false });
      billboardMats.push(signMat);
      // Twin truss support masts
      box(0.42, cfg.y, 0.42, cfg.x - cfg.w * 0.4, cfg.y / 2, cfg.z, steelMat);
      box(0.42, cfg.y, 0.42, cfg.x + cfg.w * 0.4, cfg.y / 2, cfg.z, steelMat);
      box(cfg.w * 0.85, 0.28, 0.4, cfg.x, cfg.y - cfg.h * 0.52, cfg.z, darkSteelMat);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(cfg.w, cfg.h), signMat);
      sign.position.set(cfg.x, cfg.y, cfg.z + 0.25);
      group.add(sign);
    }

    // 7. Rain-slicked broken neon puddle reflection strips on the wet apron.
    const poolTexture = canvasTexture(THREE, (ctx, w, h) => {
      const gradient = ctx.createLinearGradient(0, 0, 0, h);
      gradient.addColorStop(0, '#ffffff00');
      gradient.addColorStop(0.28, '#ffffff99');
      gradient.addColorStop(0.55, '#ffffffcc');
      gradient.addColorStop(1, '#ffffff00');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 85; i++) {
        ctx.fillRect(0, random() * h, w, 1 + random() * 3.5);
      }
    }, 64, 256);

    const poolPalettes = [
      [0, 0x2de8ff, 0.30],
      [1, 0xff3b9c, 0.26],
      [2, 0xffc45c, 0.17],
    ];
    for (const [offset, color, opacity] of poolPalettes) {
      const poolMat = new THREE.MeshBasicMaterial({
        map: poolTexture,
        color,
        transparent: true,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const count = lampPositions.length;
      const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(3.2, 17.5).rotateX(-Math.PI / 2), poolMat, count);
      let idx = 0;
      for (let i = offset; i < lampPositions.length; i += 3) {
        const lx = lampPositions[i];
        matrix.makeTranslation(lx, 0.056, -7.8);
        mesh.setMatrixAt(idx++, matrix);
      }
      mesh.count = idx;
      group.add(mesh);
    }

    // Commit batched boxes into InstancedMeshes.
    for (const [material, parts] of boxes) {
      const mesh = new THREE.InstancedMesh(boxGeo, material, parts.length);
      parts.forEach(([w, h, d, x, y, z], i) => {
        matrix.compose(position.set(x, y, z), rotation, scale.set(w, h, d));
        mesh.setMatrixAt(i, matrix);
      });
      group.add(mesh);
    }

    scene.add(group);

    function update(dt, t) {
      // Advance elevated monorail light trains smoothly along the viaduct.
      for (const tr of trains) {
        tr.group.position.x += tr.dir * tr.speed * dt;
        if (tr.dir > 0 && tr.group.position.x > 120) tr.group.position.x = -1420;
        if (tr.dir < 0 && tr.group.position.x < -1420) tr.group.position.x = 120;
      }
      // Subtle synchronized pulsing aviation beacons atop towers.
      if (beaconMesh.instanceColor) {
        for (let i = 0; i < spiredTowers.length; i++) {
          const pulse = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.8 + spiredTowers[i].beaconPhase), 3);
          beaconColor.setRGB(1.4 * pulse, 0.16 * pulse, 0.34 * pulse);
          beaconMesh.setColorAt(i, beaconColor);
        }
        beaconMesh.instanceColor.needsUpdate = true;
      }
    }

    return { group, update };
  }

  function studio(THREE) {
    const room = new THREE.Scene();
    room.background = new THREE.Color(0x0d172e);
    const panel = (color, intensity, x, y, z, w, h, rx, ry) => {
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }),
      );
      mesh.material.color.multiplyScalar(intensity);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx, ry, 0);
      room.add(mesh);
    };
    panel(0xccefff, 3.6, 0, 6.2, 0, 15, 2.5, -Math.PI / 2, 0);
    panel(0x32ecff, 2.9, 0, 1.2, 5.2, 16, 0.85, 0, Math.PI);
    panel(0xff3598, 2.7, 0, 1.2, -5.2, 16, 0.85, 0, 0);
    panel(0xfff0cc, 1.9, 6.2, 2.2, 0, 3.6, 5.4, 0, -Math.PI / 2);
    panel(0x3960a6, 1.35, -6.2, 2.4, 0, 4.2, 5.2, 0, Math.PI / 2);
    return room;
  }

  const colors2d = ['#4de3fb', '#f04c9c', '#f0be6a'];

  function draw2d(ctx, w, h, camX, camY, t = 0) {
    ctx.save();
    // Deep cyber-noir midnight gradient with subtle cyan/magenta horizon glow.
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#050812');
    sky.addColorStop(0.46, '#131229');
    sky.addColorStop(0.76, '#1f1636');
    sky.addColorStop(1, '#081726');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Horizon neon city haze glow
    const hazeY = h * 0.72 + Math.min(0, camY - 10) * 1.1;
    const haze = ctx.createRadialGradient(w * 0.52, hazeY, 20, w * 0.52, hazeY, Math.max(w, h) * 0.7);
    haze.addColorStop(0, 'rgba(62, 224, 248, 0.14)');
    haze.addColorStop(0.45, 'rgba(240, 68, 152, 0.08)');
    haze.addColorStop(1, 'rgba(6, 10, 20, 0)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, w, h);

    const base = h * 0.78 + Math.min(0, camY - 10) * 1.5;

    // Parallax neon tower layers with glowing crowns and blinking beacons.
    for (let layer = 0; layer < 2; layer++) {
      const size = layer === 0 ? 2.8 : 4.2;
      const span = 1650 * size;
      for (const twObj of towers) {
        let x = ((twObj.x * size - camX * (layer === 0 ? 0.42 : 0.82)) % span + span) % span;
        if (x > w + 120) x -= span;
        const y = base - twObj.h * size * 0.62;
        const tw = twObj.w * size;
        const th = twObj.h * size * 0.62 + 120;
        if (x + tw < -10 || x > w + 10) continue;

        ctx.fillStyle = layer === 0 ? '#0b1122' : '#0f182c';
        ctx.fillRect(x, y, tw, th);

        // Glowing rooftop crown line
        ctx.fillStyle = colors2d[twObj.variant];
        ctx.globalAlpha = layer === 0 ? 0.32 : 0.72;
        ctx.fillRect(x, y, tw, layer === 0 ? 1.5 : 2.5);

        // Lit architectural windows
        ctx.globalAlpha = layer === 0 ? 0.2 : 0.52;
        for (let row = 1; row < (th - 120) / 10; row++) {
          for (let col = 1; col < tw / 8; col++) {
            if ((row * 7 + col * 3 + twObj.variant) % 5 > 1) {
              ctx.fillRect(x + col * 8, y + row * 10, 3.5, 1.8);
            }
          }
        }
        // Vertical neon edge accent on foreground towers
        if (layer === 1) {
          ctx.globalAlpha = 0.55;
          ctx.fillRect(x + tw - 2, y, 1.5, Math.min(th * 0.75, 180));
          // Rooftop spire + blinking aviation beacon
          if (twObj.hasSpire) {
            const sx = x + tw * 0.5;
            const sy = y - twObj.spireH * 1.4;
            ctx.globalAlpha = 0.65;
            ctx.strokeStyle = '#334663';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(sx, y);
            ctx.lineTo(sx, sy);
            ctx.stroke();
            const blink = 0.3 + 0.7 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.8 + twObj.beaconPhase), 3);
            ctx.globalAlpha = blink;
            ctx.fillStyle = '#ff3870';
            ctx.beginPath();
            ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1;
      }

      // Elevated distant monorail light streak between layers
      if (layer === 0) {
        const railY = base - 58;
        ctx.fillStyle = 'rgba(18, 28, 48, 0.75)';
        ctx.fillRect(0, railY, w, 4);
        ctx.fillStyle = 'rgba(77, 227, 251, 0.25)';
        ctx.fillRect(0, railY + 3, w, 1);
        const trainX = ((t * 145 - camX * 0.6) % (w + 360) + (w + 360)) % (w + 360) - 180;
        const grad = ctx.createLinearGradient(trainX - 70, 0, trainX + 70, 0);
        grad.addColorStop(0, 'rgba(77, 227, 251, 0)');
        grad.addColorStop(0.5, 'rgba(94, 240, 255, 0.85)');
        grad.addColorStop(1, 'rgba(255, 255, 255, 0.95)');
        ctx.fillStyle = grad;
        ctx.fillRect(trainX - 70, railY - 3, 140, 3);
      }
    }

    // Subtle diagonal midnight neon rain streaks across the 2D skyline.
    ctx.lineWidth = 1;
    for (const drop of rainDrops2d) {
      const rx = ((drop.x * w - t * 90 * drop.speed - camX * 1.4) % (w + 40) + (w + 40)) % (w + 40) - 20;
      const ry = ((drop.y * h + t * 520 * drop.speed) % (h + 40) + (h + 40)) % (h + 40) - 20;
      ctx.strokeStyle = drop.tint ? 'rgba(242, 76, 156, 0.16)' : 'rgba(91, 232, 248, 0.2)';
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - drop.len * 0.24, ry + drop.len);
      ctx.stroke();
    }

    ctx.restore();
  }

  global.WallFlipCity = Object.freeze({ build, studio, draw2d });
})(globalThis);
