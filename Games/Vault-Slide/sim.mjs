import { Race } from './race.mjs'
import { randStream } from './stages.mjs'
export function play(level, rate = 5, opt = {}) {
  const {
    dt = 1 / 60,
    seed = 134,
    jitter = 0,
    wait = 0.15,
    autoIce = true,
    autoLane = true,
    rateFn = null,
    goal = 0.41,
    bonus = 0,
  } = opt
  let r = new Race(level, bonus),
    next = 0,
    age = 0
  const rng = randStream(seed),
    log = []
  for (let i = 0; i < 3000; i++) {
    if (next <= r.t) {
      if (!autoIce || !r.ice) r.tap()
      next += (1 / (rateFn ? rateFn(r) : rate)) * (1 + (rng() * 2 - 1) * jitter)
    }
    if (r.blocked && age >= wait && autoLane) r.switchLane()
    if (r.orbital && r.ice && !r.slide && !r.charging && opt.hold !== false) r.dive()
    if (
      r.event.type === 'gate' &&
      !r.slide &&
      r.dist <= r.event.first - goal * (r.event.first - r.event.last)
    ) {
      if (r.orbital) {
        if (opt.hold === false) r.dive()
        r.releaseDive()
      } else r.dive()
    }
    const idx = r.index
    const step = typeof dt === 'function' ? dt(i) : dt
    r.tick(step)
    log.push(...r.queue)
    r.queue = []
    age = idx === r.index ? age + step : 0
    if (!r.active) break
  }
  return { r, log }
}
if (process.argv[1]?.endsWith('sim.mjs')) {
  for (let i = 1; i <= 5; i++) {
    let list = []
    for (let r = 2; r <= 9; r += 0.5) {
      const { r: race } = play(i, r)
      list.push(r + ':' + (race.phase === 'win' ? race.t.toFixed(2) : race.phase.slice(0, 3)))
    }
    console.log(i, list.join(' '))
    for (const hz of [3.5, 4.5, 5.5, 6, 7]) {
      const n = 100,
        st = { win: 0 },
        opts = Array.from({ length: n }, (_, j) =>
          play(i, hz, { jitter: 0.14, dt: 1 / 60, seed: j * 178, wait: 0.36 })
        )
      for (const { r } of opts) st[r.phase] = (st[r.phase] || 0) + 1
      console.log(hz, st)
    }
  }
}
