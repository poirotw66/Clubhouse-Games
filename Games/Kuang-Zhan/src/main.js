import {
  ARENAS,
  BONDS,
  CAMPAIGN_STAGES,
  GAMBIT_CONDITIONS,
  HEROES,
  HERO_IDS,
  RELICS,
  RELIC_IDS,
  ROLE_LABELS,
  SKILLS,
  cloneDefaultGambits,
} from './data/roster.js';
import {
  computeActiveBonds,
  instantiateSquad,
  previewBattle,
  simulateBattle,
} from './engine/battle.js';
import {
  applyStageVictory,
  buyRelic,
  createSandboxPreset,
  equipRelic,
  getStage,
  getStageEnemyPlacements,
  loadCampaign,
  placeHeroInSquad,
  removeHeroFromSquad,
  resetHeroGambits,
  saveCampaign,
  updateHeroGambits,
} from './engine/campaign.js';
import { createWuxiaStage } from './scene/wuxia-stage.js';
import { createBattleDirector } from './scene/battle-director.js';
import { createWuxiaSfx } from './audio/sfx.js';

const I18N = {
  zh: {
    back_hub: '← 返回總覽',
    title_eyebrow: 'THREE.JS 3D 戰術編隊 × 真氣內勁連鎖',
    game_title: '狂戰',
    game_subtitle: 'KUANG-ZHAN · 江湖群俠 3×2 論劍戰陣',
    title_desc:
      '排布郭靖、令狐沖、東方不敗等八大群俠的站位與條件戰術，以真氣 (AP) 出招、內勁 (PP) 見招拆招，在五座 3D 微縮江湖舞台決戰華山之巔。',
    btn_campaign: '踏入江湖・開始遠征',
    btn_continue: '重返江湖・繼續遠征',
    btn_sandbox: '自由論劍沙盒',
    feat_1: '3×2 前後排站位',
    feat_2: 'AP / PP 被動連鎖',
    feat_3: '16 種條件式戰術',
    feat_4: '即時戰果預測',
    btn_menu: '主選單',
    preset_3v3: '三俠初試',
    preset_5v5: '五絕交鋒',
    preset_6v6: '華山滿編',
    preview_label: '戰果預測',
    preview_win: '預計獲勝',
    preview_lose: '預計惜敗',
    preview_draw: '勢均力敵',
    preview_hidden: '已隱藏預測',
    btn_shop: '秘笈閣',
    btn_to_sandbox: '沙盒',
    btn_to_campaign: '遠征',
    roster_title: '群俠名冊（點選俠客後再點左方 3×2 格上陣）',
    mini_grid_title: '我方 3×2 陣位',
    mini_grid_legend: '後排 ｜ 前排',
    btn_gambit: '⚙ 編輯戰術 / 秘笈',
    btn_battle: '開戰・論劍！',
    btn_pause: '暫停',
    btn_resume: '繼續',
    btn_log: '戰報',
    btn_skip: '直看結果 ⏭',
    log_title: '即時招式連鎖戰報',
    equip_relic: '配戴秘笈／神兵',
    relic_none: '— 未配戴秘笈 —',
    gambit_rules_title: '招式優先序與觸發條件（由上而下判定）',
    btn_preset_gambit: '一鍵套用名家預設',
    btn_remove_unit: '撤下陣位',
    btn_done: '完成調整',
    shop_title: '江湖秘笈閣',
    shop_sub: '購買傳世秘笈與神兵飾品，增加真氣 (AP)、內勁 (PP) 或特殊護體效果',
    btn_next_stage: '前往下一回',
    btn_back_prep: '調整戰陣',
    btn_replay: '再戰一次',
    deployed: '已上陣',
    front: '前',
    back: '後',
    squad_count: '陣容',
    win_heading: '大獲全勝',
    lose_heading: '惜敗而歸',
    draw_heading: '旗鼓相當',
    buy_btn: '購買',
    owned_lbl: '持有',
    tag_active: '真氣絕學',
    tag_passive: '內勁連鎖',
    tag_bond: '江湖羈絆',
    hint_place: '點選左方 3×2 格子放置：',
    hint_inspect: '再點一次可編輯戰術，或點空位移動：',
  },
  en: {
    back_hub: '← Game Hub',
    title_eyebrow: 'THREE.JS 3D TACTICAL FORMATION × AP/PP CHAINS',
    game_title: 'KUANG-ZHAN',
    game_subtitle: 'WUXIA LEGENDS · 3×2 AUTO-BATTLER',
    title_desc:
      'Command 8 iconic martial masters in a 3×2 grid. Program conditional Gambits for Active Qi (AP) and Passive Reactions (PP), preview outcomes live, and clash across 5 3D Wuxia arenas.',
    btn_campaign: 'Start Campaign',
    btn_continue: 'Continue Campaign',
    btn_sandbox: 'Free Sandbox',
    feat_1: '3×2 Row Formation',
    feat_2: 'AP / PP Reactions',
    feat_3: '16 Gambit Rules',
    feat_4: 'Live Battle Preview',
    btn_menu: 'Menu',
    preset_3v3: '3v3 Duel',
    preset_5v5: '5v5 Masters',
    preset_6v6: '6v6 Summit',
    preview_label: 'Battle Preview',
    preview_win: 'Projected Win',
    preview_lose: 'Projected Loss',
    preview_draw: 'Even Match',
    preview_hidden: 'Preview Hidden',
    btn_shop: 'Relics',
    btn_to_sandbox: 'Sandbox',
    btn_to_campaign: 'Campaign',
    roster_title: 'Heroes (Select hero, then click a left 3×2 tile to deploy)',
    mini_grid_title: 'Your 3×2 Grid',
    mini_grid_legend: 'Back | Front',
    btn_gambit: '⚙ Gambits & Relic',
    btn_battle: 'START BATTLE!',
    btn_pause: 'Pause',
    btn_resume: 'Resume',
    btn_log: 'Log',
    btn_skip: 'Skip ⏭',
    log_title: 'Live Combat Chain Log',
    equip_relic: 'Equipped Relic',
    relic_none: '— No Relic —',
    gambit_rules_title: 'Skill Priority & Conditions (Top to Bottom)',
    btn_preset_gambit: 'Apply Master Preset',
    btn_remove_unit: 'Remove from Grid',
    btn_done: 'Done',
    shop_title: 'Wuxia Relic Pavilion',
    shop_sub: 'Acquire manuals & artifacts granting +AP, +PP, speed, or counter wards',
    btn_next_stage: 'Next Stage',
    btn_back_prep: 'Adjust Squad',
    btn_replay: 'Rematch',
    deployed: 'IN',
    front: 'F',
    back: 'B',
    squad_count: 'Squad',
    win_heading: 'VICTORY',
    lose_heading: 'DEFEAT',
    draw_heading: 'DRAW',
    buy_btn: 'Buy',
    owned_lbl: 'Owned',
    tag_active: 'ACTIVE AP',
    tag_passive: 'PASSIVE PP',
    tag_bond: 'BOND',
    hint_place: 'Click a left 3×2 tile to deploy: ',
    hint_inspect: 'Click again for Gambits, or click another tile to move: ',
  },
};

const DEBUFF_TEXT = {
  atkDown: { zh: '降攻', en: 'ATK-' },
  initDown: { zh: '減速', en: 'SPD-' },
  burn: { zh: '灼燒', en: 'BURN' },
  poison: { zh: '劇毒', en: 'PSN' },
};

const el = (id) => document.getElementById(id);

// ── App State ──
const app = {
  lang: 'zh',
  mode: 'campaign', // 'campaign' | 'sandbox'
  phase: 'title',   // 'title' | 'prep' | 'battle' | 'result'
  campaign: loadCampaign(),
  sandboxPresetId: 'classic_3v3',
  sandboxArenaId: 'huashan',
  sandboxPlayer: [],
  sandboxEnemy: [],
  sandboxSeed: 9001,
  sandboxHeroConfigs: {},
  showPreview: true,
  selectedHeroId: null,     // selected for placement or Gambit editing
  selectedSlot: null,       // { side, row, col }
  editingHeroId: null,      // currently open in Gambit modal
  battleSpeed: 1,
  battlePaused: false,
  lastPreview: null,
  lastBattleResult: null,
  lastRewardSummary: null,
  unitStates: new Map(),    // uid -> snapshot for 3D floating plates
  plateEls: new Map(),      // uid -> DOM node
  bannerTimer: 0,
};

const sfx = createWuxiaSfx();
let stage = null;
let director = null;

function t(key) {
  return I18N[app.lang]?.[key] ?? I18N.zh[key] ?? key;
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

function getCurrentArenaId() {
  return app.mode === 'sandbox' ? app.sandboxArenaId : getCurrentStage().arenaId;
}

function getMaxSquad() {
  return app.mode === 'sandbox' ? 6 : getCurrentStage().maxSquad;
}

function getActiveSeed() {
  return app.mode === 'sandbox' ? app.sandboxSeed : getCurrentStage().seed;
}

function getPlayerPlacements() {
  if (app.mode === 'sandbox') return app.sandboxPlayer;
  const maxSq = getMaxSquad();
  const clamped = app.campaign.squad.slice(0, maxSq);
  return clamped.map((u) => {
    const cfg = app.campaign.heroConfigs?.[u.heroId];
    return {
      ...u,
      relicId: cfg?.relicId ?? u.relicId ?? null,
      gambits: cfg?.gambits ? cfg.gambits.map((g) => ({ ...g })) : (u.gambits || cloneDefaultGambits(u.heroId)),
    };
  });
}

function getEnemyPlacements() {
  if (app.mode === 'sandbox') return app.sandboxEnemy;
  return getStageEnemyPlacements(getCurrentStage());
}

function getHeroConfig(heroId) {
  if (app.mode === 'sandbox') {
    if (!app.sandboxHeroConfigs[heroId]) {
      const existing = app.sandboxPlayer.find((u) => u.heroId === heroId);
      app.sandboxHeroConfigs[heroId] = {
        relicId: existing?.relicId ?? null,
        gambits: existing?.gambits ? existing.gambits.map((g) => ({ ...g })) : cloneDefaultGambits(heroId),
      };
    }
    return app.sandboxHeroConfigs[heroId];
  }
  if (!app.campaign.heroConfigs[heroId]) {
    app.campaign.heroConfigs[heroId] = {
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
  node.querySelector('.plate-name').textContent = heroName(snap.heroId, snap.aliasZh, snap.aliasEn);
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
  pop.style.top = `${(pos.y - 18).toFixed(1)}px`;
  el('floatLayer').append(pop);
  pop.addEventListener('animationend', () => pop.remove(), { once: true });
}

function showSkillBanner({ actorName, skillName, kind, side, isPassive }) {
  const banner = el('skillBanner');
  banner.classList.remove('hidden', 'enemy', 'passive');
  if (side === 'enemy') banner.classList.add('enemy');
  if (isPassive) banner.classList.add('passive');
  el('bannerTag').textContent = kind === 'bond' ? t('tag_bond') : isPassive ? t('tag_passive') : t('tag_active');
  el('bannerActor').textContent = actorName || '';
  el('bannerSkill').textContent = skillName || '';
  app.bannerTimer = 1.35;
}

// ── Sync 3D Stage & Preview ──
function refreshPrepSceneAndPreview() {
  const playerUnits = getPlayerPlacements();
  const enemyUnits = getEnemyPlacements();
  stage.setArena(getCurrentArenaId());
  stage.syncSquads(playerUnits, enemyUnits);

  // Build unit snapshots for floating 3D plates in Prep
  const instantiatedPlayer = instantiateSquad(playerUnits, 'player').map((u) => ({
    ...u,
    alive: true,
    debuffs: [],
  }));
  const instantiatedEnemy = instantiateSquad(enemyUnits, 'enemy').map((u) => ({
    ...u,
    alive: true,
    debuffs: [],
  }));
  rebuildUnitPlates([...instantiatedPlayer, ...instantiatedEnemy]);

  // Run instant deterministic Battle Preview
  if (playerUnits.length > 0 && enemyUnits.length > 0) {
    app.lastPreview = previewBattle(playerUnits, enemyUnits, { seed: getActiveSeed() });
  } else {
    app.lastPreview = null;
  }

  renderTopBar();
  renderBriefAndBonds(playerUnits);
  renderRosterStrip(playerUnits);
  renderMiniGrid(playerUnits);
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
    node.textContent = t(key);
  });
  const langLabel = app.lang === 'zh' ? 'EN' : '中文';
  el('titleLangBtn').textContent = langLabel;
  el('langBtn').textContent = langLabel;
  el('modeSwitchBtn').textContent = app.mode === 'campaign' ? t('btn_to_sandbox') : t('btn_to_campaign');
  el('pauseBtn').textContent = app.battlePaused ? t('btn_resume') : t('btn_pause');

  // Populate sandbox arena select
  const sel = el('sandboxArenaSelect');
  sel.innerHTML = '';
  for (const arena of Object.values(ARENAS)) {
    const opt = document.createElement('option');
    opt.value = arena.id;
    opt.textContent = app.lang === 'zh' ? arena.zh : arena.en;
    opt.selected = arena.id === app.sandboxArenaId;
    sel.append(opt);
  }
}

function renderTopBar() {
  const isSandbox = app.mode === 'sandbox';
  el('stageNav').classList.toggle('hidden', isSandbox);
  el('sandboxPresets').classList.toggle('hidden', !isSandbox);
  el('goldBadge').classList.toggle('hidden', isSandbox);
  el('shopBtn').classList.toggle('hidden', isSandbox);

  if (!isSandbox) {
    const st = getCurrentStage();
    const ar = ARENAS[st.arenaId];
    const cleared = app.campaign.completedStages.includes(st.id);
    el('stageTitle').textContent = `${app.lang === 'zh' ? st.zh : st.en}${cleared ? ' ✓' : ''}`;
    el('arenaSubtitle').textContent = app.lang === 'zh'
      ? `${ar.zh} · ${ar.subtitleZh}`
      : `${ar.en} · ${ar.subtitleEn}`;
    el('prevStageBtn').disabled = app.campaign.currentStageIndex <= 0;
    el('nextStageBtn').disabled = app.campaign.currentStageIndex >= app.campaign.highestUnlockedStage;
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
}

function renderBriefAndBonds(playerUnits) {
  const strip = el('briefStrip');
  if (app.phase !== 'prep') {
    strip.classList.add('hidden');
    return;
  }
  strip.classList.remove('hidden');
  if (app.mode === 'campaign') {
    const st = getCurrentStage();
    el('stageBriefText').textContent = app.lang === 'zh' ? st.briefZh : st.briefEn;
  } else {
    el('stageBriefText').textContent = app.lang === 'zh'
      ? '自由論劍模式：全 8 位群俠與全 8 件秘笈免費調配，自由測試各種陣型相剋與條件連招！'
      : 'Sandbox mode: All 8 heroes and 8 relics unlocked. Experiment freely with formations & Gambits!';
  }

  const bonds = computeActiveBonds(playerUnits);
  const row = el('activeBondsRow');
  row.innerHTML = '';
  for (const b of bonds) {
    const badge = document.createElement('span');
    badge.className = 'bond-badge';
    badge.title = app.lang === 'zh' ? b.descZh : b.descEn;
    badge.textContent = `✦ ${app.lang === 'zh' ? b.zh : b.en}`;
    row.append(badge);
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
  const pPct = Math.round((p.playerHpPct ?? 0) * 100);
  const ePct = Math.round((p.enemyHpPct ?? 0) * 100);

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

  // Also sync modal live preview badge if open
  if (!el('gambitModal').classList.contains('hidden')) {
    const mp = el('gambitLivePreview');
    mp.textContent = `${outcomeEl.textContent} (${pPct}% vs ${ePct}%)`;
    mp.className = `mini-preview-badge${p.winner === 'enemy' ? ' lose' : ''}`;
  }
}

function renderRosterStrip(playerUnits) {
  const strip = el('rosterStrip');
  strip.innerHTML = '';
  const availableIds = app.mode === 'sandbox' ? HERO_IDS : app.campaign.unlockedHeroes;
  const deployedIds = new Set(playerUnits.map((u) => u.heroId));

  for (const heroId of availableIds) {
    const h = HEROES[heroId];
    if (!h) continue;
    const role = ROLE_LABELS[h.role];
    const isDep = deployedIds.has(heroId);
    const isSel = app.selectedHeroId === heroId;
    const cfg = getHeroConfig(heroId);
    const relicTag = cfg.relicId ? ' ✦' : '';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `hero-card${isDep ? ' deployed' : ''}${isSel ? ' selected' : ''}`;
    btn.dataset.heroId = heroId;
    btn.innerHTML = `
      ${isDep ? `<span class="hc-badge">${t('deployed')}</span>` : ''}
      <div class="hc-top">
        <span class="hc-name">${app.lang === 'zh' ? h.zh : h.en}${relicTag}</span>
        <span class="hc-dot" style="background:${role.color}"></span>
      </div>
      <div class="hc-role">${app.lang === 'zh' ? role.zh : role.en}</div>
      <div class="hc-meta">
        <span>HP ${h.stats.hp}</span>
        <span>SPD ${h.stats.init}</span>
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
  // Display Back row (row=1) on left column, Front row (row=0) on right column, matching 3D left-to-right!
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
        btn.textContent = app.lang === 'zh' ? h.zh : h.en.split(' ')[0];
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
      // Clicked same already-selected hero -> open Gambit editor!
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

  // Sandbox placement/swap
  const next = app.sandboxPlayer.map((u) => ({ ...u }));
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
  } else if (targetIdx >= 0) {
    next[targetIdx] = {
      heroId,
      row,
      col,
      relicId: cfg.relicId,
      gambits: cfg.gambits.map((g) => ({ ...g })),
    };
  } else if (next.length < maxSq) {
    next.push({
      heroId,
      row,
      col,
      relicId: cfg.relicId,
      gambits: cfg.gambits.map((g) => ({ ...g })),
    });
  }
  app.sandboxPlayer = next;
}

function removeSelectedFromSquad(heroId) {
  const units = getPlayerPlacements();
  const found = units.find((u) => u.heroId === heroId);
  if (!found || units.length <= 1) return;
  if (app.mode === 'campaign') {
    app.campaign = removeHeroFromSquad(app.campaign, found.row, found.col);
    saveCampaign(app.campaign);
  } else {
    app.sandboxPlayer = app.sandboxPlayer.filter((u) => u.heroId !== heroId);
  }
  app.selectedHeroId = null;
  closeGambitModal();
  refreshPrepSceneAndPreview();
}

// ── Gambit & Relic Modal ──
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
  const relic = cfg.relicId ? RELICS[cfg.relicId] : null;

  el('gambitModalTitle').textContent = `${app.lang === 'zh' ? h.zh : h.en} · ${app.lang === 'zh' ? '條件戰術與秘笈' : 'Gambits & Relic'}`;
  el('gambitHeroSub').textContent = `${app.lang === 'zh' ? h.titleZh : h.titleEn} · ${app.lang === 'zh' ? ROLE_LABELS[h.role].zh : ROLE_LABELS[h.role].en}`;

  // Effective stats summary
  const b = relic?.bonus || {};
  const stats = [
    ['HP', h.stats.hp + (b.hp || 0)],
    ['AP / PP', `${h.stats.ap + (b.ap || 0)} / ${h.stats.pp + (b.pp || 0)}`],
    [app.lang === 'zh' ? '外功' : 'ATK', h.stats.atk + (b.atk || 0)],
    [app.lang === 'zh' ? '內勁' : 'MAG', h.stats.mag + (b.mag || 0)],
    [app.lang === 'zh' ? '物防' : 'DEF', h.stats.def + (b.def || 0)],
    [app.lang === 'zh' ? '內防' : 'MDEF', h.stats.mdef + (b.mdef || 0)],
    [app.lang === 'zh' ? '先攻' : 'INIT', h.stats.init + (b.init || 0)],
    [app.lang === 'zh' ? '暴/閃' : 'CRT/EV', `${h.stats.crit + (b.crit || 0)}/${h.stats.eva + (b.eva || 0)}`],
  ];
  el('gambitStatsGrid').innerHTML = stats
    .map(([k, v]) => `<div class="stat-cell"><span>${k}</span><strong>${v}</strong></div>`)
    .join('');

  // Relic dropdown
  const relicSel = el('relicSelect');
  const ownedRelics = app.mode === 'sandbox' ? RELIC_IDS : app.campaign.relicInventory;
  relicSel.innerHTML = `<option value="">${t('relic_none')}</option>`;
  for (const rId of ownedRelics) {
    const r = RELICS[rId];
    if (!r) continue;
    const opt = document.createElement('option');
    opt.value = rId;
    opt.textContent = app.lang === 'zh' ? r.zh : r.en;
    opt.selected = cfg.relicId === rId;
    relicSel.append(opt);
  }
  el('relicDesc').textContent = relic ? (app.lang === 'zh' ? relic.descZh : relic.descEn) : '';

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

  // Remove button state
  const deployed = getPlayerPlacements();
  const isInSquad = deployed.some((u) => u.heroId === heroId);
  el('removeFromSquadBtn').classList.toggle('hidden', !isInSquad);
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
  sfx.place();
  const val = relicId || null;
  if (app.mode === 'campaign') {
    app.campaign = equipRelic(app.campaign, heroId, val);
    saveCampaign(app.campaign);
  } else {
    app.sandboxHeroConfigs[heroId] = { ...getHeroConfig(heroId), relicId: val };
    app.sandboxPlayer = app.sandboxPlayer.map((u) =>
      u.heroId === heroId ? { ...u, relicId: val } : u
    );
  }
  refreshPrepSceneAndPreview();
  renderGambitModal();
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

// ── Battle Execution ──
function startBattle() {
  const playerUnits = getPlayerPlacements();
  const enemyUnits = getEnemyPlacements();
  if (playerUnits.length === 0 || enemyUnits.length === 0) return;

  closeGambitModal();
  el('shopModal').classList.add('hidden');
  el('resultOverlay').classList.add('hidden');

  app.phase = 'battle';
  app.battlePaused = false;
  app.lastRewardSummary = null;
  app.selectedHeroId = null;
  stage.setSelectedSlot(null);
  stage.clearSlotHighlights();

  // Compute deterministic battle result (100% identical to preview!)
  const result = simulateBattle(playerUnits, enemyUnits, { seed: getActiveSeed() });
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

  sfx.battleStart();
  director.setSpeed(app.battleSpeed);
  director.setPaused(false);
  director.play(result);
}

function playEventSfx(ev) {
  if (!ev) return;
  switch (ev.type) {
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
      if (vfx.includes('dragon') || vfx.includes('solar') || vfx.includes('heavy')) {
        sfx.dragonPalm();
      } else if (vfx.includes('needle') || vfx.includes('crimson')) {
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
  if (ev.type === 'cover_intercept' || ev.type === 'counter_attack' || ev.type === 'pursuit' || ev.type === 'reflect') {
    cls += ' passive';
  } else if (ev.type === 'unit_defeated') {
    cls += ' ko';
  } else if (ev.type === 'heal' || ev.type === 'cleanse') {
    cls += ' heal';
  }
  item.className = cls;
  item.textContent = ev.round ? `[R${ev.round}] ${note}` : note;
  list.append(item);
  list.scrollTop = list.scrollHeight;
}

function handleBattleComplete(result) {
  if (app.phase === 'result') return;
  app.phase = 'result';
  el('skillBanner').classList.add('hidden');
  el('battleControls').classList.add('hidden');
  el('combatLogDrawer').classList.add('hidden');

  const won = result.winner === 'player';
  const draw = result.winner === 'draw';
  if (won) sfx.victory();
  else sfx.defeat();

  // Apply campaign rewards if won in Campaign mode
  let rewardLines = [];
  let hasNextStage = false;
  if (app.mode === 'campaign' && won) {
    const idx = app.campaign.currentStageIndex;
    const st = getStage(idx);
    const firstClear = !app.campaign.completedStages.includes(st.id);
    const goldGain = firstClear ? st.rewardGold : Math.round(st.rewardGold * 0.4);
    const beforeUnlocked = new Set(app.campaign.unlockedHeroes);
    const beforeRelics = new Set(app.campaign.relicInventory);

    app.campaign = applyStageVictory(app.campaign, idx);
    // Keep viewing the stage just cleared until user clicks Next Stage
    app.campaign.currentStageIndex = idx;
    saveCampaign(app.campaign);

    rewardLines.push(app.lang === 'zh' ? `💰 獲得銀兩 +${goldGain}` : `💰 Gold +${goldGain}`);
    if (firstClear && st.unlockRecruit && !beforeUnlocked.has(st.unlockRecruit)) {
      const nh = HEROES[st.unlockRecruit];
      rewardLines.push(
        app.lang === 'zh'
          ? `⚔ 新俠客入隊：${nh.zh}（${nh.titleZh}）！`
          : `⚔ New Hero Joined: ${nh.en} (${nh.titleEn})!`
      );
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
    hasNextStage = idx < CAMPAIGN_STAGES.length - 1;
  }

  // Render Result Overlay
  const seal = el('resultSeal');
  seal.textContent = won ? (app.lang === 'zh' ? '勝' : 'W') : draw ? (app.lang === 'zh' ? '平' : 'D') : (app.lang === 'zh' ? '敗' : 'L');
  seal.className = `result-seal${won ? '' : ' defeat'}`;
  el('resultHeading').textContent = won ? t('win_heading') : draw ? t('draw_heading') : t('lose_heading');

  const pPct = Math.round((result.playerHpPct ?? 0) * 100);
  const ePct = Math.round((result.enemyHpPct ?? 0) * 100);
  el('resultSub').textContent = app.lang === 'zh'
    ? `我方剩餘血量 ${pPct}% · 敵方剩餘血量 ${ePct}% · 共戰 ${result.stats?.rounds ?? 1} 回合`
    : `Your HP ${pPct}% · Enemy HP ${ePct}% · ${result.stats?.rounds ?? 1} Rounds`;

  const stList = [
    [app.lang === 'zh' ? '總傷害' : 'Damage', Math.round(result.stats?.totalDamage ?? 0)],
    [app.lang === 'zh' ? '總治療' : 'Healing', Math.round(result.stats?.totalHeals ?? 0)],
    [app.lang === 'zh' ? '內勁連鎖' : 'PP Chains', result.stats?.passivesTriggered ?? 0],
    [app.lang === 'zh' ? '暴擊次數' : 'Crits', result.stats?.crits ?? 0],
  ];
  el('resultStatsGrid').innerHTML = stList
    .map(([k, v]) => `<div class="stat-cell"><span>${k}</span><strong>${v}</strong></div>`)
    .join('');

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
    tipBox.textContent = app.lang === 'zh'
      ? '💡 戰術建議：點選俠客進入「編輯戰術 / 秘笈」，調整前後排站位、針對鬼魅／重坦設定條件，或在秘笈閣添購 +1 AP / +1 PP 秘笈！'
      : '💡 Tip: Click any hero to tune Gambit priority, equip +AP/+PP relics, or reposition front/back rows while watching Live Preview!';
  } else {
    tipBox.classList.add('hidden');
  }

  el('nextStageBtn').classList.toggle('hidden', !hasNextStage);
  el('resultOverlay').classList.remove('hidden');
  renderTopBar();
}

// ── Mode & Screen Transitions ──
function enterPrep() {
  director?.stop();
  app.phase = 'prep';
  el('titleOverlay').classList.add('hidden');
  el('resultOverlay').classList.add('hidden');
  el('battleControls').classList.add('hidden');
  el('combatLogDrawer').classList.add('hidden');
  el('skillBanner').classList.add('hidden');
  el('topBar').classList.remove('hidden');
  el('prepDock').classList.remove('hidden');
  stage.resetCamera();
  applyI18n();
  refreshPrepSceneAndPreview();
}

function enterCampaign() {
  app.mode = 'campaign';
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
  el('resultOverlay').classList.add('hidden');
  el('topBar').classList.add('hidden');
  el('prepDock').classList.add('hidden');
  el('briefStrip').classList.add('hidden');
  el('battleControls').classList.add('hidden');
  el('combatLogDrawer').classList.add('hidden');
  el('skillBanner').classList.add('hidden');
  el('titleOverlay').classList.remove('hidden');
  clearUnitPlates();

  // Scenic live 3D showcase on title screen
  const demo = createSandboxPreset('legends_5v5');
  stage.setArena('huashan');
  stage.syncSquads(demo.playerPlacements, demo.enemyPlacements);
  stage.resetCamera();
  applyI18n();
}

// ── Wire DOM Events & Boot ──
function wireEvents() {
  el('startBtn').addEventListener('click', () => {
    sfx.click();
    enterCampaign();
  });
  el('sandboxBtn').addEventListener('click', () => {
    sfx.click();
    enterSandbox('legends_5v5');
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

  const toggleMute = () => {
    const next = !sfx.isMuted();
    sfx.setMuted(next);
    const icon = next ? '🔇' : '🔊';
    el('titleMuteBtn').textContent = icon;
    el('muteBtn').textContent = icon;
  };
  el('titleMuteBtn').addEventListener('click', toggleMute);
  el('muteBtn').addEventListener('click', toggleMute);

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

  el('modeSwitchBtn').addEventListener('click', () => {
    sfx.click();
    if (app.mode === 'campaign') enterSandbox('legends_5v5');
    else enterCampaign();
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

  // Result buttons
  el('nextStageBtn').addEventListener('click', () => {
    sfx.click();
    if (app.campaign.currentStageIndex < CAMPAIGN_STAGES.length - 1) {
      app.campaign.currentStageIndex += 1;
      saveCampaign(app.campaign);
    }
    enterPrep();
  });
  el('backPrepBtn').addEventListener('click', () => {
    sfx.click();
    enterPrep();
  });
  el('replayBtn').addEventListener('click', () => {
    sfx.click();
    startBattle();
  });

  // Keyboard shortcuts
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
      syncPlatePositions();
    },
  });

  director = createBattleDirector(stage, {
    onBanner(info) {
      showSkillBanner(info);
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

  // Expose clean debug/testing contract
  window.__game = {
    get mode() { return app.mode; },
    get phase() { return app.phase; },
    get stageIndex() { return app.campaign.currentStageIndex; },
    get arenaId() { return getCurrentArenaId(); },
    get preview() { return app.lastPreview; },
    get battleResult() { return app.lastBattleResult; },
    get campaign() { return app.campaign; },
    startCampaign: enterCampaign,
    openSandbox: enterSandbox,
    startBattle,
    skipBattle: () => director?.skipToEnd(),
    setSpeed: (s) => { app.battleSpeed = s; director?.setSpeed(s); },
    openGambit: (heroId) => openGambitModal(heroId),
  };
  window.__ready = true;
}

boot();
