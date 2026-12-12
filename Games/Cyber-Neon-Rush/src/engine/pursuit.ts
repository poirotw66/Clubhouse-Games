import type {RushDifficulty} from './constants.ts';

export const DISTRICTS = ['夕照港', '電波城', '極光橋'];
export const FINISH = 960;
const route = ['jump', 'left', 'dash', 'middle', 'right', 'jump', 'middle', 'dash', 'left', 'jump', 'middle', 'dash'] as const;
export const MARKS = route.map((action, i) => ({
  z: 80 + i * 76,
  action,
  lane: ['left', 'middle', 'right'].indexOf(action),
}));
export const GUIDES = {jump:'↑ 跳躍', dash:'↓ 衝刺', left:'← 左車道', middle:'◆ 中車道', right:'右車道 →'};

export function startPursuit() {
  return {gap: 46, next: 0, hits: 0, grazes: 0, contact: false, changeAt: -100, notice: '', until: 0};
}
export type Pursuit = ReturnType<typeof startPursuit>;

export function pursuitHud(run: Pursuit, z: number, speed: number, lane: number) {
  const mark = MARKS[run.next];
  const remaining = (mark?.z ?? FINISH) - z;
  const seconds = Math.max(0, remaining / speed);
  return {
    district: DISTRICTS[Math.min(2, Math.floor(z / 320))],
    mark, seconds, lane, gap: Math.ceil(run.gap), grazes: run.grazes, hits: run.hits,
    signal: mark && (mark.lane >= 0 ? mark.lane !== lane && seconds <= .47 : seconds <= (mark.action === 'jump' ? .42 : .29)),
    notice: z < run.until ? run.notice : '',
  };
}

export type PursuitHud = ReturnType<typeof pursuitHud>;

export function advancePursuit(run: Pursuit, z: number, step: number, speed: number) {
  run.gap = Math.max(0, run.gap - step * .052);
  const mark = MARKS[run.next];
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

export function pursuitStars(run: Pursuit) {
  return 1 + Number(run.hits === 0) + Number(run.grazes >= 8);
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
