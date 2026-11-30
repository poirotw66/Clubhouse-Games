import * as THREE from 'three';

/**
 * Tilt-shift miniature depth-of-field blur shader.
 * Produces crisp focus in horizontal center band and smooth progressive blur at top and bottom.
 */
export const TiltShiftShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    focusY: { value: 0.5 },
    focusRange: { value: 0.38 },
    blurStrength: { value: 0.003 },
    texSize: { value: new THREE.Vector2(1024, 768) },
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
    uniform float focusY;
    uniform float focusRange;
    uniform float blurStrength;
    uniform vec2 texSize;
    varying vec2 vUv;

    void main() {
      float dist = abs(vUv.y - focusY);
      float blurFactor = smoothstep(focusRange * 0.5, focusRange * 1.6, dist);

      if (blurFactor < 0.01) {
        gl_FragColor = texture2D(tDiffuse, vUv);
        return;
      }

      vec4 sum = vec4(0.0);
      float totalWeight = 0.0;
      float stepSize = blurStrength * blurFactor;

      // 9-tap progressive blur kernel
      for (float i = -4.0; i <= 4.0; i += 1.0) {
        float weight = exp(-0.5 * (i * i) / 4.0);
        vec2 offset = vec2(0.0, i * stepSize);
        sum += texture2D(tDiffuse, vUv + offset) * weight;
        totalWeight += weight;
      }

      gl_FragColor = sum / totalWeight;
    }
  `,
};

/**
 * Bright-pass extraction shader for bloom.
 */
export const BloomExtractShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    threshold: { value: 0.72 },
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
      float brightness = dot(color.rgb, vec3(0.2126, 0.7152, 0.0722));
      if (brightness > threshold) {
        gl_FragColor = vec4((color.rgb - vec3(threshold)) / (1.0 - threshold), color.a);
      } else {
        gl_FragColor = vec4(0.0, 0.0, 0.0, color.a);
      }
    }
  `,
};

/**
 * Composite shader: Combines scene, bloom glow, ACES Filmic tone mapping, subtle vignette, and Bayer 4x4 dither.
 */
export const CompositeShader = {
  uniforms: {
    tScene: { value: null as THREE.Texture | null },
    tBloom: { value: null as THREE.Texture | null },
    bloomIntensity: { value: 0.35 },
    vignetteStrength: { value: 0.28 },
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
    uniform sampler2D tBloom;
    uniform float bloomIntensity;
    uniform float vignetteStrength;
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

    void main() {
      vec4 scene = texture2D(tScene, vUv);
      vec4 bloom = texture2D(tBloom, vUv);

      vec3 color = scene.rgb + bloom.rgb * bloomIntensity;

      // ACES Tone Map
      color = acesFilmic(color);

      // Subtle Vignette
      vec2 coord = (vUv - 0.5) * 2.0;
      float vignette = 1.0 - dot(coord, coord) * vignetteStrength;
      color *= clamp(vignette, 0.0, 1.0);

      // sRGB Gamma Encoding (crucial for linear half-float buffer)
      color = pow(max(color, vec3(0.0)), vec3(1.0 / 2.2));

      // Bayer Dither to banish banding
      float dither = (bayer4(gl_FragCoord.xy) - 0.5) / 255.0;
      color += vec3(dither);

      gl_FragColor = vec4(color, 1.0);
    }
  `,
};
