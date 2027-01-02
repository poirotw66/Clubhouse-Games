import { stages, clamp, mix, smooth } from './stages.mjs'

const contact = 0.76,
  clear = 1.48,
  iceGlide = 3.55
export const laneOffset = 1.55
// Gameplay is independent of rendering. Small, bounded steps keep collisions deterministic at low FPS.
export class Race {
  constructor(level, bonus = 0) {
    this.stage = stages[level - 1]
    this.limit = this.stage.limit + bonus
    this.phase = 'ready'
    this.t = this.x = this.v = this.index = this.wins = this.perfects = this.swaps = this.taps = 0
    this.foot = this.stumble = this.lean = 0
    this.lane = this.side = this.stage.lanes ? -1 : 0
    this.transition = null
    this.lastTap = this.lastSwap = -1
    this.ice = false
    this.queue = []
    this.chargeAt = null
    this.slide = null
    this.rise = 0
  }
  get event() {
    return this.stage.events[this.index]
  }
  get active() {
    return this.phase === 'run' || this.phase === 'slide'
  }
  get dist() {
    return this.event.at - this.x
  }
  get left() {
    return Math.max(0, this.limit - this.t)
  }
  get blocked() {
    return this.event.type === 'block' && this.side === this.event.side
  }
  get green() {
    return (
      this.event.type === 'gate' && this.dist <= this.event.first + 1e-8 && this.dist >= this.event.last - 1e-8
    )
  }
  get gold() {
    const e = this.event
    return this.green && Math.abs(this.dist - (e.first + e.last) * 0.5) <= (e.first - e.last) * 0.16 + 1e-8
  }
  get iceDistance() {
    return this.stage.iceAt === undefined ? Infinity : this.stage.iceAt - this.x
  }
  get orbital() {
    return !!this.stage.chargeTime && this.event.ice === true
  }
  get charging() {
    return this.chargeAt !== null
  }
  get charge() {
    return this.charging ? clamp((this.t - this.chargeAt) / this.stage.chargeTime) : 0
  }
  get diveDepth() {
    if (!this.slide) return smooth(this.rise / 0.23)
    const { entry, mode, age } = this.slide
    // Make a clean last-moment slide finish ducking by the time the helmet reaches the lintel.
    const duration = mode === 'good' ? clamp((entry - 0.85) / this.v, 0.07, 0.22) : 0.22
    const rise = mode === 'early' ? smooth((this.dist - 0.65) / 1.9) : 1
    return smooth(age / duration) * rise
  }
  emit(type) {
    this.queue.push({ type, at: this.t, index: this.index })
  }
  tap() {
    if (this.phase === 'ready') this.phase = 'run'
    if (this.phase !== 'run' || this.t - this.lastTap < 0.053 || (this.ice && this.stage.id === 5)) return false
    this.lastTap = this.t
    this.taps++
    if (this.ice) {
      this.v = Math.min(this.v, Math.max(iceGlide, this.v * 0.72))
      this.stumble = 0.4
      this.emit('slip')
    } else {
      this.v = Math.min(11.6, this.v + 2.64)
      this.emit('tap')
    }
    return true
  }
  switchLane(dir = 0) {
    if (
      !this.stage.lanes ||
      this.event.type !== 'block' ||
      !['run', 'ready'].includes(this.phase) ||
      this.t - this.lastSwap < 0.21
    )
      return false
    const side = dir || -this.side
    if (this.side === side) return false
    this.transition = { from: this.lane, t: this.t }
    this.side = side
    this.lastSwap = this.t
    this.swaps++
    this.emit('swap')
    if (this.phase === 'ready') {
      this.lane = side
      this.transition = null
      this.lastSwap = -1
    }
    return true
  }
  dive() {
    if (this.phase !== 'run' || this.event.type !== 'gate' || this.rise > 0) return false
    if (this.orbital) {
      if (this.charging) return false
      this.chargeAt = this.t
      this.emit('charge')
      return true
    }
    return this.launch()
  }
  releaseDive() {
    if (!this.charging || this.phase !== 'run') return false
    const weak = this.charge < 1 - 1e-8
    this.chargeAt = null
    return this.launch(weak)
  }
  launch(weak = false) {
    const e = this.event
    this.slide = {
      age: 0,
      entry: this.dist,
      v: this.v,
      mode: weak ? 'charge' : this.green ? 'good' : this.dist > e.first ? 'early' : 'late',
      perfect: !weak && this.gold,
    }
    this.v = clamp(this.v * (this.orbital ? 1.38 : 1.16), 7.1, 13.4)
    this.phase = 'slide'
    this.emit(weak ? 'fizzle' : this.orbital ? 'boost' : this.gold ? 'perfect' : 'dive')
    return true
  }
  crash(why) {
    this.phase = 'hit'
    const e = this.event,
      slide = this.slide
    if (why === 'run' && this.orbital) why = 'orbit'
    if ((why === 'run' || why === 'clock') && this.ice && this.stage.id === 2 && this.stumble > 0) why = 'slip'
    const error = slide ? (slide.entry - (e.first + e.last) * 0.5) / ((e.first - e.last) * 0.5) : 0
    this.hit = {
      why,
      level: this.stage.id,
      event: this.index,
      speed: slide ? slide.v : this.v,
      impactSpeed: this.v,
      foot: this.foot,
      side: e.type === 'block' ? e.side : this.lane,
      skid: this.ice,
      entry: slide?.entry ?? null,
      age: slide?.age || 0,
      error,
      approach: this.t - this.lastTap,
      slip: this.stumble,
    }
    this.emit('hit')
  }
  pass() {
    if (this.slide) {
      this.wins++
      if (this.slide.perfect) this.perfects++
      this.emit(this.slide.perfect ? 'gold' : 'pass')
    } else this.emit('safe')
    if (this.index === this.stage.events.length - 1) {
      this.phase = 'win'
      this.emit('win')
      return
    }
    if (this.slide) {
      this.rise = 0.23
      this.v *= 0.64
      this.slide = null
      this.phase = 'run'
    }
    this.index++
  }
  step(dt) {
    this.t += dt
    const before = this.dist,
      e = this.event
    this.stumble = Math.max(0, this.stumble - dt)
    this.rise = Math.max(0, this.rise - dt)
    if (this.transition) {
      const f = clamp((this.t - this.transition.t) / 0.29)
      this.lane = mix(this.transition.from, this.side, smooth(f))
      this.lean = (this.side - this.transition.from) * 0.18 * Math.sin(Math.PI * f)
      if (f === 1) {
        this.transition = null
        this.lean = 0
      }
    }
    if (this.phase === 'run') {
      const drag = this.ice ? 0.116 : 1.55
      // Below the skid threshold, coasting preserves momentum. Repeated taps never add speed.
      const minimum = this.ice ? Math.min(this.v, iceGlide) : 0
      const glide = this.v * Math.exp(-drag * dt)
      const end = Math.max(minimum, glide)
      const dx =
        glide < minimum
          ? (this.v - minimum) / drag + minimum * (dt - Math.log(this.v / minimum) / drag)
          : (this.v - end) / drag
      this.x += dx
      this.foot += dx * 1.91 + dt * (0.68 + this.v * 0.068)
      this.v = end
      if (!this.ice && this.iceDistance <= 0) {
        this.ice = true
        this.v = Math.min(this.orbital ? 10.2 : 11.8, Math.max(5.5, this.v + 1.42))
        this.emit('ice')
      }
      if (this.dist <= e.first && before > e.first) this.emit('green')
    } else {
      this.x += this.v * dt
      this.slide.age += dt
    }
    if (e.type === 'block') {
      // Collision is based on the runner's width, not the command just pressed.
      if (this.dist <= contact && this.dist >= -1.05 && this.lane * e.side > -0.34) {
        this.crash('block')
        return
      }
      if (this.dist < -1.05) this.pass()
    } else {
      const mode = this.slide?.mode
      if (mode === 'early' && this.slide.entry - e.first > 2.1 && this.slide.age * this.v >= e.first) {
        this.phase = 'short'
        this.emit('short')
        return
      }
      if (this.dist <= contact && mode !== 'good') {
        this.crash(mode || 'run')
        return
      }
      if (this.dist <= -clear && mode === 'good') this.pass()
    }
    if (this.t >= this.limit - 1e-8 && this.active) {
      if (this.dist < 1.95 && this.dist >= -0.3 && e.type === 'gate') this.crash('clock')
      else {
        this.phase = 'timeout'
        this.emit('timeout')
      }
    }
  }
  tick(dt) {
    if (!this.active || !Number.isFinite(dt) || dt <= 0) return
    let left = Math.min(dt, this.left)
    while (this.active && left > 1e-9) {
      const unit = Math.min(left, 1 / 180)
      this.step(unit)
      left -= unit
    }
  }
}
export function reward(r, streak) {
  const bonus = r.perfects > 0 ? 0.35 : 0
  return {
    points: 1000 + Math.round(r.left * 200) + 500 * r.perfects + 200 * streak,
    bonus,
    perfect: r.perfects > 0,
  }
}
