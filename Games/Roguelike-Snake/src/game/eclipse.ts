import type { GameState, RelicId } from './types';

export const paths = {
  tide: { name: '潮汐', relics: ['magnet','echo'], effect: '吸附兩格內果實，每五顆引爆衝擊波。' },
  spark: { name: '雷牙', relics: ['core','fang'], effect: '衝刺多一格，能量上限加四十，撞擊可清除普通敵人。' },
} satisfies Record<string, { name:string; relics:RelicId[]; effect:string }>;
export type Path = keyof typeof paths;
export interface Eclipse {
  path: Path;
  seals: number;
  altar: boolean;
}
export const eclipseKey = 'clubhouse:snake:eclipse:v1';
export function loadEclipseBest(): number {
  try {
    const n = Number(localStorage.getItem(eclipseKey));
    return Number.isSafeInteger(n) && n > 0 ? n : 0;
  } catch { return 0; }
}
export function altarChoice(s: GameState, accept: boolean) {
  const run = s.eclipse;
  if (!run?.altar || s.phase !== 'relic') return;
  run.altar = false;
  if (accept) {
    run.seals++;
    s.score += 250;
    if (s.floor === 1) s.maxHp = Math.max(1,s.maxHp-1);
    else s.maxEnergy = Math.max(60,s.maxEnergy-20);
    s.hp = Math.min(s.hp,s.maxHp);
    s.energy = Math.min(s.energy,s.maxEnergy);
  } else {
    s.hp = Math.min(s.hp+1,s.maxHp);
    s.energy = s.maxEnergy;
  }
}

export function remember(frames: GameState[], state: GameState) {
  if (frames[0]?.floor !== state.floor) frames.length = 0;
  const { rng, ...snapshot } = state;
  frames.push({ ...structuredClone(snapshot), rng });
  if (frames.length > 32) frames.shift();
}
