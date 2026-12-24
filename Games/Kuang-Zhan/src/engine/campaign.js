// Pure campaign progression, squad management, relic inventory, save/load, and sandbox presets
// for Kuang-Zhan (狂戰). Safe in Node (guards localStorage access).

import {
  HEROES,
  HERO_IDS,
  RELICS,
  CAMPAIGN_STAGES,
  TACTICAL_PUZZLES,
  cloneDefaultGambits,
} from '../data/roster.js';

export const STORAGE_KEY = 'kuang_zhan_save_v1';

function cloneGambits(gambits, heroId) {
  if (!Array.isArray(gambits)) return cloneDefaultGambits(heroId);
  return gambits.map((g) => ({
    skillId: g.skillId,
    cond1: g.cond1 || 'any',
    cond2: g.cond2 || 'any',
    enabled: g.enabled !== false,
  }));
}

function buildDefaultHeroConfigs() {
  const configs = {};
  for (const id of HERO_IDS) {
    configs[id] = {
      relicId: null,
      gambits: cloneDefaultGambits(id),
    };
  }
  return configs;
}

function cloneState(state) {
  const heroConfigs = {};
  for (const id of HERO_IDS) {
    const src = state.heroConfigs?.[id];
    heroConfigs[id] = {
      relicId: src?.relicId && RELICS[src.relicId] ? src.relicId : null,
      gambits: cloneGambits(src?.gambits, id),
    };
  }

  const squad = (Array.isArray(state.squad) ? state.squad : [])
    .filter((u) => u && HEROES[u.heroId])
    .map((u) => ({
      heroId: u.heroId,
      row: u.row === 1 ? 1 : 0,
      col: Math.max(0, Math.min(2, Number(u.col) || 0)),
      relicId: u.relicId && RELICS[u.relicId] ? u.relicId : null,
      gambits: cloneGambits(u.gambits, u.heroId),
    }));

  const completedPuzzles = [
    ...new Set(
      (Array.isArray(state.completedPuzzles) ? state.completedPuzzles : []).filter(
        (id) => typeof id === 'string' && id.length > 0
      )
    ),
  ];

  return {
    unlockedHeroes: [...(state.unlockedHeroes || [])],
    gold: Math.max(0, Math.round(Number(state.gold) || 0)),
    relicInventory: [...(state.relicInventory || [])],
    currentStageIndex: Math.max(
      0,
      Math.min(CAMPAIGN_STAGES.length - 1, Number(state.currentStageIndex) || 0)
    ),
    highestUnlockedStage: Math.max(
      0,
      Math.min(CAMPAIGN_STAGES.length - 1, Number(state.highestUnlockedStage) || 0)
    ),
    completedStages: [...(state.completedStages || [])],
    completedPuzzles,
    squad,
    heroConfigs,
  };
}

function syncHeroConfigToSquad(state, heroId) {
  const cfg = state.heroConfigs[heroId];
  if (!cfg) return;
  for (const unit of state.squad) {
    if (unit.heroId === heroId) {
      unit.relicId = cfg.relicId;
      unit.gambits = cloneGambits(cfg.gambits, heroId);
    }
  }
}

export function createInitialCampaign() {
  const heroConfigs = buildDefaultHeroConfigs();
  return {
    unlockedHeroes: ['guojing', 'linghuchong', 'chenglingsu'],
    gold: 120,
    relicInventory: ['jinshe_dart'],
    currentStageIndex: 0,
    highestUnlockedStage: 0,
    completedStages: [],
    completedPuzzles: [],
    squad: [
      {
        heroId: 'guojing',
        row: 0,
        col: 1,
        relicId: null,
        gambits: cloneDefaultGambits('guojing'),
      },
      {
        heroId: 'linghuchong',
        row: 0,
        col: 0,
        relicId: null,
        gambits: cloneDefaultGambits('linghuchong'),
      },
      {
        heroId: 'chenglingsu',
        row: 1,
        col: 1,
        relicId: null,
        gambits: cloneDefaultGambits('chenglingsu'),
      },
    ],
    heroConfigs,
  };
}

export function loadCampaign() {
  if (typeof localStorage === 'undefined') {
    return createInitialCampaign();
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialCampaign();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return createInitialCampaign();

    const base = createInitialCampaign();
    const unlockedHeroes = Array.isArray(parsed.unlockedHeroes)
      ? parsed.unlockedHeroes.filter((id) => HEROES[id])
      : base.unlockedHeroes;
    if (unlockedHeroes.length === 0) unlockedHeroes.push(...base.unlockedHeroes);

    const relicInventory = Array.isArray(parsed.relicInventory)
      ? parsed.relicInventory.filter((id) => RELICS[id])
      : base.relicInventory;

    const merged = cloneState({
      unlockedHeroes: [...new Set(unlockedHeroes)],
      gold: Number.isFinite(parsed.gold) ? parsed.gold : base.gold,
      relicInventory,
      currentStageIndex: parsed.currentStageIndex ?? 0,
      highestUnlockedStage: parsed.highestUnlockedStage ?? 0,
      completedStages: Array.isArray(parsed.completedStages) ? parsed.completedStages : [],
      completedPuzzles: Array.isArray(parsed.completedPuzzles) ? parsed.completedPuzzles : [],
      squad: Array.isArray(parsed.squad) && parsed.squad.length > 0 ? parsed.squad : base.squad,
      heroConfigs: parsed.heroConfigs || base.heroConfigs,
    });

    // Keep squad entries synced with valid unlocked heroes
    merged.squad = merged.squad.filter((u) => merged.unlockedHeroes.includes(u.heroId));
    if (merged.squad.length === 0) {
      merged.squad = base.squad;
    }

    return merged;
  } catch {
    return createInitialCampaign();
  }
}

export function saveCampaign(state) {
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota / privacy mode errors cleanly
    }
  }
  return state;
}

export function resetCampaign() {
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage access errors
    }
  }
  return createInitialCampaign();
}

export function getStage(index) {
  const safeIndex = Math.max(0, Math.min(CAMPAIGN_STAGES.length - 1, Number(index) || 0));
  return CAMPAIGN_STAGES[safeIndex];
}

export function getStageEnemyPlacements(stage) {
  const targetStage =
    typeof stage === 'number'
      ? getStage(stage)
      : typeof stage === 'string'
        ? CAMPAIGN_STAGES.find((s) => s.id === stage) || CAMPAIGN_STAGES[0]
        : stage;
  if (!targetStage || !Array.isArray(targetStage.enemies)) return [];

  return targetStage.enemies.map((e) => ({
    heroId: e.heroId,
    row: e.row,
    col: e.col,
    scale: Number.isFinite(e.scale) ? e.scale : 1,
    relicId: e.relicId && RELICS[e.relicId] ? e.relicId : null,
    aliasZh: e.aliasZh,
    aliasEn: e.aliasEn,
    gambits: cloneDefaultGambits(e.heroId),
  }));
}

export function placeHeroInSquad(state, heroId, row, col, maxSquad = 6) {
  if (!HEROES[heroId]) return state;
  if (row !== 0 && row !== 1) return state;
  if (col < 0 || col > 2) return state;

  const next = cloneState(state);
  if (!next.unlockedHeroes.includes(heroId)) return state;

  const existingIdx = next.squad.findIndex((u) => u.heroId === heroId);
  const occupantIdx = next.squad.findIndex((u) => u.row === row && u.col === col);

  if (existingIdx !== -1 && occupantIdx === existingIdx) {
    return next;
  }

  if (existingIdx !== -1 && occupantIdx !== -1) {
    // Swap positions between the two squad members
    const moving = next.squad[existingIdx];
    const occupant = next.squad[occupantIdx];
    const oldRow = moving.row;
    const oldCol = moving.col;
    moving.row = row;
    moving.col = col;
    occupant.row = oldRow;
    occupant.col = oldCol;
    return next;
  }

  if (existingIdx !== -1) {
    // Move hero already in squad to empty slot
    next.squad[existingIdx].row = row;
    next.squad[existingIdx].col = col;
    return next;
  }

  const cfg = next.heroConfigs[heroId] || {
    relicId: null,
    gambits: cloneDefaultGambits(heroId),
  };
  const newEntry = {
    heroId,
    row,
    col,
    relicId: cfg.relicId,
    gambits: cloneGambits(cfg.gambits, heroId),
  };

  if (occupantIdx !== -1) {
    // Replace occupant, saving its latest config first
    const occupant = next.squad[occupantIdx];
    next.heroConfigs[occupant.heroId] = {
      relicId: occupant.relicId,
      gambits: cloneGambits(occupant.gambits, occupant.heroId),
    };
    next.squad[occupantIdx] = newEntry;
    return next;
  }

  // Add to empty slot if within maxSquad
  const cap = Number.isFinite(maxSquad) ? maxSquad : 6;
  if (next.squad.length >= cap) {
    return state;
  }
  next.squad.push(newEntry);
  return next;
}

export function removeHeroFromSquad(state, row, col) {
  const next = cloneState(state);
  const idx = next.squad.findIndex((u) => u.row === row && u.col === col);
  if (idx === -1) return next;
  if (next.squad.length <= 1) return state;

  const [removed] = next.squad.splice(idx, 1);
  next.heroConfigs[removed.heroId] = {
    relicId: removed.relicId,
    gambits: cloneGambits(removed.gambits, removed.heroId),
  };
  return next;
}

export function equipRelic(state, heroId, relicId) {
  if (!HEROES[heroId]) return state;
  const next = cloneState(state);

  if (relicId === null || relicId === undefined) {
    next.heroConfigs[heroId].relicId = null;
    syncHeroConfigToSquad(next, heroId);
    return next;
  }

  if (!RELICS[relicId]) return state;
  const ownedCount = next.relicInventory.filter((id) => id === relicId).length;
  if (ownedCount === 0) return state;

  // Unequip from previous holder(s) if equipping would exceed owned copy count
  const squadIds = new Set(next.squad.map((u) => u.heroId));
  const otherHolders = HERO_IDS.filter(
    (id) => id !== heroId && next.heroConfigs[id]?.relicId === relicId
  ).sort((a, b) => Number(squadIds.has(a)) - Number(squadIds.has(b)));

  let excess = otherHolders.length + 1 - ownedCount;
  for (let i = 0; i < otherHolders.length && excess > 0; i += 1, excess -= 1) {
    const holderId = otherHolders[i];
    next.heroConfigs[holderId].relicId = null;
    syncHeroConfigToSquad(next, holderId);
  }

  next.heroConfigs[heroId].relicId = relicId;
  syncHeroConfigToSquad(next, heroId);
  return next;
}

export function buyRelic(state, relicId) {
  const relic = RELICS[relicId];
  if (!relic) return state;
  if ((state.gold || 0) < relic.cost) return state;

  const next = cloneState(state);
  next.gold -= relic.cost;
  next.relicInventory.push(relicId);
  return next;
}

export function updateHeroGambits(state, heroId, gambits) {
  if (!HEROES[heroId]) return state;
  const next = cloneState(state);
  next.heroConfigs[heroId].gambits = cloneGambits(gambits, heroId);
  syncHeroConfigToSquad(next, heroId);
  return next;
}

export function resetHeroGambits(state, heroId) {
  if (!HEROES[heroId]) return state;
  return updateHeroGambits(state, heroId, cloneDefaultGambits(heroId));
}

export function markPuzzleSolved(state, puzzleId) {
  if (!puzzleId || typeof puzzleId !== 'string') return state;
  const next = cloneState(state);
  if (!next.completedPuzzles.includes(puzzleId)) {
    next.completedPuzzles.push(puzzleId);
  }
  return next;
}

export function getPuzzle(indexOrId) {
  if (typeof indexOrId === 'string') {
    return TACTICAL_PUZZLES.find((p) => p.id === indexOrId) || TACTICAL_PUZZLES[0];
  }
  const safeIndex = Math.max(
    0,
    Math.min(TACTICAL_PUZZLES.length - 1, Number(indexOrId) || 0)
  );
  return TACTICAL_PUZZLES[safeIndex];
}

function unlockHeroInState(next, heroId) {
  if (!heroId || !HEROES[heroId]) return;
  if (!next.unlockedHeroes.includes(heroId)) {
    next.unlockedHeroes.push(heroId);
  }
  if (!next.heroConfigs[heroId]) {
    next.heroConfigs[heroId] = {
      relicId: null,
      gambits: cloneDefaultGambits(heroId),
    };
  }
}

export function applyStageVictory(state, stageIndex) {
  const stage = CAMPAIGN_STAGES[stageIndex];
  if (!stage) return state;

  const next = cloneState(state);
  const isFirstClear = !next.completedStages.includes(stage.id);

  if (isFirstClear) {
    next.gold += stage.rewardGold;
    next.completedStages.push(stage.id);

    unlockHeroInState(next, stage.unlockRecruit);
    unlockHeroInState(next, stage.unlockRecruit2);

    if (stage.rewardRelic && RELICS[stage.rewardRelic]) {
      if (!next.relicInventory.includes(stage.rewardRelic)) {
        next.relicInventory.push(stage.rewardRelic);
      }
    }

    next.highestUnlockedStage = Math.max(
      next.highestUnlockedStage,
      Math.min(CAMPAIGN_STAGES.length - 1, stageIndex + 1)
    );
    if (stageIndex === state.currentStageIndex) {
      next.currentStageIndex = Math.min(CAMPAIGN_STAGES.length - 1, stageIndex + 1);
    }
  } else {
    next.gold += Math.round(stage.rewardGold * 0.4);
  }

  return next;
}

function makePlacement(heroId, row, col, opts = {}) {
  return {
    heroId,
    row,
    col,
    scale: opts.scale ?? 1,
    relicId: opts.relicId ?? null,
    aliasZh: opts.aliasZh,
    aliasEn: opts.aliasEn,
    gambits: cloneDefaultGambits(heroId),
  };
}

export function createSandboxPreset(presetId = 'classic_3v3') {
  if (presetId === 'tianlong_wudang') {
    return {
      presetId: 'tianlong_wudang',
      arenaId: 'guangming',
      seed: 5801,
      playerPlacements: [
        makePlacement('qiaofeng', 0, 0, { relicId: 'ruanwei_armor' }),
        makePlacement('zhangsanfeng', 0, 1, { relicId: 'taiji_pendant' }),
        makePlacement('guojing', 0, 2, { relicId: 'jiuyin_page' }),
        makePlacement('duanyu', 1, 0, { relicId: 'xixing_jade' }),
        makePlacement('weixiaobao', 1, 2, { relicId: 'lingbo_scroll' }),
      ],
      enemyPlacements: [
        makePlacement('yangguo', 0, 0, { relicId: 'yitian_tassel' }),
        makePlacement('linghuchong', 0, 2, { relicId: 'jiuyin_page' }),
        makePlacement('xiaolongnv', 1, 0, { relicId: 'lingbo_scroll' }),
        makePlacement('dongfang', 1, 1, { relicId: 'xixing_jade' }),
        makePlacement('chenglingsu', 1, 2, { relicId: 'jiuhua_pill' }),
      ],
    };
  }

  if (presetId === 'legends_5v5') {
    return {
      presetId: 'legends_5v5',
      arenaId: 'guangming',
      seed: 5501,
      playerPlacements: [
        makePlacement('guojing', 0, 0, { relicId: 'ruanwei_armor' }),
        makePlacement('zhangwuji', 0, 1, { relicId: 'taiji_pendant' }),
        makePlacement('linghuchong', 0, 2, { relicId: 'yitian_tassel' }),
        makePlacement('huangrong', 1, 0, { relicId: 'jinshe_dart' }),
        makePlacement('chenglingsu', 1, 2, { relicId: 'jiuhua_pill' }),
      ],
      enemyPlacements: [
        makePlacement('yangguo', 0, 0, { relicId: 'yitian_tassel' }),
        makePlacement('zhangwuji', 0, 1, { relicId: 'ruanwei_armor' }),
        makePlacement('guojing', 0, 2, { relicId: 'jiuyin_page' }),
        makePlacement('xiaolongnv', 1, 0, { relicId: 'lingbo_scroll' }),
        makePlacement('dongfang', 1, 2, { relicId: 'xixing_jade' }),
      ],
    };
  }

  if (presetId === 'huashan_6v6') {
    return {
      presetId: 'huashan_6v6',
      arenaId: 'huashan',
      seed: 6601,
      playerPlacements: [
        makePlacement('guojing', 0, 0, { relicId: 'ruanwei_armor' }),
        makePlacement('zhangwuji', 0, 1, { relicId: 'taiji_pendant' }),
        makePlacement('yangguo', 0, 2, { relicId: 'yitian_tassel' }),
        makePlacement('huangrong', 1, 0, { relicId: 'jinshe_dart' }),
        makePlacement('xiaolongnv', 1, 1, { relicId: 'lingbo_scroll' }),
        makePlacement('chenglingsu', 1, 2, { relicId: 'jiuhua_pill' }),
      ],
      enemyPlacements: [
        makePlacement('guojing', 0, 0, { relicId: 'ruanwei_armor' }),
        makePlacement('zhangwuji', 0, 1, { relicId: 'jiuhua_pill' }),
        makePlacement('linghuchong', 0, 2, { relicId: 'yitian_tassel' }),
        makePlacement('dongfang', 1, 0, { relicId: 'xixing_jade' }),
        makePlacement('yangguo', 1, 1, { relicId: 'jiuyin_page' }),
        makePlacement('chenglingsu', 1, 2, { relicId: 'taiji_pendant' }),
      ],
    };
  }

  return {
    presetId: 'classic_3v3',
    arenaId: 'xiangyang',
    seed: 3301,
    playerPlacements: [
      makePlacement('guojing', 0, 1, { relicId: 'ruanwei_armor' }),
      makePlacement('linghuchong', 0, 0, { relicId: 'jinshe_dart' }),
      makePlacement('chenglingsu', 1, 1),
    ],
    enemyPlacements: [
      makePlacement('yangguo', 0, 0, { relicId: 'yitian_tassel' }),
      makePlacement('huangrong', 1, 0),
      makePlacement('dongfang', 1, 2, { relicId: 'lingbo_scroll' }),
    ],
  };
}
