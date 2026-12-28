/**
 * Puyo Puyo loop: vs CPU / local 2P / mission ladder / daily puzzle /
 * chain tutorial / free practice / star-unlock board themes.
 * Plain script (no bundler) so the page runs from file:// as well as the dev server.
 */
(function (global) {
  'use strict';

  var L = global.PuyoLogic;
  var R_ROSTER = global.PuyoRoster || null;
  var F = global.PuyoFever || null;
  var T = global.PuyoTactics;
  var M = global.PuyoMissions;
  var D = global.PuyoDaily;
  var R = global.PuyoRender;
  var A = global.PuyoAudio;
  var J = global.PuyoJuice;
  var prefersReducedMotion = !!(
    global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  var CELL = 40;
  var PREVIEW_CELL = 26;
  var LOCK_DELAY = 480;
  var LOCK_RESET_CAP = (R_ROSTER && R_ROSTER.LOCK_RESET_CAP) || (L && L.LOCK_RESET_CAP) || 10;
  var TIME_ATTACK_SEC = (R_ROSTER && R_ROSTER.TIME_ATTACK_SEC) || 120;
  var FEVER_MAX_ORBS = (F && F.FEVER_MAX_ORBS) || 7;
  var FEVER_BASE_SEC = (F && F.FEVER_BASE_SEC) || 15;
  var FEVER_EXTEND_SEC = (F && F.FEVER_EXTEND_SEC) || 2.0;
  var FEVER_DAMAGE_MULT = (F && F.FEVER_DAMAGE_MULT) || 1.35;
  var LAND_BOUNCE_MS = 220;
  var POP_DURATION = 430;
  var SETTLE_BASE = 70;
  var SETTLE_PER_ROW = 24;
  var SETTLE_MAX = 250;
  var SOFT_DROP_INTERVAL = 34;
  var DAS_DELAY = 170;
  var DAS_REPEAT = 55;
  var BASE_INTERVAL = 820;
  var MIN_INTERVAL = 110;
  var PUYOS_PER_LEVEL = 30;
  var GARBAGE_RATE = L.GARBAGE_RATE || 70;
  var QUEUE_SIZE = L.QUEUE_LOOKAHEAD_SIZE || 3;
  var PREVIEW_VISIBLE_COUNT = 2;
  var ASYNC_FRAME_BUDGET_MS = 5;

  var FALLBACK_CHARACTERS = [
    {
      id: 'amit',
      name: '阿米特',
      title: '見習魔導士',
      role: '平衡速攻',
      portrait: './art/characters/player-amit.jpg',
      accent: '#ff6b4a',
      glow: 'rgba(255, 107, 74, 0.55)',
      passiveLabel: '熾焰反擊',
      passiveDesc: '相殺對手垃圾時 Fever 充能加倍（每次 +2 珠），均衡攻守。',
      feverChargeBonus: 1,
      feverTimeBonusSec: 0,
      feverStartChain: 3,
      chainBonusMult: 1.0,
      garbageCapDelta: 0,
      allClearBonusGarbage: 30,
      hasPurifySkill: false,
      purifyChargeGoal: 0,
      feverDoubleRate: 0.45,
      spells: ['火花！', '星焰衝擊！', '烈日旋風！', '炎龍爆裂！', '赤紅星辰雨！', '大赤焰神諭！', '創世烈陽・終焉爆炎！'],
    },
    {
      id: 'witch',
      name: '星詠魔女',
      title: '星穹觀測者',
      role: '連鎖爆發',
      portrait: './art/characters/cpu-witch.jpg',
      accent: '#b47aff',
      glow: 'rgba(180, 122, 255, 0.55)',
      passiveLabel: '星軌增幅',
      passiveDesc: '4 連鎖以上火力與分數 +15%，Fever 初始時間額外 +2 秒（17秒）。',
      feverChargeBonus: 0,
      feverTimeBonusSec: 2,
      feverStartChain: 3,
      chainBonusMult: 1.15,
      garbageCapDelta: 0,
      allClearBonusGarbage: 30,
      hasPurifySkill: false,
      purifyChargeGoal: 0,
      feverDoubleRate: 0.52,
      spells: ['星塵！', '月光折射！', '星軌共鳴！', '彗星流星陣！', '銀河詠嘆調！', '星穹審判！', '十二星座・終極星爆！'],
    },
    {
      id: 'alchemist',
      name: '煉金技師',
      title: '以太工坊長',
      role: '控場防禦',
      portrait: './art/characters/player-alchemist.jpg',
      accent: '#39d99c',
      glow: 'rgba(57, 217, 156, 0.55)',
      passiveLabel: '淨化光柱',
      passiveDesc: '單回合受垃圾上限 -4；每 3 次消除/相殺充能「淨化光柱」(按 C 清頂排垃圾或轉色)。',
      feverChargeBonus: 0,
      feverTimeBonusSec: 1,
      feverStartChain: 3,
      chainBonusMult: 1.0,
      garbageCapDelta: -4,
      allClearBonusGarbage: 30,
      hasPurifySkill: true,
      purifyChargeGoal: 3,
      feverDoubleRate: 0.42,
      spells: ['調和！', '鍊成震波！', '賢者結晶！', '以太共鳴！', '黃金律動！', '真理之門！', '賢者之石・萬象重構！'],
    },
    {
      id: 'darklord',
      name: '深淵魔王',
      title: '冥穹支配者',
      role: '高壓強攻',
      portrait: './art/characters/cpu-dark-lord.jpg',
      accent: '#ff3b7c',
      glow: 'rgba(255, 59, 124, 0.58)',
      passiveLabel: '深淵威壓',
      passiveDesc: 'Fever 直接從 4 連鎖殘局起跳且同色雙珠率極高；全消蓄能額外 +6 顆垃圾。',
      feverChargeBonus: 0,
      feverTimeBonusSec: 0,
      feverStartChain: 4,
      chainBonusMult: 1.05,
      garbageCapDelta: 0,
      allClearBonusGarbage: 36,
      hasPurifySkill: false,
      purifyChargeGoal: 0,
      feverDoubleRate: 0.72,
      spells: ['影蝕！', '暗黑波動！', '深淵裂隙！', '冥界雷鳴！', '虛空吞噬！', '黑洞審判！', '深淵終焉・滅世魔導！'],
    },
  ];

  var FALLBACK_ARCADE_STAGES = [
    { stage: 1, opponentId: 'amit', difficulty: 'normal', title: '第 1 戰 · 學院切磋', quote: '先來一場爽快的連鎖熱身吧！' },
    { stage: 2, opponentId: 'alchemist', difficulty: 'hard', title: '第 2 戰 · 工坊攻防', quote: '我的煉金護壁可沒那麼容易突破。' },
    { stage: 3, opponentId: 'witch', difficulty: 'master', title: '第 3 戰 · 星穹試煉', quote: '你能接住星軌編織的大連鎖嗎？' },
    { stage: 4, opponentId: 'darklord', difficulty: 'nightmare', title: '最終戰 · 深淵王座', quote: '讓我見識足以震撼深淵的魔導連鎖！' },
  ];

  function getCharacter(id) {
    if (R_ROSTER && typeof R_ROSTER.byId === 'function') return R_ROSTER.byId(id);
    for (var i = 0; i < FALLBACK_CHARACTERS.length; i += 1) {
      if (FALLBACK_CHARACTERS[i].id === id) return FALLBACK_CHARACTERS[i];
    }
    return FALLBACK_CHARACTERS[0];
  }

  function getSpell(charId, chain) {
    if (R_ROSTER && typeof R_ROSTER.spellFor === 'function') return R_ROSTER.spellFor(charId, chain);
    var c = getCharacter(charId);
    var list = (c && c.spells) || [];
    if (!list.length) return (chain || 1) + ' 連鎖！';
    var idx = Math.max(0, Math.min(list.length - 1, (chain | 0) - 1));
    return list[idx];
  }

  function getArcadeStages() {
    if (R_ROSTER && Array.isArray(R_ROSTER.ARCADE_STAGES) && R_ROSTER.ARCADE_STAGES.length) {
      return R_ROSTER.ARCADE_STAGES;
    }
    return FALLBACK_ARCADE_STAGES;
  }

  function rateArcade(totalSec, bestChain) {
    if (R_ROSTER && typeof R_ROSTER.rateArcadeRank === 'function') {
      return R_ROSTER.rateArcadeRank(totalSec, bestChain);
    }
    if (bestChain >= 5 || totalSec <= 240) return 'S';
    if (bestChain >= 3 || totalSec <= 420) return 'A';
    return 'B';
  }

  function safeAudio(methodName, arg) {
    if (A && typeof A[methodName] === 'function') {
      A[methodName](arg);
    }
  }

  // Hard+ deepen lookahead; Master/Nightmare chunk search so the UI stays responsive.
  var DIFFICULTY_PRESETS = {
    easy: {
      label: '簡單',
      lookahead: 1,
      cpuMin: 140,
      cpuMax: 230,
      futureWeight: 0,
      attackWeight: 0.75,
      setupWeight: 0.15,
      weakPopPenalty: 0,
      buildBias: 0,
      garbageDropCap: 6,
      noise: 90,
      allClearBonus: 200,
      flatnessWeight: 0,
      counterWeight: 0.2,
      triggerWeight: 0.1,
      asyncPlan: false,
      planBatch: 8,
    },
    normal: {
      label: '普通',
      lookahead: 2,
      cpuMin: 90,
      cpuMax: 160,
      futureWeight: 0.4,
      attackWeight: 1,
      setupWeight: 0.55,
      weakPopPenalty: 80,
      buildBias: 0.25,
      garbageDropCap: 12,
      noise: 18,
      allClearBonus: 400,
      flatnessWeight: 4,
      counterWeight: 0.55,
      triggerWeight: 0.35,
      asyncPlan: false,
      planBatch: 8,
    },
    hard: {
      label: '困難',
      lookahead: 3,
      cpuMin: 40,
      cpuMax: 85,
      futureWeight: 0.82,
      attackWeight: 1.45,
      setupWeight: 1.5,
      weakPopPenalty: 300,
      buildBias: 1.0,
      garbageDropCap: 18,
      noise: 0,
      allClearBonus: 800,
      flatnessWeight: 12,
      counterWeight: 1.05,
      triggerWeight: 0.85,
      asyncPlan: true,
      planBatch: 5,
    },
    master: {
      label: '達人',
      lookahead: 4,
      cpuMin: 22,
      cpuMax: 48,
      futureWeight: 0.92,
      attackWeight: 1.65,
      setupWeight: 1.85,
      weakPopPenalty: 360,
      buildBias: 1.25,
      garbageDropCap: 24,
      noise: 0,
      allClearBonus: 1200,
      flatnessWeight: 18,
      counterWeight: 1.35,
      triggerWeight: 1.15,
      asyncPlan: true,
      planBatch: 4,
    },
    nightmare: {
      label: '惡夢',
      lookahead: 4,
      cpuMin: 16,
      cpuMax: 36,
      futureWeight: 0.96,
      attackWeight: 1.85,
      setupWeight: 2.05,
      weakPopPenalty: 420,
      buildBias: 1.4,
      garbageDropCap: 30,
      noise: 0,
      allClearBonus: 1500,
      flatnessWeight: 22,
      counterWeight: 1.7,
      triggerWeight: 1.45,
      asyncPlan: true,
      planBatch: 3,
    },
  };

  var ui = {
    matchStatus: document.getElementById('match-status'),
    careerStats: document.getElementById('career-stats'),
    modeBadge: document.getElementById('mode-badge'),
    marginBadge: document.getElementById('margin-badge'),
    damageRateTag: document.getElementById('damage-rate-tag'),
    touchUndoButton: document.getElementById('touch-undo'),
    modeSelect: document.getElementById('match-mode'),
    difficultyField: document.getElementById('difficulty-field'),
    missionField: document.getElementById('mission-field'),
    missionSelect: document.getElementById('mission-select'),
    themeField: document.getElementById('theme-field'),
    themeSelect: document.getElementById('board-theme'),
    questPanel: document.getElementById('quest-panel'),
    questTitle: document.getElementById('quest-title'),
    questProgress: document.getElementById('quest-progress'),
    questBlurb: document.getElementById('quest-blurb'),
    questHintBtn: document.getElementById('btn-quest-hint'),
    questSkipBtn: document.getElementById('btn-quest-skip'),
    dailyShareBtn: document.getElementById('btn-daily-share'),
    dailyMeta: document.getElementById('daily-meta'),
    versusLayout: document.getElementById('versus-layout'),
    playerCardP2: document.getElementById('player-card-p2'),
    overlay: document.getElementById('result-overlay'),
    resultTitle: document.getElementById('result-title'),
    resultSummary: document.getElementById('result-summary'),
    resultP1Score: document.getElementById('result-p1-score'),
    resultP1Chain: document.getElementById('result-p1-chain'),
    resultP2Label: document.getElementById('result-p2-label'),
    resultP2Score: document.getElementById('result-p2-score'),
    resultP2ChainLabel: document.getElementById('result-p2-chain-label'),
    resultP2Chain: document.getElementById('result-p2-chain'),
    resultCareer: document.getElementById('result-career'),
    resultNext: document.getElementById('result-next'),
    pauseButton: document.getElementById('btn-pause'),
    pauseLabel: document.getElementById('btn-pause-label'),
    muteButton: document.getElementById('btn-mute'),
    undoButton: document.getElementById('btn-undo'),
    hintButton: document.getElementById('btn-hint'),
    colorSelect: document.getElementById('color-count'),
    difficultySelect: document.getElementById('cpu-difficulty'),
    p1Card: document.getElementById('player-card-p1'),
    p1Avatar: document.getElementById('p1-avatar'),
    p1Title: document.getElementById('p1-title'),
    p1SkillBtn: document.getElementById('p1-skill-btn'),
    p1SkillCharge: document.getElementById('p1-skill-charge'),
    p2Card: document.getElementById('player-card-p2'),
    p2Avatar: document.getElementById('p2-avatar'),
    p2Title: document.getElementById('p2-title'),
    p2Badge: document.getElementById('p2-badge'),
    p2ControlsList: document.getElementById('p2-controls-list'),
    rosterBar: document.getElementById('character-roster-bar'),
    charPassiveStrip: document.getElementById('char-passive-strip'),
    arcadeTowerStrip: document.getElementById('arcade-tower-strip'),
    timeattackBanner: document.getElementById('timeattack-banner'),
    taClock: document.getElementById('ta-clock'),
    taBest: document.getElementById('ta-best'),
    radarWing: document.getElementById('arcade-radar-wing'),
    radarCleanBtn: document.getElementById('btn-radar-clean'),
    radarCleanNotice: document.getElementById('radar-clean-notice'),
    offsetClashStage: document.getElementById('offset-clash-stage'),
    offsetCallout: document.getElementById('offset-callout'),
  };

  var UNDO_LIMIT = 40;
  var HINT_MS = 3800;
  var undoStack = [];
  var turnStart = null;
  var hintCells = null;
  var hintUntil = 0;
  var selectedCharId = 'amit';
  var competitiveClean = false;
  var offsetCalloutTimer = null;

  var career = L.mergeStats(null);

  var players = [
    createPlayerHandle('p1', '1P', false),
    createPlayerHandle('p2', 'CPU', true),
  ];

  var match = {
    mode: 'cpu',
    paused: false,
    over: false,
    winner: null,
    loser: null,
    difficulty: DIFFICULTY_PRESETS.normal,
    quest: null,
    tutorialIndex: 0,
    movesLeft: 0,
    timeLeftMs: 0,
    timeLimitSec: 0,
    elapsedMs: 0,
    lastMarginRate: GARBAGE_RATE,
    lastMarginActive: false,
    lastChainPulse: 0,
    seed: 0,
    sharedQueue: [],
    sharedRng: null,
    sharedColorCount: 4,
    arcadeStageIndex: 0,
    arcadeTotalElapsedMs: 0,
    arcadeBestMaxChain: 0,
  };

  var keysDown = {};
  var das = [
    { direction: 0, timer: 0 },
    { direction: 0, timer: 0 },
  ];
  var lastFrame = 0;

  function createPlayerHandle(prefix, label, isCpu) {
    return {
      prefix: prefix,
      label: label,
      isCpu: isCpu,
      charId: prefix === 'p1' ? 'amit' : 'witch',
      card: document.getElementById('player-card-' + prefix),
      field: document.getElementById(prefix + '-field'),
      fieldCtx: document.getElementById(prefix + '-field').getContext('2d'),
      next: document.getElementById(prefix + '-next'),
      nextCtx: document.getElementById(prefix + '-next').getContext('2d'),
      status: document.getElementById(prefix + '-status'),
      popup: document.getElementById(prefix + '-chain-popup'),
      cutin: document.getElementById(prefix + '-cutin'),
      ojama: document.getElementById(prefix + '-ojama'),
      feverBar: document.getElementById(prefix + '-fever-bar'),
      feverLabel: document.getElementById(prefix + '-fever-label'),
      feverOrbsEl: document.getElementById(prefix + '-fever-orbs'),
      feverFill: document.getElementById(prefix + '-fever-fill'),
      allClearCrest: document.getElementById(prefix + '-all-clear-crest'),
      statScore: document.getElementById(prefix + '-score'),
      statChain: document.getElementById(prefix + '-chain'),
      statMaxChain: document.getElementById(prefix + '-max-chain'),
      statCleared: document.getElementById(prefix + '-cleared'),
      statLevel: document.getElementById(prefix + '-level'),
      statGarbage: document.getElementById(prefix + '-garbage'),
      popupTimer: null,
      cutinTimer: null,
      state: null,
    };
  }

  function setupCanvas(target, context, logicalWidth, logicalHeight) {
    var ratio = global.devicePixelRatio || 1;
    target.width = logicalWidth * ratio;
    target.height = logicalHeight * ratio;
    target.style.aspectRatio = logicalWidth + ' / ' + logicalHeight;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  function newPlayerState(colorCount) {
    return {
      board: L.createBoard(),
      pair: null,
      queue: [L.createPair(colorCount), L.createPair(colorCount), L.createPair(colorCount)],
      queueCursor: 0,
      colorCount: colorCount,
      score: 0,
      chain: 0,
      maxChain: 0,
      totalCleared: 0,
      level: 1,
      phase: 'control',
      over: false,
      fallProgress: 0,
      lockTimer: 0,
      lockResets: 0,
      softDrop: false,
      settle: null,
      pop: null,
      incomingGarbage: 0,
      garbageJustDropped: 0,
      outgoingGarbage: 0,
      cpuPlan: null,
      cpuSearch: null,
      cpuTimer: 0,
      feverOrbs: 0,
      inFever: false,
      feverTimerMs: 0,
      feverMaxMs: FEVER_BASE_SEC * 1000,
      feverChainLevel: 3,
      feverBoardHint: null,
      feverRng: null,
      feverLastTickSec: 0,
      savedBoard: null,
      savedQueue: null,
      savedCursor: 0,
      allClearAura: false,
      skillCharge: 0,
      landBounce: null,
      vfx: [],
    };
  }

  function cloneSettle(settle) {
    if (!settle) return null;
    return {
      moves: settle.moves.map(function (move) {
        return {
          col: move.col,
          fromRow: move.fromRow,
          toRow: move.toRow,
          color: move.color,
        };
      }),
      targetBoard: L.cloneBoard(settle.targetBoard),
      elapsed: settle.elapsed,
      duration: settle.duration,
    };
  }

  function clonePop(pop) {
    if (!pop) return null;
    return {
      groups: pop.groups.map(function (group) {
        return {
          color: group.color,
          cells: group.cells.map(function (cell) {
            return { r: cell.r, c: cell.c };
          }),
        };
      }),
      elapsed: pop.elapsed,
    };
  }

  /** Deep copy of one side's runtime state for the undo stack. */
  function clonePlayerState(state) {
    return {
      board: L.cloneBoard(state.board),
      pair: L.clonePair(state.pair),
      queue: state.queue.map(L.clonePair),
      queueCursor: state.queueCursor || 0,
      colorCount: state.colorCount,
      score: state.score,
      chain: state.chain,
      maxChain: state.maxChain,
      totalCleared: state.totalCleared,
      level: state.level,
      phase: state.phase,
      over: state.over,
      fallProgress: state.fallProgress,
      lockTimer: state.lockTimer,
      lockResets: state.lockResets || 0,
      softDrop: false,
      settle: cloneSettle(state.settle),
      pop: clonePop(state.pop),
      incomingGarbage: state.incomingGarbage,
      garbageJustDropped: state.garbageJustDropped,
      outgoingGarbage: state.outgoingGarbage,
      cpuPlan: state.cpuPlan
        ? { targetCol: state.cpuPlan.targetCol, targetRot: state.cpuPlan.targetRot }
        : null,
      cpuSearch: null,
      cpuTimer: state.cpuTimer,
      feverOrbs: state.feverOrbs || 0,
      inFever: !!state.inFever,
      feverTimerMs: state.feverTimerMs || 0,
      feverMaxMs: state.feverMaxMs || FEVER_BASE_SEC * 1000,
      feverChainLevel: state.feverChainLevel || 3,
      feverBoardHint: state.feverBoardHint ? Object.assign({}, state.feverBoardHint) : null,
      feverRng: state.feverRng || null,
      feverLastTickSec: state.feverLastTickSec || 0,
      savedBoard: state.savedBoard ? L.cloneBoard(state.savedBoard) : null,
      savedQueue: state.savedQueue ? state.savedQueue.map(L.clonePair) : null,
      savedCursor: state.savedCursor || 0,
      allClearAura: !!state.allClearAura,
      skillCharge: state.skillCharge || 0,
      landBounce: null,
      vfx: [],
    };
  }

  function clearHint() {
    hintCells = null;
    hintUntil = 0;
  }

  function isUndoAllowed() {
    return L.isUndoAllowedForMode(match.mode);
  }

  function competitiveMarginMode() {
    return match.mode === 'arcade' ? 'cpu' : match.mode;
  }

  function currentGarbageRate() {
    return L.effectiveGarbageRate(match.elapsedMs / 1000, competitiveMarginMode());
  }

  function updateMarginHud(force) {
    var info = L.marginTimeState(match.elapsedMs, competitiveMarginMode());
    if (!force && info.active === match.lastMarginActive && info.garbageRate === match.lastMarginRate) {
      return;
    }
    match.lastMarginActive = info.active;
    match.lastMarginRate = info.garbageRate;
    if (ui.marginBadge) {
      if (info.active) {
        ui.marginBadge.hidden = false;
        ui.marginBadge.textContent =
          (info.garbageRate <= (L.MARGIN_TIME_MIN_RATE || 45) ? '🔥 極限加時 · ' : '⚡ 加時壓力 · ') +
          info.garbageRate +
          '分=1垃圾';
        ui.marginBadge.classList.toggle('is-critical', info.garbageRate <= 52);
      } else {
        ui.marginBadge.hidden = true;
        ui.marginBadge.classList.remove('is-critical');
      }
    }
    if (ui.damageRateTag) {
      ui.damageRateTag.textContent = info.garbageRate + '分 = 1垃圾';
    }
  }

  function refreshAssistButtons() {
    var undoAllowed = isUndoAllowed();
    if (ui.undoButton) {
      ui.undoButton.disabled = !undoAllowed || match.over || undoStack.length === 0;
      ui.undoButton.title = undoAllowed ? '復原上一步 (U)' : '對戰與競技模式不開放復原';
    }
    if (ui.touchUndoButton) {
      ui.touchUndoButton.disabled = !undoAllowed || match.over || undoStack.length === 0;
      ui.touchUndoButton.hidden = !undoAllowed;
    }
    if (ui.hintButton) {
      ui.hintButton.disabled = match.over || match.paused || !canControl(players[0]);
    }
    updateSkillButtonUi();
  }

  function pushUndoSnapshot() {
    if (!turnStart) return;
    undoStack.push(turnStart);
    turnStart = null;
    if (undoStack.length > UNDO_LIMIT) undoStack.shift();
    refreshAssistButtons();
  }

  function undoLast() {
    if (!isUndoAllowed() || match.over || undoStack.length === 0) return false;
    releaseInputs();
    turnStart = undoStack.pop();
    players[0].state = clonePlayerState(turnStart.p1);
    match.movesLeft = turnStart.movesLeft;
    clearHint();
    players.forEach(function (player) {
      hidePopup(player);
      updateStats(player);
      updateFeverHud(player);
    });
    updateMatchStatus();
    if (match.quest) updateQuestHud();
    maybeAutoQuestHint();
    refreshAssistButtons();
    A.playMove();
    return true;
  }

  function currentMoveIndex() {
    if (!match.quest) return 0;
    return Math.max(0, match.quest.moveLimit - match.movesLeft);
  }

  function activeQuestHint() {
    if (!match.quest) return null;
    return M.hintForMove(match.quest, currentMoveIndex());
  }

  function showHint(options) {
    var opts = options || {};
    if (match.over || match.paused || !canControl(players[0])) return false;
    var state = players[0].state;
    var landing = null;
    var step = activeQuestHint();
    if (step && state.pair) {
      var hinted = {
        row: L.HIDDEN_ROWS,
        col: step.col,
        rot: step.rot,
        axis: state.pair.axis,
        child: state.pair.child,
      };
      if (L.fits(state.board, hinted)) landing = L.dropPair(state.board, hinted);
    }
    if (!landing) {
      var best = bestPlacementFor(
        state.board,
        state.pair,
        state.queue,
        Math.max(2, match.difficulty.lookahead),
        state.incomingGarbage
      );
      if (!best) return false;
      landing = best.placement;
    }
    var child = L.childPos(landing);
    hintCells = [
      { row: landing.row, col: landing.col, color: landing.axis },
      { row: child.row, col: child.col, color: landing.child },
    ];
    // Tutorial auto-hints stay visible until the piece locks; manual hints time out.
    hintUntil =
      opts.persist || (match.mode === 'tutorial' && match.quest && match.quest.autoHint)
        ? Number.POSITIVE_INFINITY
        : global.performance.now() + HINT_MS;
    players[0].status.textContent = '提示：建議落點已標示（金色）';
    if (!opts.silent) A.playMove();
    refreshAssistButtons();
    return true;
  }

  function maybeAutoQuestHint() {
    if (match.over || match.paused) return;
    if (match.mode !== 'tutorial' || !match.quest || !match.quest.autoHint) return;
    if (!canControl(players[0])) return;
    showHint({ persist: true, silent: true });
  }

  function opponentOf(player) {
    return players[0] === player ? players[1] : players[0];
  }

  function currentInterval(player) {
    return Math.max(MIN_INTERVAL, BASE_INTERVAL - (player.state.level - 1) * 55);
  }

  function currentDifficulty() {
    if (match.mode === 'arcade') {
      var stages = getArcadeStages();
      var stage = stages[Math.min(match.arcadeStageIndex, stages.length - 1)] || stages[0];
      return DIFFICULTY_PRESETS[stage.difficulty] || DIFFICULTY_PRESETS.normal;
    }
    return DIFFICULTY_PRESETS[ui.difficultySelect.value] || DIFFICULTY_PRESETS.normal;
  }

  function isVersusMode() {
    return match.mode === 'versus';
  }

  function isArcadeMode() {
    return match.mode === 'arcade';
  }

  function isTimeAttackMode() {
    return match.mode === 'timeattack';
  }

  function isCompetitiveMode() {
    return match.mode === 'cpu' || match.mode === 'versus' || match.mode === 'arcade';
  }

  function isFeverEnabledMode() {
    return isCompetitiveMode() || match.mode === 'timeattack';
  }

  function isSoloMode() {
    return (
      match.mode === 'mission' ||
      match.mode === 'tutorial' ||
      match.mode === 'practice' ||
      match.mode === 'daily' ||
      match.mode === 'timeattack'
    );
  }

  function isQuestMode() {
    return match.mode === 'mission' || match.mode === 'tutorial' || match.mode === 'daily';
  }

  function pickRivalCharId(mode, diffKey, p1CharId, stageIdx) {
    if (mode === 'arcade') {
      var stages = getArcadeStages();
      var st = stages[Math.min(stageIdx || 0, stages.length - 1)] || stages[0];
      return st.opponentId || 'witch';
    }
    if (mode === 'versus') {
      return p1CharId === 'amit' ? 'witch' : 'amit';
    }
    var desired = 'witch';
    if (diffKey === 'hard') desired = 'alchemist';
    else if (diffKey === 'master' || diffKey === 'nightmare') desired = 'darklord';
    if (desired === p1CharId) {
      var order = ['witch', 'alchemist', 'darklord', 'amit'];
      for (var i = 0; i < order.length; i += 1) {
        if (order[i] !== p1CharId) return order[i];
      }
    }
    return desired;
  }

  function syncCharacterUi() {
    var p1Char = getCharacter(selectedCharId);
    selectedCharId = p1Char.id;
    players[0].charId = p1Char.id;
    players[0].label = '1P ' + p1Char.name;

    if (ui.rosterBar) {
      ui.rosterBar.querySelectorAll('.char-pill[data-char]').forEach(function (btn) {
        var active = btn.getAttribute('data-char') === p1Char.id;
        btn.classList.toggle('is-selected', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }
    if (ui.charPassiveStrip) {
      ui.charPassiveStrip.innerHTML =
        '<strong>' + p1Char.passiveLabel + '：</strong>' + p1Char.passiveDesc;
    }
    if (ui.p1Avatar) {
      ui.p1Avatar.src = p1Char.portrait;
      ui.p1Avatar.alt = '1P ' + p1Char.name;
    }
    if (ui.p1Title) {
      ui.p1Title.textContent = '1P ' + p1Char.name;
    }
    if (ui.p1Card) {
      ui.p1Card.style.setProperty('--char-accent', p1Char.accent);
      ui.p1Card.style.setProperty('--char-glow', p1Char.glow);
    }
    if (players[0].allClearCrest) {
      players[0].allClearCrest.textContent = '✨ 全消蓄能 +' + (p1Char.allClearBonusGarbage || 30) + '垃圾';
    }
    updateSkillButtonUi();
  }

  function updateArcadeTowerHud() {
    if (!ui.arcadeTowerStrip) return;
    if (!isArcadeMode()) {
      ui.arcadeTowerStrip.hidden = true;
      return;
    }
    ui.arcadeTowerStrip.hidden = false;
    var stages = getArcadeStages();
    var chips = ui.arcadeTowerStrip.querySelectorAll('.tower-stage-chip');
    chips.forEach(function (chip, idx) {
      var st = stages[idx];
      if (st) {
        var opp = getCharacter(st.opponentId);
        var diffLabel = (DIFFICULTY_PRESETS[st.difficulty] && DIFFICULTY_PRESETS[st.difficulty].label) || st.difficulty;
        chip.textContent = (idx + 1) + '. ' + opp.name + ' (' + diffLabel + ')';
      }
      chip.classList.toggle('is-cleared', idx < match.arcadeStageIndex);
      chip.classList.toggle('is-current', idx === match.arcadeStageIndex);
    });
  }

  function formatClockMMSS(ms) {
    var totalSec = Math.max(0, Math.ceil((ms || 0) / 1000));
    var min = Math.floor(totalSec / 60);
    var sec = totalSec % 60;
    return (min < 10 ? '0' : '') + min + ':' + (sec < 10 ? '0' : '') + sec;
  }

  function updateTimeAttackHud() {
    if (!ui.timeattackBanner) return;
    if (!isTimeAttackMode()) {
      ui.timeattackBanner.hidden = true;
      return;
    }
    ui.timeattackBanner.hidden = false;
    if (ui.taClock) {
      ui.taClock.textContent = formatClockMMSS(match.timeLeftMs);
      ui.taClock.classList.toggle('is-urgent', match.timeLeftMs <= 15000 && !match.over);
    }
    if (ui.taBest) {
      var best = (career && career.timeAttackBest) || { bestScore: 0, bestChain: 0 };
      ui.taBest.textContent =
        '最佳：' + (best.bestScore || 0).toLocaleString() + ' 分 · ' + (best.bestChain || 0) + ' 連鎖';
    }
  }

  function applyCompetitiveCleanUi() {
    if (ui.radarWing) {
      ui.radarWing.classList.toggle('is-clean-mode', competitiveClean);
    }
    if (ui.radarCleanBtn) {
      ui.radarCleanBtn.setAttribute('aria-pressed', competitiveClean ? 'true' : 'false');
      ui.radarCleanBtn.classList.toggle('is-active', competitiveClean);
      ui.radarCleanBtn.textContent = competitiveClean ? '⚔️ 純淨中' : '純淨競技';
    }
    if (ui.radarCleanNotice) {
      ui.radarCleanNotice.hidden = !competitiveClean;
    }
  }

  function updateSkillButtonUi() {
    if (!ui.p1SkillBtn) return;
    var p1Char = getCharacter(players[0].charId);
    if (!p1Char.hasPurifySkill) {
      ui.p1SkillBtn.hidden = true;
      return;
    }
    ui.p1SkillBtn.hidden = false;
    var state = players[0].state;
    var charge = state ? state.skillCharge || 0 : 0;
    var goal = p1Char.purifyChargeGoal || 3;
    var ready = charge >= goal && canControl(players[0]);
    ui.p1SkillBtn.disabled = !ready;
    ui.p1SkillBtn.classList.toggle('is-ready', ready);
    if (ui.p1SkillCharge) {
      ui.p1SkillCharge.textContent = ready ? '就緒!' : (charge + '/' + goal);
    }
  }

  function updateFeverHud(player) {
    if (!player || !player.state) return;
    var state = player.state;
    var enabled = isFeverEnabledMode() && !(isSoloMode() && player !== players[0]);
    if (player.feverBar) {
      player.feverBar.hidden = !enabled;
      player.feverBar.style.display = enabled ? '' : 'none';
      player.feverBar.classList.toggle('is-fever', !!state.inFever);
    }
    if (player.card) {
      player.card.classList.toggle('is-fever', !!state.inFever);
    }
    if (player.allClearCrest) {
      player.allClearCrest.hidden = !state.allClearAura;
    }
    if (!enabled) return;
    if (player.feverOrbsEl) {
      var orbs = player.feverOrbsEl.querySelectorAll('.fever-orb');
      orbs.forEach(function (orbEl, idx) {
        orbEl.classList.toggle('is-lit', state.inFever || idx < state.feverOrbs);
      });
    }
    if (player.feverLabel) {
      if (state.inFever) {
        player.feverLabel.textContent =
          '🔥 FEVER ' + (Math.max(0, state.feverTimerMs) / 1000).toFixed(1) + 's · ' + state.feverChainLevel + 'L台';
      } else {
        player.feverLabel.textContent = 'FEVER ' + state.feverOrbs + '/' + FEVER_MAX_ORBS;
      }
    }
    if (player.feverFill) {
      var pct = state.inFever
        ? Math.max(0, Math.min(100, (state.feverTimerMs / Math.max(1, state.feverMaxMs)) * 100))
        : Math.max(0, Math.min(100, (state.feverOrbs / FEVER_MAX_ORBS) * 100));
      player.feverFill.style.width = pct.toFixed(1) + '%';
    }
  }

  function totalMissionStars(stats) {
    return L.totalMissionStars(stats);
  }

  function dailyStreakFor(stats) {
    if (!D) return 0;
    return D.computeStreak(stats.dailyClears || [], D.taipeiDateKey());
  }

  function formatCareerLine(stats, difficulty) {
    var diffId = difficulty || stats.lastDifficulty;
    var preset = DIFFICULTY_PRESETS[diffId] || DIFFICULTY_PRESETS.normal;
    var mode = L.modeOf(stats, diffId);
    var streak = dailyStreakFor(stats);
    var arcadePart = '';
    if (stats.arcadeBest && (stats.arcadeBest.wins > 0 || stats.arcadeBest.clearedStages > 0)) {
      arcadePart =
        ' · 錦標賽 ' +
        (stats.arcadeBest.wins > 0
          ? (stats.arcadeBest.wins + '冠' + (stats.arcadeBest.bestRank ? '(' + stats.arcadeBest.bestRank + ')' : ''))
          : ('最高第' + stats.arcadeBest.clearedStages + '關'));
    }
    var taPart = '';
    if (stats.timeAttackBest && stats.timeAttackBest.bestScore > 0) {
      taPart = ' · 2分衝榜 ' + stats.timeAttackBest.bestScore.toLocaleString() + '分';
    }
    return (
      '對 CPU（' +
      preset.label +
      '）：' +
      mode.wins +
      ' 勝 · ' +
      mode.losses +
      ' 敗 · 連勝 ' +
      mode.winStreak +
      ' · 最高連鎖 ' +
      mode.bestMaxChain +
      ' · 任務 ' +
      stats.missionsClearedCount +
      '/' +
      M.MISSION_LADDER.length +
      '（★' +
      totalMissionStars(stats) +
      '） · 每日連勝 ' +
      streak +
      ' · 生涯最大連鎖 ' +
      stats.bestChainOverall +
      arcadePart +
      taPart
    );
  }

  function starGlyph(n) {
    var filled = Math.min(3, Math.max(0, n | 0));
    var out = '';
    for (var i = 0; i < 3; i += 1) out += i < filled ? '★' : '☆';
    return out;
  }

  function refreshMissionSelect() {
    if (!ui.missionSelect) return;
    var cleared = career.missionClears || {};
    var stars = career.missionStars || {};
    var html = '';
    M.MISSION_LADDER.forEach(function (mission) {
      var unlocked = M.isMissionUnlocked(mission.id, cleared);
      var done = !!cleared[mission.id];
      var rating = stars[mission.id] || 0;
      html +=
        '<option value="' +
        mission.id +
        '"' +
        (unlocked ? '' : ' disabled') +
        '>' +
        (done ? starGlyph(rating) + ' ' : '') +
        mission.title +
        (unlocked ? '' : '（未解鎖）') +
        '</option>';
    });
    ui.missionSelect.innerHTML = html;
    var nextId = M.nextMissionId(cleared);
    if (nextId) ui.missionSelect.value = nextId;
    else if (M.MISSION_LADDER.length) ui.missionSelect.value = M.MISSION_LADDER[0].id;
  }

  function refreshCareerUi() {
    var difficulty = ui.difficultySelect ? ui.difficultySelect.value : career.lastDifficulty;
    var line = formatCareerLine(career, difficulty);
    ui.careerStats.textContent = line;
    ui.resultCareer.textContent = line;
  }

  function loadCareer() {
    try {
      var raw = global.localStorage.getItem(L.STATS_KEY);
      if (!raw) return L.mergeStats(null);
      return L.mergeStats(JSON.parse(raw));
    } catch (err) {
      return L.mergeStats(null);
    }
  }

  function saveCareer() {
    try {
      global.localStorage.setItem(L.STATS_KEY, JSON.stringify(L.mergeStats(career)));
    } catch (err) {
      // ponytail: quota / private mode — skip persist
    }
  }

  function persistPrefs() {
    var difficulty = ui.difficultySelect.value;
    var mode = ui.modeSelect.value;
    if (!L.VALID_MODES[mode]) mode = 'cpu';
    career = L.withPrefs(career, difficulty, mode);
    saveCareer();
  }

  function applySavedPrefs() {
    if (career.lastMode && L.VALID_MODES[career.lastMode]) {
      ui.modeSelect.value = career.lastMode;
    }
    if (career.lastDifficulty && L.VALID_DIFFICULTIES[career.lastDifficulty]) {
      ui.difficultySelect.value = career.lastDifficulty;
    }
    if (career.selectedCharacter) {
      selectedCharId = getCharacter(career.selectedCharacter).id;
    }
    competitiveClean = !!career.competitiveClean;
  }

  function selectedMode() {
    var value = ui.modeSelect.value;
    return L.VALID_MODES[value] ? value : 'cpu';
  }

  function refreshThemeSelect() {
    if (!ui.themeSelect) return;
    var stars = totalMissionStars(career);
    var html = '';
    L.BOARD_THEMES.forEach(function (theme) {
      var unlocked = L.isThemeUnlocked(theme.id, stars);
      html +=
        '<option value="' +
        theme.id +
        '"' +
        (unlocked ? '' : ' disabled') +
        '>' +
        theme.label +
        (unlocked ? '' : '（★' + theme.starsRequired + ' 解鎖）') +
        '</option>';
    });
    ui.themeSelect.innerHTML = html;
    var preferred = career.boardTheme || 'classic';
    if (!L.isThemeUnlocked(preferred, stars)) preferred = 'classic';
    ui.themeSelect.value = preferred;
  }

  function applyBoardTheme() {
    var stars = totalMissionStars(career);
    var id = normalizeThemeChoice(ui.themeSelect ? ui.themeSelect.value : career.boardTheme);
    if (!L.isThemeUnlocked(id, stars)) id = 'classic';
    var theme = L.themeById(id);
    R.setBoardTheme(theme);
    document.body.setAttribute('data-board-theme', theme.id);
    document.body.style.background = theme.pageBg;
    career = L.withBoardTheme(career, theme.id);
  }

  function normalizeThemeChoice(value) {
    return typeof value === 'string' && L.VALID_THEMES[value] ? value : 'classic';
  }

  function formatTimeLeft() {
    if (!match.timeLimitSec) return '';
    var sec = Math.max(0, Math.ceil(match.timeLeftMs / 1000));
    return ' · 剩餘 ' + sec + ' 秒';
  }

  function refreshDailyMeta() {
    if (!ui.dailyMeta) return;
    if (match.mode !== 'daily' || !D) {
      ui.dailyMeta.hidden = true;
      return;
    }
    var today = D.taipeiDateKey();
    var streak = dailyStreakFor(career);
    var best = career.dailyBest && career.dailyBest.dateKey === today ? career.dailyBest : null;
    var bestLine = best && best.cleared
      ? '今日最佳 ' + best.bestMoves + ' 手 · ' + starGlyph(best.bestStars)
      : '今日尚未通關';
    ui.dailyMeta.hidden = false;
    ui.dailyMeta.textContent =
      '台北 ' + today + ' · 連勝 ' + streak + ' 天 · ' + bestLine;
  }

  function syncModeUi() {
    match.mode = selectedMode();
    var solo = isSoloMode();
    players[1].isCpu = match.mode === 'cpu' || match.mode === 'arcade';
    var diffKey = match.mode === 'arcade'
      ? (getArcadeStages()[Math.min(match.arcadeStageIndex, getArcadeStages().length - 1)] || getArcadeStages()[0]).difficulty
      : (ui.difficultySelect ? ui.difficultySelect.value : 'normal');
    var diffPreset = DIFFICULTY_PRESETS[diffKey] || DIFFICULTY_PRESETS.normal;

    syncCharacterUi();
    var rivalId = pickRivalCharId(match.mode, diffKey, players[0].charId, match.arcadeStageIndex);
    var rivalChar = getCharacter(rivalId);
    players[1].charId = rivalChar.id;

    if (isVersusMode()) {
      players[1].label = '2P ' + rivalChar.name;
      if (ui.p2Title) ui.p2Title.textContent = '2P ' + rivalChar.name;
      if (ui.p2Badge) ui.p2Badge.textContent = '玩家 2';
      if (ui.p2Avatar) {
        ui.p2Avatar.src = rivalChar.portrait;
        ui.p2Avatar.alt = '2P ' + rivalChar.name;
      }
    } else {
      players[1].label = rivalChar.name;
      if (ui.p2Title) ui.p2Title.textContent = rivalChar.name;
      if (ui.p2Badge) {
        ui.p2Badge.textContent = match.mode === 'arcade'
          ? ('第 ' + (match.arcadeStageIndex + 1) + ' 戰 · ' + diffPreset.label)
          : ('CPU (' + diffPreset.label + ')');
      }
      if (ui.p2Avatar) {
        ui.p2Avatar.src = rivalChar.portrait;
        ui.p2Avatar.alt = rivalChar.name;
      }
    }
    if (ui.p2Card) {
      ui.p2Card.style.setProperty('--char-accent', rivalChar.accent);
      ui.p2Card.style.setProperty('--char-glow', rivalChar.glow);
    }
    if (players[1].allClearCrest) {
      players[1].allClearCrest.textContent = '✨ 全消蓄能 +' + (rivalChar.allClearBonusGarbage || 30) + '垃圾';
    }
    if (ui.p2Badge) ui.p2Badge.classList.toggle('cpu-badge', !isVersusMode());

    if (match.mode === 'mission') ui.modeBadge.textContent = '任務模式 · 限手連鎖';
    else if (match.mode === 'daily') ui.modeBadge.textContent = '每日謎題 · 台北日種子';
    else if (match.mode === 'tutorial') ui.modeBadge.textContent = '連鎖教室 · 互動教學';
    else if (match.mode === 'practice') ui.modeBadge.textContent = '自由練習 · 單人無對手';
    else if (match.mode === 'timeattack') ui.modeBadge.textContent = 'Fever 2分衝榜 · 極限連擊';
    else if (match.mode === 'arcade') ui.modeBadge.textContent = '魔導錦標賽 · 第 ' + (match.arcadeStageIndex + 1) + '/4 戰';
    else if (isVersusMode()) ui.modeBadge.textContent = '1P vs 2P · 6×12 · 公平同序';
    else ui.modeBadge.textContent = '1P vs CPU · 6×12 · Fever 對戰';

    ui.difficultyField.hidden = match.mode !== 'cpu';
    ui.missionField.hidden = match.mode !== 'mission';
    ui.questPanel.hidden = !isQuestMode();
    ui.colorSelect.disabled = isQuestMode();
    if (ui.playerCardP2) ui.playerCardP2.hidden = solo;
    if (ui.offsetClashStage) {
      ui.offsetClashStage.hidden = solo;
      ui.offsetClashStage.style.display = solo ? 'none' : '';
    }
    if (ui.versusLayout) ui.versusLayout.classList.toggle('solo-layout', solo);
    document.body.classList.toggle('solo-mode', solo);

    ui.resultP2Label.textContent = match.mode === 'timeattack'
      ? '衝榜最佳紀錄'
      : solo
        ? '模式'
        : players[1].label + ' 分數';
    ui.resultP2ChainLabel.textContent = match.mode === 'timeattack'
      ? '剩餘時間'
      : solo
        ? match.timeLimitSec
          ? '剩餘時間／手數'
          : '剩餘手數'
        : players[1].label + ' 最大連鎖';
    ui.p2ControlsList.innerHTML = isVersusMode()
      ? '<li><kbd>A</kbd> <kbd>D</kbd> 左右移動</li>'
        + '<li><kbd>S</kbd> 加速落下</li>'
        + '<li><kbd>Q</kbd> 逆時針 · <kbd>E</kbd>/<kbd>W</kbd> 順時針</li>'
        + '<li><kbd>Shift</kbd> 瞬間落下</li>'
      : solo
        ? '<li>單人模式：無對手、無垃圾對攻</li>'
        : '<li>CPU 依難度與角色特性思考作戰</li>';
    if (ui.questSkipBtn) {
      ui.questSkipBtn.hidden = match.mode !== 'tutorial';
    }
    if (ui.dailyShareBtn) {
      ui.dailyShareBtn.hidden = match.mode !== 'daily';
    }
    updateArcadeTowerHud();
    updateTimeAttackHud();
    refreshDailyMeta();
  }

  function updateQuestHud() {
    if (!match.quest) return;
    ui.questTitle.textContent = match.quest.title;
    ui.questBlurb.textContent = match.quest.blurb;
    var stars = 0;
    if (match.mode === 'mission') {
      stars = (career.missionStars && career.missionStars[match.quest.id]) || 0;
    } else if (match.mode === 'daily') {
      var today = D ? D.taipeiDateKey() : '';
      if (career.dailyBest && career.dailyBest.dateKey === today) {
        stars = career.dailyBest.bestStars || 0;
      }
    }
    var starPart =
      match.mode === 'mission' || match.mode === 'daily'
        ? ' · 最佳 ' + starGlyph(stars)
        : '';
    ui.questProgress.textContent =
      M.goalLabel(match.quest) +
      ' · 剩餘 ' +
      match.movesLeft +
      ' 手' +
      formatTimeLeft() +
      ' · 本局最大連鎖 ' +
      players[0].state.maxChain +
      starPart;
    refreshDailyMeta();
  }

  function currentQuestDef() {
    if (match.mode === 'mission') {
      return M.missionById(ui.missionSelect.value) || M.MISSION_LADDER[0];
    }
    if (match.mode === 'tutorial') {
      return M.TUTORIAL_STAGES[match.tutorialIndex] || M.TUTORIAL_STAGES[0];
    }
    if (match.mode === 'daily' && D) {
      return D.todayPuzzle();
    }
    return null;
  }

  function initSharedQueue(colorCount) {
    match.seed = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
    match.sharedColorCount = colorCount;
    if (F && typeof F.createSharedQueue === 'function') {
      match.sharedQueue = F.createSharedQueue(match.seed, colorCount, 256);
      match.sharedRng = typeof F.createSeededRng === 'function'
        ? F.createSeededRng((match.seed + 1013904223) >>> 0)
        : Math.random;
    } else {
      match.sharedQueue = [];
      match.sharedRng = Math.random;
      for (var i = 0; i < 256; i += 1) {
        match.sharedQueue.push(L.createPair(colorCount));
      }
    }
  }

  function nextSharedPair(player) {
    var state = player.state;
    if (!match.sharedQueue || match.sharedQueue.length === 0) {
      return L.createPair(state.colorCount);
    }
    if (state.queueCursor >= match.sharedQueue.length) {
      var rng = match.sharedRng || Math.random;
      var colors = L.ALL_COLORS.slice(0, match.sharedColorCount || state.colorCount);
      for (var i = 0; i < 128; i += 1) {
        match.sharedQueue.push({
          row: L.HIDDEN_ROWS,
          col: L.SPAWN_COL,
          rot: 0,
          axis: colors[Math.floor(rng() * colors.length)],
          child: colors[Math.floor(rng() * colors.length)],
        });
      }
    }
    var pair = match.sharedQueue[state.queueCursor];
    state.queueCursor += 1;
    return L.clonePair(pair);
  }

  function countNonEmpty(board) {
    var n = 0;
    for (var r = 0; r < L.ROWS; r += 1) {
      for (var c = 0; c < L.COLS; c += 1) {
        if (board[r][c] !== null) n += 1;
      }
    }
    return n;
  }

  function hasGarbageOnBoard(board) {
    for (var r = 0; r < L.ROWS; r += 1) {
      for (var c = 0; c < L.COLS; c += 1) {
        if (board[r][c] === L.GARBAGE) return true;
      }
    }
    return false;
  }

  function addFeverOrbs(player, amount) {
    if (!isFeverEnabledMode() || !player || !player.state) return;
    var state = player.state;
    if (state.inFever || state.over || amount <= 0) return;
    state.feverOrbs = Math.min(FEVER_MAX_ORBS, state.feverOrbs + amount);
    updateFeverHud(player);
  }

  function createNextFeverPairFor(player) {
    var state = player.state;
    var triggerColor = (state.feverBoardHint && state.feverBoardHint.color) || L.ALL_COLORS[0];
    if (F && typeof F.createFeverPair === 'function') {
      return F.createFeverPair(triggerColor, state.colorCount, player.charId, state.feverRng || Math.random);
    }
    return L.createPair(state.colorCount);
  }

  function loadNextFeverBoard(player) {
    var state = player.state;
    if (!F || typeof F.generateFeverBoard !== 'function') return;
    if (!state.feverRng) {
      var feverSeed = ((match.seed || Date.now()) + (player === players[0] ? 17 : 79)) >>> 0;
      state.feverRng = typeof F.createSeededRng === 'function' ? F.createSeededRng(feverSeed) : Math.random;
    }
    var generated = F.generateFeverBoard(state.feverChainLevel, state.colorCount, state.feverRng);
    state.board = L.cloneBoard(generated.board);
    state.feverBoardHint = {
      col: generated.triggerCol,
      row: generated.triggerRow,
      color: generated.triggerColor,
    };
    state.queue = [];
    for (var i = 0; i < QUEUE_SIZE; i += 1) {
      state.queue.push(createNextFeverPairFor(player));
    }
    state.cpuPlan = null;
    state.cpuSearch = null;
  }

  function enterFever(player) {
    var state = player.state;
    if (!isFeverEnabledMode() || state.inFever || state.over) return;
    var char = getCharacter(player.charId);
    state.savedBoard = L.cloneBoard(state.board);
    state.savedQueue = state.queue.map(L.clonePair);
    state.savedCursor = state.queueCursor;
    state.feverOrbs = 0;
    state.inFever = true;
    state.feverMaxMs = Math.round((FEVER_BASE_SEC + (char.feverTimeBonusSec || 0)) * 1000);
    state.feverTimerMs = state.feverMaxMs;
    state.feverLastTickSec = Math.ceil(state.feverTimerMs / 1000);
    state.feverChainLevel = char.feverStartChain || 3;
    loadNextFeverBoard(player);
    safeAudio('playFeverStart');
    updateFeverHud(player);
    showPopup(
      player,
      '🔥 FEVER TIME!',
      Math.round(state.feverMaxMs / 1000) + ' 秒 · ' + state.feverChainLevel + ' 連鎖殘局！',
      6
    );
    triggerCutin(player, state.feverChainLevel, 'FEVER TIME!!');
  }

  function exitFever(player) {
    var state = player.state;
    if (!state.inFever) return;
    state.inFever = false;
    state.feverTimerMs = 0;
    state.feverBoardHint = null;
    if (state.savedBoard) {
      state.board = state.savedBoard;
      state.savedBoard = null;
    }
    if (state.savedQueue) {
      state.queue = state.savedQueue;
      state.savedQueue = null;
    }
    state.queueCursor = state.savedCursor || state.queueCursor;
    state.pair = null;
    state.cpuPlan = null;
    state.cpuSearch = null;
    updateFeverHud(player);
  }

  function chargePurifySkill(player, amount) {
    if (!player || !player.state) return;
    var char = getCharacter(player.charId);
    if (!char.hasPurifySkill) return;
    var goal = char.purifyChargeGoal || 3;
    player.state.skillCharge = Math.min(goal, (player.state.skillCharge || 0) + (amount || 1));
    if (player === players[0]) updateSkillButtonUi();
  }

  function triggerPurifySkill(player) {
    if (!player || !player.state || !canControl(player)) return false;
    var char = getCharacter(player.charId);
    if (!char.hasPurifySkill) return false;
    var goal = char.purifyChargeGoal || 3;
    if ((player.state.skillCharge || 0) < goal) return false;
    if (!F || typeof F.applyPurifySkill !== 'function') return false;
    var res = F.applyPurifySkill(player.state.board);
    if (!res || res.kind === 'none' || res.clearedCount <= 0) {
      if (player === players[0]) player.status.textContent = '盤面尚無可淨化的垃圾或氣泡';
      return false;
    }
    player.state.board = res.board;
    player.state.skillCharge = 0;
    player.state.vfx.push({
      type: 'purify',
      y: L.ROWS * CELL,
      life: 540,
      maxLife: 540,
    });
    safeAudio('playSkill');
    var desc = res.kind === 'garbage'
      ? ('淨化清除 ' + res.clearedCount + ' 顆垃圾！')
      : ('鍊成轉換 ' + res.clearedCount + ' 顆同色氣泡！');
    showPopup(player, '⚗️ 淨化光柱！', desc, 4);
    triggerCutin(player, 4, '淨化光柱・以太重構！');
    updateStats(player);
    updateSkillButtonUi();
    return true;
  }

  function triggerCutin(player, chain, customSpell) {
    if (!player || !player.cutin) return;
    var char = getCharacter(player.charId);
    var spell = customSpell || getSpell(player.charId, chain);
    var isDramatic = chain >= 3 || !!customSpell;
    var chainLabel = customSpell ? (char.name + ' · ' + char.passiveLabel) : (chain + ' CHAIN · ' + char.name);
    player.cutin.style.setProperty('--char-accent', char.accent);
    player.cutin.style.setProperty('--char-glow', char.glow);
    player.cutin.innerHTML =
      '<img class="cutin-portrait" src="' + char.portrait + '" alt="' + char.name + '" />' +
      '<div class="cutin-body">' +
      '<span class="cutin-chain">' + chainLabel + '</span>' +
      '<strong class="cutin-spell">' + spell + '</strong>' +
      '</div>';
    player.cutin.classList.toggle('is-dramatic', isDramatic);
    player.cutin.classList.remove('is-active');
    void player.cutin.offsetWidth;
    player.cutin.classList.add('is-active');
    if (player.cutinTimer) global.clearTimeout(player.cutinTimer);
    player.cutinTimer = global.setTimeout(function () {
      if (player.cutin) player.cutin.classList.remove('is-active');
    }, prefersReducedMotion ? 500 : (isDramatic ? 1350 : 950));
  }

  function hideCutin(player) {
    if (!player || !player.cutin) return;
    if (player.cutinTimer) global.clearTimeout(player.cutinTimer);
    player.cutin.classList.remove('is-active', 'is-dramatic');
  }

  function triggerOffsetCallout(canceledCount) {
    if (!ui.offsetCallout) return;
    ui.offsetCallout.textContent = '⚡ 相殺 OFFSET! -' + canceledCount + ' 顆';
    ui.offsetCallout.classList.remove('is-active');
    if (ui.offsetClashStage) ui.offsetClashStage.classList.remove('is-active');
    void ui.offsetCallout.offsetWidth;
    ui.offsetCallout.classList.add('is-active');
    if (ui.offsetClashStage) ui.offsetClashStage.classList.add('is-active');
    if (offsetCalloutTimer) global.clearTimeout(offsetCalloutTimer);
    offsetCalloutTimer = global.setTimeout(function () {
      if (ui.offsetCallout) ui.offsetCallout.classList.remove('is-active');
      if (ui.offsetClashStage) ui.offsetClashStage.classList.remove('is-active');
    }, prefersReducedMotion ? 500 : 1150);
  }

  function spawnPopVfx(player, groups, chain) {
    if (!player || !player.state || prefersReducedMotion) return;
    var vfx = player.state.vfx;
    var sumX = 0;
    var sumY = 0;
    var count = 0;
    groups.forEach(function (group) {
      group.cells.forEach(function (cell) {
        var cx = (cell.c + 0.5) * CELL;
        var cy = (cell.r + 0.5) * CELL;
        sumX += cx;
        sumY += cy;
        count += 1;
        var droplets = chain >= 4 ? 4 : 3;
        for (var i = 0; i < droplets; i += 1) {
          var angle = (Math.PI * 2 * i) / droplets + Math.random() * 0.8;
          var speed = 75 + Math.random() * 140;
          var pMaxLife = 380 + Math.random() * 200;
          vfx.push({
            type: 'pop',
            x: cx,
            y: cy,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 60,
            color: group.color,
            r: 3.5 + Math.random() * 3.5,
            life: pMaxLife,
            maxLife: pMaxLife,
          });
        }
      });
    });
    if (count > 0 && chain >= 2) {
      vfx.push({
        type: 'ring',
        x: sumX / count,
        y: sumY / count,
        color: groups[0].color,
        radius: CELL * 0.4,
        maxRadius: CELL * (2.0 + Math.min(chain, 7) * 0.55),
        life: 480,
        maxLife: 480,
      });
    }
    if (vfx.length > 96) {
      player.state.vfx = vfx.slice(-96);
    }
  }

  function spawnGarbageVfx(player, beforeBoard, afterBoard, droppedCount) {
    if (!player || !player.state || prefersReducedMotion) return;
    var added = [];
    for (var c = 0; c < L.COLS; c += 1) {
      for (var r = 0; r < L.ROWS; r += 1) {
        if (beforeBoard[r][c] !== L.GARBAGE && afterBoard[r][c] === L.GARBAGE) {
          added.push({ col: c, toRow: r });
          break;
        }
      }
    }
    var limit = Math.min(added.length, 12);
    for (var i = 0; i < limit; i += 1) {
      player.state.vfx.push({
        type: 'garbageFall',
        col: added[i].col,
        fromRow: -1.4,
        toRow: added[i].toRow,
        progress: 0,
        duration: 320 + (added[i].col % 3) * 45,
        count: droppedCount,
      });
    }
  }

  function updateVfx(player, dt) {
    if (!player || !player.state || !player.state.vfx || !player.state.vfx.length) return;
    var dtSec = dt / 1000;
    var next = [];
    var list = player.state.vfx;
    for (var i = 0; i < list.length; i += 1) {
      var fx = list[i];
      if (fx.type === 'pop') {
        fx.life -= dt;
        fx.x += fx.vx * dtSec;
        fx.y += fx.vy * dtSec;
        fx.vy += 420 * dtSec;
        if (fx.life > 0) next.push(fx);
      } else if (fx.type === 'ring') {
        fx.life -= dt;
        var elapsedRatio = 1 - Math.max(0, fx.life / fx.maxLife);
        fx.radius = CELL * 0.4 + (fx.maxRadius - CELL * 0.4) * (1 - (1 - elapsedRatio) * (1 - elapsedRatio));
        if (fx.life > 0) next.push(fx);
      } else if (fx.type === 'garbageFall') {
        fx.progress += dt / (fx.duration || 340);
        if (fx.progress < 1) next.push(fx);
      } else if (fx.type === 'purify') {
        fx.life -= dt;
        fx.y = Math.max(0, fx.life / fx.maxLife) * (L.ROWS * CELL);
        if (fx.life > 0) next.push(fx);
      }
    }
    player.state.vfx = next;
  }

  function flashGarbage(player) {
    if (!player.field || !player.state.garbageJustDropped) return;
    var frame = player.field.closest('.field-frame');
    if (!frame) return;
    frame.classList.remove('garbage-flash');
    void frame.offsetWidth;
    frame.classList.add('garbage-flash');
    if (prefersReducedMotion) {
      global.setTimeout(function () { frame.classList.remove('garbage-flash'); }, 200);
    }
  }

  function flashAllClear() {
    document.body.classList.remove('all-clear-flash');
    void document.body.offsetWidth;
    document.body.classList.add('all-clear-flash');
    global.setTimeout(function () {
      document.body.classList.remove('all-clear-flash');
    }, prefersReducedMotion ? 200 : 900);
  }

  function renderOjamaTray(player) {
    var icons = L.garbagePreviewIcons(player.state.incomingGarbage);
    player.ojama.innerHTML = icons.map(function (icon) {
      return '<span class="ojama-icon" data-kind="' + icon.kind + '" title="'
        + icon.value + ' 顆">' + icon.glyph + '</span>';
    }).join('');
  }

  function resetMatch(options) {
    var opts = options || {};
    match.paused = false;
    match.over = false;
    match.winner = null;
    match.loser = null;
    match.mode = selectedMode();
    if (!opts.keepArcadeRun) {
      match.arcadeStageIndex = 0;
      match.arcadeTotalElapsedMs = 0;
      match.arcadeBestMaxChain = 0;
    }
    match.difficulty = currentDifficulty();
    match.elapsedMs = 0;
    match.lastChainPulse = 0;
    releaseInputs();
    undoStack = [];
    turnStart = null;
    clearHint();
    ui.pauseLabel.textContent = '暫停';
    ui.overlay.hidden = true;
    if (ui.p1Card) ui.p1Card.classList.remove('is-victorious', 'is-defeated', 'is-fever');
    if (ui.playerCardP2) ui.playerCardP2.classList.remove('is-victorious', 'is-defeated', 'is-fever');
    if (ui.offsetCallout) ui.offsetCallout.classList.remove('is-active');
    if (ui.offsetClashStage) ui.offsetClashStage.classList.remove('is-active');
    ui.resultNext.hidden = true;
    ui.resultNext.textContent = '下一關';
    var quest = currentQuestDef();
    match.quest = quest;
    match.movesLeft = quest ? quest.moveLimit : 0;
    if (match.mode === 'timeattack') {
      match.timeLimitSec = TIME_ATTACK_SEC;
      match.timeLeftMs = TIME_ATTACK_SEC * 1000;
    } else {
      match.timeLimitSec = quest && quest.timeLimitSec ? quest.timeLimitSec | 0 : 0;
      match.timeLeftMs = match.timeLimitSec > 0 ? match.timeLimitSec * 1000 : 0;
    }
    syncModeUi();

    var colorCount = quest ? quest.colorCount : Number(ui.colorSelect.value) || 4;
    if (quest) ui.colorSelect.value = String(colorCount);

    if (!quest) {
      initSharedQueue(colorCount);
    }

    players[0].state = newPlayerState(colorCount);
    hidePopup(players[0]);
    hideCutin(players[0]);
    if (quest) {
      players[0].state.board = M.boardFromLines(quest.lines);
      players[0].state.queue = quest.queue.map(L.clonePair);
      while (players[0].state.queue.length < 2) {
        players[0].state.queue.push(L.createPair(colorCount));
      }
      players[0].state.pair = null;
      spawnNext(players[0]);
      updateQuestHud();
    } else {
      players[0].state.queue = [];
      for (var q0 = 0; q0 < QUEUE_SIZE; q0 += 1) {
        players[0].state.queue.push(nextSharedPair(players[0]));
      }
      spawnNext(players[0]);
    }
    updateStats(players[0]);
    updateFeverHud(players[0]);

    if (isSoloMode()) {
      players[1].state = newPlayerState(colorCount);
      players[1].state.over = true;
      players[1].state.phase = 'over';
      players[1].isCpu = false;
      hidePopup(players[1]);
      hideCutin(players[1]);
      updateStats(players[1]);
      updateFeverHud(players[1]);
    } else {
      players[1].state = newPlayerState(colorCount);
      players[1].state.queue = [];
      for (var q1 = 0; q1 < QUEUE_SIZE; q1 += 1) {
        players[1].state.queue.push(nextSharedPair(players[1]));
      }
      hidePopup(players[1]);
      hideCutin(players[1]);
      spawnNext(players[1]);
      updateStats(players[1]);
      updateFeverHud(players[1]);
    }

    updateMatchStatus();
    updateMarginHud(true);
    updateTimeAttackHud();
    refreshAssistButtons();
    maybeAutoQuestHint();
    if (players[0] && players[0].state) updateTacticalTelemetry(players[0].state);
  }

  function spawnNext(player) {
    var state = player.state;
    state.garbageJustDropped = 0;

    if (!state.inFever && state.feverOrbs >= FEVER_MAX_ORBS && isFeverEnabledMode()) {
      enterFever(player);
    }

    if (
      !isSoloMode() &&
      !state.inFever &&
      state.incomingGarbage > 0 &&
      state.phase !== 'pop' &&
      state.phase !== 'settle'
    ) {
      var char = getCharacter(player.charId);
      var dropCap = Math.max(4, (match.difficulty.garbageDropCap || 18) + (char.garbageCapDelta || 0));
      state.garbageJustDropped = Math.min(state.incomingGarbage, dropCap);
      var beforeBoard = state.board;
      state.board = L.withGarbage(state.board, state.garbageJustDropped);
      state.incomingGarbage -= state.garbageJustDropped;
      spawnGarbageVfx(player, beforeBoard, state.board, state.garbageJustDropped);
      safeAudio('playGarbageDrop', state.garbageJustDropped);
      flashGarbage(player);
    }

    if (L.isDead(state.board)) {
      if (state.inFever) {
        exitFever(player);
        spawnNext(player);
        return;
      }
      if (isSoloMode()) finishSolo(false, player.label + ' 場地頂端被堵住了。');
      else finishMatch(opponentOf(player), player, player.label + ' 被垃圾壓垮了。');
      return;
    }

    if (isSoloMode() && match.quest && match.movesLeft <= 0 && !state.pair) {
      finishSolo(false, '手數用盡，未達成任務目標。');
      return;
    }

    var pair = state.queue.shift();
    if (!pair) {
      if (isSoloMode() && match.quest) {
        finishSolo(
          players[0].state.maxChain >= match.quest.targetChain,
          players[0].state.maxChain >= match.quest.targetChain
            ? '達成目標連鎖！'
            : '沒有下一組氣泡了。'
        );
        return;
      }
      pair = state.inFever ? createNextFeverPairFor(player) : nextSharedPair(player);
    }
    if (state.inFever) {
      while (state.queue.length < QUEUE_SIZE) {
        state.queue.push(createNextFeverPairFor(player));
      }
    } else if (!(isSoloMode() && match.quest)) {
      while (state.queue.length < QUEUE_SIZE) {
        state.queue.push(nextSharedPair(player));
      }
    } else if (state.queue.length < 1) {
      // Keep a preview slot filled with a neutral upcoming pair for UI.
      state.queue.push(L.createPair(state.colorCount));
    }
    state.pair = pair;
    state.fallProgress = 0;
    state.lockTimer = 0;
    state.lockResets = 0;
    state.softDrop = false;
    state.phase = 'control';
    state.cpuPlan = null;

    if (!L.fits(state.board, pair)) {
      if (state.inFever) {
        exitFever(player);
        spawnNext(player);
        return;
      }
      state.pair = null;
      if (isSoloMode()) finishSolo(false, player.label + ' 無法再出塊。');
      else finishMatch(opponentOf(player), player, player.label + ' 無法再出塊。');
      return;
    }

    // Undo returns to spawn, before any fall points or lock delay. The clock keeps running.
    if (player === players[0] && isUndoAllowed()) {
      turnStart = { p1: clonePlayerState(state), movesLeft: match.movesLeft };
    }
    if (player.isCpu) planCpu(player);
    if (player === players[0]) maybeAutoQuestHint();
    updateFeverHud(player);
  }

  function questSuccessSummary(chain, stars) {
    var q = match.quest;
    var type = M.goalTypeOf(q);
    var base;
    if (type === 'allClear') base = '全消成功！';
    else if (type === 'clearColor') base = '指定顏色已消光！';
    else base = '達成 ' + chain + ' 連鎖！目標 ' + q.targetChain + ' 連鎖。';
    if ((match.mode === 'mission' || match.mode === 'daily') && stars) {
      base += ' 評價 ' + starGlyph(stars) + '（' + stars + ' 星）';
    }
    return base;
  }

  function finishSolo(won, summary) {
    if (match.over) return;
    match.over = true;
    match.winner = won ? players[0] : null;
    match.loser = won ? null : players[0];
    players[0].state.over = true;
    players[0].state.phase = 'over';
    players[0].state.softDrop = false;
    updateStats(players[0]);
    updateFeverHud(players[0]);

    var chain = players[0].state.maxChain;
    var stars = 0;
    var movesUsed = match.quest
      ? Math.max(1, match.quest.moveLimit - match.movesLeft)
      : 0;
    career = L.noteMaxChain(career, chain, null);
    if (match.mode === 'timeattack') {
      if (typeof L.recordTimeAttackResult === 'function') {
        career = L.recordTimeAttackResult(career, players[0].state.score, chain);
      }
      updateTimeAttackHud();
    }
    if (match.mode === 'mission' && won && match.quest) {
      stars = M.rateStars(match.quest, movesUsed);
      career = L.recordMissionClear(career, match.quest.id, chain, stars);
      refreshMissionSelect();
      ui.missionSelect.value = match.quest.id;
      const index = M.MISSION_LADDER.findIndex(function (mission) { return mission.id === match.quest.id; });
      const next = M.MISSION_LADDER[index + 1];
      if (next && M.isMissionUnlocked(next.id, career.missionClears)) {
        ui.resultNext.textContent = '下一關';
        ui.resultNext.value = next.id;
        ui.resultNext.hidden = false;
      }
      refreshThemeSelect();
    }
    if (match.mode === 'daily' && match.quest && D) {
      if (won) stars = M.rateStars(match.quest, movesUsed);
      career = L.recordDailyResult(career, {
        dateKey: match.quest.dateKey || D.taipeiDateKey(),
        cleared: !!won,
        movesUsed: movesUsed,
        stars: stars,
        chain: chain,
      });
      refreshDailyMeta();
    }
    if (match.mode === 'tutorial' && won) {
      if (match.tutorialIndex >= M.TUTORIAL_STAGES.length - 1) {
        career = L.markTutorialComplete(career, chain);
      }
    }
    career = L.withPrefs(career, ui.difficultySelect.value, match.mode);
    saveCareer();
    refreshCareerUi();
    applyBoardTheme();
    ui.resultCareer.hidden = false;

    if (won) {
      A.playWin();
      if (J) J.onWin(players[0].field);
    } else {
      A.playLose();
    }
    if (match.mode === 'timeattack') {
      var bestTa = (career && career.timeAttackBest) || { bestScore: players[0].state.score, bestChain: chain };
      ui.resultTitle.textContent = won ? '🔥 Fever 2分衝榜結算' : '衝榜提前結束';
      ui.resultSummary.textContent =
        '最終得分 ' + players[0].state.score.toLocaleString() + ' 分 · 最大連鎖 ' + chain + ' 連鎖！';
      ui.resultP1Score.textContent = String(players[0].state.score);
      ui.resultP1Chain.textContent = String(chain);
      ui.resultP2Score.textContent = (bestTa.bestScore || players[0].state.score).toLocaleString() + ' 分';
      ui.resultP2Chain.textContent = Math.max(0, Math.ceil(match.timeLeftMs / 1000)) + ' 秒';
    } else {
      ui.resultTitle.textContent = won
        ? match.mode === 'tutorial'
          ? '教室過關'
          : match.mode === 'daily'
            ? '每日通關'
            : '任務成功'
        : '再試一次';
      ui.resultSummary.textContent =
        won && match.quest ? questSuccessSummary(chain, stars) : summary;
      ui.resultP1Score.textContent = String(players[0].state.score);
      ui.resultP1Chain.textContent = String(chain);
      ui.resultP2Score.textContent =
        match.mode === 'tutorial'
          ? '教室 ' + (match.tutorialIndex + 1) + '/' + M.TUTORIAL_STAGES.length
          : match.mode === 'mission'
            ? match.quest
              ? match.quest.title + (stars ? ' ' + starGlyph(stars) : '')
              : '任務'
            : match.mode === 'daily'
              ? '每日 ' + (match.quest && match.quest.dateKey ? match.quest.dateKey : '')
              : '自由練習';
      ui.resultP2Chain.textContent = match.timeLimitSec
        ? match.movesLeft + ' 手 / ' + Math.max(0, Math.ceil(match.timeLeftMs / 1000)) + ' 秒'
        : String(match.movesLeft);
    }
    ui.overlay.hidden = false;
    document.getElementById('result-restart').focus();
    updateMatchStatus();
    refreshAssistButtons();
    if (players[0] && players[0].state) updateTacticalTelemetry(players[0].state);
  }

  function questGoalReached(player, finishedChain) {
    if (!match.quest || player !== players[0]) return false;
    return M.goalMetOnBoard(
      match.quest,
      player.state.board,
      Math.max(player.state.maxChain, finishedChain || 0)
    );
  }

  function finishMatch(winner, loser, summary) {
    if (match.over) return;
    if (isSoloMode()) {
      finishSolo(winner === players[0], summary);
      return;
    }
    match.over = true;
    match.winner = winner;
    match.loser = loser;
    players.forEach(function (player) {
      player.state.over = true;
      player.state.phase = 'over';
      player.state.softDrop = false;
      updateStats(player);
      updateFeverHud(player);
    });

    var customTitle = null;
    var customSummary = null;
    if (match.mode === 'arcade') {
      var stages = getArcadeStages();
      match.arcadeTotalElapsedMs += match.elapsedMs;
      match.arcadeBestMaxChain = Math.max(match.arcadeBestMaxChain, players[0].state.maxChain);
      career = L.noteMaxChain(career, players[0].state.maxChain, null);
      if (winner === players[0]) {
        var clearedNow = match.arcadeStageIndex + 1;
        if (match.arcadeStageIndex < stages.length - 1) {
          if (typeof L.recordArcadeProgress === 'function') {
            career = L.recordArcadeProgress(career, clearedNow, false, '');
          }
          ui.resultNext.textContent = '前往第 ' + (match.arcadeStageIndex + 2) + ' 戰 →';
          ui.resultNext.value = 'arcade-next';
          ui.resultNext.hidden = false;
          customTitle = '第 ' + clearedNow + ' 戰突破！';
          customSummary = summary + ' 準備迎戰下一位魔導對手！';
        } else {
          var rank = rateArcade(match.arcadeTotalElapsedMs / 1000, match.arcadeBestMaxChain);
          if (typeof L.recordArcadeProgress === 'function') {
            career = L.recordArcadeProgress(career, stages.length, true, rank);
          }
          customTitle = '🏆 魔導錦標賽制霸 · 評價 ' + rank;
          customSummary =
            '四連戰全勝！總耗時 ' +
            Math.max(1, Math.round(match.arcadeTotalElapsedMs / 1000)) +
            ' 秒 · 最高 ' +
            match.arcadeBestMaxChain +
            ' 連鎖 · 獲得 ' +
            rank +
            ' 級稱號！';
        }
      } else if (typeof L.recordArcadeProgress === 'function') {
        career = L.recordArcadeProgress(career, match.arcadeStageIndex, false, '');
      }
      career = L.withPrefs(career, ui.difficultySelect.value, 'arcade');
      saveCareer();
      refreshCareerUi();
      ui.resultCareer.hidden = false;
    } else if (!isVersusMode()) {
      // Replay hook: only vs-CPU career counts (skip local 2P).
      career = L.recordCpuResult(career, winner === players[0], ui.difficultySelect.value);
      career = L.noteMaxChain(career, players[0].state.maxChain, ui.difficultySelect.value);
      career = L.withPrefs(career, ui.difficultySelect.value, 'cpu');
      saveCareer();
      refreshCareerUi();
      ui.resultCareer.hidden = false;
    } else {
      career = L.noteMaxChain(career, players[0].state.maxChain, null);
      saveCareer();
      refreshCareerUi();
      ui.resultCareer.hidden = true;
    }

    if (winner === players[0]) {
      A.playWin();
      if (J) J.onWin(players[0].field);
    } else {
      A.playLose();
    }
    if (ui.p1Card) {
      ui.p1Card.classList.toggle('is-victorious', winner === players[0]);
      ui.p1Card.classList.toggle('is-defeated', winner !== players[0]);
    }
    if (ui.playerCardP2) {
      ui.playerCardP2.classList.toggle('is-victorious', winner === players[1]);
      ui.playerCardP2.classList.toggle('is-defeated', winner !== players[1]);
    }
    ui.resultTitle.textContent = customTitle || (winner.label + ' 勝利');
    ui.resultSummary.textContent = customSummary || summary;
    ui.resultP1Score.textContent = String(players[0].state.score);
    ui.resultP1Chain.textContent = String(players[0].state.maxChain);
    ui.resultP2Score.textContent = String(players[1].state.score);
    ui.resultP2Chain.textContent = String(players[1].state.maxChain);
    ui.overlay.hidden = false;
    if (!ui.resultNext.hidden) ui.resultNext.focus();
    else document.getElementById('result-restart').focus();
    updateMatchStatus();
    refreshAssistButtons();
    if (players[0] && players[0].state) updateTacticalTelemetry(players[0].state);
  }

  function canControl(player) {
    return !match.over && !match.paused && player.state && !player.state.over && player.state.phase === 'control' && player.state.pair;
  }

  function maybeResetLockTimer(state, wasGrounded) {
    var nowGrounded = L.movePair(state.board, state.pair, 1, 0) === null;
    if (!wasGrounded && !nowGrounded) {
      state.lockTimer = 0;
      return;
    }
    if (state.lockResets < LOCK_RESET_CAP) {
      state.lockTimer = 0;
      state.lockResets += 1;
    }
  }

  function moveSideways(player, dCol) {
    if (!canControl(player)) return false;
    var state = player.state;
    var wasGrounded = L.movePair(state.board, state.pair, 1, 0) === null;
    var moved = L.movePair(state.board, state.pair, 0, dCol);
    if (!moved) return false;
    state.pair = moved;
    maybeResetLockTimer(state, wasGrounded);
    A.playMove();
    if (J) J.onMove();
    return true;
  }

  function rotate(player, dir) {
    if (!canControl(player)) return false;
    var state = player.state;
    var wasGrounded = L.movePair(state.board, state.pair, 1, 0) === null;
    var rotated = L.rotatePair(state.board, state.pair, dir);
    if (rotated === state.pair) return false;
    state.pair = rotated;
    maybeResetLockTimer(state, wasGrounded);
    A.playRotate();
    if (J) J.onRotate();
    return true;
  }

  function hardDrop(player) {
    if (!canControl(player)) return false;
    var state = player.state;
    var dropped = L.dropPair(state.board, state.pair);
    state.score += (dropped.row - state.pair.row) * 2;
    state.pair = dropped;
    state.fallProgress = 0;
    lockCurrent(player);
    updateStats(player);
    return true;
  }

  function lockCurrent(player) {
    if (!player.isCpu && isUndoAllowed()) pushUndoSnapshot();
    clearHint();
    var state = player.state;
    var lockedPair = state.pair;
    var lockedChild = L.childPos(lockedPair);
    state.board = L.lockPair(state.board, lockedPair);
    state.landBounce = prefersReducedMotion
      ? null
      : {
          cells: [
            { r: lockedPair.row, c: lockedPair.col },
            { r: lockedChild.row, c: lockedChild.col },
          ],
          startMs: global.performance.now(),
        };
    state.pair = null;
    state.chain = 0;
    if (isSoloMode() && match.quest && player === players[0]) {
      match.movesLeft = Math.max(0, match.movesLeft - 1);
      updateQuestHud();
    }
    A.playLand();
    if (J) J.onLand(player.field);
    beginSettle(player);
  }

  function beginSettle(player) {
    var state = player.state;
    var settled = L.applyGravity(state.board);
    if (settled.moves.length === 0) {
      state.board = settled.board;
      afterSettle(player);
      return;
    }
    var distance = settled.moves.reduce(function (max, move) {
      return Math.max(max, move.toRow - move.fromRow);
    }, 0);
    state.settle = {
      moves: settled.moves,
      targetBoard: settled.board,
      elapsed: 0,
      duration: Math.min(SETTLE_MAX, SETTLE_BASE + distance * SETTLE_PER_ROW),
    };
    state.phase = 'settle';
  }

  function afterSettle(player) {
    var state = player.state;
    var char = getCharacter(player.charId);
    state.settle = null;
    var groups = L.findGroups(state.board);
    if (groups.length > 0) {
      state.chain += 1;
      if (state.chain > state.maxChain) state.maxChain = state.chain;
      var step = L.stepScore(groups, state.chain);
      var stepScoreVal = step.score;
      if (state.chain >= 4 && (char.chainBonusMult || 1) > 1) {
        stepScoreVal = Math.round(stepScoreVal * char.chainBonusMult);
      }
      if (state.inFever) {
        stepScoreVal = Math.round(stepScoreVal * FEVER_DAMAGE_MULT);
      }
      state.score += stepScoreVal;
      state.totalCleared += step.cleared;
      state.level = 1 + Math.floor(state.totalCleared / PUYOS_PER_LEVEL);

      var outgoing = !isSoloMode() ? Math.floor(stepScoreVal / currentGarbageRate()) : 0;
      var allClearBurst = false;
      var allClearBonusGarbage = char.allClearBonusGarbage || 30;
      if (state.allClearAura) {
        state.allClearAura = false;
        allClearBurst = true;
        if (!isSoloMode()) {
          outgoing += allClearBonusGarbage;
        } else {
          state.score += L.ALL_CLEAR_BONUS;
        }
      }
      if (!isSoloMode()) {
        state.outgoingGarbage += outgoing;
      }

      chargePurifySkill(player, 1);
      spawnPopVfx(player, groups, state.chain);

      A.playPop(state.chain);
      if (J) J.onPop(state.chain, player.field);
      if (state.chain >= 2) {
        triggerCutin(player, state.chain);
      }
      if (state.chain >= 7 && J) {
        if (typeof J.onMegaBurst === 'function') {
          J.onMegaBurst(state.chain, player.field);
        } else {
          var shell = (player.field && player.field.closest) ? player.field.closest('.field-frame') : player.field;
          var extra = Math.max(0, state.chain - 7);
          var shakeIntensity = Math.min(3.2, 2.2 + extra * 0.25);
          var confettiCount = Math.min(75, 42 + extra * 8);
          if (typeof J.shake === 'function') J.shake(shell, shakeIntensity);
          if (typeof J.particles === 'function') {
            J.particles('confetti', { el: shell || player.field, count: confettiCount, strength: 1.35 });
            J.particles('burst', { el: shell || player.field, count: 20, strength: 1.4 });
          }
        }
        var arena = document.getElementById('versus-layout');
        if (arena && typeof J.shake === 'function') {
          var extraArena = Math.max(0, state.chain - 7);
          J.shake(arena, Math.min(2.0, 1.25 + extraArena * 0.2));
        }
      }
      var popupTitle = allClearBurst
        ? '✨ 全消爆發！'
        : (state.chain > 1 ? state.chain + ' 連鎖！' : '消除！');
      var popupDetail = allClearBurst
        ? (!isSoloMode()
            ? ('+' + stepScoreVal + ' · 全消 +' + allClearBonusGarbage + ' 垃圾！')
            : ('+' + (stepScoreVal + L.ALL_CLEAR_BONUS) + ' 全消加分！'))
        : ('+' + stepScoreVal + (state.inFever ? ' (FEVER)' : ''));
      showPopup(
        player,
        popupTitle,
        popupDetail,
        allClearBurst ? Math.max(state.chain, 5) : state.chain
      );
      state.pop = { groups: groups, elapsed: 0 };
      state.phase = 'pop';
      updateStats(player);
      updateFeverHud(player);
      return;
    }

    if (state.chain > 0 && L.isBoardEmpty(state.board)) {
      state.score += L.ALL_CLEAR_BONUS;
      state.allClearAura = true;
      A.playAllClear();
      flashAllClear();
      if (J) J.onAllClear(player.field);
      showPopup(
        player,
        '✨ 全消蓄能！',
        !isSoloMode()
          ? ('+' + L.ALL_CLEAR_BONUS + ' · 下波消除 +' + (char.allClearBonusGarbage || 30) + '垃圾')
          : ('+' + L.ALL_CLEAR_BONUS + ' · 下波消除 +2100分'),
        5
      );
    }

    var finishedChain = state.chain;
    state.chain = 0;

    if (!state.inFever && isFeverEnabledMode()) {
      if (match.mode === 'timeattack') {
        if (finishedChain >= 4) addFeverOrbs(player, 3);
        else if (finishedChain >= 2) addFeverOrbs(player, 2);
      } else if (isCompetitiveMode() && finishedChain >= 4) {
        addFeverOrbs(player, 1);
      }
    }

    if (state.inFever) {
      if (finishedChain >= 2) {
        state.feverTimerMs = Math.min(
          state.feverMaxMs,
          state.feverTimerMs + Math.round(FEVER_EXTEND_SEC * 1000)
        );
        state.feverChainLevel = Math.min(8, state.feverChainLevel + 1);
        if (state.feverTimerMs > 0) {
          loadNextFeverBoard(player);
        } else {
          exitFever(player);
        }
      } else if (state.feverTimerMs <= 0 || L.isDead(state.board)) {
        exitFever(player);
      } else if (countNonEmpty(state.board) < 4) {
        loadNextFeverBoard(player);
      }
    }

    updateStats(player);
    updateFeverHud(player);
    if (match.quest) updateQuestHud();

    if (isSoloMode() && match.quest && questGoalReached(player, finishedChain)) {
      finishSolo(true, questSuccessSummary(Math.max(finishedChain, player.state.maxChain), 0));
      return;
    }

    spawnNext(player);
  }

  function endPop(player) {
    player.state.board = L.clearGroups(player.state.board, player.state.pop.groups);
    player.state.pop = null;
    beginSettle(player);
  }

  function updateStats(player) {
    var state = player.state;
    player.statScore.textContent = String(state.score);
    player.statChain.textContent = String(state.chain);
    player.statMaxChain.textContent = String(state.maxChain);
    player.statCleared.textContent = String(state.totalCleared);
    player.statLevel.textContent = String(state.level);
    player.statGarbage.textContent = String(state.incomingGarbage);
    renderOjamaTray(player);

    if (match.over) {
      player.status.textContent = match.winner === player ? '勝利' : '戰敗';
      return;
    }
    if (match.paused) {
      player.status.textContent = '暫停中';
      return;
    }
    if (state.inFever) {
      player.status.textContent =
        '🔥 FEVER ' + (Math.max(0, state.feverTimerMs) / 1000).toFixed(1) + 's · 瞄準發光點火位！';
      return;
    }
    if (player.isCpu) {
      player.status.textContent = state.garbageJustDropped > 0
        ? player.label + ' 本回合先吃 ' + state.garbageJustDropped + ' 顆垃圾'
        : state.incomingGarbage > 0
          ? player.label + ' 後面還有 ' + state.incomingGarbage + ' 顆垃圾排隊'
          : state.cpuSearch
            ? player.label + ' (' + match.difficulty.label + ') 深度思考中…'
            : state.cpuPlan
              ? player.label + ' 準備落子'
              : player.label + ' 正在思考';
      return;
    }

    var controlsHint = player === players[0]
      ? compactScreen.matches ? '左右移動 · 旋轉 · 落下' : '方向鍵移動 · Z / X 旋轉 · Space 落下'
      : 'A/D 移動 · Q/E 旋轉 · Shift 落下';
    if (player === players[0] && hintCells && hintUntil > global.performance.now()) {
      player.status.textContent = '提示：建議落點已標示（金色）';
      return;
    }
    player.status.textContent = state.garbageJustDropped > 0
      ? '這回合先掉下 ' + state.garbageJustDropped + ' 顆垃圾'
      : state.incomingGarbage > 0
        ? '小心，後面還有 ' + state.incomingGarbage + ' 顆垃圾排隊'
        : controlsHint;
  }

  function updateMatchStatus() {
    if (match.over) {
      if (match.mode === 'timeattack') {
        ui.matchStatus.textContent = 'Fever 2分衝榜結束！按再玩一局挑戰更高分數。';
      } else if (isSoloMode()) {
        ui.matchStatus.textContent = match.winner
          ? '過關！可再開下一任務或進入自由練習。'
          : '尚未達標，按重新開始再挑戰。';
      } else {
        ui.matchStatus.textContent = match.winner.label + ' 勝利，' + match.loser.label + ' 倒下。';
      }
    } else if (match.paused) {
      ui.matchStatus.textContent = '對戰已暫停。';
    } else if (match.mode === 'arcade') {
      var stages = getArcadeStages();
      var st = stages[Math.min(match.arcadeStageIndex, stages.length - 1)] || stages[0];
      ui.matchStatus.textContent = st.title + ' — 「' + st.quote + '」（相殺可充能 Fever 進入 3–8 連鎖殘局！）';
    } else if (match.mode === 'timeattack') {
      ui.matchStatus.textContent =
        'Fever 2分衝榜：每次 2+ 連鎖快速充能 Fever 珠，衝進 Fever 殘局連爆高分！剩餘 ' +
        formatClockMMSS(match.timeLeftMs);
    } else if (match.mode === 'mission' && match.quest) {
      ui.matchStatus.textContent =
        match.quest.title +
        '：' +
        M.goalLabel(match.quest) +
        '，剩餘 ' +
        match.movesLeft +
        ' 手' +
        (match.timeLimitSec
          ? '、' + Math.max(0, Math.ceil(match.timeLeftMs / 1000)) + ' 秒'
          : '') +
        '。用提示可看建議落點；越少手數星級越高。';
    } else if (match.mode === 'daily' && match.quest) {
      ui.matchStatus.textContent =
        '每日謎題（台北 ' +
        (match.quest.dateKey || '') +
        '）：' +
        M.goalLabel(match.quest) +
        '，剩餘 ' +
        match.movesLeft +
        ' 手。全站同題；通關後可複製分享。';
    } else if (match.mode === 'tutorial' && match.quest) {
      ui.matchStatus.textContent =
        '教室進度 ' +
        (match.tutorialIndex + 1) +
        '/' +
        M.TUTORIAL_STAGES.length +
        ' — ' +
        match.quest.blurb +
        (match.quest.autoHint ? '（金色為建議落點）' : '');
    } else if (match.mode === 'practice') {
      ui.matchStatus.textContent = '自由練習：沒有對手與垃圾，專心練連鎖。生涯最大連鎖會寫入統計。';
    } else if (isVersusMode()) {
      ui.matchStatus.textContent = '雙人同機（公平同序）：1P 方向鍵/Z/X/Space，2P A/D/S/Q/E/W/Shift。相殺充能 Fever！';
    } else {
      ui.matchStatus.textContent = '難度 ' + match.difficulty.label + '（公平同序 · 3色開局保護）：相殺垃圾充能 Fever，全消蓄能下波爆發！';
    }
  }

  function showPopup(player, title, detail, intensity) {
    var chainNum = intensity > 1 ? intensity : 0;
    var isSpecialTitle = title && (
      title.indexOf('全清') >= 0 ||
      title.indexOf('All Clear') >= 0 ||
      title.indexOf('全消') >= 0 ||
      title.indexOf('FEVER') >= 0 ||
      title.indexOf('淨化') >= 0
    );
    var isFever = chainNum >= 4 || isSpecialTitle;
    var isMega = chainNum >= 7;
    var feverBannerHtml = isMega
      ? '<div class="fever-banner-badge is-mega-burst"><img class="fever-banner-img" src="./art/banner-fever.jpg" alt="FEVER MEGA BURST!!" /></div>'
      : (isFever
        ? '<div class="fever-banner-badge"><img class="fever-banner-img" src="./art/banner-fever.jpg" alt="FEVER!!" /></div>'
        : '');
    if (chainNum > 1 && !isSpecialTitle && !prefersReducedMotion) {
      player.popup.innerHTML =
        feverBannerHtml +
        '<strong><span class="chain-count" data-target="' +
        chainNum +
        '">1</span> 連鎖！' +
        (isMega ? ' 💥 MEGA' : '') +
        '</strong><span>' +
        detail +
        '</span>';
      animateChainCount(player.popup.querySelector('.chain-count'), chainNum);
    } else {
      player.popup.innerHTML = feverBannerHtml + '<strong>' + title + (isMega ? ' 💥 MEGA' : '') + '</strong><span>' + detail + '</span>';
    }
    player.popup.dataset.intensity = String(Math.min(intensity, 7));
    player.popup.classList.toggle('is-mega', isMega);
    player.popup.classList.toggle('reduced-motion', prefersReducedMotion);
    player.popup.classList.remove('is-visible');
    void player.popup.offsetWidth;
    player.popup.classList.add('is-visible');
    if (player.popupTimer) global.clearTimeout(player.popupTimer);
    player.popupTimer = global.setTimeout(function () { hidePopup(player); }, prefersReducedMotion ? 700 : (isMega ? 1600 : 1200));
  }

  function animateChainCount(el, target) {
    if (!el) return;
    var current = 1;
    var step = Math.max(40, 160 / Math.max(1, target));
    function tick() {
      el.textContent = String(current);
      if (current >= target) return;
      current += 1;
      global.setTimeout(tick, step);
    }
    tick();
  }

  function hidePopup(player) {
    player.popup.classList.remove('is-visible');
  }

  function togglePause() {
    if (match.over) return;
    releaseInputs();
    match.paused = !match.paused;
    ui.pauseLabel.textContent = match.paused ? '繼續' : '暫停';
    players.forEach(updateStats);
    updateMatchStatus();
    refreshAssistButtons();
    if (players[0] && players[0].state) updateTacticalTelemetry(players[0].state);
  }

  function toggleMute() {
    A.setMuted(!A.isMuted());
    ui.muteButton.textContent = A.isMuted() ? '🔇 音效' : '🔊 音效';
    ui.muteButton.setAttribute('aria-pressed', A.isMuted() ? 'true' : 'false');
  }

  function updateControl(player, dt) {
    var state = player.state;
    if (!state.pair) return;
    if (L.movePair(state.board, state.pair, 1, 0) === null) {
      state.fallProgress = 0;
      state.lockTimer += dt;
      if (state.lockTimer >= LOCK_DELAY) lockCurrent(player);
      return;
    }
    state.lockTimer = 0;
    var interval = state.softDrop ? Math.min(currentInterval(player), SOFT_DROP_INTERVAL) : currentInterval(player);
    state.fallProgress += dt / interval;
    while (state.fallProgress >= 1) {
      var moved = L.movePair(state.board, state.pair, 1, 0);
      if (!moved) {
        state.fallProgress = 0;
        break;
      }
      state.pair = moved;
      state.lockResets = 0;
      state.fallProgress -= 1;
      if (state.softDrop && !player.isCpu) {
        state.score += 1;
        updateStats(player);
      }
    }
  }

  function updateDasFor(playerIndex, dt) {
    var player = players[playerIndex];
    var slot = das[playerIndex];
    if (slot.direction === 0 || !canControl(player)) return;
    slot.timer -= dt;
    while (slot.timer <= 0) {
      moveSideways(player, slot.direction);
      slot.timer += DAS_REPEAT;
    }
  }

  function resolveGarbage() {
    if (isSoloMode()) {
      players[0].state.outgoingGarbage = 0;
      players[1].state.outgoingGarbage = 0;
      return;
    }
    var res = L.resolveGarbageBuffer(players[0].state, players[1].state);
    players[0].state.outgoingGarbage = res.playerA.outgoingGarbage;
    players[0].state.incomingGarbage = res.playerA.incomingGarbage;
    players[1].state.outgoingGarbage = res.playerB.outgoingGarbage;
    players[1].state.incomingGarbage = res.playerB.incomingGarbage;

    var mutual = res.mutualClash || 0;
    var cancelA = res.selfCancelA || 0;
    var cancelB = res.selfCancelB || 0;
    var totalCanceled = mutual + cancelA + cancelB;
    if (totalCanceled > 0) {
      safeAudio('playOffset', totalCanceled);
      triggerOffsetCallout(totalCanceled);
      if (cancelA > 0 || mutual > 0) {
        var charA = getCharacter(players[0].charId);
        addFeverOrbs(players[0], 1 + (charA.feverChargeBonus || 0));
        chargePurifySkill(players[0], 1);
      }
      if (cancelB > 0 || mutual > 0) {
        var charB = getCharacter(players[1].charId);
        addFeverOrbs(players[1], 1 + (charB.feverChargeBonus || 0));
        chargePurifySkill(players[1], 1);
      }
    }
  }

  function cpuDelay() {
    return match.difficulty.cpuMin + Math.random() * (match.difficulty.cpuMax - match.difficulty.cpuMin);
  }

  function planCpu(player) {
    var state = player.state;
    if (!state.pair) return;
    state.cpuSearch = null;
    var diff = match.difficulty;
    var placements = L.enumeratePlacements(state.board, state.pair);
    if (placements.length === 0) {
      state.cpuPlan = null;
      return;
    }

    // Deep lookahead: evaluate placements in batches across frames with bounded frame budget.
    if (diff.asyncPlan && diff.lookahead >= 3) {
      state.cpuPlan = null;
      state.cpuSearch = {
        placements: placements,
        index: 0,
        bestPlacement: null,
        bestScore: -Infinity,
        board: state.board,
        queue: state.queue.slice(0, QUEUE_SIZE),
        depth: diff.lookahead,
        incomingGarbage: state.incomingGarbage,
        garbageRate: currentGarbageRate(),
        batchSize: Math.max(1, diff.planBatch || 4),
      };
      return;
    }

    var best = bestPlacementFor(
      state.board,
      state.pair,
      state.queue,
      diff.lookahead,
      state.incomingGarbage
    );
    if (!best) {
      state.cpuPlan = null;
      return;
    }
    state.cpuPlan = {
      targetCol: best.placement.col,
      targetRot: best.placement.rot,
    };
    state.cpuTimer = cpuDelay();
  }

  function continueCpuSearch(player) {
    var state = player.state;
    var search = state.cpuSearch;
    if (!search) return false;
    var startMs = global.performance.now();
    var end = Math.min(search.index + search.batchSize, search.placements.length);
    var processed = 0;
    var idx = search.index;
    while (idx < end) {
      var score = L.evaluatePlacement(
        search.board,
        search.placements[idx],
        search.queue,
        search.depth,
        search.incomingGarbage,
        match.difficulty,
        search.garbageRate
      );
      if (score > search.bestScore) {
        search.bestScore = score;
        search.bestPlacement = search.placements[idx];
      }
      idx += 1;
      processed += 1;
      if (processed >= 1 && (global.performance.now() - startMs) >= ASYNC_FRAME_BUDGET_MS) {
        break;
      }
    }
    search.index = idx;
    if (search.index < search.placements.length) return false;

    if (search.bestPlacement) {
      state.cpuPlan = {
        targetCol: search.bestPlacement.col,
        targetRot: search.bestPlacement.rot,
      };
      state.cpuTimer = cpuDelay();
    } else {
      state.cpuPlan = null;
    }
    state.cpuSearch = null;
    return true;
  }

  function bestPlacementFor(board, pair, queue, depth, incomingGarbage) {
    return L.bestPlacementFor(
      board,
      pair,
      queue,
      depth,
      incomingGarbage,
      match.difficulty,
      currentGarbageRate()
    );
  }

  function updateCpu(player, dt) {
    var state = player.state;
    if (!player.isCpu || !canControl(player)) return;
    var cpuChar = getCharacter(player.charId);
    if (
      cpuChar.hasPurifySkill &&
      (state.skillCharge || 0) >= (cpuChar.purifyChargeGoal || 3) &&
      hasGarbageOnBoard(state.board)
    ) {
      if (triggerPurifySkill(player)) {
        state.cpuPlan = null;
        state.cpuSearch = null;
      }
    }
    if (state.cpuSearch) {
      continueCpuSearch(player);
      return;
    }
    if (!state.cpuPlan) planCpu(player);
    if (state.cpuSearch) {
      continueCpuSearch(player);
      return;
    }
    if (!state.cpuPlan) return;

    state.cpuTimer -= dt;
    if (state.cpuTimer > 0) return;

    var rotDiff = (state.cpuPlan.targetRot - state.pair.rot + 4) % 4;
    if (rotDiff !== 0) {
      rotate(player, rotDiff === 3 ? -1 : 1);
      state.cpuTimer = cpuDelay();
      return;
    }
    if (state.pair.col < state.cpuPlan.targetCol) {
      moveSideways(player, 1);
      state.cpuTimer = cpuDelay();
      return;
    }
    if (state.pair.col > state.cpuPlan.targetCol) {
      moveSideways(player, -1);
      state.cpuTimer = cpuDelay();
      return;
    }
    hardDrop(player);
    state.cpuTimer = cpuDelay();
  }

  const settingsToggle = document.getElementById('mobile-settings');
  const compactScreen = global.matchMedia('(max-width: 720px)');
  function settingsOpen() {
    return compactScreen.matches && settingsToggle.getAttribute('aria-expanded') === 'true';
  }
  function closeSettings() {
    settingsToggle.setAttribute('aria-expanded', 'false');
    settingsToggle.textContent = '對局設定';
    refreshAssistButtons();
  }
  compactScreen.addEventListener('change', closeSettings);
  settingsToggle.addEventListener('click', function () {
    if (settingsOpen()) return closeSettings();
    releaseInputs();
    settingsToggle.setAttribute('aria-expanded', 'true');
    settingsToggle.textContent = '收起設定';
  });
  global.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && settingsOpen()) {
      closeSettings();
      settingsToggle.focus();
    }
  });

  function update(dt) {
    if (settingsOpen() || handbookOpen()) return;
    if (match.over || match.paused) {
      refreshAssistButtons();
      if (players[0] && players[0].state) updateTacticalTelemetry(players[0].state);
      return;
    }

    if (isVersusMode() || match.mode === 'cpu' || match.mode === 'arcade') {
      match.elapsedMs += dt;
      updateMarginHud(false);
    }

    if (match.mode === 'timeattack' && match.timeLimitSec > 0) {
      var prevTaSec = Math.ceil(match.timeLeftMs / 1000);
      match.timeLeftMs = Math.max(0, match.timeLeftMs - dt);
      if (Math.ceil(match.timeLeftMs / 1000) !== prevTaSec) {
        updateTimeAttackHud();
      }
      if (match.timeLeftMs <= 0) {
        updateTimeAttackHud();
        finishSolo(true, '2 分鐘 Fever 衝榜結束！');
        return;
      }
    } else if (isQuestMode() && match.timeLimitSec > 0 && match.quest) {
      var prevSec = Math.ceil(match.timeLeftMs / 1000);
      match.timeLeftMs = Math.max(0, match.timeLeftMs - dt);
      if (match.timeLeftMs <= 0) {
        finishSolo(false, '時間到，未達成任務目標。');
        return;
      }
      if (Math.ceil(match.timeLeftMs / 1000) !== prevSec) updateQuestHud();
    }

    updateDasFor(0, dt);
    if (isVersusMode()) updateDasFor(1, dt);

    players.forEach(function (player) {
      if (isSoloMode() && player !== players[0]) return;
      var state = player.state;
      if (state.over) return;
      updateVfx(player, dt);
      if (state.phase === 'control') {
        if (state.inFever) {
          state.feverTimerMs = Math.max(0, state.feverTimerMs - dt);
          var remSec = Math.ceil(state.feverTimerMs / 1000);
          if (remSec <= 5 && remSec > 0 && remSec !== state.feverLastTickSec) {
            state.feverLastTickSec = remSec;
            safeAudio('playFeverTick');
          }
          if (state.feverTimerMs <= 0) {
            exitFever(player);
            spawnNext(player);
            return;
          }
        }
        updateCpu(player, dt);
        updateControl(player, dt);
      } else if (state.phase === 'settle') {
        var settleDuration = prefersReducedMotion ? Math.min(60, state.settle.duration) : state.settle.duration;
        state.settle.elapsed += dt;
        if (state.settle.elapsed >= settleDuration) {
          state.board = state.settle.targetBoard;
          afterSettle(player);
        }
      } else if (state.phase === 'pop') {
        var popDuration = prefersReducedMotion ? Math.min(120, POP_DURATION) : POP_DURATION;
        state.pop.elapsed += dt;
        if (state.pop.elapsed >= popDuration) endPop(player);
      }
    });

    resolveGarbage();
    players.forEach(function (player) {
      if (isSoloMode() && player !== players[0]) return;
      updateStats(player);
      updateFeverHud(player);
    });
    updateMatchStatus();
    refreshAssistButtons();
    if (players[0] && players[0].state) updateTacticalTelemetry(players[0].state);
  }

  function easeOutQuad(t) {
    return 1 - (1 - t) * (1 - t);
  }

  function popAppearance(t) {
    if (t < 0.5) return { scale: 1, alpha: Math.floor(t * 14) % 2 === 0 ? 1 : 0.3, popFlash: t * 2 };
    var u = (t - 0.5) / 0.5;
    return { scale: 1 + 0.45 * u, alpha: 1 - u, popFlash: 1 - u * 0.5 };
  }

  function buildSprites(player) {
    var state = player.state;
    var sprites = [];
    var hidden = {};
    var popping = {};
    var bounceMap = {};

    if (state.landBounce && !prefersReducedMotion) {
      var bElapsed = global.performance.now() - state.landBounce.startMs;
      if (bElapsed >= 0 && bElapsed < LAND_BOUNCE_MS) {
        var bt = bElapsed / LAND_BOUNCE_MS;
        var bAmp = Math.sin(bt * Math.PI * 2) * (1 - bt) * 0.22;
        var bScaleX = 1 + bAmp;
        var bScaleY = 1 - bAmp * 0.85;
        state.landBounce.cells.forEach(function (cell) {
          bounceMap[cell.r + ',' + cell.c] = { scaleX: bScaleX, scaleY: bScaleY };
        });
      } else {
        state.landBounce = null;
      }
    }

    if (state.phase === 'settle') {
      state.settle.moves.forEach(function (move) {
        hidden[move.fromRow + ',' + move.col] = true;
      });
    }
    if (state.phase === 'pop') {
      var look = popAppearance(Math.min(1, state.pop.elapsed / POP_DURATION));
      state.pop.groups.forEach(function (group) {
        group.cells.forEach(function (cell) {
          popping[cell.r + ',' + cell.c] = look;
        });
      });
    }

    for (var row = 0; row < L.ROWS; row += 1) {
      for (var col = 0; col < L.COLS; col += 1) {
        var color = state.board[row][col];
        if (!color) continue;
        var key = row + ',' + col;
        if (hidden[key]) continue;
        var look2 = popping[key];
        var bounce = bounceMap[key];
        sprites.push({
          row: row,
          col: col,
          color: color,
          scale: look2 ? look2.scale : 1,
          scaleX: bounce ? bounce.scaleX : 1,
          scaleY: bounce ? bounce.scaleY : 1,
          alpha: look2 ? look2.alpha : 1,
          popFlash: look2 ? look2.popFlash : 0,
          eyes: color !== L.GARBAGE,
        });
      }
    }

    if (state.phase === 'settle') {
      var t = easeOutQuad(Math.min(1, state.settle.elapsed / state.settle.duration));
      state.settle.moves.forEach(function (move) {
        sprites.push({
          row: move.fromRow + (move.toRow - move.fromRow) * t,
          col: move.col,
          color: move.color,
          connect: false,
          eyes: move.color !== L.GARBAGE,
        });
      });
    }

    if (state.pair) {
      var offset = state.fallProgress;
      var child = L.childPos(state.pair);
      var isDouble = !!(state.inFever && state.pair.axis === state.pair.child);
      sprites.push({
        row: state.pair.row + offset,
        col: state.pair.col,
        color: state.pair.axis,
        connect: false,
        isPowerDouble: isDouble,
      });
      sprites.push({
        row: child.row + offset,
        col: child.col,
        color: state.pair.child,
        connect: false,
        isPowerDouble: isDouble,
      });
    }

    return sprites;
  }

  function drawPlayer(player) {
    var ctx = player.fieldCtx;
    var state = player.state;
    var timeSec = global.performance.now() / 1000;

    R.drawFieldBackground(ctx, L.COLS, L.ROWS, CELL);
    R.drawFieldMarkers(ctx, L.COLS, L.HIDDEN_ROWS, L.SPAWN_COL, CELL);

    if (state.inFever && typeof R.drawFeverOverlay === 'function') {
      R.drawFeverOverlay(ctx, L.COLS, L.ROWS, CELL, timeSec, Math.max(0, state.feverTimerMs / 1000));
    }

    if (state.allClearAura && typeof R.drawAllClearAura === 'function') {
      R.drawAllClearAura(ctx, L.COLS, L.ROWS, CELL, timeSec);
    }

    if (state.pair && state.phase === 'control' && !match.over) {
      var landing = L.dropPair(state.board, state.pair);
      var landingChild = L.childPos(landing);
      R.drawGhost(
        ctx,
        [
          { row: landing.row, col: landing.col, color: state.pair.axis },
          { row: landingChild.row, col: landingChild.col, color: state.pair.child },
        ],
        CELL,
        0
      );
    }

    if (player === players[0] && hintCells && hintUntil > global.performance.now()) {
      R.drawHint(ctx, hintCells, CELL, 0);
    } else if (player === players[0] && hintCells) {
      clearHint();
    }

    R.drawSprites(ctx, buildSprites(player), CELL, 0);

    if (state.inFever && state.feverBoardHint && typeof R.drawTriggerBeacon === 'function') {
      R.drawTriggerBeacon(
        ctx,
        state.feverBoardHint.col,
        state.feverBoardHint.row,
        state.feverBoardHint.color,
        CELL,
        0,
        timeSec
      );
    }

    if (state.vfx && state.vfx.length > 0 && typeof R.drawVfx === 'function') {
      R.drawVfx(ctx, state.vfx, CELL, 0);
    }

    drawNext(player);
  }

  function drawNext(player) {
    player.nextCtx.clearRect(0, 0, player.next.width, player.next.height);
    var gap = PREVIEW_CELL * 0.9;
    var visibleCount = Math.min(PREVIEW_VISIBLE_COUNT, player.state.queue.length);
    for (var i = 0; i < visibleCount; i += 1) {
      R.drawPreviewPair(
        player.nextCtx,
        PREVIEW_CELL * 0.25,
        PREVIEW_CELL * 0.25 + i * (PREVIEW_CELL * 2 + gap),
        PREVIEW_CELL,
        player.state.queue[i]
      );
    }
  }

  function draw() {
    players.forEach(drawPlayer);
  }

  function frame(timestamp) {
    var dt = lastFrame === 0 ? 16 : Math.min(80, timestamp - lastFrame);
    lastFrame = timestamp;
    if (!spiritCourt.open) {
      update(dt);
      draw();
    }
    global.requestAnimationFrame(frame);
  }

  var HANDLED_KEYS = {
    ArrowLeft: true, ArrowRight: true, ArrowDown: true, ArrowUp: true, ' ': true,
    z: true, Z: true, x: true, X: true, c: true, C: true, p: true, P: true, r: true, R: true,
    u: true, U: true, h: true, H: true,
    a: true, A: true, d: true, D: true, s: true, S: true,
    q: true, Q: true, e: true, E: true, w: true, W: true,
    Shift: true,
  };

  function startDas(playerIndex, direction) {
    das[playerIndex].direction = direction;
    das[playerIndex].timer = DAS_DELAY;
    moveSideways(players[playerIndex], direction);
  }

  function stopDas(playerIndex, direction) {
    if (das[playerIndex].direction === direction) das[playerIndex].direction = 0;
  }

  document.addEventListener('keydown', function (event) {
    if (spiritCourt.open) return;
    if (settingsOpen() || handbookOpen()) return;
    if (document.querySelector('[data-clubhouse-lore-modal="1"]')) return;
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.defaultPrevented) return;
    var target = event.target;
    if (target && target.closest && target.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (event.key === ' ' && target && target.closest && target.closest('button, a, [role="button"]')) return;
    var key = event.key;
    if (!HANDLED_KEYS[key]) return;
    event.preventDefault();
    if (event.repeat || ((match.paused || match.over) && !/^[pr]$/i.test(key))) return;
    if (keysDown[key] && key !== 'ArrowDown' && key !== 's' && key !== 'S') return;
    keysDown[key] = true;
    updateKeyHudVisual(key, true);

    if (key === 'ArrowLeft') startDas(0, -1);
    else if (key === 'ArrowRight') startDas(0, 1);
    else if (key === 'ArrowDown') players[0].state.softDrop = true;
    else if (key === 'ArrowUp' || key === 'x' || key === 'X') rotate(players[0], 1);
    else if (key === 'z' || key === 'Z') rotate(players[0], -1);
    else if (key === ' ') hardDrop(players[0]);
    else if (key === 'c' || key === 'C') triggerPurifySkill(players[0]);
    else if (isVersusMode() && (key === 'a' || key === 'A')) startDas(1, -1);
    else if (isVersusMode() && (key === 'd' || key === 'D')) startDas(1, 1);
    else if (isVersusMode() && (key === 's' || key === 'S')) players[1].state.softDrop = true;
    else if (isVersusMode() && (key === 'e' || key === 'E' || key === 'w' || key === 'W')) rotate(players[1], 1);
    else if (isVersusMode() && (key === 'q' || key === 'Q')) rotate(players[1], -1);
    else if (isVersusMode() && key === 'Shift') hardDrop(players[1]);
    else if (key === 'p' || key === 'P') togglePause();
    else if (key === 'r' || key === 'R') resetMatch();
    else if (key === 'u' || key === 'U') undoLast();
    else if (key === 'h' || key === 'H') showHint();
  });

  document.addEventListener('keyup', function (event) {
    var key = event.key;
    keysDown[key] = false;
    updateKeyHudVisual(key, false);
    if (key === 'ArrowLeft') stopDas(0, -1);
    else if (key === 'ArrowRight') stopDas(0, 1);
    else if (key === 'ArrowDown') players[0].state.softDrop = false;
    else if (key === 'a' || key === 'A') stopDas(1, -1);
    else if (key === 'd' || key === 'D') stopDas(1, 1);
    else if (key === 's' || key === 'S') players[1].state.softDrop = false;
  });

  // Release both players' held inputs before pausing an unattended match.
  function releaseInputs() {
    Object.keys(keysDown).forEach(function (key) {
      keysDown[key] = false;
      updateKeyHudVisual(key, false);
    });
    das.forEach(function (entry) { entry.direction = 0; entry.timer = 0; });
    players.forEach(function (player) {
      if (player.state) player.state.softDrop = false;
    });
    document.querySelectorAll('.arcade-key.active-pressed').forEach(function (btn) {
      btn.classList.remove('active-pressed');
    });
  }
  function pauseOnLeave() {
    if (!match.over && !match.paused) togglePause();
    else releaseInputs();
  }
  global.addEventListener('blur', pauseOnLeave);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) pauseOnLeave();
  });

  function bindTouch(id, onPress, onRelease) {
    var button = document.getElementById(id);
    if (!button) return;
    button.addEventListener('pointerdown', function (event) {
      event.preventDefault();
      if (!match.paused && !match.over && !settingsOpen() && !handbookOpen()) onPress();
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (name) {
      button.addEventListener(name, function () {
        if (onRelease) onRelease();
      });
    });
  }

  bindTouch('touch-left', function () { startDas(0, -1); }, function () { stopDas(0, -1); });
  bindTouch('touch-right', function () { startDas(0, 1); }, function () { stopDas(0, 1); });
  bindTouch('touch-down', function () { players[0].state.softDrop = true; }, function () { players[0].state.softDrop = false; });
  bindTouch('touch-rotate-ccw', function () { rotate(players[0], -1); });
  bindTouch('touch-rotate-cw', function () { rotate(players[0], 1); });
  bindTouch('touch-drop', function () { hardDrop(players[0]); });
  bindTouch('touch-undo', function () { undoLast(); });
  bindTouch('touch-hint', function () { showHint(); });

  // --- Dual-Wing Tactical Station & Strategy Handbook ---
  var tactical = {
    radarChainBadge: document.getElementById('radar-chain-badge'),
    radarChainNum: document.getElementById('radar-chain-num'),
    radarScoreEst: document.getElementById('radar-score-est'),
    radarGarbageEst: document.getElementById('radar-garbage-est'),
    radarChainGauge: document.getElementById('radar-chain-gauge'),
    radarChainTip: document.getElementById('radar-chain-tip'),
    radarProbeChain: document.getElementById('radar-probe-chain'),
    radarProbeCol: document.getElementById('radar-probe-col'),
    radarColorBars: document.getElementById('radar-color-bars'),
    radarTotalPuyos: document.getElementById('radar-total-puyos'),
    radarFuseBox: document.getElementById('radar-fuse-box'),
    radarFuseText: document.getElementById('radar-fuse-text'),
    radarIncomingGarbage: document.getElementById('radar-incoming-garbage'),
    radarCounterDesc: document.getElementById('radar-counter-desc'),
    radarThreatTag: document.getElementById('radar-threat-tag'),
    mobileChainVal: document.getElementById('mobile-chain-val'),
    mobileCounterVal: document.getElementById('mobile-counter-val'),
    mobileProbeVal: document.getElementById('mobile-probe-val'),
    btnOpenHandbook: document.getElementById('btn-open-handbook'),
    strategyDetailPane: document.getElementById('strategy-detail-pane'),
    damageTableBody: document.getElementById('damage-table-body'),
    strategyModal: document.getElementById('strategy-modal'),
    modalStrategyDetailPane: document.getElementById('modal-strategy-detail-pane'),
    modalDamageTableBody: document.getElementById('modal-damage-table-body'),
    btnHandbookClose: document.getElementById('btn-handbook-close'),
    btnHandbookDone: document.getElementById('btn-handbook-done'),
  };

  var activeStrategyId = 'stairs';
  var lastTacticalTelemetryTime = 0;

  var COLOR_NAMES = {
    red: '紅色',
    green: '綠色',
    blue: '藍色',
    yellow: '黃色',
    purple: '紫色',
    garbage: '垃圾',
  };

  function updateKeyHudVisual(key, isPressed) {
    var keyMap = {
      ArrowLeft: 'ArrowLeft',
      ArrowRight: 'ArrowRight',
      ArrowDown: 'ArrowDown',
      ArrowUp: 'ArrowUp',
      z: 'z',
      Z: 'z',
      x: 'x',
      X: 'x',
      ' ': ' ',
    };
    var mapped = keyMap[key];
    if (!mapped) return;
    var el = document.querySelector('.arcade-key[data-key="' + mapped + '"]');
    if (!el) return;
    if (isPressed) el.classList.add('active-pressed');
    else el.classList.remove('active-pressed');
  }

  function renderStrategyDetail(container, stratId) {
    if (!container || !T) return;
    var strategies = T.getClassicStrategies();
    var strat = null;
    for (var i = 0; i < strategies.length; i += 1) {
      if (strategies[i].id === stratId) {
        strat = strategies[i];
        break;
      }
    }
    if (!strat) strat = strategies[0];

    var html = [];
    html.push('<div class="strat-hero">');
    html.push('<h3 class="strat-title">' + strat.name + ' <small>(' + strat.subtitle + ')</small></h3>');
    html.push('<span class="strat-tag">' + strat.tag + '</span>');
    html.push('</div>');
    html.push('<p class="strat-motto">' + strat.motto + '</p>');

    html.push('<div class="blueprint-wrap">');
    html.push('<div class="blueprint-grid" role="img" aria-label="' + strat.name + ' 擺放藍圖">');
    for (var r = 0; r < 6; r += 1) {
      for (var c = 0; c < 6; c += 1) {
        var cellColor = strat.blueprint[r][c];
        var isTrigger = false;
        if (strat.id === 'stairs' && r === 3 && c === 0) isTrigger = true;
        else if (strat.id === 'sandwich' && r === 3 && c === 0) isTrigger = true;
        else if (strat.id === 'gtr' && r === 2 && c === 0) isTrigger = true;
        var classes = ['blueprint-cell', 'puyo-' + cellColor];
        if (isTrigger) classes.push('trigger-cell');
        html.push('<div class="' + classes.join(' ') + '" title="' + (isTrigger ? '點火引信落點' : cellColor) + '"></div>');
      }
    }
    html.push('</div></div>');

    html.push('<p class="radar-tip"><strong>構造心法：</strong>' + strat.keyRule + '</p>');
    html.push('<ol class="strat-steps-list">');
    strat.steps.forEach(function (step) {
      html.push('<li>' + step + '</li>');
    });
    html.push('</ol>');

    container.innerHTML = html.join('');
  }

  function renderDamageTable(tbody, activeChain) {
    if (!tbody || !T) return;
    var matrix = T.getChainDamageMatrix();
    var html = [];
    matrix.forEach(function (row) {
      var isActive = activeChain === row.chain;
      html.push('<tr class="' + (isActive ? 'tier-active' : '') + '">');
      html.push('<td><span class="damage-badge ' + row.threatClass + '">' + row.chain + 'L</span></td>');
      html.push('<td>×' + row.multiplier + '</td>');
      html.push('<td>' + row.baseScore.toLocaleString() + '</td>');
      html.push('<td>' + (row.garbage > 0 ? (row.garbage + '顆') : '-') + '</td>');
      html.push('<td>' + row.badge + '</td>');
      html.push('</tr>');
    });
    tbody.innerHTML = html.join('');
  }

  function updateTacticalTelemetry(state) {
    if (!T || !state) return;

    var now = global.performance.now();
    if (now - lastTacticalTelemetryTime < 35) return;
    lastTacticalTelemetryTime = now;

    var drop = null;
    if (state.pair && state.phase === 'control' && !match.over) {
      drop = T.evaluateCurrentDrop(state.board, state.pair);
    }

    var activeChain = 0;
    if (drop && drop.chain > 0) {
      activeChain = drop.chain;
    } else if (state.phase === 'pop' || state.phase === 'settle') {
      activeChain = state.chain;
    }

    if (tactical.radarChainGauge) {
      var steps = tactical.radarChainGauge.querySelectorAll('.gauge-step');
      steps.forEach(function (stepEl) {
        var stepNum = parseInt(stepEl.getAttribute('data-step'), 10);
        if (activeChain >= stepNum) {
          stepEl.classList.add('active');
        } else {
          stepEl.classList.remove('active');
        }
      });
    }

    if (tactical.radarChainNum) {
      tactical.radarChainNum.textContent = activeChain;
    }
    if (tactical.radarScoreEst) {
      tactical.radarScoreEst.textContent = drop ? drop.score.toLocaleString() : '0';
    }
    if (tactical.radarGarbageEst) {
      tactical.radarGarbageEst.textContent = drop ? (drop.attack + ' 顆') : '0 顆';
    }

    if (tactical.radarChainBadge && tactical.radarChainTip) {
      if (drop && drop.chain >= 2) {
        tactical.radarChainBadge.textContent = '🔥 ' + drop.chain + '連鎖預備';
        tactical.radarChainBadge.style.color = '#ffc41f';
        tactical.radarChainTip.textContent = '第 ' + (drop.landing.col + 1) + ' 列著地：即刻引爆 ' + drop.chain + ' 連鎖，預估送出 ' + drop.attack + ' 顆垃圾！';
        if (tactical.mobileChainVal) {
          tactical.mobileChainVal.textContent = '🔥 ' + drop.chain + '連鎖預備 (送' + drop.attack + '顆)';
        }
      } else if (drop && drop.chain === 1) {
        if (drop.setup >= 40) {
          tactical.radarChainBadge.textContent = '⚠️ 誤爆警報';
          tactical.radarChainBadge.style.color = '#ff4d5e';
          tactical.radarChainTip.textContent = '落點將過早引發 1 連鎖，破壞已成型的連鎖地基！建議移往他列。';
          if (tactical.mobileChainVal) {
            tactical.mobileChainVal.textContent = '⚠️ 1消中斷地基';
          }
        } else {
          tactical.radarChainBadge.textContent = '整地微調';
          tactical.radarChainBadge.style.color = '#a6eeae';
          tactical.radarChainTip.textContent = '單組消除，可用於清空多餘雜色或微調高度。';
          if (tactical.mobileChainVal) {
            tactical.mobileChainVal.textContent = '單消整地';
          }
        }
      } else {
        tactical.radarChainBadge.textContent = '蓄力中';
        tactical.radarChainBadge.style.color = '#a8a2c8';
        tactical.radarChainTip.textContent = '目前落點不會引發消除，正在蓄積盤面地基。';
        if (tactical.mobileChainVal) {
          tactical.mobileChainVal.textContent = '平穩蓄力中 (0連鎖)';
        }
      }
    }

    if (tactical.radarProbeChain && tactical.radarProbeCol) {
      if (competitiveClean) {
        tactical.radarProbeChain.textContent = '純淨模式已隱藏';
        tactical.radarProbeCol.textContent = '-';
        if (tactical.mobileProbeVal) {
          tactical.mobileProbeVal.textContent = '純淨模式';
        }
      } else if (state.pair && !match.over) {
        var probe = T.findOptimalPlacement(state.board, state.pair);
        if (probe && probe.maxChain >= 2) {
          tactical.radarProbeChain.textContent = probe.maxChain + ' 連鎖 (' + probe.bestChainScore + '分)';
          tactical.radarProbeCol.textContent = '第 ' + (probe.bestChainPlacement.col + 1) + ' 列 (旋轉' + probe.bestChainPlacement.rot + ')';
          if (tactical.mobileProbeVal) {
            tactical.mobileProbeVal.textContent = '第' + (probe.bestChainPlacement.col + 1) + '列 ' + probe.maxChain + '連鎖';
          }
        } else if (probe) {
          tactical.radarProbeChain.textContent = '蓄勢佈局 (評分 +' + Math.max(0, Math.round(probe.maxSetupScore)) + ')';
          var bestCol = probe.bestSetupPlacement ? probe.bestSetupPlacement.col + 1 : 3;
          tactical.radarProbeCol.textContent = '第 ' + bestCol + ' 列最佳地基';
          if (tactical.mobileProbeVal) {
            tactical.mobileProbeVal.textContent = '第' + bestCol + '列地基最優';
          }
        }
      } else {
        tactical.radarProbeChain.textContent = '等待出塊';
        tactical.radarProbeCol.textContent = '-';
      }
    }

    var analysis = T.analyzeBoardColors(state.board, state.colorCount);
    if (tactical.radarTotalPuyos) {
      tactical.radarTotalPuyos.textContent = analysis.totalSettled + ' 顆';
    }
    if (tactical.radarColorBars) {
      var colors = ['red', 'green', 'blue', 'yellow'];
      if (state.colorCount >= 5) colors.push('purple');
      if (analysis.counts.garbage > 0) colors.push('garbage');

      var barsHtml = [];
      colors.forEach(function (color) {
        var count = analysis.counts[color] || 0;
        var pct = analysis.percentages[color] || 0;
        barsHtml.push('<div class="color-bar-row">');
        barsHtml.push('<span class="color-dot ' + color + '"></span>');
        barsHtml.push('<span class="color-label">' + (COLOR_NAMES[color] || color) + '</span>');
        barsHtml.push('<div class="color-track"><div class="color-fill ' + color + '" style="width: ' + pct + '%"></div></div>');
        barsHtml.push('<span class="color-count">' + count + '</span>');
        barsHtml.push('</div>');
      });
      tactical.radarColorBars.innerHTML = barsHtml.join('');
    }

    if (tactical.radarFuseBox && tactical.radarFuseText) {
      if (analysis.fuses && analysis.fuses.length > 0) {
        var fuseNames = analysis.fuses.map(function (f) {
          return COLOR_NAMES[f.color] || f.color;
        }).filter(function (val, idx, self) {
          return self.indexOf(val) === idx;
        }).join('、');
        tactical.radarFuseText.textContent = '點火引信警報：' + fuseNames + '已有 3 顆相連！';
        tactical.radarFuseBox.hidden = false;
      } else {
        tactical.radarFuseBox.hidden = true;
      }
    }

    var counter = T.counterChainNeeded(state.incomingGarbage);
    if (tactical.radarIncomingGarbage) {
      tactical.radarIncomingGarbage.textContent = state.incomingGarbage + ' 顆';
    }
    if (tactical.radarCounterDesc) {
      tactical.radarCounterDesc.textContent = counter.description;
    }
    if (tactical.radarThreatTag) {
      tactical.radarThreatTag.textContent = counter.status === 'safe' ? '安全' : (counter.status === 'warning' ? '需防' : '危急');
      tactical.radarThreatTag.className = 'threat-status-tag ' + counter.status;
    }
    if (tactical.mobileCounterVal) {
      tactical.mobileCounterVal.textContent = state.incomingGarbage > 0
        ? (state.incomingGarbage + '顆 (需' + counter.requiredChain + '連鎖)')
        : '安全無待降';
    }

    if (tactical.damageTableBody) {
      var rows = tactical.damageTableBody.querySelectorAll('tr');
      rows.forEach(function (tr, index) {
        if (index + 1 === activeChain) {
          tr.classList.add('tier-active');
        } else {
          tr.classList.remove('tier-active');
        }
      });
    }
    if (tactical.modalDamageTableBody) {
      var mRows = tactical.modalDamageTableBody.querySelectorAll('tr');
      mRows.forEach(function (tr, index) {
        if (index + 1 === activeChain) {
          tr.classList.add('tier-active');
        } else {
          tr.classList.remove('tier-active');
        }
      });
    }
  }

  function setupStrategyTabs(selector, container) {
    var tabs = document.querySelectorAll(selector);
    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        tabs.forEach(function (t) {
          t.classList.remove('active');
          t.setAttribute('aria-selected', 'false');
        });
        tab.classList.add('active');
        tab.setAttribute('aria-selected', 'true');
        activeStrategyId = tab.getAttribute('data-strat');
        renderStrategyDetail(container, activeStrategyId);
      });
    });
  }

  function handbookOpen() {
    return tactical.strategyModal && !tactical.strategyModal.hidden;
  }

  function closeHandbook() {
    if (tactical.strategyModal) {
      tactical.strategyModal.hidden = true;
      tactical.btnOpenHandbook.focus();
    }
  }

  // Setup strategy tabs in wing and modal
  setupStrategyTabs('.strat-tab', tactical.strategyDetailPane);
  setupStrategyTabs('.modal-strat-tab', tactical.modalStrategyDetailPane);

  // Setup arcade HUD key clicking
  document.querySelectorAll('.arcade-key').forEach(function (btn) {
    btn.addEventListener('pointerdown', function (event) {
      event.preventDefault();
      if (match.paused || match.over || settingsOpen() || handbookOpen()) return;
      var key = btn.getAttribute('data-key');
      btn.classList.add('active-pressed');
      if (key === 'ArrowLeft') startDas(0, -1);
      else if (key === 'ArrowRight') startDas(0, 1);
      else if (key === 'ArrowDown') players[0].state.softDrop = true;
      else if (key === 'ArrowUp' || key === 'x') rotate(players[0], 1);
      else if (key === 'z') rotate(players[0], -1);
      else if (key === ' ') hardDrop(players[0]);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (name) {
      btn.addEventListener(name, function () {
        var key = btn.getAttribute('data-key');
        btn.classList.remove('active-pressed');
        if (key === 'ArrowLeft') stopDas(0, -1);
        else if (key === 'ArrowRight') stopDas(0, 1);
        else if (key === 'ArrowDown') players[0].state.softDrop = false;
      });
    });
  });

  // Modal handbook toggle
  if (tactical.btnOpenHandbook) {
    tactical.btnOpenHandbook.addEventListener('click', function () {
      if (tactical.strategyModal) {
        releaseInputs();
        tactical.strategyModal.hidden = false;
        tactical.btnHandbookClose.focus();
        renderStrategyDetail(tactical.modalStrategyDetailPane, activeStrategyId);
        renderDamageTable(tactical.modalDamageTableBody, 0);
      }
    });
  }
  function openPuyoOriginLore() {
    var loreApi = global.ClubhouseOriginLore;
    if (!loreApi || !loreApi.openOriginLoreModal || !loreApi.PUYO_PUYO_LORE) return;
    pauseOnLeave();
    loreApi.openOriginLoreModal({ dossier: loreApi.PUYO_PUYO_LORE });
  }
  var btnOriginLore = document.getElementById('btn-origin-lore');
  var btnOpenOriginLore = document.getElementById('btn-open-origin-lore');
  if (btnOriginLore) btnOriginLore.addEventListener('click', openPuyoOriginLore);
  if (btnOpenOriginLore) btnOpenOriginLore.addEventListener('click', openPuyoOriginLore);
  if (tactical.btnHandbookClose) tactical.btnHandbookClose.addEventListener('click', closeHandbook);
  if (tactical.btnHandbookDone) tactical.btnHandbookDone.addEventListener('click', closeHandbook);
  if (tactical.strategyModal) {
    tactical.strategyModal.addEventListener('click', function (event) {
      if (event.target === tactical.strategyModal) closeHandbook();
    });
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && tactical.strategyModal && !tactical.strategyModal.hidden) {
      closeHandbook();
    }
  });

  function advanceTutorialOrReset() {
    if (match.mode === 'tutorial' && match.winner) {
      if (match.tutorialIndex < M.TUTORIAL_STAGES.length - 1) {
        match.tutorialIndex += 1;
      } else {
        // After final lesson, jump to free practice.
        ui.modeSelect.value = 'practice';
        match.tutorialIndex = 0;
        persistPrefs();
      }
    }
    if (match.mode === 'arcade' && match.winner !== players[0]) {
      resetMatch({ keepArcadeRun: true });
      return;
    }
    resetMatch();
  }

  if (ui.rosterBar) {
    ui.rosterBar.addEventListener('click', function (event) {
      var btn = event.target && event.target.closest ? event.target.closest('.char-pill[data-char]') : null;
      if (!btn) return;
      var nextChar = btn.getAttribute('data-char');
      if (!nextChar || nextChar === selectedCharId) return;
      selectedCharId = getCharacter(nextChar).id;
      if (typeof L.withCharacter === 'function') {
        career = L.withCharacter(career, selectedCharId);
        saveCareer();
      }
      syncCharacterUi();
      safeAudio('playMove');
      resetMatch();
    });
  }

  if (ui.radarCleanBtn) {
    ui.radarCleanBtn.addEventListener('click', function () {
      competitiveClean = !competitiveClean;
      if (typeof L.withCompetitiveClean === 'function') {
        career = L.withCompetitiveClean(career, competitiveClean);
        saveCareer();
      }
      applyCompetitiveCleanUi();
      if (players[0] && players[0].state) {
        lastTacticalTelemetryTime = 0;
        updateTacticalTelemetry(players[0].state);
      }
    });
  }

  if (ui.p1SkillBtn) {
    ui.p1SkillBtn.addEventListener('click', function () {
      if (triggerPurifySkill(players[0]) && players[0].field) {
        players[0].field.focus({ preventScroll: true });
      }
    });
  }

  ui.pauseButton.addEventListener('click', closeSettings);
  ui.pauseButton.addEventListener('click', togglePause);
  ui.muteButton.addEventListener('click', toggleMute);
  if (ui.undoButton) ui.undoButton.addEventListener('click', undoLast);
  function hintAndFocus() {
    if (showHint()) players[0].field.focus({ preventScroll: true });
  }
  if (ui.hintButton) ui.hintButton.addEventListener('click', hintAndFocus);
  if (ui.questHintBtn) ui.questHintBtn.addEventListener('click', hintAndFocus);
  if (ui.questSkipBtn) {
    ui.questSkipBtn.addEventListener('click', function () {
      if (match.mode !== 'tutorial') return;
      if (match.tutorialIndex < M.TUTORIAL_STAGES.length - 1) {
        match.tutorialIndex += 1;
        resetMatch();
      } else {
        ui.modeSelect.value = 'practice';
        match.tutorialIndex = 0;
        persistPrefs();
        resetMatch();
      }
    });
  }
  document.getElementById('btn-restart').addEventListener('click', closeSettings);
  document.getElementById('btn-restart').addEventListener('click', function () { resetMatch(); });
  document.getElementById('result-restart').addEventListener('click', advanceTutorialOrReset);
  ui.resultNext.addEventListener('click', function () {
    if (match.mode === 'arcade' && ui.resultNext.value === 'arcade-next') {
      match.arcadeStageIndex = Math.min(getArcadeStages().length - 1, match.arcadeStageIndex + 1);
      resetMatch({ keepArcadeRun: true });
      return;
    }
    ui.missionSelect.value = ui.resultNext.value;
    resetMatch();
  });
  document.getElementById('result-to-title').addEventListener('click', function () {
    resetMatch();
    togglePause();
    if (compactScreen.matches && !settingsOpen()) settingsToggle.click();
    ui.modeSelect.focus();
    ui.modeSelect.scrollIntoView({ block: 'center' });
  });
  ui.colorSelect.addEventListener('change', function () { resetMatch(); });
  ui.difficultySelect.addEventListener('change', function () {
    persistPrefs();
    refreshCareerUi();
    resetMatch();
  });
  ui.modeSelect.addEventListener('change', function () {
    if (ui.modeSelect.value === 'tutorial') match.tutorialIndex = 0;
    if (ui.modeSelect.value === 'arcade') match.arcadeStageIndex = 0;
    persistPrefs();
    resetMatch();
  });
  if (ui.missionSelect) {
    ui.missionSelect.addEventListener('change', function () {
      resetMatch();
    });
  }
  if (ui.themeSelect) {
    ui.themeSelect.addEventListener('change', function () {
      career = L.withBoardTheme(career, ui.themeSelect.value);
      saveCareer();
      applyBoardTheme();
    });
  }
  if (ui.dailyShareBtn) {
    ui.dailyShareBtn.addEventListener('click', function () {
      if (!D || match.mode !== 'daily') return;
      var today = D.taipeiDateKey();
      var best = career.dailyBest && career.dailyBest.dateKey === today ? career.dailyBest : null;
      var text = D.buildShareText({
        dateKey: today,
        cleared: !!(best && best.cleared),
        movesUsed: best && best.bestMoves,
        stars: best && best.bestStars,
        streak: dailyStreakFor(career),
        bestMoves: best && best.bestMoves,
        goalLabel: match.quest ? M.goalLabel(match.quest) : '謎題',
      });
      D.copyText(text).then(function (ok) {
        ui.dailyShareBtn.textContent = ok ? '已複製！' : '複製失敗';
        global.setTimeout(function () {
          ui.dailyShareBtn.textContent = '複製分享';
        }, prefersReducedMotion ? 600 : 1400);
      });
    });
  }

  players.forEach(function (player) {
    setupCanvas(player.field, player.fieldCtx, L.COLS * CELL, L.ROWS * CELL);
    setupCanvas(player.next, player.nextCtx, PREVIEW_CELL * 1.5, PREVIEW_CELL * 6.2);
  });

  const spiritCourt = document.getElementById('spirit-court');
  document.getElementById('spirit-gate').addEventListener('click', () => {
    releaseInputs();
    closeSettings();
    global.openSpiritCourt(toggleMute);
  });
  career = loadCareer();
  applySavedPrefs();
  syncCharacterUi();
  applyCompetitiveCleanUi();
  refreshMissionSelect();
  refreshThemeSelect();
  applyBoardTheme();
  refreshCareerUi();
  renderStrategyDetail(tactical.strategyDetailPane, activeStrategyId);
  renderDamageTable(tactical.damageTableBody, 0);
  resetMatch();
  global.requestAnimationFrame(frame);
})(window);
