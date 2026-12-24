// Pure campaign progression, squad management, relic inventory, save/load, and sandbox presets
// for Kuang-Zhan (狂戰). Safe in Node (guards localStorage access).

import {
  HEROES,
  HERO_IDS,
  SKILLS,
  BONDS,
  RELICS,
  RELIC_IDS,
  ARENAS,
  FORMATIONS,
  FORMATION_IDS,
  STRATAGEMS,
  STRATAGEM_IDS,
  PROMOTION_TIERS,
  TOWER_MUTATOR_IDS,
  TOWER_BOONS,
  CAMPAIGN_STAGES,
  TACTICAL_PUZZLES,
  cloneDefaultGambits,
} from '../data/roster.js';
import { createRng, previewBattle } from './battle.js';

export const STORAGE_KEY = 'kuang_zhan_save_v1';

function normalizeTier(tier) {
  const n = Math.floor(Number(tier) || 1);
  return Math.max(1, Math.min(3, n));
}

function cloneGambits(gambits, heroId) {
  if (!Array.isArray(gambits)) return cloneDefaultGambits(heroId);
  return gambits.map((g) => ({
    skillId: g.skillId,
    cond1: g.cond1 || 'any',
    cond2: g.cond2 || 'any',
    enabled: g.enabled !== false,
  }));
}

function normalizeLoadoutSlot(slot) {
  if (!slot || typeof slot !== 'object' || !Array.isArray(slot.squad)) return null;
  const seenHeroes = new Set();
  const seenSlots = new Set();
  const squad = [];
  for (const u of slot.squad) {
    if (!u || !HEROES[u.heroId] || seenHeroes.has(u.heroId)) continue;
    const row = u.row === 1 ? 1 : 0;
    const col = Math.max(0, Math.min(2, Number(u.col) || 0));
    const slotKey = `${row},${col}`;
    if (seenSlots.has(slotKey)) continue;
    seenHeroes.add(u.heroId);
    seenSlots.add(slotKey);
    squad.push({ heroId: u.heroId, row, col });
  }
  if (squad.length === 0) return null;
  const formationId =
    slot.formationId && FORMATIONS[slot.formationId] ? slot.formationId : 'none';
  const stratagemId =
    slot.stratagemId && STRATAGEMS[slot.stratagemId] ? slot.stratagemId : 'none';
  const namesZh = squad.slice(0, 3).map((u) => HEROES[u.heroId].zh).join('・');
  const namesEn = squad.slice(0, 3).map((u) => HEROES[u.heroId].en.split(' ')[0]).join(' · ');
  const suffixZh = squad.length > 3 ? ` 等${squad.length}人` : '';
  const suffixEn = squad.length > 3 ? ` (${squad.length})` : '';
  return {
    labelZh: typeof slot.labelZh === 'string' && slot.labelZh ? slot.labelZh : `${namesZh}${suffixZh}`,
    labelEn: typeof slot.labelEn === 'string' && slot.labelEn ? slot.labelEn : `${namesEn}${suffixEn}`,
    formationId,
    stratagemId,
    squad,
  };
}

function normalizeLoadouts(loadouts) {
  const src = Array.isArray(loadouts) ? loadouts : [];
  return [
    normalizeLoadoutSlot(src[0]),
    normalizeLoadoutSlot(src[1]),
    normalizeLoadoutSlot(src[2]),
  ];
}

function buildDefaultHeroConfigs() {
  const configs = {};
  for (const id of HERO_IDS) {
    configs[id] = {
      relicId: null,
      tier: 1,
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
      tier: normalizeTier(src?.tier),
      gambits: cloneGambits(src?.gambits, id),
    };
  }

  const squad = (Array.isArray(state.squad) ? state.squad : [])
    .filter((u) => u && HEROES[u.heroId])
    .map((u) => ({
      heroId: u.heroId,
      row: u.row === 1 ? 1 : 0,
      col: Math.max(0, Math.min(2, Number(u.col) || 0)),
      tier: normalizeTier(u.tier ?? heroConfigs[u.heroId]?.tier ?? 1),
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
    formationId: state.formationId && FORMATIONS[state.formationId] ? state.formationId : 'none',
    stratagemId: state.stratagemId && STRATAGEMS[state.stratagemId] ? state.stratagemId : 'none',
    bestTowerFloor: Math.max(0, Math.floor(Number(state.bestTowerFloor) || 0)),
    loadouts: normalizeLoadouts(state.loadouts),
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
      unit.tier = normalizeTier(cfg.tier);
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
    formationId: 'none',
    stratagemId: 'none',
    bestTowerFloor: 0,
    loadouts: [null, null, null],
    squad: [
      {
        heroId: 'guojing',
        row: 0,
        col: 1,
        tier: 1,
        relicId: null,
        gambits: cloneDefaultGambits('guojing'),
      },
      {
        heroId: 'linghuchong',
        row: 0,
        col: 0,
        tier: 1,
        relicId: null,
        gambits: cloneDefaultGambits('linghuchong'),
      },
      {
        heroId: 'chenglingsu',
        row: 1,
        col: 1,
        tier: 1,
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
      formationId: parsed.formationId ?? base.formationId,
      stratagemId: parsed.stratagemId ?? base.stratagemId,
      bestTowerFloor: Number.isFinite(parsed.bestTowerFloor) ? parsed.bestTowerFloor : 0,
      loadouts: parsed.loadouts ?? base.loadouts,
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
    tier: 1,
    gambits: cloneDefaultGambits(heroId),
  };
  const newEntry = {
    heroId,
    row,
    col,
    tier: normalizeTier(cfg.tier),
    relicId: cfg.relicId,
    gambits: cloneGambits(cfg.gambits, heroId),
  };

  if (occupantIdx !== -1) {
    // Replace occupant, saving its latest config first
    const occupant = next.squad[occupantIdx];
    next.heroConfigs[occupant.heroId] = {
      relicId: occupant.relicId,
      tier: normalizeTier(occupant.tier),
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
    tier: normalizeTier(removed.tier),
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
      tier: 1,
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

export function setFormation(state, formationId) {
  if (!FORMATIONS[formationId]) return state;
  const next = cloneState(state);
  next.formationId = formationId;
  return next;
}

export function setStratagem(state, stratagemId) {
  if (!STRATAGEMS[stratagemId]) return state;
  const next = cloneState(state);
  next.stratagemId = stratagemId;
  return next;
}

export function promoteHero(state, heroId) {
  if (!HEROES[heroId]) return state;
  const currentTier = normalizeTier(state.heroConfigs?.[heroId]?.tier);
  if (currentTier >= 3) return state;
  const nextTier = currentTier + 1;
  const cost = PROMOTION_TIERS[nextTier]?.cost || 0;
  if ((state.gold || 0) < cost) return state;

  const next = cloneState(state);
  next.gold -= cost;
  next.heroConfigs[heroId].tier = nextTier;
  syncHeroConfigToSquad(next, heroId);
  return next;
}

export function recordTowerBest(state, floor) {
  const safeFloor = Math.max(0, Math.floor(Number(floor) || 0));
  const next = cloneState(state);
  next.bestTowerFloor = Math.max(next.bestTowerFloor || 0, safeFloor);
  return next;
}

// ── Endless Tower Pure State Machine (無盡論劍塔) ──

const ARENA_IDS = Object.freeze(Object.keys(ARENAS));
const NON_CALM_MUTATOR_IDS = Object.freeze(TOWER_MUTATOR_IDS.filter((id) => id !== 'calm'));
const BOSS_FORMATIONS = Object.freeze(['spearhead', 'bagua', 'cloudstep', 'yinyang', 'dipper']);
const FRONT_SLOT_ORDER = Object.freeze([1, 0, 2]);
const BACK_SLOT_ORDER = Object.freeze([1, 0, 2]);

function pickOpenSlot(occupiedSet, preferRow) {
  const rowOrder = preferRow === 1 ? [1, 0] : [0, 1];
  for (const row of rowOrder) {
    const cols = row === 0 ? FRONT_SLOT_ORDER : BACK_SLOT_ORDER;
    for (const col of cols) {
      const key = `${row},${col}`;
      if (!occupiedSet.has(key)) {
        occupiedSet.add(key);
        return { row, col };
      }
    }
  }
  return null;
}

function shuffleDeterministic(items, rng) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function cloneTowerRun(runState) {
  const heroConfigs = {};
  for (const id of HERO_IDS) {
    const src = runState.heroConfigs?.[id];
    heroConfigs[id] = {
      relicId: src?.relicId && RELICS[src.relicId] ? src.relicId : null,
      tier: normalizeTier(src?.tier),
      gambits: cloneGambits(src?.gambits, id),
    };
  }

  const squad = (Array.isArray(runState.squad) ? runState.squad : [])
    .filter((u) => u && HEROES[u.heroId])
    .map((u) => ({
      heroId: u.heroId,
      row: u.row === 1 ? 1 : 0,
      col: Math.max(0, Math.min(2, Number(u.col) || 0)),
      tier: normalizeTier(u.tier ?? heroConfigs[u.heroId]?.tier ?? 1),
      relicId: u.relicId && RELICS[u.relicId] ? u.relicId : null,
      gambits: cloneGambits(u.gambits, u.heroId),
    }));

  const currentFloor = runState.currentFloor
    ? {
        ...runState.currentFloor,
        enemies: (runState.currentFloor.enemies || []).map((e) => ({
          ...e,
          gambits: cloneGambits(e.gambits, e.heroId),
        })),
      }
    : generateTowerFloor(runState.floor || 1, runState.runSeed || 1001);

  return {
    unlockedHeroes: [...new Set((runState.unlockedHeroes || []).filter((id) => HEROES[id]))],
    squad,
    floor: Math.max(1, Math.floor(Number(runState.floor) || 1)),
    maxSquad: Math.max(3, Math.min(6, Math.floor(Number(runState.maxSquad) || 3))),
    boons: [...(runState.boons || [])],
    relicInventory: [...(runState.relicInventory || []).filter((id) => RELICS[id])],
    formationId: runState.formationId && FORMATIONS[runState.formationId] ? runState.formationId : 'none',
    stratagemId: runState.stratagemId && STRATAGEMS[runState.stratagemId] ? runState.stratagemId : 'none',
    pendingChoices: Array.isArray(runState.pendingChoices)
      ? runState.pendingChoices.map((c) => ({ ...c }))
      : null,
    runSeed: Number.isFinite(Number(runState.runSeed)) ? Math.floor(Number(runState.runSeed)) : 1001,
    heroConfigs,
    currentFloor,
  };
}

export function generateTowerFloor(floor, runSeed = 1001) {
  const safeFloor = Math.max(1, Math.floor(Number(floor) || 1));
  const safeRunSeed = Number.isFinite(Number(runSeed)) ? Math.floor(Number(runSeed)) : 1001;
  const seed = ((safeRunSeed + safeFloor * 7919) >>> 0) || 1001;
  const rng = createRng(seed);

  const arenaId = ARENA_IDS[(safeFloor - 1) % ARENA_IDS.length];
  const mutatorId =
    safeFloor === 1
      ? 'calm'
      : NON_CALM_MUTATOR_IDS[Math.floor(rng() * NON_CALM_MUTATOR_IDS.length)];
  const isBoss = safeFloor % 3 === 0;
  const enemyCount = safeFloor === 1 ? 3 : safeFloor <= 3 ? 4 : safeFloor <= 5 ? 5 : 6;
  const baseScale = Math.round((0.68 + (safeFloor - 1) * 0.08) * 1000) / 1000;
  const enemyFormationId = isBoss
    ? BOSS_FORMATIONS[Math.floor(rng() * BOSS_FORMATIONS.length)]
    : 'none';

  const pickedIds = shuffleDeterministic(HERO_IDS, rng).slice(0, enemyCount);
  const occupied = new Set();
  const enemies = pickedIds.map((heroId, idx) => {
    const hero = HEROES[heroId];
    const slot = pickOpenSlot(occupied, hero.preferRow ?? 0) || { row: 0, col: idx % 3 };
    const isBossLead = isBoss && idx === 0;
    const scale = isBossLead ? Math.round((baseScale + 0.12) * 1000) / 1000 : baseScale;
    const relicId = isBossLead ? RELICS[RELIC_IDS[Math.floor(rng() * RELIC_IDS.length)]].id : null;
    const tier = isBossLead && safeFloor >= 6 ? 2 : 1;

    return {
      heroId,
      row: slot.row,
      col: slot.col,
      scale,
      tier,
      relicId,
      aliasZh: isBossLead ? `塔主・${hero.zh}` : hero.zh,
      aliasEn: isBossLead ? `Warden ${hero.en}` : hero.en,
      gambits: cloneDefaultGambits(heroId),
    };
  });

  return {
    floor: safeFloor,
    arenaId,
    mutatorId,
    isBoss,
    enemyFormationId,
    scale: baseScale,
    seed,
    enemies,
  };
}

export function createTowerRun(seed = Date.now() % 100000) {
  const runSeed = Number.isFinite(Number(seed)) ? Math.floor(Number(seed)) : 1001;
  const heroConfigs = buildDefaultHeroConfigs();
  const starterIds = ['guojing', 'linghuchong', 'chenglingsu'];

  return {
    unlockedHeroes: [...starterIds],
    squad: [
      {
        heroId: 'guojing',
        row: 0,
        col: 1,
        tier: 1,
        relicId: null,
        gambits: cloneDefaultGambits('guojing'),
      },
      {
        heroId: 'linghuchong',
        row: 0,
        col: 0,
        tier: 1,
        relicId: null,
        gambits: cloneDefaultGambits('linghuchong'),
      },
      {
        heroId: 'chenglingsu',
        row: 1,
        col: 1,
        tier: 1,
        relicId: null,
        gambits: cloneDefaultGambits('chenglingsu'),
      },
    ],
    floor: 1,
    maxSquad: 3,
    boons: [],
    relicInventory: [],
    formationId: 'none',
    stratagemId: 'none',
    pendingChoices: null,
    runSeed,
    heroConfigs,
    currentFloor: generateTowerFloor(1, runSeed),
  };
}

export function generateTowerChoices(runState) {
  const safeFloor = Math.max(1, Math.floor(Number(runState.floor) || 1));
  const safeRunSeed = Number.isFinite(Number(runState.runSeed)) ? Math.floor(Number(runState.runSeed)) : 1001;
  const rng = createRng(((safeRunSeed + safeFloor * 3571) >>> 0) || 3571);
  const usedIds = new Set();

  const pickPromotableHero = (excludedHeroId = null) => {
    const squadIds = (runState.squad || []).map((u) => u.heroId);
    const deployedCandidates = squadIds.filter(
      (id) => id !== excludedHeroId && normalizeTier(runState.heroConfigs?.[id]?.tier) < 3
    );
    if (deployedCandidates.length > 0) {
      return deployedCandidates[Math.floor(rng() * deployedCandidates.length)];
    }
    const unlockedCandidates = (runState.unlockedHeroes || []).filter(
      (id) => id !== excludedHeroId && normalizeTier(runState.heroConfigs?.[id]?.tier) < 3
    );
    if (unlockedCandidates.length > 0) {
      return unlockedCandidates[Math.floor(rng() * unlockedCandidates.length)];
    }
    return null;
  };

  const makeBoonChoice = (avoidId = null) => {
    const pool = TOWER_BOONS.filter((b) => `boon_${b.id}` !== avoidId && !usedIds.has(`boon_${b.id}`));
    const list = pool.length > 0 ? pool : TOWER_BOONS;
    const boon = list[Math.floor(rng() * list.length)];
    const choice = {
      id: `boon_${boon.id}`,
      kind: 'boon',
      boonId: boon.id,
      zh: `江湖奇遇・${boon.zh}`,
      en: `Boon: ${boon.en}`,
      descZh: boon.descZh,
      descEn: boon.descEn,
    };
    usedIds.add(choice.id);
    return choice;
  };

  const makePromoteChoice = (heroId) => {
    const hero = HEROES[heroId];
    const nextTier = normalizeTier(runState.heroConfigs?.[heroId]?.tier) + 1;
    const tierInfo = PROMOTION_TIERS[nextTier] || PROMOTION_TIERS[3];
    const choice = {
      id: `promote_${heroId}`,
      kind: 'promote',
      heroId,
      zh: `境界突破・${hero.zh}`,
      en: `Promote ${hero.en}`,
      descZh: `${hero.zh} 突破至${tierInfo.zh}`,
      descEn: `Advance ${hero.en} to ${tierInfo.en}`,
    };
    usedIds.add(choice.id);
    return choice;
  };

  // Choice A: Recruit an unowned hero (if < 12 unlocked), else Promote a deployed hero
  let choiceA = null;
  let promotedHeroA = null;
  const unownedHeroes = HERO_IDS.filter((id) => !(runState.unlockedHeroes || []).includes(id));
  if (unownedHeroes.length > 0) {
    const heroId = unownedHeroes[Math.floor(rng() * unownedHeroes.length)];
    const hero = HEROES[heroId];
    choiceA = {
      id: `recruit_${heroId}`,
      kind: 'recruit',
      heroId,
      zh: `招募俠客・${hero.zh}`,
      en: `Recruit ${hero.en}`,
      descZh: hero.titleZh,
      descEn: hero.titleEn,
    };
    usedIds.add(choiceA.id);
  } else {
    const heroId = pickPromotableHero();
    if (heroId) {
      promotedHeroA = heroId;
      choiceA = makePromoteChoice(heroId);
    } else {
      choiceA = makeBoonChoice();
    }
  }

  // Choice B: Acquire a random unowned Relic (prioritizing rare/legendary relics >= 135 gold), else Promote
  let choiceB = null;
  const ownedRelics = new Set(runState.relicInventory || []);
  const unownedRelics = RELIC_IDS.filter((id) => !ownedRelics.has(id));
  if (unownedRelics.length > 0) {
    const rareUnowned = unownedRelics.filter((id) => (RELICS[id].cost || 0) >= 135);
    const pool = rareUnowned.length > 0 ? rareUnowned : unownedRelics;
    const relicId = pool[Math.floor(rng() * pool.length)];
    const relic = RELICS[relicId];
    choiceB = {
      id: `relic_${relicId}`,
      kind: 'relic',
      relicId,
      zh: `神兵秘笈・${relic.zh}`,
      en: `Relic: ${relic.en}`,
      descZh: relic.descZh,
      descEn: relic.descEn,
    };
    usedIds.add(choiceB.id);
  } else {
    const heroId = pickPromotableHero(promotedHeroA);
    if (heroId) {
      choiceB = makePromoteChoice(heroId);
    } else {
      choiceB = makeBoonChoice();
    }
  }

  // Choice C: Permanent team Boon from TOWER_BOONS
  const choiceC = makeBoonChoice();

  return [choiceA, choiceB, choiceC];
}

export function applyTowerChoice(runState, choiceIndex) {
  const next = cloneTowerRun(runState);
  const choices =
    Array.isArray(next.pendingChoices) && next.pendingChoices.length > 0
      ? next.pendingChoices
      : generateTowerChoices(next);
  const choice = choices[choiceIndex];
  if (!choice) return runState;

  const nextFloor = next.floor + 1;
  const nextMaxSquad = Math.min(6, 3 + Math.floor(nextFloor / 2));

  if (choice.kind === 'recruit' && HEROES[choice.heroId]) {
    if (!next.unlockedHeroes.includes(choice.heroId)) {
      next.unlockedHeroes.push(choice.heroId);
    }
    if (!next.heroConfigs[choice.heroId]) {
      next.heroConfigs[choice.heroId] = {
        relicId: null,
        tier: 1,
        gambits: cloneDefaultGambits(choice.heroId),
      };
    }
    const alreadyInSquad = next.squad.some((u) => u.heroId === choice.heroId);
    if (!alreadyInSquad && next.squad.length < nextMaxSquad) {
      const occupied = new Set(next.squad.map((u) => `${u.row},${u.col}`));
      const slot = pickOpenSlot(occupied, HEROES[choice.heroId].preferRow ?? 0);
      if (slot) {
        const cfg = next.heroConfigs[choice.heroId];
        next.squad.push({
          heroId: choice.heroId,
          row: slot.row,
          col: slot.col,
          tier: cfg.tier,
          relicId: cfg.relicId,
          gambits: cloneGambits(cfg.gambits, choice.heroId),
        });
      }
    }
  } else if (choice.kind === 'promote' && HEROES[choice.heroId]) {
    const cfg = next.heroConfigs[choice.heroId];
    if (cfg && cfg.tier < 3) {
      cfg.tier = normalizeTier(cfg.tier + 1);
      syncHeroConfigToSquad(next, choice.heroId);
    }
  } else if (choice.kind === 'relic' && RELICS[choice.relicId]) {
    if (!next.relicInventory.includes(choice.relicId)) {
      next.relicInventory.push(choice.relicId);
    }
  } else if (choice.kind === 'boon' && TOWER_BOONS.some((b) => b.id === choice.boonId)) {
    next.boons.push(choice.boonId);
  }

  next.maxSquad = nextMaxSquad;
  next.floor = nextFloor;
  next.pendingChoices = null;
  next.currentFloor = generateTowerFloor(nextFloor, next.runSeed);
  return next;
}

// ── Squad Loadout Slots (3 preset slots) ──

export function saveLoadoutSlot(state, slotIndex) {
  const idx = Number(slotIndex);
  if (!Number.isInteger(idx) || idx < 0 || idx > 2) return state;
  const next = cloneState(state);
  if (next.squad.length === 0) return state;

  const squadEntries = next.squad.map((u) => ({
    heroId: u.heroId,
    row: u.row,
    col: u.col,
  }));
  const namesZh = squadEntries.slice(0, 3).map((u) => HEROES[u.heroId].zh).join('・');
  const namesEn = squadEntries.slice(0, 3).map((u) => HEROES[u.heroId].en.split(' ')[0]).join(' · ');
  const suffixZh = squadEntries.length > 3 ? ` 等${squadEntries.length}人` : '';
  const suffixEn = squadEntries.length > 3 ? ` (${squadEntries.length})` : '';

  next.loadouts[idx] = {
    labelZh: `${namesZh}${suffixZh}`,
    labelEn: `${namesEn}${suffixEn}`,
    formationId: next.formationId,
    stratagemId: next.stratagemId,
    squad: squadEntries,
  };
  return next;
}

export function applyLoadoutSlot(state, slotIndex, maxSquad = 6) {
  const idx = Number(slotIndex);
  if (!Number.isInteger(idx) || idx < 0 || idx > 2) return state;
  const rawSlot = state.loadouts?.[idx];
  if (!rawSlot || !Array.isArray(rawSlot.squad) || rawSlot.squad.length === 0) return state;

  const next = cloneState(state);
  const unlockedSet = new Set(next.unlockedHeroes);
  const cap = Number.isFinite(maxSquad) ? Math.max(1, Math.min(6, Math.floor(maxSquad))) : 6;
  const seenHeroes = new Set();
  const seenSlots = new Set();
  const restored = [];

  for (const entry of rawSlot.squad) {
    if (restored.length >= cap) break;
    if (!entry || !HEROES[entry.heroId] || !unlockedSet.has(entry.heroId)) continue;
    if (seenHeroes.has(entry.heroId)) continue;
    const row = entry.row === 1 ? 1 : 0;
    const col = Math.max(0, Math.min(2, Number(entry.col) || 0));
    const key = `${row},${col}`;
    if (seenSlots.has(key)) continue;
    seenHeroes.add(entry.heroId);
    seenSlots.add(key);

    const cfg = next.heroConfigs[entry.heroId] || {
      relicId: null,
      tier: 1,
      gambits: cloneDefaultGambits(entry.heroId),
    };
    restored.push({
      heroId: entry.heroId,
      row,
      col,
      tier: normalizeTier(cfg.tier),
      relicId: cfg.relicId && RELICS[cfg.relicId] ? cfg.relicId : null,
      gambits: cloneGambits(cfg.gambits, entry.heroId),
    });
  }

  if (restored.length === 0) return state;

  next.squad = restored;
  next.formationId =
    rawSlot.formationId && FORMATIONS[rawSlot.formationId] ? rawSlot.formationId : 'none';
  next.stratagemId =
    rawSlot.stratagemId && STRATAGEMS[rawSlot.stratagemId] ? rawSlot.stratagemId : 'none';
  return next;
}

// ── Deterministic Auto-Recommend Squad Optimizer (< 40ms) ──

function scorePreviewOutcome(prev) {
  const winScore = prev.winner === 'player' ? 10000 : prev.winner === 'draw' ? 2000 : 0;
  return (
    winScore +
    prev.playerAlive * 250 -
    prev.enemyAlive * 220 +
    (prev.playerHpPct - prev.enemyHpPct) * 8
  );
}

function buildRecommendedPlacement(heroId, row, col, heroConfigs) {
  const cfg = heroConfigs?.[heroId];
  return {
    heroId,
    row,
    col,
    tier: normalizeTier(cfg?.tier),
    relicId: cfg?.relicId && RELICS[cfg.relicId] ? cfg.relicId : null,
    gambits: cloneGambits(cfg?.gambits, heroId),
  };
}

function assignRecommendedGrid(heroIds, heroConfigs, enemyHasColumnPiercer = false) {
  const frontPref = [];
  const backPref = [];
  for (const id of heroIds) {
    if ((HEROES[id]?.preferRow ?? 0) === 1) {
      backPref.push(id);
    } else {
      frontPref.push(id);
    }
  }

  const occupied = new Set();
  const placements = [];
  const placeInOrder = (id, rowOrder, colOrder) => {
    for (const row of rowOrder) {
      for (const col of colOrder) {
        const key = `${row},${col}`;
        if (!occupied.has(key)) {
          occupied.add(key);
          placements.push(buildRecommendedPlacement(id, row, col, heroConfigs));
          return;
        }
      }
    }
  };

  // Place frontliners first (preferring center, then edges), then backliners
  const frontCols = [1, 0, 2];
  const backCols = enemyHasColumnPiercer ? [0, 2, 1] : [1, 0, 2];
  for (const id of frontPref) {
    placeInOrder(id, [0, 1], frontCols);
  }
  for (const id of backPref) {
    placeInOrder(id, [1, 0], backCols);
  }
  return placements;
}

export function recommendBestSquadSetup({
  unlockedHeroes = [],
  heroConfigs = {},
  enemyPlacements = [],
  battleOptions = {},
  maxSquad = 6,
} = {}) {
  const unlocked = [...new Set((unlockedHeroes || []).filter((id) => HEROES[id]))];
  const pool = unlocked.length > 0 ? unlocked : HERO_IDS.slice(0, 3);
  const cap = Math.max(1, Math.min(6, Number(maxSquad) || 6, pool.length));

  const enemyTags = new Set();
  let enemyHighPpCount = 0;
  let enemyHasColumnPiercer = false;
  for (const e of enemyPlacements || []) {
    const eh = HEROES[e?.heroId];
    if (!eh) continue;
    for (const t of eh.tags || []) enemyTags.add(t);
    const ePp = (eh.stats?.pp || 0) + (e.relicId && RELICS[e.relicId]?.bonus?.pp ? RELICS[e.relicId].bonus.pp : 0);
    if (ePp >= 2) enemyHighPpCount += 1;
    if ((eh.skills || []).some((sid) => SKILLS[sid]?.pattern === 'column')) {
      enemyHasColumnPiercer = true;
    }
  }

  const heroScore = new Map();
  for (const id of pool) {
    const h = HEROES[id];
    const s = h.stats;
    const cfg = heroConfigs?.[id];
    const tier = normalizeTier(cfg?.tier);
    let score =
      (tier - 1) * 32 +
      (cfg?.relicId && RELICS[cfg.relicId] ? 16 : 0) +
      s.hp * 0.16 +
      Math.max(s.atk, s.mag) * 1.45 +
      (s.def + s.mdef) * 0.65 +
      s.init * 0.4;

    const skills = (h.skills || []).map((sid) => SKILLS[sid]).filter(Boolean);
    if (enemyTags.has('phantom') || enemyTags.has('aerial')) {
      if (skills.some((sk) => sk.truestrike || sk.bonusVsTag?.phantom || sk.bonusVsTag?.aerial)) {
        score += 18;
      }
      if (cfg?.relicId === 'dugu_sword_manual') score += 14;
    }
    if (enemyTags.has('heavy')) {
      if (skills.some((sk) => sk.damageType === 'mag' || sk.bonusVsTag?.heavy || (sk.ignoreDef || 0) >= 0.3)) {
        score += 14;
      }
    }
    if (enemyHighPpCount >= 2) {
      if (skills.some((sk) => sk.debuff === 'seal' || sk.stealPp || sk.drainPp || sk.targetPpBonusPct)) {
        score += 16;
      }
    }
    heroScore.set(id, score);
  }

  const byScore = [...pool].sort((a, b) => heroScore.get(b) - heroScore.get(a) || a.localeCompare(b));
  const frontPool = byScore.filter((id) => (HEROES[id].preferRow ?? 0) === 0);
  const backPool = byScore.filter((id) => (HEROES[id].preferRow ?? 0) === 1);

  const candidateHeroSets = [];
  const seenKeys = new Set();
  const addHeroSet = (ids) => {
    const unique = [];
    const used = new Set();
    for (const id of ids) {
      if (unique.length >= cap) break;
      if (!used.has(id) && HEROES[id]) {
        used.add(id);
        unique.push(id);
      }
    }
    for (const id of byScore) {
      if (unique.length >= cap) break;
      if (!used.has(id)) {
        used.add(id);
        unique.push(id);
      }
    }
    const key = [...unique].sort().join(',');
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      candidateHeroSets.push(unique);
    }
  };

  // Candidate 1: Balanced front + back core (tanks/bruisers up front + ranged/healer in back)
  const targetFront = Math.min(frontPool.length, Math.max(1, Math.ceil(cap / 2)));
  const targetBack = Math.min(backPool.length, cap - targetFront);
  addHeroSet([...frontPool.slice(0, targetFront), ...backPool.slice(0, targetBack)]);

  // Candidate 2: Bond-maximized squad from unlocked active BONDS
  const unlockedSet = new Set(pool);
  const availableBonds = BONDS.filter((b) => b.heroes.every((id) => unlockedSet.has(id))).sort(
    (a, b) =>
      heroScore.get(b.heroes[0]) +
      heroScore.get(b.heroes[1]) -
      (heroScore.get(a.heroes[0]) + heroScore.get(a.heroes[1]))
  );
  const bondIds = [];
  for (const bond of availableBonds) {
    if (bondIds.length + 2 <= cap) {
      for (const hId of bond.heroes) {
        if (!bondIds.includes(hId)) bondIds.push(hId);
      }
    }
  }
  addHeroSet(bondIds);

  // Candidate 3: Pure counter & tier highest-score squad
  addHeroSet(byScore.slice(0, cap));

  // Candidate 4: Sustain & Fortress (monk / healer / mystic / vanguard core)
  const sustainPool = [...pool].sort((a, b) => {
    const isSustain = (id) =>
      ['monk', 'healer', 'grandmaster', 'mystic', 'vanguard'].includes(HEROES[id].role) ? 1 : 0;
    return isSustain(b) - isSustain(a) || heroScore.get(b) - heroScore.get(a);
  });
  addHeroSet([...sustainPool.slice(0, Math.min(3, cap)), ...byScore]);

  // Candidate 5: High-INIT & offense blitz
  const blitzPool = [...pool].sort(
    (a, b) =>
      HEROES[b].stats.init * 2 +
      Math.max(HEROES[b].stats.atk, HEROES[b].stats.mag) -
      (HEROES[a].stats.init * 2 + Math.max(HEROES[a].stats.atk, HEROES[a].stats.mag))
  );
  addHeroSet(blitzPool.slice(0, cap));

  const evalCandidate = (squad, formationId, stratagemId) => {
    const preview = previewBattle(squad, enemyPlacements, {
      ...battleOptions,
      playerFormation: formationId,
      playerStratagem: stratagemId,
    });
    return {
      squad,
      formationId,
      stratagemId,
      preview,
      score: scorePreviewOutcome(preview),
    };
  };

  // Phase 1: Evaluate candidate squads with baseline stance
  const baseResults = candidateHeroSets.map((ids) =>
    evalCandidate(assignRecommendedGrid(ids, heroConfigs, enemyHasColumnPiercer), 'none', 'none')
  );
  baseResults.sort((a, b) => b.score - a.score);

  let best = baseResults[0];
  const topSquads = baseResults.slice(0, 2).map((r) => r.squad);

  // Phase 2: Evaluate formations on top 2 squads
  for (const sq of topSquads) {
    for (const fId of FORMATION_IDS) {
      if (fId === 'none') continue;
      const res = evalCandidate(sq, fId, 'none');
      if (res.score > best.score) best = res;
    }
  }

  // Phase 3: Evaluate stratagems on the winning squad + formation
  const bestSquad = best.squad;
  const bestFormation = best.formationId;
  for (const sId of STRATAGEM_IDS) {
    if (sId === 'none') continue;
    const res = evalCandidate(bestSquad, bestFormation, sId);
    if (res.score > best.score) best = res;
  }

  return {
    squad: best.squad,
    formationId: best.formationId,
    stratagemId: best.stratagemId,
    preview: best.preview,
  };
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
  if (presetId === 'legends_15_clash') {
    return {
      presetId: 'legends_15_clash',
      arenaId: 'huashan',
      seed: 1501,
      playerPlacements: [
        makePlacement('qiaofeng', 0, 0, { relicId: 'tulong_saber' }),
        makePlacement('saodiseng', 0, 1, { relicId: 'yijin_jing' }),
        makePlacement('guojing', 0, 2, { relicId: 'golden_bell' }),
        makePlacement('fengqingyang', 1, 0, { relicId: 'dugu_sword_manual' }),
        makePlacement('zhoubotong', 1, 1, { relicId: 'lingbo_scroll' }),
        makePlacement('linghuchong', 1, 2, { relicId: 'yitian_tassel' }),
      ],
      enemyPlacements: [
        makePlacement('zhangwuji', 0, 0, { relicId: 'ruanwei_armor' }),
        makePlacement('zhangsanfeng', 0, 1, { relicId: 'taiji_pendant' }),
        makePlacement('yangguo', 0, 2, { relicId: 'yitian_tassel' }),
        makePlacement('dongfang', 1, 0, { relicId: 'xixing_jade' }),
        makePlacement('xiaolongnv', 1, 1, { relicId: 'lingbo_scroll' }),
        makePlacement('duanyu', 1, 2, { relicId: 'jiuyin_page' }),
      ],
    };
  }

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
