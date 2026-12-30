/* Cyber-noir 3D visual effects: wet asphalt maps, diegetic ramp, rain, beams, ribbons, shockwaves. */

function makePrng(initialSeed) {
  let s = initialSeed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createWetAsphaltMaps(THREE, maxAnisotropy = 4) {
  const rand = makePrng(44219);
  const size = 512;

  const albedoCv = document.createElement('canvas');
  albedoCv.width = albedoCv.height = size;
  const aCtx = albedoCv.getContext('2d');

  const roughCv = document.createElement('canvas');
  roughCv.width = roughCv.height = size;
  const rCtx = roughCv.getContext('2d');

  const bumpCv = document.createElement('canvas');
  bumpCv.width = bumpCv.height = size;
  const bCtx = bumpCv.getContext('2d');

  // Deep high-contrast carbon-asphalt base (stays rich under Alpine/Canyon sun & City neon).
  aCtx.fillStyle = '#111722';
  aCtx.fillRect(0, 0, size, size);
  // Roughness base: coarse grip aggregate (~0.74 = 188/255) contrasting with damp specular grooves.
  rCtx.fillStyle = 'rgb(188,188,188)';
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = 'rgb(128,128,128)';
  bCtx.fillRect(0, 0, size, size);

  // Subtle motorsport carbon micro-rib weave across the tarmac.
  aCtx.fillStyle = 'rgba(26, 36, 52, 0.24)';
  bCtx.fillStyle = 'rgba(154, 154, 154, 0.22)';
  for (let y = 0; y < size; y += 8) {
    aCtx.fillRect(0, y, size, 2);
    bCtx.fillRect(0, y, size, 2);
  }

  // Higher-contrast carbon-asphalt micro-aggregate stone speckle via ImageData (~2.5ms startup).
  const aImg = aCtx.getImageData(0, 0, size, size);
  const bImg = bCtx.getImageData(0, 0, size, size);
  const aData = aImg.data;
  const bData = bImg.data;
  for (let i = 0; i < 18500; i++) {
    const px = Math.floor(rand() * (size - 1));
    const py = Math.floor(rand() * (size - 1));
    const bright = rand() > 0.84;
    const shade = bright ? Math.floor(42 + rand() * 36) : Math.floor(10 + rand() * 24);
    const bVal = bright ? Math.floor(168 + rand() * 68) : Math.floor(72 + rand() * 72);
    const idx = (py * size + px) * 4;
    aData[idx] = shade; aData[idx + 1] = shade + 5; aData[idx + 2] = shade + 12; aData[idx + 3] = 255;
    bData[idx] = bVal; bData[idx + 1] = bVal; bData[idx + 2] = bVal; bData[idx + 3] = 255;
  }
  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  // Longitudinal tire wear tracks (smoother glossy dark racing grooves).
  for (const trackY of [size * 0.29, size * 0.71]) {
    const tGrad = aCtx.createLinearGradient(0, trackY - 46, 0, trackY + 46);
    tGrad.addColorStop(0, 'rgba(6,9,16,0)');
    tGrad.addColorStop(0.5, 'rgba(5,8,14,0.62)');
    tGrad.addColorStop(1, 'rgba(6,9,16,0)');
    aCtx.fillStyle = tGrad;
    aCtx.fillRect(0, trackY - 46, size, 92);

    const rGrad = rCtx.createLinearGradient(0, trackY - 42, 0, trackY + 42);
    rGrad.addColorStop(0, 'rgba(58,58,58,0)');
    rGrad.addColorStop(0.5, 'rgba(46,46,46,0.78)');
    rGrad.addColorStop(1, 'rgba(58,58,58,0)');
    rCtx.fillStyle = rGrad;
    rCtx.fillRect(0, trackY - 42, size, 84);
  }

  // Broken glossy rainwater puddle streaks (low roughness 0.16..0.30).
  for (let i = 0; i < 46; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const pw = 55 + rand() * 145;
    const ph = 8 + rand() * 24;
    const rg = rCtx.createRadialGradient(px, py, 2, px, py, pw * 0.5);
    rg.addColorStop(0, 'rgba(38,38,38,0.88)');
    rg.addColorStop(0.65, 'rgba(68,68,68,0.48)');
    rg.addColorStop(1, 'rgba(188,188,188,0)');
    rCtx.fillStyle = rg;
    rCtx.save();
    rCtx.translate(px, py);
    rCtx.scale(1, ph / pw);
    rCtx.beginPath();
    rCtx.arc(0, 0, pw * 0.5, 0, Math.PI * 2);
    rCtx.fill();
    rCtx.restore();

    aCtx.fillStyle = 'rgba(8,14,24,0.24)';
    aCtx.fillRect(px - pw * 0.35, py - ph * 0.35, pw * 0.7, ph * 0.7);
  }

  // Transverse expansion joint seams.
  aCtx.fillStyle = 'rgba(4,7,12,0.68)';
  bCtx.fillStyle = 'rgb(60,60,60)';
  for (const sx of [0, 256]) {
    aCtx.fillRect(sx, 0, 3, size);
    bCtx.fillRect(sx, 0, 3, size);
  }

  // Snapshot clean carbon-asphalt canvas for the extruded 165° curved wall (world-meter UVs).
  const wallAlbedoCv = document.createElement('canvas');
  wallAlbedoCv.width = wallAlbedoCv.height = size;
  const waCtx = wallAlbedoCv.getContext('2d');
  waCtx.drawImage(albedoCv, 0, 0);
  // Subtle metallic traction ribs on the curved wall face so height & curvature read crisply.
  waCtx.fillStyle = 'rgba(92, 148, 184, 0.14)';
  for (let gx = 0; gx < size; gx += 64) {
    waCtx.fillRect(gx, 0, 3, size);
  }

  // Motorsport FIA red / white / cyan alternating side curb striping along the flat runway edges.
  const curbH = 22;
  const segW = 64;
  const curbColors = ['#f03854', '#f4f8fc', '#24ddf2', '#f4f8fc'];
  for (let x = 0, ci = 0; x < size; x += segW, ci++) {
    const col = curbColors[ci % curbColors.length];
    aCtx.fillStyle = col;
    aCtx.fillRect(x, 0, segW, curbH);
    aCtx.fillRect(x, size - curbH, segW, curbH);
    // Crisp dark tarmac bevel inside each curb strip
    aCtx.fillStyle = '#070b12';
    aCtx.fillRect(x, curbH, segW, 4);
    aCtx.fillRect(x, size - curbH - 4, segW, 4);
    // Glossy painted curb sheen in roughness map
    rCtx.fillStyle = 'rgb(112,112,112)';
    rCtx.fillRect(x, 0, segW, curbH);
    rCtx.fillRect(x, size - curbH, segW, curbH);
    // Slight raised curb rumble bump
    bCtx.fillStyle = ci % 2 === 0 ? 'rgb(176,176,176)' : 'rgb(144,144,144)';
    bCtx.fillRect(x, 0, segW, curbH);
    bCtx.fillRect(x, size - curbH, segW, curbH);
  }
  // Thin racing-shoulder white/cyan accent lines just inside the curbs.
  aCtx.fillStyle = 'rgba(220, 245, 255, 0.52)';
  aCtx.fillRect(0, curbH + 8, size, 3);
  aCtx.fillRect(0, size - curbH - 11, size, 3);

  const configure = (cv, isColor, repX = 220, repY = 1) => {
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repX, repY);
    tex.anisotropy = Math.min(8, maxAnisotropy);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  return {
    map: configure(albedoCv, true, 220, 1),
    roughnessMap: configure(roughCv, false, 220, 1),
    bumpMap: configure(bumpCv, false, 220, 1),
    wallMap: configure(wallAlbedoCv, true, 0.24, 0.24),
    wallRoughnessMap: configure(roughCv, false, 0.24, 0.24),
    wallBumpMap: configure(bumpCv, false, 0.24, 0.24),
  };
}

export function createRampDiegetics(THREE, scene, track, roadW) {
  const group = new THREE.Group();
  group.name = 'ramp-diegetics';

  // High-contrast Trackmania-style glowing elevation chevron decal for the 165° curved wall.
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, 256, 128);
  ctx.lineWidth = 15;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#ffffff';
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.moveTo(42, 102);
  ctx.lineTo(128, 22);
  ctx.lineTo(214, 102);
  ctx.stroke();
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(74, 110);
  ctx.lineTo(128, 56);
  ctx.lineTo(182, 110);
  ctx.stroke();
  // Tech side bracket ticks flanking the chevron
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(16, 42); ctx.lineTo(28, 42); ctx.lineTo(28, 88); ctx.lineTo(16, 88);
  ctx.moveTo(240, 42); ctx.lineTo(228, 42); ctx.lineTo(228, 88); ctx.lineTo(240, 88);
  ctx.stroke();
  const chevTex = new THREE.CanvasTexture(cv);
  chevTex.colorSpace = THREE.SRGBColorSpace;

  const chevrons = [];
  const chevGeo = new THREE.PlaneGeometry(roadW * 0.68, 1.55);
  const count = 18;
  const sampleAt = (u) => {
    const pts = track.pts;
    let lo = 0;
    let hi = pts.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (pts[mid].s < u) lo = mid;
      else hi = mid;
    }
    const a = pts[lo];
    const b = pts[hi];
    const span = Math.max(1e-5, b.s - a.s);
    const f = Math.max(0, Math.min(1, (u - a.s) / span));
    return {
      x: a.x + (b.x - a.x) * f,
      y: a.y + (b.y - a.y) * f,
      phi: a.phi + (b.phi - a.phi) * f,
    };
  };

  const totalLen = track.pts[track.pts.length - 1].s;
  const normal = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3(0, 0, 1);
  const basis = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const posV = new THREE.Vector3();
  const sclV = new THREE.Vector3(1, 1, 1);
  const mat4 = new THREE.Matrix4();

  // 1. Batched motorsport red/white/cyan side curb blocks hugging both curved-wall edges (3 draw calls).
  {
    const curbStep = 1.15;
    const curbSegs = Math.floor(totalLen / curbStep);
    const buckets = [[], [], []]; // 0: red, 1: white, 2: cyan
    for (let i = 0; i < curbSegs; i++) {
      const u = (i + 0.5) * curbStep;
      const pt = sampleAt(u);
      normal.set(-Math.sin(pt.phi), Math.cos(pt.phi), 0).normalize();
      tangent.set(Math.cos(pt.phi), Math.sin(pt.phi), 0).normalize();
      basis.makeBasis(tangent, normal, side);
      quat.setFromRotationMatrix(basis);
      const bucketIdx = i % 4 === 0 ? 0 : i % 4 === 2 ? 2 : 1;
      for (const zSign of [-1, 1]) {
        const z = zSign * (roadW * 0.5 - 0.14);
        posV.set(pt.x + normal.x * 0.045, pt.y + normal.y * 0.045, z);
        const m = new THREE.Matrix4().compose(posV, quat, sclV);
        buckets[bucketIdx].push(m);
      }
    }
    const curbGeo = new THREE.BoxGeometry(curbStep * 0.94, 0.055, 0.24);
    const curbMats = [
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff3558).multiplyScalar(1.25), toneMapped: false }),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0xeef6ff).multiplyScalar(1.08), toneMapped: false }),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0x28ebff).multiplyScalar(1.3), toneMapped: false }),
    ];
    for (let bi = 0; bi < 3; bi++) {
      if (!buckets[bi].length) continue;
      const im = new THREE.InstancedMesh(curbGeo, curbMats[bi], buckets[bi].length);
      for (let k = 0; k < buckets[bi].length; k++) im.setMatrixAt(k, buckets[bi][k]);
      group.add(im);
    }
  }

  // 2. Animated glowing elevation chevrons up the curved wall interior.
  for (let i = 0; i < count; i++) {
    const frac = i / (count - 1);
    const u = 2.6 + frac * (totalLen - 4.0);
    const pt = sampleAt(u);
    const mat = new THREE.MeshBasicMaterial({
      map: chevTex,
      color: 0x3ef0ff,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(chevGeo, mat);
    normal.set(-Math.sin(pt.phi), Math.cos(pt.phi), 0).normalize();
    tangent.set(Math.cos(pt.phi), Math.sin(pt.phi), 0).normalize();
    mesh.position.set(pt.x + normal.x * 0.085, pt.y + normal.y * 0.085, 0);
    basis.makeBasis(side, tangent, normal);
    mesh.quaternion.setFromRotationMatrix(basis);
    group.add(mesh);
    chevrons.push({ mesh, mat, frac, u });
  }

  // 3. Bold glowing altitude elevation markers (5m, 10m, 15m, 20m, APEX LAUNCH) on inner wall & truss side frame.
  function makeElevationTex(label, accentHex, isApex = false) {
    const mCv = document.createElement('canvas');
    mCv.width = 512;
    mCv.height = 128;
    const mCtx = mCv.getContext('2d');
    mCtx.clearRect(0, 0, 512, 128);
    // Dark contrast bar so text reads clearly in bright Alpine & Canyon daylight as well as City night.
    mCtx.fillStyle = isApex ? 'rgba(26, 8, 22, 0.86)' : 'rgba(8, 16, 30, 0.82)';
    mCtx.fillRect(10, 14, 492, 100);
    mCtx.strokeStyle = accentHex;
    mCtx.lineWidth = 6;
    mCtx.strokeRect(12, 16, 488, 96);
    // Side hazard ticks
    mCtx.fillStyle = accentHex;
    mCtx.fillRect(22, 26, 12, 76);
    mCtx.fillRect(478, 26, 12, 76);
    // Glowing telemetry typography
    mCtx.textAlign = 'center';
    mCtx.textBaseline = 'middle';
    mCtx.shadowColor = accentHex;
    mCtx.shadowBlur = 14;
    mCtx.fillStyle = '#ffffff';
    mCtx.font = isApex
      ? '900 50px "IBM Plex Mono", monospace'
      : '900 60px "IBM Plex Mono", monospace';
    mCtx.fillText(label, 256, 66);
    const tex = new THREE.CanvasTexture(mCv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  const findPointAtHeight = (targetY) => {
    const pts = track.pts;
    let best = pts[0];
    let bestDiff = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const diff = Math.abs(pts[i].y - targetY);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = pts[i];
      }
    }
    return best;
  };

  const markerSpecs = [
    { y: 5,  label: '05M ELEV',     sideLabel: '5m',          hex: '#32ecff', apex: false },
    { y: 10, label: '10M CLIMB',    sideLabel: '10m',         hex: '#5bf5c8', apex: false },
    { y: 15, label: '15M VERTICAL', sideLabel: '15m',         hex: '#ffd166', apex: false },
    { y: 20, label: '20M OVERHANG', sideLabel: '20m',         hex: '#ff8a3d', apex: false },
    { y: null, label: 'APEX LAUNCH', sideLabel: 'APEX LAUNCH', hex: '#ff3d9a', apex: true },
  ];
  const wallMarkerGeo = new THREE.PlaneGeometry(roadW * 0.78, 0.88);
  const sidePlacardGeo = new THREE.PlaneGeometry(3.2, 0.92);
  const maxTrackX = Math.max(...track.pts.map(p => p.x));
  const trussX = maxTrackX + 2.4;

  for (const spec of markerSpecs) {
    const pt = spec.apex ? sampleAt(totalLen - 1.35) : findPointAtHeight(spec.y);
    const wallTex = makeElevationTex(spec.label, spec.hex, spec.apex);
    const wallMat = new THREE.MeshBasicMaterial({
      map: wallTex,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const wallMesh = new THREE.Mesh(wallMarkerGeo, wallMat);
    normal.set(-Math.sin(pt.phi), Math.cos(pt.phi), 0).normalize();
    tangent.set(Math.cos(pt.phi), Math.sin(pt.phi), 0).normalize();
    wallMesh.position.set(pt.x + normal.x * 0.098, pt.y + normal.y * 0.098, 0);
    basis.makeBasis(side, tangent, normal);
    wallMesh.quaternion.setFromRotationMatrix(basis);
    group.add(wallMesh);

    // Side truss elevation board facing +Z toward the camera.
    const sideTex = makeElevationTex(spec.sideLabel, spec.hex, spec.apex);
    const sideMat = new THREE.MeshBasicMaterial({
      map: sideTex,
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const sideBoard = new THREE.Mesh(sidePlacardGeo, sideMat);
    if (spec.apex) {
      sideBoard.position.set(track.top.x + 1.4, track.top.y + 1.55, -(roadW * 0.5 + 0.55));
    } else {
      sideBoard.position.set(trussX + 0.8, spec.y, -(roadW * 0.5 + 0.45));
    }
    group.add(sideBoard);
  }

  // Vertical neon structural edge strips up the outer truss tower frame (2 lightweight boxes).
  const towerH = Math.max(...track.pts.map(p => p.y)) + 1.4;
  const towerStripMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0x2ceeff).multiplyScalar(1.65),
    toneMapped: false,
  });
  const towerStripGeo = new THREE.BoxGeometry(0.14, towerH, 0.14);
  for (const zSign of [-1, 1]) {
    const strip = new THREE.Mesh(towerStripGeo, towerStripMat);
    strip.position.set(trussX + 1.72, towerH * 0.5, zSign * (roadW * 0.5 - 0.16));
    group.add(strip);
  }

  // 4. Glowing cyan -> magenta detachment crest arches + overhead APEX LAUNCH banner at top launch lip.
  const top = track.top;
  const crestGroup = new THREE.Group();
  const topNormal = new THREE.Vector3(-Math.sin(top.phi), Math.cos(top.phi), 0).normalize();
  const topTangent = new THREE.Vector3(Math.cos(top.phi), Math.sin(top.phi), 0).normalize();
  crestGroup.position.set(top.x, top.y, 0);
  basis.makeBasis(topTangent, topNormal, side);
  crestGroup.quaternion.setFromRotationMatrix(basis);

  const archCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, -roadW * 0.54),
    new THREE.Vector3(0, 2.2, -roadW * 0.58),
    new THREE.Vector3(0, 3.95, -roadW * 0.32),
    new THREE.Vector3(0, 4.35, 0),
    new THREE.Vector3(0, 3.95, roadW * 0.32),
    new THREE.Vector3(0, 2.2, roadW * 0.58),
    new THREE.Vector3(0, 0, roadW * 0.54),
  ]);
  const crestMatCyan = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0x28f0ff).multiplyScalar(1.95),
    toneMapped: false,
  });
  const crestMatPink = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0xff3494).multiplyScalar(1.95),
    toneMapped: false,
  });
  const archPrimary = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 44, 0.11, 8, false), crestMatPink);
  const archSecondary = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 44, 0.08, 8, false), crestMatCyan);
  archSecondary.position.x = -1.35;
  const lipBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.1, roadW * 1.1),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff4da6).multiplyScalar(2.0), toneMapped: false }),
  );
  lipBar.position.y = 0.06;
  const apexBanner = new THREE.Mesh(
    new THREE.PlaneGeometry(roadW * 0.96, 1.05),
    new THREE.MeshBasicMaterial({
      map: makeElevationTex('APEX LAUNCH', '#ff429e', true),
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );
  apexBanner.position.set(0, 4.55, 0);
  apexBanner.rotation.y = Math.PI / 2;
  crestGroup.add(archPrimary, archSecondary, lipBar, apexBanner);
  group.add(crestGroup);

  scene.add(group);

  const cyanCol = new THREE.Color(0x28efff);
  const goldCol = new THREE.Color(0xffcf52);
  const pinkCol = new THREE.Color(0xff3696);
  const tmpCol = new THREE.Color();

  function update(t, st) {
    const climbing = st && st.mode === 'road' && st.u > 0;
    const waveSpeed = climbing ? 4.8 : 2.3;
    for (let i = 0; i < chevrons.length; i++) {
      const ch = chevrons[i];
      const wave = 0.5 + 0.5 * Math.sin(t * waveSpeed - ch.frac * 9.5);
      const boost = climbing && Math.abs(st.u - ch.u) < 6 ? 1.65 : 1.0;
      if (ch.frac < 0.55) {
        tmpCol.copy(cyanCol).lerp(goldCol, ch.frac / 0.55);
      } else {
        tmpCol.copy(goldCol).lerp(pinkCol, (ch.frac - 0.55) / 0.45);
      }
      tmpCol.multiplyScalar((0.88 + wave * 1.05) * boost);
      ch.mat.color.copy(tmpCol);
      ch.mat.opacity = 0.34 + wave * 0.58;
    }
    const pulse = 1.45 + 0.5 * Math.sin(t * 5.2);
    crestMatPink.color.setHex(0xff3494).multiplyScalar(pulse);
    crestMatCyan.color.setHex(0x28f0ff).multiplyScalar(1.45 + 0.5 * Math.cos(t * 5.2));
    towerStripMat.color.setHex(0x2ceeff).multiplyScalar(1.25 + 0.35 * Math.sin(t * 3.4));
  }

  return { group, update };
}

export function createHoloTargetPad(THREE, scene, pad, roadW) {
  const group = new THREE.Group();
  group.name = 'holo-target-pad';

  const padWidth = Math.abs(pad.xMax - pad.xMin);
  const padCenterX = (pad.xMin + pad.xMax) / 2;
  const sweetWidth = Math.abs(pad.sweetMax - pad.sweetMin);
  const sweetCenterX = (pad.sweetMin + pad.sweetMax) / 2;

  // High-resolution procedural holographic runway pad texture.
  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, 1024, 256);

  // Translucent dark-cyan target deck fill.
  const deckGrad = ctx.createLinearGradient(0, 0, 1024, 0);
  deckGrad.addColorStop(0, 'rgba(20, 175, 220, 0.04)');
  deckGrad.addColorStop(0.25, 'rgba(38, 226, 245, 0.16)');
  deckGrad.addColorStop(0.5, 'rgba(255, 209, 102, 0.26)');
  deckGrad.addColorStop(0.75, 'rgba(38, 226, 245, 0.16)');
  deckGrad.addColorStop(1, 'rgba(20, 175, 220, 0.04)');
  ctx.fillStyle = deckGrad;
  ctx.fillRect(8, 12, 1008, 232);

  // Outer holographic border & corner brackets.
  ctx.strokeStyle = '#4beeff';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 14, 1004, 228);

  // Distance tick markers across the pad.
  ctx.strokeStyle = 'rgba(111, 240, 208, 0.65)';
  ctx.lineWidth = 3;
  for (let i = 1; i < 12; i++) {
    const tx = (1024 / 12) * i;
    ctx.beginPath();
    ctx.moveTo(tx, 14);
    ctx.lineTo(tx, 46);
    ctx.moveTo(tx, 210);
    ctx.lineTo(tx, 242);
    ctx.stroke();
  }

  // Sweet-spot bullseye concentric circles and crosshairs.
  const cx = 512;
  const cy = 128;
  for (const [r, col, lw] of [[96, '#4beeff', 3], [68, '#6ff0d0', 4], [40, '#ffd166', 5]]) {
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 120, cy);
  ctx.lineTo(cx - 48, cy);
  ctx.moveTo(cx + 48, cy);
  ctx.lineTo(cx + 120, cy);
  ctx.stroke();

  ctx.fillStyle = '#ffe594';
  ctx.font = '700 22px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('TARGET ZONE // SWEET SPOT', cx, 44);
  ctx.fillStyle = '#7bf4ff';
  ctx.font = '600 18px "IBM Plex Mono", monospace';
  ctx.fillText('-15M              -5M               +5M              +15M', cx, 230);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const padMat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const padMesh = new THREE.Mesh(new THREE.PlaneGeometry(padWidth, roadW + 1.4).rotateX(-Math.PI / 2), padMat);
  padMesh.position.set(padCenterX, 0.068, 0);
  group.add(padMesh);

  // Subtle pulsing inner bullseye ring.
  const pulseRingMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0xffd166).multiplyScalar(1.55),
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const pulseRing = new THREE.Mesh(new THREE.RingGeometry(1.55, 1.95, 36).rotateX(-Math.PI / 2), pulseRingMat);
  pulseRing.position.set(sweetCenterX, 0.075, 0);
  group.add(pulseRing);

  // Holographic corner beacon pylons framing the sweet spot.
  const pylonGeo = new THREE.CylinderGeometry(0.05, 0.14, 3.4, 8, 1, true);
  const pylonMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0x4beeff).multiplyScalar(1.3),
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  for (const bx of [sweetCenterX - sweetWidth * 0.5, sweetCenterX + sweetWidth * 0.5]) {
    for (const bz of [-(roadW * 0.5 + 0.7), roadW * 0.5 + 0.7]) {
      const beam = new THREE.Mesh(pylonGeo, pylonMat);
      beam.position.set(bx, 1.75, bz);
      group.add(beam);
    }
  }

  scene.add(group);

  function update(t) {
    const s = 1 + 0.14 * Math.sin(t * 3.4);
    pulseRing.scale.set(s, 1, s);
    pulseRingMat.opacity = 0.45 + 0.35 * (0.5 + 0.5 * Math.sin(t * 3.4));
    pylonMat.opacity = 0.2 + 0.12 * Math.sin(t * 4.5);
  }

  return { group, update };
}

export function createAtmosphere(THREE, scene, glowTex) {
  const rand = makePrng(77813);
  const MAX_RAIN = 420;
  const rainGeo = new THREE.PlaneGeometry(0.018, 1.35);
  const rainMat = new THREE.MeshBasicMaterial({
    color: 0xaef4ff,
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, MAX_RAIN);
  rainMesh.frustumCulled = false;
  rainMesh.renderOrder = 4;

  const drops = Array.from({ length: MAX_RAIN }, () => ({
    x: (rand() - 0.5) * 62,
    y: rand() * 34,
    z: (rand() - 0.5) * 38,
    speed: 22 + rand() * 14,
    scaleY: 0.75 + rand() * 0.7,
    tint: rand() > 0.78 ? 0xff70b8 : 0x7ef2ff,
  }));

  const m4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -0.17));
  const scl = new THREE.Vector3();
  const col = new THREE.Color();

  for (let i = 0; i < MAX_RAIN; i++) {
    rainMesh.setColorAt(i, col.setHex(drops[i].tint));
  }
  if (rainMesh.instanceColor) rainMesh.instanceColor.needsUpdate = true;
  scene.add(rainMesh);

  // Subtle low-lying runway mist catching the neon city glow.
  const mistGroup = new THREE.Group();
  const mistGeo = new THREE.PlaneGeometry(24, 6.5);
  const mistStrips = [];
  for (let i = 0; i < 14; i++) {
    const tint = i % 3 === 0 ? 0x28c6e8 : i % 3 === 1 ? 0x8a3a72 : 0x1d4d73;
    const mat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: tint,
      transparent: true,
      opacity: 0.085,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(mistGeo, mat);
    const offset = -22 + i * 3.8;
    const zPos = -7 - (i % 4) * 5.2;
    mesh.position.set(offset, 1.45 + (i % 3) * 0.55, zPos);
    mistGroup.add(mesh);
    mistStrips.push({ mesh, offset, zPos, speed: 1.2 + (i % 4) * 0.45 });
  }
  scene.add(mistGroup);

  function update(dt, t, anchorPos, quality, reducedMotion, isSoftware = false) {
    const targetCount = reducedMotion || quality === 'low'
      ? 0
      : isSoftware ? 140 : (quality === 'medium' ? 210 : MAX_RAIN);
    rainMesh.count = targetCount;
    if (targetCount > 0) {
      const ax = anchorPos.x;
      const ay = Math.max(8, anchorPos.y + 4);
      const az = anchorPos.z * 0.35;
      for (let i = 0; i < targetCount; i++) {
        const d = drops[i];
        d.y -= d.speed * dt;
        d.x -= d.speed * 0.17 * dt;
        if (d.y < 0.2) {
          d.y += 34;
          d.x = (rand() - 0.5) * 62;
        }
        // Wrap smoothly around camera/car anchor, keeping drops clear of the immediate lens plane.
        const rx = ax + ((((d.x - ax + 31) % 62) + 62) % 62) - 31;
        const ry = ((((d.y - (ay - 17)) % 34) + 34) % 34) + Math.max(0.2, ay - 17);
        const rz = az + d.z - 5.5;
        m4.compose(pos.set(rx, ry, rz), quat, scl.set(1, d.scaleY, 1));
        rainMesh.setMatrixAt(i, m4);
      }
      rainMesh.instanceMatrix.needsUpdate = true;
    }

    mistGroup.visible = quality !== 'low';
    if (mistGroup.visible) {
      const baseX = Math.floor(anchorPos.x / 60) * 60;
      for (let i = 0; i < mistStrips.length; i++) {
        const ms = mistStrips[i];
        const drift = reducedMotion ? 0 : Math.sin(t * 0.35 + i) * 3.2;
        ms.mesh.position.x = baseX + (ms.offset * 2.2) + drift;
      }
    }
  }

  return { rainMesh, mistGroup, update };
}

export function createHeadlightBeams(THREE, body) {
  const beamVert = /* glsl */ `
    varying vec2 vUv;
    varying vec3 vNormalView;
    varying vec3 vViewDir;
    void main() {
      vUv = uv;
      vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
      vNormalView = normalize(normalMatrix * normal);
      vViewDir = normalize(-mvPos.xyz);
      gl_Position = projectionMatrix * mvPos;
    }
  `;
  const beamFrag = /* glsl */ `
    uniform vec3 uColor;
    uniform float uOpacity;
    varying vec2 vUv;
    varying vec3 vNormalView;
    varying vec3 vViewDir;
    void main() {
      // Cone UV.y runs 1.0 at apex (car headlight) down to 0.0 at far base.
      float axial = pow(clamp(vUv.y, 0.0, 1.0), 1.95) * smoothstep(1.0, 0.91, vUv.y);
      float edge = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 2.1);
      float alpha = axial * edge * uOpacity;
      gl_FragColor = vec4(uColor * (0.9 + 0.45 * vUv.y), alpha);
    }
  `;

  // Cone with apex at origin, extending along +X for 11.2m.
  const geo = new THREE.ConeGeometry(1.18, 11.2, 20, 1, true);
  geo.translate(0, -5.6, 0);
  geo.rotateZ(Math.PI / 2);

  const mat = new THREE.ShaderMaterial({
    vertexShader: beamVert,
    fragmentShader: beamFrag,
    uniforms: {
      uColor: { value: new THREE.Color(0x9ff6ff) },
      uOpacity: { value: 0.14 },
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });

  const leftBeam = new THREE.Mesh(geo, mat);
  const rightBeam = new THREE.Mesh(geo, mat);
  leftBeam.position.set(2.05, -0.02, -0.52);
  rightBeam.position.set(2.05, -0.02, 0.52);
  leftBeam.renderOrder = 3;
  rightBeam.renderOrder = 3;
  body.add(leftBeam, rightBeam);

  return {
    setColor(hex) { mat.uniforms.uColor.value.set(hex); },
    setIntensity(v) { mat.uniforms.uOpacity.value = v; },
    setVisible(v) { leftBeam.visible = rightBeam.visible = !!v; },
  };
}

export function createTaillightRibbons(THREE, scene) {
  const MAX_PTS = 74;

  function makeRibbon() {
    const positions = new Float32Array(MAX_PTS * 2 * 3);
    const colors = new Float32Array(MAX_PTS * 2 * 3);
    const indices = [];
    for (let i = 0; i < MAX_PTS - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.setDrawRange(0, 0);

    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    scene.add(mesh);

    return { mesh, geo, positions, colors, pts: [] };
  }

  const left = makeRibbon();
  const right = makeRibbon();
  const tangent = new THREE.Vector3();
  const toCam = new THREE.Vector3();
  const sideDir = new THREE.Vector3();
  const hotPink = new THREE.Color(0xff2685);
  const brightCore = new THREE.Color(0xff8ad4);
  const cyanAccent = new THREE.Color(0x4ef0ff);
  const workCol = new THREE.Color();

  function updateRibbon(ribbon, worldPos, dt, camPos, active, boostMix, widthScale) {
    for (let i = ribbon.pts.length - 1; i >= 0; i--) {
      ribbon.pts[i].age += dt;
      if (ribbon.pts[i].age > ribbon.pts[i].maxAge) {
        ribbon.pts.splice(i, 1);
      }
    }
    if (active) {
      const prev = ribbon.pts[0];
      if (!prev || prev.pos.distanceToSquared(worldPos) > 0.045) {
        ribbon.pts.unshift({ pos: worldPos.clone(), age: 0, maxAge: 1.05, boost: boostMix });
        if (ribbon.pts.length > MAX_PTS) ribbon.pts.length = MAX_PTS;
      }
    }

    const n = ribbon.pts.length;
    if (n < 2) {
      ribbon.geo.setDrawRange(0, 0);
      return;
    }

    for (let i = 0; i < n; i++) {
      const cur = ribbon.pts[i];
      const next = ribbon.pts[Math.min(i + 1, n - 1)];
      const prev = ribbon.pts[Math.max(i - 1, 0)];
      tangent.subVectors(prev.pos, next.pos);
      if (tangent.lengthSq() < 1e-6) tangent.set(1, 0, 0);
      else tangent.normalize();

      toCam.subVectors(camPos, cur.pos).normalize();
      sideDir.crossVectors(tangent, toCam);
      if (sideDir.lengthSq() < 1e-6) sideDir.set(0, 1, 0);
      else sideDir.normalize();

      const lifeT = Math.max(0, 1 - cur.age / cur.maxAge);
      const indexT = 1 - i / (n - 1);
      const fade = lifeT * lifeT * indexT;
      const halfW = (0.04 + 0.145 * fade) * widthScale;

      const vIdx = i * 6;
      ribbon.positions[vIdx] = cur.pos.x + sideDir.x * halfW;
      ribbon.positions[vIdx + 1] = cur.pos.y + sideDir.y * halfW;
      ribbon.positions[vIdx + 2] = cur.pos.z + sideDir.z * halfW;
      ribbon.positions[vIdx + 3] = cur.pos.x - sideDir.x * halfW;
      ribbon.positions[vIdx + 4] = cur.pos.y - sideDir.y * halfW;
      ribbon.positions[vIdx + 5] = cur.pos.z - sideDir.z * halfW;

      workCol.copy(hotPink).lerp(brightCore, fade * 0.55).lerp(cyanAccent, cur.boost * 0.35);
      const gain = fade * (1.55 + cur.boost * 0.6);
      const r = workCol.r * gain;
      const g = workCol.g * gain;
      const b = workCol.b * gain;
      ribbon.colors[vIdx] = r;
      ribbon.colors[vIdx + 1] = g;
      ribbon.colors[vIdx + 2] = b;
      ribbon.colors[vIdx + 3] = r;
      ribbon.colors[vIdx + 4] = g;
      ribbon.colors[vIdx + 5] = b;
    }

    ribbon.geo.attributes.position.needsUpdate = true;
    ribbon.geo.attributes.color.needsUpdate = true;
    ribbon.geo.setDrawRange(0, (n - 1) * 6);
  }

  function sample(leftWorldPos, rightWorldPos, dt, camPos, opts = {}) {
    const active = !!opts.active;
    const boostMix = opts.boostMix || 0;
    const widthScale = opts.widthScale || 1;
    updateRibbon(left, leftWorldPos, dt, camPos, active, boostMix, widthScale);
    updateRibbon(right, rightWorldPos, dt, camPos, active, boostMix, widthScale);
  }

  function reset() {
    left.pts.length = 0;
    right.pts.length = 0;
    left.geo.setDrawRange(0, 0);
    right.geo.setDrawRange(0, 0);
  }

  return { sample, reset };
}

export function createTouchdownRing(THREE, scene) {
  const geo = new THREE.RingGeometry(0.75, 1.0, 48).rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0x6ff0d0).multiplyScalar(1.8),
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const ring = new THREE.Mesh(geo, mat);
  ring.visible = false;
  ring.renderOrder = 3;
  scene.add(ring);

  const innerRingMat = mat.clone();
  const innerRing = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.62, 40).rotateX(-Math.PI / 2), innerRingMat);
  innerRing.visible = false;
  innerRing.renderOrder = 3;
  scene.add(innerRing);

  let age = 99;
  const maxAge = 0.85;

  function trigger(x, z, isGold = false) {
    age = 0;
    const hex = isGold ? 0xffd166 : 0x6ff0d0;
    mat.color.setHex(hex).multiplyScalar(1.85);
    innerRingMat.color.setHex(isGold ? 0xfff0b0 : 0x58e2ff).multiplyScalar(1.65);
    ring.position.set(x, 0.09, z);
    innerRing.position.set(x, 0.095, z);
    ring.visible = true;
    innerRing.visible = true;
  }

  function update(dt) {
    if (age >= maxAge) return;
    age += dt;
    const t = Math.min(1, age / maxAge);
    const ease = 1 - Math.pow(1 - t, 3);
    const radius = 1.4 + ease * 13.5;
    ring.scale.set(radius, 1, radius);
    mat.opacity = (1 - t) * (1 - t) * 0.9;
    const innerR = 0.9 + ease * 8.2;
    innerRing.scale.set(innerR, 1, innerR);
    innerRingMat.opacity = (1 - t) * 0.65;
    if (t >= 1) {
      ring.visible = false;
      innerRing.visible = false;
    }
  }

  function reset() {
    age = maxAge;
    ring.visible = false;
    innerRing.visible = false;
  }

  return { trigger, update, reset };
}

export function createSkyHoops(THREE, scene, initialCourse) {
  const root = new THREE.Group();
  root.name = 'stunt-sky-hoops';
  scene.add(root);

  const pipGeo = new THREE.OctahedronGeometry(0.28, 0);
  const shardGeo = new THREE.OctahedronGeometry(0.22, 0);
  let items = [];
  let currentCourseId = '';

  function disposeItems() {
    for (const item of items) {
      root.remove(item.group);
      item.group.traverse(obj => {
        if (obj.geometry && obj.geometry !== pipGeo && obj.geometry !== shardGeo) {
          obj.geometry.dispose();
        }
        if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose?.());
        else obj.material?.dispose?.();
      });
    }
    items = [];
  }

  function build(course) {
    if (!course) return;
    if (course.id === currentCourseId && items.length === course.rings.length) {
      reset();
      return;
    }
    disposeItems();
    currentCourseId = course.id;

    for (let i = 0; i < course.rings.length; i++) {
      const r = course.rings[i];
      const isGold = r.kind === 'gold';
      const primaryHex = isGold ? 0xffd166 : 0x00e5ff;
      const accentHex = isGold ? 0xff8c1a : 0x7efaff;

      const group = new THREE.Group();
      group.position.set(r.x, r.y, r.z || 0);

      const torusMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(primaryHex).multiplyScalar(1.35),
        transparent: true,
        opacity: 0.92,
        toneMapped: false,
      });
      const torus = new THREE.Mesh(new THREE.TorusGeometry(r.r, 0.22, 8, 28), torusMat);
      torus.rotation.y = Math.PI / 2;
      group.add(torus);

      const innerMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(accentHex).multiplyScalar(1.25),
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      const inner = new THREE.Mesh(new THREE.TorusGeometry(Math.max(1, r.r - 0.34), 0.065, 6, 24), innerMat);
      inner.rotation.y = Math.PI / 2;
      group.add(inner);

      // Four orbiting chevron pips distinguish ring silhouettes against both night & daylight skies.
      const pipsGroup = new THREE.Group();
      const pipMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(primaryHex).multiplyScalar(1.4),
        transparent: true,
        opacity: 0.9,
        toneMapped: false,
      });
      for (let p = 0; p < 4; p++) {
        const ang = (p / 4) * Math.PI * 2;
        const pip = new THREE.Mesh(pipGeo, pipMat);
        pip.position.set(0, Math.cos(ang) * (r.r + 0.55), Math.sin(ang) * (r.r + 0.55));
        pipsGroup.add(pip);
      }
      group.add(pipsGroup);

      // Lightweight shatter shards shown only during pass-through expand animation.
      const shardsGroup = new THREE.Group();
      shardsGroup.visible = false;
      const shardMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(accentHex).multiplyScalar(1.5),
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      const shardDirs = [];
      for (let s = 0; s < 8; s++) {
        const ang = (s / 8) * Math.PI * 2;
        const shard = new THREE.Mesh(shardGeo, shardMat);
        const dirY = Math.cos(ang);
        const dirZ = Math.sin(ang);
        shard.position.set(0, dirY * r.r, dirZ * r.r);
        shardsGroup.add(shard);
        shardDirs.push([dirY, dirZ, s % 2 ? 1 : -1]);
      }
      group.add(shardsGroup);

      root.add(group);
      items.push({
        id: r.id,
        index: i,
        ring: r,
        isGold,
        group,
        torus,
        torusMat,
        inner,
        innerMat,
        pipsGroup,
        pipMat,
        shardsGroup,
        shardMat,
        shardDirs,
        collected: false,
        shatterAge: -1,
      });
    }
  }

  function reset() {
    for (const item of items) {
      item.collected = false;
      item.shatterAge = -1;
      item.group.visible = true;
      item.group.scale.setScalar(1);
      item.torus.scale.setScalar(1);
      item.inner.scale.setScalar(1);
      item.torusMat.opacity = 0.92;
      item.innerMat.opacity = 0.78;
      item.pipMat.opacity = 0.9;
      item.torusMat.color.setHex(item.isGold ? 0xffd166 : 0x00e5ff).multiplyScalar(1.35);
      item.pipsGroup.visible = true;
      item.shardsGroup.visible = false;
      item.shardMat.opacity = 0;
    }
  }

  function triggerShatter(ringId) {
    const item = items.find(m => m.id === ringId);
    if (!item) return;
    item.collected = true;
    item.shatterAge = 0;
    item.pipsGroup.visible = false;
    item.shardsGroup.visible = true;
    item.shardMat.opacity = 0.95;
  }

  function update(dt, tm, carPos, collectedSet) {
    const nextIdx = items.findIndex(item => !item.collected && (!collectedSet || !collectedSet.has(item.id)));
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (collectedSet && collectedSet.has(item.id) && !item.collected) {
        triggerShatter(item.id);
      }

      if (item.shatterAge >= 0) {
        item.shatterAge += dt;
        const p = Math.min(1, item.shatterAge / 0.55);
        const ease = 1 - Math.pow(1 - p, 3);
        item.torus.scale.setScalar(1 + ease * 1.45);
        item.inner.scale.setScalar(1 + ease * 1.15);
        item.inner.rotation.x += dt * 7;
        item.torusMat.opacity = (1 - p) * 0.9;
        item.innerMat.opacity = (1 - p) * 0.75;
        item.shardMat.opacity = (1 - p) * 0.95;
        const children = item.shardsGroup.children;
        for (let s = 0; s < children.length; s++) {
          const [dy, dz, dirX] = item.shardDirs[s];
          const rad = item.ring.r * (1 + ease * 1.25);
          children[s].position.set(dirX * ease * 2.2, dy * rad, dz * rad);
          children[s].rotation.x += dt * 8;
          children[s].rotation.y += dt * 6;
        }
        if (p >= 1) {
          item.group.visible = false;
          item.shatterAge = -1;
        }
        continue;
      }

      if (item.collected) {
        item.group.visible = false;
        continue;
      }

      const isNext = i === nextIdx;
      const pulse = 1 + (isNext ? 0.055 : 0.025) * Math.sin(tm * (isNext ? 5.2 : 3.0) + i * 0.9);
      item.group.scale.setScalar(pulse);
      item.pipsGroup.rotation.x = tm * (item.isGold ? 0.9 : 1.35) + i * 0.7;
      item.inner.rotation.z = Math.sin(tm * 1.8 + i) * 0.1;
      const distBoost = carPos && Math.abs(carPos.x - item.ring.x) < 42 ? 1.22 : 1.0;
      const gain = (isNext ? 1.5 : 1.22) * distBoost;
      item.torusMat.color.setHex(item.isGold ? 0xffd166 : 0x00e5ff).multiplyScalar(gain);
      item.torusMat.opacity = isNext ? 0.98 : 0.86;
    }
  }

  build(initialCourse);

  return { group: root, setCourse: build, reset, triggerShatter, update };
}

export function createBullseyePad(THREE, scene, initialPad) {
  const group = new THREE.Group();
  group.name = 'bullseye-pad';
  scene.add(group);

  let currentKey = '';
  let pulseRing = null;
  let pulseMat = null;
  let pylonMat = null;

  function makeLabelTex(outerMult, innerMult) {
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 512;
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Outer arc crosshair markings
    ctx.strokeStyle = 'rgba(75, 238, 255, 0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(256, 20); ctx.lineTo(256, 95);
    ctx.moveTo(256, 417); ctx.lineTo(256, 492);
    ctx.moveTo(20, 256); ctx.lineTo(95, 256);
    ctx.moveTo(417, 256); ctx.lineTo(492, 256);
    ctx.stroke();

    ctx.fillStyle = '#7bf4ff';
    ctx.font = '700 28px "IBM Plex Mono", monospace';
    ctx.fillText(`TARGET ×${outerMult}`, 256, 78);
    ctx.fillText(`×${outerMult}`, 256, 434);

    ctx.fillStyle = '#ffe594';
    ctx.font = '900 48px "IBM Plex Mono", monospace';
    ctx.fillText(`×${innerMult}`, 256, 240);
    ctx.font = '700 20px "IBM Plex Mono", monospace';
    ctx.fillText('BULLSEYE', 256, 286);

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function disposeChildren() {
    while (group.children.length) {
      const child = group.children.pop();
      child.traverse(obj => {
        obj.geometry?.dispose?.();
        obj.material?.map?.dispose?.();
        obj.material?.dispose?.();
      });
    }
    pulseRing = null;
    pulseMat = null;
    pylonMat = null;
  }

  function setPad(pad) {
    if (!pad) return;
    const key = [pad.centerX, pad.centerZ, pad.outerRadius, pad.innerRadius, pad.outerMult, pad.innerMult].join('|');
    if (key === currentKey) return;
    currentKey = key;
    disposeChildren();

    group.position.set(pad.centerX, 0, pad.centerZ || 0);

    // Dark translucent disc base so the target stays crisp on snow, desert, and night tarmac.
    const baseDisc = new THREE.Mesh(
      new THREE.CircleGeometry(pad.outerRadius, 36).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0x091b2b,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
      }),
    );
    baseDisc.position.y = 0.064;
    group.add(baseDisc);

    // Outer cyan ring (×1.25 zone)
    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(pad.outerRadius - 0.65, pad.outerRadius, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0x36e6ff).multiplyScalar(1.35),
        transparent: true,
        opacity: 0.92,
        toneMapped: false,
      }),
    );
    outerRing.position.y = 0.072;
    group.add(outerRing);

    // Mid mint guide ring
    const midR = pad.outerRadius * 0.64;
    const midRing = new THREE.Mesh(
      new THREE.RingGeometry(midR - 0.28, midR, 36).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0x6ff0d0).multiplyScalar(1.2),
        transparent: true,
        opacity: 0.72,
        toneMapped: false,
      }),
    );
    midRing.position.y = 0.073;
    group.add(midRing);

    // Inner gold bullseye filled core (×1.5 zone)
    const bullFill = new THREE.Mesh(
      new THREE.CircleGeometry(pad.innerRadius, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0xffbd2e).multiplyScalar(1.15),
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    bullFill.position.y = 0.074;
    group.add(bullFill);

    const bullBorder = new THREE.Mesh(
      new THREE.RingGeometry(pad.innerRadius - 0.42, pad.innerRadius, 36).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0xffdf6b).multiplyScalar(1.45),
        transparent: true,
        opacity: 0.96,
        toneMapped: false,
      }),
    );
    bullBorder.position.y = 0.076;
    group.add(bullBorder);

    // Decal labels rotated toward camera reading along the runway.
    const decal = new THREE.Mesh(
      new THREE.PlaneGeometry(pad.outerRadius * 1.9, pad.outerRadius * 1.9).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: makeLabelTex(pad.outerMult ?? 1.25, pad.innerMult ?? 1.5),
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    decal.position.y = 0.079;
    group.add(decal);

    // Animated pulse ring centered on the bullseye.
    pulseMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xffd166).multiplyScalar(1.5),
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    pulseRing = new THREE.Mesh(
      new THREE.RingGeometry(pad.innerRadius * 0.72, pad.innerRadius * 0.88, 32).rotateX(-Math.PI / 2),
      pulseMat,
    );
    pulseRing.position.y = 0.082;
    group.add(pulseRing);

    // Low-poly beacon pylons framing the bullseye along the runway shoulders (never cast shadows).
    const pylonGeo = new THREE.CylinderGeometry(0.06, 0.16, 3.6, 6, 1, true);
    pylonMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xffd166).multiplyScalar(1.25),
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const rPylon = pad.innerRadius * 0.95;
    for (const ang of [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75]) {
      const pylon = new THREE.Mesh(pylonGeo, pylonMat);
      pylon.position.set(Math.cos(ang) * rPylon, 1.8, Math.sin(ang) * rPylon);
      group.add(pylon);
    }
  }

  function update(tm) {
    if (pulseRing && pulseMat) {
      const s = 1 + 0.32 * ((tm * 0.85) % 1);
      pulseRing.scale.set(s, 1, s);
      pulseMat.opacity = (1 - (tm * 0.85) % 1) * 0.78;
    }
    if (pylonMat) {
      pylonMat.opacity = 0.24 + 0.14 * (0.5 + 0.5 * Math.sin(tm * 3.8));
    }
  }

  setPad(initialPad);

  return { group, setPad, update };
}

export function createLandingPredictor(THREE, scene) {
  const group = new THREE.Group();
  group.name = 'landing-predictor-ring';
  group.visible = false;
  scene.add(group);

  // Crisp procedural crosshair/reticle texture (white tintable via material color).
  const cv = document.createElement('canvas');
  cv.width = cv.height = 512;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);
  ctx.translate(256, 256);

  // Outer segmented motorsport lock-on arcs
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const a0 = i * (Math.PI / 2) + 0.22;
    const a1 = a0 + Math.PI / 2 - 0.44;
    ctx.beginPath();
    ctx.arc(0, 0, 212, a0, a1);
    ctx.stroke();
  }

  // Inner dashed precision ring
  ctx.lineWidth = 7;
  ctx.setLineDash([22, 16]);
  ctx.beginPath();
  ctx.arc(0, 0, 138, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Four cardinal crosshair ticks + center touchdown bullseye pip
  ctx.lineWidth = 8;
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate(i * (Math.PI / 2));
    ctx.beginPath();
    ctx.moveTo(0, -238);
    ctx.lineTo(0, -162);
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.fill();

  const reticleTex = new THREE.CanvasTexture(cv);
  reticleTex.colorSpace = THREE.SRGBColorSpace;
  reticleTex.anisotropy = 4;

  // Dark contrast halo backing so the predictor pops cleanly on bright Alpine & Canyon surfaces.
  const backingMat = new THREE.MeshBasicMaterial({
    color: 0x060b16,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  });
  const backingDisc = new THREE.Mesh(
    new THREE.CircleGeometry(2.65, 32).rotateX(-Math.PI / 2),
    backingMat,
  );
  backingDisc.position.y = 0.082;
  group.add(backingDisc);

  // Main rotating reticle decal.
  const reticleMat = new THREE.MeshBasicMaterial({
    map: reticleTex,
    color: new THREE.Color(0x34f5c5).multiplyScalar(1.45),
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
    toneMapped: false,
  });
  const reticleMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(5.2, 5.2).rotateX(-Math.PI / 2),
    reticleMat,
  );
  reticleMesh.position.y = 0.086;
  reticleMesh.renderOrder = 3;
  group.add(reticleMesh);

  // Expanding additive sonar pulse ring.
  const sonarMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0x34f5c5).multiplyScalar(1.6),
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const sonarRing = new THREE.Mesh(
    new THREE.RingGeometry(1.75, 2.15, 36).rotateX(-Math.PI / 2),
    sonarMat,
  );
  sonarRing.position.y = 0.089;
  sonarRing.renderOrder = 3;
  group.add(sonarRing);

  // Subtle vertical holographic landing spire visible from high altitude.
  const spireMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0x34f5c5).multiplyScalar(1.3),
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const spireMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.26, 2.2, 10, 1, true),
    spireMat,
  );
  spireMesh.position.y = 1.18;
  spireMesh.renderOrder = 3;
  group.add(spireMesh);

  const COL_GOLD = new THREE.Color(0xffd166);
  const COL_SAFE = new THREE.Color(0x34f5c5);
  const COL_DANGER = new THREE.Color(0xff4d6d);
  const activeCol = new THREE.Color(0x34f5c5);

  let smoothX = 0;
  let tracked = false;

  function reset() {
    tracked = false;
    group.visible = false;
  }

  function update(dt, tm, pred, bullseye) {
    if (!pred || !pred.valid || !Number.isFinite(pred.x)) {
      tracked = false;
      group.visible = false;
      return;
    }
    const targetX = pred.x;
    if (!tracked) {
      smoothX = targetX;
      tracked = true;
    } else {
      const blend = 1 - Math.exp(-Math.max(0, dt) * 16);
      smoothX += (targetX - smoothX) * blend;
    }
    group.visible = true;
    group.position.set(smoothX, 0, 0);

    const hasBullseye = bullseye && Number.isFinite(bullseye.centerX) && Number.isFinite(bullseye.outerRadius);
    const inOuter = hasBullseye && Math.abs(pred.x - bullseye.centerX) <= bullseye.outerRadius;
    const inInner = hasBullseye && Number.isFinite(bullseye.innerRadius) && Math.abs(pred.x - bullseye.centerX) <= bullseye.innerRadius;

    let pulseSpeed = 3.6;
    if (inOuter) {
      activeCol.copy(COL_GOLD);
      pulseSpeed = inInner ? 6.2 : 4.8;
    } else if (pred.levelSafe) {
      activeCol.copy(COL_SAFE);
      pulseSpeed = 3.4;
    } else {
      activeCol.copy(COL_DANGER);
      pulseSpeed = 6.8;
    }

    const boost = 1.38 + 0.32 * (0.5 + 0.5 * Math.sin(tm * pulseSpeed));
    reticleMat.color.copy(activeCol).multiplyScalar(boost);
    sonarMat.color.copy(activeCol).multiplyScalar(boost * 1.08);
    spireMat.color.copy(activeCol).multiplyScalar(boost * 0.9);

    reticleMesh.rotation.y = tm * (inOuter ? 1.55 : 0.9);
    const ringScale = 0.92 + 0.1 * Math.sin(tm * pulseSpeed);
    reticleMesh.scale.set(ringScale, 1, ringScale);

    const wave = (tm * (inOuter ? 1.4 : 1.0)) % 1;
    const s = 0.95 + wave * 0.72;
    sonarRing.scale.set(s, 1, s);
    sonarMat.opacity = (1 - wave) * (inOuter ? 0.88 : 0.72);
    spireMat.opacity = (inOuter ? 0.34 : 0.22) + 0.1 * Math.sin(tm * pulseSpeed);
  }

  return { group, update, reset };
}

