import { T, pi, V } from './art.mjs'
import { poster } from './poster.mjs'
import { makeTrails } from './effects.mjs'
import { makeCourier, resetRig, hero, chase } from './courier.mjs'
import { makeSet } from './sets.mjs'
import { debris, makeStunt } from './stunt.mjs'
import { width, height } from './foam.mjs'
import { smooth, mix, clamp } from './stages.mjs'
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(48, 1, 0.04, 114)
function createRenderer() {
  try {
    const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', alpha: false })
    renderer.domElement.addEventListener('webglcontextlost', () => {
      document.getElementById('webGL').hidden = false
    })
    renderer.domElement.addEventListener('webglcontextrestored', () => {
      document.getElementById('webGL').hidden = true
    })
    return renderer
  } catch (err) {
    document.getElementById('webGL').hidden = false
    throw err
  }
}
const renderer = createRenderer()
document.body.prepend(renderer.domElement)
const cover = poster(scene),
  cat = makeCourier(scene),
  chips = debris(scene),
  jet = makeTrails(scene)
let set,
  stunt,
  mobile,
  ratio = 1,
  quality = 1,
  mode = '',
  viewTime = 0,
  sampleTime = 0,
  sampleCount = 0
function setQuality() {
  const p = Math.min(devicePixelRatio, 2, Math.sqrt(2250000 / (innerWidth * innerHeight)))
  renderer.setPixelRatio(Math.max(0.65, p * (mode === 'cover' || mode === 'stunt' ? 1 : quality)))
  renderer.setSize(innerWidth, innerHeight, false)
}
export function resize() {
  ratio = innerWidth / innerHeight
  mobile = ratio <= 0.9
  camera.aspect = ratio
  set?.resize(ratio)
  setQuality()
  if (mode === 'cover') cover.show(mobile)
}
resize()
function cameraAt(x, y, z, tx, ty, tz, fov, dx = 0, dy = 0) {
  camera.clearViewOffset()
  camera.fov = fov
  camera.position.set(x, y, z)
  camera.lookAt(tx, ty, tz)
  camera.setViewOffset(innerWidth, innerHeight, -dx * innerWidth, -dy * innerHeight, innerWidth, innerHeight)
}
function clearStunt() {
  jet.root.visible = false
  if (stunt) {
    stunt.release(scene)
    stunt = null
  }
  scene.add(cat.root)
  resetRig(cat)
}
export function lobby() {
  mode = 'cover'
  clearStunt()
  setQuality()
  if (set) set.env.visible = false
  cover.show(mobile)
}
export function course(level) {
  mode = 'course'
  clearStunt()
  setQuality()
  cover.hide()
  if (set?.stage.id !== level) {
    set?.release()
    set = makeSet(scene, level)
  } else {
    set.env.visible = true
    scene.background = set.skyMap
    set.retint()
  }
  set.resize(ratio)
}
export function beginImpact(pose) {
  mode = 'stunt'
  clearStunt()
  setQuality()
  const gate = set.gates[pose.hit.event] || set.gates[0]
  stunt = makeStunt(cat, gate, chips, pose)
}
export function snap(actor = false) {
  // One frame of the actual dent geometry, without UI or perspective distortion.
  const size = 900,
    rt = new T.WebGLRenderTarget(size, size, { depthBuffer: true })
  const { world, panel } = stunt
  const cam = new T.OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, 0.1, 10)
  cam.position.set(world.x, world.y + 0.04 + height * 0.5, world.z + 4.1)
  cam.lookAt(world.x, cam.position.y, world.z)
  const old = renderer.getRenderTarget()
  renderer.setRenderTarget(rt)
  panel.updateWorldMatrix(true, false)
  if (actor) stunt.frame(0.5)
  renderer.render(actor ? scene : panel, cam)
  if (actor) stunt.frame(2.4)
  const data = new Uint8Array(size * size * 4)
  renderer.readRenderTargetPixels(rt, 0, 0, size, size, data)
  renderer.setRenderTarget(old)
  rt.dispose()
  const tile = document.createElement('canvas')
  tile.width = tile.height = size
  const ctx = tile.getContext('2d'),
    pic = ctx.createImageData(size, size)
  for (let j = 0; j < size; j++)
    pic.data.set(data.subarray((size - 1 - j) * size * 4, (size - j) * size * 4), j * size * 4)
  ctx.putImageData(pic, 0, 0)
  return tile
}
export function display(dt, race, elapsed = 0, opts = {}) {
  viewTime += dt
  const t = viewTime
  if (mode === 'cover') {
    const v = mobile ? Math.max(7.04, 3.18 / ratio) : Math.max(4.96, 5.92 / ratio)
    const dx = mobile ? 0.041 : 0.196
    const dy = mobile ? -0.147 : opts.result ? 0.008 : -0.023
    hero(cat, t, opts.win)
    cover.animate(t)
    cameraAt(0, 1.17, v, 0, 1.112, 0, 39, dx, dy)
  } else if (mode === 'stunt') {
    const e = opts.result ? (opts.inspect ? 0.5 : 2.4) : elapsed
    set.update(t, dt, race, stunt.pose.hit.event)
    stunt.frame(e)
    const p = stunt.world
    const ease = opts.result ? 1 : smooth((e - 1.16) / 0.59),
      inset = smooth(e / 0.25)
    const bump =
      opts.result || e < 0.215
        ? 0
        : Math.exp(-8 * (e - 0.215)) * 0.088 * Math.sin(79 * (e - 0.215)) * stunt.pose.force
    const dist = mobile ? Math.max(7.39, 3.73 / ratio) : Math.max(5.12, 6.59 / ratio)
    const pan = opts.result ? opts.tiltX || 0 : 0,
      pitch = opts.result ? opts.tiltY || 0 : 0
    const radius = dist + 1.22 * (1 - inset) + (0.62 * Math.abs(pan) + 0.45 * Math.abs(pitch))
    const turn = 0.53 * pan
    cameraAt(
      p.x + 0.42 - 0.29 * ease + bump + radius * Math.sin(turn),
      1.59 + bump + radius * 0.31 * pitch,
      p.z + radius * Math.cos(turn),
      p.x,
      1.59,
      p.z + 0.2,
      48,
      mobile ? 0 : 0.207 * ease,
      mobile ? -0.177 * ease : -0.024 * ease
    )
  } else {
    set.update(t, dt, race)
    chase(cat, race, t, elapsed)
    jet.update(race, t, elapsed)
    const s = race.diveDepth,
      lanes = race.stage.lanes
    const a = race.lane * 1.55,
      center = lanes ? mix(0.46, 0.79, mobile ? 1 : 0) : 0
    const far = mobile ? Math.max(7.36, 3.31 / ratio) : 6.31
    const closer = mobile ? 6.1 : 3.67
    const lean = lanes ? (a < 0 ? 1 : -1) : -1
    const pan = (mobile ? 1.32 : 2.18) * s * lean
    const cameraX = a * center + pan
    const targetX = a * (lanes ? mix(0.36, 0.83, s) : 0)
    const y = mix(3.25, 1.42, s) + (race.phase === 'run' ? 0.025 * Math.sin(race.foot * 2) : 0)
    const destY = mix(1.03, 0.53, s)
    const zoom = clamp(race.v / 11.6)
    const cut = race.slide?.mode === 'good' && s > 0.72 && race.dist < 3.65
    if (cut) {
      // A low reverse angle catches the face and the last few centimetres under the foam.
      const brake = race.phase === 'win' ? smooth(elapsed / 0.75) : 0
      const gate = set.gates[race.index]
      const forward = race.dist < 0 ? clamp(-race.dist / 1.5) : 0
      const shot = mobile ? Math.max(4.75, 2.04 / ratio) : 3.94
      const side = lanes ? Math.sign(-a) : 1
      cameraAt(
        gate.x + side * (0.76 + forward * (mobile ? 0.18 : 0.62)),
        0.77 + forward * 0.42 + brake * 0.25,
        -gate.e.at - shot - brake * 0.44,
        gate.x,
        0.57 + forward * 0.12,
        -race.x + 0.27,
        49 + zoom * 2,
        0,
        mobile ? 0 : -0.043
      )
    } else {
      cameraAt(
        cameraX,
        y,
        -race.x + mix(far, closer, s),
        targetX,
        destY,
        -race.x - mix(3.1, 0.55, s),
        mobile ? 54 + zoom * 2 : 49 + zoom * 2.65,
        0,
        mobile ? -0.007 : -0.031
      )
    }
  }
  renderer.render(scene, camera)
}
// Keep the HTML controls and all labels at native resolution, even on a software WebGL driver.
export function adapt(delta) {
  if (mode !== 'course' || delta <= 0 || delta > 1.9 || document.hidden) return
  sampleTime += delta
  sampleCount++
  if (sampleCount < 6) return
  const frame = sampleTime / sampleCount
  if (frame > 0.057 && quality > 0.67) {
    quality = Math.max(0.66, quality * 0.83)
    setQuality()
  } else if (frame < 0.019 && quality < 0.97 && sampleCount >= 64) {
    quality = Math.min(1, quality * 1.14)
    setQuality()
  }
  if (frame > 0.057 || sampleCount >= 64) {
    sampleTime = 0
    sampleCount = 0
  }
}
