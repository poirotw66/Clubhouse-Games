import { T, group, box, extrude, pack, pi, tau, V } from './art.mjs'
import { clamp, smooth, mix, randStream } from './stages.mjs'
import { resetRig, expression } from './courier.mjs'
import { foamPanel, width, height, stampMeshes, freeCorner } from './foam.mjs'
export function debris(scene) {
  const cloud = group(scene)
  const stars = [],
    pieces = []
  const spikes = Array.from({ length: 10 }, (_, i) => {
    const a = (i * pi) / 5 + pi / 2,
      r = i % 2 ? 0.44 : 1
    return [r * Math.cos(a), r * Math.sin(a)]
  })
  for (let i = 0; i < 8; i++)
    stars.push(extrude(cloud, i % 2 ? 0xffc327 : 0xffee6e, 0, 0, 0, spikes, 0.14, 0.05, 1))
  for (let i = 0; i < 50; i++)
    pieces.push(box(cloud, [0xffbe77, 0xffe6b1, 0xfffaf2][i % 3], 0, 0, 0, 0.052, 0.067, 0.051, 0.011, 0, 1))
  cloud.visible = false
  return { cloud, stars, pieces }
}
// Compute an accurate bounding box in the impact coordinate system with the tail safely tucked.
function bounds(obj, base) {
  const result = new T.Box3(),
    pt = V(),
    m = new T.Matrix4()
  obj.updateWorldMatrix(true, true)
  const inv = new T.Matrix4().copy(base.matrixWorld).invert()
  obj.traverseVisible((o) => {
    if (!o.isMesh) return
    m.multiplyMatrices(inv, o.matrixWorld)
    const p = o.geometry.attributes.position
    for (let i = 0; i < p.count; i++) result.expandByPoint(pt.fromBufferAttribute(p, i).applyMatrix4(m))
  })
  return result
}
export function lockPose(c, door, pose, depth) {
  const { root, torso, head, limbs, tails, shadow, bag } = c
  resetRig(c)
  shadow.visible = false
  for (const { a } of tails) a.visible = false
  // The hidden rig is local +Z forward. The runner faces the shutter's -Z.
  door.add(root)
  door.add(bag)
  root.position.set(0, 0, 0.71)
  root.rotation.y = pi
  torso.position.set(0, 0, 0)
  torso.rotation.set(0, 0, pose.roll, 'ZXY')
  head.rotation.set(0.044, pose.turn, pose.head, 'ZXY')
  for (let i = 0; i < limbs.length; i++) {
    const bone = pose.sides[i],
      { leg, knee, foot, arm, elbow, hand } = limbs[i]
    leg.rotation.set(bone.twist * 0.31, 0, bone.leg, 'ZXY')
    knee.rotation.set(0.053, 0, bone.knee, 'ZXY')
    foot.rotation.set(-0.16, bone.twist, bone.boot, 'ZXY')
    arm.rotation.set(-0.06, 0, bone.arm, 'ZXY')
    elbow.rotation.set(-0.09, 0, bone.elbow, 'ZXY')
    hand.rotation.set(0, bone.twist, bone.twist)
  }
  expression(c, 0, true)
  door.updateWorldMatrix(true, true)
  const bb = bounds(torso, door),
    size = bb.getSize(V()),
    center = bb.getCenter(V())
  const fit = Math.min(1.12, (width - 0.32) / size.x, (height - 0.35) / size.y)
  const x = pose.offsetX - center.x * fit,
    y = height / 2 + 0.045 + pose.offsetY - center.y * fit
  root.scale.setScalar(fit)
  root.position.set(x, y, 0.71)
  depth.fill(0)
  stampMeshes(depth, torso, door, pose.force)
  const loc = freeCorner(depth, pose)
  bag.rotation.set(0, pi / 2, pose.bagAngle, 'ZXY')
  bag.scale.setScalar(0.87)
  bag.position.set(0, 0, 0.62)
  const mid = bounds(bag, door).getCenter(V())
  bag.position.x = loc.x - mid.x
  bag.position.y = loc.y - mid.y
  stampMeshes(depth, bag, door, 0.88 * pose.force, 0.62)
  return { x, y, fit, bagPos: bag.position.clone(), bagCenter: loc }
}
export function makeStunt(c, stage, parts, pose) {
  const { door, plain } = stage
  door.position.y = 0
  const foam = foamPanel(door, stage.foamColor)
  plain.visible = false
  const { root, torso, head, limbs, bag } = c
  const { cloud, stars, pieces } = parts
  const target = lockPose(c, door, pose, foam.depth)
  // Report the deepest point of the same displaced mesh after elastic rebound.
  pose.depth = +(foam.sculpt() * 0.933 * 100).toFixed(1)
  door.add(cloud)
  cloud.visible = true
  const random = randStream(pose.seed)
  const specks = pieces.map((o, i) => {
    const a = random() * tau,
      r = 0.44 + random() * 0.52
    return {
      o,
      a,
      r,
      kick: 1.8 + random() * 3,
      delay: 0.24 + 0.095 * random(),
      s: 0.46 + 1.12 * random(),
      spin: 3 + random() * 13,
    }
  })
  const world = door.getWorldPosition(V())
  const mark = { pose, world }
  const spinDir = Math.sign(pose.spin),
    tumble = pose.hit.why === 'orbit' || pose.hit.why === 'charge'
  function frame(t) {
    const before = 1 - smooth(t / 0.24),
      press = clamp((t - 0.2) / 0.089)
    const drop = clamp((t - 0.99) / 0.67),
      peel = smooth((t - 0.67) / 0.45)
    const peelTurn = smooth((t - 0.735) / 0.38)
    const early = pose.hit.why === 'early'
    const lay = pose.hit.why === 'late' || pose.hit.why === 'charge'
    const rattle = Math.sin(Math.max(0, t - 0.23) * 25) * Math.exp(-Math.max(0, t - 0.23) * 6)
    const amplitude = rattle * pose.bounce
    root.visible = t < 1.66
    root.rotation.y = pi + spinDir * pi * peelTurn
    root.position.set(
      target.x - 0.38 * before * pose.spin + 0.14 * drop * pose.spin,
      target.y - 0.25 * before + amplitude * 0.085 - 3.75 * drop * drop,
      0.71 + before * (0.85 + pose.recoil) - 0.24 * press + peel * (0.77 + pose.recoil)
    )
    torso.scale.set(1, 1 + 0.055 * amplitude, 0.995 - 0.541 * press + 0.492 * peel)
    const preTurn = pose.roll * (tumble ? -1.4 : lay ? -0.86 : early ? -0.7 : -0.45) - pose.spin * 0.47
    torso.rotation.z = pose.roll + before * preTurn + amplitude * 0.12 + pose.spin * 0.27 * drop
    torso.rotation.x = (lay ? -1.29 : early ? 0.26 : -0.47) * before + 0.19 * peel
    head.rotation.z = pose.head - 0.24 * amplitude + 0.19 * peel
    for (let i = 0; i < limbs.length; i++) {
      const { arm, leg, knee, s } = limbs[i],
        targetBone = pose.sides[i]
      arm.rotation.z = targetBone.arm + s * (0.15 * amplitude - 0.38 * before + 0.31 * drop)
      leg.rotation.z = targetBone.leg + s * (0.26 * amplitude - 0.22 * before - 0.29 * drop)
      knee.rotation.z = targetBone.knee - s * 0.46 * before
      arm.rotation.x = -0.06 + 0.21 * peelTurn + 0.23 * Math.sin(t * 18 + s) * drop
    }
    const flight = 1 - smooth(t / 0.26),
      bagFall = clamp((t - 0.65) / 0.78)
    bag.visible = bagFall < 1
    bag.position.copy(target.bagPos)
    bag.position.x -= target.bagCenter.x * flight * 0.7
    bag.position.y += 0.68 * Math.sin(pi * flight) - 3.51 * bagFall * bagFall
    bag.position.z += flight * 1.19 - 0.32 * press + bagFall * 1.47
    bag.rotation.z = pose.bagAngle + flight * pose.spin * 4.5 - amplitude * 0.18 - bagFall * 2
    bag.rotation.y = pi / 2 + flight * 3 + bagFall * 0.65
    foam.press(press * (1.06 + 0.14 * amplitude - 0.127 * peel))
    for (const { o, a, r, kick, delay, s, spin } of specks) {
      const age = t - delay
      o.visible = age > 0 && age < 1.23
      if (!o.visible) continue
      const dist = r + age * kick * 0.58
      o.position.set(
        Math.cos(a) * dist,
        1.57 + Math.sin(a) * dist + age * kick * 0.6 - 4.45 * age * age,
        0.38 + age * kick * 0.65
      )
      o.rotation.set(a + spin * age, spin * age, age * 8)
      o.scale.setScalar(s * (1 - age / 1.24))
    }
    stars.forEach((o, i) => {
      const u = clamp((t - 0.29 - i * 0.013) / 0.88)
      o.visible = u > 0 && u < 1
      const a = (tau * i) / stars.length + u * 0.77
      o.position.set(
        Math.cos(a) * (1.02 + 0.63 * u),
        1.6 + Math.sin(a) * (1.08 + 0.72 * u),
        0.79 + 0.33 * Math.sin(u * 3)
      )
      o.rotation.z = i + u * 5
      o.scale.setScalar((0.095 + 0.047 * (i % 3)) * Math.sin(u * pi))
    })
    cloud.visible = t < 1.6
  }
  function release(scene) {
    door.remove(foam.panel)
    foam.release()
    plain.visible = true
    cloud.visible = false
    scene.add(cloud)
    scene.add(root)
    resetRig(c)
  }
  frame(0)
  return { ...mark, frame, release, panel: foam.panel }
}
