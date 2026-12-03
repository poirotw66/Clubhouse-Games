import * as THREE from 'three';

const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const BRIGHT_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor;
uniform vec2 uTexel;
uniform vec2 uThreshold;

void main() {
  vec3 c = texture2D(tColor, vUv + uTexel * vec2(-0.5, -0.5)).rgb
         + texture2D(tColor, vUv + uTexel * vec2( 0.5, -0.5)).rgb
         + texture2D(tColor, vUv + uTexel * vec2(-0.5,  0.5)).rgb
         + texture2D(tColor, vUv + uTexel * vec2( 0.5,  0.5)).rgb;
  c *= 0.25;
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float peak = max(lum, max(c.r, max(c.g, c.b)) * 0.85);
  float w = smoothstep(uThreshold.x, uThreshold.x + uThreshold.y, peak);
  gl_FragColor = vec4(min(c * w, vec3(6.0)), 1.0);
}
`;

const BLUR_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor;
uniform vec2 uDir;

void main() {
  vec3 c = texture2D(tColor, vUv).rgb * 0.227027;
  c += (texture2D(tColor, vUv + uDir * 1.384615).rgb + texture2D(tColor, vUv - uDir * 1.384615).rgb) * 0.316216;
  c += (texture2D(tColor, vUv + uDir * 3.230769).rgb + texture2D(tColor, vUv - uDir * 3.230769).rgb) * 0.070270;
  gl_FragColor = vec4(c, 1.0);
}
`;

const COMPOSITE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform sampler2D tBloomA;
uniform sampler2D tBloomB;
uniform vec2 uTexel;
uniform float uHasDepth;
uniform float uTiltStrength;
uniform float uFocusY;
uniform float uBloomStrength;
uniform vec3 uBloomTint;
uniform vec3 uWarmGain;
uniform vec3 uShadowTint;
uniform float uSaturation;
uniform float uExposure;
uniform float uVignette;
uniform float uGrain;
uniform float uSpeedFocus;
uniform float uAeroSheen;
uniform float uTime;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 acesFilmic(vec3 x) {
  x = max(x, 0.0);
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

vec3 sampleTiltShift(vec2 uv, float blurRadius) {
  if (blurRadius < 0.35) {
    return texture2D(tColor, uv).rgb;
  }
  vec3 acc = texture2D(tColor, uv).rgb * 0.22;
  float total = 0.22;
  // 8-tap soft miniature bokeh ring
  vec2 offsets[8];
  offsets[0] = vec2( 1.00,  0.00);
  offsets[1] = vec2(-1.00,  0.00);
  offsets[2] = vec2( 0.00,  1.00);
  offsets[3] = vec2( 0.00, -1.00);
  offsets[4] = vec2( 0.71,  0.71);
  offsets[5] = vec2(-0.71,  0.71);
  offsets[6] = vec2( 0.71, -0.71);
  offsets[7] = vec2(-0.71, -0.71);

  vec2 stepUv = uTexel * blurRadius;
  for (int i = 0; i < 8; i++) {
    vec2 tapUv = clamp(uv + offsets[i] * stepUv, vec2(0.001), vec2(0.999));
    acc += texture2D(tColor, tapUv).rgb * 0.0975;
    total += 0.0975;
  }
  return acc / total;
}

void main() {
  // Miniature tilt-shift: razor-sharp focal ribbon across the horse & track,
  // gently softening the upper distant horizon/sky and bottom foreground lip.
  float topDist = max(0.0, vUv.y - (uFocusY + 0.22));
  float botDist = max(0.0, (uFocusY - 0.28) - vUv.y);
  float bandBlur = smoothstep(0.0, 0.24, topDist) * 1.0 + smoothstep(0.0, 0.16, botDist) * 0.75;

  float depthFactor = 1.0;
  if (uHasDepth > 0.5) {
    float rawD = texture2D(tDepth, vUv).x;
    // Keep foreground/midground horse razor sharp even if near top of focus band.
    depthFactor = mix(0.28, 1.0, smoothstep(0.92, 0.992, rawD));
    if (botDist > 0.0) {
      depthFactor = max(depthFactor, 0.8);
    }
  }

  float blurPx = bandBlur * depthFactor * uTiltStrength;
  vec3 col = sampleTiltShift(vUv, blurPx);

  // Subtle radial velocity softness only on far horizontal edges at high gallop speed
  vec2 centered = vUv - 0.5;
  float edgeDist = length(centered * vec2(1.18, 0.92));
  if (uSpeedFocus > 0.02 && edgeDist > 0.36) {
    float radialAmt = smoothstep(0.36, 0.72, edgeDist) * uSpeedFocus;
    vec2 dir = normalize(centered + vec2(1e-5)) * uTexel * (2.6 * radialAmt);
    vec3 streak = (texture2D(tColor, clamp(vUv - dir, 0.001, 0.999)).rgb
                 + texture2D(tColor, clamp(vUv - dir * 2.0, 0.001, 0.999)).rgb) * 0.5;
    col = mix(col, streak, radialAmt * 0.42);
  }

  // Golden-hour multi-level soft bloom
  vec3 bloom = texture2D(tBloomA, vUv).rgb * 0.55 + texture2D(tBloomB, vUv).rgb * 0.75;
  col += bloom * uBloomTint * (uBloomStrength + uSpeedFocus * 0.12);

  // Velocity / aero edge sheen
  if (uSpeedFocus > 0.01 || uAeroSheen > 0.01) {
    float rim = smoothstep(0.42, 0.78, edgeDist);
    vec3 sheenColor = mix(vec3(1.0, 0.84, 0.42), vec3(0.42, 0.92, 0.96), uAeroSheen);
    col += sheenColor * rim * (uSpeedFocus * 0.075 + uAeroSheen * 0.09);
  }

  // Warm sunlit filmic grade
  col *= uExposure;
  col *= uWarmGain;
  col = acesFilmic(col);

  // Gentle shadow lift and sunny saturation polish
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(lum), col, uSaturation);
  col += uShadowTint * (1.0 - smoothstep(0.0, 0.34, lum));

  // Soft pastoral vignette
  float vig = smoothstep(0.95, 0.34, edgeDist * 1.16);
  col *= mix(1.0 - uVignette, 1.0, vig);

  // Linear -> sRGB encoding
  col = pow(max(col, 0.0), vec3(1.0 / 2.2));

  // Ultra-fine film grain
  float grain = (hash12(gl_FragCoord.xy + vec2(fract(uTime * 13.7) * 191.0, fract(uTime * 7.3) * 127.0)) - 0.5) * uGrain;
  col = clamp(col + grain, 0.0, 1.0);

  gl_FragColor = vec4(col, 1.0);
}
`;

const WEATHER_GRADE = {
  day: {
    warmGain: new THREE.Vector3(1.03, 1.01, 0.95),
    shadowTint: new THREE.Vector3(0.008, 0.014, 0.018),
    bloomTint: new THREE.Vector3(1.06, 0.95, 0.76),
    bloomStrength: 0.32,
    saturation: 1.09,
    exposure: 1.06,
    vignette: 0.16,
    threshold: new THREE.Vector2(0.86, 0.55),
  },
  dusk: {
    warmGain: new THREE.Vector3(1.10, 0.98, 0.88),
    shadowTint: new THREE.Vector3(0.022, 0.010, 0.026),
    bloomTint: new THREE.Vector3(1.14, 0.82, 0.56),
    bloomStrength: 0.42,
    saturation: 1.12,
    exposure: 1.04,
    vignette: 0.22,
    threshold: new THREE.Vector2(0.78, 0.55),
  },
  rain: {
    warmGain: new THREE.Vector3(0.95, 0.99, 1.05),
    shadowTint: new THREE.Vector3(0.010, 0.018, 0.028),
    bloomTint: new THREE.Vector3(0.84, 0.94, 1.06),
    bloomStrength: 0.26,
    saturation: 0.94,
    exposure: 1.02,
    vignette: 0.24,
    threshold: new THREE.Vector2(0.90, 0.50),
  },
};

function makeFsMaterial(fragmentShader, uniforms) {
  return new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader,
    uniforms,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
}

export class SunlitPostFx {
  constructor(renderer) {
    this.renderer = renderer;
    this.supported = false;
    this.enabled = true;
    this.qualityLevel = 0; // 0 = high, 1 = mid, 2 = low (bypass)
    this.reducedMotion = false;
    this.hasDepth = false;
    this.targets = {};
    this.width = 2;
    this.height = 2;
    this.time = 0;
    this.weather = 'day';

    const gl = renderer.getContext();
    const isWebGL2 = !!(renderer.capabilities && renderer.capabilities.isWebGL2);
    const hasDepthExt = isWebGL2 || !!gl.getExtension('WEBGL_depth_texture');
    const hasHalfFloat = isWebGL2
      ? !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float')
      : !!gl.getExtension('OES_texture_half_float') && !!gl.getExtension('EXT_color_buffer_half_float');

    this.hasDepth = hasDepthExt;
    this.rtType = hasHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;

    // Listen for prefers-reduced-motion
    if (typeof window !== 'undefined' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.reducedMotion = mq.matches;
      const onChange = (e) => { this.reducedMotion = e.matches; };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
      else if (mq.addListener) mq.addListener(onChange);
    }

    try {
      const triGeo = new THREE.BufferGeometry();
      triGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
      triGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
      this.fsScene = new THREE.Scene();
      this.fsCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.fsMesh = new THREE.Mesh(triGeo, null);
      this.fsMesh.frustumCulled = false;
      this.fsScene.add(this.fsMesh);

      this.brightMat = makeFsMaterial(BRIGHT_FRAG, {
        tColor: { value: null },
        uTexel: { value: new THREE.Vector2(1 / 512, 1 / 512) },
        uThreshold: { value: WEATHER_GRADE.day.threshold.clone() },
      });

      this.blurMat = makeFsMaterial(BLUR_FRAG, {
        tColor: { value: null },
        uDir: { value: new THREE.Vector2(1 / 256, 0) },
      });

      this.compMat = makeFsMaterial(COMPOSITE_FRAG, {
        tColor: { value: null },
        tDepth: { value: null },
        tBloomA: { value: null },
        tBloomB: { value: null },
        uTexel: { value: new THREE.Vector2(1 / 1024, 1 / 768) },
        uHasDepth: { value: this.hasDepth ? 1.0 : 0.0 },
        uTiltStrength: { value: 2.3 },
        uFocusY: { value: 0.48 },
        uBloomStrength: { value: WEATHER_GRADE.day.bloomStrength },
        uBloomTint: { value: WEATHER_GRADE.day.bloomTint.clone() },
        uWarmGain: { value: WEATHER_GRADE.day.warmGain.clone() },
        uShadowTint: { value: WEATHER_GRADE.day.shadowTint.clone() },
        uSaturation: { value: WEATHER_GRADE.day.saturation },
        uExposure: { value: WEATHER_GRADE.day.exposure },
        uVignette: { value: WEATHER_GRADE.day.vignette },
        uGrain: { value: 0.014 },
        uSpeedFocus: { value: 0.0 },
        uAeroSheen: { value: 0.0 },
        uTime: { value: 0.0 },
      });

      this.supported = true;
      this.resize(window.innerWidth || 1280, window.innerHeight || 800, renderer.getPixelRatio());
    } catch (_) {
      this.supported = false;
    }
  }

  isActive() {
    return this.supported && this.enabled && !this.reducedMotion && this.qualityLevel < 2;
  }

  setQuality(level) {
    this.qualityLevel = level;
    if (this.supported) {
      this.compMat.uniforms.uTiltStrength.value = level === 0 ? 2.35 : 1.45;
    }
  }

  setWeather(weather) {
    this.weather = weather;
    const preset = WEATHER_GRADE[weather] || WEATHER_GRADE.day;
    if (!this.supported) return;
    this.brightMat.uniforms.uThreshold.value.copy(preset.threshold);
    this.compMat.uniforms.uWarmGain.value.copy(preset.warmGain);
    this.compMat.uniforms.uShadowTint.value.copy(preset.shadowTint);
    this.compMat.uniforms.uBloomTint.value.copy(preset.bloomTint);
    this.compMat.uniforms.uBloomStrength.value = preset.bloomStrength;
    this.compMat.uniforms.uSaturation.value = preset.saturation;
    this.compMat.uniforms.uExposure.value = preset.exposure;
    this.compMat.uniforms.uVignette.value = preset.vignette;
  }

  resize(cssWidth, cssHeight, pixelRatio = 1) {
    if (!this.supported) return;
    const scale = this.qualityLevel === 0 ? Math.min(pixelRatio, 1.75) : 1.0;
    const w = Math.max(8, Math.floor(cssWidth * scale));
    const h = Math.max(8, Math.floor(cssHeight * scale));
    if (w === this.width && h === this.height && this.targets.scene) return;
    this.width = w;
    this.height = h;
    this._disposeTargets();

    const makeRt = (tw, th, withDepth) => {
      const rt = new THREE.WebGLRenderTarget(tw, th, {
        type: this.rtType,
        format: THREE.RGBAFormat,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: !!withDepth,
        stencilBuffer: false,
        generateMipmaps: false,
      });
      if (withDepth && this.hasDepth) {
        rt.depthTexture = new THREE.DepthTexture(tw, th);
        rt.depthTexture.type = THREE.UnsignedIntType;
      }
      return rt;
    };

    try {
      this.targets.scene = makeRt(w, h, true);
      const bw = Math.max(4, w >> 1);
      const bh = Math.max(4, h >> 1);
      const cw = Math.max(2, w >> 2);
      const ch = Math.max(2, h >> 2);
      this.targets.bloomA = makeRt(bw, bh, false);
      this.targets.bloomA2 = makeRt(bw, bh, false);
      this.targets.bloomB = makeRt(cw, ch, false);
      this.targets.bloomB2 = makeRt(cw, ch, false);
    } catch (_) {
      this._disposeTargets();
      this.supported = false;
    }
  }

  _pass(material, target) {
    this.fsMesh.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.fsScene, this.fsCamera);
  }

  render(scene, camera, opts = {}) {
    const dt = opts.dt || 0.016;
    this.time += dt;

    if (!this.isActive() || !this.targets.scene) {
      this.renderer.setRenderTarget(null);
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.06;
      this.renderer.render(scene, camera);
      return;
    }

    const prevTone = this.renderer.toneMapping;
    const prevExp = this.renderer.toneMappingExposure;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.toneMappingExposure = 1.0;

    try {
      const T = this.targets;
      // 1. Render main 3D scene into linear HDR target
      this.renderer.setRenderTarget(T.scene);
      this.renderer.render(scene, camera);

      // 2. Bright extract -> half-res bloom
      const bU = this.brightMat.uniforms;
      bU.tColor.value = T.scene.texture;
      bU.uTexel.value.set(1 / this.width, 1 / this.height);
      this._pass(this.brightMat, T.bloomA);

      // 3. Two-level separable Gaussian blur
      const blU = this.blurMat.uniforms;
      blU.tColor.value = T.bloomA.texture;
      blU.uDir.value.set(1.2 / T.bloomA.width, 0);
      this._pass(this.blurMat, T.bloomA2);
      blU.tColor.value = T.bloomA2.texture;
      blU.uDir.value.set(0, 1.2 / T.bloomA.height);
      this._pass(this.blurMat, T.bloomA);

      blU.tColor.value = T.bloomA.texture;
      blU.uDir.value.set(1.6 / T.bloomB.width, 0);
      this._pass(this.blurMat, T.bloomB2);
      blU.tColor.value = T.bloomB2.texture;
      blU.uDir.value.set(0, 1.6 / T.bloomB.height);
      this._pass(this.blurMat, T.bloomB);

      // 4. Composite: miniature tilt-shift + golden bloom + filmic grade + velocity sheen
      const cU = this.compMat.uniforms;
      cU.tColor.value = T.scene.texture;
      cU.tDepth.value = T.scene.depthTexture || null;
      cU.tBloomA.value = T.bloomA.texture;
      cU.tBloomB.value = T.bloomB.texture;
      cU.uTexel.value.set(1 / this.width, 1 / this.height);
      cU.uHasDepth.value = T.scene.depthTexture ? 1.0 : 0.0;
      cU.uFocusY.value = opts.focusY ?? 0.48;
      cU.uSpeedFocus.value = THREE.MathUtils.clamp(opts.speedFocus || 0, 0, 1);
      cU.uAeroSheen.value = THREE.MathUtils.clamp(opts.aeroSheen || 0, 0, 1);
      cU.uTime.value = this.time;

      this._pass(this.compMat, null);
    } catch (_) {
      this.supported = false;
      this.renderer.setRenderTarget(null);
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.06;
      this.renderer.render(scene, camera);
    } finally {
      this.renderer.toneMapping = prevTone;
      this.renderer.toneMappingExposure = prevExp;
    }
  }

  _disposeTargets() {
    for (const key of Object.keys(this.targets)) {
      const rt = this.targets[key];
      if (!rt) continue;
      if (rt.depthTexture) rt.depthTexture.dispose();
      rt.dispose();
    }
    this.targets = {};
  }

  dispose() {
    this._disposeTargets();
    if (this.fsMesh) this.fsMesh.geometry.dispose();
    if (this.brightMat) this.brightMat.dispose();
    if (this.blurMat) this.blurMat.dispose();
    if (this.compMat) this.compMat.dispose();
  }
}
