// Distances are metres from the start. The two lane signs point left (-1) and right (+1).
const gate = (at, first, last, ice = false) => ({ type: 'gate', at, first, last, ice })
const block = (at, side) => ({ type: 'block', at, side })
export const stages = [
  {
    id: 1,
    name: '黃金金庫',
    en: 'GOLD RESERVE',
    short: '金庫',
    tone: '#ffcb53',
    tag: '單門衝刺',
    intro: '連點加速，白色指標進入綠區就滑行。瞄準金色可多拿 500 分！',
    brief: '連點起跑，進入綠區就滑行',
    limit: 6.1,
    events: [gate(24, 5.6, 2.05)],
  },
  {
    id: 2,
    name: '極凍倉庫',
    en: 'DEEP FREEZE',
    short: '冰庫',
    tone: '#6cf0ff',
    tag: '冰上慣性',
    intro: '進藍色冰面就停手，讓慣性帶你前進。冰上連點會打滑減速，記得提早滑行！',
    brief: '上冰就停手，等綠區滑行',
    limit: 5.25,
    iceAt: 15,
    events: [gate(29, 9.25, 5.8, true)],
  },
  {
    id: 3,
    name: '熔岩鑄造廠',
    en: 'HOT FOUNDRY',
    short: '熔爐',
    tone: '#ff8853',
    tag: '三連滑行',
    intro: '連過三道壓力閘。穿門後會自動起身，馬上繼續連點，再找下一個滑行時機。',
    brief: '連過三道門，起身後繼續連點',
    limit: 8.05,
    events: [gate(14, 5.25, 2.1), gate(29, 5.9, 2.85), gate(44, 4.95, 2.25)],
  },
  {
    id: 4,
    name: '霓虹夜市',
    en: 'NEON HEIGHTS',
    short: '天台',
    tone: '#fc83e8',
    tag: '雙線換道',
    intro: '連點時用「換道」避開紅色路障，跟著箭頭走。最後一扇門才需要滑行。',
    brief: '用換道避開紅牆，最後才滑行',
    limit: 6.3,
    lanes: true,
    events: [block(10, -1), block(19, 1), block(28, -1), gate(40, 5.3, 2.45)],
  },
  {
    id: 5,
    name: '軌道總部',
    en: 'ORBITAL ZERO',
    short: '軌道',
    tone: '#bca2ff',
    tag: '失重俯衝',
    intro: '先換道、滑行、再換道。最後進紫區按住滑行蓄力，指標進綠區再放開俯衝！',
    brief: '換道 → 滑行 → 換道 → 蓄力俯衝',
    limit: 7.75,
    lanes: true,
    iceAt: 35.5,
    chargeTime: 0.18,
    events: [block(9, -1), gate(20, 5.45, 2.72), block(30, 1), gate(51, 8.45, 5.95, true)],
  },
]
for (const s of stages) {
  s.length = s.events.at(-1).at
  s.gates = s.events.filter((e) => e.type === 'gate').length
}
export const clamp = (t, a = 0, b = 1) => Math.min(b, Math.max(a, t))
export const mix = (a, b, f) => a + (b - a) * f
export const smooth = (t) => {
  const q = clamp(t)
  return q * q * (3 - 2 * q)
}
export const randStream = (seed) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 4294967296
}
export const id2 = (n) => String(n).padStart(2, '0')
