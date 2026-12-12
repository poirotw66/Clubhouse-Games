import type { PitchType } from './pitching.ts';
import type { Difficulty } from './difficulty.ts';

export const ROUNDS = [
  {name: '外卡戰', team: 'bears', hint: '速球和伸卡常見，兩好球後小心滑球。', color:'#ff9348'},
  {name: '準決賽', team: 'lizards', hint: '多變速和曲球，耐心等球靠近本壘。', color:'#37f3b4'},
  {name: '冠軍戰', team: 'hares', hint: '滑球常往外角跑，別追出好球帶。', color:'#f584d5'},
] as const;
export type Read = 'heat' | 'break' | 'watch';
export const READS = {heat: '押速球系', break: '押變化系', watch: '穩定揮擊'};
export function family(type: PitchType) {
  return type === 'fastball' || type === 'sinker' ? 'heat' : 'break';
}
export function timingCorrection(read: Read | null, type: PitchType, error: number) {
  if (!read || read === 'watch') return error;
  return error * (read === family(type) ? .32 : 1.4);
}
export function beginSeries(round: number) {
  return {round, extra:0, read:null as Read|null, last:null as PitchType|null,
    repeated:false, correct:0, calls:0, previous:null as Read|null, counter:null as Read|null};
}
export type Series = ReturnType<typeof beginSeries>;

// Only previously revealed pitches affect the opponent's adjustment.
export function trackCall(series: Series, type: PitchType) {
  const correct = series.read === family(type);
  series.counter = correct && series.read === series.previous ? series.read : null;
  series.previous = correct ? series.read : null;
}

export function nextRound(round:number, won:boolean) {
  return won ? (round + 1) % ROUNDS.length : round;
}
export function saveSeries(difficulty: Difficulty, round: number, won: boolean) {
  try {
    localStorage.setItem('toy-baseball:playoffs:v1:' + difficulty, String(won && round === 2 ? 3 : nextRound(round,won)));
  } catch { /* Play continues in memory. */ }
}
export function readSeries(difficulty: Difficulty) {
  try {
    const n = Number(localStorage.getItem('toy-baseball:playoffs:v1:' + difficulty));
    if (Number.isInteger(n) && n >= 0 && n <= 3) return n;
  } catch { /* Private window. */ }
  return 0;
}

export function tieBreak(outs: number, half: number, away: number, home: number) {
  if (outs < 3) return 'play';
  if (half === 0) return 'defend';
  return away === home ? 'extra' : 'end';
}
