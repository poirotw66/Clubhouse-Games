// Pure deterministic combat & Gambit simulation engine for Kuang-Zhan (狂戰).
// Zero DOM or Three.js dependencies so previewBattle(), simulateBattle(), and Node tests match 100%.

import {
  HEROES,
  SKILLS,
  BONDS,
  RELICS,
  FORMATIONS,
  STRATAGEMS,
  PROMOTION_TIERS,
  TIER3_AP_ROLES,
  TOWER_MUTATORS,
  TOWER_BOONS,
  cloneDefaultGambits,
} from '../data/roster.js';

const DEBUFF_DURATION = 2;
const CRIT_MULTIPLIER = 1.5;

const TOWER_BOON_MAP = Object.freeze(Object.fromEntries(TOWER_BOONS.map((b) => [b.id, b])));

const DEBUFF_LABELS = Object.freeze({
  atkDown: { zh: '降攻', en: 'ATK Down' },
  initDown: { zh: '緩速', en: 'INIT Down' },
  defDown: { zh: '破甲', en: 'Armor Break' },
  burn: { zh: '灼燒', en: 'Burn' },
  poison: { zh: '中毒', en: 'Poison' },
  blind: { zh: '致盲', en: 'Blind' },
  seal: { zh: '封穴', en: 'Seal' },
});

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function roundStat(value) {
  return Math.max(1, Math.round(value));
}

export function createRng(seed = 1001) {
  let a = (Number(seed) >>> 0) || 1001;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function computeActiveBonds(placements = []) {
  const present = new Set(placements.filter(Boolean).map((p) => p.heroId));
  return BONDS.filter((bond) => bond.heroes.every((id) => present.has(id)));
}

function getEffectiveAtk(unit) {
  const buffMult = 1 + (unit.buffs.atkPct || 0);
  const debuffMult = unit.debuffs.atkDown > 0 ? 0.75 : 1;
  return Math.max(1, Math.round(unit.atk * buffMult * debuffMult));
}

function getEffectiveMag(unit) {
  return Math.max(1, Math.round(unit.mag));
}

function getEffectiveDef(unit) {
  const debuffMult = unit.debuffs.defDown > 0 ? 0.75 : 1;
  return Math.max(1, Math.round(unit.def * debuffMult));
}

function getEffectiveMdef(unit) {
  const debuffMult = unit.debuffs.defDown > 0 ? 0.75 : 1;
  return Math.max(1, Math.round(unit.mdef * debuffMult));
}

function getEffectiveInit(unit) {
  const penalty = unit.debuffs.initDown > 0 ? 7 : 0;
  return Math.max(1, Math.round(unit.init + (unit.buffs.init || 0) - penalty));
}

function getEffectiveAcc(unit) {
  const penalty = unit.debuffs.blind > 0 ? 35 : 0;
  return Math.max(0, Math.round(unit.acc + (unit.buffs.acc || 0) - penalty));
}

function getEffectiveEva(unit) {
  return Math.round(unit.eva + (unit.buffs.eva || 0));
}

function getEffectiveCrit(unit) {
  return Math.round(unit.crit + (unit.buffs.crit || 0));
}

export function buildUnitSnapshot(unit) {
  return {
    uid: unit.uid,
    side: unit.side,
    heroId: unit.heroId,
    tier: unit.tier || 1,
    row: unit.row,
    col: unit.col,
    aliasZh: unit.aliasZh,
    aliasEn: unit.aliasEn,
    relicId: unit.relicId ?? null,
    hp: Math.max(0, Math.round(unit.hp)),
    maxHp: Math.round(unit.maxHp),
    ap: unit.ap,
    maxAp: unit.maxAp,
    pp: unit.pp,
    maxPp: unit.maxPp,
    init: getEffectiveInit(unit),
    atk: getEffectiveAtk(unit),
    mag: getEffectiveMag(unit),
    def: getEffectiveDef(unit),
    mdef: getEffectiveMdef(unit),
    acc: getEffectiveAcc(unit),
    eva: getEffectiveEva(unit),
    crit: getEffectiveCrit(unit),
    alive: unit.alive,
    shielded: Boolean(unit.shieldMitigation > 0),
    debuffs: Object.entries(unit.debuffs)
      .filter(([, turns]) => turns > 0)
      .map(([id]) => id),
    buffs: {
      atkPct: Math.round((unit.buffs.atkPct || 0) * 100) / 100,
      init: unit.buffs.init || 0,
      crit: unit.buffs.crit || 0,
      eva: unit.buffs.eva || 0,
      acc: unit.buffs.acc || 0,
      truestrike: Boolean(unit.buffs.truestrike),
    },
  };
}

export function instantiateSquad(placements = [], side = 'player', squadOpts = {}) {
  const validPlacements = placements.filter(Boolean);
  const activeBonds = computeActiveBonds(validPlacements);

  const formationId =
    squadOpts.formationId && FORMATIONS[squadOpts.formationId] ? squadOpts.formationId : 'none';
  const formationEffects = FORMATIONS[formationId].effects || {};

  const mutatorId =
    squadOpts.mutatorId && TOWER_MUTATORS[squadOpts.mutatorId] ? squadOpts.mutatorId : 'calm';
  const mutatorEffects = TOWER_MUTATORS[mutatorId].effects || {};

  const boons = Array.isArray(squadOpts.boons) ? squadOpts.boons : [];

  const units = validPlacements.map((p) => {
    const hero = HEROES[p.heroId];
    if (!hero) {
      throw new Error(`Unknown heroId "${p.heroId}" in ${side} squad`);
    }
    const scale = Number.isFinite(p.scale) && p.scale > 0 ? p.scale : 1;
    const tier = Math.max(1, Math.min(3, Math.floor(p.tier || 1)));
    const promo = PROMOTION_TIERS[tier] || PROMOTION_TIERS[1];
    const statScale = scale * promo.statMult;
    const base = hero.stats;

    const row = p.row ?? hero.preferRow ?? 0;
    const col = p.col ?? 1;

    let maxHp = roundStat(base.hp * statScale);
    let atk = roundStat(base.atk * statScale);
    let mag = roundStat(base.mag * statScale);
    let def = roundStat(base.def * statScale);
    let mdef = roundStat(base.mdef * statScale);
    let init = Math.round(base.init);
    let acc = Math.round(base.acc);
    let eva = Math.round(base.eva);
    let crit = Math.round(base.crit);
    let maxAp = base.ap;
    let maxPp = base.pp;
    let shieldMitigation = 0;

    if (tier >= 3) {
      if (TIER3_AP_ROLES.has(hero.role)) {
        maxAp += 1;
      } else {
        maxPp += 1;
      }
    }

    const relic = p.relicId ? RELICS[p.relicId] : null;
    const relicProps = {
      thorns: 0,
      ignoreDef: 0,
      regen: 0,
      killHealPct: 0,
      chillOnHit: false,
      roundEndHealPct: 0,
      roundEndCleanse: false,
      bonusVsPhantomAerial: 1,
    };
    let relicHpPct = 0;
    if (relic?.bonus) {
      const b = relic.bonus;
      if (b.hp) maxHp += b.hp;
      if (b.atk) atk += b.atk;
      if (b.mag) mag += b.mag;
      if (b.def) def += b.def;
      if (b.mdef) mdef += b.mdef;
      if (b.init) init += b.init;
      if (b.acc) acc += b.acc;
      if (b.eva) eva += b.eva;
      if (b.crit) crit += b.crit;
      if (b.ap) maxAp += b.ap;
      if (b.pp) maxPp += b.pp;
      if (b.thorns) relicProps.thorns += b.thorns;
      if (b.ignoreDef) relicProps.ignoreDef += b.ignoreDef;
      if (b.ignoreDefPct) relicProps.ignoreDef += b.ignoreDefPct;
      if (b.regen) relicProps.regen += b.regen;
      if (b.hpPct) relicHpPct += b.hpPct;
      if (b.startShield) shieldMitigation = Math.max(shieldMitigation, b.startShield);
      if (b.killHealPct) relicProps.killHealPct += b.killHealPct;
      if (b.chillOnHit) relicProps.chillOnHit = true;
      if (b.roundEndHealPct) relicProps.roundEndHealPct += b.roundEndHealPct;
      if (b.roundEndCleanse) relicProps.roundEndCleanse = true;
      if (b.bonusVsPhantomAerial) {
        relicProps.bonusVsPhantomAerial = Math.max(
          relicProps.bonusVsPhantomAerial,
          b.bonusVsPhantomAerial
        );
      }
    }

    let hpPct = 0;
    let atkPct = 0;
    let magPct = 0;
    let defPct = 0;
    let mdefPct = 0;
    for (const bond of activeBonds) {
      if (!bond.heroes.includes(p.heroId)) continue;
      const b = bond.bonus;
      if (b.hpPct) hpPct += b.hpPct;
      if (b.atkPct) atkPct += b.atkPct;
      if (b.magPct) magPct += b.magPct;
      if (b.crit) crit += b.crit;
      if (b.init) init += b.init;
      if (b.mdef) mdef += b.mdef;
      if (b.def) def += b.def;
      if (b.acc) acc += b.acc;
      if (b.eva) eva += b.eva;
    }

    // Formation stance modifiers
    if (formationEffects.allDefPct) defPct += formationEffects.allDefPct;
    if (formationEffects.allMdefPct) mdefPct += formationEffects.allMdefPct;
    if (row === 0) {
      if (formationEffects.frontAtkPct) atkPct += formationEffects.frontAtkPct;
      if (formationEffects.frontMagPct) magPct += formationEffects.frontMagPct;
      if (formationEffects.frontCrit) crit += formationEffects.frontCrit;
      if (formationEffects.frontDefPct) defPct += formationEffects.frontDefPct;
      if (formationEffects.frontStartShield) {
        shieldMitigation = Math.max(shieldMitigation, formationEffects.frontStartShield);
      }
    } else if (row === 1) {
      if (formationEffects.backInit) init += formationEffects.backInit;
      if (formationEffects.backEva) eva += formationEffects.backEva;
      if (formationEffects.backAtkPct) atkPct += formationEffects.backAtkPct;
      if (formationEffects.backMagPct) magPct += formationEffects.backMagPct;
    }

    let chainDamagePct = formationEffects.chainDamagePct || 0;

    // Endless Tower stackable team boons
    for (const boonId of boons) {
      const boon = TOWER_BOON_MAP[boonId];
      if (!boon?.bonus) continue;
      const b = boon.bonus;
      if (b.hpPct) hpPct += b.hpPct;
      if (b.atkPct) atkPct += b.atkPct;
      if (b.magPct) magPct += b.magPct;
      if (b.def) def += b.def;
      if (b.mdef) mdef += b.mdef;
      if (b.init) init += b.init;
      if (b.eva) eva += b.eva;
      if (b.crit) crit += b.crit;
      if (b.acc) acc += b.acc;
      if (b.pp) maxPp += b.pp;
      if (b.chainDamagePct) chainDamagePct += b.chainDamagePct;
      if (b.startShield) shieldMitigation = Math.max(shieldMitigation, b.startShield);
    }

    // Endless Tower mutators (applied to both sides)
    if (mutatorEffects.evaDelta) eva = Math.max(0, eva + mutatorEffects.evaDelta);
    if (mutatorEffects.critDelta) crit += mutatorEffects.critDelta;
    if (mutatorEffects.bonusPp) maxPp += mutatorEffects.bonusPp;
    if (mutatorEffects.bonusAp) maxAp += mutatorEffects.bonusAp;

    if (hpPct) maxHp = roundStat(maxHp * (1 + hpPct));
    if (relicHpPct) maxHp = Math.max(40, Math.round(maxHp * (1 + relicHpPct)));
    if (atkPct) atk = roundStat(atk * (1 + atkPct));
    if (magPct) mag = roundStat(mag * (1 + magPct));
    if (defPct) def = roundStat(def * (1 + defPct));
    if (mdefPct) mdef = roundStat(mdef * (1 + mdefPct));

    const gambits = Array.isArray(p.gambits)
      ? p.gambits.map((g) => ({
          skillId: g.skillId,
          cond1: g.cond1 || 'any',
          cond2: g.cond2 || 'any',
          enabled: g.enabled !== false,
        }))
      : cloneDefaultGambits(p.heroId);

    return {
      uid: `${side}_${row}_${col}_${p.heroId}`,
      side,
      heroId: p.heroId,
      tier,
      row,
      col,
      aliasZh: p.aliasZh || hero.zh,
      aliasEn: p.aliasEn || hero.en,
      relicId: relic ? relic.id : null,
      relicProps,
      chainDamagePct,
      tags: [...hero.tags],
      skills: [...hero.skills],
      gambits,
      hp: maxHp,
      maxHp,
      ap: maxAp,
      maxAp,
      pp: maxPp,
      maxPp,
      init,
      atk,
      mag,
      def,
      mdef,
      acc,
      eva,
      crit,
      alive: true,
      shieldMitigation,
      passiveUses: {},
      _revivedUsed: false,
      debuffs: {},
      buffs: { atkPct: 0, init: 0, crit: 0, eva: 0, acc: 0, truestrike: false },
    };
  });

  if (formationEffects.leadBonusPp && units.length > 0) {
    const lead = [...units].sort(compareTurnOrder)[0];
    lead.maxPp += formationEffects.leadBonusPp;
    lead.pp += formationEffects.leadBonusPp;
  }

  return units;
}

function compareTurnOrder(a, b) {
  const initDiff = getEffectiveInit(b) - getEffectiveInit(a);
  if (initDiff !== 0) return initDiff;
  if (a.side !== b.side) return a.side === 'player' ? -1 : 1;
  if (a.row !== b.row) return a.row - b.row;
  return a.col - b.col;
}

function compareSlot(a, b) {
  if (a.row !== b.row) return a.row - b.row;
  return a.col - b.col;
}

function getAliveBySide(units, side) {
  return units.filter((u) => u.side === side && u.alive);
}

function getAliveEnemies(units, side) {
  return units.filter((u) => u.side !== side && u.alive);
}

function computeHpPct(units, side) {
  const team = units.filter((u) => u.side === side);
  if (team.length === 0) return 0;
  const maxTotal = team.reduce((sum, u) => sum + u.maxHp, 0);
  const hpTotal = team.reduce((sum, u) => sum + Math.max(0, u.hp), 0);
  return maxTotal > 0 ? Math.round((hpTotal / maxTotal) * 1000) / 10 : 0;
}

function getMostCrowdedRowCandidates(candidates) {
  const front = candidates.filter((u) => u.row === 0);
  const back = candidates.filter((u) => u.row === 1);
  if (front.length === 0) return back;
  if (back.length === 0) return front;
  if (back.length > front.length) return back;
  return front;
}

function getHealerPriority(unit) {
  if (unit.tags.includes('healer')) return 3;
  if (unit.tags.includes('mystic')) return 2;
  if (unit.tags.includes('inner')) return 1;
  return 0;
}

function checkGlobalCondition(cond, actor, units, round, context = {}) {
  switch (cond) {
    case 'round_1':
      return round === 1;
    case 'self_hp_lt_60':
      return actor.hp / actor.maxHp < 0.6;
    case 'ally_hp_lt_70': {
      if (context.targetAlly) {
        return context.targetAlly.hp / context.targetAlly.maxHp < 0.7;
      }
      return getAliveBySide(units, actor.side).some((a) => a.hp / a.maxHp < 0.7);
    }
    case 'ally_back_row': {
      if (context.targetAlly) {
        return context.targetAlly.row === 1;
      }
      return getAliveBySide(units, actor.side).some((a) => a.row === 1);
    }
    default:
      return true;
  }
}

function applyTargetFilter(cond, candidates, skill) {
  switch (cond) {
    case 'any':
    case 'round_1':
    case 'self_hp_lt_60':
    case 'ally_back_row':
    case 'target_lowest_hp':
    case 'target_highest_hp':
      return candidates;
    case 'ally_hp_lt_70':
      if (skill.reach === 'ally' && skill.pattern === 'single_ally') {
        return candidates.filter((u) => u.hp / u.maxHp < 0.7);
      }
      return candidates;
    case 'target_hp_lt_50':
      return candidates.filter((u) => u.hp / u.maxHp < 0.5);
    case 'target_back_row':
      return candidates.filter((u) => u.row === 1);
    case 'target_front_row':
      return candidates.filter((u) => u.row === 0);
    case 'target_heavy':
      return candidates.filter((u) => u.tags.includes('heavy'));
    case 'target_aerial':
      return candidates.filter((u) => u.tags.includes('aerial'));
    case 'target_phantom':
      return candidates.filter((u) => u.tags.includes('phantom'));
    case 'target_healer':
      return candidates
        .filter((u) => getHealerPriority(u) > 0)
        .sort((a, b) => getHealerPriority(b) - getHealerPriority(a) || compareSlot(a, b));
    case 'target_has_pp':
      return candidates.filter((u) => u.pp > 0);
    case 'target_full_row':
      return getMostCrowdedRowCandidates(candidates);
    default:
      return candidates;
  }
}

function getTargetComparator(cond) {
  if (cond === 'target_lowest_hp') {
    return (a, b) => a.hp - b.hp || a.hp / a.maxHp - b.hp / b.maxHp || compareSlot(a, b);
  }
  if (cond === 'target_highest_hp') {
    return (a, b) => b.hp - a.hp || compareSlot(a, b);
  }
  if (cond === 'target_healer') {
    return (a, b) => getHealerPriority(b) - getHealerPriority(a) || compareSlot(a, b);
  }
  return null;
}

function getReachableCandidates(actor, skill, units) {
  if (skill.reach === 'ally') {
    return getAliveBySide(units, actor.side).sort(compareSlot);
  }
  const enemies = getAliveEnemies(units, actor.side).sort(compareSlot);
  if (enemies.length === 0) return [];
  if (skill.reach === 'melee') {
    const front = enemies.filter((u) => u.row === 0);
    return front.length > 0 ? front : enemies;
  }
  return enemies;
}

function selectTargetForRule(actor, skill, cond1, cond2, units, round) {
  if (!checkGlobalCondition(cond1, actor, units, round)) return null;
  if (!checkGlobalCondition(cond2, actor, units, round)) return null;

  let candidates = getReachableCandidates(actor, skill, units);
  if (candidates.length === 0) return null;

  // For ally-wide skills (like qixin_mist), allow enemy-side conditions to check enemy pool
  if (skill.reach === 'ally' && skill.pattern === 'all_allies') {
    return candidates[0];
  }

  candidates = applyTargetFilter(cond1, candidates, skill);
  if (candidates.length === 0) return null;
  candidates = applyTargetFilter(cond2, candidates, skill);
  if (candidates.length === 0) return null;

  const cmp1 = getTargetComparator(cond1);
  const cmp2 = getTargetComparator(cond2);

  if (cmp1 || cmp2) {
    candidates = [...candidates].sort((a, b) => {
      if (cmp1) {
        const d1 = cmp1(a, b);
        if (d1 !== 0) return d1;
      }
      if (cmp2) {
        const d2 = cmp2(a, b);
        if (d2 !== 0) return d2;
      }
      return compareSlot(a, b);
    });
  } else if (skill.reach === 'ally' && skill.pattern === 'single_ally') {
    candidates = [...candidates].sort(
      (a, b) => a.hp / a.maxHp - b.hp / b.maxHp || a.hp - b.hp || compareSlot(a, b)
    );
  }

  return candidates[0];
}

function expandPatternTargets(actor, primaryTarget, skill, units) {
  if (!primaryTarget) return [];
  if (skill.reach === 'ally') {
    if (skill.pattern === 'all_allies') {
      return getAliveBySide(units, actor.side).sort(compareSlot);
    }
    return primaryTarget.alive ? [primaryTarget] : [];
  }

  const enemies = getAliveEnemies(units, actor.side);
  if (skill.pattern === 'all_enemies') {
    return enemies.sort(compareSlot);
  }
  if (skill.pattern === 'row') {
    return enemies.filter((u) => u.row === primaryTarget.row).sort((a, b) => a.col - b.col);
  }
  if (skill.pattern === 'column') {
    return enemies.filter((u) => u.col === primaryTarget.col).sort((a, b) => a.row - b.row);
  }
  return primaryTarget.alive ? [primaryTarget] : [];
}

function chooseActiveAction(actor, units, round) {
  for (const rule of actor.gambits) {
    if (!rule.enabled) continue;
    const skill = SKILLS[rule.skillId];
    if (!skill || skill.kind !== 'active') continue;
    if (actor.ap < skill.cost) continue;
    const target = selectTargetForRule(actor, skill, rule.cond1, rule.cond2, units, round);
    if (target) return { skill, target, rule };
  }

  // Fallback: pick first affordable active skill with a valid target so units do not stall.
  // For single-target heals, skip if nobody is injured or debuffed so AoE/mist can still run.
  const affordable = actor.skills
    .map((id) => SKILLS[id])
    .filter((s) => s && s.kind === 'active' && actor.ap >= s.cost);

  for (const skill of affordable) {
    if (skill.id === 'yaowang_heal') {
      const needsHeal = getAliveBySide(units, actor.side).some(
        (a) => a.hp < a.maxHp || Object.keys(a.debuffs).length > 0
      );
      if (!needsHeal) continue;
    }
    const target = selectTargetForRule(actor, skill, 'any', 'any', units, round);
    if (target) return { skill, target, rule: null };
  }

  for (const skill of affordable) {
    const target = selectTargetForRule(actor, skill, 'any', 'any', units, round);
    if (target) return { skill, target, rule: null };
  }

  return null;
}

function evalPassiveCondition(cond, actor, units, round, context = {}) {
  if (!cond || cond === 'any') return true;
  if (cond === 'round_1' || cond === 'self_hp_lt_60' || cond === 'ally_hp_lt_70' || cond === 'ally_back_row') {
    return checkGlobalCondition(cond, actor, units, round, context);
  }
  const subject = context.target || context.targetAlly;
  if (!subject) return true;
  switch (cond) {
    case 'target_hp_lt_50':
      return subject.hp / subject.maxHp < 0.5;
    case 'target_back_row':
      return subject.row === 1;
    case 'target_front_row':
      return subject.row === 0;
    case 'target_heavy':
      return subject.tags.includes('heavy');
    case 'target_aerial':
      return subject.tags.includes('aerial');
    case 'target_phantom':
      return subject.tags.includes('phantom');
    case 'target_healer':
      return getHealerPriority(subject) > 0;
    case 'target_has_pp':
      return subject.pp > 0;
    default:
      return true;
  }
}

function findMatchingPassive(unit, skillId, units, round, context = {}) {
  if (!unit.alive) return null;
  if (unit.debuffs.seal > 0) return null;
  const skill = SKILLS[skillId];
  if (!skill || skill.kind !== 'passive') return null;
  if (unit.pp < (skill.cost || 1)) return null;
  if (!unit.skills.includes(skillId)) return null;
  if (skill.maxPerBattle && (unit.passiveUses?.[skillId] || 0) >= skill.maxPerBattle) {
    return null;
  }

  for (const rule of unit.gambits) {
    if (!rule.enabled || rule.skillId !== skillId) continue;
    if (
      evalPassiveCondition(rule.cond1, unit, units, round, context) &&
      evalPassiveCondition(rule.cond2, unit, units, round, context)
    ) {
      return skill;
    }
  }
  return null;
}

function getEffectiveTagBonus(skill, defender) {
  if (!skill.bonusVsTag) return { mult: 1, tag: null };
  let bestMult = 1;
  let bestTag = null;
  for (const [tag, mult] of Object.entries(skill.bonusVsTag)) {
    if (defender.tags.includes(tag) && mult > bestMult) {
      bestMult = mult;
      bestTag = tag;
    }
  }
  return { mult: bestMult, tag: bestTag };
}

function computeRawDamage(attacker, defender, skill, rng, damageOpts = {}) {
  const isMag = skill.damageType === 'mag';
  const off = isMag ? getEffectiveMag(attacker) : getEffectiveAtk(attacker);
  const defStat = isMag ? getEffectiveMdef(defender) : getEffectiveDef(defender);
  const ignoreDef = clamp((skill.ignoreDef || 0) + (attacker.relicProps.ignoreDef || 0), 0, 0.8);
  const effDef = defStat * (1 - ignoreDef);

  let power = skill.power || 1;
  if (skill.missingHpScale) {
    const missingRatio = clamp((attacker.maxHp - attacker.hp) / attacker.maxHp, 0, 1);
    power *= 1 + missingRatio * skill.missingHpScale;
  }
  if (skill.targetPpBonusPct && defender.pp > 0) {
    power *= 1 + defender.pp * skill.targetPpBonusPct;
  }
  if (
    skill.bonusVsHigherAtk &&
    Math.max(getEffectiveAtk(defender), getEffectiveMag(defender)) > getEffectiveAtk(attacker)
  ) {
    power *= skill.bonusVsHigherAtk;
  }

  let { mult: tagMult, tag: effectiveTag } = getEffectiveTagBonus(skill, defender);
  if (
    attacker.relicProps?.bonusVsPhantomAerial > 1 &&
    (defender.tags.includes('phantom') || defender.tags.includes('aerial'))
  ) {
    tagMult *= attacker.relicProps.bonusVsPhantomAerial;
    if (!effectiveTag) {
      effectiveTag = defender.tags.includes('phantom') ? 'phantom' : 'aerial';
    }
  }
  const variance = 0.94 + rng() * 0.12;
  const baseDiff = Math.max(8, off * 1.5 - effDef * 0.7);
  const critChance = clamp(getEffectiveCrit(attacker) + (skill.bonusCrit || 0), 0, 95);
  const crit = rng() * 100 < critChance;
  const critMult = crit ? (damageOpts.critMult || CRIT_MULTIPLIER) : 1;
  const extraMult = damageOpts.extraMult || 1;

  const damage = Math.max(1, Math.round(baseDiff * power * tagMult * critMult * extraMult * variance));
  return { damage, crit, effectiveTag };
}

function combineMitigation(existing, added) {
  return clamp(1 - (1 - existing) * (1 - added), 0, 0.85);
}

function applyDebuffToUnit(unit, debuffId) {
  unit.debuffs[debuffId] = DEBUFF_DURATION;
}

export function simulateBattle(playerPlacements = [], enemyPlacements = [], options = {}) {
  const seed = Number.isFinite(options.seed) ? options.seed : 1001;
  const maxRounds = Number.isFinite(options.maxRounds) ? Math.max(1, options.maxRounds) : 8;
  const rng = createRng(seed);

  const playerFormationId =
    options.playerFormation && FORMATIONS[options.playerFormation] ? options.playerFormation : 'none';
  const enemyFormationId =
    options.enemyFormation && FORMATIONS[options.enemyFormation] ? options.enemyFormation : 'none';
  const playerFormationObj = FORMATIONS[playerFormationId];
  const enemyFormationObj = FORMATIONS[enemyFormationId];

  const playerStratagemId =
    options.playerStratagem && STRATAGEMS[options.playerStratagem] ? options.playerStratagem : 'none';
  const enemyStratagemId =
    options.enemyStratagem && STRATAGEMS[options.enemyStratagem] ? options.enemyStratagem : 'none';

  const mutatorId =
    options.mutatorId && TOWER_MUTATORS[options.mutatorId] ? options.mutatorId : 'calm';
  const mutatorEffects = TOWER_MUTATORS[mutatorId].effects || {};
  const activeCritMult = mutatorEffects.critMult || CRIT_MULTIPLIER;

  const playerBoons = Array.isArray(options.playerBoons) ? options.playerBoons : [];

  const playerUnits = instantiateSquad(playerPlacements, 'player', {
    formationId: playerFormationId,
    mutatorId,
    boons: playerBoons,
  });
  const enemyUnits = instantiateSquad(enemyPlacements, 'enemy', {
    formationId: enemyFormationId,
    mutatorId,
    boons: [],
  });
  const units = [...playerUnits, ...enemyUnits];

  const playerBonds = computeActiveBonds(playerPlacements);
  const enemyBonds = computeActiveBonds(enemyPlacements);
  const bonds = { player: playerBonds, enemy: enemyBonds };

  const initialUnits = units.map(buildUnitSnapshot);
  const events = [];
  let nextEventId = 1;

  const stats = {
    totalDamageBySide: { player: 0, enemy: 0 },
    totalHealBySide: { player: 0, enemy: 0 },
    killsBySide: { player: 0, enemy: 0 },
    totalActions: 0,
    crits: 0,
    evades: 0,
    covers: 0,
    counters: 0,
    pursuits: 0,
    reflects: 0,
    bondUltimates: 0,
    revives: 0,
    seals: 0,
    totalEvents: 0,
  };

  const unitStatsMap = new Map();
  for (const u of units) {
    unitStatsMap.set(u.uid, {
      uid: u.uid,
      side: u.side,
      heroId: u.heroId,
      aliasZh: u.aliasZh,
      aliasEn: u.aliasEn,
      damageDealt: 0,
      healingDone: 0,
      damageTaken: 0,
      kills: 0,
      passivesTriggered: 0,
    });
  }

  function recordUnitStat(uid, field, delta = 1) {
    if (!uid || !delta) return;
    const entry = unitStatsMap.get(uid);
    if (entry) entry[field] += delta;
  }

  const usedBondUlts = new Set();

  function applyStatBuffs(unit, buff = {}) {
    if (buff.atkPct) unit.buffs.atkPct += buff.atkPct;
    if (buff.init) unit.buffs.init += buff.init;
    if (buff.crit) unit.buffs.crit += buff.crit;
    if (buff.eva) unit.buffs.eva += buff.eva;
    if (buff.acc) unit.buffs.acc += buff.acc;
    if (buff.truestrike) unit.buffs.truestrike = true;
  }

  function emit(payload) {
    const evt = { id: nextEventId++ };
    for (const [key, value] of Object.entries(payload)) {
      if (value !== undefined) evt[key] = value;
    }
    events.push(evt);
    return evt;
  }

  function applyHpDamage(target, amount, dealerSide, dealerUid = null) {
    const actual = Math.max(0, Math.round(amount));
    target.hp = Math.max(0, target.hp - actual);
    recordUnitStat(target.uid, 'damageTaken', actual);
    if (dealerUid) {
      recordUnitStat(dealerUid, 'damageDealt', actual);
    }
    if (dealerSide === 'player' || dealerSide === 'enemy') {
      stats.totalDamageBySide[dealerSide] += actual;
    }
    const killed = target.alive && target.hp <= 0;
    if (killed) {
      target.alive = false;
      if (dealerUid) {
        recordUnitStat(dealerUid, 'kills', 1);
      }
      if (dealerSide === 'player' || dealerSide === 'enemy') {
        stats.killsBySide[dealerSide] += 1;
      }
    }
    return { actual, killed };
  }

  function applyHealing(target, rawAmount, healerSide, healerUid = null) {
    const sideFormation = healerSide === 'player' ? playerFormationObj : enemyFormationObj;
    const healBonusPct = sideFormation?.effects?.healBonusPct || 0;
    const amount = Math.max(0, Math.round(rawAmount * (1 + healBonusPct)));
    const before = target.hp;
    target.hp = Math.min(target.maxHp, target.hp + amount);
    const healed = target.hp - before;
    if (healerUid && healed > 0) {
      recordUnitStat(healerUid, 'healingDone', healed);
    }
    if (healerSide === 'player' || healerSide === 'enemy') {
      stats.totalHealBySide[healerSide] += healed;
    }
    return healed;
  }

  function tryTriggerKillHeal(attacker, round) {
    const killHealPct = attacker.relicProps?.killHealPct || 0;
    if (!attacker.alive || killHealPct <= 0) return;
    const healed = applyHealing(
      attacker,
      Math.round(attacker.maxHp * killHealPct),
      attacker.side,
      attacker.uid
    );
    if (healed > 0) {
      emit({
        type: 'heal',
        round,
        actorUid: attacker.uid,
        targetUid: attacker.uid,
        skillId: 'tulong_saber',
        amount: healed,
        vfx: 'heal_lotus',
        actorState: buildUnitSnapshot(attacker),
        targetState: buildUnitSnapshot(attacker),
        noteZh: `${attacker.aliasZh}憑「${RELICS.tulong_saber.zh}」嗜血回春，回復 ${healed} 生命！`,
        noteEn: `${attacker.aliasEn} restores ${healed} HP from ${RELICS.tulong_saber.en} kill!`,
      });
    }
  }

  function tryApplyChillOnHit(attacker, target, round) {
    if (!attacker.relicProps?.chillOnHit || !target.alive) return;
    applyDebuffToUnit(target, 'initDown');
    const label = DEBUFF_LABELS.initDown;
    emit({
      type: 'debuff_apply',
      round,
      actorUid: attacker.uid,
      targetUid: target.uid,
      skillId: 'xuanming_jade',
      debuff: 'initDown',
      vfx: 'frost_nova',
      actorState: buildUnitSnapshot(attacker),
      targetState: buildUnitSnapshot(target),
      noteZh: `${target.aliasZh}遭「${RELICS.xuanming_jade.zh}」寒氣侵體，陷入「${label.zh}」！`,
      noteEn: `${target.aliasEn} chilled by ${RELICS.xuanming_jade.en} (${label.en})!`,
    });
    checkAndTriggerCleanse(target, round);
  }

  function checkAndTriggerCleanse(victim, round) {
    if (!victim.alive) return;
    const allies = getAliveBySide(units, victim.side).sort(compareSlot);
    for (const ally of allies) {
      const skill = findMatchingPassive(ally, 'bingxin', units, round, { targetAlly: victim });
      if (!skill) continue;
      ally.pp -= skill.cost || 1;
      recordUnitStat(ally.uid, 'passivesTriggered', 1);
      victim.debuffs = {};
      const healed = applyHealing(
        victim,
        getEffectiveMag(ally) * (skill.healPower || 0.5),
        ally.side,
        ally.uid
      );
      emit({
        type: 'cleanse',
        round,
        actorUid: ally.uid,
        targetUid: victim.uid,
        skillId: skill.id,
        passive: skill.id,
        amount: healed,
        vfx: skill.vfx,
        actorState: buildUnitSnapshot(ally),
        targetState: buildUnitSnapshot(victim),
        noteZh: `${ally.aliasZh}發動「${skill.zh}」，淨化${victim.aliasZh}並回復 ${healed} 生命`,
        noteEn: `${ally.aliasEn} triggers ${skill.en}, cleansing ${victim.aliasEn} (+${healed} HP)`,
      });
      break;
    }
  }

  function checkAndTriggerQuickHeal(victim, round) {
    if (!victim.alive) return;
    const allies = getAliveBySide(units, victim.side)
      .filter((a) => a.uid !== victim.uid)
      .sort(compareSlot);
    for (const ally of allies) {
      const skill = findMatchingPassive(ally, 'miaoshou', units, round, { targetAlly: victim });
      if (!skill) continue;
      ally.pp -= skill.cost || 1;
      recordUnitStat(ally.uid, 'passivesTriggered', 1);
      const healed = applyHealing(
        victim,
        getEffectiveMag(ally) * (skill.healPower || 1.15),
        ally.side,
        ally.uid
      );
      emit({
        type: 'heal',
        round,
        actorUid: ally.uid,
        targetUid: victim.uid,
        skillId: skill.id,
        passive: skill.id,
        amount: healed,
        vfx: skill.vfx,
        actorState: buildUnitSnapshot(ally),
        targetState: buildUnitSnapshot(victim),
        noteZh: `${ally.aliasZh}發動「${skill.zh}」，為${victim.aliasZh}回復 ${healed} 生命`,
        noteEn: `${ally.aliasEn} triggers ${skill.en}, healing ${victim.aliasEn} for ${healed}`,
      });
      break;
    }
  }

  // Non-recursive passive strike (used by liaodi/yufeng/qiaofeng_counter counters and pursuits).
  function executePassiveStrike(attacker, target, skill, eventType, round) {
    if (!attacker.alive || !target.alive) return;
    const isTruestrike = Boolean(skill.truestrike || attacker.buffs?.truestrike);
    const hitChance = isTruestrike
      ? 100
      : clamp(getEffectiveAcc(attacker) - getEffectiveEva(target) + 12, 35, 100);
    if (!isTruestrike && rng() * 100 >= hitChance) {
      stats.evades += 1;
      emit({
        type: 'evade',
        round,
        actorUid: attacker.uid,
        targetUid: target.uid,
        skillId: skill.id,
        passive: skill.id,
        vfx: skill.vfx,
        actorState: buildUnitSnapshot(attacker),
        targetState: buildUnitSnapshot(target),
        noteZh: `${target.aliasZh}閃避了${attacker.aliasZh}的「${skill.zh}」`,
        noteEn: `${target.aliasEn} evades ${attacker.aliasEn}'s ${skill.en}`,
      });
      return;
    }

    const damageType = skill.damageType || 'phys';
    const power = skill.power ?? skill.counterPower ?? 1;
    let extraMult = 1 + (attacker.chainDamagePct || 0);
    if (mutatorEffects.rangedAerialDmgPct && (skill.reach === 'ranged' || skill.reach === 'aerial')) {
      extraMult *= 1 + mutatorEffects.rangedAerialDmgPct;
    }
    const { damage: preMitDamage, crit, effectiveTag } = computeRawDamage(
      attacker,
      target,
      { ...skill, damageType, power },
      rng,
      { critMult: activeCritMult, extraMult }
    );
    let targetMit = 0;
    if (target.shieldMitigation > 0) {
      targetMit = combineMitigation(targetMit, target.shieldMitigation);
      target.shieldMitigation = 0;
    }
    if (target.row === 0 && mutatorEffects.frontMitigation) {
      targetMit = combineMitigation(targetMit, mutatorEffects.frontMitigation);
    }
    const finalDamage =
      targetMit > 0 ? Math.max(1, Math.round(preMitDamage * (1 - targetMit))) : preMitDamage;
    if (crit) stats.crits += 1;
    const { actual, killed } = applyHpDamage(target, finalDamage, attacker.side, attacker.uid);
    if (eventType === 'counter_attack') stats.counters += 1;
    if (eventType === 'pursuit') stats.pursuits += 1;

    emit({
      type: eventType,
      round,
      actorUid: attacker.uid,
      targetUid: target.uid,
      skillId: skill.id,
      passive: skill.id,
      amount: actual,
      crit,
      effectiveTag,
      vfx: skill.vfx,
      actorState: buildUnitSnapshot(attacker),
      targetState: buildUnitSnapshot(target),
      noteZh: `${attacker.aliasZh}發動「${skill.zh}」，對${target.aliasZh}造成 ${actual} 傷害${crit ? '（暴擊！）' : ''}`,
      noteEn: `${attacker.aliasEn}'s ${skill.en} deals ${actual} to ${target.aliasEn}${crit ? ' (CRIT!)' : ''}`,
    });

    if (killed) {
      emit({
        type: 'unit_defeated',
        round,
        actorUid: attacker.uid,
        targetUid: target.uid,
        targetState: buildUnitSnapshot(target),
        noteZh: `${target.aliasZh}力竭倒下！`,
        noteEn: `${target.aliasEn} is defeated!`,
      });
      tryTriggerKillHeal(attacker, round);
    }

    if (skill.debuff && target.alive) {
      applyDebuffToUnit(target, skill.debuff);
      if (skill.debuff === 'seal') stats.seals += 1;
      const label = DEBUFF_LABELS[skill.debuff] || { zh: skill.debuff, en: skill.debuff };
      emit({
        type: 'debuff_apply',
        round,
        actorUid: attacker.uid,
        targetUid: target.uid,
        skillId: skill.id,
        passive: skill.id,
        debuff: skill.debuff,
        vfx: skill.vfx,
        actorState: buildUnitSnapshot(attacker),
        targetState: buildUnitSnapshot(target),
        noteZh: `${target.aliasZh}陷入「${label.zh}」`,
        noteEn: `${target.aliasEn} afflicted with ${label.en}`,
      });
      checkAndTriggerCleanse(target, round);
    }

    if (target.alive) {
      tryApplyChillOnHit(attacker, target, round);
    }

    if (skill.selfHeal && attacker.alive) {
      const healed = applyHealing(attacker, skill.selfHeal, attacker.side, attacker.uid);
      emit({
        type: 'heal',
        round,
        actorUid: attacker.uid,
        targetUid: attacker.uid,
        skillId: skill.id,
        passive: skill.id,
        amount: healed,
        vfx: 'heal_lotus',
        actorState: buildUnitSnapshot(attacker),
        targetState: buildUnitSnapshot(attacker),
        noteZh: `${attacker.aliasZh}憑「${skill.zh}」吸取回復 ${healed} 生命`,
        noteEn: `${attacker.aliasEn} drains +${healed} HP (${skill.en})`,
      });
    }
  }

  function applyReflectDamage(defender, attacker, skillId, reflectAmount, vfx, round) {
    if (!attacker.alive) return;
    const { actual, killed } = applyHpDamage(attacker, reflectAmount, defender.side, defender.uid);
    stats.reflects += 1;
    const labelZh = skillId === 'ruanwei_armor' ? RELICS.ruanwei_armor.zh : SKILLS[skillId]?.zh || skillId;
    const labelEn = skillId === 'ruanwei_armor' ? RELICS.ruanwei_armor.en : SKILLS[skillId]?.en || skillId;
    emit({
      type: 'reflect',
      round,
      actorUid: defender.uid,
      targetUid: attacker.uid,
      skillId,
      passive: skillId,
      amount: actual,
      vfx,
      actorState: buildUnitSnapshot(defender),
      targetState: buildUnitSnapshot(attacker),
      noteZh: `${defender.aliasZh}以「${labelZh}」反震${attacker.aliasZh} ${actual} 傷害`,
      noteEn: `${defender.aliasEn} reflects ${actual} damage to ${attacker.aliasEn} (${labelEn})`,
    });
    if (killed) {
      emit({
        type: 'unit_defeated',
        round,
        actorUid: defender.uid,
        targetUid: attacker.uid,
        targetState: buildUnitSnapshot(attacker),
        noteZh: `${attacker.aliasZh}遭反震力竭倒下！`,
        noteEn: `${attacker.aliasEn} falls to reflected damage!`,
      });
    }
  }

  function computeBondUltDamage(actor, partner, defender, options = {}) {
    const isMag = (options.damageType || 'phys') === 'mag';
    const offA = isMag ? getEffectiveMag(actor) : getEffectiveAtk(actor);
    const offB = isMag ? getEffectiveMag(partner) : getEffectiveAtk(partner);
    const combinedOff = (offA + offB) / 2;
    const defStat = isMag ? getEffectiveMdef(defender) : getEffectiveDef(defender);
    const ignoreDef = clamp(options.ignoreDef || 0, 0, 0.8);
    const effDef = defStat * (1 - ignoreDef);
    const power = options.power || 1;
    const variance = 0.94 + rng() * 0.12;
    const baseDiff = Math.max(8, combinedOff * 1.5 - effDef * 0.7);
    const critChance = clamp(
      Math.round((getEffectiveCrit(actor) + getEffectiveCrit(partner)) / 2),
      0,
      95
    );
    const crit = rng() * 100 < critChance;
    const critMult = crit ? activeCritMult : 1;
    const chainMult = 1 + Math.max(actor.chainDamagePct || 0, partner.chainDamagePct || 0);
    const damage = Math.max(1, Math.round(baseDiff * power * critMult * chainMult * variance));
    return { damage, crit };
  }

  function strikeBondUltTarget(actor, partner, target, ult, strikeOpts, round) {
    if (!target.alive) return;
    if (!strikeOpts.truestrike) {
      const hitChance = clamp(
        Math.round((getEffectiveAcc(actor) + getEffectiveAcc(partner)) / 2) - getEffectiveEva(target) + 12,
        35,
        100
      );
      if (rng() * 100 >= hitChance) {
        stats.evades += 1;
        emit({
          type: 'evade',
          round,
          actorUid: actor.uid,
          targetUid: target.uid,
          skillId: ult.id,
          vfx: ult.vfxSecondary || ult.vfx,
          actorState: buildUnitSnapshot(actor),
          targetState: buildUnitSnapshot(target),
          noteZh: `${target.aliasZh}閃避了【${ult.zh}】`,
          noteEn: `${target.aliasEn} evades [${ult.en}]`,
        });
        return;
      }
    }

    const { damage: preMitDamage, crit } = computeBondUltDamage(actor, partner, target, strikeOpts);
    let targetMit = 0;
    if (target.shieldMitigation > 0) {
      targetMit = combineMitigation(targetMit, target.shieldMitigation);
      target.shieldMitigation = 0;
    }
    if (target.row === 0 && mutatorEffects.frontMitigation) {
      targetMit = combineMitigation(targetMit, mutatorEffects.frontMitigation);
    }
    const finalDamage =
      targetMit > 0 ? Math.max(1, Math.round(preMitDamage * (1 - targetMit))) : preMitDamage;
    if (crit) stats.crits += 1;
    const { actual, killed } = applyHpDamage(target, finalDamage, actor.side, actor.uid);

    emit({
      type: 'attack_hit',
      round,
      actorUid: actor.uid,
      targetUid: target.uid,
      skillId: ult.id,
      amount: actual,
      crit,
      vfx: ult.vfxSecondary || ult.vfx,
      actorState: buildUnitSnapshot(actor),
      targetState: buildUnitSnapshot(target),
      noteZh: `【${ult.zh}】重創${target.aliasZh} ${actual} 傷害${crit ? '（暴擊！）' : ''}`,
      noteEn: `[${ult.en}] hits ${target.aliasEn} for ${actual}${crit ? ' (CRIT!)' : ''}`,
    });

    if (killed) {
      emit({
        type: 'unit_defeated',
        round,
        actorUid: actor.uid,
        targetUid: target.uid,
        targetState: buildUnitSnapshot(target),
        noteZh: `${target.aliasZh}力竭倒下！`,
        noteEn: `${target.aliasEn} is defeated!`,
      });
      tryTriggerKillHeal(actor, round);
    }

    if (strikeOpts.stealPp && target.pp > 0) {
      const stolen = Math.min(strikeOpts.stealPp, target.pp);
      target.pp -= stolen;
      actor.pp = Math.min(actor.maxPp + 2, actor.pp + stolen);
      emit({
        type: 'steal_pp',
        round,
        actorUid: actor.uid,
        targetUid: target.uid,
        skillId: ult.id,
        amount: stolen,
        vfx: ult.vfxSecondary || ult.vfx,
        actorState: buildUnitSnapshot(actor),
        targetState: buildUnitSnapshot(target),
        noteZh: `${actor.aliasZh}藉【${ult.zh}】奪取${target.aliasZh} ${stolen} 點內勁 (PP)！`,
        noteEn: `${actor.aliasEn} steals ${stolen} PP from ${target.aliasEn} via [${ult.en}]!`,
      });
    }

    if (strikeOpts.debuff && target.alive) {
      applyDebuffToUnit(target, strikeOpts.debuff);
      const label = DEBUFF_LABELS[strikeOpts.debuff] || { zh: strikeOpts.debuff, en: strikeOpts.debuff };
      emit({
        type: 'debuff_apply',
        round,
        actorUid: actor.uid,
        targetUid: target.uid,
        skillId: ult.id,
        debuff: strikeOpts.debuff,
        vfx: ult.vfxSecondary || ult.vfx,
        actorState: buildUnitSnapshot(actor),
        targetState: buildUnitSnapshot(target),
        noteZh: `${target.aliasZh}陷入「${label.zh}」`,
        noteEn: `${target.aliasEn} afflicted with ${label.en}`,
      });
    }

    if (target.alive) {
      tryApplyChillOnHit(actor, target, round);
    }
  }

  function getEnemyFrontOrBackRow(side) {
    const aliveEnemies = getAliveEnemies(units, side);
    const front = aliveEnemies.filter((e) => e.row === 0);
    return (front.length > 0 ? front : aliveEnemies).sort(compareSlot);
  }

  function checkAndTriggerBondUltimates(actor, round) {
    if (!actor.alive) return;
    const activeBonds = bonds[actor.side] || [];
    for (const bond of activeBonds) {
      if (!actor.alive || getAliveEnemies(units, actor.side).length === 0) break;
      if (!bond.ultimate || !bond.heroes.includes(actor.heroId)) continue;
      const key = `${actor.side}:${bond.id}`;
      if (usedBondUlts.has(key)) continue;

      const partnerId = bond.heroes.find((id) => id !== actor.heroId);
      const partner = getAliveBySide(units, actor.side).find(
        (u) => u.uid !== actor.uid && u.heroId === partnerId
      );
      if (!partner) continue;

      const ult = bond.ultimate;
      usedBondUlts.add(key);
      stats.bondUltimates += 1;

      emit({
        type: 'bond_ultimate',
        round,
        actorUid: actor.uid,
        partnerUid: partner.uid,
        bondId: bond.id,
        skillId: ult.id,
        skillZh: ult.zh,
        skillEn: ult.en,
        vfx: ult.vfx,
        vfxSecondary: ult.vfxSecondary,
        side: actor.side,
        actorState: buildUnitSnapshot(actor),
        targetState: buildUnitSnapshot(partner),
        noteZh: `${actor.aliasZh}×${partner.aliasZh} 發動合體奧義【${ult.zh}】！`,
        noteEn: `${actor.aliasEn} x ${partner.aliasEn} unleash Bond Ultimate [${ult.en}]!`,
      });

      switch (ult.effectType) {
        case 'damage_row_debuff': {
          const targets = getEnemyFrontOrBackRow(actor.side);
          for (const enemy of targets) {
            strikeBondUltTarget(
              actor,
              partner,
              enemy,
              ult,
              {
                damageType: ult.damageType || 'phys',
                power: ult.power || 1.15,
                debuff: ult.debuff,
              },
              round
            );
          }
          if (ult.shieldPartners > 0) {
            const partners = [actor, partner].filter((u) => u.alive);
            for (const u of partners) {
              u.shieldMitigation = Math.max(u.shieldMitigation || 0, ult.shieldPartners);
            }
            emit({
              type: 'buff_apply',
              round,
              actorUid: actor.uid,
              targetUid: partner.uid,
              targetUids: partners.map((u) => u.uid),
              skillId: ult.id,
              vfx: ult.vfxSecondary || ult.vfx,
              actorState: buildUnitSnapshot(actor),
              targetState: buildUnitSnapshot(partner),
              affectedStates: partners.map(buildUnitSnapshot),
              noteZh: `${actor.aliasZh}與${partner.aliasZh}獲得護體氣罩`,
              noteEn: `${actor.aliasEn} & ${partner.aliasEn} gain a protective barrier`,
            });
          }
          break;
        }
        case 'damage_all': {
          const targets = getAliveEnemies(units, actor.side).sort(compareSlot);
          for (const enemy of targets) {
            strikeBondUltTarget(
              actor,
              partner,
              enemy,
              ult,
              {
                damageType: ult.damageType || 'phys',
                power: ult.power || 0.92,
                truestrike: Boolean(ult.truestrike),
                ignoreDef: ult.ignoreDef || 0,
              },
              round
            );
          }
          if (ult.grantPartnersAp > 0) {
            const partners = [actor, partner].filter((u) => u.alive);
            for (const u of partners) {
              u.ap = Math.min(u.maxAp + 2, u.ap + ult.grantPartnersAp);
              emit({
                type: 'refund_ap',
                round,
                actorUid: u.uid,
                targetUid: u.uid,
                skillId: ult.id,
                amount: ult.grantPartnersAp,
                vfx: ult.vfxSecondary || ult.vfx,
                actorState: buildUnitSnapshot(u),
                targetState: buildUnitSnapshot(u),
                noteZh: `${u.aliasZh}藉【${ult.zh}】劍意貫通，獲得 +${ult.grantPartnersAp} 真氣 (AP)！`,
                noteEn: `${u.aliasEn} gains +${ult.grantPartnersAp} AP from [${ult.en}]!`,
              });
            }
          }
          break;
        }
        case 'snipe_highest': {
          const aliveEnemies = getAliveEnemies(units, actor.side).sort(
            (a, b) => b.hp - a.hp || compareSlot(a, b)
          );
          if (aliveEnemies.length > 0) {
            strikeBondUltTarget(
              actor,
              partner,
              aliveEnemies[0],
              ult,
              {
                damageType: ult.damageType || 'mag',
                power: ult.power || 1.75,
                truestrike: ult.truestrike !== false,
                ignoreDef: ult.ignoreDef || 0.4,
                stealPp: ult.stealPp || 1,
              },
              round
            );
          }
          break;
        }
        case 'heal_team_burn_front': {
          const allies = getAliveBySide(units, actor.side).sort(compareSlot);
          for (const ally of allies) {
            const hadDebuffs = Object.keys(ally.debuffs).length > 0;
            if (ult.cleanse && hadDebuffs) {
              ally.debuffs = {};
            }
            const healed = applyHealing(ally, ally.maxHp * (ult.healPct || 0.28), actor.side, actor.uid);
            if (ult.cleanse && hadDebuffs) {
              emit({
                type: 'cleanse',
                round,
                actorUid: actor.uid,
                targetUid: ally.uid,
                skillId: ult.id,
                amount: 0,
                vfx: ult.vfxSecondary || ult.vfx,
                actorState: buildUnitSnapshot(actor),
                targetState: buildUnitSnapshot(ally),
                noteZh: `【${ult.zh}】淨化了${ally.aliasZh}的異常狀態`,
                noteEn: `[${ult.en}] cleanses ${ally.aliasEn}`,
              });
            }
            emit({
              type: 'heal',
              round,
              actorUid: actor.uid,
              targetUid: ally.uid,
              skillId: ult.id,
              amount: healed,
              vfx: ult.vfxSecondary || ult.vfx,
              actorState: buildUnitSnapshot(actor),
              targetState: buildUnitSnapshot(ally),
              noteZh: `${ally.aliasZh}受【${ult.zh}】回復 ${healed} 生命`,
              noteEn: `${ally.aliasEn} recovers ${healed} HP from [${ult.en}]`,
            });
          }
          const targets = getEnemyFrontOrBackRow(actor.side);
          for (const enemy of targets) {
            strikeBondUltTarget(
              actor,
              partner,
              enemy,
              ult,
              {
                damageType: 'mag',
                power: ult.burnPower || 0.72,
                debuff: ult.debuff || 'burn',
              },
              round
            );
          }
          break;
        }
        case 'random_volley': {
          const strikeCount = ult.hits || 4;
          for (let s = 0; s < strikeCount; s += 1) {
            const aliveEnemies = getAliveEnemies(units, actor.side).sort(compareSlot);
            if (aliveEnemies.length === 0) break;
            const picked = aliveEnemies[Math.floor(rng() * aliveEnemies.length)];
            strikeBondUltTarget(
              actor,
              partner,
              picked,
              ult,
              {
                damageType: ult.damageType || 'mag',
                power: ult.power || 0.65,
                ignoreDef: ult.ignoreDef || 0.3,
              },
              round
            );
          }
          break;
        }
        case 'shield_team_blind_front': {
          const allies = getAliveBySide(units, actor.side).sort(compareSlot);
          const shieldVal = ult.shieldMitigation || 0.38;
          for (const ally of allies) {
            ally.shieldMitigation = Math.max(ally.shieldMitigation || 0, shieldVal);
          }
          emit({
            type: 'buff_apply',
            round,
            actorUid: actor.uid,
            targetUid: actor.uid,
            targetUids: allies.map((u) => u.uid),
            skillId: ult.id,
            vfx: ult.vfxSecondary || ult.vfx,
            actorState: buildUnitSnapshot(actor),
            targetState: buildUnitSnapshot(actor),
            affectedStates: allies.map(buildUnitSnapshot),
            noteZh: `【${ult.zh}】為全體友軍賦予護體氣罩`,
            noteEn: `[${ult.en}] shields all allies`,
          });
          const targets = getEnemyFrontOrBackRow(actor.side);
          for (const enemy of targets) {
            strikeBondUltTarget(
              actor,
              partner,
              enemy,
              ult,
              {
                damageType: ult.damageType || 'mag',
                power: ult.power || 0.75,
                debuff: ult.debuff || 'blind',
              },
              round
            );
          }
          break;
        }
        case 'damage_all_shield_cleanse': {
          const allies = getAliveBySide(units, actor.side).sort(compareSlot);
          const shieldVal = ult.shieldMitigation || 0.4;
          for (const ally of allies) {
            const hadDebuffs = Object.keys(ally.debuffs).length > 0;
            if (ult.cleanse && hadDebuffs) {
              ally.debuffs = {};
              emit({
                type: 'cleanse',
                round,
                actorUid: actor.uid,
                targetUid: ally.uid,
                skillId: ult.id,
                amount: 0,
                vfx: ult.vfx,
                actorState: buildUnitSnapshot(actor),
                targetState: buildUnitSnapshot(ally),
                noteZh: `【${ult.zh}】淨化了${ally.aliasZh}的異常狀態`,
                noteEn: `[${ult.en}] cleanses ${ally.aliasEn}`,
              });
            }
            ally.shieldMitigation = Math.max(ally.shieldMitigation || 0, shieldVal);
          }
          if (allies.length > 0) {
            emit({
              type: 'buff_apply',
              round,
              actorUid: actor.uid,
              targetUid: actor.uid,
              targetUids: allies.map((u) => u.uid),
              skillId: ult.id,
              vfx: ult.vfx,
              actorState: buildUnitSnapshot(actor),
              targetState: buildUnitSnapshot(actor),
              affectedStates: allies.map(buildUnitSnapshot),
              noteZh: `【${ult.zh}】為全體友軍張開金剛護體氣罩`,
              noteEn: `[${ult.en}] shields and cleanses all allies`,
            });
          }
          const targets = getAliveEnemies(units, actor.side).sort(compareSlot);
          for (const enemy of targets) {
            strikeBondUltTarget(
              actor,
              partner,
              enemy,
              ult,
              {
                damageType: ult.damageType || 'phys',
                power: ult.power || 1.05,
              },
              round
            );
          }
          break;
        }
        case 'multi_hit_row': {
          const hitCount = ult.hits || 2;
          const targets = getEnemyFrontOrBackRow(actor.side);
          for (let h = 0; h < hitCount; h += 1) {
            for (const enemy of targets) {
              if (!enemy.alive) continue;
              strikeBondUltTarget(
                actor,
                partner,
                enemy,
                ult,
                {
                  damageType: ult.damageType || 'phys',
                  power: ult.power || 0.82,
                },
                round
              );
            }
          }
          break;
        }
        default:
          break;
      }
    }
  }

  // ── 1. Battle Start & Active Bonds ──
  emit({
    type: 'battle_start',
    round: 0,
    noteZh: '戰鬥開始！各路豪俠列陣以待。',
    noteEn: 'Battle begins! Heroes take their formation.',
  });

  for (const side of ['player', 'enemy']) {
    for (const bond of bonds[side]) {
      emit({
        type: 'bond_activate',
        round: 0,
        side,
        skillId: bond.id,
        vfx: 'qi_aura',
        noteZh: `${side === 'player' ? '我軍' : '敵軍'}啟動羈絆「${bond.zh}」`,
        noteEn: `${side === 'player' ? 'Player' : 'Enemy'} activates bond: ${bond.en}`,
      });
    }
  }

  // ── 1b. Opening Battle Stratagems ──
  for (const side of ['player', 'enemy']) {
    const stratagemId = side === 'player' ? playerStratagemId : enemyStratagemId;
    if (!stratagemId || stratagemId === 'none') continue;
    const strat = STRATAGEMS[stratagemId];
    if (!strat) continue;

    emit({
      type: 'stratagem_activate',
      round: 1,
      side,
      stratagemId,
      vfx: strat.vfx || 'stratagem_burst',
      noteZh: `${side === 'player' ? '我軍' : '敵軍'}施展錦囊「${strat.zh}」！`,
      noteEn: `${side === 'player' ? 'Player' : 'Enemy'} activates stratagem: ${strat.en}!`,
    });

    if (stratagemId === 'first_strike') {
      const allies = getAliveBySide(units, side).sort(compareSlot);
      for (const ally of allies) {
        ally.buffs.init += 8;
      }
      if (allies.length > 0) {
        emit({
          type: 'buff_apply',
          round: 1,
          side,
          actorUid: allies[0].uid,
          targetUid: allies[0].uid,
          targetUids: allies.map((a) => a.uid),
          skillId: stratagemId,
          vfx: strat.vfx || 'stratagem_burst',
          actorState: buildUnitSnapshot(allies[0]),
          targetState: buildUnitSnapshot(allies[0]),
          affectedStates: allies.map(buildUnitSnapshot),
          noteZh: `${side === 'player' ? '我軍' : '敵軍'}受「${strat.zh}」加持，全軍先攻 +8！`,
          noteEn: `${side === 'player' ? 'Player' : 'Enemy'} allies gain +8 INIT from ${strat.en}!`,
        });
      }
    } else if (stratagemId === 'armor_shatter') {
      const targets = getEnemyFrontOrBackRow(side);
      const label = DEBUFF_LABELS.defDown;
      for (const enemy of targets) {
        applyDebuffToUnit(enemy, 'defDown');
        emit({
          type: 'debuff_apply',
          round: 1,
          side,
          targetUid: enemy.uid,
          skillId: stratagemId,
          debuff: 'defDown',
          vfx: strat.vfx || 'stratagem_burst',
          targetState: buildUnitSnapshot(enemy),
          noteZh: `${enemy.aliasZh}遭「${strat.zh}」破防，陷入「${label.zh}」！`,
          noteEn: `${enemy.aliasEn} suffers ${label.en} from ${strat.en}!`,
        });
      }
    } else if (stratagemId === 'qi_surge') {
      const allies = getAliveBySide(units, side).sort(
        (a, b) =>
          Math.max(getEffectiveAtk(b), getEffectiveMag(b)) -
            Math.max(getEffectiveAtk(a), getEffectiveMag(a)) || compareSlot(a, b)
      );
      if (allies.length > 0) {
        const lead = allies[0];
        lead.ap = Math.min(lead.maxAp + 2, lead.ap + 1);
        emit({
          type: 'refund_ap',
          round: 1,
          side,
          actorUid: lead.uid,
          targetUid: lead.uid,
          skillId: stratagemId,
          amount: 1,
          vfx: strat.vfx || 'qi_aura',
          actorState: buildUnitSnapshot(lead),
          targetState: buildUnitSnapshot(lead),
          noteZh: `${lead.aliasZh}受「${strat.zh}」激發，獲得 +1 真氣 (AP)！`,
          noteEn: `${lead.aliasEn} gains +1 AP from ${strat.en}!`,
        });
      }
    } else if (stratagemId === 'toxic_smoke') {
      const targets = getEnemyFrontOrBackRow(side);
      for (const enemy of targets) {
        for (const debuffId of ['blind', 'poison']) {
          applyDebuffToUnit(enemy, debuffId);
          const label = DEBUFF_LABELS[debuffId];
          emit({
            type: 'debuff_apply',
            round: 1,
            side,
            targetUid: enemy.uid,
            skillId: stratagemId,
            debuff: debuffId,
            vfx: strat.vfx || 'lime_cloud',
            targetState: buildUnitSnapshot(enemy),
            noteZh: `${enemy.aliasZh}因「${strat.zh}」陷入「${label.zh}」！`,
            noteEn: `${enemy.aliasEn} afflicted with ${label.en} from ${strat.en}!`,
          });
        }
      }
    }
  }

  // ── 2. Battle Start Passive Skills (qingfeng, jianya, tianluo, zhenyan, qiaofeng_rally) ──
  const battleStartOrder = [...units].filter((u) => u.alive).sort(compareTurnOrder);
  for (const unit of battleStartOrder) {
    for (const rule of unit.gambits) {
      if (!rule.enabled) continue;
      const skill = SKILLS[rule.skillId];
      if (!skill || skill.kind !== 'passive' || skill.trigger !== 'battle_start') continue;
      if (!findMatchingPassive(unit, skill.id, units, 1, { phase: 'battle_start' })) continue;

      unit.pp -= skill.cost || 1;
      recordUnitStat(unit.uid, 'passivesTriggered', 1);
      if (skill.buff) {
        applyStatBuffs(unit, skill.buff);
        emit({
          type: 'buff_apply',
          round: 0,
          actorUid: unit.uid,
          targetUid: unit.uid,
          skillId: skill.id,
          passive: skill.id,
          vfx: skill.vfx,
          actorState: buildUnitSnapshot(unit),
          targetState: buildUnitSnapshot(unit),
          noteZh: `${unit.aliasZh}開戰運功「${skill.zh}」`,
          noteEn: `${unit.aliasEn} opens with ${skill.en}`,
        });
      }
      if (skill.rowBuff) {
        const sameRowAllies = getAliveBySide(units, unit.side).filter((a) => a.row === unit.row);
        for (const ally of sameRowAllies) {
          applyStatBuffs(ally, skill.rowBuff);
        }
        emit({
          type: 'buff_apply',
          round: 0,
          actorUid: unit.uid,
          targetUid: unit.uid,
          targetUids: sameRowAllies.map((a) => a.uid),
          skillId: skill.id,
          passive: skill.id,
          vfx: skill.vfx,
          actorState: buildUnitSnapshot(unit),
          targetState: buildUnitSnapshot(unit),
          affectedStates: sameRowAllies.map(buildUnitSnapshot),
          noteZh: `${unit.aliasZh}佈下「${skill.zh}」，強化同排隊友`,
          noteEn: `${unit.aliasEn} activates ${skill.en} for the same row`,
        });
      }
      if (skill.teamBuff) {
        const teamAllies = getAliveBySide(units, unit.side).sort(compareSlot);
        for (const ally of teamAllies) {
          applyStatBuffs(ally, skill.teamBuff);
        }
        emit({
          type: 'buff_apply',
          round: 0,
          actorUid: unit.uid,
          targetUid: unit.uid,
          targetUids: teamAllies.map((a) => a.uid),
          skillId: skill.id,
          passive: skill.id,
          vfx: skill.vfx,
          actorState: buildUnitSnapshot(unit),
          targetState: buildUnitSnapshot(unit),
          affectedStates: teamAllies.map(buildUnitSnapshot),
          noteZh: `${unit.aliasZh}發動「${skill.zh}」，激勵全體友軍！`,
          noteEn: `${unit.aliasEn} activates ${skill.en} for ALL allies!`,
        });
      }
      break;
    }
  }

  // ── 3. Main Combat Loop ──
  let roundsPlayed = 0;

  for (let round = 1; round <= maxRounds; round += 1) {
    if (getAliveBySide(units, 'player').length === 0 || getAliveBySide(units, 'enemy').length === 0) {
      break;
    }
    const hasAp = units.some((u) => u.alive && u.ap > 0);
    if (!hasAp) break;

    roundsPlayed = round;
    emit({
      type: 'round_start',
      round,
      noteZh: `第 ${round} 回合`,
      noteEn: `Round ${round}`,
    });

    const actedThisRound = new Set();

    while (true) {
      if (getAliveBySide(units, 'player').length === 0 || getAliveBySide(units, 'enemy').length === 0) {
        break;
      }

      // Re-evaluate dynamic initiative order before every single turn.
      const queue = units
        .filter((u) => u.alive && u.ap > 0 && !actedThisRound.has(u.uid))
        .sort(compareTurnOrder);
      if (queue.length === 0) break;

      const actor = queue[0];
      actedThisRound.add(actor.uid);

      const decision = chooseActiveAction(actor, units, round);
      if (!decision) continue;

      const { skill, target: primaryTarget } = decision;
      actor.ap = Math.max(0, actor.ap - skill.cost);
      stats.totalActions += 1;

      const expandedTargets = expandPatternTargets(actor, primaryTarget, skill, units);
      emit({
        type: 'action_start',
        round,
        actorUid: actor.uid,
        targetUid: primaryTarget.uid,
        skillId: skill.id,
        vfx: skill.vfx,
        actorState: buildUnitSnapshot(actor),
        targetState: buildUnitSnapshot(primaryTarget),
        noteZh: `${actor.aliasZh}施展「${skill.zh}」`,
        noteEn: `${actor.aliasEn} casts ${skill.en}`,
      });

      // Ally Heal / Mist / Barrier branch
      if (
        skill.damageType === 'heal' ||
        skill.damageType === 'heal_and_poison' ||
        skill.damageType === 'heal_and_shield'
      ) {
        for (const ally of expandedTargets) {
          if (!ally.alive) continue;
          if (skill.cleanse) {
            ally.debuffs = {};
          }
          const healed = applyHealing(ally, getEffectiveMag(actor) * (skill.power || 1), actor.side, actor.uid);
          const grantedShield =
            skill.damageType === 'heal_and_shield' && skill.shieldMitigation > 0;
          if (grantedShield) {
            ally.shieldMitigation = Math.max(ally.shieldMitigation || 0, skill.shieldMitigation);
          }
          emit({
            type: 'heal',
            round,
            actorUid: actor.uid,
            targetUid: ally.uid,
            skillId: skill.id,
            amount: healed,
            vfx: skill.vfx,
            actorState: buildUnitSnapshot(actor),
            targetState: buildUnitSnapshot(ally),
            noteZh: `${ally.aliasZh}回復 ${healed} 生命${skill.cleanse ? '並淨化異常' : ''}${grantedShield ? '並獲得護體氣罩' : ''}`,
            noteEn: `${ally.aliasEn} recovers ${healed} HP${skill.cleanse ? ' (cleansed)' : ''}${grantedShield ? ' (+barrier)' : ''}`,
          });
        }

        if (skill.damageType === 'heal_and_poison' && skill.debuff) {
          const poisonTargets = getEnemyFrontOrBackRow(actor.side);
          for (const enemy of poisonTargets) {
            applyDebuffToUnit(enemy, skill.debuff);
            const label = DEBUFF_LABELS[skill.debuff] || { zh: skill.debuff, en: skill.debuff };
            emit({
              type: 'debuff_apply',
              round,
              actorUid: actor.uid,
              targetUid: enemy.uid,
              skillId: skill.id,
              debuff: skill.debuff,
              vfx: skill.vfx,
              actorState: buildUnitSnapshot(actor),
              targetState: buildUnitSnapshot(enemy),
              noteZh: `${enemy.aliasZh}陷入「${label.zh}」`,
              noteEn: `${enemy.aliasEn} afflicted with ${label.en}`,
            });
            checkAndTriggerCleanse(enemy, round);
          }
        }
      } else {
        // Offensive active branch
        const hitResults = [];
        let totalDamageDealt = 0;
        let killedAny = false;
        let crittedAny = false;
        const coverUsedBy = new Set();
        const isMultiTarget =
          skill.pattern === 'row' ||
          skill.pattern === 'column' ||
          skill.pattern === 'all_enemies';

        const resolveOffensiveTarget = (origTarget, perTargetHits) => {
          if (!actor.alive || !origTarget.alive) return;

          let defender = origTarget;
          let mitigation = 0;
          let coverUnit = null;
          let coverSkillId = null;
          let coverReflectRatio = 0;
          let coverCounterDebuff = null;

          // 1) ally_attacked_phys / ally_attacked_mag Cover intercept
          if (skill.damageType === 'phys' || skill.damageType === 'mag') {
            const interceptors = getAliveBySide(units, origTarget.side)
              .filter(
                (a) =>
                  a.uid !== origTarget.uid &&
                  !coverUsedBy.has(a.uid) &&
                  (!isMultiTarget || !expandedTargets.some((t) => t.uid === a.uid && t.alive))
              )
              .sort(compareSlot);

            const coverIds =
              skill.damageType === 'phys'
                ? ['xiada', 'wudang_guard', 'wantong_taunt']
                : ['sanchi_wall'];

            for (const ally of interceptors) {
              let coverSkill = null;
              for (const cid of coverIds) {
                coverSkill = findMatchingPassive(ally, cid, units, round, {
                  targetAlly: origTarget,
                  attacker: actor,
                });
                if (coverSkill) break;
              }
              if (!coverSkill) continue;
              ally.pp -= coverSkill.cost || 1;
              recordUnitStat(ally.uid, 'passivesTriggered', 1);
              coverUsedBy.add(ally.uid);
              coverUnit = ally;
              defender = ally;
              coverSkillId = coverSkill.id;
              coverReflectRatio = coverSkill.reflectRatio || 0;
              coverCounterDebuff = coverSkill.counterDebuff || null;
              mitigation = combineMitigation(mitigation, coverSkill.guardMitigation || 0.55);
              stats.covers += 1;
              const hadSelfDebuffs = coverSkill.selfCleanse && Object.keys(ally.debuffs).length > 0;
              if (hadSelfDebuffs) {
                ally.debuffs = {};
              }
              emit({
                type: 'cover_intercept',
                round,
                actorUid: actor.uid,
                targetUid: origTarget.uid,
                coverUid: ally.uid,
                skillId: coverSkill.id,
                passive: coverSkill.id,
                vfx: coverSkill.vfx,
                actorState: buildUnitSnapshot(actor),
                targetState: buildUnitSnapshot(origTarget),
                coverState: buildUnitSnapshot(ally),
                noteZh: `${ally.aliasZh}發動「${coverSkill.zh}」，挺身替${origTarget.aliasZh}擋下攻擊！`,
                noteEn: `${ally.aliasEn} intercepts the blow for ${origTarget.aliasEn} (${coverSkill.en})!`,
              });
              if (hadSelfDebuffs) {
                emit({
                  type: 'cleanse',
                  round,
                  actorUid: ally.uid,
                  targetUid: ally.uid,
                  skillId: coverSkill.id,
                  passive: coverSkill.id,
                  amount: 0,
                  vfx: coverSkill.vfx,
                  actorState: buildUnitSnapshot(ally),
                  targetState: buildUnitSnapshot(ally),
                  noteZh: `${ally.aliasZh}憑「${coverSkill.zh}」淨化自身異常！`,
                  noteEn: `${ally.aliasEn} cleanses self with ${coverSkill.en}!`,
                });
              }
              break;
            }
          }

          const isTruestrike = Boolean(skill.truestrike || actor.buffs?.truestrike);

          // 2) self_attacked: Dongfang meiying / Duan Yu lingbo_evade full evade (unless truestrike)
          if (!isTruestrike) {
            const evadePassive =
              findMatchingPassive(defender, 'meiying', units, round, { attacker: actor }) ||
              findMatchingPassive(defender, 'lingbo_evade', units, round, { attacker: actor });
            if (evadePassive) {
              defender.pp -= evadePassive.cost || 1;
              recordUnitStat(defender.uid, 'passivesTriggered', 1);
              stats.evades += 1;
              emit({
                type: 'evade',
                round,
                actorUid: actor.uid,
                targetUid: defender.uid,
                coverUid: coverUnit?.uid,
                skillId: evadePassive.id,
                passive: evadePassive.id,
                vfx: evadePassive.vfx,
                actorState: buildUnitSnapshot(actor),
                targetState: buildUnitSnapshot(defender),
                coverState: coverUnit ? buildUnitSnapshot(coverUnit) : undefined,
                noteZh: `${defender.aliasZh}施展「${evadePassive.zh}」，化作殘影閃過攻擊！`,
                noteEn: `${defender.aliasEn} vanishes with ${evadePassive.en}, completely evading!`,
              });
              if (evadePassive.buff) {
                applyStatBuffs(defender, evadePassive.buff);
                emit({
                  type: 'buff_apply',
                  round,
                  actorUid: defender.uid,
                  targetUid: defender.uid,
                  skillId: evadePassive.id,
                  passive: evadePassive.id,
                  vfx: evadePassive.vfx,
                  actorState: buildUnitSnapshot(defender),
                  targetState: buildUnitSnapshot(defender),
                  noteZh: `${defender.aliasZh}運轉「${evadePassive.zh}」，先攻 +${evadePassive.buff.init || 0}！`,
                  noteEn: `${defender.aliasEn} gains +${evadePassive.buff.init || 0} INIT from ${evadePassive.en}!`,
                });
              }
              return;
            }
          }

          let qiankunReflectRatio = 0;
          let pendingCounter = null;
          let pendingSelfGainAp = null;
          let attackDefenseChecked = false;
          let targetDamaged = false;

          for (let h = 0; h < perTargetHits; h += 1) {
            if (!actor.alive || !defender.alive) break;

            // Accuracy check
            const hitChance = isTruestrike
              ? 100
              : clamp(getEffectiveAcc(actor) - getEffectiveEva(defender) + 12, 35, 100);
            if (!isTruestrike && rng() * 100 >= hitChance) {
              stats.evades += 1;
              emit({
                type: 'evade',
                round,
                actorUid: actor.uid,
                targetUid: defender.uid,
                coverUid: coverUnit?.uid,
                skillId: skill.id,
                vfx: skill.vfx,
                actorState: buildUnitSnapshot(actor),
                targetState: buildUnitSnapshot(defender),
                noteZh: `${defender.aliasZh}閃避了${actor.aliasZh}的攻擊`,
                noteEn: `${defender.aliasEn} evades ${actor.aliasEn}'s attack`,
              });
              continue;
            }

            // Check reactive guard/parry once per attack sequence after hit is confirmed
            if (!attackDefenseChecked) {
              attackDefenseChecked = true;
              const qiankun = findMatchingPassive(defender, 'qiankun', units, round, {
                attacker: actor,
              });
              if (qiankun) {
                defender.pp -= qiankun.cost || 1;
                recordUnitStat(defender.uid, 'passivesTriggered', 1);
                mitigation = combineMitigation(mitigation, qiankun.mitigation || 0.5);
                qiankunReflectRatio = qiankun.reflectRatio || 0.6;
              } else {
                const baoyijia = findMatchingPassive(defender, 'baoyijia', units, round, {
                  attacker: actor,
                });
                const kongmingDodge = !baoyijia
                  ? findMatchingPassive(defender, 'kongming_dodge', units, round, {
                      attacker: actor,
                    })
                  : null;
                if (baoyijia) {
                  defender.pp -= baoyijia.cost || 1;
                  recordUnitStat(defender.uid, 'passivesTriggered', 1);
                  mitigation = combineMitigation(mitigation, baoyijia.mitigation || 0.55);
                } else if (kongmingDodge) {
                  defender.pp -= kongmingDodge.cost || 1;
                  defender.passiveUses[kongmingDodge.id] =
                    (defender.passiveUses[kongmingDodge.id] || 0) + 1;
                  recordUnitStat(defender.uid, 'passivesTriggered', 1);
                  mitigation = combineMitigation(mitigation, kongmingDodge.mitigation || 0.6);
                  pendingSelfGainAp = kongmingDodge;
                } else if (skill.reach === 'melee') {
                  const meleePassive =
                    findMatchingPassive(defender, 'liaodi', units, round, {
                      attacker: actor,
                    }) ||
                    findMatchingPassive(defender, 'qiaofeng_counter', units, round, {
                      attacker: actor,
                    });
                  if (meleePassive) {
                    defender.pp -= meleePassive.cost || 1;
                    recordUnitStat(defender.uid, 'passivesTriggered', 1);
                    mitigation = combineMitigation(mitigation, meleePassive.mitigation || 0.65);
                    pendingCounter = meleePassive;
                  }
                } else if (skill.reach === 'ranged') {
                  const yufeng = findMatchingPassive(defender, 'yufeng', units, round, {
                    attacker: actor,
                  });
                  if (yufeng) {
                    defender.pp -= yufeng.cost || 1;
                    recordUnitStat(defender.uid, 'passivesTriggered', 1);
                    mitigation = combineMitigation(mitigation, yufeng.mitigation || 0.5);
                    pendingCounter = yufeng;
                  }
                }
              }
            }

            // self_hit ward: jiuyin_guard (evaluated before deducting hit damage)
            let jiuyinReflectRatio = 0;
            let hitMitigation = mitigation;
            const jiuyin = findMatchingPassive(defender, 'jiuyin_guard', units, round, {
              attacker: actor,
            });
            if (jiuyin) {
              defender.pp -= jiuyin.cost || 1;
              recordUnitStat(defender.uid, 'passivesTriggered', 1);
              hitMitigation = combineMitigation(hitMitigation, jiuyin.mitigation || 0.3);
              jiuyinReflectRatio = jiuyin.reflectRatio || 0.25;
            }

            // Single-hit protective barrier (taiji_barrier / xialv / wudang / golden_bell / bagua / boon_shield)
            if (defender.shieldMitigation > 0) {
              if (skill.clearShield) {
                defender.shieldMitigation = 0;
              } else {
                hitMitigation = combineMitigation(hitMitigation, defender.shieldMitigation);
                defender.shieldMitigation = 0;
              }
            }

            // Endless Tower mutator: iron_bastion front-row damage reduction
            if (defender.row === 0 && mutatorEffects.frontMitigation) {
              hitMitigation = combineMitigation(hitMitigation, mutatorEffects.frontMitigation);
            }

            // Endless Tower mutator: gale_winds ranged/aerial damage boost
            const extraMult =
              mutatorEffects.rangedAerialDmgPct &&
              (skill.reach === 'ranged' || skill.reach === 'aerial')
                ? 1 + mutatorEffects.rangedAerialDmgPct
                : 1;

            const { damage: preMitDamage, crit, effectiveTag } = computeRawDamage(
              actor,
              defender,
              skill,
              rng,
              { critMult: activeCritMult, extraMult }
            );
            if (crit) {
              stats.crits += 1;
              crittedAny = true;
            }

            const finalDamage = Math.max(1, Math.round(preMitDamage * (1 - hitMitigation)));
            const { actual, killed } = applyHpDamage(defender, finalDamage, actor.side, actor.uid);
            totalDamageDealt += actual;
            targetDamaged = true;

            emit({
              type: 'attack_hit',
              round,
              actorUid: actor.uid,
              targetUid: defender.uid,
              coverUid: coverUnit?.uid,
              skillId: skill.id,
              amount: actual,
              crit,
              effectiveTag,
              vfx: skill.vfx,
              actorState: buildUnitSnapshot(actor),
              targetState: buildUnitSnapshot(defender),
              coverState: coverUnit ? buildUnitSnapshot(coverUnit) : undefined,
              noteZh: `${actor.aliasZh}的「${skill.zh}」命中${defender.aliasZh}造成 ${actual} 傷害${crit ? '（暴擊！）' : ''}${effectiveTag ? '（剋制！）' : ''}`,
              noteEn: `${actor.aliasEn}'s ${skill.en} hits ${defender.aliasEn} for ${actual}${crit ? ' (CRIT!)' : ''}${effectiveTag ? ' (EFFECTIVE!)' : ''}`,
            });

            if (killed) {
              killedAny = true;
              emit({
                type: 'unit_defeated',
                round,
                actorUid: actor.uid,
                targetUid: defender.uid,
                targetState: buildUnitSnapshot(defender),
                noteZh: `${defender.aliasZh}力竭倒下！`,
                noteEn: `${defender.aliasEn} is defeated!`,
              });
              tryTriggerKillHeal(actor, round);
            }

            // selfGainAp on kongming_dodge
            if (pendingSelfGainAp && defender.alive && pendingSelfGainAp.selfGainAp > 0) {
              const gained = pendingSelfGainAp.selfGainAp;
              defender.ap = Math.min(defender.maxAp + 2, defender.ap + gained);
              emit({
                type: 'refund_ap',
                round,
                actorUid: defender.uid,
                targetUid: defender.uid,
                skillId: pendingSelfGainAp.id,
                passive: pendingSelfGainAp.id,
                amount: gained,
                vfx: pendingSelfGainAp.vfx,
                actorState: buildUnitSnapshot(defender),
                targetState: buildUnitSnapshot(defender),
                noteZh: `${defender.aliasZh}憑「${pendingSelfGainAp.zh}」化勁借力，回復 +${gained} 真氣 (AP)！`,
                noteEn: `${defender.aliasEn}'s ${pendingSelfGainAp.en} restores +${gained} AP!`,
              });
              pendingSelfGainAp = null;
            }

            // Reflects (wudang_guard / qiankun / jiuyin_guard / ruanwei_armor)
            if (coverReflectRatio > 0 && coverSkillId && actor.alive) {
              const refl = Math.max(1, Math.round(preMitDamage * coverReflectRatio));
              applyReflectDamage(defender, actor, coverSkillId, refl, SKILLS[coverSkillId].vfx, round);
            }
            if (qiankunReflectRatio > 0 && actor.alive) {
              const refl = Math.max(1, Math.round(preMitDamage * qiankunReflectRatio));
              applyReflectDamage(defender, actor, 'qiankun', refl, SKILLS.qiankun.vfx, round);
            }
            if (jiuyinReflectRatio > 0 && actor.alive) {
              const refl = Math.max(1, Math.round(preMitDamage * jiuyinReflectRatio));
              applyReflectDamage(defender, actor, 'jiuyin_guard', refl, SKILLS.jiuyin_guard.vfx, round);
            }
            if (
              defender.alive &&
              actor.alive &&
              skill.reach === 'melee' &&
              defender.relicProps.thorns > 0
            ) {
              const refl = Math.max(1, Math.round(actual * defender.relicProps.thorns));
              applyReflectDamage(defender, actor, 'ruanwei_armor', refl, 'golden_guard', round);
            }

            // self_hit buff: Yang Guo aogu
            if (defender.alive) {
              const aogu = findMatchingPassive(defender, 'aogu', units, round, { attacker: actor });
              if (aogu) {
                defender.pp -= aogu.cost || 1;
                recordUnitStat(defender.uid, 'passivesTriggered', 1);
                defender.buffs.atkPct += aogu.buff?.atkPct || 0.25;
                emit({
                  type: 'buff_apply',
                  round,
                  actorUid: defender.uid,
                  targetUid: defender.uid,
                  skillId: aogu.id,
                  passive: aogu.id,
                  vfx: aogu.vfx,
                  actorState: buildUnitSnapshot(defender),
                  targetState: buildUnitSnapshot(defender),
                  noteZh: `${defender.aliasZh}激發「${aogu.zh}」，攻擊力提升 25%！`,
                  noteEn: `${defender.aliasEn} triggers ${aogu.en} (+25% ATK)!`,
                });
              }
            }
          }

          if (targetDamaged) {
            hitResults.push(defender);

            // stealPp (guimei_steal / dagger_backstab)
            if (skill.stealPp && defender.pp > 0) {
              const stolen = Math.min(skill.stealPp, defender.pp);
              defender.pp -= stolen;
              actor.pp = Math.min(actor.maxPp + 2, actor.pp + stolen);
              emit({
                type: 'steal_pp',
                round,
                actorUid: actor.uid,
                targetUid: defender.uid,
                skillId: skill.id,
                amount: stolen,
                vfx: skill.vfx,
                actorState: buildUnitSnapshot(actor),
                targetState: buildUnitSnapshot(defender),
                noteZh: `${actor.aliasZh}自${defender.aliasZh}奪取 ${stolen} 點內勁 (PP)！`,
                noteEn: `${actor.aliasEn} steals ${stolen} PP from ${defender.aliasEn}!`,
              });
            }

            // drainPp (poqi_sword)
            if (skill.drainPp && defender.pp > 0) {
              const drained = Math.min(skill.drainPp, defender.pp);
              defender.pp -= drained;
              emit({
                type: 'steal_pp',
                round,
                actorUid: actor.uid,
                targetUid: defender.uid,
                skillId: skill.id,
                amount: drained,
                vfx: skill.vfx,
                actorState: buildUnitSnapshot(actor),
                targetState: buildUnitSnapshot(defender),
                noteZh: `${actor.aliasZh}以「${skill.zh}」震散${defender.aliasZh} ${drained} 點內勁 (PP)！`,
                noteEn: `${actor.aliasEn} drains ${drained} PP from ${defender.aliasEn} (${skill.en})!`,
              });
            }

            // Debuff application + bingxin cleanse reaction
            if (skill.debuff && defender.alive) {
              applyDebuffToUnit(defender, skill.debuff);
              if (skill.debuff === 'seal') stats.seals += 1;
              const label = DEBUFF_LABELS[skill.debuff] || { zh: skill.debuff, en: skill.debuff };
              emit({
                type: 'debuff_apply',
                round,
                actorUid: actor.uid,
                targetUid: defender.uid,
                skillId: skill.id,
                debuff: skill.debuff,
                vfx: skill.vfx,
                actorState: buildUnitSnapshot(actor),
                targetState: buildUnitSnapshot(defender),
                noteZh: `${defender.aliasZh}陷入「${label.zh}」`,
                noteEn: `${defender.aliasEn} afflicted with ${label.en}`,
              });
              checkAndTriggerCleanse(defender, round);
            }

            // xuanming_jade relic: chillOnHit inflicts initDown
            if (defender.alive) {
              tryApplyChillOnHit(actor, defender, round);
            }

            // ally_damaged: Cheng Lingsu miaoshou quick heal
            if (defender.alive) {
              checkAndTriggerQuickHeal(defender, round);
            }
          }

          // Cover counterDebuff (Zhou Botong wantong_taunt blinds attacker)
          if (coverCounterDebuff && coverUnit && actor.alive) {
            applyDebuffToUnit(actor, coverCounterDebuff);
            if (coverCounterDebuff === 'seal') stats.seals += 1;
            const label = DEBUFF_LABELS[coverCounterDebuff] || {
              zh: coverCounterDebuff,
              en: coverCounterDebuff,
            };
            const cSkill = SKILLS[coverSkillId];
            emit({
              type: 'debuff_apply',
              round,
              actorUid: coverUnit.uid,
              targetUid: actor.uid,
              skillId: coverSkillId,
              passive: coverSkillId,
              debuff: coverCounterDebuff,
              vfx: cSkill?.vfx || 'lime_cloud',
              actorState: buildUnitSnapshot(coverUnit),
              targetState: buildUnitSnapshot(actor),
              noteZh: `${coverUnit.aliasZh}以「${cSkill?.zh || coverSkillId}」戲耍${actor.aliasZh}，令其「${label.zh}」！`,
              noteEn: `${coverUnit.aliasEn}'s ${cSkill?.en || coverSkillId} afflicts ${actor.aliasEn} with ${label.en}!`,
            });
            checkAndTriggerCleanse(actor, round);
          }

          // Counterattack (liaodi / qiaofeng_counter / yufeng) after the attack hits settle
          if (pendingCounter && defender.alive && actor.alive) {
            executePassiveStrike(defender, actor, pendingCounter, 'counter_attack', round);
          }
        };

        if (skill.pattern === 'random_multi') {
          const strikeCount = skill.hits || 1;
          for (let s = 0; s < strikeCount; s += 1) {
            const aliveEnemies = getAliveEnemies(units, actor.side).sort(compareSlot);
            if (!actor.alive || aliveEnemies.length === 0) break;
            const picked = aliveEnemies[Math.floor(rng() * aliveEnemies.length)];
            resolveOffensiveTarget(picked, 1);
          }
        } else {
          const hitCount = skill.hits || 1;
          for (const origTarget of expandedTargets) {
            resolveOffensiveTarget(origTarget, hitCount);
          }
        }

        // killRefundAp (anran_palm)
        if (skill.killRefundAp && killedAny && actor.alive) {
          actor.ap = Math.min(actor.maxAp + 2, actor.ap + skill.killRefundAp);
          emit({
            type: 'refund_ap',
            round,
            actorUid: actor.uid,
            targetUid: actor.uid,
            skillId: skill.id,
            amount: skill.killRefundAp,
            vfx: 'qi_aura',
            actorState: buildUnitSnapshot(actor),
            targetState: buildUnitSnapshot(actor),
            noteZh: `${actor.aliasZh}擊殺敵軍，回流 ${skill.killRefundAp} 真氣 (AP)！`,
            noteEn: `${actor.aliasEn} scores a kill and refunds +${skill.killRefundAp} AP!`,
          });
        }

        // critRefundAp (wuzhao_sweep)
        if (skill.critRefundAp && crittedAny && actor.alive) {
          actor.ap = Math.min(actor.maxAp + 2, actor.ap + skill.critRefundAp);
          emit({
            type: 'refund_ap',
            round,
            actorUid: actor.uid,
            targetUid: actor.uid,
            skillId: skill.id,
            amount: skill.critRefundAp,
            vfx: 'qi_aura',
            actorState: buildUnitSnapshot(actor),
            targetState: buildUnitSnapshot(actor),
            noteZh: `${actor.aliasZh}施展「${skill.zh}」暴擊回氣，返還 +${skill.critRefundAp} 真氣 (AP)！`,
            noteEn: `${actor.aliasEn} crits with ${skill.en} and refunds +${skill.critRefundAp} AP!`,
          });
        }

        // ally_hit_enemy / ally_active_attack: up to 1 pursuit per active action
        const alliesForPursuit = getAliveBySide(units, actor.side)
          .filter((a) => a.uid !== actor.uid)
          .sort(compareSlot);
        let pursuitFired = false;
        if (totalDamageDealt > 0) {
          const pursuitTarget = hitResults.find((t) => t.alive);
          if (pursuitTarget) {
            for (const ally of alliesForPursuit) {
              for (const pursuitId of [
                'xuezhen',
                'taohua_pursuit',
                'beiming_drain',
                'shenxing_escape',
                'jianqi_pursuit',
              ]) {
                const pSkill = findMatchingPassive(ally, pursuitId, units, round, {
                  target: pursuitTarget,
                  attacker: actor,
                });
                if (!pSkill) continue;
                ally.pp -= pSkill.cost || 1;
                recordUnitStat(ally.uid, 'passivesTriggered', 1);
                executePassiveStrike(ally, pursuitTarget, pSkill, 'pursuit', round);
                pursuitFired = true;
                break;
              }
              if (pursuitFired) break;
            }
          }
        }
        if (!pursuitFired) {
          const activePursuitTarget =
            expandedTargets.find((t) => t.alive) || (primaryTarget?.alive ? primaryTarget : null);
          if (activePursuitTarget) {
            for (const ally of alliesForPursuit) {
              const pSkill = findMatchingPassive(ally, 'jianqi_pursuit', units, round, {
                target: activePursuitTarget,
                attacker: actor,
              });
              if (!pSkill) continue;
              ally.pp -= pSkill.cost || 1;
              recordUnitStat(ally.uid, 'passivesTriggered', 1);
              executePassiveStrike(ally, activePursuitTarget, pSkill, 'pursuit', round);
              break;
            }
          }
        }
      }

      // Bond Ultimate trigger: right after an active skill turn if partner and enemies are alive
      if (actor.alive && getAliveEnemies(units, actor.side).length > 0) {
        checkAndTriggerBondUltimates(actor, round);
      }
    }

    // ── End of Round: DoTs, Relic Regen, Turn-End Healing/Revival, Formation Regen, Debuff Decay ──
    if (getAliveBySide(units, 'player').length === 0 || getAliveBySide(units, 'enemy').length === 0) {
      break;
    }

    for (const unit of [...units].filter((u) => u.alive).sort(compareSlot)) {
      if (unit.debuffs.burn > 0) {
        const dmg = Math.max(8, Math.round(unit.maxHp * 0.1));
        const { actual, killed } = applyHpDamage(unit, dmg, unit.side === 'player' ? 'enemy' : 'player', null);
        emit({
          type: 'dot_tick',
          round,
          targetUid: unit.uid,
          debuff: 'burn',
          amount: actual,
          vfx: 'solar_blast',
          targetState: buildUnitSnapshot(unit),
          noteZh: `${unit.aliasZh}受「灼燒」傷害 ${actual}`,
          noteEn: `${unit.aliasEn} takes ${actual} burn damage`,
        });
        if (killed) {
          emit({
            type: 'unit_defeated',
            round,
            targetUid: unit.uid,
            targetState: buildUnitSnapshot(unit),
            noteZh: `${unit.aliasZh}不支倒下！`,
            noteEn: `${unit.aliasEn} is defeated!`,
          });
        }
      }

      if (unit.alive && unit.debuffs.poison > 0) {
        const dmg = Math.max(6, Math.round(unit.maxHp * 0.08));
        const { actual, killed } = applyHpDamage(unit, dmg, unit.side === 'player' ? 'enemy' : 'player', null);
        emit({
          type: 'dot_tick',
          round,
          targetUid: unit.uid,
          debuff: 'poison',
          amount: actual,
          vfx: 'jade_mist',
          targetState: buildUnitSnapshot(unit),
          noteZh: `${unit.aliasZh}受「中毒」傷害 ${actual}`,
          noteEn: `${unit.aliasEn} takes ${actual} poison damage`,
        });
        if (killed) {
          emit({
            type: 'unit_defeated',
            round,
            targetUid: unit.uid,
            targetState: buildUnitSnapshot(unit),
            noteZh: `${unit.aliasZh}毒發倒下！`,
            noteEn: `${unit.aliasEn} succumbs to poison!`,
          });
        }
      }

      if (unit.alive && unit.relicProps.regen > 0 && unit.hp < unit.maxHp) {
        const healed = applyHealing(unit, unit.relicProps.regen, unit.side, unit.uid);
        if (healed > 0) {
          emit({
            type: 'heal',
            round,
            actorUid: unit.uid,
            targetUid: unit.uid,
            skillId: 'jiuhua_pill',
            amount: healed,
            vfx: 'heal_lotus',
            actorState: buildUnitSnapshot(unit),
            targetState: buildUnitSnapshot(unit),
            noteZh: `${unit.aliasZh}憑「${RELICS.jiuhua_pill.zh}」回復 ${healed} 生命`,
            noteEn: `${unit.aliasEn} regenerates ${healed} HP (${RELICS.jiuhua_pill.en})`,
          });
        }
      }

      if (unit.alive && unit.hp / unit.maxHp < 0.75) {
        const jySkill = findMatchingPassive(unit, 'jiuyang_heal', units, round);
        if (jySkill) {
          unit.pp -= jySkill.cost || 1;
          recordUnitStat(unit.uid, 'passivesTriggered', 1);
          const healed = applyHealing(unit, unit.maxHp * (jySkill.healPct || 0.24), unit.side, unit.uid);
          emit({
            type: 'heal',
            round,
            actorUid: unit.uid,
            targetUid: unit.uid,
            skillId: jySkill.id,
            passive: jySkill.id,
            amount: healed,
            vfx: jySkill.vfx,
            actorState: buildUnitSnapshot(unit),
            targetState: buildUnitSnapshot(unit),
            noteZh: `${unit.aliasZh}運轉「${jySkill.zh}」，回復 ${healed} 生命！`,
            noteEn: `${unit.aliasEn} activates ${jySkill.en}, restoring ${healed} HP!`,
          });
        }
      }

      if (unit.alive && unit.hp < unit.maxHp) {
        const wujiSkill = findMatchingPassive(unit, 'wuji_restore', units, round);
        if (wujiSkill) {
          unit.pp -= wujiSkill.cost || 1;
          recordUnitStat(unit.uid, 'passivesTriggered', 1);
          const sameRowAllies = getAliveBySide(units, unit.side)
            .filter((a) => a.row === unit.row)
            .sort(compareSlot);
          for (const ally of sameRowAllies) {
            const healed = applyHealing(ally, ally.maxHp * (wujiSkill.rowHealPct || 0.18), unit.side, unit.uid);
            emit({
              type: 'heal',
              round,
              actorUid: unit.uid,
              targetUid: ally.uid,
              skillId: wujiSkill.id,
              passive: wujiSkill.id,
              amount: healed,
              vfx: wujiSkill.vfx,
              actorState: buildUnitSnapshot(unit),
              targetState: buildUnitSnapshot(ally),
              noteZh: `${unit.aliasZh}運轉「${wujiSkill.zh}」，為${ally.aliasZh}回復 ${healed} 生命！`,
              noteEn: `${unit.aliasEn}'s ${wujiSkill.en} heals ${ally.aliasEn} for ${healed} HP!`,
            });
          }
        }
      }

      // Sweeping Monk foguang_revive (round_end): revive 1 fallen ally once per battle, else heal lowest-HP ally
      if (unit.alive && unit.skills.includes('foguang_revive')) {
        const fallenAllies = units
          .filter((a) => a.side === unit.side && !a.alive)
          .sort(compareSlot);
        if (!unit._revivedUsed && fallenAllies.length > 0) {
          const revived = fallenAllies[0];
          const fgSkill = findMatchingPassive(unit, 'foguang_revive', units, round, {
            targetAlly: revived,
          });
          if (fgSkill) {
            unit.pp -= fgSkill.cost || 1;
            unit._revivedUsed = true;
            recordUnitStat(unit.uid, 'passivesTriggered', 1);
            revived.alive = true;
            revived.debuffs = {};
            const reviveHp = Math.max(1, Math.round(revived.maxHp * (fgSkill.revivePct || 0.45)));
            revived.hp = reviveHp;
            recordUnitStat(unit.uid, 'healingDone', reviveHp);
            stats.totalHealBySide[unit.side] += reviveHp;
            stats.revives += 1;
            emit({
              type: 'unit_revived',
              round,
              actorUid: unit.uid,
              targetUid: revived.uid,
              skillId: fgSkill.id,
              passive: fgSkill.id,
              amount: reviveHp,
              vfx: fgSkill.vfx,
              actorState: buildUnitSnapshot(unit),
              targetState: buildUnitSnapshot(revived),
              noteZh: `${unit.aliasZh}施展「${fgSkill.zh}」，金蓮綻放復活${revived.aliasZh}（${reviveHp} 生命）！`,
              noteEn: `${unit.aliasEn} invokes ${fgSkill.en}, reviving ${revived.aliasEn} with ${reviveHp} HP!`,
            });
          }
        } else {
          const injuredAllies = getAliveBySide(units, unit.side)
            .filter((a) => a.hp < a.maxHp)
            .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || a.hp - b.hp || compareSlot(a, b));
          if (injuredAllies.length > 0) {
            const patient = injuredAllies[0];
            const fgSkill = findMatchingPassive(unit, 'foguang_revive', units, round, {
              targetAlly: patient,
            });
            if (fgSkill) {
              unit.pp -= fgSkill.cost || 1;
              recordUnitStat(unit.uid, 'passivesTriggered', 1);
              const healed = applyHealing(
                patient,
                patient.maxHp * (fgSkill.healPct || 0.26),
                unit.side,
                unit.uid
              );
              emit({
                type: 'heal',
                round,
                actorUid: unit.uid,
                targetUid: patient.uid,
                skillId: fgSkill.id,
                passive: fgSkill.id,
                amount: healed,
                vfx: fgSkill.vfx,
                actorState: buildUnitSnapshot(unit),
                targetState: buildUnitSnapshot(patient),
                noteZh: `${unit.aliasZh}以「${fgSkill.zh}」護持${patient.aliasZh}，回復 ${healed} 生命！`,
                noteEn: `${unit.aliasEn}'s ${fgSkill.en} heals ${patient.aliasEn} for ${healed} HP!`,
              });
            }
          }
        }
      }

      // yijin_jing relic: round-end % heal & self-cleanse
      if (unit.alive && unit.relicProps.roundEndHealPct > 0 && unit.hp < unit.maxHp) {
        const healed = applyHealing(
          unit,
          unit.maxHp * unit.relicProps.roundEndHealPct,
          unit.side,
          unit.uid
        );
        if (healed > 0) {
          emit({
            type: 'heal',
            round,
            actorUid: unit.uid,
            targetUid: unit.uid,
            skillId: 'yijin_jing',
            amount: healed,
            vfx: 'heal_lotus',
            actorState: buildUnitSnapshot(unit),
            targetState: buildUnitSnapshot(unit),
            noteZh: `${unit.aliasZh}運轉「${RELICS.yijin_jing.zh}」洗髓回春，回復 ${healed} 生命`,
            noteEn: `${unit.aliasEn} recovers ${healed} HP from ${RELICS.yijin_jing.en}`,
          });
        }
      }

      if (unit.alive && unit.relicProps.roundEndCleanse && Object.keys(unit.debuffs).length > 0) {
        unit.debuffs = {};
        emit({
          type: 'cleanse',
          round,
          actorUid: unit.uid,
          targetUid: unit.uid,
          skillId: 'yijin_jing',
          amount: 0,
          vfx: 'heal_lotus',
          actorState: buildUnitSnapshot(unit),
          targetState: buildUnitSnapshot(unit),
          noteZh: `${unit.aliasZh}憑「${RELICS.yijin_jing.zh}」自動淨化自身異常！`,
          noteEn: `${unit.aliasEn} cleanses self via ${RELICS.yijin_jing.en}!`,
        });
      }

      const sideFormation = unit.side === 'player' ? playerFormationObj : enemyFormationObj;
      const teamRegenPct = sideFormation?.effects?.teamRegenPct || 0;
      if (unit.alive && teamRegenPct > 0 && unit.hp < unit.maxHp) {
        const healed = applyHealing(unit, unit.maxHp * teamRegenPct, unit.side, unit.uid);
        if (healed > 0) {
          emit({
            type: 'heal',
            round,
            actorUid: unit.uid,
            targetUid: unit.uid,
            skillId: sideFormation.id,
            amount: healed,
            vfx: 'heal_lotus',
            actorState: buildUnitSnapshot(unit),
            targetState: buildUnitSnapshot(unit),
            noteZh: `${unit.aliasZh}受「${sideFormation.zh}」溫養回復 ${healed} 生命`,
            noteEn: `${unit.aliasEn} recovers ${healed} HP (${sideFormation.en})`,
          });
        }
      }

      if (unit.alive) {
        for (const key of Object.keys(unit.debuffs)) {
          unit.debuffs[key] -= 1;
          if (unit.debuffs[key] <= 0) {
            delete unit.debuffs[key];
          }
        }
      }
    }

    if (getAliveBySide(units, 'player').length === 0 || getAliveBySide(units, 'enemy').length === 0) {
      break;
    }
    if (!units.some((u) => u.alive && u.ap > 0)) {
      break;
    }
  }

  // ── 4. Winner Determination & Contribution/MVP Summary ──
  const playerAlive = getAliveBySide(units, 'player').length;
  const enemyAlive = getAliveBySide(units, 'enemy').length;
  const playerHpPct = computeHpPct(units, 'player');
  const enemyHpPct = computeHpPct(units, 'enemy');

  let winner = 'draw';
  if (enemyAlive === 0 && playerAlive > 0) {
    winner = 'player';
  } else if (playerAlive === 0 && enemyAlive > 0) {
    winner = 'enemy';
  } else if (playerHpPct > enemyHpPct) {
    winner = 'player';
  } else if (enemyHpPct > playerHpPct) {
    winner = 'enemy';
  }

  emit({
    type: 'battle_end',
    round: roundsPlayed,
    winner,
    playerHpPct,
    enemyHpPct,
    rounds: roundsPlayed,
    noteZh:
      winner === 'player'
        ? `我軍大勝！（剩餘生命 ${playerHpPct}% vs ${enemyHpPct}%）`
        : winner === 'enemy'
          ? `戰敗！（剩餘生命 ${playerHpPct}% vs ${enemyHpPct}%）`
          : `旗鼓相當，戰成平手！（${playerHpPct}% vs ${enemyHpPct}%）`,
    noteEn:
      winner === 'player'
        ? `Victory! (${playerHpPct}% vs ${enemyHpPct}%)`
        : winner === 'enemy'
          ? `Defeat! (${playerHpPct}% vs ${enemyHpPct}%)`
          : `Draw! (${playerHpPct}% vs ${enemyHpPct}%)`,
  });

  stats.totalEvents = events.length;

  const getContribution = (s) =>
    s.damageDealt + s.healingDone * 1.15 + s.passivesTriggered * 25 + s.kills * 35;

  const unitStats = [...unitStatsMap.values()].sort((a, b) => {
    if (a.side !== b.side) return a.side === 'player' ? -1 : 1;
    return getContribution(b) - getContribution(a);
  });
  const topPlayer = unitStats.find((s) => s.side === 'player');
  const mvpUid = topPlayer ? topPlayer.uid : null;

  return {
    winner,
    seed,
    rounds: roundsPlayed,
    playerHpPct,
    enemyHpPct,
    playerAlive,
    enemyAlive,
    playerTotal: playerUnits.length,
    enemyTotal: enemyUnits.length,
    initialUnits,
    finalUnits: units.map(buildUnitSnapshot),
    bonds,
    events,
    stats,
    unitStats,
    mvpUid,
  };
}

export function previewBattle(playerPlacements = [], enemyPlacements = [], options = {}) {
  const result = simulateBattle(playerPlacements, enemyPlacements, options);
  return {
    winner: result.winner,
    playerHpPct: result.playerHpPct,
    enemyHpPct: result.enemyHpPct,
    playerAlive: result.playerAlive,
    enemyAlive: result.enemyAlive,
    playerTotal: result.playerTotal,
    enemyTotal: result.enemyTotal,
    initialUnits: result.initialUnits,
    finalUnits: result.finalUnits,
    bonds: result.bonds,
    stats: result.stats,
    unitStats: result.unitStats,
    mvpUid: result.mvpUid,
  };
}
