import assert from 'node:assert/strict'
import { T, group } from './art.mjs'
import { makeCourier } from './courier.mjs'
import { example, experiment } from './lab.mjs'
import { makePose, names } from './poses.mjs'
import { lockPose, debris, makeStunt } from './stunt.mjs'

const scene = new T.Scene(),
  c = makeCourier(scene),
  door = group(scene),
  plain = group(door)
const chips = debris(scene)
const stage = { door, plain, foamColor: 0xa0eafa }
const side = 205
const a = new Float32Array(side ** 2)
const hist = [],
  found = new Set(),
  n = Number(process.argv[2] || 180)
let min = Infinity,
  max = 0
for (let k = 0; k < n; k++) {
  const hit = example(k, 43 + k * 10947)
  const q = makePose(hit, 754375 * (k + 16), hist)
  found.add(q.id)
  hist.push(q.id)
  lockPose(c, door, q, a)
  const area = a.reduce((acc, v) => acc + (v > 0), 0)
  min = Math.min(min, area)
  max = Math.max(max, area)
  assert.notEqual(hist.at(-2), q.id)
  assert(area >= 4200 && area <= 16500, 'Unexpected area ' + area)
  for (let i = 0; i < a.length; i++) {
    if (!a[i]) continue
    const x = i % side,
      y = Math.floor(i / side)
    assert(Number.isFinite(a[i]) && x >= 3 && x <= 201 && y >= 3 && y <= 201, 'Stamp outside foam ' + q.name)
  }
}
if (n >= 180) assert.equal(found.size, names.length)
console.log('PASS', n, 'impact bounds;', found.size, 'stunt templates;', min, 'to', max, 'imprinted vertices.')

// Exercise the same real mesh displacement and release used by the replay and gallery.
function play(pose) {
  const seq = makeStunt(c, stage, chips, pose)
  assert.equal(plain.visible, false)
  seq.frame(0.5)
  assert(c.bag.visible && c.root.visible && c.error.visible)
  const map = seq.panel.geometry.getAttribute('dent').array.slice()
  const width = Math.sqrt(map.length)
  assert(width === side)
  const attr = seq.panel.geometry.getAttribute('normal')
  assert(attr.array.every(Number.isFinite))
  assert(attr.array.some((x) => x < -0.1))
  seq.frame(2.4)
  assert(!c.root.visible && !c.bag.visible)
  assert(pose.depth > 5 && pose.depth <= 32.4)
  const pressure = seq.panel.material.uniforms.pressure.value
  assert(Math.abs(pressure - 0.933) < 0.00001)
  const rim = seq.panel.geometry.getAttribute('feather').array
  const actual = map.reduce((peak, v, i) => Math.max(peak, (v - rim[i] * 0.039) * pressure), 0)
  assert(Math.abs(actual * 100 - pose.depth) < 0.051)
  seq.release(scene)
  assert.equal(door.children.length, 1)
  assert.equal(c.bag.parent, c.limbs[0].hand)
  assert(c.root.visible && c.bag.visible && plain.visible)
  return map
}
const history = []
const all = new Set()
for (let i = 0; i < 140 && all.size < names.length; i++) {
  const hit = example(i, 23231 + i * 49),
    q = makePose(hit, i * 2390 + 47, history)
  history.push(q.id)
  if (all.has(q.id)) continue
  all.add(q.id)
  const stamp = play(q)
  const recovered = JSON.parse(JSON.stringify(q))
  assert.deepEqual(play(recovered), stamp, 'Replay changed the dent of ' + q.name)
  assert.equal(recovered.depth, q.depth)
}
assert.equal(all.size, names.length)
console.log('PASS', all.size, 'serialized replays. All', side ** 2, 'points reproduced for each.')
const custom = []
for (let k = 0; k < 12; k++) {
  const q = makePose(
    experiment(1, 'run', 8, 3379),
    3243 * k + 1384,
    custom.map((a) => a.id)
  )
  const stamp = play(q)
  for (const other of custom) assert(!stamp.every((v, i) => v === other.stamp[i]))
  assert(!custom.slice(-3).some((h) => h.id === q.id))
  custom.push({ stamp, id: q.id })
}
console.log('PASS 12 new impacts at identical speed and timing all left different impressions.')
const means = []
for (const speed of [2, 6, 11.5]) {
  let total = 0
  for (let i = 0; i < 8; i++) {
    const seed = 87943 + 21591 * i,
      pose = makePose(experiment(1, 'run', speed, seed), seed, [])
    play(pose)
    total += pose.depth
  }
  means.push(total / 8)
}
assert(means[0] < means[1] && means[1] < means[2])
console.log('PASS mean retained depth at 2, 6 and 11.5 m/s', means.map((n) => n.toFixed(1)).join(', '), 'cm.')
