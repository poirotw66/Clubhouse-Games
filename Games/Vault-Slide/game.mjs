import { Race, reward } from './race.mjs'
import { stages, clamp, id2 } from './stages.mjs'
import { experiment, example, timingRange } from './lab.mjs'
import { reasons, makePose } from './poses.mjs'
import { lobby, course, beginImpact, display, resize, snap, adapt } from './view.mjs'
import { unlock, sfx, sound, toggle, smack, getPref, putPref } from './sound.mjs'
import { roll, recent, register, openAlbum, savePhoto } from './album.mjs'
const $ = (id) => document.getElementById(id),
  show = (id, v = true) => ($(id).hidden = !v)
function text(id, val) {
  if ($(id).textContent !== String(val)) $(id).textContent = val
}
const icon = (id, key) => $(id).setAttribute('href', '#' + key)
let race,
  page = 'home',
  level = 1,
  points = 0,
  chain = 0,
  bonus = 0,
  award = null
let lastStamp = 0,
  frameTime = 0,
  paused = false
let inspecting = false,
  lastHit = null,
  mode = 'campaign',
  timeInPage = 0,
  printed,
  logbook,
  trial = getPref('vault.trial', 0)
let topScore = Math.max(Number(getPref('vault.high.4', 0)) || 0, Number(getPref('foamBest', 0)) || 0),
  resultType = ''
const fmt = (n) => n.toLocaleString('en-US')
let activeSince = 0,
  cleared = 0,
  resumeLevel = 0,
  heldBy = null
let drag = null,
  tiltX = 0,
  tiltY = 0,
  repeatHit = null
const medals = getPref('vault.medals.4', {})
function refreshMedals() {
  for (const [i, b] of [...$('stages').children].entries()) {
    const best = medals[i + 1]
    b.classList.toggle('cleared', !!best)
    b.querySelector('use').setAttribute('href', best ? '#star' : '#arrow')
    b.title = best ? '單關最高分 ' + fmt(best) : stage(i + 1).intro
  }
}
const stage = (n) => stages[n - 1]
function screen(key) {
  page = key
  timeInPage = 0
  document.body.dataset.page = key
  const home = key === 'home',
    run = key === 'run',
    end = key === 'result'
  drag = null
  tiltX = tiltY = 0
  show('inspectArea', false)
  show('compare', false)
  show('start', home)
  show('bottom', home)
  show('end', end)
  show('home', end)
  show('book', home || end)
  show('headRun', run)
  show('hud', run)
  show('bang', false)
  text('best', fmt(topScore))
  refreshMedals()
}
function note(msg) {
  text('note', msg)
  show('note')
  clearTimeout(note.timer)
  note.timer = setTimeout(() => show('note', false), 2200)
}
function flash(msg) {
  text('toast', msg)
  const o = $('toast')
  o.classList.remove('on')
  void o.offsetWidth
  o.classList.add('on')
}
function home() {
  lobby()
  paused = false
  race = null
  resumeLevel = 0
  heldBy = null
  resultType = ''
  lastHit = null
  printed = null
  bonus = 0
  screen('home')
}
function campaign(n = 1) {
  points = chain = bonus = cleared = 0
  start(n)
}
function start(n) {
  level = n
  mode = 'campaign'
  repeatHit = null
  heldBy = null
  resumeLevel = 0
  unlock()
  lastHit = null
  printed = null
  paused = false
  resultType = ''
  const s = stage(n)
  course(n)
  race = new Race(n, bonus)
  bonus = 0
  screen('run')
  text('stageName', id2(n) + '　' + s.name)
  text('taskName', s.tag + '　·　' + race.limit.toFixed(2) + ' 秒')
  text('tip', s.intro)
  show('swap', !!s.lanes)
  $('toast').classList.remove('on')
  for (const id of ['dash', 'slide', 'swap']) $(id).classList.remove('push')
  refresh()
  sfx('ready')
  // First tap starts time. Loading the 3D assets never spends part of a run.
  display(0, race)
  lastStamp = performance.now()
}
for (const s of stages) {
  const b = document.createElement('button')
  b.style.setProperty('--stage', s.tone)
  b.innerHTML =
    '<b>' +
    id2(s.id) +
    '</b><span>' +
    s.name +
    '<small>' +
    s.tag +
    '</small></span><svg><use href="#arrow"/></svg>'
  b.setAttribute('aria-label', '第 ' + s.id + ' 關 ' + s.name)
  b.onclick = () => campaign(s.id)
  $('stages').append(b)
}
$('play').onclick = () => campaign()
$('sound').onclick = () => {
  toggle()
  updateSound()
  $('sound').blur()
}
function updateSound() {
  icon('speaker', sound.active ? 'soundOn' : 'muted')
  $('sound').setAttribute('aria-label', sound.active ? '關閉音效' : '開啟音效')
}
updateSound()
$('home').onclick = home
$('pause').onclick = pause
$('resume').onclick = resume
$('retry').onclick = () => {
  $('pauseWindow').close()
  if (race.active) chain = 0
  else bonus = race.limit - race.stage.limit
  start(level)
}
$('leave').onclick = () => {
  $('pauseWindow').close()
  home()
}
$('pauseWindow').oncancel = (e) => {
  e.preventDefault()
  resume()
}
function pause() {
  if (page !== 'run' || paused) return
  paused = true
  heldBy = null
  race.chargeAt = null
  text('pauseStage', id2(level) + '　' + race.stage.name)
  text('pauseTip', race.stage.intro)
  $('pauseWindow').showModal()
}
function resume() {
  $('pauseWindow').close()
  lastStamp = frameTime = performance.now()
  paused = false
  refresh()
}
function curtain(r) {
  // A single ruler represents the current obstacle. It resets only when a gate is cleared.
  const e = r.event
  const origin = r.index
    ? r.stage.events[r.index - 1].at + (r.stage.events[r.index - 1].type === 'block' ? 1.05 : 1.48)
    : 0
  const span = e.at - origin
  const spanPct = (x) => (100 * clamp(x / span)).toFixed(3) + '%'
  $('pointer').style.left = spanPct(r.x - origin)
  const isGate = e.type === 'gate'
  show('zone', isGate)
  if (isGate) {
    $('zone').style.left = spanPct(span - e.first)
    $('zone').style.width = spanPct(e.first - e.last)
  }
  const ice = isGate && e.ice
  $('ice').classList.toggle('orbit', !!r.orbital)
  show('ice', ice)
  if (ice) {
    $('ice').style.left = spanPct(r.stage.iceAt - origin)
    $('ice').style.right = spanPct(e.first)
  }
}
function refresh() {
  const r = race,
    s = r.stage,
    e = r.event,
    ready = r.phase === 'ready',
    sliding = r.phase === 'slide',
    gate = e.type === 'gate'
  const correct = !gate && r.side !== e.side
  show('ready', ready)
  text('count', s.events.length > 1 ? '機關 ' + (r.index + 1) + ' / ' + s.events.length : s.tag)
  text('speed', r.v.toFixed(1) + ' m/s')
  text('total', fmt(points) + ' PT')
  text('distance', Math.max(0, r.dist).toFixed(1) + ' M')
  text('time', r.left.toFixed(2))
  $('time').style.color = r.left < 1.6 ? '#ff7559' : 'white'
  text('event', gate ? (r.index === s.events.length - 1 ? '終點閘門' : '壓力閘門') : '紅色路障')
  let msg
  if (ready) msg = '連點加速起跑'
  else if (sliding)
    msg =
      r.slide.mode === 'charge'
        ? '蓄力不足！'
        : r.slide.perfect
          ? '完美滑行！'
          : r.orbital
            ? '俯衝中'
            : '滑行中'
  else if (!gate) msg = correct ? '維持這一側，連點加速' : e.side === -1 ? '往右換道  →' : '←  往左換道'
  else if (r.orbital && r.dist >= e.last) {
    if (r.charging) msg = r.charge < 0.999 ? '蓄力中，按住！' : r.green ? '現在放開！' : '等綠區再放開'
    else msg = r.ice ? '按住滑行蓄力！' : '進紫區按住滑行'
  } else if (r.green) msg = r.gold ? '完美時機！' : '現在滑行！'
  else if (r.dist < e.last) msg = '錯過了！'
  else if (r.ice) msg = r.stumble ? '打滑了！快停手' : '冰面滑行，先別按'
  else if (r.iceDistance < 3.65) msg = s.id === 5 ? '即將失重，放開加速' : '即將上冰，放開加速'
  else if (r.v < 2.7) msg = '快連點加速！'
  else msg = r.rise > 0 ? '繼續連點！' : '進綠區就滑行'
  text('status', msg)
  $('status').classList.toggle('now', r.green && !sliding)
  $('dash').classList.toggle('lit', !r.ice && !r.green && !sliding)
  $('swap').classList.toggle('lit', !gate && !correct && !ready)
  const diveBtn = $('slide')
  text(
    'slideLabel',
    r.orbital ? (sliding ? '俯衝' : r.charging ? (r.green ? '放開！' : '按住') : '蓄力') : '滑行'
  )
  diveBtn.classList.toggle('lit', gate && r.green && !sliding && (!r.orbital || r.charge >= 0.999))
  diveBtn.classList.toggle('gold', r.gold && !sliding && (!r.orbital || r.charge >= 0.999))
  diveBtn.classList.toggle('prime', !!(r.orbital && r.ice && !sliding && !r.green))
  diveBtn.classList.toggle('hold', r.charging)
  if (r.charging) diveBtn.style.setProperty('--charge', r.charge * 100 + '%')
  $('swap').disabled = gate || sliding
  $('slide').disabled = !gate || sliding || ready
  $('dash').disabled = sliding || (s.id === 5 && r.ice)
  curtain(r)
}
function events() {
  for (const { type } of race.queue) {
    sfx(type === 'ice' && level === 5 ? 'orbit' : type, race.v)
    if (type === 'gold') flash('完美滑行  +500')
    if (type === 'safe') flash('閃過！')
    if (type === 'pass') flash('過門！')
    if (type === 'ice') flash(level === 5 ? '失重！按住滑行' : '上冰！停手')
  }
  race.queue.length = 0
}
function advance(now) {
  if (paused || page !== 'run') return
  const dt = Math.max(0, now - lastStamp)
  lastStamp = Math.max(now, lastStamp)
  const left = race.left
  race.tick(dt / 1000)
  if (race.left <= 2 && Math.ceil(left * 2) !== Math.ceil(race.left * 2)) sfx('warn')
  events()
  if (race.active || race.phase === 'ready') {
    refresh()
    return
  }
  if (race.phase === 'win') {
    award = reward(race, chain)
    points += award.points
    chain++
    cleared++
    medals[level] = Math.max(award.points, medals[level] || 0)
    putPref('vault.medals.4', medals)
    bonus = level === 5 ? 0 : award.bonus
    topScore = Math.max(topScore, points)
    putPref('vault.high.4', topScore)
  } else chain = bonus = 0
  if (race.phase === 'hit') {
    playHit(makePose(race.hit, randomSeed(), recent), 'campaign')
  } else {
    resultType = race.phase
    screen('finish')
  }
}
function input(id, dir = 0, source = null) {
  if (page !== 'run' || paused) return
  unlock()
  advance(performance.now())
  if (page !== 'run') return
  const ok = id === 'dash' ? race.tap() : id === 'swap' ? race.switchLane(dir) : race.dive()
  if (!ok) return
  if (race.charging && id === 'slide') heldBy = source
  const btn = $(id)
  btn.classList.add('push')
  clearTimeout(btn.timer)
  btn.timer = setTimeout(() => btn.classList.remove('push'), 76)
  events()
  refresh()
}
function release(source, cancel = false) {
  if (source !== heldBy || page !== 'run' || paused || !race.charging) return
  heldBy = null
  advance(performance.now())
  if (page !== 'run') return
  if (cancel) race.chargeAt = null
  else race.releaseDive()
  events()
  refresh()
}
for (const id of ['dash', 'slide', 'swap']) {
  const b = $(id)
  b.onpointerdown = (e) => {
    if (e.button !== 0) return
    e.preventDefault()
    input(id, 0, e.pointerId)
    if (heldBy === e.pointerId && b.hasPointerCapture(e.pointerId) === false) b.setPointerCapture(e.pointerId)
  }
  b.onpointerup = (e) => release(e.pointerId)
  b.onpointercancel = (e) => release(e.pointerId, true)
  b.oncontextmenu = (e) => e.preventDefault()
  b.onclick = (e) => {
    if (e.detail) return
    if (id === 'slide' && heldBy === 'access') release('access')
    else input(id, 0, 'access')
  }
}
function randomSeed() {
  return Math.floor(Math.random() * 4294967296) >>> 0
}
function preview() {
  repeatHit = null
  const seed = randomSeed(),
    index = trial++
  putPref('vault.trial', trial)
  playHit(makePose(example(index, seed), seed, recent), 'sample')
}
function playHit(pose, nextMode, replaying = false) {
  unlock()
  if (page === 'result' && mode === 'campaign' && nextMode !== 'campaign') {
    resumeLevel = resultType === 'win' ? (level === 5 ? 0 : level + 1) : level
  }
  mode = nextMode
  heldBy = null
  if (!replaying && mode !== 'archive') roll(pose)
  if (mode !== 'campaign') {
    const n = pose.hit.level
    course(n)
    race = new Race(n)
    race.index = pose.hit.event
  }
  if (!replaying) {
    printed = null
    logbook = null
  }
  lastHit = pose
  resultType = 'hit'
  screen('hit')
  beginImpact(pose)
  text('onomatopoeia', ['啪嘰！', '咚！', '砰！', '噗啾！', '啪！', '咻碰！'][pose.burst])
  smack(pose)
  frameTime = performance.now()
}
function sameHit() {
  const hit = mode === 'campaign' ? lastHit.hit : repeatHit || lastHit.hit
  repeatHit = { ...hit }
  // Preserve the exact input and impact, but let the joints, spin and case take a new pose.
  playHit(makePose({ ...hit }, randomSeed(), recent), 'sample')
}
$('tryFoam').onclick = preview
$('shuffle').onclick = () => {
  $('lab').close()
  preview()
}
const labSpeed = $('labSpeed'),
  labStage = $('labStage'),
  labKind = $('labKind')
const labEntry = $('labEntry')
function labInfo(entry = null) {
  const kind = labKind.value
  for (const opt of labStage.options)
    opt.disabled =
      (kind === 'block' && +opt.value < 4) ||
      (kind === 'slip' && +opt.value !== 2) ||
      (kind === 'orbit' && +opt.value !== 5)
  if (labStage.selectedOptions[0]?.disabled)
    labStage.value = [...labStage.options].find((opt) => !opt.disabled).value
  const level = Number(labStage.value)
  const range = timingRange(level, kind)
  show('labTiming', !!range)
  if (range) {
    const [lo, hi] = range
    labEntry.min = lo.toFixed(2)
    labEntry.max = hi.toFixed(2)
    labEntry.value = entry === null ? (lo + hi) * 0.5 : clamp(entry, lo, hi)
  }
  const e = stage(level).events.at(-1)
  const tip = range
    ? '這道門的安全區是距門 ' + e.first.toFixed(2) + ' 至 ' + e.last.toFixed(2) + ' m。'
    : kind === 'run' && level === 5
      ? '最後一道門前會失重，直撞也會飛起來！'
      : kind === 'run'
        ? '改變速度，試試慢跑、小跑和全速直撞。'
        : kind === 'slip'
          ? '在冰面上繼續連點，讓鞋底先投降。'
          : kind === 'block'
            ? '這次不閃躲，給紅色路障一個擁抱。'
            : '忘了俯衝，看看貓咪會轉幾圈。'
  text('labNote', tip)
  labNumbers()
}
function labNumbers() {
  text('labValue', Number(labSpeed.value).toFixed(1) + ' m/s')
  text('labDistance', Number(labEntry.value).toFixed(2) + ' m')
}
for (const s of stages) labStage.add(new Option(id2(s.id) + '　' + s.name, s.id))
labKind.onchange = labStage.onchange = () => labInfo()
labEntry.oninput = labSpeed.oninput = labNumbers
$('tune').onclick = () => {
  const h = lastHit.hit
  labSpeed.value = clamp(h.speed, 2, 11.5)
  labStage.value = h.level
  labKind.value =
    h.why === 'late' && h.entry < 1.3
      ? 'last'
      : h.why === 'clock'
        ? 'late'
        : h.why === 'charge'
          ? 'orbit'
          : h.why
  labInfo(h.entry)
  $('lab').showModal()
}
$('closeLab').onclick = () => $('lab').close()
$('launch').onclick = () => {
  const seed = randomSeed()
  const hit = experiment(+labStage.value, labKind.value, +labSpeed.value, seed, +labEntry.value)
  $('lab').close()
  repeatHit = { ...hit }
  playHit(makePose(hit, seed, recent), 'sample')
}
function album() {
  openAlbum((pose) => playHit(pose, 'archive'))
}
$('book').onclick = album
$('closeBook').onclick = () => $('album').close()
$('replay').onclick = () => playHit(lastHit, mode, true)
$('save').onclick = () => {
  if (printed) savePhoto(lastHit, printed, snap(true))
}
$('closePhoto').onclick = () => $('photoWindow').close()
$('photoWindow').onclose = () => {
  const i = $('photoImg')
  if (i.src.startsWith('blob:')) URL.revokeObjectURL(i.src)
  i.removeAttribute('src')
  $('saveFile').removeAttribute('href')
}
const inspectArea = $('inspectArea')
inspectArea.onpointerdown = (e) => {
  if (e.button !== 0) return
  inspectArea.setPointerCapture(e.pointerId)
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, pan: tiltX, pitch: tiltY }
}
inspectArea.onpointermove = (e) => {
  if (!drag || drag.id !== e.pointerId) return
  const pixels = clamp(innerWidth * 0.18, 90, 230)
  tiltX = clamp(drag.pan + (drag.x - e.clientX) / pixels, -1, 1)
  tiltY = clamp(drag.pitch + (e.clientY - drag.y) / pixels, -1, 1)
}
inspectArea.onlostpointercapture = () => (drag = null)
function compare(pose) {
  inspecting = pose
  $('showStunt').setAttribute('aria-pressed', String(pose))
  $('showDent').setAttribute('aria-pressed', String(!pose))
}
$('showStunt').onclick = () => compare(true)
$('showDent').onclick = () => compare(false)
$('extra').onclick = () =>
  resumeLevel ? start(resumeLevel) : mode === 'sample' ? campaign() : mode === 'archive' ? album() : sameHit()
function primary() {
  if (mode === 'sample') {
    if (repeatHit) sameHit()
    else preview()
    return
  }
  if (mode === 'archive') {
    album()
    return
  }
  if (resultType === 'win' && level === 5) {
    campaign()
    return
  }
  start(resultType === 'win' ? level + 1 : level)
}
$('again').onclick = primary
function result() {
  const hit = resultType === 'hit',
    win = resultType === 'win'
  screen('result')
  if (!hit) lobby()
  compare(false)
  show('compare', hit)
  show('inspectArea', hit)
  show('replay', hit)
  show('more', hit)
  show('extra', mode !== 'archive' || !!resumeLevel)
  show('tune', hit)
  icon('extraIcon', resumeLevel || mode === 'sample' ? 'arrow' : 'dice')
  text('extraText', resumeLevel ? '繼續闖關' : mode === 'sample' ? '開始闖關' : '同條件試撞')
  const again =
    mode === 'sample'
      ? repeatHit
        ? '同條件再撞'
        : '再撞一次'
      : mode === 'archive'
        ? '回圖鑑'
        : win
          ? level === 5
            ? '再闖五關'
            : '下一關'
          : '重新挑戰'
  text('againLabel', again)
  icon('againIcon', mode === 'sample' ? 'dice' : mode === 'archive' ? 'collection' : win ? 'arrow' : 're')
  const short = resultType === 'short'
  let tag = id2(level) + '  /  ' + stage(level).name
  let title, detail, info
  if (win) {
    title = level === 5 && cleared === 5 ? 'ALL CLEAR!' : award.perfect ? 'PERFECT!' : 'SAFE EXIT!'
    tag += '　' + chain + ' 連勝'
    detail =
      level === 5
        ? cleared === 5
          ? '五關全破！鑽石成功到手。'
          : '軌道任務完成！本輪通過 ' + cleared + ' 關。'
        : '下一關　' + stage(level + 1).name + (bonus ? '　+' + bonus + ' 秒' : '')
    info = race.t.toFixed(2) + ' 秒　+' + fmt(award.points) + ' 分　總分 ' + fmt(points)
  } else if (hit) {
    const { name, line, id, hit: h } = lastHit
    title = name
    detail = line
    tag =
      (mode === 'archive' ? '圖鑑重播' : mode === 'sample' ? '泡棉試撞' : stage(level).name) +
      '　/　#' +
      id2(id + 1) +
      (logbook?.fresh ? '　新收集！' : '')
    info =
      h.speed.toFixed(1) +
      ' m/s　·　' +
      reasons[h.why] +
      (h.entry !== null ? '　·　距門 ' + h.entry.toFixed(2) + ' m 起滑' : '')
    info += '　·　凹陷 ' + lastHit.depth.toFixed(1) + ' cm'
    if (mode === 'campaign' && (h.why === 'orbit' || h.why === 'charge')) detail = '紫區按住滑行，綠區再放開！'
  } else {
    title = short ? 'TOO EARLY!' : 'TIME UP!'
    detail = short ? '滑得太早，半路就停下了。' : '門關上了，差一點！'
    info = race.orbital
      ? '紫區按住滑行蓄力，白線進綠區再放開。'
      : short
        ? '等白線進入綠區再滑。'
        : race.ice
          ? '進入藍色區域後放開加速，保留速度。'
          : '再加快連點速度，按住不會加速喔。'
  }
  $('endTitle').classList.toggle('chinese', hit)
  text('endTag', tag)
  text('endTitle', title)
  text('joke', detail)
  text('metrics', info)
  activeSince = performance.now()
}

addEventListener('keydown', (e) => {
  if (
    $('album').open ||
    $('lab').open ||
    $('photoWindow').open ||
    $('pauseWindow').open ||
    e.ctrlKey ||
    e.altKey ||
    e.metaKey
  )
    return
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (page === 'run') pause()
    else if (page === 'result') home()
    return
  }
  if (
    e.code === 'Space' &&
    page !== 'run' &&
    document.activeElement?.tagName === 'BUTTON' &&
    document.activeElement.matches(':focus-visible')
  )
    return
  const key = {
    Space: 'dash',
    ArrowDown: 'slide',
    KeyS: 'slide',
    KeyD: 'swap',
    ArrowRight: 'swap',
    ArrowLeft: 'swap',
  }[e.code]
  if (!key) return
  e.preventDefault()
  if (e.repeat) return
  if (page === 'run') input(key, e.code === 'ArrowRight' ? 1 : e.code === 'ArrowLeft' ? -1 : 0, e.code)
  else if (e.code === 'Space') {
    if (page === 'home') campaign()
    else if (page === 'result' && performance.now() - activeSince > 350) primary()
  }
})
addEventListener('keyup', (e) => {
  if (e.code === 'KeyS' || e.code === 'ArrowDown') release(e.code)
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden && page === 'run' && race?.active) pause()
  frameTime = performance.now()
})
addEventListener('resize', () => {
  resize()
  draw(0)
})
function draw(dt) {
  display(dt, race, page === 'result' ? 2.4 : timeInPage, {
    inspect: inspecting,
    result: page === 'result',
    win: resultType === 'win',
    tiltX,
    tiltY,
  })
}
function loop() {
  requestAnimationFrame(loop)
  const now = performance.now(),
    delta = Math.max(0, (now - frameTime) / 1000)
  if (document.hidden || paused || $('album').open || $('lab').open || $('photoWindow').open) {
    frameTime = now
    return
  }
  const idle = page === 'home' || page === 'result' || (page === 'run' && race.phase === 'ready')
  const orbiting = !!drag || Math.abs(tiltX) + Math.abs(tiltY) > 0.001
  if (idle && !orbiting && delta < (page === 'result' && resultType === 'hit' ? 1 / 12 : 1 / 34)) return
  if (!drag && orbiting) {
    const fade = Math.exp(-5.8 * Math.min(0.08, delta))
    tiltX *= fade
    tiltY *= fade
  }
  frameTime = now
  const dt = Math.min(0.1, delta)
  timeInPage += page === 'hit' ? Math.min(0.21, delta) : dt
  if (page === 'run' && race.phase !== 'ready') advance(now)
  if (page === 'finish' && timeInPage > (resultType === 'win' ? 0.82 : 0.5)) result()
  if (page === 'hit') {
    const t = timeInPage
    show('bang', t > 0.205 && t < 0.8)
    if (t > 0.205 && t < 0.8) $('bang').style.opacity = clamp((0.81 - t) * 5)
    if (t >= 1.78) {
      display(0, race, t)
      if (!printed) {
        printed = snap()
        if (mode !== 'archive') {
          logbook = register(lastHit, printed)
          if (!logbook.saved) note('瀏覽器限制了儲存空間，這次的撞痕暫存在本頁。')
        }
      }
      result()
    }
  }
  draw(dt)
  if (page === 'run' && (!idle || delta > 0.07)) adapt(delta)
}
home()
frameTime = performance.now()
loop()
