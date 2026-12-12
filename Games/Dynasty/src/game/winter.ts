// A three-window front office. Values are annual contract costs in millions.
export const roles = ['投手', '打擊', '守備'];
export const needs = [1, 0, 2];
export const rivals = ['lions', 'angels', 'volcano'];
export const targets = [197, 220, 243];
export interface Contract {
  name: string;
  role: number;
  rating: number;
  growth: number;
  pay: number;
}

function card(name: string, role: number, rating: number, growth: number, pay: number) {
  return { name, role, rating, growth, pay };
}

export const classes = [
  [card('徐飛帆', 0, 66, 7, 9), card('高晴川', 1, 75, 2, 12), card('王千澤', 2, 60, 11, 5)],
  [card('傅永耀', 0, 78, 4, 11), card('林松雨', 1, 68, 10, 5), card('張子義', 2, 82, 1, 14)],
  [card('劉信哲', 0, 90, 2, 17), card('杜哲維', 1, 81, 5, 9), card('蘇牧', 2, 76, 6, 5)],
];

export const targetsByClub = [
  [card('黃沉星', 0, 84, -4, 17), card('汪凱傑', 1, 69, 3, 9)],
  [card('莊啟文', 1, 87, -3, 18), card('簡孝謙', 2, 72, 7, 11)],
  [card('何慶和', 2, 91, -6, 20), card('薛正義', 0, 82, 4, 14)],
];

export const plans = [
  { name: '強化二軍', cost: 8, detail: '成長為正的球員本季各加 4，永久保留。' },
  { name: '聘請客座教練', cost: 12, detail: '衝刺冠軍，本季總戰力加 12。' },
  { name: '舉辦球迷日', cost: 0, detail: '增加 12 百萬收入，餘款滾入下季。' },
];

export interface Season {
  drafted: string;
  deal: string;
  plan: string;
  strength: number;
  funds: number;
  title: boolean;
}
export interface Winter {
  year: number;
  phase: 'draft' | 'trade' | 'plan' | 'review' | 'end';
  players: Contract[];
  cap: number;
  drafted: string;
  deal: string;
  history: Season[];
}

export function firstWinter(): Winter {
  return {
    year: 0,
    phase: 'draft',
    cap: 52,
    drafted: '',
    deal: '',
    history: [],
    players: [card('秦光明', 0, 53, 2, 7), card('邱南安', 1, 59, 4, 8), card('海野翔', 2, 65, -1, 9)],
  };
}

export function lineup(players: Contract[]) {
  return roles.map((_, role) =>
    players.reduce((best, p) => (p.role === role ? Math.max(best, p.rating) : best), 40),
  );
}

export function strength(players: Contract[]) {
  return lineup(players).reduce((total, score) => total + score, 0);
}

export function balance(team: Winter) {
  return team.cap - team.players.reduce((total, p) => total + p.pay, 0);
}

export function quote(team: Winter, slot: number, offer: number) {
  const player = team.players[slot];
  const recruit = targetsByClub[team.year][offer];
  // A high ceiling raises trade value. Matching the other team's need reduces cash consideration.
  const value = (p: Contract) => p.rating + 2 * p.growth - p.pay;
  const need = player.role === needs[team.year];
  const fee = Math.max(0, Math.ceil((value(recruit) - value(player)) / 3) - (need ? 6 : 0));
  const players = team.players.map((p, i) => (i === slot ? recruit : p));
  const cap = team.cap - fee;
  return { players, cap, fee, funds: balance({ ...team, players, cap }) };
}

export function budget(team: Winter, i: number) {
  const players = team.players.map((p) =>
    i === 0 && p.growth > 0 ? { ...p, rating: Math.min(99, p.rating + 4) } : p,
  );
  const score = strength(players) + (i === 1 ? 12 : 0);
  const funds = balance(team) - plans[i].cost + (i === 2 ? 12 : 0);
  return { players, score, funds, title: score >= targets[team.year] };
}

// Encode actions in order. A trade is the outgoing index times two plus the incoming index.
export function manage(team: Winter, action: number): Winter {
  if (!Number.isInteger(action)) return team;
  const year = team.year;
  if (team.phase === 'draft') {
    const pick = classes[year][action];
    if (!pick || balance(team) < pick.pay) return team;
    return { ...team, phase: 'trade', players: [...team.players, pick], drafted: pick.name };
  }
  if (team.phase === 'trade') {
    if (action === -1) return { ...team, phase: 'plan', deal: '保留陣容' };
    if (action < 0 || action >= team.players.length * 2) return team;
    const slot = Math.floor(action / 2);
    const { players, cap, funds } = quote(team, slot, action % 2);
    if (funds < 0) return team;
    return { ...team, phase: 'plan', players, cap, deal: team.players[slot].name + ' → ' + players[slot].name };
  }
  if (team.phase === 'plan') {
    const plan = plans[action];
    if (!plan || balance(team) < plan.cost) return team;
    const { players, score, funds, title } = budget(team, action);
    const yearSummary = {
      drafted: team.drafted,
      deal: team.deal,
      plan: plan.name,
      strength: score,
      funds,
      title,
    };
    return { ...team, players, phase: 'review', history: [...team.history, yearSummary] };
  }
  if (team.phase !== 'review' || action !== 0) return team;
  if (year === 2) return { ...team, phase: 'end' };
  const players = team.players.map((p) => ({ ...p, rating: Math.min(99, p.rating + p.growth) }));
  const report = team.history[year];
  const cap = 52 + 6 * (year + 1) + Math.floor(report.funds / 2) + (report.title ? 4 : 0);
  // Protect committed contracts plus the minimum pick before setting next year's spending limit.
  const guaranteed = players.reduce((sum, p) => sum + p.pay, 5);
  return {
    ...team,
    players,
    phase: 'draft',
    drafted: '',
    deal: '',
    year: year + 1,
    cap: Math.max(cap, guaranteed),
  };
}

export function readWinter(raw: string | null): number[] {
  if (!raw) return [];
  try {
    const actions = JSON.parse(raw);
    if (!Array.isArray(actions) || actions.length > 12) return [];
    let current = firstWinter();
    for (const action of actions) {
      const next = manage(current, action);
      if (next === current) return [];
      current = next;
    }
    return actions;
  } catch {
    return [];
  }
}
