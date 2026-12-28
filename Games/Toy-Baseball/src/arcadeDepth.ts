/**
 * Arcade depth systems: Mojo / On-Fire momentum, Traditional Chinese play-by-play
 * announcer commentary, live chasing fielders, and live diamond base-running.
 */

import { getFielders, type DefenseAlignment, type FielderId } from './fielding.ts';

export const MAX_MOJO = 100;

export interface MojoState {
  value: number;
  onFire: boolean;
  streak: number;
}

export type MojoEvent =
  | 'perfect'
  | 'hit'
  | 'homerun'
  | 'strikeout_pitched'
  | 'strikeout_batted'
  | 'run_scored'
  | 'out';

export function createMojoState(): MojoState {
  return { value: 0, onFire: false, streak: 0 };
}

export function applyMojoEvent(state: MojoState, event: MojoEvent): MojoState {
  let delta = 0;
  let nextStreak = state.streak;

  switch (event) {
    case 'homerun':
      delta = 45;
      nextStreak = state.streak + 1;
      break;
    case 'perfect':
      delta = 28;
      nextStreak = state.streak + 1;
      break;
    case 'hit':
      delta = 20;
      nextStreak = state.streak + 1;
      break;
    case 'run_scored':
      delta = 18;
      break;
    case 'strikeout_pitched':
      delta = 24;
      nextStreak = state.streak + 1;
      break;
    case 'out':
      delta = -10;
      nextStreak = 0;
      break;
    case 'strikeout_batted':
      delta = -22;
      nextStreak = 0;
      break;
  }

  const nextValue = Math.max(0, Math.min(MAX_MOJO, state.value + delta));
  let onFire = state.onFire;
  if (nextValue >= MAX_MOJO) {
    onFire = true;
  }
  if ((state.onFire && (event === 'out' || event === 'strikeout_batted')) || nextValue < 40) {
    onFire = false;
  }

  return {
    value: nextValue,
    onFire,
    streak: nextStreak,
  };
}

export type AnnouncerEvent =
  | 'homerun'
  | 'perfect_hit'
  | 'triple'
  | 'double'
  | 'single'
  | 'catch'
  | 'groundout'
  | 'strikeout'
  | 'walk'
  | 'steal_ok'
  | 'steal_out'
  | 'bunt'
  | 'on_fire'
  | 'pitch_perfect'
  | 'pitch_miss';

export interface AnnouncerContext {
  teamName?: string;
  exitVeloKmh?: number;
  distanceM?: number;
  runs?: number;
  pitchLabel?: string;
}

export function formatAnnouncerCall(
  event: AnnouncerEvent,
  ctx?: AnnouncerContext,
): string {
  const team = ctx?.teamName ? `${ctx.teamName}` : '';
  const velo = ctx?.exitVeloKmh ? `擊球初速 ${Math.round(ctx.exitVeloKmh)} km/h` : '';
  const dist = ctx?.distanceM ? `飛行距離 ${Math.round(ctx.distanceM)} 公尺` : '';
  const runsText =
    ctx?.runs && ctx.runs > 0 ? `，一口氣灌進 ${ctx.runs} 分` : '';
  const pitch = ctx?.pitchLabel ? `這顆${ctx.pitchLabel}` : '這球';

  switch (event) {
    case 'homerun': {
      const details = [dist, velo].filter(Boolean).join('、');
      const prefix = team ? `${team}轟出驚天全壘打！` : '直飛看台！全壘打紅不讓！';
      const detailTail = details ? `（${details}）` : '';
      return `${prefix}${detailTail}${runsText}！`;
    }
    case 'perfect_hit': {
      const detailTail = velo ? `，${velo}直穿防線` : '';
      return `完美咬中球心！清脆的擊球聲響徹球場${detailTail}！`;
    }
    case 'triple':
      return `球滾到外野最深處！打者全力衝刺滑進三壘，三壘安打${runsText}！`;
    case 'double':
      return `犀利穿出外野防線！一記扎實的二壘安打${runsText}！`;
    case 'single':
      return `俐落穿越內野守備，形成一壘安打${runsText}！`;
    case 'catch':
      return '外野手精準鎖定落點，美技飛撲接殺出局！';
    case 'groundout':
      return '內野手迅速趨前攔截滾地球，快傳一壘刺殺出局！';
    case 'strikeout':
      return `${pitch}精彩壓角，打者揮棒落空！拉弓三振出局！`;
    case 'walk':
      return '打者耐心選球不為所動，四壞球保送上壘！';
    case 'steal_ok':
      return '抓準投球節奏全力起跑，滑進壘包盜壘成功！';
    case 'steal_out':
      return '捕手雷射肩精準阻殺，跑者在壘包前出局，盜壘失敗！';
    case 'bunt':
      return '點出一記刁鑽的犧牲觸擊，成功護送壘上跑者推進！';
    case 'on_fire':
      return `${team ? `${team}` : '全場'}氣勢徹底點燃！進入火熱手感狀態，投打威力全面爆發！`;
    case 'pitch_perfect':
      return `極限壓角！${pitch}犀利畫過好球帶邊緣，完全無懈可擊！`;
    case 'pitch_miss':
      return `小心！${pitch}控球失投偏往紅中，給了打者絕佳機會！`;
  }
}

export interface LiveFielderPose {
  id: FielderId;
  x: number;
  y: number;
  isChasing: boolean;
  isDiving: boolean;
}

const OUTFIELD_ADJACENT: Partial<Record<FielderId, readonly FielderId[]>> = {
  LF: ['CF'],
  CF: ['LF', 'RF'],
  RF: ['CF'],
};

function clampFieldTarget(pt: { x: number; y: number }): { x: number; y: number } {
  return {
    x: Math.max(30, Math.min(770, pt.x)),
    y: Math.max(24, Math.min(470, pt.y)),
  };
}

/**
 * Smoothly animate fielders chasing a batted ball during 'hit'/'flying'/'result',
 * setting isDiving when the highlight fielder arrives within 34px on a catch/groundout.
 */
export function computeLiveFielders(
  alignment: DefenseAlignment,
  ballPos: { x: number; y: number; z: number } | null,
  ballState: string,
  lastLanding: { x: number; y: number } | null,
  lastFielderId: FielderId | null,
  chaseProgress: number,
): LiveFielderPose[] {
  const fielders = getFielders(alignment);
  const progress = Math.max(0, Math.min(1, chaseProgress));

  const isHitState = ballState === 'hit' || ballState === 'flying';
  const isResultState = ballState === 'result';

  const rawTarget = isResultState
    ? (lastLanding ?? (ballPos ? { x: ballPos.x, y: ballPos.y } : null))
    : isHitState
      ? (ballPos ? { x: ballPos.x, y: ballPos.y } : lastLanding)
      : null;

  if (!rawTarget) {
    return fielders.map((f) => ({
      id: f.id,
      x: f.x,
      y: f.y,
      isChasing: false,
      isDiving: false,
    }));
  }

  const target = clampFieldTarget(rawTarget);

  let primaryId: FielderId | null = lastFielderId;
  if (!primaryId) {
    let bestId: FielderId = fielders[0].id;
    let bestDist = Infinity;
    for (const f of fielders) {
      if (f.id === 'C' && target.y < 410) continue;
      const d = Math.hypot(f.x - target.x, f.y - target.y);
      if (d < bestDist) {
        bestDist = d;
        bestId = f.id;
      }
    }
    primaryId = bestId;
  }

  const backupIds = new Set<FielderId>(OUTFIELD_ADJACENT[primaryId] ?? []);
  if (backupIds.size === 0 && target.y < 190) {
    let nearestOf: FielderId = 'CF';
    let bestOfDist = Infinity;
    for (const f of fielders) {
      if (f.id !== 'LF' && f.id !== 'CF' && f.id !== 'RF') continue;
      const d = Math.hypot(f.x - target.x, f.y - target.y);
      if (d < bestOfDist) {
        bestOfDist = d;
        nearestOf = f.id;
      }
    }
    backupIds.add(nearestOf);
  }

  // Smooth ease-out curve for crisp arcade pursuit.
  const ease = 1 - (1 - progress) * (1 - progress);

  return fielders.map((f) => {
    const dx = target.x - f.x;
    const dy = target.y - f.y;
    const dist = Math.hypot(dx, dy);

    if (f.id === primaryId) {
      const maxChase =
        lastFielderId === f.id ? dist : Math.min(dist, f.speed * 1.15);
      const travel = maxChase * ease;
      const ratio = dist > 0.001 ? travel / dist : 0;
      const nx = f.x + dx * ratio;
      const ny = f.y + dy * ratio;
      const remaining = Math.hypot(target.x - nx, target.y - ny);
      const isChasing = progress > 0 && dist > 2;
      const isDiving =
        lastFielderId === f.id
        && remaining <= 34
        && (isResultState || progress >= 0.65);

      return {
        id: f.id,
        x: nx,
        y: ny,
        isChasing,
        isDiving,
      };
    }

    if (backupIds.has(f.id)) {
      const maxBackup = Math.min(dist * 0.42, 95);
      const travel = maxBackup * ease;
      const ratio = dist > 0.001 ? travel / dist : 0;
      return {
        id: f.id,
        x: f.x + dx * ratio,
        y: f.y + dy * ratio,
        isChasing: progress > 0.02 && dist > 12,
        isDiving: false,
      };
    }

    return {
      id: f.id,
      x: f.x,
      y: f.y,
      isChasing: false,
      isDiving: false,
    };
  });
}

export interface LiveRunnerPose {
  x: number;
  y: number;
  fromBase: number;
  toBase: number;
}

const DIAMOND_WAYPOINTS: readonly { x: number; y: number }[] = [
  { x: 400, y: 450 }, // 0: Home
  { x: 550, y: 300 }, // 1: 1B
  { x: 400, y: 150 }, // 2: 2B
  { x: 250, y: 300 }, // 3: 3B
  { x: 400, y: 450 }, // 4: Home (scored)
];

function interpolateDiamond(
  fromBase: number,
  toBase: number,
  progress: number,
): { x: number; y: number } {
  const p = Math.max(0, Math.min(1, progress));
  const start = Math.max(0, Math.min(4, Math.floor(fromBase)));
  const end = Math.max(start, Math.min(4, Math.floor(toBase)));
  const span = end - start;
  if (span <= 0) {
    return { x: DIAMOND_WAYPOINTS[start].x, y: DIAMOND_WAYPOINTS[start].y };
  }
  const exact = start + span * p;
  const segIdx = Math.min(end - 1, Math.floor(exact));
  const segT = exact - segIdx;
  const a = DIAMOND_WAYPOINTS[segIdx];
  const b = DIAMOND_WAYPOINTS[segIdx + 1];
  return {
    x: a.x + (b.x - a.x) * segT,
    y: a.y + (b.y - a.y) * segT,
  };
}

/**
 * Interpolate active runners along the diamond basepaths
 * Home(400,450) -> 1B(550,300) -> 2B(400,150) -> 3B(250,300) -> Home(400,450).
 */
export function computeLiveRunners(
  bases: [boolean, boolean, boolean],
  advanceBases: number,
  progress: number,
): LiveRunnerPose[] {
  const runners: LiveRunnerPose[] = [];
  const adv = Math.max(0, Math.floor(advanceBases));

  if (adv > 0) {
    const toBase = Math.min(4, adv);
    const pos = interpolateDiamond(0, toBase, progress);
    runners.push({ x: pos.x, y: pos.y, fromBase: 0, toBase });
  }

  for (let i = 0; i < 3; i++) {
    if (!bases[i]) continue;
    const fromBase = i + 1;
    const toBase = Math.min(4, fromBase + adv);
    const pos = interpolateDiamond(fromBase, toBase, progress);
    runners.push({ x: pos.x, y: pos.y, fromBase, toBase });
  }

  return runners;
}
