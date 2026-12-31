import * as THREE from 'three';
import { LEG_CFG } from './physics.js';

function createSaddleClothTexture(numberStr, bgHex = '#faf3e5', borderHex = '#1b4332', numHex = '#c85a2b') {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 192;
  const g = cv.getContext('2d');
  g.fillStyle = bgHex;
  g.fillRect(0, 0, 256, 192);
  g.strokeStyle = borderHex;
  g.lineWidth = 14;
  g.strokeRect(7, 7, 242, 178);
  g.strokeStyle = '#c99a3b';
  g.lineWidth = 4;
  g.strokeRect(18, 18, 220, 156);
  g.fillStyle = numHex;
  g.font = '900 92px "Baloo 2", system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(numberStr, 128, 102);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSilksTexture(primaryHex, secondaryHex, sashHex) {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const g = cv.getContext('2d');
  g.fillStyle = primaryHex;
  g.fillRect(0, 0, 256, 256);
  // Heritage diagonal racing sash
  g.fillStyle = sashHex;
  g.beginPath();
  g.moveTo(0, 48);
  g.lineTo(256, 176);
  g.lineTo(256, 232);
  g.lineTo(0, 104);
  g.closePath();
  g.fill();
  // Crisp diamond crest center
  g.fillStyle = secondaryHex;
  g.beginPath();
  g.moveTo(128, 72);
  g.lineTo(164, 128);
  g.lineTo(128, 184);
  g.lineTo(92, 128);
  g.closePath();
  g.fill();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Smooth lathed torso profile oriented along +X (tail -> hindquarters -> barrel -> chest). */
function createTorsoGeometry() {
  // Lathe revolves around Y; we rotate Z by -PI/2 so +Y becomes +X.
  const pts = [
    new THREE.Vector2(0.01, -0.78),
    new THREE.Vector2(0.24, -0.71),
    new THREE.Vector2(0.35, -0.52), // rounded hindquarters / croup
    new THREE.Vector2(0.33, -0.22), // taut flank
    new THREE.Vector2(0.35,  0.08), // barrel ribcage
    new THREE.Vector2(0.38,  0.38), // deep muscular chest / shoulder
    new THREE.Vector2(0.30,  0.60),
    new THREE.Vector2(0.14,  0.71),
    new THREE.Vector2(0.01,  0.75),
  ];
  const geo = new THREE.LatheGeometry(pts, 18);
  geo.rotateZ(-Math.PI / 2);
  geo.scale(1.0, 1.04, 0.86); // Horses are slightly taller than wide across the ribcage
  geo.computeVertexNormals();
  return geo;
}

function createNeckGeometry() {
  const pts = [
    new THREE.Vector2(0.22, 0.0),
    new THREE.Vector2(0.19, 0.16),
    new THREE.Vector2(0.155, 0.36),
    new THREE.Vector2(0.125, 0.56),
    new THREE.Vector2(0.105, 0.65),
  ];
  const geo = new THREE.LatheGeometry(pts, 14);
  geo.scale(1.18, 1.0, 0.84);
  geo.computeVertexNormals();
  return geo;
}

const SHARED_TORSO_GEO = createTorsoGeometry();
const SHARED_NECK_GEO = createNeckGeometry();

export function buildSculptedHorse(root, tiltGroup, opts = {}) {
  const ghost = !!opts.ghost;
  const coatHex = opts.coat ?? 0xf3ece0;
  const maneHex = opts.mane ?? 0x4b3526;
  const silkPrimary = opts.silkPrimary ?? '#c85a2b';
  const silkSecondary = opts.silkSecondary ?? '#faf3e5';
  const silkAccent = opts.silkAccent ?? '#1b4332';
  const raceNumber = opts.number ?? '01';

  const coatColor = new THREE.Color(coatHex);
  const legCoat = coatColor.clone().multiplyScalar(0.93);
  const muzzleColor = coatColor.clone().lerp(new THREE.Color(0xd8c9bc), 0.42);

  const M = (color, roughness = 0.82, metalness = 0.0) => ghost
    ? new THREE.MeshStandardMaterial({
        color: 0xdff4ff,
        emissive: 0x67c3e8,
        emissiveIntensity: 0.25,
        transparent: true,
        opacity: 0.30,
        roughness: 0.7,
        depthWrite: false,
      })
    : new THREE.MeshStandardMaterial({ color, roughness, metalness });

  const bodyMat = M(coatHex, 0.78);
  const legMat = M(legCoat.getHex(), 0.80);
  const maneMat = M(maneHex, 0.90);
  const hoofMat = M(0x2d241e, 0.52, 0.08);
  const muzzleMat = M(muzzleColor.getHex(), 0.86);
  const blazeMat = M(0xfdfbf7, 0.72);
  const eyeMat = ghost ? bodyMat : M(0x16110e, 0.14, 0.25);
  const catchlightMat = ghost ? bodyMat : new THREE.MeshBasicMaterial({ color: 0xffffff });
  const leatherMat = ghost ? bodyMat : M(0x5d2e1b, 0.58, 0.06);
  const darkLeatherMat = ghost ? bodyMat : M(0x3a1c10, 0.52, 0.08);
  const brassMat = ghost ? bodyMat : M(0xd8ab44, 0.28, 0.82);
  const innerEarMat = ghost ? bodyMat : M(0xd9a89d, 0.85);

  const out = {
    legs: [],
    tailSegs: [],
    maneTufts: [],
    ears: [],
    neck: null,
    head: null,
    jockey: null,
    animate: () => {},
  };

  /* ----------------------------------------------------------------
     1. Muscular Sculpted Torso, Chest, Withers & Hindquarters
  ---------------------------------------------------------------- */
  const torso = new THREE.Mesh(SHARED_TORSO_GEO, bodyMat);
  torso.position.set(-0.02, 0.02, 0);
  tiltGroup.add(torso);

  // Subtle withers crest & muscular chest/haunch accents
  const withers = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), bodyMat);
  withers.position.set(0.32, 0.23, 0);
  withers.scale.set(1.35, 0.78, 0.82);
  tiltGroup.add(withers);

  for (const side of [-1, 1]) {
    const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), bodyMat);
    haunch.position.set(-0.48, 0.04, side * 0.14);
    haunch.scale.set(1.18, 1.08, 0.76);
    tiltGroup.add(haunch);

    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), bodyMat);
    shoulder.position.set(0.42, 0.01, side * 0.14);
    shoulder.scale.set(1.08, 1.12, 0.74);
    tiltGroup.add(shoulder);
  }

  /* ----------------------------------------------------------------
     2. Heritage Saddle Pad, Contoured Racing Saddle & Stirrups
  ---------------------------------------------------------------- */
  let padSideMat, padTex, padTrimMat;
  if (!ghost) {
    padTex = createSaddleClothTexture(raceNumber, '#faf3e5', silkAccent, silkPrimary);
    padSideMat = new THREE.MeshStandardMaterial({ map: padTex, roughness: 0.86 });
    padTrimMat = M(silkAccent, 0.85);

    // Draped saddle cloth placed cleanly aft so the racing number sits behind the stirrup & boot
    const padTop = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.06, 0.46), padTrimMat);
    padTop.position.set(-0.11, 0.355, 0);
    tiltGroup.add(padTop);

    for (const side of [-1, 1]) {
      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.30, 0.035), padSideMat);
      flap.position.set(-0.12, 0.21, side * 0.285);
      flap.rotation.x = side * -0.18;
      tiltGroup.add(flap);
    }

    // Contoured leather racing saddle (seat + pommel + cantle + girth)
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.34, 12), leatherMat);
    seat.rotation.z = Math.PI / 2;
    seat.scale.set(0.55, 1.0, 1.25);
    seat.position.set(-0.03, 0.39, 0);
    tiltGroup.add(seat);

    const cantle = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), darkLeatherMat);
    cantle.position.set(-0.19, 0.44, 0);
    cantle.scale.set(0.7, 0.65, 1.2);
    tiltGroup.add(cantle);

    const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), darkLeatherMat);
    pommel.position.set(0.14, 0.43, 0);
    pommel.scale.set(0.75, 0.6, 1.15);
    tiltGroup.add(pommel);

    // Girth belt hugging ribcage right behind front elbows (leaves saddle cloth number unobstructed)
    const girth = new THREE.Mesh(new THREE.TorusGeometry(0.325, 0.022, 8, 20), darkLeatherMat);
    girth.rotation.y = Math.PI / 2;
    girth.scale.set(0.92, 1.12, 1);
    girth.position.set(0.21, 0.02, 0);
    tiltGroup.add(girth);

    // Forward-seat racing stirrup straps + brass stirrup irons placed forward by the girth
    for (const side of [-1, 1]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.25, 0.014), darkLeatherMat);
      strap.position.set(0.16, 0.24, side * 0.312);
      strap.rotation.z = 0.08;
      tiltGroup.add(strap);

      const iron = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.009, 6, 12), brassMat);
      iron.position.set(0.15, 0.11, side * 0.318);
      tiltGroup.add(iron);
    }
  }

  /* ----------------------------------------------------------------
     3. Contoured Muscular Neck, Multi-Tuft Mane & Sculpted Head
  ---------------------------------------------------------------- */
  const neck = new THREE.Group();
  neck.position.set(0.49, 0.19, 0);
  neck.rotation.z = -0.68;
  tiltGroup.add(neck);
  out.neck = neck;

  const neckMesh = new THREE.Mesh(SHARED_NECK_GEO, bodyMat);
  neck.add(neckMesh);

  // Flowing multi-tuft windswept mane along neck crest (soft layered hair locks)
  for (let i = 0; i < 6; i++) {
    const tuftPivot = new THREE.Group();
    const frac = i / 5;
    tuftPivot.position.set(-0.15 + frac * 0.035, 0.07 + frac * 0.50, 0);
    const tuftGeo = new THREE.CapsuleGeometry(0.044 - frac * 0.008, 0.12, 4, 7);
    const tuft = new THREE.Mesh(tuftGeo, maneMat);
    tuft.rotation.z = 0.72 + frac * 0.16;
    tuft.position.set(-0.045, 0.02, 0);
    tuft.scale.set(0.75, 1.0, 1.25);
    tuftPivot.add(tuft);
    neck.add(tuftPivot);
    out.maneTufts.push({ pivot: tuftPivot, idx: i });
  }

  // Sculpted tapered head + muzzle + blaze + bridle + twitching ears
  const head = new THREE.Group();
  head.position.set(0.02, 0.62, 0);
  head.rotation.z = 0.84;
  neck.add(head);
  out.head = head;

  // Cranium & smooth sculpted jowls
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 12), bodyMat);
  skull.position.set(0.04, 0.028, 0);
  skull.scale.set(1.25, 0.94, 0.82);
  head.add(skull);

  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.092, 10, 8), bodyMat);
    cheek.position.set(0.04, -0.042, side * 0.038);
    cheek.scale.set(1.06, 0.88, 0.74);
    head.add(cheek);
  }

  // Tapered nasal bridge & soft rounded muzzle
  const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.115, 0.30, 12), bodyMat);
  bridge.rotation.z = -Math.PI / 2 - 0.1;
  bridge.position.set(0.21, -0.015, 0);
  bridge.scale.set(1.0, 1.0, 0.84);
  head.add(bridge);

  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), muzzleMat);
  muzzle.position.set(0.35, -0.04, 0);
  muzzle.scale.set(1.12, 0.92, 0.86);
  head.add(muzzle);

  // Forelock tuft between ears & white facial blaze
  const forelock = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 6), maneMat);
  forelock.position.set(0.09, 0.14, 0);
  forelock.rotation.z = -0.82;
  head.add(forelock);

  if (!ghost) {
    const blaze = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.032, 0.046), blazeMat);
    blaze.position.set(0.20, 0.072, 0);
    blaze.rotation.z = -0.20;
    head.add(blaze);

    // Nostrils
    for (const side of [-1, 1]) {
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.019, 7, 6), eyeMat);
      nostril.position.set(0.405, -0.02, side * 0.046);
      nostril.scale.set(1.2, 0.8, 0.7);
      head.add(nostril);
    }

    // Leather bridle: browband, cheekpieces, noseband & brass bit rings
    const noseband = new THREE.Mesh(new THREE.TorusGeometry(0.084, 0.012, 6, 16), darkLeatherMat);
    noseband.rotation.y = Math.PI / 2;
    noseband.position.set(0.28, -0.025, 0);
    noseband.scale.set(0.86, 1.05, 1.0);
    head.add(noseband);

    const browband = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.012, 6, 16), darkLeatherMat);
    browband.rotation.y = Math.PI / 2;
    browband.position.set(0.06, 0.06, 0);
    browband.scale.set(0.86, 1.02, 1.0);
    head.add(browband);

    for (const side of [-1, 1]) {
      const cheekStrap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.018, 0.012), darkLeatherMat);
      cheekStrap.position.set(0.18, 0.005, side * 0.095);
      cheekStrap.rotation.z = -0.22;
      head.add(cheekStrap);

      const bitRing = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.007, 6, 12), brassMat);
      bitRing.position.set(0.32, -0.068, side * 0.086);
      head.add(bitRing);

      // Reins sweeping back toward rider hands
      const rein = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.012, 0.009), darkLeatherMat);
      rein.position.set(0.06, -0.14, side * 0.115);
      rein.rotation.z = 0.24;
      rein.rotation.y = side * -0.10;
      head.add(rein);
    }
  }

  // Expressive twitching ears
  for (const side of [-1, 1]) {
    const earPivot = new THREE.Group();
    earPivot.position.set(-0.04, 0.16, side * 0.072);
    earPivot.rotation.set(side * -0.22, 0, -0.12);
    const earOuter = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.155, 7), bodyMat);
    earOuter.position.y = 0.07;
    earOuter.scale.set(0.85, 1.0, 0.65);
    earPivot.add(earOuter);
    if (!ghost) {
      const earInner = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.11, 6), innerEarMat);
      earInner.position.set(0.015, 0.065, 0);
      earInner.scale.set(0.6, 1.0, 0.5);
      earPivot.add(earInner);
    }
    head.add(earPivot);
    out.ears.push({ pivot: earPivot, side });
  }

  // Glossy eyes with specular highlight dots
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), eyeMat);
    eye.position.set(0.125, 0.048, side * 0.108);
    head.add(eye);
    if (!ghost) {
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.010, 6, 5), catchlightMat);
      glint.position.set(0.146, 0.060, side * 0.128);
      head.add(glint);
    }
  }

  /* ----------------------------------------------------------------
     4. Flowing Segmented Tail (5 sculpted locks)
  ---------------------------------------------------------------- */
  let tailParent = tiltGroup;
  for (let i = 0; i < 5; i++) {
    const seg = new THREE.Group();
    seg.position.set(i === 0 ? -0.71 : 0, i === 0 ? 0.24 : -0.145, 0);
    if (i === 0) seg.rotation.z = -0.52;
    tailParent.add(seg);
    const len = i === 4 ? 0.20 : 0.155;
    const rTop = i === 0 ? 0.042 : 0.068 - i * 0.008;
    const rBot = i === 4 ? 0.014 : 0.072 - i * 0.009;
    const lock = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, len, 8), maneMat);
    lock.position.y = -len * 0.5;
    seg.add(lock);
    out.tailSegs.push(seg);
    tailParent = seg;
  }

  /* ----------------------------------------------------------------
     5. Anatomical Tapered Legs, Fetlocks, Sculpted Hooves & Color Wraps
  ---------------------------------------------------------------- */
  for (const c of LEG_CFG) {
    const hip = new THREE.Group();
    hip.position.set(c.x, c.y, c.z);
    tiltGroup.add(hip);

    const upLen = c.len * 0.51;
    const loLen = c.len * 0.49;

    // Muscular upper leg (wider at hip/thigh, tapering gracefully toward knee/hock)
    const upperTopR = c.front ? 0.092 : 0.112;
    const upperBotR = 0.064;
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(upperTopR, upperBotR, upLen, 10), legMat);
    upper.position.y = -upLen * 0.5;
    hip.add(upper);

    // Sculpted knee / hock joint sphere
    const knee = new THREE.Group();
    knee.position.y = -upLen;
    hip.add(knee);

    const jointKnob = new THREE.Mesh(new THREE.SphereGeometry(0.066, 9, 8), legMat);
    knee.add(jointKnob);

    // Slender tapered cannon bone
    const cannonLen = loLen * 0.78;
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.044, cannonLen, 10), legMat);
    lower.position.y = -cannonLen * 0.5;
    knee.add(lower);

    // Crisp Q/W/O/P color racing leg wrap (preserves emissive highlight contract!)
    const wrapMat = ghost
      ? bodyMat
      : new THREE.MeshStandardMaterial({ color: c.color, roughness: 0.48, metalness: 0.05 });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.069, 0.063, 0.16, 12), wrapMat);
    band.position.y = -loLen * 0.42;
    knee.add(band);

    // Trim ring above/below leg wrap for saddle-club finish
    if (!ghost) {
      const trimRing = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.022, 12), blazeMat);
      trimRing.position.y = -loLen * 0.42 + 0.082;
      knee.add(trimRing);
    }

    // Distinct fetlock knob + angled pastern + beveled sculpted hoof
    const fetlock = new THREE.Mesh(new THREE.SphereGeometry(0.054, 8, 7), legMat);
    fetlock.position.set(0.01, -loLen * 0.78, 0);
    knee.add(fetlock);

    const pastern = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.052, loLen * 0.14, 8), legMat);
    pastern.position.set(0.022, -loLen * 0.86, 0);
    pastern.rotation.z = 0.25;
    knee.add(pastern);

    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.076, 0.11, 10), hoofMat);
    hoof.position.set(0.032, -loLen * 0.96, 0);
    hoof.scale.set(1.12, 1.0, 0.94);
    knee.add(hoof);

    out.legs.push({ cfg: c, hip, knee, band, th: 0, da: 0, lift: 0, on: true, load: 0.25, footX: c.x });
  }

  /* ----------------------------------------------------------------
     6. Animated Miniature Jockey Rider (Silks, Breeches, Boots, Helmet)
  ---------------------------------------------------------------- */
  if (!ghost) {
    const silksTex = createSilksTexture(silkPrimary, silkSecondary, silkAccent);
    const silksMat = new THREE.MeshStandardMaterial({ map: silksTex, roughness: 0.72 });
    const sleeveMat = M(silkAccent, 0.75);
    const breechesMat = M(0xfaf3e5, 0.85);
    const bootMat = M(0x231710, 0.42, 0.12);
    const skinMat = M(0xf0c6a4, 0.82);
    const helmetMat = M(silkPrimary, 0.24, 0.18);
    let activeSilkPrimary = silkPrimary;
    let activeSilkAccent = silkAccent;
    let activeSilksTex = silksTex;
    let activePadTex = padTex;
    let goldSilks, goldSaddle;
    let goldEnabled = false;
    const steedTexCache = new Map();

    const applyActiveSilks = () => {
      padSideMat.map = goldEnabled ? goldSaddle : activePadTex;
      padSideMat.needsUpdate = true;
      silksMat.map = goldEnabled ? goldSilks : activeSilksTex;
      silksMat.needsUpdate = true;
      helmetMat.color.set(goldEnabled ? '#ffd265' : activeSilkPrimary);
      sleeveMat.color.set(goldEnabled ? '#652345' : activeSilkAccent);
      if (padTrimMat) padTrimMat.color.set(goldEnabled ? '#302644' : activeSilkAccent);
    };

    out.setGoldSilks = enabled => {
      goldEnabled = !!enabled;
      if (goldEnabled) {
        goldSilks ??= createSilksTexture('#ffce5f', '#282b51', '#993d56');
        goldSaddle ??= createSaddleClothTexture('★', '#302644', '#e7ae4b', '#ffdd8b');
      }
      applyActiveSilks();
    };

    out.setSteedAppearance = (spec = {}) => {
      const nextCoat = spec.coat ?? coatHex;
      const nextMane = spec.mane ?? maneHex;
      const nextPrimary = spec.silkPrimary ?? silkPrimary;
      const nextSecondary = spec.silkSecondary ?? silkSecondary;
      const nextAccent = spec.silkAccent ?? silkAccent;
      const nextNum = spec.number ?? raceNumber;

      const c = new THREE.Color(nextCoat);
      bodyMat.color.copy(c);
      bodyMat.roughness = spec.roughness ?? 0.68;
      legMat.color.copy(c).multiplyScalar(0.92);
      muzzleMat.color.copy(c).lerp(new THREE.Color(0xd8c9bc), 0.36);
      maneMat.color.setHex(nextMane);

      const cacheKey = `${nextPrimary}|${nextSecondary}|${nextAccent}|${nextNum}`;
      let cached = steedTexCache.get(cacheKey);
      if (!cached) {
        cached = {
          silksTex: createSilksTexture(nextPrimary, nextSecondary, nextAccent),
          padTex: createSaddleClothTexture(nextNum, '#faf3e5', nextAccent, nextPrimary),
        };
        steedTexCache.set(cacheKey, cached);
      }
      activeSilkPrimary = nextPrimary;
      activeSilkAccent = nextAccent;
      activeSilksTex = cached.silksTex;
      activePadTex = cached.padTex;
      applyActiveSilks();
    };
    const visorMat = M(0x1b2620, 0.35, 0.2);
    const goggleMat = M(0x2a4552, 0.14, 0.7);
    const gloveMat = M(0x362015, 0.75);

    const jockeyRoot = new THREE.Group();
    jockeyRoot.position.set(-0.04, 0.43, 0);
    tiltGroup.add(jockeyRoot);

    // Jockey pelvis & white breeches thighs hugging the saddle
    const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), breechesMat);
    pelvis.scale.set(1.0, 0.85, 1.18);
    jockeyRoot.add(pelvis);

    for (const side of [-1, 1]) {
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.17, 4, 8), breechesMat);
      thigh.position.set(0.13, -0.06, side * 0.195);
      thigh.rotation.z = 0.96;
      thigh.rotation.x = side * 0.22;
      jockeyRoot.add(thigh);

      const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.18, 4, 8), bootMat);
      boot.position.set(0.18, -0.21, side * 0.275);
      boot.rotation.z = -0.22;
      jockeyRoot.add(boot);

      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.042, 0.052), bootMat);
      foot.position.set(0.19, -0.31, side * 0.295);
      jockeyRoot.add(foot);
    }

    // Articulated upper torso pivot (leans low into aero tuck!)
    const torsoPivot = new THREE.Group();
    torsoPivot.position.set(0.02, 0.04, 0);
    jockeyRoot.add(torsoPivot);

    const jacket = new THREE.Mesh(new THREE.CapsuleGeometry(0.125, 0.20, 6, 12), silksMat);
    jacket.position.set(0, 0.19, 0);
    jacket.scale.set(0.95, 1.0, 1.16);
    torsoPivot.add(jacket);

    // Crisp white racing collar
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.085, 0.04, 10), breechesMat);
    collar.position.set(0, 0.34, 0);
    torsoPivot.add(collar);

    // Head + glossy racing helmet + visor + goggles
    const riderHead = new THREE.Group();
    riderHead.position.set(0.02, 0.42, 0);
    torsoPivot.add(riderHead);

    const face = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 9), skinMat);
    riderHead.add(face);

    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.106, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      helmetMat
    );
    helmet.position.set(-0.008, 0.012, 0);
    helmet.rotation.z = 0.16;
    riderHead.add(helmet);

    const helmetStripe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.026, 0.036), breechesMat);
    helmetStripe.position.set(-0.005, 0.104, 0);
    riderHead.add(helmetStripe);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.015, 0.11), visorMat);
    visor.position.set(0.095, 0.024, 0);
    visor.rotation.z = -0.18;
    riderHead.add(visor);

    const goggles = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.038, 0.13), goggleMat);
    goggles.position.set(0.088, 0.048, 0);
    riderHead.add(goggles);

    // Articulated arms reaching forward to hold reins
    const arms = [];
    for (const side of [-1, 1]) {
      const armPivot = new THREE.Group();
      armPivot.position.set(0.02, 0.28, side * 0.155);
      const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.16, 4, 8), sleeveMat);
      upperArm.position.set(0.09, -0.07, 0);
      upperArm.rotation.z = 0.85;
      armPivot.add(upperArm);

      const foreArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.16, 4, 8), sleeveMat);
      foreArm.position.set(0.22, -0.11, -side * 0.03);
      foreArm.rotation.z = 1.38;
      armPivot.add(foreArm);

      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.034, 7, 6), gloveMat);
      hand.position.set(0.31, -0.12, -side * 0.045);
      armPivot.add(hand);

      torsoPivot.add(armPivot);
      arms.push({ pivot: armPivot, side });
    }

    out.jockey = {
      root: jockeyRoot,
      torso: torsoPivot,
      head: riderHead,
      arms,
      tuckBlend: 0,
    };
  }

  /* ----------------------------------------------------------------
     7. Dynamic Animation Helper (Jockey Posture, Mane & Ear Twitches)
  ---------------------------------------------------------------- */
  out.animate = (dt, state = {}) => {
    const time = state.time || 0;
    const speed = Math.max(0, state.speed || 0);
    const vy = state.vy || 0;
    const aero = !!state.aero;
    const celebrating = !!state.celebrating;
    const fallen = !!state.fallen;

    // Flowing mane tufts flutter with speed and vertical acceleration
    for (const m of out.maneTufts) {
      const wave = Math.sin(time * (6 + speed * 2.4) - m.idx * 0.65);
      m.pivot.rotation.z = wave * (0.08 + Math.min(0.24, speed * 0.055)) - Math.min(0.22, speed * 0.045);
      m.pivot.rotation.y = Math.cos(time * 4.5 + m.idx) * (0.04 + speed * 0.015);
    }

    // Subtle equine ear twitches
    for (const e of out.ears) {
      const twitch = Math.sin(time * 2.1 + e.side * 1.4) * 0.07 + (speed > 2.2 ? -0.14 : 0);
      e.pivot.rotation.z = -0.12 + twitch;
    }

    // Jockey dynamic posture
    const j = out.jockey;
    if (!j) return;
    const targetTuck = fallen ? 0.15 : (aero ? 1.0 : THREE.MathUtils.clamp((speed - 0.8) / 2.2, 0, 0.58));
    j.tuckBlend += (targetTuck - j.tuckBlend) * Math.min(1, dt * 8.5);

    const stridePump = fallen ? 0 : Math.sin(time * (5.5 + speed * 2.6)) * Math.min(1, speed / 2.4);
    const jumpLean = fallen ? 0 : THREE.MathUtils.clamp(vy * 0.14, -0.18, 0.34);

    // Two-point crouch lift in saddle + forward aero tuck
    j.root.position.y = 0.43 + j.tuckBlend * 0.06 + Math.abs(stridePump) * 0.035;
    j.torso.rotation.z = -(0.34 + j.tuckBlend * 0.72 + jumpLean) + stridePump * 0.06;
    j.head.rotation.z = 0.28 + j.tuckBlend * 0.58 + jumpLean * 0.6;

    for (const a of j.arms) {
      if (celebrating && a.side === 1) {
        // Celebratory victory fist pump!
        a.pivot.rotation.z = 1.65 + Math.sin(time * 10) * 0.25;
        a.pivot.rotation.x = 0.25;
      } else {
        a.pivot.rotation.z = j.tuckBlend * 0.38 - stridePump * 0.12;
        a.pivot.rotation.x = 0;
      }
    }
  };

  if (!ghost) {
    root.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
  }

  return out;
}
