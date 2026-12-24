// Pure tactical matchup analyzer for Kuang-Zhan 3D prep phase.
// Computes counter arcs, enemy threats, column-pierce warnings, and ally Bond arcs.

import { BONDS, HEROES, RELICS, SKILLS } from '../data/roster.js';

function heroActiveSkills(unit) {
  const h = HEROES[unit.heroId];
  if (!h) return [];
  const enabledIds = Array.isArray(unit.gambits) && unit.gambits.length
    ? unit.gambits.filter((g) => g.enabled !== false).map((g) => g.skillId)
    : h.skills;
  const ids = enabledIds.length ? enabledIds : h.skills;
  return ids.map((id) => SKILLS[id]).filter((s) => s && s.kind === 'active');
}

function canReach(skill, targetRow, hasTargetFront) {
  if (!skill) return false;
  if (skill.reach === 'ranged' || skill.reach === 'aerial') return true;
  if (skill.reach === 'melee') return targetRow === 0 || !hasTargetFront;
  return false;
}

function getEffectiveDefenderPp(defender, defHero) {
  let pp = defHero.stats?.pp || 0;
  const relic = defender.relicId ? RELICS[defender.relicId] : null;
  if (relic?.bonus?.pp) pp += relic.bonus.pp;
  return pp;
}

function findCounterReason(attacker, defender, hasDefFront) {
  const defHero = HEROES[defender.heroId];
  if (!defHero) return null;
  const defTags = new Set(defHero.tags || []);
  const defPp = getEffectiveDefenderPp(defender, defHero);
  const skills = heroActiveSkills(attacker);
  let best = null;
  const consider = (candidate) => {
    if (!best || candidate.score > best.score) best = candidate;
  };

  for (const sk of skills) {
    if (!canReach(sk, defender.row, hasDefFront)) continue;
    if (sk.bonusVsTag) {
      for (const [tag, mult] of Object.entries(sk.bonusVsTag)) {
        if (mult >= 1.3 && defTags.has(tag)) {
          consider({
            score: mult * 10,
            reasonZh: `${sk.zh} 剋制`,
            reasonEn: `${sk.en} counters`,
          });
        }
      }
    }
    if (sk.debuff === 'seal' && defPp >= 2) {
      consider({
        score: 16,
        reasonZh: `${sk.zh} 封穴斷被動`,
        reasonEn: `${sk.en} seals high-PP passives`,
      });
    }
    if ((sk.targetPpBonusPct || sk.drainPp) && defPp >= 2) {
      consider({
        score: 15,
        reasonZh: `${sk.zh} 破氣削內勁`,
        reasonEn: `${sk.en} punishes & drains PP`,
      });
    }
    if (sk.truestrike && (defTags.has('phantom') || defTags.has('aerial'))) {
      consider({
        score: 14,
        reasonZh: `${sk.zh} 必中破閃`,
        reasonEn: `${sk.en} pierces evasion`,
      });
    }
    if (sk.damageType === 'mag' && defTags.has('heavy')) {
      consider({
        score: 12,
        reasonZh: `${sk.zh} 內勁破甲`,
        reasonEn: `${sk.en} pierces heavy armor`,
      });
    }
  }

  const attackerRelic = attacker.relicId ? RELICS[attacker.relicId] : null;
  if (
    attackerRelic?.bonus?.bonusVsPhantomAerial &&
    (defTags.has('phantom') || defTags.has('aerial')) &&
    skills.some((sk) => canReach(sk, defender.row, hasDefFront))
  ) {
    consider({
      score: 15.5,
      reasonZh: `${attackerRelic.zh} 剋制輕功鬼魅`,
      reasonEn: `${attackerRelic.en} counters Phantom/Aerial`,
    });
  }

  return best;
}

/**
 * Analyze deployed 3x2 squads and emit visual 3D matchup arcs + concise insights.
 */
export function analyzeTacticalMatchups(playerPlacements = [], enemyPlacements = [], options = {}) {
  const selectedHeroId = options.selectedHeroId || null;
  const hasEnemyFront = enemyPlacements.some((u) => u.row === 0);
  const hasPlayerFront = playerPlacements.some((u) => u.row === 0);

  const rawArcs = [];
  const insights = [];

  // 1. Ally Bond Resonance Arcs (Imperial Gold)
  const playerById = new Map(playerPlacements.map((u) => [u.heroId, u]));
  for (const bond of BONDS) {
    const [aId, bId] = bond.heroes;
    const uA = playerById.get(aId);
    const uB = playerById.get(bId);
    if (uA && uB) {
      rawArcs.push({
        id: `bond_${bond.id}`,
        kind: 'bond',
        priority: 85,
        fromSide: 'player',
        fromRow: uA.row,
        fromCol: uA.col,
        toSide: 'player',
        toRow: uB.row,
        toCol: uB.col,
        fromHeroId: uA.heroId,
        toHeroId: uB.heroId,
        reasonZh: `羈絆「${bond.zh}」合體奧義`,
        reasonEn: `Bond "${bond.en}" Ultimate`,
      });
    }
  }

  // 2. Column-Pierce Threat Warnings (Enemy Yang Guo vs stacked player column!)
  const enemyColumnPiercers = enemyPlacements.filter((e) =>
    heroActiveSkills(e).some((sk) => sk.pattern === 'column')
  );
  if (enemyColumnPiercers.length > 0) {
    for (let col = 0; col < 3; col++) {
      const front = playerPlacements.find((u) => u.row === 0 && u.col === col);
      const back = playerPlacements.find((u) => u.row === 1 && u.col === col);
      if (front && back) {
        const piercer = enemyColumnPiercers[0];
        rawArcs.push({
          id: `colwarn_${piercer.heroId}_${col}`,
          kind: 'column_warn',
          priority: 100,
          fromSide: 'enemy',
          fromRow: piercer.row,
          fromCol: piercer.col,
          toSide: 'player',
          toRow: back.row,
          toCol: back.col,
          fromHeroId: piercer.heroId,
          toHeroId: back.heroId,
          reasonZh: `縱列貫穿警告（第 ${col + 1} 列前後重疊）`,
          reasonEn: `Column Pierce warning (Col ${col + 1} stacked)`,
        });
        insights.push({
          tone: 'warn',
          heroId: back.heroId,
          zh: `⚠ 敵方重劍將貫穿第 ${col + 1} 列（${HEROES[front.heroId]?.zh}＋${HEROES[back.heroId]?.zh}），建議錯開縱列！`,
          en: `⚠ Enemy column pierce threatens stacked Col ${col + 1} (${HEROES[front.heroId]?.en} + ${HEROES[back.heroId]?.en})!`,
        });
      }
    }
  }

  // 3. Player Counters Enemy (Emerald Jade)
  for (const p of playerPlacements) {
    let best = null;
    for (const e of enemyPlacements) {
      const hit = findCounterReason(p, e, hasEnemyFront);
      if (hit && (!best || hit.score > best.score)) {
        best = { ...hit, enemy: e };
      }
    }
    if (best) {
      rawArcs.push({
        id: `cnt_${p.heroId}_${best.enemy.heroId}_${best.enemy.row}_${best.enemy.col}`,
        kind: 'counter',
        priority: 60 + best.score,
        fromSide: 'player',
        fromRow: p.row,
        fromCol: p.col,
        toSide: 'enemy',
        toRow: best.enemy.row,
        toCol: best.enemy.col,
        fromHeroId: p.heroId,
        toHeroId: best.enemy.heroId,
        reasonZh: best.reasonZh,
        reasonEn: best.reasonEn,
      });
      if (selectedHeroId === p.heroId) {
        const pName = HEROES[p.heroId]?.zh || p.heroId;
        const eName = best.enemy.aliasZh || HEROES[best.enemy.heroId]?.zh || best.enemy.heroId;
        const pEn = HEROES[p.heroId]?.en || p.heroId;
        const eEn = best.enemy.aliasEn || HEROES[best.enemy.heroId]?.en || best.enemy.heroId;
        insights.unshift({
          tone: 'good',
          heroId: p.heroId,
          zh: `↗ ${pName} 剋制 ${eName}（${best.reasonZh}）`,
          en: `↗ ${pEn} counters ${eEn} (${best.reasonEn})`,
        });
      }
    }
  }

  // 4. Enemy Threatens Player (Crimson Scarlet)
  for (const e of enemyPlacements) {
    let best = null;
    for (const p of playerPlacements) {
      const hit = findCounterReason(e, p, hasPlayerFront);
      if (hit && (!best || hit.score > best.score)) {
        best = { ...hit, player: p };
      }
    }
    if (best) {
      rawArcs.push({
        id: `thr_${e.heroId}_${e.row}_${e.col}_${best.player.heroId}`,
        kind: 'threat',
        priority: 55 + best.score,
        fromSide: 'enemy',
        fromRow: e.row,
        fromCol: e.col,
        toSide: 'player',
        toRow: best.player.row,
        toCol: best.player.col,
        fromHeroId: e.heroId,
        toHeroId: best.player.heroId,
        reasonZh: best.reasonZh,
        reasonEn: best.reasonEn,
      });
      if (selectedHeroId === best.player.heroId) {
        const pName = HEROES[best.player.heroId]?.zh || best.player.heroId;
        const eName = e.aliasZh || HEROES[e.heroId]?.zh || e.heroId;
        const pEn = HEROES[best.player.heroId]?.en || best.player.heroId;
        const eEn = e.aliasEn || HEROES[e.heroId]?.en || e.heroId;
        insights.push({
          tone: 'warn',
          heroId: best.player.heroId,
          zh: `↘ 小心！${eName} 剋制 ${pName}（${best.reasonZh}）`,
          en: `↘ Watch out! ${eEn} threatens ${pEn} (${best.reasonEn})`,
        });
      }
    }
  }

  // Filter cleanly: if a hero is selected, focus on arcs touching that hero (+ keep column warnings)
  rawArcs.sort((a, b) => b.priority - a.priority);
  let filtered = rawArcs;
  if (selectedHeroId) {
    const touching = rawArcs.filter(
      (a) =>
        (a.fromSide === 'player' && a.fromHeroId === selectedHeroId)
        || (a.toSide === 'player' && a.toHeroId === selectedHeroId)
        || a.kind === 'column_warn'
    );
    if (touching.length > 0) filtered = touching;
  }

  const arcs = filtered.slice(0, 7).map((a) => ({
    ...a,
    emphasize: Boolean(
      selectedHeroId
      && ((a.fromSide === 'player' && a.fromHeroId === selectedHeroId)
        || (a.toSide === 'player' && a.toHeroId === selectedHeroId))
    ),
  }));

  return { arcs, insights };
}
