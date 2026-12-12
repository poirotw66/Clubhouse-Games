import { ENEMY_DEFS, type EnemyType, type MapId } from './constants.ts';
import type { GameState, Tower, WaveSpawnEntry } from './types.ts';

type Train = [EnemyType, number][];
interface Chapter {
  name: string;
  map: MapId;
  from: number[];
  elite: EnemyType;
  effect: 'rush' | 'repair';
  tip: string;
  gold: number;
  strength: number;
  waves: [Train, Train, Train];
}

export const chapters: Chapter[] = [
  { name: '晨鐘車站', map: 'open', from: [], elite: 'runner', effect: 'rush',
    tip: '用弩台迫使鼠群繞路，在轉角接上磨盤。', gold: 240, strength: 1.1, waves: [
      [['grunt',8]], [['grunt',5],['runner',8]], [['grunt',6],['runner',8],['gearbug',5]],
    ] },
  { name: '赤銅冶場', map: 'corridor', from: [0], elite: 'ironclad', effect: 'repair',
    tip: '壓縮火力範圍，以穿甲攻勢壓過修復速度。', gold: 340, strength: 1.05, waves: [
      [['grunt',6],['ironclad',3]], [['gearbug',8],['bloater',3]], [['ironclad',7],['runner',10]],
    ] },
  { name: '風帆群島', map: 'islands', from: [0], elite: 'kite', effect: 'rush',
    tip: '紙鳶無視迷宮，請在中軸線先架設電磁線圈。', gold: 320, strength: 1.05, waves: [
      [['kite',6],['grunt',4]], [['runner',9],['kite',8]], [['kite',10],['shellbug',4],['grunt',6]],
    ] },
  { name: '裂谷礦脈', map: 'fork', from: [1], elite: 'gearbug', effect: 'rush',
    tip: '冰霜噴罐搭配彈簧錘，在出口前攔下裝甲群。', gold: 370, strength: 1.05, waves: [
      [['gearbug',7],['grunt',4]], [['gearbug',10],['ironclad',4]], [['bloater',5],['runner',9],['gearbug',9]],
    ] },
  { name: '雙塔港口', map: 'dual', from: [2], elite: 'shellbug', effect: 'repair',
    tip: '兩股敵軍會合於出口，預留資金進化對空弧。', gold: 420, strength: 1.08, waves: [
      [['kite',6],['runner',5]], [['shellbug',5],['grunt',8]], [['shellbug',7],['kite',6],['gearbug',5]],
    ] },
  { name: '午夜鐘樓', map: 'gauntlet', from: [3,4], elite: 'boss', effect: 'repair',
    tip: '前兩波守住空域，最後讓穿甲塔與冰霜相鄰迎戰巨獸。', gold: 480, strength: 1.15, waves: [
      [['gearbug',8],['kite',6]], [['shellbug',5],['ironclad',6],['runner',6]],
      [['bloater',4],['ironclad',4],['gearbug',6],['boss',1]],
    ] },
];

export type Campaign = { chapter: number; drive: 'haste' | 'pierce' };
export const ledgerKey = 'clubhouse:clockwork:midnight:v1';
export function readLedger(raw: string | null): number[] {
  let data: unknown;
  try { data = JSON.parse(raw ?? '[]'); } catch { data = []; }
  return chapters.map((_, i) => {
    const stars = Array.isArray(data) ? data[i] : 0;
    return Number.isInteger(stars) && stars > 0 && stars <= 3 ? stars : 0;
  });
}
export const unlocked = (i: number, stars: number[]) => i === 0 || chapters[i].from.some(j => stars[j] > 0);
export const starCount = (s: GameState) => s.phase !== 'won' ? 0 : 1 + Number(s.lives >= 4) + Number(s.lives === 6);

export function campaignWave(chapter: number, wave: number): WaveSpawnEntry[] {
  const stage = chapters[chapter];
  const train = stage.waves[wave - 1];
  const list: WaveSpawnEntry[] = [];
  for (let i = 0; train.some(([, n]) => i < n); i++) {
    for (const [type, n] of train) {
      if (type !== 'boss' && i < n) list.push({ type, hpMult: stage.strength, delaySec: .47 * list.length });
    }
  }
  if (train.some(([t]) => t === 'boss')) list.push({ type: 'boss', hpMult: .7, delaySec: .47 * list.length + .7 });
  return list;
}

export const eliteName = (stage: Chapter) =>
  (stage.effect === 'repair' ? '自癒' : '暴走') + ENEMY_DEFS[stage.elite].name;

export function linked(t: Tower, towers: Tower[]): boolean {
  return towers.some(other => other.type !== t.type && Math.abs(other.x - t.x) + Math.abs(other.y - t.y) === 1);
}

export function coupling(t: Tower, towers: Tower[], drive: Campaign['drive']): number {
  if (!linked(t, towers)) return 0;
  return drive === 'haste' ? 0.2 + t.level * .1 : 3 + t.level * 2;
}
