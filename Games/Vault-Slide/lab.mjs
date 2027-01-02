import { Race } from './race.mjs'
import { stages, clamp, randStream } from './stages.mjs'

// The lab and the game share the very same measured approach distances.
export function timingRange(level, kind) {
  const e = stages[level - 1].events.at(-1)
  if (kind === 'early') return [e.first + 0.1, e.first + 2]
  if (kind === 'last') return [0.8, 1.18]
  if (kind === 'late') return [Math.max(1.49, e.last - (e.first - e.last) * 0.19), e.last - 0.04]
  return null
}
export function experiment(level, kind, speed, seed, entry = null) {
  const rng = randStream(seed ^ 0x8abe10)
  if (kind === 'block' && level < 4) level = 4
  if (kind === 'slip') level = 2
  if (kind === 'orbit') level = 5
  const r = new Race(level)
  r.phase = 'run'
  r.index = kind === 'block' ? 0 : r.stage.events.length - 1
  const e = r.event
  r.lane = r.side = r.stage.lanes ? (kind === 'block' ? -1 : -r.stage.events[r.index - 1].side) : 0
  r.ice = !!e.ice
  r.v = clamp(speed, 1.7, 11.6)
  r.foot = rng() * Math.PI * 2
  r.lastTap = -rng() * 0.24
  const range = timingRange(level, kind)
  if (!range) {
    if (kind === 'slip') r.stumble = 0.4
    r.x = e.at - 0.7605
    r.tick(0.0004)
  } else {
    const [lo, hi] = range
    const d = entry === null ? lo + rng() * (hi - lo) : clamp(entry, lo, hi)
    r.x = e.at - d
    if (r.orbital) {
      r.chargeAt = r.t - r.stage.chargeTime - 0.1
      r.releaseDive()
    } else r.dive()
  }
  r.tick(2.6)
  return r.hit
}
export function example(n, seed) {
  const rng = randStream(seed ^ 0x375afc)
  const routes = [
    [1, 'run', 10.2],
    [2, 'late', 8.1],
    [3, 'run', 2.9],
    [4, 'last', 6.1],
    [5, 'orbit', 9.9],
    [1, 'run', 5.6],
    [4, 'block', 9.1],
    [2, 'slip', 5.4],
    [5, 'early', 7.9],
    [3, 'late', 7.6],
    [2, 'early', 7.1],
    [1, 'run', 10.3],
    [5, 'last', 6.4],
    [4, 'run', 5.3],
    [5, 'block', 10.1],
    [3, 'run', 2.5],
    [2, 'slip', 4.1],
    [5, 'orbit', 7.7],
  ]
  const [stage, kind, v] = routes[n % routes.length]
  return experiment(stage, kind, v + rng() * 0.95, seed)
}
