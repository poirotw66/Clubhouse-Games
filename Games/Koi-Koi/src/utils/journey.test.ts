import { describe, expect, it } from 'vitest';
import { gradeJourney, restoreStamps, SEASONS, seasonDeal } from './journey';
import { DECK } from '../constants';
import type { GameState } from '../types';

describe('season tour', () => {
  it('deals a complete deck, two competing matches and an open field', () => {
    for (const [i, season] of SEASONS.entries()) for (let attempt = 0; attempt < 12; attempt++) {
      const { playerHand, field, botHand, deck } = seasonDeal(i);
      expect([playerHand.length, field.length, botHand.length, deck.length]).toEqual([8, 8, 8, 24]);
      expect(new Set([...playerHand, ...field, ...botHand, ...deck].map(c => c.id)).size).toBe(48);
      const matches = playerHand.filter(c => field.some(f => f.month === c.month));
      expect(matches.some(c => c.id === season.emblem)).toBe(true);
      expect(matches.some(c => !season.months.includes(c.month))).toBe(true);
      expect(field.every(c => field.filter(f => f.month === c.month).length < 4)).toBe(true);
    }
  });

  it('awards the press seal only after a successful call and a real settlement', () => {
    const state = { playerScore: 3, botScore: 0, playerYaku: [{}], playerCaptured: DECK.slice(8,12), koiKoiCount: {player:0,bot:0} } as GameState;
    const run = { index: 0, oath: 'press' } as const;
    expect(gradeJourney(run, state).marks).toBe(1);
    state.koiKoiCount.player++;
    expect(gradeJourney(run, state).marks).toBe(3);
    state.draw = true;
    expect(gradeJourney(run, state).marks).toBe(1);
    expect(gradeJourney({ ...run, oath: 'collect' }, state).marks).toBe(2);
    state.botScore = 3;
    state.playerScore = 0;
    expect(gradeJourney({ ...run, oath: 'collect' }, state).marks).toBe(1);
    expect(gradeJourney({index: 1, oath: 'collect'}, state).marks).toBe(0);
  });
  it('recovers from corrupted browser storage', () => {
    expect(restoreStamps('bad json')).toEqual([0,0,0,0]);
    expect(restoreStamps('[3,0.7,"3",2,1]')).toEqual([3,0,0,2]);
  });
});
