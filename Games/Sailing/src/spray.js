// 3D WebGL2 Bow Spray & Full-Sail Acceleration Water Plume System.
// Emits arcing sunlit sea-spray droplets from the bow wave & leeward chine,
// bursting dramatically during full-sail surges, gusts, and perfect gate boosts.

import { createProgram } from './gl.js';
import { clamp } from './math.js';

const MAX_PARTICLES = 220;
const STRIDE = 6; // x, y, z, size, alpha, sparkle

const VERT = /* glsl */ `#version 300 es
in vec3 aPos;
in float aSize;
in float aAlpha;
in float aSparkle;

uniform mat4 uViewProj;
uniform float uViewportH;

out float vAlpha;
out float vSparkle;

void main() {
  vec4 clip = uViewProj * vec4(aPos, 1.0);
  gl_Position = clip;
  float dist = max(clip.w, 1.0);
  gl_PointSize = clamp((aSize * uViewportH) / dist, 2.0, 44.0);
  vAlpha = aAlpha;
  vSparkle = aSparkle;
}
`;

const FRAG = /* glsl */ `#version 300 es
precision highp float;

in float vAlpha;
in float vSparkle;
out vec4 fragColor;

void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(p, p);
  if (r2 > 1.0) discard;

  // Soft sunlit sea-mist droplet profile with luminous core
  float edge = pow(1.0 - r2, 1.65);
  float core = exp(-r2 * 4.5);

  vec3 mist = mix(vec3(0.72, 0.94, 0.99), vec3(1.0, 0.99, 0.96), core);
  vec3 goldGlint = vec3(1.0, 0.96, 0.84) * vSparkle * core * 0.65;
  vec3 col = mist + goldGlint;

  float a = vAlpha * edge;
  if (a < 0.01) discard;
  fragColor = vec4(col, a);
}
`;

export function createSpraySystem(gl) {
  const program = createProgram(gl, VERT, FRAG, 'spray');
  const reducedMotion = Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  const vao = gl.createVertexArray();
  const vbo = gl.createBuffer();
  const gpuData = new Float32Array(MAX_PARTICLES * STRIDE);

  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, gpuData.byteLength, gl.DYNAMIC_DRAW);

  const bytes = STRIDE * 4;
  const bindAttr = (name, size, offset) => {
    const loc = gl.getAttribLocation(program.program, name);
    if (loc < 0) return;
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, bytes, offset * 4);
  };
  bindAttr('aPos', 3, 0);
  bindAttr('aSize', 1, 3);
  bindAttr('aAlpha', 1, 4);
  bindAttr('aSparkle', 1, 5);
  gl.bindVertexArray(null);

  /** @type {Array<{x:number,y:number,z:number,vx:number,vy:number,vz:number,age:number,life:number,size:number,sparkle:number}>} */
  const pool = [];
  let emitAcc = 0;

  function spawn(x, y, z, vx, vy, vz, size, life, sparkle) {
    if (pool.length >= MAX_PARTICLES) return;
    pool.push({ x, y, z, vx, vy, vz, age: 0, life, size, sparkle });
  }

  function emitFromBoat(boat, intensity, isFullSail) {
    const fx = Math.sin(boat.heading);
    const fz = Math.cos(boat.heading);
    const rx = fz;
    const rz = -fx;
    const spd = boat.speed || Math.abs(boat.surge) || 0;

    // Emit symmetrical bow-wave spray plumes from forward chines
    const sides = isFullSail ? [-1, 1] : [Math.random() < 0.5 ? -1 : 1];
    for (const s of sides) {
      const fwd = 2.6 + Math.random() * 1.4;
      const lat = s * (0.65 + Math.random() * 0.45);
      const px = boat.x + fx * fwd + rx * lat;
      const pz = boat.z + fz * fwd + rz * lat;
      const py = (boat.waterY || 0) + 0.25 + Math.random() * 0.25;

      const outSpeed = (1.8 + spd * 0.24 + (isFullSail ? 1.8 : 0)) * (0.75 + Math.random() * 0.5);
      const upSpeed = (2.2 + spd * 0.22 + (isFullSail ? 1.6 : 0)) * (0.7 + Math.random() * 0.6);
      const backSpeed = spd * (0.28 + Math.random() * 0.25);

      spawn(
        px,
        py,
        pz,
        rx * s * outSpeed + fx * backSpeed + (Math.random() - 0.5) * 0.9,
        upSpeed,
        rz * s * outSpeed + fz * backSpeed + (Math.random() - 0.5) * 0.9,
        (isFullSail ? 0.82 : 0.58) + Math.random() * 0.55 * intensity,
        (isFullSail ? 0.72 : 0.52) + Math.random() * 0.35,
        isFullSail ? 0.65 + Math.random() * 0.35 : 0.2 + Math.random() * 0.25
      );
    }

    // Extra stern rooster-tail mist when surging at full sail
    if (isFullSail && Math.random() < 0.65) {
      const sx = boat.x - fx * 3.4 + (Math.random() - 0.5) * 1.1;
      const sz = boat.z - fz * 3.4 + (Math.random() - 0.5) * 1.1;
      spawn(
        sx,
        (boat.waterY || 0) + 0.2,
        sz,
        -fx * 1.2 + (Math.random() - 0.5) * 1.4,
        1.4 + Math.random() * 1.6,
        -fz * 1.2 + (Math.random() - 0.5) * 1.4,
        0.95 + Math.random() * 0.5,
        0.65 + Math.random() * 0.35,
        0.75
      );
    }
  }

  return {
    reset() {
      pool.length = 0;
      emitAcc = 0;
    },

    /** Celebratory spray burst when nailing a perfect gate or wind-gust surge. */
    burst(boat, count = 24) {
      if (reducedMotion) return;
      for (let i = 0; i < count; i++) {
        emitFromBoat(boat, 1.35, true);
      }
    },

    update(dt, boat, rivals, fullSailFactor) {
      if (dt <= 0) return;

      // 1. Advance existing particles under gravity & air drag
      for (let i = pool.length - 1; i >= 0; i--) {
        const p = pool[i];
        p.age += dt;
        if (p.age >= p.life) {
          pool[i] = pool[pool.length - 1];
          pool.pop();
          continue;
        }
        p.vy -= 9.2 * dt;
        p.vx *= 1 - 0.85 * dt;
        p.vz *= 1 - 0.85 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
      }

      if (reducedMotion) return;

      // 2. Emit bow spray proportional to boat speed & full-sail boost
      const spd = boat.speed || Math.abs(boat.surge) || 0;
      const intensity = clamp((spd - 3.2) / 11.5, 0, 1.3) + fullSailFactor * 0.75;
      if (intensity > 0.05) {
        const rate = 14 + intensity * 46;
        emitAcc += dt * rate;
        const isFullSail = fullSailFactor > 0.45 || spd > 11.5;
        while (emitAcc >= 1) {
          emitAcc -= 1;
          emitFromBoat(boat, intensity, isFullSail);
        }
      }

      // Light bow spray on nearby rivals
      if (rivals && rivals.length > 0 && Math.random() < dt * 16) {
        const r = rivals[Math.floor(Math.random() * rivals.length)];
        if (r && (r.boat.speed || 0) > 4.5) {
          emitFromBoat(r.boat, 0.55, false);
        }
      }
    },

    draw(camera) {
      if (pool.length === 0) return;

      let count = 0;
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        const t = p.age / p.life;
        const fade = Math.sin(Math.min(1, t * 4.5) * Math.PI * 0.5) * (1 - t) * (1 - t);
        const o = count * STRIDE;
        gpuData[o] = p.x;
        gpuData[o + 1] = p.y;
        gpuData[o + 2] = p.z;
        gpuData[o + 3] = p.size * (0.85 + t * 0.75);
        gpuData[o + 4] = fade * 0.78;
        gpuData[o + 5] = p.sparkle;
        count++;
      }

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);

      program.use();
      program.set('uViewProj', camera.viewProj);
      program.set('uViewportH', gl.canvas.height || 800);

      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, gpuData.subarray(0, count * STRIDE));
      gl.drawArrays(gl.POINTS, 0, count);
      gl.bindVertexArray(null);

      gl.depthMask(true);
      gl.disable(gl.BLEND);
    },
  };
}
