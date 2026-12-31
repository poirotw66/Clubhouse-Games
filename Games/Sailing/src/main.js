import { RenderBudget, pixelRatio } from '@clubhouse/shared/renderBudget';
// 海灣帆航 — entry point: boot WebGL, run the race loop, drive the HUD.

import { presentGame } from '@clubhouse/shared/flagship';
presentGame('10', '海灣帆航', '群島探險');
import { ISLANDS, VOYAGES, makeVoyage, tideAt, carryBoat, LOG_KEY, readLog, logVoyage } from './archipelago.js';
import { createIslands } from './islands.js';
import { buildChart } from './chart.js';
import { createContext, resize } from './gl.js';
import { createSky } from './sky.js';
import { createOcean } from './ocean.js';
import { createSpraySystem } from './spray.js';
import { createSolidProgram } from './solid.js';
import { createBoat } from './boat.js';
import { createBoatState, createWind, stepSailing, pointOfSail, NO_GO } from './sailing.js';
import { createAssist, steerTo, wrap } from './assist.js';
import { createCoach } from './coach.js';
import { createCamera } from './camera.js';
import { createInput } from './input.js';
import { createCourse as loadCourseDef } from './courses.js';
import { listCourses } from './courses.js';
import { createMarks, gatePosts, markKind } from './marks.js';
import { clamp } from './math.js';
import {
  sfxCountdown,
  sfxFinish,
  sfxGateClear,
  sfxGust,
  sfxLuff,
  sfxMarkRound,
  sfxTrimSweet,
  sfxUnlock,
} from './sfx.js';
import { haptic, particles, shake } from '@clubhouse/shared/juice';
import { createResultOverlay } from '@clubhouse/shared/resultOverlayDom';
import { openOriginLoreModal } from '@clubhouse/shared/originLoreDom';
import { SAILING_LORE } from '@clubhouse/shared/lore/vanillaDom';
import {
  bestFor,
  isUnlocked,
  loadProgress,
  recordFinish,
  recordRegatta,
} from './progress.js';
import { createGhostPlayback, createGhostRecorder, loadGhost, saveGhost } from './ghost.js';
import { createRival, pickRaceRivals } from './rivals.js';
import { createCockpit } from './cockpit.js';
import { createBeatPractice, createPracticeTrack, drawPracticeChart, PRACTICE_WINDS, speedTowardGate } from './beat-practice.js';

const WAVE_AMP = 1.0;
const WAVE_AMP_EASY = 0.45;
const EASY_KEY = 'sailing-easy';
const TUTORIAL_KEY = 'sailing-tutorial-v1';
const PLACE_POINTS = [5, 3, 1];
const SUN_DIR = (() => {
  const a = (28 * Math.PI) / 180;
  const e = (42 * Math.PI) / 180;
  return [
    Math.cos(e) * Math.sin(a),
    Math.sin(e),
    Math.cos(e) * Math.cos(a),
  ];
})();

const HORIZON = [0.30, 0.56, 0.76];
const DEEP = [0.008, 0.068, 0.185];
const SHALLOW = [0.025, 0.34, 0.42];

function publicAsset(rel) {
  try {
    return new URL(rel.replace(/^\/+/, ''), document.baseURI).href;
  } catch {
    return `./${rel.replace(/^\/+/, '')}`;
  }
}

/** @typedef {'practice'|'trial'|'race'|'regatta'|'voyage'} PlayMode */

function $(sel) {
  return document.querySelector(sel);
}

function formatTime(sec) {
  if (sec == null || Number.isNaN(sec)) return '—';
  const tenths = Math.round(sec * 10);
  const m = Math.floor(tenths / 600);
  const s = (tenths % 600) / 10;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function boot() {
  const canvas = $('#gl');
  let gl;
  try {
    gl = createContext(canvas);
  } catch (err) {
    const el = $('#boot-error');
    el.hidden = false;
    el.textContent = '此瀏覽器不支援 WebGL2，無法啟動 3D 帆船。';
    console.error(err);
    return;
  }

  try {
    startGame(gl, canvas);
  } catch (err) {
    const el = $('#boot-error');
    el.hidden = false;
    el.textContent = `啟動失敗：${err?.message || err}`;
    console.error(err);
  }
}

function startGame(gl, canvas) {
  const sky = createSky(gl);
  const ocean = createOcean(gl);
  ocean.useSkyTexture(sky.texture);
  const spray = createSpraySystem(gl);
  const solid = createSolidProgram(gl);
  const boatMesh = createBoat(gl, solid);
  const rivalMeshes = [createBoat(gl, solid), createBoat(gl, solid)];
  const ghostMesh = createBoat(gl, solid);

  let progress = loadProgress();
  /** @type {PlayMode} */
  let playMode = 'trial';
  let practiceWind = 'east';
  let practiceTrack = null;
  const practiceRuns = { east: [], west: [] };
  const isPractice = () => playMode === 'practice';
  const exploring = () => playMode === 'voyage';
  let selected = 0;
  let grounded = false;
  let usedAssist = false;
  let drawIslands;
  const seaLabel = $('#voyage-sea');
  const chart = $('#voyage-chart');
  const paintChart = buildChart(chart, (i) => {
    selected = i;
    refreshMenuMeta();
  });
  let log = {};
  try { log = readLog(localStorage.getItem(LOG_KEY)); } catch { /* Session only. */ }
  const voyageKey = () => VOYAGES[selected].id + (usedAssist ? '-easy' : '-pro');
  const easyHelm = () => input.easy && !isPractice();
  let courseId = 'harbor';
  let course = loadCourseDef(courseId);
  let regattaQueue = [];
  let regattaIndex = 0;
  let regattaPoints = 0;
  let regattaPlaces = [];

  const wind = createWind(1, course.wind);
  const marks = createMarks(gl, solid, course);
  const camera = createCamera();
  const input = createInput(document.body);
  const assist = createAssist();
  const coach = createCoach();
  const ghostRecorder = createGhostRecorder();
  /** @type {ReturnType<typeof createGhostPlayback>|null} */
  let ghostPlayback = null;
  /** @type {ReturnType<typeof createRival>[]} */
  let rivals = [];

  input.easy = localStorage.getItem(EASY_KEY) !== 'off';
  let bestTime = bestFor(progress, courseId, input.easy ? 'easy' : 'pro');

  input.onEasyChange = (on) => {
    localStorage.setItem(EASY_KEY, on ? 'on' : 'off');
    if (exploring()) usedAssist ||= on;
    bestTime = exploring() ? log[voyageKey()]?.time : bestFor(progress, courseId, on ? 'easy' : 'pro');
    if (on) {
      input.autoTrim = true;
      showToast('簡單模式：按住 ↑ 加速，← → 轉彎衝閘門！');
    } else {
      showToast('專業模式：自己控帆，挑戰更短完賽時間');
    }
    syncEasyUi();
    updateHud(0);
    refreshMenuMeta();
  };

  let tackTarget = null;
  let tackTimer = 0;
  let perfectGates = 0;
  const minimap = $('#minimap');
  const miniCtx = minimap.getContext('2d');

  let boat = createBoatState(course.start.heading);
  boat.x = course.start.x;
  boat.z = course.start.z;
  boat.surge = 9.0;
  marks.reset(boat);
  assist.reset(boat, wind);

  for (const g of course.gates) {
    if (g.halfWidth != null && g._half == null) g._half = g.halfWidth;
  }

  /** @type {'menu'|'countdown'|'racing'|'finished'} */
  let phase = 'menu';
  let countdown = 3.2;
  let raceTime = 0;
  let elapsed = 0; // Physical time never rewinds when a perfect gate reduces the score.
  /** @type {{ name: string, time: number }[]} */
  let splits = [];
  let toastTimer = 0;
  let lastTrimSweet = false;
  let luffSfxCooldown = 0;

  const wake = [];
  let wakeAcc = 0;

  const hud = {
    speed: $('#hud-speed'),
    wind: $('#hud-wind'),
    awa: $('#hud-awa'),
    windTip: $('#hud-wind-tip'),
    point: $('#hud-point'),
    trim: $('#hud-trim'),
    trimFill: $('#trim-fill'),
    trimIdeal: $('#trim-ideal'),
    mark: $('#hud-mark'),
    time: $('#hud-time'),
    best: $('#hud-best'),
    dist: $('#hud-dist'),
    progress: $('#hud-progress'),
    splits: $('#hud-splits'),
    auto: $('#btn-autotrim'),
    compass: $('#wind-needle'),
    arrow: $('#cp-arrow'),
    guide: $('#cp-guide'),
    guideTip: $('#hud-guide'),
    tackBtn: $('#btn-tack'),
    windCue: $('#wind-cue'),
    windCueArrow: $('#wind-cue .wind-cue-arrow'),
    windCueLabel: $('#wind-cue-label'),
    courseCue: $('#course-cue'),
    courseCueArrow: $('#course-cue-arrow'),
    goBtn: $('#btn-go'),
    keyGo: document.querySelector('.key-go'),
    gateBeacon: $('#gate-beacon'),
    gateBeaconName: $('#gate-beacon-name'),
    gateBeaconDist: $('#gate-beacon-dist'),
    speedReadout: $('#speed-readout'),
    speedValue: $('#speed-value'),
    speedMs: $('#speed-ms'),
    speedBarFill: $('#speed-bar-fill'),
    coach: $('#coach'),
    coachText: $('#coach-text'),
    toast: $('#toast'),
    countdown: $('#countdown'),
    tutorial: $('#tutorial-tip'),
    raceStandings: $('#race-standings'),
    gustBadge: $('#gust-badge'),
    courseLabel: $('#hud-course'),
    modeLabel: $('#hud-mode'),
  };

  const resultOverlay = createResultOverlay(document.body);
  // Keep the retry button within reach even with all six gate splits.
  resultOverlay.root.setAttribute('data-compact-stats', '');
  const practiceResult = $('#practice-result');

  function modeKey() {
    return input.easy ? 'easy' : 'pro';
  }

  function showToast(text) {
    hud.toast.textContent = text;
    hud.toast.classList.add('show');
    toastTimer = 2.2;
  }

  const cockpit = createCockpit(document.body, { showToast });

  function syncEasyUi() {
    const easy = easyHelm();
    input.lockTrim = isPractice();
    document.body.classList.toggle('easy-mode', easy);
    for (const g of course.gates) {
      if (g._half != null) g.halfWidth = easy ? g._half * 1.25 : g._half;
    }
    marks.refreshPosts();
    if (hud.goBtn) hud.goBtn.hidden = !easy;
    if (hud.tackBtn) hud.tackBtn.hidden = !easy;
    document.querySelectorAll('[data-hold="trimIn"], [data-hold="trimOut"]').forEach((el) => {
      el.hidden = easy || isPractice();
    });
    cockpit.syncMode(easy);
  }

  if (input.easy) input.autoTrim = true;
  syncEasyUi();

  function refreshMenuMeta() {
    const list = $('#course-list');
    if (!list) return;
    list.replaceChildren();
    chart.hidden = !exploring();
    if (exploring()) paintChart(selected, log);
    list.hidden = exploring() || isPractice() || playMode === 'regatta';
    $('#practice-winds').hidden = !isPractice();
    $('#mode-hint').textContent = {
      voyage: '穿越綠色航門返港得一星。全程避開島岸、完美穿門兩次，各加一星。',
      practice: '固定風向，自行掌舵，穿過兩座浮標之間。完賽後可比較同一風向的兩趟航跡。',
      trial: '選一條航線，和自己的最佳紀錄競速。',
      race: '選一條航線，和兩艘對手船競速。',
      regatta: '依序完成三條航線，按名次累積積分。',
    }[playMode];
    $('#btn-start').textContent = exploring() ? '出發探險' : isPractice() ? '開始迎風練習' : '開始航行';
    for (const c of listCourses()) {
      const unlocked = isUnlocked(progress, c.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `course-card${courseId === c.id ? ' selected' : ''}${unlocked ? '' : ' locked'}`;
      btn.disabled = !unlocked;
      btn.dataset.course = c.id;
      btn.setAttribute('aria-pressed', String(courseId === c.id));
      const easyBest = bestFor(progress, c.id, 'easy');
      const proBest = bestFor(progress, c.id, 'pro');
      btn.innerHTML = `
        <span class="course-card-name">${c.name}${unlocked ? '' : ' 🔒'}</span>
        <span class="course-card-blurb">${c.blurb}</span>
        <span class="course-card-best">最佳 簡單 ${formatTime(easyBest)} · 專業 ${formatTime(proBest)}</span>
      `;
      btn.addEventListener('click', () => {
        if (!unlocked) return;
        courseId = c.id;
        refreshMenuMeta();
        list.querySelector(`[data-course="${courseId}"]`)?.focus();
      });
      list.appendChild(btn);
    }

    document.querySelectorAll('[data-play-mode], [data-practice-wind]').forEach((el) => {
      const selected = el.dataset.playMode === playMode || el.dataset.practiceWind === practiceWind;
      el.classList.toggle('selected', selected);
      el.setAttribute('aria-pressed', String(selected));
    });

    if (exploring()) {
      const id = VOYAGES[selected].id;
      const meta = $('#menu-meta');
      meta.hidden = false;
      meta.textContent = '航海誌　' + VOYAGES[selected].name + '　簡單 ' + formatTime(log[id+'-easy']?.time) + '　專業 ' + formatTime(log[id+'-pro']?.time);
      return;
    }
    const reg = progress.regatta;
    const meta = $('#menu-meta');
    if (meta) {
      meta.hidden = isPractice();
      meta.textContent = `出航 ${progress.races} 次 · 海灣盃 ${reg.wins} 勝 / 最佳 ${reg.bestPoints ?? '—'} 分`;
    }
  }

  function applyCourse(id) {
    courseId = id;
    course = loadCourseDef(courseId);
    for (const g of course.gates) {
      if (g.halfWidth != null) g._half = g.halfWidth;
    }
    marks.setCourse(course);
    wind.applyProfile(course.wind);
    bestTime = bestFor(progress, courseId, modeKey());
    syncEasyUi();
    if (hud.courseLabel) hud.courseLabel.textContent = course.name;
  }

  function setupGhost() {
    ghostPlayback = null;
    if (playMode !== 'trial') return;
    const tape = loadGhost(courseId, modeKey());
    if (tape) ghostPlayback = createGhostPlayback(tape);
  }

  function setupRivals() {
    rivals = [];
    if (exploring() || playMode === 'trial' || isPractice()) return;
    const profiles = pickRaceRivals(courseId.length + regattaIndex);
    profiles.forEach((profile, i) => {
      const tracker = marks.createTracker();
      const rival = createRival(profile, course.start, tracker, (i + 1) * 6 * (i % 2 === 0 ? 1 : -1));
      rival.reset(course.start, wind);
      rivals.push(rival);
    });
  }

  function modeLabelText() {
    if (exploring()) return '群島探險';
    if (playMode === 'race') return '對戰';
    if (playMode === 'regatta') return `海灣盃 ${regattaIndex + 1}/${regattaQueue.length || 3}`;
    return '計時賽';
  }

  function beginRaceSession() {
    document.body.classList.remove('menu-screen');
    document.body.classList.toggle('practice-session', isPractice());
    $('#practice-hud').hidden = !isPractice();
    $('#cockpit')?.classList.remove('hidden');
    $('#cockpit-controls')?.classList.remove('hidden');
    $('#tactical-ticker')?.classList.remove('hidden');
    if (exploring()) {
      course = makeVoyage(VOYAGES[selected]);
      drawIslands ??= createIslands(gl, solid);
      for (const gate of course.gates) gate._half = gate.halfWidth;
      marks.setCourse(course);
      syncEasyUi();
    } else if (isPractice()) {
      course = createBeatPractice(practiceWind);
      marks.setCourse(course);
      syncEasyUi();
    } else if (playMode === 'regatta') {
      regattaQueue = listCourses().map((c) => c.id);
      regattaIndex = 0;
      regattaPoints = 0;
      regattaPlaces = [];
      applyCourse(regattaQueue[0]);
    } else {
      applyCourse(courseId);
    }
    if (hud.modeLabel) hud.modeLabel.textContent = modeLabelText();
    setupRivals();
    resetRace();
    phase = 'countdown';
  }

  function renderSplits() {
    const gates = course.gates;
    hud.splits.innerHTML = gates.map((g, i) => {
      const done = i < marks.nextIndex;
      const next = i === marks.nextIndex;
      const split = splits[i];
      const time = split ? formatTime(split.time) : '—';
      return `<li class="${done ? 'done' : ''} ${next ? 'next' : ''}"><span>${g.name}</span><span>${time}</span></li>`;
    }).join('');
  }

  function courseBounds() {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const g of course.gates) {
      minX = Math.min(minX, g.x);
      maxX = Math.max(maxX, g.x);
      minZ = Math.min(minZ, g.z);
      maxZ = Math.max(maxZ, g.z);
    }
    const m = 42;
    return { minX: minX - m, maxX: maxX + m, minZ: minZ - m, maxZ: maxZ + m };
  }

  const MINI_SCALE = 2;
  const GATE_LABELS = ['起', '1', '2', '3', '4', '5'];

  function markerPath(ctx, px, pz, h, len, halfW) {
    const fx = Math.sin(h);
    const fz = Math.cos(h);
    ctx.beginPath();
    ctx.moveTo(px + fx * len, pz + fz * len);
    ctx.lineTo(px - fx * len * 0.6 + fz * halfW, pz - fz * len * 0.6 - fx * halfW);
    ctx.lineTo(px - fx * len * 0.6 - fz * halfW, pz - fz * len * 0.6 + fx * halfW);
    ctx.closePath();
  }

  function drawMinimap() {
    const ctx = miniCtx;
    const w = minimap.width / MINI_SCALE;
    const h = minimap.height / MINI_SCALE;
    ctx.setTransform(MINI_SCALE, 0, 0, MINI_SCALE, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(6, 22, 34, 0.66)';
    ctx.fillRect(0, 0, w, h);

    const { minX, maxX, minZ, maxZ } = courseBounds();
    const pad = 14;
    const s = Math.min((w - pad * 2) / (maxX - minX), (h - pad * 2) / (maxZ - minZ));
    const ox = (w - (maxX - minX) * s) * 0.5;
    const oz = (h - (maxZ - minZ) * s) * 0.5;
    const tx = (x) => ox + (clamp(x, minX, maxX) - minX) * s;
    const tz = (z) => oz + (clamp(z, minZ, maxZ) - minZ) * s;
    const nextIndex = marks.nextIndex;
    if (exploring()) {
      for (const island of ISLANDS) {
        ctx.fillStyle = '#61995b';
        ctx.strokeStyle = '#f7d99b';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(tx(island.x),tz(island.z),island.radius*s,0,Math.PI*2);
        ctx.fill();
        ctx.stroke();
      }
    }

    for (let j = 0; j < course.gates.length - 1; j++) {
      const a = course.gates[j];
      const b = course.gates[j + 1];
      const done = nextIndex > j + 1;
      const active = nextIndex === j + 1;
      const ax = tx(a.x);
      const az = tz(a.z);
      const bx = tx(b.x);
      const bz = tz(b.z);
      ctx.strokeStyle = active ? 'rgba(44,181,168,0.95)'
        : done ? 'rgba(232,244,246,0.16)' : 'rgba(232,244,246,0.34)';
      ctx.lineWidth = active ? 2.4 : 1.5;
      ctx.setLineDash(done ? [3, 3] : []);
      ctx.beginPath();
      ctx.moveTo(ax, az);
      ctx.lineTo(bx, bz);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    course.gates.forEach((g, i) => {
      if (g.isFinish) return;
      const finishNext = marks.nextGate?.isFinish;
      const isNext = i === nextIndex || (finishNext && i === 0);
      const done = i < nextIndex && !(finishNext && i === 0);
      const tint = isNext ? '#2cb5a8' : done ? 'rgba(160,170,180,0.5)' : 'rgba(240,122,42,0.9)';
      const cx = tx(g.x);
      const cz = tz(g.z);

      if (markKind(g) === 'gate') {
        const p = gatePosts(finishNext && i === 0 ? marks.nextGate : g);
        ctx.strokeStyle = tint;
        ctx.lineWidth = isNext ? 3 : 2;
        ctx.beginPath();
        ctx.moveTo(tx(p.left.x), tz(p.left.z));
        ctx.lineTo(tx(p.right.x), tz(p.right.z));
        ctx.stroke();
      } else {
        ctx.strokeStyle = tint;
        ctx.beginPath();
        ctx.arc(cx, cz, isNext ? 8 : 6, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = tint;
      ctx.beginPath();
      ctx.arc(cx, cz, isNext ? 9 : 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isNext || !done ? '#06212c' : 'rgba(232,244,246,0.75)';
      ctx.font = '700 10px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(finishNext && i === 0 ? '終' : GATE_LABELS[i] ?? String(i), cx, cz + 0.5);
    });

    for (const rival of rivals) {
      markerPath(ctx, tx(rival.boat.x), tz(rival.boat.z), rival.boat.heading, 6, 4);
      ctx.fillStyle = `rgb(${rival.profile.tint.map((v) => Math.round(v * 255)).join(',')})`;
      ctx.fill();
    }

    if (ghostPlayback && phase === 'racing') {
      const g = ghostPlayback.sample(elapsed);
      markerPath(ctx, tx(g.x), tz(g.z), g.heading, 6, 4);
      ctx.fillStyle = 'rgba(180,220,255,0.55)';
      ctx.fill();
    }

    const bx = tx(boat.x);
    const bz = tz(boat.z);
    if (input.easy && marks.nextGate && phase !== 'finished') {
      const rec = assist.recommend(boat, wind, marks.nextGate, input.easy);
      ctx.strokeStyle = 'rgba(142,247,210,0.9)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(bx, bz);
      ctx.lineTo(bx + Math.sin(rec.heading) * 22, bz + Math.cos(rec.heading) * 22);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    markerPath(ctx, bx, bz, boat.heading, 8, 5.5);
    ctx.fillStyle = '#e8f4f6';
    ctx.strokeStyle = 'rgba(6,22,34,0.9)';
    ctx.lineWidth = 1.2;
    ctx.fill();
    ctx.stroke();

    const wx = w - 17;
    const wz = 15;
    const blowing = wind.from + Math.PI;
    ctx.strokeStyle = 'rgba(240,122,42,0.9)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(wx - Math.sin(blowing) * 8, wz - Math.cos(blowing) * 8);
    ctx.lineTo(wx + Math.sin(blowing) * 4, wz + Math.cos(blowing) * 4);
    ctx.stroke();
    markerPath(ctx, wx + Math.sin(blowing) * 4, wz + Math.cos(blowing) * 4, blowing, 5, 3.6);
    ctx.fillStyle = 'rgba(240,122,42,0.9)';
    ctx.fill();
    ctx.fillStyle = 'rgba(240,122,42,0.95)';
    ctx.font = '700 8px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('風', wx, wz + 15);
  }

  function updateStandings() {
    const el = hud.raceStandings;
    if (!el) return;
    if (exploring() || playMode === 'trial' || isPractice() || phase === 'menu') {
      el.hidden = true;
      return;
    }
    el.hidden = false;
    const rows = [
      { id: 'player', name: '你', time: phase === 'finished' ? raceTime : null, progress: marks.nextIndex, you: true },
      ...rivals.map((r) => ({
        id: r.profile.id,
        name: r.profile.name,
        time: r.finishTime,
        progress: r.nextIndex,
        you: false,
      })),
    ];
    rows.sort((a, b) => {
      if (a.time != null && b.time != null) return a.time - b.time;
      if (a.time != null) return -1;
      if (b.time != null) return 1;
      return b.progress - a.progress;
    });
    el.innerHTML = rows.map((r, i) => (
      `<div class="stand-row${r.you ? ' you' : ''}">`
      + `<span class="stand-who"><b class="stand-rank">${i + 1}</b>`
      + `<img class="stand-avatar" src="${publicAsset(`portraits/${r.id}.jpg`)}" alt="" aria-hidden="true" />`
      + `<span>${r.name}</span></span>`
      + `<span class="stand-val">${r.time != null ? formatTime(r.time) : `${r.progress}/${course.gates.length}`}</span></div>`
    )).join('');
  }

  const pauseDialog = $('#sailing-pause');
  const gauges = $('#pause-gauges');
  const instruments = $('#cockpit');
  const compact = window.matchMedia('(max-width: 1000px), (pointer: coarse)');
  const active = () => phase === 'countdown' || phase === 'racing';
  const loreOpen = () => document.querySelector('[data-clubhouse-lore-modal="1"]');
  function pauseRace() {
    if (!active() || pauseDialog.open || !hud.tutorial.hidden || !$('#help-panel').hidden || loreOpen()) return;
    input.releaseControls();
    gauges.hidden = isPractice() || !compact.matches;
    if (!gauges.hidden) gauges.append(instruments);
    pauseDialog.showModal();
  }
  function resumeRace() {
    if (pauseDialog.open) pauseDialog.close();
    if (gauges.contains(instruments)) $('.top-bar').after(instruments);
    gauges.open = false;
    input.releaseControls();
    canvas.focus({ preventScroll: true });
  }
  $('#btn-pause').addEventListener('click', pauseRace);
  $('#pause-resume').addEventListener('click', resumeRace);
  $('#pause-restart').addEventListener('click', resetRace);
  $('#pause-menu').addEventListener('click', openMenu);
  pauseDialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    resumeRace();
  });
  window.addEventListener('blur', pauseRace);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseRace();
  });
  window.addEventListener('keydown', (event) => {
    if (!active() || event.repeat || loreOpen() || !hud.tutorial.hidden) return;
    if (!$('#help-panel').hidden) {
      if (event.code === 'Escape') $('#btn-help-close').click();
      return;
    }
    if (event.code !== 'KeyP' && event.code !== 'Escape') return;
    event.preventDefault();
    if (pauseDialog.open) resumeRace();
    else pauseRace();
  });

  function resetRace() {
    resumeRace();
    $('#btn-pause').hidden = false;
    $('#race-summary').hidden = isPractice();
    seaLabel.hidden = !exploring();
    if (exploring()) {
      grounded = false;
      usedAssist = input.easy;
      bestTime = log[voyageKey()]?.time;
    }
    boat = createBoatState(course.start.heading);
    boat.x = course.start.x;
    boat.z = course.start.z;
    boat.surge = course.start.surge ?? 9.0;
    boat.speed = boat.surge;
    elapsed = 0;
    now = 0;
    wind.applyProfile(course.wind);
    if (isPractice()) {
      boat.vz = boat.surge;
      boat.awa = Math.atan2(Math.sin(wind.from) * wind.speed, Math.cos(wind.from) * wind.speed + boat.surge);
      practiceTrack = createPracticeTrack(boat);
      practiceResult.close();
    }
    marks.reset(boat);
    assist.reset(boat, wind);
    coach.reset();
    hud.coach.hidden = true;
    hud.toast.classList.remove('show');
    toastTimer = 0;
    tackTarget = null;
    perfectGates = 0;
    phase = 'countdown';
    countdown = isPractice() ? 2 : 3;
    raceTime = 0;
    splits = [];
    wake.length = 0;
    spray.reset();
    document.body.classList.remove('full-sail-surge');
    ghostRecorder.reset();
    setupGhost();
    for (const rival of rivals) rival.reset(course.start, wind);
    camera.snap(boat);
    resultOverlay.hide();
    const btnToMenu = document.getElementById('btn-to-menu');
    if (btnToMenu) btnToMenu.style.display = 'inline-flex';
    cockpit.reset();
    hud.countdown.hidden = false;
    hud.countdown.textContent = isPractice() ? '2' : '3';
    lastTrimSweet = false;
    if (hud.courseLabel) hud.courseLabel.textContent = course.name;
    if (hud.modeLabel) hud.modeLabel.textContent = modeLabelText();
    renderSplits();
    updateStandings();
    updateHud(0);
  }

  $('#btn-restart')?.addEventListener('click', () => {
    if (phase === 'menu') return;
    resetRace();
  });
  $('#practice-restart').addEventListener('click', resetRace);
  $('#practice-again').addEventListener('click', resetRace);
  $('#practice-mirror').addEventListener('click', () => {
    practiceWind = practiceWind === 'east' ? 'west' : 'east';
    beginRaceSession();
  });
  $('#practice-menu').addEventListener('click', openMenu);
  practiceResult.addEventListener('cancel', (event) => {
    event.preventDefault();
    openMenu();
  });
  $('#btn-help')?.addEventListener('click', () => {
    input.releaseControls();
    $('#help-panel').hidden = !$('#help-panel').hidden;
  });
  $('#btn-help-close')?.addEventListener('click', () => {
    $('#help-panel').hidden = true;
    resumeRace();
  });
  const openSailingLore = () => {
    openOriginLoreModal({ dossier: SAILING_LORE });
  };
  $('#btn-lore')?.addEventListener('click', openSailingLore);
  $('#btn-hud-lore')?.addEventListener('click', openSailingLore);

  function updateGuide() {
    const gate = marks.nextGate;
    const on = Boolean(input.easy && gate && phase !== 'finished' && phase !== 'menu');
    hud.guide.hidden = !on;
    hud.guideTip.hidden = !on;
    if (!on) return;

    const rec = assist.recommend(boat, wind, gate, true);
    const rel = wrap(rec.heading - boat.heading);
    hud.guide.style.transform = `rotate(${(rel * 180) / Math.PI}deg)`;
    const deg = (rel * 180) / Math.PI;
    const aligned = Math.abs(deg) < 12;
    const side = wrap(wind.from - rec.heading) >= 0 ? '右' : '左';
    let text;
    if (tackTarget !== null) text = '換舷中…';
    else if (rec.approach) text = markKind(gate) === 'round' ? '靠近浮標左舷繞！' : '對準閘門衝！';
    else if (!aligned) text = `向${deg > 0 ? '右' : '左'}轉對準`;
    else if (rec.beating) text = `對準中（${side}舷）· 按 ↑`;
    else text = '航向正確 · 按 ↑ 衝刺';
    hud.guideTip.textContent = text;
    hud.guideTip.classList.toggle('good', aligned || Boolean(rec.approach));
  }

  function windQuarter(awaDeg) {
    const a = Math.abs(awaDeg);
    const side = awaDeg >= 0 ? '右' : '左';
    if (a < 32) return '正前方';
    if (a < 75) return `${side}前方`;
    if (a < 115) return `正${side}側`;
    if (a < 155) return `${side}後方`;
    return '正後方';
  }

  /** True-wind angle from the bow (−π..π). Arcade speeds make AWA look like irons on a run. */
  function trueWindAngle() {
    return wrap(boat.heading - wind.from);
  }

  /** Irons for coaching / cues: use TWA in easy mode so a fast run is not labelled 頂風. */
  function inIronsNow() {
    const angle = input.easy ? trueWindAngle() : boat.awa;
    return Math.abs(angle) < NO_GO;
  }

  function updateWindCue() {
    const cue = hud.windCue;
    if (!cue) return;
    if (phase === 'finished' || phase === 'menu') {
      cue.hidden = true;
      return;
    }

    const px = boat.x + Math.sin(boat.heading) * 5.2;
    const pz = boat.z + Math.cos(boat.heading) * 5.2;
    const ndc = camera.project(px, boat.waterY + 3.4, pz);
    if (!ndc) {
      cue.hidden = true;
      return;
    }

    cue.hidden = false;
    cue.style.left = `${(ndc.x * 0.5 + 0.5) * 100}%`;
    cue.style.top = `${(1 - (ndc.y * 0.5 + 0.5)) * 100}%`;

    const blowing = wind.from + Math.PI;
    const windScreen = wrap(blowing - camera.viewHeading);
    hud.windCueArrow.style.transform = `rotate(${(windScreen * 180) / Math.PI}deg)`;

    const holding = input.holdingCourse;
    const gate = marks.nextGate;
    const showCourse = Boolean(input.easy && gate);
    if (hud.courseCue) hud.courseCue.hidden = !showCourse;

    let courseLabel = '';
    if (showCourse && hud.courseCueArrow) {
      const rec = assist.recommend(boat, wind, gate, true);
      const courseScreen = wrap(rec.heading - camera.viewHeading);
      const scale = holding ? 1.12 : 1;
      hud.courseCueArrow.style.transform =
        `rotate(${(courseScreen * 180) / Math.PI}deg) scale(${scale})`;
      const side = wrap(wind.from - rec.heading) >= 0 ? '右' : '左';
      courseLabel = rec.approach
        ? (markKind(gate) === 'round' ? '前進・左舷繞標' : '前進・衝向閘門')
        : rec.beating
          ? `前進・搶風${side}舷`
          : '前進・直指目標';
    }

    const cueAngleDeg = ((input.easy ? trueWindAngle() : boat.awa) * 180) / Math.PI;
    const inIrons = inIronsNow();
    const luffing = boat.luffing > 0.35;
    cue.classList.toggle('nogo', inIrons);
    cue.classList.toggle('good', !inIrons && !luffing);
    cue.classList.toggle('holding', holding);
    cue.classList.toggle('gust', Boolean(wind.gusting));
    hud.goBtn?.classList.toggle('holding', holding);
    hud.keyGo?.classList.toggle('holding', holding);

    let label = courseLabel || `風從${windQuarter(cueAngleDeg)}`;
    if (wind.gusting) label = `陣風！${label}`;
    if (inIrons) {
      label = showCourse || input.easy
        ? '頂風紅區・轉開再加速'
        : '頂風紅區・← → 轉舵離開';
    } else if (input.easy && courseLabel) {
      label = holding ? `${courseLabel}・加速中` : `${courseLabel}・按住加速`;
      if (wind.gusting) label = `陣風・${label}`;
    } else if (luffing && !input.autoTrim) {
      label = '帆在抖・收帆 Z';
    } else if (!input.autoTrim) {
      const a = Math.abs(cueAngleDeg);
      const windBit = `風從${windQuarter(cueAngleDeg)}`;
      if (a < 75) label = courseLabel ? `${courseLabel}・收帆 Z` : `${windBit}・收帆 Z`;
      else if (a > 115) label = courseLabel ? `${courseLabel}・放帆 X` : `${windBit}・放帆 X`;
      else if (!courseLabel) label = windBit;
    } else if (!courseLabel) {
      label = `風從${windQuarter(cueAngleDeg)}`;
    }
    hud.windCueLabel.textContent = label;
  }

  function updateGateBeacon() {
    const el = hud.gateBeacon;
    if (!el) return;
    const gate = marks.nextGate;
    if (!gate || phase === 'finished' || phase === 'menu') {
      el.hidden = true;
      return;
    }

    const vis = gate.isFinish && markKind(gate) === 'gate'
      ? course.gates[0]
      : gate;
    const worldY = boat.waterY + 5.8;
    const ndc = camera.project(vis.x, worldY, vis.z);

    let sx;
    let sy;
    let offscreen = false;

    if (!ndc) {
      offscreen = true;
      const bearing = Math.atan2(vis.x - boat.x, vis.z - boat.z);
      const rel = wrap(bearing - camera.viewHeading);
      sx = 0.5 + Math.sin(rel) * 0.42;
      sy = 0.5 + Math.max(0.12, Math.cos(rel) * -0.35);
    } else {
      sx = ndc.x * 0.5 + 0.5;
      sy = 1 - (ndc.y * 0.5 + 0.5);
      if (sx < 0.06 || sx > 0.94 || sy < 0.08 || sy > 0.88) {
        offscreen = true;
        const dx = sx - 0.5;
        const dy = sy - 0.5;
        const len = Math.hypot(dx, dy) || 1;
        const nx = dx / len;
        const ny = dy / len;
        const ttx = Math.abs(nx) > 1e-4 ? 0.42 / Math.abs(nx) : Infinity;
        const tty = Math.abs(ny) > 1e-4 ? 0.38 / Math.abs(ny) : Infinity;
        const t = Math.min(ttx, tty);
        sx = 0.5 + nx * t;
        sy = 0.5 + ny * t;
      }
    }

    el.hidden = false;
    el.classList.toggle('offscreen', offscreen);
    el.classList.toggle('round-mark', markKind(gate) === 'round');
    const margin = compact.matches ? 54 / window.innerWidth : 0.07;
    const minY = window.innerHeight < 530 ? 140 : 190;
    el.style.left = `${clamp(sx, margin, 1 - margin) * 100}%`;
    el.style.top = `${clamp(sy, minY / window.innerHeight, 0.82) * 100}%`;
    if (hud.gateBeaconName) hud.gateBeaconName.textContent = gate.name;
    if (hud.gateBeaconDist) {
      hud.gateBeaconDist.textContent = `${marks.distanceToNext(boat).toFixed(0)} m`;
    }
  }

  function updateSpeedReadout() {
    const el = hud.speedReadout;
    if (!el) return;
    const kn = boat.speed * 1.94384;
    const ms = boat.speed;
    if (hud.speedValue) hud.speedValue.textContent = kn.toFixed(1);
    if (hud.speedMs) hud.speedMs.textContent = `${ms.toFixed(1)} m/s`;
    if (hud.speed) hud.speed.textContent = `${kn.toFixed(1)} kn`;
    const pct = clamp(ms / 20.5, 0, 1) * 100;
    if (hud.speedBarFill) hud.speedBarFill.style.width = `${pct}%`;
    el.classList.toggle('boosting', Boolean(input.holdingCourse && input.easy));
    el.classList.toggle('gust', Boolean(wind.gusting));
  }

  function updateHud(dt) {
    if (phase === 'menu') return;
    hudAcc += dt;
    if (hudAcc < 0.08 && dt !== 0) return;
    hudAcc = 0;

    if (isPractice()) {
      const [gate] = course.gates;
      const vmg = speedTowardGate(boat, gate);
      $('#practice-speed').textContent = `${boat.speed.toFixed(1)} m/s`;
      const progressSpeed = $('#practice-vmg');
      progressSpeed.textContent = `${vmg >= -0.05 ? '+' : '−'}${Math.abs(vmg).toFixed(1)} m/s`;
      progressSpeed.dataset.direction = vmg < -0.05 ? 'away' : 'toward';
      $('#practice-distance').textContent = `${Math.hypot(gate.x - boat.x, gate.z - boat.z).toFixed(0)} m`;
      $('#practice-wind').textContent = `${course.name} · ${wind.speed.toFixed(0)} m/s`;
      const heading = (Math.round(boat.heading * 180 / Math.PI) % 360 + 360) % 360;
      $('#practice-wind-angle').textContent = `航向 ${String(heading).padStart(3, '0')}° · 相對風 ${Math.abs(boat.awa * 180 / Math.PI).toFixed(0)}°`;
      $('#practice-clock').textContent = formatTime(raceTime);
      const status = $('#practice-status');
      const inIrons = Math.abs(boat.awa) < NO_GO;
      status.textContent = phase === 'countdown' ? '準備起航' : inIrons ? '頂風失速' : '帆面受風';
      status.classList.toggle('in-irons', phase === 'racing' && inIrons);
      drawPracticeChart($('#practice-chart'), course, { boat });
      return;
    }

    hud.wind.textContent = `真風 ${wind.speed.toFixed(1)} m/s${wind.gusting ? ' 陣' : ''}`;
    const sailAngle = input.easy ? trueWindAngle() : boat.awa;
    hud.point.textContent = pointOfSail(sailAngle).label;

    const awaDeg = (boat.awa * 180) / Math.PI;
    const awaAbs = Math.abs(awaDeg);
    const tipAngle = Math.abs((sailAngle * 180) / Math.PI);
    hud.awa.textContent = `相對風 ${awaAbs.toFixed(0)}° ${awaDeg >= 0 ? '右' : '左'}`;
    let tip = '橫風：好走';
    if (tipAngle < (NO_GO * 180) / Math.PI) tip = '頂風紅區：轉開約 40° 才有推力';
    else if (tipAngle < 55) tip = '搶風：可走，略收帆';
    else if (tipAngle < 120) tip = '橫風／斜順：最快';
    else tip = '順風：可放帆';
    if (boat.luffing > 0.35 && !input.autoTrim) tip = '帆在抖：按 Z 收帆吃滿風';
    if (wind.gusting) tip = `陣風 ${tip}`;
    hud.windTip.textContent = tip;
    hud.windTip.classList.toggle('bad', tipAngle < (NO_GO * 180) / Math.PI || (boat.luffing > 0.35 && !input.autoTrim));
    hud.windTip.classList.toggle('good', tipAngle >= 55 && tipAngle < 120 && boat.luffing < 0.2);

    const trimDeg = (boat.trim * 180) / Math.PI;
    const idealDeg = ((boat.trimIdeal ?? boat.trim) * 180) / Math.PI;
    hud.trim.textContent = input.autoTrim
      ? `自動 ${trimDeg.toFixed(0)}°`
      : `${trimDeg.toFixed(0)}°`;
    const trimPct = clamp(trimDeg / 90, 0, 1);
    const idealPct = clamp(idealDeg / 90, 0, 1);
    hud.trimFill.style.width = `${trimPct * 100}%`;
    hud.trimIdeal.style.left = `${idealPct * 100}%`;
    const trimOk = Math.abs(trimDeg - idealDeg) < 8;
    hud.trimFill.classList.toggle('ok', trimOk);
    if (!input.autoTrim && !input.easy) {
      if (trimOk && !lastTrimSweet) sfxTrimSweet();
      lastTrimSweet = trimOk;
    }

    hud.auto.classList.toggle('active', input.autoTrim);
    hud.auto.setAttribute('aria-pressed', input.autoTrim ? 'true' : 'false');

    const total = course.gates.length;
    if (phase === 'finished') {
      hud.mark.textContent = '完賽';
      hud.dist.textContent = '—';
    } else if (marks.nextGate) {
      hud.mark.textContent = marks.nextGate.name;
      hud.dist.textContent = `${marks.distanceToNext(boat).toFixed(0)} m`;
    }
    hud.progress.textContent = `${Math.min(marks.nextIndex, total)} / ${total}`;
    hud.time.textContent = formatTime(raceTime);
    if (exploring() && active()) {
      const sea = tideAt(course, elapsed);
      seaLabel.textContent = (sea.east < 0 ? '西流 ' : '東流 ') + Math.abs(sea.east).toFixed(1) + ' m/s　·　'
        + (grounded ? '曾觸岸' : '未觸岸') + '　·　完美 ' + Math.min(2,perfectGates) + '/2';
    }
    $('#compact-progress').textContent = '航門 ' + hud.progress.textContent;
    $('#compact-time').textContent = hud.time.textContent;
    hud.best.textContent = bestTime != null ? formatTime(bestTime) : '—';

    const awaRot = (boat.awa * 180) / Math.PI;
    hud.compass.style.transform = `rotate(${awaRot}deg)`;
    hud.compass.classList.toggle('luffing', boat.luffing > 0.35);
    hud.compass.classList.toggle('nogo', inIronsNow());

    const bearing = marks.bearingToNext(boat);
    hud.arrow.style.transform = `rotate(${(bearing * 180) / Math.PI}deg)`;

    if (hud.gustBadge) hud.gustBadge.hidden = !wind.gusting;

    updateGuide();
    drawMinimap();
    updateStandings();
    cockpit.update({
      boat,
      wind,
      marks,
      rivals,
      ghostPlayback,
      raceTime: elapsed,
      playMode,
      easy: input.easy,
      dt,
    });
  }

  function updateCoach(dt) {
    const gate = marks.nextGate;
    const guideTurn = input.easy && gate
      ? assist.recommend(boat, wind, gate, true).turn
      : 0;

    const hint = coach.update({
      racing: phase === 'racing',
      awa: boat.awa,
      noGo: NO_GO,
      speed: boat.speed,
      luffing: boat.luffing,
      autoTrim: input.autoTrim,
      easy: input.easy,
      guideTurn,
      distToGate: gate ? marks.distanceToNext(boat) : 0,
    }, dt);

    if (!hint) {
      hud.coach.hidden = true;
      hud.coach.dataset.hint = '';
      return;
    }
    if (hud.coach.dataset.hint !== hint.id) {
      hud.coach.dataset.hint = hint.id;
      hud.coachText.textContent = hint.text;
    }
    hud.coach.hidden = false;
  }

  function applyTackAssist(controls, dt) {
    if (input.consumeTack() && input.easy) {
      tackTarget = assist.otherTack(boat, wind);
      tackTimer = 8;
      showToast('換舷中…');
    }
    if (tackTarget === null) return controls;

    tackTimer -= dt;
    const settled = Math.abs(wrap(tackTarget - boat.heading)) < 0.1;
    if (settled || tackTimer <= 0 || (controls.rudder !== 0 && !controls.holdCourse) || !input.easy) {
      tackTarget = null;
      return controls;
    }
    return { ...controls, rudder: steerTo(boat, tackTarget) };
  }

  function applyEasyHelms(controls, dt) {
    if (isPractice()) {
      input.consumeTack();
      return controls;
    }
    if (!input.easy) return controls;
    input.autoTrim = true;
    controls = applyTackAssist(controls, dt);
    return { ...controls, autoTrim: true, trimDelta: 0 };
  }

  function waveAmpNow() {
    const amp = easyHelm() ? WAVE_AMP_EASY : WAVE_AMP;
    return exploring() ? amp * tideAt(course, elapsed).swell : amp;
  }

  function playerPlace() {
    const finished = [
      { id: 'you', time: raceTime },
      ...rivals.filter((r) => r.finishTime != null).map((r) => ({ id: r.profile.id, time: r.finishTime })),
    ].sort((a, b) => a.time - b.time);
    const idx = finished.findIndex((r) => r.id === 'you');
    return idx < 0 ? rivals.length + 1 : idx + 1;
  }

  function finishRace() {
    phase = 'finished';
    $('#btn-pause').hidden = true;
    $('#race-summary').hidden = true;
    coach.reset();
    hud.coach.hidden = true;
    if (isPractice()) {
      const runs = practiceRuns[practiceWind];
      runs.push(practiceTrack.finish(boat, raceTime));
      if (runs.length > 2) runs.shift();
      $('#practice-result-detail').textContent = `${course.name} · ${formatTime(raceTime)}${runs.length === 1 ? ' · 同風再航後可疊看兩趟' : ''}`;
      const list = $('#practice-run-summary');
      list.replaceChildren(...runs.map((run, i) => {
        const row = document.createElement('li');
        const latest = i === runs.length - 1;
        row.className = latest ? 'latest' : 'previous';
        row.textContent = `${latest ? '本趟' : '上趟'} · ${formatTime(run.time)} · 頂風 ${run.timeInIrons.toFixed(1)} 秒 · 掉速 ${run.speedLoss.toFixed(1)} m/s`;
        return row;
      }));
      drawPracticeChart($('#practice-comparison'), course, { runs });
      sfxFinish(false);
      practiceResult.showModal();
      return;
    }
    if (exploring()) {
      seaLabel.hidden = true;
      const key = voyageKey();
      const { stars, record } = logVoyage(log[key], raceTime, grounded, perfectGates);
      log[key] = record;
      let saved = true;
      try { localStorage.setItem(LOG_KEY, JSON.stringify(log)); } catch { saved = false; }
      sfxFinish(stars === 3);
      resultOverlay.show({
        title: course.name + '返港',
        badge: '★'.repeat(stars) + '☆'.repeat(3-stars),
        subtitle: (usedAssist ? '簡單航行' : '專業航行') + (saved ? ' · 已寫入航海誌' : ' · 僅保留本次紀錄'),
        stats: [
          {label:'本次時間', value:formatTime(raceTime)},
          {label:'最佳時間', value:formatTime(record.time)},
          {label:'避開島岸', value:grounded ? '曾觸岸' : '達成'},
          {label:'完美穿門', value:perfectGates + ' 次'},
          {label:'航線最佳', value:record.stars + ' 星'},
        ],
        variant:'win', primaryLabel:'再航一趟', onPrimary:resetRace,
        secondaryLabel:'回到海圖', onSecondary:openMenu,
      });
      return;
    }
    const mode = modeKey();
    const result = recordFinish(progress, courseId, mode, raceTime);
    progress = result.progress;
    const isRecord = result.isRecord;
    if (isRecord) {
      ghostRecorder.push(0, elapsed, boat, true);
      bestTime = raceTime;
      saveGhost(courseId, mode, ghostRecorder.samples(), raceTime);
    } else {
      bestTime = bestFor(progress, courseId, mode);
    }
    if (result.unlocked.length) {
      sfxUnlock();
      showToast(`解鎖航線：${result.unlocked.map((id) => loadCourseDef(id).name).join('、')}`);
    }
    sfxFinish(isRecord);
    shake(canvas, 0.75);
    haptic('win');
    particles('confetti');

    const place = playMode === 'trial' ? null : playerPlace();
    if (place != null) {
      regattaPoints += PLACE_POINTS[place - 1] ?? 0;
      regattaPlaces.push({ courseId, place, time: raceTime });
    }

    const finishStats = [
      { label: '航線', value: course.name },
      { label: '本次時間', value: formatTime(raceTime) },
      { label: '歷史最佳', value: formatTime(bestTime) },
    ];
    if (place != null) finishStats.push({ label: '名次', value: `第 ${place} 名` });
    if (perfectGates > 0) finishStats.push({ label: '完美', value: `${perfectGates} 次` });
    for (const split of splits) {
      finishStats.push({ label: split.name, value: formatTime(split.time) });
    }

    const continueRegatta = playMode === 'regatta' && regattaIndex < regattaQueue.length - 1;
    if (continueRegatta) {
      resultOverlay.show({
        title: isRecord ? `${course.name}・新紀錄！` : `${course.name}・完賽`,
        badge: place != null ? `第 ${place} 名` : undefined,
        subtitle: `海灣盃積分 ${regattaPoints} · 下一場準備 (Space / Enter / R 繼續)`,
        stats: finishStats,
        primaryLabel: '下一航線',
        onPrimary: () => {
          regattaIndex += 1;
          applyCourse(regattaQueue[regattaIndex]);
          setupRivals();
          resetRace();
        },
        secondaryLabel: '放棄盃賽',
        onSecondary: () => openMenu(),
        variant: isRecord || place === 1 ? 'win' : 'neutral',
      });
      return;
    }

    if (playMode === 'regatta') {
      progress = recordRegatta(progress, { points: regattaPoints, won: regattaPoints >= 9 });
      finishStats.push({ label: '盃賽積分', value: String(regattaPoints) });
      resultOverlay.show({
        title: regattaPoints >= 9 ? '海灣盃・優勝！' : '海灣盃・完賽',
        badge: `${regattaPoints} 分`,
        subtitle: '三場積分累計（5／3／1） (Space / Enter / R 繼續)',
        stats: finishStats,
        primaryLabel: '再挑戰盃賽',
        onPrimary: () => {
          playMode = 'regatta';
          beginRaceSession();
        },
        secondaryLabel: '回到主選單',
        onSecondary: () => openMenu(),
        variant: regattaPoints >= 9 ? 'win' : 'neutral',
      });
      return;
    }

    resultOverlay.show({
      title: isRecord ? '完賽・新紀錄！' : '完賽！',
      badge: isRecord ? '新紀錄' : (place != null ? `第 ${place} 名` : undefined),
      subtitle: '點「再航一趟」重開，或按 Space / Enter / R 鍵立即重啟',
      stats: finishStats,
      primaryLabel: '再航一趟',
      onPrimary: resetRace,
      secondaryLabel: '回到主選單',
      onSecondary: () => openMenu(),
      variant: isRecord || place === 1 ? 'win' : 'neutral',
    });
  }

  function openMenu() {
    resumeRace();
    $('#btn-pause').hidden = true;
    $('#race-summary').hidden = true;
    phase = 'menu';
    seaLabel.hidden = true;
    document.body.classList.add('menu-screen');
    document.body.classList.remove('practice-session');
    $('#practice-hud').hidden = true;
    practiceResult.close();
    resultOverlay.hide();
    const btnToMenu = document.getElementById('btn-to-menu');
    if (btnToMenu) btnToMenu.style.display = 'none';
    hud.countdown.hidden = true;
    hud.tutorial.hidden = true;
    $('#help-panel').hidden = true;
    if (hud.raceStandings) hud.raceStandings.hidden = true;
    $('#cockpit')?.classList.add('hidden');
    $('#cockpit-controls')?.classList.add('hidden');
    $('#tactical-ticker')?.classList.add('hidden');
    const overlay = $('#title-overlay');
    if (overlay) {
      overlay.classList.remove('hidden');
      document.body.appendChild(overlay);
    }
    refreshMenuMeta();
    $('#btn-start').focus({ preventScroll: true });
  }

  let last = performance.now();
  let hudAcc = 0;

  let now = last;
  const touch = matchMedia('(pointer: coarse)').matches;
  const budget = new RenderBudget(touch ? 1 : 0);
  function frame(timestamp) {
    const dt = clamp((timestamp - last) / 1000, 0, 0.25);
    last = timestamp;

    if (active()) {
      const blocked = pauseDialog.open || !hud.tutorial.hidden || loreOpen();
      if (!blocked && !isPractice() && (input.consumePress('KeyH') || input.consumePress('Slash'))) {
        if ($('#help-panel').hidden) $('#btn-help').click();
        else $('#btn-help-close').click();
      }
      if (blocked || !$('#help-panel').hidden) {
        budget.reset();
        input.releaseControls();
        requestAnimationFrame(frame);
        return;
      }
      if (input.consumePress('KeyR')) resetRace();
    }
    if (active() && !document.hidden) budget.sample(dt);
    else budget.reset();

    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) hud.toast.classList.remove('show');
    }
    if (luffSfxCooldown > 0) luffSfxCooldown -= dt;

    // The chart and dock controls are DOM elements. Save the full buffer for sailing.
    const docked = phase === 'menu' && touch;
    const aspect = resize(gl, canvas, docked ? .75 : pixelRatio(budget.level, touch));
    camera.resize(aspect);

    if (phase === 'menu') {
      now += dt * 1000;
      // Idle bob on the title keeps the harbor in motion.
      // Cap title redraws (~20fps) so the main thread stays responsive for chrome
      // (返回總覽) and mobile CI Playwright, instead of a full-rate WebGL spin.
      wind.update(now * 0.001);
      const waves = WAVE_AMP_EASY;
      stepSailing(
        boat,
        wind,
        { rudder: 0.05 * Math.sin(now * 0.001), trimDelta: 0, autoTrim: true },
        dt,
        now * 0.001,
        waves,
        true
      );
      marks.update(now * 0.001, waves);
      camera.update(boat, 0, dt);
      camera.commit();
      renderScene(now, waves);
      window.setTimeout(() => requestAnimationFrame(frame), docked ? 100 : 50);
      return;
    }

    // Advance the boat, rivals and clock together, even on a slow GPU.
    const steps = Math.max(1, Math.ceil(dt / 0.05));
    for (let i = 0; i < steps; i++) simulate(dt / steps);
    const waves = waveAmpNow();
    const speedFactor = clamp((boat.speed - 9.0) / 8.5, 0, 1);
    const fullSailFactor = clamp(
      speedFactor + (input.holdingCourse && input.easy ? 0.38 : 0) + (wind.gusting ? 0.28 : 0),
      0,
      1
    );
    document.body.classList.toggle('full-sail-surge', phase === 'racing' && fullSailFactor > 0.52);
    spray.update(dt, boat, rivals, fullSailFactor);
    ocean.setWake(wake);
    marks.update(now * 0.001, waves);
    camera.update(boat, input.lookYaw, dt, fullSailFactor);
    camera.commit();
    if (!isPractice()) updateWindCue();
    updateGateBeacon();
    updateSpeedReadout();
    renderScene(now, waves, fullSailFactor);
    updateHud(dt);
    requestAnimationFrame(frame);
  }

  function simulate(dt) {
    now += dt * 1000;
    wind.update(now * 0.001);
    if (easyHelm()) {
      wind.speed = wind.baseSpeed * 0.92 + (wind.speed - wind.baseSpeed) * 0.15;
      wind.from = wind.baseFrom + (wind.from - wind.baseFrom) * 0.25;
    }
    if (wind.consumeGustEdge() && !input.easy) {
      sfxGust();
      showToast('陣風來了！');
    }

    const waves = waveAmpNow();
    let controls = { rudder: 0, trimDelta: 0, autoTrim: true };

    if (phase === 'countdown') {
      const previous = Math.ceil(countdown);
      countdown -= dt;
      const n = Math.ceil(countdown);
      if (n !== previous) sfxCountdown(n);
      hud.countdown.hidden = false;
      hud.countdown.textContent = n > 0 ? String(n) : 'GO';
      const raw = input.sample(dt);
      controls = { rudder: raw.rudder * 0.35, trimDelta: 0, autoTrim: true, holdCourse: raw.holdCourse };
      controls = applyEasyHelms(controls, dt);
      if (!isPractice() && !exploring()) stepSailing(boat, wind, controls, dt, now * 0.001, waves, input.easy);
      for (const rival of rivals) {
        rival.step(wind, dt, now * 0.001, waves, 0, input.easy, course.gates.length);
      }
      if (countdown <= 0) {
        phase = 'racing';
        raceTime = 0;
        hud.countdown.hidden = true;
        if (!isPractice()) showToast(
          exploring() ? '跟隨綠色航門，留意側流與島岸' : playMode === 'trial'
            ? (input.easy ? '計時開始！衝過綠色目標' : '計時開始！幽靈是你的最佳紀錄')
            : '起航！盯緊對手航線與陣風'
        );
      }
    } else if (phase === 'racing') {
      controls = applyEasyHelms(input.sample(dt), dt);
      stepSailing(boat, wind, controls, dt, now * 0.001, waves, easyHelm());
      elapsed += dt;
      raceTime += dt;
      if (exploring() && carryBoat(boat, tideAt(course, elapsed), dt) && !grounded) {
        grounded = true;
        showToast('碰到淺灘，轉舵離開島岸！');
        haptic('tap');
      }
      if (isPractice()) practiceTrack.record(boat, raceTime, dt);
      else {
        if (!exploring()) ghostRecorder.push(dt, elapsed, boat);
        updateCoach(dt);
      }

      if (!input.autoTrim && !input.easy && boat.luffing > 0.45 && luffSfxCooldown <= 0) {
        sfxLuff();
        shake(canvas, 0.12);
        haptic('error');
        luffSfxCooldown = 1.2;
      }

      for (const rival of rivals) {
        rival.step(wind, dt, now * 0.001, waves, elapsed, input.easy, course.gates.length);
      }

      const cleared = marks.tryClear(boat);
      if (cleared) {
        const left = course.gates.length - marks.nextIndex;
        const isRound = markKind(cleared.cleared) === 'round';
        if (cleared.perfect && !isPractice()) {
          perfectGates += 1;
          raceTime = Math.max(0, raceTime - 1.2);
          boat.surge = Math.min(20.5, boat.surge + 4.0);
          shake(canvas, 0.22);
          haptic('success');
          particles('sparkle');
          spray.burst(boat, 28);
          if (isRound) sfxMarkRound(true);
          else sfxGateClear(true);
          showToast(isRound
            ? `漂亮繞標！−1.2s · 加速（完美 ${perfectGates}）`
            : `完美穿門！−1.2s · 加速（完美 ${perfectGates}）`);
        } else if (!(cleared.cleared.isFinish || marks.nextIndex >= course.gates.length)) {
          shake(canvas, 0.08);
          haptic('tap');
          if (isRound) sfxMarkRound(false);
          else sfxGateClear(false);
          showToast(`${cleared.cleared.name} · ${formatTime(raceTime)} · 剩 ${left}`);
        }
        splits.push({ name: cleared.cleared.name, time: raceTime });
        renderSplits();
        if (cleared.cleared.isFinish || marks.nextIndex >= course.gates.length) {
          finishRace();
        }
      }
    } else if (!isPractice()) {
      controls = input.sample(dt);
      stepSailing(
        boat,
        wind,
        { rudder: controls.rudder * 0.5, trimDelta: 0, autoTrim: true },
        dt,
        now * 0.001,
        waves,
        input.easy
      );
      for (const rival of rivals) {
        rival.step(wind, dt, now * 0.001, waves, elapsed, input.easy, course.gates.length);
      }
    }

    wakeAcc += dt;
    if (wakeAcc > 0.06) {
      wakeAcc = 0;
      const pushWake = (b, scale) => {
        const strength = clamp((b.speed || Math.abs(b.surge) || 0) / 5, 0, 1.25) * scale;
        if (strength > 0.05) wake.unshift({ x: b.x, z: b.z, strength });
      };
      pushWake(boat, 1.15);
      for (const rival of rivals) pushWake(rival.boat, 0.85);
      if (ghostPlayback && phase === 'racing') {
        const g = ghostPlayback.sample(elapsed);
        wake.unshift({ x: g.x, z: g.z, strength: 0.35 });
      }
      while (wake.length > 32) wake.pop();
      for (const w of wake) w.strength *= 0.955;
    }
  }

  function renderScene(now, waves, boost = 0) {
    const t = now * 0.001;
    const roll = boat.heel + (boat.waveRoll || 0) * 0.65;
    boatMesh.update({
      position: [boat.x, boat.waterY, boat.z],
      heading: boat.heading,
      pitch: boat.pitch,
      roll,
      sailAngle: boat.trim,
      rudderAngle: -boat.rudder * 0.55,
      side: boat.side,
      camber: 0.55 * (1 - boat.luffing * 0.7),
      flutter: boat.luffing * 0.35,
      jibCamber: 0.4 * (1 - boat.luffing * 0.6),
      jibFlutter: boat.luffing * 0.28,
      time: t,
    });

    rivals.forEach((rival, i) => {
      const rb = rival.boat;
      const rRoll = rb.heel + (rb.waveRoll || 0) * 0.65;
      rivalMeshes[i].update({
        position: [rb.x, rb.waterY, rb.z],
        heading: rb.heading,
        pitch: rb.pitch,
        roll: rRoll,
        sailAngle: rb.trim,
        rudderAngle: -rb.rudder * 0.55,
        side: rb.side,
        camber: 0.55 * (1 - rb.luffing * 0.7),
        flutter: rb.luffing * 0.35,
        jibCamber: 0.4 * (1 - rb.luffing * 0.6),
        jibFlutter: rb.luffing * 0.28,
        time: t,
      });
    });

    let ghostPose = null;
    if (ghostPlayback && (phase === 'racing' || phase === 'countdown')) {
      ghostPose = ghostPlayback.sample(elapsed);
      ghostMesh.update({
        position: [ghostPose.x, boat.waterY, ghostPose.z],
        heading: ghostPose.heading,
        pitch: 0,
        roll: 0,
        sailAngle: ghostPose.trim,
        rudderAngle: 0,
        side: ghostPose.side,
        camber: 0.45,
        flutter: 0.05,
        jibCamber: 0.35,
        jibFlutter: 0.04,
        time: t,
      });
    }

    const env = {
      time: t,
      waveAmp: waves,
      sunDir: SUN_DIR,
      voyage: exploring() && phase !== 'menu',
      horizonColor: exploring() ? [0.19, 0.42, 0.6] : HORIZON,
      deepColor: exploring() ? [0.004, 0.056, 0.143] : DEEP,
      shallowColor: exploring() ? [0.013, 0.35, 0.36] : SHALLOW,
      windStrength: clamp(wind.speed / 10, 0.25, 1.2),
      boost,
      skyTexture: sky.texture,
    };

    gl.clearColor(HORIZON[0], HORIZON[1], HORIZON[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    sky.draw(camera, env);
    ocean.draw(camera, env, [boat.x, boat.z]);

    const pass = solid.begin(camera, env);
    gl.disable(gl.CULL_FACE);
    if (ghostPose) ghostMesh.draw(pass, { tint: [0.65, 0.8, 0.95], ghost: true });
    rivals.forEach((rival, i) => rivalMeshes[i].draw(pass, { tint: rival.profile.tint }));
    boatMesh.draw(pass);
    if (exploring() && phase !== 'menu') drawIslands(pass);
    marks.draw(pass);
    gl.enable(gl.CULL_FACE);
    spray.draw(camera);
  }

  function dismissTutorial() {
    localStorage.setItem(TUTORIAL_KEY, '1');
    if (hud.tutorial) hud.tutorial.hidden = true;
    resumeRace();
  }

  function maybeShowTutorial() {
    if (localStorage.getItem(TUTORIAL_KEY) === '1') return;
    if (hud.tutorial) hud.tutorial.hidden = false;
  }

  $('#btn-tutorial-ok')?.addEventListener('click', dismissTutorial);

  const overlay = $('#title-overlay');
  if (overlay) {
    overlay.style.backgroundImage = [
      'radial-gradient(ellipse at 50% 18%, rgba(56, 189, 248, 0.22), transparent 56%)',
      'linear-gradient(180deg, rgba(5, 22, 36, 0.44), rgba(5, 18, 30, 0.84))',
      `url("${publicAsset('menu-bg.jpg')}")`,
    ].join(', ');
  }

  document.querySelectorAll('[data-play-mode]').forEach((el) => {
    el.addEventListener('click', () => {
      playMode = /** @type {PlayMode} */ (el.getAttribute('data-play-mode') || 'trial');
      refreshMenuMeta();
    });
  });
  document.querySelectorAll('[data-practice-wind]').forEach((el) => {
    el.addEventListener('click', () => {
      practiceWind = el.dataset.practiceWind;
      refreshMenuMeta();
    });
  });

  $('#btn-start')?.addEventListener('click', () => {
    overlay?.classList.add('hidden');
    sfxCountdown(3);
    if (!isPractice()) maybeShowTutorial();
    beginRaceSession();
    if (!hud.tutorial.hidden) $('#btn-tutorial-ok').focus({ preventScroll: true });
  });

  document.getElementById('btn-to-menu')?.addEventListener('click', () => {
    openMenu();
  });

  refreshMenuMeta();
  $('#cockpit')?.classList.add('hidden');
  $('#cockpit-controls')?.classList.add('hidden');
  $('#tactical-ticker')?.classList.add('hidden');
  phase = 'menu';
  requestAnimationFrame(frame);
}

boot();
