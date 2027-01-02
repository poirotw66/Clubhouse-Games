import { T, pi, tau, group, box, cyl, ring, extrude, pack, tint, texture } from './art.mjs'
import { crystal } from './courier.mjs'
import { randStream } from './stages.mjs'
const ink = '#081132',
  cream = '#fffbda'
function shape(c, pts, fill) {
  c.beginPath()
  for (const pt of pts) c.lineTo(...pt)
  c.closePath()
  c.fillStyle = fill
  c.fill()
}
function radial(c, x, y, r, colors) {
  const fill = c.createRadialGradient(x, y, 0, x, y, r)
  colors.forEach((col, i) => fill.addColorStop(i / (colors.length - 1), col))
  c.fillStyle = fill
  c.fillRect(x - r, y - r, r * 2, r * 2)
}
function disc(c, x, y, r, col) {
  c.beginPath()
  c.arc(x, y, r, 0, tau)
  c.fillStyle = col
  c.fill()
}
function sparkle(c, x, y, r, fill) {
  shape(
    c,
    [
      [x - r, y],
      [x - r * 0.19, y - r * 0.18],
      [x, y - r * 1.4],
      [x + r * 0.21, y - r * 0.2],
      [x + r, y],
      [x + r * 0.17, y + r * 0.21],
      [x, y + 1.4 * r],
      [x - r * 0.16, y + 0.2 * r],
    ],
    fill
  )
}
function citySky(c, w, h, portrait) {
  const rand = randStream(32927)
  const mx = w * (portrait ? 0.58 : 0.723),
    my = h * (portrait ? 0.28 : 0.444),
    r = Math.min(h * (portrait ? 0.239 : 0.339), w * 0.359)
  const sky = c.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, '#080f36')
  sky.addColorStop(0.29, '#202f87')
  sky.addColorStop(0.6, '#3f49ae')
  sky.addColorStop(0.81, '#f15e91')
  sky.addColorStop(1, '#180c43')
  c.fillStyle = sky
  c.fillRect(0, 0, w, h)
  radial(c, mx, my, r * 2.1, ['#1fceff', '#1585ff8c', '#4036dc00'])
  // Halftone upper corners and a burst around the stage moon.
  for (let i = 0; i < 102; i++) {
    const a = rand() * tau,
      r0 = r * (1 + rand() * 1.2),
      f = 0.005 + rand() * 0.032
    const ray = (r, a) => [mx + r * Math.cos(a), my + r * Math.sin(a)]
    shape(c, [ray(r0, a), ray(w * 2.4, a - f), ray(w * 2.4, a + f)], i % 2 ? '#769bff19' : '#12184924')
  }
  for (let i = 0; i < 255; i++) {
    const x = rand() * w,
      y = rand() * h * 0.76
    if (i % 15) disc(c, x, y, 0.6 + rand() * 1.5, '#ffffffaa')
    else sparkle(c, x, y, 2 + rand() * 8, cream)
  }
  radial(c, mx, my, r * 1.49, ['#ffe274ca', '#ffe37acd', '#ffd67b00'])
  const moon = c.createLinearGradient(mx, my - r, mx, my + r)
  moon.addColorStop(0, '#fffcc5')
  moon.addColorStop(0.44, '#ffdb62')
  moon.addColorStop(1, '#ff713d')
  disc(c, mx, my, r, moon)
  c.save()
  c.clip()
  for (let y = -r; y < r; y += 13)
    for (let x = -r; x < r; x += 13) disc(c, mx + x, my + y, Math.max(0.1, (r + y) * 0.007), '#ff550f33')
  for (let i = 0; i < 19; i++) {
    const y = my + r * (i * 0.102 - 0.7),
      x = mx + r * (rand() * 2 - 0.7)
    c.fillStyle = '#fffede33'
    c.fillRect(x, y, r * rand(), rand() * 7 + 1)
  }
  c.restore()
  // Searchlights through staggered silhouettes.
  for (let j = 0; j < 6; j++) {
    const x = rand() * w,
      z = x + (rand() - 0.5) * w * 0.91
    const beam = c.createLinearGradient(0, h * 0.92, 0, 0)
    beam.addColorStop(0, '#86e8ff9a')
    beam.addColorStop(1, '#65bcff00')
    shape(
      c,
      [
        [x - 6, h * 0.96],
        [x + 8, h * 0.96],
        [z + 130, 0],
        [z - 180, 0],
      ],
      beam
    )
  }
  for (let layer = 0; layer < 3; layer++) {
    let x = -45
    while (x < w) {
      const bw = 45 + rand() * 92 + layer * 15
      const dist = Math.abs(x + bw * 0.5 - mx) / w
      const top = h * (0.57 + layer * 0.123 + rand() * 0.22 - 0.42 * dist)
      const face = ['#443a92', '#242367', '#0b143b'][layer]
      const edge = ['#6757bf', '#373996', '#253275'][layer]
      c.fillStyle = face
      c.fillRect(x, top, bw, h - top)
      c.fillStyle = edge
      c.fillRect(x, top, bw * 0.19, h - top)
      c.fillRect(x, top - 3, bw, 6)
      if (rand() > 0.55) {
        c.fillStyle = face
        c.fillRect(x + bw * 0.16, top - 22, bw * 0.69, 26)
        c.fillRect(x + bw * 0.34, top - 46, bw * 0.28, 34)
        c.fillRect(x + bw * 0.45, top - 92, 3, 54)
        disc(c, x + bw * 0.45, top - 92, 4, '#ff6684')
      }
      const col = ['#ffdb82', '#73f8fc', '#ff638c', '#979aff'][Math.floor(rand() * 4)]
      for (let j = top + 12; j < h; j += 13 + layer * 3)
        for (let u = x + bw * 0.24; u < x + bw - 8; u += 12 + layer * 4) {
          if (rand() > 0.52) continue
          c.fillStyle = col + (rand() > 0.52 ? 'bb' : '50')
          c.fillRect(u, j, 6 + layer * 3, 5 + layer)
        }
      x += bw + rand() * 14
    }
  }
  // Foreground diagonals and screened ink.
  for (let i = 0; i < 26; i++) {
    const x = rand() * w,
      y = rand() * h
    if (x > mx - r * 1.16 && x < mx + r * 1.16 && y > my - r * 1.15 && y < my + r * 1.15) continue
    const l = 36 + rand() * 192
    shape(
      c,
      [
        [x, y],
        [x + l, y - l * 0.37],
        [x + 5, y + rand() * 6],
      ],
      i % 2 ? '#c9efff94' : '#347cffa3'
    )
  }
  for (let y = 0; y < h; y += 14)
    for (let x = 0; x < w; x += 14) {
      const f = Math.max(0.05, 1 - Math.min(y / h, (h - y) / h) * 4)
      if (f > 0.06) disc(c, x + (y % 28 ? 6 : 0), y, f * 3.75, '#070c323e')
    }
}
function coin(p) {
  const o = group(p)
  const c = group(o)
  cyl(c, 0xee8624, 0, 0, 0, 0.211, 0.211, 0.064, 2, 28).rotation.x = pi * 0.5
  for (let i = 0; i < 20; i++) {
    const a = (i * pi) / 10
    box(c, 0xffcb43, 0.208 * Math.sin(a), 0.208 * Math.cos(a), 0, 0.024, 0.018, 0.056, 0.004, 1, 1).rotation.z =
      -a
  }
  for (const s of [-1, 1]) {
    ring(c, 0xffe167, 0, 0, s * 0.027, 0.183, 0.026, 2)
    cyl(c, 0xffb71c, 0, 0, s * 0.033, 0.157, 0.157, 0.008, 1, 24).rotation.x = pi * 0.5
    extrude(
      c,
      0xffec7b,
      0,
      0,
      s * 0.051,
      [
        [0, -0.113],
        [0.096, 0],
        [0, 0.113],
        [-0.096, 0],
      ],
      0.017,
      0.007,
      2
    )
  }
  pack(o)
  return o
}
export function poster(scene) {
  const root = group(scene),
    assets = [],
    maps = new Map()
  const configs = [
    // x,y,z,scale,phase,type
    [-1.23, 0.72, -0.24, 0.71, 0.94, 0],
    [1.15, 0.24, -0.11, 0.82, 1.13, 0],
    [-1.09, -0.8, 0.04, 0.69, 1.71, 0],
    [1.06, -0.95, -0.4, 0.43, 2.79, 0],
    [0.81, 0.89, -0.11, 0.145, 0, 1],
    [-1.41, -0.31, -0.27, 0.105, 1, 1],
    [1.39, -0.47, -0.17, 0.094, 2, 1],
  ]
  for (const [x, y, z, s, i, kind] of configs) {
    const o = kind ? crystal(root, s) : coin(root)
    o.scale.setScalar(s)
    assets.push({ x, y, z, i, kind, o })
  }
  function show(mobile) {
    tint(0xfa5832, 0x244492)
    if (!maps.has(mobile))
      maps.set(
        mobile,
        mobile
          ? texture(1080, 1960, (c, w, h) => citySky(c, w, h, true))
          : texture(1920, 1080, (c, w, h) => citySky(c, w, h, false))
      )
    scene.background = maps.get(mobile)
    root.visible = true
  }
  function animate(t) {
    for (const { x, y, z, i, kind, o } of assets) {
      o.position.set(x + 0.05 * Math.sin(t + i), 1.13 + y + 0.081 * Math.sin(t * 2 + i * 4), z)
      o.rotation.set(
        0.42 * Math.sin(t + i * 6),
        kind ? t + i : 0.62 * Math.sin(1.23 * t + i) + 0.42,
        0.63 * Math.cos(t + i * 2)
      )
    }
  }
  return { show, animate, hide: () => (root.visible = false) }
}
