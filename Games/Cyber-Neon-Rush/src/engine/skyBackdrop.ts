import * as THREE from 'three';
import { trackOffset } from './trackPath.ts';

export interface SkyBackdropParams {
  z: number;
  dt: number;
  speed: number;
  maxSpeed: number;
  overdrive: boolean;
  dashing: boolean;
  boosting: boolean;
  skyColor: number;
  rimColor: number;
  accentColor: number;
  zoneIndex: number;
}

export interface SkyBackdrop {
  group: THREE.Group;
  update(params: SkyBackdropParams): void;
  dispose(): void;
}

interface RainDrop {
  baseX: number;
  y: number;
  relZ: number;
  fallMul: number;
  lenMul: number;
  phase: number;
}

const RAIN_COUNT = 144;
const RAIN_MIN_Z = -6;
const RAIN_MAX_Z = 86;
const RAIN_SPAN_Z = RAIN_MAX_Z - RAIN_MIN_Z;
const RAIN_MIN_Y = 0.6;
const RAIN_MAX_Y = 23.0;
const RAIN_SPAN_Y = RAIN_MAX_Y - RAIN_MIN_Y;

const STAR_COUNT = 168;

const QUAD_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SUN_FRAGMENT_SHADER = /* glsl */ `
uniform float uTime;
uniform float uBoost;
uniform float uStormMix;
uniform float uAuroraMix;
uniform vec3 uRimColor;
uniform vec3 uAccentColor;
varying vec2 vUv;

void main() {
  vec2 p = (vUv - vec2(0.5)) * 2.0;
  float r = length(p);
  if (r > 1.0) discard;

  float y = clamp(vUv.y, 0.0, 1.0);

  // Zone-adaptive synthwave solar / aurora gradient
  vec3 sunsetGrad = mix(uAccentColor, uRimColor, smoothstep(0.08, 0.92, y));
  vec3 hotCore = mix(sunsetGrad, vec3(1.0, 0.96, 0.92), smoothstep(0.62, 0.98, y) * 0.42);

  // EMP storm: subtle electric scanline pulse across the core
  float stormWave = 0.5 + 0.5 * sin(y * 34.0 - uTime * 9.5 + p.x * 4.0);
  vec3 stormTint = mix(hotCore, mix(uRimColor, vec3(0.92, 0.97, 1.0), 0.35), stormWave * 0.22);

  // Aurora zone: undulating emerald-gold ribbon shimmer + luminous ring core
  float auroraWave = 0.5 + 0.5 * sin(p.x * 7.5 + y * 5.0 + uTime * 2.4);
  float auroraRing = exp(-pow((r - 0.72) * 7.5, 2.0));
  vec3 auroraTint = mix(hotCore, mix(uRimColor, uAccentColor, auroraWave), 0.35) + uAccentColor * auroraRing * 0.55;

  vec3 col = mix(hotCore, stormTint, uStormMix);
  col = mix(col, auroraTint, uAuroraMix);

  // Retro synthwave horizontal scanline cutout bars in the lower half
  float cutMask = 1.0;
  if (y < 0.54) {
    float depth = (0.54 - y) / 0.54;
    float bands = fract(depth * 7.5 - uTime * 0.18);
    float gapWidth = mix(0.10, 0.54, depth * depth);
    cutMask = smoothstep(gapWidth - 0.035, gapWidth + 0.035, bands);
  }

  // Soft antialiased disc rim + inner luminous aura
  float edge = 1.0 - smoothstep(0.92, 1.0, r);
  float rimGlow = exp(-pow((r - 0.88) * 9.0, 2.0)) * (0.38 + 0.25 * uBoost);
  col += mix(uRimColor, vec3(1.0), 0.35) * rimGlow;
  col *= (1.06 + uBoost * 0.26);

  float alpha = edge * cutMask * 0.95;
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(col, alpha);
}
`;

const HALO_FRAGMENT_SHADER = /* glsl */ `
uniform float uTime;
uniform float uBoost;
uniform float uStormMix;
uniform float uAuroraMix;
uniform vec3 uRimColor;
uniform vec3 uAccentColor;
varying vec2 vUv;

void main() {
  vec2 p = (vUv - vec2(0.5)) * 2.0;
  float r = length(p);
  if (r > 1.0) discard;

  // Soft radial atmospheric corona
  float glow = exp(-r * r * 4.2) * 0.58;

  // Pulsing outer atmospheric halo ring (stronger in aurora & EMP storm)
  float pulse = 0.015 * sin(uTime * 2.6);
  float ring = exp(-pow((r - (0.56 + pulse)) * 10.5, 2.0));
  float outerRing = exp(-pow((r - (0.72 - pulse * 1.4)) * 14.0, 2.0)) * (0.28 + 0.55 * uAuroraMix + 0.35 * uStormMix);

  float angle = atan(p.y, p.x);
  float auroraArc = 0.72 + 0.28 * sin(angle * 3.0 + uTime * 1.8);
  float stormArc = 0.78 + 0.22 * sin(angle * 8.0 - uTime * 6.5);
  float ringMod = mix(1.0, stormArc, uStormMix);
  ringMod = mix(ringMod, auroraArc, uAuroraMix);

  vec3 col = mix(uAccentColor, uRimColor, smoothstep(0.2, 0.85, r));
  float intensity = (glow + (ring * 0.42 + outerRing) * ringMod) * (1.0 + uBoost * 0.38);
  float fade = 1.0 - smoothstep(0.84, 1.0, r);

  gl_FragColor = vec4(col * intensity, intensity * fade * 0.85);
}
`;

const HAZE_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uRimColor;
uniform vec3 uAccentColor;
uniform float uBoost;
varying vec2 vUv;

void main() {
  float horiz = sin(clamp(vUv.x, 0.0, 1.0) * 3.14159265);
  horiz = pow(max(0.0, horiz), 0.75);
  float vert = exp(-pow((vUv.y - 0.30) * 3.4, 2.0));
  vec3 col = mix(uAccentColor, uRimColor, smoothstep(0.15, 0.85, vUv.y));
  float alpha = horiz * vert * (0.26 + uBoost * 0.12);
  gl_FragColor = vec4(col, alpha);
}
`;

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function wrapRange(value: number, min: number, span: number): number {
  const shifted = (value - min) % span;
  return shifted < 0 ? shifted + span + min : shifted + min;
}

export function createSkyBackdrop(scene: THREE.Scene): SkyBackdrop {
  const group = new THREE.Group();
  const rng = mulberry32(20771337);

  const curRim = new THREE.Color(0x22d3ee);
  const curAccent = new THREE.Color(0xf472b6);
  const curSky = new THREE.Color(0x050816);
  const targetRim = new THREE.Color();
  const targetAccent = new THREE.Color();
  const targetSky = new THREE.Color();
  const rainTargetCol = new THREE.Color();
  const silhouetteBase = new THREE.Color(0x060916);
  const whiteCol = new THREE.Color(0xe0f2fe);
  const overdriveGold = new THREE.Color(0xfde047);

  let elapsed = 0;
  let stormMix = 0;
  let auroraMix = 0;
  let boostSmooth = 0;
  let prevZ: number | null = null;

  // ── 1) Synthwave Volumetric Horizon Sun / Aurora Core ────────────────────
  const sunGroup = new THREE.Group();

  const sunUniforms = {
    uTime: { value: 0 },
    uBoost: { value: 0 },
    uStormMix: { value: 0 },
    uAuroraMix: { value: 0 },
    uRimColor: { value: curRim.clone() },
    uAccentColor: { value: curAccent.clone() },
  };

  const sunDisc = new THREE.Mesh(
    new THREE.CircleGeometry(28, 64),
    new THREE.ShaderMaterial({
      uniforms: sunUniforms,
      vertexShader: QUAD_VERTEX_SHADER,
      fragmentShader: SUN_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
    }),
  );
  sunDisc.rotation.y = Math.PI;
  sunDisc.renderOrder = -4;
  sunGroup.add(sunDisc);

  const haloUniforms = {
    uTime: { value: 0 },
    uBoost: { value: 0 },
    uStormMix: { value: 0 },
    uAuroraMix: { value: 0 },
    uRimColor: { value: curRim.clone() },
    uAccentColor: { value: curAccent.clone() },
  };

  const haloMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(118, 118),
    new THREE.ShaderMaterial({
      uniforms: haloUniforms,
      vertexShader: QUAD_VERTEX_SHADER,
      fragmentShader: HALO_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );
  haloMesh.rotation.y = Math.PI;
  haloMesh.position.z = 2.5;
  haloMesh.renderOrder = -5;
  sunGroup.add(haloMesh);

  const hazeUniforms = {
    uRimColor: { value: curRim.clone() },
    uAccentColor: { value: curAccent.clone() },
    uBoost: { value: 0 },
  };

  const hazeMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(360, 56),
    new THREE.ShaderMaterial({
      uniforms: hazeUniforms,
      vertexShader: QUAD_VERTEX_SHADER,
      fragmentShader: HAZE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );
  hazeMesh.rotation.y = Math.PI;
  hazeMesh.position.set(0, -11, 1.5);
  hazeMesh.renderOrder = -6;
  sunGroup.add(hazeMesh);

  group.add(sunGroup);

  // ── 2) Distant Megacity Silhouette Horizon Band ──────────────────────────
  const silhouetteGroup = new THREE.Group();
  const maxTowerInstances = 110;
  const maxBeaconInstances = 96;

  const towerGeo = new THREE.BoxGeometry(1, 1, 1);
  const towerMat = new THREE.MeshBasicMaterial({
    color: 0x080c1c,
    fog: false,
  });
  const towerInst = new THREE.InstancedMesh(towerGeo, towerMat, maxTowerInstances);
  towerInst.frustumCulled = false;

  const beaconGeo = new THREE.BoxGeometry(1, 1, 1);
  const beaconMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    fog: false,
  });
  const beaconInst = new THREE.InstancedMesh(beaconGeo, beaconMat, maxBeaconInstances);
  beaconInst.frustumCulled = false;

  const tmpMatrix = new THREE.Matrix4();
  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpEuler = new THREE.Euler();
  const tmpScale = new THREE.Vector3();
  const tmpColor = new THREE.Color();

  const beaconPalette = [0x22d3ee, 0xf472b6, 0xfef08a, 0xff2a6d, 0x38bdf8];
  let towerCount = 0;
  let beaconCount = 0;

  const pillarCount = 44;
  for (let i = 0; i < pillarCount; i++) {
    const t = i / (pillarCount - 1) - 0.5; // -0.5 .. +0.5
    const angle = t * 1.48; // wide panoramic horizon arc
    const radius = 212 + (rng() - 0.5) * 16;
    const px = Math.sin(angle) * radius;
    const pz = Math.cos(angle) * radius - 212; // curves gently forward on flanks

    // Keep a dramatic central valley open so the horizon sun shines between megatowers
    const centerValley = Math.min(1, Math.abs(px) / 36);
    const w = 5.5 + rng() * 9.5;
    const d = 5.5 + rng() * 8.0;
    const h = 8 + centerValley * (18 + rng() * 44) + rng() * 8;

    tmpPos.set(px, h * 0.5 - 2, pz);
    tmpEuler.set(0, -angle * 0.6, 0);
    tmpQuat.setFromEuler(tmpEuler);
    tmpScale.set(w, h, d);
    tmpMatrix.compose(tmpPos, tmpQuat, tmpScale);
    towerInst.setMatrixAt(towerCount++, tmpMatrix);

    let topY = h - 2;

    // Stepped arcology crown on taller megatowers
    if (h > 28 && towerCount < maxTowerInstances) {
      const ch = 4 + rng() * 9;
      tmpPos.set(px, topY + ch * 0.5, pz);
      tmpScale.set(w * 0.58, ch, d * 0.58);
      tmpMatrix.compose(tmpPos, tmpQuat, tmpScale);
      towerInst.setMatrixAt(towerCount++, tmpMatrix);
      topY += ch;
    }

    // Thin antenna spire
    if (rng() > 0.35 && towerCount < maxTowerInstances) {
      const sh = 4 + rng() * 10;
      tmpPos.set(px, topY + sh * 0.5, pz);
      tmpScale.set(0.45, sh, 0.45);
      tmpMatrix.compose(tmpPos, tmpQuat, tmpScale);
      towerInst.setMatrixAt(towerCount++, tmpMatrix);
      topY += sh;
    }

    // Glowing rooftop aviation beacon
    if (beaconCount < maxBeaconInstances) {
      tmpPos.set(px, topY + 0.55, pz);
      tmpScale.set(1.15, 1.15, 1.15);
      tmpMatrix.compose(tmpPos, tmpQuat, tmpScale);
      beaconInst.setMatrixAt(beaconCount, tmpMatrix);
      tmpColor.setHex(beaconPalette[i % beaconPalette.length]);
      beaconInst.setColorAt(beaconCount, tmpColor);
      beaconCount++;
    }

    // Subtle vertical neon edge accent on major towers
    if (h > 22 && rng() > 0.42 && beaconCount < maxBeaconInstances) {
      const stripH = h * (0.35 + rng() * 0.32);
      tmpPos.set(px, h * 0.42, pz - d * 0.52);
      tmpScale.set(0.38, stripH, 0.35);
      tmpMatrix.compose(tmpPos, tmpQuat, tmpScale);
      beaconInst.setMatrixAt(beaconCount, tmpMatrix);
      tmpColor.setHex(i % 2 === 0 ? 0x22d3ee : 0xf472b6);
      beaconInst.setColorAt(beaconCount, tmpColor);
      beaconCount++;
    }
  }

  towerInst.count = towerCount;
  towerInst.instanceMatrix.needsUpdate = true;
  beaconInst.count = beaconCount;
  beaconInst.instanceMatrix.needsUpdate = true;
  if (beaconInst.instanceColor) beaconInst.instanceColor.needsUpdate = true;

  silhouetteGroup.add(towerInst, beaconInst);
  group.add(silhouetteGroup);

  // ── 3) Cyber Starfield / High-Altitude Neon Dust ─────────────────────────
  const starPositions = new Float32Array(STAR_COUNT * 3);
  const starColors = new Float32Array(STAR_COUNT * 3);
  const starPalette = [0xe0f2fe, 0x67e8f9, 0xf472b6, 0xfef08a, 0xc4b5fd];

  for (let i = 0; i < STAR_COUNT; i++) {
    const sx = (rng() - 0.5) * 340;
    const sy = 16 + Math.pow(rng(), 0.72) * 92;
    const sz = 115 + rng() * 108;
    starPositions[i * 3] = sx;
    starPositions[i * 3 + 1] = sy;
    starPositions[i * 3 + 2] = sz;

    const brightness = 0.55 + rng() * 0.45;
    tmpColor.setHex(starPalette[Math.floor(rng() * starPalette.length)]);
    starColors[i * 3] = tmpColor.r * brightness;
    starColors[i * 3 + 1] = tmpColor.g * brightness;
    starColors[i * 3 + 2] = tmpColor.b * brightness;
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));

  const starMat = new THREE.PointsMaterial({
    size: 1.55,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
  });

  const starField = new THREE.Points(starGeo, starMat);
  starField.frustumCulled = false;
  group.add(starField);

  // ── 4) Dynamic Cyber Rain Streaks ────────────────────────────────────────
  const rainGeo = new THREE.BoxGeometry(0.024, 1.0, 0.024);
  const rainMat = new THREE.MeshBasicMaterial({
    color: 0xbfefff,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });

  const rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, RAIN_COUNT);
  rainMesh.frustumCulled = false;
  group.add(rainMesh);

  const rainDrops: RainDrop[] = [];
  for (let i = 0; i < RAIN_COUNT; i++) {
    // Spread rain across road + flanks; keep immediate camera center lens uncluttered
    let baseX = (rng() - 0.5) * 34;
    if (Math.abs(baseX) < 1.6 && rng() < 0.65) {
      baseX = (baseX >= 0 ? 1 : -1) * (2.4 + rng() * 14);
    }
    rainDrops.push({
      baseX,
      y: RAIN_MIN_Y + rng() * RAIN_SPAN_Y,
      relZ: RAIN_MIN_Z + rng() * RAIN_SPAN_Z,
      fallMul: 0.82 + rng() * 0.46,
      lenMul: 0.72 + rng() * 0.65,
      phase: rng() * Math.PI * 2,
    });
  }

  scene.add(group);

  function update(params: SkyBackdropParams): void {
    const dt = Math.min(0.1, Math.max(0, Number.isFinite(params.dt) ? params.dt : 0));
    elapsed += dt;

    const z = Number.isFinite(params.z) ? params.z : 0;
    const rawDz = prevZ === null ? 0 : z - prevZ;
    // Ignore large teleports / run resets so rain streaks don't jump awkwardly
    const dz = Math.abs(rawDz) > 40 ? 0 : rawDz;
    prevZ = z;

    const maxSpd = Math.max(1, params.maxSpeed || 1);
    const speedRatio = Math.min(1.6, Math.max(0, (params.speed || 0) / maxSpd));
    const boostTarget = params.overdrive ? 1.0 : params.dashing ? 0.75 : params.boosting ? 0.48 : 0.0;
    const lerpAlpha = dt > 0 ? Math.min(1, dt * 4.2) : 1;

    boostSmooth += (boostTarget - boostSmooth) * (dt > 0 ? Math.min(1, dt * 6.5) : 1);

    const zIdx = ((Math.round(params.zoneIndex) % 3) + 3) % 3;
    const targetStorm = zIdx === 1 ? 1 : 0;
    const targetAurora = zIdx === 2 ? 1 : 0;
    stormMix += (targetStorm - stormMix) * lerpAlpha;
    auroraMix += (targetAurora - auroraMix) * lerpAlpha;

    targetRim.setHex(params.rimColor);
    targetAccent.setHex(params.accentColor);
    targetSky.setHex(params.skyColor);

    curRim.lerp(targetRim, lerpAlpha);
    curAccent.lerp(targetAccent, lerpAlpha);
    curSky.lerp(targetSky, lerpAlpha);

    // Update Synthwave Sun / Aurora Core & Atmospheric Haze
    const horizonX = trackOffset(z + 40) * 0.55;
    sunGroup.position.set(horizonX, 30, z + 230);

    sunUniforms.uTime.value = elapsed;
    sunUniforms.uBoost.value = boostSmooth;
    sunUniforms.uStormMix.value = stormMix;
    sunUniforms.uAuroraMix.value = auroraMix;
    sunUniforms.uRimColor.value.copy(curRim);
    sunUniforms.uAccentColor.value.copy(curAccent);

    haloUniforms.uTime.value = elapsed;
    haloUniforms.uBoost.value = boostSmooth;
    haloUniforms.uStormMix.value = stormMix;
    haloUniforms.uAuroraMix.value = auroraMix;
    haloUniforms.uRimColor.value.copy(curRim);
    haloUniforms.uAccentColor.value.copy(curAccent);

    hazeUniforms.uRimColor.value.copy(curRim);
    hazeUniforms.uAccentColor.value.copy(curAccent);
    hazeUniforms.uBoost.value = boostSmooth;

    // Update Distant Megacity Silhouette Band (follows track gently in parallax)
    silhouetteGroup.position.set(trackOffset(z + 40) * 0.62, 0, z + 214);
    towerMat.color.copy(silhouetteBase).lerp(curSky, 0.42);
    beaconMat.color.setHex(0xffffff).lerp(curRim, 0.22);

    // Update High-Altitude Starfield with subtle twinkle
    starField.position.set(trackOffset(z + 40) * 0.35, 0, z);
    starMat.opacity = 0.72 + 0.14 * Math.sin(elapsed * 1.9);

    // Update Dynamic Cyber Rain Streaks
    const intensityBoost = params.overdrive ? 1.55 : params.dashing ? 1.35 : params.boosting ? 1.18 : 1.0;
    const fallBase = (19 + speedRatio * 14) * intensityBoost;
    const driftZ = dz * 0.92 + (7.5 + speedRatio * 11) * dt * intensityBoost;
    const streakLen = (1.15 + speedRatio * 1.45) * intensityBoost;
    const tiltX = -(0.22 + speedRatio * 0.56 + boostSmooth * 0.34);
    const windTiltZ = 0.14 + 0.04 * Math.sin(elapsed * 0.7);
    const windSlideX = -2.4 * dt * intensityBoost;

    rainTargetCol.copy(whiteCol).lerp(curRim, 0.32);
    if (params.overdrive) {
      rainTargetCol.lerp(overdriveGold, 0.35);
    }
    rainMat.color.lerp(rainTargetCol, lerpAlpha);
    rainMat.opacity = 0.34 + speedRatio * 0.12 + boostSmooth * 0.14;

    tmpEuler.set(tiltX, 0, windTiltZ);
    tmpQuat.setFromEuler(tmpEuler);

    for (let i = 0; i < RAIN_COUNT; i++) {
      const drop = rainDrops[i];
      drop.y = wrapRange(drop.y - fallBase * drop.fallMul * dt, RAIN_MIN_Y, RAIN_SPAN_Y);
      drop.relZ = wrapRange(drop.relZ - driftZ, RAIN_MIN_Z, RAIN_SPAN_Z);
      drop.baseX += windSlideX;
      if (drop.baseX < -18) drop.baseX += 36;
      else if (drop.baseX > 18) drop.baseX -= 36;

      const worldZ = z + drop.relZ;
      const worldX = trackOffset(worldZ) + drop.baseX;
      const len = streakLen * drop.lenMul;

      tmpPos.set(worldX, drop.y, worldZ);
      tmpScale.set(1, len, 1);
      tmpMatrix.compose(tmpPos, tmpQuat, tmpScale);
      rainMesh.setMatrixAt(i, tmpMatrix);
    }
    rainMesh.instanceMatrix.needsUpdate = true;
  }

  function dispose(): void {
    scene.remove(group);
    const disposedGeo = new Set<THREE.BufferGeometry>();
    const disposedMat = new Set<THREE.Material>();

    group.traverse((obj) => {
      const renderable = obj as THREE.Mesh | THREE.Points | THREE.InstancedMesh;
      if (renderable.geometry && !disposedGeo.has(renderable.geometry)) {
        renderable.geometry.dispose();
        disposedGeo.add(renderable.geometry);
      }
      const mat = renderable.material;
      if (Array.isArray(mat)) {
        for (const m of mat) {
          if (m && !disposedMat.has(m)) {
            m.dispose();
            disposedMat.add(m);
          }
        }
      } else if (mat && !disposedMat.has(mat)) {
        mat.dispose();
        disposedMat.add(mat);
      }
    });
  }

  // Initialize positions cleanly before first update call
  update({
    z: 0,
    dt: 0,
    speed: 28,
    maxSpeed: 72,
    overdrive: false,
    dashing: false,
    boosting: false,
    skyColor: 0x050816,
    rimColor: 0x22d3ee,
    accentColor: 0xf472b6,
    zoneIndex: 0,
  });

  return { group, update, dispose };
}
