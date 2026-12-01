import * as THREE from 'three';

/**
 * Bright-pass extraction shader for bloom.
 */
export const BloomExtractShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    threshold: { value: 0.77 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float threshold;
    varying vec2 vUv;

    void main() {
      vec4 color = texture2D(tDiffuse, vUv);
      float brightness = max(color.r, max(color.g, color.b));
      float usefulLight = smoothstep(threshold, threshold + 0.43, brightness);
      gl_FragColor = vec4(max(vec3(0.0), color.rgb) * usefulLight, 1.0);
    }
  `,
};

export const BloomBlurShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    stride: { value: new THREE.Vector2() },
  },
  vertexShader: BloomExtractShader.vertexShader,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 stride;
    varying vec2 vUv;

    void main() {
      vec3 glow = texture2D(tDiffuse, vUv).rgb * 0.227027;
      glow += (texture2D(tDiffuse, vUv - stride * 1.384615).rgb
        + texture2D(tDiffuse, vUv + stride * 1.384615).rgb) * 0.316216;
      glow += (texture2D(tDiffuse, vUv - stride * 3.230769).rgb
        + texture2D(tDiffuse, vUv + stride * 3.230769).rgb) * 0.070270;
      gl_FragColor = vec4(glow, 1.0);
    }
  `,
};

/**
 * Lightweight Depth-based Screen-Space Ambient Occlusion (SSAO) shader.
 * Uses 8-tap Poisson disk kernel to detect local depth discontinuities and creases.
 */
export const DepthSSAOShader = {
  uniforms: {
    tDepth: { value: null as THREE.Texture | null },
    cameraNear: { value: 0.1 },
    cameraFar: { value: 150.0 },
    resolution: { value: new THREE.Vector2(1024, 768) },
    aoRadius: { value: 0.007 },
    aoIntensity: { value: 1.4 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDepth;
    uniform float cameraNear;
    uniform float cameraFar;
    uniform vec2 resolution;
    uniform float aoRadius;
    uniform float aoIntensity;
    varying vec2 vUv;

    float readLinearDepth(vec2 coord) {
      float z_b = texture2D(tDepth, coord).r;
      // For orthographic camera, depth is linear between near and far
      return z_b;
    }

    // 8-tap Poisson disk samples
    const vec2 kernel[8] = vec2[](
      vec2( 0.28,  0.55),
      vec2(-0.52,  0.31),
      vec2( 0.44, -0.42),
      vec2(-0.35, -0.61),
      vec2( 0.78,  0.15),
      vec2(-0.73, -0.22),
      vec2( 0.12, -0.85),
      vec2(-0.16,  0.88)
    );

    void main() {
      float centerDepth = readLinearDepth(vUv);
      if (centerDepth >= 0.999) {
        gl_FragColor = vec4(1.0);
        return;
      }

      float occlusion = 0.0;
      vec2 aspectCorrection = vec2(resolution.y / resolution.x, 1.0);

      for (int i = 0; i < 8; i++) {
        vec2 sampleUv = vUv + kernel[i] * aoRadius * aspectCorrection;
        float sampleDepth = readLinearDepth(sampleUv);
        float diff = centerDepth - sampleDepth;

        // Crevice detection: sample is in front of center pixel within range
        if (diff > 0.0005 && diff < 0.035) {
          float factor = 1.0 - smoothstep(0.0005, 0.035, diff);
          occlusion += factor;
        }
      }

      float ao = clamp(1.0 - (occlusion / 8.0) * aoIntensity, 0.25, 1.0);
      gl_FragColor = vec4(vec3(ao), 1.0);
    }
  `,
};

/**
 * Animated River Shader for procedural water / frozen stream / bog / lava ribbon along diorama edge.
 */
export const RiverShader = {
  uniforms: {
    time: { value: 0 },
    baseColor: { value: new THREE.Color(0xff4500) },
    glowColor: { value: new THREE.Color(0xffaa22) },
    biomeType: { value: 0 }, // 0: lava, 1: ice, 2: bog, 3: magma, 4: sand
  },
  vertexShader: `
    uniform float time;
    uniform float biomeType;
    varying vec2 vUv;
    varying vec3 vNormal;

    void main() {
      vUv = uv;
      vNormal = normal;
      vec3 pos = position;

      // Gentle undulating surface waves
      float wave = sin(pos.x * 3.5 + time * 2.2) * cos(pos.y * 3.0 + time * 1.8);
      pos.z += wave * 0.06;

      gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
    }
  `,
  fragmentShader: `
    uniform float time;
    uniform vec3 baseColor;
    uniform vec3 glowColor;
    uniform float biomeType;
    varying vec2 vUv;
    varying vec3 vNormal;

    // Procedural pseudo-noise
    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = hash(i);
      float b = hash(i + vec2(1.0, 0.0));
      float c = hash(i + vec2(0.0, 1.0));
      float d = hash(i + vec2(1.0, 1.0));
      return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    }

    void main() {
      vec2 flowUv = vUv;
      flowUv.x += time * 0.25;

      float n1 = noise(flowUv * 6.0);
      float n2 = noise(flowUv * 14.0 - time * 0.4);
      float pattern = n1 * 0.65 + n2 * 0.35;

      // Edge foam / shoreline glow
      float edgeGlow = smoothstep(0.0, 0.15, vUv.y) * smoothstep(1.0, 0.85, vUv.y);
      edgeGlow = 1.0 - edgeGlow;

      vec3 finalColor = mix(baseColor, glowColor, pattern * 0.7 + edgeGlow * 0.5);

      if (biomeType > 0.5 && biomeType < 1.5) {
        // Frostfall: crystalline icy shimmer sparkles
        float sparkle = pow(pattern, 4.0) * 1.5;
        finalColor += vec3(sparkle * 0.6);
      } else if (biomeType > 2.5 && biomeType < 3.5) {
        // Emberscar: molten heat cracks
        float crack = step(0.68, pattern);
        finalColor = mix(finalColor, vec3(1.0, 0.9, 0.4), crack * 0.8);
      }

      gl_FragColor = vec4(finalColor, 0.92);
    }
  `,
};

/**
 * Composite shader: Combines scene, SSAO crevice shading, bloom glow, ACES Filmic tone mapping, subtle vignette, and Bayer 4x4 dither.
 */
export const CompositeShader = {
  uniforms: {
    tScene: { value: null as THREE.Texture | null },
    tDepth: { value: null as THREE.Texture | null },
    tBloom: { value: null as THREE.Texture | null },
    tSSAO: { value: null as THREE.Texture | null },
    bloomIntensity: { value: 0.68 },
    vignetteStrength: { value: 0.14 },
    useSSAO: { value: 1.0 },
    resolution: { value: new THREE.Vector2(1024, 768) },
    atmosphere: { value: new THREE.Color(0x292339) },
    focusDepth: { value: 0.2 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tScene;
    uniform sampler2D tDepth;
    uniform sampler2D tBloom;
    uniform sampler2D tSSAO;
    uniform float bloomIntensity;
    uniform float vignetteStrength;
    uniform float useSSAO;
    uniform vec2 resolution;
    uniform vec3 atmosphere;
    uniform float focusDepth;
    varying vec2 vUv;

    // ACES Filmic tone mapping curve
    vec3 acesFilmic(vec3 x) {
      float a = 2.51;
      float b = 0.03;
      float c = 2.43;
      float d = 0.59;
      float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    // Bayer 4x4 ordered dither matrix
    float bayer4(vec2 pos) {
      int x = int(mod(pos.x, 4.0));
      int y = int(mod(pos.y, 4.0));
      int index = x + y * 4;

      if (index == 0) return 0.0 / 16.0;
      if (index == 1) return 8.0 / 16.0;
      if (index == 2) return 2.0 / 16.0;
      if (index == 3) return 10.0 / 16.0;
      if (index == 4) return 12.0 / 16.0;
      if (index == 5) return 4.0 / 16.0;
      if (index == 6) return 14.0 / 16.0;
      if (index == 7) return 6.0 / 16.0;
      if (index == 8) return 3.0 / 16.0;
      if (index == 9) return 11.0 / 16.0;
      if (index == 10) return 1.0 / 16.0;
      if (index == 11) return 9.0 / 16.0;
      if (index == 12) return 15.0 / 16.0;
      if (index == 13) return 7.0 / 16.0;
      if (index == 14) return 13.0 / 16.0;
      return 5.0 / 16.0;
    }

    float hash(vec2 point) {
      return fract(sin(dot(point, vec2(127.1, 311.7))) * 43758.5453);
    }

    float fogNoise(vec2 point) {
      vec2 whole = floor(point);
      vec2 fraction = fract(point);
      fraction = fraction * fraction * (3.0 - 2.0 * fraction);
      return mix(mix(hash(whole), hash(whole + vec2(1.0, 0.0)), fraction.x),
        mix(hash(whole + vec2(0.0, 1.0)), hash(whole + 1.0), fraction.x), fraction.y);
    }

    vec3 sky(vec2 uv) {
      vec2 center = uv - vec2(0.49, 0.57);
      center.x *= resolution.x / resolution.y;
      float fog = fogNoise(uv * vec2(4.0, 11.0)) * 0.62 + fogNoise(uv * vec2(9.0, 19.0)) * 0.38;
      float glow = exp(-dot(center, center) * 3.6) * (0.33 + fog * 0.81);
      return vec3(0.004, 0.005, 0.01) + atmosphere * glow;
    }

    void main() {
      float depth = texture2D(tDepth, vUv).r;
      vec2 texel = 1.0 / resolution;
      vec3 scene = texture2D(tScene, vUv).rgb;
      float blur = smoothstep(0.024, 0.060, abs(depth - focusDepth));
      vec2 blurStep = texel * (0.6 + blur * 2.3);
      if (depth < 0.999 && blur > 0.05) {
        vec3 blurred = texture2D(tScene, vUv + vec2(blurStep.x, 0.0)).rgb
          + texture2D(tScene, vUv - vec2(blurStep.x, 0.0)).rgb
          + texture2D(tScene, vUv + vec2(0.0, blurStep.y)).rgb
          + texture2D(tScene, vUv - vec2(0.0, blurStep.y)).rgb;
        scene = mix(scene, blurred * 0.25, blur * 0.46);
      }
      float ssao = texture2D(tSSAO, vUv).r;
      float aoFactor = mix(1.0, ssao, useSSAO * 0.56);
      vec3 color = max(vec3(0.0), depth < 0.999 ? scene * aoFactor : max(scene, sky(vUv)));

      color += texture2D(tBloom, vUv).rgb * bloomIntensity;

      // ACES Tone Map
      color = acesFilmic(color);

      // Subtle Vignette
      vec2 coord = (vUv - 0.5) * 2.0;
      float vignette = 1.0 - dot(coord, coord) * vignetteStrength;
      color *= clamp(vignette, 0.0, 1.0);

      // sRGB Gamma Encoding (crucial for linear half-float buffer)
      color = pow(max(color, vec3(0.0)), vec3(1.0 / 2.2));

      // Bayer Dither to banish banding
      float dither = (bayer4(gl_FragCoord.xy) - 0.5) / 155.0;
      color += vec3(dither);

      gl_FragColor = vec4(color, 1.0);
    }
  `,
};
