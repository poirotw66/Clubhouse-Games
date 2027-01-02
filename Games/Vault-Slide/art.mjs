import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
export { T }
export const pi = Math.PI,
  tau = pi * 2
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
export function place(p, o, x = 0, y = 0, z = 0) {
  if (p) p.add(o)
  o.position.set(x, y, z)
  return o
}
export const group = (p, x, y, z) => place(p, new T.Group(), x, y, z)
const mats = new Map(),
  shapes = new Map()
export const tone = { value: V(1, 0.26, 0.14) },
  haze = { value: V(0.12, 0.2, 0.4) }
export const rgb = (hex) => new T.Color(hex).convertLinearToSRGB()
export function tint(accent, mist) {
  tone.value.fromArray(rgb(accent).toArray())
  haze.value.fromArray(rgb(mist).toArray())
}
// Art-directed studio rig. Values are painted in display RGB. A single shader handles
// polished enamel, cloth, visor glass, anodised trim, signage and brushed stage sets.
const vertexShader = `
varying vec3 N,P,C;
varying float M;
varying vec3 world;
uniform vec3 paint;
uniform float finish;
#ifdef PACKED
attribute vec4 pigment;
#endif
void main(){
 #ifdef PACKED
 C=pigment.xyz;M=pigment.w;
 #else
 C=paint;M=finish;
 #endif
 world=(modelMatrix*vec4(position,1.)).xyz;
 N=normalMatrix*normal;
 vec4 p=modelViewMatrix*vec4(position,1.);
 P=p.xyz;
 gl_Position=projectionMatrix*p;
}`
const fragmentShader = `
varying vec3 N,P,C;
varying vec3 world;
varying float M;
uniform vec3 accent,mist;
float sat(float f){return clamp(f,0.,1.);}
void main(){
 vec3 n=normalize(N),v=normalize(-P);
 vec3 col=C;
 if(M>4.5){
   vec3 wn=normalize((vec4(n,0.)*viewMatrix).xyz);
   float sun=dot(wn,normalize(vec3(-.45,.87,.35)));
   float fall=mix(.53,1.,smoothstep(.0,1.65,world.y));
   float strip=smoothstep(.5,2.7,abs(world.x));
   float bounce=(1.-smoothstep(.0,1.1,world.y))*strip;
   col=C*(.73+.29*sun+.17*max(0.,sun))*fall+accent*bounce*.115+vec3(.04,.064,.09)*max(0.,-sun);
 }else if(M<3.5){
   vec3 light=normalize(vec3(-.52,.82,.56));
   float ndl=dot(n,light);
   float edge=1.-sat(dot(n,v));
   float wrap=smoothstep(-.55,.82,ndl);
   float top=smoothstep(-.9,.94,n.y);
   float sky=max(0.,dot(n,normalize(vec3(.62,.74,-.48))));
   vec3 ref=reflect(-v,n);
   float lit=sat(dot(ref,light));
   float clear=pow(lit,78.)*.4+pow(lit,14.)*.16;
   float side=sat(dot(ref,normalize(vec3(.87,.36,-.34))));
   vec3 rim=vec3(.33,.75,1.)*(pow(sky,3.)*.61+pow(side,11.)*.68);
   vec3 under=mix(accent,vec3(1.,.34,.14),.5)*(.33*pow(max(0.,-n.y),5.));
   col=C*(.36+.56*wrap+.24*top)+vec3(.022,.034,.081)*(1.-wrap);
   col+=C.b*vec3(.025,.043,.09)*top;
   col+=mix(vec3(.035,.047,.096),rim,.66)*pow(edge,2.);
   if(M<.5){col+=rim*.56+under*.38+pow(lit,7.)*.085;}
   else if(M<1.5){col+=rim+under*.54+clear*.72+.15*pow(edge,3.);}
   else if(M<2.5){
     float band=smoothstep(-.16,-.07,ref.y);
     float metal=.36+.22*(ref.y+1.)+band*.30+.24*(1.-smoothstep(-.85,.06,ref.y));
     col=C*metal+vec3(.11,.15,.26)*(1.-band)+clear+rim+.16*pow(edge,3.);
     col+=.23*pow(max(0.,dot(ref,normalize(vec3(-.45,.14,.88)))),18.);
   }else{
     float line=smoothstep(.24,.27,ref.y)*(1.-smoothstep(.55,.91,ref.y));
     col=C*.55+vec3(.025,.077,.15)*top+vec3(.11,.18,.33)*line;
     col+=vec3(.19,.25,.6)*pow(edge,1.6)+rim*1.3+clear*.88;
   }
 }
 float fog=1.-exp(-max(0.,-P.z-4.5)*.032);
 gl_FragColor=vec4(mix(col,mist,fog),1.);
}`
function shader(c, finish, packed = false) {
  return new T.ShaderMaterial({
    defines: packed ? { PACKED: 1 } : {},
    vertexShader,
    fragmentShader,
    uniforms: { accent: tone, mist: haze, paint: { value: rgb(c) }, finish: { value: finish } },
  })
}
const batched = shader(0, 0, true)
function mat(c, m) {
  if (c?.isMaterial) return c
  const key = c + '_' + m
  if (!mats.has(key)) mats.set(key, shader(c, m))
  return mats.get(key)
}
function geom(key, builder) {
  if (!shapes.has(key)) shapes.set(key, builder())
  return shapes.get(key)
}
export function mesh(p, geo, c, x, y, z, m = 0) {
  const obj = place(p, new T.Mesh(geo, mat(c, m)), x, y, z)
  obj.userData.paint = [c, m]
  return obj
}
export function box(p, c, x, y, z, w, h, d, r = 0, m = 0, segments = 2) {
  const geo = geom('b' + [w, h, d, r, segments], () =>
    r ? new RoundedBoxGeometry(w, h, d, segments, r) : new T.BoxGeometry(w, h, d)
  )
  return mesh(p, geo, c, x, y, z, m)
}
export function orb(p, c, x, y, z, a, b = a, d = a, m = 0, segs = 20) {
  const geo = geom('o' + segs, () => new T.SphereGeometry(1, segs, Math.max(8, Math.floor(segs * 0.65))))
  const o = mesh(p, geo, c, x, y, z, m)
  o.scale.set(a, b, d)
  return o
}
export function cyl(p, c, x, y, z, a, b, h, m = 0, segs = 24) {
  return mesh(
    p,
    geom('c' + [a, b, h, segs], () => new T.CylinderGeometry(a, b, h, segs)),
    c,
    x,
    y,
    z,
    m
  )
}
export function ring(p, c, x, y, z, r, t, m = 0, seg = 36) {
  return mesh(
    p,
    geom('r' + [r, t, seg], () => new T.TorusGeometry(r, t, 8, seg)),
    c,
    x,
    y,
    z,
    m
  )
}
export function capsule(p, c, x, y, z, r, h, m = 0) {
  return mesh(
    p,
    geom('p' + [r, h], () => new T.CapsuleGeometry(r, Math.max(0.001, h - 2 * r), 5, 16)),
    c,
    x,
    y,
    z,
    m
  )
}
export function extrude(p, c, x, y, z, path, depth, bev = 0.015, m = 0) {
  const geo = geom('e' + [path, depth, bev], () => {
    const s = new T.Shape(path.map(([a, b]) => new T.Vector2(a, b)))
    return new T.ExtrudeGeometry(s, {
      depth,
      bevelThickness: bev,
      bevelSize: bev,
      bevelSegments: 3,
      steps: 1,
    }).translate(0, 0, -depth / 2)
  })
  return mesh(p, geo, c, x, y, z, m)
}
export function tube(p, c, xyz, r, m = 0, steps = 18) {
  const geo = geom(
    't' + [xyz, r, steps],
    () => new T.TubeGeometry(new T.CatmullRomCurve3(xyz.map((a) => V(...a))), steps, r, 8, false)
  )
  return mesh(p, geo, c, 0, 0, 0, m)
}
// Join all rigid children of each joint. A runner retains articulation without an individual
// draw call for every seam, button or reflective stripe.
export function pack(root, deep = true) {
  if (deep) for (const child of [...root.children]) if (child.isGroup) pack(child)
  const parts = root.children.filter(
    (o) => o.isMesh && o.userData.paint && !o.userData.paint[0]?.isMaterial && !o.userData.live
  )
  if (!parts.length) return
  let count = 0,
    faces = 0
  for (const { geometry: g } of parts) {
    count += g.attributes.position.count
    faces += g.index?.count || g.attributes.position.count
  }
  const pos = new Float32Array(count * 3),
    norm = new Float32Array(count * 3),
    tint = new Float32Array(count * 4)
  const indices = count > 65535 ? new Uint32Array(faces) : new Uint16Array(faces)
  let j = 0,
    k = 0
  const normalMatrix = new T.Matrix3(),
    vec = V()
  for (const o of parts) {
    o.updateMatrix()
    const {
      attributes: { position: a, normal: b },
      index,
    } = o.geometry
    normalMatrix.getNormalMatrix(o.matrix)
    const [c, m] = o.userData.paint
    const col = rgb(c)
    for (let i = 0; i < (index ? index.count : a.count); i++) indices[k++] = j + (index ? index.getX(i) : i)
    for (let i = 0; i < a.count; i++, j++) {
      vec
        .fromBufferAttribute(a, i)
        .applyMatrix4(o.matrix)
        .toArray(pos, j * 3)
      vec
        .fromBufferAttribute(b, i)
        .applyNormalMatrix(normalMatrix)
        .toArray(norm, j * 3)
      col.toArray(tint, j * 4)
      tint[j * 4 + 3] = m
    }
    root.remove(o)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(pos, 3))
  geo.setAttribute('normal', new T.BufferAttribute(norm, 3))
  geo.setAttribute('pigment', new T.BufferAttribute(tint, 4))
  geo.setIndex(new T.BufferAttribute(indices, 1))
  const obj = place(root, new T.Mesh(geo, batched))
  obj.userData.packed = true
  return obj
}
export function texture(w, h, paint) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  paint(el.getContext('2d'), w, h)
  const tex = new T.CanvasTexture(el)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
const plane = new T.PlaneGeometry(1, 1)
export function card(p, map, x, y, z, w, h, alpha = false, flat = false) {
  const m = map.isMaterial ? map : new T.MeshBasicMaterial({ map, transparent: alpha, depthWrite: !alpha })
  const o = place(p, new T.Mesh(plane, m), x, y, z)
  o.scale.set(w, h, 1)
  if (flat) o.rotation.x = -pi / 2
  return o
}
export function softSpot(hex, opacity = 1, add = false) {
  const map = texture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, '#ffffff')
    g.addColorStop(0.4, '#ffffff80')
    g.addColorStop(1, '#ffffff00')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
  return new T.MeshBasicMaterial({
    color: hex,
    map,
    opacity,
    transparent: true,
    depthWrite: false,
    blending: add ? T.AdditiveBlending : T.NormalBlending,
  })
}
// All windows of the same colour and the repeated light pools share a draw call.
export function batchCards(root) {
  const materials = new Map()
  for (const o of root.children) {
    if (o.geometry !== plane || !o.material?.isMeshBasicMaterial) continue
    if (o.material.transparent && o.material.blending !== T.AdditiveBlending) continue
    if (!materials.has(o.material)) materials.set(o.material, [])
    materials.get(o.material).push(o)
  }
  for (const [mat, items] of materials)
    if (items.length >= 3) {
      const batch = new T.InstancedMesh(plane, mat, items.length)
      items.forEach((o, i) => {
        o.updateMatrix()
        batch.setMatrixAt(i, o.matrix)
        o.removeFromParent()
      })
      root.add(batch)
    }
}
export function disposeSet(root) {
  const freed = new Set()
  root.traverse((o) => {
    if (o.isInstancedMesh) o.dispose()
    if (o.userData.packed) o.geometry.dispose()
    if (o.material?.isMeshBasicMaterial && !freed.has(o.material)) {
      o.material.map?.dispose()
      o.material.dispose()
      freed.add(o.material)
    }
  })
  root.removeFromParent()
}
