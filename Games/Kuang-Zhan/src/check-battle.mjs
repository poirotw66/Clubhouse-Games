import assert from 'node:assert/strict';
import {
  HEROES,
  SKILLS,
  BONDS,
  CAMPAIGN_STAGES,
  RELICS,
  TACTICAL_PUZZLES,
  TOWER_MUTATORS,
  cloneDefaultGambits,
} from './data/roster.js';
import {
  createRng,
  computeActiveBonds,
  buildUnitSnapshot,
  instantiateSquad,
  simulateBattle,
  previewBattle,
} from './engine/battle.js';
import {
  STORAGE_KEY,
  createInitialCampaign,
  loadCampaign,
  saveCampaign,
  resetCampaign,
  getStage,
  getStageEnemyPlacements,
  getPuzzle,
  markPuzzleSolved,
  placeHeroInSquad,
  removeHeroFromSquad,
  equipRelic,
  buyRelic,
  updateHeroGambits,
  resetHeroGambits,
  applyStageVictory,
  setFormation,
  setStratagem,
  promoteHero,
  recordTowerBest,
  createTowerRun,
  generateTowerFloor,
  generateTowerChoices,
  applyTowerChoice,
  saveLoadoutSlot,
  applyLoadoutSlot,
  recommendBestSquadSetup,
  createSandboxPreset,
} from './engine/campaign.js';
import { analyzeTacticalMatchups } from './engine/matchup.js';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  PASS  ${name}`);
}

console.log('Kuang-Zhan (狂戰) combat & campaign checks\n');

// ── 1. Determinism ──
test('1. Determinism: createRng, simulateBattle, and previewBattle match identically for same seed', () => {
  const rngA = createRng(4242);
  const rngB = createRng(4242);
  for (let i = 0; i < 10; i += 1) {
    assert.equal(rngA(), rngB());
  }

  const preset = createSandboxPreset('legends_5v5');
  const sim1 = simulateBattle(preset.playerPlacements, preset.enemyPlacements, { seed: 7777 });
  const sim2 = simulateBattle(preset.playerPlacements, preset.enemyPlacements, { seed: 7777 });
  const prev = previewBattle(preset.playerPlacements, preset.enemyPlacements, { seed: 7777 });

  assert.deepEqual(sim1.events, sim2.events);
  assert.equal(sim1.winner, sim2.winner);
  assert.equal(prev.winner, sim1.winner);
  assert.equal(prev.playerHpPct, sim1.playerHpPct);
  assert.equal(prev.enemyHpPct, sim1.enemyHpPct);
  assert.equal(prev.playerAlive, sim1.playerAlive);
  assert.equal(prev.enemyAlive, sim1.enemyAlive);
  assert.deepEqual(prev.stats, sim1.stats);
  assert.equal(sim1.events[0].type, 'battle_start');
  assert.equal(sim1.events[sim1.events.length - 1].type, 'battle_end');
});

// ── 2. Melee front-row blocking vs Ranged/Aerial back-row reach & Yang Guo column pierce ──
test('2. Reach & pattern: melee blocked by front row, ranged/aerial reach back row, column pierces front+back', () => {
  // Melee hero with target_back_row falls through to front row
  const meleeVsTwoRows = simulateBattle(
    [
      {
        heroId: 'guojing',
        row: 0,
        col: 1,
        gambits: [
          { skillId: 'kanglong', cond1: 'target_back_row', cond2: 'any', enabled: true },
          { skillId: 'kanglong', cond1: 'any', cond2: 'any', enabled: true },
        ],
      },
    ],
    [
      { heroId: 'guojing', row: 0, col: 1, scale: 1, gambits: [] },
      { heroId: 'chenglingsu', row: 1, col: 1, scale: 1, gambits: [] },
    ],
    { seed: 101, maxRounds: 1 }
  );
  const gjHit = meleeVsTwoRows.events.find((e) => e.type === 'attack_hit' && e.actorUid.startsWith('player_'));
  assert.ok(gjHit, 'Guo Jing should land a melee hit');
  assert.equal(gjHit.targetUid, 'enemy_0_1_guojing', 'Melee must be blocked by front row');

  // Ranged hero reaches back row directly even with front row alive
  const rangedVsTwoRows = simulateBattle(
    [
      {
        heroId: 'dongfang',
        row: 1,
        col: 1,
        gambits: [{ skillId: 'guimei_steal', cond1: 'target_back_row', cond2: 'any', enabled: true }],
      },
    ],
    [
      { heroId: 'guojing', row: 0, col: 1, scale: 1, gambits: [] },
      { heroId: 'chenglingsu', row: 1, col: 1, scale: 1, gambits: [] },
    ],
    { seed: 102, maxRounds: 1 }
  );
  const dfHit = rangedVsTwoRows.events.find((e) => e.type === 'attack_hit' && e.actorUid.startsWith('player_'));
  assert.ok(dfHit, 'Dongfang should land a ranged hit');
  assert.equal(dfHit.targetUid, 'enemy_1_1_chenglingsu', 'Ranged should reach back row');

  // Aerial hero reaches back row directly
  const aerialVsTwoRows = simulateBattle(
    [
      {
        heroId: 'xiaolongnv',
        row: 1,
        col: 0,
        gambits: [{ skillId: 'bailian', cond1: 'target_back_row', cond2: 'any', enabled: true }],
      },
    ],
    [
      { heroId: 'guojing', row: 0, col: 1, scale: 1, gambits: [] },
      { heroId: 'chenglingsu', row: 1, col: 1, scale: 1, gambits: [] },
    ],
    { seed: 103, maxRounds: 1 }
  );
  const xlnHit = aerialVsTwoRows.events.find((e) => e.type === 'attack_hit' && e.actorUid.startsWith('player_'));
  assert.ok(xlnHit, 'Xiaolongnv should land an aerial hit');
  assert.equal(xlnHit.targetUid, 'enemy_1_1_chenglingsu', 'Aerial should reach back row');

  // Yang Guo column pierce hits both front and back in same column
  const colRes = simulateBattle(
    [
      {
        heroId: 'yangguo',
        row: 0,
        col: 1,
        relicId: 'jinshe_dart',
        gambits: [{ skillId: 'xuantie_pierce', cond1: 'target_front_row', cond2: 'any', enabled: true }],
      },
    ],
    [
      { heroId: 'guojing', row: 0, col: 1, scale: 1.5, gambits: [] },
      { heroId: 'chenglingsu', row: 1, col: 1, scale: 1.5, gambits: [] },
    ],
    { seed: 104, maxRounds: 1 }
  );
  const ygHits = colRes.events.filter((e) => e.type === 'attack_hit' && e.skillId === 'xuantie_pierce');
  const hitUids = ygHits.map((e) => e.targetUid);
  assert.ok(hitUids.includes('enemy_0_1_guojing'), 'Column pierce should hit front row');
  assert.ok(hitUids.includes('enemy_1_1_chenglingsu'), 'Column pierce should hit back row same col');
});

// ── 3. Guo Jing xiada Cover intercepting physical attack aimed at back-row ally ──
test('3. Guo Jing xiada Cover intercepts physical attack aimed at back-row ally', () => {
  const res = simulateBattle(
    [
      { heroId: 'guojing', row: 0, col: 1, gambits: [{ skillId: 'xiada', cond1: 'ally_back_row', cond2: 'any', enabled: true }] },
      { heroId: 'chenglingsu', row: 1, col: 1, gambits: [] },
    ],
    [
      {
        heroId: 'huangrong',
        row: 1,
        col: 1,
        gambits: [{ skillId: 'luoying', cond1: 'target_back_row', cond2: 'any', enabled: true }],
      },
    ],
    { seed: 201, maxRounds: 1 }
  );

  const coverEvt = res.events.find((e) => e.type === 'cover_intercept');
  assert.ok(coverEvt, 'Expected Guo Jing to intercept via xiada');
  assert.equal(coverEvt.coverUid, 'player_0_1_guojing');
  assert.equal(coverEvt.targetUid, 'player_1_1_chenglingsu');
  assert.equal(coverEvt.skillId, 'xiada');

  const hitEvt = res.events.find((e) => e.type === 'attack_hit' && e.actorUid.startsWith('enemy_'));
  assert.ok(hitEvt);
  assert.equal(hitEvt.targetUid, 'player_0_1_guojing', 'Guo Jing should absorb the redirected hit');

  const gj = res.finalUnits.find((u) => u.heroId === 'guojing');
  const cls = res.finalUnits.find((u) => u.heroId === 'chenglingsu');
  assert.equal(gj.pp, 1, 'xiada should spend 1 PP');
  assert.equal(cls.hp, cls.maxHp, 'Protected back-row ally should take 0 damage');
});

// ── 4. Linghu Chong dugu_pojian Truestrike piercing meiying & liaodi Parry Counter ──
test('4. Linghu Chong dugu_pojian pierces Dongfang meiying & liaodi parries melee + counters', () => {
  const pierceRes = simulateBattle(
    [
      {
        heroId: 'linghuchong',
        row: 0,
        col: 1,
        gambits: [{ skillId: 'dugu_pojian', cond1: 'target_phantom', cond2: 'any', enabled: true }],
      },
    ],
    [
      {
        heroId: 'dongfang',
        row: 1,
        col: 1,
        gambits: [{ skillId: 'meiying', cond1: 'any', cond2: 'any', enabled: true }],
      },
    ],
    { seed: 301, maxRounds: 1 }
  );
  const meiyingEvade = pierceRes.events.find((e) => e.type === 'evade' && e.passive === 'meiying');
  assert.equal(meiyingEvade, undefined, 'Truestrike must bypass meiying');
  const duguHit = pierceRes.events.find((e) => e.type === 'attack_hit' && e.skillId === 'dugu_pojian');
  assert.ok(duguHit, 'dugu_pojian must hit Dongfang');
  assert.equal(pierceRes.finalUnits.find((u) => u.heroId === 'dongfang').pp, 2, 'meiying should not waste PP vs truestrike');

  // Verify non-truestrike DOES trigger meiying
  const evadeRes = simulateBattle(
    [
      {
        heroId: 'guojing',
        row: 0,
        col: 1,
        gambits: [{ skillId: 'kanglong', cond1: 'any', cond2: 'any', enabled: true }],
      },
    ],
    [
      {
        heroId: 'dongfang',
        row: 1,
        col: 1,
        gambits: [{ skillId: 'meiying', cond1: 'any', cond2: 'any', enabled: true }],
      },
    ],
    { seed: 302, maxRounds: 1 }
  );
  assert.ok(
    evadeRes.events.some((e) => e.type === 'evade' && e.passive === 'meiying'),
    'Non-truestrike attack should trigger meiying evade'
  );

  // Verify Linghu liaodi parries melee and counters with truestrike
  const parryRes = simulateBattle(
    [
      {
        heroId: 'linghuchong',
        row: 0,
        col: 1,
        gambits: [{ skillId: 'liaodi', cond1: 'any', cond2: 'any', enabled: true }],
      },
    ],
    [
      {
        heroId: 'guojing',
        row: 0,
        col: 1,
        gambits: [{ skillId: 'kanglong', cond1: 'any', cond2: 'any', enabled: true }],
      },
    ],
    { seed: 303, maxRounds: 1 }
  );
  const counterEvt = parryRes.events.find((e) => e.type === 'counter_attack' && e.skillId === 'liaodi');
  assert.ok(counterEvt, 'liaodi should fire a melee counterattack');
  assert.equal(counterEvt.actorUid, 'player_0_1_linghuchong');
  assert.equal(counterEvt.targetUid, 'enemy_0_1_guojing');
});

// ── 5. Dongfang guimei_steal stealing PP & xuezhen pursuit firing ──
test('5. Dongfang guimei_steal steals PP and xuezhen fires ally-hit pursuit', () => {
  const stealRes = simulateBattle(
    [
      {
        heroId: 'dongfang',
        row: 1,
        col: 1,
        gambits: [{ skillId: 'guimei_steal', cond1: 'target_has_pp', cond2: 'any', enabled: true }],
      },
    ],
    [
      { heroId: 'guojing', row: 0, col: 1, scale: 1.5, gambits: [] },
    ],
    { seed: 401, maxRounds: 1 }
  );
  const stealEvt = stealRes.events.find((e) => e.type === 'steal_pp');
  assert.ok(stealEvt, 'guimei_steal should emit steal_pp event');
  assert.equal(stealEvt.amount, 1);
  assert.equal(stealRes.finalUnits.find((u) => u.heroId === 'guojing').pp, 1);
  assert.equal(stealRes.finalUnits.find((u) => u.heroId === 'dongfang').pp, 3, 'Stolen PP should increase attacker PP beyond initial 2');

  // xuezhen pursuit fires when ally hits living enemy
  const pursuitRes = simulateBattle(
    [
      { heroId: 'guojing', row: 0, col: 1, relicId: 'jinshe_dart', gambits: [{ skillId: 'kanglong', cond1: 'any', cond2: 'any', enabled: true }] },
      { heroId: 'dongfang', row: 1, col: 1, gambits: [{ skillId: 'xuezhen', cond1: 'any', cond2: 'any', enabled: true }] },
    ],
    [
      { heroId: 'guojing', row: 0, col: 1, scale: 1.8, gambits: [] },
    ],
    { seed: 402, maxRounds: 1 }
  );
  const pursuitEvt = pursuitRes.events.find((e) => e.type === 'pursuit' && e.skillId === 'xuezhen');
  assert.ok(pursuitEvt, 'Dongfang xuezhen should pursue after Guo Jing hits');
  assert.equal(pursuitRes.finalUnits.find((u) => u.side === 'player' && u.heroId === 'dongfang').pp, 1);
});

// ── 6. Zhang Wuji qiankun reflecting damage & jiuyang_heal healing ──
test('6. Zhang Wuji qiankun reflects damage & jiuyang_heal heals at end of round', () => {
  const res = simulateBattle(
    [
      {
        heroId: 'zhangwuji',
        row: 0,
        col: 1,
        gambits: [
          { skillId: 'qiankun', cond1: 'any', cond2: 'any', enabled: true },
          { skillId: 'jiuyang_heal', cond1: 'any', cond2: 'any', enabled: true },
        ],
      },
    ],
    [
      {
        heroId: 'yangguo',
        row: 0,
        col: 1,
        scale: 1.6,
        gambits: [{ skillId: 'xuantie_pierce', cond1: 'any', cond2: 'any', enabled: true }],
      },
    ],
    { seed: 501, maxRounds: 2 }
  );
  const reflectEvt = res.events.find((e) => e.type === 'reflect' && e.skillId === 'qiankun');
  assert.ok(reflectEvt, 'qiankun should emit reflect event');
  assert.ok(reflectEvt.amount > 0);
  const healEvt = res.events.find((e) => e.type === 'heal' && e.skillId === 'jiuyang_heal');
  assert.ok(healEvt, 'jiuyang_heal should heal damaged Zhang Wuji at round end');
  assert.ok(healEvt.amount > 0);
});

// ── 7. Cheng Lingsu miaoshou quick heal & bingxin cleanse ──
test('7. Cheng Lingsu miaoshou quick heals damaged ally and bingxin cleanses debuff', () => {
  const res = simulateBattle(
    [
      { heroId: 'guojing', row: 0, col: 1, scale: 0.7, gambits: [] },
      {
        heroId: 'chenglingsu',
        row: 1,
        col: 1,
        gambits: [
          { skillId: 'bingxin', cond1: 'any', cond2: 'any', enabled: true },
          { skillId: 'miaoshou', cond1: 'any', cond2: 'any', enabled: true },
        ],
      },
    ],
    [
      {
        heroId: 'guojing',
        row: 0,
        col: 1,
        scale: 1.2,
        gambits: [{ skillId: 'kanglong', cond1: 'any', cond2: 'any', enabled: true }],
      },
    ],
    { seed: 601, maxRounds: 1 }
  );
  const cleanseEvt = res.events.find((e) => e.type === 'cleanse' && e.skillId === 'bingxin');
  const healEvt = res.events.find((e) => e.type === 'heal' && e.skillId === 'miaoshou');
  assert.ok(cleanseEvt, 'bingxin should cleanse atkDown from kanglong');
  assert.ok(healEvt, 'miaoshou should quick-heal damaged ally');
  assert.deepEqual(
    res.finalUnits.find((u) => u.side === 'player' && u.heroId === 'guojing').debuffs,
    [],
    'Debuff should be cleared by bingxin'
  );
});

// ── 8. Yang Guo anran_palm AP refund on kill ──
test('8. Yang Guo anran_palm refunds +1 AP when scoring a kill', () => {
  const res = simulateBattle(
    [
      {
        heroId: 'yangguo',
        row: 0,
        col: 1,
        scale: 1.5,
        gambits: [{ skillId: 'anran_palm', cond1: 'any', cond2: 'any', enabled: true }],
      },
    ],
    [
      { heroId: 'chenglingsu', row: 0, col: 1, scale: 0.45, gambits: [] },
      { heroId: 'chenglingsu', row: 1, col: 2, scale: 0.45, gambits: [] },
    ],
    { seed: 701, maxRounds: 2 }
  );
  const refundEvt = res.events.find((e) => e.type === 'refund_ap' && e.skillId === 'anran_palm');
  assert.ok(refundEvt, 'anran_palm should refund +1 AP on kill');
  assert.equal(refundEvt.amount, 1);
  assert.equal(res.winner, 'player');
});

// ── 9. Active Bonds boosting stats ──
test('9. Active Bonds (xialv, shendiao, xiaoao, mingjiao) activate and boost stats', () => {
  const bondPairs = [
    ['xialv', 'guojing', 'huangrong', (solo, paired) => {
      assert.ok(paired.maxHp > solo.maxHp && paired.atk > solo.atk && paired.mag > solo.mag);
    }],
    ['shendiao', 'yangguo', 'xiaolongnv', (solo, paired) => {
      assert.ok(paired.crit > solo.crit && paired.init > solo.init);
    }],
    ['xiaoao', 'linghuchong', 'dongfang', (solo, paired) => {
      assert.ok(paired.atk > solo.atk && paired.init > solo.init);
    }],
    ['mingjiao', 'zhangwuji', 'chenglingsu', (solo, paired) => {
      assert.ok(paired.mag > solo.mag && paired.mdef > solo.mdef);
    }],
  ];

  for (const [bondId, heroA, heroB, assertBoost] of bondPairs) {
    const soloUnit = buildUnitSnapshot(instantiateSquad([{ heroId: heroA, row: 0, col: 1 }], 'player')[0]);
    const placements = [
      { heroId: heroA, row: 0, col: 1 },
      { heroId: heroB, row: 1, col: 1 },
    ];
    const active = computeActiveBonds(placements);
    assert.ok(active.some((b) => b.id === bondId), `Bond ${bondId} should be active`);
    const pairedUnit = buildUnitSnapshot(instantiateSquad(placements, 'player')[0]);
    assertBoost(soloUnit, pairedUnit);
  }
});

// ── 10. Gambit condition ordering changing target choice ──
test('10. Gambit condition ordering changes target choice (lowest vs highest HP, crowded row)', () => {
  const enemies = [
    { heroId: 'chenglingsu', row: 0, col: 0, scale: 0.7, gambits: [] }, // lower HP
    { heroId: 'guojing', row: 0, col: 2, scale: 1.2, gambits: [] }, // higher HP
  ];

  const lowestRes = simulateBattle(
    [
      {
        heroId: 'linghuchong',
        row: 0,
        col: 1,
        gambits: [
          { skillId: 'dugu_pojian', cond1: 'target_lowest_hp', cond2: 'any', enabled: true },
        ],
      },
    ],
    enemies,
    { seed: 801, maxRounds: 1 }
  );
  const highestRes = simulateBattle(
    [
      {
        heroId: 'linghuchong',
        row: 0,
        col: 1,
        gambits: [
          { skillId: 'dugu_pojian', cond1: 'target_highest_hp', cond2: 'any', enabled: true },
        ],
      },
    ],
    enemies,
    { seed: 801, maxRounds: 1 }
  );

  const lowHit = lowestRes.events.find((e) => e.type === 'attack_hit' && e.actorUid.startsWith('player_'));
  const highHit = highestRes.events.find((e) => e.type === 'attack_hit' && e.actorUid.startsWith('player_'));
  assert.equal(lowHit.targetUid, 'enemy_0_0_chenglingsu');
  assert.equal(highHit.targetUid, 'enemy_0_2_guojing');

  // target_full_row picks back row when back row has 2 enemies vs front row 1 enemy
  const rowRes = simulateBattle(
    [
      {
        heroId: 'xiaolongnv',
        row: 1,
        col: 1,
        gambits: [{ skillId: 'yunu_suxin', cond1: 'target_full_row', cond2: 'any', enabled: true }],
      },
    ],
    [
      { heroId: 'guojing', row: 0, col: 1, scale: 1, gambits: [] },
      { heroId: 'chenglingsu', row: 1, col: 0, scale: 1, gambits: [] },
      { heroId: 'huangrong', row: 1, col: 2, scale: 1, gambits: [] },
    ],
    { seed: 802, maxRounds: 1 }
  );
  const rowHits = rowRes.events.filter((e) => e.type === 'attack_hit' && e.skillId === 'yunu_suxin');
  assert.equal(rowHits.length, 2, 'target_full_row should choose the row with 2 enemies');
  assert.ok(rowHits.every((e) => e.targetUid.startsWith('enemy_1_')));
});

// ── 11. Extra mechanics: battle_start passives, ruanwei thorns, jiuhua regen, yufeng, taohua_pursuit ──
test('11. Additional passives & relics: battle_start buffs, ruanwei thorns, jiuhua regen, yufeng, taohua_pursuit', () => {
  const res = simulateBattle(
    [
      { heroId: 'linghuchong', row: 0, col: 0, relicId: 'ruanwei_armor' },
      { heroId: 'huangrong', row: 1, col: 0 },
      { heroId: 'yangguo', row: 0, col: 1, relicId: 'jiuhua_pill' },
    ],
    [
      { heroId: 'guojing', row: 0, col: 1, scale: 1.4, gambits: [{ skillId: 'kanglong', cond1: 'any', cond2: 'any', enabled: true }] },
      { heroId: 'xiaolongnv', row: 1, col: 1, scale: 1.2 },
    ],
    { seed: 901, maxRounds: 3 }
  );
  assert.ok(res.events.some((e) => e.type === 'buff_apply' && e.skillId === 'qingfeng'), 'qingfeng battle_start should run');
  assert.ok(res.events.some((e) => e.type === 'buff_apply' && e.skillId === 'jianya'), 'jianya battle_start should run');
  assert.ok(res.events.some((e) => e.type === 'buff_apply' && e.skillId === 'zhenyan'), 'zhenyan battle_start should run');
  assert.ok(res.events.some((e) => e.type === 'pursuit' && e.skillId === 'taohua_pursuit'), 'taohua_pursuit should fire');
  assert.ok(
    res.events.some((e) => e.type === 'reflect' && e.skillId === 'ruanwei_armor') ||
      res.events.some((e) => e.type === 'counter_attack' && e.skillId === 'liaodi'),
    'Melee defense reaction or ruanwei thorns should activate'
  );
  assert.ok(res.events.some((e) => e.type === 'heal' && e.skillId === 'jiuhua_pill'), 'jiuhua_pill regen should heal');

  // Verify Xiaolongnv yufeng ranged mitigation + counterattack
  const yufengRes = simulateBattle(
    [
      { heroId: 'xiaolongnv', row: 1, col: 1, gambits: [{ skillId: 'yufeng', cond1: 'any', cond2: 'any', enabled: true }] },
    ],
    [
      { heroId: 'huangrong', row: 1, col: 1, relicId: 'jinshe_dart', gambits: [{ skillId: 'luoying', cond1: 'any', cond2: 'any', enabled: true }] },
    ],
    { seed: 902, maxRounds: 1 }
  );
  assert.ok(
    yufengRes.events.some((e) => (e.type === 'counter_attack' || e.type === 'evade') && e.skillId === 'yufeng'),
    'yufeng should trigger against ranged attack'
  );
});

// ── 12. Campaign progression, shop/equip, squad management, save/load, all 8 stages, sandbox presets ──
test('12. Campaign state helpers, all 8 stages runnable, and sandbox presets valid', () => {
  let state = createInitialCampaign();
  assert.equal(STORAGE_KEY, 'kuang_zhan_save_v1');
  assert.equal(state.squad.length, 3);
  assert.equal(state.gold, 120);
  assert.deepEqual(state.relicInventory, ['jinshe_dart']);

  // save/load/reset without crashing in Node (no localStorage)
  assert.equal(saveCampaign(state), state);
  assert.ok(loadCampaign().squad.length === 3);
  assert.ok(resetCampaign().gold === 120);

  // Buy relic & equip with automatic unequip when count = 1
  const goldBefore = state.gold;
  state = buyRelic(state, 'lingbo_scroll');
  assert.equal(state.gold, goldBefore - RELICS.lingbo_scroll.cost);
  assert.ok(state.relicInventory.includes('lingbo_scroll'));
  // Insufficient gold leaves state unchanged
  assert.equal(buyRelic(state, 'jiuyin_page').relicInventory.includes('jiuyin_page'), false);

  state = equipRelic(state, 'guojing', 'lingbo_scroll');
  assert.equal(state.squad.find((u) => u.heroId === 'guojing').relicId, 'lingbo_scroll');
  state = equipRelic(state, 'linghuchong', 'lingbo_scroll');
  assert.equal(state.squad.find((u) => u.heroId === 'guojing').relicId, null, 'Should unequip from previous holder');
  assert.equal(state.squad.find((u) => u.heroId === 'linghuchong').relicId, 'lingbo_scroll');

  // Update & reset hero gambits
  state = updateHeroGambits(state, 'linghuchong', [
    { skillId: 'dugu_pojian', cond1: 'target_highest_hp', cond2: 'any', enabled: true },
  ]);
  assert.equal(state.squad.find((u) => u.heroId === 'linghuchong').gambits[0].cond1, 'target_highest_hp');
  state = resetHeroGambits(state, 'linghuchong');
  assert.deepEqual(
    state.squad.find((u) => u.heroId === 'linghuchong').gambits,
    cloneDefaultGambits('linghuchong')
  );

  // First clear victory awards full gold, recruit, relic, and unlocks next stage
  const stage0 = getStage(0);
  const g0 = state.gold;
  state = applyStageVictory(state, 0);
  assert.equal(state.gold, g0 + stage0.rewardGold);
  assert.ok(state.unlockedHeroes.includes(stage0.unlockRecruit));
  assert.equal(state.highestUnlockedStage, 1);

  // Repeat clear awards 40% gold bonus
  const g1 = state.gold;
  state = applyStageVictory(state, 0);
  assert.equal(state.gold, g1 + Math.round(stage0.rewardGold * 0.4));

  // Place hero respects maxSquad, swaps, removes while preserving heroConfig
  const afterBlocked = placeHeroInSquad(state, 'huangrong', 1, 2, 3);
  assert.equal(afterBlocked.squad.length, 3, 'Cannot exceed maxSquad');
  state = placeHeroInSquad(state, 'huangrong', 1, 2, 4);
  assert.equal(state.squad.length, 4);
  state = equipRelic(state, 'huangrong', 'jinshe_dart');
  state = removeHeroFromSquad(state, 1, 2);
  assert.equal(state.squad.length, 3);
  state = placeHeroInSquad(state, 'huangrong', 1, 0, 4);
  assert.equal(state.squad.find((u) => u.heroId === 'huangrong').relicId, 'jinshe_dart', 'Relic persists after remove/re-add');

  // Cannot remove last hero
  let solo = removeHeroFromSquad(removeHeroFromSquad(removeHeroFromSquad(state, 1, 0), 1, 1), 0, 0);
  assert.equal(solo.squad.length, 1);
  solo = removeHeroFromSquad(solo, solo.squad[0].row, solo.squad[0].col);
  assert.equal(solo.squad.length, 1, 'Last remaining hero cannot be removed');

  // All 10 campaign stages simulate cleanly
  assert.equal(CAMPAIGN_STAGES.length, 10);
  for (let i = 0; i < CAMPAIGN_STAGES.length; i += 1) {
    const stage = getStage(i);
    const enemies = getStageEnemyPlacements(stage);
    assert.ok(enemies.length > 0);
    const playerSquad = Object.keys(HEROES)
      .slice(0, stage.maxSquad)
      .map((heroId, idx) => ({
        heroId,
        row: idx < 3 ? 0 : 1,
        col: idx % 3,
      }));
    const result = simulateBattle(playerSquad, enemies, { seed: stage.seed });
    assert.ok(['player', 'enemy', 'draw'].includes(result.winner));
    assert.ok(result.events.length >= 2);
    assert.ok(Number.isFinite(result.playerHpPct));
    assert.ok(Number.isFinite(result.enemyHpPct));
  }

  // All 5 sandbox presets valid & runnable
  for (const presetId of ['classic_3v3', 'legends_5v5', 'huashan_6v6', 'tianlong_wudang', 'legends_15_clash']) {
    const preset = createSandboxPreset(presetId);
    assert.equal(preset.presetId, presetId);
    const res = simulateBattle(preset.playerPlacements, preset.enemyPlacements, { seed: preset.seed });
    assert.ok(['player', 'enemy', 'draw'].includes(res.winner));
    assert.ok(res.stats.totalActions > 0);
  }
});

// ── 13. All 4 new heroes' signature skills & mechanics ──
test('13. Kuang-Zhan 2.0 heroes: Qiao Feng, Duan Yu, Zhang Sanfeng, Wei Xiaobao skills & mechanics', () => {
  // Qiao Feng: qiaofeng_rally (teamBuff across both rows) & qiaofeng_roar (all_enemies) & qiaofeng_counter
  const qfRes = simulateBattle(
    [
      {
        heroId: 'qiaofeng',
        row: 0,
        col: 1,
        gambits: [
          { skillId: 'qiaofeng_rally', cond1: 'round_1', cond2: 'any', enabled: true },
          { skillId: 'qiaofeng_counter', cond1: 'any', cond2: 'any', enabled: true },
          { skillId: 'qiaofeng_roar', cond1: 'round_1', cond2: 'any', enabled: true },
        ],
      },
      { heroId: 'chenglingsu', row: 1, col: 1, gambits: [] },
    ],
    [
      { heroId: 'guojing', row: 0, col: 0, scale: 1.4, gambits: [{ skillId: 'kanglong', cond1: 'any', cond2: 'any', enabled: true }] },
      { heroId: 'guojing', row: 0, col: 2, scale: 1.4, gambits: [] },
      { heroId: 'chenglingsu', row: 1, col: 1, scale: 1.4, gambits: [] },
    ],
    { seed: 1301, maxRounds: 1 }
  );
  const rallyEvt = qfRes.events.find((e) => e.type === 'buff_apply' && e.skillId === 'qiaofeng_rally');
  assert.ok(rallyEvt, 'qiaofeng_rally should emit buff_apply');
  assert.equal(rallyEvt.targetUids.length, 2, 'qiaofeng_rally should buff both front and back rows');
  const backAlly = qfRes.finalUnits.find((u) => u.uid === 'player_1_1_chenglingsu');
  assert.ok(backAlly.buffs.atkPct > 0 && backAlly.buffs.crit >= 10, 'Back-row ally should receive teamBuff');
  const roarHits = qfRes.events.filter((e) => e.type === 'attack_hit' && e.skillId === 'qiaofeng_roar');
  assert.equal(roarHits.length, 3, 'qiaofeng_roar (all_enemies) should hit all 3 alive enemies across rows');
  assert.ok(
    qfRes.events.some((e) => e.type === 'counter_attack' && e.skillId === 'qiaofeng_counter'),
    'qiaofeng_counter should retaliate against melee attack'
  );

  // Duan Yu: liumai_volley (random_multi 4 hits), shaoshang_beam (truestrike), lingbo_evade (+5 init), beiming_drain (selfHeal)
  const dyVolley = simulateBattle(
    [
      {
        heroId: 'duanyu',
        row: 1,
        col: 1,
        gambits: [{ skillId: 'liumai_volley', cond1: 'any', cond2: 'any', enabled: true }],
      },
    ],
    [
      { heroId: 'guojing', row: 0, col: 0, scale: 1.6, gambits: [] },
      { heroId: 'guojing', row: 0, col: 2, scale: 1.6, gambits: [] },
      { heroId: 'chenglingsu', row: 1, col: 1, scale: 1.6, gambits: [] },
    ],
    { seed: 1302, maxRounds: 1 }
  );
  const volleyEvts = dyVolley.events.filter((e) => (e.type === 'attack_hit' || e.type === 'evade') && e.skillId === 'liumai_volley');
  assert.equal(volleyEvts.length, 4, 'liumai_volley should fire exactly 4 random strikes');

  // shaoshang_beam bypasses meiying evade
  const ssRes = simulateBattle(
    [
      {
        heroId: 'duanyu',
        row: 1,
        col: 1,
        gambits: [{ skillId: 'shaoshang_beam', cond1: 'any', cond2: 'any', enabled: true }],
      },
    ],
    [
      { heroId: 'dongfang', row: 1, col: 1, scale: 1.5, gambits: [{ skillId: 'meiying', cond1: 'any', cond2: 'any', enabled: true }] },
    ],
    { seed: 1303, maxRounds: 1 }
  );
  assert.ok(ssRes.events.some((e) => e.type === 'attack_hit' && e.skillId === 'shaoshang_beam'), 'shaoshang_beam should pierce meiying');
  assert.ok(!ssRes.events.some((e) => e.type === 'evade' && e.passive === 'meiying'), 'meiying must not evade truestrike');

  // lingbo_evade evades & grants +5 INIT; beiming_drain pursues & heals self
  const dyPassiveRes = simulateBattle(
    [
      {
        heroId: 'duanyu',
        row: 1,
        col: 1,
        gambits: [
          { skillId: 'lingbo_evade', cond1: 'any', cond2: 'any', enabled: true },
          { skillId: 'beiming_drain', cond1: 'any', cond2: 'any', enabled: true },
        ],
      },
      { heroId: 'guojing', row: 0, col: 1, relicId: 'jinshe_dart', gambits: [{ skillId: 'kanglong', cond1: 'any', cond2: 'any', enabled: true }] },
    ],
    [
      { heroId: 'huangrong', row: 1, col: 1, gambits: [{ skillId: 'luoying', cond1: 'target_back_row', cond2: 'any', enabled: true }] },
      { heroId: 'guojing', row: 0, col: 1, scale: 1.8, gambits: [] },
    ],
    { seed: 1304, maxRounds: 1 }
  );
  assert.ok(dyPassiveRes.events.some((e) => e.type === 'evade' && e.passive === 'lingbo_evade'), 'lingbo_evade should evade non-truestrike hit');
  const lingboBuff = dyPassiveRes.events.find((e) => e.type === 'buff_apply' && e.skillId === 'lingbo_evade');
  assert.ok(lingboBuff && lingboBuff.targetState.buffs.init >= 5, 'lingbo_evade should grant +5 INIT');
  const dyFinal = dyPassiveRes.finalUnits.find((u) => u.heroId === 'duanyu');
  assert.equal(dyFinal.init, HEROES.duanyu.stats.init + 5, 'Duan Yu effective INIT should increase by 5');
  assert.ok(dyPassiveRes.events.some((e) => e.type === 'pursuit' && e.skillId === 'beiming_drain'), 'beiming_drain should pursue');
  assert.ok(dyPassiveRes.events.some((e) => e.type === 'heal' && e.skillId === 'beiming_drain' && e.targetUid === 'player_1_1_duanyu'), 'beiming_drain should emit selfHeal event');

  // Zhang Sanfeng: taiji_barrier (heal_and_shield, consumed on hit), wudang_guard (cover + reflect), wuji_restore (rowHealPct)
  const zsfBarrierRes = simulateBattle(
    [
      {
        heroId: 'zhangsanfeng',
        row: 0,
        col: 1,
        relicId: 'lingbo_scroll',
        gambits: [{ skillId: 'taiji_barrier', cond1: 'round_1', cond2: 'any', enabled: true }],
      },
      { heroId: 'chenglingsu', row: 1, col: 1, gambits: [] },
    ],
    [
      { heroId: 'guojing', row: 0, col: 1, scale: 1.5, gambits: [{ skillId: 'kanglong', cond1: 'any', cond2: 'any', enabled: true }] },
    ],
    { seed: 1305, maxRounds: 1 }
  );
  const barrierHeal = zsfBarrierRes.events.find((e) => e.type === 'heal' && e.skillId === 'taiji_barrier' && e.targetUid === 'player_0_1_zhangsanfeng');
  assert.ok(barrierHeal && barrierHeal.targetState.shielded === true, 'taiji_barrier should set shielded: true on ally snapshot');
  const clsBarrier = zsfBarrierRes.finalUnits.find((u) => u.heroId === 'chenglingsu');
  assert.equal(clsBarrier.shielded, true, 'Unhit back-row ally should retain barrier');
  const hitAfterBarrier = zsfBarrierRes.events.find((e) => e.type === 'attack_hit' && e.targetUid === 'player_0_1_zhangsanfeng');
  assert.ok(hitAfterBarrier && hitAfterBarrier.targetState.shielded === false, 'Incoming hit should consume the single-hit barrier');

  const unshieldedRes = simulateBattle(
    [
      {
        heroId: 'zhangsanfeng',
        row: 0,
        col: 1,
        relicId: 'lingbo_scroll',
        gambits: [{ skillId: 'chunyang_sword', cond1: 'any', cond2: 'any', enabled: true }],
      },
      { heroId: 'chenglingsu', row: 1, col: 1, gambits: [] },
    ],
    [
      { heroId: 'guojing', row: 0, col: 1, scale: 1.5, gambits: [{ skillId: 'kanglong', cond1: 'any', cond2: 'any', enabled: true }] },
    ],
    { seed: 1305, maxRounds: 1 }
  );
  const unshieldedHit = unshieldedRes.events.find((e) => e.type === 'attack_hit' && e.targetUid === 'player_0_1_zhangsanfeng');
  assert.ok(hitAfterBarrier.amount < unshieldedHit.amount, `taiji_barrier should reduce incoming hit damage (${hitAfterBarrier.amount} vs ${unshieldedHit.amount})`);

  const zsfGuardRes = simulateBattle(
    [
      {
        heroId: 'zhangsanfeng',
        row: 0,
        col: 1,
        gambits: [
          { skillId: 'wudang_guard', cond1: 'ally_back_row', cond2: 'any', enabled: true },
          { skillId: 'wuji_restore', cond1: 'any', cond2: 'any', enabled: true },
        ],
      },
      { heroId: 'guojing', row: 0, col: 0, gambits: [] },
      { heroId: 'chenglingsu', row: 1, col: 1, gambits: [] },
    ],
    [
      {
        heroId: 'huangrong',
        row: 1,
        col: 1,
        gambits: [{ skillId: 'luoying', cond1: 'target_back_row', cond2: 'any', enabled: true }],
      },
      {
        heroId: 'guojing',
        row: 0,
        col: 1,
        gambits: [{ skillId: 'feilong', cond1: 'target_front_row', cond2: 'any', enabled: true }],
      },
    ],
    { seed: 1306, maxRounds: 1 }
  );
  assert.ok(zsfGuardRes.events.some((e) => e.type === 'cover_intercept' && e.skillId === 'wudang_guard'), 'wudang_guard should intercept physical attack');
  assert.ok(zsfGuardRes.events.some((e) => e.type === 'reflect' && e.skillId === 'wudang_guard'), 'wudang_guard should reflect damage back to attacker');
  const wujiHeals = zsfGuardRes.events.filter((e) => e.type === 'heal' && e.skillId === 'wuji_restore');
  assert.ok(wujiHeals.length === 2, 'wuji_restore should heal all alive allies in caster row (front row)');
  assert.ok(wujiHeals.every((e) => e.targetUid.startsWith('player_0_')), 'wuji_restore should only heal caster row');

  // Wei Xiaobao: lime_cloud (blind -35 acc + cleansed by bingxin), dagger_backstab (steal_pp), baoyijia (mitigation), shenxing_escape (pursuit + blind)
  const wxbLimeRes = simulateBattle(
    [
      {
        heroId: 'weixiaobao',
        row: 1,
        col: 1,
        gambits: [{ skillId: 'lime_cloud', cond1: 'any', cond2: 'any', enabled: true }],
      },
    ],
    [
      { heroId: 'guojing', row: 0, col: 1, scale: 1.5, gambits: [{ skillId: 'kanglong', cond1: 'any', cond2: 'any', enabled: true }] },
    ],
    { seed: 1307, maxRounds: 1 }
  );
  const blindEvt = wxbLimeRes.events.find((e) => e.type === 'debuff_apply' && e.debuff === 'blind');
  assert.ok(blindEvt, 'lime_cloud should apply blind debuff');
  assert.equal(blindEvt.targetState.acc, HEROES.guojing.stats.acc - 35, 'blind should reduce effective acc by 35');

  // Cleanse removes blind
  const wxbCleanseRes = simulateBattle(
    [
      {
        heroId: 'weixiaobao',
        row: 1,
        col: 1,
        gambits: [{ skillId: 'lime_cloud', cond1: 'any', cond2: 'any', enabled: true }],
      },
    ],
    [
      { heroId: 'guojing', row: 0, col: 1, scale: 1.5, gambits: [] },
      { heroId: 'chenglingsu', row: 1, col: 1, gambits: [{ skillId: 'bingxin', cond1: 'any', cond2: 'any', enabled: true }] },
    ],
    { seed: 1307, maxRounds: 1 }
  );
  assert.ok(wxbCleanseRes.events.some((e) => e.type === 'cleanse' && e.skillId === 'bingxin'), 'bingxin should cleanse blind');
  assert.deepEqual(wxbCleanseRes.finalUnits.find((u) => u.heroId === 'guojing').debuffs, [], 'blind should be cleared by cleanse');

  // Verify blind lowers hit rate of non-truestrike attacks across multiple seeds
  const blindMissCheck = simulateBattle(
    [
      { heroId: 'weixiaobao', row: 1, col: 1, gambits: [{ skillId: 'lime_cloud', cond1: 'any', cond2: 'any', enabled: true }] },
    ],
    [
      { heroId: 'guojing', row: 0, col: 1, scale: 1.6, gambits: [{ skillId: 'kanglong', cond1: 'any', cond2: 'any', enabled: true }] },
    ],
    { seed: 1310, maxRounds: 1 }
  );
  assert.ok(blindMissCheck.events.some((e) => e.type === 'debuff_apply' && e.debuff === 'blind'));
  let blindEvades = 0;
  for (let s = 1; s <= 25; s += 1) {
    const r = simulateBattle(
      [{ heroId: 'weixiaobao', row: 1, col: 1, gambits: [{ skillId: 'lime_cloud', cond1: 'any', cond2: 'any', enabled: true }] }],
      [{ heroId: 'guojing', row: 0, col: 1, scale: 1.6, gambits: [{ skillId: 'kanglong', cond1: 'any', cond2: 'any', enabled: true }] }],
      { seed: 1400 + s, maxRounds: 1 }
    );
    if (r.events.some((e) => e.type === 'evade' && e.actorUid.startsWith('enemy_'))) {
      blindEvades += 1;
    }
  }
  assert.ok(blindEvades >= 3, `Expected blind (-35 acc) to cause noticeable evades across 25 seeds, got ${blindEvades}`);

  // dagger_backstab steals PP; baoyijia halves incoming hit and spends PP; shenxing_escape pursues + blinds
  const wxbDaggerRes = simulateBattle(
    [
      {
        heroId: 'weixiaobao',
        row: 1,
        col: 1,
        gambits: [{ skillId: 'dagger_backstab', cond1: 'target_has_pp', cond2: 'any', enabled: true }],
      },
    ],
    [
      { heroId: 'guojing', row: 0, col: 1, scale: 1.5, gambits: [] },
    ],
    { seed: 1308, maxRounds: 1 }
  );
  assert.ok(wxbDaggerRes.events.some((e) => e.type === 'steal_pp' && e.skillId === 'dagger_backstab'), 'dagger_backstab should steal PP');

  const baoyijiaOn = simulateBattle(
    [{ heroId: 'weixiaobao', row: 0, col: 1, gambits: [{ skillId: 'baoyijia', cond1: 'any', cond2: 'any', enabled: true }] }],
    [{ heroId: 'linghuchong', row: 0, col: 1, gambits: [{ skillId: 'dugu_pojian', cond1: 'any', cond2: 'any', enabled: true }] }],
    { seed: 1309, maxRounds: 1 }
  );
  const baoyijiaOff = simulateBattle(
    [{ heroId: 'weixiaobao', row: 0, col: 1, gambits: [] }],
    [{ heroId: 'linghuchong', row: 0, col: 1, gambits: [{ skillId: 'dugu_pojian', cond1: 'any', cond2: 'any', enabled: true }] }],
    { seed: 1309, maxRounds: 1 }
  );
  const hitOn = baoyijiaOn.events.find((e) => e.type === 'attack_hit' && e.actorUid.startsWith('enemy_'));
  const hitOff = baoyijiaOff.events.find((e) => e.type === 'attack_hit' && e.actorUid.startsWith('enemy_'));
  assert.ok(hitOn.amount < hitOff.amount, 'baoyijia should mitigate incoming damage');
  assert.equal(baoyijiaOn.finalUnits.find((u) => u.heroId === 'weixiaobao').pp, 1, 'baoyijia should spend 1 PP');

  const shenxingRes = simulateBattle(
    [
      { heroId: 'guojing', row: 0, col: 1, relicId: 'jinshe_dart', gambits: [{ skillId: 'kanglong', cond1: 'any', cond2: 'any', enabled: true }] },
      { heroId: 'weixiaobao', row: 1, col: 1, gambits: [{ skillId: 'shenxing_escape', cond1: 'any', cond2: 'any', enabled: true }] },
    ],
    [{ heroId: 'guojing', row: 0, col: 1, scale: 1.8, gambits: [] }],
    { seed: 1311, maxRounds: 1 }
  );
  assert.ok(shenxingRes.events.some((e) => e.type === 'pursuit' && e.skillId === 'shenxing_escape'), 'shenxing_escape should pursue');
  assert.ok(shenxingRes.events.some((e) => e.type === 'debuff_apply' && e.skillId === 'shenxing_escape' && e.debuff === 'blind'), 'shenxing_escape should inflict blind');
});

// ── 14. All 6 Bond Ultimates trigger once per battle and require living partner ──
test('14. All 6 Bond Ultimates trigger once per battle and skip if partner is defeated', () => {
  const ultPairs = [
    ['xialv', 'ult_xialv', 'guojing', 'huangrong'],
    ['shendiao', 'ult_shendiao', 'yangguo', 'xiaolongnv'],
    ['xiaoao', 'ult_xiaoao', 'linghuchong', 'dongfang'],
    ['mingjiao', 'ult_mingjiao', 'zhangwuji', 'chenglingsu'],
    ['tianlong', 'ult_tianlong', 'qiaofeng', 'duanyu'],
    ['wudang', 'ult_wudang', 'zhangsanfeng', 'weixiaobao'],
  ];

  for (const [bondId, ultId, heroA, heroB] of ultPairs) {
    const res = simulateBattle(
      [
        { heroId: heroA, row: 0, col: 0 },
        { heroId: heroB, row: 1, col: 2 },
      ],
      [
        { heroId: 'guojing', row: 0, col: 1, scale: 1.6, gambits: [] },
        { heroId: 'chenglingsu', row: 1, col: 1, scale: 1.6, gambits: [] },
      ],
      { seed: 1401, maxRounds: 3 }
    );
    const ultEvts = res.events.filter((e) => e.type === 'bond_ultimate' && e.bondId === bondId);
    assert.equal(ultEvts.length, 1, `Bond Ultimate ${bondId} must trigger exactly once per battle`);
    assert.equal(ultEvts[0].skillId, ultId);
    assert.equal(ultEvts[0].side, 'player');
    assert.ok(ultEvts[0].vfx && ultEvts[0].vfxSecondary);
    assert.equal(res.stats.bondUltimates, 1, `stats.bondUltimates should be 1 for ${bondId}`);
  }

  // Partner already defeated before surviving hero acts -> Bond Ultimate MUST NOT fire
  const deadPartnerRes = simulateBattle(
    [
      { heroId: 'guojing', row: 0, col: 1, gambits: [{ skillId: 'kanglong', cond1: 'any', cond2: 'any', enabled: true }] },
      { heroId: 'huangrong', row: 1, col: 1, scale: 0.25, gambits: [] },
    ],
    [
      { heroId: 'dongfang', row: 1, col: 1, scale: 2.2, relicId: 'lingbo_scroll', gambits: [{ skillId: 'guimei_steal', cond1: 'target_back_row', cond2: 'any', enabled: true }] },
      { heroId: 'guojing', row: 0, col: 1, scale: 1.5, gambits: [] },
    ],
    { seed: 1499, maxRounds: 1 }
  );
  const hrDefeatedIdx = deadPartnerRes.events.findIndex((e) => e.type === 'unit_defeated' && e.targetUid === 'player_1_1_huangrong');
  assert.ok(hrDefeatedIdx !== -1, 'Huang Rong should be defeated before Guo Jing acts');
  assert.equal(deadPartnerRes.stats.bondUltimates, 0, 'Bond Ultimate must NOT fire when partner is defeated');
  assert.ok(!deadPartnerRes.events.some((e) => e.type === 'bond_ultimate'), 'No bond_ultimate event should be emitted');
});

// ── 15. All 8 Tactical Puzzles: initial loses, hint solution wins ──
test('15. All 8 Tactical Puzzles lose initially and win with realistic hint solutions', () => {
  assert.equal(TACTICAL_PUZZLES.length, 8);

  const hintSolutions = {
    puzzle_cover: (init) => [
      {
        ...init[0],
        row: 0,
        col: 1,
        gambits: init[0].gambits.map((g) => (g.skillId === 'xiada' ? { ...g, enabled: true } : g)),
      },
      { ...init[1], row: 1, col: 0 },
      { ...init[2], row: 1, col: 2 },
    ],
    puzzle_phantom: (init) => [
      { ...init[0], row: 0, col: 1 },
      {
        ...init[1],
        row: 1,
        col: 0,
        gambits: cloneDefaultGambits('huangrong').map((g) =>
          g.skillId === 'dagou_all' ? { ...g, cond1: 'target_phantom' } : g
        ),
      },
      { ...init[2], row: 0, col: 2, gambits: cloneDefaultGambits('linghuchong') },
    ],
    puzzle_column: (init) => [
      { ...init[0], row: 0, col: 1 },
      { ...init[1], row: 1, col: 0 },
      { ...init[2], row: 1, col: 1 },
      { ...init[3], row: 1, col: 2 },
    ],
    puzzle_steal_pp: (init) => [
      { ...init[0], row: 0, col: 1, gambits: cloneDefaultGambits('zhangsanfeng') },
      {
        ...init[1],
        row: 1,
        col: 0,
        gambits: [
          { skillId: 'lime_cloud', cond1: 'target_full_row', cond2: 'round_1', enabled: true },
          { skillId: 'dagger_backstab', cond1: 'target_has_pp', cond2: 'any', enabled: true },
          { skillId: 'baoyijia', cond1: 'any', cond2: 'any', enabled: true },
          { skillId: 'shenxing_escape', cond1: 'any', cond2: 'any', enabled: true },
        ],
      },
      { ...init[2], row: 1, col: 2, gambits: cloneDefaultGambits('dongfang') },
    ],
    puzzle_meridian: (init) => [
      { ...init[0], row: 1, col: 1, gambits: cloneDefaultGambits('duanyu') },
      { ...init[1], row: 0, col: 0, gambits: cloneDefaultGambits('qiaofeng') },
      { ...init[2], row: 0, col: 2, gambits: cloneDefaultGambits('zhangwuji') },
    ],
    puzzle_grandmaster: (init) => [
      { ...init[0], row: 1, col: 0, gambits: cloneDefaultGambits('huangrong') },
      { ...init[1], row: 1, col: 1, gambits: cloneDefaultGambits('xiaolongnv') },
      { ...init[2], row: 1, col: 2, gambits: cloneDefaultGambits('chenglingsu') },
      { ...init[3], row: 0, col: 0, gambits: cloneDefaultGambits('guojing') },
      { ...init[4], row: 0, col: 2, gambits: cloneDefaultGambits('yangguo') },
    ],
    puzzle_seal: (init) => [
      { ...init[0], row: 0, col: 1, gambits: cloneDefaultGambits('saodiseng') },
      { ...init[1], row: 0, col: 0, gambits: cloneDefaultGambits('fengqingyang') },
      { ...init[2], row: 0, col: 2, gambits: cloneDefaultGambits('zhoubotong') },
    ],
    puzzle_revive: (init) => [
      { ...init[0], row: 0, col: 1, gambits: cloneDefaultGambits('saodiseng') },
      { ...init[1], row: 0, col: 0, gambits: cloneDefaultGambits('qiaofeng') },
      { ...init[2], row: 0, col: 2, gambits: cloneDefaultGambits('fengqingyang') },
    ],
  };

  for (const puzzle of TACTICAL_PUZZLES) {
    const initRes = simulateBattle(puzzle.playerInitial, puzzle.enemies, { seed: puzzle.seed });
    assert.equal(
      initRes.winner,
      'enemy',
      `Puzzle ${puzzle.id} initial setup must lose (got ${initRes.winner}: ${initRes.playerHpPct}% vs ${initRes.enemyHpPct}%)`
    );

    const buildSol = hintSolutions[puzzle.id];
    assert.ok(buildSol, `Missing hint solution for ${puzzle.id}`);
    const sol = buildSol(puzzle.playerInitial);

    // Ensure solution preserves exact heroes, relics, and scales with no slot collisions
    const slotSet = new Set();
    assert.equal(sol.length, puzzle.playerInitial.length);
    for (let i = 0; i < sol.length; i += 1) {
      assert.equal(sol[i].heroId, puzzle.playerInitial[i].heroId);
      assert.equal(sol[i].relicId ?? null, puzzle.playerInitial[i].relicId ?? null);
      assert.equal(sol[i].scale ?? 1, puzzle.playerInitial[i].scale ?? 1);
      const slotKey = `${sol[i].row},${sol[i].col}`;
      assert.ok(!slotSet.has(slotKey), `Duplicate slot ${slotKey} in ${puzzle.id} solution`);
      slotSet.add(slotKey);
    }

    const solRes = simulateBattle(sol, puzzle.enemies, { seed: puzzle.seed });
    assert.equal(
      solRes.winner,
      'player',
      `Puzzle ${puzzle.id} hint solution must win (got ${solRes.winner}: ${solRes.playerHpPct}% vs ${solRes.enemyHpPct}%)`
    );
  }
});

// ── 16. markPuzzleSolved, getPuzzle, unlockRecruit2 (all 15 heroes), tianlong_wudang preset ──
test('16. Kuang-Zhan 2.0 campaign: markPuzzleSolved, getPuzzle, unlockRecruit2 (all 15 heroes), tianlong_wudang preset', () => {
  let state = createInitialCampaign();
  assert.deepEqual(state.completedPuzzles, []);
  state = markPuzzleSolved(state, 'puzzle_cover');
  state = markPuzzleSolved(state, 'puzzle_cover'); // deduplicated
  state = markPuzzleSolved(state, 'puzzle_meridian');
  assert.deepEqual(state.completedPuzzles, ['puzzle_cover', 'puzzle_meridian']);

  assert.equal(getPuzzle(0).id, 'puzzle_cover');
  assert.equal(getPuzzle('puzzle_grandmaster').id, 'puzzle_grandmaster');

  // Verify clearing all 10 stages unlocks all 15 heroes via unlockRecruit & unlockRecruit2
  for (let i = 0; i < CAMPAIGN_STAGES.length; i += 1) {
    state = applyStageVictory(state, i);
  }
  const allHeroIds = Object.keys(HEROES);
  assert.equal(allHeroIds.length, 15);
  for (const id of allHeroIds) {
    assert.ok(state.unlockedHeroes.includes(id), `Expected hero ${id} to be unlocked after clearing all 10 stages`);
    assert.ok(state.heroConfigs[id], `Expected heroConfigs entry for ${id}`);
  }

  // Verify tianlong_wudang sandbox preset
  const tw = createSandboxPreset('tianlong_wudang');
  assert.equal(tw.presetId, 'tianlong_wudang');
  assert.equal(tw.arenaId, 'guangming');
  assert.deepEqual(
    tw.playerPlacements.map((p) => p.heroId).sort(),
    ['duanyu', 'guojing', 'qiaofeng', 'weixiaobao', 'zhangsanfeng']
  );
  assert.deepEqual(
    tw.enemyPlacements.map((p) => p.heroId).sort(),
    ['chenglingsu', 'dongfang', 'linghuchong', 'xiaolongnv', 'yangguo']
  );
  const twRes = simulateBattle(tw.playerPlacements, tw.enemyPlacements, { seed: tw.seed });
  assert.ok(twRes.stats.bondUltimates >= 2, 'tianlong_wudang preset should unleash multiple Bond Ultimates');
  assert.ok(SKILLS.qiaofeng_roar.pattern === 'all_enemies');
});

// ── 17. All 5 Formations measurably alter stats / shield / regen / PP / chain damage ──
test('17. Formations (spearhead, bagua, cloudstep, yinyang, dipper) apply exact modifiers', () => {
  const pair = [
    { heroId: 'guojing', row: 0, col: 1 },
    { heroId: 'chenglingsu', row: 1, col: 1 },
  ];
  const base = instantiateSquad(pair, 'player', { formationId: 'none' });
  const spear = instantiateSquad(pair, 'player', { formationId: 'spearhead' });
  assert.ok(spear[0].atk > base[0].atk && spear[0].mag > base[0].mag, 'spearhead boosts front ATK/MAG');
  assert.equal(spear[0].crit, base[0].crit + 12, 'spearhead grants front +12 CRIT');
  assert.ok(spear[0].def < base[0].def, 'spearhead reduces front DEF');
  assert.equal(spear[1].atk, base[1].atk, 'spearhead leaves back row ATK unchanged');

  const bagua = instantiateSquad(pair, 'player', { formationId: 'bagua' });
  assert.ok(bagua[0].def > base[0].def && bagua[0].mdef > base[0].mdef, 'bagua boosts front DEF/MDEF');
  assert.ok(bagua[1].def > base[1].def && bagua[1].mdef > base[1].mdef, 'bagua boosts back DEF/MDEF');
  assert.equal(bagua[0].shieldMitigation, 0.28, 'bagua grants front 28% start shield');
  assert.equal(bagua[1].shieldMitigation, 0, 'bagua does not shield back row');

  const cloud = instantiateSquad(pair, 'player', { formationId: 'cloudstep' });
  assert.equal(cloud[1].init, base[1].init + 6, 'cloudstep grants back +6 INIT');
  assert.equal(cloud[1].eva, base[1].eva + 12, 'cloudstep grants back +12 EVA');
  assert.ok(cloud[1].atk > base[1].atk && cloud[1].mag > base[1].mag, 'cloudstep boosts back ATK/MAG');
  assert.equal(cloud[0].init, base[0].init, 'cloudstep leaves front INIT unchanged');

  // yinyang: +28% healing bonus + 8% maxHp round-end team regen
  const healBase = simulateBattle(
    [
      { heroId: 'guojing', row: 0, col: 1, gambits: [] },
      { heroId: 'chenglingsu', row: 1, col: 1, gambits: [{ skillId: 'yaowang_heal', cond1: 'any', cond2: 'any', enabled: true }] },
    ],
    [{ heroId: 'yangguo', row: 0, col: 1, scale: 1.5, gambits: [{ skillId: 'xuantie_pierce', cond1: 'any', cond2: 'any', enabled: true }] }],
    { seed: 1701, maxRounds: 1, playerFormation: 'none' }
  );
  const healYin = simulateBattle(
    [
      { heroId: 'guojing', row: 0, col: 1, gambits: [] },
      { heroId: 'chenglingsu', row: 1, col: 1, gambits: [{ skillId: 'yaowang_heal', cond1: 'any', cond2: 'any', enabled: true }] },
    ],
    [{ heroId: 'yangguo', row: 0, col: 1, scale: 1.5, gambits: [{ skillId: 'xuantie_pierce', cond1: 'any', cond2: 'any', enabled: true }] }],
    { seed: 1701, maxRounds: 1, playerFormation: 'yinyang' }
  );
  const baseHealEvt = healBase.events.find((e) => e.type === 'heal' && e.skillId === 'yaowang_heal');
  const yinHealEvt = healYin.events.find((e) => e.type === 'heal' && e.skillId === 'yaowang_heal');
  assert.ok(baseHealEvt && yinHealEvt && yinHealEvt.amount > baseHealEvt.amount, 'yinyang boosts active healing');
  const yinRegen = healYin.events.find((e) => e.type === 'heal' && e.skillId === 'yinyang');
  assert.ok(yinRegen && yinRegen.amount > 0, 'yinyang heals damaged units at round end');

  // dipper: highest-INIT ally gets +1 PP & counters/pursuits/Bond Ults deal +25% damage
  const dipperSquad = instantiateSquad(
    [
      { heroId: 'guojing', row: 0, col: 1 }, // init 13
      { heroId: 'linghuchong', row: 0, col: 0 }, // init 25 (highest)
    ],
    'player',
    { formationId: 'dipper' }
  );
  assert.equal(dipperSquad.find((u) => u.heroId === 'linghuchong').pp, 3, 'dipper grants highest-INIT ally +1 PP');
  assert.equal(dipperSquad.find((u) => u.heroId === 'guojing').pp, 2, 'dipper grants +1 PP only to highest-INIT ally');

  const chainBase = simulateBattle(
    [
      { heroId: 'guojing', row: 0, col: 0 },
      { heroId: 'huangrong', row: 1, col: 0 },
    ],
    [{ heroId: 'guojing', row: 0, col: 1, scale: 2.0, gambits: [] }],
    { seed: 1702, maxRounds: 1, playerFormation: 'none' }
  );
  const chainDipper = simulateBattle(
    [
      { heroId: 'guojing', row: 0, col: 0 },
      { heroId: 'huangrong', row: 1, col: 0 },
    ],
    [{ heroId: 'guojing', row: 0, col: 1, scale: 2.0, gambits: [] }],
    { seed: 1702, maxRounds: 1, playerFormation: 'dipper' }
  );
  const ultBase = chainBase.events.find((e) => e.type === 'attack_hit' && e.skillId === 'ult_xialv');
  const ultDipper = chainDipper.events.find((e) => e.type === 'attack_hit' && e.skillId === 'ult_xialv');
  assert.ok(ultBase && ultDipper && ultDipper.amount > ultBase.amount, 'dipper boosts Bond Ultimate damage');
  const pursuitBase = chainBase.events.find((e) => e.type === 'pursuit' && e.skillId === 'taohua_pursuit');
  const pursuitDipper = chainDipper.events.find((e) => e.type === 'pursuit' && e.skillId === 'taohua_pursuit');
  assert.ok(pursuitBase && pursuitDipper && pursuitDipper.amount > pursuitBase.amount, 'dipper boosts pursuit damage');
});

// ── 18. All 4 Stratagems emit stratagem_activate and apply exact effects ──
test('18. Stratagems (first_strike, armor_shatter, qi_surge, toxic_smoke) emit & apply effects', () => {
  const fsRes = simulateBattle(
    [
      { heroId: 'guojing', row: 0, col: 1, gambits: [] },
      { heroId: 'chenglingsu', row: 1, col: 1, gambits: [] },
    ],
    [{ heroId: 'guojing', row: 0, col: 1, scale: 1.5, gambits: [] }],
    { seed: 1801, maxRounds: 1, playerStratagem: 'first_strike' }
  );
  assert.ok(
    fsRes.events.some((e) => e.type === 'stratagem_activate' && e.side === 'player' && e.stratagemId === 'first_strike'),
    'first_strike emits stratagem_activate'
  );
  const fsBuff = fsRes.events.find((e) => e.type === 'buff_apply' && e.skillId === 'first_strike');
  assert.ok(fsBuff && fsBuff.targetUids.length === 2);
  assert.equal(fsRes.finalUnits.find((u) => u.uid === 'player_0_1_guojing').init, HEROES.guojing.stats.init + 8);

  // armor_shatter: applies defDown (-25% DEF & MDEF) and increases damage
  const asNone = simulateBattle(
    [{ heroId: 'linghuchong', row: 0, col: 1, gambits: [{ skillId: 'dugu_pojian', cond1: 'any', cond2: 'any', enabled: true }] }],
    [
      { heroId: 'guojing', row: 0, col: 1, scale: 1.4, gambits: [] },
      { heroId: 'chenglingsu', row: 1, col: 1, scale: 1.4, gambits: [] },
    ],
    { seed: 1802, maxRounds: 1, playerStratagem: 'none' }
  );
  const asRes = simulateBattle(
    [{ heroId: 'linghuchong', row: 0, col: 1, gambits: [{ skillId: 'dugu_pojian', cond1: 'any', cond2: 'any', enabled: true }] }],
    [
      { heroId: 'guojing', row: 0, col: 1, scale: 1.4, gambits: [] },
      { heroId: 'chenglingsu', row: 1, col: 1, scale: 1.4, gambits: [] },
    ],
    { seed: 1802, maxRounds: 1, playerStratagem: 'armor_shatter' }
  );
  assert.ok(asRes.events.some((e) => e.type === 'stratagem_activate' && e.stratagemId === 'armor_shatter'));
  const defDownEvt = asRes.events.find((e) => e.type === 'debuff_apply' && e.debuff === 'defDown');
  assert.ok(defDownEvt && defDownEvt.targetUid === 'enemy_0_1_guojing', 'armor_shatter targets enemy front row');
  assert.equal(
    defDownEvt.targetState.def,
    Math.round(Math.round(HEROES.guojing.stats.def * 1.4) * 0.75),
    'defDown reduces effective DEF by 25%'
  );
  const baseHit = asNone.events.find((e) => e.type === 'attack_hit');
  const shredHit = asRes.events.find((e) => e.type === 'attack_hit');
  assert.ok(shredHit.amount > baseHit.amount, 'defDown increases incoming damage');

  // armor_shatter defDown is cleansable by yaowang_heal
  const cleanseRes = simulateBattle(
    [{ heroId: 'guojing', row: 0, col: 1, gambits: [] }],
    [{ heroId: 'chenglingsu', row: 1, col: 1, gambits: [{ skillId: 'yaowang_heal', cond1: 'any', cond2: 'any', enabled: true }] }],
    { seed: 1803, maxRounds: 1, playerStratagem: 'armor_shatter' }
  );
  const cleanseHealEvt = cleanseRes.events.find((e) => e.type === 'heal' && e.skillId === 'yaowang_heal');
  assert.ok(cleanseHealEvt, 'yaowang_heal should fire to cleanse defDown');
  assert.deepEqual(cleanseHealEvt.targetState.debuffs, [], 'yaowang_heal clears defDown');
  assert.ok(
    !cleanseRes.finalUnits.find((u) => u.side === 'enemy').debuffs.includes('defDown'),
    'defDown should remain cleansed'
  );

  // qi_surge: +1 AP to highest Math.max(atk, mag) alive ally
  const qsRes = simulateBattle(
    [
      { heroId: 'guojing', row: 0, col: 1, gambits: [] }, // max(27,10)=27
      { heroId: 'yangguo', row: 0, col: 0, gambits: [] }, // max(35,14)=35 (highest)
      { heroId: 'chenglingsu', row: 1, col: 1, gambits: [] }, // max(10,29)=29
    ],
    [{ heroId: 'guojing', row: 0, col: 1, scale: 2.0, gambits: [] }],
    { seed: 1804, maxRounds: 1, playerStratagem: 'qi_surge' }
  );
  assert.ok(qsRes.events.some((e) => e.type === 'stratagem_activate' && e.stratagemId === 'qi_surge'));
  const apEvt = qsRes.events.find((e) => e.type === 'refund_ap' && e.skillId === 'qi_surge');
  assert.ok(apEvt && apEvt.targetUid === 'player_0_0_yangguo' && apEvt.amount === 1);

  // toxic_smoke: blind AND poison on enemy front row (or back row when front empty)
  const tsRes = simulateBattle(
    [{ heroId: 'guojing', row: 0, col: 1, gambits: [] }],
    [{ heroId: 'huangrong', row: 1, col: 1, scale: 1.5, gambits: [] }],
    { seed: 1805, maxRounds: 1, playerStratagem: 'toxic_smoke' }
  );
  assert.ok(tsRes.events.some((e) => e.type === 'stratagem_activate' && e.stratagemId === 'toxic_smoke'));
  assert.ok(tsRes.events.some((e) => e.type === 'debuff_apply' && e.skillId === 'toxic_smoke' && e.debuff === 'blind'));
  assert.ok(tsRes.events.some((e) => e.type === 'debuff_apply' && e.skillId === 'toxic_smoke' && e.debuff === 'poison'));
  assert.ok(tsRes.events.some((e) => e.type === 'dot_tick' && e.debuff === 'poison'), 'poison DoT ticks at end of round 1');
});

// ── 19. Hero Promotion Tiers (1 -> 2 -> 3) & Campaign Formation/Stratagem helpers ──
test('19. Hero Promotion (Tier 1 -> 2 -> 3) scales stats, grants AP/PP, and syncs campaign state', () => {
  let state = createInitialCampaign();
  assert.equal(state.formationId, 'none');
  assert.equal(state.stratagemId, 'none');
  assert.equal(state.bestTowerFloor, 0);
  assert.equal(state.heroConfigs.linghuchong.tier, 1);

  state = setFormation(state, 'dipper');
  state = setStratagem(state, 'qi_surge');
  assert.equal(state.formationId, 'dipper');
  assert.equal(state.stratagemId, 'qi_surge');
  assert.equal(setFormation(state, 'invalid').formationId, 'dipper');
  assert.equal(setStratagem(state, 'invalid').stratagemId, 'qi_surge');

  // Give enough gold to test Tier 1 -> 2 (100) and Tier 2 -> 3 (180)
  state.gold = 90;
  assert.equal(promoteHero(state, 'linghuchong').heroConfigs.linghuchong.tier, 1, 'Insufficient gold blocks Tier 2');

  state.gold = 600;
  state = promoteHero(state, 'linghuchong');
  assert.equal(state.gold, 500);
  assert.equal(state.heroConfigs.linghuchong.tier, 2);
  assert.equal(state.squad.find((u) => u.heroId === 'linghuchong').tier, 2);

  state = promoteHero(state, 'linghuchong');
  assert.equal(state.gold, 320);
  assert.equal(state.heroConfigs.linghuchong.tier, 3);
  assert.equal(promoteHero(state, 'linghuchong').gold, 320, 'Tier 3 cannot promote further');

  // Promote tank (guojing) to Tier 3 -> +1 PP
  state = promoteHero(promoteHero(state, 'guojing'), 'guojing');
  assert.equal(state.gold, 40);
  assert.equal(state.heroConfigs.guojing.tier, 3);

  const t1 = buildUnitSnapshot(instantiateSquad([{ heroId: 'linghuchong', row: 0, col: 0, tier: 1 }], 'player')[0]);
  const t2 = buildUnitSnapshot(instantiateSquad([{ heroId: 'linghuchong', row: 0, col: 0, tier: 2 }], 'player')[0]);
  const t3Off = buildUnitSnapshot(instantiateSquad([{ heroId: 'linghuchong', row: 0, col: 0, tier: 3 }], 'player')[0]);
  const t3Tank = buildUnitSnapshot(instantiateSquad([{ heroId: 'guojing', row: 0, col: 1, tier: 3 }], 'player')[0]);
  const t3Heal = buildUnitSnapshot(instantiateSquad([{ heroId: 'chenglingsu', row: 1, col: 1, tier: 3 }], 'player')[0]);

  assert.equal(t1.tier, 1);
  assert.equal(t2.tier, 2);
  assert.ok(t2.maxHp > t1.maxHp && t2.atk > t1.atk && t2.def > t1.def);
  assert.equal(t3Off.tier, 3);
  assert.ok(t3Off.maxHp > t2.maxHp && t3Off.atk > t2.atk);
  assert.equal(t3Off.maxAp, HEROES.linghuchong.stats.ap + 1, 'Offensive Tier 3 role grants +1 AP');
  assert.equal(t3Off.maxPp, HEROES.linghuchong.stats.pp);
  assert.equal(t3Tank.maxPp, HEROES.guojing.stats.pp + 1, 'Vanguard Tier 3 role grants +1 PP');
  assert.equal(t3Tank.maxAp, HEROES.guojing.stats.ap);
  assert.equal(t3Heal.maxPp, HEROES.chenglingsu.stats.pp + 1, 'Healer Tier 3 role grants +1 PP');
});

// ── 20. New Legendary Relics + Per-Unit Contribution & MVP tracking ──
test('20. New Relics (tulong_saber, qiankun_bag, xuanming_jade, golden_bell) & MVP tracking', () => {
  // qiankun_bag: +1 AP, +1 PP, -15% HP (min 40)
  const qkNormal = instantiateSquad([{ heroId: 'guojing', row: 0, col: 1, relicId: 'qiankun_bag' }], 'player')[0];
  assert.equal(qkNormal.maxAp, HEROES.guojing.stats.ap + 1);
  assert.equal(qkNormal.maxPp, HEROES.guojing.stats.pp + 1);
  assert.equal(qkNormal.maxHp, Math.round(HEROES.guojing.stats.hp * 0.85));
  const qkLow = instantiateSquad([{ heroId: 'chenglingsu', row: 1, col: 1, scale: 0.25, relicId: 'qiankun_bag' }], 'player')[0];
  assert.equal(qkLow.maxHp, 40, 'qiankun_bag enforces minimum 40 maxHp');

  // golden_bell: startShield 0.45 mitigates first hit
  const bellUnit = buildUnitSnapshot(instantiateSquad([{ heroId: 'guojing', row: 0, col: 1, relicId: 'golden_bell' }], 'player')[0]);
  assert.equal(bellUnit.shielded, true);
  const noBellHit = simulateBattle(
    [{ heroId: 'guojing', row: 0, col: 1, gambits: [] }],
    [{ heroId: 'linghuchong', row: 0, col: 1, gambits: [{ skillId: 'dugu_pojian', cond1: 'any', cond2: 'any', enabled: true }] }],
    { seed: 2001, maxRounds: 1 }
  ).events.find((e) => e.type === 'attack_hit');
  const bellHit = simulateBattle(
    [{ heroId: 'guojing', row: 0, col: 1, relicId: 'golden_bell', gambits: [] }],
    [{ heroId: 'linghuchong', row: 0, col: 1, gambits: [{ skillId: 'dugu_pojian', cond1: 'any', cond2: 'any', enabled: true }] }],
    { seed: 2001, maxRounds: 1 }
  ).events.find((e) => e.type === 'attack_hit');
  assert.ok(bellHit.amount < noBellHit.amount, 'golden_bell mitigates first incoming hit');

  // tulong_saber: killHealPct heals self 20% maxHp on kill
  const tulongRes = simulateBattle(
    [{ heroId: 'linghuchong', row: 0, col: 1, relicId: 'tulong_saber', gambits: [{ skillId: 'dugu_pojian', cond1: 'any', cond2: 'any', enabled: true }] }],
    [
      { heroId: 'linghuchong', row: 0, col: 1, scale: 0.35, relicId: 'lingbo_scroll', gambits: [{ skillId: 'dugu_pojian', cond1: 'any', cond2: 'any', enabled: true }] },
    ],
    { seed: 2002, maxRounds: 2 }
  );
  const killHealEvt = tulongRes.events.find((e) => e.type === 'heal' && e.skillId === 'tulong_saber');
  const firstHitOnPlayer = tulongRes.events.find((e) => e.type === 'attack_hit' && e.targetUid === 'player_0_1_linghuchong');
  assert.ok(firstHitOnPlayer && killHealEvt, 'tulong_saber heals wielder upon defeating an enemy');
  assert.equal(
    killHealEvt.amount,
    Math.min(firstHitOnPlayer.amount, Math.round(HEROES.linghuchong.stats.hp * 0.2)),
    'tulong_saber heals up to 20% maxHp'
  );

  // xuanming_jade: chillOnHit inflicts initDown on surviving enemy
  const xmRes = simulateBattle(
    [{ heroId: 'dongfang', row: 1, col: 1, relicId: 'xuanming_jade', gambits: [{ skillId: 'guimei_steal', cond1: 'any', cond2: 'any', enabled: true }] }],
    [{ heroId: 'guojing', row: 0, col: 1, scale: 1.8, gambits: [] }],
    { seed: 2003, maxRounds: 1 }
  );
  const chillEvt = xmRes.events.find((e) => e.type === 'debuff_apply' && e.skillId === 'xuanming_jade' && e.debuff === 'initDown');
  assert.ok(chillEvt, 'xuanming_jade inflicts initDown on hit');
  assert.equal(chillEvt.targetState.init, HEROES.guojing.stats.init - 7, 'initDown lowers INIT by 7');

  // unitStats & mvpUid populated cleanly on simulateBattle and previewBattle
  const preset = createSandboxPreset('classic_3v3');
  const sim = simulateBattle(preset.playerPlacements, preset.enemyPlacements, { seed: preset.seed });
  const prev = previewBattle(preset.playerPlacements, preset.enemyPlacements, { seed: preset.seed });
  assert.equal(sim.unitStats.length, 6);
  assert.deepEqual(prev.unitStats, sim.unitStats);
  assert.equal(prev.mvpUid, sim.mvpUid);
  const playerStats = sim.unitStats.filter((s) => s.side === 'player');
  assert.equal(playerStats.length, 3);
  assert.equal(sim.unitStats[0].side, 'player', 'unitStats sorts player entries first');
  assert.equal(sim.mvpUid, sim.unitStats[0].uid, 'mvpUid matches highest-contribution player unit');
  assert.ok(sim.unitStats.some((s) => s.damageDealt > 0 && s.damageTaken >= 0));
});

// ── 21. Endless Tower lifecycle, mutators, boons, and recordTowerBest ──
test('21. Endless Tower lifecycle (floors 1-9, choices, boons, mutators, best floor)', () => {
  let run = createTowerRun(9901);
  assert.equal(run.floor, 1);
  assert.equal(run.maxSquad, 3);
  assert.deepEqual(run.unlockedHeroes, ['guojing', 'linghuchong', 'chenglingsu']);
  assert.equal(run.currentFloor.mutatorId, 'calm');
  assert.equal(run.currentFloor.enemies.length, 3);

  const seenArenas = new Set();
  const expectedCounts = [0, 3, 4, 4, 5, 5, 6, 6, 6, 6];
  for (let f = 1; f <= 9; f += 1) {
    const fl = generateTowerFloor(f, 9901);
    const flRepeat = generateTowerFloor(f, 9901);
    assert.deepEqual(fl, flRepeat, `Floor ${f} generation must be deterministic`);
    seenArenas.add(fl.arenaId);
    assert.equal(fl.enemies.length, expectedCounts[f], `Floor ${f} enemy count`);
    assert.equal(fl.isBoss, f % 3 === 0, `Floor ${f} boss flag`);
    if (f === 1) {
      assert.equal(fl.mutatorId, 'calm');
    } else {
      assert.ok(TOWER_MUTATORS[fl.mutatorId] && fl.mutatorId !== 'calm', `Floor ${f} has active mutator`);
    }
    if (fl.isBoss) {
      assert.notEqual(fl.enemyFormationId, 'none', `Boss floor ${f} uses a formation`);
      assert.ok(fl.enemies[0].scale > fl.scale, `Boss lead on floor ${f} gets +0.12 scale`);
    }
  }
  assert.equal(seenArenas.size, 5, 'Tower cycles through all 5 arenas');

  // Test choices (recruit, rare relic, boon) and applying choices through floor 6
  const c1 = generateTowerChoices(run);
  assert.equal(c1.length, 3);
  assert.equal(c1[0].kind, 'recruit');
  assert.equal(c1[1].kind, 'relic');
  assert.equal(c1[2].kind, 'boon');
  assert.ok(RELICS[c1[1].relicId].cost >= 135, 'Choice B prioritizes rare/legendary relics');

  run.pendingChoices = c1;
  run = applyTowerChoice(run, 0); // recruit
  assert.equal(run.floor, 2);
  assert.equal(run.maxSquad, 4);
  assert.equal(run.unlockedHeroes.length, 4);
  assert.equal(run.pendingChoices, null);
  assert.equal(run.currentFloor.floor, 2);

  run = applyTowerChoice(run, 1); // relic
  assert.equal(run.floor, 3);
  assert.equal(run.relicInventory.length, 1);

  run = applyTowerChoice(run, 2); // boon
  assert.equal(run.floor, 4);
  assert.equal(run.maxSquad, 5);
  assert.equal(run.boons.length, 1);

  // Run tower combat with stacked boons & active mutators
  const galeNone = simulateBattle(
    [{ heroId: 'dongfang', row: 1, col: 1, gambits: [{ skillId: 'guimei_steal', cond1: 'any', cond2: 'any', enabled: true }] }],
    [{ heroId: 'guojing', row: 0, col: 1, scale: 1.6, gambits: [] }],
    { seed: 2101, maxRounds: 1, mutatorId: 'calm' }
  );
  const galeActive = simulateBattle(
    [{ heroId: 'dongfang', row: 1, col: 1, gambits: [{ skillId: 'guimei_steal', cond1: 'any', cond2: 'any', enabled: true }] }],
    [{ heroId: 'guojing', row: 0, col: 1, scale: 1.6, gambits: [] }],
    { seed: 2101, maxRounds: 1, mutatorId: 'gale_winds' }
  );
  assert.ok(
    galeActive.events.find((e) => e.type === 'attack_hit').amount >
      galeNone.events.find((e) => e.type === 'attack_hit').amount,
    'gale_winds boosts ranged damage'
  );
  assert.equal(galeActive.initialUnits[0].eva, HEROES.dongfang.stats.eva - 8, 'gale_winds lowers EVA by 8');

  const qiBoil = instantiateSquad([{ heroId: 'guojing', row: 0, col: 1 }], 'player', { mutatorId: 'qi_boil' })[0];
  assert.equal(qiBoil.pp, HEROES.guojing.stats.pp + 1, 'qi_boil grants +1 PP');
  const rapidClash = instantiateSquad([{ heroId: 'guojing', row: 0, col: 1 }], 'player', { mutatorId: 'rapid_clash' })[0];
  assert.equal(rapidClash.ap, HEROES.guojing.stats.ap + 1, 'rapid_clash grants +1 AP');
  const bloodMoon = instantiateSquad([{ heroId: 'guojing', row: 0, col: 1 }], 'player', { mutatorId: 'blood_moon' })[0];
  assert.equal(bloodMoon.crit, HEROES.guojing.stats.crit + 15, 'blood_moon grants +15 CRIT');

  const ironNone = simulateBattle(
    [{ heroId: 'linghuchong', row: 0, col: 1, gambits: [{ skillId: 'dugu_pojian', cond1: 'any', cond2: 'any', enabled: true }] }],
    [{ heroId: 'guojing', row: 0, col: 1, scale: 1.6, gambits: [] }],
    { seed: 2102, maxRounds: 1, mutatorId: 'calm' }
  ).events.find((e) => e.type === 'attack_hit');
  const ironActive = simulateBattle(
    [{ heroId: 'linghuchong', row: 0, col: 1, gambits: [{ skillId: 'dugu_pojian', cond1: 'any', cond2: 'any', enabled: true }] }],
    [{ heroId: 'guojing', row: 0, col: 1, scale: 1.6, gambits: [] }],
    { seed: 2102, maxRounds: 1, mutatorId: 'iron_bastion' }
  ).events.find((e) => e.type === 'attack_hit');
  assert.ok(ironActive.amount < ironNone.amount, 'iron_bastion reduces front-row damage');

  const stacked = instantiateSquad(
    [{ heroId: 'guojing', row: 0, col: 1 }],
    'player',
    { boons: ['boon_atk', 'boon_atk', 'boon_pp', 'boon_shield'] }
  )[0];
  assert.ok(stacked.atk > HEROES.guojing.stats.atk * 1.25, 'boon_atk stacks');
  assert.equal(stacked.pp, HEROES.guojing.stats.pp + 1, 'boon_pp grants +1 PP');
  assert.equal(stacked.shieldMitigation, 0.3, 'boon_shield grants 30% start shield');

  // When all 12 heroes & all relics are owned, choices A & B fall back to promote
  const maxedRun = {
    ...run,
    unlockedHeroes: Object.keys(HEROES),
    relicInventory: Object.keys(RELICS),
  };
  const maxedChoices = generateTowerChoices(maxedRun);
  assert.equal(maxedChoices[0].kind, 'promote', 'Choice A falls back to promote when all 12 heroes unlocked');
  assert.equal(maxedChoices[1].kind, 'promote', 'Choice B falls back to promote when all relics owned');
  assert.equal(maxedChoices[2].kind, 'boon');

  // recordTowerBest keeps highest floor monotonically
  let campaign = createInitialCampaign();
  campaign = recordTowerBest(campaign, 5);
  assert.equal(campaign.bestTowerFloor, 5);
  campaign = recordTowerBest(campaign, 3);
  assert.equal(campaign.bestTowerFloor, 5);
  campaign = recordTowerBest(campaign, 9);
  assert.equal(campaign.bestTowerFloor, 9);
});

// ── 22. Tactical Matchup Analyzer (bonds, column-pierce warnings, counters, threats, focus) ──
test('22. Tactical matchup analyzer emits bond, column_warn, counter, threat arcs and focus insights', () => {
  const playerStacked = [
    { heroId: 'guojing', row: 0, col: 0 },
    { heroId: 'huangrong', row: 1, col: 0 }, // stacked behind Guo Jing in col 0 + Xialv bond
  ];
  const enemySquad = [
    { heroId: 'yangguo', row: 0, col: 0 }, // column piercer
    { heroId: 'dongfang', row: 1, col: 1 }, // mag attacker vs heavy Guo Jing; phantom countered by Huang Rong truestrike
  ];

  const allView = analyzeTacticalMatchups(playerStacked, enemySquad);
  assert.ok(allView.arcs.some((a) => a.kind === 'bond' && a.fromHeroId === 'guojing' && a.toHeroId === 'huangrong'), 'Active bond emits bond arc');
  assert.ok(allView.arcs.some((a) => a.kind === 'column_warn' && a.toCol === 0), 'Stacked col vs Yang Guo emits column_warn arc');
  assert.ok(allView.insights.some((i) => i.tone === 'warn' && i.zh.includes('縱列')), 'Stacked col emits column pierce warning insight');
  assert.ok(allView.arcs.some((a) => a.kind === 'counter' && a.fromHeroId === 'huangrong' && a.toHeroId === 'dongfang'), 'Huang Rong counters phantom Dongfang');
  assert.ok(allView.arcs.some((a) => a.kind === 'threat' && a.fromHeroId === 'dongfang' && a.toHeroId === 'guojing'), 'Dongfang threatens heavy Guo Jing');
  assert.ok(allView.arcs.length <= 7, 'Arc count stays capped at <= 7');

  // Selecting Huang Rong emphasizes her arcs and adds a positive counter insight
  const focused = analyzeTacticalMatchups(playerStacked, enemySquad, { selectedHeroId: 'huangrong' });
  assert.ok(focused.arcs.some((a) => a.kind === 'counter' && a.fromHeroId === 'huangrong' && a.emphasize === true), 'Selected hero counter arc is emphasized');
  assert.ok(focused.arcs.some((a) => a.kind === 'column_warn'), 'Column warning remains visible while hero is selected');
  assert.ok(focused.insights.some((i) => i.heroId === 'huangrong' && i.tone === 'good'), 'Selected hero emits counter insight');

  // Staggering columns eliminates column_warn
  const playerStaggered = [
    { heroId: 'guojing', row: 0, col: 0 },
    { heroId: 'huangrong', row: 1, col: 2 },
  ];
  const staggeredView = analyzeTacticalMatchups(playerStaggered, enemySquad);
  assert.ok(!staggeredView.arcs.some((a) => a.kind === 'column_warn'), 'Staggered formation clears column_warn');
});

// ── 23. Kuang-Zhan 4.0 Heroes: Sweeping Monk, Feng Qingyang, Zhou Botong skills & Tier 3 roles ──
test('23. Kuang-Zhan 4.0 heroes: saodiseng, fengqingyang, zhoubotong skills, seal, revive, drainPp, critRefundAp, kongming_dodge, wantong_taunt', () => {
  // Tier 3 AP/PP roles: monk -> +1 PP, sword_saint & eccentric -> +1 AP
  const sdsT3 = buildUnitSnapshot(instantiateSquad([{ heroId: 'saodiseng', row: 0, col: 1, tier: 3 }], 'player')[0]);
  const fqyT3 = buildUnitSnapshot(instantiateSquad([{ heroId: 'fengqingyang', row: 0, col: 0, tier: 3 }], 'player')[0]);
  const zbtT3 = buildUnitSnapshot(instantiateSquad([{ heroId: 'zhoubotong', row: 0, col: 2, tier: 3 }], 'player')[0]);
  assert.equal(sdsT3.maxPp, HEROES.saodiseng.stats.pp + 1, 'monk Tier 3 grants +1 PP');
  assert.equal(sdsT3.maxAp, HEROES.saodiseng.stats.ap);
  assert.equal(fqyT3.maxAp, HEROES.fengqingyang.stats.ap + 1, 'sword_saint Tier 3 grants +1 AP');
  assert.equal(zbtT3.maxAp, HEROES.zhoubotong.stats.ap + 1, 'eccentric Tier 3 grants +1 AP');

  // Sweeping Monk: nianhua_finger applies seal which blocks Zhang Wuji's qiankun reflect & jiuyang_heal
  const sealRes = simulateBattle(
    [
      {
        heroId: 'saodiseng',
        row: 0,
        col: 1,
        relicId: 'lingbo_scroll',
        gambits: [{ skillId: 'nianhua_finger', cond1: 'any', cond2: 'any', enabled: true }],
      },
      {
        heroId: 'guojing',
        row: 0,
        col: 0,
        gambits: [{ skillId: 'kanglong', cond1: 'any', cond2: 'any', enabled: true }],
      },
    ],
    [
      {
        heroId: 'zhangwuji',
        row: 0,
        col: 1,
        scale: 1.6,
        gambits: [
          { skillId: 'qiankun', cond1: 'any', cond2: 'any', enabled: true },
          { skillId: 'jiuyang_heal', cond1: 'any', cond2: 'any', enabled: true },
        ],
      },
    ],
    { seed: 2301, maxRounds: 1 }
  );
  const sealIdx = sealRes.events.findIndex((e) => e.type === 'debuff_apply' && e.debuff === 'seal');
  const sealEvt = sealRes.events[sealIdx];
  assert.ok(sealEvt, 'nianhua_finger must inflict seal');
  assert.ok(sealEvt.targetState.debuffs.includes('seal'), 'seal must appear in snapshot debuffs');
  assert.ok(sealRes.stats.seals >= 1, 'stats.seals must be tracked');
  const eventsAfterSeal = sealRes.events.slice(sealIdx + 1);
  assert.ok(
    eventsAfterSeal.some((e) => e.type === 'attack_hit' && e.actorUid === 'player_0_0_guojing'),
    'Guo Jing should strike sealed Zhang Wuji after nianhua_finger'
  );
  assert.ok(
    !eventsAfterSeal.some((e) => e.type === 'reflect' && e.skillId === 'qiankun'),
    'seal must block qiankun PP reflect reaction after being sealed'
  );
  assert.ok(
    !eventsAfterSeal.some((e) => e.type === 'heal' && e.skillId === 'jiuyang_heal'),
    'seal must block round_end PP passive jiuyang_heal'
  );

  // Sweeping Monk: jingang_palm shatters shield (clearShield: true) without suffering barrier mitigation
  const shieldIntact = simulateBattle(
    [{ heroId: 'chenglingsu', row: 0, col: 1, scale: 1.5, gambits: [] }],
    [{ heroId: 'saodiseng', row: 0, col: 1, gambits: [{ skillId: 'jingang_palm', cond1: 'any', cond2: 'any', enabled: true }] }],
    { seed: 2302, maxRounds: 1, playerBoons: ['boon_shield'] }
  );
  const noShield = simulateBattle(
    [{ heroId: 'chenglingsu', row: 0, col: 1, scale: 1.5, gambits: [] }],
    [{ heroId: 'saodiseng', row: 0, col: 1, gambits: [{ skillId: 'jingang_palm', cond1: 'any', cond2: 'any', enabled: true }] }],
    { seed: 2302, maxRounds: 1, playerBoons: [] }
  );
  const jgHitShielded = shieldIntact.events.find((e) => e.type === 'attack_hit' && e.skillId === 'jingang_palm');
  const jgHitPlain = noShield.events.find((e) => e.type === 'attack_hit' && e.skillId === 'jingang_palm');
  assert.equal(shieldIntact.initialUnits[0].shielded, true, 'Target should begin shielded');
  assert.ok(jgHitShielded && jgHitShielded.targetState.shielded === false, 'jingang_palm clears barrier');
  assert.equal(jgHitShielded.amount, jgHitPlain.amount, 'clearShield shatters barrier before damage mitigation');

  // Sweeping Monk: sanchi_wall intercepts MAG attack for ally & cleanses self
  const wallRes = simulateBattle(
    [
      {
        heroId: 'saodiseng',
        row: 0,
        col: 1,
        gambits: [{ skillId: 'sanchi_wall', cond1: 'any', cond2: 'any', enabled: true }],
      },
      { heroId: 'chenglingsu', row: 1, col: 1, gambits: [] },
    ],
    [
      {
        heroId: 'dongfang',
        row: 1,
        col: 1,
        gambits: [{ skillId: 'guimei_steal', cond1: 'target_back_row', cond2: 'any', enabled: true }],
      },
    ],
    { seed: 2303, maxRounds: 1, enemyStratagem: 'toxic_smoke' }
  );
  assert.ok(
    wallRes.events.some((e) => e.type === 'cover_intercept' && e.skillId === 'sanchi_wall'),
    'sanchi_wall should intercept MAG attack aimed at ally'
  );
  assert.ok(
    wallRes.events.some((e) => e.type === 'cleanse' && e.skillId === 'sanchi_wall'),
    'sanchi_wall should cleanse self debuffs when intercepting'
  );

  // Sweeping Monk: foguang_revive revives a fallen ally once at 45% HP, then heals living ally on later round
  const revRes = simulateBattle(
    [
      {
        heroId: 'saodiseng',
        row: 0,
        col: 1,
        relicId: 'xixing_jade',
        gambits: [{ skillId: 'foguang_revive', cond1: 'any', cond2: 'any', enabled: true }],
      },
      { heroId: 'chenglingsu', row: 1, col: 1, scale: 0.25, gambits: [] },
    ],
    [
      {
        heroId: 'dongfang',
        row: 1,
        col: 1,
        scale: 2.0,
        gambits: [{ skillId: 'guimei_steal', cond1: 'target_back_row', cond2: 'any', enabled: true }],
      },
    ],
    { seed: 2304, maxRounds: 2 }
  );
  const revEvts = revRes.events.filter((e) => e.type === 'unit_revived' && e.skillId === 'foguang_revive');
  assert.equal(revEvts.length, 1, 'foguang_revive should revive fallen ally once per battle');
  assert.equal(revRes.stats.revives, 1, 'stats.revives should equal 1');
  assert.equal(revEvts[0].targetUid, 'player_1_1_chenglingsu');
  assert.equal(revEvts[0].targetState.alive, true, 'Revived ally snapshot must be alive');
  assert.equal(
    revEvts[0].amount,
    Math.max(1, Math.round(revEvts[0].targetState.maxHp * 0.45)),
    'Revived HP must match 45% maxHp'
  );

  // Feng Qingyang: poqi_sword scales with target PP & drains 1 PP (without adding PP to caster)
  const poqiHighPp = simulateBattle(
    [{ heroId: 'fengqingyang', row: 0, col: 1, gambits: [{ skillId: 'poqi_sword', cond1: 'any', cond2: 'any', enabled: true }] }],
    [{ heroId: 'guojing', row: 0, col: 1, scale: 1.8, relicId: 'xixing_jade', gambits: [] }],
    { seed: 2305, maxRounds: 1 }
  );
  const poqiBasePp = simulateBattle(
    [{ heroId: 'fengqingyang', row: 0, col: 1, gambits: [{ skillId: 'poqi_sword', cond1: 'any', cond2: 'any', enabled: true }] }],
    [{ heroId: 'guojing', row: 0, col: 1, scale: 1.8, gambits: [] }],
    { seed: 2305, maxRounds: 1 }
  );
  const hitHigh = poqiHighPp.events.find((e) => e.type === 'attack_hit' && e.skillId === 'poqi_sword');
  const hitBase = poqiBasePp.events.find((e) => e.type === 'attack_hit' && e.skillId === 'poqi_sword');
  assert.ok(hitHigh.amount > hitBase.amount, 'poqi_sword deals +25% bonus damage per target PP');
  assert.ok(
    poqiBasePp.events.some((e) => e.type === 'steal_pp' && e.skillId === 'poqi_sword' && e.amount === 1),
    'poqi_sword drains 1 PP from target'
  );
  assert.equal(poqiBasePp.finalUnits.find((u) => u.heroId === 'guojing').pp, 1);
  assert.equal(poqiBasePp.finalUnits.find((u) => u.heroId === 'fengqingyang').pp, 2, 'drainPp removes target PP without adding to caster');

  // Feng Qingyang: wuzhao_sweep crit refunds +1 AP; jianyi_mentor grants truestrike to same row; jianqi_pursuit pursues
  const fqySweepRes = simulateBattle(
    [
      {
        heroId: 'fengqingyang',
        row: 0,
        col: 0,
        relicId: 'yitian_tassel',
        gambits: [
          { skillId: 'jianyi_mentor', cond1: 'round_1', cond2: 'any', enabled: true },
          { skillId: 'jianqi_pursuit', cond1: 'any', cond2: 'any', enabled: true },
          { skillId: 'wuzhao_sweep', cond1: 'any', cond2: 'any', enabled: true },
        ],
      },
      {
        heroId: 'guojing',
        row: 0,
        col: 1,
        gambits: [{ skillId: 'kanglong', cond1: 'any', cond2: 'any', enabled: true }],
      },
    ],
    [
      { heroId: 'dongfang', row: 0, col: 0, scale: 1.6, gambits: [{ skillId: 'meiying', cond1: 'any', cond2: 'any', enabled: true }] },
      { heroId: 'guojing', row: 0, col: 2, scale: 1.8, gambits: [] },
    ],
    { seed: 2306, maxRounds: 1 }
  );
  assert.ok(
    fqySweepRes.events.some((e) => e.type === 'refund_ap' && e.skillId === 'wuzhao_sweep' && e.amount === 1),
    'wuzhao_sweep should refund +1 AP on crit'
  );
  const gjSnap = fqySweepRes.finalUnits.find((u) => u.side === 'player' && u.heroId === 'guojing');
  assert.equal(gjSnap.buffs.truestrike, true, 'jianyi_mentor should grant same-row ally truestrike');
  assert.ok(
    !fqySweepRes.events.some((e) => e.type === 'evade' && e.passive === 'meiying'),
    'rowBuff.truestrike should allow same-row allies to bypass meiying'
  );
  assert.ok(
    fqySweepRes.events.some((e) => e.type === 'pursuit' && e.skillId === 'jianqi_pursuit'),
    'jianqi_pursuit should pursue after ally active attack'
  );

  // Zhou Botong: hubo_double (2 hits), kongming_fist (bonusVsHigherAtk), kongming_dodge (+1 AP max 2), wantong_taunt (cover + blind)
  const zbtOffRes = simulateBattle(
    [
      {
        heroId: 'zhoubotong',
        row: 0,
        col: 1,
        gambits: [{ skillId: 'hubo_double', cond1: 'any', cond2: 'any', enabled: true }],
      },
    ],
    [{ heroId: 'guojing', row: 0, col: 1, scale: 1.8, gambits: [] }],
    { seed: 2307, maxRounds: 1 }
  );
  const huboHits = zbtOffRes.events.filter((e) => e.type === 'attack_hit' && e.skillId === 'hubo_double');
  assert.equal(huboHits.length, 2, 'hubo_double should strike twice');

  const kmStrong = simulateBattle(
    [{ heroId: 'zhoubotong', row: 0, col: 1, gambits: [{ skillId: 'kongming_fist', cond1: 'any', cond2: 'any', enabled: true }] }],
    [{ heroId: 'yangguo', row: 0, col: 1, scale: 1.2, gambits: [] }],
    { seed: 2308, maxRounds: 1 }
  ).events.find((e) => e.type === 'attack_hit' && e.skillId === 'kongming_fist');
  const kmWeak = simulateBattle(
    [{ heroId: 'zhoubotong', row: 0, col: 1, gambits: [{ skillId: 'kongming_fist', cond1: 'any', cond2: 'any', enabled: true }] }],
    [{ heroId: 'yangguo', row: 0, col: 1, scale: 0.7, gambits: [] }],
    { seed: 2308, maxRounds: 1 }
  ).events.find((e) => e.type === 'attack_hit' && e.skillId === 'kongming_fist');
  assert.ok(kmStrong && kmWeak && kmStrong.amount > kmWeak.amount, 'kongming_fist deals bonus damage vs higher-ATK targets');

  const zbtDefRes = simulateBattle(
    [
      {
        heroId: 'zhoubotong',
        row: 0,
        col: 1,
        gambits: [{ skillId: 'kongming_dodge', cond1: 'any', cond2: 'any', enabled: true }],
      },
    ],
    [
      {
        heroId: 'linghuchong',
        row: 0,
        col: 1,
        gambits: [{ skillId: 'dugu_pojian', cond1: 'any', cond2: 'any', enabled: true }],
      },
    ],
    { seed: 2309, maxRounds: 1 }
  );
  assert.ok(
    zbtDefRes.events.some((e) => e.type === 'refund_ap' && e.skillId === 'kongming_dodge' && e.amount === 1),
    'kongming_dodge should mitigate damage and grant +1 AP'
  );

  const tauntRes = simulateBattle(
    [
      {
        heroId: 'zhoubotong',
        row: 0,
        col: 1,
        gambits: [{ skillId: 'wantong_taunt', cond1: 'ally_back_row', cond2: 'any', enabled: true }],
      },
      { heroId: 'chenglingsu', row: 1, col: 1, gambits: [] },
    ],
    [
      {
        heroId: 'huangrong',
        row: 1,
        col: 1,
        gambits: [{ skillId: 'luoying', cond1: 'target_back_row', cond2: 'any', enabled: true }],
      },
    ],
    { seed: 2310, maxRounds: 1 }
  );
  assert.ok(
    tauntRes.events.some((e) => e.type === 'cover_intercept' && e.skillId === 'wantong_taunt'),
    'wantong_taunt should intercept physical blow for back-row ally'
  );
  assert.ok(
    tauntRes.events.some((e) => e.type === 'debuff_apply' && e.skillId === 'wantong_taunt' && e.debuff === 'blind'),
    'wantong_taunt should inflict blind on attacker'
  );
});

// ── 24. Kuang-Zhan 4.0 Bonds (9 total), Relics (14 total), and Matchup Analyzer 4.0 Counters ──
test('24. Kuang-Zhan 4.0 Bonds (jianzong, shaolin, quanzhen), Relics (yijin_jing, dugu_sword_manual), and 4.0 matchups', () => {
  assert.equal(BONDS.length, 9, 'Total bonds should be 9');
  assert.equal(Object.keys(RELICS).length, 14, 'Total relics should be 14');

  const newBonds = [
    ['jianzong', 'ult_jianzong', 'linghuchong', 'fengqingyang'],
    ['shaolin', 'ult_shaolin', 'qiaofeng', 'saodiseng'],
    ['quanzhen', 'ult_quanzhen', 'guojing', 'zhoubotong'],
  ];
  for (const [bondId, ultId, heroA, heroB] of newBonds) {
    const res = simulateBattle(
      [
        { heroId: heroA, row: 0, col: 0 },
        { heroId: heroB, row: 0, col: 2 },
      ],
      [
        { heroId: 'guojing', row: 0, col: 1, scale: 1.8, gambits: [] },
        { heroId: 'chenglingsu', row: 1, col: 1, scale: 1.8, gambits: [] },
      ],
      { seed: 2401, maxRounds: 2 }
    );
    const ultEvts = res.events.filter((e) => e.type === 'bond_ultimate' && e.bondId === bondId);
    assert.equal(ultEvts.length, 1, `New Bond Ultimate ${bondId} must trigger once`);
    assert.equal(ultEvts[0].skillId, ultId);
    if (bondId === 'jianzong') {
      assert.ok(
        res.events.some((e) => e.type === 'refund_ap' && e.skillId === 'ult_jianzong'),
        'ult_jianzong should grant AP surge to partners'
      );
    }
    if (bondId === 'shaolin') {
      assert.ok(
        res.events.some((e) => e.type === 'buff_apply' && e.skillId === 'ult_shaolin'),
        'ult_shaolin should shield all allies'
      );
    }
    if (bondId === 'quanzhen') {
      const hits = res.events.filter((e) => e.type === 'attack_hit' && e.skillId === 'ult_quanzhen');
      assert.ok(hits.length >= 2, 'ult_quanzhen should deal 2-hit burst');
    }
  }

  // Relic: yijin_jing (+12 MDEF, roundEndHealPct 12%, roundEndCleanse)
  const yjUnit = instantiateSquad([{ heroId: 'guojing', row: 0, col: 1, relicId: 'yijin_jing' }], 'player')[0];
  assert.equal(yjUnit.mdef, HEROES.guojing.stats.mdef + 12);
  const yjRes = simulateBattle(
    [{ heroId: 'guojing', row: 0, col: 1, relicId: 'yijin_jing', gambits: [] }],
    [{ heroId: 'weixiaobao', row: 1, col: 1, gambits: [{ skillId: 'lime_cloud', cond1: 'any', cond2: 'any', enabled: true }] }],
    { seed: 2402, maxRounds: 1 }
  );
  assert.ok(yjRes.events.some((e) => e.type === 'heal' && e.skillId === 'yijin_jing'), 'yijin_jing heals at round end');
  assert.ok(yjRes.events.some((e) => e.type === 'cleanse' && e.skillId === 'yijin_jing'), 'yijin_jing cleanses self at round end');
  assert.deepEqual(yjRes.finalUnits.find((u) => u.heroId === 'guojing').debuffs, []);

  // Relic: dugu_sword_manual (+14 CRIT, ignoreDefPct 20%, x1.25 vs phantom/aerial)
  const duguUnit = instantiateSquad([{ heroId: 'guojing', row: 0, col: 1, relicId: 'dugu_sword_manual' }], 'player')[0];
  assert.equal(duguUnit.crit, HEROES.guojing.stats.crit + 14);
  const duguHit = simulateBattle(
    [{ heroId: 'fengqingyang', row: 0, col: 1, relicId: 'dugu_sword_manual', gambits: [{ skillId: 'poqi_sword', cond1: 'any', cond2: 'any', enabled: true }] }],
    [{ heroId: 'dongfang', row: 0, col: 1, scale: 1.8, gambits: [] }],
    { seed: 2403, maxRounds: 1 }
  ).events.find((e) => e.type === 'attack_hit' && e.skillId === 'poqi_sword');
  const plainHit = simulateBattle(
    [{ heroId: 'fengqingyang', row: 0, col: 1, gambits: [{ skillId: 'poqi_sword', cond1: 'any', cond2: 'any', enabled: true }] }],
    [{ heroId: 'dongfang', row: 0, col: 1, scale: 1.8, gambits: [] }],
    { seed: 2403, maxRounds: 1 }
  ).events.find((e) => e.type === 'attack_hit' && e.skillId === 'poqi_sword');
  assert.ok(duguHit.amount > plainHit.amount, 'dugu_sword_manual increases damage vs phantom/aerial');

  // Matchup analyzer recognizes seal, poqi_sword, and dugu_sword_manual counters
  const mRes = analyzeTacticalMatchups(
    [
      { heroId: 'saodiseng', row: 0, col: 1 },
      { heroId: 'fengqingyang', row: 0, col: 0, relicId: 'dugu_sword_manual' },
    ],
    [
      { heroId: 'zhangwuji', row: 0, col: 1 },
      { heroId: 'dongfang', row: 1, col: 1 },
    ]
  );
  assert.ok(
    mRes.arcs.some((a) => a.kind === 'counter' && a.fromHeroId === 'saodiseng' && a.reasonZh.includes('封穴')),
    'Matchup analyzer detects Sweeping Monk seal counter vs high-PP enemy'
  );
  assert.ok(
    mRes.arcs.some((a) => a.kind === 'counter' && a.fromHeroId === 'fengqingyang' && a.reasonZh.includes('破氣')),
    'Matchup analyzer detects Feng Qingyang poqi_sword counter vs high-PP enemy'
  );
  const duguMatch = analyzeTacticalMatchups(
    [{ heroId: 'guojing', row: 0, col: 1, relicId: 'dugu_sword_manual' }],
    [{ heroId: 'xiaolongnv', row: 0, col: 1 }]
  );
  assert.ok(
    duguMatch.arcs.some((a) => a.kind === 'counter' && a.fromHeroId === 'guojing' && a.reasonZh.includes('獨孤劍譜')),
    'Matchup analyzer detects dugu_sword_manual counter vs aerial/phantom'
  );
});

// ── 25. Campaign Stages 9-10, legends_15_clash Sandbox Preset, and Puzzles 7-8 Mechanics ──
test('25. Stages 9-10 unlock all 15 heroes + relics, legends_15_clash preset, and Puzzles 7-8 trigger seal/revive', () => {
  assert.equal(CAMPAIGN_STAGES[8].id, 'stage_9');
  assert.equal(CAMPAIGN_STAGES[8].unlockRecruit, 'saodiseng');
  assert.equal(CAMPAIGN_STAGES[8].unlockRecruit2, 'fengqingyang');
  assert.equal(CAMPAIGN_STAGES[8].rewardRelic, 'yijin_jing');
  assert.equal(CAMPAIGN_STAGES[9].id, 'stage_10');
  assert.equal(CAMPAIGN_STAGES[9].isBoss, true);
  assert.equal(CAMPAIGN_STAGES[9].unlockRecruit, 'zhoubotong');
  assert.equal(CAMPAIGN_STAGES[9].rewardRelic, 'dugu_sword_manual');

  let state = createInitialCampaign();
  for (let i = 0; i < CAMPAIGN_STAGES.length; i += 1) {
    state = applyStageVictory(state, i);
  }
  assert.equal(state.unlockedHeroes.length, 15);
  assert.ok(state.relicInventory.includes('yijin_jing'));
  assert.ok(state.relicInventory.includes('dugu_sword_manual'));

  // legends_15_clash 6v6 Sandbox Preset
  const clash = createSandboxPreset('legends_15_clash');
  assert.equal(clash.presetId, 'legends_15_clash');
  assert.equal(clash.arenaId, 'huashan');
  assert.equal(clash.playerPlacements.length, 6);
  assert.equal(clash.enemyPlacements.length, 6);
  assert.deepEqual(
    clash.playerPlacements.map((p) => p.heroId).sort(),
    ['fengqingyang', 'guojing', 'linghuchong', 'qiaofeng', 'saodiseng', 'zhoubotong']
  );
  assert.deepEqual(
    clash.enemyPlacements.map((p) => p.heroId).sort(),
    ['dongfang', 'duanyu', 'xiaolongnv', 'yangguo', 'zhangsanfeng', 'zhangwuji']
  );
  const clashRes = simulateBattle(clash.playerPlacements, clash.enemyPlacements, { seed: clash.seed });
  assert.ok(clashRes.stats.bondUltimates >= 2, 'legends_15_clash should unleash multiple Bond Ultimates');

  // Verify puzzle_seal uses seal and puzzle_revive triggers foguang_revive in their solutions
  const pSeal = getPuzzle('puzzle_seal');
  const pSealSol = simulateBattle(
    [
      { ...pSeal.playerInitial[0], row: 0, col: 1, gambits: cloneDefaultGambits('saodiseng') },
      { ...pSeal.playerInitial[1], row: 0, col: 0, gambits: cloneDefaultGambits('fengqingyang') },
      { ...pSeal.playerInitial[2], row: 0, col: 2, gambits: cloneDefaultGambits('zhoubotong') },
    ],
    pSeal.enemies,
    { seed: pSeal.seed }
  );
  assert.equal(pSealSol.winner, 'player');
  assert.ok(pSealSol.stats.seals >= 1, 'puzzle_seal solution should apply seal');

  const pRev = getPuzzle('puzzle_revive');
  const pRevSol = simulateBattle(
    [
      { ...pRev.playerInitial[0], row: 0, col: 1, gambits: cloneDefaultGambits('saodiseng') },
      { ...pRev.playerInitial[1], row: 0, col: 0, gambits: cloneDefaultGambits('qiaofeng') },
      { ...pRev.playerInitial[2], row: 0, col: 2, gambits: cloneDefaultGambits('fengqingyang') },
    ],
    pRev.enemies,
    { seed: pRev.seed }
  );
  assert.equal(pRevSol.winner, 'player');
  assert.equal(pRevSol.stats.revives, 1, 'puzzle_revive solution should trigger foguang_revive');
});

// ── 26. Squad Loadout Slots (saveLoadoutSlot / applyLoadoutSlot) & recommendBestSquadSetup ──
test('26. Squad Loadouts (save/apply) & recommendBestSquadSetup deterministic fast optimizer', () => {
  let state = createInitialCampaign();
  assert.deepEqual(state.loadouts, [null, null, null]);

  // Unlock all heroes and configure a custom squad + formation + stratagem
  for (let i = 0; i < CAMPAIGN_STAGES.length; i += 1) {
    state = applyStageVictory(state, i);
  }
  state = setFormation(state, 'dipper');
  state = setStratagem(state, 'first_strike');
  state = placeHeroInSquad(state, 'saodiseng', 0, 2, 6);
  state = placeHeroInSquad(state, 'fengqingyang', 1, 0, 6);
  state = saveLoadoutSlot(state, 0);
  assert.ok(state.loadouts[0], 'Slot 0 should be populated');
  assert.equal(state.loadouts[0].formationId, 'dipper');
  assert.equal(state.loadouts[0].stratagemId, 'first_strike');
  assert.equal(state.loadouts[0].squad.length, 5);
  assert.ok(state.loadouts[0].labelZh.length > 0 && state.loadouts[0].labelEn.length > 0);

  // Upgrade hero tier & relic AFTER saving loadout, switch squad/formation, then applyLoadoutSlot
  state.gold = 999;
  state = promoteHero(state, 'saodiseng');
  state = equipRelic(state, 'saodiseng', 'yijin_jing');
  state = setFormation(state, 'none');
  state = setStratagem(state, 'none');
  state = removeHeroFromSquad(state, 0, 2);
  assert.ok(!state.squad.some((u) => u.heroId === 'saodiseng'));

  const restored = applyLoadoutSlot(state, 0, 6);
  assert.equal(restored.formationId, 'dipper');
  assert.equal(restored.stratagemId, 'first_strike');
  const sdsRestored = restored.squad.find((u) => u.heroId === 'saodiseng');
  assert.ok(sdsRestored, 'Sweeping Monk should be restored by loadout slot 0');
  assert.equal(sdsRestored.tier, 2, 'Restored loadout preserves latest hero Tier');
  assert.equal(sdsRestored.relicId, 'yijin_jing', 'Restored loadout preserves latest equipped relic');

  // Respect maxSquad cap when applying a 5-hero loadout into a 3-hero stage
  const capped = applyLoadoutSlot(state, 0, 3);
  assert.equal(capped.squad.length, 3, 'applyLoadoutSlot must respect maxSquad cap');

  // Invalid / empty slot is a clean no-op
  assert.equal(applyLoadoutSlot(state, 2, 6), state);
  assert.equal(saveLoadoutSlot(state, 5), state);

  // recommendBestSquadSetup: deterministic, fast (< 40ms), valid grid, wins Stage 6 & Stage 9
  const stage6 = getStage(5);
  const enemies6 = getStageEnemyPlacements(stage6);
  const t0 = performance.now();
  const recA = recommendBestSquadSetup({
    unlockedHeroes: restored.unlockedHeroes,
    heroConfigs: restored.heroConfigs,
    enemyPlacements: enemies6,
    battleOptions: { seed: stage6.seed },
    maxSquad: stage6.maxSquad,
  });
  const elapsedMs = performance.now() - t0;
  const recB = recommendBestSquadSetup({
    unlockedHeroes: restored.unlockedHeroes,
    heroConfigs: restored.heroConfigs,
    enemyPlacements: enemies6,
    battleOptions: { seed: stage6.seed },
    maxSquad: stage6.maxSquad,
  });

  assert.deepEqual(recA, recB, 'recommendBestSquadSetup must be 100% deterministic');
  assert.equal(recA.squad.length, stage6.maxSquad);
  assert.equal(recA.preview.winner, 'player', 'Recommended setup should defeat Stage 6 cleanly');
  assert.ok(elapsedMs < 40, `recommendBestSquadSetup should run in < 40ms (took ${elapsedMs.toFixed(1)}ms)`);

  // Verify no duplicate heroes or grid slots in recommended squad
  const recHeroSet = new Set(recA.squad.map((u) => u.heroId));
  const recSlotSet = new Set(recA.squad.map((u) => `${u.row},${u.col}`));
  assert.equal(recHeroSet.size, recA.squad.length);
  assert.equal(recSlotSet.size, recA.squad.length);
});

console.log(`\nAll ${passed} checks passed.`);
