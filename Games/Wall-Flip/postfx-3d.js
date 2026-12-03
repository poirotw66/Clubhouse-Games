/* Zero-dependency Three.js WebGL HDR neon bloom and cinema compositor. */

const FULLSCREEN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const BRIGHT_PASS_FRAG = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform float uThreshold;
  uniform float uKnee;
  varying vec2 vUv;

  void main() {
    vec3 col = texture2D(tDiffuse, vUv).rgb;
    float peak = max(col.r, max(col.g, col.b));
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    float minC = min(col.r, min(col.g, col.b));
    float sat = peak > 0.001 ? (peak - minC) / peak : 0.0;
    // Boost saturated cyber-neon emissives slightly so they bloom even on 8-bit targets.
    float metric = max(peak, luma) + sat * peak * 0.24;
    float soft = clamp((metric - uThreshold + uKnee) / max(2.0 * uKnee, 0.0001), 0.0, 1.0);
    soft = soft * soft;
    float contrib = max(metric - uThreshold, 0.0) + soft * uKnee;
    float scale = metric > 0.0001 ? contrib / metric : 0.0;
    gl_FragColor = vec4(col * clamp(scale, 0.0, 2.5), 1.0);
  }
`;

const BLUR_FRAG = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec2 uDirection;
  uniform vec2 uTexelSize;
  varying vec2 vUv;

  void main() {
    vec2 stepUv = uDirection * uTexelSize;
    vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.22702703;
    sum += texture2D(tDiffuse, vUv + stepUv * 1.38461538).rgb * 0.31621622;
    sum += texture2D(tDiffuse, vUv - stepUv * 1.38461538).rgb * 0.31621622;
    sum += texture2D(tDiffuse, vUv + stepUv * 3.23076923).rgb * 0.07027027;
    sum += texture2D(tDiffuse, vUv - stepUv * 3.23076923).rgb * 0.07027027;
    gl_FragColor = vec4(sum, 1.0);
  }
`;

const COMPOSITE_FRAG = /* glsl */ `
  uniform sampler2D tScene;
  uniform sampler2D tBloomTight;
  uniform sampler2D tBloomWide;
  uniform float uBloomStrength;
  uniform float uWideMix;
  uniform float uExposure;
  uniform float uVignette;
  uniform float uGrain;
  uniform float uChroma;
  uniform float uTime;
  varying vec2 vUv;

  vec3 acesFilm(vec3 x) {
    const float a = 2.51;
    const float b = 0.03;
    const float c = 2.43;
    const float d = 0.59;
    const float e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
  }

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  void main() {
    vec2 centered = vUv - 0.5;
    float distSq = dot(centered, centered);
    vec2 caOffset = centered * distSq * uChroma;

    vec3 sceneCol;
    if (uChroma > 0.0001) {
      sceneCol.r = texture2D(tScene, clamp(vUv + caOffset, 0.001, 0.999)).r;
      sceneCol.g = texture2D(tScene, vUv).g;
      sceneCol.b = texture2D(tScene, clamp(vUv - caOffset, 0.001, 0.999)).b;
    } else {
      sceneCol = texture2D(tScene, vUv).rgb;
    }

    vec3 bloomTight = texture2D(tBloomTight, vUv).rgb;
    vec3 bloom = bloomTight * 0.72;
    if (uWideMix > 0.01) {
      bloom += texture2D(tBloomWide, vUv).rgb * uWideMix;
    }
    vec3 hdr = sceneCol + bloom * uBloomStrength;

    // Subtle cyber-noir split tone: cool indigo shadows, crisp bright highlights.
    vec3 mapped = acesFilm(hdr * uExposure);
    mapped = mix(mapped, mapped * vec3(0.96, 1.0, 1.06), (1.0 - smoothstep(0.0, 0.45, dot(mapped, vec3(0.333)))) * 0.25);

    // Cinema vignette preserving center action readability.
    float vig = 1.0 - smoothstep(0.24, 0.92, distSq * 1.45) * uVignette;
    mapped *= vig;

    // Convert linear to sRGB for display output.
    vec3 srgb = pow(max(mapped, vec3(0.0)), vec3(1.0 / 2.2));

    // Subtle animated micro film grain.
    if (uGrain > 0.0001) {
      float n = hash12(gl_FragCoord.xy + vec2(fract(uTime * 17.13) * 251.0, fract(uTime * 11.71) * 197.0)) - 0.5;
      srgb = clamp(srgb + n * uGrain, 0.0, 1.0);
    }

    gl_FragColor = vec4(srgb, 1.0);
  }
`;

function detectSoftwareRenderer(gl) {
  try {
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || '');
    return /SwiftShader|llvmpipe|Software|Basic Render/i.test(name);
  } catch {
    return false;
  }
}

export function createPostFX(THREE, renderer) {
  const gl = renderer.getContext();
  const isSoftware = detectSoftwareRenderer(gl);
  const supportsHalfFloat = !!(
    renderer.capabilities.isWebGL2
    && (gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))
  );
  const rtType = supportsHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;

  const makeTarget = (w, h, withDepth = false) => new THREE.WebGLRenderTarget(
    Math.max(2, Math.floor(w)),
    Math.max(2, Math.floor(h)),
    {
      type: rtType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: withDepth,
      stencilBuffer: false,
    },
  );

  let width = 1280;
  let height = 800;
  let dpr = 1;
  let enabled = true;
  let qualityMode = 'high';

  const sceneRT = makeTarget(width, height, true);
  const brightRT = makeTarget(width / 4, height / 4, false);
  const blurTightH = makeTarget(width / 4, height / 4, false);
  const blurTightV = makeTarget(width / 4, height / 4, false);
  const blurWideH = makeTarget(width / 8, height / 8, false);
  const blurWideV = makeTarget(width / 8, height / 8, false);

  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadScene = new THREE.Scene();

  const brightMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: BRIGHT_PASS_FRAG,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      tDiffuse: { value: null },
      uThreshold: { value: supportsHalfFloat ? 0.84 : 0.70 },
      uKnee: { value: 0.30 },
    },
  });

  const blurMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: BLUR_FRAG,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      tDiffuse: { value: null },
      uDirection: { value: new THREE.Vector2(1, 0) },
      uTexelSize: { value: new THREE.Vector2(1 / 320, 1 / 200) },
    },
  });

  const compositeMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: COMPOSITE_FRAG,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      tScene: { value: sceneRT.texture },
      tBloomTight: { value: blurTightV.texture },
      tBloomWide: { value: blurWideV.texture },
      uBloomStrength: { value: 0.92 },
      uWideMix: { value: isSoftware ? 0.0 : 0.48 },
      uExposure: { value: 1.18 },
      uVignette: { value: 0.32 },
      uGrain: { value: 0.013 },
      uChroma: { value: 0.0 },
      uTime: { value: 0.0 },
    },
  });

  const quadMesh = new THREE.Mesh(quadGeo, brightMat);
  quadMesh.frustumCulled = false;
  quadScene.add(quadMesh);

  function setSize(w, h, pixelRatio = 1) {
    width = Math.max(2, Math.floor(w));
    height = Math.max(2, Math.floor(h));
    // Cap software WebGL render target scale to keep CPU rasterization snappy while preserving full bloom.
    dpr = isSoftware ? 0.85 : Math.min(1.5, Math.max(1, pixelRatio));
    const rw = Math.max(2, Math.floor(width * dpr));
    const rh = Math.max(2, Math.floor(height * dpr));
    sceneRT.setSize(rw, rh);
    const qw = Math.max(2, Math.floor(rw * 0.25));
    const qh = Math.max(2, Math.floor(rh * 0.25));
    brightRT.setSize(qw, qh);
    blurTightH.setSize(qw, qh);
    blurTightV.setSize(qw, qh);
    const ew = Math.max(2, Math.floor(rw * 0.125));
    const eh = Math.max(2, Math.floor(rh * 0.125));
    blurWideH.setSize(ew, eh);
    blurWideV.setSize(ew, eh);
  }

  function setEnabled(flag) {
    enabled = !!flag;
  }

  function setQuality(level) {
    qualityMode = level || 'high';
    compositeMat.uniforms.uBloomStrength.value = qualityMode === 'medium' ? 0.78 : 0.92;
  }

  function runPass(material, target) {
    quadMesh.material = material;
    renderer.setRenderTarget(target);
    renderer.render(quadScene, quadCam);
  }

  function render(scene, camera, opts = {}) {
    if (!enabled || qualityMode === 'low') {
      renderer.setRenderTarget(null);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.render(scene, camera);
      return;
    }

    const prevToneMapping = renderer.toneMapping;
    const prevAutoClear = renderer.autoClear;
    try {
      renderer.autoClear = true;
      renderer.toneMapping = THREE.NoToneMapping;

      // 1. Render full scene into linear target.
      renderer.setRenderTarget(sceneRT);
      renderer.render(scene, camera);

      // 2. Extract HDR/neon bright pixels at quarter resolution.
      brightMat.uniforms.tDiffuse.value = sceneRT.texture;
      runPass(brightMat, brightRT);

      // 3. Separable Gaussian blur pass (crisp neon halo).
      const stepScale = isSoftware ? 1.45 : 1.15;
      blurMat.uniforms.uTexelSize.value.set(stepScale / brightRT.width, stepScale / brightRT.height);
      blurMat.uniforms.uDirection.value.set(1, 0);
      blurMat.uniforms.tDiffuse.value = brightRT.texture;
      runPass(blurMat, blurTightH);

      blurMat.uniforms.uDirection.value.set(0, 1);
      blurMat.uniforms.tDiffuse.value = blurTightH.texture;
      runPass(blurMat, blurTightV);

      // 4. Optional wide eighth-res atmospheric bloom pass on hardware GPUs.
      const useWide = !isSoftware && qualityMode === 'high';
      if (useWide) {
        blurMat.uniforms.uTexelSize.value.set(1.4 / blurWideH.width, 1.4 / blurWideH.height);
        blurMat.uniforms.uDirection.value.set(1, 0);
        blurMat.uniforms.tDiffuse.value = blurTightV.texture;
        runPass(blurMat, blurWideH);

        blurMat.uniforms.uDirection.value.set(0, 1);
        blurMat.uniforms.tDiffuse.value = blurWideH.texture;
        runPass(blurMat, blurWideV);
      }

      // 5. Final cinema composite to screen.
      const chroma = opts.chroma ?? 0;
      const bloomBoost = opts.bloomBoost ?? 0;
      compositeMat.uniforms.uChroma.value = chroma;
      compositeMat.uniforms.uWideMix.value = useWide ? 0.5 : 0.0;
      compositeMat.uniforms.uBloomStrength.value = (qualityMode === 'medium' ? 0.78 : (useWide ? 0.92 : 1.18)) + bloomBoost;
      compositeMat.uniforms.uTime.value = opts.time ?? 0;
      compositeMat.uniforms.uGrain.value = opts.reducedMotion ? 0.0 : 0.013;
      runPass(compositeMat, null);
    } finally {
      renderer.toneMapping = prevToneMapping;
      renderer.autoClear = prevAutoClear;
      renderer.setRenderTarget(null);
    }
  }

  function dispose() {
    sceneRT.dispose();
    brightRT.dispose();
    blurTightH.dispose();
    blurTightV.dispose();
    blurWideH.dispose();
    blurWideV.dispose();
    quadGeo.dispose();
    brightMat.dispose();
    blurMat.dispose();
    compositeMat.dispose();
  }

  return Object.freeze({
    render,
    setSize,
    setEnabled,
    setQuality,
    dispose,
    get isSoftware() { return isSoftware; },
    get supportsHalfFloat() { return supportsHalfFloat; },
  });
}
