import { clamp, mix, randStream } from './stages.mjs'
const rad = Math.PI / 180
// Each side describes shoulder/elbow then hip/knee in degrees, in the plane of the foam.
// The rig is solved again for each contact. Mirroring, gait, spin, wrist and ankle follow the actual hit.
const templates = [
  // soft hits
  ['招財貓罷工', '手還在招，魂已經下班。', -9, [142, 66, 16, 8], [47, -48, 34, 33]],
  ['原地罰站', '站得很直，牆也很直。', 4, [19, 17, 9, 0], [26, 32, 16, 8]],
  ['社畜敬禮', '報告！門比我早到。', 11, [157, 31, 8, 2], [22, -4, 49, -32]],
  ['企鵝急煞', '小碎步救不了大場面。', -22, [63, -43, 26, -16], [82, -60, 34, 28]],
  // medium upright
  ['千斤頂', '試圖用兩隻手撐起整座金庫。', -4, [145, -7, 45, -31], [152, -29, 44, -42]],
  ['單腳金雞', '差一點就能優雅落地。', 22, [122, 15, 75, 58], [64, 37, 12, 3]],
  ['舞池借過', '節拍抓到了，門沒過。', -30, [119, 22, 32, -26], [68, -30, 57, 28]],
  ['飛撲抱抱', '這扇門給了你一個擁抱。', 7, [83, 26, 61, -39], [101, 30, 46, 24]],
  // fast, running
  ['海星拓印', '四肢攤平，金庫認證。', 14, [131, -8, 54, -5], [129, -10, 56, -9]],
  ['空中劈腿', '筋很軟，門很硬。', -6, [141, 27, 85, 2], [150, 4, 88, -5]],
  ['人肉風車', '轉得很好，下次記得煞車。', 53, [137, -23, 21, 47], [56, -17, 83, -68]],
  ['飛天外送', '您的手提箱已送達門上。', -49, [158, -15, 32, -20], [79, 12, 63, 40]],
  // very late slide, sideways
  ['橫躺上班', '既然來不及，就先躺平。', 86, [33, 36, 12, 12], [139, -28, 38, -27]],
  ['貓式自由泳', '划得很快，可惜這裡沒有水。', -73, [146, 4, 37, -27], [67, -45, 50, 12]],
  ['空中踩單車', '前輪不見了，後輪也不見了。', 103, [79, 39, 79, -69], [126, -34, 9, 47]],
  ['側翻煎餅', '兩面金黃，一面還有貓耳。', -107, [118, 4, 50, 21], [45, -7, 62, -36]],
  // just missed, heels up
  ['倒栽蔥', '腳先抵達，腦袋還在路上。', 176, [127, 13, 21, -16], [105, -9, 30, -8]],
  ['倒掛蝙蝠', '新技能解鎖，天花板通勤。', -156, [62, -42, 52, 3], [68, -39, 28, -6]],
  ['倒立比讚', '腿舉得很高，分數沒有。', 142, [103, 40, 77, -56], [139, -16, 28, -13]],
  ['頭好壯壯', '用頭替逃脫計畫蓋了章。', -196, [96, 5, 56, -13], [107, -17, 46, 47]],
  // rose early
  ['香蕉式起身', '滑得太早，起身又太有彈性。', -49, [144, -4, 12, 42], [49, -11, 69, -47]],
  ['開花水餃', '起鍋太早，餡都飛了。', 40, [74, -32, 78, 27], [118, -52, 83, 19]],
  ['沒接住的貓', '提早站起來迎接這扇門。', -20, [132, 16, 65, -61], [143, 6, 28, -14]],
  ['雙腳漂移', '鞋子停了，身體還在跑。', 68, [127, -35, 43, -4], [91, -38, 19, 30]],
  // side barriers
  ['車門夾貓', '換道的時候記得帶上自己。', -33, [143, 12, 69, -27], [48, 21, 23, -3]],
  ['歪頭問號', '剛剛的箭頭指哪邊？', 18, [65, 72, 15, 6], [132, 43, 42, -12]],
  ['螃蟹過街', '橫著走，也要看路。', -58, [135, -47, 76, -52], [133, -37, 62, -64]],
  ['路障代言人', '這面紅牆現在有吉祥物了。', 47, [48, -10, 44, 7], [145, -18, 31, 23]],
  // Skating on the freezer floor. One foot catches while the other is still travelling.
  ['冰上芭蕾', '藝術分滿分，煞車分零分。', 31, [149, 2, 13, 2], [89, -6, 81, 38]],
  ['冷凍水餃', '剛從冰箱拿出來，記得先解凍。', -121, [43, -59, 80, 56], [58, -42, 79, 63]],
  ['花式仆街', '轉體兩圈，評審全體起立。', 65, [123, -47, 63, -31], [124, 14, 43, -34]],
  ['雪地天使', '手腳張開，再來只差下雪。', -12, [88, -12, 64, -4], [87, -3, 79, 4]],
  // A stalled jetpack leaves the cat drifting in zero gravity.
  ['倒插火箭', '倒數完了，方向還沒喬好。', 179, [34, -14, 8, 4], [26, -7, 11, 6]],
  ['太空蛙', '這一小步，跨得有一點大。', -37, [77, 60, 82, -67], [68, 65, 80, -63]],
  ['翻肚衛星', '地球一圈，門上半圈。', 98, [116, 25, 76, 18], [44, -9, 17, 13]],
  ['失重晾衣架', '人在太空，衣服先晾好了。', -154, [93, -8, 45, -21], [99, 2, 57, -48]],
]
export const names = templates.map((t) => t[0])
export const reasons = {
  run: '沒滑行',
  early: '滑太早',
  late: '滑太晚',
  block: '換道不及',
  clock: '門已關閉',
  slip: '冰面打滑',
  orbit: '失重飄走',
  charge: '蓄力不足',
}
export function makePose(hit, seed, history = []) {
  const random = randStream(seed),
    signed = () => random() * 2 - 1
  const v = clamp(hit.speed / 11.6),
    energy = clamp(hit.impactSpeed / 13.4)
  const stride = Math.sin(hit.foot),
    near = hit.why === 'late' ? clamp((hit.entry - 0.8) / 1.08) : 0
  let pool = v < 0.37 ? 0 : v < 0.68 ? 1 : 2
  if (hit.why === 'block') pool = 6
  if (hit.why === 'slip') pool = 7
  if (hit.why === 'orbit' || hit.why === 'charge') pool = 8
  if (hit.why === 'early') pool = 5
  if (hit.why === 'late') pool = near + v * 0.12 + hit.age * 0.37 > 0.58 ? 4 : 3
  if (hit.why === 'clock') pool = hit.age > 0.05 ? 3 : 5
  const order = [0, 1, 2, 3].map((i) => i + pool * 4)
  // Avoid the last three outcomes from *this* type, even after trying a different map.
  const inPool = history.filter((i) => order.includes(i)).slice(-3)
  const choices = order.filter((i) => !inPool.includes(i))
  const id = choices[Math.floor(random() * choices.length)]
  let [name, line, tilt, L, R] = templates[id]
  const flip = random() > 0.5
  const handed = hit.why === 'block' ? hit.side : flip ? -1 : 1
  const wobble = clamp(hit.approach, 0, 0.65)
  const tiltMotion =
    (v - 0.5) * 17 + stride * 6 + signed() * 13 + hit.slip * 24 + (pool === 8 ? 22 * Math.sin(hit.foot * 2) : 0)
  const torque =
    pool === 4 ? (near - 0.5) * 28 : pool === 3 ? hit.age * 55 : pool === 5 ? (hit.error - 1) * 12 : 0
  const roll = (tilt + tiltMotion + torque) * handed * rad
  const sides = [-1, 1].map((s, i) => {
    const orig = (i === 0) !== flip ? L : R
    const spring = stride * s * 9 + signed() * 10
    const shoulder = clamp(orig[0] + spring + (v - 0.52) * 18, 22, 132)
    const bend = clamp(orig[1] + signed() * 19 + hit.slip * 14, 22 - shoulder, 140 - shoulder)
    return {
      s,
      arm: rad * s * shoulder,
      elbow: rad * s * bend,
      leg: rad * s * clamp(orig[2] + signed() * 9 + (v - 0.55) * 12 + stride * s * 9, 7, 90),
      knee: rad * s * clamp(orig[3] + signed() * 14 - wobble * 21, -76, 64),
      twist: signed() * 0.24,
      boot: rad * (signed() * 22 + s * 11),
    }
  })
  return {
    id,
    name,
    line,
    seed,
    hit,
    roll,
    sides,
    head: (signed() * 0.32 - stride * 0.14) * handed,
    turn: signed() * 0.36,
    force: 0.5 + energy * 0.32 + v * 0.225 + (hit.skid ? 0.035 : 0) + Math.min(0.045, hit.age * 0.08),
    bounce: 0.43 + v * 0.42,
    spin: (0.34 + v * 0.69 + near * 0.18) * handed,
    bagAngle: signed() * 1.52,
    bagSide: random() < 0.5 ? 1 : -1,
    offsetX: signed() * 0.11,
    offsetY: signed() * 0.12,
    sound: Math.floor(4 * random()),
    burst: Math.floor(6 * random()),
    recoil: mix(0.16, 0.45, v),
  }
}
