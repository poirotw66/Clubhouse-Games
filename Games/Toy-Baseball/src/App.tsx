/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {beginSeries, family, nextRound, READS, ROUNDS, readSeries, saveSeries, tieBreak, timingCorrection, trackCall, type Series, type Read} from './postseason';
import {
  drawPitchMeterOverlay,
  drawPitchPreviewAndZone,
  drawToyBallpark,
} from './stadium';
import React, { useEffect, useRef, useState } from 'react';
import { BackToMenu } from '@clubhouse/shared/BackToMenu';
import { JuiceSettingsPanel } from '@clubhouse/shared/JuiceSettings';
import { OriginLoreModal } from '@clubhouse/shared/OriginLoreModal';
import { fxMultiplier, haptic, particles, shake } from '@clubhouse/shared/juice';
import { ResultOverlay } from '@clubhouse/shared/ResultOverlay';
import { ScoreFlash, type ScoreFlashTone } from '@clubhouse/shared/ScoreFlash';
import { TOY_BASEBALL_LORE } from '@clubhouse/shared/lore/sportsArcade';
import {
  playCapture,
  playError,
  playGoal,
  playLose,
  playMove,
  playPaddleHit,
  playScore,
  playTone,
  playWin,
} from '@clubhouse/shared/synthAudio';
import { TouchButton } from '@clubhouse/shared/TouchButton';
import { Trophy, Play, Target, ChevronLeft, ChevronRight, Flame } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  CONTACT_LABELS,
  DERBY_SWINGS,
  DIFFICULTY,
  DIFFICULTY_BLURBS,
  DIFFICULTY_LABELS,
  INNINGS_LABELS,
  INNINGS_OPTIONS,
  PLAY_MODE_LABELS,
  cpuSwingTargetY,
  gradeContact,
  pickDefenseAlignment,
  type ContactGrade,
  type Difficulty,
  type InningsLength,
  type PlayMode,
} from './difficulty';
import {
  loadBests,
  loadBestsMap,
  saveBests,
  updateDerbyBests,
  updateMatchBests,
  type BaseballBests,
  type BestsMap,
} from './stats';
import {
  fieldDirtImage,
  fieldGrassImage,
  drawBatterSprite,
  drawPitcherSprite,
  drawToyFielder,
  drawToyRunner,
  preloadAllFieldArt,
  teamPortraitUrl,
} from './fieldArt';
import { FirstRunGuide } from './components/FirstRunGuide';
import { BattingPractice } from './components/BattingPractice';
import {
  MOUND,
  PITCH_DEFS,
  swingCue,
  PITCH_TYPES,
  STEER_WINDOW_SEC,
  STRIKE_HALF_WIDTH,
  applyBallDrag,
  applyPitchFlight,
  chooseCpuPitch,
  cpuReadsPitch,
  evaluatePitchMeter,
  initialPitchVelocity,
  isPlateStrike,
  moveBall,
  staminaModifier,
  type PitchLoc,
  type PitchType,
} from './pitching';
import {
  estimateFlightTime,
  FENCE_DIST,
  isFoulTerritory,
  resolveFairBall,
  type DefenseAlignment,
  type FielderId,
} from './fielding';
import {
  canBatContact,
  computeHitLaunch,
  contactRadiusForMode,
  type SwingDir,
  type SwingMode,
} from './hitting';
import { createRng, freshSeed, type Rng } from './rng';
import {
  PLAYER_TEAM_ID,
  TEAMS,
  fenceDistanceForPark,
  getTeam,
  type TeamId,
} from './teams';
import {
  applyPlayerResult,
  clearSeason,
  computeStandings,
  createSeason,
  loadSeason,
  nextUnplayedPlayerGame,
  recordLabel,
  saveSeason,
  seasonTitle,
  type SeasonGame,
  type SeasonState,
} from './season';
import {
  SLOW_MO_PERFECT_SEC,
  createHitFeelBurst,
  createHomeRunFireworks,
  drawHitParticles,
  prefersReducedMotion,
  slowMoTimeScale,
  updateHitParticles,
  type HitParticle,
} from './hitFeel';
import {
  MAX_MOJO,
  applyMojoEvent,
  computeLiveFielders,
  computeLiveRunners,
  createMojoState,
  formatAnnouncerCall,
  type MojoEvent,
  type MojoState,
} from './arcadeDepth';
import {
  calculateHitTelemetry,
  calculatePitchTelemetry,
  getStrikeZoneCoords,
  type HitTelemetry,
  type PitchTelemetry,
  type StrikeZonePitch,
} from './telemetry';
import {
  computeBuntLaunch,
  sacrificeRunners,
  walkRunners,
  resolveHitAndRun,
  resolveStealAttempt,
} from './tactics';
import { TelemetryWing } from './components/TelemetryWing';
import { DossierWing } from './components/DossierWing';
import { TacticalHudBar } from './components/TacticalHudBar';

function resultFlashTone(text: string): ScoreFlashTone {
  if (
    text.includes('全壘打')
    || text.includes('安打')
    || text.includes('保送')
    || text.includes('完美')
    || text.includes('盜壘成功')
  ) {
    return 'good';
  }
  if (
    text.includes('OUT')
    || text.includes('三振')
    || text.includes('阻殺')
    || text.includes('軟弱')
    || text.includes('太早')
    || text.includes('太晚')
    || text.includes('落空')
  ) {
    return 'bad';
  }
  return 'neutral';
}

function BaseDiamond({ bases }: { bases: [boolean, boolean, boolean] }): React.ReactElement {
  const baseClass = (active: boolean) =>
    `w-2.5 h-2.5 rotate-45 border transition-colors ${
      active
        ? 'bg-amber-400 border-amber-300 shadow-[0_0_6px_rgba(251,191,36,0.7)]'
        : 'bg-zinc-800/80 border-zinc-600'
    }`;

  return (
    <div className="relative w-10 h-10 shrink-0" aria-label="壘包">
      <div className={`absolute left-1/2 top-0 -translate-x-1/2 ${baseClass(bases[1])}`} />
      <div className={`absolute left-0 bottom-1 ${baseClass(bases[2])}`} />
      <div className={`absolute right-0 bottom-1 ${baseClass(bases[0])}`} />
    </div>
  );
}

function CountRow({
  count,
  max,
  activeClass,
  label,
}: {
  count: number;
  max: number;
  activeClass: string;
  label: string;
}): React.ReactElement {
  return (
    <div className="flex items-center gap-1" role="group" aria-label={label + ' ' + count}>
      {[...Array(max)].map((_, i) => (
        <div
          key={i}
          className={`w-2 h-2 rounded-full transition-colors ${i < count ? activeClass : 'bg-zinc-800'}`}
        />
      ))}
      <span className="text-[10px] text-zinc-500 ml-0.5 font-bold">{label}</span>
    </div>
  );
}

function LineScoreTable({
  away,
  home,
  currentInning,
  halfInning,
}: {
  away: number[];
  home: number[];
  currentInning: number;
  halfInning: number;
}): React.ReactElement {
  const cols = Math.max(away.length, home.length, 1);
  return (
    <div className="overflow-x-auto max-w-[220px] sm:max-w-none">
      <table className="text-[10px] font-mono border-collapse">
        <thead>
          <tr className="text-zinc-500">
            <th className="px-1 text-left font-bold"> </th>
            {Array.from({ length: cols }, (_, i) => (
              <th
                key={i}
                className={`px-1 font-bold ${
                  i + 1 === currentInning ? 'text-amber-300' : ''
                }`}
              >
                {i + 1}
              </th>
            ))}
            <th className="px-1 font-bold text-zinc-300">R</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="px-1 text-blue-300 font-bold">客</td>
            {Array.from({ length: cols }, (_, i) => (
              <td
                key={i}
                className={`px-1 text-center tabular-nums ${
                  i + 1 === currentInning && halfInning === 0
                    ? 'text-white'
                    : 'text-zinc-300'
                }`}
              >
                {away[i] ?? 0}
              </td>
            ))}
            <td className="px-1 text-center font-bold text-blue-300 tabular-nums">
              {away.reduce((a, b) => a + b, 0)}
            </td>
          </tr>
          <tr>
            <td className="px-1 text-red-300 font-bold">主</td>
            {Array.from({ length: cols }, (_, i) => (
              <td
                key={i}
                className={`px-1 text-center tabular-nums ${
                  i + 1 === currentInning && halfInning === 1
                    ? 'text-white'
                    : 'text-zinc-300'
                }`}
              >
                {home[i] ?? 0}
              </td>
            ))}
            <td className="px-1 text-center font-bold text-red-300 tabular-nums">
              {home.reduce((a, b) => a + b, 0)}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

// --- Constants & Types ---

const CANVAS_WIDTH = 800;
const CANVAS_HEIGHT = 600;
const GRAVITY = 600;

type GameMode = 'menu' | 'playing' | 'gameOver';
type BallState = 'idle' | 'pitching' | 'flying';
type MenuView = 'home' | 'season' | 'postseason';

interface GameState {
  series?: Series;
  mode: GameMode;
  playMode: PlayMode;
  difficulty: Difficulty;
  inningsLength: InningsLength;
  seed: number;
  inning: number;
  halfInning: number;
  score: { away: number; home: number };
  lineScore: { away: number[]; home: number[] };
  outs: number;
  strikes: number;
  balls: number;
  bases: [boolean, boolean, boolean];
  ballPos: { x: number; y: number; z: number } | null;
  ballVel: { x: number; y: number; z: number } | null;
  ballTrail: { x: number; y: number; z: number; alpha: number }[];
  ballState: BallState;
  hitEffect: number;
  isPitching: boolean;
  pitchType: PitchType | null;
  pitchLoc: PitchLoc | null;
  pitchAge: number;
  steerDir: -1 | 0 | 1;
  selectedPitchType: PitchType;
  swingTime: number | null;
  swingFeedback: ReturnType<typeof swingCue> | null;
  swingDir: SwingDir;
  handedness: 'left' | 'right';
  resultText: string;
  resultTimer: number;
  lastHitType: 'foul' | 'fair' | null;
  contactQuality: number;
  contactGrade: ContactGrade | null;
  contactFlash: number;
  cpuPitchTimer: number | null;
  cpuSwingLocked: boolean;
  cpuSwingTargetY: number | null;
  cpuWillSwing: boolean;
  derbySwingsLeft: number;
  derbyHrs: number;
  derbyBestDist: number;
  atBatOver: boolean;
  defenseAlignment: DefenseAlignment;
  lastLanding: { x: number; y: number } | null;
  lastFielderId: FielderId | null;
  peakZ: number;
  crowdPulse: number;
  /** Season opponent team (home); null in exhibition match/derby. */
  opponentTeamId: TeamId | null;
  seasonGameId: string | null;
  parkFenceDist: number;
  parkGapMul: number;
  screenShake: number;
  hitStop: number;
  hitParticles: HitParticle[];
  reducedMotion: boolean;
  pitchTelemetry: PitchTelemetry | null;
  hitTelemetry: HitTelemetry | null;
  strikeZonePitches: StrikeZonePitch[];
  currentStrikeZonePitch: StrikeZonePitch | null;
  isBunting: boolean;
  stealAttempt: boolean;
  swingMode: SwingMode;
  mojo: MojoState;
  pitchCount: number;
  pitchMeterActive: boolean;
  pitchMeterPos: number;
  pitchMeterDir: 1 | -1;
  lastPitchMeterLabel: string | null;
  slowMoTimer: number;
  cameraZoom: number;
  scoreboardFlash: string | null;
  scoreboardSub: string | null;
  scoreboardFlashTimer: number;
  announcerText: string;
  runnerAnimProgress: number;
  runnerAnimBases: number;
  runnerAnimStartBases: [boolean, boolean, boolean];
  fielderChaseProgress: number;
  windupTimer: number;
}

const DEFAULT_ANNOUNCER = '歡迎來到玩具夜間大球場！準備投出第一球！';

// --- Game Engine ---

class GameEngine {
  state: GameState;
  onStateChange: (state: GameState) => void;
  private rng: Rng;
  private pitchIndex = 0;
  private hitIndex = 0;
  private elapsedTime = 0;
  private activePitchBreakMul = 1;

  constructor(onStateChange: (state: GameState) => void) {
    this.onStateChange = onStateChange;
    this.state = this.getInitialState();
    this.rng = createRng(this.state.seed);
  }

  getInitialState(): GameState {
    const seed = freshSeed();
    const inningsLength: InningsLength = 3;
    return {
      mode: 'menu',
      playMode: 'match',
      difficulty: 'normal',
      inningsLength,
      seed,
      inning: 1,
      halfInning: 0,
      score: { away: 0, home: 0 },
      lineScore: {
        away: Array(inningsLength).fill(0),
        home: Array(inningsLength).fill(0),
      },
      outs: 0,
      strikes: 0,
      balls: 0,
      bases: [false, false, false],
      ballPos: null,
      ballVel: null,
      ballTrail: [],
      ballState: 'idle',
      hitEffect: 0,
      isPitching: false,
      pitchType: null,
      pitchLoc: null,
      pitchAge: 0,
      steerDir: 0,
      selectedPitchType: 'fastball',
      swingTime: null,
      swingFeedback: null,
      swingDir: 'center',
      handedness: 'right',
      resultText: '',
      resultTimer: 0,
      lastHitType: null,
      contactQuality: 0.5,
      contactGrade: null,
      contactFlash: 0,
      cpuPitchTimer: null,
      cpuSwingLocked: false,
      cpuSwingTargetY: null,
      cpuWillSwing: false,
      derbySwingsLeft: DERBY_SWINGS,
      derbyHrs: 0,
      derbyBestDist: 0,
      atBatOver: false,
      defenseAlignment: 'normal',
      lastLanding: null,
      lastFielderId: null,
      peakZ: 0,
      crowdPulse: 0,
      opponentTeamId: null,
      seasonGameId: null,
      parkFenceDist: FENCE_DIST,
      parkGapMul: 1,
      screenShake: 0,
      hitStop: 0,
      hitParticles: [],
      reducedMotion: prefersReducedMotion(),
      pitchTelemetry: null,
      hitTelemetry: null,
      strikeZonePitches: [],
      currentStrikeZonePitch: null,
      isBunting: false,
      stealAttempt: false,
      swingMode: 'normal',
      mojo: createMojoState(),
      pitchCount: 0,
      pitchMeterActive: false,
      pitchMeterPos: 0.5,
      pitchMeterDir: 1,
      lastPitchMeterLabel: null,
      slowMoTimer: 0,
      cameraZoom: 1,
      scoreboardFlash: null,
      scoreboardSub: null,
      scoreboardFlashTimer: 0,
      announcerText: DEFAULT_ANNOUNCER,
      runnerAnimProgress: 0,
      runnerAnimBases: 0,
      runnerAnimStartBases: [false, false, false],
      fielderChaseProgress: 0,
      windupTimer: 0,
    };
  }

  private resetArcadeDepthFields() {
    this.state.swingMode = 'normal';
    this.state.mojo = createMojoState();
    this.state.pitchCount = 0;
    this.state.pitchMeterActive = false;
    this.state.pitchMeterPos = 0.5;
    this.state.pitchMeterDir = 1;
    this.state.lastPitchMeterLabel = null;
    this.state.slowMoTimer = 0;
    this.state.cameraZoom = 1;
    this.state.scoreboardFlash = null;
    this.state.scoreboardSub = null;
    this.state.scoreboardFlashTimer = 0;
    this.state.announcerText = DEFAULT_ANNOUNCER;
    this.state.runnerAnimProgress = 0;
    this.state.runnerAnimBases = 0;
    this.state.runnerAnimStartBases = [false, false, false];
    this.state.fielderChaseProgress = 0;
    this.state.windupTimer = 0;
    this.activePitchBreakMul = 1;
  }

  get cfg() {
    return DIFFICULTY[this.state.difficulty];
  }

  private nextRoll(label: string): number {
    // Advance shared stream; label kept for readability in checks / debugging.
    void label;
    return this.rng();
  }

  private applyPlayerMojo(event: MojoEvent): boolean {
    const wasOnFire = this.state.mojo.onFire;
    this.state.mojo = applyMojoEvent(this.state.mojo, event);
    return !wasOnFire && this.state.mojo.onFire;
  }

  private triggerRunnerAnim(startBases: [boolean, boolean, boolean], advanceBases: number) {
    if (advanceBases <= 0) return;
    this.state.runnerAnimStartBases = [...startBases] as [boolean, boolean, boolean];
    this.state.runnerAnimBases = advanceBases;
    this.state.runnerAnimProgress = 0.01;
  }

  reset() {
    const handedness = this.state.handedness;
    const difficulty = this.state.difficulty;
    const playMode = this.state.playMode;
    const inningsLength = this.state.inningsLength;
    const selectedPitchType = this.state.selectedPitchType;
    this.state = this.getInitialState();
    this.state.handedness = handedness;
    this.state.difficulty = difficulty;
    this.state.playMode = playMode;
    this.state.inningsLength = inningsLength;
    this.state.selectedPitchType = selectedPitchType;
    this.state.lineScore = {
      away: Array(inningsLength).fill(0),
      home: Array(inningsLength).fill(0),
    };
    this.rng = createRng(this.state.seed);
    this.pitchIndex = 0;
    this.hitIndex = 0;
    this.activePitchBreakMul = 1;
    this.onStateChange(this.state);
  }

  start(playMode?: PlayMode, difficulty?: Difficulty, inningsLength?: InningsLength) {
    this.state.series = undefined;
    if (playMode) this.state.playMode = playMode;
    if (difficulty) this.state.difficulty = difficulty;
    if (inningsLength) this.state.inningsLength = inningsLength;
    this.state.seed = freshSeed();
    this.rng = createRng(this.state.seed);
    this.pitchIndex = 0;
    this.hitIndex = 0;
    this.state.mode = 'playing';
    this.state.inning = 1;
    this.state.halfInning = 0;
    this.state.score = { away: 0, home: 0 };
    this.state.lineScore = {
      away: Array(this.state.inningsLength).fill(0),
      home: Array(this.state.inningsLength).fill(0),
    };
    this.state.outs = 0;
    this.state.bases = [false, false, false];
    this.state.derbySwingsLeft = DERBY_SWINGS;
    this.state.derbyHrs = 0;
    this.state.derbyBestDist = 0;
    this.state.lastLanding = null;
    this.state.lastFielderId = null;
    this.state.crowdPulse = 0;
    this.state.opponentTeamId = null;
    this.state.seasonGameId = null;
    this.state.parkFenceDist = FENCE_DIST;
    this.state.parkGapMul = 1;
    this.state.screenShake = 0;
    this.state.hitStop = 0;
    this.state.hitParticles = [];
    this.state.reducedMotion = prefersReducedMotion();
    this.resetArcadeDepthFields();
    if (this.state.playMode === 'derby') {
      this.state.halfInning = 0;
      this.state.announcerText = '全壘打大賽開打！切換強力豪打把球送出夜空吧！';
    }
    this.refreshDefense();
    this.nextBatter();
    this.onStateChange(this.state);
  }

  startSeries(round: number) {
    this.start('match', this.state.difficulty);
    const team = getTeam(ROUNDS[round].team);
    const state = this.state;
    state.series = beginSeries(round);
    state.inning = state.inningsLength;
    state.opponentTeamId = team.id;
    state.parkFenceDist = fenceDistanceForPark(team.park, FENCE_DIST);
    state.parkGapMul = team.park.gapMul;
    state.bases = [false,true,false];
    state.outs = 1;
    state.swingDir = 'center';
    state.announcerText = `季後賽 ${ROUNDS[round].name}！猛虎隊迎戰 ${team.name}（${team.parkName}）！`;
    this.onStateChange(state);
  }

  callPitch(read: Read) {
    const s = this.state;
    if (!s.series || s.mode !== 'playing' || s.ballState !== 'idle' || s.resultTimer > 0 ||
        s.series.read !== null || !this.isPlayerBatting) return;
    s.series.read = read;
    this.onStateChange(s);
  }

  /** Season match: player always bats first (away) at the opponent's park. */
  startSeasonGame(opts: {
    game: SeasonGame;
    difficulty: Difficulty;
    inningsLength: InningsLength;
    handedness: 'left' | 'right';
  }) {
    const home = getTeam(opts.game.homeId);
    this.state.playMode = 'season';
    this.state.difficulty = opts.difficulty;
    this.state.inningsLength = opts.inningsLength;
    this.state.handedness = opts.handedness;
    this.state.opponentTeamId = opts.game.homeId === PLAYER_TEAM_ID
      ? opts.game.awayId
      : opts.game.homeId;
    this.state.seasonGameId = opts.game.id;
    this.state.parkFenceDist = fenceDistanceForPark(home.park, FENCE_DIST);
    this.state.parkGapMul = home.park.gapMul;
    this.state.seed = freshSeed();
    this.rng = createRng(this.state.seed);
    this.pitchIndex = 0;
    this.hitIndex = 0;
    this.state.mode = 'playing';
    this.state.inning = 1;
    this.state.halfInning = 0;
    this.state.score = { away: 0, home: 0 };
    this.state.lineScore = {
      away: Array(this.state.inningsLength).fill(0),
      home: Array(this.state.inningsLength).fill(0),
    };
    this.state.outs = 0;
    this.state.bases = [false, false, false];
    this.state.lastLanding = null;
    this.state.lastFielderId = null;
    this.state.crowdPulse = 0;
    this.state.screenShake = 0;
    this.state.hitStop = 0;
    this.state.hitParticles = [];
    this.state.reducedMotion = prefersReducedMotion();
    this.resetArcadeDepthFields();
    const oppTeam = getTeam(this.state.opponentTeamId);
    this.state.announcerText = `球季戰開打！玩具猛虎作客 ${oppTeam.parkName} 對決 ${oppTeam.name}！`;
    this.refreshDefense();
    this.nextBatter();
    this.onStateChange(this.state);
  }

  private cpuPitcherProfile() {
    if (!this.state.opponentTeamId) return null;
    return getTeam(this.state.opponentTeamId).pitcher;
  }

  /** Test helper: pin seed before start for deterministic checks. */
  startWithSeed(
    seed: number,
    playMode: PlayMode = 'match',
    difficulty: Difficulty = 'normal',
    inningsLength: InningsLength = 3,
  ) {
    this.state.playMode = playMode;
    this.state.difficulty = difficulty;
    this.state.inningsLength = inningsLength;
    this.state.seed = seed >>> 0;
    this.rng = createRng(this.state.seed);
    this.pitchIndex = 0;
    this.hitIndex = 0;
    this.state.mode = 'playing';
    this.state.inning = 1;
    this.state.halfInning = 0;
    this.state.score = { away: 0, home: 0 };
    this.state.lineScore = {
      away: Array(inningsLength).fill(0),
      home: Array(inningsLength).fill(0),
    };
    this.state.outs = 0;
    this.state.bases = [false, false, false];
    this.resetArcadeDepthFields();
    this.refreshDefense();
    this.nextBatter();
    this.onStateChange(this.state);
  }

  refreshDefense() {
    this.state.defenseAlignment = pickDefenseAlignment(this.cfg, () => this.nextRoll('defense'));
  }

  nextBatter() {
    this.state.resultText = '';
    this.state.resultTimer = 0;
    this.state.lastHitType = null;
    this.state.contactGrade = null;
    this.state.contactFlash = 0;
    this.state.hitEffect = 0;
    this.state.hitTelemetry = null;
    this.state.pitchTelemetry = null;
    this.state.strikes = 0;
    this.state.balls = 0;
    this.state.atBatOver = false;
    this.state.isBunting = false;
    this.state.stealAttempt = false;
    this.state.strikeZonePitches = [];
    this.state.currentStrikeZonePitch = null;
    this.state.fielderChaseProgress = 0;
    this.refreshDefense();
    this.readyNextPitch();
  }

  readyNextPitch() {
    if (this.state.series) this.state.series.read = null;
    this.state.ballPos = null;
    this.state.ballVel = null;
    this.state.ballState = 'idle';
    this.state.isPitching = false;
    this.state.pitchType = null;
    this.state.pitchLoc = null;
    this.state.pitchAge = 0;
    this.state.steerDir = 0;
    this.state.swingTime = null;
    this.state.swingFeedback = null;
    this.state.cpuPitchTimer = null;
    this.state.cpuSwingLocked = false;
    this.state.cpuSwingTargetY = null;
    this.state.cpuWillSwing = false;
    this.state.contactQuality = 0.5;
    this.state.peakZ = 0;
    this.state.isBunting = false;
    this.state.stealAttempt = false;
    this.state.fielderChaseProgress = 0;
    this.activePitchBreakMul = 1;
  }

  get isPlayerBatting() {
    if (this.state.playMode === 'derby') return true;
    return this.state.halfInning === 0;
  }

  setSelectedPitchType(type: PitchType) {
    this.state.selectedPitchType = type;
    this.onStateChange(this.state);
  }

  setSwingMode(mode: SwingMode) {
    if (this.state.swingMode === mode) return;
    this.state.swingMode = mode;
    this.onStateChange(this.state);
  }

  toggleSwingMode(mode: Exclude<SwingMode, 'normal'>) {
    this.state.swingMode = this.state.swingMode === mode ? 'normal' : mode;
    this.onStateChange(this.state);
  }

  setSteerDir(dir: -1 | 0 | 1) {
    this.state.steerDir = dir;
  }

  toggleBunt() {
    if (this.state.ballState !== 'idle' || !this.isPlayerBatting) return;
    this.state.isBunting = !this.state.isBunting;
    this.onStateChange(this.state);
  }

  triggerSteal() {
    if (this.state.mode !== 'playing' || !this.isPlayerBatting) return;
    if (!this.state.bases[0] && !this.state.bases[1]) return;
    this.state.stealAttempt = !this.state.stealAttempt;
    this.onStateChange(this.state);
  }

  handlePitch(type: PitchType, loc: PitchLoc) {
    if (this.state.ballState !== 'idle' || this.state.ballPos) return;
    if (this.state.resultTimer > 0) return;

    const series = this.state.series;
    if (series) {
      if (this.isPlayerBatting) {
        trackCall(series, type);
        if (series.read !== 'watch') {
          series.calls++;
          if (series.read === family(type)) series.correct++;
        }
      } else {
        series.repeated = !!series.last && family(series.last) === family(type);
        series.last = type;
      }
    }
    this.state.isPitching = true;
    this.state.ballState = 'pitching';
    this.state.pitchType = type;
    this.state.pitchLoc = loc;
    this.state.selectedPitchType = type;
    this.state.pitchAge = 0;
    this.state.steerDir = 0;
    this.state.swingFeedback = null;
    this.state.ballPos = { ...MOUND };
    const initVel = initialPitchVelocity(type, loc);
    this.state.windupTimer = 0.34;
    this.activePitchBreakMul = 1;

    if (!this.isPlayerBatting) {
      const meter = evaluatePitchMeter(this.state.pitchMeterPos);
      const stam = staminaModifier(this.state.pitchCount, this.state.mojo.onFire);
      this.state.pitchCount += 1;
      const totalSpeedMul = meter.speedMul * stam.speedMul;
      initVel.x = initVel.x * totalSpeedMul + meter.xDrift;
      initVel.y = initVel.y * totalSpeedMul;
      this.activePitchBreakMul = meter.breakMul * stam.breakMul;
      this.state.lastPitchMeterLabel = meter.label;
      this.state.pitchMeterActive = false;

      if (meter.grade === 'perfect') {
        this.state.announcerText = formatAnnouncerCall('pitch_perfect', {
          pitchLabel: PITCH_DEFS[type].label,
        });
      } else if (meter.grade === 'miss') {
        this.state.announcerText = formatAnnouncerCall('pitch_miss', {
          pitchLabel: PITCH_DEFS[type].label,
        });
      }
    } else {
      this.state.lastPitchMeterLabel = null;
    }

    this.state.ballVel = initVel;
    this.state.cpuPitchTimer = null;
    this.state.cpuSwingLocked = false;
    this.state.cpuSwingTargetY = null;
    this.state.cpuWillSwing = false;
    this.state.ballTrail = [];

    // Calculate pitch telemetry for cockpit displays
    this.state.pitchTelemetry = calculatePitchTelemetry(
      type,
      loc,
      this.nextRoll(`tel:${this.pitchIndex}`),
    );

    this.onStateChange(this.state);
  }

  handleSwing() {
    if (this.state.ballState !== 'pitching' || this.state.swingFeedback !== null) return;
    // Bat animation countdown (visual only). Contact quality uses plate-relative timing.
    const { ballPos, ballVel } = this.state;
    if (ballPos && ballVel) this.state.swingFeedback = swingCue(ballPos.y, ballVel.y);
    this.state.swingTime = 0.18;
    this.onStateChange(this.state);
  }

  update(dt: number) {
    if (this.state.mode !== 'playing') return;

    this.elapsedTime += dt;

    if (this.state.crowdPulse > 0) {
      this.state.crowdPulse = Math.max(0, this.state.crowdPulse - dt);
    }
    if (this.state.contactFlash > 0) {
      this.state.contactFlash = Math.max(0, this.state.contactFlash - dt);
    }
    if (this.state.screenShake > 0) {
      this.state.screenShake = Math.max(0, this.state.screenShake - dt * 5);
    }
    if (this.state.slowMoTimer > 0) {
      this.state.slowMoTimer = Math.max(0, this.state.slowMoTimer - dt);
    }
    if (this.state.cameraZoom > 1) {
      const nextZoom = 1 + (this.state.cameraZoom - 1) * Math.max(0, 1 - dt * 4.5);
      this.state.cameraZoom = nextZoom < 1.001 ? 1 : nextZoom;
    }
    if (this.state.scoreboardFlashTimer > 0) {
      this.state.scoreboardFlashTimer = Math.max(0, this.state.scoreboardFlashTimer - dt);
      if (this.state.scoreboardFlashTimer <= 0) {
        this.state.scoreboardFlash = null;
        this.state.scoreboardSub = null;
      }
    }
    if (this.state.windupTimer > 0) {
      this.state.windupTimer = Math.max(0, this.state.windupTimer - dt);
    }
    if (this.state.runnerAnimProgress > 0) {
      this.state.runnerAnimProgress += dt * 0.85;
      if (this.state.runnerAnimProgress >= 1) {
        this.state.runnerAnimProgress = 0;
        this.state.runnerAnimBases = 0;
      }
    }
    if (this.state.ballState === 'flying' || this.state.resultTimer > 0) {
      this.state.fielderChaseProgress = Math.min(1, this.state.fielderChaseProgress + dt * 1.45);
    } else {
      this.state.fielderChaseProgress = 0;
    }
    if (this.state.hitParticles.length > 0) {
      this.state.hitParticles = updateHitParticles(this.state.hitParticles, dt);
    }

    // Oscillate pitch meter smoothly while player is ready to pitch
    if (!this.isPlayerBatting && this.state.ballState === 'idle' && this.state.resultTimer <= 0) {
      this.state.pitchMeterActive = true;
      let nextPos = this.state.pitchMeterPos + this.state.pitchMeterDir * dt * 1.65;
      if (nextPos >= 1) {
        nextPos = 1 - (nextPos - 1);
        this.state.pitchMeterDir = -1;
      } else if (nextPos <= 0) {
        nextPos = -nextPos;
        this.state.pitchMeterDir = 1;
      }
      this.state.pitchMeterPos = Math.max(0, Math.min(1, nextPos));
    } else {
      this.state.pitchMeterActive = false;
    }

    // Brief freeze on contact — still tick juice timers above.
    if (this.state.hitStop > 0) {
      this.state.hitStop = Math.max(0, this.state.hitStop - dt);
      this.onStateChange(this.state);
      return;
    }

    if (this.state.resultTimer > 0) {
      this.state.resultTimer -= dt;
      if (this.state.resultTimer <= 0) {
        this.state.resultText = '';
        this.state.lastLanding = null;
        this.state.lastFielderId = null;
        if (this.state.atBatOver || this.state.playMode === 'derby') {
          this.nextBatter();
        } else {
          this.readyNextPitch();
        }
      }
      this.onStateChange(this.state);
      return;
    }

    const simDt = dt * slowMoTimeScale(this.state.slowMoTimer, this.state.reducedMotion);

    // CPU Pitching — sequenced arsenal.
    if (this.isPlayerBatting && this.state.ballState === 'idle' && this.state.resultTimer <= 0) {
      if (this.state.series && !this.state.series.read) return;
      if (this.state.cpuPitchTimer === null) {
        const { cpuPitchDelayMin, cpuPitchDelayMax } = this.cfg;
        this.state.cpuPitchTimer =
          cpuPitchDelayMin
          + this.nextRoll(`pitchDelay:${this.pitchIndex}`)
            * (cpuPitchDelayMax - cpuPitchDelayMin);
      } else {
        this.state.cpuPitchTimer -= dt;
        if (this.state.cpuPitchTimer <= 0) {
          this.state.cpuPitchTimer = null;
          const choice = chooseCpuPitch(
            { balls: this.state.balls, strikes: this.state.strikes },
            this.state.difficulty,
            () => this.nextRoll(`cpuPitch:${this.pitchIndex++}`),
            this.cpuPitcherProfile(),
          );
          const series = this.state.series;
          if (series?.counter && family(choice.type) === series.counter && this.nextRoll('mix') < .7) {
            choice.type = series.counter === 'heat' ? 'slider' : 'fastball';
          }
          this.handlePitch(choice.type, choice.loc);
        }
      }
    }

    // CPU Batting — read pitch type on hard, aim accordingly.
    if (!this.isPlayerBatting && this.state.ballState === 'pitching' && this.state.swingFeedback === null) {
      const ball = this.state.ballPos;
      if (ball) {
        if (!this.state.cpuSwingLocked && ball.y > 360) {
          this.state.cpuSwingLocked = true;
          const takeBall =
            this.state.pitchLoc !== 'center'
            && this.nextRoll(`take:${this.pitchIndex}`) < this.cfg.cpuTakeBall;
          this.state.cpuWillSwing =
            !takeBall && this.nextRoll(`swing:${this.pitchIndex}`) < this.cfg.cpuSwingRate;
          const read = this.state.pitchType
            ? cpuReadsPitch(
              this.state.difficulty,
              this.state.pitchType,
              () => this.nextRoll(`read:${this.pitchIndex}`),
            )
            : false;
          const aimSkill = this.state.series?.repeated ? .99 : read ? Math.min(1, this.cfg.cpuAimSkill + 0.12) : this.cfg.cpuAimSkill * 0.85;
          this.state.cpuSwingTargetY = cpuSwingTargetY(
            aimSkill,
            () => this.nextRoll(`aimY:${this.pitchIndex}`),
          );
          if (this.state.cpuWillSwing) {
            if (
              this.nextRoll(`aimDir:${this.pitchIndex}`) < this.cfg.cpuAimDir
              && this.state.pitchLoc
            ) {
              this.state.swingDir = this.state.pitchLoc;
            } else {
              this.state.swingDir = (['left', 'center', 'right'] as SwingDir[])[
                Math.floor(this.nextRoll(`swingDir:${this.pitchIndex}`) * 3)
              ];
            }
          }
        }
        if (
          this.state.cpuWillSwing
          && this.state.cpuSwingTargetY !== null
          && ball.y >= this.state.cpuSwingTargetY
        ) {
          this.handleSwing();
        }
      }
    }

    if (this.state.ballPos && this.state.ballVel) {
      this.state.ballTrail.push({ ...this.state.ballPos, alpha: 1.0 });
      if (this.state.ballTrail.length > 28) this.state.ballTrail.shift();
      this.state.ballTrail.forEach((t) => {
        t.alpha *= 0.9;
      });

      applyBallDrag(this.state.ballVel, simDt);

      if (this.state.ballState === 'pitching' && this.state.pitchType) {
        this.state.pitchAge += simDt;
        const steer = this.isPlayerBatting ? 0 : this.state.steerDir;
        const prevVx = this.state.ballVel.x;
        const prevVz = this.state.ballVel.z;
        applyPitchFlight(
          this.state.ballVel,
          this.state.pitchType,
          this.state.pitchAge,
          simDt,
          steer,
        );
        if (this.activePitchBreakMul !== 1) {
          this.state.ballVel.x = prevVx + (this.state.ballVel.x - prevVx) * this.activePitchBreakMul;
          this.state.ballVel.z = prevVz + (this.state.ballVel.z - prevVz) * this.activePitchBreakMul;
        }
      }

      moveBall(this.state.ballPos, this.state.ballVel, simDt);

      if (this.state.ballState === 'pitching') {
        if (this.state.swingTime !== null && this.state.swingTime > -0.14) {
          const activeSwingMode: SwingMode = this.isPlayerBatting ? this.state.swingMode : 'normal';
          const activeOnFire = this.isPlayerBatting && this.state.mojo.onFire;
          const contactRad = contactRadiusForMode(this.cfg.hitRadius, activeSwingMode, activeOnFire);
          if (canBatContact(this.state.ballPos, contactRad)) {
            this.processHitPhysics();
            return;
          }
        }
        if (this.state.ballPos.y > 520) {
          this.processMiss();
        }
      } else if (this.state.ballState === 'flying') {
        this.state.ballVel.z -= GRAVITY * simDt;
        this.state.peakZ = Math.max(this.state.peakZ, this.state.ballPos.z);
        if (this.state.ballPos.y < 50) {
          this.determineResult('HR');
        } else if (this.state.ballPos.z <= 0) {
          this.determineResult('LANDED');
        }
      }
    } else {
      this.state.ballTrail = [];
    }

    if (this.state.swingTime !== null) {
      this.state.swingTime -= simDt;
      if (this.state.swingTime < -0.2) this.state.swingTime = null;
    }

    if (this.state.hitEffect > 0) {
      this.state.hitEffect -= dt * 2;
      if (this.state.hitEffect < 0) this.state.hitEffect = 0;
    }

    this.onStateChange(this.state);
  }

  processHitPhysics() {
    // Keep the count until landing. A foul continues this plate appearance.
    this.state.ballState = 'flying';
    this.state.hitEffect = 1.0;
    this.state.fielderChaseProgress = 0;

    // Plate-relative timing: 0 at the plate, early < 0, late > 0.
    const ballY = this.state.ballPos?.y ?? 450;
    let timingError = (ballY - 450) / 90;
    const series = this.state.series;
    if (series && this.state.pitchType) {
      if (this.isPlayerBatting) {
        timingError = timingCorrection(series.read, this.state.pitchType, timingError);
      } else if (series.repeated) {
        timingError *= .4;
      }
    }

    if (this.state.isBunting) {
      const bunt = computeBuntLaunch({
        swingDir: this.state.swingDir,
        pitchLoc: this.state.pitchLoc,
        rng: () => this.nextRoll(`bunt:${this.hitIndex++}`),
      });

      this.state.ballVel = bunt.vel;
      this.state.contactQuality = bunt.contactQuality;
      this.state.contactGrade = 'ok';
      this.state.contactFlash = 1.0;
      this.state.peakZ = bunt.peakZ;
      this.state.crowdPulse = 0.6;
      this.state.hitTelemetry = calculateHitTelemetry(bunt.contactQuality, bunt.vel, true);

      const coords = getStrikeZoneCoords(this.state.pitchLoc ?? 'center', true, this.nextRoll('szCoords'));
      const newPitch: StrikeZonePitch = {
        id: this.state.strikeZonePitches.length + 1,
        pitchType: this.state.pitchType ?? 'fastball',
        loc: this.state.pitchLoc ?? 'center',
        isStrike: true,
        result: '觸擊擊球',
        xPercent: coords.xPercent,
        yPercent: coords.yPercent,
      };
      this.state.strikeZonePitches.push(newPitch);
      this.state.currentStrikeZonePitch = newPitch;
    } else {
      const activeSwingMode: SwingMode = this.isPlayerBatting ? this.state.swingMode : 'normal';
      const activeOnFire = this.isPlayerBatting && this.state.mojo.onFire;
      const launch = computeHitLaunch({
        swingTime: timingError,
        swingDir: this.state.swingDir,
        pitchLoc: this.state.pitchLoc,
        rng: () => this.nextRoll(`hit:${this.hitIndex++}`),
        swingMode: activeSwingMode,
        onFire: activeOnFire,
      });

      this.state.ballVel = launch.vel;
      this.state.contactQuality = launch.contactQuality;
      this.state.contactGrade = gradeContact(launch.contactQuality);
      this.state.contactFlash = 1.2;
      this.state.peakZ = launch.peakZ;
      this.state.crowdPulse = launch.contactQuality >= 0.85 ? 1.4 : launch.contactQuality >= 0.65 ? 0.8 : 0.35;
      this.state.hitTelemetry = calculateHitTelemetry(launch.contactQuality, launch.vel, false);

      const coords = getStrikeZoneCoords(this.state.pitchLoc ?? 'center', true, this.nextRoll('szCoords'));
      const newPitch: StrikeZonePitch = {
        id: this.state.strikeZonePitches.length + 1,
        pitchType: this.state.pitchType ?? 'fastball',
        loc: this.state.pitchLoc ?? 'center',
        isStrike: true,
        result: '擊球',
        xPercent: coords.xPercent,
        yPercent: coords.yPercent,
      };
      this.state.strikeZonePitches.push(newPitch);
      this.state.currentStrikeZonePitch = newPitch;
    }

    const feel = createHitFeelBurst(
      this.state.contactGrade ?? 'ok',
      this.state.ballPos?.x ?? 400,
      (this.state.ballPos?.y ?? 450) - (this.state.ballPos?.z ?? 0),
      () => this.nextRoll(`feel:${this.hitIndex}`),
      this.state.reducedMotion,
    );
    // Local particles stay as-is; clubhouse:juice fx only scales canvas shake.
    const fx = fxMultiplier();
    this.state.screenShake = feel.screenShake * fx;
    this.state.hitStop = feel.hitStop;
    this.state.hitParticles = feel.particles;

    // Shared haptics + Slow-Mo & Camera Zoom on perfect contact
    if (this.state.contactGrade === 'perfect') {
      haptic('win');
      this.state.slowMoTimer = SLOW_MO_PERFECT_SEC;
      this.state.cameraZoom = 1.07;
      if (this.isPlayerBatting) {
        const ignited = this.applyPlayerMojo('perfect');
        this.state.announcerText = formatAnnouncerCall(ignited ? 'on_fire' : 'perfect_hit', {
          teamName: getTeam(PLAYER_TEAM_ID).name,
          exitVeloKmh: this.state.hitTelemetry?.exitVeloKmh,
        });
      }
    } else {
      haptic('impact', 0.35 + (this.state.contactQuality ?? 0.5) * 0.85);
    }

    this.onStateChange(this.state);
  }

  determineResult(type: 'HR' | 'LANDED') {
    let result = 'OUT';
    let bases = 0;
    let hitType: 'foul' | 'fair' | null = null;
    const wasBunting = this.state.isBunting;

    const x = this.state.ballPos?.x || 400;
    const y = this.state.ballPos?.y || 450;
    const dist = Math.sqrt((x - 400) ** 2 + (y - 450) ** 2);
    const quality = this.state.contactQuality;
    const foul = isFoulTerritory(x, y);
    const fence = this.state.parkFenceDist || FENCE_DIST;

    if (this.state.isBunting) {
      this.state.isBunting = false;
      if (foul) {
        result = '界外球 (FOUL)';
        hitType = 'foul';
        this.state.strikes = Math.min(2, this.state.strikes + 1);
        this.state.lastLanding = { x, y };
        this.state.lastFielderId = null;
      } else if (quality >= 0.78) {
        result = '突襲短打安打！(BUNT SINGLE)';
        bases = 1;
        hitType = 'fair';
        this.state.lastLanding = { x, y };
        this.state.lastFielderId = '3B';
        haptic('win');
      } else {
        result = this.state.outs < 2 && this.state.bases.some(Boolean)
          ? '犧牲短打推進！(SAC BUNT)' : '短打出局 (OUT)';
        hitType = 'fair';
        this.state.lastLanding = { x, y };
        this.state.lastFielderId = '1B';
        this.state.outs++;
        const prevBases = [...this.state.bases] as [boolean, boolean, boolean];
        this.applyRunnerResult(sacrificeRunners(this.state.bases, this.state.outs));
        if (prevBases.some(Boolean)) this.triggerRunnerAnim(prevBases, 1);
        haptic('impact', 0.5);
      }
    } else {
      const clearedFence =
        !foul
        && (
          (type === 'HR' && quality >= 0.58 && this.state.peakZ > 95)
          || (dist >= fence && quality >= 0.58 && this.state.peakZ > 95)
        );

      if (clearedFence) {
        result = '全壘打！';
        bases = 4;
        hitType = 'fair';
        this.state.lastLanding = { x, y: Math.min(y, 40) };
        this.state.lastFielderId = null;
        haptic('win');
        if (this.state.playMode === 'derby') {
          this.state.derbyHrs += 1;
          this.state.derbyBestDist = Math.max(this.state.derbyBestDist, dist);
        }
      } else if (type === 'HR' || (!foul && dist >= fence * 0.92 && this.state.peakZ > 70)) {
        if (foul) {
          result = '界外球 (FOUL)';
          hitType = 'foul';
          this.state.strikes = Math.min(2, this.state.strikes + 1);
          this.state.lastLanding = { x, y };
          this.state.lastFielderId = null;
        } else {
          const graded = resolveFairBall({
            landingX: x,
            landingY: Math.min(y, 55),
            peakZ: this.state.peakZ,
            quality,
            flightTime: estimateFlightTime(this.state.ballVel?.z ?? 0, this.state.peakZ),
            alignment: this.state.defenseAlignment,
            cfg: this.cfg,
            fenceDist: fence,
            gapMul: this.state.parkGapMul,
          });
          result = graded.result;
          bases = graded.bases;
          hitType = 'fair';
          this.state.lastLanding = { x: graded.landingX, y: graded.landingY };
          this.state.lastFielderId = graded.fielderId;
          if (bases === 0) this.state.outs++;
          if (bases === 4 && this.state.playMode === 'derby') {
            this.state.derbyHrs += 1;
            this.state.derbyBestDist = Math.max(this.state.derbyBestDist, dist);
          }
          if (this.state.playMode === 'derby') {
            this.state.derbyBestDist = Math.max(this.state.derbyBestDist, dist);
          }
        }
      } else if (foul) {
        result = '界外球 (FOUL)';
        hitType = 'foul';
        this.state.strikes = Math.min(2, this.state.strikes + 1);
        this.state.lastLanding = { x, y };
        this.state.lastFielderId = null;
      } else {
        hitType = 'fair';
        const flightTime = estimateFlightTime(
          Math.abs(this.state.ballVel?.z ?? 120),
          this.state.peakZ,
        );
        const graded = resolveFairBall({
          landingX: x,
          landingY: y,
          peakZ: this.state.peakZ,
          quality,
          flightTime,
          alignment: this.state.defenseAlignment,
          cfg: this.cfg,
          fenceDist: fence,
          gapMul: this.state.parkGapMul,
        });
        result = graded.result;
        bases = graded.bases;
        this.state.lastLanding = { x: graded.landingX, y: graded.landingY };
        this.state.lastFielderId = graded.fielderId;
        if (bases === 0) this.state.outs++;
        if (this.state.playMode === 'derby') {
          this.state.derbyBestDist = Math.max(this.state.derbyBestDist, dist);
        }
      }
    }

    // Resolve or cleanly clear stealAttempt on contact (hit-and-run advance bonus on fair contact)
    const hnr = resolveHitAndRun({
      stealAttempt: this.state.stealAttempt,
      hitType,
      bases,
    });
    if (hnr.clearedSteal) {
      this.state.stealAttempt = false;
      if (hnr.blurb) {
        result = `${result} · ${hnr.blurb}`;
      }
    }

    if (hitType === 'fair') {
      this.state.balls = 0;
      this.state.strikes = 0;
    }

    // Mojo, Home Run Fireworks, Scoreboard Flash, & Live Announcer Call
    const battingTeamName = this.isPlayerBatting
      ? getTeam(PLAYER_TEAM_ID).name
      : getTeam(this.state.opponentTeamId ?? 'bears').name;
    const exitVelo = this.state.hitTelemetry?.exitVeloKmh ?? 145;
    const distM = Math.max(96, Math.round(dist * 0.23));

    if (bases === 4 || result.includes('全壘打')) {
      this.state.slowMoTimer = Math.max(this.state.slowMoTimer, SLOW_MO_PERFECT_SEC);
      this.state.cameraZoom = Math.max(this.state.cameraZoom, 1.07);
      const fireworks = createHomeRunFireworks(
        () => this.nextRoll(`hrFw:${this.hitIndex}`),
        this.state.reducedMotion,
      );
      if (fireworks.length > 0) {
        this.state.hitParticles = [...this.state.hitParticles, ...fireworks];
      }
      this.state.scoreboardFlash = 'HOME RUN!!';
      this.state.scoreboardSub = `${distM}m · ${exitVelo} km/h`;
      this.state.scoreboardFlashTimer = 3.2;
      this.state.crowdPulse = 2.0;
      const hrRuns = this.state.bases.filter(Boolean).length + 1;
      if (this.isPlayerBatting) this.applyPlayerMojo('homerun');
      this.state.announcerText = formatAnnouncerCall('homerun', {
        teamName: battingTeamName,
        exitVeloKmh: exitVelo,
        distanceM: distM,
        runs: hrRuns,
      });
    } else if (hitType === 'fair') {
      if (wasBunting) {
        if (this.isPlayerBatting && bases > 0) this.applyPlayerMojo('hit');
        this.state.announcerText = formatAnnouncerCall('bunt', {
          teamName: battingTeamName,
        });
      } else if (bases === 3) {
        const ignited = this.isPlayerBatting ? this.applyPlayerMojo('hit') : false;
        this.state.announcerText = formatAnnouncerCall(ignited ? 'on_fire' : 'triple', {
          teamName: battingTeamName,
          exitVeloKmh: exitVelo,
        });
      } else if (bases === 2) {
        const ignited = this.isPlayerBatting ? this.applyPlayerMojo('hit') : false;
        this.state.announcerText = formatAnnouncerCall(ignited ? 'on_fire' : 'double', {
          teamName: battingTeamName,
          exitVeloKmh: exitVelo,
        });
      } else if (bases === 1) {
        const ignited = this.isPlayerBatting ? this.applyPlayerMojo('hit') : false;
        this.state.announcerText = formatAnnouncerCall(ignited ? 'on_fire' : 'single', {
          teamName: battingTeamName,
          exitVeloKmh: exitVelo,
        });
      } else {
        if (this.isPlayerBatting) this.applyPlayerMojo('out');
        this.state.announcerText = formatAnnouncerCall(
          result.includes('接殺') ? 'catch' : 'groundout',
          { teamName: battingTeamName },
        );
      }
    }

    if (bases > 0) this.advanceRunners(bases, hnr.runnerBonus);

    this.state.ballPos = null;
    this.state.ballVel = null;
    this.state.ballState = 'idle';
    this.state.resultText = result;
    this.state.resultTimer = 2.5;
    this.state.lastHitType = hitType;
    this.state.atBatOver = hitType === 'fair' || bases > 0 || result.includes('OUT');

    if (this.state.playMode === 'derby') {
      if (hitType === 'foul' || hitType === 'fair') {
        this.state.derbySwingsLeft = Math.max(0, this.state.derbySwingsLeft - 1);
      }
      this.state.atBatOver = true;
      if (this.state.derbySwingsLeft <= 0) {
        this.state.mode = 'gameOver';
      }
    } else {
      this.checkWalkOff();
      this.checkInningEnd();
    }
  }

  processMiss() {
    const loc = this.state.pitchLoc;
    const isStrike = isPlateStrike(this.state.ballPos, loc);

    if (this.state.swingFeedback !== null) {
      this.state.strikes++;
      this.state.resultText = this.state.swingFeedback === '準'
        ? '揮棒落空 (STRIKE)'
        : `太${this.state.swingFeedback}揮棒 (STRIKE)`;
      haptic('error', 0.4);
    } else if (isStrike) {
      this.state.strikes++;
      this.state.resultText = '好球 (STRIKE)';
    } else {
      this.state.balls++;
      this.state.resultText = '壞球 (BALL)';
    }

    // Strike zone tracking
    const coords = getStrikeZoneCoords(loc ?? 'center', isStrike, this.nextRoll('szMiss'));
    const newPitch: StrikeZonePitch = {
      id: this.state.strikeZonePitches.length + 1,
      pitchType: this.state.pitchType ?? 'fastball',
      loc: loc ?? 'center',
      isStrike,
      result: this.state.resultText,
      xPercent: coords.xPercent,
      yPercent: coords.yPercent,
    };
    this.state.strikeZonePitches.push(newPitch);
    this.state.currentStrikeZonePitch = newPitch;

    // Handle Steal Attempt if active
    if (this.state.balls < 4 && this.state.stealAttempt && (this.state.bases[0] || this.state.bases[1])) {
      const stealRes = resolveStealAttempt({
        bases: this.state.bases,
        pitchType: this.state.pitchType ?? 'fastball',
        pitchLoc: this.state.pitchLoc,
        difficulty: this.state.difficulty,
        rng: () => this.nextRoll('stealRes'),
      });
      if (stealRes) {
        const startBases = [...this.state.bases] as [boolean, boolean, boolean];
        if (stealRes.success) {
          const nextBases = [...this.state.bases] as [boolean, boolean, boolean];
          nextBases[stealRes.leadBaseIndex] = false;
          nextBases[stealRes.targetBaseIndex] = true;
          this.state.bases = nextBases;
          this.triggerRunnerAnim(startBases, 1);
          this.state.resultText = `${this.state.resultText} · ${stealRes.blurb}`;
          this.state.announcerText = formatAnnouncerCall('steal_ok', {
            teamName: getTeam(PLAYER_TEAM_ID).name,
          });
          haptic('win');
          playScore();
        } else {
          const nextBases = [...this.state.bases] as [boolean, boolean, boolean];
          nextBases[stealRes.leadBaseIndex] = false;
          this.state.bases = nextBases;
          this.state.outs++;
          this.state.resultText = `${this.state.resultText} · ${stealRes.blurb}`;
          this.state.announcerText = formatAnnouncerCall('steal_out', {
            teamName: getTeam(PLAYER_TEAM_ID).name,
          });
          haptic('error', 0.5);
          playCapture();
        }
      }
      this.state.stealAttempt = false;
    }

    if (this.state.playMode === 'derby') {
      this.state.derbySwingsLeft = Math.max(0, this.state.derbySwingsLeft - 1);
      this.state.strikes = 0;
      this.state.balls = 0;
      this.state.resultTimer = 1.2;
      this.state.ballPos = null;
      this.state.ballVel = null;
      this.state.ballState = 'idle';
      this.state.isPitching = false;
      this.state.atBatOver = true;
      this.state.isBunting = false;
      if (this.state.derbySwingsLeft <= 0) this.state.mode = 'gameOver';
      return;
    }

    this.state.atBatOver = false;
    if (this.state.strikes >= 3) {
      this.state.outs++;
      this.state.resultText = '三振出局 (STRIKEOUT)';
      this.state.strikes = 0;
      this.state.balls = 0;
      this.state.atBatOver = true;
      this.state.isBunting = false;
      if (this.isPlayerBatting) {
        this.applyPlayerMojo('strikeout_batted');
        this.state.announcerText = formatAnnouncerCall('strikeout', {
          teamName: getTeam(PLAYER_TEAM_ID).name,
          pitchLabel: this.state.pitchType ? PITCH_DEFS[this.state.pitchType].label : undefined,
        });
      } else {
        const ignited = this.applyPlayerMojo('strikeout_pitched');
        this.state.announcerText = formatAnnouncerCall(ignited ? 'on_fire' : 'strikeout', {
          teamName: getTeam(this.state.opponentTeamId ?? 'bears').name,
          pitchLabel: this.state.pitchType ? PITCH_DEFS[this.state.pitchType].label : undefined,
        });
      }
    } else if (this.state.balls >= 4) {
      this.state.stealAttempt = false;
      const startBases = [...this.state.bases] as [boolean, boolean, boolean];
      this.applyRunnerResult(walkRunners(this.state.bases));
      this.triggerRunnerAnim(startBases, 1);
      this.state.resultText = '四壞保送 (WALK)';
      this.state.announcerText = formatAnnouncerCall('walk', {
        teamName: this.isPlayerBatting
          ? getTeam(PLAYER_TEAM_ID).name
          : getTeam(this.state.opponentTeamId ?? 'bears').name,
      });
      this.state.strikes = 0;
      this.state.balls = 0;
      this.state.atBatOver = true;
      this.state.isBunting = false;
    }

    this.state.resultTimer = 1.5;
    this.state.ballPos = null;
    this.state.ballVel = null;
    this.state.ballState = 'idle';
    this.state.isPitching = false;
    this.checkWalkOff();
    this.checkInningEnd();
  }

  applyRunnerResult({ bases, runs }: { bases: [boolean, boolean, boolean]; runs: number }) {
    if (runs > 0) {
      const idx = Math.min(this.state.inning, this.state.inningsLength) - 1;
      if (this.state.halfInning === 0) {
        this.state.score.away += runs;
        this.state.lineScore.away[idx] = (this.state.lineScore.away[idx] ?? 0) + runs;
        this.applyPlayerMojo('run_scored');
      } else {
        this.state.score.home += runs;
        this.state.lineScore.home[idx] = (this.state.lineScore.home[idx] ?? 0) + runs;
      }
      this.state.crowdPulse = Math.max(this.state.crowdPulse, 1.2);
    }
    this.state.bases = bases;
  }

  advanceRunners(num: number, runnerBonus: number = 0) {
    const newBases: [boolean, boolean, boolean] = [false, false, false];
    let runs = 0;
    const currentRunners = [...this.state.bases] as [boolean, boolean, boolean];

    this.triggerRunnerAnim(currentRunners, num);

    if (num === 4) {
      runs = currentRunners.filter((b) => b).length + 1;
    } else {
      let runners = currentRunners.map((b, i) => (b ? i + 1 : 0)).filter((r) => r > 0);
      runners = runners.map((r) => r + num + runnerBonus);
      runs += runners.filter((r) => r > 3).length;
      runners
        .filter((r) => r <= 3)
        .forEach((r) => {
          newBases[r - 1] = true;
        });
      newBases[num - 1] = true;
    }

    this.applyRunnerResult({ bases: newBases, runs });
  }

  checkWalkOff() {
    if (this.state.playMode !== 'match' && this.state.playMode !== 'season') return;
    if (
      this.state.inning >= this.state.inningsLength
      && this.state.halfInning === 1
      && this.state.score.home > this.state.score.away
    ) {
      this.state.mode = 'gameOver';
    }
  }

  checkInningEnd() {
    if (this.state.mode === 'gameOver') return;
    const s = this.state;
    if (s.series) {
      const next = tieBreak(s.outs, s.halfInning, s.score.away, s.score.home);
      if (next === 'play') return;
      if (next === 'end') {
        s.mode = 'gameOver';
        return;
      }
      if (next === 'extra') s.series.extra++;
      s.halfInning = next === 'extra' ? 0 : 1;
      s.bases = [false,true,false];
      s.outs = s.series.extra ? 2 : 1;
      s.strikes = 0;
      s.balls = 0;
      s.atBatOver = true;
      s.swingDir = 'center';
      return;
    }
    if (this.state.outs >= 3) {
      if (this.state.inning === this.state.inningsLength &&
          (this.state.halfInning === 1 || this.state.score.home > this.state.score.away)) {
        this.state.mode = 'gameOver';
        return;
      }
      this.state.outs = 0;
      this.state.strikes = 0;
      this.state.balls = 0;
      this.state.bases = [false, false, false];
      this.state.halfInning++;

      if (this.state.halfInning > 1) {
        this.state.halfInning = 0;
        this.state.inning++;
      }

    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    const cpuTeamId: TeamId = this.state.opponentTeamId ?? 'bears';
    const homeTeam = getTeam(cpuTeamId);
    const battingTeamId: TeamId = this.isPlayerBatting ? PLAYER_TEAM_ID : cpuTeamId;
    const fieldingTeamId: TeamId = this.isPlayerBatting ? cpuTeamId : PLAYER_TEAM_ID;
    const battingTeam = getTeam(battingTeamId);
    const fieldingTeam = getTeam(fieldingTeamId);

    ctx.save();
    if (this.state.cameraZoom > 1.001 && !this.state.reducedMotion) {
      const z = this.state.cameraZoom;
      ctx.translate(400, 410);
      ctx.scale(z, z);
      ctx.translate(-400, -410);
    }
    if (this.state.screenShake > 0 && !this.state.reducedMotion) {
      const amt = this.state.screenShake * 10;
      ctx.translate((Math.random() - 0.5) * amt, (Math.random() - 0.5) * amt);
    }

    // Full Pixar/Nintendo Toy Night Stadium rendered in EVERY mode
    drawToyBallpark(ctx, {
      homeTeamId: cpuTeamId,
      parkName: homeTeam.parkName,
      fenceDist: this.state.parkFenceDist,
      accent: homeTeam.accent,
      series: this.state.series ?? null,
      crowdPulse: this.state.crowdPulse,
      reducedMotion: this.state.reducedMotion,
      scoreboardFlash: this.state.scoreboardFlash,
      scoreboardSub: this.state.scoreboardSub,
      scoreP1: this.state.score.away,
      scoreCpu: this.state.score.home,
      inning: this.state.inning,
      isTop: this.state.halfInning === 0,
      onFire: this.state.mojo.onFire,
    });

    const grass = fieldGrassImage();
    const dirt = fieldDirtImage();
    const fillDirt = () => {
      if (dirt.complete && dirt.naturalWidth > 0) {
        const pattern = ctx.createPattern(dirt, 'repeat');
        if (pattern) ctx.fillStyle = pattern;
        else ctx.fillStyle = '#c19a6b';
      } else {
        ctx.fillStyle = '#c19a6b';
      }
    };

    // Crisp infield dirt diamond & home-plate dirt circle
    fillDirt();
    ctx.beginPath();
    ctx.moveTo(400, 490);
    ctx.lineTo(550, 300);
    ctx.lineTo(400, 150);
    ctx.lineTo(250, 300);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.arc(400, 450, 45, 0, Math.PI * 2);
    ctx.fill();

    // Inner infield grass diamond
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(400, 420);
    ctx.lineTo(500, 300);
    ctx.lineTo(400, 200);
    ctx.lineTo(300, 300);
    ctx.closePath();
    ctx.clip();
    if (grass.complete && grass.naturalWidth > 0) {
      const pattern = ctx.createPattern(grass, 'repeat');
      if (pattern) ctx.fillStyle = pattern;
      ctx.fillRect(250, 150, 300, 300);
      ctx.fillStyle = 'rgba(56, 142, 60, 0.35)';
      ctx.fillRect(250, 150, 300, 300);
    } else {
      ctx.fillStyle = '#388e3c';
      ctx.fillRect(250, 150, 300, 300);
    }
    ctx.restore();

    // Pitcher's mound & rubber
    fillDirt();
    ctx.beginPath();
    ctx.arc(400, 250, 25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(385, 248, 30, 4);

    // Home plate box & strike zone cues
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 5]);
    ctx.strokeRect(360, 420, 80, 60);
    ctx.fillRect(360, 420, 80, 60);
    ctx.setLineDash([]);

    ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 3]);
    ctx.strokeRect(400 - STRIKE_HALF_WIDTH, 422, STRIKE_HALF_WIDTH * 2, 56);
    ctx.setLineDash([]);

    // Foul lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(400, 450);
    const leftFoulX = 400 + 655 * Math.cos(Math.PI * 1.25);
    const leftFoulY = 450 + 655 * Math.sin(Math.PI * 1.25);
    const rightFoulX = 400 + 655 * Math.cos(Math.PI * 1.75);
    const rightFoulY = 450 + 655 * Math.sin(Math.PI * 1.75);
    ctx.lineTo(leftFoulX, leftFoulY);
    ctx.moveTo(400, 450);
    ctx.lineTo(rightFoulX, rightFoulY);
    ctx.stroke();

    // Backstop arc & batter's boxes
    ctx.strokeStyle = 'rgba(14, 165, 233, 0.75)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(400, 450, 80, Math.PI * 0.2, Math.PI * 0.8);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(365, 435, 25, 40);
    ctx.strokeRect(410, 435, 25, 40);

    // Bases
    const drawBase = (bx: number, by: number, active: boolean, isStealing: boolean = false) => {
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = active ? '#fbbf24' : '#ffffff';
      ctx.shadowBlur = active ? 15 : 2;
      ctx.shadowColor = active ? '#fbbf24' : 'rgba(0,0,0,0.3)';
      ctx.fillRect(-10, -10, 20, 20);
      if (active && isStealing) {
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 3;
        ctx.strokeRect(-14, -14, 28, 28);
      }
      ctx.restore();
    };

    drawBase(400, 450, false);
    drawBase(550, 300, this.state.bases[0], this.state.stealAttempt && this.state.bases[0]);
    drawBase(400, 150, this.state.bases[1], this.state.stealAttempt && this.state.bases[1]);
    drawBase(250, 300, this.state.bases[2], false);

    // Live animated toy fielders (9)
    const liveBallState =
      this.state.ballState === 'flying'
        ? 'hit'
        : this.state.resultTimer > 0
          ? 'result'
          : this.state.ballState;
    const liveFielders = computeLiveFielders(
      this.state.defenseAlignment,
      this.state.ballPos,
      liveBallState,
      this.state.lastLanding,
      this.state.lastFielderId,
      this.state.fielderChaseProgress,
    );
    for (const f of liveFielders) {
      drawToyFielder(
        ctx,
        f.x,
        f.y,
        f.id,
        fieldingTeamId,
        fieldingTeam.accent,
        this.state.lastFielderId === f.id,
        f.isChasing,
        f.isDiving,
        this.elapsedTime,
      );
    }

    // Live running toy base runners
    if (this.state.runnerAnimProgress > 0 && this.state.runnerAnimProgress < 1) {
      const runners = computeLiveRunners(
        this.state.runnerAnimStartBases,
        this.state.runnerAnimBases,
        this.state.runnerAnimProgress,
      );
      for (const r of runners) {
        drawToyRunner(ctx, r.x, r.y, battingTeamId, battingTeam.accent, this.elapsedTime);
      }
    }

    // Landing marker / heat hint
    if (this.state.lastLanding && this.state.resultTimer > 0) {
      const { x, y } = this.state.lastLanding;
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 18, y);
      ctx.lineTo(x + 18, y);
      ctx.moveTo(x, y - 18);
      ctx.lineTo(x, y + 18);
      ctx.stroke();
    }

    // Upgraded pitcher & batter 3D mascot sprites
    const windupPhase = this.state.windupTimer > 0 ? 1 - this.state.windupTimer / 0.34 : 0;
    const pitcherOnFire = !this.isPlayerBatting && this.state.mojo.onFire;
    if (!drawPitcherSprite(ctx, 400, 250, 42, fieldingTeamId, windupPhase, pitcherOnFire)) {
      ctx.fillStyle = fieldingTeam.accent;
      ctx.beginPath();
      ctx.arc(400, 250, 15, 0, Math.PI * 2);
      ctx.fill();
    }

    const batterX = this.state.handedness === 'right' ? 365 : 435;
    const batterY = 485;
    const swingProgress =
      this.state.swingTime !== null
        ? Math.max(0, Math.min(1, (0.18 - this.state.swingTime) / 0.36))
        : 0;
    const batterOnFire = this.isPlayerBatting && this.state.mojo.onFire;

    if (
      !drawBatterSprite(
        ctx,
        batterX,
        batterY - 2,
        46,
        battingTeamId,
        swingProgress,
        this.state.handedness,
        batterOnFire,
      )
    ) {
      ctx.fillStyle = battingTeam.accent;
      ctx.beginPath();
      ctx.arc(batterX, batterY, 15, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bat visual
    const batPivotX = this.state.handedness === 'right' ? batterX + 12 : batterX - 12;
    const batPivotY = batterY - 5;
    const batLen = 65;
    const batWidth = 9;

    ctx.save();
    ctx.translate(batPivotX, batPivotY);
    let batAngle = this.state.handedness === 'right' ? -Math.PI / 8 : -Math.PI * 7 / 8;
    if (this.state.isBunting) {
      batAngle = this.state.handedness === 'right' ? -Math.PI * 0.45 : -Math.PI * 0.55;
    } else if (this.state.swingTime !== null) {
      const progress = (0.18 - this.state.swingTime) / 0.36;
      if (this.state.handedness === 'right') {
        batAngle = -Math.PI / 8 - progress * Math.PI * 1.1;
      } else {
        batAngle = -Math.PI * 7 / 8 + progress * Math.PI * 1.1;
      }
    }
    ctx.rotate(batAngle);
    const gradient = ctx.createLinearGradient(0, 0, batLen, 0);
    gradient.addColorStop(0, '#8b4513');
    gradient.addColorStop(0.3, '#d2b48c');
    gradient.addColorStop(1, '#8b4513');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.roundRect(0, -batWidth / 2, batLen, batWidth, 4);
    ctx.fill();
    ctx.restore();

    // Pitch release tell, home-plate sweet-spot timing ring, & bat swing crescent arc
    const pitchTrailRgb: [number, number, number] = this.state.pitchType
      ? PITCH_DEFS[this.state.pitchType].trailRgb
      : [255, 255, 255];
    drawPitchPreviewAndZone(ctx, {
      ballPos: this.state.ballPos,
      ballState: this.state.ballState,
      pitchType: this.state.pitchType,
      pitchAge: this.state.pitchAge,
      trailRgb: pitchTrailRgb,
      isPlayerBatting: this.isPlayerBatting,
      swingMode: this.isPlayerBatting ? this.state.swingMode : 'normal',
      swingTime: this.state.swingTime,
      handedness: this.state.handedness,
      reducedMotion: this.state.reducedMotion,
    });

    // Pitch accuracy meter & stamina micro-bar when player is pitching
    if (!this.isPlayerBatting) {
      const stam = staminaModifier(this.state.pitchCount, this.state.mojo.onFire);
      drawPitchMeterOverlay(
        ctx,
        this.state.pitchMeterPos,
        this.state.pitchMeterActive,
        stam.staminaPct,
        this.state.mojo.onFire,
      );
    }

    // Colored pitch trail — brighter while batting so pitch reads are learnable without a name label.
    if (this.state.ballTrail.length > 1) {
      const rgb = pitchTrailRgb;
      const battingRead = this.isPlayerBatting && this.state.ballState === 'pitching';
      const alphaMul = battingRead ? 0.85 : 0.55;
      const widthMul = battingRead ? 1.35 : 1;
      ctx.lineCap = 'round';
      for (let i = 1; i < this.state.ballTrail.length; i++) {
        const p1 = this.state.ballTrail[i - 1];
        const p2 = this.state.ballTrail[i];
        const ratio = i / this.state.ballTrail.length;
        ctx.strokeStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${p2.alpha * alphaMul * ratio})`;
        ctx.lineWidth = (2.5 + (p2.z / 100) * 3) * ratio * widthMul;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y - p1.z);
        ctx.lineTo(p2.x, p2.y - p2.z);
        ctx.stroke();
      }
    }

    if (this.state.ballPos) {
      const { x, y, z } = this.state.ballPos;
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      const shadowSize = Math.max(2, 6 - z / 100);
      ctx.beginPath();
      ctx.ellipse(x, y, shadowSize * 1.5, shadowSize, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      const ballSize = 6 + (z / 100) * 4;
      ctx.beginPath();
      ctx.arc(x, y - z, ballSize, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 1 + z / 200;
      ctx.beginPath();
      ctx.arc(x, y - z, ballSize * 0.7, 0.2, 1.2);
      ctx.stroke();

      // Steer window ring while pitcher can still nudge.
      if (
        this.state.ballState === 'pitching'
        && !this.isPlayerBatting
        && this.state.pitchAge < STEER_WINDOW_SEC
      ) {
        const t = 1 - this.state.pitchAge / STEER_WINDOW_SEC;
        ctx.strokeStyle = `rgba(56, 189, 248, ${0.35 + t * 0.45})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y - z, ballSize + 6 + t * 4, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    if (this.state.hitParticles.length > 0) {
      drawHitParticles(ctx, this.state.hitParticles);
    }

    if (this.state.hitEffect > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${this.state.hitEffect * 0.4})`;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    }

    // Contact quality banner
    if (this.state.contactFlash > 0 && this.state.contactGrade) {
      const alpha = Math.min(1, this.state.contactFlash);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle =
        this.state.contactGrade === 'perfect'
          ? '#fbbf24'
          : this.state.contactGrade === 'good'
            ? '#4ade80'
            : this.state.contactGrade === 'ok'
              ? '#e2e8f0'
              : '#fb7185';
      ctx.font = 'bold 28px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(CONTACT_LABELS[this.state.contactGrade], 400, 120);

      ctx.restore();
    }

    // Crowd pulse vignette
    if (this.state.crowdPulse > 0) {
      const a = Math.min(0.25, this.state.crowdPulse * 0.18);
      ctx.fillStyle = `rgba(251, 191, 36, ${a})`;
      ctx.fillRect(0, 0, CANVAS_WIDTH, 40);
      ctx.fillRect(0, CANVAS_HEIGHT - 40, CANVAS_WIDTH, 40);
    }

    ctx.restore();
  }
}

// --- React Component ---

function playBatCrack(grade: ContactGrade | null): void {
  const baseFreq = grade === 'perfect' ? 1760 : grade === 'good' ? 1480 : 1200;
  playTone(baseFreq, 'triangle', 0.045, 0, 0.25);
  playTone(220, 'sawtooth', 0.08, 0, 0.2);
  if (grade === 'perfect' || grade === 'good') {
    playTone(baseFreq * 1.5, 'sine', 0.03, 0, 0.15);
  }
}

/** Festive synthesized Stadium Brass Horn + Crowd Cheer for Home Runs. */
function playHomeRunFanfare(): void {
  // Stadium brass fanfare: C5 -> E5 -> G5 -> C6!
  playTone(523.25, 'sawtooth', 0.14, 0, 0.18);
  playTone(659.25, 'sawtooth', 0.14, 0.12, 0.19);
  playTone(783.99, 'sawtooth', 0.16, 0.24, 0.2);
  playTone(1046.5, 'sawtooth', 0.42, 0.38, 0.22);
  playTone(523.25, 'triangle', 0.42, 0.38, 0.15);
  // Warm crowd cheer chord swell
  playTone(261.63, 'sine', 0.55, 0.18, 0.12);
  playTone(329.63, 'sine', 0.55, 0.22, 0.1);
  playTone(392.0, 'sine', 0.55, 0.26, 0.1);
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const practiceEntryRef = useRef<HTMLButtonElement>(null);

  const [gameState, setGameState] = useState<GameState>(() => {
    const tempEngine = new GameEngine(() => {});
    return tempEngine.getInitialState();
  });
  const prevModeRef = useRef<GameMode>('menu');
  const prevScoreRef = useRef({ away: 0, home: 0 });
  const prevResultRef = useRef('');
  const prevContactFlashRef = useRef(0);
  const flashKeyRef = useRef(0);
  const [flash, setFlash] = useState<{ text: string; tone: ScoreFlashTone; key: number } | null>(
    null,
  );
  const [bestsMap, setBestsMap] = useState<BestsMap>(() => loadBestsMap());
  const [showFirstRun, setShowFirstRun] = useState(false);
  const [showPractice, setShowPractice] = useState(false);
  const showPracticeRef = useRef(false);
  showPracticeRef.current = showPractice;
  const [showLore, setShowLore] = useState(false);
  const showLoreRef = useRef(false);
  showLoreRef.current = showLore;
  const [menuView, setMenuView] = useState<MenuView>('home');
  const [season, setSeason] = useState<SeasonState | null>(() => loadSeason());
  const bests: BaseballBests = bestsMap[gameState.difficulty] ?? bestsMap.normal;
  const effectiveOpponentId: TeamId = gameState.opponentTeamId ?? 'bears';
  const opponentTeam = gameState.opponentTeamId
    ? getTeam(gameState.opponentTeamId)
    : null;
  const series = gameState.series;
  const savedStage = menuView === 'postseason' ? readSeries(gameState.difficulty) : 0;
  const seriesWon = gameState.score.away > gameState.score.home;
  const seasonStandings = season ? computeStandings(season.schedule) : [];
  const nextSeasonGame = season ? nextUnplayedPlayerGame(season) : null;

  const isPlayerBatting =
    gameState.playMode === 'derby' || gameState.halfInning === 0;
  const canPitch =
    gameState.mode === 'playing'
    && !isPlayerBatting
    && gameState.ballState === 'idle'
    && gameState.resultTimer <= 0;
  const canSteer =
    gameState.mode === 'playing'
    && !isPlayerBatting
    && gameState.ballState === 'pitching'
    && gameState.pitchAge < STEER_WINDOW_SEC;
  const waitingForCpuPitch =
    gameState.mode === 'playing'
    && isPlayerBatting
    && gameState.ballState === 'idle'
    && gameState.resultTimer <= 0
    && gameState.cpuPitchTimer !== null;

  const pitchStamina = staminaModifier(gameState.pitchCount, gameState.mojo.onFire);
  const mojoPct = Math.round((Math.max(0, Math.min(MAX_MOJO, gameState.mojo.value)) / MAX_MOJO) * 100);

  useEffect(() => {
    preloadAllFieldArt();

    const engine = new GameEngine((state) => {
      if (state.score.away > prevScoreRef.current.away) playScore();
      if (state.score.home > prevScoreRef.current.home) playError();
      if (state.contactFlash > 0.9 && prevContactFlashRef.current <= 0.9) {
        playBatCrack(state.contactGrade);
        if (state.contactGrade === 'perfect') {
          playGoal();
          if (canvasRef.current) shake(canvasRef.current, 1.2);
        } else if (state.contactGrade === 'good') {
          playMove();
          if (canvasRef.current) shake(canvasRef.current, 0.7);
        } else {
          playPaddleHit();
        }
      }
      if (state.resultText && state.resultText !== prevResultRef.current) {
        flashKeyRef.current += 1;
        setFlash({
          text: state.resultText,
          tone: resultFlashTone(state.resultText),
          key: flashKeyRef.current,
        });
        if (state.resultText.includes('全壘打')) {
          playHomeRunFanfare();
          if (canvasRef.current) {
            particles('confetti', { el: canvasRef.current, count: 60, strength: 1.5 });
            shake(canvasRef.current, 1.5);
          }
        } else if (state.resultText.includes('安打')) {
          playScore();
        } else if (
          state.resultText.includes('接殺')
          || state.resultText.includes('滾地球')
        ) {
          playCapture();
        } else if (
          state.resultText.includes('OUT')
          || state.resultText.includes('STRIKEOUT')
        ) {
          playError();
        }
      }
      if (state.mode === 'gameOver' && prevModeRef.current !== 'gameOver') {
        const diff = state.difficulty;
        if (state.series) {
          const won = state.score.away > state.score.home;
          saveSeries(diff, state.series.round, won);
          if (won) playWin();
          else playLose();
        } else if (state.playMode === 'derby') {
          if (state.derbyHrs > 0) playWin();
          else playLose();
          const next = updateDerbyBests(loadBests(diff), state.derbyHrs, state.derbyBestDist);
          saveBests(diff, next);
          setBestsMap(loadBestsMap());
        } else if (state.playMode === 'season') {
          if (state.score.away > state.score.home) playWin();
          else if (state.score.away < state.score.home) playLose();
          const next = updateMatchBests(
            loadBests(diff),
            state.score.away,
            state.score.home,
            state.inningsLength,
          );
          saveBests(diff, next);
          setBestsMap(loadBestsMap());
          if (state.seasonGameId) {
            setSeason((prev) => {
              const base = prev ?? loadSeason();
              if (!base) return prev;
              const updated = applyPlayerResult(
                base,
                state.seasonGameId!,
                state.score.away,
                state.score.home,
              );
              saveSeason(updated);
              return updated;
            });
          }
        } else {
          if (state.score.away > state.score.home) playWin();
          else if (state.score.away < state.score.home) playLose();
          const next = updateMatchBests(
            loadBests(diff),
            state.score.away,
            state.score.home,
            state.inningsLength,
          );
          saveBests(diff, next);
          setBestsMap(loadBestsMap());
        }
      }
      prevModeRef.current = state.mode;
      prevScoreRef.current = { ...state.score };
      prevResultRef.current = state.resultText || '';
      prevContactFlashRef.current = state.contactFlash;
      setGameState({ ...state });
    });
    engineRef.current = engine;
    setGameState({ ...engine.state });

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let lastTime = performance.now();

    const loop = (time: number) => {
      const dt = Math.min(0.05, (time - lastTime) / 1000);
      lastTime = time;
      if (!showPracticeRef.current) {
        if (!showLoreRef.current && !document.hidden) engine.update(dt);
        engine.draw(ctx);
      }
      animationFrameId = requestAnimationFrame(loop);
    };

    animationFrameId = requestAnimationFrame(loop);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (showLoreRef.current || showPracticeRef.current) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('button') && (e.code === 'Space' || e.code === 'Enter')) return;
      if (e.metaKey || e.ctrlKey || e.altKey || target?.isContentEditable ||
          (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;

      if (engine.state.mode === 'gameOver') {
        if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyR') {
          e.preventDefault();
          handleRematch();
          return;
        }
      }
      if (engine.state.mode === 'playing' && engine.state.series && ['Digit1','Digit2','Digit3'].includes(e.code)) {
        engine.callPitch((['heat','break','watch'] as const)[Number(e.code.slice(-1))-1]);
        return;
      }
      if (engine.state.mode === 'playing' && e.code.startsWith('Arrow')) e.preventDefault();
      if (e.repeat && ['Space', 'KeyB', 'KeyS', 'KeyC', 'ShiftLeft', 'ShiftRight'].includes(e.code)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (engine.state.mode === 'playing') {
          if (engine.isPlayerBatting) {
            engine.handleSwing();
          } else if (engine.state.ballState === 'idle' && engine.state.resultTimer <= 0) {
            engine.handlePitch(engine.state.selectedPitchType, 'center');
          }
        }
      } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        if (engine.state.mode === 'playing' && engine.isPlayerBatting) {
          engine.toggleSwingMode('power');
        }
      } else if (e.code === 'KeyC') {
        if (engine.state.mode === 'playing' && engine.isPlayerBatting) {
          engine.toggleSwingMode('contact');
        }
      } else if (e.code === 'KeyB') {
        if (engine.state.mode === 'playing' && engine.isPlayerBatting && engine.state.ballState === 'idle') {
          engine.toggleBunt();
        }
      } else if (e.code === 'KeyS') {
        if (engine.state.mode === 'playing' && engine.isPlayerBatting) {
          engine.triggerSteal();
        }
      } else if (e.code === 'ArrowLeft') {
        if (engine.state.mode !== 'playing') return;
        if (engine.isPlayerBatting) {
          engine.state.swingDir = 'left';
          engine.onStateChange(engine.state);
        } else if (engine.state.ballState === 'pitching') {
          engine.setSteerDir(-1);
        }
      } else if (e.code === 'ArrowRight') {
        if (engine.state.mode !== 'playing') return;
        if (engine.isPlayerBatting) {
          engine.state.swingDir = 'right';
          engine.onStateChange(engine.state);
        } else if (engine.state.ballState === 'pitching') {
          engine.setSteerDir(1);
        }
      } else if (e.code === 'ArrowUp' || e.code === 'ArrowDown') {
        if (engine.state.mode === 'playing' && engine.isPlayerBatting) {
          engine.state.swingDir = 'center';
          engine.onStateChange(engine.state);
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
        if (!engine.isPlayerBatting && engine.state.ballState === 'pitching') {
          engine.setSteerDir(0);
        }
      }
    };

    const releaseSteering = () => engine.setSteerDir(0);
    const handleVisibility = () => { if (document.hidden) releaseSteering(); };
    window.addEventListener('blur', releaseSteering);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('blur', releaseSteering);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  const handleStart = () => {
    const eng = engineRef.current;
    if (!eng) return;
    if (eng.state.playMode === 'season') {
      setMenuView('season');
      return;
    }
    eng.start(eng.state.playMode, eng.state.difficulty, eng.state.inningsLength);
  };

  const handleRematch = () => {
    const eng = engineRef.current;
    if (!eng) return;
    if (eng.state.series) {
      const round = nextRound(eng.state.series.round, eng.state.score.away > eng.state.score.home);
      eng.startSeries(round);
      return;
    }
    if (eng.state.playMode === 'season') {
      eng.reset();
      setMenuView('season');
      return;
    }
    eng.start(eng.state.playMode, eng.state.difficulty, eng.state.inningsLength);
  };

  const handleReset = () => {
    engineRef.current?.reset();
    setMenuView('home');
  };

  const startNewSeason = () => {
    const eng = engineRef.current;
    if (!eng) return;
    const next = createSeason({
      difficulty: eng.state.difficulty,
      inningsLength: eng.state.inningsLength,
      handedness: eng.state.handedness,
    });
    saveSeason(next);
    setSeason(next);
    setMenuView('season');
    eng.state.playMode = 'season';
    eng.onStateChange(eng.state);
  };

  const resumeSeasonHub = () => {
    const loaded = loadSeason();
    if (!loaded) return;
    setSeason(loaded);
    setMenuView('season');
    const eng = engineRef.current;
    if (eng) {
      eng.state.playMode = 'season';
      eng.state.difficulty = loaded.difficulty;
      eng.state.inningsLength = loaded.inningsLength;
      eng.state.handedness = loaded.handedness;
      eng.onStateChange(eng.state);
    }
  };

  const playNextSeasonGame = () => {
    const eng = engineRef.current;
    const current = season ?? loadSeason();
    if (!eng || !current) return;
    const game = nextUnplayedPlayerGame(current);
    if (!game) return;
    setSeason(current);
    eng.startSeasonGame({
      game,
      difficulty: current.difficulty,
      inningsLength: current.inningsLength,
      handedness: current.handedness,
    });
  };

  const abandonSeason = () => {
    clearSeason();
    setSeason(null);
    setMenuView('home');
    const eng = engineRef.current;
    if (eng) {
      eng.state.playMode = 'match';
      eng.onStateChange(eng.state);
    }
  };

  const setMenuPlayMode = (playMode: PlayMode) => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.state.playMode = playMode;
    setMenuView('home');
    eng.onStateChange(eng.state);
  };

  const setMenuDifficulty = (difficulty: Difficulty) => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.state.difficulty = difficulty;
    eng.onStateChange(eng.state);
  };

  const setMenuInnings = (inningsLength: InningsLength) => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.state.inningsLength = inningsLength;
    eng.onStateChange(eng.state);
  };

  const throwSelected = (loc: PitchLoc) => {
    engineRef.current?.handlePitch(gameState.selectedPitchType, loc);
  };

  const setSwingDirection = (dir: SwingDir) => {
    const engine = engineRef.current;
    if (!engine || engine.state.mode !== 'playing' || !engine.isPlayerBatting) return;
    engine.state.swingDir = dir;
    engine.onStateChange(engine.state);
  };

  const handleSetSwingMode = (mode: SwingMode) => {
    engineRef.current?.setSwingMode(mode);
  };

  const handleBattingSwing = () => {
    const engine = engineRef.current;
    if (engine?.state.mode === 'playing' && engine.isPlayerBatting) {
      engine.handleSwing();
    }
  };

  const canBunt =
    gameState.mode === 'playing'
    && isPlayerBatting
    && gameState.ballState === 'idle'
    && gameState.resultTimer <= 0;

  const canSteal =
    gameState.mode === 'playing'
    && isPlayerBatting
    && (gameState.bases[0] || gameState.bases[1])
    && gameState.resultTimer <= 0;

  const handleToggleBunt = () => {
    engineRef.current?.toggleBunt();
  };

  const handleTriggerSteal = () => {
    engineRef.current?.triggerSteal();
  };

  return (
    <div className={`min-h-screen flex flex-col items-center p-2 pt-16 sm:px-4 pb-[max(1rem,env(safe-area-inset-bottom))] bg-zinc-950 overflow-x-hidden w-full ${showPractice ? 'justify-start' : 'justify-center'}`}>
      <BackToMenu onBackToTitle={gameState.mode === 'playing' ? handleReset : undefined} />
      {showFirstRun && <FirstRunGuide onClose={() => setShowFirstRun(false)} />}
      {showPractice && <BattingPractice onClose={() => {
        setShowPractice(false);
        requestAnimationFrame(() => practiceEntryRef.current?.focus());
      }} handedness={gameState.handedness} />}
      {showLore && (
        <OriginLoreModal dossier={TOY_BASEBALL_LORE} onClose={() => setShowLore(false)} />
      )}
      <div className={showPractice ? 'hidden' : 'w-full max-w-[1440px] flex flex-col items-center gap-3'}>
        {/* Cockpit Status Header */}
        <div className={`${gameState.mode === 'menu' ? 'hidden' : 'flex'} items-center justify-between w-full max-w-[800px] lg:max-w-none px-2 text-zinc-400`}>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)] animate-pulse" />
            <span className="text-xs font-bold tracking-widest text-zinc-200">
              玩具棒球
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowLore(true)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-950/60 px-3 py-1.5 text-xs font-bold text-rose-200 transition hover:bg-rose-900/60 touch-manipulation"
              aria-label="文化源流與玩法圖鑑"
              title="文化源流與玩法圖鑑"
            >
              <span>📜</span>
              <span>圖鑑</span>
            </button>
          </div>
        </div>

        {/* Dual-Wing Cockpit Layout */}
        <div className="w-full flex flex-col lg:flex-row items-center lg:items-start justify-center gap-4">
          {/* Left Wing (Telemetry) on desktop */}
          <div className="hidden lg:block shrink-0 sticky top-4">
            <TelemetryWing
              pitchTelemetry={gameState.pitchTelemetry}
              hitTelemetry={gameState.hitTelemetry}
              strikeZonePitches={gameState.strikeZonePitches}
              currentPitch={gameState.currentStrikeZonePitch}
              activePitchType={gameState.pitchType}
              isPlayerBatting={isPlayerBatting}
            />
          </div>

          {/* Center Stadium Column */}
          <div className="w-full max-w-[800px] flex flex-col gap-3">
        {series && <div className="cup-score">
          <strong>猛虎　{gameState.score.away}　／　{gameState.score.home}　{opponentTeam?.shortName}</strong>
          <span>{series.extra ? '延長 '+series.extra : '決勝局'} · {isPlayerBatting ? '打擊' : '投球'}</span>
          <b>{gameState.balls} 壞　{gameState.strikes} 好　{gameState.outs} 出局</b>
        </div>}
        <div className="relative w-full bg-zinc-900 rounded-3xl shadow-2xl overflow-hidden border border-white/10">
          {!series && <div className="absolute top-0 left-0 right-0 p-3 sm:p-5 bg-gradient-to-b from-black/85 via-black/50 to-transparent z-10 flex justify-between items-start gap-2 pointer-events-none">
            {gameState.playMode === 'derby' ? (
              <div className="flex gap-4 sm:gap-6 min-w-0">
                <div className="flex flex-col">
                  <span className="text-[10px] tracking-widest text-zinc-500 font-bold">全壘打</span>
                  <span className="text-2xl sm:text-4xl font-mono font-bold text-yellow-400 tabular-nums">
                    {gameState.derbyHrs}
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] tracking-widest text-zinc-500 font-bold">剩餘揮棒</span>
                  <span className="text-2xl sm:text-4xl font-mono font-bold text-blue-400 tabular-nums">
                    {gameState.derbySwingsLeft}
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-2 min-w-0">
                <div className="flex items-start gap-3">
                  <div className="flex items-center gap-2">
                    <img
                      src={teamPortraitUrl(PLAYER_TEAM_ID)}
                      alt={getTeam(PLAYER_TEAM_ID).name}
                      className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg object-cover border border-amber-400/50 bg-zinc-900"
                      draggable={false}
                      onError={(e) => {
                        e.currentTarget.src = `${import.meta.env.BASE_URL}portraits/batter.jpg`;
                      }}
                    />
                    <div className="flex flex-col">
                      <span className="text-[10px] tracking-widest text-zinc-500 font-bold">
                        {gameState.playMode === 'season' ? getTeam(PLAYER_TEAM_ID).shortName : '客場（你）'}
                      </span>
                      <span className="text-2xl sm:text-4xl font-mono font-bold text-blue-400 tabular-nums">
                        {gameState.score.away}
                      </span>
                    </div>
                  </div>
                  <BaseDiamond bases={gameState.bases} />
                  <div className="flex items-center gap-2">
                    <div className="flex flex-col items-end">
                      <span className="text-[10px] tracking-widest text-zinc-500 font-bold">
                        {opponentTeam ? opponentTeam.shortName : '主場（電腦）'}
                      </span>
                      <span className="text-2xl sm:text-4xl font-mono font-bold text-red-400 tabular-nums">
                        {gameState.score.home}
                      </span>
                    </div>
                    <img
                      src={teamPortraitUrl(effectiveOpponentId)}
                      alt={getTeam(effectiveOpponentId).name}
                      className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg object-cover border border-red-400/50 bg-zinc-900"
                      draggable={false}
                      onError={(e) => {
                        e.currentTarget.src = `${import.meta.env.BASE_URL}portraits/pitcher.jpg`;
                      }}
                    />
                  </div>
                </div>
                {gameState.mode === 'playing' && (
                  <LineScoreTable
                    away={gameState.lineScore.away}
                    home={gameState.lineScore.home}
                    currentInning={gameState.inning}
                    halfInning={gameState.halfInning}
                  />
                )}
              </div>
            )}

            <div className="flex flex-col items-end gap-1.5">
              {gameState.mode === 'playing' && (
                <span
                  className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${
                    isPlayerBatting
                      ? 'bg-blue-500/20 border-blue-400/40 text-blue-200'
                      : 'bg-red-500/20 border-red-400/40 text-red-200'
                  }`}
                >
                  {isPlayerBatting ? '你的回合：打擊' : '你的回合：投球'}
                </span>
              )}
              <div className="flex items-center gap-2 bg-white/5 px-3 py-1 rounded-full border border-white/10">
                <span className="text-[11px] sm:text-xs font-bold text-zinc-300">
                  {gameState.playMode === 'derby'
                    ? `全壘打大賽 · ${DIFFICULTY_LABELS[gameState.difficulty]}`
                    : `${gameState.inning}/${gameState.inningsLength} 局 ${
                      gameState.halfInning === 0 ? '上' : '下'
                    } · ${DIFFICULTY_LABELS[gameState.difficulty]}${
                      opponentTeam ? ` · vs ${opponentTeam.pitcher.name}` : ''
                    }`}
                </span>
              </div>
              {opponentTeam && gameState.mode === 'playing' && isPlayerBatting && (
                <span className="text-[10px] font-bold text-amber-200/85 max-w-[11rem] text-right leading-snug">
                  {opponentTeam.pitcher.habit}
                </span>
              )}
              {gameState.playMode !== 'derby' && (
                <div className="flex flex-col items-end gap-0.5">
                  <CountRow
                    count={gameState.outs}
                    max={3}
                    activeClass="bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.6)]"
                    label="出局"
                  />
                  <CountRow
                    count={gameState.strikes}
                    max={3}
                    activeClass="bg-yellow-500 shadow-[0_0_8px_rgba(234,179,8,0.6)]"
                    label="好球"
                  />
                  <CountRow
                    count={gameState.balls}
                    max={4}
                    activeClass="bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.6)]"
                    label="壞球"
                  />
                </div>
              )}
              {/* Only reveal pitch type while the player is pitching — never spoil reads when batting. */}
              {gameState.mode === 'playing'
                && !isPlayerBatting
                && gameState.pitchType && (
                <span className="text-[10px] font-bold text-sky-200/90">
                  {PITCH_DEFS[gameState.pitchType].label}
                  {canSteer ? ' · 控球中' : ''}
                </span>
              )}
              {gameState.mode === 'playing' && isPlayerBatting && gameState.ballState === 'pitching' && (
                <span className="text-[10px] font-bold text-amber-200/80">
                  讀尾跡判斷球種
                </span>
              )}
            </div>
          </div>}

          <canvas
            ref={canvasRef}
            width={CANVAS_WIDTH}
            height={CANVAS_HEIGHT}
            className={`block w-full max-w-full h-auto ${gameState.mode === 'menu' ? 'absolute invisible' : ''}`}
          />

          {flash && gameState.mode === 'playing' && (
            <ScoreFlash
              text={flash.text}
              tone={flash.tone}
              flashKey={flash.key}
              onDone={() => setFlash(null)}
            />
          )}

          <AnimatePresence>
            {gameState.mode === 'menu' && (
              <section
                className="relative flex flex-col items-center z-20 p-4 sm:p-6 bg-cover bg-center"
                style={{
                  backgroundColor: '#09090b',
                  backgroundImage: [
                    'linear-gradient(rgba(9,9,11,0.82), rgba(9,9,11,0.92))',
                    `url(${import.meta.env.BASE_URL}menu-hero.jpg)`,
                  ].join(', '),
                }}
              >
                {/* 4-Team 3D Mascot Matchup Hero Badge */}
                <div className="flex items-center justify-center gap-2 sm:gap-3 mb-3 sm:mb-5 px-3 py-2 rounded-2xl bg-zinc-950/65 border border-white/10 shadow-xl">
                  {TEAMS.slice(0, 2).map((team) => (
                    <div key={team.id} className="flex flex-col items-center gap-1">
                      <img
                        src={teamPortraitUrl(team.id)}
                        alt={team.name}
                        className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl object-cover border-2 shadow-lg bg-zinc-900"
                        style={{ borderColor: team.accent }}
                        draggable={false}
                        onError={(e) => {
                          e.currentTarget.src = `${import.meta.env.BASE_URL}portraits/${team.id === PLAYER_TEAM_ID ? 'batter' : 'pitcher'}.jpg`;
                        }}
                      />
                      <span className="text-[10px] font-bold" style={{ color: team.accent }}>
                        {team.shortName}
                      </span>
                    </div>
                  ))}
                  <div className="flex flex-col items-center px-1">
                    <Trophy className="w-8 h-8 sm:w-10 sm:h-10 text-yellow-400 drop-shadow-[0_0_12px_rgba(250,204,21,0.5)]" />
                    <span className="text-[9px] font-mono font-bold text-amber-300/90 tracking-widest mt-0.5">
                      ALL-STAR
                    </span>
                  </div>
                  {TEAMS.slice(2).map((team) => (
                    <div key={team.id} className="flex flex-col items-center gap-1">
                      <img
                        src={teamPortraitUrl(team.id)}
                        alt={team.name}
                        className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl object-cover border-2 shadow-lg bg-zinc-900"
                        style={{ borderColor: team.accent }}
                        draggable={false}
                        onError={(e) => {
                          e.currentTarget.src = `${import.meta.env.BASE_URL}portraits/pitcher.jpg`;
                        }}
                      />
                      <span className="text-[10px] font-bold" style={{ color: team.accent }}>
                        {team.shortName}
                      </span>
                    </div>
                  ))}
                </div>
                <h1 className="text-4xl sm:text-6xl font-bold tracking-tighter mb-1 italic text-center">
                  玩具棒球
                </h1>
                <p className="text-zinc-400 mb-5 text-sm tracking-widest">
                  讀球 · 控球 · 打向空檔
                </p>

                {menuView === 'postseason' && <div className="cup-board">
                  <small>POSTSEASON　／　{DIFFICULTY_LABELS[gameState.difficulty]}</small>
                  <h2>季後賽</h2>
                  <p>決勝局從一出局、二壘有人開始。先攻再守，平手從兩出局、二壘有人延長再戰。每場勝利都會保存晉級進度。</p>
                  {ROUNDS.map((r,i) => {
                    const roundTeam = getTeam(r.team);
                    return (
                      <section key={r.team} style={{borderLeftColor:r.color}}>
                        <div className="flex items-center gap-2.5">
                          <img
                            src={teamPortraitUrl(roundTeam.id)}
                            alt={roundTeam.name}
                            className="w-10 h-10 rounded-xl object-cover border-2 shrink-0 bg-zinc-900"
                            style={{ borderColor: roundTeam.accent }}
                            draggable={false}
                            onError={(e) => {
                              e.currentTarget.src = `${import.meta.env.BASE_URL}portraits/pitcher.jpg`;
                            }}
                          />
                          <div className="min-w-0 flex-1">
                            <b>{r.name}　{roundTeam.name}</b>
                            <span className="ml-2">{savedStage > i ? '已勝出' : i === savedStage ? '下一戰' : '待晉級'}</span>
                            <p>{r.hint}</p>
                          </div>
                        </div>
                      </section>
                    );
                  })}
                  <p>每球出手前預判球系。猜中放寬擊球時機，猜錯縮小甜蜜點。投球時連投同系會被看穿。</p>
                  <button type="button" onClick={() => engineRef.current?.startSeries(savedStage % 3)}>
                    {savedStage === 3 ? '再拚冠軍' : savedStage ? '繼續挑戰' : '挑戰首戰'}
                  </button>
                  <button type="button" onClick={() => setMenuView('home')}>回主選單</button>
                </div>}

                {menuView === 'home' && (
                  <>
                    <button type="button" className="cup-entry" onClick={() => setMenuView('postseason')}>
                      <Trophy aria-hidden="true" /> 季後賽 <span>三場決勝局　›</span>
                    </button>
                    <button
                      ref={practiceEntryRef}
                      type="button"
                      onClick={() => setShowPractice(true)}
                      aria-describedby="toy-baseball-practice-description"
                      className="mb-5 w-full max-w-md shrink-0 rounded-2xl border border-amber-300/50 bg-amber-300 px-4 py-3 text-left text-zinc-950 transition hover:bg-amber-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-200 touch-manipulation"
                    >
                      <span className="flex items-center justify-between gap-3 text-lg font-extrabold">打擊節奏練習 <ChevronRight aria-hidden="true" className="size-5" /></span>
                      <span id="toy-baseball-practice-description" aria-hidden="true" className="mt-0.5 block text-xs font-semibold sm:text-sm">同樣的投球動作，兩種球速。比較進壘與揮棒時間。</span>
                    </button>
                    <div className="w-full max-w-md mb-4 grid grid-cols-3 gap-2">
                      {(['match', 'season', 'derby'] as PlayMode[]).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setMenuPlayMode(m)}
                          className={`flex flex-col items-center gap-2 p-3 sm:p-4 rounded-2xl border font-bold text-xs sm:text-sm transition-all min-h-[44px] ${
                            gameState.playMode === m
                              ? 'bg-yellow-500/15 border-yellow-400/50 text-yellow-200 shadow-[0_0_20px_rgba(234,179,8,0.15)]'
                              : 'bg-zinc-900/80 border-white/10 text-zinc-400 hover:border-white/20'
                          }`}
                        >
                          {m === 'match' ? (
                            <Target className="w-5 h-5 sm:w-6 sm:h-6" />
                          ) : (
                            <Trophy className="w-5 h-5 sm:w-6 sm:h-6" />
                          )}
                          {PLAY_MODE_LABELS[m]}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (gameState.playMode === 'season') {
                          if (season && season.phase !== 'complete') resumeSeasonHub();
                          else startNewSeason();
                        } else {
                          handleStart();
                        }
                      }}
                      className="group relative flex items-center gap-3 bg-white text-black mb-4 w-full max-w-md px-4 py-2.5 justify-center rounded-xl font-bold text-base hover:scale-105 transition-all active:scale-95 min-h-[52px]"
                    >
                      <Play aria-hidden="true" className="size-4 fill-current" />
                      {gameState.playMode === 'derby'
                        ? '開始大賽'
                        : gameState.playMode === 'season'
                          ? season && season.phase !== 'complete'
                            ? '續玩球季'
                            : '開打球季'
                          : '開始比賽'}
                      <div className="absolute -inset-1 bg-white/20 rounded-full blur opacity-0 group-hover:opacity-100 transition-opacity" />
                    </button>

                    {(gameState.playMode === 'match' || gameState.playMode === 'season') && (
                      <div className="w-full max-w-md mb-4">
                        <p className="text-[10px] tracking-widest text-zinc-500 font-bold text-center mb-2">
                          局數
                        </p>
                        <div className="flex gap-2 justify-center">
                          {INNINGS_OPTIONS.map((n) => (
                            <button
                              key={n}
                              type="button"
                              onClick={() => setMenuInnings(n)}
                              className={`flex-1 px-3 py-2.5 rounded-xl font-bold text-sm transition-all min-h-[44px] ${
                                gameState.inningsLength === n
                                  ? 'bg-emerald-500 text-white shadow-[0_0_15px_rgba(16,185,129,0.45)]'
                                  : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
                              }`}
                            >
                              {INNINGS_LABELS[n]}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="w-full max-w-md mb-4">
                      <p className="text-[10px] tracking-widest text-zinc-500 font-bold text-center mb-2">
                        難度
                      </p>
                      <div className="flex gap-2 justify-center">
                        {(['easy', 'normal', 'hard'] as Difficulty[]).map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => setMenuDifficulty(d)}
                            className={`flex-1 px-3 py-2.5 rounded-xl font-bold text-sm transition-all min-h-[44px] ${
                              gameState.difficulty === d
                                ? 'bg-blue-500 text-white shadow-[0_0_15px_rgba(59,130,246,0.5)]'
                                : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
                            }`}
                          >
                            {DIFFICULTY_LABELS[d]}
                          </button>
                        ))}
                      </div>
                      <p className="mt-2 text-center text-sm text-amber-300/90 font-medium">
                        {DIFFICULTY_BLURBS[gameState.difficulty]}
                      </p>
                    </div>

                    <div className="flex gap-2 mb-5 w-full max-w-md">
                      {(['right', 'left'] as const).map((hand) => (
                        <button
                          key={hand}
                          type="button"
                          onClick={() => {
                            engineRef.current!.state.handedness = hand;
                            setGameState({ ...engineRef.current!.state });
                          }}
                          className={`flex-1 py-2.5 rounded-xl font-bold transition-all min-h-[44px] ${
                            gameState.handedness === hand
                              ? 'bg-blue-500 text-white shadow-[0_0_15px_rgba(59,130,246,0.5)]'
                              : 'bg-zinc-800 text-zinc-500 hover:bg-zinc-700'
                          }`}
                        >
                          {hand === 'right' ? '右打' : '左打'}
                        </button>
                      ))}
                    </div>

                    <p className="text-zinc-500 text-xs mb-3 text-center max-w-sm leading-relaxed">
                      {gameState.playMode === 'derby'
                        ? `限 ${DERBY_SWINGS} 次揮擊，拚全壘打數。時機與方向決定落點。`
                        : gameState.playMode === 'season'
                          ? '四隊循環＋冠軍賽；具名投手配球傾向不同，球場外野深度有差。可中斷存檔。'
                          : `${INNINGS_LABELS[gameState.inningsLength]}正規賽。六種球路出手後可微調；往野手間的空檔打。`}
                    </p>

                    <p className="text-zinc-400 text-xs mb-5 text-center font-medium">
                      {gameState.playMode === 'derby'
                        ? `${DIFFICULTY_LABELS[gameState.difficulty]}最佳：全壘打 ${bests.derbyBestHrs} · 最遠 ${Math.round(bests.derbyBestDist)}`
                        : `${DIFFICULTY_LABELS[gameState.difficulty]}最佳：勝場 ${bests.matchWins} · 連勝 ${bests.matchWinStreak} · 最佳連勝 ${bests.matchBestWinStreak}${
                          bests.matchBestRuns > 0 ? ` · 勝場最高得分 ${bests.matchBestRuns}` : ''
                        }${
                          bests.matchBestInnings > 0
                            ? ` · 最長勝場 ${bests.matchBestInnings} 局`
                            : ''
                        }`}
                    </p>

                    <div className="flex flex-col sm:flex-row items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setShowFirstRun(true)}
                        className="px-4 py-3 rounded-2xl text-sm font-bold tracking-wider border border-white/15 text-zinc-300 hover:border-amber-400/50 hover:text-amber-200 transition-all min-h-[44px] touch-manipulation"
                      >
                        操作教學
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowLore(true)}
                        className="px-4 py-3 rounded-2xl text-sm font-bold tracking-wider border border-rose-400/40 bg-rose-950/60 text-rose-200 hover:border-rose-400/70 hover:bg-rose-900/60 transition-all min-h-[44px] touch-manipulation"
                        aria-label="文化源流與玩法圖鑑"
                      >
                        📜 文化源流與圖鑑
                      </button>
                    </div>

                    <div className="mt-5 w-full max-w-md">
                      <JuiceSettingsPanel compact className="text-zinc-200" />
                    </div>
                  </>
                )}

                {menuView === 'season' && (
                  <div className="w-full max-w-lg flex flex-col gap-3">
                    <h2 className="text-2xl sm:text-3xl font-bold text-center italic tracking-tight">
                      {seasonTitle()}
                    </h2>
                    <p className="text-zinc-400 text-xs text-center leading-relaxed">
                      你率領{getTeam(PLAYER_TEAM_ID).name}。循環賽後前二名爭冠；戰績會自動存檔。
                    </p>

                    {season ? (
                      <>
                        <div className="rounded-2xl border border-white/10 bg-zinc-950/70 overflow-hidden">
                          <table className="w-full text-xs sm:text-sm">
                            <thead>
                              <tr className="text-zinc-500 text-left">
                                <th className="px-3 py-2 font-bold">排名</th>
                                <th className="px-2 py-2 font-bold">球隊</th>
                                <th className="px-2 py-2 font-bold text-right">戰績</th>
                                <th className="px-3 py-2 font-bold text-right">得失</th>
                              </tr>
                            </thead>
                            <tbody>
                              {seasonStandings.map((row, i) => {
                                const team = getTeam(row.teamId);
                                const isYou = row.teamId === PLAYER_TEAM_ID;
                                return (
                                  <tr
                                    key={row.teamId}
                                    className={isYou ? 'bg-amber-500/10' : ''}
                                  >
                                    <td className="px-3 py-2 tabular-nums text-zinc-400">{i + 1}</td>
                                    <td className="px-2 py-2 font-bold" style={{ color: team.accent }}>
                                      <div className="flex items-center gap-2">
                                        <img
                                          src={teamPortraitUrl(team.id)}
                                          alt={team.name}
                                          className="w-6 h-6 rounded-lg object-cover border shrink-0 bg-zinc-900"
                                          style={{ borderColor: team.accent }}
                                          draggable={false}
                                          onError={(e) => {
                                            e.currentTarget.src = `${import.meta.env.BASE_URL}portraits/${isYou ? 'batter' : 'pitcher'}.jpg`;
                                          }}
                                        />
                                        <span>
                                          {team.shortName}
                                          {isYou ? '（你）' : ''}
                                        </span>
                                      </div>
                                    </td>
                                    <td className="px-2 py-2 text-right tabular-nums text-zinc-200">
                                      {recordLabel(row)}
                                    </td>
                                    <td className="px-3 py-2 text-right tabular-nums text-zinc-400">
                                      {row.runsFor}-{row.runsAgainst}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        {season.phase === 'complete' ? (
                          <p className="text-center text-amber-200 font-bold text-sm">
                            {season.championId === PLAYER_TEAM_ID
                              ? '你奪得玩具聯盟冠軍！'
                              : `冠軍：${getTeam(season.championId ?? PLAYER_TEAM_ID).name}`}
                          </p>
                        ) : nextSeasonGame ? (
                          (() => {
                            const opp = getTeam(
                              nextSeasonGame.homeId === PLAYER_TEAM_ID
                                ? nextSeasonGame.awayId
                                : nextSeasonGame.homeId,
                            );
                            return (
                              <div className="rounded-2xl border border-white/10 bg-zinc-900/80 p-3 sm:p-4 flex items-center gap-3.5">
                                <img
                                  src={teamPortraitUrl(opp.id)}
                                  alt={opp.name}
                                  className="w-16 h-16 rounded-2xl object-cover border-2 shrink-0 shadow-lg bg-zinc-950"
                                  style={{ borderColor: opp.accent }}
                                  draggable={false}
                                  onError={(e) => {
                                    e.currentTarget.src = `${import.meta.env.BASE_URL}portraits/pitcher.jpg`;
                                  }}
                                />
                                <div className="min-w-0 flex-1">
                                  <p className="text-[10px] tracking-widest text-zinc-500 font-bold mb-0.5">
                                    {nextSeasonGame.slot === 'finals' ? '冠軍賽' : '下一場'}
                                  </p>
                                  <p className="font-bold text-zinc-100 text-sm sm:text-base">
                                    vs <span style={{ color: opp.accent }}>{opp.name}</span>
                                  </p>
                                  <div className="mt-1.5 space-y-1 text-xs text-zinc-400 leading-relaxed">
                                    <p>
                                      投手 <span className="text-amber-200 font-bold">{opp.pitcher.name}</span>
                                      ：{opp.pitcher.habit}
                                    </p>
                                    <p>
                                      球場 <span className="text-emerald-200 font-bold">{opp.parkName}</span>
                                      ：{opp.park.blurb}
                                    </p>
                                  </div>
                                </div>
                              </div>
                            );
                          })()
                        ) : (
                          <p className="text-center text-zinc-400 text-sm">等待戰績結算…</p>
                        )}

                        <div className="flex flex-col sm:flex-row gap-2 justify-center">
                          {season.phase !== 'complete' && nextSeasonGame && (
                            <button
                              type="button"
                              onClick={playNextSeasonGame}
                              className="flex items-center justify-center gap-2 bg-white text-black px-8 py-3.5 rounded-full font-bold text-lg hover:scale-105 transition-all active:scale-95 min-h-[48px]"
                            >
                              <Play className="fill-current w-5 h-5" />
                              {nextSeasonGame.slot === 'finals' ? '打冠軍賽' : '開打'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setMenuView('home')}
                            className="px-4 py-3 rounded-2xl text-sm font-bold border border-white/15 text-zinc-300 hover:border-white/30 min-h-[44px]"
                          >
                            回模式選單
                          </button>
                          <button
                            type="button"
                            onClick={abandonSeason}
                            className="px-4 py-3 rounded-2xl text-sm font-bold border border-red-400/30 text-red-200/90 hover:border-red-400/60 min-h-[44px]"
                          >
                            {season.phase === 'complete' ? '開新球季' : '放棄球季'}
                          </button>
                        </div>
                        {season.phase === 'complete' && (
                          <button
                            type="button"
                            onClick={startNewSeason}
                            className="mx-auto flex items-center justify-center gap-2 bg-amber-400 text-zinc-950 px-8 py-3 rounded-full font-bold min-h-[48px]"
                          >
                            再開一季
                          </button>
                        )}
                      </>
                    ) : (
                      <div className="flex flex-col items-center gap-3">
                        <p className="text-zinc-400 text-sm text-center">尚未有進行中的球季。</p>
                        <button
                          type="button"
                          onClick={startNewSeason}
                          className="flex items-center gap-2 bg-white text-black px-8 py-3.5 rounded-full font-bold min-h-[48px]"
                        >
                          <Play className="fill-current" />
                          開打球季
                        </button>
                        <button
                          type="button"
                          onClick={() => setMenuView('home')}
                          className="px-4 py-3 rounded-2xl text-sm font-bold border border-white/15 text-zinc-300 min-h-[44px]"
                        >
                          回模式選單
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            {gameState.mode === 'gameOver' && (
              <ResultOverlay
                title={series ? seriesWon ? series.round === 2 ? '猛虎封王！' : ROUNDS[series.round].name+'勝利！' : ROUNDS[series.round].name+'惜敗' :
                  gameState.playMode === 'derby'
                    ? gameState.derbyHrs > 0
                      ? `轟出 ${gameState.derbyHrs} 支全壘打！`
                      : '沒有全壘打…再來一次！'
                    : gameState.score.away > gameState.score.home
                      ? gameState.playMode === 'season'
                        ? '本場勝利！'
                        : '你贏了！'
                      : gameState.score.away < gameState.score.home
                        ? gameState.playMode === 'season'
                          ? '本場敗北…'
                          : '電腦獲勝'
                        : '平手'
                }
                variant={
                  gameState.playMode === 'derby'
                    ? gameState.derbyHrs > 0
                      ? 'win'
                      : 'neutral'
                    : gameState.score.away > gameState.score.home
                      ? 'win'
                      : gameState.score.away < gameState.score.home
                        ? 'lose'
                        : 'neutral'
                }
                stats={series ? [
                  {label:'猛虎',value:gameState.score.away},
                  {label:opponentTeam?.name ?? '對手',value:gameState.score.home},
                  {label:'猜中球系',value:series.correct+' / '+series.calls},
                  {label:'延長局',value:series.extra},
                ] :
                  gameState.playMode === 'derby'
                    ? [
                        { label: '全壘打', value: gameState.derbyHrs },
                        { label: '最遠距離', value: Math.round(gameState.derbyBestDist) },
                        { label: '最佳全壘打', value: bests.derbyBestHrs },
                        { label: '最佳最遠', value: Math.round(bests.derbyBestDist) },
                        { label: '難度', value: DIFFICULTY_LABELS[gameState.difficulty] },
                      ]
                    : [
                        {
                          label: gameState.playMode === 'season'
                            ? getTeam(PLAYER_TEAM_ID).shortName
                            : '客隊（你）',
                          value: gameState.score.away,
                        },
                        {
                          label: opponentTeam?.shortName ?? '主隊（電腦）',
                          value: gameState.score.home,
                        },
                        { label: '局數', value: gameState.inningsLength },
                        { label: '勝場', value: bests.matchWins },
                        { label: '連勝', value: bests.matchWinStreak },
                        { label: '難度', value: DIFFICULTY_LABELS[gameState.difficulty] },
                      ]
                }
                onPrimary={handleRematch}
                primaryLabel={series ? seriesWon ? series.round === 2 ? '再拚冠軍' : '下一戰' : '重新挑戰' : gameState.playMode === 'season' ? '回戰績表 (Space / Enter / R)' : '再玩一局 (Space / Enter / R)'}
                onSecondary={handleReset}
                secondaryLabel="回到主選單"
              />
            )}
          </AnimatePresence>
        </div>

        {gameState.mode === 'playing' && (
          <motion.div
            initial={{ y: 12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            className="w-full flex flex-col gap-2"
          >
            {series && <div className="cup-duel">
              {isPlayerBatting ? <>
                <p>{series.read && gameState.pitchType
                  ? PITCH_DEFS[gameState.pitchType].label+' · '+(series.read === 'watch' ? '穩定揮擊' : family(gameState.pitchType) === series.read ? '猜中！擊球時機放寬' : '被騙了，等球進壘')
                  : series.read ? READS[series.read]+' · 投手準備中' : series.counter ? '對手正在調整，可能改投'+(series.counter === 'heat' ? '變化系' : '速球系') : ROUNDS[series.round].hint}</p>
                <div>{(Object.keys(READS) as Read[]).map((key,i) => <button type="button" key={key}
                  disabled={!canBunt || !!series.read} aria-pressed={series.read === key}
                  onClick={() => engineRef.current?.callPitch(key)}>{i+1}　{READS[key]}</button>)}</div>
                <small>速球系含速球和伸卡，其餘為變化系。按 1、2、3 或點選後投球。</small>
              </> : <p>{series.last
                ? '上球 '+PITCH_DEFS[series.last].label+'　·　'+(family(gameState.selectedPitchType) === family(series.last) ? '同系連投容易被看穿' : '換球系擾亂打者')
                : '投手上場　·　交替速球系和變化系，擾亂打者'}</p>}
            </div>}
            {isPlayerBatting && (
              <div className="flex h-7 items-center justify-center gap-3 text-sm font-semibold text-zinc-200" role="status" data-testid="match-swing">
                {gameState.swingFeedback && gameState.ballState !== 'pitching' ? (
                  <>
                    <span aria-hidden="true" className="flex w-24 gap-1">
                      {(['早', '準', '晚'] as const).map((zone) => (
                        <span key={zone} className={`h-2 flex-1 rounded-full ${zone === gameState.swingFeedback
                          ? zone === '準' ? 'bg-teal-300' : 'bg-amber-300'
                          : 'bg-zinc-600'}`} />
                      ))}
                    </span>
                    {gameState.swingFeedback === '準' ? '出棒正好' :
                      gameState.swingFeedback === '早' ? '偏早 · 再等一下' : '偏晚 · 提早出棒'}
                  </>
                ) : gameState.swingFeedback ? '已揮棒' : waitingForCpuPitch ? '投手準備中'
                  : gameState.ballState === 'pitching' ? '球近本壘時揮棒'
                  : gameState.resultText ? '未揮棒' : '打擊 · 空白鍵或點揮棒'}
              </div>
            )}

            {isPlayerBatting ? (
              <>
                <div className="hidden md:flex items-center justify-center gap-3 bg-zinc-900/80 border border-white/10 rounded-2xl px-4 py-2">
                  <div className="flex items-center gap-2">
                    <kbd className="bg-zinc-800 px-2.5 py-1 rounded-md font-mono text-xs border border-white/10">
                      空白鍵
                    </kbd>
                    <span className="text-sm font-bold text-zinc-300">揮棒（球近本壘）</span>
                  </div>
                  <div className="w-px h-4 bg-white/10" />
                  <div className="flex items-center gap-2">
                    <kbd className="bg-zinc-800 px-2.5 py-1 rounded-md font-mono text-xs border border-white/10">
                      ← →
                    </kbd>
                    <span className="text-sm font-bold text-zinc-300">打向空檔</span>
                  </div>
                </div>

                {/* Swing Mode Toggle Strip + Compact Mojo Gauge */}
                <div className="flex flex-wrap items-center justify-center gap-2 w-full max-w-xl mx-auto">
                  <div className="flex items-center gap-1.5 flex-1 min-w-[240px]">
                    {(
                      [
                        {
                          id: 'normal' as SwingMode,
                          label: '標準',
                          activeClass: 'bg-zinc-700/80 border-zinc-300/60 text-white shadow-sm',
                        },
                        {
                          id: 'power' as SwingMode,
                          label: '🔥 強力豪打 Shift',
                          activeClass:
                            'bg-orange-500/25 border-orange-400 text-orange-100 shadow-[0_0_12px_rgba(249,115,22,0.35)]',
                        },
                        {
                          id: 'contact' as SwingMode,
                          label: '🎯 巧打護球 C',
                          activeClass:
                            'bg-cyan-500/25 border-cyan-400 text-cyan-100 shadow-[0_0_12px_rgba(34,211,238,0.3)]',
                        },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={gameState.swingMode === opt.id}
                        onClick={() => handleSetSwingMode(opt.id)}
                        className={`flex-1 min-h-[40px] px-2.5 py-1.5 rounded-xl font-bold text-xs border transition-all touch-manipulation ${
                          gameState.swingMode === opt.id
                            ? opt.activeClass
                            : 'bg-zinc-900/80 border-white/10 text-zinc-400 hover:border-white/25 hover:text-zinc-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <div
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-mono ${
                      gameState.mojo.onFire
                        ? 'bg-amber-500/20 border-amber-400/70 text-amber-200 on-fire-glow'
                        : 'bg-zinc-900/80 border-white/10 text-zinc-300'
                    }`}
                  >
                    <Flame className={`w-3.5 h-3.5 ${gameState.mojo.onFire ? 'text-amber-400 animate-bounce' : 'text-orange-400'}`} />
                    <span className="font-bold text-[11px]">
                      {gameState.mojo.onFire ? '🔥 ON FIRE!' : '氣勢'}
                    </span>
                    <div className="w-16 h-2 rounded-full bg-zinc-800 overflow-hidden border border-white/10">
                      <div
                        className="mojo-meter-fill h-full rounded-full bg-gradient-to-r from-amber-400 via-orange-400 to-rose-400 transition-all duration-300"
                        style={{ width: `${mojoPct}%` }}
                      />
                    </div>
                    <span className="tabular-nums text-[11px]">{mojoPct}%</span>
                  </div>
                </div>

                {/* Direction + Bunt + Swing on one row */}
                <div className="flex justify-center items-stretch gap-1.5 sm:gap-2 w-full max-w-md mx-auto">
                  {(['left', 'center', 'right'] as const).map((dir) => (
                    <button
                      key={dir}
                      type="button"
                      onClick={() => setSwingDirection(dir)}
                      aria-pressed={gameState.swingDir === dir}
                      className={`flex-1 min-h-[48px] rounded-xl font-bold text-xs sm:text-sm transition-all touch-manipulation ${
                        gameState.swingDir === dir
                          ? 'bg-blue-500/25 border border-blue-400/50 text-blue-200'
                          : 'bg-zinc-800 border border-white/10 text-zinc-400'
                      }`}
                    >
                      {dir === 'left' ? '← 拉' : dir === 'center' ? '中' : '推 →'}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={!canBunt}
                    aria-pressed={gameState.isBunting}
                    onClick={handleToggleBunt}
                    className={`min-h-[48px] px-3 rounded-xl font-bold text-xs sm:text-sm border transition-all touch-manipulation ${
                      !canBunt
                        ? 'bg-zinc-900/40 border-white/5 text-zinc-600 cursor-not-allowed'
                        : gameState.isBunting
                          ? 'bg-amber-500/30 border-amber-400 text-amber-200 ring-1 ring-amber-400'
                          : 'bg-zinc-800 border-white/10 text-zinc-300 hover:text-amber-200'
                    }`}
                  >
                    {gameState.isBunting ? '短打中' : '短打'}
                  </button>
                  <TouchButton label="揮棒" ariaLabel="揮棒" accent onPress={handleBattingSwing} />
                </div>
              </>
            ) : (
              <>
                {/* Pitcher Stamina + Mojo + Accuracy Meter Readout */}
                <div className="flex flex-wrap items-center justify-center gap-2.5 w-full max-w-md mx-auto bg-zinc-900/85 border border-white/10 rounded-2xl px-3.5 py-2 text-xs">
                  <div className="flex items-center gap-2 flex-1 min-w-[140px]">
                    <span className={`font-bold text-[11px] shrink-0 ${pitchStamina.tired ? 'text-rose-300' : 'text-emerald-300'}`}>
                      體力 {pitchStamina.staminaPct}%
                    </span>
                    <div className="flex-1 h-2 rounded-full bg-zinc-800 overflow-hidden border border-white/10">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          pitchStamina.tired
                            ? 'bg-gradient-to-r from-rose-500 to-amber-500'
                            : 'bg-gradient-to-r from-emerald-400 to-teal-400'
                        }`}
                        style={{ width: `${pitchStamina.staminaPct}%` }}
                      />
                    </div>
                    <span className="font-mono text-[10px] text-zinc-400 shrink-0">
                      {gameState.pitchCount}球
                    </span>
                  </div>
                  <div className="w-px h-4 bg-white/10 hidden sm:block" />
                  <div className="flex items-center gap-1.5">
                    <Flame className={`w-3.5 h-3.5 ${gameState.mojo.onFire ? 'text-amber-400 animate-bounce' : 'text-orange-400'}`} />
                    <span className="font-bold text-[11px] text-amber-200">
                      {gameState.mojo.onFire ? 'ON FIRE' : `氣勢 ${mojoPct}%`}
                    </span>
                  </div>
                  {gameState.lastPitchMeterLabel && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        gameState.lastPitchMeterLabel.includes('極限')
                          ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                          : gameState.lastPitchMeterLabel.includes('失投')
                            ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                            : 'bg-sky-500/20 border-sky-400/40 text-sky-200'
                      }`}
                    >
                      {gameState.lastPitchMeterLabel}
                    </span>
                  )}
                </div>

                {canSteer ? (
                  <div className="flex justify-center gap-3">
                    <button
                      type="button"
                      onPointerDown={() => engineRef.current?.setSteerDir(-1)}
                      onPointerUp={() => engineRef.current?.setSteerDir(0)}
                      onPointerCancel={() => engineRef.current?.setSteerDir(0)}
                      onPointerLeave={() => engineRef.current?.setSteerDir(0)}
                      className="flex-1 max-w-[160px] min-h-[48px] rounded-xl font-bold bg-sky-600/30 border border-sky-400/50 text-sky-100 touch-manipulation"
                    >
                      <ChevronLeft className="inline w-5 h-5" /> 控球左
                    </button>
                    <button
                      type="button"
                      onPointerDown={() => engineRef.current?.setSteerDir(1)}
                      onPointerUp={() => engineRef.current?.setSteerDir(0)}
                      onPointerCancel={() => engineRef.current?.setSteerDir(0)}
                      onPointerLeave={() => engineRef.current?.setSteerDir(0)}
                      className="flex-1 max-w-[160px] min-h-[48px] rounded-xl font-bold bg-sky-600/30 border border-sky-400/50 text-sky-100 touch-manipulation"
                    >
                      控球右 <ChevronRight className="inline w-5 h-5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <p className="text-center text-xs text-zinc-400">
                      {canPitch
                        ? '瞄準投手丘旁綠區節奏條，按 Space 或點進壘點出手！出手後可左右微調'
                        : '球進行中…'}
                    </p>
                    <div className="grid grid-cols-3 gap-2 w-full max-w-md mx-auto">
                      {PITCH_TYPES.map((type) => {
                        const def = PITCH_DEFS[type];
                        const selected = gameState.selectedPitchType === type;
                        return (
                          <button
                            key={type}
                            type="button"
                            disabled={!canPitch}
                            onClick={() => engineRef.current?.setSelectedPitchType(type)}
                            className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] p-2 rounded-xl border transition-all touch-manipulation ${
                              !canPitch
                                ? 'bg-zinc-900/60 border-white/5 opacity-40 cursor-not-allowed'
                                : selected
                                  ? 'bg-sky-600/30 border-sky-400/50 text-sky-100'
                                  : 'bg-zinc-800 border-white/10 hover:border-white/25 text-zinc-300'
                            }`}
                          >
                            <span className="text-sm font-bold">{def.shortLabel}</span>
                            <span className="text-[10px] font-bold opacity-80">{def.label}</span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="grid grid-cols-3 gap-2 w-full max-w-md mx-auto">
                      {(
                        [
                          { loc: 'left' as PitchLoc, label: '投左' },
                          { loc: 'center' as PitchLoc, label: '投中' },
                          { loc: 'right' as PitchLoc, label: '投右' },
                        ] as const
                      ).map(({ loc, label }) => (
                        <button
                          key={loc}
                          type="button"
                          disabled={!canPitch}
                          onClick={() => throwSelected(loc)}
                          className={`min-h-[48px] rounded-xl font-bold text-sm border transition-all touch-manipulation ${
                            canPitch
                              ? 'bg-emerald-700/40 border-emerald-400/40 text-emerald-100 hover:bg-emerald-600/50 active:scale-95'
                              : 'bg-zinc-900/60 border-white/5 opacity-40 cursor-not-allowed'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </>
            )}
          </motion.div>
        )}

        {gameState.mode === 'playing' && (
          <TacticalHudBar
            isPlayerBatting={isPlayerBatting}
            pitchTelemetry={gameState.pitchTelemetry}
            hitTelemetry={gameState.hitTelemetry}
            strikeZonePitches={gameState.strikeZonePitches}
            currentPitch={gameState.currentStrikeZonePitch}
            activePitchType={gameState.pitchType}
            pitcherProfile={opponentTeam?.pitcher ?? null}
            defenseAlignment={gameState.defenseAlignment}
            bases={gameState.bases}
            outs={gameState.outs}
            strikes={gameState.strikes}
            balls={gameState.balls}
            parkFenceDist={gameState.parkFenceDist}
            parkGapMul={gameState.parkGapMul}
            parkName={opponentTeam?.parkName}
            isBunting={gameState.isBunting}
            onToggleBunt={handleToggleBunt}
            canBunt={canBunt}
            stealAttempt={gameState.stealAttempt}
            onTriggerSteal={handleTriggerSteal}
            canSteal={canSteal}
            swingMode={gameState.swingMode}
            onSetSwingMode={handleSetSwingMode}
            announcerText={gameState.announcerText}
            mojoValue={gameState.mojo.value}
            isOnFire={gameState.mojo.onFire}
            opponentTeamId={effectiveOpponentId}
          />
        )}

        {gameState.mode !== 'playing' && (
          <div className="text-zinc-500 text-xs flex flex-wrap gap-4 sm:gap-8 font-medium justify-center">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-blue-500" />
              <span>打擊方（客場）</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-red-500" />
              <span>投球方（主場）</span>
            </div>
          </div>
        )}
      </div>

      {/* Right Wing (Dossier) on desktop */}
      <div className="hidden lg:block shrink-0 sticky top-4">
        <DossierWing
          pitcherProfile={opponentTeam?.pitcher ?? null}
          defenseAlignment={gameState.defenseAlignment}
          bases={gameState.bases}
          outs={gameState.outs}
          strikes={gameState.strikes}
          balls={gameState.balls}
          parkFenceDist={gameState.parkFenceDist}
          parkGapMul={gameState.parkGapMul}
          parkName={opponentTeam?.parkName}
          isBunting={gameState.isBunting}
          onToggleBunt={handleToggleBunt}
          canBunt={canBunt}
          stealAttempt={gameState.stealAttempt}
          onTriggerSteal={handleTriggerSteal}
          canSteal={canSteal}
          isPlayerBatting={isPlayerBatting}
          opponentTeamId={effectiveOpponentId}
        />
      </div>
    </div>
  </div>
</div>
  );
}
