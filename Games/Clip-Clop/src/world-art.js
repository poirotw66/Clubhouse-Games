import * as THREE from 'three';

const SKY_VERT = /* glsl */ `
varying vec3 vWorldDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldDir = normalize(position);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const SKY_FRAG = /* glsl */ `
precision highp float;
varying vec3 vWorldDir;
uniform vec3 uZenith;
uniform vec3 uMid;
uniform vec3 uHorizon;
uniform vec3 uGround;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uSunGlow;
uniform float uCloudAlpha;
uniform float uTime;
uniform sampler2D uSkyTex;
uniform float uSkyTexMix;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = p * 2.04 + vec2(17.1, 31.7);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec3 dir = normalize(vWorldDir);
  float h = dir.y;

  // Smooth atmospheric gradient from horizon to zenith
  vec3 sky;
  if (h >= 0.0) {
    float t1 = smoothstep(0.0, 0.24, h);
    float t2 = smoothstep(0.18, 0.78, h);
    sky = mix(uHorizon, uMid, t1);
    sky = mix(sky, uZenith, t2);
  } else {
    sky = mix(uHorizon, uGround, smoothstep(0.0, -0.35, h));
  }

  // Optional regenerated championship sky panorama blend above horizon
  if (uSkyTexMix > 0.01 && h > -0.06) {
    float az = atan(dir.z, dir.x) / 6.2831853 + 0.5;
    float el = clamp(h * 1.32 + 0.04, 0.02, 0.98);
    vec3 texSky = texture2D(uSkyTex, vec2(fract(az + uTime * 0.0018), el)).rgb;
    float blendMask = smoothstep(-0.04, 0.14, h) * uSkyTexMix;
    sky = mix(sky, texSky * mix(vec3(1.0), uSunColor, 0.18), blendMask);
  }

  // Mie solar glow & crisp warm sun disc
  float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
  float mie = pow(sunDot, 6.0) * 0.38 * uSunGlow + pow(sunDot, 42.0) * 0.52 * uSunGlow;
  float disc = smoothstep(0.9970, 0.9992, sunDot) * 1.25 * uSunGlow;
  sky += uSunColor * (mie + disc);

  // Subtle horizon golden mist band
  float mistBand = exp(-abs(h) * 10.5);
  sky = mix(sky, mix(uHorizon, uSunColor, 0.34), mistBand * 0.34);

  // Soft painted wispy sky clouds
  if (h > 0.04 && uCloudAlpha > 0.01) {
    vec2 cuv = dir.xz / (h + 0.18) * 1.45 + vec2(uTime * 0.012, uTime * 0.004);
    float c = fbm(cuv);
    float mask = smoothstep(0.50, 0.78, c) * smoothstep(0.04, 0.20, h) * (1.0 - smoothstep(0.65, 0.95, h));
    vec3 cloudCol = mix(vec3(0.99, 0.96, 0.90), uSunColor, pow(sunDot, 2.6) * 0.52);
    sky = mix(sky, cloudCol, mask * uCloudAlpha);
  }

  gl_FragColor = vec4(sky, 1.0);
}
`;

export const WEATHER_PRESETS = {
  day: {
    zenith: 0x2c78c8,
    mid: 0x7cbbe8,
    horizon: 0xfbe7be,
    groundSky: 0x86ab72,
    sunColor: 0xffe4a8,
    sunGlow: 1.18,
    cloudAlpha: 0.36,
    skyTexMix: 0.44,
    fog: 0xe6ebd2,
    fogNear: 38,
    fogFar: 142,
    sunLight: 0xffe9ba,
    sunIntensity: 3.35,
    sunOffset: [20, 17, 13],
    rimLight: 0xffd27d,
    rimIntensity: 1.45,
    hemiSky: 0xdaf0ff,
    hemiGnd: 0x5c7d42,
    hemiIntensity: 1.12,
    groundTint: 0x82b858,
    trackTint: 0xd9aa72,
    trackRoughness: 0.88,
    trackMetalness: 0.03,
    rain: false,
  },
  dusk: {
    zenith: 0x2b3668,
    mid: 0xc96b59,
    horizon: 0xffb262,
    groundSky: 0x625442,
    sunColor: 0xffa64d,
    sunGlow: 1.42,
    cloudAlpha: 0.40,
    skyTexMix: 0.32,
    fog: 0xe8ae7d,
    fogNear: 32,
    fogFar: 126,
    sunLight: 0xff9d54,
    sunIntensity: 2.95,
    sunOffset: [28, 10, 9],
    rimLight: 0xffb95e,
    rimIntensity: 1.95,
    hemiSky: 0xffcb94,
    hemiGnd: 0x4f4e39,
    hemiIntensity: 1.02,
    groundTint: 0x72964a,
    trackTint: 0xc9915d,
    trackRoughness: 0.84,
    trackMetalness: 0.05,
    rain: false,
  },
  rain: {
    zenith: 0x4c5e6d,
    mid: 0x7c909c,
    horizon: 0xaab8bf,
    groundSky: 0x5c6e5c,
    sunColor: 0xd4e2ea,
    sunGlow: 0.25,
    cloudAlpha: 0.55,
    skyTexMix: 0.08,
    fog: 0x9aaab2,
    fogNear: 24,
    fogFar: 92,
    sunLight: 0xcfdce6,
    sunIntensity: 1.45,
    sunOffset: [10, 20, 14],
    rimLight: 0xa8cde0,
    rimIntensity: 0.72,
    hemiSky: 0xb2c3cc,
    hemiGnd: 0x4e6449,
    hemiIntensity: 1.1,
    groundTint: 0x64874b,
    trackTint: 0x876a4e,
    trackRoughness: 0.28,
    trackMetalness: 0.18,
    rain: true,
  },
  fen: {
    zenith: 0x1d2b3a,
    mid: 0x3b4f61,
    horizon: 0x627785,
    groundSky: 0x2f3f3a,
    sunColor: 0xa6c4d9,
    sunGlow: 0.18,
    cloudAlpha: 0.62,
    skyTexMix: 0.0,
    fog: 0x5c707d,
    fogNear: 18,
    fogFar: 76,
    sunLight: 0xaec6d8,
    sunIntensity: 1.22,
    sunOffset: [8, 19, 13],
    rimLight: 0x8ab8d4,
    rimIntensity: 0.85,
    hemiSky: 0x89a4b8,
    hemiGnd: 0x334636,
    hemiIntensity: 1.02,
    groundTint: 0x4a6b3d,
    trackTint: 0x654c36,
    trackRoughness: 0.22,
    trackMetalness: 0.24,
    rain: true,
    cloudTint: 0x6b7c87,
  },
};

function makeCanvasTexture(w, h, drawFn, repeatX = 1, repeatY = 1) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  drawFn(cv.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  return tex;
}

function createMowedTurfTexture() {
  return makeCanvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#75a64d';
    g.fillRect(0, 0, w, h);
    // Alternating wide mowed meadow stripes
    const stripes = 8;
    const sw = w / stripes;
    for (let i = 0; i < stripes; i++) {
      g.fillStyle = i % 2 === 0 ? 'rgba(255,250,220,0.09)' : 'rgba(20,55,24,0.08)';
      g.fillRect(i * sw, 0, sw, h);
    }
    // Fine pastoral grass blade speckles
    for (let i = 0; i < 4200; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const bright = Math.random() > 0.5;
      g.fillStyle = bright ? 'rgba(202,226,120,0.16)' : 'rgba(38,76,34,0.16)';
      g.fillRect(x, y, 2, 5);
    }
  }, 36, 28);
}

function createSandyLoamTexture() {
  return makeCanvasTexture(512, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, '#b3895b');
    grad.addColorStop(0.14, '#cfa877');
    grad.addColorStop(0.50, '#d8b484');
    grad.addColorStop(0.86, '#cfa877');
    grad.addColorStop(1.0, '#b3895b');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);

    // Longitudinal harrow / raked groom lines along the racecourse
    for (let y = 6; y < h; y += 6) {
      g.fillStyle = y % 12 === 0 ? 'rgba(255,242,216,0.12)' : 'rgba(104,70,38,0.10)';
      g.fillRect(0, y, w, 2);
    }
    // Soft compacted hoof-lane warmth in center
    g.fillStyle = 'rgba(138,94,54,0.10)';
    g.fillRect(0, h * 0.32, w, h * 0.36);

    // Sandy-loam pebbles & texture grain
    for (let i = 0; i < 3600; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const r = 1 + Math.random() * 2.2;
      g.fillStyle = Math.random() > 0.45 ? 'rgba(252,238,210,0.18)' : 'rgba(98,64,34,0.20)';
      g.fillRect(x, y, r, r * 0.8);
    }
  }, 18, 1);
}

function createAwningStripeTexture() {
  return makeCanvasTexture(256, 256, (g, w, h) => {
    const count = 8;
    const sw = w / count;
    for (let i = 0; i < count; i++) {
      g.fillStyle = i % 2 === 0 ? '#c85a2b' : '#faf3e5';
      g.fillRect(i * sw, 0, sw, h);
    }
    // Subtle woven canvas texture
    g.fillStyle = 'rgba(74,47,24,0.06)';
    for (let y = 0; y < h; y += 8) g.fillRect(0, y, w, 2);
  }, 3, 1);
}

function createClockFaceTexture() {
  return makeCanvasTexture(256, 256, (g, w, h) => {
    const cx = w / 2, cy = h / 2, r = w * 0.44;
    g.fillStyle = '#1b4332';
    g.fillRect(0, 0, w, h);
    g.beginPath();
    g.arc(cx, cy, r + 10, 0, Math.PI * 2);
    g.fillStyle = '#c99a3b';
    g.fill();
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fillStyle = '#faf3e5';
    g.fill();
    g.strokeStyle = '#1b4332';
    g.lineWidth = 6;
    g.stroke();

    // Hour ticks
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const inner = i % 3 === 0 ? r * 0.72 : r * 0.82;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      g.lineTo(cx + Math.cos(a) * (r * 0.92), cy + Math.sin(a) * (r * 0.92));
      g.strokeStyle = i % 3 === 0 ? '#c85a2b' : '#2d3a2f';
      g.lineWidth = i % 3 === 0 ? 7 : 4;
      g.stroke();
    }
    // Hands (classic 10:10 derby post time)
    g.strokeStyle = '#1e2c23';
    g.lineCap = 'round';
    g.lineWidth = 9;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx - r * 0.48, cy - r * 0.28);
    g.stroke();
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + r * 0.62, cy - r * 0.36);
    g.stroke();
    g.beginPath();
    g.arc(cx, cy, 9, 0, Math.PI * 2);
    g.fillStyle = '#c99a3b';
    g.fill();
  });
}

function createDistanceBoardTexture(label) {
  return makeCanvasTexture(192, 108, (g, w, h) => {
    g.fillStyle = '#faf3e5';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#1b4332';
    g.lineWidth = 10;
    g.strokeRect(5, 5, w - 10, h - 10);
    g.strokeStyle = '#c99a3b';
    g.lineWidth = 3;
    g.strokeRect(13, 13, w - 26, h - 26);
    g.fillStyle = '#1b4332';
    g.font = '800 44px "Baloo 2", system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, w / 2, h / 2 + 2);
  });
}

function createDerbySignTexture(title, sub, bg = '#1b4332', fg = '#faf3e5', accent = '#e0b354') {
  return makeCanvasTexture(512, 128, (g, w, h) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = accent;
    g.lineWidth = 8;
    g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = fg;
    g.font = '900 48px "Baloo 2", "Noto Sans TC", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(title, w / 2, sub ? h * 0.42 : h * 0.52);
    if (sub) {
      g.fillStyle = accent;
      g.font = '800 22px "Baloo 2", "Noto Sans TC", sans-serif';
      g.fillText(sub, w / 2, h * 0.77);
    }
  });
}

function createCheckerTexture(w, h, step, colA = '#1b4332', colB = '#faf3e5') {
  return makeCanvasTexture(w, h, (g) => {
    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        g.fillStyle = ((x / step + y / step) % 2 === 0) ? colA : colB;
        g.fillRect(x, y, step, step);
      }
    }
  });
}

function createHoofprintTexture() {
  return makeCanvasTexture(64, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    // U-shaped horseshoe imprint in damp loam
    g.strokeStyle = 'rgba(72, 46, 24, 0.78)';
    g.lineWidth = 9;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(w * 0.5, h * 0.52, 19, -Math.PI * 0.8, Math.PI * 0.8, false);
    g.stroke();
    g.fillStyle = 'rgba(84, 54, 28, 0.25)';
    g.beginPath();
    g.arc(w * 0.5, h * 0.52, 13, 0, Math.PI * 2);
    g.fill();
  });
}

function createDustSpriteTexture() {
  const cv = document.createElement('canvas');
  cv.width = 64;
  cv.height = 64;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 4, 32, 32, 30);
  gr.addColorStop(0, 'rgba(232, 206, 168, 0.85)');
  gr.addColorStop(0.55, 'rgba(196, 162, 118, 0.48)');
  gr.addColorStop(1, 'rgba(180, 145, 100, 0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Deterministic PRNG so the diorama layout is artfully composed and repeatable. */
function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Build a smooth multi-ridge pastoral hill ribbon (no sharp ConeGeometry!). */
function createRollingHillLayer({
  width,
  depth,
  zCenter,
  baseY,
  peakHeight,
  freqA,
  freqB,
  phaseA,
  phaseB,
  lowColorHex,
  highColorHex,
  segsX = 84,
  segsZ = 14,
}) {
  const geo = new THREE.PlaneGeometry(width, depth, segsX, segsZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cLow = new THREE.Color(lowColorHex);
  const cHigh = new THREE.Color(highColorHex);
  const cTmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    // Smooth arch across depth (0 at front/back edges, 1 near ridge center)
    const nz = (z / (depth * 0.5));
    const ridgeEnv = Math.max(0, Math.cos(nz * Math.PI * 0.5));
    const smoothEnv = ridgeEnv * ridgeEnv * (3 - 2 * ridgeEnv);

    const wave =
      0.52 * (0.5 + 0.5 * Math.sin(x * freqA + phaseA)) +
      0.32 * (0.5 + 0.5 * Math.sin(x * freqB + phaseB)) +
      0.16 * (0.5 + 0.5 * Math.cos(x * (freqA * 1.9) + z * 0.08));
    const h = baseY + smoothEnv * peakHeight * (0.35 + 0.85 * wave);
    pos.setY(i, h);

    const t = THREE.MathUtils.clamp((h - baseY) / Math.max(0.1, peakHeight), 0, 1);
    cTmp.copy(cLow).lerp(cHigh, t);
    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.96,
    metalness: 0.0,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(25, 0, zCenter);
  mesh.receiveShadow = true;
  return { mesh, mat };
}

export function createDerbyWorld(scene, sun, hemi, rimLight = null) {
  const rng = makeRng(20260501);
  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  /* ----------------------------------------------------------------
     1. Procedural Gradient Sky Dome + Optional Regenerated Sky Blend
  ---------------------------------------------------------------- */
  const fallbackSkyTex = new THREE.DataTexture(new Uint8Array([255, 240, 210, 255]), 1, 1);
  fallbackSkyTex.needsUpdate = true;
  let skyTexLoaded = false;

  const skyUniforms = {
    uZenith: { value: new THREE.Color(WEATHER_PRESETS.day.zenith) },
    uMid: { value: new THREE.Color(WEATHER_PRESETS.day.mid) },
    uHorizon: { value: new THREE.Color(WEATHER_PRESETS.day.horizon) },
    uGround: { value: new THREE.Color(WEATHER_PRESETS.day.groundSky) },
    uSunDir: { value: new THREE.Vector3(0.45, 0.45, -0.55).normalize() },
    uSunColor: { value: new THREE.Color(WEATHER_PRESETS.day.sunColor) },
    uSunGlow: { value: 1.18 },
    uCloudAlpha: { value: 0.36 },
    uTime: { value: 0 },
    uSkyTex: { value: fallbackSkyTex },
    uSkyTexMix: { value: 0.0 },
  };
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(175, 32, 20), skyMat);
  skyDome.position.set(25, 0, 0);
  worldGroup.add(skyDome);

  /* ----------------------------------------------------------------
     2. Mowed Pastoral Meadow + Sandy-Loam Track + Raised Turf Curbs
  ---------------------------------------------------------------- */
  const turfTex = createMowedTurfTexture();
  const loamTex = createSandyLoamTexture();

  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x82b858,
    map: turfTex,
    roughness: 0.92,
    metalness: 0.0,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(460, 360), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(25, 0, 0);
  ground.receiveShadow = true;
  worldGroup.add(ground);

  // Sandy-loam track bed
  const trackMat = new THREE.MeshStandardMaterial({
    color: 0xd9aa72,
    map: loamTex,
    roughness: 0.88,
    metalness: 0.03,
  });
  const track = new THREE.Mesh(new THREE.BoxGeometry(102, 0.06, 4.55), trackMat);
  track.position.set(25, 0.03, 0);
  track.receiveShadow = true;
  worldGroup.add(track);

  let turfTexLoaded = false;
  let dirtTexLoaded = false;
  // Progressive enhancement with regenerated photographic turf, dirt & sky textures
  if (typeof Image !== 'undefined') {
    const texLoader = new THREE.TextureLoader();
    texLoader.load('./textures/turf.jpg', (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(42, 34);
      tex.anisotropy = 8;
      groundMat.map = tex;
      turfTexLoaded = true;
      applyWeather(currentWeather);
      groundMat.needsUpdate = true;
    }, undefined, () => {});

    texLoader.load('./textures/dirt.jpg', (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(22, 1.35);
      tex.anisotropy = 8;
      trackMat.map = tex;
      dirtTexLoaded = true;
      applyWeather(currentWeather);
      trackMat.needsUpdate = true;
    }, undefined, () => {});

    texLoader.load('./textures/sky.jpg', (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      skyUniforms.uSkyTex.value = tex;
      skyTexLoaded = true;
      const p = WEATHER_PRESETS[currentWeather] || WEATHER_PRESETS.day;
      skyUniforms.uSkyTexMix.value = p.skyTexMix ?? 0.35;
    }, undefined, () => {});
  }

  // Raised lush emerald turf curbs + crisp white stadium edge coping
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x3b7338, roughness: 0.90 });
  const trimStoneMat = new THREE.MeshStandardMaterial({ color: 0xfbf6ea, roughness: 0.72 });
  for (const zs of [-2.42, 2.42]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(102, 0.11, 0.38), curbMat);
    curb.position.set(25, 0.055, zs);
    curb.receiveShadow = true;
    worldGroup.add(curb);

    // Crisp white inner turf coping strip for sharp track-to-meadow separation
    const lip = new THREE.Mesh(new THREE.BoxGeometry(102, 0.085, 0.085), trimStoneMat);
    lip.position.set(25, 0.045, zs - Math.sign(zs) * 0.18);
    lip.receiveShadow = true;
    worldGroup.add(lip);
  }

  // Crisp chalk start strip (0m) and checkered finish mat (50m)
  const startChalk = new THREE.Mesh(
    new THREE.PlaneGeometry(0.18, 4.42),
    new THREE.MeshStandardMaterial({ color: 0xfaf3e5, roughness: 0.95 })
  );
  startChalk.rotation.x = -Math.PI / 2;
  startChalk.position.set(0, 0.064, 0);
  startChalk.receiveShadow = true;
  worldGroup.add(startChalk);

  const finishStripTex = createCheckerTexture(64, 512, 32, '#1b4332', '#faf3e5');
  finishStripTex.wrapS = finishStripTex.wrapT = THREE.RepeatWrapping;
  finishStripTex.repeat.set(1, 6);
  const finishStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 4.46),
    new THREE.MeshStandardMaterial({ map: finishStripTex, roughness: 0.88 })
  );
  finishStrip.rotation.x = -Math.PI / 2;
  finishStrip.position.set(50, 0.064, 0);
  finishStrip.receiveShadow = true;
  worldGroup.add(finishStrip);

  // Subtle rain puddle sheen decals (only visible in rain weather)
  const puddleGroup = new THREE.Group();
  const puddleMat = new THREE.MeshStandardMaterial({
    color: 0x7a8f9a,
    roughness: 0.08,
    metalness: 0.65,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  for (let i = 0; i < 16; i++) {
    const p = new THREE.Mesh(new THREE.CircleGeometry(0.45 + rng() * 0.75, 14), puddleMat);
    p.rotation.x = -Math.PI / 2;
    p.scale.set(1.8 + rng() * 1.1, 0.65 + rng() * 0.4, 1);
    p.position.set(-4 + i * 3.6 + rng() * 1.4, 0.066, (rng() - 0.5) * 3.2);
    puddleGroup.add(p);
  }
  puddleGroup.visible = false;
  worldGroup.add(puddleGroup);

  /* ----------------------------------------------------------------
     3. Rolling Layered Pastoral Hills (smooth sculpted ridges)
  ---------------------------------------------------------------- */
  const hillLayers = [
    createRollingHillLayer({
      width: 240, depth: 28, zCenter: -26, baseY: -0.4, peakHeight: 5.2,
      freqA: 0.048, freqB: 0.11, phaseA: 0.4, phaseB: 1.7,
      lowColorHex: 0x629446, highColorHex: 0x90ba5b,
    }),
    createRollingHillLayer({
      width: 300, depth: 42, zCenter: -52, baseY: -0.5, peakHeight: 11.5,
      freqA: 0.032, freqB: 0.075, phaseA: 2.1, phaseB: 0.5,
      lowColorHex: 0x56854d, highColorHex: 0x7ea664,
    }),
    createRollingHillLayer({
      width: 380, depth: 56, zCenter: -86, baseY: -0.6, peakHeight: 18.5,
      freqA: 0.022, freqB: 0.052, phaseA: 1.2, phaseB: 3.1,
      lowColorHex: 0x5f8376, highColorHex: 0x86a89c,
    }),
    // Distant gentle foreground berm behind camera (+z) so orbit shots look complete
    createRollingHillLayer({
      width: 220, depth: 30, zCenter: 38, baseY: -0.4, peakHeight: 4.2,
      freqA: 0.05, freqB: 0.1, phaseA: 1.4, phaseB: 2.6,
      lowColorHex: 0x68974a, highColorHex: 0x8bb45b,
    }),
  ];
  for (const hl of hillLayers) worldGroup.add(hl.mesh);

  /* ----------------------------------------------------------------
     4. Crisp White Rails, Distance Boards & Fluttering Pennants
  ---------------------------------------------------------------- */
  const fenceWhiteMat = new THREE.MeshStandardMaterial({ color: 0xfaf3e5, roughness: 0.72 });
  const timberDarkMat = new THREE.MeshStandardMaterial({ color: 0x4c3220, roughness: 0.88 });
  const timberWarmMat = new THREE.MeshStandardMaterial({ color: 0x7c5334, roughness: 0.84 });
  const heritageGreenMat = new THREE.MeshStandardMaterial({ color: 0x1b4332, roughness: 0.75 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd2a442, roughness: 0.32, metalness: 0.72 });
  const creamPlasterMat = new THREE.MeshStandardMaterial({ color: 0xf7eedc, roughness: 0.85 });

  {
    const posts = [];
    for (const zs of [-2.78, 2.78]) {
      for (let x = -14; x <= 64; x += 3.25) posts.push([x, zs]);
    }
    const postGeo = new THREE.CylinderGeometry(0.055, 0.062, 0.92, 10);
    const capGeo = new THREE.SphereGeometry(0.072, 10, 8);
    const postIM = new THREE.InstancedMesh(postGeo, fenceWhiteMat, posts.length);
    const capIM = new THREE.InstancedMesh(capGeo, fenceWhiteMat, posts.length);
    const dummy = new THREE.Object3D();
    posts.forEach((p, i) => {
      dummy.position.set(p[0], 0.46, p[1]);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postIM.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p[0], 0.95, p[1]);
      dummy.updateMatrix();
      capIM.setMatrixAt(i, dummy.matrix);
    });
    postIM.castShadow = true;
    postIM.receiveShadow = true;
    worldGroup.add(postIM, capIM);

    for (const zs of [-2.78, 2.78]) {
      for (const h of [0.38, 0.74]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(78.5, 0.08, 0.055), fenceWhiteMat);
        rail.position.set(25, h, zs);
        rail.castShadow = true;
        rail.receiveShadow = true;
        worldGroup.add(rail);
      }
    }
  }

  // Heritage enamel distance boards every 10m
  for (let d = 10; d <= 50; d += 10) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 1.25, 10), heritageGreenMat);
    post.position.set(d, 0.625, -3.45);
    post.castShadow = true;
    worldGroup.add(post);

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), brassMat);
    finial.position.set(d, 1.28, -3.45);
    worldGroup.add(finial);

    const board = new THREE.Mesh(
      new THREE.BoxGeometry(0.84, 0.48, 0.06),
      new THREE.MeshStandardMaterial({ map: createDistanceBoardTexture(`${d}m`), roughness: 0.6 })
    );
    board.position.set(d, 1.32, -3.45);
    board.rotation.y = -0.35;
    board.castShadow = true;
    worldGroup.add(board);
  }

  // Wind-fluttering pennants strung along both rails
  const pennantPalette = [0xc85a2b, 0x1b4332, 0xe2a93b, 0xfaf3e5, 0x2c7da0];
  const pennantData = [];
  for (const zs of [-2.78, 2.78]) {
    for (let x = -10; x <= 58; x += 1.05) {
      pennantData.push({
        x,
        y: 0.72,
        z: zs,
        phase: x * 0.65 + zs,
        color: pennantPalette[Math.floor(Math.abs(x * 2 + zs)) % pennantPalette.length],
      });
    }
  }
  const pennantGeo = new THREE.BufferGeometry();
  pennantGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
    -0.16, 0, 0,
     0.16, 0, 0,
     0.0, -0.25, 0,
  ]), 3));
  pennantGeo.computeVertexNormals();
  const pennantMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.75 });
  const pennantIM = new THREE.InstancedMesh(pennantGeo, pennantMat, pennantData.length);
  const _pDummy = new THREE.Object3D();
  pennantData.forEach((p, i) => {
    _pDummy.position.set(p.x, p.y, p.z);
    _pDummy.rotation.set(0, 0, 0);
    _pDummy.updateMatrix();
    pennantIM.setMatrixAt(i, _pDummy.matrix);
    pennantIM.setColorAt(i, new THREE.Color(p.color));
  });
  pennantIM.instanceMatrix.needsUpdate = true;
  if (pennantIM.instanceColor) pennantIM.instanceColor.needsUpdate = true;
  worldGroup.add(pennantIM);

  /* ----------------------------------------------------------------
     5. Timber Starting Gate (0m) — Swings Open on Launch!
  ---------------------------------------------------------------- */
  const startGateGroup = new THREE.Group();
  startGateGroup.position.set(0.75, 0, 0);
  worldGroup.add(startGateGroup);

  for (const zs of [-2.55, 2.55]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.25, 0.24), timberDarkMat);
    pillar.position.set(0, 1.625, zs);
    pillar.castShadow = true;
    startGateGroup.add(pillar);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.22, 8), brassMat);
    cap.position.set(0, 3.35, zs);
    startGateGroup.add(cap);
  }
  const startBeam = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 5.5), heritageGreenMat);
  startBeam.position.set(0, 3.05, 0);
  startBeam.castShadow = true;
  startGateGroup.add(startBeam);

  const startPlaque = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.52, 2.5),
    new THREE.MeshStandardMaterial({ map: createDerbySignTexture('START · 起跑門', 'CLIP-CLOP DERBY 50M') })
  );
  startPlaque.position.set(-0.15, 3.08, 0);
  startGateGroup.add(startPlaque);

  const buildGateLeaf = (signZ) => {
    const pivot = new THREE.Group();
    pivot.position.set(0, 0.08, signZ * 2.42);
    const leafW = 2.32;
    const dir = -signZ;
    // Top & bottom rails + vertical slats
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.10, leafW), fenceWhiteMat);
    topBar.position.set(0, 1.08, dir * leafW * 0.5);
    topBar.castShadow = true;
    pivot.add(topBar);

    const midBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, leafW), heritageGreenMat);
    midBar.position.set(0, 0.62, dir * leafW * 0.5);
    pivot.add(midBar);

    const botBar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.10, leafW), fenceWhiteMat);
    botBar.position.set(0, 0.18, dir * leafW * 0.5);
    pivot.add(botBar);

    for (let k = 0; k < 7; k++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.96, 0.07), fenceWhiteMat);
      slat.position.set(0, 0.63, dir * (0.2 + k * 0.31));
      slat.castShadow = true;
      pivot.add(slat);
    }
    // Brass hinge straps
    for (const hy of [0.24, 0.96]) {
      const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.24), brassMat);
      hinge.position.set(0, hy, dir * 0.12);
      pivot.add(hinge);
    }
    startGateGroup.add(pivot);
    return pivot;
  };
  const gateLeft = buildGateLeaf(-1);
  const gateRight = buildGateLeaf(1);
  let gateOpenAngle = 1.52; // Start open for title attract demo
  let gateTargetAngle = 1.52;
  gateLeft.rotation.y = -gateOpenAngle;
  gateRight.rotation.y = gateOpenAngle;

  /* ----------------------------------------------------------------
     6. Heritage Derby Grandstands (far side -z) & Judge's Clock Tower
  ---------------------------------------------------------------- */
  const awningTex = createAwningStripeTexture();
  const awningMat = new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.78 });
  const terracottaMat = new THREE.MeshStandardMaterial({ color: 0xc85a2b, roughness: 0.78 });
  const spectatorSeats = [];

  function buildGrandstand(xCenter, length) {
    const g = new THREE.Group();
    g.position.set(xCenter, 0, -6.9);

    // Timber base deck & stepped bleachers (4 tiers)
    const base = new THREE.Mesh(new THREE.BoxGeometry(length, 0.6, 4.6), timberDarkMat);
    base.position.set(0, 0.3, -1.0);
    base.receiveShadow = true;
    base.castShadow = true;
    g.add(base);

    const tierCount = 4;
    for (let t = 0; t < tierCount; t++) {
      const ty = 0.68 + t * 0.55;
      const tz = 0.85 - t * 0.82;
      const step = new THREE.Mesh(new THREE.BoxGeometry(length - 0.3, 0.54, 0.84), timberWarmMat);
      step.position.set(0, ty - 0.22, tz);
      step.receiveShadow = true;
      step.castShadow = true;
      g.add(step);

      // Record spectator seating slots
      const cols = Math.floor((length - 1.2) / 0.95);
      for (let c = 0; c < cols; c++) {
        if (rng() < 0.78) {
          const sx = xCenter - (length - 1.4) * 0.5 + c * 0.95 + (rng() - 0.5) * 0.22;
          spectatorSeats.push({
            x: sx,
            y: ty + 0.08,
            z: -6.9 + tz + 0.05,
            phase: rng() * Math.PI * 2,
          });
        }
      }
    }

    // Back timber wall painted cream
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(length, 3.8, 0.22), creamPlasterMat);
    backWall.position.set(0, 2.3, -2.95);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    g.add(backWall);

    // Front white balustrade + heritage green fascia
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(length + 0.1, 0.42, 0.14), heritageGreenMat);
    fascia.position.set(0, 0.78, 1.32);
    g.add(fascia);
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(length + 0.16, 0.09, 0.14), fenceWhiteMat);
    railTop.position.set(0, 1.38, 1.32);
    g.add(railTop);

    // Support columns (front & back)
    const numCols = Math.max(3, Math.round(length / 3.6) + 1);
    for (let i = 0; i < numCols; i++) {
      const px = -length * 0.48 + (i / (numCols - 1)) * length * 0.96;
      const frontPost = new THREE.Mesh(new THREE.BoxGeometry(0.16, 4.1, 0.16), fenceWhiteMat);
      frontPost.position.set(px, 2.15, 1.28);
      frontPost.castShadow = true;
      g.add(frontPost);

      const backPost = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.4, 0.18), timberDarkMat);
      backPost.position.set(px, 2.2, -2.85);
      g.add(backPost);
    }

    // Sloped terracotta-and-cream striped canopy roof (angled gently toward track so stripes shine!)
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(length + 0.9, 0.14, 5.4), awningMat);
    canopy.position.set(0, 4.45, -0.65);
    canopy.rotation.x = 0.22;
    canopy.castShadow = true;
    canopy.receiveShadow = true;
    g.add(canopy);

    // Prominent forward-sloped terracotta-and-cream striped awning valance facing the track
    const frontAwning = new THREE.Mesh(new THREE.BoxGeometry(length + 0.94, 0.72, 0.14), awningMat);
    frontAwning.position.set(0, 3.82, 2.02);
    frontAwning.rotation.x = -0.28;
    frontAwning.castShadow = true;
    g.add(frontAwning);

    // Trim gold bar & heritage green fascia under the striped awning
    const goldLine = new THREE.Mesh(new THREE.BoxGeometry(length + 0.96, 0.08, 0.16), brassMat);
    goldLine.position.set(0, 3.46, 2.12);
    g.add(goldLine);

    // Rooftop decorative flagpoles
    for (const fx of [-length * 0.46, 0, length * 0.46]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.3, 8), fenceWhiteMat);
      pole.position.set(fx, 5.15, 1.88);
      g.add(pole);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), brassMat);
      finial.position.set(fx, 5.82, 1.88);
      g.add(finial);
    }

    worldGroup.add(g);
  }

  buildGrandstand(17.5, 14.5);
  buildGrandstand(36.0, 15.5);

  // Royal Ascot Championship Stadium Floodlight Pylons (emissive golden glow, zero GPU light overhead)
  const stadiumHalos = [];
  {
    const pylonMetalMat = new THREE.MeshStandardMaterial({ color: 0x163326, roughness: 0.45, metalness: 0.55 });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff3cc });
    const haloTex = createDustSpriteTexture();
    const haloMat = new THREE.SpriteMaterial({
      map: haloTex,
      color: 0xffdf8c,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    for (const px of [8.5, 26.5, 44.5, 55.5]) {
      const pylon = new THREE.Group();
      pylon.position.set(px, 0, -11.8);

      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.22, 11.2, 8), pylonMetalMat);
      mast.position.y = 5.6;
      pylon.add(mast);

      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.28, 8), brassMat);
      collar.position.y = 10.6;
      pylon.add(collar);

      const bankFrame = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.92, 0.26), pylonMetalMat);
      bankFrame.position.set(0, 11.35, 0.28);
      bankFrame.rotation.x = 0.28;
      pylon.add(bankFrame);

      const bankFace = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.68, 0.08), lampMat);
      bankFace.position.set(0, 11.31, 0.41);
      bankFace.rotation.x = 0.28;
      pylon.add(bankFace);

      const halo = new THREE.Sprite(haloMat.clone());
      halo.position.set(0, 11.28, 0.58);
      halo.scale.set(4.8, 2.8, 1);
      pylon.add(halo);
      stadiumHalos.push(halo);

      worldGroup.add(pylon);
    }
  }

  // Judge's Clock Tower at 50m finish
  {
    const tower = new THREE.Group();
    tower.position.set(50.3, 0, -6.7);

    // Base plinth & cream timber-framed tower shaft
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.2, 3.4), heritageGreenMat);
    plinth.position.y = 0.6;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    tower.add(plinth);

    const body = new THREE.Mesh(new THREE.BoxGeometry(2.8, 5.2, 2.8), creamPlasterMat);
    body.position.y = 3.8;
    body.castShadow = true;
    body.receiveShadow = true;
    tower.add(body);

    // Corner timber pilasters
    for (const sx of [-1.42, 1.42]) {
      for (const sz of [-1.42, 1.42]) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.18, 5.3, 0.18), timberDarkMat);
        beam.position.set(sx, 3.8, sz);
        tower.add(beam);
      }
    }

    // Balcony deck & white railing
    const balcony = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.18, 3.4), timberWarmMat);
    balcony.position.y = 3.6;
    tower.add(balcony);
    const balRail = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.55, 0.08), fenceWhiteMat);
    balRail.position.set(0, 3.95, 1.66);
    tower.add(balRail);

    // Clock face on front (+z) and approach (-x) sides
    const clockMat = new THREE.MeshStandardMaterial({ map: createClockFaceTexture(), roughness: 0.45 });
    const clockFront = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 0.12, 24), clockMat);
    clockFront.rotation.x = Math.PI / 2;
    clockFront.position.set(0, 5.25, 1.42);
    tower.add(clockFront);

    const clockSide = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.12, 24), clockMat);
    clockSide.rotation.z = Math.PI / 2;
    clockSide.position.set(-1.42, 5.25, 0);
    tower.add(clockSide);

    // Steeply pitched heritage green pyramid roof + gilded spire
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.55, 2.6, 4), heritageGreenMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 7.7;
    roof.castShadow = true;
    tower.add(roof);

    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.08, 1.2, 8), brassMat);
    spire.position.y = 9.45;
    tower.add(spire);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), brassMat);
    orb.position.y = 9.0;
    tower.add(orb);

    // Finish sign on tower front
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(2.5, 0.58, 0.08),
      new THREE.MeshStandardMaterial({ map: createDerbySignTexture('DERBY FINISH', 'ROYAL 50M CLOCK') })
    );
    sign.position.set(0, 2.45, 1.44);
    tower.add(sign);

    worldGroup.add(tower);
  }

  /* ----------------------------------------------------------------
     7. Finish Arch & Taut Checkered-Crimson Finish Tape (50m)
  ---------------------------------------------------------------- */
  for (const zs of [-2.88, 2.88]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.10, 3.3, 12), fenceWhiteMat);
    post.position.set(50, 1.65, zs);
    post.castShadow = true;
    worldGroup.add(post);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.22, 12), heritageGreenMat);
    collar.position.set(50, 2.9, zs);
    worldGroup.add(collar);

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), brassMat);
    finial.position.set(50, 3.38, zs);
    worldGroup.add(finial);
  }

  const finishArchBanner = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.72, 6.0),
    new THREE.MeshStandardMaterial({
      map: createDerbySignTexture('FINISH · 50m 終點', 'CLUBHOUSE DERBY', '#1b4332', '#faf3e5', '#e2b552'),
      roughness: 0.65,
    })
  );
  finishArchBanner.position.set(50, 3.02, 0);
  finishArchBanner.castShadow = true;
  worldGroup.add(finishArchBanner);

  // Taut finish ribbon split into left/right halves so it snaps cleanly on crossing!
  const tapeTex = createCheckerTexture(256, 48, 24, '#c83e2b', '#faf3e5');
  const tapeMat = new THREE.MeshStandardMaterial({
    map: tapeTex,
    side: THREE.DoubleSide,
    roughness: 0.5,
    emissive: 0x301008,
    emissiveIntensity: 0.18,
  });
  const tapeLeftPivot = new THREE.Group();
  tapeLeftPivot.position.set(50, 1.12, -2.8);
  const tapeLeftMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.16), tapeMat);
  tapeLeftMesh.rotation.y = Math.PI / 2;
  tapeLeftMesh.position.z = 1.4;
  tapeLeftPivot.add(tapeLeftMesh);
  worldGroup.add(tapeLeftPivot);

  const tapeRightPivot = new THREE.Group();
  tapeRightPivot.position.set(50, 1.12, 2.8);
  const tapeRightMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.16), tapeMat);
  tapeRightMesh.rotation.y = Math.PI / 2;
  tapeRightMesh.position.z = -1.4;
  tapeRightPivot.add(tapeRightMesh);
  worldGroup.add(tapeRightPivot);

  let tapeBroken = false;
  let tapeBreakT = 0;

  /* ----------------------------------------------------------------
     8. Cheering Stylized Instanced Spectators (Grandstands + Finish Rail)
  ---------------------------------------------------------------- */
  // Add rail-side spectators near the start and final sprint
  for (let i = 0; i < 24; i++) {
    const x = 44.5 + (i % 12) * 0.82 + (rng() - 0.5) * 0.25;
    const z = i < 12 ? -(3.65 + rng() * 0.55) : (3.85 + rng() * 0.65);
    spectatorSeats.push({ x, y: 0.0, z, phase: rng() * Math.PI * 2 });
  }
  const specCount = spectatorSeats.length;
  const specShirtPalette = [0xc85a2b, 0x1b4332, 0xe2a93b, 0x34658c, 0xf2e3c6, 0xb85c6e, 0x4d7c4f];
  const specSkinPalette = [0xf2cdb0, 0xe0b28e, 0xc7926a, 0xf7dcc4];
  const specHatPalette = [0xfaf3e5, 0x1b4332, 0xc99a3b, 0x8f3f27];

  const specTorsoIM = new THREE.InstancedMesh(
    new THREE.CapsuleGeometry(0.13, 0.28, 4, 8),
    new THREE.MeshStandardMaterial({ roughness: 0.85 }),
    specCount
  );
  const specHeadIM = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.105, 8, 6),
    new THREE.MeshStandardMaterial({ roughness: 0.82 }),
    specCount
  );
  const specHatIM = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.08, 0.16, 0.06, 8),
    new THREE.MeshStandardMaterial({ roughness: 0.8 }),
    specCount
  );
  const _sDummy = new THREE.Object3D();
  for (let i = 0; i < specCount; i++) {
    specTorsoIM.setColorAt(i, new THREE.Color(specShirtPalette[i % specShirtPalette.length]));
    specHeadIM.setColorAt(i, new THREE.Color(specSkinPalette[i % specSkinPalette.length]));
    specHatIM.setColorAt(i, new THREE.Color(specHatPalette[(i * 3) % specHatPalette.length]));
  }
  specTorsoIM.instanceColor.needsUpdate = true;
  specHeadIM.instanceColor.needsUpdate = true;
  specHatIM.instanceColor.needsUpdate = true;
  specTorsoIM.castShadow = true;
  worldGroup.add(specTorsoIM, specHeadIM, specHatIM);

  function updateSpectators(time, horseX, excitement) {
    for (let i = 0; i < specCount; i++) {
      const s = spectatorSeats[i];
      const dist = Math.abs(s.x - horseX);
      const localBoost = THREE.MathUtils.clamp(1 - dist / 14, 0, 1);
      const energy = 0.18 + localBoost * 0.82 + excitement * 0.65;
      const bounce = Math.abs(Math.sin(time * (3.4 + energy * 5.2) + s.phase)) * (0.04 + energy * 0.14);
      const sway = Math.sin(time * 2.5 + s.phase) * 0.08 * energy;

      _sDummy.position.set(s.x, s.y + 0.30 + bounce, s.z);
      _sDummy.rotation.set(0, s.z < 0 ? 0 : Math.PI, sway);
      _sDummy.scale.set(1, 1, 1);
      _sDummy.updateMatrix();
      specTorsoIM.setMatrixAt(i, _sDummy.matrix);

      _sDummy.position.set(s.x, s.y + 0.63 + bounce * 1.12, s.z);
      _sDummy.rotation.set(0, 0, sway * 1.2);
      _sDummy.updateMatrix();
      specHeadIM.setMatrixAt(i, _sDummy.matrix);

      _sDummy.position.set(s.x, s.y + 0.73 + bounce * 1.18, s.z);
      _sDummy.updateMatrix();
      specHatIM.setMatrixAt(i, _sDummy.matrix);
    }
    specTorsoIM.instanceMatrix.needsUpdate = true;
    specHeadIM.instanceMatrix.needsUpdate = true;
    specHatIM.instanceMatrix.needsUpdate = true;
  }
  updateSpectators(0, 0, 0);

  /* ----------------------------------------------------------------
     9. Clustered Oak & Cypress Trees + Flowering Hedges
  ---------------------------------------------------------------- */
  {
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6d4a2f, roughness: 0.96 });
    const oakLightMat = new THREE.MeshStandardMaterial({ color: 0x5c9442, roughness: 0.92 });
    const oakDeepMat = new THREE.MeshStandardMaterial({ color: 0x356936, roughness: 0.94 });
    const cypressMat = new THREE.MeshStandardMaterial({ color: 0x265734, roughness: 0.92 });
    const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x3b7338, roughness: 0.94 });
    const blossomMat = new THREE.MeshStandardMaterial({ roughness: 0.7 });

    const oaks = [];
    const cypresses = [];
    const hedges = [];
    const flowers = [];

    // Curated far-side countryside groves (avoid overlapping grandstands at x=10..44, z=-10..-4)
    for (let i = 0; i < 42; i++) {
      const x = -18 + rng() * 94;
      const farSide = rng() < 0.78;
      let z;
      if (farSide) {
        const inStandZone = x > 8 && x < 54;
        z = inStandZone ? -(12.5 + rng() * 19) : -(5.2 + rng() * 24);
      } else {
        // Keep +z well clear of the chase camera!
        z = 17.5 + rng() * 16;
      }
      const s = 0.82 + rng() * 0.72;
      if (rng() < 0.58) oaks.push({ x, z, s, rot: rng() * Math.PI * 2 });
      else cypresses.push({ x, z, s, rot: rng() * Math.PI * 2 });
    }

    // Scenic cypress sentinels flanking the start gate and clock tower
    cypresses.push(
      { x: -3.5, z: -6.2, s: 1.25, rot: 0.2 },
      { x: -1.8, z: -7.4, s: 1.05, rot: 1.1 },
      { x: 53.5, z: -6.4, s: 1.32, rot: 0.6 },
      { x: 55.6, z: -7.8, s: 1.12, rot: 2.0 }
    );

    // Flowering hedges along outer paddock rails
    for (let x = -10; x <= 56; x += 2.6) {
      if (x > 9 && x < 45) continue; // Keep grandstands unobstructed
      const h = { x, z: -3.65, sx: 1.25 + rng() * 0.4, sy: 0.48 + rng() * 0.16, sz: 0.62 };
      hedges.push(h);
      for (let f = 0; f < 4; f++) {
        flowers.push({
          x: x + (rng() - 0.5) * 1.6,
          y: h.sy + 0.06 + rng() * 0.12,
          z: h.z + (rng() - 0.5) * 0.55,
          c: [0xfaf3e5, 0xf2c94c, 0xe87b5e, 0xf4a8b8][Math.floor(rng() * 4)],
        });
      }
    }

    const dummy = new THREE.Object3D();

    // Instanced Oak trunks + 3 clustered foliage puffs per oak
    const oakTrunkIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.11, 0.20, 1.8, 8), trunkMat, oaks.length);
    const oakPuffA = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1.15, 1), oakLightMat, oaks.length * 2);
    const oakPuffB = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1.0, 1), oakDeepMat, oaks.length);
    oaks.forEach((t, i) => {
      dummy.position.set(t.x, 0.85 * t.s, t.z);
      dummy.rotation.set(0, t.rot, 0);
      dummy.scale.set(t.s, t.s, t.s);
      dummy.updateMatrix();
      oakTrunkIM.setMatrixAt(i, dummy.matrix);

      // Sunlit upper-left & mid crown puffs
      dummy.position.set(t.x + Math.cos(t.rot) * 0.35 * t.s, 2.35 * t.s, t.z + Math.sin(t.rot) * 0.35 * t.s);
      dummy.scale.set(1.15 * t.s, 0.88 * t.s, 1.08 * t.s);
      dummy.updateMatrix();
      oakPuffA.setMatrixAt(i * 2, dummy.matrix);

      dummy.position.set(t.x - Math.cos(t.rot) * 0.55 * t.s, 1.98 * t.s, t.z - Math.sin(t.rot) * 0.28 * t.s);
      dummy.scale.set(0.86 * t.s, 0.72 * t.s, 0.88 * t.s);
      dummy.updateMatrix();
      oakPuffA.setMatrixAt(i * 2 + 1, dummy.matrix);

      // Lower shadow puff
      dummy.position.set(t.x + Math.sin(t.rot) * 0.45 * t.s, 1.82 * t.s, t.z - Math.cos(t.rot) * 0.35 * t.s);
      dummy.scale.set(0.95 * t.s, 0.74 * t.s, 0.92 * t.s);
      dummy.updateMatrix();
      oakPuffB.setMatrixAt(i, dummy.matrix);
    });
    oakTrunkIM.castShadow = true;
    oakPuffA.castShadow = true;
    oakPuffB.castShadow = true;
    worldGroup.add(oakTrunkIM, oakPuffA, oakPuffB);

    // Instanced Cypresses (slim tapered multi-tier silhouette)
    const cypTrunkIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.13, 1.0, 7), trunkMat, cypresses.length);
    const cypBodyIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.68, 10, 10), cypressMat, cypresses.length * 2);
    cypresses.forEach((t, i) => {
      dummy.position.set(t.x, 0.5 * t.s, t.z);
      dummy.rotation.set(0, t.rot, 0);
      dummy.scale.set(t.s, t.s, t.s);
      dummy.updateMatrix();
      cypTrunkIM.setMatrixAt(i, dummy.matrix);

      dummy.position.set(t.x, 2.25 * t.s, t.z);
      dummy.scale.set(0.82 * t.s, 2.55 * t.s, 0.82 * t.s);
      dummy.updateMatrix();
      cypBodyIM.setMatrixAt(i * 2, dummy.matrix);

      dummy.position.set(t.x, 3.65 * t.s, t.z);
      dummy.scale.set(0.52 * t.s, 1.75 * t.s, 0.52 * t.s);
      dummy.updateMatrix();
      cypBodyIM.setMatrixAt(i * 2 + 1, dummy.matrix);
    });
    cypBodyIM.castShadow = true;
    worldGroup.add(cypTrunkIM, cypBodyIM);

    // Flowering Hedges
    const hedgeIM = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.75, 1), hedgeMat, hedges.length);
    hedges.forEach((h, i) => {
      dummy.position.set(h.x, h.sy * 0.5, h.z);
      dummy.rotation.set(0, i * 0.7, 0);
      dummy.scale.set(h.sx, h.sy, h.sz);
      dummy.updateMatrix();
      hedgeIM.setMatrixAt(i, dummy.matrix);
    });
    hedgeIM.castShadow = true;
    hedgeIM.receiveShadow = true;
    worldGroup.add(hedgeIM);

    const flowerIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 6, 5), blossomMat, flowers.length);
    flowers.forEach((f, i) => {
      dummy.position.set(f.x, f.y, f.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 0.7, 1);
      dummy.updateMatrix();
      flowerIM.setMatrixAt(i, dummy.matrix);
      flowerIM.setColorAt(i, new THREE.Color(f.c));
    });
    flowerIM.instanceColor.needsUpdate = true;
    worldGroup.add(flowerIM);
  }

  /* ----------------------------------------------------------------
     10. Sculpted Soft Cumulus Clouds
  ---------------------------------------------------------------- */
  const clouds = [];
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xfffcf5, roughness: 1.0, metalness: 0.0 });
  for (let i = 0; i < 8; i++) {
    const cg = new THREE.Group();
    const puffs = 4;
    for (let j = 0; j < puffs; j++) {
      const r = 1.4 + rng() * 1.1;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), cloudMat);
      puff.position.set((j - 1.5) * 1.5 + (rng() - 0.5) * 0.6, (j === 1 || j === 2 ? 0.45 : 0) + rng() * 0.3, (rng() - 0.5) * 1.1);
      puff.scale.set(1.25, 0.52, 0.95);
      cg.add(puff);
    }
    cg.position.set(-15 + i * 14 + rng() * 5, 14 + rng() * 6, -32 - rng() * 28);
    worldGroup.add(cg);
    clouds.push({ group: cg, speed: 0.25 + rng() * 0.25 });
  }

  /* ----------------------------------------------------------------
     11. Procedural Hoofprints (horseshoe stamps)
  ---------------------------------------------------------------- */
  const printPool = [];
  const printTex = createHoofprintTexture();
  const printGeo = new THREE.PlaneGeometry(0.18, 0.18);
  for (let i = 0; i < 110; i++) {
    const m = new THREE.Mesh(
      printGeo,
      new THREE.MeshBasicMaterial({ map: printTex, transparent: true, opacity: 0.65, depthWrite: false })
    );
    m.rotation.x = -Math.PI / 2;
    m.visible = false;
    m.renderOrder = 2;
    worldGroup.add(m);
    printPool.push({ mesh: m, age: 0 });
  }
  let printCursor = 0;

  function addHoofprint(x, z) {
    const slot = printPool[printCursor++ % printPool.length];
    slot.mesh.visible = true;
    slot.age = 0;
    slot.mesh.material.opacity = 0.62;
    slot.mesh.position.set(x, 0.066 + (printCursor % 7) * 0.0004, z);
    slot.mesh.rotation.z = -Math.PI / 2 + (Math.random() - 0.5) * 0.3;
  }

  /* ----------------------------------------------------------------
     12. Rich Dust Puffs + 3D Dirt Clods + Turf Spray Particles
  ---------------------------------------------------------------- */
  const dustTex = createDustSpriteTexture();
  const dustPool = [];
  for (let i = 0; i < 28; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dustTex, transparent: true, depthWrite: false }));
    s.visible = false;
    worldGroup.add(s);
    dustPool.push({ sprite: s, age: 0, life: 0, vx: 0, vy: 0, vz: 0, spark: false });
  }

  const clodGeo = new THREE.DodecahedronGeometry(0.042, 0);
  const clodPool = [];
  const clodLoamMat = new THREE.MeshStandardMaterial({ color: 0x6b4728, roughness: 0.95 });
  const clodTurfMat = new THREE.MeshStandardMaterial({ color: 0x4b8736, roughness: 0.9 });
  const clodGoldMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
  for (let i = 0; i < 42; i++) {
    const m = new THREE.Mesh(clodGeo, i % 5 === 0 ? clodTurfMat : clodLoamMat);
    m.visible = false;
    worldGroup.add(m);
    clodPool.push({ mesh: m, age: 0, life: 0, vx: 0, vy: 0, vz: 0, spin: 0 });
  }

  function burstTurf(x, z, count = 2, spark = false) {
    // Soft billowing sunlit dust sprites
    for (let i = 0; i < count; i++) {
      const slot = dustPool.find(d => !d.sprite.visible);
      if (!slot) break;
      slot.sprite.visible = true;
      slot.age = 0;
      slot.life = 0.42 + Math.random() * 0.2;
      slot.spark = spark;
      slot.vx = -0.6 - Math.random() * 0.8;
      slot.vy = 0.55 + Math.random() * 0.55;
      slot.vz = (Math.random() - 0.5) * 0.6;
      slot.sprite.position.set(x + (Math.random() - 0.5) * 0.24, 0.1, z + (Math.random() - 0.5) * 0.24);
      slot.sprite.material.color.setHex(spark ? 0xffe484 : 0xf4e3c6);
    }

    // Ballistic 3D dirt clods & turf bits
    const clodCount = Math.min(6, count * 2 + (spark ? 2 : 0));
    for (let i = 0; i < clodCount; i++) {
      const c = clodPool.find(p => !p.mesh.visible);
      if (!c) break;
      c.mesh.visible = true;
      c.mesh.material = spark ? clodGoldMat : (Math.random() < 0.25 ? clodTurfMat : clodLoamMat);
      c.age = 0;
      c.life = 0.38 + Math.random() * 0.25;
      c.mesh.position.set(x + (Math.random() - 0.5) * 0.2, 0.12, z + (Math.random() - 0.5) * 0.22);
      c.vx = -1.1 - Math.random() * 1.9;
      c.vy = 1.4 + Math.random() * 1.8;
      c.vz = (Math.random() - 0.5) * 1.4;
      c.spin = 6 + Math.random() * 10;
      const sc = 0.6 + Math.random() * 0.85;
      c.mesh.scale.set(sc, sc * 0.75, sc);
    }
  }

  /* ----------------------------------------------------------------
     13. Celebratory Finish Confetti
  ---------------------------------------------------------------- */
  const confetti = [];
  const confettiColors = [0xc85a2b, 0x1b4332, 0xe8b948, 0xfaf3e5, 0x2e91ff, 0xe356a2];
  const confGeo = new THREE.PlaneGeometry(0.095, 0.15);
  for (let i = 0; i < 95; i++) {
    const m = new THREE.Mesh(
      confGeo,
      new THREE.MeshBasicMaterial({ color: confettiColors[i % confettiColors.length], side: THREE.DoubleSide, transparent: true })
    );
    m.visible = false;
    worldGroup.add(m);
    confetti.push({ m, vx: 0, vy: 0, vz: 0, spin: 0, age: 0, life: 0 });
  }

  function burstConfetti(x, z) {
    let n = 0;
    for (const c of confetti) {
      if (c.m.visible) continue;
      if (++n > 85) break;
      c.m.visible = true;
      c.age = 0;
      c.life = 2.4 + Math.random() * 1.4;
      c.m.position.set(x + (Math.random() - 0.5) * 2.8, 2.5 + Math.random() * 1.8, z + (Math.random() - 0.5) * 3.0);
      c.vx = (Math.random() - 0.5) * 2.2;
      c.vy = 1.4 + Math.random() * 2.8;
      c.vz = (Math.random() - 0.5) * 2.4;
      c.spin = 4 + Math.random() * 8;
      c.m.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    }
  }

  /* ----------------------------------------------------------------
     14. Diagonal Instanced Rain Streaks (rain preset)
  ---------------------------------------------------------------- */
  const RAIN_COUNT = 280;
  const rainGeo = new THREE.PlaneGeometry(0.018, 0.58);
  const rainMat = new THREE.MeshBasicMaterial({
    color: 0xd4e6f2,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const rainIM = new THREE.InstancedMesh(rainGeo, rainMat, RAIN_COUNT);
  rainIM.visible = false;
  rainIM.frustumCulled = false;
  worldGroup.add(rainIM);

  const rainDrops = [];
  for (let i = 0; i < RAIN_COUNT; i++) {
    rainDrops.push({
      x: (Math.random() - 0.5) * 34,
      y: Math.random() * 13,
      z: (Math.random() - 0.5) * 18,
      spd: 12 + Math.random() * 4,
    });
  }
  const _rDummy = new THREE.Object3D();

  /* ----------------------------------------------------------------
     Weather & Lifecycle API
  ---------------------------------------------------------------- */
  let currentWeather = 'day';
  let sunOffset = [16, 22, 14];
  let crowdExcitement = 0;

  function applyWeather(w) {
    currentWeather = WEATHER_PRESETS[w] ? w : 'day';
    const p = WEATHER_PRESETS[currentWeather];
    sunOffset = p.sunOffset;

    skyUniforms.uZenith.value.setHex(p.zenith);
    skyUniforms.uMid.value.setHex(p.mid);
    skyUniforms.uHorizon.value.setHex(p.horizon);
    skyUniforms.uGround.value.setHex(p.groundSky);
    skyUniforms.uSunColor.value.setHex(p.sunColor);
    skyUniforms.uSunGlow.value = p.sunGlow;
    skyUniforms.uCloudAlpha.value = p.cloudAlpha;
    skyUniforms.uSkyTexMix.value = skyTexLoaded ? (p.skyTexMix ?? 0.35) : 0.0;
    skyUniforms.uSunDir.value.set(p.sunOffset[0], p.sunOffset[1], -Math.abs(p.sunOffset[2]) - 8).normalize();

    if (scene.background && scene.background.setHex) scene.background.setHex(p.horizon);
    if (scene.fog) {
      scene.fog.color.setHex(p.fog);
      scene.fog.near = p.fogNear;
      scene.fog.far = p.fogFar;
    }
    if (sun) {
      sun.color.setHex(p.sunLight);
      sun.intensity = p.sunIntensity;
    }
    if (rimLight) {
      rimLight.color.setHex(p.rimLight || 0xffd27d);
      rimLight.intensity = p.rimIntensity ?? 1.45;
    }
    if (hemi) {
      hemi.color.setHex(p.hemiSky);
      hemi.groundColor.setHex(p.hemiGnd);
      hemi.intensity = p.hemiIntensity;
    }
    // Preserve crisp photographic brightness when real textures are loaded, with weather-appropriate color balance
    const texGroundTint = currentWeather === 'dusk' ? 0xd2c49c : currentWeather === 'fen' ? 0x7a967e : currentWeather === 'rain' ? 0x99b39c : 0xcfe8b5;
    const texTrackTint = currentWeather === 'dusk' ? 0xe8c49a : currentWeather === 'fen' ? 0x8d7660 : currentWeather === 'rain' ? 0xb0967b : 0xf4dfc2;
    groundMat.color.setHex(turfTexLoaded ? texGroundTint : p.groundTint);
    trackMat.color.setHex(dirtTexLoaded ? texTrackTint : p.trackTint);
    trackMat.roughness = p.trackRoughness;
    trackMat.metalness = p.trackMetalness;
    puddleGroup.visible = !!p.rain;
    rainIM.visible = !!p.rain;
    cloudMat.color.setHex(p.cloudTint || (w === 'dusk' ? 0xffe1c2 : p.rain ? 0x9aa8b0 : 0xfffcf5));

    const haloOpacity = currentWeather === 'dusk' ? 0.78 : currentWeather === 'fen' ? 0.65 : currentWeather === 'rain' ? 0.45 : 0.36;
    for (const h of stadiumHalos) {
      h.material.opacity = haloOpacity;
      h.material.color.setHex(currentWeather === 'dusk' ? 0xffcf70 : p.rain ? 0xd6ecff : 0xffe59e);
    }
  }

  function burstGoldenCelebration(x, z = 0, intensity = 1) {
    const dustCount = intensity >= 1 ? 6 : 3;
    for (let i = 0; i < dustCount; i++) {
      const slot = dustPool.find(d => !d.sprite.visible);
      if (!slot) break;
      slot.sprite.visible = true;
      slot.age = 0;
      slot.life = 0.55 + Math.random() * 0.28;
      slot.spark = true;
      slot.vx = (Math.random() - 0.5) * 1.8 - 0.35;
      slot.vy = 1.05 + Math.random() * 1.25;
      slot.vz = (Math.random() - 0.5) * 2.2;
      slot.sprite.position.set(x + (Math.random() - 0.5) * 0.5, 0.35 + Math.random() * 0.55, z + (Math.random() - 0.5) * 1.8);
      slot.sprite.material.color.setHex(i % 2 === 0 ? 0xffe885 : 0xffbd4a);
    }
    const clodCount = intensity >= 1 ? 10 : 5;
    for (let i = 0; i < clodCount; i++) {
      const c = clodPool.find(p => !p.mesh.visible);
      if (!c) break;
      c.mesh.visible = true;
      c.mesh.material = clodGoldMat;
      c.age = 0;
      c.life = 0.52 + Math.random() * 0.32;
      c.mesh.position.set(x + (Math.random() - 0.5) * 0.45, 0.55 + Math.random() * 0.65, z + (Math.random() - 0.5) * 2.0);
      c.vx = (Math.random() - 0.5) * 2.8;
      c.vy = 2.4 + Math.random() * 2.8;
      c.vz = (Math.random() - 0.5) * 2.8;
      c.spin = 10 + Math.random() * 12;
      const sc = 0.75 + Math.random() * 0.85;
      c.mesh.scale.set(sc, sc, sc);
    }
  }

  function resetStartGate(closed = true) {
    gateTargetAngle = closed ? 0 : 1.52;
    gateOpenAngle = gateTargetAngle;
    gateLeft.rotation.y = -gateOpenAngle;
    gateRight.rotation.y = gateOpenAngle;
  }

  function openStartGate() {
    gateTargetAngle = 1.52;
  }

  function resetFinishTape() {
    tapeBroken = false;
    tapeBreakT = 0;
    tapeLeftPivot.rotation.set(0, 0, 0);
    tapeRightPivot.rotation.set(0, 0, 0);
    tapeLeftMesh.scale.set(1, 1, 1);
    tapeRightMesh.scale.set(1, 1, 1);
  }

  function triggerFinishTape(x = 50, z = 0) {
    if (!tapeBroken) {
      tapeBroken = true;
      tapeBreakT = 0;
      crowdExcitement = 1.0;
    }
    burstConfetti(x, z);
  }

  function boostExcitement(amount = 0.65) {
    crowdExcitement = Math.min(1.2, Math.max(crowdExcitement, amount));
  }

  function update(dt, state = {}) {
    const time = state.time || 0;
    const focusX = state.focusX || 0;
    skyUniforms.uTime.value = time;
    skyDome.position.x = focusX;

    // Smooth sun & golden-hour back-rim light follow so shadows & silhouette glow stay razor-sharp
    if (sun) {
      sun.position.set(focusX + sunOffset[0] * 0.35, sunOffset[1] * 0.52, sunOffset[2] * 0.55);
      sun.target.position.set(focusX, 0, 0);
      sun.target.updateMatrixWorld();
    }
    if (rimLight) {
      rimLight.position.set(focusX - 9.5, 6.8, -8.5);
      rimLight.target.position.set(focusX + 1.2, 0.9, 0);
      rimLight.target.updateMatrixWorld();
    }

    // Starting gate swing animation (swings cleanly back behind the start posts)
    if (Math.abs(gateOpenAngle - gateTargetAngle) > 0.002) {
      gateOpenAngle += (gateTargetAngle - gateOpenAngle) * Math.min(1, dt * 11);
      gateLeft.rotation.y = -gateOpenAngle;
      gateRight.rotation.y = gateOpenAngle;
    }

    // Finish tape break & outward flutter
    if (tapeBroken) {
      tapeBreakT += dt;
      const snap = Math.min(1, tapeBreakT * 5.2);
      const flutter = Math.sin(time * 18) * 0.12 * Math.exp(-tapeBreakT * 0.6);
      tapeLeftPivot.rotation.y = snap * 1.38 + flutter;
      tapeRightPivot.rotation.y = -snap * 1.38 - flutter;
      tapeLeftPivot.rotation.z = -snap * 0.28;
      tapeRightPivot.rotation.z = -snap * 0.28;
    } else {
      // Gentle breeze ripple on taut tape
      const ripple = Math.sin(time * 4.5) * 0.03;
      tapeLeftPivot.rotation.y = ripple;
      tapeRightPivot.rotation.y = -ripple;
    }

    // Wind-fluttering pennants
    const windStr = WEATHER_PRESETS[currentWeather]?.rain ? 0.34 : 0.20;
    for (let i = 0; i < pennantData.length; i++) {
      const p = pennantData[i];
      _pDummy.position.set(p.x, p.y, p.z);
      _pDummy.rotation.set(
        Math.sin(time * 5.2 + p.phase) * windStr,
        0,
        Math.cos(time * 3.8 + p.phase) * (windStr * 0.45)
      );
      _pDummy.updateMatrix();
      pennantIM.setMatrixAt(i, _pDummy.matrix);
    }
    pennantIM.instanceMatrix.needsUpdate = true;

    // Crowd excitement decay & animation
    crowdExcitement = Math.max(0, crowdExcitement - dt * 0.45);
    const nearFinishBoost = focusX > 36 ? THREE.MathUtils.clamp((focusX - 36) / 14, 0, 1) * 0.55 : 0;
    updateSpectators(time, focusX, Math.max(crowdExcitement, nearFinishBoost));

    // Drifting clouds
    for (const c of clouds) {
      c.group.position.x += dt * c.speed;
      if (c.group.position.x > 92) c.group.position.x = -22;
    }

    // Diagonal rain streaks
    if (rainIM.visible) {
      for (let i = 0; i < RAIN_COUNT; i++) {
        const d = rainDrops[i];
        d.y -= d.spd * dt;
        d.x -= 3.2 * dt;
        if (d.y < 0.05) {
          d.y = 11.5 + Math.random() * 2.5;
          d.x = focusX - 15 + Math.random() * 34;
          d.z = (Math.random() - 0.5) * 18;
        }
        if (d.x < focusX - 18) d.x += 34;
        if (d.x > focusX + 18) d.x -= 34;
        _rDummy.position.set(d.x, d.y, d.z);
        _rDummy.rotation.set(0, 0, 0.22);
        _rDummy.scale.set(1, 1, 1);
        _rDummy.updateMatrix();
        rainIM.setMatrixAt(i, _rDummy.matrix);
      }
      rainIM.instanceMatrix.needsUpdate = true;
    }

    // Update dust puffs
    for (const d of dustPool) {
      if (!d.sprite.visible) continue;
      d.age += dt;
      if (d.age >= d.life) {
        d.sprite.visible = false;
        continue;
      }
      const k = d.age / d.life;
      const sc = (d.spark ? 0.34 : 0.26) + k * (d.spark ? 1.25 : 1.05);
      d.sprite.scale.set(sc, sc, 1);
      d.sprite.material.opacity = (d.spark ? 0.82 : 0.52) * (1 - k);
      d.sprite.position.x += d.vx * dt;
      d.sprite.position.y += d.vy * dt * (1 - k * 0.5);
      d.sprite.position.z += d.vz * dt;
    }

    // Update 3D dirt clods
    for (const c of clodPool) {
      if (!c.mesh.visible) continue;
      c.age += dt;
      if (c.age >= c.life) {
        c.mesh.visible = false;
        continue;
      }
      c.vy -= 9.8 * dt;
      c.mesh.position.x += c.vx * dt;
      c.mesh.position.y = Math.max(0.06, c.mesh.position.y + c.vy * dt);
      c.mesh.position.z += c.vz * dt;
      c.mesh.rotation.x += c.spin * dt;
      c.mesh.rotation.z += c.spin * 0.7 * dt;
    }

    // Update celebratory confetti
    for (const c of confetti) {
      if (!c.m.visible) continue;
      c.age += dt;
      if (c.age >= c.life) {
        c.m.visible = false;
        continue;
      }
      c.vy = Math.max(-1.3, c.vy - 2.6 * dt);
      c.m.position.x += c.vx * dt;
      c.m.position.y += c.vy * dt;
      c.m.position.z += c.vz * dt;
      c.m.rotation.x += c.spin * dt;
      c.m.rotation.z += c.spin * 0.65 * dt;
      c.m.material.opacity = Math.min(1, (c.life - c.age) / 0.65);
    }

    // Gently fade old hoofprints over 18s
    for (const slot of printPool) {
      if (!slot.mesh.visible) continue;
      slot.age += dt;
      if (slot.age > 14) {
        slot.mesh.material.opacity = Math.max(0, 0.62 * (1 - (slot.age - 14) / 4));
        if (slot.age >= 18) slot.mesh.visible = false;
      }
    }
  }

  applyWeather('day');

  return {
    applyWeather,
    openStartGate,
    resetStartGate,
    resetFinishTape,
    triggerFinishTape,
    burstConfetti,
    burstGoldenCelebration,
    addHoofprint,
    burstTurf,
    boostExcitement,
    update,
  };
}
