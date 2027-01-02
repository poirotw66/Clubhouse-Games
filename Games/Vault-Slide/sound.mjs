let ac, bus, noise
const pref = 'vault.sfx.on'
export function getPref(key, defaultValue) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? defaultValue
  } catch {
    return defaultValue
  }
}
export function putPref(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}
export const sound = { active: getPref(pref, true) }
export function unlock() {
  if (!sound.active) return
  const Audio = window.AudioContext || window.webkitAudioContext
  if (!Audio) return
  try {
    if (!ac) {
      ac = new Audio()
      bus = ac.createGain()
      bus.gain.value = 0.58
      bus.connect(ac.destination)
      noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate)
      const buf = noise.getChannelData(0)
      for (let i = 0; i < buf.length; i++) buf[i] = Math.random() * 2 - 1
    }
    if (ac.state === 'suspended') ac.resume().catch(() => {})
  } catch {
    sound.active = false
  }
}
function fx(a, b, len, volume = 0.09, kind = 'sine', delay = 0) {
  if (!ac || !bus || !sound.active) return
  const t = ac.currentTime + delay,
    g = ac.createGain()
  let src, node
  if (kind === 'noise') {
    src = ac.createBufferSource()
    src.buffer = noise
    node = ac.createBiquadFilter()
    node.type = 'bandpass'
    src.connect(node)
  } else {
    src = node = ac.createOscillator()
    node.type = kind
  }
  node.frequency.setValueAtTime(a, t)
  node.frequency.exponentialRampToValueAtTime(b, t + len)
  g.gain.setValueAtTime(0.001, t)
  g.gain.linearRampToValueAtTime(volume, t + 0.006)
  g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  node.connect(g)
  g.connect(bus)
  src.start(t)
  src.stop(t + len)
}
export function toggle() {
  sound.active = !sound.active
  unlock()
  putPref(pref, sound.active)
  if (bus) bus.gain.value = sound.active ? 0.58 : 0
  fx(540, 990, 0.145, 0.18)
}
export function sfx(name, speed = 0) {
  switch (name) {
    case 'tap':
      fx(140 + speed * 6, 44, 0.145, 0.23)
      fx(950 + speed * 95, 340, 0.09, 0.26, 'noise')
      fx(580 + speed * 55, 380, 0.06, 0.055, 'triangle')
      break
    case 'swap':
      fx(1400, 160, 0.27, 0.29, 'noise')
      fx(210, 900, 0.19, 0.1, 'triangle')
      break
    case 'safe':
      fx(570, 1020, 0.16, 0.12)
      break
    case 'slip':
      fx(1010, 124, 0.28, 0.18, 'triangle')
      fx(2700, 170, 0.21, 0.4, 'noise')
      break
    case 'orbit':
      fx(240, 1300, 0.89, 0.14, 'sine')
      fx(2750, 610, 0.69, 0.2, 'noise')
      break
    case 'charge':
      fx(170, 1150, 0.24, 0.16, 'triangle')
      fx(1000, 4100, 0.21, 0.14, 'noise')
      break
    case 'boost':
      fx(3500, 181, 0.78, 0.58, 'noise')
      fx(1040, 74, 0.43, 0.21, 'sine')
      break
    case 'fizzle':
      fx(411, 73, 0.33, 0.15, 'sawtooth')
      break
    case 'ice':
      fx(3800, 520, 0.85, 0.25, 'noise')
      fx(620, 1850, 0.34, 0.1)
      break
    case 'perfect':
    case 'dive':
      fx(5200, 140, 0.89, 0.52, 'noise')
      fx(300, 48, 0.57, 0.13, 'triangle')
      break
    case 'gold':
      fx(840, 2680, 0.48, 0.12)
      fx(4700, 2500, 0.39, 0.14, 'noise')
      break
    case 'pass':
    case 'green':
      fx(960, 1610, 0.2, 0.11)
      break
    case 'ready':
      fx(160, 850, 0.34, 0.12, 'triangle')
      fx(2200, 400, 0.19, 0.18, 'noise')
      break
    case 'warn':
      fx(612, 534, 0.19, 0.055, 'square')
      break
    case 'win':
      fx(380, 1850, 0.55, 0.17, 'triangle')
      fx(3400, 6500, 0.44, 0.12, 'noise')
      break
    case 'timeout':
    case 'short':
      fx(140, 25, 0.72, 0.33)
      fx(2800, 95, 0.52, 0.56, 'noise')
      fx(188, 56, 0.48, 0.11, 'sawtooth', 0.08)
      break
  }
}
export function smack(pose) {
  const k = pose.force
  fx(227 * k, 32, 0.4, 0.36, 'sine', 0.19)
  fx(4300, 95, 0.55, 0.63 * k, 'noise', 0.207)
  fx(970, 210, 0.12, 0.27, 'triangle', 0.29)
  const a = [111, 172, 74, 225][pose.sound]
  fx(a, 5 * a, 0.216, 0.24, 'sine', 0.41)
  fx(5 * a, a * 0.43, 0.39, 0.18, 'triangle', 0.6)
  fx(433, 101, 0.16, 0.13, 'sine', 1.04)
  fx(84, 29, 0.3, 0.23, 'sine', 1.48)
}
