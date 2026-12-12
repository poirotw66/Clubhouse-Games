export const rivals = [
  { name: '赤焰熊', venue: '港都新秀賽', hint: '上下段交替，先守上段。', hp: 6, limit: 5, color: '#ff6a46', animal: 'bear' },
  { name: '雷光兔', venue: '霓虹爭霸賽', hint: '交替快慢拳，反擊金區也會換位。', hp: 8, limit: 6, color: '#e687ff', animal: 'bunny' },
  { name: '金冠龍', venue: '巔峰拳王賽', hint: '紫色是假動作。等拳套亮黃，再選防守。', hp: 11, limit: 7, color: '#ffc550', animal: 'dino' },
] as const;

export type Guard = 'high' | 'low';
export type Command = Guard | 'counter';
export type Phase = 'ready' | 'fake' | 'read' | 'counter' | 'impact' | 'won' | 'lost';
export interface Bout {
  phase: Phase;
  stage: number;
  turn: number;
  health: number;
  hp: number;
  elapsed: number;
  duration: number;
  perfect: number;
  guard: Guard;
  gold: number;
  choice: Guard | null;
  message: string;
  damage: number;
  paused: boolean;
  assist: boolean;
  power: boolean;
}
export function windowRadius(b: Bout) {
  return b.power ? .09 : .14;
}

export function bout(stage: number, assist = false, power = false): Bout {
  return { phase: 'ready', stage, turn: 0, health: 3, hp: rivals[stage].hp,
    elapsed: 0, duration: 1, perfect: 0, guard: 'high', gold: .6, choice: null, damage: 0, message: '', paused: false, assist, power: stage > 0 && power };
}

function phase(b: Bout, next: Phase, duration: number) {
  b.phase = next;
  b.elapsed = 0;
  b.duration = duration;
}

function read(b: Bout) {
  phase(b, 'read', b.stage === 0 ? 1.65 : b.stage === 1 ? (b.turn % 2 ? .92 : 1.38) : 1.06);
}

export function beginExchange(b: Bout) {
  b.turn++;
  b.damage = 0;
  b.choice = null;
  b.gold = b.stage === 0 ? .61 : [ .68, .4, .57 ][b.turn % 3];
  b.guard = b.stage === 0 ? (b.turn % 2 ? 'high' : 'low') : Math.random() < .5 ? 'high' : 'low';
  if (b.stage === 2 && b.turn % 3 !== 0) phase(b, 'fake', .55);
  else read(b);
}

function miss(b: Bout, message: string) {
  b.health--;
  b.message = message;
  phase(b, 'impact', .88);
}

export function command(b: Bout, input: Command) {
  if (b.paused) return;
  if (b.phase === 'fake' && input !== 'counter') {
    miss(b, '被佯攻騙過　−1');
  } else if (b.phase === 'read' && input !== 'counter') {
    b.choice = input;
    if (b.choice === b.guard) phase(b, 'counter', (1.68 - b.stage * .17) / 4);
    else miss(b, '漏守' + (b.guard === 'high' ? '上段' : '下段') + '　−1');
  } else if (b.phase === 'counter' && input === 'counter') {
    const perfect = Math.abs(b.elapsed / b.duration - b.gold) <= windowRadius(b);
    b.damage = perfect ? (b.power ? 4 : 3) : 1;
    if (perfect) b.perfect++;
    b.hp = Math.max(0, b.hp - b.damage);
    b.message = perfect ? '完美反擊　−' + b.damage : '擦中　−1';
    phase(b, 'impact', .82);
  }
}

export function step(b: Bout, seconds: number) {
  if (b.paused || !['read', 'fake', 'counter', 'impact'].includes(b.phase)) return;
  b.elapsed += seconds * (b.phase === 'counter' ? .25 : 1) * (b.assist ? .72 : 1);
  if (b.elapsed < b.duration) return;
  switch (b.phase) {
    case 'fake': read(b); break;
    case 'read': miss(b, '防守太晚　−1'); break;
    case 'counter': b.message = '錯過反擊'; phase(b, 'impact', .78); break;
    case 'impact':
      if (!b.hp) phase(b, 'won', 1);
      else if (!b.health || b.turn >= rivals[b.stage].limit) phase(b, 'lost', 1);
      else beginExchange(b);
      break;
  }
}

export function stars(b: Bout) {
  return b.phase !== 'won' ? 0 : 1 + Number(b.health === 3) + Number(b.perfect >= Math.ceil(rivals[b.stage].hp / (b.power ? 4 : 3)));
}

export function record(raw: string | null) {
  try {
    const data = JSON.parse(raw ?? '[]');
    if (Array.isArray(data) && data.length === rivals.length && data.every(n => Number.isInteger(n) && n >= 0 && n <= 3)) return data as number[];
  } catch { /* Keep malformed storage local to this mode. */ }
  return [0, 0, 0];
}
