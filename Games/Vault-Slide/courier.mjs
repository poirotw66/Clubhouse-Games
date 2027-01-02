import {
  T,
  pi,
  group,
  box,
  orb,
  ring,
  cyl,
  capsule,
  tube,
  mesh,
  extrude,
  pack,
  card,
  softSpot,
} from './art.mjs'
import { mix, clamp, smooth } from './stages.mjs'
const shell = 0x26345d,
  carbon = 0x0d1430,
  blue = 0x475b99,
  dark = 0x0a0d22,
  metal = 0x95bce4
const melon = 0xff5532,
  red = 0xd72126,
  gold = 0xffb526,
  lemon = 0xffe766,
  eye = 0xbaff56,
  white = 0xfff9ea,
  pink = 0xff8e97
export function crystal(p, size = 1) {
  const o = group(p)
  const s = group(o)
  const palette = [0x39f6f6, 0x109fff, 0x91ffff, 0x3278ef, 0xc2fff6, 0x46d6ff, 0x80f7ff, 0x227cef]
  function point(i, r, h) {
    return [r * Math.cos((i * pi) / 4), h, r * Math.sin((i * pi) / 4)]
  }
  function tri(a, b, d, tone) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute([...a, ...b, ...d, ...d, ...b, ...a], 3))
    geo.computeVertexNormals()
    mesh(s, geo, tone, 0, 0, 0, 4)
  }
  for (let i = 0; i < 8; i++) {
    const a = point(i, 0.57, 0.38),
      b = point(i + 1, 0.57, 0.38),
      d = point(i + 0.5, 1, 0),
      e = point(i + 1.5, 1, 0)
    tri(a, b, d, palette[(i + 2) % 8])
    tri(b, d, e, palette[i])
    tri(d, e, [0, -1.04, 0], palette[(i * 3 + 1) % 8])
    tri(a, b, [0, 0.38, 0], 0xcfffff)
  }
  pack(s)
  o.scale.setScalar(size)
  return o
}
function gemBadge(p, x, y, z, size, c) {
  const g = group(p, x, y, z)
  const path = [
    [-0.96, 0.23],
    [-0.53, 0.71],
    [0.53, 0.71],
    [0.96, 0.23],
    [0, -0.83],
  ]
  extrude(g, c, 0, 0, 0, path, 0.05, 0.018, 4)
  tube(
    g,
    dark,
    [
      [-0.9, 0.22, 0.072],
      [0, 0.22, 0.072],
      [0.9, 0.22, 0.072],
    ],
    0.052,
    0,
    5
  )
  for (const d of [-1, 1]) {
    const k = box(g, dark, 0.19 * d, -0.263, 0.075, 0.079, 1.02, 0.04)
    k.rotation.z = -d * 0.365
  }
  g.scale.setScalar(size)
  return g
}
function makeBag(p) {
  const bag = group(p)
  const b = group(bag, 0, -0.365, 0)
  box(b, carbon, 0, 0.279, 0, 0.095, 0.18, 0.324, 0.042, 1)
  box(b, metal, 0, 0.263, 0, 0.104, 0.134, 0.358, 0.038, 2)
  box(b, carbon, 0, 0.295, 0, 0.11, 0.065, 0.25, 0.026, 0)
  box(b, dark, 0, 0, 0, 0.273, 0.484, 0.736, 0.07, 1, 3)
  box(b, metal, 0, 0, 0, 0.278, 0.457, 0.715, 0.065, 2)
  box(b, dark, 0, 0, 0, 0.034, 0.469, 0.731, 0.012, 1)
  for (const s of [-1, 1]) {
    box(b, shell, s * 0.134, 0, 0, 0.032, 0.37, 0.624, 0.016, 1)
    box(b, blue, s * 0.15, 0, 0, 0.012, 0.32, 0.59, 0.006, 1)
    const icon = gemBadge(b, s * 0.158, 0, 0, 0.119, lemon)
    icon.rotation.y = (s * pi) / 2
    box(b, gold, 0, 0.234, s * 0.185, 0.109, 0.062, 0.096, 0.014, 2)
    box(b, carbon, 0, 0.263, s * 0.185, 0.046, 0.01, 0.052, 0.003, 1)
    box(b, eye, 0, 0, s * 0.365, 0.059, 0.17, 0.013, 0.006, 4)
    for (const k of [-1, 1]) {
      box(b, gold, 0, 0.178 * k, s * 0.306, 0.293, 0.123, 0.125, 0.032, 2)
      box(b, carbon, 0.15, 0.178 * k, s * 0.306, 0.012, 0.042, 0.042, 0.005, 1)
      box(b, carbon, -0.15, 0.178 * k, s * 0.306, 0.012, 0.042, 0.042, 0.005, 1)
    }
  }
  pack(bag)
  return bag
}
function helmet(body) {
  const head = group(body, 0, 0.678, 0)
  // A softly squared motorbike helmet with a visor bowed toward the camera.
  const shape = box(head, shell, 0, 0.284, 0, 1.025, 0.842, 0.825, 0.355, 1, 6)
  box(head, carbon, 0, 0.25, 0.17, 1.02, 0.68, 0.65, 0.297, 1, 5)
  const visor = box(head, dark, 0, 0.247, 0.26, 0.973, 0.589, 0.516, 0.244, 3, 6)
  box(head, blue, 0, 0.357, -0.39, 0.485, 0.269, 0.067, 0.033, 0)
  box(head, carbon, 0, 0.37, -0.429, 0.357, 0.127, 0.018, 0.007, 1)
  const meter = group(head),
    error = group(head)
  for (let i = -1; i <= 1; i++)
    box(meter, eye, 0.087 * i, 0.37, -0.441, 0.048, 0.045, 0.007, 0.003, 4).rotation.z = -0.29
  for (const s of [-1, 1])
    for (const tilt of [-1, 1])
      box(error, 0xff6e51, 0.088 * s, 0.375, -0.443, 0.019, 0.096, 0.01, 0.003, 4).rotation.z = (tilt * pi) / 4
  box(error, 0xffbea0, 0, 0.354, -0.443, 0.046, 0.014, 0.01, 0.003, 4)
  const eyes = []
  for (const s of [-1, 1]) {
    const ear = group(head, s * 0.365, 0.592, -0.016)
    ear.rotation.z = -s * 0.19
    const outline = [
      [-0.14, -0.06],
      [-0.047, 0.186],
      [0.01, 0.227],
      [0.063, 0.18],
      [0.144, -0.066],
    ]
    extrude(ear, carbon, 0, 0, 0, outline, 0.105, 0.045, 1)
    extrude(ear, blue, 0, 0.021, 0.077, outline, 0.028, 0.024, 1).scale.set(0.84, 0.91, 1)
    extrude(ear, melon, 0, 0.026, 0.11, outline, 0.012, 0.014, 1).scale.set(0.57, 0.61, 1)
    extrude(ear, lemon, 0, 0.046, 0.131, outline, 0.007, 0.006, 4).scale.set(0.29, 0.32, 1)
    orb(head, carbon, s * 0.496, 0.237, -0.015, 0.106, 0.174, 0.178, 1)
    const disc = cyl(head, gold, s * 0.568, 0.237, -0.013, 0.125, 0.125, 0.055, 2, 28)
    disc.rotation.z = pi / 2
    cyl(head, carbon, s * 0.603, 0.237, -0.013, 0.09, 0.09, 0.022, 1).rotation.z = pi / 2
    cyl(head, eye, s * 0.616, 0.237, -0.013, 0.053, 0.053, 0.009, 4).rotation.z = pi / 2
    const eyePivot = group(head, 0.185 * s, 0.27, 0.523)
    eyePivot.rotation.y = s * 0.08
    const normal = group(eyePivot),
      cross = group(eyePivot)
    capsule(normal, eye, 0, 0, 0, 0.048, 0.178, 4).rotation.z = -0.115
    orb(normal, white, -0.011, 0.049, 0.041, 0.015, 0.02, 0.009, 4)
    for (const a of [-1, 1]) capsule(cross, 0xff8660, 0, 0, 0, 0.023, 0.177, 4).rotation.z = (a * pi) / 4
    eyes.push({ normal, cross })
    for (let i = 0; i < 2; i++) {
      box(
        head,
        pink,
        s * (0.304 + 0.039 * i),
        0.201,
        0.492 - i * 0.014,
        0.018,
        0.047,
        0.018,
        0.009,
        4
      ).rotation.z = -0.38
    }
    tube(
      head,
      0xc8ff93,
      [
        [0, 0.206, 0.523],
        [0.043 * s, 0.17, 0.525],
        [0.086 * s, 0.203, 0.523],
      ],
      0.009,
      4,
      7
    )
    const stripe = box(head, s === -1 ? white : gold, s * 0.383, 0.438, 0.423, 0.042, 0.025, 0.04, 0.012, 2)
    stripe.rotation.z = -0.3
  }
  for (let j = 0; j < 2; j++)
    capsule(
      head,
      0x9aaedb,
      -0.305 + j * 0.063,
      0.415,
      0.469 + j * 0.015,
      0.014,
      0.124 - j * 0.041,
      4
    ).rotation.z = -0.52
  extrude(
    head,
    gold,
    0,
    0.218,
    0.529,
    [
      [-0.028, 0.009],
      [0.026, 0.009],
      [0, -0.015],
    ],
    0.01,
    0.008,
    2
  )
  gemBadge(head, 0, 0.617, 0.299, 0.061, lemon).rotation.x = -0.82
  return { head, eyes, meter, error }
}
export function makeCourier(scene) {
  const root = group(scene)
  const shadow =
    typeof document === 'undefined'
      ? group(root)
      : card(root, softSpot(0x04091f, 0.91), 0, 0.026, 0, 2.25, 1.48, true, true)
  const torso = group(root, 0, 0.87)
  const { head, eyes, meter, error } = helmet(torso)
  // Quilted jacket and a tiny, working indicator on the backpack.
  box(torso, blue, 0, 0.334, 0, 0.566, 0.601, 0.42, 0.188, 0, 4)
  box(torso, carbon, 0, 0.057, 0, 0.55, 0.244, 0.411, 0.115, 0)
  box(torso, dark, 0, 0.128, 0, 0.587, 0.11, 0.439, 0.054, 1)
  box(torso, gold, 0, 0.121, 0.229, 0.172, 0.097, 0.024, 0.011, 2)
  box(torso, shell, 0, 0.121, 0.245, 0.089, 0.052, 0.01, 0.004, 1)
  for (const s of [-1, 1]) {
    box(torso, carbon, 0.199 * s, 0.354, 0.158, 0.076, 0.42, 0.093, 0.035, 0).rotation.z = 0.16 * s
    box(torso, gold, 0.211 * s, 0.307, 0.213, 0.072, 0.068, 0.035, 0.01, 2)
    box(torso, shell, 0.245 * s, 0.098, 0.067, 0.143, 0.142, 0.195, 0.037, 0)
    box(torso, metal, 0.246 * s, 0.126, 0.167, 0.109, 0.045, 0.015, 0.007, 2)
  }
  box(torso, dark, 0, 0.383, 0.21, 0.034, 0.368, 0.017, 0.008, 1)
  box(torso, metal, 0, 0.385, 0.23, 0.052, 0.083, 0.024, 0.01, 2)
  box(torso, carbon, 0, 0.348, -0.195, 0.473, 0.439, 0.24, 0.116, 1)
  box(torso, blue, 0, 0.344, -0.294, 0.41, 0.379, 0.099, 0.048, 1)
  box(torso, shell, 0, 0.347, -0.34, 0.362, 0.313, 0.021, 0.009, 1)
  gemBadge(torso, 0, 0.373, -0.353, 0.114, eye).rotation.y = pi
  for (let i = -1; i <= 1; i++) box(torso, lemon, 0.067 * i, 0.23, -0.353, 0.043, 0.015, 0.009, 0.004, 4)
  // Scarf ring and articulated tails.
  orb(torso, red, 0, 0.608, 0.018, 0.364, 0.134, 0.326, 0)
  orb(torso, melon, 0, 0.632, 0.017, 0.373, 0.119, 0.326, 0).rotation.z = -0.126
  orb(torso, melon, 0.252, 0.624, -0.207, 0.14, 0.117, 0.123, 0)
  const tails = []
  for (const s of [-1, 1]) {
    const a = group(torso, 0.226, 0.637, -0.248)
    const b = group(a, 0, 0, -0.34)
    a.rotation.y = -0.53 + s * 0.25
    box(a, melon, 0, 0, -0.16, 0.157, 0.063, 0.386, 0.029, 0)
    box(b, red, 0, 0, -0.166, 0.149, 0.057, 0.39, 0.023, 0)
    box(b, gold, 0, 0, -0.284, 0.152, 0.062, 0.051, 0.021, 1)
    tails.push({ a, b, s })
  }
  const limbs = []
  for (const s of [-1, 1]) {
    const leg = group(torso, s * 0.151, 0),
      knee = group(leg, 0, -0.378),
      foot = group(knee, 0, -0.316)
    capsule(leg, shell, 0, -0.164, 0, 0.139, 0.598, 0)
    orb(knee, carbon, 0, -0.007, 0.021, 0.14, 0.151, 0.148, 0)
    capsule(knee, carbon, 0, -0.146, 0, 0.115, 0.464, 0)
    box(knee, blue, 0, -0.036, 0.131, 0.198, 0.168, 0.064, 0.031, 1)
    box(knee, melon, 0, -0.036, 0.169, 0.125, 0.043, 0.014, 0.007, 1)
    const shoe = group(foot)
    cyl(shoe, melon, 0, 0.11, 0, 0.139, 0.143, 0.085, 1)
    box(shoe, carbon, 0, 0.005, 0.063, 0.286, 0.231, 0.424, 0.107, 1, 3)
    box(shoe, blue, 0, 0.012, 0.15, 0.291, 0.151, 0.297, 0.067, 1)
    box(shoe, white, 0, -0.083, 0.07, 0.294, 0.093, 0.465, 0.043, 1)
    box(shoe, melon, 0, -0.136, 0.072, 0.286, 0.063, 0.442, 0.03, 1)
    for (let k = 0; k < 3; k++) box(shoe, dark, 0, -0.164, -0.066 + k * 0.137, 0.217, 0.021, 0.06, 0.009, 0)
    box(shoe, gold, 0, 0.017, -0.144, 0.162, 0.066, 0.021, 0.009, 2)
    const arm = group(torso, s * 0.323, 0.496, 0),
      elbow = group(arm, 0, -0.315),
      hand = group(elbow, 0, -0.292, 0)
    capsule(arm, blue, 0, -0.11, 0, 0.134, 0.478, 0)
    cyl(arm, melon, 0, -0.175, 0, 0.138, 0.135, 0.06, 0)
    cyl(arm, gold, 0, -0.208, 0, 0.135, 0.135, 0.017, 1)
    capsule(elbow, shell, 0, -0.104, 0, 0.111, 0.404, 0)
    cyl(elbow, carbon, 0, -0.169, 0, 0.127, 0.129, 0.101, 1)
    cyl(elbow, gold, 0, -0.204, 0, 0.132, 0.129, 0.029, 2)
    orb(hand, white, 0, -0.018, 0, 0.137, 0.15, 0.147, 0)
    orb(hand, white, -0.084 * s, 0.014, 0.097, 0.082, 0.087, 0.079, 0, 14)
    for (let k = -1; k <= 1; k++) orb(hand, white, k * 0.068, -0.086, 0.022, 0.064, 0.078, 0.09, 0, 12)
    orb(hand, melon, 0, -0.035, -0.13, 0.058, 0.045, 0.015, 0, 10)
    for (let k = -1; k <= 1; k++) orb(hand, melon, 0.053 * k, 0.027, -0.132, 0.019, 0.021, 0.009, 0, 10)
    limbs.push({ s, leg, knee, foot, arm, elbow, hand })
  }
  pack(torso)
  const bag = makeBag(limbs[0].hand)
  return { root, torso, head, limbs, eyes, tails, shadow, bag, meter, error }
}

const quat = new T.Quaternion(),
  goal = new T.Quaternion(),
  euler = new T.Euler()
export function resetRig(c) {
  const { root, torso, head, limbs, tails, shadow, bag } = c
  root.visible = true
  root.rotation.set(0, 0, 0)
  root.position.set(0, 0, 0)
  root.scale.setScalar(1)
  torso.position.set(0, 0.87, 0)
  torso.scale.setScalar(1)
  torso.rotation.set(0, 0, 0)
  head.rotation.set(0, 0, 0)
  for (const part of limbs)
    for (const key of ['leg', 'knee', 'foot', 'arm', 'elbow', 'hand']) part[key].rotation.set(0, 0, 0)
  bag.visible = true
  limbs[0].hand.add(bag)
  bag.position.set(0, 0, 0)
  bag.rotation.set(0, 0, 0)
  bag.scale.setScalar(1)
  shadow.visible = true
  shadow.scale.set(2.25, 1.48, 1)
  for (const { a } of tails) a.visible = true
}
function aimBag(c, x, y, z) {
  c.limbs[0].hand.getWorldQuaternion(quat)
  goal.setFromEuler(euler.set(x, y, z, 'ZXY'))
  c.bag.quaternion.copy(quat.invert().multiply(goal))
}
export function expression(c, t, dizzy = false) {
  c.meter.visible = !dizzy
  c.error.visible = dizzy
  for (const { normal, cross } of c.eyes) {
    normal.visible = !dizzy
    cross.visible = dizzy
    normal.scale.y = 1 - 0.93 * Math.pow(Math.max(0, Math.cos(t * 1.69)), 240)
  }
}
export function hero(c, t, win = false) {
  const { root, torso, head, limbs, tails, shadow } = c
  const wave = Math.sin(t * 2.58)
  root.position.set(0.03, 0.03 * wave, 0)
  root.rotation.set(0, -0.5 + 0.04 * Math.sin(t * 1.4), 0)
  shadow.visible = false
  torso.position.y = 0.77 + 0.025 * wave
  torso.rotation.set(0.12, -0.08, -0.18 - 0.028 * wave)
  head.rotation.set(-0.038 + 0.035 * wave, 0.23 + 0.06 * Math.sin(t * 1.8), 0.254, 'YXZ')
  for (const { s, leg, knee, arm, elbow, foot } of limbs) {
    const left = s < 0
    leg.rotation.set(left ? -0.12 : -1.18, 0.05 * s, s * (left ? 0.41 : 0.34), 'ZXY')
    knee.rotation.set(left ? 1.45 + 0.14 * wave : 0.53 + 0.1 * wave, 0, 0)
    foot.rotation.x = left ? 0.18 : -0.17
    arm.rotation.set(left ? -0.33 : 0.34, 0, s * (left ? 0.72 + 0.08 * wave : 1.26 + 0.07 * wave), 'ZXY')
    elbow.rotation.set(left ? -0.63 : -1.15, 0, left ? 0.11 : 0.61 + 0.12 * wave)
    if (win && !left) {
      arm.rotation.z = 2.48 + 0.23 * wave
      elbow.rotation.x = -0.23
    }
  }
  aimBag(c, 0.09, 1.27 + 0.045 * wave, -0.33 + 0.09 * wave)
  for (const { a, b, s } of tails) {
    a.rotation.set(0.36 + s * 0.24 + 0.1 * Math.sin(t * 3), -0.91 + s * 0.21, 0.26)
    b.rotation.set(-0.25 + 0.21 * Math.sin(t * 3.65 + s), -0.24, 0.16)
  }
  expression(c, t)
}
export function chase(c, r, t, elapsed = 0) {
  const { root, torso, head, limbs, tails, shadow } = c
  const f = r.diveDepth,
    orbit = r.ice && r.stage.id === 5,
    ice = r.ice && !r.slide,
    motion = clamp(r.v / 4)
  const swing = Math.sin(r.foot) * motion,
    bob = Math.cos(r.foot * 2) * motion
  const drift = ice ? Math.sin(t * 3.8) : 0
  const loose = r.stumble / 0.4
  root.position.set(r.lane * 1.55, 0, -r.x)
  const hover = orbit ? smooth(-r.iceDistance / 3.5) * (1 - f) : 0
  const coil = r.charge
  const lift = hover * (0.78 + 0.23 * Math.sin(r.t * 7) + 0.2 * coil)
  root.rotation.y = pi + r.lean * 0.61 + drift * 0.24 + Math.sin(loose * pi * 2) * 0.5
  shadow.visible = true
  shadow.scale.set(1.92 + lift, 1.35 + f * 2 + lift, 1)
  shadow.material.opacity = 0.91 - lift * 0.65
  torso.position.y = mix(ice ? 0.79 : 0.855 - 0.052 * bob + 0.009 * Math.cos(t * 3), 0.404, f) + lift
  torso.rotation.set(
    mix(0.06 + 0.19 * motion, -1.56, f),
    0.16 * swing * (1 - f),
    r.lean - drift * 0.11 + hover * 0.23,
    'ZXY'
  )
  head.rotation.set(mix(-0.045 - 0.148 * motion, 0.9, f), -0.08 * swing, 0.05 * swing + 0.13 * drift)
  for (const { s, leg, knee, foot, arm, elbow, hand } of limbs) {
    const a = s * swing
    leg.rotation.set(
      mix(
        ice ? -0.5 - 0.1 * drift * s + hover * (0.32 * s - 0.26 - 0.93 * coil) : 0.96 * a - 0.34 * motion,
        0,
        f
      ),
      0,
      s * mix(0.1 + hover * 0.21 + 0.13 * Math.abs(drift), 0.12, f),
      'ZXY'
    )
    knee.rotation.set(
      mix(ice ? 0.58 + hover * (0.4 + 0.63 * coil) : Math.max(0, -a) * 1.14 + 0.18 * motion, 0.054, f),
      0,
      0
    )
    foot.rotation.set(mix(0.14 * Math.max(-a, 0), -0.16, f), 0, 0)
    arm.rotation.set(
      mix(ice ? -0.1 : -0.77 * a, -0.12, f),
      0,
      s *
        mix(ice ? 1.23 + 0.43 * drift * s + loose * 0.62 - 0.73 * coil : 0.219 + 0.087 * Math.abs(a), 0.37, f),
      'ZXY'
    )
    elbow.rotation.set(mix(ice ? -0.27 : s < 0 ? -0.38 : -1.15, -0.03, f), 0, 0)
    hand.rotation.z = 0
  }
  if (r.phase === 'win') {
    // Coast the last few centimetres, twist toward the reverse camera and punch the air.
    const lift = smooth(elapsed / 0.43),
      celebrate = Math.sin(pi * smooth(elapsed / 0.91))
    root.position.z -= 0.32 * (1 - (1 - clamp(elapsed / 0.83)) ** 3)
    torso.rotation.x += lift * 0.18
    torso.position.y += lift * 0.027
    head.rotation.z -= celebrate * 0.18
    head.rotation.x += lift * 0.17
    limbs[1].arm.rotation.z += celebrate * 1.46
    limbs[1].arm.rotation.x -= celebrate * 0.82
    limbs[1].elbow.rotation.x -= 0.2 * celebrate
    limbs[1].leg.rotation.x += celebrate * 0.31
    limbs[1].knee.rotation.x -= celebrate * 0.34
  }
  // Carry the briefcase level in world space. As the runner lies down, the case rolls flat.
  aimBag(c, mix(-0.13 * swing, 1.53, f), pi - 0.18, mix(0.16, 0.08, f))
  for (const { a, b, s } of tails) {
    a.rotation.set(
      mix(0.18 * motion + 0.14 * Math.sin(t * 8 + s) - 0.35 * (1 - motion), -1.21, f),
      -0.32 + s * 0.18,
      0.047 * swing
    )
    b.rotation.set(0.19 * Math.sin(t * 11 + s) - 0.65 * (1 - motion), -0.17, 0.13)
  }
  expression(c, t)
}
