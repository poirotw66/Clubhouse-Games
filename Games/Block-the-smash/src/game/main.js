import { RenderBudget, pixelRatio } from '@clubhouse/shared/renderBudget';
import { gameOutput } from '@clubhouse/shared/mix';
import { presentGame } from '@clubhouse/shared/flagship';
presentGame('11', '羽毛球接殺訓練', '六球診斷', true);
/**
 * Block the Smash — Three.js court inside the iframe.
 * Depth: readable smash tells/fakes, timing grades, waves, CPU styles, modes + juice.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

import { createStudio } from './studio.js';
import {
  DIAGNOSIS,
  sampleShot,
  finishShot,
  shotAdvice,
  weakestShot,
  summarizeFocusProgress,
} from './lesson.js';
import { getRacket, isRacketUnlocked, loadSelectedRacket } from './rackets.js';
import {
  playCrowdCheer,
  playFakeReadChime,
  playMatchPointPulse,
  playOpponentSmashCrack,
  playStringSnap,
} from './arenaAudio.js';
import { createRng } from './rng.js';
import { PHASE_MIX, SMASH_DEFS, resolveAimX } from './smashTypes.js';
import {
  DIVE_COST,
  swingTarget,
  HIT_STOP_GOOD,
  HIT_STOP_PERFECT,
  IMPACT_Z,
  POS_GOOD,
  POS_PERFECT,
  aimZoneFromMouse,
  combineContact,
  comboPitchMultiplier,
  etaToImpact,
  estimatedOffsetMs,
  timingLabel,
  missCue,
  getTimingWindowsMs,
  gradeTiming,
  contactPosition,
  fixedStep,
  scoreForContact,
  versusReturnWinsPoint,
} from './timing.js';
import {
  DIFFICULTY,
  OPPONENTS,
  chooseSmash,
  getOpponent,
  seriesWinsNeeded,
  shouldStartBurst,
} from './opponents.js';
import {
  PHASES,
  applyDailyResult,
  applyDrillResult,
  applyScoreAttackResult,
  applyVersusResult,
  drillAccuracy,
  gradeFromAccuracy,
  gradeFromScore,
  loadStats,
  phaseTierFromProgress,
  saveStats,
  scoreAttackWave,
} from './scoring.js';
import {
  COUNTER_WINDOW_SEC,
  resolvePerfectCounter,
} from './counter.js';
import {
  DAILY_BALL_COUNT,
  buildDailyScript,
  computeDailyStreak,
  taipeiDateKey,
} from './daily.js';

const DISPLAY_SPEED_MIN = 280;
const DISPLAY_SPEED_MAX = 550;

const CONFIG = {
  baseSpeed: 400,
  dragFactor: 0.008,
  colors: {
    court: 0x1a472a,
    lines: 0xaaaaaa,
    racketFrame: 0x3366cc,
    racketString: 0xeeeeee,
    shuttle: 0xffffff,
    trail: 0x00ffff,
  },
};

const PREFERS_REDUCED =
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// --- AUDIO (in-iframe synth; parent still plays suite tones on result) ---
const AudioSys = {
  ctx: null,
  muted: false,

  init() {
    if (!this.ctx && (window.AudioContext || window.webkitAudioContext)) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (['suspended', 'interrupted'].includes(this.ctx?.state)) this.ctx.resume().catch(() => {});
  },

  playSwoosh() {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    // A source is single-use, but the filtered wind sample is shared by every swing.
    if (!this.wind) {
      this.wind = this.ctx.createBuffer(1, Math.ceil(this.ctx.sampleRate * .2), this.ctx.sampleRate);
      const data = this.wind.getChannelData(0);
      let previous = 0;
      for (let i = 0; i < data.length; i++) {
        previous = (previous + .02 * (Math.random()*2-1)) / 1.02;
        data[i] = previous * 3.5;
      }
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.wind;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1;
    filter.frequency.setValueAtTime(400, t);
    filter.frequency.exponentialRampToValueAtTime(1200, t + 0.15);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.4, t + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.2);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(gameOutput(this.ctx));
    noise.start();
  },

  playHit(kind, combo = 1) {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    // Scale pitch up with state.combo across pentatonic semitones (Sakurai coordinate-audio-visual-priority)
    const pitchMultiplier = kind === 'block' ? 1.0 : comboPitchMultiplier(combo ?? (state?.combo || 1));

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    if (kind === 'perfect') {
      playStringSnap(this.ctx, gameOutput(this.ctx), pitchMultiplier, true);
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(920 * pitchMultiplier, t);
      osc.frequency.exponentialRampToValueAtTime(220 * pitchMultiplier, t + 0.12);
      gain.gain.setValueAtTime(0.85, t);
      gain.gain.exponentialRampToValueAtTime(0.01, t + 0.18);
      const osc2 = this.ctx.createOscillator();
      const g2 = this.ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(1320 * pitchMultiplier, t);
      g2.gain.setValueAtTime(0.35, t);
      g2.gain.exponentialRampToValueAtTime(0.01, t + 0.2);
      osc2.connect(g2);
      g2.connect(gameOutput(this.ctx));
      osc2.start();
      osc2.stop(t + 0.22);

      // Deep sub-bass punch for satisfying physical impact.
      const subOsc = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(80, t);
      subOsc.frequency.exponentialRampToValueAtTime(32, t + 0.15);
      subGain.gain.setValueAtTime(0.75, t);
      subGain.gain.exponentialRampToValueAtTime(0.01, t + 0.18);
      subOsc.connect(subGain);
      subGain.connect(gameOutput(this.ctx));
      subOsc.start();
      subOsc.stop(t + 0.2);
    } else if (kind === 'good' || kind === 'smash') {
      playStringSnap(this.ctx, gameOutput(this.ctx), pitchMultiplier, false);
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(800 * pitchMultiplier, t);
      osc.frequency.exponentialRampToValueAtTime(100 * pitchMultiplier, t + 0.1);
      gain.gain.setValueAtTime(0.75, t);
      gain.gain.exponentialRampToValueAtTime(0.01, t + 0.15);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(200, t);
      osc.frequency.exponentialRampToValueAtTime(50, t + 0.1);
      gain.gain.setValueAtTime(0.45, t);
      gain.gain.exponentialRampToValueAtTime(0.01, t + 0.1);
    }
    osc.connect(gain);
    gain.connect(gameOutput(this.ctx));
    osc.start();
    osc.stop(t + 0.22);
  },

  playMiss() {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.exponentialRampToValueAtTime(60, t + 0.18);
    gain.gain.setValueAtTime(0.35, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.2);
    osc.connect(gain);
    gain.connect(gameOutput(this.ctx));
    osc.start();
    osc.stop(t + 0.22);
  },

  playTell() {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(340, t + 0.12);
    gain.gain.setValueAtTime(0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.14);
    osc.connect(gain);
    gain.connect(gameOutput(this.ctx));
    osc.start();
    osc.stop(t + 0.16);
  },

  playDive() {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280, t);
    osc.frequency.exponentialRampToValueAtTime(70, t + 0.25);
    gain.gain.setValueAtTime(0.55, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.28);
    osc.connect(gain);
    gain.connect(gameOutput(this.ctx));
    osc.start();
    osc.stop(t + 0.3);
  },

  playSonicBoom() {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(680, t);
    osc.frequency.exponentialRampToValueAtTime(80, t + 0.14);
    gain.gain.setValueAtTime(0.4, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.16);
    osc.connect(gain);
    gain.connect(gameOutput(this.ctx));
    osc.start();
    osc.stop(t + 0.18);
  },

  playParryStreak(step = 1) {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const n = Math.max(1, Math.min(8, Math.floor(step)));
    const freq = 440 * Math.pow(2, (n - 1) / 12);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.3, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.15);
    osc.connect(gain);
    gain.connect(gameOutput(this.ctx));
    osc.start();
    osc.stop(t + 0.18);
  },

  playStaminaWarning() {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(120, t);
    gain.gain.setValueAtTime(0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.1);
    osc.connect(gain);
    gain.connect(gameOutput(this.ctx));
    osc.start();
    osc.stop(t + 0.12);
  },

  playAngleSwitch() {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, t);
    osc.frequency.exponentialRampToValueAtTime(440, t + 0.05);
    gain.gain.setValueAtTime(0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.06);
    osc.connect(gain);
    gain.connect(gameOutput(this.ctx));
    osc.start();
    osc.stop(t + 0.08);
  },
};

// --- STATE ---
let state = {
  mode: 'drill', // drill | scoreAttack | versus | daily
  hits: 0,
  misses: 0,
  blocks: 0,
  perfects: 0,
  goods: 0,
  combo: 0,
  maxCombo: 0,
  score: 0,
  maxBalls: 25,
  spawnedBalls: 0,
  clearedBalls: 0,
  difficulty: 'normal',
  phaseIndex: 0,
  isRunning: false,
  isPaused: false,
  isInCountdown: false,
  mouse: { x: 0, y: 0 },
  swinging: false,
  swingTime: 0,
  swingDuration: 0.15,
  swingTarget: null,
  swingEtaAtStart: null,
  handedness: 'right',
  lastSpawnTime: 0,
  shake: 0,
  flash: 0,
  hitStop: 0,
  muted: false,
  toastTimer: 0,
  lives: 3,
  windup: null, // { remaining, total, tell, real, isFake, sideSign }
  oppAction: null, // { kind: 'strike' | 'dive', timer, maxTimer, dirX, fell, startX, startZ, startJumpY }
  racketId: 'zephyr',
  matchPointPlayed: false,
  opponentId: 'hao',
  playerPoints: 0,
  cpuPoints: 0,
  pointsToWin: 5,
  versusStreak: 0,
  rallyPressure: 0,
  waitingForNextSmash: false,
  // BO3 series
  seriesBestOf: 3,
  seriesNeed: 2,
  seriesPlayer: 0,
  seriesCpu: 0,
  gameInSeries: 1,
  // Habit runtime
  habitBurstLeft: 0,
  habitTempoFlip: false,
  rhythmDelay: 0,
  fakeSoftUntil: 0,
  // Counter-attack phase after Perfect
  counter: null, // { shuttle, remaining, comboAtHit, isFakeRead }
  countersLanded: 0,
  // Daily
  dailyDateKey: '',
  dailyScript: /** @type {import('./daily.js').DailyShot[] | null} */ (null),
  dailyIndex: 0,
  rng: createRng(Date.now() >>> 0),

  // Dual-wing cockpit telemetry & controls
  currentKmh: 0,
  peakKmh: 0,
  latencyHistory: [],
  lastTiming: null,
  timingTotal: 0,
  timingCount: 0,
  latencyDirty: true,
  stamina: 100,
  staminaWarnCooldown: 0,
  isDiving: false,
  diveTime: 0,
  diveDir: 0,
  angleBias: 0,
  targetAngleTilt: 0,
  currentAngleTilt: 0,
  heatmap: [0, 0, 0, 0, 0, 0, 0, 0, 0],
  targetHeatmapCell: -1,
  heatmapDirty: true,
  threatLevel: 'NORMAL',
  threatTitle: '常規防禦姿態',
  threatDesc: '維持中央站位，緊盯對手引拍動作。',
  tacticTitle: '【反手抽擋】',
  tacticDesc: '迎擊斜線重殺時平抽推向兩側無人空檔，瞬間化被動為主動。',
  threatDirty: true,
  keysPressed: {},
};

function storage() {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

window.addEventListener('message', (e) => {
  if (!e.data || typeof e.data !== 'object') return;
  if (e.data.type === 'PAUSE_GAME') {
    state.isPaused = e.data.payload;
    if (state.isPaused) studio.close();
    if (!state.isPaused && !state.isInCountdown && state.isRunning) {
      clock.getDelta();
      AudioSys.init();
    }
  }
  if (e.data.type === 'SET_HANDEDNESS') {
    state.handedness = e.data.payload;
    updateRacketOrientation();
    frameCourt();
  }
  if (e.data.type === 'SET_MUTE') {
    state.muted = e.data.payload;
    AudioSys.muted = state.muted;
  }
  if (e.data.type === 'SET_RACKET' && typeof e.data.payload === 'string') {
    applyRacketVisual(e.data.payload);
  }
  if (e.data.type === 'START_MATCH') {
    const payload = e.data.payload;
    if (payload && typeof payload === 'object') {
      startMatch(payload);
    } else {
      startMatch({ mode: 'drill', balls: payload ?? 25, difficulty: 'normal' });
    }
  }
  if (e.data.type === 'REPLAY_MATCH') {
    replayDrill();
  }
});

// --- SCENE ---
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(80, window.innerWidth / window.innerHeight, 0.1, 200);
const baseCamPos = new THREE.Vector3(0, 1.0, 14);
// Keep the impact plane between the side panels, including on portrait screens.
function frameCourt() {
  const wing = document.getElementById('cockpit-wing-right');
  const inset = wing.offsetWidth ? window.innerWidth - wing.getBoundingClientRect().left : 0;
  const courtWidth = Math.max(1, window.innerWidth - 2 * inset);
  const distance = Math.max(10, 17 * window.innerHeight / (courtWidth * Math.tan(camera.fov * Math.PI / 360)));
  baseCamPos.set(state.handedness === 'right' ? 4 : -4, 1, IMPACT_Z + distance);
  camera.position.copy(baseCamPos);
  camera.rotation.x = -Math.atan2(2.5, distance);
  camera.updateMatrixWorld();
}
frameCourt();

const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.setSize(window.innerWidth, window.innerHeight);
const touch = matchMedia('(pointer: coarse)').matches;
const budget = new RenderBudget(touch ? 1 : 0);
renderer.setPixelRatio(pixelRatio(budget.level, touch));
container.appendChild(renderer.domElement);

// Avoid allocating the bloom render targets on low-power devices and in replays.
let composer, bloomPass;
function renderCourt() {
  if (budget.level !== 0 || PREFERS_REDUCED) {
    renderer.render(scene, camera);
    return;
  }
  if (!composer) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), .6, .2, .5);
    composer.addPass(bloomPass);
  }
  bloomPass.strength = .6 + state.flash * 2;
  composer.render();
}

const textureLoader = new THREE.TextureLoader();
const assetBase = import.meta.env.BASE_URL ?? './';

const skyTex = textureLoader.load(`${assetBase}textures/sky.jpg`);
skyTex.colorSpace = THREE.SRGBColorSpace;
scene.background = skyTex;
scene.fog = new THREE.Fog(0x081c12, 55, 165);

// Stadium outer dark-hardwood surround floor
const outerFloor = new THREE.Mesh(
  new THREE.PlaneGeometry(240, 240),
  new THREE.MeshStandardMaterial({
    color: 0x161d1f,
    roughness: 0.78,
    metalness: 0.08,
  }),
);
outerFloor.rotation.x = -Math.PI / 2;
outerFloor.position.y = -5.06;
scene.add(outerFloor);

// True-scale tournament emerald PVC badminton court mat (seamless matte micro-pebble texture)
const courtTex = textureLoader.load(`${assetBase}textures/court.jpg`);
courtTex.colorSpace = THREE.SRGBColorSpace;
courtTex.wrapS = courtTex.wrapT = THREE.RepeatWrapping;
courtTex.repeat.set(4, 10);
const court = new THREE.Mesh(
  new THREE.PlaneGeometry(36, 98),
  new THREE.MeshStandardMaterial({
    map: courtTex,
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.04,
  }),
);
court.rotation.x = -Math.PI / 2;
court.position.set(0, -5.01, -38);
scene.add(court);

// Crisp true-scale 3D white tournament badminton court lines
const lineMat = new THREE.MeshBasicMaterial({ color: 0xf4fff8 });
function addCourtLine(x, z, w, l) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), lineMat);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, -4.97, z);
  scene.add(m);
}
const COURT_W = 31; // doubles width (±15.5)
const SINGLES_X = 12.6;
const NET_Z = -40;
const HALF_LEN = 42; // z from +2 to -82
const LINE_W = 0.28;
// Doubles sidelines & singles sidelines
addCourtLine(-COURT_W / 2, NET_Z, LINE_W, HALF_LEN * 2);
addCourtLine(COURT_W / 2, NET_Z, LINE_W, HALF_LEN * 2);
addCourtLine(-SINGLES_X, NET_Z, LINE_W, HALF_LEN * 2);
addCourtLine(SINGLES_X, NET_Z, LINE_W, HALF_LEN * 2);
// Baselines & doubles long service lines
addCourtLine(0, NET_Z + HALF_LEN, COURT_W + LINE_W, LINE_W);
addCourtLine(0, NET_Z - HALF_LEN, COURT_W + LINE_W, LINE_W);
addCourtLine(0, NET_Z + HALF_LEN - 5.5, COURT_W + LINE_W, LINE_W);
addCourtLine(0, NET_Z - HALF_LEN + 5.5, COURT_W + LINE_W, LINE_W);
// Short service lines (front & far)
addCourtLine(0, NET_Z + 14, COURT_W + LINE_W, LINE_W);
addCourtLine(0, NET_Z - 14, COURT_W + LINE_W, LINE_W);
// Center service divider lines (between short service line and baseline)
addCourtLine(0, NET_Z + 28, LINE_W, 28);
addCourtLine(0, NET_Z - 28, LINE_W, 28);

// Stadium perimeter A-boards with glowing emerald-cyan court trim
const boardMat = new THREE.MeshStandardMaterial({ color: 0x0d1b18, roughness: 0.65, metalness: 0.2 });
const trimMat = new THREE.MeshBasicMaterial({ color: 0x10e898 });
function addPerimeterBoard(x, z, len, rotY) {
  const g = new THREE.Group();
  const panel = new THREE.Mesh(new THREE.BoxGeometry(len, 2.2, 0.5), boardMat);
  panel.position.y = 1.1;
  g.add(panel);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(len - 0.6, 0.14, 0.54), trimMat);
  strip.position.y = 1.95;
  g.add(strip);
  g.position.set(x, -5.0, z);
  g.rotation.y = rotY;
  scene.add(g);
}
addPerimeterBoard(-26, -40, 88, Math.PI / 2);
addPerimeterBoard(26, -40, 88, -Math.PI / 2);
addPerimeterBoard(0, -90, 56, 0);

// Overhead stadium lighting rig above far court for depth
const trussMat = new THREE.MeshStandardMaterial({ color: 0x1b262c, metalness: 0.7, roughness: 0.4 });
const trussBar = new THREE.Mesh(new THREE.BoxGeometry(58, 0.7, 0.7), trussMat);
trussBar.position.set(0, 26, -54);
scene.add(trussBar);
const lampMat = new THREE.MeshBasicMaterial({ color: 0xe6fff5 });
for (let i = -3; i <= 3; i++) {
  if (i === 0) continue;
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.55, 1.1), lampMat);
  lamp.position.set(i * 7.5, 25.4, -54);
  scene.add(lamp);
}

function createNetTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(235, 245, 240, 0.62)';
  ctx.lineWidth = 2.5;
  const step = 16;
  for (let i = 0; i <= 128; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 3);
  return tex;
}

const netGeo = new THREE.BoxGeometry(34, 5, 0.08);
const netMat = new THREE.MeshStandardMaterial({
  map: createNetTexture(),
  transparent: true,
  opacity: 0.84,
  roughness: 0.6,
  metalness: 0.05,
  side: THREE.DoubleSide,
});
const net = new THREE.Mesh(netGeo, netMat);
net.position.set(0, -1, -40);

const tape = new THREE.Mesh(
  new THREE.BoxGeometry(34.4, 0.34, 0.18),
  new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 }),
);
tape.position.y = 2.5;
net.add(tape);

const postGeo = new THREE.CylinderGeometry(0.32, 0.36, 6.2, 16);
const postMat = new THREE.MeshStandardMaterial({
  color: 0xd4af37,
  metalness: 0.68,
  roughness: 0.28,
});
const leftPost = new THREE.Mesh(postGeo, postMat);
leftPost.position.set(-17.1, -0.4, 0);
net.add(leftPost);

const rightPost = new THREE.Mesh(postGeo, postMat);
rightPost.position.set(17.1, -0.4, 0);
net.add(rightPost);

scene.add(net);

// 3D Tactical Counter-Attack Target Zones on the far court (visible only during Perfect Counter phase)
const COUNTER_ZONE_X = { left: -9.5, center: 0, right: 9.5 };
/** @type {Record<'left'|'center'|'right', THREE.Group>} */
const counterZoneMeshes = { left: null, center: null, right: null };
let hoveredCounterZone = null;

function createCounterZoneMesh(zone) {
  const group = new THREE.Group();
  group.position.set(COUNTER_ZONE_X[zone], -4.91, -62);

  const panelW = 7.6;
  const panelL = 14.5;
  const borderT = 0.28;

  const fillMat = new THREE.MeshBasicMaterial({
    color: 0x94a3b8,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(panelW, panelL), fillMat);
  fill.rotation.x = -Math.PI / 2;
  group.add(fill);

  const borderMat = new THREE.MeshBasicMaterial({
    color: 0x94a3b8,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const topBar = new THREE.Mesh(new THREE.PlaneGeometry(panelW, borderT), borderMat);
  topBar.rotation.x = -Math.PI / 2;
  topBar.position.set(0, 0.02, -panelL / 2 + borderT / 2);
  const botBar = new THREE.Mesh(new THREE.PlaneGeometry(panelW, borderT), borderMat);
  botBar.rotation.x = -Math.PI / 2;
  botBar.position.set(0, 0.02, panelL / 2 - borderT / 2);
  const leftBar = new THREE.Mesh(new THREE.PlaneGeometry(borderT, panelL), borderMat);
  leftBar.rotation.x = -Math.PI / 2;
  leftBar.position.set(-panelW / 2 + borderT / 2, 0.02, 0);
  const rightBar = new THREE.Mesh(new THREE.PlaneGeometry(borderT, panelL), borderMat);
  rightBar.rotation.x = -Math.PI / 2;
  rightBar.position.set(panelW / 2 - borderT / 2, 0.02, 0);
  group.add(topBar, botBar, leftBar, rightBar);

  const beaconMat = new THREE.MeshBasicMaterial({
    color: 0x94a3b8,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const beacon = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.65, 28), beaconMat);
  beacon.rotation.x = -Math.PI / 2;
  beacon.position.y = 0.04;
  group.add(beacon);

  group.visible = false;
  group.userData = {
    fillMat,
    borderMat,
    beaconMat,
    beacon,
    baseColor: 0x94a3b8,
    isOpen: false,
  };
  scene.add(group);
  return group;
}

counterZoneMeshes.left = createCounterZoneMesh('left');
counterZoneMeshes.center = createCounterZoneMesh('center');
counterZoneMeshes.right = createCounterZoneMesh('right');

// Articulated 3D Opponent Athlete (far court) with per-opponent jersey palettes
const OPPONENT_LOOKS = {
  hao:   { jersey: 0x1e2d4d, accent: 0xe63946, shorts: 0x111827, hair: 0x1f1916, band: 0xe63946 },
  mei:   { jersey: 0xf1f5f9, accent: 0x14b8a6, shorts: 0x134e4a, hair: 0x171d26, band: 0x2dd4bf },
  gui:   { jersey: 0x181326, accent: 0x9333ea, shorts: 0x0f0b18, hair: 0x2a2438, band: 0xa855f7 },
  coach: { jersey: 0x29323d, accent: 0xd4af37, shorts: 0x181c22, hair: 0x5c6470, band: 0xd4af37 },
  lu:    { jersey: 0x283c4f, accent: 0x34d399, shorts: 0x15222e, hair: 0x1b2028, band: 0x34d399 },
  bao:   { jersey: 0xf97316, accent: 0x111827, shorts: 0x18181b, hair: 0x2c1b12, band: 0xfb923c },
  min:   { jersey: 0x18181b, accent: 0xfacc15, shorts: 0x09090b, hair: 0x241d17, band: 0xfacc15 },
  king:  { jersey: 0x101014, accent: 0xfbbf24, shorts: 0x09090b, hair: 0x1a1512, band: 0xfbbf24 },
};

const opponentGroup = new THREE.Group();
opponentGroup.position.set(0, -5.0, -62);
scene.add(opponentGroup);

const oppShadow = new THREE.Mesh(
  new THREE.CircleGeometry(2.6, 20),
  new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45 }),
);
oppShadow.rotation.x = -Math.PI / 2;
oppShadow.position.y = 0.06;
opponentGroup.add(oppShadow);

const oppRig = new THREE.Group();
opponentGroup.add(oppRig);

const oppJerseyMat = new THREE.MeshStandardMaterial({ color: 0x1e2d4d, roughness: 0.52, metalness: 0.1 });
const oppAccentMat = new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.42, metalness: 0.15 });
const oppShortsMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.65 });
const oppSkinMat = new THREE.MeshStandardMaterial({ color: 0xf0c7a4, roughness: 0.62 });
const oppHairMat = new THREE.MeshStandardMaterial({ color: 0x1f1916, roughness: 0.72 });
const oppBandMat = new THREE.MeshStandardMaterial({ color: 0xe63946, emissive: 0x440808, roughness: 0.4 });
const oppShoeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });

// Legs & athletic stance
const oppLegL = new THREE.Group();
oppLegL.position.set(-0.75, 2.7, 0);
const legMeshL = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.3, 2.4, 10), oppSkinMat);
legMeshL.position.y = -1.2;
const shoeL = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.45, 1.3), oppShoeMat);
shoeL.position.set(0, -2.45, 0.25);
oppLegL.add(legMeshL, shoeL);
oppRig.add(oppLegL);

const oppLegR = new THREE.Group();
oppLegR.position.set(0.75, 2.7, 0);
const legMeshR = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.3, 2.4, 10), oppSkinMat);
legMeshR.position.y = -1.2;
const shoeR = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.45, 1.3), oppShoeMat);
shoeR.position.set(0, -2.45, 0.25);
oppLegR.add(legMeshR, shoeR);
oppRig.add(oppLegR);

// Shorts + Upper Body Torso
const oppShorts = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.32, 1.4, 12), oppShortsMat);
oppShorts.position.y = 3.1;
oppRig.add(oppShorts);

const oppTorsoPivot = new THREE.Group();
oppTorsoPivot.position.y = 3.7;
oppRig.add(oppTorsoPivot);

const oppBody = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.08, 3.1, 14), oppJerseyMat);
oppBody.position.y = 1.55;
oppTorsoPivot.add(oppBody);

// Jersey V-stripe accent across chest
const oppStripe = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.55, 1.85), oppAccentMat);
oppStripe.position.set(0, 2.3, 0.15);
oppTorsoPivot.add(oppStripe);

// Head + Hair + Headband
const oppHead = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 14), oppSkinMat);
oppHead.position.y = 4.05;
oppTorsoPivot.add(oppHead);

const oppHair = new THREE.Mesh(new THREE.SphereGeometry(1.01, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), oppHairMat);
oppHair.position.set(0, 4.15, -0.05);
oppTorsoPivot.add(oppHair);

const oppHeadband = new THREE.Mesh(new THREE.TorusGeometry(0.94, 0.14, 8, 24), oppBandMat);
oppHeadband.rotation.x = Math.PI / 2;
oppHeadband.position.y = 4.35;
oppTorsoPivot.add(oppHeadband);

// Balancing Left Arm
const oppArmL = new THREE.Group();
oppArmL.position.set(-1.65, 2.75, 0.2);
const armLMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.24, 2.3, 10), oppSkinMat);
armLMesh.position.y = -1.05;
const sleeveL = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.8, 10), oppAccentMat);
sleeveL.position.y = -0.2;
oppArmL.add(armLMesh, sleeveL);
oppArmL.rotation.z = 0.4;
oppTorsoPivot.add(oppArmL);

// Articulated Right Racket Arm & Pro Smash Racket
const oppRacketPivot = new THREE.Group();
oppRacketPivot.position.set(1.65, 2.75, 0.3);
oppTorsoPivot.add(oppRacketPivot);

const sleeveR = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.8, 10), oppAccentMat);
sleeveR.position.y = 0.25;
const armRMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 2.1, 10), oppSkinMat);
armRMesh.position.y = 1.2;
const oppShaft = new THREE.Mesh(
  new THREE.CylinderGeometry(0.08, 0.08, 2.2, 8),
  new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.7, roughness: 0.3 }),
);
oppShaft.position.y = 2.6;
const oppRacket = new THREE.Mesh(
  new THREE.TorusGeometry(1.45, 0.17, 8, 28),
  new THREE.MeshStandardMaterial({
    color: 0xff5555,
    emissive: 0xff2222,
    emissiveIntensity: 0.9,
  }),
);
oppRacket.scale.set(1, 1.28, 1);
oppRacket.position.y = 4.65;
const oppStrings = new THREE.Mesh(
  new THREE.CircleGeometry(1.38, 20),
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.32, side: THREE.DoubleSide }),
);
oppStrings.scale.set(1, 1.28, 1);
oppStrings.position.y = 4.65;
oppRacketPivot.add(sleeveR, armRMesh, oppShaft, oppRacket, oppStrings);

const oppTellLight = new THREE.PointLight(0xff3333, 0, 52);
oppTellLight.position.set(0, 7.5, 4);
opponentGroup.add(oppTellLight);

function applyOpponentVisual(opponentId) {
  const look = OPPONENT_LOOKS[opponentId] || OPPONENT_LOOKS.hao;
  oppJerseyMat.color.setHex(look.jersey);
  oppAccentMat.color.setHex(look.accent);
  oppShortsMat.color.setHex(look.shorts);
  oppHairMat.color.setHex(look.hair);
  oppBandMat.color.setHex(look.band);
  oppBandMat.emissive.setHex(look.band);
  oppBandMat.emissiveIntensity = 0.22;
}

const playerGroup = new THREE.Group();
playerGroup.position.set(2, -2.5, 4);
scene.add(playerGroup);

const wristPivot = new THREE.Group();
playerGroup.add(wristPivot);

const racketVisuals = new THREE.Group();
racketVisuals.position.y = 5.0;
racketVisuals.rotation.z = -Math.PI / 2;
wristPivot.add(racketVisuals);

function updateRacketOrientation() {
  racketVisuals.rotation.set(0, 0, 0);
  racketVisuals.rotation.z = state.handedness === 'left' ? -Math.PI / 2 : Math.PI / 2;
}

// Pro Carbon-Fiber Isometric Badminton Racket with Emerald-Cyan Accent Trim
const frameMat = new THREE.MeshStandardMaterial({
  color: 0x162438,
  roughness: 0.26,
  metalness: 0.72,
});
const frameAccentMat = new THREE.MeshStandardMaterial({
  color: 0x00e5ff,
  emissive: 0x005c70,
  emissiveIntensity: 0.55,
  roughness: 0.25,
  metalness: 0.6,
});
const frame = new THREE.Mesh(new THREE.TorusGeometry(2, 0.145, 10, 40), frameMat);
frame.scale.set(1, 1.3, 1);
racketVisuals.add(frame);

const frameTrim = new THREE.Mesh(new THREE.TorusGeometry(2.07, 0.045, 8, 40), frameAccentMat);
frameTrim.scale.set(1, 1.3, 1);
racketVisuals.add(frameTrim);

function activeRacket() {
  return getRacket(state.racketId);
}

function createStringTexture(racket = null) {
  const def = racket || getRacket(state.racketId);
  const sweetCss = def?.sweetSpotCss || 'rgba(0, 255, 170, 0.72)';
  const visScale = def?.sweetSpotVisScale || 1.0;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);

  // Fine high-tension string grid
  ctx.strokeStyle = 'rgba(240, 250, 255, 0.82)';
  ctx.lineWidth = 3;
  const step = 28;
  for (let i = 0; i <= 512; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Subtle luminous sweet-spot emblem & precision crosshair at string center
  const cx = 256;
  const cy = 256;
  const glowR = Math.round(118 * visScale);
  const ringR = Math.round(62 * visScale);
  const crossR = Math.round(22 * visScale);

  ctx.save();
  ctx.globalAlpha = 0.4;
  const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, glowR);
  grad.addColorStop(0, sweetCss);
  grad.addColorStop(0.65, sweetCss);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, glowR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = sweetCss;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - crossR, cy);
  ctx.lineTo(cx + crossR, cy);
  ctx.moveTo(cx, cy - crossR);
  ctx.lineTo(cx, cy + crossR);
  ctx.stroke();

  return new THREE.CanvasTexture(canvas);
}

const strings = new THREE.Mesh(
  new THREE.CircleGeometry(1.92, 36),
  new THREE.MeshBasicMaterial({
    map: createStringTexture(),
    color: CONFIG.colors.racketString,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  }),
);
strings.scale.set(1, 1.3, 1);
racketVisuals.add(strings);

function applyRacketVisual(racketId) {
  const stats = loadStats(storage());
  const candidate = getRacket(racketId);
  const racket = isRacketUnlocked(stats, candidate) ? candidate : getRacket('zephyr');
  state.racketId = racket.id;
  frameMat.color.setHex(racket.frameHex);
  frameAccentMat.color.setHex(racket.accentHex);
  frameAccentMat.emissive.setHex(racket.emissiveHex);
  if (strings.material.map) {
    strings.material.map.dispose();
  }
  strings.material.map = createStringTexture(racket);
  strings.material.needsUpdate = true;
}

// T-joint throat + carbon shaft + taped ergonomic grip
const tJoint = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.16, 0.45, 12), frameAccentMat);
tJoint.position.y = -2.55;
racketVisuals.add(tJoint);

const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.65, 10), frameMat);
neck.position.y = -3.45;
racketVisuals.add(neck);

const gripCap = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.13, 0.5, 12), frameAccentMat);
gripCap.position.y = -4.4;
racketVisuals.add(gripCap);

const handle = new THREE.Mesh(
  new THREE.CylinderGeometry(0.2, 0.21, 2.4, 12),
  new THREE.MeshStandardMaterial({ color: 0x13161b, roughness: 0.88 }),
);
handle.position.y = -5.75;
racketVisuals.add(handle);

const light = new THREE.PointLight(0xffffff, 2.1, 24);
light.position.set(5, 5, 5);
playerGroup.add(light);
scene.add(new THREE.AmbientLight(0xdff5ec, 0.72));
scene.add(new THREE.HemisphereLight(0xd4fff2, 0x163826, 0.68));
const dirLight = new THREE.DirectionalLight(0xfffdf5, 1.15);
dirLight.position.set(4, 18, 6);
scene.add(dirLight);

class Pool {
  constructor(createFn, count) {
    this.createFn = createFn;
    this.pool = [];
    this.active = [];
    for (let i = 0; i < count; i++) {
      const obj = createFn();
      obj.visible = false;
      scene.add(obj);
      this.pool.push(obj);
    }
  }

  get() {
    if (this.pool.length === 0) return null;
    const obj = this.pool.pop();
    obj.visible = true;
    this.active.push(obj);
    return obj;
  }

  release(obj) {
    const index = this.active.indexOf(obj);
    if (index > -1) {
      this.active.splice(index, 1);
      obj.visible = false;
      this.pool.push(obj);
    }
  }

  reset() {
    [...this.active].forEach((obj) => this.release(obj));
  }
}

// Upgraded 16-Feather Tournament Shuttlecock
const shuttleCorkMat = new THREE.MeshStandardMaterial({ color: 0xfbf8f1, roughness: 0.5 });
const shuttleBandMat = new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.45 });
const shuttleFeatherMat = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  roughness: 0.35,
  side: THREE.DoubleSide,
  transparent: true,
  opacity: 0.92,
});
const featherVaneGeo = new THREE.PlaneGeometry(0.18, 0.78);

const shuttlePool = new Pool(() => {
  const group = new THREE.Group();
  const cork = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 16), shuttleCorkMat);
  group.add(cork);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.37, 0.16, 14), shuttleBandMat);
  collar.position.y = 0.22;
  group.add(collar);

  // Inner translucent crown cone + 16 crisp angled feather vanes
  const innerSkirt = new THREE.Mesh(
    new THREE.ConeGeometry(0.56, 0.72, 16, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, side: THREE.DoubleSide, transparent: true, opacity: 0.45 }),
  );
  innerSkirt.position.y = 0.54;
  group.add(innerSkirt);

  const FEATHERS = 16;
  for (let i = 0; i < FEATHERS; i++) {
    const a = (Math.PI * 2 * i) / FEATHERS;
    const vane = new THREE.Mesh(featherVaneGeo, shuttleFeatherMat);
    const radius = 0.42;
    vane.position.set(Math.cos(a) * radius, 0.58, Math.sin(a) * radius);
    vane.rotation.y = -a + Math.PI / 2;
    vane.rotation.x = -0.34;
    group.add(vane);
  }

  const trailPoints = [];
  for (let i = 0; i < 6; i++) trailPoints.push(new THREE.Vector3(0, 0, 0));
  const trail = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(trailPoints),
    new THREE.LineBasicMaterial({ color: CONFIG.colors.trail, transparent: true, opacity: 0.65 }),
  );
  scene.add(trail);
  trail.visible = false;

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.85, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -4.94;
  scene.add(shadow);
  shadow.visible = false;

  group.rotation.x = -Math.PI / 2;
  group.userData = {
    velocity: new THREE.Vector3(),
    rotSpeed: 0,
    returning: false,
    trail,
    shadow,
    history: [],
    smashType: 'straight',
    dropRate: 0,
    scored: false,
  };
  return group;
}, 30);

const particlePool = new Pool(() => {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.3, 0.1),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }),
  );
  mesh.userData = { velocity: new THREE.Vector3(), life: 0 };
  return mesh;
}, 150);

function createReticleMesh() {
  const group = new THREE.Group();

  const innerMat = new THREE.MeshBasicMaterial({
    color: 0x00e5ff,
    transparent: true,
    opacity: 0.75,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const innerRing = new THREE.Mesh(new THREE.RingGeometry(1.22, 1.38, 36), innerMat);
  group.add(innerRing);

  const dotMat = new THREE.MeshBasicMaterial({
    color: 0x00e5ff,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const centerDot = new THREE.Mesh(new THREE.CircleGeometry(0.2, 16), dotMat);
  group.add(centerDot);

  const tickMat = new THREE.MeshBasicMaterial({
    color: 0x00e5ff,
    transparent: true,
    opacity: 0.75,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const tickGeo = new THREE.PlaneGeometry(0.12, 0.45);
  const tickTop = new THREE.Mesh(tickGeo, tickMat);
  tickTop.position.y = 1.7;
  group.add(tickTop);

  const tickBottom = new THREE.Mesh(tickGeo, tickMat);
  tickBottom.position.y = -1.7;
  group.add(tickBottom);

  const tickLeft = new THREE.Mesh(tickGeo, tickMat);
  tickLeft.position.x = -1.7;
  tickLeft.rotation.z = Math.PI / 2;
  group.add(tickLeft);

  const tickRight = new THREE.Mesh(tickGeo, tickMat);
  tickRight.position.x = 1.7;
  tickRight.rotation.z = Math.PI / 2;
  group.add(tickRight);

  const timingMat = new THREE.MeshBasicMaterial({
    color: 0x00e5ff,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const timingRing = new THREE.Mesh(new THREE.RingGeometry(1.28, 1.44, 36), timingMat);
  group.add(timingRing);

  const materials = [innerMat, dotMat, tickMat, timingMat];

  function setReticleColor(hex, opacity = 0.8) {
    for (const m of materials) {
      m.color.setHex(hex);
      m.opacity = opacity;
    }
  }

  group.userData = {
    innerRing,
    timingRing,
    setReticleColor,
  };

  group.visible = false;
  scene.add(group);
  return group;
}

const reticles = [
  createReticleMesh(),
  createReticleMesh(),
  createReticleMesh(),
  createReticleMesh(),
];

const shockwavePool = new Pool(() => {
  const geo = new THREE.RingGeometry(0.25, 0.55, 36);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData = { life: 0, maxLife: 0.3, maxRadius: 3.5 };
  return mesh;
}, 12);

function createShockwave(pos, grade, customZ = IMPACT_Z, customHex = null) {
  const sw = shockwavePool.get();
  if (!sw) return;
  sw.position.set(pos.x, pos.y, customZ);
  sw.rotation.set(0, 0, (Math.random() - 0.5) * 0.5);
  const isPerfect = grade === 'perfect';
  sw.material.color.setHex(customHex != null ? customHex : isPerfect ? 0xffea00 : 0x00e5ff);
  sw.userData.life = isPerfect ? 0.35 : 0.24;
  sw.userData.maxLife = sw.userData.life;
  sw.userData.maxRadius = isPerfect ? 4.5 : 2.8;
  sw.scale.setScalar(0.4);
}

const film = [];
let lesson = null;
let focusBaselineShot = null;
const studio = createStudio(renderer, playerGroup, shuttlePool.pool[0], plan => {
  const baseline = film.length
    ? (film.find(sh => sh.launch === plan[0] || (plan[0]?.flight && sh.launch?.flight === plan[0].flight)) ?? weakestShot(film))
    : null;
  startMatch({ mode: 'drill', difficulty: state.difficulty }, plan, baseline);
});
document.getElementById('film-open').onclick = () => studio.open(film);

function recordTiming(s, grade) {
  const shot = finishShot(s.userData.shot, grade, s.userData.offsetMs);
  film.push(shot);
  // Bound memory in endless score attack.
  if (film.length > 60) film.shift();
  const offsetMs = s.userData.offsetMs;
  state.latencyDirty = true;
  state.lastTiming = { offsetMs, grade };
  if (offsetMs !== null) {
    state.timingTotal += Math.abs(offsetMs);
    state.timingCount++;
    state.latencyHistory.push(state.lastTiming);
    if (state.latencyHistory.length > 14) state.latencyHistory.shift();
  }
}

// --- INPUT & COCKPIT CONTROLS ---
const aimRay = new THREE.Vector3();
const rangeX = 14;
const rangeY = 6;
function updatePointer(clientX, clientY) {
  // Intersect the pointer ray with the same plane as the landing rings.
  aimRay.set(clientX / window.innerWidth * 2 - 1, 1 - clientY / window.innerHeight * 2, 0)
    .unproject(camera).sub(camera.position);
  aimRay.multiplyScalar((IMPACT_Z - camera.position.z) / aimRay.z).add(camera.position);
  state.mouse.x = THREE.MathUtils.clamp((aimRay.x - baseCamPos.x) / rangeX, -1, 1);
  state.mouse.y = THREE.MathUtils.clamp((aimRay.y + 2 - racketVisuals.position.y) / rangeY, -1, 1);
}

function trySwing() {
  AudioSys.init();
  if (!state.swinging && state.isRunning && !state.isPaused && state.hitStop <= 0) {
    state.swinging = true;
    state.swingTime = 0;
    const target = swingTarget(shuttlePool.active);
    state.swingTarget = target;
    state.swingEtaAtStart = target ? etaToImpact(target.position, target.userData.velocity) : null;
    if (target) target.userData.offsetMs = estimatedOffsetMs(state.swingEtaAtStart, state.swingDuration);
    AudioSys.playSwoosh();
  }
}

function triggerPowerDive(forcedDir = null) {
  AudioSys.init();
  if (!state.isRunning || state.isPaused || state.hitStop > 0 || state.isDiving) return;
  if (state.stamina < DIVE_COST) {
    showToast('撲救需要 30% 體能', 'bad');
    AudioSys.playStaminaWarning();
    notifyParentHaptic('error');
    return;
  }
  state.stamina = Math.max(0, state.stamina - DIVE_COST);
  state.isDiving = true;
  state.diveTime = 0;

  if (forcedDir != null) {
    state.diveDir = forcedDir;
  } else if (state.keysPressed['KeyA'] || state.keysPressed['ArrowLeft']) {
    state.diveDir = -1;
  } else if (state.keysPressed['KeyD'] || state.keysPressed['ArrowRight']) {
    state.diveDir = 1;
  } else {
    let targetX = 0;
    let minDist = Infinity;
    for (const s of shuttlePool.active) {
      if (!s.userData.returning) {
        const dist = Math.abs(s.position.z - IMPACT_Z);
        if (dist < minDist) {
          minDist = dist;
          targetX = s.position.x;
        }
      }
    }
    state.diveDir = targetX < playerGroup.position.x ? -1 : 1;
  }

  AudioSys.playDive();
  notifyParentHaptic('impact');
  createFeatherExplosion(playerGroup.position, 12);
  trySwing();
  updateCockpitTelemetry();
}

function setRacketAngle(bias) {
  if (state.angleBias === bias) return;
  state.angleBias = bias;
  state.targetAngleTilt = bias * 0.28;
  AudioSys.playAngleSwitch();
  updateCockpitTelemetry();
}

window.addEventListener('pointermove', (e) => {
  if (!studio.active() && !e.target.closest('button, #game-over')) updatePointer(e.clientX, e.clientY);
});
window.addEventListener(
  'pointerdown',
  (e) => {
    if (studio.active() || e.target.closest('button, #game-over')) return;
    if (e.pointerType === 'touch') e.preventDefault();
    updatePointer(e.clientX, e.clientY);
    trySwing();
  },
  { passive: false },
);

window.addEventListener('keydown', (e) => {
  if (studio.active() || (e.target.closest('#game-over button') && ['Enter', 'Space'].includes(e.code))) return;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  state.keysPressed[e.code] = true;

  // Rapid Retry on result overlay (Sakurai gameplay-ux-009)
  const gameOverEl = document.getElementById('game-over');
  const isGameOverVisible = gameOverEl.style.display === 'block';
  if (isGameOverVisible) {
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyR') {
      e.preventDefault();
      replayDrill();
      return;
    }
  }

  const hudKey = document.querySelector(`.hud-key[data-key="${e.code}"]`);
  if (hudKey) hudKey.classList.add('active');

  if (e.code === 'KeyW' || e.code === 'ArrowUp') {
    setRacketAngle(1);
  } else if (e.code === 'KeyS' || e.code === 'ArrowDown') {
    setRacketAngle(-1);
  } else if (e.code === 'Space') {
    e.preventDefault();
    triggerPowerDive();
  } else if (e.code === 'KeyR') {
    replayDrill();
  } else if (e.code === 'Digit1') {
    if (state.counter) completeCounter('left');
  } else if (e.code === 'Digit2') {
    if (state.counter) completeCounter('center');
  } else if (e.code === 'Digit3') {
    if (state.counter) completeCounter('right');
  }
});

window.addEventListener('keyup', (e) => {
  state.keysPressed[e.code] = false;
  const hudKey = document.querySelector(`.hud-key[data-key="${e.code}"]`);
  if (hudKey) hudKey.classList.remove('active');

  if (e.code === 'KeyW' || e.code === 'ArrowUp' || e.code === 'KeyS' || e.code === 'ArrowDown') {
    if (!state.keysPressed['KeyW'] && !state.keysPressed['ArrowUp'] && !state.keysPressed['KeyS'] && !state.keysPressed['ArrowDown']) {
      setRacketAngle(0);
    }
  }
});

function releaseControls() {
  state.keysPressed = {};
  document.querySelectorAll('.hud-key.active').forEach((el) => el.classList.remove('active'));
  setRacketAngle(0);
}
window.addEventListener('blur', releaseControls);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) releaseControls();
});

// Setup HUD Keys and Touch controls
setTimeout(() => {
  document.querySelectorAll('.hud-key').forEach((btn) => {
    const code = btn.getAttribute('data-key');
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      btn.setPointerCapture(e.pointerId);
      btn.classList.add('active');
      if (code === 'KeyW') setRacketAngle(1);
      else if (code === 'KeyS') setRacketAngle(-1);
      else if (code === 'KeyA') state.mouse.x = Math.max(-1, state.mouse.x - 0.25);
      else if (code === 'KeyD') state.mouse.x = Math.min(1, state.mouse.x + 0.25);
      else if (code === 'Space') triggerPowerDive();
      else if (code === 'KeyR') replayDrill();
    });
    const release = () => {
      btn.classList.remove('active');
      if (code === 'KeyW' || code === 'KeyS') setRacketAngle(0);
    };
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('lostpointercapture', release);
  });

  const mLeft = document.getElementById('touch-left');
  const mRight = document.getElementById('touch-right');
  const mDive = document.getElementById('touch-dive');
  const mAngleUp = document.getElementById('touch-angle-up');
  const mAngleDown = document.getElementById('touch-angle-down');

  if (mLeft) {
    mLeft.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      state.mouse.x = Math.max(-1, state.mouse.x - 0.35);
      trySwing();
    });
  }
  if (mRight) {
    mRight.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      state.mouse.x = Math.min(1, state.mouse.x + 0.35);
      trySwing();
    });
  }
  if (mDive) {
    mDive.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      triggerPowerDive();
    });
  }
  for (const [button, angle] of [[mAngleUp, 1], [mAngleDown, -1]]) {
    if (!button) continue;
    button.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (e.isTrusted) button.setPointerCapture(e.pointerId);
      AudioSys.init();
      setRacketAngle(angle);
    });
    const release = () => { if (state.angleBias === angle) setRacketAngle(0); };
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, release);
  }
}, 50);

// --- COCKPIT TELEMETRY LOGIC ---
function getParryMultiplier(combo) {
  if (combo <= 0) return 1.0;
  if (combo === 1) return 1.2;
  if (combo === 2) return 1.5;
  if (combo === 3) return 2.0;
  if (combo <= 5) return 2.5;
  if (combo <= 8) return 3.5;
  return 5.0;
}

function renderLatencySparkline() {
  const pathEl = document.getElementById('latency-path');
  const dotsEl = document.getElementById('latency-dots');
  const avgEl = document.getElementById('cockpit-avg-latency');
  const lastOffsetEl = document.getElementById('cockpit-last-offset');
  if (!pathEl || !dotsEl) return;

  const history = state.latencyHistory;
  if (lastOffsetEl) {
    const last = state.lastTiming;
    const hasReading = last && (last.offsetMs !== null || last.grade === 'miss');
    lastOffsetEl.textContent = hasReading ? timingLabel(last.offsetMs) : '—';
    lastOffsetEl.style.color = last?.grade === 'miss' ? 'var(--neon-red)' : '';
  }
  if (!history || history.length === 0) {
    pathEl.setAttribute('d', '');
    dotsEl.innerHTML = '';
    if (avgEl) avgEl.textContent = '—';
    return;
  }

  const count = history.length;
  const width = 200;
  const midY = 26;
  const maxRangeMs = 80;

  let sumAbs = 0;
  let d = '';
  let dotsHtml = '';

  history.forEach((rec, idx) => {
    sumAbs += Math.abs(rec.offsetMs);
    const x = count === 1 ? width / 2 : (idx / (count - 1)) * (width - 16) + 8;
    const clampedOffset = Math.max(-maxRangeMs, Math.min(maxRangeMs, rec.offsetMs));
    const y = midY - (clampedOffset / maxRangeMs) * 20;

    d += (idx === 0 ? `M ${x.toFixed(1)},${y.toFixed(1)}` : ` L ${x.toFixed(1)},${y.toFixed(1)}`);

    const dotColor =
      rec.grade === 'perfect' ? '#ffe566' : rec.grade === 'good' ? '#00ffaa' : '#ff3366';
    const r = idx === count - 1 ? 3.5 : 2.2;
    dotsHtml += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${dotColor}" />`;
  });

  pathEl.setAttribute('d', d);
  dotsEl.innerHTML = dotsHtml;

  const avg = Math.round(sumAbs / count);
  if (avgEl) {
    const windowName = avg <= 35 ? '完美窗' : avg <= 75 ? '良好窗' : '需微調';
    avgEl.textContent = `±${avg}ms (${windowName})`;
  }
}

function updateHeatmapGrid() {
  let hitCells = 0;
  for (let i = 0; i < 9; i++) {
    const cnt = state.heatmap[i] || 0;
    if (cnt > 0) hitCells++;
    const cntEl = document.getElementById(`cell-cnt-${i}`);
    if (cntEl) cntEl.textContent = String(cnt);
    const cellEl = document.querySelector(`.heatmap-cell[data-cell="${i}"]`);
    if (cellEl) {
      cellEl.classList.remove('hot-1', 'hot-2', 'hot-3', 'active-target');
      if (cnt >= 5) cellEl.classList.add('hot-3');
      else if (cnt >= 3) cellEl.classList.add('hot-2');
      else if (cnt >= 1) cellEl.classList.add('hot-1');
      if (state.targetHeatmapCell === i) {
        cellEl.classList.add('active-target');
      }
    }
  }
  const coverageEl = document.getElementById('heatmap-coverage-badge');
  if (coverageEl) {
    const pct = Math.round((hitCells / 9) * 100);
    coverageEl.textContent = `覆蓋 ${pct}%`;
  }
}

function updateThreatAndTactics() {
  const badge = document.getElementById('threat-level-badge');
  const icon = document.getElementById('threat-icon');
  const title = document.getElementById('threat-title');
  const desc = document.getElementById('threat-desc');
  const box = document.getElementById('threat-alert-box');

  if (badge) {
    badge.textContent = state.threatLevel;
    badge.style.color =
      state.threatLevel === 'CRITICAL' ? 'var(--neon-red)' : state.threatLevel === 'CAUTION' ? 'var(--neon-yellow)' : 'var(--neon-green)';
  }
  if (icon) {
    icon.textContent = state.threatLevel === 'CRITICAL' ? '⚠️' : state.threatLevel === 'CAUTION' ? '⚡' : '🛡️';
  }
  if (title) title.textContent = state.threatTitle;
  if (desc) desc.textContent = state.threatDesc;
  if (box) {
    box.classList.toggle('threat-high', state.threatLevel === 'CRITICAL');
  }

  const tacTitle = document.getElementById('tactic-title');
  const tacDesc = document.getElementById('tactic-desc');
  if (tacTitle) tacTitle.textContent = state.tacticTitle;
  if (tacDesc) tacDesc.textContent = state.tacticDesc;
}

function updateCockpitTelemetry() {
  const kmh = state.currentKmh || 0;
  const speedBar = document.getElementById('speed-bar');
  if (speedBar) {
    const pct = Math.min(100, Math.max(0, ((kmh - DISPLAY_SPEED_MIN) / (DISPLAY_SPEED_MAX - DISPLAY_SPEED_MIN)) * 100));
    speedBar.style.width = `${pct}%`;
  }
  const peakSpeedEl = document.getElementById('cockpit-peak-speed');
  if (peakSpeedEl) peakSpeedEl.textContent = `峰值 ${state.peakKmh || 0} KM/H`;
  const speedTierEl = document.getElementById('cockpit-speed-tier');
  const speedBadge = document.getElementById('cockpit-speed-badge');
  if (speedTierEl) {
    speedTierEl.textContent =
      kmh >= 450 ? '超音速重殺' : kmh >= 380 ? '重殺壓迫' : kmh > 0 ? '常規殺球' : '準備發球';
    speedTierEl.style.color = kmh >= 450 ? 'var(--neon-red)' : kmh >= 380 ? 'var(--neon-orange)' : 'var(--neon-yellow)';
  }
  if (speedBadge) {
    speedBadge.textContent = kmh >= 450 ? 'SUPERSONIC' : kmh >= 380 ? 'HEAVY' : 'STATCAST';
  }

  if (state.latencyDirty) {
    renderLatencySparkline();
    state.latencyDirty = false;
  }

  const mult = getParryMultiplier(state.combo);
  const multValEl = document.getElementById('cockpit-multiplier-val');
  if (multValEl) multValEl.textContent = `x${mult.toFixed(1)}`;
  const streakValEl = document.getElementById('cockpit-streak-val');
  if (streakValEl) streakValEl.textContent = String(state.combo);
  const parryTierEl = document.getElementById('cockpit-parry-tier');
  if (parryTierEl) {
    parryTierEl.textContent = state.combo >= 8 ? 'GODLIKE' : state.combo >= 5 ? 'SURGE' : state.combo >= 3 ? 'HYPER' : 'PARRY';
  }

  const staminaPct = Math.floor(state.stamina);
  const staminaBar = document.getElementById('cockpit-stamina-bar');
  const staminaPctEl = document.getElementById('cockpit-stamina-pct');
  const staminaStateEl = document.getElementById('cockpit-stamina-state');
  if (staminaBar) {
    staminaBar.style.width = `${staminaPct}%`;
    staminaBar.classList.toggle('low', state.stamina < DIVE_COST);
  }
  if (staminaPctEl) staminaPctEl.textContent = `${staminaPct}%`;
  if (staminaStateEl) {
    staminaStateEl.textContent = state.stamina < DIVE_COST ? '體能警戒' : staminaPct < 55 ? '體能中等' : '充沛';
    staminaStateEl.style.color = state.stamina < DIVE_COST ? 'var(--neon-red)' : staminaPct < 55 ? 'var(--neon-orange)' : 'var(--neon-green)';
  }

  if (state.heatmapDirty) {
    updateHeatmapGrid();
    state.heatmapDirty = false;
  }
  updateThreatAndTactics();
}

// --- HUD helpers ---
function diffCfg() {
  return DIFFICULTY[state.difficulty] || DIFFICULTY.normal;
}

function phaseProgress() {
  if (state.mode === 'scoreAttack') {
    return Math.min(0.99, scoreAttackWave(state.clearedBalls) / 6);
  }
  return state.maxBalls > 0 ? state.spawnedBalls / state.maxBalls : 0;
}

function phaseTier() {
  if (state.mode === 'scoreAttack') return Math.min(2, scoreAttackWave(state.clearedBalls));
  if (state.mode === 'versus') return Math.min(2, state.playerPoints + state.cpuPoints);
  if (state.mode === 'daily') {
    return phaseTierFromProgress(state.maxBalls > 0 ? state.spawnedBalls / state.maxBalls : 0);
  }
  return phaseTierFromProgress(phaseProgress());
}

function showToast(text, kind) {
  const el = document.getElementById('hit-toast');
  if (!el) return;
  el.textContent = text;
  el.className =
    kind === 'bad'
      ? 'bad show'
      : kind === 'fake-read'
        ? 'fake-read show'
        : kind === 'perfect'
          ? 'perfect show'
          : 'good show';
  state.toastTimer = kind === 'fake-read' ? 0.95 : kind === 'perfect' ? 0.7 : 0.55;
}

function updateComboHud() {
  const el = document.getElementById('combo-hud');
  const val = document.getElementById('combo-val');
  if (!el || !val) return;
  val.textContent = String(state.combo);
  el.classList.toggle('active', state.combo >= 2);
}

function updatePhaseBanner() {
  const tier = phaseTier();
  if (tier !== state.phaseIndex) {
    state.phaseIndex = tier;
    if (!lesson && state.mode === 'drill' && state.toastTimer <= 0) showToast(PHASES[tier].label, 'good');
    else if (state.mode === 'scoreAttack') showToast(`第 ${tier + 1} 波`, 'good');
  }
  const el = document.getElementById('phase-banner');
  if (!el) return;
  if (lesson) {
    el.textContent = (lesson === DIAGNOSIS ? '六球診斷' : '弱點特訓') + ' · ' + state.spawnedBalls + '/6';
  } else if (state.mode === 'versus') {
    const opp = getOpponent(state.opponentId);
    el.textContent = opp ? opp.name : '對戰';
  } else if (state.mode === 'daily') {
    el.textContent = `每日 ${state.dailyDateKey || ''}`.trim();
  } else if (state.mode === 'scoreAttack') {
    el.textContent = `波次 ${scoreAttackWave(state.clearedBalls) + 1}`;
  } else {
    el.textContent = PHASES[Math.min(2, tier)].label;
  }
}

function updateScoreHud() {
  const scoreVal = document.getElementById('score-val');
  const maxVal = document.getElementById('max-val');
  const missVal = document.getElementById('miss-val');
  const livesEl = document.getElementById('lives-val');
  const versusEl = document.getElementById('versus-score');
  const scoreLabel = document.getElementById('score-label');

  if (state.mode === 'scoreAttack' || state.mode === 'daily') {
    if (scoreLabel) scoreLabel.textContent = state.mode === 'daily' ? '每日' : '得分';
    if (scoreVal) scoreVal.textContent = String(state.score);
    if (maxVal) {
      maxVal.textContent =
        state.mode === 'daily' ? `${state.spawnedBalls}/${state.maxBalls}` : `♥${state.lives}`;
    }
    if (missVal) missVal.textContent = String(state.misses);
    if (versusEl) {
      versusEl.style.display = 'none';
      versusEl.classList.remove('match-point');
    }
  } else if (state.mode === 'versus') {
    if (scoreLabel) scoreLabel.textContent = '比分';
    if (scoreVal) scoreVal.textContent = `${state.playerPoints}`;
    if (maxVal) maxVal.textContent = `${state.cpuPoints}`;
    if (missVal) missVal.textContent = String(state.misses);
    const gameActive =
      state.playerPoints < state.pointsToWin && state.cpuPoints < state.pointsToWin;
    const isMatchPoint =
      gameActive &&
      (state.playerPoints === state.pointsToWin - 1 || state.cpuPoints === state.pointsToWin - 1);
    if (versusEl) {
      versusEl.style.display = 'block';
      versusEl.textContent = `BO${state.seriesBestOf} ${state.seriesPlayer}-${state.seriesCpu} · 第${state.gameInSeries}局 · 先至${state.pointsToWin}`;
      versusEl.classList.toggle('match-point', isMatchPoint);
    }
    if (isMatchPoint && !state.matchPointPlayed && state.isRunning) {
      state.matchPointPlayed = true;
      if (!AudioSys.muted && AudioSys.ctx) {
        playMatchPointPulse(AudioSys.ctx, gameOutput(AudioSys.ctx));
      }
    }
  } else {
    if (scoreLabel) scoreLabel.textContent = '擋下';
    if (scoreVal) scoreVal.textContent = String(state.hits + state.blocks);
    if (maxVal) maxVal.textContent = String(state.maxBalls);
    if (missVal) missVal.textContent = String(state.misses);
    if (versusEl) {
      versusEl.style.display = 'none';
      versusEl.classList.remove('match-point');
    }
  }
  if (livesEl) {
    const wrap = document.getElementById('lives-hud');
    if (wrap) wrap.style.display = state.mode === 'scoreAttack' ? 'block' : 'none';
    livesEl.textContent = String(state.lives);
  }
  updateComboHud();
  updatePhaseBanner();
}

function setTellBanner(text, colorHex, fake) {
  const el = document.getElementById('tell-banner');
  if (!el) return;
  if (!text) {
    el.classList.remove('show');
    el.classList.remove('fake');
    el.textContent = '';
    return;
  }
  // Never reveal fakes during windup; `fake` is only passed mid-flight after trajectory diverges.
  el.textContent = text;
  el.style.color = `#${colorHex.toString(16).padStart(6, '0')}`;
  el.classList.add('show');
  el.classList.toggle('fake', Boolean(fake));
}

function resetOpponentRig() {
  oppRacketPivot.rotation.set(0.25, 0, -0.2);
  oppTorsoPivot.rotation.set(0, 0, 0);
  oppArmL.rotation.set(0, 0, 0.4);
  oppLegL.rotation.set(0, 0, 0);
  oppLegR.rotation.set(0, 0, 0);
  oppRig.position.set(0, 0, 0);
  oppShadow.scale.setScalar(1);
  oppShadow.material.opacity = 0.45;
  oppTellLight.intensity = 0;
  opponentGroup.position.x = 0;
  opponentGroup.position.z = -62;
}

function resetOpponentPose() {
  resetOpponentRig();
  setTellBanner('', 0, false);
}

const oppStrikePos = new THREE.Vector3();

function updateOpponentAction(dt) {
  const act = state.oppAction;
  if (!act) {
    resetOpponentRig();
    return;
  }
  act.timer -= dt;
  if (act.timer <= 0) {
    state.oppAction = null;
    resetOpponentRig();
    return;
  }

  const p = 1 - Math.max(0, act.timer) / act.maxTimer;
  if (act.kind === 'strike') {
    const whip = Math.sin(Math.min(1, p * 1.45) * Math.PI * 0.5);
    const settle = p > 0.7 ? (p - 0.7) / 0.3 : 0;
    oppRacketPivot.rotation.x = THREE.MathUtils.lerp(-1.1, 1.35, whip) * (1 - settle * 0.35);
    oppRacketPivot.rotation.z = -(act.dirX || 1) * whip * 0.38;
    oppTorsoPivot.rotation.x = whip * 0.42 * (1 - settle * 0.4);
    oppTorsoPivot.rotation.z = -(act.dirX || 1) * whip * 0.14;
    oppArmL.rotation.set(whip * 0.55, 0, 0.35);
    const landY = (act.startJumpY || 0) * Math.max(0, 1 - p * 2.2);
    oppRig.position.y = landY;
    const legTuck = landY > 0.2 ? Math.min(0.65, landY * 0.22) : 0;
    oppLegL.rotation.x = legTuck;
    oppLegR.rotation.x = -legTuck * 0.5;
    const shadowScale = Math.max(0.55, 1 - landY * 0.12);
    oppShadow.scale.setScalar(shadowScale);
    oppShadow.material.opacity = 0.45 * shadowScale;
    opponentGroup.position.x = THREE.MathUtils.lerp(act.startX ?? 0, (act.startX ?? 0) * 0.35, p);
    opponentGroup.position.z = THREE.MathUtils.lerp(act.startZ ?? -62, -62, p);
    oppTellLight.intensity = Math.max(0, (1 - p * 3.2) * 4.2);
  } else if (act.kind === 'dive') {
    const d = act.dirX || 0;
    const lunge = Math.sin(Math.min(1, p * 1.25) * Math.PI * 0.5);
    const recover = act.fell ? 0 : Math.max(0, (p - 0.55) / 0.45);
    if (d !== 0) {
      const targetX = d * 10.5;
      opponentGroup.position.x = THREE.MathUtils.lerp(act.startX ?? 0, targetX, lunge * (1 - recover * 0.45));
      oppTorsoPivot.rotation.z = -d * lunge * (act.fell ? 0.78 : 0.48) * (1 - recover * 0.5);
      oppTorsoPivot.rotation.x = lunge * (act.fell ? 0.35 : 0.15);
      oppRacketPivot.rotation.z = -d * lunge * 0.85;
      oppRacketPivot.rotation.x = lunge * 0.7;
    } else {
      opponentGroup.position.x = THREE.MathUtils.lerp(act.startX ?? 0, 0, lunge);
      oppTorsoPivot.rotation.z = 0;
      oppTorsoPivot.rotation.x = lunge * (act.fell ? 0.65 : 0.35) * (1 - recover * 0.5);
      oppRacketPivot.rotation.x = lunge * 0.9;
    }
    if (act.fell) {
      oppRig.position.y = -lunge * 1.75;
      oppLegL.rotation.x = lunge * 0.95;
      oppLegR.rotation.x = -lunge * 0.65;
      oppShadow.scale.setScalar(1 + lunge * 0.35);
      oppShadow.material.opacity = 0.55;
    } else {
      const dip = Math.sin(p * Math.PI);
      oppRig.position.y = -dip * 0.85;
      oppLegL.rotation.x = dip * 0.45;
      oppLegR.rotation.x = -dip * 0.45;
      oppShadow.scale.setScalar(1 + dip * 0.15);
      oppShadow.material.opacity = 0.48;
    }
    oppTellLight.intensity = 0;
  }
}

function updateWindupVisual(dt) {
  if (!state.windup) {
    updateOpponentAction(dt);
    return;
  }
  state.windup.remaining -= dt;
  const tell = state.windup.tell;
  const def = SMASH_DEFS[tell];
  const progress = 1 - Math.max(0, state.windup.remaining) / state.windup.total;
  const raise = Math.sin(progress * Math.PI * 0.5);
  const side = state.windup.sideSign || 1;

  // Distinct athletic body posture per smash type so players can truly read the opponent!
  let jumpY = 0;
  let torsoLeanX = 0;
  let torsoLeanZ = 0;
  let pushZ = 0;

  if (tell === 'straight') {
    // Explosive vertical jump smash — arch torso back, leap off the court!
    jumpY = Math.sin(progress * Math.PI) * 3.1;
    torsoLeanX = -raise * 0.28;
    oppRacketPivot.rotation.x = -raise * 1.45;
    oppRacketPivot.rotation.z = -raise * 0.12;
    oppArmL.rotation.set(-raise * 0.8, 0, 0.9);
  } else if (tell === 'cross') {
    // Wide side-lunge cross-court cut smash!
    jumpY = Math.sin(progress * Math.PI) * 1.4;
    torsoLeanZ = -side * raise * 0.34;
    oppRacketPivot.rotation.x = -raise * 1.15;
    oppRacketPivot.rotation.z = side * raise * 0.72;
    oppArmL.rotation.set(-raise * 0.35, 0, 0.5 + side * 0.45);
  } else if (tell === 'drop') {
    // Low deceptive crouch & soft wrist-tuck drop!
    jumpY = -raise * 0.65;
    torsoLeanX = raise * 0.24;
    oppRacketPivot.rotation.x = -raise * 0.55;
    oppRacketPivot.rotation.z = -raise * 0.35;
    oppArmL.rotation.set(raise * 0.25, 0, 0.25);
  } else {
    // Body smash — aggressive forward lean targeting center chest!
    jumpY = Math.sin(progress * Math.PI) * 1.2;
    torsoLeanX = raise * 0.18;
    pushZ = raise * 3.2;
    oppRacketPivot.rotation.x = -raise * 1.25;
    oppRacketPivot.rotation.z = 0;
    oppArmL.rotation.set(-raise * 0.4, 0, 0.65);
  }

  oppRig.position.y = jumpY;
  oppTorsoPivot.rotation.set(torsoLeanX, 0, torsoLeanZ);
  const legTuck = jumpY > 0.2 ? Math.min(0.65, jumpY * 0.22) : jumpY < -0.1 ? -jumpY * 0.45 : 0;
  oppLegL.rotation.x = legTuck;
  oppLegR.rotation.x = -legTuck * 0.5;
  const shadowScale = Math.max(0.55, 1 - Math.max(0, jumpY) * 0.12);
  oppShadow.scale.setScalar(shadowScale);
  oppShadow.material.opacity = 0.45 * shadowScale;

  oppRacket.material.color.setHex(def.tellColor);
  oppRacket.material.emissive.setHex(def.tellColor);
  oppTellLight.color.setHex(def.tellColor);
  oppTellLight.intensity = 0.65 + raise * 1.9;
  opponentGroup.position.x = def.aimProfile === 'side' ? side * raise * 6.5 : 0;
  opponentGroup.position.z = -62 + pushZ;
  setTellBanner(def.tellHint, def.tellColor, false);

  if (state.windup.remaining <= 0) {
    const pending = state.windup;
    state.windup = null;
    opponentGroup.updateMatrixWorld(true);
    oppRacket.getWorldPosition(oppStrikePos);
    const isHeavy = pending.real === 'straight' || pending.real === 'body';
    state.oppAction = {
      kind: 'strike',
      timer: 0.28,
      maxTimer: 0.28,
      dirX: pending.sideSign || 1,
      fell: false,
      startX: opponentGroup.position.x,
      startZ: opponentGroup.position.z,
      startJumpY: Math.max(0, oppRig.position.y),
    };
    const strikeColor = SMASH_DEFS[pending.isFake ? pending.tell : pending.real]?.trailColor ?? 0xffea00;
    createShockwave(oppStrikePos, isHeavy ? 'perfect' : 'good', oppStrikePos.z, strikeColor);
    oppTellLight.color.setHex(strikeColor);
    oppTellLight.intensity = 4.2;
    if (!AudioSys.muted && AudioSys.ctx) {
      playOpponentSmashCrack(AudioSys.ctx, gameOutput(AudioSys.ctx), isHeavy);
    }
    spawnShuttleFromPlan(pending);
  }
}

let countdownInterval;
let countdownFinish;
function runCountdown(callback) {
  clearInterval(countdownInterval);
  clearTimeout(countdownFinish);
  state.isInCountdown = true;
  const el = document.getElementById('countdown');
  let count = 3;
  el.innerText = count;
  el.style.opacity = 1;
  el.style.transform = 'translate(-50%, -50%) scale(1)';

  countdownInterval = setInterval(() => {
    count--;
    if (count > 0) {
      el.innerText = count;
      el.style.animation = 'none';
      el.offsetHeight;
      el.style.animation = null;
    } else {
      clearInterval(countdownInterval);
      el.innerText = 'SMASH!';
      countdownFinish = setTimeout(() => {
        el.style.opacity = 0;
        state.isInCountdown = false;
        callback();
      }, 600);
    }
  }, 800);
}

function hideCounterZones() {
  hoveredCounterZone = null;
  for (const zone of ['left', 'center', 'right']) {
    const mesh = counterZoneMeshes[zone];
    if (mesh) mesh.visible = false;
  }
}

function showCounterZones() {
  const style = opponentStyle();
  /** @type {Record<'left'|'center'|'right', boolean>} */
  const openMap = { left: true, center: false, right: true };
  /** @type {Record<'left'|'center'|'right', string>} */
  const tagMap = { left: '×1.4', center: '穩健', right: '×1.4' };

  if (state.mode === 'versus' && style) {
    const covers = {
      left: style.coverLeft,
      center: style.coverCenter,
      right: style.coverRight,
    };
    const minCover = Math.min(covers.left, covers.center, covers.right);
    for (const zone of ['left', 'center', 'right']) {
      const open = covers[zone] <= minCover + 0.02;
      openMap[zone] = open;
      tagMap[zone] = open ? '空檔' : '';
    }
  }

  for (const zone of ['left', 'center', 'right']) {
    const open = openMap[zone];
    const color = open ? 0x00ffaa : 0x94a3b8;
    const mesh = counterZoneMeshes[zone];
    if (mesh) {
      mesh.visible = true;
      mesh.userData.baseColor = color;
      mesh.userData.isOpen = open;
      mesh.userData.fillMat.color.setHex(color);
      mesh.userData.borderMat.color.setHex(color);
      mesh.userData.beaconMat.color.setHex(color);
    }
    const tagEl = document.getElementById(`counter-gap-${zone}`);
    if (tagEl) {
      tagEl.textContent = tagMap[zone];
      tagEl.classList.toggle('counter-gap-open', open);
    }
  }
}

function hideCounterUi() {
  const panel = document.getElementById('counter-panel');
  if (panel) {
    panel.classList.remove('show');
    panel.setAttribute('aria-hidden', 'true');
  }
  hideCounterZones();
  state.counter = null;
}

function showCounterUi() {
  const panel = document.getElementById('counter-panel');
  if (!panel) return;
  panel.classList.add('show');
  panel.setAttribute('aria-hidden', 'false');
  const hint = document.getElementById('counter-hint');
  if (hint) {
    hint.textContent = PREFERS_REDUCED ? '選擇回球落點（自動讀取指標）' : '選擇回球落點';
  }
  showCounterZones();
}

/**
 * @param {'left'|'center'|'right'} zone
 */
function completeCounter(zone) {
  if (!state.counter) return;
  const pending = state.counter;
  hideCounterUi();
  const s = pending.shuttle;
  const style = opponentStyle();
  const cover = style
    ? {
        coverLeft: style.coverLeft,
        coverCenter: style.coverCenter,
        coverRight: style.coverRight,
        defense: style.defense,
      }
    : null;

  const resolved = resolvePerfectCounter({
    mode: state.mode,
    zone,
    combo: pending.comboAtHit,
    cover,
    versusWinsPoint: versusReturnWinsPoint,
    rng: state.rng,
    angleBias: state.angleBias,
  });

  state.countersLanded += 1;
  const racket = activeRacket();
  const counterSpeedMul = racket.counterSpeedMul || 1;
  const dirX = zone === 'left' ? -24 : zone === 'right' ? 24 : (state.rng() - 0.5) * 6;
  const netForwardMul = (state.angleBias === 1 ? 1.35 : 1.0) * counterSpeedMul;
  if (s && s.visible) {
    s.userData.velocity.set(
      dirX * counterSpeedMul,
      16 * netForwardMul,
      (-Math.abs(s.userData.velocity.z) * 1.2 - 24) * netForwardMul,
    );
    if (s.userData.trail && racket.trailHex) {
      s.userData.trail.material.color.setHex(racket.trailHex);
    }
  }

  state.oppAction = {
    kind: 'dive',
    timer: 0.55,
    maxTimer: 0.55,
    dirX: zone === 'left' ? -1 : zone === 'right' ? 1 : 0,
    fell: Boolean(resolved.wonPoint),
    startX: opponentGroup.position.x,
    startZ: opponentGroup.position.z,
    startJumpY: 0,
  };

  if (!(pending.isFakeRead && PREFERS_REDUCED)) {
    showToast(resolved.toast, resolved.wonPoint || state.mode !== 'versus' ? 'perfect' : 'good');
  }

  if (state.mode === 'scoreAttack' || state.mode === 'daily') {
    const basePts = scoreForContact('perfect', pending.comboAtHit, zone) + resolved.scoreDelta;
    const fakePts = pending.isFakeRead ? Math.round(basePts * 1.5) : basePts;
    state.score += Math.round(fakePts * (racket.scoreBonusMul || 1));
    state.clearedBalls += 1;
    state.waitingForNextSmash = false;
  } else if (state.mode === 'versus' && cover) {
    if (resolved.wonPoint) {
      state.playerPoints += 1;
      state.rallyPressure = 0;
      if (state.playerPoints >= state.pointsToWin) {
        updateScoreHud();
        endVersusGame(true);
        return;
      }
    } else {
      state.rallyPressure = 0;
    }
    if (resolved.disrupted) {
      state.rhythmDelay = Math.max(state.rhythmDelay, 0.55 + state.rng() * 0.35);
      state.fakeSoftUntil = Math.max(state.fakeSoftUntil, simulationTime + 2.2);
    }
    state.waitingForNextSmash = true;
    const delay = resolved.disrupted ? 900 : 650;
    setTimeout(() => {
      if (state.isRunning && !state.counter) {
        state.waitingForNextSmash = false;
        queueWindup();
      }
    }, delay);
  } else {
    // Drill: soft pacing break after corner counter.
    state.waitingForNextSmash = false;
    if (resolved.disrupted) state.rhythmDelay = Math.max(state.rhythmDelay, 0.25);
  }

  updateScoreHud();
}

function beginCounterPhase(s) {
  state.counter = {
    shuttle: s,
    remaining: PREFERS_REDUCED ? 0.05 : COUNTER_WINDOW_SEC,
    comboAtHit: Math.max(0, state.combo - 1),
    isFakeRead: Boolean(s?.userData?.isFake),
  };
  if (PREFERS_REDUCED) {
    // Instant: use current pointer zone without waiting on UI.
    completeCounter(aimZoneFromMouse(state.mouse.x));
    return;
  }
  showCounterUi();
}

function resetGamePoints() {
  state.playerPoints = 0;
  state.cpuPoints = 0;
  state.rallyPressure = 0;
  state.waitingForNextSmash = false;
  state.habitBurstLeft = 0;
  state.rhythmDelay = 0;
  state.fakeSoftUntil = 0;
  state.matchPointPlayed = false;
  state.oppAction = null;
}

/**
 * @param {boolean} playerWonGame
 */
function endVersusGame(playerWonGame) {
  if (playerWonGame) state.seriesPlayer += 1;
  else state.seriesCpu += 1;
  updateScoreHud();

  if (state.seriesPlayer >= state.seriesNeed || state.seriesCpu >= state.seriesNeed) {
    finishMatch();
    return;
  }

  // Next game in BO3 series.
  state.gameInSeries += 1;
  resetGamePoints();
  shuttlePool.reset();
  shuttlePool.pool.forEach((s) => {
    if (s.userData.trail) s.userData.trail.visible = false;
    if (s.userData.shadow) s.userData.shadow.visible = false;
  });
  shockwavePool.reset();
  reticles.forEach((r) => {
    r.visible = false;
  });
  strings.material.color.setHex(CONFIG.colors.racketString);
  strings.material.opacity = 0.7;
  hideCounterUi();
  showToast(`第 ${state.gameInSeries} 局`, 'good');
  state.isRunning = false;
  runCountdown(() => {
    state.isRunning = true;
    state.lastSpawnTime = simulationTime;
    queueWindup();
  });
}

let tellBannerClearTimer = null;
function scheduleTellBannerClear(ms = 450) {
  clearTimeout(tellBannerClearTimer);
  tellBannerClearTimer = setTimeout(() => {
    if (!state.windup) setTellBanner('', 0, false);
  }, ms);
}

function startMatch(opts = {}, focus = null, baselineShot = null) {
  studio.close();
  clearTimeout(tellBannerClearTimer);
  film.length = 0;
  lesson = opts.mode === 'drill' ? (focus || (opts.diagnose ? DIAGNOSIS : null)) : null;
  focusBaselineShot = lesson && lesson !== DIAGNOSIS ? baselineShot : null;
  const fpBanner = document.getElementById('focus-progress-banner');
  if (fpBanner) fpBanner.hidden = true;
  applyRacketVisual(typeof opts.racketId === 'string' ? opts.racketId : state.racketId);
  parent.postMessage({type: 'COURT_STARTED'}, location.origin);
  const mode =
    opts.mode === 'scoreAttack' || opts.mode === 'versus' || opts.mode === 'daily'
      ? opts.mode
      : 'drill';
  state.mode = mode;
  state.difficulty = DIFFICULTY[opts.difficulty] ? opts.difficulty : 'normal';
  if (mode === 'daily') {
    state.difficulty = 'normal';
    state.dailyDateKey = typeof opts.dateKey === 'string' ? opts.dateKey : taipeiDateKey();
    state.dailyScript = buildDailyScript(state.dailyDateKey, opts.balls ?? DAILY_BALL_COUNT);
    state.dailyIndex = 0;
    state.maxBalls = state.dailyScript.length;
    state.rng = createRng(
      (opts.seed != null ? opts.seed : hashSeedFromDaily(state.dailyDateKey)) >>> 0,
    );
  } else {
    state.dailyDateKey = '';
    state.dailyScript = null;
    state.dailyIndex = 0;
    state.maxBalls = lesson ? lesson.length : mode === 'drill' ? opts.balls ?? 25 : 999;
    state.rng = createRng((Date.now() ^ (opts.seed ?? 0)) >>> 0);
  }

  state.opponentId = opts.opponentId || 'hao';
  const opp = getOpponent(state.opponentId);
  applyOpponentVisual(mode === 'versus' ? state.opponentId : 'coach');
  const versusIntroEl = document.getElementById('versus-intro');
  if (versusIntroEl) {
    if (mode === 'versus' && opp) {
      const img = document.getElementById('versus-intro-img');
      if (img) {
        img.src = `${assetBase}opponents/${opp.id}.jpg`;
        img.alt = opp.name;
      }
      const nameEl = document.getElementById('versus-intro-name');
      if (nameEl) nameEl.textContent = opp.name;
      const tagEl = document.getElementById('versus-intro-tag');
      if (tagEl) tagEl.textContent = `${opp.habit.label} · ${opp.tagline}`;
      const quoteEl = document.getElementById('versus-intro-quote');
      if (quoteEl) quoteEl.textContent = `「${opp.catchphrase}」`;
      versusIntroEl.classList.add('show');
    } else {
      versusIntroEl.classList.remove('show');
    }
  }
  state.pointsToWin = opp?.pointsToWin ?? 5;
  state.seriesBestOf = opp?.bestOf ?? 3;
  state.seriesNeed = seriesWinsNeeded(state.seriesBestOf);
  state.seriesPlayer = 0;
  state.seriesCpu = 0;
  state.gameInSeries = 1;

  state.spawnedBalls = 0;
  state.clearedBalls = 0;
  state.hits = 0;
  state.misses = 0;
  state.blocks = 0;
  state.perfects = 0;
  state.goods = 0;
  state.combo = 0;
  state.maxCombo = 0;
  state.score = 0;
  state.phaseIndex = 0;
  state.isRunning = false;
  state.swinging = false;
  state.hitStop = 0;
  state.lives = diffCfg().lives;
  resetGamePoints();
  state.windup = null;
  state.oppAction = null;
  state.versusStreak = 0;
  state.countersLanded = 0;
  state.habitTempoFlip = false;
  state.currentKmh = 0;
  state.peakKmh = 0;
  state.mouse.x = 0;
  state.mouse.y = 0;
  state.toastTimer = 0;
  document.getElementById('hit-toast').classList.remove('show');
  releaseControls();
  playerGroup.position.set(baseCamPos.x, -2, IMPACT_Z);
  playerGroup.rotation.z = 0;
  wristPivot.rotation.x = 0;
  state.swingTarget = null;
  state.swingEtaAtStart = null;
  state.latencyDirty = true;
  state.latencyHistory = [];
  state.lastTiming = null;
  state.timingTotal = 0;
  state.timingCount = 0;
  state.stamina = 100;
  state.isDiving = false;
  state.diveTime = 0;
  state.angleBias = 0;
  state.currentAngleTilt = 0;
  state.targetAngleTilt = 0;
  state.heatmap = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  state.targetHeatmapCell = -1;
  state.heatmapDirty = true;
  state.threatLevel = 'NORMAL';
  state.threatTitle = '常規防禦姿態';
  state.threatDesc = '維持中央站位，緊盯對手引拍動作。';
  state.tacticTitle = '【反手抽擋】';
  state.tacticDesc = '迎擊斜線重殺時平抽推向兩側無人空檔，瞬間化被動為主動。';
  hideCounterUi();

  document.getElementById('game-over').style.display = 'none';
  document.getElementById('speed-val').innerText = '0';
  updateScoreHud();
  updateCockpitTelemetry();
  document.body.style.cursor = 'none';
  resetOpponentPose();

  shuttlePool.reset();
  shuttlePool.pool.forEach((s) => {
    if (s.userData.trail) s.userData.trail.visible = false;
    if (s.userData.shadow) s.userData.shadow.visible = false;
  });
  particlePool.reset();
  shockwavePool.reset();
  reticles.forEach((r) => {
    r.visible = false;
  });
  strings.material.color.setHex(CONFIG.colors.racketString);
  strings.material.opacity = 0.7;
  AudioSys.init();

  runCountdown(() => {
    const intro = document.getElementById('versus-intro');
    if (intro) intro.classList.remove('show');
    state.isRunning = true;
    state.lastSpawnTime = simulationTime;
    if (state.mode === 'versus' || state.mode === 'daily') queueWindup();
  });
}

function hashSeedFromDaily(dateKey) {
  let h = 2166136261;
  const str = `bts-play-${dateKey}`;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function currentMix() {
  return PHASE_MIX[Math.min(2, phaseTier())];
}

function opponentStyle() {
  if (state.mode !== 'versus') return null;
  return getOpponent(state.opponentId)?.style ?? null;
}

function opponentHabit() {
  if (state.mode !== 'versus') return null;
  return getOpponent(state.opponentId)?.habit ?? null;
}

function queueWindup() {
  if (!state.isRunning || state.counter) return;
  if ((state.mode === 'drill' || state.mode === 'daily') && state.spawnedBalls >= state.maxBalls) {
    return;
  }
  if (state.windup) return;
  if (state.waitingForNextSmash) return;
  if (state.rhythmDelay > 0) return;

  const style = opponentStyle();
  const habit = opponentHabit();
  const cfg = diffCfg();
  const mix = currentMix();

  /** @type {{ real: import('./smashTypes.js').SmashTypeId, tell: import('./smashTypes.js').SmashTypeId, isFake: boolean, sideSign?: number }} */
  let pick;

  if (lesson) {
    pick = lesson[state.spawnedBalls];
  } else if (state.mode === 'daily' && state.dailyScript) {
    const shot = state.dailyScript[state.dailyIndex];
    if (!shot) return;
    state.dailyIndex += 1;
    pick = {
      real: shot.real,
      tell: shot.tell,
      isFake: shot.isFake,
      sideSign: shot.sideSign,
    };
  } else {
    /** @type {import('./opponents.js').OpponentStyle | null} */
    let pickStyle = style;
    if (!pickStyle) {
      pickStyle = {
        straight: mix.straight,
        cross: mix.cross,
        drop: mix.drop,
        body: mix.body,
        fakeRate: Math.min(0.5, 0.1 * cfg.fakeMul * (1 + phaseTier())),
        speedMul: 1,
        spawnMul: 1,
        defense: 0.3,
        coverLeft: 0.4,
        coverCenter: 0.4,
        coverRight: 0.4,
        aimSpread: cfg.aimSpread,
      };
    }
    // Soften fakes briefly after a disrupting counter.
    if (state.fakeSoftUntil > simulationTime && pickStyle) {
      pickStyle = { ...pickStyle, fakeRate: pickStyle.fakeRate * 0.35 };
    }
    const forceBurst = state.habitBurstLeft > 0;
    if (forceBurst) state.habitBurstLeft -= 1;
    pick = chooseSmash(pickStyle, mix, state.rng, { habit, forceBurst });
    if (!forceBurst && shouldStartBurst(habit, pick.real, state.rng)) {
      state.habitBurstLeft = Math.max(0, (habit?.burstLen ?? 1) - 1);
    }
  }

  const tellDef = SMASH_DEFS[pick.tell];
  const sideSign = pick.sideSign ?? (state.rng() < 0.5 ? -1 : 1);
  let windupSec = tellDef.windupSec * (style ? 1 : 1 - phaseTier() * 0.06);
  if (habit?.windupBonusSec) {
    windupSec += habit.windupBonusSec;
  }
  if (habit?.tempoJitter) {
    windupSec *= 1 + (state.rng() * 2 - 1) * habit.tempoJitter;
  }
  if (habit?.altTempo) {
    windupSec *= state.habitTempoFlip ? 1.28 : 0.72;
    state.habitTempoFlip = !state.habitTempoFlip;
  }
  windupSec = Math.max(0.22, windupSec);

  clearTimeout(tellBannerClearTimer);
  state.oppAction = null;
  state.windup = {
    remaining: windupSec,
    total: windupSec,
    tell: pick.tell,
    real: pick.real,
    isFake: pick.isFake,
    sideSign,
    flight: pick.flight,
  };

  // Drive Threat Radar & Tactics strictly from `pick.tell` during windup — never spoil fakes before launch!
  if (pick.tell === 'cross') {
    state.threatLevel = 'CAUTION';
    state.threatTitle = '大角度邊線斜殺';
    state.threatDesc = '球路撕扯大邊角，準備橫移步法或魚躍撲救！';
    state.tacticTitle = '【反手推抽對角】';
    state.tacticDesc = '迎球平抽直推對手反手死角，瞬間化被動為主動得分。';
  } else if (pick.tell === 'drop') {
    state.threatLevel = 'CAUTION';
    state.threatTitle = '網前切吊落點急墜';
    state.threatDesc = '球速大幅減速提早下墜，需注意拍面角度封網！';
    state.tacticTitle = '【網前輕放小球】';
    state.tacticDesc = '稍仰拍面卸除來球衝力，反放貼網死角迫使對手挑起高球。';
  } else if (pick.tell === 'body') {
    state.threatLevel = 'CAUTION';
    state.threatTitle = '貼身胸口平抽壓迫';
    state.threatDesc = '直追球員身體死角，縮減揮拍反應時間！';
    state.tacticTitle = '【近身側身彈擊】';
    state.tacticDesc = '側轉身軀為球拍爭取揮擊空間，以寸勁手腕爆發力抽擋回擊。';
  } else {
    state.threatLevel = 'NORMAL';
    state.threatTitle = '中路直線重殺轟炸';
    state.threatDesc = '球速極快且直奔中央甜區，集中精神鎖定縮圈時機。';
    state.tacticTitle = '【後場挑高防守】';
    state.tacticDesc = '若連擊累積或體能偏低，大仰角挑至後場深區爭取回防回血。';
  }
  updateCockpitTelemetry();
  AudioSys.playTell();
}

function spawnShuttleFromPlan(plan) {
  if (state.mode === 'drill' && state.spawnedBalls >= state.maxBalls) return;
  const s = shuttlePool.get();
  if (!s) return;

  state.spawnedBalls++;
  updatePhaseBanner();

  const cfg = diffCfg();
  const style = opponentStyle();
  const tier = phaseTier();
  const def = SMASH_DEFS[plan.real];
  const scan = lesson === DIAGNOSIS;
  const originZ = scan ? -94 : -70 - state.rng() * 6;
  const originY = scan ? 19 : 11 + state.rng() * 3;
  const originX = scan
    ? -plan.sideSign * 10
    : THREE.MathUtils.clamp(opponentGroup.position.x * 0.75 + (state.rng() - 0.5) * 14, -13, 13);

  s.position.set(originX, originY, originZ);

  const aimSpread = (style?.aimSpread ?? cfg.aimSpread) + tier * 3;
  const targetX = scan ? baseCamPos.x + plan.sideSign * [3, 10, 1, 6, 10, 4][state.spawnedBalls - 1] : resolveAimX(plan.real, {
    handedness: state.handedness,
    playerX: playerGroup.position.x,
    aimSpread,
    sideSign: plan.sideSign,
    rng: state.rng,
  });
  const targetY = scan ? (plan.real === 'drop' ? 6 : 0.5) : plan.real === 'drop' ? -3.2 + state.rng() * 1.2 : -2.5 + state.rng() * 2;
  const targetZ = IMPACT_Z + 1;

  const dir = new THREE.Vector3(targetX - originX, targetY - originY, targetZ - originZ).normalize();
  const progress = phaseProgress();
  const speedMul = cfg.speedMul * def.speedMul * (style?.speedMul ?? 1);
  const initialSpeed =
    CONFIG.baseSpeed * speedMul + (cfg.tierBoost[Math.min(2, tier)] || 0) + progress * 90;

  s.userData.velocity.copy(dir).multiplyScalar(initialSpeed);
  const prior = plan.flight;
  if (prior) {
    s.position.fromArray(prior.start);
    s.userData.velocity.fromArray(prior.velocity);
  }
  s.userData.shot = {
    number: state.spawnedBalls, hand: state.handedness, frames: [], time: 0,
    launch: {
      real: plan.real, tell: plan.tell, isFake: plan.isFake, sideSign: plan.sideSign,
      flight: prior ?? { start: s.position.toArray(), velocity: s.userData.velocity.toArray(), kmh: 0 },
    },
  };
  sampleShot(s.userData.shot, 0, s.position, playerGroup.position, playerGroup.rotation.z,
    wristPivot.rotation.x, strings.getWorldPosition(new THREE.Vector3()));
  s.userData.rotSpeed = state.rng() * 10;
  s.userData.returning = false;
  s.userData.scored = false;
  s.userData.offsetMs = null;
  if (state.swingTarget === s) state.swingTarget = null;
  s.userData.history = [];
  s.userData.smashType = plan.real;
  s.userData.tellType = plan.tell;
  s.userData.dropRate = def.dropRate;
  s.userData.isFake = plan.isFake;
  s.userData.flightTime = 0;
  s.userData.fakeRevealed = false;

  if (s.userData.trail) {
    s.userData.trail.visible = true;
    s.userData.trail.material.color.setHex(def.trailColor);
  }
  if (s.userData.shadow) s.userData.shadow.visible = true;
  s.rotation.set(-Math.PI / 2, 0, 0);

  const ramp = Math.min(1, (tier / 2) * 0.55 + progress * 0.45);
  const speedFeel = Math.min(1.15, Math.max(0.65, def.speedMul));
  const kmh = prior?.kmh ?? Math.round(
    Math.min(
      DISPLAY_SPEED_MAX + 40,
      DISPLAY_SPEED_MIN + (DISPLAY_SPEED_MAX - DISPLAY_SPEED_MIN) * ramp * speedFeel,
    ),
  );
  s.userData.shot.launch.flight.kmh = kmh;
  state.currentKmh = kmh;
  state.peakKmh = Math.max(state.peakKmh || 0, kmh);

  const flight = etaToImpact(s.position, s.userData.velocity);
  const landingX = s.position.x + s.userData.velocity.x * flight;
  const col = landingX < -4 ? 0 : landingX > 4 ? 2 : 1;
  const row = plan.real === 'drop' ? 0 : plan.real === 'cross' ? 2 : 1;
  state.targetHeatmapCell = s.userData.cell = row * 3 + col;
  state.heatmapDirty = true;

  if (kmh >= 450) {
    AudioSys.playSonicBoom();
    state.threatLevel = 'CRITICAL';
    state.threatTitle = '超音速極限重殺！';
    state.threatDesc = `時速高達 ${kmh} KM/H，需以毫秒級甜區精準卡位！`;
  }

  document.getElementById('speed-val').innerText = String(kmh);
  const speedDisplay = document.getElementById('speed-display');
  speedDisplay.style.transform = 'scale(1.3)';
  setTimeout(() => {
    speedDisplay.style.transform = 'scale(1)';
  }, 100);

  updateCockpitTelemetry();

  if (!plan.isFake) {
    setTellBanner(def.label, def.trailColor, false);
    scheduleTellBannerClear(450);
  } else {
    // Hold the deceptive tell banner briefly until mid-flight divergence (~0.08s after launch)
    scheduleTellBannerClear(450);
  }

  if (
    state.mode !== 'versus' &&
    !lesson && tier === 2 &&
    cfg.doubleChance > 0 &&
    state.rng() < cfg.doubleChance &&
    (state.mode !== 'drill' || state.spawnedBalls < state.maxBalls)
  ) {
    setTimeout(() => {
      if (state.isRunning && !state.windup) queueWindup();
    }, 180);
  }
}

function createFeatherExplosion(pos, count = 8, accentHex = null) {
  for (let i = 0; i < count; i++) {
    const p = particlePool.get();
    if (!p) continue;
    p.position.copy(pos);
    p.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    const isSpark = Math.random() > 0.4;
    p.userData.isSpark = isSpark;
    p.userData.maxLife = isSpark ? 0.35 : 0.6;
    p.userData.life = p.userData.maxLife;
    if (accentHex != null) {
      p.material.color.setHex(isSpark ? (Math.random() > 0.45 ? accentHex : 0xffea00) : accentHex);
    } else {
      p.material.color.setHex(isSpark ? (Math.random() > 0.5 ? 0xffea00 : 0x00e5ff) : 0xffffff);
    }
    const speed = isSpark ? 22 : 15;
    p.userData.velocity.set(
      (Math.random() - 0.5) * speed,
      (Math.random() - 0.5) * speed,
      (Math.random() - 0.5) * speed + (isSpark ? 12 : 10),
    );
    p.scale.setScalar(isSpark ? 0.6 : 1);
  }
}

function updateEffects(delta) {
  for (let i = shockwavePool.active.length - 1; i >= 0; i--) {
    const sw = shockwavePool.active[i];
    sw.userData.life -= delta;
    if (sw.userData.life <= 0) {
      shockwavePool.release(sw);
    } else {
      const progress = 1 - sw.userData.life / sw.userData.maxLife;
      const currentScale = 0.4 + progress * (sw.userData.maxRadius - 0.4);
      sw.scale.setScalar(currentScale);
      sw.material.opacity = (1 - progress) * 0.9;
    }
  }

  for (let i = particlePool.active.length - 1; i >= 0; i--) {
    const p = particlePool.active[i];
    p.userData.life -= delta;
    if (p.userData.life <= 0) {
      particlePool.release(p);
    } else {
      p.position.addScaledVector(p.userData.velocity, delta);
      p.userData.velocity.y -= (p.userData.isSpark ? 16 : 10) * delta;
      const progress = p.userData.life / (p.userData.maxLife || 0.6);
      p.scale.setScalar(Math.max(0.01, progress * (p.userData.isSpark ? 0.6 : 1)));
      p.rotation.z += (p.userData.isSpark ? 10 : 5) * delta;
    }
  }
}

/** Ask the parent shell to fire shared `@clubhouse/shared/juice` haptics. */
function notifyParentHaptic(preset) {
  try {
    parent.postMessage({ type: 'JUICE_HAPTIC', payload: preset }, '*');
  } catch {
    /* no parent */
  }
}

function registerMiss(s) {
  if (s.userData.scored) return;
  s.userData.scored = true;
  state.misses += 1;
  state.combo = 0;
  state.rallyPressure = 0;
  state.stamina = Math.max(0, state.stamina - 10);
  recordTiming(s, 'miss');
  const cue = missCue(s.userData.offsetMs, state.swingDuration);
  if (s.userData.cell >= 0 && s.userData.cell < 9) {
    state.heatmap[s.userData.cell] += 1;
    state.heatmapDirty = true;
  }
  updateComboHud();
  updateCockpitTelemetry();

  if (state.mode === 'scoreAttack') {
    state.lives -= 1;
    showToast(state.lives > 0 ? cue : '結束!', 'bad');
  } else if (state.mode === 'versus') {
    state.cpuPoints += 1;
    showToast(`對手得分 · ${cue}`, 'bad');
    state.waitingForNextSmash = true;
  } else {
    showToast(cue, 'bad');
  }

  AudioSys.playMiss();
  notifyParentHaptic('error');
  if (!PREFERS_REDUCED) state.shake = Math.max(state.shake, 0.4);
  updateScoreHud();

  if (state.mode === 'scoreAttack' && state.lives <= 0) {
    finishMatch();
  } else if (state.mode === 'versus') {
    if (state.cpuPoints >= state.pointsToWin) endVersusGame(false);
    else {
      setTimeout(() => {
        if (state.isRunning && !state.counter) {
          state.waitingForNextSmash = false;
          queueWindup();
        }
      }, 700);
    }
  }
}

function maybePlayComboCheer(combo) {
  if ((combo === 5 || combo === 10 || combo === 15) && !AudioSys.muted && AudioSys.ctx) {
    const intensity = combo >= 15 ? 1.0 : combo >= 10 ? 0.8 : 0.6;
    playCrowdCheer(AudioSys.ctx, gameOutput(AudioSys.ctx), intensity);
  }
}

function applyContactResult(s, grade) {
  s.userData.scored = true;
  s.userData.returning = true;
  const aimZone = aimZoneFromMouse(state.mouse.x);
  const style = opponentStyle();
  const offsetStr = s.userData.offsetMs === null ? '' : ` · ${timingLabel(s.userData.offsetMs)}`;
  createShockwave(s.position, grade);
  recordTiming(s, grade);

  if (s.userData.cell >= 0 && s.userData.cell < 9) {
    state.heatmap[s.userData.cell] += 1;
    state.heatmapDirty = true;
  }

  if (grade === 'perfect') {
    state.stamina = Math.min(100, state.stamina + 25);
    AudioSys.playParryStreak(state.combo + 1);
  } else if (grade === 'good') {
    state.stamina = Math.min(100, state.stamina + 12);
    if (state.combo >= 2) AudioSys.playParryStreak(state.combo + 1);
  } else {
    state.stamina = Math.min(100, state.stamina + 5);
  }
  // Defensive back-lift (S, angleBias = -1) restores +6 stamina
  if (state.angleBias === -1) {
    state.stamina = Math.min(100, state.stamina + 6);
  }
  updateCockpitTelemetry();

  const racket = activeRacket();
  const scoreMul = racket.scoreBonusMul || 1;

  if (grade === 'perfect') {
    state.perfects += 1;
    state.hits += 1;
    state.combo += 1;
    state.maxCombo = Math.max(state.maxCombo, state.combo);
    createFeatherExplosion(s.position, 16, racket.particleHex);
    // Hold shuttle near impact while player picks a return lane.
    s.userData.velocity.set(0, 2, -8);
    AudioSys.playHit('perfect', state.combo);
    maybePlayComboCheer(state.combo);
    notifyParentHaptic('success');
    if (!PREFERS_REDUCED) {
      state.shake = 0.65;
      state.flash = 1;
      state.hitStop = HIT_STOP_PERFECT;
    }
    if (s.userData.isFake === true) {
      if (!AudioSys.muted && AudioSys.ctx) {
        playFakeReadChime(AudioSys.ctx, gameOutput(AudioSys.ctx));
      }
      state.fakeSoftUntil = simulationTime + 4.5;
      state.rhythmDelay = Math.max(state.rhythmDelay, 0.55);
      showToast(`看破假動作！完美回殺${offsetStr}`, 'fake-read');
    } else {
      showToast(`完美! 回殺${offsetStr}`, 'perfect');
    }
    state.waitingForNextSmash = true;
    beginCounterPhase(s);
    updateScoreHud();
    return;
  } else if (grade === 'good') {
    state.goods += 1;
    state.hits += 1;
    state.combo += 1;
    state.maxCombo = Math.max(state.maxCombo, state.combo);
    createFeatherExplosion(s.position, 10);
    const dirX = aimZone === 'left' ? -14 : aimZone === 'right' ? 14 : (state.rng() - 0.5) * 8;
    const forwardMul = state.angleBias === 1 ? 1.3 : 1.0;
    s.userData.velocity.set(dirX, 10, (-Math.abs(s.userData.velocity.z) - 12) * forwardMul);
    AudioSys.playHit('good', state.combo);
    maybePlayComboCheer(state.combo);
    notifyParentHaptic('impact');
    if (!PREFERS_REDUCED) {
      state.shake = 0.4;
      state.flash = 0.6;
      state.hitStop = HIT_STOP_GOOD;
    }
    showToast(`擋下!${offsetStr}`, 'good');

    if (state.mode === 'scoreAttack' || state.mode === 'daily') {
      state.score += Math.round(scoreForContact('good', state.combo - 1, aimZone) * scoreMul);
      state.clearedBalls += 1;
    } else if (state.mode === 'versus') {
      if (versusReturnWinsPoint('good', aimZone, style, state.rng)) {
        state.playerPoints += 1;
        state.rallyPressure = 0;
        state.waitingForNextSmash = true;
        if (state.playerPoints >= state.pointsToWin) {
          updateScoreHud();
          endVersusGame(true);
          return;
        }
        setTimeout(() => {
          if (state.isRunning && !state.counter) {
            state.waitingForNextSmash = false;
            queueWindup();
          }
        }, 650);
      } else {
        state.rallyPressure += 1;
        state.waitingForNextSmash = true;
        setTimeout(() => {
          if (state.isRunning && !state.counter) {
            state.waitingForNextSmash = false;
            queueWindup();
          }
        }, 500);
      }
    }
  } else {
    // Soft block
    state.blocks += 1;
    state.combo = 0;
    createFeatherExplosion(s.position, 3);
    s.userData.velocity.set((state.rng() - 0.5) * 8, 5, 5);
    AudioSys.playHit('block', 0);
    showToast(`輕擋${offsetStr}`, 'good');
    if (state.mode === 'scoreAttack' || state.mode === 'daily') {
      state.score += Math.round(scoreForContact('block', 0, 'center') * scoreMul);
      state.clearedBalls += 1;
    } else if (state.mode === 'versus') {
      state.rallyPressure += 1;
      if (state.rallyPressure >= 2) {
        state.cpuPoints += 1;
        state.rallyPressure = 0;
        showToast('被壓死!', 'bad');
        if (state.cpuPoints >= state.pointsToWin) {
          updateScoreHud();
          endVersusGame(false);
          return;
        }
      }
      state.waitingForNextSmash = true;
      setTimeout(() => {
        if (state.isRunning && !state.counter) {
          state.waitingForNextSmash = false;
          queueWindup();
        }
      }, 480);
    }
  }

  updateScoreHud();
}

function setStatLabels(hitLabel, accLabel, bestLabel) {
  const boxes = document.querySelectorAll('#stats-grid .stat-box .stat-label');
  if (boxes[0]) boxes[0].textContent = hitLabel;
  if (boxes[2]) boxes[2].textContent = accLabel;
  const wide = document.querySelector('#stats-grid .stat-box.wide .stat-label');
  if (wide) wide.textContent = bestLabel;
}

function finishMatch() {
  state.isRunning = false;
  state.windup = null;
  state.oppAction = null;
  clearTimeout(tellBannerClearTimer);
  reticles.forEach((r) => {
    r.visible = false;
  });
  strings.material.color.setHex(CONFIG.colors.racketString);
  strings.material.opacity = 0.7;
  hideCounterUi();
  resetOpponentPose();

  const stats = loadStats(storage());
  let grade;
  let isRecord = false;
  let summaryTitle = '訓練結束';

  if (state.mode === 'scoreAttack') {
    grade = gradeFromScore(state.score);
    isRecord = applyScoreAttackResult(stats, {
      difficulty: state.difficulty,
      score: state.score,
      perfects: state.perfects,
      maxCombo: state.maxCombo,
    });
    stats.careerCounters += state.countersLanded;
    summaryTitle = grade.title;
    document.getElementById('final-hits').innerText = String(state.score);
    document.getElementById('final-misses').innerText = String(state.misses);
    document.getElementById('final-accuracy').innerText = `${state.perfects} 完美`;
    document.getElementById('final-combo').innerText = String(state.maxCombo);
    document.getElementById('final-best').innerText = String(
      stats.scoreAttackBest[state.difficulty] ?? state.score,
    );
    setStatLabels('得分', '完美次數', '此難度最佳得分');
  } else if (state.mode === 'daily') {
    const acc = drillAccuracy({
      perfects: state.perfects,
      goods: state.goods,
      blocks: state.blocks,
      misses: state.misses,
      maxBalls: state.maxBalls,
    });
    // Blend contact accuracy into a daily score so soft blocks still count.
    const dailyScore = state.score + acc * 20 + state.countersLanded * 150;
    state.score = dailyScore;
    grade = gradeFromScore(dailyScore);
    isRecord = applyDailyResult(stats, {
      dateKey: state.dailyDateKey,
      score: dailyScore,
      perfects: state.perfects,
      maxCombo: state.maxCombo,
      counters: state.countersLanded,
    });
    const streak = computeDailyStreak(stats.dailyBest, state.dailyDateKey);
    summaryTitle = grade.title;
    document.getElementById('final-hits').innerText = String(dailyScore);
    document.getElementById('final-misses').innerText = String(state.misses);
    document.getElementById('final-accuracy').innerText = `${acc}%`;
    document.getElementById('final-combo').innerText = String(state.maxCombo);
    document.getElementById('final-best').innerText =
      `${stats.dailyBest[state.dailyDateKey] ?? dailyScore} · 連${streak}天`;
    setStatLabels('每日得分', '命中率', '今日最佳・連續天數');
  } else if (state.mode === 'versus') {
    const won = state.seriesPlayer >= state.seriesNeed;
    if (won) {
      state.versusStreak += 1;
      if (!AudioSys.muted && AudioSys.ctx) {
        playCrowdCheer(AudioSys.ctx, gameOutput(AudioSys.ctx), 0.95);
      }
    } else {
      state.versusStreak = 0;
    }
    applyVersusResult(stats, {
      opponentId: state.opponentId,
      won,
      perfects: state.perfects,
      maxCombo: state.maxCombo,
      streak: state.versusStreak,
      counters: state.countersLanded,
    });
    grade = won
      ? { grade: 'S', title: '系列賽勝利', cls: 'grade-s' }
      : { grade: 'D', title: '系列賽惜敗', cls: 'grade-d' };
    summaryTitle = grade.title;
    isRecord = won;
    document.getElementById('final-hits').innerText = `${state.seriesPlayer} - ${state.seriesCpu}`;
    document.getElementById('final-misses').innerText = String(state.misses);
    document.getElementById('final-accuracy').innerText = `${state.perfects}`;
    document.getElementById('final-combo').innerText = String(state.maxCombo);
    const wins = stats.versusWins[state.opponentId] ?? 0;
    document.getElementById('final-best').innerText = `${wins} 勝 (BO${state.seriesBestOf})`;
    setStatLabels('局數', '完美次數', '對此對手系列勝場');
  } else {
    const acc = drillAccuracy({
      perfects: state.perfects,
      goods: state.goods,
      blocks: state.blocks,
      misses: state.misses,
      maxBalls: state.maxBalls,
    });
    grade = gradeFromAccuracy(acc);
    isRecord = !lesson && applyDrillResult(stats, {
      difficulty: state.difficulty,
      balls: state.maxBalls,
      accuracy: acc,
      perfects: state.perfects,
      maxCombo: state.maxCombo,
    });
    if (!lesson) stats.careerCounters += state.countersLanded;
    summaryTitle = grade.title;
    document.getElementById('final-hits').innerText = `${state.hits + state.blocks} / ${state.maxBalls}`;
    document.getElementById('final-misses').innerText = String(state.misses);
    document.getElementById('final-accuracy').innerText = `${acc}%`;
    document.getElementById('final-combo').innerText = String(state.maxCombo);
    document.getElementById('final-best').innerText = `${stats.drillBestAcc[`${state.difficulty}:${state.maxBalls}`]}%`;
    setStatLabels(`擋下（含輕擋 ${state.blocks}）`, '成功率', '此設定最佳成功率');
  }

  if (lesson) {
    summaryTitle = lesson === DIAGNOSIS ? '六球診斷完成' : '弱點特訓完成';
    document.getElementById('final-best').textContent = state.perfects + ' / 6';
    setStatLabels('擋下', '成功率', '本輪完美接球');
  } else {
    saveStats(stats, storage());
  }
  document.getElementById('film-open').hidden = !film.length;
  if (film.length) document.getElementById('film-tip').textContent = shotAdvice(weakestShot(film));

  const fpBanner = document.getElementById('focus-progress-banner');
  if (fpBanner) {
    if (lesson && lesson !== DIAGNOSIS && focusBaselineShot && film.length) {
      const report = summarizeFocusProgress(focusBaselineShot, film);
      const fpTitle = document.getElementById('focus-progress-title');
      const fpDetail = document.getElementById('focus-progress-detail');
      if (fpTitle) fpTitle.textContent = report.headline;
      if (fpDetail) fpDetail.textContent = report.detail;
      fpBanner.hidden = false;
    } else {
      fpBanner.hidden = true;
    }
  }

  const gradeEl = document.getElementById('grade-banner');
  gradeEl.textContent = grade.grade;
  gradeEl.className = grade.cls;
  document.getElementById('result-title').textContent = summaryTitle;
  const recordEl = document.getElementById('new-record');
  if (recordEl) {
    recordEl.style.display = isRecord ? 'block' : 'none';
    recordEl.textContent =
      state.mode === 'versus' ? '挑戰成功！' : state.mode === 'daily' ? '今日最佳！' : '新紀錄！';
  }

  document.getElementById('game-over').style.display = 'block';
  document.getElementById('game-over').scrollTop = 0;
  document.body.style.cursor = 'auto';

  const peakSpeedEl = document.getElementById('final-peak-speed');
  if (peakSpeedEl) peakSpeedEl.textContent = `${state.peakKmh || 400} KM/H`;

  const avgLatencyEl = document.getElementById('final-avg-latency');
  if (avgLatencyEl) {
    avgLatencyEl.textContent = state.timingCount
      ? `${Math.round(state.timingTotal / state.timingCount)}ms`
      : '—';
  }

  const accPayload =
    state.mode === 'drill' || state.mode === 'daily'
      ? drillAccuracy({
          perfects: state.perfects,
          goods: state.goods,
          blocks: state.blocks,
          misses: state.misses,
          maxBalls: state.maxBalls,
        })
      : 0;

  try {
    parent.postMessage(
      {
        type: 'DRILL_OVER',
        payload: {
          mode: state.mode,
          hits: state.mode === 'drill' ? state.hits + state.blocks : state.hits,
          misses: state.misses,
          perfects: state.perfects,
          score: state.score,
          accuracy: accPayload,
          grade: grade.grade,
          opponentId: state.opponentId,
          playerPoints: state.playerPoints,
          cpuPoints: state.cpuPoints,
          seriesPlayer: state.seriesPlayer,
          seriesCpu: state.seriesCpu,
          dateKey: state.dailyDateKey,
          counters: state.countersLanded,
          streak:
            state.mode === 'daily'
              ? computeDailyStreak(stats.dailyBest, state.dailyDateKey)
              : 0,
        },
      },
      '*',
    );
  } catch {
    /* opened directly */
  }
}

function replayDrill() {
  startMatch({
    mode: state.mode,
    balls: state.mode === 'daily' ? DAILY_BALL_COUNT : state.maxBalls,
    difficulty: state.difficulty,
    opponentId: state.opponentId,
    dateKey: state.dailyDateKey || undefined,
  }, lesson, focusBaselineShot);
}

document.getElementById('restart-btn').addEventListener('click', replayDrill);
document.getElementById('menu-btn')?.addEventListener('click', () => {
  document.getElementById('game-over').style.display = 'none';
  hideCounterUi();
  try {
    parent.postMessage({ type: 'SHOW_MENU' }, '*');
  } catch {
    /* no parent */
  }
});

document.querySelectorAll('[data-counter-zone]').forEach((btn) => {
  const zone = /** @type {'left'|'center'|'right'} */ (btn.getAttribute('data-counter-zone'));
  btn.addEventListener('pointerenter', () => {
    if (zone === 'left' || zone === 'center' || zone === 'right') hoveredCounterZone = zone;
  });
  btn.addEventListener('pointerleave', () => {
    if (hoveredCounterZone === zone) hoveredCounterZone = null;
  });
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (zone === 'left' || zone === 'center' || zone === 'right') completeCounter(zone);
  });
});

// --- MAIN LOOP ---
const clock = new THREE.Clock();
let simulationTime = 0;
let lastReadout = -1;
const advance = fixedStep(delta => {
  simulationTime += delta;
  simulate(delta, simulationTime);
});

function animate() {
  requestAnimationFrame(animate);
  const elapsed = clock.getDelta();
  if (state.isPaused || document.hidden) { budget.reset(); return; }
  if (studio.active()) { budget.reset(); studio.render(); return; }
  if (budget.sample(elapsed)) {
    const ratio = pixelRatio(budget.level, touch);
    renderer.setPixelRatio(ratio);
    if (composer && budget.level === 0) composer.setPixelRatio(ratio);
  }
  advance(elapsed);
  renderCourt();
  if (simulationTime - lastReadout >= .08) {
    lastReadout = simulationTime;
    updateCockpitTelemetry();
  }
}

function simulate(delta, now) {

  // Hit-stop: freeze sim (camera and shuttle freeze), keep particles and debris flying in 3D (Sakurai fx-005).
  if (state.hitStop > 0) {
    state.hitStop -= delta;
    if (state.shake > 0 && !PREFERS_REDUCED) {
      camera.position.set(
        baseCamPos.x + (Math.random() - 0.5) * state.shake,
        baseCamPos.y + (Math.random() - 0.5) * state.shake,
        baseCamPos.z + (Math.random() - 0.5) * state.shake,
      );
      state.shake *= 0.85;
    }
    updateEffects(delta);
    return;
  }

  if (state.isRunning) {
    if (state.rhythmDelay > 0) {
      state.rhythmDelay -= delta;
      if (state.rhythmDelay <= 0) {
        state.rhythmDelay = 0;
        if (!state.windup && !state.counter && !state.waitingForNextSmash) {
          if (state.mode === 'versus' || state.mode === 'daily') queueWindup();
        }
      }
    }

    if (state.counter) {
      state.counter.remaining -= delta;
      const bar = document.getElementById('counter-timer');
      if (bar) {
        const pct = Math.max(0, state.counter.remaining / COUNTER_WINDOW_SEC);
        bar.style.transform = `scaleX(${pct})`;
      }
      const aimedZone = hoveredCounterZone || aimZoneFromMouse(state.mouse.x);
      for (const zone of ['left', 'center', 'right']) {
        const mesh = counterZoneMeshes[zone];
        if (!mesh || !mesh.visible) continue;
        const { fillMat, borderMat, beaconMat, beacon, baseColor, isOpen } = mesh.userData;
        const isActive = zone === aimedZone;
        const pulse = Math.sin(now * (isActive ? 14 : 7));
        if (isActive) {
          const highlightHex = isOpen ? 0xffe566 : 0x38bdf8;
          fillMat.color.setHex(highlightHex);
          borderMat.color.setHex(highlightHex);
          beaconMat.color.setHex(highlightHex);
          fillMat.opacity = 0.4 + 0.1 * pulse;
          borderMat.opacity = 0.98;
          beaconMat.opacity = 0.95;
          beacon.scale.setScalar(1.16 + 0.1 * pulse);
        } else {
          fillMat.color.setHex(baseColor);
          borderMat.color.setHex(baseColor);
          beaconMat.color.setHex(baseColor);
          fillMat.opacity = isOpen ? 0.24 + 0.06 * pulse : 0.11;
          borderMat.opacity = isOpen ? 0.78 : 0.34;
          beaconMat.opacity = isOpen ? 0.62 : 0.28;
          beacon.scale.setScalar(1.0);
        }
      }
      if (state.counter.remaining <= 0) {
        completeCounter(aimZoneFromMouse(state.mouse.x));
      }
    }

    if (state.toastTimer > 0) {
      state.toastTimer -= delta;
      if (state.toastTimer <= 0) {
        document.getElementById('hit-toast')?.classList.remove('show');
      }
    }

    if (state.shake > 0 && !PREFERS_REDUCED) {
      camera.position.set(
        baseCamPos.x + (Math.random() - 0.5) * state.shake,
        baseCamPos.y + (Math.random() - 0.5) * state.shake,
        baseCamPos.z + (Math.random() - 0.5) * state.shake,
      );
      state.shake *= 0.85;
      if (state.shake < 0.05) {
        state.shake = 0;
        camera.position.copy(baseCamPos);
      }
    }

    if (state.flash > 0) {
      state.flash *= 0.8;
      if (state.flash < 0.05) state.flash = 0;
    }

    updateWindupVisual(delta);

    if (
      (state.mode === 'drill' || state.mode === 'daily') &&
      state.spawnedBalls >= state.maxBalls &&
      shuttlePool.active.length === 0 &&
      !state.windup &&
      !state.counter
    ) {
      finishMatch();
    }

    // Lateral footwork from keyboard
    if (state.keysPressed['KeyA'] || state.keysPressed['ArrowLeft']) {
      state.mouse.x = Math.max(-1, state.mouse.x - delta * 2.8);
    }
    if (state.keysPressed['KeyD'] || state.keysPressed['ArrowRight']) {
      state.mouse.x = Math.min(1, state.mouse.x + delta * 2.8);
    }

    // Stamina recovery & low stamina audio pulse
    if (!state.isDiving && state.stamina < 100) {
      state.stamina = Math.min(100, state.stamina + delta * 18);
    }
    if (state.stamina < DIVE_COST) {
      state.staminaWarnCooldown -= delta;
      if (state.staminaWarnCooldown <= 0) {
        state.staminaWarnCooldown = 2.5;
        AudioSys.playStaminaWarning();
      }
    }

    // Angle tilt interpolation
    state.currentAngleTilt += (state.targetAngleTilt - state.currentAngleTilt) * 0.2;

    const centerX = state.handedness === 'right' ? 4 : -4;
    let targetX = centerX + state.mouse.x * rangeX;
    let targetY = -2 + state.mouse.y * rangeY + state.currentAngleTilt * 3;

    // Power Dive interpolation
    if (state.isDiving) {
      state.diveTime += delta;
      const diveProgress = state.diveTime / 0.35;
      if (diveProgress < 1) {
        const diveCurve = Math.sin(diveProgress * Math.PI);
        targetX += state.diveDir * diveCurve * 8;
        targetY -= diveCurve * 1.5;
        playerGroup.rotation.z = -state.diveDir * diveCurve * 0.45;
      } else {
        state.isDiving = false;
        state.diveTime = 0;
      }
    } else {
      playerGroup.rotation.z = (playerGroup.position.x - targetX) * 0.05;
    }

    playerGroup.position.x += (targetX - playerGroup.position.x) * 0.25;
    playerGroup.position.y += (targetY - playerGroup.position.y) * 0.25;

    if (state.swinging) {
      state.swingTime += delta;
      const progress = state.swingTime / state.swingDuration;
      if (progress < 1) {
        const snap = Math.sin(progress * Math.PI);
        wristPivot.rotation.x = -snap * 0.8 + state.currentAngleTilt;
        playerGroup.position.z = 4 - snap * 2.5;
      } else {
        state.swinging = false;
        wristPivot.rotation.x = state.currentAngleTilt;
        playerGroup.position.z = 4;
      }
    } else {
      wristPivot.rotation.x = Math.sin(now * 4) * 0.05 + state.currentAngleTilt;
    }

    // Spawn pacing (drill / score-attack / daily). Versus uses point callbacks.
    if (state.mode !== 'versus' && !state.windup && !state.counter && state.rhythmDelay <= 0) {
      const cfg = diffCfg();
      const style = opponentStyle();
      const habit = opponentHabit();
      const tier = phaseTier();
      let baseDelay = (0.95 - tier * 0.18) * cfg.spawnMul * (style?.spawnMul ?? 1);
      if (habit?.spawnJitter) {
        baseDelay *= 1 + (state.rng() * 2 - 1) * habit.spawnJitter * 0.5;
      }
      if (state.mode === 'daily') baseDelay *= 1.05;
      const spawnDelay = Math.max(0.35, baseDelay);
      const canSpawn =
        state.mode === 'scoreAttack' || state.spawnedBalls < state.maxBalls;
      if (canSpawn && (!lesson || !shuttlePool.active.length) && now - state.lastSpawnTime > spawnDelay && shuttlePool.active.length < 2) {
        queueWindup();
        state.lastSpawnTime = now;
      }
    }

    const sweetSpot = new THREE.Vector3();
    strings.getWorldPosition(sweetSpot);

    reticles.forEach((r) => {
      r.visible = false;
    });
    let reticleIdx = 0;
    let isSweetSpotLocked = false;

    for (let i = shuttlePool.active.length - 1; i >= 0; i--) {
      const s = shuttlePool.active[i];

      if (!s.userData.returning) {
        s.userData.flightTime = (s.userData.flightTime || 0) + delta;
        if (s.userData.isFake && !s.userData.fakeRevealed && s.userData.flightTime >= 0.08) {
          s.userData.fakeRevealed = true;
          const realDef = SMASH_DEFS[s.userData.smashType];
          const tellDef = SMASH_DEFS[s.userData.tellType];
          state.threatLevel = 'CRITICAL';
          state.threatTitle = '⚠ 變招！假動作！';
          state.threatDesc = `假引拍「${tellDef?.label || ''}」變招為「${realDef?.label || ''}」，看破後完美回殺享加分！`;
          state.tacticTitle = '【沉著抓延遲】';
          state.tacticDesc = '壓低重心，待縮圈與全像靶心精準重合之際再行揮拍。';
          updateCockpitTelemetry();
          setTellBanner(`⚠ 變招！${realDef?.label || ''}`, 0xffe566, true);
          scheduleTellBannerClear(450);
          createShockwave(s.position, 'good', s.position.z, 0xffe566);
        }
      }

      if (!s.userData.returning && s.position.z < IMPACT_Z && s.position.z > -120) {
        const eta = etaToImpact(s.position, s.userData.velocity);
        if (eta != null && eta > 0 && eta < 1.6 && reticleIdx < reticles.length) {
          const r = reticles[reticleIdx++];
          r.visible = true;

          const dropOffset = (s.userData.dropRate || 0) * 60 * eta * eta;
          const targetX = s.position.x + s.userData.velocity.x * eta;
          const targetY = s.position.y + s.userData.velocity.y * eta - dropOffset;
          r.position.set(targetX, targetY, IMPACT_Z - 0.05);

          const peak = state.swingDuration * 0.45;
          const etaDiff = eta - peak;
          const ringScale = Math.max(0.65, 1.0 + Math.max(0, etaDiff) * 3.6);
          r.userData.timingRing.scale.set(ringScale, ringScale, 1);

          const dist = sweetSpot.distanceTo(r.position);
          const isLocked = dist <= POS_PERFECT;
          const isClose = dist <= POS_GOOD;

          const smashDef = SMASH_DEFS[s.userData.smashType];
          const typeColor = smashDef?.trailColor ?? 0x00e5ff;

          if (isLocked) {
            r.userData.setReticleColor(0x39ff14, 0.95);
            isSweetSpotLocked = true;
          } else if (isClose) {
            r.userData.setReticleColor(0x00e5ff, 0.85);
          } else {
            r.userData.setReticleColor(typeColor, 0.65);
          }
        }
      }

      if (!s.userData.returning) {
        const speed = s.userData.velocity.length();
        if (speed > 0) {
          const drag = CONFIG.dragFactor * speed * speed * delta;
          const newSpeed = Math.max(0, speed - drag);
          s.userData.velocity.multiplyScalar(newSpeed / speed);
        }
        // Drop smash extra gravity while approaching
        if (s.userData.dropRate > 0 && s.position.z < IMPACT_Z) {
          s.userData.velocity.y -= s.userData.dropRate * 120 * delta;
        }
      }

      s.position.addScaledVector(s.userData.velocity, delta);

      if (s.userData.shadow) {
        s.userData.shadow.position.x = s.position.x;
        s.userData.shadow.position.z = s.position.z;
        const h = Math.max(0, s.position.y + 5);
        s.userData.shadow.scale.setScalar(Math.max(0.2, 1 - h * 0.05));
        s.userData.shadow.visible = s.position.z > -40;
      }

      if (s.userData.trail && s.visible) {
        const hist = s.userData.history;
        hist.unshift(s.position.clone());
        if (hist.length > 5) hist.pop();
        const positions = s.userData.trail.geometry.attributes.position.array;
        for (let k = 0; k < hist.length; k++) {
          positions[k * 3] = hist[k].x;
          positions[k * 3 + 1] = hist[k].y;
          positions[k * 3 + 2] = hist[k].z;
        }
        const last = hist[hist.length - 1];
        for (let k = hist.length; k < 5; k++) {
          positions[k * 3] = last.x;
          positions[k * 3 + 1] = last.y;
          positions[k * 3 + 2] = last.z;
        }
        s.userData.trail.geometry.attributes.position.needsUpdate = true;
      }

      if (s.userData.velocity.lengthSq() > 0.1) {
        const target = s.position.clone().add(s.userData.velocity);
        const m = new THREE.Matrix4();
        m.lookAt(target, s.position, new THREE.Vector3(0, 1, 0));
        s.quaternion.slerp(new THREE.Quaternion().setFromRotationMatrix(m), 0.15);
      }

      if (!s.userData.returning) {
        sampleShot(s.userData.shot, delta, s.position, playerGroup.position,
          playerGroup.rotation.z, wristPivot.rotation.x, sweetSpot);
      }
      if (!s.userData.returning && s.position.z > -10 && s.position.z < 10) {
        const posGrade = contactPosition(s.position, sweetSpot);
        if (posGrade !== 'out') {
          const tier = phaseTier();
          const bonusMs = opponentHabit()?.goodWindowBonusMs ?? 0;
          const windows = getTimingWindowsMs(tier, state.combo, bonusMs, state.angleBias);
          const swinging = state.swinging && state.swingTarget === s;
          const timing = swinging
            ? gradeTiming(state.swingTime, state.swingDuration, state.swingEtaAtStart, windows)
            : 'late';
          const grade = combineContact({
            swinging,
            timing,
            position: posGrade,
          });
          if (grade !== 'miss') {
            applyContactResult(s, grade);
          }
        }
      }

      if (s.userData.returning) {
        if (s.position.z < -150 || s.position.y > 50 || s.position.y < -10) {
          shuttlePool.release(s);
          if (s.userData.trail) s.userData.trail.visible = false;
          if (s.userData.shadow) s.userData.shadow.visible = false;
        }
        const gravity = s.userData.velocity.z > 0 && s.userData.velocity.z < 10 ? 40 : 20;
        s.userData.velocity.y -= gravity * delta;
        continue;
      }

      if (s.position.z > 20) {
        registerMiss(s);
        shuttlePool.release(s);
        if (s.userData.trail) s.userData.trail.visible = false;
        if (s.userData.shadow) s.userData.shadow.visible = false;
      }
    }

    if (isSweetSpotLocked) {
      strings.material.color.setHex(0x39ff14);
      strings.material.opacity = 0.95;
    } else {
      strings.material.color.setHex(CONFIG.colors.racketString);
      strings.material.opacity = 0.7;
    }

    updateEffects(delta);
  }

}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  frameCourt();
  if (!studio.active()) renderer.setSize(window.innerWidth, window.innerHeight);
  composer?.setSize(window.innerWidth, window.innerHeight);
});

state.racketId = loadSelectedRacket(storage(), loadStats(storage()));
applyRacketVisual(state.racketId);
updateRacketOrientation();
animate();

try {
  parent.postMessage({ type: 'GAME_READY' }, '*');
} catch {
  /* no parent */
}

// Expose opponents list length for sanity (unused in prod, helps debugging).
void OPPONENTS;
