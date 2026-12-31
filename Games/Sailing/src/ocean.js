// Ocean surface: a radially-warped grid that follows the boat, displaced by the
// shared Gerstner sum. Dense near the camera, coarse out to the horizon.
// Enhanced with pelagic subsurface scattering, dual-tier solar glint path,
// aerated turquoise V-wake foam, and full-sail crest shimmer.

import { ISLANDS } from './archipelago.js';
import { createProgram, createMesh, loadTexture } from './gl.js';
import { WAVE_GLSL, SKY_GLSL, TONEMAP_GLSL, packWaves } from './shaderChunks.js';

const RADIUS = 900;
// Keep the physical wave equation intact; only coarsen the distant surface mesh.
const GRID = globalThis.matchMedia?.('(pointer: coarse)').matches ? 144 : 208;
export const WAKE_POINTS = 32;

const VERT = /* glsl */ `#version 300 es
in vec2 aLocal;

uniform mat4 uViewProj;
uniform vec2 uCenter;

${WAVE_GLSL}

out vec3 vWorld;
out vec3 vNormal;
out float vCrest;

void main() {
  vec2 p = aLocal + uCenter;
  vec3 normal;
  float crest;
  vec3 pos = gerstner(p, normal, crest);
  vWorld = pos;
  vNormal = normal;
  vCrest = crest;
  gl_Position = uViewProj * vec4(pos, 1.0);
}
`;

const FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec3 vWorld;
in vec3 vNormal;
in float vCrest;
out vec4 fragColor;

uniform vec3 uCameraPos;
uniform sampler2D uRipples;
uniform vec3 uWake[${WAKE_POINTS}];
uniform vec3 uDeepColor;
uniform vec3 uShores[${ISLANDS.length}];
uniform vec3 uShallowColor;
uniform float uWindStrength;
uniform float uBoost;
uniform float uTime;

${SKY_GLSL}
${TONEMAP_GLSL}

// Tangent-space perturbation from the ripple height map.
vec3 rippleNormal(vec2 p, float scale, vec2 drift, float strength) {
  vec2 uv = p / scale + drift;
  float e = 1.5 / 1024.0;
  float hx = texture(uRipples, uv + vec2(e, 0.0)).r - texture(uRipples, uv - vec2(e, 0.0)).r;
  float hz = texture(uRipples, uv + vec2(0.0, e)).r - texture(uRipples, uv - vec2(0.0, e)).r;
  return vec3(-hx * strength, 0.0, -hz * strength);
}

void main() {
  vec3 viewVec = uCameraPos - vWorld;
  float dist = length(viewVec);
  vec3 V = viewVec / dist;

  // Fine detail fades out with distance to stop the normals aliasing.
  float detailFade = exp(-dist * 0.010);
  vec3 N = normalize(vNormal);
  vec3 micro = vec3(0.0);
  if (detailFade > 0.004) {
    vec3 d1 = rippleNormal(vWorld.xz, 9.5, vec2(uTime * 0.012, uTime * 0.015), 2.8);
    vec3 d2 = rippleNormal(vWorld.xz, 3.0, vec2(uTime * -0.023, uTime * 0.019), 1.75);
    vec3 d3 = rippleNormal(vWorld.xz, 1.35, vec2(uTime * 0.031, uTime * -0.027), 0.75);
    micro = (d1 + d2 + d3) * detailFade * (0.52 + 0.55 * uWindStrength);
    N = normalize(N + micro);
  }

  vec3 sun = normalize(uSunDir);
  vec3 R = reflect(-V, N);
  R.y = abs(R.y); // never sample straight into the sea
  vec3 reflection = skyColor(R);

  // Fresnel (Schlick) drives the reflection/transmission blend.
  float ndotv = clamp(dot(N, V), 0.0, 1.0);
  float fres = 0.03 + 0.97 * pow(1.0 - ndotv, 4.6);

  // Pelagic subsurface scattering: troughs run deep abyssal indigo while sunlit
  // wave crests glow vivid emerald-turquoise when backlit by solar transmission.
  float lift = clamp(vCrest * 0.95, 0.0, 1.0);
  float sunBack = pow(max(dot(V, -sun), 0.0), 2.6);
  float sunWrap = max(dot(N, sun) * 0.5 + 0.5, 0.0);
  vec3 body = mix(uDeepColor * 0.85, uShallowColor * 1.15, smoothstep(0.0, 0.9, lift));
  body += uShallowColor * (0.35 + sunBack * 0.95) * lift * sunWrap;
  // Subtle caustic turquoise shimmer on near-camera sunlit facets
  float caustic = texture(uRipples, vWorld.xz / 4.2 + vec2(uTime * 0.028, -uTime * 0.018)).r;
  body += vec3(0.05, 0.24, 0.28) * caustic * detailFade * (0.35 + 0.45 * lift);

  vec3 color = mix(body, reflection, uVoyage ? 0.66 * fres : fres * 0.92);
  if (uVoyage) {
    float coast = 500.0;
    for (int i = 0; i < ${ISLANDS.length}; i++) {
      coast = min(coast, distance(vWorld.xz, uShores[i].xy) - uShores[i].z);
    }
    color = mix(color, vec3(0.02, 0.52, 0.48), 1.0 - smoothstep(0.0, 11.0, coast));
    color += vec3(0.45, 0.68, 0.64) * (1.0 - smoothstep(0.1, 0.68, abs(coast + 0.9 + vWorld.y)));
  }

  // Dual-tier sun path shimmer: razor-bright diamond sparkles + warm golden sea sheen
  vec3 H = normalize(sun + V);
  float ndoth = max(dot(N, H), 0.0);
  float diamondGlint = pow(ndoth, 340.0) * (3.1 + uBoost * 0.9);
  float broadSheen = pow(ndoth, 34.0) * 0.36;
  color += vec3(1.0, 0.97, 0.88) * diamondGlint;
  color += vec3(1.0, 0.86, 0.62) * broadSheen * (0.65 + 0.35 * fres);

  // Foam on the steepest wind-whipped crests.
  float crestTex = texture(uRipples, vWorld.xz / 3.4 - vec2(uTime * 0.018)).r;
  float foam = smoothstep(0.48, 0.92, vCrest + crestTex * 0.14) * (0.32 + 0.68 * uWindStrength);

  // Aerated Turquoise + White V-Wake along the boat's track.
  float wakeGlow = 0.0;
  float nearBoat = distance(vWorld.xz, uWake[0].xy);
  if (nearBoat < 120.0) {
    float wake = 0.0;
    for (int i = 0; i < ${WAKE_POINTS}; i++) {
      vec3 w = uWake[i];
      if (w.z <= 0.001) continue;
      float d = distance(vWorld.xz, w.xy);
      float radius = 1.15 + float(i) * 0.28;
      float blob = w.z * exp(-(d * d) / (radius * radius));
      wake = max(wake, blob);
      // Wider turquoise aerated trail halo around the white foam spine
      float wideR = radius * 1.75;
      wakeGlow = max(wakeGlow, w.z * exp(-(d * d) / (wideR * wideR)));
    }
    float texFoam = texture(uRipples, vWorld.xz / 2.3 + vec2(uTime * 0.025)).r;
    float froth = uVoyage ? (0.34 + 0.88 * texFoam) : (0.70 + 0.72 * texFoam);
    float boostLift = 1.0 + uBoost * 0.28;
    foam = max(foam, smoothstep(0.11, 0.70, wake * froth * boostLift));
  }

  // Luminous aerated turquoise water flanking the wake
  color = mix(color, vec3(0.14, 0.68, 0.76), clamp(wakeGlow * (0.48 + uBoost * 0.22), 0.0, 0.68));
  color = mix(color, vec3(0.96, 0.99, 1.0), clamp(foam, 0.0, 1.0));

  // Blend into the horizon haze so sea and sky meet seamlessly.
  float fog = 1.0 - exp(-dist * 0.0031);
  fog = max(fog, smoothstep(${(RADIUS * 0.72).toFixed(1)}, ${RADIUS.toFixed(1)}, dist));
  color = mix(color, uHorizonColor, fog);

  fragColor = vec4(tonemap(color), 1.0);
}
`;

/**
 * Grid in [-1,1]^2 warped radially so cells are ~0.5m near the boat and
 * hundreds of metres at the horizon, without changing vertex count.
 */
function buildGrid() {
  const verts = new Float32Array((GRID + 1) * (GRID + 1) * 2);
  const warp = (t) => {
    const s = Math.sign(t);
    const a = Math.abs(t);
    return s * (0.06 * a + 0.94 * a * a * a) * RADIUS;
  };

  let p = 0;
  for (let j = 0; j <= GRID; j++) {
    const v = (j / GRID) * 2 - 1;
    for (let i = 0; i <= GRID; i++) {
      const u = (i / GRID) * 2 - 1;
      verts[p++] = warp(u);
      verts[p++] = warp(v);
    }
  }

  const quads = GRID * GRID;
  const indices = new Uint32Array(quads * 6);
  let q = 0;
  for (let j = 0; j < GRID; j++) {
    for (let i = 0; i < GRID; i++) {
      const a = j * (GRID + 1) + i;
      const b = a + 1;
      const c = a + GRID + 1;
      const d = c + 1;
      indices[q++] = a; indices[q++] = c; indices[q++] = b;
      indices[q++] = b; indices[q++] = c; indices[q++] = d;
    }
  }
  return { verts, indices };
}

export function createOcean(gl) {
  const program = createProgram(gl, VERT, FRAG, 'ocean');
  const { verts, indices } = buildGrid();
  const mesh = createMesh(gl, program, verts, indices, [{ name: 'aLocal', size: 2 }]);
  const ripples = loadTexture(gl, './textures/ripples.png', { fallback: [128, 128, 128] });
  const { waveA, waveB } = packWaves();
  const skyTexture = { value: null };
  const shores = new Float32Array(ISLANDS.flatMap((i) => [i.x, i.z, i.radius]));
  const wake = new Float32Array(WAKE_POINTS * 3);

  return {
    /** The sky texture is shared so reflections match the backdrop exactly. */
    useSkyTexture(tex) {
      skyTexture.value = tex;
    },

    /** trail: newest-first list of { x, z, strength }. */
    setWake(trail) {
      wake.fill(0);
      for (let i = 0; i < Math.min(trail.length, WAKE_POINTS); i++) {
        wake[i * 3] = trail[i].x;
        wake[i * 3 + 1] = trail[i].z;
        wake[i * 3 + 2] = trail[i].strength;
      }
    },

    draw(camera, env, center) {
      program.use();
      program.set('uViewProj', camera.viewProj);
      program.set('uCameraPos', camera.position);
      program.set('uCenter', center);
      program.set('uTime', env.time);
      program.set('uWaveAmp', env.waveAmp);
      program.set('uWaveA', waveA);
      program.set('uWaveB', waveB);
      program.set('uSunDir', env.sunDir);
      program.set('uHorizonColor', env.horizonColor);
      program.set('uVoyage', !!env.voyage);
      if (env.voyage) program.set('uShores', shores);
      program.set('uDeepColor', env.deepColor);
      program.set('uShallowColor', env.shallowColor);
      program.set('uWindStrength', env.windStrength);
      program.set('uBoost', env.boost || 0);
      program.set('uWake', wake);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, ripples);
      program.setInt('uRipples', 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, skyTexture.value);
      program.setInt('uSkyTex', 1);

      mesh.draw();
    },
  };
}
