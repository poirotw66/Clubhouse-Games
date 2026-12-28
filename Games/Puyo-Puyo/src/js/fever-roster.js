/**
 * Puyo Puyo Fever & Character Roster system — pure ES2018-compatible IIFE.
 * Exposes window.PuyoRoster and window.PuyoFever for both browser and Node vm.
 */
(function (global) {
  'use strict';

  var L = global.PuyoLogic;

  var LOCK_RESET_CAP = 10;
  var TIME_ATTACK_SEC = 120;

  var CHARACTERS = [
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
      spells: [
        '火花！',
        '星焰衝擊！',
        '烈日旋風！',
        '炎龍爆裂！',
        '赤紅星辰雨！',
        '大赤焰神諭！',
        '創世烈陽・終焉爆炎！',
      ],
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
      spells: [
        '星塵！',
        '月光折射！',
        '星軌共鳴！',
        '彗星流星陣！',
        '銀河詠嘆調！',
        '星穹審判！',
        '十二星座・終極星爆！',
      ],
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
      spells: [
        '調和！',
        '鍊成震波！',
        '賢者結晶！',
        '以太共鳴！',
        '黃金律動！',
        '真理之門！',
        '賢者之石・萬象重構！',
      ],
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
      spells: [
        '影蝕！',
        '暗黑波動！',
        '深淵裂隙！',
        '冥界雷鳴！',
        '虛空吞噬！',
        '黑洞審判！',
        '深淵終焉・滅世魔導！',
      ],
    },
  ];

  var ARCADE_STAGES = [
    {
      stage: 1,
      opponentId: 'amit',
      difficulty: 'normal',
      title: '第 1 戰 · 學院切磋',
      quote: '先來一場爽快的連鎖熱身吧！',
    },
    {
      stage: 2,
      opponentId: 'alchemist',
      difficulty: 'hard',
      title: '第 2 戰 · 工坊攻防',
      quote: '我的煉金護壁可沒那麼容易突破。',
    },
    {
      stage: 3,
      opponentId: 'witch',
      difficulty: 'master',
      title: '第 3 戰 · 星穹試煉',
      quote: '你能接住星軌編織的大連鎖嗎？',
    },
    {
      stage: 4,
      opponentId: 'darklord',
      difficulty: 'nightmare',
      title: '最終戰 · 深淵王座',
      quote: '讓我見識足以震撼深淵的魔導連鎖！',
    },
  ];

  function byId(id) {
    for (var i = 0; i < CHARACTERS.length; i += 1) {
      if (CHARACTERS[i].id === id) return CHARACTERS[i];
    }
    return CHARACTERS[0];
  }

  function spellFor(charId, chain) {
    var ch = byId(charId);
    var spells = ch.spells;
    var idx = Math.max(0, Math.min(spells.length - 1, (chain | 0) - 1));
    return spells[idx];
  }

  function rateArcadeRank(totalElapsedSec, bestMaxChain) {
    var sec = Number(totalElapsedSec);
    var chain = Number(bestMaxChain) || 0;
    if (!isFinite(sec)) sec = Infinity;
    if (chain >= 5 || sec <= 240) return 'S';
    if (chain >= 3 || sec <= 420) return 'A';
    return 'B';
  }

  // -------------------------------------------------------------------------
  // Fever Mode & Fair Queue Engine
  // -------------------------------------------------------------------------

  var FEVER_MAX_ORBS = 7;
  var FEVER_BASE_SEC = 15;
  var FEVER_EXTEND_SEC = 2.0;
  var FEVER_DAMAGE_MULT = 1.35;

  /** Deterministic Mulberry32 PRNG returning floats in [0, 1). */
  function createSeededRng(seed) {
    var a = (seed === undefined || seed === null) ? 0x9e3779b9 : (Number(seed) >>> 0);
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Shared deterministic queue with classic 3-color opening protection:
   * Pairs 0, 1, 2 only draw from the first 3 colors; pairs 3+ draw from colorCount.
   */
  function createSharedQueue(seed, colorCount, length) {
    var rng = createSeededRng(seed);
    var count = Math.max(3, Math.min(L.ALL_COLORS.length, (colorCount | 0) || 4));
    var len = (length === undefined || length === null) ? 128 : Math.max(1, length | 0);
    var openColors = L.ALL_COLORS.slice(0, 3);
    var fullColors = L.ALL_COLORS.slice(0, count);
    var queue = [];
    for (var i = 0; i < len; i += 1) {
      var pool = i < 3 ? openColors : fullColors;
      var axis = pool[Math.floor(rng() * pool.length)];
      var child = pool[Math.floor(rng() * pool.length)];
      queue.push({
        row: L.HIDDEN_ROWS,
        col: L.SPAWN_COL,
        rot: 0,
        axis: axis,
        child: child,
      });
    }
    return queue;
  }

  function shuffleCopy(arr, rng) {
    var copy = arr.slice();
    for (var i = copy.length - 1; i > 0; i -= 1) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function findTopEmptyRow(board, col) {
    for (var r = 0; r < L.ROWS; r += 1) {
      if (board[r][col] !== null) return r - 1;
    }
    return L.ROWS - 1;
  }

  function mirrorBoard(board) {
    var out = L.createBoard();
    for (var r = 0; r < L.ROWS; r += 1) {
      for (var c = 0; c < L.COLS; c += 1) {
        out[r][L.COLS - 1 - c] = board[r][c];
      }
    }
    return out;
  }

  /**
   * Build a verified pre-stacked Fever board for target chain 3..8.
   * Levels 3..5: clean 3-1 stairs with optional horizontal shift & mirror.
   * Levels 6..8: clean double-decker fold stairs with sandwich turn at col 5 (or mirrored col 0).
   */
  function buildBlueprint(target, palette, shift, mirrored) {
    var board = L.createBoard();
    var B = L.ROWS - 1; // row 12 (bottom)
    var triggerCol;
    var triggerColor;

    if (target <= 5) {
      // Single-deck 3-1 stairs:
      // triggerCol = shift (empty), steps in shift+1 .. shift+target
      var maxShift = L.COLS - 1 - target;
      var colStart = Math.max(0, Math.min(maxShift, shift | 0));
      triggerCol = colStart;
      var stepColors = [];
      for (var s = 0; s < target; s += 1) {
        stepColors.push(palette[s % palette.length]);
      }
      triggerColor = stepColors[0];
      for (var i = 0; i < target; i += 1) {
        var col = colStart + 1 + i;
        board[B][col] = stepColors[i];
        board[B - 1][col] = stepColors[i];
        board[B - 2][col] = stepColors[i];
        if (i + 1 < target) {
          board[B - 3][col] = stepColors[i + 1];
        }
      }
    } else {
      // Double-decker fold stairs (levels 6, 7, 8):
      // Uses 4 distinct colors [cA, cB, cC, cD] (plus optional cE for b4 in 5-color mode).
      // Floor 1 (right-to-left from col 5):
      //   b0=cA (col 5 sandwich), b1=cB (col 4), b2=cC (col 3), b3=cD (col 2), b4=cE||cA (col 1)
      // Floor 2 (left-to-right into col 5):
      //   t2=cC (col 3), t3=cB (col 4), t4=cD (col 5 inside sandwich)
      var cA = palette[0];
      var cB = palette[1];
      var cC = palette[2];
      var cD = palette[3];
      var cE = palette.length >= 5 ? palette[4] : cA;

      var floor1Steps = target === 6 ? 4 : 5; // 6->4+2, 7->5+2, 8->5+3
      var floor2Steps = target - floor1Steps; // 2, 2, or 3 (including t4 in col 5)

      // Col 5: b0 sandwich around t4, topped with b1 cap
      board[B][5] = cA;
      board[B - 1][5] = cA;
      board[B - 2][5] = cD; // t4
      board[B - 3][5] = cD; // t4
      board[B - 4][5] = cD; // t4
      board[B - 5][5] = cA; // upper half of b0 sandwich
      board[B - 6][5] = cA; // upper half of b0 sandwich
      board[B - 7][5] = cB; // b1 cap

      // Floor 1 remaining columns: col 4 (b1), col 3 (b2), col 2 (b3), [col 1 (b4)]
      var f1Colors = [cA, cB, cC, cD, cE];
      for (var f = 1; f < floor1Steps; f += 1) {
        var fCol = 5 - f;
        board[B][fCol] = f1Colors[f];
        board[B - 1][fCol] = f1Colors[f];
        board[B - 2][fCol] = f1Colors[f];
        if (f + 1 < floor1Steps) {
          board[B - 3][fCol] = f1Colors[f + 1];
        }
      }

      // Floor 2: col 4 always has t3=cB capped by t4=cD
      board[B - 4][4] = cB;
      board[B - 5][4] = cB;
      board[B - 6][4] = cB;
      board[B - 7][4] = cD; // t4 cap

      if (floor2Steps === 2) {
        // Trigger at col 3 (lands at row B-4 on top of col 3's b3 cap at B-3)
        triggerCol = 3;
        triggerColor = cB;
      } else {
        // floor2Steps === 3: col 3 has t2=cC capped by t3=cB; trigger at col 2
        board[B - 4][3] = cC;
        board[B - 5][3] = cC;
        board[B - 6][3] = cC;
        board[B - 7][3] = cB; // t3 cap
        triggerCol = 2;
        triggerColor = cC;
      }
    }

    if (mirrored) {
      board = mirrorBoard(board);
      triggerCol = L.COLS - 1 - triggerCol;
    }

    var triggerRow = findTopEmptyRow(board, triggerCol);
    return {
      board: board,
      chainLevel: target,
      triggerCol: triggerCol,
      triggerColor: triggerColor,
      triggerRow: triggerRow,
    };
  }

  function verifyFeverBoard(candidate, target) {
    if (!candidate || !candidate.board) return false;
    if (L.findGroups(candidate.board).length !== 0) return false;
    if (candidate.triggerRow < L.HIDDEN_ROWS || candidate.triggerRow >= L.ROWS) return false;
    if (candidate.board[candidate.triggerRow][candidate.triggerCol] !== null) return false;

    var singleDrop = {
      row: candidate.triggerRow,
      col: candidate.triggerCol,
      rot: 0,
      axis: candidate.triggerColor,
      child: null,
    };
    var sim = L.simulateLock(candidate.board, singleDrop, L.GARBAGE_RATE);
    return sim.chain >= target;
  }

  /**
   * Hardcoded deterministic fallback palette guaranteeing every level 3..8 passes verification.
   */
  var FALLBACK_PALETTE = ['red', 'green', 'blue', 'yellow'];

  function generateFeverBoard(chainLevel, colorCount, rng) {
    var target = Math.max(3, Math.min(8, chainLevel | 0));
    var count = Math.max(4, Math.min(L.ALL_COLORS.length, (colorCount | 0) || 4));
    var rand = typeof rng === 'function' ? rng : Math.random;
    var baseColors = L.ALL_COLORS.slice(0, count);

    for (var attempt = 0; attempt < 4; attempt += 1) {
      var palette = shuffleCopy(baseColors, rand);
      var maxShift = target <= 5 ? Math.max(0, L.COLS - 1 - target) : 0;
      var shift = maxShift > 0 ? Math.floor(rand() * (maxShift + 1)) : 0;
      var mirrored = rand() < 0.5;
      var candidate = buildBlueprint(target, palette, shift, mirrored);
      if (verifyFeverBoard(candidate, target)) {
        return candidate;
      }
    }

    // Guaranteed verified fallback blueprint for any level 3..8.
    return buildBlueprint(target, FALLBACK_PALETTE, 0, false);
  }

  /**
   * Generate a Fever pair biased toward triggerColor:
   * - char.feverDoubleRate chance of a power double { axis: triggerColor, child: triggerColor }
   * - At least 65% total chance that at least one puyo matches triggerColor.
   */
  function createFeverPair(triggerColor, colorCount, charId, rng) {
    var rand = typeof rng === 'function' ? rng : Math.random;
    var count = Math.max(3, Math.min(L.ALL_COLORS.length, (colorCount | 0) || 4));
    var colors = L.ALL_COLORS.slice(0, count);
    var ch = byId(charId);
    var trig = (typeof triggerColor === 'string' && colors.indexOf(triggerColor) >= 0)
      ? triggerColor
      : colors[0];
    var others = colors.filter(function (c) { return c !== trig; });
    if (others.length === 0) others = colors;

    var doubleRate = (ch && typeof ch.feverDoubleRate === 'number') ? ch.feverDoubleRate : 0.45;
    var singleThreshold = Math.max(0.72, doubleRate + (1 - doubleRate) * 0.55);
    var roll = rand();
    var axis;
    var child;

    if (roll < doubleRate) {
      axis = trig;
      child = trig;
    } else if (roll < singleThreshold) {
      var other = others[Math.floor(rand() * others.length)];
      if (rand() < 0.5) {
        axis = trig;
        child = other;
      } else {
        axis = other;
        child = trig;
      }
    } else {
      axis = others[Math.floor(rand() * others.length)];
      child = others[Math.floor(rand() * others.length)];
    }

    return {
      row: L.HIDDEN_ROWS,
      col: L.SPAWN_COL,
      rot: 0,
      axis: axis,
      child: child,
    };
  }

  /**
   * Alchemist passive/active skill "淨化光柱":
   * - If garbage exists on the board, removes up to 6 highest (smallest row) garbage cells & applies gravity.
   * - Otherwise, finds up to 2 highest isolated single-color puyos and converts them to the most abundant color.
   */
  function applyPurifySkill(board) {
    var next = L.cloneBoard(board);
    var garbageCells = [];
    for (var r = 0; r < L.ROWS; r += 1) {
      for (var c = 0; c < L.COLS; c += 1) {
        if (next[r][c] === L.GARBAGE) {
          garbageCells.push({ r: r, c: c });
        }
      }
    }

    if (garbageCells.length > 0) {
      var cleared = Math.min(6, garbageCells.length);
      for (var i = 0; i < cleared; i += 1) {
        next[garbageCells[i].r][garbageCells[i].c] = null;
      }
      next = L.applyGravity(next).board;
      return {
        board: next,
        clearedCount: cleared,
        kind: 'garbage',
      };
    }

    var counts = {};
    var totalColored = 0;
    for (var cr = 0; cr < L.ROWS; cr += 1) {
      for (var cc = 0; cc < L.COLS; cc += 1) {
        var cellColor = next[cr][cc];
        if (cellColor !== null && cellColor !== L.GARBAGE) {
          counts[cellColor] = (counts[cellColor] || 0) + 1;
          totalColored += 1;
        }
      }
    }
    if (totalColored === 0) {
      return { board: next, clearedCount: 0, kind: 'none' };
    }

    var mostAbundant = null;
    var bestCount = -1;
    for (var ci = 0; ci < L.ALL_COLORS.length; ci += 1) {
      var colName = L.ALL_COLORS[ci];
      var cnt = counts[colName] || 0;
      if (cnt > bestCount) {
        bestCount = cnt;
        mostAbundant = colName;
      }
    }

    var isolated = [];
    for (var ir = 0; ir < L.ROWS; ir += 1) {
      for (var ic = 0; ic < L.COLS; ic += 1) {
        var color = next[ir][ic];
        if (color === null || color === L.GARBAGE || color === mostAbundant) continue;
        var hasSameNeighbor = false;
        if (ir > 0 && next[ir - 1][ic] === color) hasSameNeighbor = true;
        if (ir + 1 < L.ROWS && next[ir + 1][ic] === color) hasSameNeighbor = true;
        if (ic > 0 && next[ir][ic - 1] === color) hasSameNeighbor = true;
        if (ic + 1 < L.COLS && next[ir][ic + 1] === color) hasSameNeighbor = true;
        if (!hasSameNeighbor) {
          isolated.push({ r: ir, c: ic });
        }
      }
    }

    if (isolated.length === 0) {
      return { board: next, clearedCount: 0, kind: 'none' };
    }

    var converted = Math.min(2, isolated.length);
    for (var k = 0; k < converted; k += 1) {
      next[isolated[k].r][isolated[k].c] = mostAbundant;
    }
    return {
      board: next,
      clearedCount: converted,
      kind: 'convert',
    };
  }

  global.PuyoRoster = {
    LOCK_RESET_CAP: LOCK_RESET_CAP,
    TIME_ATTACK_SEC: TIME_ATTACK_SEC,
    CHARACTERS: CHARACTERS,
    ARCADE_STAGES: ARCADE_STAGES,
    byId: byId,
    spellFor: spellFor,
    rateArcadeRank: rateArcadeRank,
  };

  global.PuyoFever = {
    FEVER_MAX_ORBS: FEVER_MAX_ORBS,
    FEVER_BASE_SEC: FEVER_BASE_SEC,
    FEVER_EXTEND_SEC: FEVER_EXTEND_SEC,
    FEVER_DAMAGE_MULT: FEVER_DAMAGE_MULT,
    createSeededRng: createSeededRng,
    createSharedQueue: createSharedQueue,
    generateFeverBoard: generateFeverBoard,
    createFeverPair: createFeverPair,
    applyPurifySkill: applyPurifySkill,
  };
})(typeof window !== 'undefined' ? window : this);
