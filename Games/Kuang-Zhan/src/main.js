import {
  ARENAS,
  CAMPAIGN_STAGES,
  FORMATIONS,
  FORMATION_IDS,
  GAMBIT_CONDITIONS,
  HEROES,
  HERO_IDS,
  PROMOTION_TIERS,
  RELICS,
  RELIC_IDS,
  ROLE_LABELS,
  SKILLS,
  STRATAGEMS,
  STRATAGEM_IDS,
  TACTICAL_PUZZLES,
  TIER3_AP_ROLES,
  TOWER_BOONS,
  TOWER_MUTATORS,
  cloneDefaultGambits,
  getDailyPuzzleIndex,
} from './data/roster.js';
import {
  computeActiveBonds,
  instantiateSquad,
  previewBattle,
  simulateBattle,
} from './engine/battle.js';
import {
  applyLoadoutSlot,
  applyStageVictory,
  applyTowerChoice,
  buyRelic,
  createSandboxPreset,
  createTowerRun,
  equipRelic,
  generateTowerChoices,
  getPuzzle,
  getStage,
  getStageEnemyPlacements,
  loadCampaign,
  markPuzzleSolved,
  placeHeroInSquad,
  promoteHero,
  recommendBestSquadSetup,
  recordTowerBest,
  removeHeroFromSquad,
  resetHeroGambits,
  saveCampaign,
  saveLoadoutSlot,
  setFormation,
  setStratagem,
  updateHeroGambits,
} from './engine/campaign.js';
import { analyzeTacticalMatchups } from './engine/matchup.js';
import { createWuxiaStage } from './scene/wuxia-stage.js';
import { createBattleDirector } from './scene/battle-director.js';
import { createWuxiaSfx } from './audio/sfx.js';

const I18N = {
  zh: {
    back_hub: '← 返回總覽',
    cutin_kicker: '✦ 合體奧義發動 ✦',
    title_eyebrow: 'HD-2D 厚塗立繪 × 3D 戰術編隊 × 真氣內勁連鎖',
    game_title: '狂戰',
    game_subtitle: 'KUANG-ZHAN · 十五群俠 3×2 論劍戰陣',
    title_desc:
      '排布十五位金庸群俠的 3×2 站位、陣法與錦囊妙計，以真氣 (AP) 出招、內勁 (PP) 見招拆招，施展封穴與蓮華復活、發動九組雙俠合體奧義決戰華山之巔！',
    btn_campaign: '踏入江湖・開始遠征',
    btn_continue: '重返江湖・繼續遠征',
    btn_tower: '無盡論劍塔・爬塔',
    btn_puzzle: '殘局破陣・每日論劍',
    btn_sandbox: '自由論劍沙盒',
    feat_1: '十五群俠精繪立繪',
    feat_2: '五大陣法與軍師妙算',
    feat_3: '九組雙俠合體奧義',
    feat_4: '十關遠征＋八道殘局',
    btn_menu: '主選單',
    btn_tower_restart: '↺ 新爬塔',
    btn_daily: '今日殘局',
    btn_hint: '💡 提示',
    btn_reset_puzzle: '↺ 重置',
    preset_3v3: '三俠初試',
    preset_5v5: '五絕交鋒',
    preset_tw: '天龍武當',
    preset_6v6: '華山滿編',
    preset_15: '宗師封神',
    preview_label: '戰果預測',
    preview_win: '預計獲勝',
    preview_lose: '預計惜敗',
    preview_draw: '勢均力敵',
    preview_hidden: '已隱藏預測',
    btn_shop: '秘笈閣',
    btn_short_tower: '論劍塔',
    btn_short_puzzle: '殘局',
    btn_to_sandbox: '沙盒',
    btn_to_campaign: '遠征',
    btn_visual_standee: '立繪卡',
    btn_visual_model: '3D動武',
    btn_arcs_on: '相剋線',
    btn_arcs_off: '相剋線(關)',
    btn_auto_squad: '✦ 妙算',
    roster_title: '群俠名冊（點選俠客後再點左方 3×2 格上陣）',
    roster_title_puzzle: '殘局固定陣容（無法換人與換秘笈，請換位與調整戰術逆轉！）',
    mini_grid_title: '我方 3×2 陣位',
    mini_grid_legend: '後排 ｜ 前排',
    btn_gambit: '⚙ 編輯戰術 / 突破',
    btn_battle: '開戰・論劍！',
    btn_pause: '暫停',
    btn_resume: '繼續',
    btn_log: '戰報',
    btn_skip: '直看結果 ⏭',
    log_title: '即時招式連鎖戰報',
    equip_relic: '配戴秘笈／神兵',
    relic_none: '— 未配戴秘笈 —',
    relic_locked: '（殘局模式固定秘笈，專注調位與戰術）',
    gambit_rules_title: '招式優先序與觸發條件（由上而下判定）',
    btn_preset_gambit: '一鍵套用名家預設',
    btn_remove_unit: '撤下陣位',
    btn_done: '完成調整',
    shop_title: '江湖秘笈閣',
    shop_sub: '購買十四大傳世秘笈與神兵，獲得 +AP、+PP、易筋淨化、獨孤破防或開場護罩',
    tower_choice_title: '江湖奇遇 · 三選一強化',
    tower_choice_sub: '選擇一項戰利品帶往下一層論劍台',
    btn_next_stage: '前往下一回',
    btn_next_puzzle: '下一道殘局',
    btn_tower_pick: '挑選江湖奇遇 ✦',
    btn_tower_retry_run: '重啟無盡爬塔',
    btn_back_prep: '調整戰陣',
    btn_replay: '再戰一次',
    deployed: '已上陣',
    front: '前',
    back: '後',
    squad_count: '陣容',
    win_heading: '大獲全勝',
    lose_heading: '惜敗而歸',
    draw_heading: '旗鼓相當',
    puzzle_win_heading: '殘局破解！',
    tower_win_heading: '登層克敵！',
    buy_btn: '購買',
    owned_lbl: '持有',
    tag_active: '真氣絕學',
    tag_passive: '內勁連鎖',
    tag_bond: '江湖羈絆',
    tag_ultimate: '合體奧義',
    tag_stratagem: '錦囊妙計',
    hint_place: '點選左方 3×2 格子放置：',
    hint_inspect: '再點一次可編輯戰術，或點空位移動：',
  },
  en: {
    back_hub: '← Game Hub',
    cutin_kicker: '✦ BOND ULTIMATE ✦',
    title_eyebrow: 'HD-2D PAINTERLY PORTRAITS × 3D TACTICAL FORMATION',
    game_title: 'KUANG-ZHAN',
    game_subtitle: 'WUXIA LEGENDS · 15 HEROES 3×2 AUTO-BATTLER',
    title_desc:
      'Command 15 painted martial legends with 5 Formations, 4 Stratagems, Seal & Lotus Revive, 9 Bond Ultimates, 8 Tactical Puzzles, and the Roguelike Endless Huashan Tower!',
    btn_campaign: 'Start Campaign',
    btn_continue: 'Continue Campaign',
    btn_tower: 'Endless Tower',
    btn_puzzle: 'Tactical Puzzles',
    btn_sandbox: 'Free Sandbox',
    feat_1: '15 Painted Portraits',
    feat_2: '5 Formations & Auto-Tactics',
    feat_3: '9 Bond Ultimates',
    feat_4: '10 Stages + 8 Puzzles',
    btn_menu: 'Menu',
    btn_tower_restart: '↺ New Run',
    btn_daily: 'Daily',
    btn_hint: '💡 Hint',
    btn_reset_puzzle: '↺ Reset',
    preset_3v3: '3v3 Duel',
    preset_5v5: '5v5 Masters',
    preset_tw: 'Tianlong & Wudang',
    preset_6v6: '6v6 Summit',
    preset_15: '6v6 Legends',
    preview_label: 'Battle Preview',
    preview_win: 'Projected Win',
    preview_lose: 'Projected Loss',
    preview_draw: 'Even Match',
    preview_hidden: 'Preview Hidden',
    btn_shop: 'Relics',
    btn_short_tower: 'Tower',
    btn_short_puzzle: 'Puzzles',
    btn_to_sandbox: 'Sandbox',
    btn_to_campaign: 'Campaign',
    btn_visual_standee: 'Card',
    btn_visual_model: '3D Action',
    btn_arcs_on: 'Arcs',
    btn_arcs_off: 'Arcs Off',
    btn_auto_squad: '✦ Auto',
    roster_title: 'Heroes (Select hero, then click a left 3×2 tile to deploy)',
    roster_title_puzzle: 'Locked Puzzle Squad (Win purely by 3×2 positioning & Gambits!)',
    mini_grid_title: 'Your 3×2 Grid',
    mini_grid_legend: 'Back | Front',
    btn_gambit: '⚙ Gambits / Promote',
    btn_battle: 'START BATTLE!',
    btn_pause: 'Pause',
    btn_resume: 'Resume',
    btn_log: 'Log',
    btn_skip: 'Skip ⏭',
    log_title: 'Live Combat Chain Log',
    equip_relic: 'Equipped Relic',
    relic_none: '— No Relic —',
    relic_locked: '(Relics are locked in Tactical Puzzles)',
    gambit_rules_title: 'Skill Priority & Conditions (Top to Bottom)',
    btn_preset_gambit: 'Apply Master Preset',
    btn_remove_unit: 'Remove from Grid',
    btn_done: 'Done',
    shop_title: 'Wuxia Relic Pavilion',
    shop_sub: '14 legendary relics granting +AP, +PP, cleanse-regen, armor pierce, or opening barriers',
    tower_choice_title: 'Tower Fortune · Pick 1 of 3',
    tower_choice_sub: 'Choose a reward to carry into the next floor',
    btn_next_stage: 'Next Stage',
    btn_next_puzzle: 'Next Puzzle',
    btn_tower_pick: 'Pick Tower Reward ✦',
    btn_tower_retry_run: 'Start Fresh Run',
    btn_back_prep: 'Adjust Squad',
    btn_replay: 'Rematch',
    deployed: 'IN',
    front: 'F',
    back: 'B',
    squad_count: 'Squad',
    win_heading: 'VICTORY',
    lose_heading: 'DEFEAT',
    draw_heading: 'DRAW',
    puzzle_win_heading: 'PUZZLE SOLVED!',
    tower_win_heading: 'FLOOR CLEARED!',
    buy_btn: 'Buy',
    owned_lbl: 'Owned',
    tag_active: 'ACTIVE AP',
    tag_passive: 'PASSIVE PP',
    tag_bond: 'BOND',
    tag_ultimate: 'BOND ULT',
    tag_stratagem: 'STRATAGEM',
    hint_place: 'Click a left 3×2 tile to deploy: ',
    hint_inspect: 'Click again for Gambits, or click another tile to move: ',
  },
};

const DEBUFF_TEXT = {
  atkDown: { zh: '降攻', en: 'ATK-' },
  initDown: { zh: '減速', en: 'SPD-' },
  defDown: { zh: '破甲', en: 'DEF-' },
  burn: { zh: '灼燒', en: 'BURN' },
  poison: { zh: '劇毒', en: 'PSN' },
  blind: { zh: '致盲', en: 'BLIND' },
  seal: { zh: '封穴', en: 'SEAL' },
};

const el = (id) => document.getElementById(id);
const portraitSrc = (heroId) => `./assets/portraits/${heroId}.webp`;

// ── App State ──
const app = {
  lang: 'zh',
  mode: 'campaign', // 'campaign' | 'tower' | 'puzzle' | 'sandbox'
  phase: 'title',   // 'title' | 'prep' | 'battle' | 'result'
  campaign: loadCampaign(),
  tower: null,
  puzzleIndex: 0,
  puzzlePlayer: [],
  puzzleHeroConfigs: {},
  showPuzzleHint: false,
  sandboxPresetId: 'tianlong_wudang',
  sandboxArenaId: 'guangming',
  sandboxFormationId: 'none',
  sandboxStratagemId: 'none',
  sandboxPlayer: [],
  sandboxEnemy: [],
  sandboxSeed: 5801,
  sandboxHeroConfigs: {},
  showPreview: true,
  showMatchupArcs: true,
  visualStyle: 'model', // 'model' (articulated 3D fighters) | 'standee' (2D card)
  activeLoadoutSlot: 0,
  selectedHeroId: null,
  editingHeroId: null,
  battleSpeed: 1,
  battlePaused: false,
  lastPreview: null,
  lastMatchup: { arcs: [], insights: [] },
  lastBattleResult: null,
  unitStates: new Map(),
  plateEls: new Map(),
  bannerTimer: 0,
  cutinTimer: 0,
};

const sfx = createWuxiaSfx();
let stage = null;
let director = null;

function t(key) {
  return I18N[app.lang]?.[key] ?? I18N.zh[key] ?? key;
}

function tierStars(tier) {
  const n = Math.max(1, Math.min(3, Math.floor(tier || 1)));
  return n === 3 ? '★★' : n === 2 ? '★' : '';
}

function heroName(heroId, aliasZh, aliasEn) {
  if (app.lang === 'zh' && aliasZh) return aliasZh;
  if (app.lang === 'en' && aliasEn) return aliasEn;
  const h = HEROES[heroId];
  return h ? (app.lang === 'zh' ? h.zh : h.en) : heroId;
}

function getCurrentStage() {
  return getStage(app.campaign.currentStageIndex);
}

function getCurrentPuzzle() {
  return getPuzzle(app.puzzleIndex) || TACTICAL_PUZZLES[0];
}

function getCurrentArenaId() {
  if (app.mode === 'sandbox') return app.sandboxArenaId;
  if (app.mode === 'puzzle') return getCurrentPuzzle().arenaId;
  if (app.mode === 'tower') return app.tower?.currentFloor?.arenaId || 'huashan';
  return getCurrentStage().arenaId;
}

function getMaxSquad() {
  if (app.mode === 'sandbox') return 6;
  if (app.mode === 'puzzle') return getCurrentPuzzle().playerInitial.length;
  if (app.mode === 'tower') return app.tower?.maxSquad || 3;
  return getCurrentStage().maxSquad;
}

function getActiveSeed() {
  if (app.mode === 'sandbox') return app.sandboxSeed;
  if (app.mode === 'puzzle') return getCurrentPuzzle().seed;
  if (app.mode === 'tower') return app.tower?.currentFloor?.seed || 7001;
  return getCurrentStage().seed;
}

function getPlayerFormation() {
  if (app.mode === 'puzzle') return 'none';
  if (app.mode === 'tower') return app.tower?.formationId || 'none';
  if (app.mode === 'sandbox') return app.sandboxFormationId || 'none';
  return app.campaign.formationId || 'none';
}

function getEnemyFormation() {
  if (app.mode === 'tower') return app.tower?.currentFloor?.formationId || 'none';
  return 'none';
}

function getPlayerStratagem() {
  if (app.mode === 'puzzle') return 'none';
  if (app.mode === 'tower') return app.tower?.stratagemId || 'none';
  if (app.mode === 'sandbox') return app.sandboxStratagemId || 'none';
  return app.campaign.stratagemId || 'none';
}

function getActiveMutatorId() {
  if (app.mode === 'tower') return app.tower?.currentFloor?.mutatorId || 'calm';
  return 'calm';
}

function getActiveBoons() {
  if (app.mode === 'tower') return app.tower?.boons || [];
  return [];
}

function getBattleOptions() {
  return {
    seed: getActiveSeed(),
    playerFormation: getPlayerFormation(),
    enemyFormation: getEnemyFormation(),
    playerStratagem: getPlayerStratagem(),
    mutatorId: getActiveMutatorId(),
    playerBoons: getActiveBoons(),
  };
}

function getPlayerPlacements() {
  if (app.mode === 'sandbox') return app.sandboxPlayer;
  if (app.mode === 'puzzle') return app.puzzlePlayer;
  if (app.mode === 'tower') {
    const squad = (app.tower?.squad || []).slice(0, getMaxSquad());
    return squad.map((u) => {
      const cfg = app.tower.heroConfigs?.[u.heroId];
      return {
        ...u,
        tier: cfg?.tier ?? u.tier ?? 1,
        relicId: cfg?.relicId ?? u.relicId ?? null,
        gambits: cfg?.gambits ? cfg.gambits.map((g) => ({ ...g })) : (u.gambits || cloneDefaultGambits(u.heroId)),
      };
    });
  }
  const maxSq = getMaxSquad();
  const clamped = app.campaign.squad.slice(0, maxSq);
  return clamped.map((u) => {
    const cfg = app.campaign.heroConfigs?.[u.heroId];
    return {
      ...u,
      tier: cfg?.tier ?? u.tier ?? 1,
      relicId: cfg?.relicId ?? u.relicId ?? null,
      gambits: cfg?.gambits ? cfg.gambits.map((g) => ({ ...g })) : (u.gambits || cloneDefaultGambits(u.heroId)),
    };
  });
}

function getEnemyPlacements() {
  if (app.mode === 'sandbox') return app.sandboxEnemy;
  if (app.mode === 'tower') return app.tower?.currentFloor?.enemies || [];
  if (app.mode === 'puzzle') {
    const puz = getCurrentPuzzle();
    return puz.enemies.map((e) => ({
      ...e,
      scale: e.scale ?? 1,
      relicId: e.relicId ?? null,
      gambits: e.gambits ? e.gambits.map((g) => ({ ...g })) : cloneDefaultGambits(e.heroId),
    }));
  }
  return getStageEnemyPlacements(getCurrentStage());
}

function getHeroConfig(heroId) {
  if (app.mode === 'tower' && app.tower) {
    if (!app.tower.heroConfigs[heroId]) {
      app.tower.heroConfigs[heroId] = { tier: 1, relicId: null, gambits: cloneDefaultGambits(heroId) };
    }
    return app.tower.heroConfigs[heroId];
  }
  if (app.mode === 'puzzle') {
    if (!app.puzzleHeroConfigs[heroId]) {
      const existing = app.puzzlePlayer.find((u) => u.heroId === heroId);
      app.puzzleHeroConfigs[heroId] = {
        tier: 1,
        relicId: existing?.relicId ?? null,
        gambits: existing?.gambits ? existing.gambits.map((g) => ({ ...g })) : cloneDefaultGambits(heroId),
      };
    }
    return app.puzzleHeroConfigs[heroId];
  }
  if (app.mode === 'sandbox') {
    if (!app.sandboxHeroConfigs[heroId]) {
      const existing = app.sandboxPlayer.find((u) => u.heroId === heroId);
      app.sandboxHeroConfigs[heroId] = {
        tier: existing?.tier ?? 1,
        relicId: existing?.relicId ?? null,
        gambits: existing?.gambits ? existing.gambits.map((g) => ({ ...g })) : cloneDefaultGambits(heroId),
      };
    }
    return app.sandboxHeroConfigs[heroId];
  }
  if (!app.campaign.heroConfigs[heroId]) {
    app.campaign.heroConfigs[heroId] = {
      tier: 1,
      relicId: null,
      gambits: cloneDefaultGambits(heroId),
    };
  }
  return app.campaign.heroConfigs[heroId];
}

// ── Floating Unit Plates (3D -> 2D Screen Projection) ──
function clearUnitPlates() {
  el('unitPlatesLayer').innerHTML = '';
  app.plateEls.clear();
}

function rebuildUnitPlates(unitsList) {
  clearUnitPlates();
  app.unitStates.clear();
  const layer = el('unitPlatesLayer');
  for (const u of unitsList) {
    app.unitStates.set(u.uid, u);
    const node = document.createElement('div');
    node.className = `unit-plate ${u.side}`;
    node.dataset.uid = u.uid;
    node.innerHTML = `
      <div class="plate-head">
        <span class="plate-name"></span>
        <span class="plate-hp-num"></span>
      </div>
      <div class="plate-hp-bar"><div class="plate-hp-fill"></div></div>
      <div class="plate-pips">
        <div class="pip-group ap-pips"></div>
        <div class="pip-group pp-pips"></div>
      </div>
      <div class="plate-debuffs"></div>
    `;
    layer.append(node);
    app.plateEls.set(u.uid, node);
    renderSinglePlate(u.uid, u);
  }
}

function renderSinglePlate(uid, snap) {
  const node = app.plateEls.get(uid);
  if (!node || !snap) return;
  app.unitStates.set(uid, snap);
  const stars = snap.side === 'player' ? tierStars(snap.tier) : '';
  node.querySelector('.plate-name').textContent = heroName(snap.heroId, snap.aliasZh, snap.aliasEn) + (stars ? ` ${stars}` : '');
  const hp = Math.max(0, Math.round(snap.hp));
  const maxHp = Math.max(1, Math.round(snap.maxHp));
  node.querySelector('.plate-hp-num').textContent = `${hp}/${maxHp}`;
  node.querySelector('.plate-hp-fill').style.width = `${Math.max(0, Math.min(100, (hp / maxHp) * 100))}%`;
  node.classList.toggle('defeated', !snap.alive || hp <= 0);
  node.classList.toggle(
    'selected',
    app.phase === 'prep' && snap.side === 'player' && snap.heroId === app.selectedHeroId
  );

  const apBox = node.querySelector('.ap-pips');
  const maxAp = Math.max(snap.maxAp || 2, snap.ap || 0);
  apBox.innerHTML = '';
  for (let i = 0; i < maxAp; i++) {
    const p = document.createElement('span');
    p.className = `pip ap${i < (snap.ap || 0) ? ' on' : ''}`;
    apBox.append(p);
  }

  const ppBox = node.querySelector('.pp-pips');
  const maxPp = Math.max(snap.maxPp || 2, snap.pp || 0);
  ppBox.innerHTML = '';
  for (let i = 0; i < maxPp; i++) {
    const p = document.createElement('span');
    p.className = `pip pp${i < (snap.pp || 0) ? ' on' : ''}`;
    ppBox.append(p);
  }

  const debBox = node.querySelector('.plate-debuffs');
  debBox.innerHTML = '';
  if (snap.shielded) {
    const sh = document.createElement('span');
    sh.className = 'debuff-chip shield';
    sh.textContent = app.lang === 'zh' ? '護罩' : 'SHIELD';
    debBox.append(sh);
  }
  for (const d of snap.debuffs || []) {
    const chip = document.createElement('span');
    chip.className = 'debuff-chip';
    const dId = typeof d === 'string' ? d : d.id || d.type;
    chip.textContent = DEBUFF_TEXT[dId]?.[app.lang] || dId;
    debBox.append(chip);
  }
}

function syncPlatePositions() {
  if (!stage || app.phase === 'title') {
    el('unitPlatesLayer').classList.add('hidden');
    return;
  }
  el('unitPlatesLayer').classList.remove('hidden');
  for (const [uid, node] of app.plateEls.entries()) {
    const model = stage.getUnitModel(uid);
    if (!model) {
      node.style.display = 'none';
      continue;
    }
    const anchor = model.getHeadAnchor();
    const pos = stage.worldToScreen(anchor);
    if (!pos.visible) {
      node.style.display = 'none';
      continue;
    }
    node.style.display = '';
    node.style.left = `${pos.x.toFixed(1)}px`;
    node.style.top = `${(pos.y - 6).toFixed(1)}px`;
  }
}

function spawnFloatingCallout({ worldPos, text, tone = 'damage' }) {
  if (!stage || !worldPos) return;
  const pos = stage.worldToScreen(worldPos);
  if (!pos.visible) return;
  const pop = document.createElement('div');
  pop.className = `float-pop ${tone}`;
  pop.textContent = text;
  pop.style.left = `${pos.x.toFixed(1)}px`;
  pop.style.top = `${(pos.y - 46).toFixed(1)}px`;
  el('floatLayer').append(pop);
  pop.addEventListener('animationend', () => pop.remove(), { once: true });
}

function showSkillBanner({ actorName, actorHeroId, skillName, kind, side, isPassive, isUltimate }) {
  const banner = el('skillBanner');
  banner.classList.remove('hidden', 'enemy', 'passive');
  if (side === 'enemy') banner.classList.add('enemy');
  if (isPassive) banner.classList.add('passive');
  const port = el('bannerPortrait');
  if (port) {
    if (actorHeroId && HEROES[actorHeroId]) {
      port.src = portraitSrc(actorHeroId);
      port.classList.remove('hidden');
    } else {
      port.classList.add('hidden');
    }
  }
  el('bannerTag').textContent = isUltimate
    ? t('tag_ultimate')
    : kind === 'stratagem'
      ? t('tag_stratagem')
      : kind === 'bond'
        ? t('tag_bond')
        : isPassive
          ? t('tag_passive')
          : t('tag_active');
  el('bannerActor').textContent = actorName || '';
  el('bannerSkill').textContent = skillName || '';
  app.bannerTimer = isUltimate ? 1.65 : 1.35;
}

function showUltimateCutin({ actorName, partnerName, actorHeroId, partnerHeroId, skillZh, skillEn, side }) {
  const box = el('ultimateCutin');
  box.classList.remove('hidden', 'enemy');
  if (side === 'enemy') box.classList.add('enemy');
  const pA = el('cutinPortraitA');
  const pB = el('cutinPortraitB');
  if (pA) {
    const idA = actorHeroId && HEROES[actorHeroId] ? actorHeroId : 'guojing';
    pA.src = portraitSrc(idA);
  }
  if (pB) {
    const idB = partnerHeroId && HEROES[partnerHeroId] ? partnerHeroId : (actorHeroId && HEROES[actorHeroId] ? actorHeroId : 'huangrong');
    pB.src = portraitSrc(idB);
  }
  el('cutinDuo').textContent = partnerName ? `${actorName} × ${partnerName}` : actorName;
  el('cutinTitle').textContent = app.lang === 'zh' ? (skillZh || skillEn) : (skillEn || skillZh);
  app.cutinTimer = 1.25;
  sfx.bondUltimate();
}

function syncArenaBackdrop(arenaId) {
  const wrap = el('arenaBackdropWrap');
  const img = el('arenaBackdrop');
  if (!wrap || !img) return;
  const safeId = ARENAS[arenaId] ? arenaId : 'xiangyang';
  const nextSrc = `./assets/arenas/${safeId}.webp`;
  if (img.getAttribute('src') !== nextSrc) {
    img.setAttribute('src', nextSrc);
  }
  wrap.classList.toggle('hidden', app.visualStyle === 'model');
}

// ── Sync 3D Stage & Preview ──
function refreshPrepSceneAndPreview() {
  const playerUnits = getPlayerPlacements();
  const enemyUnits = getEnemyPlacements();
  const opts = getBattleOptions();

  const arenaId = getCurrentArenaId();
  stage.setArena(arenaId);
  syncArenaBackdrop(arenaId);
  stage.setMutatorMood(opts.mutatorId);
  stage.setFormationVisual('player', opts.playerFormation);
  stage.setFormationVisual('enemy', opts.enemyFormation);
  stage.syncSquads(playerUnits, enemyUnits);

  const instantiatedPlayer = instantiateSquad(playerUnits, 'player', {
    formationId: opts.playerFormation,
    mutatorId: opts.mutatorId,
    boons: opts.playerBoons,
  }).map((u) => ({
    ...u,
    alive: true,
    shielded: (u.shieldMitigation || 0) > 0,
    debuffs: [],
  }));
  const instantiatedEnemy = instantiateSquad(enemyUnits, 'enemy', {
    formationId: opts.enemyFormation,
    mutatorId: opts.mutatorId,
  }).map((u) => ({
    ...u,
    alive: true,
    shielded: (u.shieldMitigation || 0) > 0,
    debuffs: [],
  }));
  rebuildUnitPlates([...instantiatedPlayer, ...instantiatedEnemy]);

  if (playerUnits.length > 0 && enemyUnits.length > 0) {
    app.lastPreview = previewBattle(playerUnits, enemyUnits, opts);
    app.lastMatchup = analyzeTacticalMatchups(playerUnits, enemyUnits, {
      selectedHeroId: app.selectedHeroId,
    });
  } else {
    app.lastPreview = null;
    app.lastMatchup = { arcs: [], insights: [] };
  }
  stage.setMatchupArcs(app.showMatchupArcs ? app.lastMatchup.arcs : []);

  renderTopBar();
  renderBriefAndBonds(playerUnits);
  renderRosterStrip(playerUnits);
  renderMiniGrid(playerUnits);
  renderTacticsRow();
  renderLoadoutBar();
  renderPreviewCard();

  el('battleBtn').disabled = playerUnits.length === 0;
  el('gambitBtn').disabled = !app.selectedHeroId && playerUnits.length === 0;

  if (app.selectedHeroId) {
    const deployed = playerUnits.find((u) => u.heroId === app.selectedHeroId);
    if (deployed) {
      stage.setSelectedSlot('player', deployed.row, deployed.col);
    } else {
      stage.setSelectedSlot(null);
    }
    const openSlots = [];
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) {
        openSlots.push({ side: 'player', row: r, col: c });
      }
    }
    stage.setHighlightedSlots(openSlots);
  } else {
    stage.setSelectedSlot(null);
    stage.clearSlotHighlights();
  }
}

// ── UI Rendering Helpers ──
function applyI18n() {
  document.documentElement.lang = app.lang === 'zh' ? 'zh-Hant' : 'en';
  document.querySelectorAll('[data-i18n]').forEach((node) => {
    const key = node.dataset.i18n;
    if (key === 'btn_campaign' && app.campaign.completedStages.length > 0) {
      node.textContent = t('btn_continue');
      return;
    }
    if (key === 'roster_title' && app.mode === 'puzzle') {
      node.textContent = t('roster_title_puzzle');
      return;
    }
    if (key === 'btn_arcs_on') {
      node.textContent = app.showMatchupArcs ? t('btn_arcs_on') : t('btn_arcs_off');
      return;
    }
    if (key === 'btn_visual_standee' || key === 'btn_visual_model') {
      node.textContent = app.visualStyle === 'standee' ? t('btn_visual_standee') : t('btn_visual_model');
      return;
    }
    node.textContent = t(key);
  });
  const langLabel = app.lang === 'zh' ? 'EN' : '中文';
  el('titleLangBtn').textContent = langLabel;
  el('langBtn').textContent = langLabel;
  el('modeSwitchBtn').textContent = app.mode === 'sandbox' ? t('btn_to_campaign') : t('btn_to_sandbox');
  el('toPuzzleBtn').textContent = app.mode === 'puzzle' ? t('btn_to_campaign') : t('btn_short_puzzle');
  el('toTowerBtn').textContent = app.mode === 'tower' ? t('btn_to_campaign') : t('btn_short_tower');
  el('pauseBtn').textContent = app.battlePaused ? t('btn_resume') : t('btn_pause');

  const sel = el('sandboxArenaSelect');
  sel.innerHTML = '';
  for (const arena of Object.values(ARENAS)) {
    const opt = document.createElement('option');
    opt.value = arena.id;
    opt.textContent = app.lang === 'zh' ? arena.zh : arena.en;
    opt.selected = arena.id === app.sandboxArenaId;
    sel.append(opt);
  }
  renderTacticsRow();
  renderLoadoutBar();
}

function renderLoadoutBar() {
  const bar = el('loadoutBar');
  if (!bar) return;
  const isCampaign = app.mode === 'campaign';
  const isPuzzle = app.mode === 'puzzle';
  bar.classList.toggle('hidden', isPuzzle);

  const slots = app.campaign.loadouts || [null, null, null];
  const labelsZh = ['隊一', '隊二', '隊三'];
  const labelsEn = ['S1', 'S2', 'S3'];
  bar.querySelectorAll('.loadout-slot').forEach((btn) => {
    const idx = Number(btn.dataset.slot) || 0;
    const saved = slots[idx];
    btn.disabled = !isCampaign;
    btn.classList.toggle('hidden', !isCampaign);
    btn.classList.toggle('has-data', Boolean(saved));
    btn.classList.toggle('active', idx === app.activeLoadoutSlot);
    btn.textContent = app.lang === 'zh' ? labelsZh[idx] : labelsEn[idx];
    btn.title = saved
      ? (app.lang === 'zh' ? `套用：${saved.labelZh || labelsZh[idx]}` : `Load: ${saved.labelEn || labelsEn[idx]}`)
      : (app.lang === 'zh' ? '空編隊槽（按 💾 儲存目前陣容）' : 'Empty slot (click 💾 to save)');
  });
  const saveBtn = el('saveLoadoutBtn');
  if (saveBtn) {
    saveBtn.disabled = !isCampaign;
    saveBtn.classList.toggle('hidden', !isCampaign);
  }
  const autoBtn = el('autoSquadBtn');
  if (autoBtn) {
    autoBtn.disabled = isPuzzle;
  }
}

function renderTacticsRow() {
  const fSel = el('formationSelect');
  const sSel = el('stratagemSelect');
  const isPuzzle = app.mode === 'puzzle';
  const curForm = getPlayerFormation();
  const curStrat = getPlayerStratagem();

  fSel.disabled = isPuzzle;
  sSel.disabled = isPuzzle;

  fSel.innerHTML = '';
  for (const fid of FORMATION_IDS) {
    const f = FORMATIONS[fid];
    const opt = document.createElement('option');
    opt.value = fid;
    opt.textContent = `${app.lang === 'zh' ? '陣：' + f.zh : f.en}`;
    opt.selected = fid === curForm;
    fSel.append(opt);
  }
  fSel.title = app.lang === 'zh' ? FORMATIONS[curForm]?.descZh : FORMATIONS[curForm]?.descEn;

  sSel.innerHTML = '';
  for (const sid of STRATAGEM_IDS) {
    const s = STRATAGEMS[sid];
    const opt = document.createElement('option');
    opt.value = sid;
    opt.textContent = `${app.lang === 'zh' ? '計：' + s.zh : s.en}`;
    opt.selected = sid === curStrat;
    sSel.append(opt);
  }
  sSel.title = app.lang === 'zh' ? STRATAGEMS[curStrat]?.descZh : STRATAGEMS[curStrat]?.descEn;
}

function renderTopBar() {
  const isCampaign = app.mode === 'campaign';
  const isTower = app.mode === 'tower';
  const isPuzzle = app.mode === 'puzzle';
  const isSandbox = app.mode === 'sandbox';

  el('stageNav').classList.toggle('hidden', !isCampaign);
  el('towerNav').classList.toggle('hidden', !isTower);
  el('puzzleNav').classList.toggle('hidden', !isPuzzle);
  el('sandboxPresets').classList.toggle('hidden', !isSandbox);
  el('goldBadge').classList.toggle('hidden', !isCampaign);
  el('shopBtn').classList.toggle('hidden', !isCampaign);

  if (isCampaign) {
    const st = getCurrentStage();
    const ar = ARENAS[st.arenaId];
    const cleared = app.campaign.completedStages.includes(st.id);
    el('stageTitle').textContent = `${app.lang === 'zh' ? st.zh : st.en}${cleared ? ' ✓' : ''}`;
    el('arenaSubtitle').textContent = app.lang === 'zh'
      ? `${ar.zh} · ${ar.subtitleZh}`
      : `${ar.en} · ${ar.subtitleEn}`;
    el('prevStageBtn').disabled = app.campaign.currentStageIndex <= 0;
    el('nextStageBtn').disabled = app.campaign.currentStageIndex >= app.campaign.highestUnlockedStage;
  } else if (isTower && app.tower) {
    const fl = app.tower.currentFloor;
    const mut = TOWER_MUTATORS[fl.mutatorId] || TOWER_MUTATORS.calm;
    const best = app.campaign.bestTowerFloor || 0;
    el('towerFloorTitle').textContent = app.lang === 'zh'
      ? `無盡論劍塔 · 第 ${fl.floor} 層${fl.isBoss ? '【宗師首領】' : ''}`
      : `Endless Tower · Floor ${fl.floor}${fl.isBoss ? ' [BOSS]' : ''}`;
    el('towerMutatorSub').textContent = app.lang === 'zh'
      ? `異象：${mut.zh} · 最高紀錄 ${best} 層`
      : `Mutator: ${mut.en} · Best F${best}`;
  } else if (isPuzzle) {
    const puz = getCurrentPuzzle();
    const solved = (app.campaign.completedPuzzles || []).includes(puz.id);
    const solvedCount = (app.campaign.completedPuzzles || []).length;
    const isDaily = app.puzzleIndex === getDailyPuzzleIndex();
    el('puzzleTitle').textContent = `${app.lang === 'zh' ? puz.zh : puz.en}${solved ? ' ✓' : ''}`;
    el('puzzleProgressSub').textContent = app.lang === 'zh'
      ? `已破解 ${solvedCount}/${TACTICAL_PUZZLES.length}${isDaily ? ' · ★ 今日論劍' : ''}`
      : `Solved ${solvedCount}/${TACTICAL_PUZZLES.length}${isDaily ? ' · ★ Daily' : ''}`;
    el('prevPuzzleBtn').disabled = app.puzzleIndex <= 0;
    el('nextPuzzleBtn').disabled = app.puzzleIndex >= TACTICAL_PUZZLES.length - 1;
    el('dailyPuzzleBtn').classList.toggle('sel', isDaily);
    el('puzzleHintBtn').classList.toggle('sel', app.showPuzzleHint);
  } else {
    document.querySelectorAll('#sandboxPresets .preset-chip').forEach((btn) => {
      btn.classList.toggle('sel', btn.dataset.preset === app.sandboxPresetId);
    });
    el('sandboxArenaSelect').value = app.sandboxArenaId;
  }

  const pCount = getPlayerPlacements().length;
  el('squadCountBadge').textContent = `${t('squad_count')} ${pCount}/${getMaxSquad()}`;
  el('goldBadge').textContent = `💰 ${app.campaign.gold}`;
  el('modeSwitchBtn').textContent = isSandbox ? t('btn_to_campaign') : t('btn_to_sandbox');
  el('toPuzzleBtn').textContent = isPuzzle ? t('btn_to_campaign') : t('btn_short_puzzle');
  el('toTowerBtn').textContent = isTower ? t('btn_to_campaign') : t('btn_short_tower');
}

function renderBriefAndBonds(playerUnits) {
  const strip = el('briefStrip');
  if (app.phase !== 'prep') {
    strip.classList.add('hidden');
    return;
  }
  strip.classList.remove('hidden');
  const briefEl = el('stageBriefText');
  briefEl.classList.remove('hint', 'warn', 'good');

  if (app.mode === 'campaign') {
    const st = getCurrentStage();
    const form = FORMATIONS[getPlayerFormation()];
    const formNote = form && form.id !== 'none'
      ? ` ｜ ${app.lang === 'zh' ? form.zh : form.en}`
      : '';
    briefEl.textContent = (app.lang === 'zh' ? st.briefZh : st.briefEn) + formNote;
  } else if (app.mode === 'tower' && app.tower) {
    const fl = app.tower.currentFloor;
    const mut = TOWER_MUTATORS[fl.mutatorId] || TOWER_MUTATORS.calm;
    briefEl.textContent = app.lang === 'zh'
      ? `天地異象【${mut.zh}】：${mut.descZh}`
      : `Mutator [${mut.en}]: ${mut.descEn}`;
  } else if (app.mode === 'puzzle') {
    const puz = getCurrentPuzzle();
    if (app.showPuzzleHint) {
      briefEl.classList.add('hint');
      briefEl.textContent = `💡 ${app.lang === 'zh' ? puz.hintZh : puz.hintEn}`;
    } else {
      briefEl.textContent = app.lang === 'zh' ? puz.briefZh : puz.briefEn;
    }
  } else {
    briefEl.textContent = app.lang === 'zh'
      ? '自由論劍模式：十二群俠、五大陣法、四大錦囊與十二秘笈全開放！'
      : 'Sandbox: All 12 heroes, 5 formations, 4 stratagems & 12 relics unlocked!';
  }

  if (
    app.showMatchupArcs
    && app.lastMatchup?.insights?.length > 0
    && !(app.mode === 'puzzle' && app.showPuzzleHint)
  ) {
    const insights = app.lastMatchup.insights;
    const picked = (app.selectedHeroId && insights.find((i) => i.heroId === app.selectedHeroId))
      || insights.find((i) => i.tone === 'warn');
    if (picked) {
      briefEl.classList.add(picked.tone === 'warn' ? 'warn' : 'good');
      briefEl.textContent = app.lang === 'zh' ? picked.zh : picked.en;
    }
  }

  const bonds = computeActiveBonds(playerUnits);
  const row = el('activeBondsRow');
  row.innerHTML = '';
  for (const b of bonds) {
    const badge = document.createElement('span');
    badge.className = 'bond-badge';
    badge.title = app.lang === 'zh' ? b.descZh : b.descEn;
    const ultName = b.ultimate ? ` · ${app.lang === 'zh' ? b.ultimate.zh : b.ultimate.en}` : '';
    badge.textContent = `✦ ${app.lang === 'zh' ? b.zh : b.en}${ultName}`;
    row.append(badge);
  }
  if (app.mode === 'tower' && app.tower?.boons?.length) {
    const counts = new Map();
    for (const bid of app.tower.boons) counts.set(bid, (counts.get(bid) || 0) + 1);
    for (const [bid, cnt] of counts.entries()) {
      const bObj = TOWER_BOONS.find((x) => x.id === bid);
      if (!bObj) continue;
      const pill = document.createElement('span');
      pill.className = 'boon-badge';
      pill.title = app.lang === 'zh' ? bObj.descZh : bObj.descEn;
      pill.textContent = `◆ ${app.lang === 'zh' ? bObj.zh : bObj.en}${cnt > 1 ? ` ×${cnt}` : ''}`;
      row.append(pill);
    }
  }
}

function renderPreviewCard() {
  const card = el('previewCard');
  if (app.phase !== 'prep') {
    card.classList.add('hidden');
    return;
  }
  card.classList.remove('hidden');
  const bars = el('previewBars');
  const outcomeEl = el('previewOutcome');

  if (!app.showPreview || !app.lastPreview) {
    bars.classList.add('hidden');
    outcomeEl.textContent = t('preview_hidden');
    outcomeEl.className = 'preview-outcome draw';
    return;
  }

  bars.classList.remove('hidden');
  const p = app.lastPreview;
  const pPct = Math.round(p.playerHpPct ?? 0);
  const ePct = Math.round(p.enemyHpPct ?? 0);

  if (p.winner === 'player') {
    outcomeEl.textContent = t('preview_win');
    outcomeEl.className = 'preview-outcome win';
  } else if (p.winner === 'enemy') {
    outcomeEl.textContent = t('preview_lose');
    outcomeEl.className = 'preview-outcome lose';
  } else {
    outcomeEl.textContent = t('preview_draw');
    outcomeEl.className = 'preview-outcome draw';
  }

  el('previewPlayerPct').textContent = app.lang === 'zh' ? `我 ${pPct}%` : `You ${pPct}%`;
  el('previewEnemyPct').textContent = app.lang === 'zh' ? `敵 ${ePct}%` : `Foe ${ePct}%`;
  const total = Math.max(1, pPct + ePct);
  el('previewPlayerFill').style.width = `${Math.round((pPct / total) * 100)}%`;
  el('previewEnemyFill').style.width = `${Math.round((ePct / total) * 100)}%`;

  const rounds = p.stats?.rounds ?? 1;
  el('previewMeta').textContent = app.lang === 'zh'
    ? `我存 ${p.playerAlive}/${p.playerTotal} · 敵存 ${p.enemyAlive}/${p.enemyTotal} · ${rounds} 回合`
    : `Allies ${p.playerAlive}/${p.playerTotal} · Foes ${p.enemyAlive}/${p.enemyTotal} · ${rounds}R`;

  if (!el('gambitModal').classList.contains('hidden')) {
    const mp = el('gambitLivePreview');
    mp.textContent = `${outcomeEl.textContent} (${pPct}% vs ${ePct}%)`;
    mp.className = `mini-preview-badge${p.winner === 'enemy' ? ' lose' : ''}`;
  }
}

function renderRosterStrip(playerUnits) {
  const strip = el('rosterStrip');
  strip.innerHTML = '';
  const availableIds = app.mode === 'sandbox'
    ? HERO_IDS
    : app.mode === 'puzzle'
      ? app.puzzlePlayer.map((u) => u.heroId)
      : app.mode === 'tower'
        ? (app.tower?.unlockedHeroes || [])
        : app.campaign.unlockedHeroes;
  const deployedIds = new Set(playerUnits.map((u) => u.heroId));

  for (const heroId of availableIds) {
    const h = HEROES[heroId];
    if (!h) continue;
    const role = ROLE_LABELS[h.role];
    const isDep = deployedIds.has(heroId);
    const isSel = app.selectedHeroId === heroId;
    const cfg = getHeroConfig(heroId);
    const stars = tierStars(cfg.tier);
    const relicTag = cfg.relicId ? ' ✦' : '';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `hero-card${isDep ? ' deployed' : ''}${isSel ? ' selected' : ''}`;
    btn.dataset.heroId = heroId;
    btn.innerHTML = `
      ${isDep ? `<span class="hc-badge">${t('deployed')}</span>` : ''}
      <div class="hc-art">
        <img src="${portraitSrc(heroId)}" alt="" loading="lazy" />
      </div>
      <div class="hc-body">
        <div class="hc-top">
          <span class="hc-name">${app.lang === 'zh' ? h.zh : h.en}${stars}${relicTag}</span>
          <span class="hc-dot" style="background:${role.color}"></span>
        </div>
        <div class="hc-role">${app.lang === 'zh' ? role.zh : role.en}</div>
        <div class="hc-meta">
          <span>HP ${Math.round(h.stats.hp * (PROMOTION_TIERS[cfg.tier || 1]?.statMult || 1))}</span>
          <span>SPD ${h.stats.init}</span>
        </div>
      </div>
    `;
    btn.addEventListener('click', () => {
      sfx.click();
      if (app.selectedHeroId === heroId && isDep) {
        openGambitModal(heroId);
      } else {
        app.selectedHeroId = heroId;
        refreshPrepSceneAndPreview();
      }
    });
    strip.append(btn);
  }

  const hint = el('selectedHint');
  if (app.selectedHeroId) {
    const h = HEROES[app.selectedHeroId];
    const nm = app.lang === 'zh' ? h.zh : h.en;
    hint.textContent = (deployedIds.has(app.selectedHeroId) ? t('hint_inspect') : t('hint_place')) + nm;
  } else {
    hint.textContent = '';
  }
}

function renderMiniGrid(playerUnits) {
  const grid = el('miniGrid');
  grid.innerHTML = '';
  for (let col = 0; col < 3; col++) {
    for (const row of [1, 0]) {
      const occ = playerUnits.find((u) => u.row === row && u.col === col);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mini-slot${row === 0 ? ' front' : ''}${occ ? ' occupied' : ''}${occ && occ.heroId === app.selectedHeroId ? ' selected' : ''}`;
      btn.dataset.row = String(row);
      btn.dataset.col = String(col);
      if (occ) {
        const h = HEROES[occ.heroId];
        const shortName = app.lang === 'zh' ? h.zh : h.en.split(' ')[0];
        btn.innerHTML = `<img class="mini-slot-thumb" src="${portraitSrc(occ.heroId)}" alt="" /><span class="mini-slot-name">${shortName}</span>`;
      } else {
        btn.textContent = `${row === 0 ? t('front') : t('back')}${col + 1}`;
      }
      btn.addEventListener('click', () => handlePlayerSlotClick(row, col));
      grid.append(btn);
    }
  }
}

// ── Squad Placement Logic ──
function handlePlayerSlotClick(row, col) {
  if (app.phase !== 'prep') return;
  const playerUnits = getPlayerPlacements();
  const occ = playerUnits.find((u) => u.row === row && u.col === col);

  if (app.selectedHeroId) {
    if (occ && occ.heroId === app.selectedHeroId) {
      sfx.click();
      openGambitModal(occ.heroId);
      return;
    }
    placeOrMoveHero(app.selectedHeroId, row, col);
    sfx.place();
    refreshPrepSceneAndPreview();
    return;
  }

  if (occ) {
    app.selectedHeroId = occ.heroId;
    sfx.click();
    refreshPrepSceneAndPreview();
  }
}

function placeOrMoveHero(heroId, row, col) {
  const maxSq = getMaxSquad();
  if (app.mode === 'campaign') {
    app.campaign = placeHeroInSquad(app.campaign, heroId, row, col, maxSq);
    saveCampaign(app.campaign);
    return;
  }
  if (app.mode === 'tower' && app.tower) {
    app.tower = placeHeroInSquad(app.tower, heroId, row, col, maxSq);
    return;
  }

  const listKey = app.mode === 'puzzle' ? 'puzzlePlayer' : 'sandboxPlayer';
  const next = app[listKey].map((u) => ({ ...u }));
  const existingIdx = next.findIndex((u) => u.heroId === heroId);
  const targetIdx = next.findIndex((u) => u.row === row && u.col === col);
  const cfg = getHeroConfig(heroId);

  if (existingIdx >= 0 && targetIdx >= 0 && existingIdx !== targetIdx) {
    const tmpRow = next[existingIdx].row;
    const tmpCol = next[existingIdx].col;
    next[existingIdx].row = row;
    next[existingIdx].col = col;
    next[targetIdx].row = tmpRow;
    next[targetIdx].col = tmpCol;
  } else if (existingIdx >= 0) {
    next[existingIdx].row = row;
    next[existingIdx].col = col;
  } else if (app.mode === 'sandbox') {
    if (targetIdx >= 0) {
      next[targetIdx] = {
        heroId,
        row,
        col,
        tier: cfg.tier ?? 1,
        relicId: cfg.relicId,
        gambits: cfg.gambits.map((g) => ({ ...g })),
      };
    } else if (next.length < maxSq) {
      next.push({
        heroId,
        row,
        col,
        tier: cfg.tier ?? 1,
        relicId: cfg.relicId,
        gambits: cfg.gambits.map((g) => ({ ...g })),
      });
    }
  }
  app[listKey] = next;
}

function removeSelectedFromSquad(heroId) {
  if (app.mode === 'puzzle') return;
  const units = getPlayerPlacements();
  const found = units.find((u) => u.heroId === heroId);
  if (!found || units.length <= 1) return;
  if (app.mode === 'campaign') {
    app.campaign = removeHeroFromSquad(app.campaign, found.row, found.col);
    saveCampaign(app.campaign);
  } else if (app.mode === 'tower' && app.tower) {
    app.tower = removeHeroFromSquad(app.tower, found.row, found.col);
  } else {
    app.sandboxPlayer = app.sandboxPlayer.filter((u) => u.heroId !== heroId);
  }
  app.selectedHeroId = null;
  closeGambitModal();
  refreshPrepSceneAndPreview();
}

// ── Gambit, Relic & Promotion Modal ──
function openGambitModal(heroId) {
  const h = HEROES[heroId];
  if (!h) return;
  app.editingHeroId = heroId;
  app.selectedHeroId = heroId;
  el('gambitModal').classList.remove('hidden');
  renderGambitModal();
}

function closeGambitModal() {
  app.editingHeroId = null;
  el('gambitModal').classList.add('hidden');
}

function renderGambitModal() {
  const heroId = app.editingHeroId;
  const h = HEROES[heroId];
  if (!h) return;
  const cfg = getHeroConfig(heroId);
  const tier = Math.max(1, Math.min(3, Math.floor(cfg.tier || 1)));
  const promo = PROMOTION_TIERS[tier];
  const relic = cfg.relicId ? RELICS[cfg.relicId] : null;
  const isPuzzle = app.mode === 'puzzle';

  el('gambitModalTitle').textContent = `${app.lang === 'zh' ? h.zh : h.en} ${tierStars(tier)} · ${app.lang === 'zh' ? '條件戰術與秘笈' : 'Gambits & Relic'}`;
  el('gambitHeroSub').textContent = `${app.lang === 'zh' ? h.titleZh : h.titleEn} · ${app.lang === 'zh' ? ROLE_LABELS[h.role].zh : ROLE_LABELS[h.role].en}`;
  const gPort = el('gambitHeroPortrait');
  if (gPort) {
    gPort.src = portraitSrc(heroId);
    gPort.alt = app.lang === 'zh' ? h.zh : h.en;
  }

  const b = relic?.bonus || {};
  const m = promo.statMult;
  const t3Ap = tier >= 3 && TIER3_AP_ROLES.has(h.role) ? 1 : 0;
  const t3Pp = tier >= 3 && !TIER3_AP_ROLES.has(h.role) ? 1 : 0;
  let maxHp = Math.round(h.stats.hp * m) + (b.hp || 0);
  if (b.hpPct) maxHp = Math.max(40, Math.round(maxHp * (1 + b.hpPct)));

  const stats = [
    ['HP', maxHp],
    ['AP / PP', `${h.stats.ap + (b.ap || 0) + t3Ap} / ${h.stats.pp + (b.pp || 0) + t3Pp}`],
    [app.lang === 'zh' ? '外功' : 'ATK', Math.round(h.stats.atk * m) + (b.atk || 0)],
    [app.lang === 'zh' ? '內勁' : 'MAG', Math.round(h.stats.mag * m) + (b.mag || 0)],
    [app.lang === 'zh' ? '物防' : 'DEF', Math.round(h.stats.def * m) + (b.def || 0)],
    [app.lang === 'zh' ? '內防' : 'MDEF', Math.round(h.stats.mdef * m) + (b.mdef || 0)],
    [app.lang === 'zh' ? '先攻' : 'INIT', h.stats.init + (b.init || 0)],
    [app.lang === 'zh' ? '暴/閃' : 'CRT/EV', `${h.stats.crit + (b.crit || 0)}/${h.stats.eva + (b.eva || 0)}`],
  ];
  el('gambitStatsGrid').innerHTML = stats
    .map(([k, v]) => `<div class="stat-cell"><span>${k}</span><strong>${v}</strong></div>`)
    .join('');

  // Relic dropdown
  const relicSel = el('relicSelect');
  const ownedRelics = app.mode === 'sandbox'
    ? RELIC_IDS
    : isPuzzle
      ? (cfg.relicId ? [cfg.relicId] : [])
      : app.mode === 'tower'
        ? (app.tower?.relicInventory || [])
        : app.campaign.relicInventory;
  relicSel.disabled = isPuzzle;
  relicSel.innerHTML = `<option value="">${t('relic_none')}</option>`;
  const uniqueOwned = [...new Set(ownedRelics)];
  for (const rId of uniqueOwned) {
    const r = RELICS[rId];
    if (!r) continue;
    const opt = document.createElement('option');
    opt.value = rId;
    opt.textContent = app.lang === 'zh' ? r.zh : r.en;
    opt.selected = cfg.relicId === rId;
    relicSel.append(opt);
  }
  el('relicDesc').textContent = isPuzzle
    ? (relic ? `${app.lang === 'zh' ? relic.descZh : relic.descEn} ${t('relic_locked')}` : t('relic_locked'))
    : (relic ? (app.lang === 'zh' ? relic.descZh : relic.descEn) : '');

  // Promotion UI
  const pRow = el('promoteRow');
  el('promoteTierBadge').textContent = app.lang === 'zh' ? promo.zh : promo.en;
  const pBtn = el('promoteBtn');
  if (isPuzzle || app.mode === 'tower') {
    pRow.classList.toggle('hidden', isPuzzle);
    pBtn.classList.add('hidden');
  } else if (tier >= 3) {
    pRow.classList.remove('hidden');
    pBtn.classList.remove('hidden');
    pBtn.disabled = true;
    pBtn.textContent = app.lang === 'zh' ? '★ 已臻絕頂' : '★ Max Tier';
  } else {
    pRow.classList.remove('hidden');
    pBtn.classList.remove('hidden');
    const nextTier = tier + 1;
    const nextInfo = PROMOTION_TIERS[nextTier];
    const t3Bonus = nextTier === 3 ? (TIER3_AP_ROLES.has(h.role) ? ' +1AP' : ' +1PP') : ' +12%';
    if (app.mode === 'sandbox') {
      pBtn.disabled = false;
      pBtn.textContent = app.lang === 'zh'
        ? `⚡ 免費突破至${nextTier === 2 ? '二重' : '三重'}${t3Bonus}`
        : `⚡ Promote T${nextTier}${t3Bonus} (Free)`;
    } else {
      pBtn.disabled = app.campaign.gold < nextInfo.cost;
      pBtn.textContent = app.lang === 'zh'
        ? `⚡ 突破至${nextTier === 2 ? '二重' : '三重'}${t3Bonus}（${nextInfo.cost}兩）`
        : `⚡ Promote T${nextTier}${t3Bonus} (${nextInfo.cost}g)`;
    }
  }

  // Gambit Rules
  const list = el('gambitRulesList');
  list.innerHTML = '';
  const gambits = cfg.gambits || cloneDefaultGambits(heroId);

  gambits.forEach((rule, idx) => {
    const sk = SKILLS[rule.skillId];
    const row = document.createElement('div');
    row.className = `gambit-rule-row${rule.enabled === false ? ' disabled' : ''}`;

    const orderDiv = document.createElement('div');
    orderDiv.className = 'rule-order';
    const upBtn = document.createElement('button');
    upBtn.type = 'button';
    upBtn.textContent = '▲';
    upBtn.disabled = idx === 0;
    upBtn.addEventListener('click', () => moveGambitRule(heroId, idx, -1));
    const dnBtn = document.createElement('button');
    dnBtn.type = 'button';
    dnBtn.textContent = '▼';
    dnBtn.disabled = idx === gambits.length - 1;
    dnBtn.addEventListener('click', () => moveGambitRule(heroId, idx, 1));
    orderDiv.append(upBtn, dnBtn);

    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = rule.enabled !== false;
    chk.addEventListener('change', () => {
      const next = gambits.map((g, i) => (i === idx ? { ...g, enabled: chk.checked } : { ...g }));
      commitHeroGambits(heroId, next);
    });

    const skillSel = document.createElement('select');
    for (const sid of h.skills) {
      const sObj = SKILLS[sid];
      const opt = document.createElement('option');
      opt.value = sid;
      const badge = sObj.kind === 'active' ? `[${sObj.cost}AP]` : `[${sObj.cost}PP]`;
      opt.textContent = `${badge} ${app.lang === 'zh' ? sObj.zh : sObj.en}`;
      opt.selected = sid === rule.skillId;
      skillSel.append(opt);
    }
    skillSel.addEventListener('change', () => {
      const next = gambits.map((g, i) => (i === idx ? { ...g, skillId: skillSel.value } : { ...g }));
      commitHeroGambits(heroId, next);
    });

    const validConds = GAMBIT_CONDITIONS.filter(
      (c) => c.scope === 'both' || (sk && c.scope === sk.kind)
    );
    const buildCondSelect = (field) => {
      const s = document.createElement('select');
      for (const c of validConds) {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = app.lang === 'zh' ? c.zh : c.en;
        opt.selected = rule[field] === c.id;
        s.append(opt);
      }
      s.addEventListener('change', () => {
        const next = gambits.map((g, i) => (i === idx ? { ...g, [field]: s.value } : { ...g }));
        commitHeroGambits(heroId, next);
      });
      return s;
    };

    const desc = document.createElement('div');
    desc.className = 'rule-skill-desc';
    desc.textContent = sk ? (app.lang === 'zh' ? sk.descZh : sk.descEn) : '';

    row.append(orderDiv, chk, skillSel, buildCondSelect('cond1'), buildCondSelect('cond2'), desc);
    list.append(row);
  });

  const deployed = getPlayerPlacements();
  const isInSquad = deployed.some((u) => u.heroId === heroId);
  el('removeFromSquadBtn').classList.toggle('hidden', isPuzzle || !isInSquad);
  el('removeFromSquadBtn').disabled = deployed.length <= 1;
  renderPreviewCard();
}

function moveGambitRule(heroId, idx, delta) {
  const cfg = getHeroConfig(heroId);
  const next = cfg.gambits.map((g) => ({ ...g }));
  const swapIdx = idx + delta;
  if (swapIdx < 0 || swapIdx >= next.length) return;
  [next[idx], next[swapIdx]] = [next[swapIdx], next[idx]];
  commitHeroGambits(heroId, next);
}

function commitHeroGambits(heroId, nextGambits) {
  sfx.click();
  if (app.mode === 'campaign') {
    app.campaign = updateHeroGambits(app.campaign, heroId, nextGambits);
    saveCampaign(app.campaign);
  } else if (app.mode === 'tower' && app.tower) {
    app.tower = updateHeroGambits(app.tower, heroId, nextGambits);
  } else if (app.mode === 'puzzle') {
    app.puzzleHeroConfigs[heroId] = { ...getHeroConfig(heroId), gambits: nextGambits };
    app.puzzlePlayer = app.puzzlePlayer.map((u) =>
      u.heroId === heroId ? { ...u, gambits: nextGambits.map((g) => ({ ...g })) } : u
    );
  } else {
    app.sandboxHeroConfigs[heroId] = { ...getHeroConfig(heroId), gambits: nextGambits };
    app.sandboxPlayer = app.sandboxPlayer.map((u) =>
      u.heroId === heroId ? { ...u, gambits: nextGambits.map((g) => ({ ...g })) } : u
    );
  }
  refreshPrepSceneAndPreview();
  renderGambitModal();
}

function commitHeroRelic(heroId, relicId) {
  if (app.mode === 'puzzle') return;
  sfx.place();
  const val = relicId || null;
  if (app.mode === 'campaign') {
    app.campaign = equipRelic(app.campaign, heroId, val);
    saveCampaign(app.campaign);
  } else if (app.mode === 'tower' && app.tower) {
    app.tower = equipRelic(app.tower, heroId, val);
  } else {
    app.sandboxHeroConfigs[heroId] = { ...getHeroConfig(heroId), relicId: val };
    app.sandboxPlayer = app.sandboxPlayer.map((u) =>
      u.heroId === heroId ? { ...u, relicId: val } : u
    );
  }
  refreshPrepSceneAndPreview();
  renderGambitModal();
}

function handlePromoteHero(heroId) {
  if (!heroId || app.mode === 'puzzle' || app.mode === 'tower') return;
  if (app.mode === 'campaign') {
    const beforeTier = getHeroConfig(heroId).tier || 1;
    const next = promoteHero(app.campaign, heroId);
    if ((next.heroConfigs[heroId]?.tier || 1) > beforeTier) {
      app.campaign = next;
      saveCampaign(app.campaign);
      sfx.promote();
      refreshPrepSceneAndPreview();
      renderGambitModal();
    }
  } else if (app.mode === 'sandbox') {
    const cfg = getHeroConfig(heroId);
    const nextTier = Math.min(3, (cfg.tier || 1) + 1);
    app.sandboxHeroConfigs[heroId] = { ...cfg, tier: nextTier };
    app.sandboxPlayer = app.sandboxPlayer.map((u) =>
      u.heroId === heroId ? { ...u, tier: nextTier } : u
    );
    sfx.promote();
    refreshPrepSceneAndPreview();
    renderGambitModal();
  }
}

// ── Relic Shop Modal ──
function openShopModal() {
  el('shopModal').classList.remove('hidden');
  renderShopModal();
}

function renderShopModal() {
  el('shopGoldBadge').textContent = `💰 ${app.campaign.gold}`;
  const grid = el('shopGrid');
  grid.innerHTML = '';
  for (const rId of RELIC_IDS) {
    const r = RELICS[rId];
    const ownedCount = app.campaign.relicInventory.filter((x) => x === rId).length;
    const canAfford = app.campaign.gold >= r.cost;
    const card = document.createElement('div');
    card.className = 'shop-item';
    card.innerHTML = `
      <div class="shop-item-head">
        <span class="shop-item-name">${app.lang === 'zh' ? r.zh : r.en}</span>
        <span class="shop-item-owned">${ownedCount > 0 ? `${t('owned_lbl')} ×${ownedCount}` : ''}</span>
      </div>
      <div class="shop-item-desc">${app.lang === 'zh' ? r.descZh : r.descEn}</div>
      <div class="shop-item-foot">
        <span class="hud-stat gold">💰 ${r.cost}</span>
        <button type="button" class="btn-imperial small" ${canAfford ? '' : 'disabled'}>${t('buy_btn')}</button>
      </div>
    `;
    card.querySelector('button').addEventListener('click', () => {
      if (app.campaign.gold < r.cost) return;
      app.campaign = buyRelic(app.campaign, rId);
      saveCampaign(app.campaign);
      sfx.place();
      renderShopModal();
      renderTopBar();
    });
    grid.append(card);
  }
}

// ── Endless Tower 3-Choice Boon Modal ──
function openTowerChoiceModal() {
  if (!app.tower || !app.tower.pendingChoices?.length) return;
  el('resultOverlay').classList.add('hidden');
  el('towerChoiceModal').classList.remove('hidden');
  const grid = el('towerChoicesGrid');
  grid.innerHTML = '';

  const kindLabels = {
    recruit: { zh: '俠客入隊', en: 'RECRUIT' },
    relic: { zh: '傳世神兵', en: 'RELIC' },
    boon: { zh: '江湖奇遇', en: 'TEAM BOON' },
    promote: { zh: '境界突破', en: 'PROMOTE' },
  };

  app.tower.pendingChoices.forEach((choice, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tower-choice-card';
    btn.dataset.choiceIndex = String(idx);
    const kLbl = kindLabels[choice.kind]?.[app.lang] || choice.kind;
    btn.innerHTML = `
      <span class="tcc-kind ${choice.kind}">${kLbl}</span>
      <div class="tcc-title">${app.lang === 'zh' ? choice.zh : choice.en}</div>
      <div class="tcc-desc">${app.lang === 'zh' ? choice.descZh : choice.descEn}</div>
    `;
    btn.addEventListener('click', () => pickTowerChoice(idx));
    grid.append(btn);
  });
}

function pickTowerChoice(idx) {
  if (!app.tower || !app.tower.pendingChoices?.[idx]) return;
  sfx.promote();
  app.tower = applyTowerChoice(app.tower, idx);
  el('towerChoiceModal').classList.add('hidden');
  enterPrep();
}

// ── Battle Execution ──
function startBattle() {
  const playerUnits = getPlayerPlacements();
  const enemyUnits = getEnemyPlacements();
  if (playerUnits.length === 0 || enemyUnits.length === 0) return;

  closeGambitModal();
  el('shopModal').classList.add('hidden');
  el('towerChoiceModal').classList.add('hidden');
  el('resultOverlay').classList.add('hidden');

  app.phase = 'battle';
  app.battlePaused = false;
  app.selectedHeroId = null;
  stage.setSelectedSlot(null);
  stage.clearSlotHighlights();
  stage.setMatchupArcs([]);

  const opts = getBattleOptions();
  const result = simulateBattle(playerUnits, enemyUnits, opts);
  app.lastBattleResult = result;

  stage.syncSquads(playerUnits, enemyUnits);
  rebuildUnitPlates(result.initialUnits);

  el('prepDock').classList.add('hidden');
  el('previewCard').classList.add('hidden');
  el('briefStrip').classList.add('hidden');
  el('battleControls').classList.remove('hidden');
  el('combatLogList').innerHTML = '';
  el('battleProgressFill').style.width = '0%';
  el('pauseBtn').textContent = t('btn_pause');

  const isBossFight =
    (app.mode === 'campaign' && Boolean(getCurrentStage()?.isBoss))
    || (app.mode === 'tower' && Boolean(app.tower?.currentFloor?.isBoss))
    || (app.mode === 'sandbox' && (app.sandboxPresetId === 'huashan_6v6' || app.sandboxPresetId === 'legends_15_clash'));
  sfx.battleStart();
  sfx.setBgmMood(isBossFight ? 'boss' : 'battle');
  director.setSpeed(app.battleSpeed);
  director.setPaused(false);
  director.play(result);
}

function playEventSfx(ev) {
  if (!ev) return;
  switch (ev.type) {
    case 'stratagem_activate':
      sfx.stratagem();
      break;
    case 'cover_intercept':
      sfx.guard();
      break;
    case 'evade':
      sfx.evade();
      break;
    case 'heal':
    case 'cleanse':
      sfx.heal();
      break;
    case 'unit_revived':
      sfx.promote();
      break;
    case 'reflect':
      sfx.reflect();
      break;
    case 'unit_defeated':
      sfx.defeatUnit();
      break;
    case 'attack_hit':
    case 'counter_attack':
    case 'pursuit': {
      const vfx = ev.vfx || SKILLS[ev.skillId]?.vfx || '';
      if (vfx.includes('dragon') || vfx.includes('solar') || vfx.includes('heavy') || vfx.includes('lotus_palm')) {
        sfx.dragonPalm();
      } else if (vfx.includes('needle') || vfx.includes('crimson') || vfx.includes('meridian') || vfx.includes('silver')) {
        sfx.needles();
      } else {
        sfx.slash(Boolean(ev.crit));
      }
      break;
    }
    default:
      break;
  }
}

function appendLogEntry(ev) {
  const list = el('combatLogList');
  const note = app.lang === 'zh' ? ev.noteZh : ev.noteEn;
  if (!note) return;
  const item = document.createElement('div');
  let cls = 'log-item';
  if (ev.type === 'bond_ultimate' || ev.type === 'stratagem_activate' || ev.type === 'cover_intercept' || ev.type === 'counter_attack' || ev.type === 'pursuit' || ev.type === 'reflect') {
    cls += ' passive';
  } else if (ev.type === 'unit_defeated') {
    cls += ' ko';
  } else if (ev.type === 'heal' || ev.type === 'cleanse' || ev.type === 'unit_revived') {
    cls += ' heal';
  }
  item.className = cls;
  item.textContent = ev.round ? `[R${ev.round}] ${note}` : note;
  list.append(item);
  list.scrollTop = list.scrollHeight;
}

function renderMvpBreakdown(result) {
  const box = el('resultMvpBox');
  const playerStats = (result.unitStats || []).filter((u) => u.side === 'player');
  if (playerStats.length === 0) {
    box.classList.add('hidden');
    return;
  }
  const maxVal = Math.max(1, ...playerStats.map((u) => (u.damageDealt || 0) + (u.healingDone || 0)));
  const heading = app.lang === 'zh' ? '戰功貢獻（傷害 ／ 治療 ／ 內勁連鎖）' : 'Combat Contribution (DMG / HEAL / PP)';
  const rowsHtml = playerStats
    .map((u) => {
      const isMvp = u.uid === result.mvpUid;
      const dmg = Math.round(u.damageDealt || 0);
      const heal = Math.round(u.healingDone || 0);
      const dmgW = Math.round((dmg / maxVal) * 100);
      const healW = Math.round((heal / maxVal) * 100);
      const nm = heroName(u.heroId, u.aliasZh, u.aliasEn);
      return `
        <div class="mvp-row">
          <span class="mvp-name${isMvp ? ' is-mvp' : ''}">
            <img class="mvp-thumb" src="${portraitSrc(u.heroId)}" alt="" />
            <span>${isMvp ? '👑 ' : ''}${nm}</span>
          </span>
          <div class="mvp-bar-track">
            <div class="mvp-bar-dmg" style="width:${dmgW}%"></div>
            <div class="mvp-bar-heal" style="width:${healW}%"></div>
          </div>
          <span class="mvp-nums">${dmg} / +${heal}${u.passivesTriggered ? ` · ${u.passivesTriggered}PP` : ''}</span>
        </div>
      `;
    })
    .join('');

  box.innerHTML = `<div class="mvp-heading">${heading}</div>${rowsHtml}`;
  box.classList.remove('hidden');
}

function handleBattleComplete(result) {
  if (app.phase === 'result') return;
  app.phase = 'result';
  el('skillBanner').classList.add('hidden');
  el('ultimateCutin').classList.add('hidden');
  el('battleControls').classList.add('hidden');
  el('combatLogDrawer').classList.add('hidden');

  const won = result.winner === 'player';
  const draw = result.winner === 'draw';
  sfx.setBgmMood('result');
  if (won) sfx.victory();
  else sfx.defeat();

  let rewardLines = [];
  let hasNextAction = false;
  let nextBtnLabel = t('btn_next_stage');

  if (app.mode === 'campaign' && won) {
    const idx = app.campaign.currentStageIndex;
    const st = getStage(idx);
    const firstClear = !app.campaign.completedStages.includes(st.id);
    const goldGain = firstClear ? st.rewardGold : Math.round(st.rewardGold * 0.4);
    const beforeUnlocked = new Set(app.campaign.unlockedHeroes);
    const beforeRelics = new Set(app.campaign.relicInventory);

    app.campaign = applyStageVictory(app.campaign, idx);
    app.campaign.currentStageIndex = idx;
    saveCampaign(app.campaign);

    rewardLines.push(app.lang === 'zh' ? `💰 獲得銀兩 +${goldGain}` : `💰 Gold +${goldGain}`);
    for (const recruitId of [st.unlockRecruit, st.unlockRecruit2]) {
      if (firstClear && recruitId && !beforeUnlocked.has(recruitId) && HEROES[recruitId]) {
        const nh = HEROES[recruitId];
        rewardLines.push(
          app.lang === 'zh'
            ? `⚔ 新俠客入隊：${nh.zh}（${nh.titleZh}）！`
            : `⚔ New Hero Joined: ${nh.en} (${nh.titleEn})!`
        );
      }
    }
    if (firstClear && st.rewardRelic && !beforeRelics.has(st.rewardRelic)) {
      const nr = RELICS[st.rewardRelic];
      rewardLines.push(
        app.lang === 'zh'
          ? `📜 獲得秘笈：${nr.zh}（${nr.descZh}）`
          : `📜 Relic Acquired: ${nr.en} (${nr.descEn})`
      );
    }
    const nextSt = CAMPAIGN_STAGES[idx + 1];
    if (nextSt && nextSt.maxSquad > st.maxSquad && firstClear) {
      rewardLines.push(
        app.lang === 'zh'
          ? `🏯 陣容上限擴編至 ${nextSt.maxSquad} 人！`
          : `🏯 Squad Limit Expanded to ${nextSt.maxSquad}!`
      );
    }
    hasNextAction = idx < CAMPAIGN_STAGES.length - 1;
  } else if (app.mode === 'tower' && app.tower) {
    if (won) {
      const clearedFloor = app.tower.floor;
      app.campaign = recordTowerBest(app.campaign, clearedFloor);
      saveCampaign(app.campaign);
      app.tower = { ...app.tower, pendingChoices: generateTowerChoices(app.tower) };
      rewardLines.push(
        app.lang === 'zh'
          ? `🏔 攻克第 ${clearedFloor} 層！歷史最高紀錄：第 ${app.campaign.bestTowerFloor} 層`
          : `🏔 Floor ${clearedFloor} Cleared! Best Record: Floor ${app.campaign.bestTowerFloor}`
      );
      hasNextAction = true;
      nextBtnLabel = t('btn_tower_pick');
    } else {
      hasNextAction = true;
      nextBtnLabel = t('btn_tower_retry_run');
    }
  } else if (app.mode === 'puzzle' && won) {
    const puz = getCurrentPuzzle();
    app.campaign = markPuzzleSolved(app.campaign, puz.id);
    saveCampaign(app.campaign);
    const solvedCount = (app.campaign.completedPuzzles || []).length;
    rewardLines.push(
      app.lang === 'zh'
        ? `🏆 成功破陣「${puz.zh}」！累計破解 ${solvedCount}/${TACTICAL_PUZZLES.length} 道殘局`
        : `🏆 Solved "${puz.en}"! Total Puzzles Solved: ${solvedCount}/${TACTICAL_PUZZLES.length}`
    );
    hasNextAction = app.puzzleIndex < TACTICAL_PUZZLES.length - 1;
    nextBtnLabel = t('btn_next_puzzle');
  }

  const seal = el('resultSeal');
  seal.textContent = won ? (app.lang === 'zh' ? '勝' : 'W') : draw ? (app.lang === 'zh' ? '平' : 'D') : (app.lang === 'zh' ? '敗' : 'L');
  seal.className = `result-seal${won ? '' : ' defeat'}`;
  el('resultHeading').textContent = won
    ? (app.mode === 'puzzle' ? t('puzzle_win_heading') : app.mode === 'tower' ? t('tower_win_heading') : t('win_heading'))
    : draw
      ? t('draw_heading')
      : t('lose_heading');

  const pPct = Math.round(result.playerHpPct ?? 0);
  const ePct = Math.round(result.enemyHpPct ?? 0);
  el('resultSub').textContent = app.lang === 'zh'
    ? `我方剩餘血量 ${pPct}% · 敵方剩餘血量 ${ePct}% · 共戰 ${result.stats?.rounds ?? 1} 回合`
    : `Your HP ${pPct}% · Enemy HP ${ePct}% · ${result.stats?.rounds ?? 1} Rounds`;

  const ultCount = result.stats?.bondUltimates ?? 0;
  const stList = [
    [app.lang === 'zh' ? '總傷害' : 'Damage', Math.round(result.stats?.totalDamage ?? 0)],
    [app.lang === 'zh' ? '總治療' : 'Healing', Math.round(result.stats?.totalHeals ?? 0)],
    [app.lang === 'zh' ? '內勁連鎖' : 'PP Chains', result.stats?.passivesTriggered ?? 0],
    ultCount > 0
      ? [app.lang === 'zh' ? '合體奧義' : 'Bond Ults', ultCount]
      : [app.lang === 'zh' ? '暴擊次數' : 'Crits', result.stats?.crits ?? 0],
  ];
  el('resultStatsGrid').innerHTML = stList
    .map(([k, v]) => `<div class="stat-cell"><span>${k}</span><strong>${v}</strong></div>`)
    .join('');

  renderMvpBreakdown(result);

  const rewBox = el('resultRewardsBox');
  if (rewardLines.length > 0) {
    rewBox.classList.remove('hidden');
    rewBox.innerHTML = rewardLines.map((l) => `<div>${l}</div>`).join('');
  } else {
    rewBox.classList.add('hidden');
  }

  const tipBox = el('resultTipBox');
  if (!won) {
    tipBox.classList.remove('hidden');
    if (app.mode === 'puzzle') {
      const puz = getCurrentPuzzle();
      tipBox.textContent = `💡 ${app.lang === 'zh' ? puz.hintZh : puz.hintEn}`;
    } else {
      tipBox.textContent = app.lang === 'zh'
        ? '💡 戰術建議：切換武林陣法與戰前錦囊、突破俠客境界，或點選俠客微調 Gambit 目標條件！'
        : '💡 Tip: Switch Formation & Stratagem, promote heroes in Gambits, or adjust row placement!';
    }
  } else {
    tipBox.classList.add('hidden');
  }

  const nextBtn = el('resultNextBtn');
  nextBtn.textContent = nextBtnLabel;
  nextBtn.classList.toggle('hidden', !hasNextAction);
  el('resultOverlay').classList.remove('hidden');
  renderTopBar();
}

// ── Mode & Screen Transitions ──
function enterPrep() {
  director?.stop();
  app.phase = 'prep';
  el('titleOverlay').classList.add('hidden');
  el('resultOverlay').classList.add('hidden');
  el('towerChoiceModal').classList.add('hidden');
  el('battleControls').classList.add('hidden');
  el('combatLogDrawer').classList.add('hidden');
  el('skillBanner').classList.add('hidden');
  el('ultimateCutin').classList.add('hidden');
  el('topBar').classList.remove('hidden');
  el('prepDock').classList.remove('hidden');
  stage.resetCamera();
  sfx.setBgmMood('prep');
  applyI18n();
  refreshPrepSceneAndPreview();
}

function enterCampaign() {
  app.mode = 'campaign';
  enterPrep();
}

function enterTower(fresh = false, customSeed = null) {
  app.mode = 'tower';
  if (fresh || !app.tower) {
    const seed = Number.isFinite(Number(customSeed)) && customSeed !== null
      ? Number(customSeed)
      : (Date.now() % 100000);
    app.tower = createTowerRun(seed);
  }
  app.selectedHeroId = null;
  enterPrep();
}

function loadPuzzleByIndex(idx) {
  const clamped = Math.max(0, Math.min(TACTICAL_PUZZLES.length - 1, idx));
  app.puzzleIndex = clamped;
  app.showPuzzleHint = false;
  app.selectedHeroId = null;
  const puz = TACTICAL_PUZZLES[clamped];
  app.puzzleHeroConfigs = {};
  app.puzzlePlayer = puz.playerInitial.map((u) => {
    const gambits = u.gambits ? u.gambits.map((g) => ({ ...g })) : cloneDefaultGambits(u.heroId);
    app.puzzleHeroConfigs[u.heroId] = {
      tier: 1,
      relicId: u.relicId ?? null,
      gambits: gambits.map((g) => ({ ...g })),
    };
    return {
      ...u,
      tier: 1,
      scale: u.scale ?? 1,
      relicId: u.relicId ?? null,
      gambits,
    };
  });
}

function enterPuzzle(idxOrId = getDailyPuzzleIndex()) {
  app.mode = 'puzzle';
  let targetIdx = 0;
  if (typeof idxOrId === 'string') {
    const found = TACTICAL_PUZZLES.findIndex((p) => p.id === idxOrId);
    targetIdx = found >= 0 ? found : 0;
  } else if (typeof idxOrId === 'number') {
    targetIdx = idxOrId;
  }
  loadPuzzleByIndex(targetIdx);
  enterPrep();
}

function enterSandbox(presetId = app.sandboxPresetId) {
  app.mode = 'sandbox';
  app.sandboxPresetId = presetId;
  const preset = createSandboxPreset(presetId);
  app.sandboxArenaId = preset.arenaId;
  app.sandboxPlayer = preset.playerPlacements;
  app.sandboxEnemy = preset.enemyPlacements;
  app.sandboxSeed = preset.seed;
  app.sandboxHeroConfigs = {};
  for (const u of app.sandboxPlayer) {
    app.sandboxHeroConfigs[u.heroId] = {
      tier: u.tier ?? 1,
      relicId: u.relicId ?? null,
      gambits: u.gambits ? u.gambits.map((g) => ({ ...g })) : cloneDefaultGambits(u.heroId),
    };
  }
  enterPrep();
}

function enterTitle() {
  director?.stop();
  app.phase = 'title';
  closeGambitModal();
  el('shopModal').classList.add('hidden');
  el('towerChoiceModal').classList.add('hidden');
  el('resultOverlay').classList.add('hidden');
  el('topBar').classList.add('hidden');
  el('prepDock').classList.add('hidden');
  el('briefStrip').classList.add('hidden');
  el('battleControls').classList.add('hidden');
  el('combatLogDrawer').classList.add('hidden');
  el('skillBanner').classList.add('hidden');
  el('ultimateCutin').classList.add('hidden');
  el('titleOverlay').classList.remove('hidden');
  clearUnitPlates();

  const demo = createSandboxPreset('tianlong_wudang');
  stage.setArena('huashan');
  syncArenaBackdrop('huashan');
  stage.setMutatorMood('calm');
  stage.setFormationVisual('player', 'dipper');
  stage.setFormationVisual('enemy', 'spearhead');
  stage.syncSquads(demo.playerPlacements, demo.enemyPlacements);
  stage.setMatchupArcs([]);
  stage.resetCamera();
  sfx.setBgmMood('title');
  applyI18n();
}

// ── Wire DOM Events & Boot ──
function wireEvents() {
  el('startBtn').addEventListener('click', () => {
    sfx.click();
    enterCampaign();
  });
  el('towerBtn').addEventListener('click', () => {
    sfx.click();
    enterTower(false);
  });
  el('puzzleBtn').addEventListener('click', () => {
    sfx.click();
    enterPuzzle(0);
  });
  el('sandboxBtn').addEventListener('click', () => {
    sfx.click();
    enterSandbox('tianlong_wudang');
  });
  el('menuBtn').addEventListener('click', () => {
    sfx.click();
    enterTitle();
  });

  const toggleLang = () => {
    sfx.click();
    app.lang = app.lang === 'zh' ? 'en' : 'zh';
    applyI18n();
    if (app.phase === 'prep') {
      refreshPrepSceneAndPreview();
      if (app.editingHeroId) renderGambitModal();
      if (!el('shopModal').classList.contains('hidden')) renderShopModal();
    } else if (app.phase === 'battle') {
      for (const [uid, snap] of app.unitStates.entries()) renderSinglePlate(uid, snap);
    }
  };
  el('titleLangBtn').addEventListener('click', toggleLang);
  el('langBtn').addEventListener('click', toggleLang);

  const syncBgmButtons = () => {
    const enabled = sfx.isBgmEnabled();
    const icon = enabled ? '🎵' : '🎶';
    for (const id of ['titleBgmBtn', 'bgmBtn']) {
      const btn = el(id);
      if (!btn) continue;
      btn.textContent = icon;
      btn.setAttribute('aria-pressed', String(enabled));
      btn.classList.toggle('off', !enabled);
    }
  };
  const toggleBgm = () => {
    const next = !sfx.isBgmEnabled();
    if (next) sfx.unlockAudio();
    sfx.setBgmEnabled(next);
    syncBgmButtons();
    if (next) sfx.click();
  };
  el('titleBgmBtn').addEventListener('click', toggleBgm);
  el('bgmBtn').addEventListener('click', toggleBgm);
  syncBgmButtons();

  const toggleMute = () => {
    const next = !sfx.isMuted();
    sfx.setMuted(next);
    const icon = next ? '🔇' : '🔊';
    el('titleMuteBtn').textContent = icon;
    el('muteBtn').textContent = icon;
  };
  el('titleMuteBtn').addEventListener('click', toggleMute);
  el('muteBtn').addEventListener('click', toggleMute);

  const syncVisualButton = () => {
    const btn = el('visualModeBtn');
    if (!btn) return;
    const isModel = app.visualStyle === 'model';
    btn.textContent = isModel ? t('btn_visual_model') : t('btn_visual_standee');
    btn.classList.toggle('accent', isModel);
    btn.setAttribute('aria-pressed', String(isModel));
  };
  el('visualModeBtn')?.addEventListener('click', () => {
    sfx.click();
    app.visualStyle = app.visualStyle === 'standee' ? 'model' : 'standee';
    stage.setVisualStyle?.(app.visualStyle);
    syncArenaBackdrop(getCurrentArenaId());
    syncVisualButton();
  });
  stage?.setVisualStyle?.(app.visualStyle);
  syncVisualButton();

  const syncArcsButton = () => {
    const btn = el('arcsToggleBtn');
    if (!btn) return;
    btn.setAttribute('aria-pressed', String(app.showMatchupArcs));
    btn.classList.toggle('accent', app.showMatchupArcs);
    btn.classList.toggle('off', !app.showMatchupArcs);
    btn.textContent = app.showMatchupArcs ? t('btn_arcs_on') : t('btn_arcs_off');
  };
  el('arcsToggleBtn').addEventListener('click', () => {
    sfx.click();
    app.showMatchupArcs = !app.showMatchupArcs;
    syncArcsButton();
    if (app.phase === 'prep') {
      refreshPrepSceneAndPreview();
    } else {
      stage.setMatchupArcs([]);
    }
  });
  syncArcsButton();

  // 4.0 Squad Loadout Slots (Campaign) & Tactician Auto-Recommend
  document.querySelectorAll('#loadoutBar .loadout-slot').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (app.mode !== 'campaign') return;
      const idx = Number(btn.dataset.slot) || 0;
      app.activeLoadoutSlot = idx;
      if (app.campaign.loadouts?.[idx]) {
        sfx.place();
        app.campaign = applyLoadoutSlot(app.campaign, idx, getMaxSquad());
        saveCampaign(app.campaign);
        app.selectedHeroId = null;
        refreshPrepSceneAndPreview();
      } else {
        sfx.click();
        renderLoadoutBar();
      }
    });
  });
  el('saveLoadoutBtn')?.addEventListener('click', () => {
    if (app.mode !== 'campaign') return;
    sfx.promote();
    app.campaign = saveLoadoutSlot(app.campaign, app.activeLoadoutSlot);
    saveCampaign(app.campaign);
    renderLoadoutBar();
  });
  el('autoSquadBtn')?.addEventListener('click', () => {
    if (app.mode === 'puzzle') return;
    applyAutoRecommend();
  });

  // Campaign Stage Nav
  el('prevStageBtn').addEventListener('click', () => {
    if (app.campaign.currentStageIndex > 0) {
      sfx.click();
      app.campaign.currentStageIndex -= 1;
      saveCampaign(app.campaign);
      app.selectedHeroId = null;
      refreshPrepSceneAndPreview();
    }
  });
  el('nextStageBtn').addEventListener('click', () => {
    if (app.campaign.currentStageIndex < app.campaign.highestUnlockedStage) {
      sfx.click();
      app.campaign.currentStageIndex += 1;
      saveCampaign(app.campaign);
      app.selectedHeroId = null;
      refreshPrepSceneAndPreview();
    }
  });
  el('resultNextBtn').addEventListener('click', () => {
    sfx.click();
    if (app.mode === 'tower') {
      if (app.lastBattleResult?.winner === 'player' && app.tower?.pendingChoices?.length) {
        openTowerChoiceModal();
      } else {
        enterTower(true);
      }
      return;
    }
    if (app.mode === 'puzzle') {
      if (app.puzzleIndex < TACTICAL_PUZZLES.length - 1) {
        loadPuzzleByIndex(app.puzzleIndex + 1);
      }
      enterPrep();
      return;
    }
    if (app.campaign.currentStageIndex < CAMPAIGN_STAGES.length - 1) {
      app.campaign.currentStageIndex += 1;
      saveCampaign(app.campaign);
    }
    enterPrep();
  });

  // Tower Nav
  el('towerRestartBtn').addEventListener('click', () => {
    sfx.click();
    enterTower(true);
  });

  // Puzzle Nav
  el('prevPuzzleBtn').addEventListener('click', () => {
    if (app.puzzleIndex > 0) {
      sfx.click();
      loadPuzzleByIndex(app.puzzleIndex - 1);
      refreshPrepSceneAndPreview();
    }
  });
  el('nextPuzzleBtn').addEventListener('click', () => {
    if (app.puzzleIndex < TACTICAL_PUZZLES.length - 1) {
      sfx.click();
      loadPuzzleByIndex(app.puzzleIndex + 1);
      refreshPrepSceneAndPreview();
    }
  });
  el('dailyPuzzleBtn').addEventListener('click', () => {
    sfx.click();
    loadPuzzleByIndex(getDailyPuzzleIndex());
    refreshPrepSceneAndPreview();
  });
  el('puzzleHintBtn').addEventListener('click', () => {
    sfx.click();
    app.showPuzzleHint = !app.showPuzzleHint;
    renderTopBar();
    renderBriefAndBonds(getPlayerPlacements());
  });
  el('puzzleResetBtn').addEventListener('click', () => {
    sfx.click();
    loadPuzzleByIndex(app.puzzleIndex);
    refreshPrepSceneAndPreview();
  });

  // Sandbox Presets
  document.querySelectorAll('#sandboxPresets .preset-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.click();
      enterSandbox(btn.dataset.preset);
    });
  });
  el('sandboxArenaSelect').addEventListener('change', (e) => {
    sfx.click();
    app.sandboxArenaId = e.target.value;
    refreshPrepSceneAndPreview();
  });

  // Formation & Stratagem Selects
  el('formationSelect').addEventListener('change', (e) => {
    if (app.mode === 'puzzle') return;
    sfx.place();
    const fid = e.target.value;
    if (app.mode === 'campaign') {
      app.campaign = setFormation(app.campaign, fid);
      saveCampaign(app.campaign);
    } else if (app.mode === 'tower' && app.tower) {
      app.tower = { ...app.tower, formationId: fid };
    } else {
      app.sandboxFormationId = fid;
    }
    refreshPrepSceneAndPreview();
  });
  el('stratagemSelect').addEventListener('change', (e) => {
    if (app.mode === 'puzzle') return;
    sfx.click();
    const sid = e.target.value;
    if (app.mode === 'campaign') {
      app.campaign = setStratagem(app.campaign, sid);
      saveCampaign(app.campaign);
    } else if (app.mode === 'tower' && app.tower) {
      app.tower = { ...app.tower, stratagemId: sid };
    } else {
      app.sandboxStratagemId = sid;
    }
    refreshPrepSceneAndPreview();
  });

  // Mode Switchers
  el('toTowerBtn').addEventListener('click', () => {
    sfx.click();
    if (app.mode === 'tower') enterCampaign();
    else enterTower(false);
  });
  el('toPuzzleBtn').addEventListener('click', () => {
    sfx.click();
    if (app.mode === 'puzzle') enterCampaign();
    else enterPuzzle(0);
  });
  el('modeSwitchBtn').addEventListener('click', () => {
    sfx.click();
    if (app.mode === 'sandbox') enterCampaign();
    else enterSandbox('tianlong_wudang');
  });

  el('previewToggleBtn').addEventListener('click', () => {
    sfx.click();
    app.showPreview = !app.showPreview;
    renderPreviewCard();
  });

  el('resetCamBtn').addEventListener('click', () => {
    sfx.click();
    stage.resetCamera();
  });

  el('gambitBtn').addEventListener('click', () => {
    sfx.click();
    const targetHero = app.selectedHeroId || getPlayerPlacements()[0]?.heroId;
    if (targetHero) openGambitModal(targetHero);
  });
  el('closeGambitBtn').addEventListener('click', closeGambitModal);
  el('doneGambitBtn').addEventListener('click', closeGambitModal);
  el('relicSelect').addEventListener('change', (e) => {
    if (app.editingHeroId) commitHeroRelic(app.editingHeroId, e.target.value);
  });
  el('promoteBtn').addEventListener('click', () => {
    if (app.editingHeroId) handlePromoteHero(app.editingHeroId);
  });
  el('resetGambitBtn').addEventListener('click', () => {
    if (!app.editingHeroId) return;
    if (app.mode === 'campaign') {
      app.campaign = resetHeroGambits(app.campaign, app.editingHeroId);
      saveCampaign(app.campaign);
      refreshPrepSceneAndPreview();
      renderGambitModal();
    } else {
      commitHeroGambits(app.editingHeroId, cloneDefaultGambits(app.editingHeroId));
    }
  });
  el('removeFromSquadBtn').addEventListener('click', () => {
    if (app.editingHeroId) removeSelectedFromSquad(app.editingHeroId);
  });

  el('shopBtn').addEventListener('click', () => {
    sfx.click();
    openShopModal();
  });
  el('closeShopBtn').addEventListener('click', () => el('shopModal').classList.add('hidden'));

  el('battleBtn').addEventListener('click', startBattle);

  // Battle playback controls
  document.querySelectorAll('.speed-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.click();
      app.battleSpeed = Number(btn.dataset.speed) || 1;
      document.querySelectorAll('.speed-btn').forEach((b) => b.classList.toggle('sel', b === btn));
      director?.setSpeed(app.battleSpeed);
    });
  });

  el('pauseBtn').addEventListener('click', () => {
    sfx.click();
    app.battlePaused = !app.battlePaused;
    director?.setPaused(app.battlePaused);
    el('pauseBtn').textContent = app.battlePaused ? t('btn_resume') : t('btn_pause');
  });

  el('skipBtn').addEventListener('click', () => {
    sfx.click();
    director?.skipToEnd();
  });

  el('logToggleBtn').addEventListener('click', () => {
    sfx.click();
    el('combatLogDrawer').classList.toggle('hidden');
  });
  el('closeLogBtn').addEventListener('click', () => el('combatLogDrawer').classList.add('hidden'));

  el('backPrepBtn').addEventListener('click', () => {
    sfx.click();
    enterPrep();
  });
  el('replayBtn').addEventListener('click', () => {
    sfx.click();
    startBattle();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!el('gambitModal').classList.contains('hidden')) closeGambitModal();
      else if (!el('shopModal').classList.contains('hidden')) el('shopModal').classList.add('hidden');
      else if (app.phase === 'battle') el('pauseBtn').click();
    } else if (app.phase === 'battle') {
      if (e.code === 'Space') {
        e.preventDefault();
        el('pauseBtn').click();
      } else if (e.key === '1' || e.key === '2' || e.key === '3') {
        const b = document.querySelector(`.speed-btn[data-speed="${e.key}"]`);
        b?.click();
      }
    }
  });
}

function applyAutoRecommend() {
  if (app.mode === 'puzzle') return null;
  const enemyUnits = getEnemyPlacements();
  if (enemyUnits.length === 0) return null;
  const maxSquad = getMaxSquad();
  const opts = getBattleOptions();

  const availableIds = app.mode === 'sandbox'
    ? HERO_IDS
    : app.mode === 'tower'
      ? (app.tower?.unlockedHeroes || [])
      : app.campaign.unlockedHeroes;
  const heroConfigs = app.mode === 'sandbox'
    ? app.sandboxHeroConfigs
    : app.mode === 'tower'
      ? (app.tower?.heroConfigs || {})
      : app.campaign.heroConfigs;

  const rec = recommendBestSquadSetup({
    unlockedHeroes: availableIds,
    heroConfigs,
    enemyPlacements: enemyUnits,
    battleOptions: opts,
    maxSquad,
  });
  if (!rec || !rec.squad?.length) return null;

  sfx.promote();
  if (app.mode === 'campaign') {
    app.campaign = {
      ...app.campaign,
      squad: rec.squad.map((u) => ({ ...u })),
      formationId: rec.formationId,
      stratagemId: rec.stratagemId,
    };
    saveCampaign(app.campaign);
  } else if (app.mode === 'tower' && app.tower) {
    app.tower = {
      ...app.tower,
      squad: rec.squad.map((u) => ({ ...u })),
      formationId: rec.formationId,
      stratagemId: rec.stratagemId,
    };
  } else if (app.mode === 'sandbox') {
    app.sandboxPlayer = rec.squad.map((u) => ({ ...u }));
    app.sandboxFormationId = rec.formationId;
    app.sandboxStratagemId = rec.stratagemId;
  }
  app.selectedHeroId = null;
  refreshPrepSceneAndPreview();
  return rec;
}

function boot() {
  const canvas = el('stageCanvas');
  stage = createWuxiaStage(canvas, {
    onSlotClick(side, row, col) {
      if (app.phase !== 'prep') return;
      if (side === 'player') {
        handlePlayerSlotClick(row, col);
      }
    },
    onFrame(dt) {
      if (director && director.isPlaying()) {
        director.update(dt);
      }
      if (app.bannerTimer > 0) {
        app.bannerTimer -= dt;
        if (app.bannerTimer <= 0) {
          el('skillBanner').classList.add('hidden');
        }
      }
      if (app.cutinTimer > 0) {
        app.cutinTimer -= dt;
        if (app.cutinTimer <= 0) {
          el('ultimateCutin').classList.add('hidden');
        }
      }
      syncPlatePositions();
    },
  });

  director = createBattleDirector(stage, {
    onBanner(info) {
      showSkillBanner(info);
    },
    onUltimateCutin(info) {
      showUltimateCutin(info);
    },
    onFloatingText(payload) {
      spawnFloatingCallout(payload);
    },
    onUnitState(uid, snap) {
      renderSinglePlate(uid, snap);
    },
    onLog(ev) {
      playEventSfx(ev);
      appendLogEntry(ev);
    },
    onProgress(idx, total) {
      const pct = total > 0 ? Math.min(100, Math.round(((idx + 1) / total) * 100)) : 100;
      el('battleProgressFill').style.width = `${pct}%`;
    },
    onComplete(result) {
      handleBattleComplete(result);
    },
  });

  wireEvents();
  stage.startLoop();
  enterTitle();

  window.__game = {
    get mode() { return app.mode; },
    get phase() { return app.phase; },
    get stageIndex() { return app.campaign.currentStageIndex; },
    get puzzleIndex() { return app.puzzleIndex; },
    get towerRun() { return app.tower; },
    get arenaId() { return getCurrentArenaId(); },
    get preview() { return app.lastPreview; },
    get matchups() { return app.lastMatchup; },
    get showMatchupArcs() { return app.showMatchupArcs; },
    get visualStyle() { return app.visualStyle; },
    get bgmMood() { return sfx.getBgmMood(); },
    get bgmEnabled() { return sfx.isBgmEnabled(); },
    get battleResult() { return app.lastBattleResult; },
    get campaign() { return app.campaign; },
    startCampaign: enterCampaign,
    openTower: enterTower,
    chooseTowerBoon: pickTowerChoice,
    openPuzzle: enterPuzzle,
    resetPuzzle: () => { loadPuzzleByIndex(app.puzzleIndex); refreshPrepSceneAndPreview(); },
    openSandbox: enterSandbox,
    autoRecommend: applyAutoRecommend,
    startBattle,
    skipBattle: () => director?.skipToEnd(),
    setSpeed: (s) => { app.battleSpeed = s; director?.setSpeed(s); },
    openGambit: (heroId) => openGambitModal(heroId),
  };
  window.__ready = true;
}

boot();
