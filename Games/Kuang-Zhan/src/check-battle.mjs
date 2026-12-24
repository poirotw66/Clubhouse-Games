import assert from 'node:assert/strict';
import { HEROES, CAMPAIGN_STAGES, RELICS, cloneDefaultGambits } from './data/roster.js';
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
  placeHeroInSquad,
  removeHeroFromSquad,
  equipRelic,
  buyRelic,
  updateHeroGambits,
  resetHeroGambits,
  applyStageVictory,
  createSandboxPreset,
} from './engine/campaign.js';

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

  // All 8 campaign stages simulate cleanly
  assert.equal(CAMPAIGN_STAGES.length, 8);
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

  // All 3 sandbox presets valid & runnable
  for (const presetId of ['classic_3v3', 'legends_5v5', 'huashan_6v6']) {
    const preset = createSandboxPreset(presetId);
    assert.equal(preset.presetId, presetId);
    const res = simulateBattle(preset.playerPlacements, preset.enemyPlacements, { seed: preset.seed });
    assert.ok(['player', 'enemy', 'draw'].includes(res.winner));
    assert.ok(res.stats.totalActions > 0);
  }
});

console.log(`\nAll ${passed} checks passed.`);
