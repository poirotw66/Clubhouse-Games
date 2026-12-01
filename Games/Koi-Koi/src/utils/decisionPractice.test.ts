import { describe, expect, it } from 'vitest';
import { DECK } from '../constants';
import type { Card } from '../types';
import { PRACTICE_ROUNDS, practiceCards, practiceScore } from './decisionPractice';
import { getMatchingCards } from './gameLogic';

const traces = [
  {
    field: '12-2 10-1 11-4 6-1 1-4 7-4 5-1 12-3',
    player: '7-1 4-4 12-4 6-2 2-4 5-3 4-1 11-1',
    bot: '1-2 9-3 8-1 2-1 5-2 3-1 2-3 5-4',
    turns: [
      ['12-4', '9-2', '12-3'], ['5-2', '4-3'], ['11-1', '10-3'],
      ['2-1', '1-1'], ['2-4', '10-4'], ['9-3', '2-2'],
      ['7-1', '12-1'], ['8-1', '7-2'], ['4-4', '8-4'],
    ],
  },
  {
    field: '11-3 1-3 1-2 12-2 7-1 5-4 10-3 9-4',
    player: '7-4 5-3 9-1 8-2 2-4 11-2 12-1 8-1',
    bot: '11-1 8-4 6-1 9-2 3-3 4-3 10-2 2-2',
    turns: [
      ['7-4', '10-1'], ['9-2', '3-2'], ['5-3', '12-3'],
      ['11-1', '7-3'], ['12-1', '6-3'], ['6-1', '9-3'],
      ['9-1', '11-4'], ['3-3', '7-2'], ['11-2', '12-4'],
    ],
  },
  {
    field: '4-2 12-1 1-2 11-3 3-3 8-2 6-1 7-3',
    player: '12-3 3-4 11-4 4-4 7-4 8-3 9-3 4-3',
    bot: '7-2 8-4 3-2 1-4 7-1 10-1 6-4 2-4',
    turns: [
      ['4-3', '5-1'], ['3-2', '10-2'], ['7-4', '10-3'],
      ['8-4', '2-1'], ['11-4', '2-2'], ['1-4', '5-4'],
      ['12-3', '9-1'], ['6-4', '8-1'], ['8-3', '10-4'],
      ['10-1', '11-2'], ['9-3', '3-1'],
    ],
  },
];

describe('Koi-Koi decision practice positions', () => {
  it.each(PRACTICE_ROUNDS)('reaches the $id decision by alternating legal turns and drawing from a full deck', (position) => {
    const trace = traces[PRACTICE_ROUNDS.indexOf(position)];
    const field = practiceCards(trace.field);
    const playerHand = practiceCards(trace.player);
    const botHand = practiceCards(trace.bot);
    const draws = practiceCards(trace.turns.map(([, drawId]) => drawId).join(' '));
    const used = [...field, ...playerHand, ...botHand, ...draws];
    expect(new Set(used.map(card => card.id)).size).toBe(used.length);
    expect([field.length, playerHand.length, botHand.length]).toEqual([8, 8, 8]);
    const deck = [...draws, ...DECK.filter(card => !used.includes(card))];

    const playerCaptured: Card[] = [];
    const botCaptured: Card[] = [];
    function play(card: Card, captured: Card[], chosenId?: string) {
      const matches = getMatchingCards(card, field);
      if (matches.length === 0) {
        field.push(card);
        return;
      }
      const taken = matches.length === 2 ? matches.filter(match => match.id === chosenId) : matches;
      expect(taken).toHaveLength(matches.length === 3 ? 3 : 1);
      captured.push(card, ...taken);
      for (const match of taken) field.splice(field.indexOf(match), 1);
    }

    for (const [index, [playId, , chosenId]] of trace.turns.entries()) {
      const isPlayer = index % 2 === 0;
      const hand = isPlayer ? playerHand : botHand;
      const captured = isPlayer ? playerCaptured : botCaptured;
      const card = hand.find(entry => entry.id === playId);
      const draw = deck.shift();
      if (!card || !draw) throw new Error('Expected a legal hand card and draw');
      hand.splice(hand.indexOf(card), 1);
      play(card, captured, chosenId);
      play(draw, captured);
      const score = practiceScore(captured).totalPoints;
      if (index === trace.turns.length - 1) {
        expect(isPlayer).toBe(true);
        expect(score).toBeGreaterThan(0);
      } else {
        expect(score).toBe(0);
      }
    }

    expect({ field, playerHand, playerCaptured, botCaptured, botHandCount: botHand.length, deckCount: deck.length })
      .toEqual({
        field: position.field,
        playerHand: position.playerHand,
        playerCaptured: position.playerCaptured,
        botCaptured: position.botCaptured,
        botHandCount: position.botHandCount,
        deckCount: position.deckCount,
      });
    expect(new Set([...field, ...playerHand, ...playerCaptured, ...botCaptured, ...botHand, ...deck])).toHaveProperty('size', 48);
  });

  it('contrasts an available butterfly and a blocked butterfly with the same 1-point settlement', () => {
    const [open, blocked] = PRACTICE_ROUNDS;
    for (const scenario of [open, blocked]) {
      const score = practiceScore(scenario.playerCaptured);
      expect(score.yaku.map(yaku => yaku.id)).toEqual(['kasu']);
      expect(score.finalPoints).toBe(1);
      expect(scenario.playerCaptured.map(card => card.id)).toEqual(expect.arrayContaining(['7-1', '10-1']));
    }
    const [ribbon, butterfly] = practiceCards('6-2 6-1');
    expect(open.playerHand).toContain(ribbon);
    expect(getMatchingCards(ribbon, open.field)).toEqual([butterfly]);
    expect(practiceScore([...open.playerCaptured, ribbon, butterfly]).finalPoints).toBe(6);

    expect(blocked.botCaptured).toContain(butterfly);
    expect(open.botCaptured.filter(card => card.type === 'tanzaku')).toHaveLength(2);
    expect(blocked.botCaptured.filter(card => card.type === 'tanzaku')).toHaveLength(4);
    const [redRibbon] = practiceCards('1-2');
    expect(blocked.field).toContain(redRibbon);
    expect(practiceScore([...blocked.botCaptured, redRibbon], true).finalPoints).toBe(2);
  });

  it('calculates both sides of the transfer decision with the normal settlement rules', () => {
    const [, , position] = PRACTICE_ROUNDS;
    expect(practiceScore(position.playerCaptured).finalPoints).toBe(5);
    const [handCard, curtain, swallow] = practiceCards('3-4 3-1 11-2');
    expect(position.playerHand).toContain(handCard);
    expect(getMatchingCards(handCard, position.field)).toEqual([curtain]);
    const payoff = practiceScore([...position.playerCaptured, handCard, curtain]);
    expect(payoff.yaku.map(yaku => yaku.id)).toEqual(['sankou', 'tsukimi_zake', 'hanami_zake', 'kasu']);
    expect(payoff).toMatchObject({ totalPoints: 16, finalPoints: 32 });
    expect(position.field).toContain(swallow);
    expect(position.botCaptured.filter(card => card.type === 'tane')).toHaveLength(4);
    expect(practiceScore([...position.botCaptured, swallow], true).finalPoints).toBe(2);
  });
});
