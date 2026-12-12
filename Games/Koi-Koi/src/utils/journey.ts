import { DECK } from '../constants';
import type { Card, GameState } from '../types';
import type { Difficulty } from './botAi';
import { shuffle } from './gameLogic';

export interface Season {
  id: string;
  name: string;
  months: number[];
  host: string;
  difficulty: Difficulty;
  emblem: string;
}

export const SEASONS: Season[] = [
  { id: 'spring', name: '春・櫻吹雪', months: [3, 4, 5], host: 'neko', difficulty: 'easy', emblem: '3-1' },
  { id: 'summer', name: '夏・水鏡', months: [6, 7, 8], host: 'koi', difficulty: 'normal', emblem: '6-1' },
  { id: 'autumn', name: '秋・楓渡', months: [9, 10, 11], host: 'shika', difficulty: 'normal', emblem: '10-1' },
  { id: 'winter', name: '冬・雪鶴', months: [12, 1, 2], host: 'tsuru', difficulty: 'hard', emblem: '1-1' },
];
export type Oath = 'collect' | 'press';
export interface Journey { index: number; oath: Oath }
export const OATHS: Record<Oath, string> = { collect: '收集四張當季牌', press: '喊來來後再成役得分' };
export const STAMP_KEY = 'clubhouse:koi-koi:journey:v1';

// A seasonal match and an alternative month are both available on the first turn.
// The remaining cards are random, with no four-of-a-month blockade on the field.
export function seasonDeal(index: number) {
  const season = SEASONS[index];
  const cards = shuffle(DECK);
  const emblem = cards.find(card => card.id === season.emblem)!;
  const other = cards.find(card => !season.months.includes(card.month))!;
  const playerHand = [emblem, other];
  const field = playerHand.map(c => cards.find(card => card.month === c.month && card !== c)!);
  const rest = cards.filter(c => !playerHand.includes(c) && !field.includes(c));
  for (const card of rest) {
    if (field.length === 8) break;
    if (field.filter(c => c.month === card.month).length < 3) field.push(card);
  }
  const deck = rest.filter(c => !field.includes(c));
  const botHand = deck.splice(0, 8);
  return { playerHand: shuffle([...playerHand, ...deck.splice(0, 6)]), botHand, field: shuffle(field), deck };
}

export function seasonCount(index: number, cards: Card[]): number {
  return cards.filter(c => SEASONS[index].months.includes(c.month)).length;
}

export function gradeJourney(run: Journey, state: GameState) {
  const score = state.playerScore > 0 && !state.draw && state.playerYaku.length > 0;
  const won = state.playerScore > state.botScore;
  const collected = seasonCount(run.index, state.playerCaptured);
  const fulfilled = run.oath === 'collect' ? collected >= 4 : score && state.koiKoiCount.player > 0;
  const marks = Number(won) + Number(fulfilled) + Number(score && fulfilled);
  return { won, collected, fulfilled, marks };
}

export function restoreStamps(raw: string | null) {
  let data: unknown;
  try { data = JSON.parse(raw || '[]'); } catch { data = []; }
  return SEASONS.map((_, i) => {
    const value = Array.isArray(data) ? data[i] : null;
    return Number.isInteger(value) && value >= 0 && value <= 3 ? value : 0;
  });
}
