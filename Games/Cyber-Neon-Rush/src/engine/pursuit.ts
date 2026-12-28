import { PURSUIT_EMP_PUSH, type RushDifficulty } from './constants.ts';

export const DISTRICTS = ['夕照港', '電波城', '極光橋'];
export const FINISH = 960;

export type PursuitContractId = 'sunset' | 'empLine' | 'auroraHunt' | 'zeroWanted';

export interface PursuitMark {
  z: number;
  action: 'jump' | 'dash' | 'left' | 'middle' | 'right';
  lane: number;
}

export interface PursuitContract {
  id: PursuitContractId;
  code: string;
  name: string;
  subtitle: string;
  finish: number;
  startGap: number;
  gapDrain: number;
  airstrikeEnabled: boolean;
  airstrikeInterval: number;
  airstrikeWarnSec: number;
  marks: PursuitMark[];
}

function buildMarks(
  actions: readonly PursuitMark['action'][],
  spacing: number,
  startZ = 80,
): PursuitMark[] {
  return actions.map((action, i) => ({
    z: startZ + i * spacing,
    action,
    lane: ['left', 'middle', 'right'].indexOf(action),
  }));
}

const route = ['jump', 'left', 'dash', 'middle', 'right', 'jump', 'middle', 'dash', 'left', 'jump', 'middle', 'dash'] as const;
export const MARKS: PursuitMark[] = buildMarks(route, 76, 80);

export const GUIDES = {jump:'↑ 跳躍', dash:'↓ 衝刺', left:'← 左車道', middle:'◆ 中車道', right:'右車道 →'};

const EMP_LINE_MARKS = buildMarks(
  ['jump', 'right', 'dash', 'left', 'jump', 'middle', 'dash', 'right', 'jump', 'left', 'dash', 'middle', 'right', 'jump', 'dash'],
  72,
  80,
);

const AURORA_HUNT_MARKS = buildMarks(
  ['left', 'jump', 'dash', 'right', 'middle', 'jump', 'left', 'dash', 'right', 'jump', 'middle', 'dash', 'left', 'jump', 'right', 'dash', 'middle', 'jump', 'dash'],
  70,
  80,
);

const ZERO_WANTED_MARKS = buildMarks(
  ['jump', 'left', 'dash', 'right', 'jump', 'middle', 'dash', 'left', 'right', 'jump', 'dash', 'middle', 'left', 'jump', 'dash', 'right', 'middle', 'jump', 'left', 'dash', 'right', 'jump', 'dash'],
  68,
  80,
);

export const PURSUIT_CONTRACTS: PursuitContract[] = [
  {
    id: 'sunset',
    code: '01',
    name: '夕照突圍',
    subtitle: '穿越港灣與電波高架，擺脫巡邏空艇',
    finish: FINISH,
    startGap: 46,
    gapDrain: 0.052,
    airstrikeEnabled: false,
    airstrikeInterval: 0,
    airstrikeWarnSec: 0,
    marks: MARKS,
  },
  {
    id: 'empLine',
    code: '02',
    name: '電波封鎖線',
    subtitle: '電磁干擾區突圍，閃避空艇軌道鎖定',
    finish: 1180,
    startGap: 44,
    gapDrain: 0.056,
    airstrikeEnabled: true,
    airstrikeInterval: 5.0,
    airstrikeWarnSec: 1.25,
    marks: EMP_LINE_MARKS,
  },
  {
    id: 'auroraHunt',
    code: '03',
    name: '極光獵殺夜',
    subtitle: '高頻軌道鎖定，在極光高速橋極限逃生',
    finish: 1420,
    startGap: 42,
    gapDrain: 0.06,
    airstrikeEnabled: true,
    airstrikeInterval: 4.1,
    airstrikeWarnSec: 1.1,
    marks: AURORA_HUNT_MARKS,
  },
  {
    id: 'zeroWanted',
    code: '04',
    name: '零號通緝令',
    subtitle: '全城最高通緝封鎖，零容錯終極突圍',
    finish: 1680,
    startGap: 40,
    gapDrain: 0.064,
    airstrikeEnabled: true,
    airstrikeInterval: 3.4,
    airstrikeWarnSec: 0.95,
    marks: ZERO_WANTED_MARKS,
  },
];

export function getPursuitContract(id?: PursuitContractId): PursuitContract {
  return PURSUIT_CONTRACTS.find((c) => c.id === id) ?? PURSUIT_CONTRACTS[0];
}

export function startPursuit(contractId: PursuitContractId = 'sunset') {
  const contract = getPursuitContract(contractId);
  return {
    contractId: contract.id,
    finish: contract.finish,
    marks: contract.marks,
    gapDrain: contract.gapDrain,
    airstrikeEnabled: contract.airstrikeEnabled,
    airstrikeLane: null as number | null,
    airstrikeTimer: 0,
    airstrikeWarnSec: contract.airstrikeWarnSec,
    airstrikeCooldown: 3.5,
    airstrikeInterval: contract.airstrikeInterval,
    airstrikeDodges: 0,
    gap: contract.startGap,
    next: 0,
    hits: 0,
    grazes: 0,
    contact: false,
    changeAt: -100,
    notice: '',
    until: 0,
  };
}
export type Pursuit = ReturnType<typeof startPursuit>;

export function pursuitHud(run: Pursuit, z: number, speed: number, lane: number) {
  const mark = run.marks[run.next];
  const remaining = (mark?.z ?? run.finish) - z;
  const seconds = Math.max(0, remaining / speed);
  const districtIdx = Math.max(0, Math.min(2, Math.floor((z / run.finish) * 3)));
  return {
    contractId: run.contractId,
    finish: run.finish,
    district: DISTRICTS[districtIdx],
    mark, seconds, lane, gap: Math.ceil(run.gap), grazes: run.grazes, hits: run.hits,
    airstrikeDodges: run.airstrikeDodges,
    signal: mark && (mark.lane >= 0 ? mark.lane !== lane && seconds <= .47 : seconds <= (mark.action === 'jump' ? .42 : .29)),
    notice: z < run.until ? run.notice : '',
  };
}

export type PursuitHud = ReturnType<typeof pursuitHud>;

export function advancePursuit(run: Pursuit, z: number, step: number, speed: number) {
  run.gap = Math.max(0, run.gap - step * run.gapDrain);
  const mark = run.marks[run.next];
  if (!mark || z < mark.z + 1.05) return;
  if (run.contact) {
    run.notice = '碰撞  −16 m';
    run.hits++;
    run.gap = Math.max(0, run.gap - 16);
  } else if (mark.lane < 0 || (z - run.changeAt) / speed <= .52) {
    run.notice = '極限閃避  +8 m';
    run.grazes++;
    run.gap = Math.min(100, run.gap + 8);
  } else {
    run.notice = '安全通過  +3 m';
    run.gap = Math.min(100, run.gap + 3);
  }
  run.until = z + Math.min(40, speed * .85);
  run.next++;
  run.contact = false;
}

export function applyPursuitEmp(run: Pursuit, z: number, speed: number): void {
  run.gap = Math.min(100, run.gap + PURSUIT_EMP_PUSH);
  run.airstrikeLane = null;
  run.airstrikeTimer = 0;
  if (run.airstrikeEnabled) {
    run.airstrikeCooldown = Math.max(run.airstrikeCooldown, run.airstrikeInterval * 0.6);
  }
  run.notice = `EMP 震退追兵  +${PURSUIT_EMP_PUSH} m`;
  run.until = z + Math.min(40, speed * .85);
}

export function tickPursuitAirstrike(
  run: Pursuit,
  dt: number,
  playerLane: number,
  z: number,
  speed: number,
): 'none' | 'warn' | 'hit' | 'dodged' {
  if (!run.airstrikeEnabled) return 'none';
  if (run.airstrikeLane === null) {
    run.airstrikeCooldown -= dt;
    if (run.airstrikeCooldown <= 0) {
      run.airstrikeLane = playerLane;
      run.airstrikeTimer = run.airstrikeWarnSec;
      run.notice = '軌道鎖定！快切車道';
      run.until = z + Math.min(40, speed * .85);
      return 'warn';
    }
    return 'none';
  }
  run.airstrikeTimer -= dt;
  if (run.airstrikeTimer > 0) return 'none';
  const lockedLane = run.airstrikeLane;
  run.airstrikeLane = null;
  run.airstrikeTimer = 0;
  run.airstrikeCooldown = run.airstrikeInterval;
  if (playerLane === lockedLane) {
    run.gap = Math.max(0, run.gap - 14);
    run.hits += 1;
    run.notice = '軌道轟擊命中  −14 m';
    run.until = z + Math.min(40, speed * .85);
    return 'hit';
  }
  run.airstrikeDodges += 1;
  run.gap = Math.min(100, run.gap + 5);
  run.notice = '閃避軌道轟擊  +5 m';
  run.until = z + Math.min(40, speed * .85);
  return 'dodged';
}

export function pursuitStars(run: Pursuit) {
  const grazeTarget = Math.max(8, Math.ceil(run.marks.length * 0.65));
  return 1 + Number(run.hits === 0) + Number(run.grazes >= grazeTarget);
}

export function pursuitRecord(difficulty: RushDifficulty, stars = 0) {
  if (typeof window === 'undefined') return stars;
  const key = 'rush:pursuit:v1:' + difficulty;
  try {
    const old = Number(window.localStorage.getItem(key));
    const prev = Number.isInteger(old) && old >= 0 && old <= 3 ? old : 0;
    if (stars > prev) window.localStorage.setItem(key, String(stars));
    return Math.max(prev, stars);
  } catch { return stars; }
}

export function pursuitContractRecord(
  contractId: PursuitContractId,
  difficulty: RushDifficulty,
  stars = 0,
): number {
  if (contractId === 'sunset') return pursuitRecord(difficulty, stars);
  if (typeof window === 'undefined') return stars;
  const key = `rush:pursuit:v2:${contractId}:${difficulty}`;
  try {
    const old = Number(window.localStorage.getItem(key));
    const prev = Number.isInteger(old) && old >= 0 && old <= 3 ? old : 0;
    if (stars > prev) window.localStorage.setItem(key, String(stars));
    return Math.max(prev, stars);
  } catch {
    return stars;
  }
}
