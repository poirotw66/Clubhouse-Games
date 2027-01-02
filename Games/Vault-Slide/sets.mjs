import {
  T,
  pi,
  tau,
  V,
  mesh,
  group,
  box,
  orb,
  ring,
  cyl,
  card,
  tube,
  pack,
  softSpot,
  texture,
  disposeSet,
  tint,
  batchCards,
} from './art.mjs'
import { stages, randStream, clamp, mix, id2 } from './stages.mjs'
import { laneOffset } from './race.mjs'
const ink = 0x11172c,
  brass = 0xc98232,
  gold = 0xffce6e,
  cream = 0xfff1c4,
  blue = 0x434c77,
  cyan = 0x70f9ff,
  mint = 0xbfff4a,
  coral = 0xff4c41
const palettes = [
  { sky: ['#080e23', '#133247', '#4c6570'], fog: 0x223145, edge: gold, foam: 0xffdf93, rail: 0x184157 },
  { sky: ['#194ea3', '#7be1fa', '#f9feff'], fog: 0x599bc3, edge: cyan, foam: 0xa0eafa, rail: 0x9ecde1 },
  { sky: ['#180e26', '#922728', '#ff7432'], fog: 0x66263b, edge: 0xff7d26, foam: 0xffaf79, rail: 0x70313b },
  { sky: ['#150f3e', '#713ba2', '#ff478c'], fog: 0x533078, edge: 0xfb54ec, foam: 0xffb5e4, rail: 0x342467 },
  { sky: ['#040619', '#22165d', '#9c72e9'], fog: 0x252657, edge: 0x93ccff, foam: 0xd8c4ff, rail: 0xc9d8f6 },
]
const hex = (c) => '#' + c.toString(16).padStart(6, '0')
function grad(c, x, y, a, b, colors) {
  const g = c.createLinearGradient(x, y, a, b)
  colors.forEach((col, i) => g.addColorStop(i / (colors.length - 1), col))
  return g
}
function line(c, x, y, a, b, w, col) {
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(a, b)
  c.lineWidth = w
  c.strokeStyle = col
  c.stroke()
}
function path(c, pts, col) {
  c.beginPath()
  for (const [x, y] of pts) c.lineTo(x, y)
  c.closePath()
  c.fillStyle = col
  c.fill()
}
function sky(stage, p) {
  return texture(1536, 896, (c, w, h) => {
    const rand = randStream(812)
    c.fillStyle = grad(c, 0, 0, 0, h * 0.82, p.sky)
    c.fillRect(0, 0, w, h)
    if (stage.id === 4 || stage.id === 5) {
      for (let i = 0; i < 930; i++) {
        c.fillStyle = 'rgba(255,255,245,' + (rand() * 0.78 + 0.15) + ')'
        const r = rand() ** 4 * 2 + 0.65
        c.fillRect(rand() * w, rand() * h, r, r)
      }
      if (stage.id === 4) {
        const x = 1034,
          y = 281
        const g = c.createRadialGradient(x, y, 38, x, y, 302)
        g.addColorStop(0, '#ffc39cbe')
        g.addColorStop(1, '#fa498e00')
        c.fillStyle = g
        c.fillRect(x - 320, y - 320, 640, 640)
        c.fillStyle = grad(c, 0, y - 114, 0, y + 114, ['#ffe7b5', '#ff639a'])
        c.beginPath()
        c.arc(x, y, 114, 0, tau)
        c.fill()
        for (let i = 0; i < 7; i++)
          line(c, x - 110, y + 10 + i * 17, x + 110, y + 10 + i * 17, i + 1, '#96419999')
      } else {
        // Starfield and atmospheric limb of a ringed planet, well above the playable lanes.
        c.save()
        c.translate(965, 268)
        c.rotate(-0.26)
        c.beginPath()
        c.ellipse(0, 0, 470, 70, 0, 0, tau)
        c.strokeStyle = '#7788eaa3'
        c.lineWidth = 28
        c.stroke()
        const g = c.createRadialGradient(-149, -130, 10, 0, 0, 223)
        for (const [at, col] of [
          [0, '#82f9ff'],
          [0.34, '#4675ed'],
          [0.79, '#2c2468'],
          [0.94, '#311e65'],
          [1, '#9b88ff'],
        ])
          g.addColorStop(at, col)
        c.fillStyle = g
        c.beginPath()
        c.arc(0, 0, 218, 0, tau)
        c.fill()
        c.save()
        c.clip()
        for (let i = 0; i < 64; i++) {
          const y = rand() * 420 - 230
          c.strokeStyle = i % 3 ? '#c7c2ff17' : '#1514632a'
          c.lineWidth = rand() * 12
          c.beginPath()
          c.moveTo(-216, y)
          c.quadraticCurveTo(0, y + 54, 222, y - 60)
          c.stroke()
        }
        c.restore()
        for (let i = 0; i < 9; i++) {
          c.beginPath()
          c.ellipse(0, 0, 456 + 7 * i, 64 + 4 * i, 0, 0, pi)
          c.strokeStyle = i % 2 ? '#ffe1ff92' : '#ab84fccc'
          c.lineWidth = i === 1 ? 8 : 2
          c.stroke()
        }
        c.restore()
      }
    }
  })
}
function floorTex(id, ice = false) {
  return texture(1024, 1024, (c, w, h) => {
    const rand = randStream(8923 + id)
    const orbital = id === 5 && ice
    const base = [
      ['#082333', '#275462', '#336270', '#26505d', '#082333'],
      ['#2c68a5', '#549dd2', '#81c2e5', '#4c91c8', '#275997'],
      ['#341e30', '#524250', '#65505b', '#524250', '#341e30'],
      ['#180e35', '#462a61', '#573564', '#43275e', '#181037'],
      ['#282452', '#576192', '#858cb2', '#5c649b', '#221c54'],
    ][id - 1]
    c.fillStyle = grad(
      c,
      0,
      0,
      w,
      0,
      orbital
        ? ['#120b49', '#39237b', '#6b40ae', '#39237b', '#120b49']
        : ice
          ? ['#227fb3', '#86eaff', '#cfedff', '#78cfff', '#2d8dcc']
          : base
    )
    c.fillRect(0, 0, w, h)
    const accent = ['#ffc266', '#96efff', '#ff983e', '#ff68dc', '#90f5ff'][id - 1]
    if (id === 1 || (ice && !orbital)) {
      c.save()
      c.globalAlpha = 0.15
      for (let i = 0; i < 34; i++) {
        const x = rand() * 1300 - 260,
          y = rand() * h
        c.beginPath()
        c.moveTo(x, y)
        for (let j = 0; j < 12; j++) c.lineTo(x + j * 22 + rand() * 21, y + j * 23 + rand() * 28)
        c.strokeStyle = ice ? '#eefaff' : '#87c3bf'
        c.lineWidth = rand() * 2.1
        c.stroke()
      }
      c.restore()
    }
    const step = id === 1 ? 256 : 512
    for (let i = 0; i <= 1024; i += step) {
      line(c, i, 0, i, h, 3, '#070d2859')
      line(c, i + 2, 0, i + 2, h, 1, '#ffffff4a')
      line(c, 0, i, w, i, 3, '#090e2694')
      line(c, 0, i + 2, w, i + 2, 1, '#ffffff64')
      for (let j = 0; j <= 1024; j += step) {
        if (id === 1) {
          path(
            c,
            [
              [i - 13, j],
              [i, j - 13],
              [i + 13, j],
              [i, j + 13],
            ],
            '#ce9f61'
          )
          path(
            c,
            [
              [i - 7, j],
              [i, j - 7],
              [i + 7, j],
              [i, j + 7],
            ],
            '#244955'
          )
        } else if (!ice) {
          for (const k of [-1, 1])
            for (const v of [-1, 1]) {
              c.fillStyle = '#11142d80'
              c.beginPath()
              c.arc(i + 11 * k, j + 11 * v, 4.3, 0, tau)
              c.fill()
            }
        }
      }
    }
    for (let s = 0; s < 2; s++) {
      c.save()
      if (s) {
        c.translate(w, 0)
        c.scale(-1, 1)
      }
      c.fillStyle = '#080d2782'
      c.fillRect(0, 0, 102, h)
      line(c, 39, 0, 39, h, 8, accent)
      line(c, 96, 0, 96, h, 3, accent)
      line(c, 120, 0, 120, h, 2, '#ffffff6b')
      if (id === 1) {
        for (let y = 0; y < h; y += 128) {
          line(c, 45, y, 95, y + 64, 3, accent)
          line(c, 95, y + 64, 45, y + 128, 3, accent)
          line(c, 95, y, 45, y + 64, 3, accent)
          line(c, 45, y + 64, 95, y + 128, 3, accent)
        }
      } else {
        for (let y = 0; y < h; y += 64)
          path(
            c,
            [
              [55, y],
              [85, y - 27],
              [85, y - 4],
              [55, y + 23],
            ],
            accent
          )
      }
      const glow = grad(c, 0, 0, 340, 0, [accent + '58', accent + '00'])
      c.fillStyle = glow
      c.fillRect(0, 0, 340, 1024)
      c.restore()
    }
    if (id === 3)
      for (let y = 60; y < 1000; y += 81)
        for (let x = 160; x < 900; x += 680) {
          line(c, x - 20, y, x + 20, y, 11, '#271829')
          line(c, x - 18, y, x + 18, y, 4, '#ff8146')
        }
    if (orbital) {
      c.shadowColor = '#bd5dff'
      c.shadowBlur = 13
      for (let i = 0; i <= 1024; i += 64) {
        line(c, i, 0, i, h, 1.6, '#e6afff6b')
        line(c, 0, i, w, i, 1.6, '#c28aff77')
      }
      for (const x of [270, 754]) {
        for (let y = 84; y < 949; y += 340) {
          for (let i = 0; i < 2; i++) {
            const yy = y + i * 52
            path(
              c,
              [
                [x - 99, yy + 49],
                [x, yy],
                [x + 99, yy + 49],
                [x + 99, yy + 80],
                [x, yy + 31],
                [x - 99, yy + 80],
              ],
              i ? '#e7bbff80' : '#fce7ffbd'
            )
          }
        }
      }
      c.shadowBlur = 0
    } else if (ice) {
      for (let y = 130; y < 900; y += 288) {
        path(
          c,
          [
            [372, y + 80],
            [512, y],
            [652, y + 80],
            [652, y + 128],
            [512, y + 48],
            [372, y + 128],
          ],
          '#ffffff93'
        )
      }
    }
    for (let i = 0; i < 7600; i++) {
      c.fillStyle = i % 3 ? '#ffffff10' : '#19162a19'
      c.fillRect(rand() * 1024, rand() * 1024, rand() * 3 + 1, rand() * 2 + 1)
    }
  })
}
function labelMap(text, fg, bg, scale = 1) {
  return texture(512, 128, (c) => {
    c.fillStyle = bg
    c.fillRect(0, 0, 512, 128)
    c.fillStyle = fg
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = '900 ' + 92 * scale + 'px Arial, "Microsoft JhengHei", sans-serif'
    c.fillText(text, 256, 69, 470)
  })
}
const regularSign = (p, txt, x, y, z, w, h, fg, bg, size) => card(p, labelMap(txt, fg, bg, size), x, y, z, w, h)
function wall(root, x, y, z, w, h, d, c) {
  return box(root, c, x, y, z, w, h, d, 0, 5)
}
function light(root, x, y, z, w, h, d, c) {
  return box(root, c, x, y, z, w, h, d, 0, 4)
}
function bank(set) {
  const { env, stage, rand, spots } = set
  const length = stage.length + 25
  wall(env, 0, 5.96, -stage.length / 2, 8, 0.24, length, 0x11213a)
  const safe = texture(768, 768, (c, w, h) => {
    c.fillStyle = '#112535'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 7; j++) {
        const x = i * 192,
          y = j * 110
        c.fillStyle = grad(c, x, y, x, y + 108, ['#75919c', '#365269', '#22394d'])
        c.fillRect(x + 3, y + 3, 185, 104)
        c.strokeStyle = '#c5ae6e'
        c.lineWidth = 2
        c.strokeRect(x + 12, y + 12, 168, 86)
        c.fillStyle = '#ffe995'
        c.fillRect(x + 61, y + 40, 68, 25)
        c.fillStyle = '#2c2530'
        c.fillRect(x + 75, y + 50, 40, 6)
        c.beginPath()
        c.arc(x + 152, y + 51, 9, 0, tau)
        c.fill()
      }
  })
  const safeM = new T.MeshBasicMaterial({ map: safe })
  for (let z = 6; z > -stage.length - 10; z -= 4.6) {
    for (const s of [-1, 1]) {
      wall(env, s * 3.92, 2.95, z, 0.32, 5.96, 4.61, 0x152f46)
      wall(env, s * 3.67, 0.49, z, 0.36, 0.94, 4.6, 0x12344b)
      const o = card(env, safeM, s * 3.724, 2.69, z, 3.69, 3.36)
      o.rotation.y = (-s * pi) / 2
      wall(env, s * 3.54, 2.86, z + 2.24, 0.72, 5.7, 0.61, 0x115765)
      for (const r of [-0.18, 0, 0.18]) light(env, s * 3.153, 2.88, z + 2.24 + r, 0.032, 4.45, 0.047, gold)
      for (const y of [0.12, 0.73, 0.91, 4.53, 5.56]) {
        wall(env, s * 3.49, y, z + 2.24, 0.91, 0.18, 0.79, brass)
        light(env, s * 3.19, y + 0.08, z + 2.24, 0.41, 0.038, 0.82, gold)
      }
      for (const y of [0.87, 4.51, 5.64]) light(env, s * 3.46, y, z, 0.21, 0.06, 4.6, gold)
      wall(env, s * 2.94, 5.05, z + 2.24, 0.3, 2, 0.71, brass).rotation.z = -s * 0.75
      light(env, s * 2.89, 5.05, z + 2.63, 0.14, 2, 0.02, cream).rotation.z = -s * 0.75
      light(env, s * 1.26, 5.79, z, 0.1, 0.06, 4.6, gold)
      for (let j = 0; j < 6; j++)
        for (let k = 0; k <= 2 - (j % 3); k++) {
          const x = s * (2.97 + 0.08 * rand()),
            zz = z + 0.46 * j - 1.07
          box(env, 0xffbc3a, x, k * 0.166 + 0.102, zz, 0.47, 0.176, 0.312, 0.018, 2, 1).rotation.y =
            rand() * 0.38
        }
      card(env, spots.hot, s * 2.56, 0.011, z, 2.53, 4.6, true, true)
    }
    for (const w of [1.56, 2.16]) {
      const r = ring(env, w > 2 ? brass : gold, 0, 5.56, z, w * 0.5, 0.046, 4, 20)
      r.rotation.x = pi / 2
    }
    cyl(env, cream, 0, 5.66, z, 0.76, 0.72, 0.125, 4)
    for (let i = 0; i < 10; i++)
      cyl(
        env,
        gold,
        0.77 * Math.sin((tau * i) / 10),
        5.47,
        z + 0.77 * Math.cos((tau * i) / 10),
        0.037,
        0.037,
        0.27,
        2,
        6
      )
    card(env, spots.soft, 0, 0.022, z, 4.54, 3.11, true, true)
  }
}

function freezer(set) {
  const { stage, rand, env, spots, anim } = set
  for (let z = 6; z > -stage.length - 8; z -= 5) {
    for (const s of [-1, 1]) {
      wall(env, s * 4.36, 2.1, z, 0.28, 4.35, 5.01, 0x6eaccd)
      for (let i = 0; i < 4; i++) {
        const x = s * (3.35 + rand() * 0.69)
        const ice = cyl(env, i % 2 ? 0x83dafa : 0x6abaf3, x, 0.22, z - 2 + i, 0.15, 0.65, 2 + rand() * 2, 2, 5)
        ice.rotation.z = -s * (0.14 + rand() * 0.4)
        orb(env, 0xeafcff, x, 0.04, z - 2 + i, 0.78, 0.44, 0.99, 0, 10)
      }
      wall(env, s * 3.55, 2.46, z + 2, 0.53, 4.96, 0.56, 0xc2d9e3)
      light(env, s * 3.26, 2.63, z + 2, 0.06, 3.87, 0.155, 0xe4ffff)
      wall(env, s * 2.78, 4.65, z + 2, 0.62, 2.42, 0.53, 0x599cc6).rotation.z = -s * 0.87
      const unit = group(env, s * 3.86, 2.78, z - 0.32)
      unit.rotation.y = (-s * pi) / 2
      cyl(unit, ink, 0, 0, 0, 1.07, 1.07, 0.26, 5, 32).rotation.x = pi / 2
      ring(unit, 0xccecff, 0, 0, 0.13, 1.02, 0.127, 2)
      ring(unit, cyan, 0, 0, 0.202, 0.857, 0.035, 4)
      const fan = group(unit, 0, 0, 0.192)
      for (let i = 0; i < 6; i++) {
        const a = (i * pi) / 3
        box(
          fan,
          0x4d88ab,
          0.5 * Math.cos(a),
          0.5 * Math.sin(a),
          0,
          0.686,
          0.24,
          0.078,
          0.036,
          1,
          1
        ).rotation.z = a + 0.28
      }
      cyl(unit, 0xa4d4de, 0, 0, 0.268, 0.19, 0.19, 0.15, 2).rotation.x = pi / 2
      anim.push((t) => (fan.rotation.z = t * s * 2.85))
      for (let i = 0; i < 7; i++)
        cyl(
          env,
          0xc6f9ff,
          s * (2.35 + rand()),
          4.65,
          z + rand() * 4 - 2,
          0.148,
          0.006,
          0.51 + rand() * 1.66,
          2,
          6
        )
      wall(env, s * 3.46, 4.97, z, 0.53, 0.19, 5.02, 0xa3d4ff)
      light(env, s * 2.99, 0.21, z, 0.05, 0.08, 5.02, cyan)
      card(env, spots.hot, s * 2.15, 0.013, z, 2.54, 4.5, true, true)
    }
    wall(env, 0, 5.32, z + 2, 5.13, 0.26, 0.59, 0xd3e7fa)
    light(env, 0, 5.177, z + 2, 3.63, 0.05, 0.29, 0xeaffff)
  }
}
function furnace(set) {
  const { stage, rand, env, spots, anim } = set
  const fire = texture(256, 512, (c, w, h) => {
    c.fillStyle = grad(c, 0, 0, w, 0, ['#ed4318', '#ffa22a', '#f04318'])
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 140; i++) {
      const x = rand() * w,
        y = rand() * h
      c.fillStyle = i % 3 ? '#81193375' : '#ffe742bf'
      c.beginPath()
      c.ellipse(x, y, rand() * 13, rand() * 35, 0.3, 0, tau)
      c.fill()
    }
  })
  fire.wrapT = T.RepeatWrapping
  fire.repeat.y = 12
  anim.push((t) => (fire.offset.y = -t * 0.23))
  const fireM = new T.MeshBasicMaterial({ map: fire })
  for (const s of [-1, 1]) {
    card(env, fireM, s * 5.56, -0.58, -21, 6.4, 76, false, true)
    for (let k = 0; k < 2; k++) {
      const pipe = cyl(
        env,
        k === 1 ? 0xc85932 : 0x733247,
        s * (4.41 + k * 0.75),
        3.94 + k * 0.83,
        -22,
        0.26,
        0.26,
        78,
        5,
        12
      )
      pipe.rotation.x = pi / 2
    }
  }
  for (let z = 8; z > -stage.length - 12; z -= 4.7) {
    for (const s of [-1, 1]) {
      const x = s * 3.9
      wall(env, s * 7.9, 3.45, z, 0.36, 11.3, 4.72, 0x341f3c)
      wall(env, x, 2.77, z, 0.41, 6.65, 0.52, 0x431c28)
      for (const l of [-1, 1]) wall(env, x, 2.88, z + l * 0.276, 0.62, 7.2, 0.088, 0x9d3924)
      wall(env, x, 2.74, z + 2.31, 0.22, 6.73, 0.235, 0x9e4933).rotation.x = 0.752
      cyl(env, 0x371e32, s * 5.75, 1.12, z, 0.82, 0.82, 4.76, 5, 12)
      for (let i = 0; i < 4; i++) {
        cyl(env, 0xff681c, s * 5.75, i * 0.67, z, 0.842, 0.842, 0.205, 4, 12)
        cyl(env, 0x632338, s * 5.75, i * 0.67 + 0.22, z, 0.956, 0.956, 0.24, 5, 12)
      }
      light(env, s * 3.66, 2.34, z, 0.13, 2.73, 0.12, 0xff9b3d)
      for (const y of [0.11, 0.68]) wall(env, s * 2.94, y, z, 0.12, 0.093, 4.71, 0xac632e)
      for (const j of [-1, 1]) wall(env, s * 2.94, 0.37, z + j * 1.16, 0.135, 0.79, 0.13, 0xffbd47)
      light(env, s * 2.77, 0.082, z, 0.078, 0.11, 4.71, 0xff7028)
      wall(env, s * 3.09, 4.96, z, 0.47, 3.13, 0.65, 0x882d24).rotation.z = -s * 0.65
      card(env, spots.hot, s * 2.56, 0.017, z, 2.6, 4.6, true, true)
    }
    wall(env, 0, 5.94, z, 6.9, 0.42, 0.68, 0x552437)
    light(env, 0, 5.69, z, 3, 0.12, 0.32, 0xffc44d)
  }
}
function city(set) {
  const { stage, rand, env, spots, anim } = set
  const ads = ['貓', '大吉', '拉麵', '逃', '夜貓', '開運', '招財', '霓虹', '滿分']
  const inks = [0x5efffc, 0xff55c9, 0xffd858, 0xfe505e]
  const windows = Array.from(
    { length: 4 },
    (_, j) =>
      new T.MeshBasicMaterial({
        map: texture(256, 512, (c, w, h) => {
          c.fillStyle = ['#25225a', '#321949', '#202553', '#482463'][j]
          c.fillRect(0, 0, w, h)
          for (let i = 0; i < 12; i++)
            for (let k = 0; k < 26; k++) {
              c.fillStyle = rand() < 0.42 ? hex(inks[j]) + '8a' : '#0b103b66'
              c.fillRect(i * 21 + 3, k * 20, 14, 9)
            }
        }),
      })
  )
  for (const s of [-1, 1]) {
    for (let i = 0; i < 27; i++) {
      const x = s * (8.3 + rand() * 14),
        y = rand() * 8 - 3.5,
        z = 7 - i * 2.8
      wall(env, x, y - 7, z, 4, 14, 4.07, 0x312143)
      card(env, windows[i % 4], x, y - 6.98, z + 2.04, 4, 14)
      card(env, windows[(i + 1) % 4], x - 2.01 * s, y - 6.98, z, 4.07, 14).rotation.y = (-s * pi) / 2
      if (i % 3 === 1) {
        light(env, x, y + 0.89, z, 0.046, 2.6, 0.046, 0xff48af)
        orb(env, 0xff517f, x, y + 2.2, z, 0.154, 0.154, 0.154, 4, 8)
      }
    }
  }
  let ix = 0
  for (let z = 4; z > -stage.length - 8; z -= 6) {
    for (const s of [-1, 1]) {
      const clr = inks[ix % 4]
      const q = group(env, 4.44 * s, 2.72, z)
      q.rotation.y = -s * 0.64
      const msg = ads[ix++ % ads.length]
      wall(q, 0, 0, 0, 1.55, 3.68, 0.33, 0x221d40)
      for (const d of [-1, 1]) {
        light(q, 0.683 * d, 0, 0.176, 0.048, 3.38, 0.058, clr)
        light(q, 0, d * 1.68, 0.176, 1.387, 0.071, 0.058, clr)
      }
      card(
        q,
        texture(192, 448, (c, w, h) => {
          c.fillStyle = hex(clr)
          c.shadowColor = hex(clr)
          c.shadowBlur = 14
          c.font = '900 155px "Noto Sans TC","Microsoft JhengHei",sans-serif'
          c.textAlign = 'center'
          c.textBaseline = 'middle'
          for (let i = 0; i < msg.length; i++) c.fillText(msg[i], 96, msg.length === 1 ? 222 : 115 + i * 201)
        }),
        0,
        0,
        0.21,
        1.26,
        3.25,
        true
      )
      wall(env, s * 3.65, 1.12, z, 0.115, 2.3, 0.137, ink)
      wall(env, s * 3.48, 0.12, z, 0.22, 0.33, 6.01, 0x332357)
      light(env, s * 3.39, 0.33, z, 0.062, 0.073, 6.01, clr)
      light(env, s * 3.57, 0.95, z, 0.049, 0.049, 6.01, clr)
      tube(
        env,
        ink,
        [
          [3.87 * s, 3.82, z],
          [3.67 * s, 2.93, z - 3],
          [3.87 * s, 3.82, z - 6],
        ],
        0.024,
        5,
        12
      )
      for (let i = 0; i < 4; i++) {
        const lamp = group(env, 3.73 * s, 3.06 - Math.sin((i * pi) / 4) * 0.57, z - i * 1.5)
        orb(lamp, i % 2 ? 0xff4b62 : 0xffaa55, 0, 0, 0, 0.205, 0.288, 0.205, 0, 16)
        for (const h of [-0.14, 0, 0.14])
          cyl(lamp, i % 2 ? 0xde3643 : 0xeb8744, 0, h, 0, h ? 0.181 : 0.205, h ? 0.181 : 0.205, 0.017, 0, 16)
        cyl(lamp, 0xffbf56, 0, -0.347, 0, 0.014, 0.026, 0.108, 2, 8)
        for (const k of [-1, 1]) cyl(lamp, ink, 0, k * 0.245, 0, 0.119, 0.119, 0.082, 5, 10)
        anim.push((t) => (lamp.rotation.x = 0.13 * Math.cos(t * 3 + i)))
      }
      card(env, spots.hot, s * 2.74, 0.015, z, 2.76, 5.86, true, true)
    }
  }
}
function orbit(set) {
  const { stage, rand, env, anim } = set
  // Pulsing, segmented rising rings mark the part of the runway with no gravity.
  for (let i = 0; i < 5; i++) {
    const portal = group(env, 0, 1.64, -stage.iceAt - i * 3.45)
    ring(portal, 0xe192ff, 0, 0, 0, 4.21, 0.053, 4, 56)
    for (let j = 0; j < 8; j++) {
      const a = (j * pi) / 4
      const spark = light(portal, 4.21 * Math.cos(a), 4.21 * Math.sin(a), 0, 0.18, 0.52, 0.15, 0xffdaff)
      spark.rotation.z = a
    }
    anim.push((t) => {
      portal.rotation.z = t * 0.48 + i
      portal.scale.setScalar(0.997 + 0.026 * Math.sin(t * 3 + i * 0.75))
    })
  }
  for (let z = 4; z > -stage.length - 15; z -= 8) {
    const hub = group(env, 0, 1.81, z)
    ring(hub, 0x626297, 0, 0, 0, 5.69, 0.269, 5, 42)
    ring(hub, 0x7ce6ff, 0, 0, 0.261, 5.54, 0.046, 4, 42)
    for (let j = 0; j < 12; j++) {
      const a = (j * pi) / 6
      wall(hub, 5.57 * Math.cos(a), 5.57 * Math.sin(a), 0, 0.69, 0.96, 0.92, 0x94a5bd).rotation.z = a
      light(hub, 5.57 * Math.cos(a), 5.57 * Math.sin(a), 0.471, 0.34, 0.62, 0.022, 0xdaaeff).rotation.z = a
    }
    anim.push((t) => (hub.rotation.z = t * 0.114 + z))
    for (const s of [-1, 1]) {
      wall(env, s * 3.39, 0.12, z, 0.38, 0.24, 8.01, 0x869cb4)
      light(env, s * 3.33, 0.263, z, 0.146, 0.031, 8.01, 0xa1eaff)
      const piece = group(env, s * (6.72 + rand() * 7), rand() * 5 - 1, z - 5)
      const geo = new T.DodecahedronGeometry(rand() * 0.89 + 0.44, 0)
      mesh(piece, geo, 0x6c6593, 0, 0, 0, 0)
      anim.push((t) => {
        piece.rotation.y = t * 0.31 + z
        piece.rotation.z = t * 0.21
      })
    }
  }
}

function gate(set, e, index) {
  const { stage, p, env, spots, anim } = set
  const block = e.type === 'block'
  const x = stage.lanes
    ? (block
        ? e.side
        : index === 0
          ? -1
          : stage.events[index - 1].type === 'block'
            ? -stage.events[index - 1].side
            : -1) * laneOffset
    : 0
  const base = group(env, x, 0, -e.at)
  const door = group(base, 0, block ? 0 : 2.28, 0)
  const rim = block ? coral : p.edge
  for (const s of [-1, 1]) {
    wall(base, s * 1.619, 1.72, 0, 0.185, 3.48, 0.76, 0x1d2340)
    wall(base, s * 1.623, 1.68, 0.371, 0.132, 3.37, 0.072, p.rail)
    light(base, s * 1.611, 1.74, 0.42, 0.064, 3.31, 0.023, rim)
    for (const y of [0.234, 3.14]) wall(base, s * 1.619, y, 0, 0.244, 0.369, 0.89, 0x3a4863)
    if (!block) {
      const span = stage.lanes ? (s === Math.sign(x) ? 0.44 : 3.31) : 1.81
      wall(base, s * (1.7 + span / 2), 1.92, -0.06, span, 3.83, 0.49, stage.id === 1 ? 0x135462 : ink)
      for (let k = 0.16; k < span; k += 0.37) wall(base, s * (1.68 + k), 1.88, 0.212, 0.091, 3.7, 0.074, p.rail)
      light(base, s * (1.7 + span / 2), 0.57, 0.282, span, 0.056, 0.057, rim)
      if (stage.id === 1) {
        const a = group(base, s * 2.56, 1.96, 0.23)
        cyl(a, ink, 0, 0, 0, 0.716, 0.716, 0.15, 1).rotation.x = pi / 2
        for (const r of [0.583, 0.66]) ring(a, brass, 0, 0, 0.084, r, 0.048, 2)
        for (let i = 0; i < 4; i++)
          box(a, gold, 0, 0, 0.157, 0.067, 0.884, 0.09, 0.023, 2).rotation.z = (i * pi) / 4
        cyl(a, brass, 0, 0, 0.206, 0.19, 0.19, 0.06, 2).rotation.x = pi / 2
        anim.push((t) => (a.rotation.z = t * 0.39 * s))
      }
    }
  }
  wall(base, 0, 3.53, 0, 3.48, 0.647, 0.88, ink)
  if (!block) {
    // A closed headbox hides the retracted section of the shutter.
    wall(base, 0, 3.87, 0, 3.53, 0.19, 0.89, p.rail)
    for (const s of [-1, 1]) light(base, 1.53 * s, 3.89, 0.456, 0.38, 0.092, 0.016, rim)
  }
  for (let s of [-1, 1]) {
    light(base, s * 1.37, 3.55, 0.46, 0.34, 0.075, 0.014, rim)
    light(base, s * 1.37, 3.4, 0.46, 0.25, 0.042, 0.014, rim)
  }
  regularSign(
    base,
    block
      ? '×  ×  ×'
      : index === stage.events.length - 1
        ? 'EXIT'
        : 'GATE ' + id2(stage.events.slice(0, index + 1).filter((it) => it.type === 'gate').length),
    0,
    3.53,
    0.459,
    2.27,
    0.567,
    hex(block ? coral : mint),
    '#091329',
    0.86
  )
  const plain = group(door)
  // Copper running rails and the hazard strip are visible in the reverse camera as well.
  if (!block) {
    for (const s of [-1, 1]) {
      wall(base, 1.621 * s, 1.76, -0.418, 0.19, 3.52, 0.113, p.rail)
      light(base, 1.548 * s, 1.74, -0.48, 0.053, 3.41, 0.011, p.edge)
    }
    wall(plain, 0, 0.169, -0.231, 3.083, 0.338, 0.048, ink)
    for (let j = -7; j <= 7; j++)
      light(plain, 0.201 * j, 0.165, -0.26, 0.1, 0.31, 0.01, 0xffb62d).rotation.z = 0.43
    light(door, 0, 0.027, -0.276, 3.091, 0.05, 0.034, mint)
  }
  wall(plain, 0, 1.555, 0.047, 3.086, 3.14, 0.511, block ? 0x942243 : p.foam)
  const cover = texture(512, 512, (c, w, h) => {
    const fc = block ? '#f3394f' : hex(p.foam)
    c.fillStyle = grad(c, 0, 0, 0, h, [fc, '#ffffff', fc])
    c.fillRect(0, 0, w, h)
    c.fillStyle = fc + 'e6'
    c.fillRect(0, 0, w, h)
    const rand = randStream(185)
    for (let i = 0; i < 11500; i++) {
      c.fillStyle = i % 2 ? '#00000012' : '#fff4'
      c.fillRect(rand() * 512, rand() * 512, rand() * 2, rand() * 3)
    }
    c.strokeStyle = '#2a172942'
    c.lineWidth = 2
    c.setLineDash([7, 5])
    c.strokeRect(11, 11, w - 22, h - 22)
    c.setLineDash([])
    if (block) {
      for (const [width, col] of [
        [96, '#760f32'],
        [46, '#ffefc6'],
      ]) {
        line(c, 400, 112, 112, 400, width, col)
        line(c, 112, 112, 400, 400, width, col)
      }
    } else {
      for (let j = 0; j < 2; j++) {
        const y = 269 + j * 78
        path(
          c,
          [
            [171, y],
            [256, y + 49],
            [341, y],
            [341, y + 42],
            [256, y + 91],
            [171, y + 42],
          ],
          '#27223a94'
        )
      }
    }
    c.fillStyle = '#121630'
    c.fillRect(0, 472, 512, 40)
    for (let a = -40; a < 528; a += 64)
      path(
        c,
        [
          [a, 512],
          [a + 30, 472],
          [a + 63, 472],
          [a + 33, 512],
        ],
        block ? '#ffba2d' : '#ffc747'
      )
  })
  card(plain, cover, 0, 1.594, 0.31, 3.078, 3.12)
  light(door, 0, 0.027, 0.317, 3.095, 0.046, 0.04, block ? coral : mint)
  card(base, block ? spots.red : spots.good, 0, 0.016, 0.26, 3.65, 2.56, true, true)
  // Track marks use the same metre values as the input window.
  if (!block) {
    const zone = texture(512, 256, (c, w, h) => {
      c.fillStyle = '#a4ff3e3e'
      c.fillRect(0, 0, w, h)
      c.strokeStyle = '#caff68'
      c.lineWidth = 8
      c.strokeRect(2, 2, 508, 252)
      for (let y = 0; y < 256; y += 32)
        for (const x of [16, 462]) {
          c.fillStyle = '#b8ff6f'
          c.fillRect(x, y, 34, 14)
        }
      c.fillStyle = '#ffce4b73'
      c.fillRect(4, 87, 504, 82)
      line(c, 10, 128, 502, 128, 6, '#ffd951')
    })
    card(base, zone, 0, 0.034, (e.first + e.last) * 0.5, 3.04, e.first - e.last, true, true)
  } else {
    const arrow = texture(256, 256, (c) => {
      const sign = -e.side
      c.translate(128, 128)
      c.scale(sign, 1)
      path(
        c,
        [
          [-117, -27],
          [11, -27],
          [11, -80],
          [117, 0],
          [11, 80],
          [11, 27],
          [-117, 27],
        ],
        '#d7ff47'
      )
    })
    card(base, arrow, -e.side * laneOffset, 0.036, 3, 2.26, 2.3, true, true)
  }
  return { base, door, plain, e, x, foamColor: block ? 0xffb69c : p.foam }
}
function atmosphere(set) {
  const { stage, p, env, rand, anim } = set
  const count = stage.id === 2 ? 520 : stage.id === 3 ? 370 : 180
  const xyz = new Float32Array(count * 3),
    sp = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    xyz[i * 3] = (i % 2 ? -1 : 1) * (rand() * 4.2 + (stage.id === 3 ? 2.6 : 0.25))
    xyz[i * 3 + 1] = rand() * 6
    xyz[i * 3 + 2] = 4 - rand() * (stage.length + 8)
    sp[i] = (0.25 + rand() * 0.9) * (stage.id === 2 ? -1.5 : stage.id === 3 ? 1.9 : 0.42)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(xyz, 3))
  const mat = new T.PointsMaterial({
    size: stage.id === 2 ? 0.052 : 0.031,
    color: stage.id === 2 ? 0xf7ffff : p.edge,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  })
  const dots = new T.Points(geo, mat)
  env.add(dots)
  anim.push((t, dt) => {
    for (let i = 0; i < count; i++) xyz[i * 3 + 1] = (xyz[i * 3 + 1] + dt * sp[i] + 6) % 6
    geo.attributes.position.needsUpdate = true
  })
  set.clean.push(() => {
    geo.dispose()
    mat.dispose()
  })
}
export function makeSet(scene, id) {
  const stage = stages[id - 1],
    p = palettes[id - 1]
  const env = group(scene)
  const set = {
    stage,
    p,
    env,
    rand: randStream(102 + id * 27),
    anim: [],
    clean: [],
    spots: {
      hot: softSpot(p.edge, 0.28, true),
      red: softSpot(coral, 0.57, true),
      good: softSpot(mint, 0.42, true),
      soft: softSpot(cream, 0.15, true),
    },
  }
  tint(p.edge, p.fog)
  const skyMap = sky(stage, p)
  scene.background = skyMap
  set.skyMap = skyMap
  set.retint = () => tint(p.edge, p.fog)
  set.resize = (ratio) => {
    const scale = ratio / (1536 / 896)
    skyMap.repeat.set(Math.min(1, scale), Math.min(1, 1 / scale))
    skyMap.offset.set((1 - skyMap.repeat.x) * (id === 4 ? 0.61 : 0.57), (1 - skyMap.repeat.y) * 0.62)
  }
  const span = stage.lanes ? 6.94 : 6.12
  function floor(start, end, ice) {
    const tile = floorTex(id, ice)
    tile.wrapT = T.RepeatWrapping
    tile.repeat.y = (end - start) / span
    card(env, tile, 0, 0, -(start + end) * 0.5, span, end - start, false, true)
  }
  floor(-10, stage.iceAt ?? stage.length + 16, false)
  if (stage.iceAt) {
    floor(stage.iceAt, stage.length + 16, true)
    light(env, 0, 0.019, -stage.iceAt, span, 0.036, 0.083, id === 5 ? 0xe9aeff : cyan)
    for (const s of [-1, 1]) {
      const sign = group(env, s * 2.59, 0.85, -stage.iceAt)
      const col = id === 5 ? 0xb895fc : 0x43c7ec
      wall(sign, 0, -0.41, 0.012, 0.081, 0.88, 0.068, 0x33558b)
      wall(sign, 0, 0.22, 0, 0.84, 0.84, 0.103, ink).rotation.z = pi / 4
      wall(sign, 0, 0.22, 0.064, 0.72, 0.72, 0.031, col).rotation.z = pi / 4
      if (id === 5) {
        ring(sign, cream, 0, 0.22, 0.11, 0.24, 0.028, 4, 22)
        orb(sign, cream, 0, 0.22, 0.11, 0.11, 0.11, 0.11, 4, 12)
      } else {
        for (let i = 0; i < 3; i++)
          light(sign, 0, 0.22, 0.11, 0.058, 0.61, 0.02, cream).rotation.z = (i * pi) / 3
      }
    }
  }
  if (stage.lanes) {
    for (let z = 6; z > -stage.length; z -= 1.25) light(env, 0, 0.016, z, 0.073, 0.02, 0.78, cream)
  }
  ;[bank, freezer, furnace, city, orbit][id - 1](set)
  set.gates = stage.events.map((e, i) => gate(set, e, i))
  atmosphere(set)
  pack(env)
  batchCards(env)
  set.update = (t, dt, race, impactIndex = -1) => {
    for (const fn of set.anim) fn(t, dt)
    for (let i = 0; i < set.gates.length; i++) {
      const { base, door, e, plain } = set.gates[i]
      base.visible = i >= race.index && (impactIndex < 0 || i === impactIndex)
      if (!base.visible) continue
      plain.scale.y = 1
      if (impactIndex === i || e.type === 'block') {
        door.position.y = 0
        continue
      }
      const d = e.at - race.x
      const open = Math.min(3.11 - 1.96 * clamp(race.t / race.limit), 1.23 + Math.max(0, d - e.first) * 0.32)
      const failed = race.slide?.mode !== 'good'
      door.position.y = failed && i === race.index ? open * clamp((d - 0.76) / (e.last - 0.76)) : open
      if (race.phase === 'timeout') door.position.y = 0
      plain.scale.y = Math.min(1, (3.31 - door.position.y) / 3.14)
    }
  }
  set.release = () => {
    if (scene.background === skyMap) scene.background = null
    skyMap.dispose()
    for (const f of set.clean) f()
    for (const m of Object.values(set.spots)) {
      m.map?.dispose()
      m.dispose()
    }
    disposeSet(env)
  }
  return set
}
