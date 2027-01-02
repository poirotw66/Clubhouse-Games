import assert from 'node:assert/strict'
import { Race, reward } from './race.mjs'
import { play } from './sim.mjs'
import { makePose, names } from './poses.mjs'
import { experiment, example } from './lab.mjs'
import { stages } from './stages.mjs'
const steps = [1 / 144, 1 / 60, 1 / 30, 1 / 18, 1 / 12]
let count = 0
for (const stage of stages) {
  const n = stage.id
  const r = new Race(n)
  r.tick(30)
  assert.equal(r.t, 0)
  assert.equal(r.dive(), false)
  assert(r.tap())
  assert(!r.tap())
  r.tick(0.25)
  assert(r.v < 2)
  for (const dt of steps) {
    for (const rate of [4.95, 6.5, 8, 11]) {
      const { r: race, log } = play(n, rate, { dt, goal: 0.45, wait: 0.25 })
      assert.equal(race.phase, 'win', [n, dt, rate, race.t, race.phase].join(' '))
      assert.equal(race.wins, stage.gates)
      assert(log.some((e) => e.type === 'win'))
      assert.equal(log.filter((e) => e.type === 'safe').length, stage.events.length - stage.gates)
      count++
    }
    const expired = play(n, 1.7, { dt }).r
    assert(expired.phase === 'timeout' || expired.hit?.why === 'clock')
    const slow = play(n, 7, { goal: 0.03, dt })
    assert.equal(slow.r.phase, 'win')
    if (stage.lanes) {
      const b = play(n, 6, { autoLane: false, dt }).r
      assert.equal(b.phase, 'hit')
      assert.equal(b.hit.why, 'block')
    }
  }
  const clean = play(n, 6.25, { goal: 0.49 }).r
  assert.equal(clean.perfects, stage.gates)
  const award = reward(clean, 2)
  assert.equal(award.bonus, 0.35)
  assert.equal(award.points, 1400 + 500 * stage.gates + Math.round(clean.left * 200))
  assert.equal(play(n, 6.25, { bonus: 0.35 }).r.limit, stage.limit + 0.35)
  if (stage.iceAt) {
    const stuck = play(n, 6.25, { autoIce: false, goal: 0.49 }).r
    if (n === 2) assert(stuck.t > clean.t + 0.5 || stuck.phase !== 'win')
    if (n === 5) assert.equal(stuck.t, clean.t)
    console.log('Coast vs tap on ice', n, clean.t.toFixed(2), stuck.t.toFixed(2), stuck.phase)
  }
  const noSlide = play(n, 6.25, { goal: 9 }).r
  assert.equal(noSlide.phase, 'hit')
  assert.equal(noSlide.hit.why, 'run')
  assert.equal(play(n, 6.25, { goal: -0.15 }).r.hit.why, 'early')
  assert.equal(play(n, 6.25, { goal: 1.08 }).r.hit.why, 'late')
  assert.equal(play(n, 6.25, { goal: -1.1 }).r.phase, 'short')
  if (n === 5) assert.equal(play(n, 6.25, { hold: false }).r.hit.why, 'charge')
  for (const e of stage.events.filter((e) => e.type === 'gate')) {
    for (const [dist, expected] of [
      [e.first, true],
      [e.first + 0.01, false],
      [e.last, true],
      [e.last - 0.01, false],
    ]) {
      const test = new Race(n)
      test.index = stage.events.indexOf(e)
      test.x = e.at - dist
      assert.equal(test.green, expected, [n, e.at, dist].join('/'))
    }
  }
  console.log('PASS', n, stage.name, clean.t.toFixed(2), 'seconds', clean.perfects, 'perfect')
}
const story = new Set(),
  h = []
for (let i = 0; i < 800; i++) {
  const seed = i + 40289,
    hit = example(i, seed),
    pose = makePose(hit, seed, h)
  assert(!h.slice(-3).includes(pose.id))
  h.push(pose.id)
  story.add(pose.id)
  assert.deepEqual(makePose(hit, seed, h.slice(0, -1)), pose)
}
assert.equal(story.size, names.length)
for (const speed of [2, 4, 7.5, 11.5])
  for (const kind of ['block', 'early', 'run', 'late', 'last', 'slip', 'orbit'])
    for (const level of [1, 2, 3, 4, 5]) {
      const sample = experiment(level, kind, speed, 4271)
      assert.equal(sample.why, kind === 'last' ? 'late' : kind === 'run' && level === 5 ? 'orbit' : kind)
      assert(Math.abs(sample.speed - speed) < 0.02)
    }
console.log('PASS', count, 'speed/step runs;', story.size, 'stunts; all 140 lab conditions.')

// Distinct rule checks at the last obstacle. Reaching the same distance on each map is not enough.
const freezer = play(2, 7, { autoIce: false, goal: 10 }).r
assert.equal(freezer.hit?.why, 'slip')
function onFinalApproach(n, dist) {
  const r = new Race(n)
  r.phase = 'run'
  r.index = r.stage.events.length - 1
  r.x = r.event.at - dist
  r.v = 9
  r.ice = !!r.event.ice
  return r
}
const gravity = onFinalApproach(5, 11.7)
assert.equal(gravity.tap(), false)
assert(gravity.dive())
gravity.tick(0.45)
assert(gravity.green && gravity.charge === 1)
assert(gravity.releaseDive())
gravity.tick(2)
assert.equal(gravity.phase, 'win')
const drift = onFinalApproach(5, 12.9)
drift.dive()
drift.tick(2)
assert.equal(drift.hit.why, 'orbit')
const weak = onFinalApproach(5, 8.15)
weak.dive()
weak.tick(0.07)
weak.releaseDive()
weak.tick(1.9)
assert.equal(weak.hit.why, 'charge')
const lateSwap = new Race(4)
lateSwap.phase = 'run'
lateSwap.v = 10
lateSwap.x = 8.8
lateSwap.switchLane()
lateSwap.tick(0.1)
assert.equal(lateSwap.hit.why, 'block')
const cleanSwap = new Race(4)
cleanSwap.phase = 'run'
cleanSwap.v = 10
cleanSwap.x = 6.6
cleanSwap.switchLane()
cleanSwap.tick(0.8)
assert.equal(cleanSwap.index, 1)
const closeCall = onFinalApproach(1, 2.05)
closeCall.v = 11.6
closeCall.dive()
closeCall.tick(0.096)
assert.equal(closeCall.diveDepth, 1)
closeCall.tick(1)
assert.equal(closeCall.phase, 'win')
const tooSlow = onFinalApproach(1, 2.3)
tooSlow.t = tooSlow.limit - 0.085
tooSlow.tick(0.1)
assert.equal(tooSlow.hit.why, 'clock')
const stagesHit = [2.5, 6, 11].map((v) => Math.floor(makePose(experiment(1, 'run', v, 334), 937).id / 4))
assert.deepEqual(stagesHit, [0, 1, 2])
const timingHit = ['last', 'late', 'early'].map((kind) =>
  Math.floor(makePose(experiment(1, kind, 7.5, 334), 937).id / 4)
)
assert.deepEqual(timingHit, [3, 4, 5])
console.log('PASS slip, drift, charge, switch timing, last-frame clearance, timeout and pose selection.')
