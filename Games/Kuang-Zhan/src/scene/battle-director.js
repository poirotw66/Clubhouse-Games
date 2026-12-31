// Cinematic Battle Director for Kuang-Zhan (狂戰).
// Plays deterministic battleResult events sequentially via update(dt) —
// zero setTimeout leaks, speed scaling (1x/2x/3x), pause/resume, hit-stop,
// camera push-ins, melee/cover dashes, VFX triggers, floating text, and skipToEnd().

import * as THREE from 'three';
import { HEROES, SKILLS, STRATAGEMS } from '../data/roster.js';
import { getSlotWorldPosition } from './wuxia-stage.js';

const MAJOR_PASSIVES = new Set([
  'qiankun',
  'liaodi',
  'xiada',
  'meiying',
  'sanchi_wall',
  'foguang_revive',
  'kongming_dodge',
  'wantong_taunt',
]);

function normalizeUnitCollection(raw) {
  if (!raw) return [];
  if (raw instanceof Map) return Array.from(raw.values());
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'object') {
    return Object.entries(raw).map(([key, val]) => (val && !val.uid ? { ...val, uid: key } : val));
  }
  return [];
}

function getHeroName(unitInfo, uid) {
  if (unitInfo?.aliasZh) return unitInfo.aliasZh;
  if (unitInfo?.nameZh) return unitInfo.nameZh;
  const heroId = unitInfo?.heroId || (typeof uid === 'string' ? uid.split('_').slice(3).join('_') : '');
  const h = HEROES[heroId];
  return h ? h.zh : (unitInfo?.en || heroId || '俠客');
}

function getHeroSide(unitInfo, uid) {
  if (unitInfo?.side) return unitInfo.side;
  if (typeof uid === 'string' && uid.startsWith('enemy_')) return 'enemy';
  return 'player';
}

export function createBattleDirector(stage, callbacks = {}) {
  const {
    onBanner,
    onFloatingText,
    onUnitState,
    onUltimateCutin,
    onLog,
    onProgress,
    onComplete,
  } = callbacks;

  let playing = false;
  let paused = false;
  let speed = 1;
  let currentResult = null;
  let events = [];
  let eventIndex = 0;
  let waitTimer = 0;
  let hitStopTimer = 0;
  let completed = false;

  const unitMeta = new Map(); // uid -> snapshot/meta (name, side, row, col, heroId)
  const unitHome = new Map(); // uid -> Vector3 home slot
  const unitMoves = new Map(); // uid -> { targetPos: Vector3, speed: number }
  const activeCoverMap = new Map(); // targetUid -> coverUid during current beat

  function resolveUnitPos(uid) {
    const model = stage?.getUnitModel?.(uid);
    if (model?.root) {
      return model.root.position.clone();
    }
    const home = unitHome.get(uid) || stage?.getUnitHomePos?.(uid);
    if (home) return home.clone();
    const meta = unitMeta.get(uid);
    if (meta) return getSlotWorldPosition(meta.side, meta.row, meta.col);
    return new THREE.Vector3(0, 0, 0);
  }

  function resolveHeadWorldPos(uid) {
    const model = stage?.getUnitModel?.(uid);
    if (model?.getHeadAnchor) return model.getHeadAnchor();
    const p = resolveUnitPos(uid);
    return new THREE.Vector3(p.x, p.y + 2.15, p.z);
  }

  function recordUnitMeta(rawUnit) {
    if (!rawUnit || !rawUnit.uid) return;
    const prev = unitMeta.get(rawUnit.uid) || {};
    const side = rawUnit.side || prev.side || getHeroSide(rawUnit, rawUnit.uid);
    const row = typeof rawUnit.row === 'number' ? rawUnit.row : (prev.row ?? 0);
    const col = typeof rawUnit.col === 'number' ? rawUnit.col : (prev.col ?? 1);
    const heroId = rawUnit.heroId || prev.heroId || '';
    unitMeta.set(rawUnit.uid, { ...prev, ...rawUnit, side, row, col, heroId });
    if (!unitHome.has(rawUnit.uid)) {
      const fromStage = stage?.getUnitHomePos?.(rawUnit.uid);
      unitHome.set(rawUnit.uid, fromStage ? fromStage.clone() : getSlotWorldPosition(side, row, col));
    }
  }

  function isUnitDefeated(state) {
    if (!state) return false;
    if (typeof state.hp === 'number' && state.hp <= 0) return true;
    if (typeof state.alive === 'boolean' && !state.alive) return true;
    return Boolean(state.defeated);
  }

  function triggerStageVfx(vfxType, fromPos, toPos, options) {
    if (stage?.spawnSkillVfx) {
      stage.spawnSkillVfx(vfxType, fromPos, toPos, options);
    } else {
      stage?.spawnVfx?.(vfxType, fromPos, toPos, options);
    }
  }

  function emitUnitState(uid, state) {
    if (!uid || !state) return;
    recordUnitMeta({ ...state, uid });
    const model = stage?.getUnitModel?.(uid);
    if (model && (typeof state.hp === 'number' || typeof state.alive === 'boolean' || 'defeated' in state)) {
      model.setDefeated(isUnitDefeated(state));
    }
    if (onUnitState) onUnitState(uid, state);
  }

  function emitFloat(uid, text, tone = 'damage') {
    if (!onFloatingText || !text) return;
    onFloatingText({
      uid,
      worldPos: resolveHeadWorldPos(uid),
      text,
      tone,
    });
  }

  function setMoveTarget(uid, targetPos, moveSpeed = 10, opts = {}) {
    if (!uid || !targetPos) return;
    const model = stage?.getUnitModel?.(uid);
    const startPos = model?.root ? model.root.position.clone() : resolveUnitPos(uid);
    const dest = new THREE.Vector3(targetPos.x, 0, targetPos.z);
    const totalDist = Math.max(0.01, Math.hypot(dest.x - startPos.x, dest.z - startPos.z));
    const forward = opts.forward !== undefined ? Boolean(opts.forward) : true;
    const hopHeight = opts.hopHeight !== undefined ? opts.hopHeight : (totalDist > 1.4 ? Math.min(0.85, totalDist * 0.14) : 0.18);
    unitMoves.set(uid, {
      startPos,
      targetPos: dest,
      totalDist,
      speed: moveSpeed,
      forward,
      hopHeight,
      facePos: opts.facePos ? opts.facePos.clone() : null,
    });
    model?.setMoving?.(true, forward);
  }

  function returnAllToHome(moveSpeed = 8.5) {
    for (const [uid, home] of unitHome.entries()) {
      const model = stage?.getUnitModel?.(uid);
      if (!model?.root) continue;
      if (model.root.position.distanceToSquared(home) > 0.0025) {
        setMoveTarget(uid, home, moveSpeed, { forward: false, hopHeight: 0.42 });
      }
    }
  }

  function snapAllToHome() {
    unitMoves.clear();
    for (const [uid, home] of unitHome.entries()) {
      const model = stage?.getUnitModel?.(uid);
      if (model?.root) {
        model.root.position.copy(home);
        const side = unitMeta.get(uid)?.side || getHeroSide(null, uid);
        model.root.rotation.y = side === 'player' ? Math.PI * 0.38 : -Math.PI * 0.38;
        model.setMoving?.(false);
        model.resetPose?.();
      }
    }
  }

  function focusCameraMid(posA, posB, zoomStrength = 0.25) {
    if (!stage?.setCameraTarget) return;
    const midX = (posA.x + posB.x) * 0.5;
    const midZ = (posA.z + posB.z) * 0.5;
    const camPos = new THREE.Vector3(
      midX * 0.28,
      THREE.MathUtils.lerp(5.5, 4.35, zoomStrength),
      THREE.MathUtils.lerp(12.2, 9.9, zoomStrength) + midZ * 0.22
    );
    const lookAt = new THREE.Vector3(midX * 0.45, 1.15, midZ * 0.45);
    stage.setCameraTarget(camPos, lookAt, 5.0);
  }

  function focusCameraHero(pos, zoomStrength = 0.38) {
    if (!stage?.setCameraTarget) return;
    const camPos = new THREE.Vector3(
      pos.x * 0.36,
      THREE.MathUtils.lerp(5.5, 4.1, zoomStrength),
      THREE.MathUtils.lerp(12.2, 9.4, zoomStrength) + pos.z * 0.24
    );
    const lookAt = new THREE.Vector3(pos.x * 0.58, 1.2, pos.z * 0.5);
    stage.setCameraTarget(camPos, lookAt, 5.4);
  }

  function applyDamageFloat(ev) {
    const amt = Math.max(0, Math.round(ev.amount ?? 0));
    const victimUid = ev.targetUid || ev.coverUid;
    if (!victimUid) return;
    if (ev.crit) {
      emitFloat(victimUid, `暴擊 -${amt}!`, 'crit');
    } else if (ev.effectiveTag === 'super' || ev.effectiveTag === 'weak' || ev.effectiveTag === 'counter') {
      emitFloat(victimUid, `剋制 -${amt}!`, 'super');
    } else if (ev.effectiveTag === 'guard' || ev.effectiveTag === 'covered' || ev.effectiveTag === 'parry') {
      emitFloat(victimUid, `格擋 -${amt}`, 'guard');
    } else {
      emitFloat(victimUid, `-${amt}`, 'damage');
    }
  }

  function formatDebuffText(noteZh, skill, debuffType = '') {
    const hint = `${noteZh || ''} ${skill?.debuff || ''} ${debuffType || ''}`.toLowerCase();
    if (hint.includes('封穴') || hint.includes('seal')) return '封穴!';
    if (hint.includes('盲') || hint.includes('blind')) return '致盲!';
    if (hint.includes('毒') || hint.includes('poison')) return '中毒!';
    if (hint.includes('灼') || hint.includes('burn')) return '灼燒!';
    if (hint.includes('先攻') || hint.includes('速') || hint.includes('init')) return '減速!';
    if (hint.includes('defdown') || hint.includes('破甲') || hint.includes('破') || hint.includes('def')) return '破甲!';
    if (hint.includes('atkdown') || hint.includes('削攻') || hint.includes('攻') || hint.includes('atk')) return '削攻!';
    return '破防!';
  }

  function processEvent(ev) {
    if (!ev) return 0.1;

    const skill = ev.skillId ? SKILLS[ev.skillId] : null;
    const actorMeta = unitMeta.get(ev.actorUid);
    const coverMeta = unitMeta.get(ev.coverUid);
    const actorName = getHeroName(actorMeta, ev.actorUid);
    const actorSide = getHeroSide(actorMeta, ev.actorUid);
    const actorModel = ev.actorUid ? stage?.getUnitModel?.(ev.actorUid) : null;
    const targetModel = ev.targetUid ? stage?.getUnitModel?.(ev.targetUid) : null;
    const coverModel = ev.coverUid ? stage?.getUnitModel?.(ev.coverUid) : null;

    if (onLog) onLog(ev);

    let duration = 0.4;

    switch (ev.type) {
      case 'battle_start': {
        stage?.resetCamera?.();
        if (onBanner) {
          onBanner({
            actorName: '群雄交鋒',
            skillName: ev.noteZh || ev.noteEn || '開戰！',
            kind: 'system',
            side: 'neutral',
            isPassive: false,
          });
        }
        duration = 0.58;
        break;
      }

      case 'bond_activate': {
        if (onBanner) {
          onBanner({
            actorName: actorSide === 'enemy' ? '敵軍' : '我軍',
            skillName: ev.noteZh || ev.noteEn || '同心結陣',
            kind: 'bond',
            side: actorSide,
            isPassive: true,
          });
        }
        const aPos = ev.actorUid ? resolveUnitPos(ev.actorUid) : null;
        const tPos = ev.targetUid ? resolveUnitPos(ev.targetUid) : null;
        if (aPos) stage?.spawnVfx?.('qi_aura', aPos, aPos, { color: '#ffd966' });
        if (tPos && ev.targetUid !== ev.actorUid) stage?.spawnVfx?.('qi_aura', tPos, tPos, { color: '#ffd966' });
        duration = 0.55;
        break;
      }

      case 'stratagem_activate': {
        const stratSide = ev.side === 'enemy' ? 'enemy' : 'player';
        const isHostile = ev.stratagemId === 'armor_shatter' || ev.stratagemId === 'toxic_smoke';
        const fromCenter = new THREE.Vector3(stratSide === 'enemy' ? 3.1 : -3.1, 0.5, 0);
        const targetSide = ev.targetSide || (isHostile ? (stratSide === 'player' ? 'enemy' : 'player') : stratSide);
        const targetCenter = new THREE.Vector3(targetSide === 'enemy' ? 3.1 : -3.1, 0.5, 0);
        if (onBanner) {
          onBanner({
            actorName: ev.side === 'enemy' ? '敵軍錦囊' : '我軍錦囊',
            skillName: STRATAGEMS[ev.stratagemId]?.zh || ev.noteZh || '錦囊妙計',
            kind: 'stratagem',
            side: ev.side || 'player',
            isPassive: true,
          });
        }
        stage?.spawnVfx?.(ev.vfx || 'stratagem_burst', fromCenter, targetCenter, { side: ev.side });
        stage?.shake?.(0.18, 0.2);
        duration = 0.62;
        break;
      }

      case 'bond_ultimate': {
        const partnerUid = ev.partnerUid;
        const partnerMeta = partnerUid ? unitMeta.get(partnerUid) : null;
        const partnerModel = partnerUid ? stage?.getUnitModel?.(partnerUid) : null;
        const partnerName = partnerUid ? getHeroName(partnerMeta, partnerUid) : '';
        const centerX = actorSide === 'player' ? -0.95 : 0.95;
        const duoCenter = new THREE.Vector3(centerX, 0, 0);
        const enemyCenter = ev.targetUid
          ? resolveUnitPos(ev.targetUid)
          : new THREE.Vector3(actorSide === 'player' ? 3.15 : -3.15, 0, 0);

        if (partnerUid && partnerModel && ev.actorUid) {
          setMoveTarget(ev.actorUid, new THREE.Vector3(centerX, 0, -0.85), 18, { hopHeight: 0.72, facePos: enemyCenter });
          setMoveTarget(partnerUid, new THREE.Vector3(centerX, 0, 0.85), 18, { hopHeight: 0.72, facePos: enemyCenter });
        } else if (ev.actorUid) {
          setMoveTarget(ev.actorUid, duoCenter, 18, { hopHeight: 0.72, facePos: enemyCenter });
        }

        actorModel?.triggerPose?.('ultimate', 0.92);
        partnerModel?.triggerPose?.('ultimate', 0.92);
        focusCameraHero(duoCenter, 0.52);

        const skillZh = ev.skillZh || ev.noteZh || '合體奧義';
        const skillEn = ev.skillEn || ev.noteEn || 'Bond Ultimate';
        const actorHeroId = actorMeta?.heroId || (typeof ev.actorUid === 'string' ? ev.actorUid.split('_').slice(3).join('_') : '');
        const partnerHeroId = partnerMeta?.heroId || (typeof partnerUid === 'string' ? partnerUid.split('_').slice(3).join('_') : '');
        if (onUltimateCutin) {
          onUltimateCutin({
            bondId: ev.bondId || '',
            actorName,
            partnerName,
            actorHeroId,
            partnerHeroId,
            skillZh,
            skillEn,
            side: actorSide,
          });
        }
        if (onBanner) {
          onBanner({
            actorName: partnerName ? `${actorName} × ${partnerName}` : actorName,
            actorHeroId,
            skillName: ev.skillZh || ev.skillEn || '合體奧義',
            kind: 'bond_ultimate',
            side: actorSide,
            isPassive: false,
            isUltimate: true,
          });
        }

        stage?.spawnVfx?.(ev.vfx || 'bond_xialv', duoCenter, enemyCenter, { crit: true, side: actorSide });
        if (ev.vfxSecondary) {
          stage?.spawnVfx?.(ev.vfxSecondary, duoCenter, enemyCenter, { crit: true, side: actorSide });
        }

        hitStopTimer = 0.09;
        stage?.shake?.(0.36, 0.34);
        duration = 0.92;
        break;
      }

      case 'round_start': {
        returnAllToHome(8.0);
        activeCoverMap.clear();
        stage?.resetCamera?.();
        if (onBanner) {
          onBanner({
            actorName: `第 ${ev.round ?? 1} 回合`,
            skillName: `Round ${ev.round ?? 1}`,
            kind: 'round',
            side: 'neutral',
            isPassive: false,
          });
        }
        duration = 0.5;
        break;
      }

      case 'action_start': {
        returnAllToHome(9.0);
        activeCoverMap.clear();
        const actorPos = ev.actorUid ? resolveUnitPos(ev.actorUid) : new THREE.Vector3();
        const targetPos = ev.targetUid ? resolveUnitPos(ev.targetUid) : actorPos;
        focusCameraMid(actorPos, targetPos, 0.24);
        if (actorModel) {
          actorModel.triggerPose(skill?.damageType === 'heal' || skill?.reach === 'ranged' ? 'cast' : 'attack', 0.34);
        }
        if (onBanner) {
          onBanner({
            actorName,
            actorHeroId: actorMeta?.heroId || '',
            skillName: skill?.zh || ev.noteZh || ev.skillId || '',
            kind: skill?.kind || 'active',
            side: actorSide,
            isPassive: false,
          });
        }
        duration = 0.38;
        break;
      }

      case 'passive_trigger': {
        const isMajor = MAJOR_PASSIVES.has(ev.skillId);
        const actorPos = ev.actorUid ? resolveUnitPos(ev.actorUid) : new THREE.Vector3();
        if (isMajor) {
          focusCameraHero(actorPos, 0.42);
        }
        if (actorModel) {
          const passivePose = (
            ev.skillId === 'jiuyin_guard' ||
            ev.skillId === 'xiada' ||
            ev.skillId === 'sanchi_wall' ||
            ev.skillId === 'wantong_taunt'
          )
            ? 'guard'
            : ev.skillId === 'kongming_dodge'
              ? 'evade'
              : 'cast';
          actorModel.triggerPose(passivePose, 0.45);
        }
        triggerStageVfx(ev.vfx || skill?.vfx || 'qi_aura', actorPos, actorPos, { side: actorSide });
        if (onBanner) {
          onBanner({
            actorName,
            actorHeroId: actorMeta?.heroId || '',
            skillName: skill?.zh || ev.noteZh || ev.skillId || '被動發動',
            kind: 'passive',
            side: actorSide,
            isPassive: true,
          });
        }
        duration = isMajor ? 0.5 : 0.4;
        break;
      }

      case 'cover_intercept': {
        const coverUid = ev.coverUid || ev.actorUid;
        const protectedUid = ev.targetUid;
        if (coverUid && protectedUid) {
          activeCoverMap.set(protectedUid, coverUid);
          const allyPos = resolveUnitPos(protectedUid);
          const attackerPos = ev.actorUid && ev.actorUid !== coverUid
            ? resolveUnitPos(ev.actorUid)
            : new THREE.Vector3(allyPos.x + (getHeroSide(coverMeta, coverUid) === 'player' ? 2 : -2), 0, allyPos.z);
          const dir = attackerPos.clone().sub(allyPos);
          dir.y = 0;
          if (dir.lengthSq() > 0.0001) dir.normalize();
          const interceptPos = allyPos.clone().addScaledVector(dir, 0.92);
          setMoveTarget(coverUid, interceptPos, 15, {
            forward: true,
            hopHeight: 0.34,
            facePos: attackerPos,
          });
          focusCameraHero(interceptPos, 0.36);

          const interceptModel = stage?.getUnitModel?.(coverUid);
          interceptModel?.triggerPose?.('guard', 0.55);
          stage?.spawnVfx?.('golden_guard', interceptPos, interceptPos);
          emitFloat(coverUid, '護衛!', 'gold');
          if (onBanner) {
            const cMeta = unitMeta.get(coverUid);
            onBanner({
              actorName: getHeroName(cMeta, coverUid),
              actorHeroId: cMeta?.heroId || '',
              skillName: skill?.zh || '俠之大者',
              kind: 'passive',
              side: getHeroSide(cMeta, coverUid),
              isPassive: true,
            });
          }
        }
        duration = 0.48;
        break;
      }

      case 'attack_hit': {
        const actorPos = ev.actorUid ? resolveUnitPos(ev.actorUid) : new THREE.Vector3();
        const victimUid = ev.targetUid || ev.coverUid;
        const victimPos = victimUid ? resolveUnitPos(victimUid) : new THREE.Vector3();
        const isMelee = skill ? (skill.reach === 'melee' || skill.reach === 'aerial') : (actorPos.distanceTo(victimPos) < 6.0);

        if (isMelee && ev.actorUid && victimUid && ev.actorUid !== victimUid) {
          const dir = victimPos.clone().sub(actorPos);
          dir.y = 0;
          const dist = dir.length();
          if (dist > 1.2) {
            dir.normalize();
            const strikeSpot = victimPos.clone().addScaledVector(dir, -1.18);
            setMoveTarget(ev.actorUid, strikeSpot, 16, {
              forward: true,
              hopHeight: skill?.reach === 'aerial' ? 1.15 : 0.45,
              facePos: victimPos,
            });
          }
        }

        if (actorModel && ev.actorUid !== victimUid) {
          const strikePose = isMelee ? (ev.crit ? 'heavy' : 'attack') : 'cast';
          actorModel.triggerPose(strikePose, ev.crit ? 0.54 : 0.44);
        }

        const guarded = ev.effectiveTag === 'guard' || ev.effectiveTag === 'covered' || ev.effectiveTag === 'parry';
        const hitTargetModel = victimUid ? stage?.getUnitModel?.(victimUid) : targetModel;
        if (hitTargetModel) {
          hitTargetModel.triggerPose(guarded ? 'guard' : 'hit', 0.36);
        }

        const vfxType = ev.vfx || skill?.vfx || 'azure_slash';
        stage?.spawnVfx?.(vfxType, actorPos, victimPos, { crit: ev.crit, side: actorSide });

        const isKill = ev.targetState && typeof ev.targetState.hp === 'number' && ev.targetState.hp <= 0;
        if (ev.crit || isKill) {
          hitStopTimer = 0.06;
          stage?.shake?.(ev.crit ? 0.3 : 0.24, 0.24);
        } else {
          stage?.shake?.(0.11, 0.13);
        }

        applyDamageFloat(ev);
        duration = ev.crit ? 0.54 : 0.48;
        break;
      }

      case 'evade': {
        const victimUid = ev.targetUid || ev.actorUid;
        const vModel = victimUid ? stage?.getUnitModel?.(victimUid) : null;
        vModel?.triggerPose?.('evade', 0.38);
        const vPos = victimUid ? resolveUnitPos(victimUid) : new THREE.Vector3();
        if (ev.vfx) {
          triggerStageVfx(ev.vfx, vPos, vPos);
        } else if (vModel && (vModel.heroId === 'dongfang' || vModel.heroId === 'xiaolongnv')) {
          stage?.spawnVfx?.('phantom_dash', vPos, vPos);
        }
        emitFloat(victimUid, '閃避!', 'evade');
        duration = 0.38;
        break;
      }

      case 'heal': {
        const tUid = ev.targetUid || ev.actorUid;
        const aPos = ev.actorUid ? resolveUnitPos(ev.actorUid) : new THREE.Vector3();
        const tPos = tUid ? resolveUnitPos(tUid) : aPos;
        actorModel?.triggerPose?.('cast', 0.38);
        stage?.spawnVfx?.(ev.vfx || skill?.vfx || 'heal_lotus', aPos, tPos);
        emitFloat(tUid, `+${Math.max(0, Math.round(ev.amount ?? 0))}`, 'heal');
        duration = 0.42;
        break;
      }

      case 'counter_attack':
      case 'pursuit': {
        const isCounter = ev.type === 'counter_attack';
        const actorPos = ev.actorUid ? resolveUnitPos(ev.actorUid) : new THREE.Vector3();
        const victimUid = ev.targetUid;
        const victimPos = victimUid ? resolveUnitPos(victimUid) : new THREE.Vector3();
        if (onBanner) {
          onBanner({
            actorName,
            skillName: skill?.zh || (isCounter ? '反擊!' : '追擊!'),
            kind: 'passive',
            side: actorSide,
            isPassive: true,
          });
        }
        if (isCounter && ev.actorUid && victimUid && ev.actorUid !== victimUid) {
          const dir = victimPos.clone().sub(actorPos);
          dir.y = 0;
          if (dir.length() > 1.2) {
            dir.normalize();
            setMoveTarget(ev.actorUid, victimPos.clone().addScaledVector(dir, -1.2), 16, {
              forward: true,
              hopHeight: 0.42,
              facePos: victimPos,
            });
          }
        }
        actorModel?.triggerPose?.(isCounter ? (ev.crit ? 'heavy' : 'attack') : 'cast', ev.crit ? 0.5 : 0.42);
        targetModel?.triggerPose?.('hit', 0.36);
        const vfxType = ev.vfx || skill?.vfx || (isCounter ? 'parry_flash' : 'crimson_pierce');
        stage?.spawnVfx?.(vfxType, actorPos, victimPos, { crit: ev.crit, side: actorSide });
        stage?.shake?.(ev.crit ? 0.24 : 0.13, 0.16);
        applyDamageFloat(ev);
        duration = 0.44;
        break;
      }

      case 'cleanse': {
        const tUid = ev.targetUid || ev.actorUid;
        const tPos = tUid ? resolveUnitPos(tUid) : new THREE.Vector3();
        actorModel?.triggerPose?.('cast', 0.34);
        stage?.spawnVfx?.(ev.vfx || 'heal_lotus', tPos, tPos);
        emitFloat(tUid, '淨化!', 'heal');
        duration = 0.36;
        break;
      }

      case 'buff':
      case 'buff_apply': {
        const tUid = ev.targetUid || ev.actorUid;
        const tPos = tUid ? resolveUnitPos(tUid) : new THREE.Vector3();
        stage?.spawnVfx?.(ev.vfx || 'qi_aura', tPos, tPos, { color: '#ffe073' });
        emitFloat(tUid, ev.noteZh && ev.noteZh.length <= 8 ? ev.noteZh : '強化!', 'buff');
        duration = 0.34;
        break;
      }

      case 'debuff':
      case 'debuff_apply': {
        const tUid = ev.targetUid || ev.actorUid;
        const tPos = tUid ? resolveUnitPos(tUid) : new THREE.Vector3();
        const debuffKey = ev.debuff || ev.status || skill?.debuff || '';
        const isSeal = debuffKey === 'seal' || `${ev.noteZh || ''}`.includes('封穴');
        triggerStageVfx(ev.vfx || (isSeal ? 'lotus_seal' : 'jade_mist'), tPos, tPos);
        emitFloat(tUid, isSeal ? '封穴!' : formatDebuffText(ev.noteZh, skill, debuffKey), 'debuff');
        duration = isSeal ? 0.42 : 0.34;
        break;
      }

      case 'reflect': {
        const fromUid = ev.actorUid;
        const toUid = ev.targetUid;
        const fromPos = fromUid ? resolveUnitPos(fromUid) : new THREE.Vector3();
        const toPos = toUid ? resolveUnitPos(toUid) : fromPos;
        stage?.spawnVfx?.(ev.vfx || 'taiji_ring', fromPos, toPos);
        targetModel?.triggerPose?.('hit', 0.36);
        stage?.shake?.(0.16, 0.16);
        emitFloat(toUid, `反震 -${Math.max(0, Math.round(ev.amount ?? 0))}`, 'reflect');
        duration = 0.44;
        break;
      }

      case 'steal_pp': {
        const fromPos = ev.targetUid ? resolveUnitPos(ev.targetUid) : new THREE.Vector3();
        const toPos = ev.actorUid ? resolveUnitPos(ev.actorUid) : fromPos;
        stage?.spawnVfx?.('crimson_pierce', fromPos, toPos);
        emitFloat(ev.targetUid, `奪勁 -${ev.amount ?? 1} PP`, 'pp');
        duration = 0.38;
        break;
      }

      case 'refund_ap': {
        const aUid = ev.actorUid || ev.targetUid;
        const aPos = aUid ? resolveUnitPos(aUid) : new THREE.Vector3();
        stage?.spawnVfx?.('qi_aura', aPos, aPos, { color: '#70f5c4' });
        emitFloat(aUid, `回氣 +${ev.amount ?? 1} AP`, 'ap');
        duration = 0.36;
        break;
      }

      case 'dot_tick': {
        const tUid = ev.targetUid || ev.actorUid;
        const tPos = tUid ? resolveUnitPos(tUid) : new THREE.Vector3();
        const isBurn = `${ev.noteZh || ''}`.includes('灼') || `${ev.noteEn || ''}`.toLowerCase().includes('burn');
        stage?.spawnVfx?.(isBurn ? 'solar_blast' : 'jade_mist', tPos, tPos);
        stage?.getUnitModel?.(tUid)?.triggerPose?.('hit', 0.28);
        emitFloat(tUid, `-${Math.max(0, Math.round(ev.amount ?? 0))}`, 'dot');
        duration = 0.34;
        break;
      }

      case 'unit_defeated': {
        const koUid = ev.targetUid || ev.actorUid;
        const koModel = koUid ? stage?.getUnitModel?.(koUid) : null;
        koModel?.setDefeated?.(true);
        const koPos = koUid ? resolveUnitPos(koUid) : new THREE.Vector3();
        stage?.spawnVfx?.('qi_aura', koPos, koPos, { color: '#ff5274' });
        hitStopTimer = 0.06;
        stage?.shake?.(0.24, 0.22);
        emitFloat(koUid, '力竭倒地', 'ko');
        duration = 0.48;
        break;
      }

      case 'unit_revived': {
        const revUid = ev.targetUid || ev.actorUid;
        const revModel = revUid ? stage?.getUnitModel?.(revUid) : null;
        if (ev.targetState && revUid) {
          emitUnitState(revUid, ev.targetState);
        }
        revModel?.setDefeated?.(false);
        revModel?.triggerPose?.('cast', 0.55);
        const targetPos = revUid ? resolveUnitPos(revUid) : new THREE.Vector3();
        focusCameraHero(targetPos, 0.48);
        triggerStageVfx(ev.vfx || 'lotus_revive', targetPos, targetPos);
        emitFloat(revUid, '蓮華復活!', 'heal');
        if (onBanner) {
          const revMeta = unitMeta.get(revUid);
          const revSide = ev.actorUid ? actorSide : getHeroSide(revMeta, revUid);
          onBanner({
            actorName: ev.actorUid ? actorName : getHeroName(revMeta, revUid),
            actorHeroId: (ev.actorUid ? actorMeta?.heroId : revMeta?.heroId) || '',
            skillName: skill?.zh || '佛光普照',
            kind: 'passive',
            side: revSide,
            isPassive: true,
          });
        }
        duration = 0.6;
        break;
      }

      case 'battle_end': {
        returnAllToHome(8.0);
        stage?.resetCamera?.();
        const winSide = ev.winner || currentResult?.winner;
        const models = stage?.getAllModels?.();
        if (models && winSide) {
          const iter = models instanceof Map ? models.entries() : Object.entries(models);
          for (const [uid, model] of iter) {
            const side = unitMeta.get(uid)?.side || getHeroSide(null, uid);
            const finalState = unitMeta.get(uid);
            const alive = !finalState || !isUnitDefeated(finalState);
            if (side === winSide && alive) {
              model.triggerPose?.('victory', 3.0);
            }
          }
        }
        if (onBanner) {
          const label = winSide === 'player' ? '大獲全勝' : winSide === 'enemy' ? '遺憾落敗' : '平局收場';
          onBanner({
            actorName: label,
            skillName: ev.noteZh || ev.noteEn || '',
            kind: 'end',
            side: winSide || 'neutral',
            isPassive: false,
          });
        }
        duration = 0.72;
        break;
      }

      default: {
        duration = 0.25;
        break;
      }
    }

    // Emit updated authoritative unit state snapshots if carried on event
    if (ev.actorState && ev.actorUid) emitUnitState(ev.actorUid, ev.actorState);
    if (ev.targetState && ev.targetUid && ev.type !== 'unit_revived') emitUnitState(ev.targetUid, ev.targetState);
    if (ev.partnerState && ev.partnerUid) emitUnitState(ev.partnerUid, ev.partnerState);
    if (ev.coverState && ev.coverUid) emitUnitState(ev.coverUid, ev.coverState);
    if (coverModel && ev.coverState) {
      coverModel.setDefeated(isUnitDefeated(ev.coverState));
    }

    return duration;
  }

  function finishBattle() {
    if (completed) return;
    completed = true;
    playing = false;
    returnAllToHome(9.0);
    stage?.resetCamera?.();
    if (onProgress) onProgress(events.length, events.length);
    if (onComplete) onComplete(currentResult);
  }

  function play(battleResult) {
    stop();
    currentResult = battleResult || null;
    events = Array.isArray(battleResult?.events) ? battleResult.events : [];
    eventIndex = 0;
    waitTimer = 0.08;
    hitStopTimer = 0;
    completed = false;
    playing = Boolean(battleResult);

    unitMeta.clear();
    unitHome.clear();
    activeCoverMap.clear();

    const initials = normalizeUnitCollection(battleResult?.initialUnits);
    for (const u of initials) {
      recordUnitMeta(u);
      emitUnitState(u.uid, u);
    }
    snapAllToHome();
    stage?.resetCamera?.();

    if (onProgress) onProgress(0, events.length);
    if (events.length === 0 && battleResult) {
      finishBattle();
    }
  }

  function skipToEnd() {
    if (!currentResult) {
      playing = false;
      return;
    }
    hitStopTimer = 0;
    waitTimer = 0;
    eventIndex = events.length;

    const finals = normalizeUnitCollection(currentResult.finalUnits);
    for (const u of finals) {
      emitUnitState(u.uid, u);
      const model = stage?.getUnitModel?.(u.uid);
      if (model) {
        model.setDefeated(isUnitDefeated(u));
      }
    }

    snapAllToHome();
    const winSide = currentResult.winner;
    const models = stage?.getAllModels?.();
    if (models && winSide) {
      const iter = models instanceof Map ? models.entries() : Object.entries(models);
      for (const [uid, model] of iter) {
        const meta = unitMeta.get(uid);
        const side = meta?.side || getHeroSide(null, uid);
        const alive = !meta || !isUnitDefeated(meta);
        if (side === winSide && alive) {
          model.triggerPose?.('victory', 3.0);
        }
      }
    }
    finishBattle();
  }

  function stop() {
    playing = false;
    hitStopTimer = 0;
    waitTimer = 0;
    activeCoverMap.clear();
    snapAllToHome();
    stage?.resetCamera?.();
  }

  function update(dt) {
    if (paused) return;
    const rawDt = Math.min(Math.max(dt || 0, 0), 0.08);
    const scaledDt = rawDt * speed;

    // Hit-stop freezes timeline & dash motion briefly on big crits/kills
    if (hitStopTimer > 0) {
      hitStopTimer = Math.max(0, hitStopTimer - rawDt);
      return;
    }

    // Advance active unit dash/return motions smoothly with Qinggong leap arcs & target facing
    for (const [uid, move] of unitMoves.entries()) {
      const model = stage?.getUnitModel?.(uid);
      if (!model?.root) {
        unitMoves.delete(uid);
        continue;
      }
      const damp = Math.min(1, scaledDt * move.speed);
      model.root.position.x = THREE.MathUtils.lerp(model.root.position.x, move.targetPos.x, damp);
      model.root.position.z = THREE.MathUtils.lerp(model.root.position.z, move.targetPos.z, damp);
      const remDist = Math.hypot(
        move.targetPos.x - model.root.position.x,
        move.targetPos.z - model.root.position.z
      );
      const progress = THREE.MathUtils.clamp(1 - remDist / Math.max(0.01, move.totalDist), 0, 1);
      model.root.position.y = Math.sin(progress * Math.PI) * (move.hopHeight || 0);

      // Smoothly turn character toward strike target when advancing, or back to 3/4 stance when returning
      const side = unitMeta.get(uid)?.side || getHeroSide(null, uid);
      let desiredYaw = side === 'player' ? Math.PI * 0.38 : -Math.PI * 0.38;
      if (move.forward && move.facePos) {
        const dx = move.facePos.x - model.root.position.x;
        const dz = move.facePos.z - model.root.position.z;
        if (dx * dx + dz * dz > 0.01) {
          desiredYaw = Math.atan2(dx, dz);
        }
      }
      let dy = desiredYaw - model.root.rotation.y;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      model.root.rotation.y += dy * Math.min(1, scaledDt * 14);

      if (remDist < 0.05) {
        model.root.position.set(move.targetPos.x, 0, move.targetPos.z);
        if (!move.forward) {
          model.root.rotation.y = side === 'player' ? Math.PI * 0.38 : -Math.PI * 0.38;
        }
        model.setMoving?.(false);
        unitMoves.delete(uid);
      }
    }

    if (!playing) return;

    waitTimer -= scaledDt;
    if (waitTimer <= 0) {
      if (eventIndex < events.length) {
        const ev = events[eventIndex];
        eventIndex += 1;
        waitTimer = processEvent(ev);
        if (onProgress) onProgress(eventIndex, events.length);
      } else {
        finishBattle();
      }
    }
  }

  function setSpeed(s) {
    const val = Number(s);
    if (Number.isFinite(val)) {
      speed = Math.max(0.5, Math.min(4, val));
    }
  }

  function setPaused(p) {
    paused = Boolean(p);
  }

  return {
    play,
    update,
    skipToEnd,
    stop,
    setSpeed,
    setPaused,
    isPlaying: () => playing,
    isPaused: () => paused,
    getSpeed: () => speed,
  };
}
