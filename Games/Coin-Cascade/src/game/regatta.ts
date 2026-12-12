import { createRun, isWellTimedDrop, step } from './engine';
import { FIXED_DT, SHELF_W } from './constants';
import type { RunState } from './types';

export const SHOALS = ['珊瑚灣', '海妖峽', '沉船墓園'];
export const blessings = [
  [
    { name: '巨浪', detail: '每次投幣的推力增加 60%，更容易把靠邊的幣推下去。' },
    { name: '珍珠', detail: '亮槽由雙倍改為四倍。沿著亮槽堆幣，集中得分。' },
  ],
  [
    { name: '雙潮', detail: '在對側再掀起一道等強度的浪，左右兩邊同時推。' },
    { name: '海妖之歌', detail: '連鎖時限加倍，最高倍率從五倍提升到八倍。' },
  ],
];
export const allotment = 8;
export const goal = 7200;
export const slot = (x: number) => Math.min(2, Math.max(0, Math.floor((x * 3) / SHELF_W)));
export const timing = (run: RunState) =>
  isWellTimedDrop((run.pusherTick ?? run.tick) + 1, run.config.physics);
export interface Voyage {
  run: RunState;
  score: number;
  streak: number;
  longest: number;
  latest: number;
  active: number;
  hits: number;
  choice: number[];
  phase: 'sail' | 'event' | 'done';
  ripples: { x: number; start: number; timed: boolean }[];
  prizes: { x: number; start: number; gain: number }[];
}

export function voyage(): Voyage {
  const run = createRun('brass-reef', { startingCredits: allotment * 3 });
  // The cabinet keeps cycling while the player aims. No passive drift or idle farming.
  const physics = { ...run.config.physics, slopePerTick: 0, pusherPeriodTicks: 120 };
  return {
    run: { ...run, config: { ...run.config, physics } },
    score: 0,
    streak: 0,
    longest: 0,
    latest: 0,
    active: 1,
    hits: 0,
    choice: [],
    phase: 'sail',
    ripples: [],
    prizes: [],
  };
}

export function choose(v: Voyage, card: 0 | 1): Voyage {
  if (v.phase !== 'event') return v;
  return { ...v, phase: 'sail', choice: [...v.choice, card], active: (v.active + 1) % 3 };
}

export const chainTime = (v: Voyage) => (v.choice[1] === 1 ? 210 : 105);
export const multiplier = (v: Voyage) => Math.max(1, Math.min(v.streak, v.choice[1] === 1 ? 8 : 5));
export const settling = (v: Voyage) => v.run.creditsSpent >= (v.choice.length + 1) * allotment;

export function sail(v: Voyage, aim?: number): Voyage {
  if (v.phase !== 'sail') return v;
  const tick = v.run.tick + 1;
  const drop = aim !== undefined && !settling(v) && v.run.cooldown === 0;
  const x = Math.max(13, Math.min(SHELF_W - 13, aim ?? 210));
  const ripples = v.ripples.filter((r) => tick - r.start < 32);
  if (drop) {
    ripples.push({ x, start: tick, timed: timing(v.run) });
    if (v.choice[1] === 0) ripples.push({ x: SHELF_W - x, start: tick, timed: timing(v.run) });
  }
  // A travelling wave adds forward displacement before the normal collision solver.
  const coins = ripples.length
    ? v.run.coins.map((c) => {
        let push = 0;
        for (const r of ripples) {
          const distance = Math.hypot(c.x - r.x, (tick - r.start) * 13 - c.y);
          if (distance < 58)
            push += (1 - distance / 58) * (r.timed ? 2.8 : 1.6) * (v.choice[0] === 0 ? 1.6 : 1);
        }
        return push ? { ...c, y: c.y + push } : c;
      })
    : v.run.coins;
  const run = step({ ...v.run, coins }, { drop, dropX: x, special: 'normal' }, FIXED_DT);
  let { score, streak, longest, latest, active, hits } = v;
  if (tick - latest > chainTime(v)) streak = 0;
  const prizes = v.prizes.filter((p) => tick - p.start < 54);
  if (run.creditsSpent && run.ticksSinceLastDrop <= 120) {
    for (const f of run.events.fallen) {
      latest = tick;
      longest = Math.max(longest, ++streak);
      const match = slot(f.x) === active;
      if (match) hits++;
      const gain =
        (f.kind === 'trigger' ? 50 : 10) *
        Math.min(streak, v.choice[1] === 1 ? 8 : 5) *
        (match ? (v.choice[0] === 1 ? 4 : 2) : 1);
      prizes.push({ x: f.x, start: tick, gain });
      score += gain;
    }
    if (run.events.cascadeFinalized) {
      const gain = run.events.cascadeFinalized * 30;
      prizes.push({ x: 210, start: tick, gain });
      score += gain;
    }
  }
  const phase =
    settling(v) && run.ticksSinceLastDrop >= 120 ? (v.choice.length === 2 ? 'done' : 'event') : 'sail';
  return { run, score, streak, longest, latest, active, hits, choice: v.choice, phase, ripples, prizes };
}
