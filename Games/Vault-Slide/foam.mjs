import { T, V, mesh, rgb, texture } from './art.mjs'
import { clamp } from './stages.mjs'

// Surface coordinates are local to the door. The imprint uses the same joint matrices as the on-screen stunt.
export const width = 3.08,
  height = 3.12
const n = 204,
  stride = n + 1,
  total = stride * stride
const a = V(),
  normalSpace = new T.Matrix4(),
  transform = new T.Matrix4()
export function stampMeshes(target, root, door, force, z0 = 0.71) {
  root.updateWorldMatrix(true, true)
  door.updateWorldMatrix(true, false)
  normalSpace.copy(door.matrixWorld).invert()
  root.traverseVisible((m) => {
    if (!m.isMesh || m.userData.noPress) return
    const {
      index,
      attributes: { position: p },
    } = m.geometry
    transform.multiplyMatrices(normalSpace, m.matrixWorld)
    const points = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) {
      a.fromBufferAttribute(p, i).applyMatrix4(transform)
      points[i * 3] = (a.x / width + 0.5) * n
      points[i * 3 + 1] = (1 - (a.y - 0.04) / height) * n
      points[i * 3 + 2] = Math.min(0.347, Math.max(0.084, 0.16 + (z0 - a.z) * 0.345) * force)
    }
    for (let k = 0; k < (index ? index.count : p.count); k += 3) {
      const i0 = (index ? index.getX(k) : k) * 3
      const i1 = (index ? index.getX(k + 1) : k + 1) * 3
      const i2 = (index ? index.getX(k + 2) : k + 2) * 3
      const x = points[i0],
        y = points[i0 + 1],
        z = points[i0 + 2]
      const u = points[i1] - x,
        v = points[i1 + 1] - y,
        r = points[i2] - x,
        s = points[i2 + 1] - y,
        det = u * s - r * v
      if (Math.abs(det) < 0.0001) continue
      const x0 = Math.max(2, Math.ceil(Math.min(x, x + u, x + r))),
        x1 = Math.min(n - 2, Math.max(x, x + u, x + r))
      const y0 = Math.max(2, Math.ceil(Math.min(y, y + v, y + s))),
        y1 = Math.min(n - 2, Math.max(y, y + v, y + s))
      for (let py = y0; py <= y1; py++)
        for (let px = x0; px <= x1; px++) {
          const i = ((px - x) * s - (py - y) * r) / det,
            j = ((py - y) * u - (px - x) * v) / det
          if (i >= 0 && j >= 0 && i + j <= 1) {
            const t = py * stride + px
            target[t] = Math.max(target[t], z + i * (points[i1 + 2] - z) + j * (points[i2 + 2] - z))
          }
        }
    }
  })
}
// Pick an empty patch for the flying case, keeping it off the actor's ears and feet.
export function freeCorner(heights, pose) {
  const spots = []
  for (let y = 35; y < n - 30; y += 5)
    for (let x = 32; x < n - 30; x += 5) {
      if (heights[y * stride + x]) continue
      let hits = 0
      for (let j = -30; j <= 30; j += 2)
        for (let i = -30; i <= 30; i += 2) {
          if (i * i + j * j < 935 && heights[(y + j) * stride + x + i]) hits++
        }
      const side = pose.bagSide * (x - 102)
      const score = -hits * 16 + side * 0.16 + (pose.bagAngle > 0 ? y : -y) * 0.04 - Math.abs(y - 104) * 0.043
      spots.push({ score, x, y, hits })
    }
  spots.sort((a, b) => b.score - a.score)
  const best = spots[0] || { x: 34, y: 35, hits: 0 }
  return { x: (best.x / n - 0.5) * width, y: (1 - best.y / n) * height + 0.04 }
}
function blur(h, passes) {
  const tmp = h.slice()
  for (let p = 0; p < passes; p++) {
    for (let y = 1; y < n; y++)
      for (let x = 1; x < n; x++) {
        const k = y * stride + x
        tmp[k] = (h[k] * 2 + h[k - 1] + h[k + 1] + h[k - stride] + h[k + stride]) / 6
      }
    h.set(tmp)
  }
}
function surfaceTexture() {
  return texture(1024, 1024, (c, w, h) => {
    c.fillStyle = '#f5f5f5'
    c.fillRect(0, 0, w, h)
    let seed = 38428
    const rand = () => {
      seed = (Math.imul(1664525, seed) + 1013904223) | 0
      return (seed >>> 0) / 4294967296
    }
    for (let i = 0; i < 58500; i++) {
      const x = rand() * w,
        y = rand() * h,
        r = 0.25 + rand() ** 4 * 1.96
      c.fillStyle = i % 3 ? '#00000018' : '#ffffffa0'
      c.beginPath()
      c.arc(x, y, r, 0, Math.PI * 2)
      c.fill()
    }
    c.strokeStyle = '#00000028'
    c.lineWidth = 3
    c.setLineDash([13, 10])
    c.beginPath()
    c.roundRect(17, 17, w - 34, h - 34, 26)
    c.stroke()
  })
}
const vert = `
attribute float dent;
attribute float feather;
uniform float pressure;
varying vec2 st;
varying float concavity,rim;
varying vec3 N;
void main(){
 st=uv;concavity=dent*pressure;rim=feather*pressure;
 vec3 p=position;
 p.z-=concavity-rim*.039;
 N=normalize(normalMatrix*normal);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`
const frag = `
uniform vec3 foam;
uniform sampler2D pores;
uniform float pressure;
varying vec2 st;
varying float concavity,rim;
varying vec3 N;
void main(){
 float d=concavity;
 vec3 n=normalize(mix(vec3(0.,0.,1.), N, min(1.,pressure)));
 float grain=texture2D(pores,st).r;
 vec3 lux=normalize(vec3(-.52,.78,.38));
 float slope=dot(lux,n);
 float border=min(min(st.x,st.y),min(1.-st.x,1.-st.y));
 vec3 base=foam*vec3(.96+.045*st.y,.87+.14*st.y,.79+.21*st.y);
 float shade=exp(-4.18*d);
 vec3 dark=mix(vec3(.22,.082,.12),foam*.29,.48);
 vec3 col=mix(dark,base,shade);
 col*=.85+.36*slope;
 col+=vec3(.075,.045,.02)*rim+vec3(.17,.15,.09)*max(0.,slope-.49);
 col+=vec3(.03,.045,.06)*max(0.,-slope);
 col*=.9+.1*smoothstep(0.,.05,border);
 col+=(grain-.94)*.39;
 gl_FragColor=vec4(col,1.);
}`
let pores
export function foamPanel(door, color) {
  const geo = new T.PlaneGeometry(width, height, n, n)
  const depth = new Float32Array(total),
    rim = new Float32Array(total)
  const attr = new T.BufferAttribute(depth, 1),
    lip = new T.BufferAttribute(rim, 1)
  geo.setAttribute('dent', attr)
  geo.setAttribute('feather', lip)
  const mat = new T.ShaderMaterial({
    uniforms: {
      pressure: { value: 0 },
      foam: { value: rgb(color) },
      pores: { value: typeof document === 'undefined' ? null : (pores ??= surfaceTexture()) },
    },
    vertexShader: vert,
    fragmentShader: frag,
  })
  const panel = mesh(door, geo, mat, 0, height / 2 + 0.04, 0.31)
  panel.userData.noPress = true
  function press(amount) {
    mat.uniforms.pressure.value = amount
  }
  function sculpt() {
    let maxDepth = 0
    blur(depth, 5)
    const wide = depth.slice()
    blur(wide, 23)
    const p = geo.attributes.position
    for (let i = 0; i < total; i++) {
      rim[i] = clamp((wide[i] - depth[i]) * 11)
      const d = depth[i] - rim[i] * 0.039
      maxDepth = Math.max(maxDepth, d)
      p.setZ(i, -d)
    }
    geo.computeVertexNormals()
    for (let i = 0; i < total; i++) p.setZ(i, 0)
    p.needsUpdate = attr.needsUpdate = lip.needsUpdate = true
    return maxDepth
  }
  function release() {
    geo.dispose()
    mat.dispose()
  }
  return { panel, press, depth, sculpt, release }
}
