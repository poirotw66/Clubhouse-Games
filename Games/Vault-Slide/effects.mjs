import { T, tau, pi, V, group, texture, card } from './art.mjs'
import { clamp, smooth, randStream } from './stages.mjs'

// Transient particles share buffers and follow the runner, independent of the level geometry.
export function makeTrails(scene) {
  const root = group(scene),
    rng = randStream(47097)
  const obj = new T.Object3D()
  const sparks = new T.InstancedMesh(
    new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      opacity: 0.87,
    }),
    42
  )
  root.add(sparks)
  const confetti = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({ side: T.DoubleSide }),
    96
  )
  root.add(confetti)
  const visual = Array.from({ length: 96 }, (_, i) => {
    const s = i % 2 ? 1 : -1
    const h = rng(),
      w = rng(),
      v = rng(),
      phase = rng()
    const pal = [0xffcf3a, 0xff6f55, 0x86fdff, 0xceff41, 0xfffcde, 0xff7faf]
    confetti.setColorAt(i, new T.Color(pal[i % pal.length]))
    if (i < 42) sparks.setColorAt(i, new T.Color(i % 3 ? 0xffde7b : 0xffffeb))
    return { s, h, w, v, phase }
  })
  for (const m of [sparks, confetti]) {
    m.frustumCulled = false
    m.instanceMatrix.setUsage(T.DynamicDrawUsage)
  }
  const tracks = []
  const smear = texture(64, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, '#fff0')
    g.addColorStop(0.14, '#fff9')
    g.addColorStop(1, '#fff0')
    c.fillStyle = g
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(w, 0)
    c.lineTo(0.44 * w, h)
    c.closePath()
    c.fill()
  })
  const slip = new T.MeshBasicMaterial({
    map: smear,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  for (let j = 0; j < 6; j++) tracks.push(card(root, slip, 0, 0.055, 0, 0.07, 1, true, true))
  const arcs = group(root)
  const ray = new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    color: 0xe9afff,
  })
  const shape = new T.TorusGeometry(1, 0.012, 5, 28, pi * 0.61)
  const arcsList = []
  for (let j = 0; j < 6; j++) {
    const o = new T.Mesh(shape, ray)
    arcs.add(o)
    arcsList.push(o)
  }
  function update(r, t, endTime) {
    root.visible = r.phase === 'run' || r.phase === 'slide' || r.phase === 'win'
    if (!root.visible) return
    root.position.set(r.lane * 1.55, 0, -r.x)
    const finish = r.phase === 'win'
    const slide = r.diveDepth,
      run = clamp((r.v - 5) / 6)
    const energy = Math.max(slide, run * 0.69, r.ice ? 0.82 : 0) * (finish ? 1 - smooth(endTime / 0.5) : 1)
    const air = r.ice && r.orbital && !r.slide
    arcs.visible = air
    if (air) {
      ray.opacity = 0.35 + 0.61 * r.charge
      arcsList.forEach((o, i) => {
        const progress = ((i / 2) | 0) / 3
        const age = (progress + t * (0.78 + 0.64 * r.charge)) % 1
        o.rotation.set(
          pi * 0.5 + 0.14 * Math.sin(3 * t),
          0.22 * Math.cos(t * 6),
          pi * (i % 2) + t * 6 - age * 2
        )
        o.position.set(0, 0.38 + age * 1.91, 0)
        o.scale.setScalar(0.72 + 0.37 * Math.sin(age * pi) - r.charge * 0.093)
      })
    }
    sparks.visible = energy > 0.02 && !air
    if (sparks.visible) {
      sparks.material.color.setHex(r.stage.id === 2 ? 0x83ebff : r.stage.id === 5 ? 0xeb9bff : 0xffe6be)
      for (let i = 0; i < sparks.count; i++) {
        const { s, w, h, v, phase } = visual[i]
        const u = (phase + t * (1.26 + h * 1.6)) % 1
        const dx = 0.2 + 0.29 * slide + 0.11 * h + (0.16 + 0.49 * w) * u
        const y = 0.064 + 0.51 * Math.sin(pi * u) * (0.18 + 0.52 * v)
        const z = 0.02 + u * (0.91 + h * 1.55) * (slide + 0.77)
        const scale = (0.009 + 0.026 * w) * energy * Math.sin(pi * u)
        obj.position.set(s * dx, y, z)
        obj.scale.set(scale, scale, scale * (1 + h * (slide * 6 + 2)))
        obj.rotation.set((u - 0.5) * 0.67, s * 0.19, h * 5)
        obj.updateMatrix()
        sparks.setMatrixAt(i, obj.matrix)
      }
      sparks.instanceMatrix.needsUpdate = true
    }
    slip.opacity = energy * (0.38 + slide * 0.62)
    slip.color.setHex(
      r.slide?.perfect ? 0xffca2f : r.stage.id === 5 ? 0xd581fe : r.stage.id === 2 ? 0x90efff : 0xffdda9
    )
    for (let i = 0; i < tracks.length; i++) {
      const o = tracks[i]
      o.visible = energy > 0.15 && !air
      if (!o.visible) continue
      const side = i % 2 ? -1 : 1,
        j = i >> 1
      const len = (0.44 + 1.39 * energy + slide * 0.93) * (1 - j * 0.22)
      o.position.set(side * (0.24 + slide * 0.14 + 0.073 * j), 0.052 + 0.002 * j, 0.36 + len * 0.44)
      o.scale.set((0.088 - 0.023 * j) * energy, len, 1)
    }
    confetti.visible = finish
    if (finish) {
      const u = clamp(endTime / 0.85)
      for (let i = 0; i < confetti.count; i++) {
        const { s, w, h, v, phase } = visual[i]
        const at = clamp((u - 0.07 * phase) * 1.12)
        const x = s * (0.59 + v * 0.22 + at * (w * 2.95 - 0.71))
        const y = 0.1 + at * (4.6 + h * 3.96) - 6.9 * at * at
        const size = (0.045 + 0.063 * w) * Math.sin(at * pi) ** 0.45
        obj.position.set(x, y, -0.56 + v * 1.78 + phase * 0.67)
        obj.scale.set(size, size * 0.53, 1)
        obj.rotation.set(h * 8 + at * 11, v * 11 + at * 8, w * 13 - at * 8)
        obj.updateMatrix()
        confetti.setMatrixAt(i, obj.matrix)
      }
      confetti.instanceMatrix.needsUpdate = true
    }
  }
  return { root, update }
}
