import type { Card, GameState, Position, Suit } from '../types';

function card(suit: Suit, rank: number): Card {
  return {
    id: `${suit}-${rank}`,
    suit,
    rank,
    color: suit === 'hearts' || suit === 'diamonds' ? 'red' : 'black',
  };
}

export const spaceLesson = {
  state: {
    foundations: { spades: 10, hearts: 9, diamonds: 10, clubs: 10 },
    freeCells: [card('hearts', 10), card('diamonds', 13), card('clubs', 12), null],
    tableaus: [
      [card('hearts', 12), card('spades', 11)],
      [card('spades', 13), card('hearts', 11)],
      [card('diamonds', 12)],
      [card('spades', 12)],
      [card('hearts', 13)],
      [card('diamonds', 11)],
      [card('clubs', 13)],
      [card('clubs', 11)],
    ],
    history: [],
  },
  sourceColumn: 0,
  targetColumn: 1,
  sequence: '♥Q、♠J',
} satisfies SpaceExercise;

export const spaceAssessment = {
  state: {
    foundations: { spades: 10, hearts: 9, diamonds: 10, clubs: 10 },
    freeCells: [card('spades', 12), card('hearts', 10), null, card('clubs', 11)],
    tableaus: [
      [card('spades', 13)],
      [card('diamonds', 12)],
      [card('clubs', 13)],
      [card('hearts', 12)],
      [card('clubs', 12), card('diamonds', 11)],
      [card('hearts', 13), card('spades', 11)],
      [card('hearts', 11)],
      [card('diamonds', 13)],
    ],
    history: [],
  },
  sourceColumn: 4,
  targetColumn: 5,
  sequence: '♣Q、♦J',
} satisfies SpaceExercise;

interface SpaceExercise {
  state: GameState;
  sourceColumn: number;
  targetColumn: number;
  sequence: string;
}

export function isPracticeTransfer(exercise: SpaceExercise, state: GameState, selected: Position) {
  if (selected.zone !== 'tableau' || selected.index !== exercise.sourceColumn || selected.cardIndex === undefined) return false;
  const source = state.tableaus[exercise.sourceColumn].slice(selected.cardIndex);
  const originalPair = exercise.state.tableaus[exercise.sourceColumn];
  return source.length === 2 && source.every((card, index) => card.id === originalPair[index].id);
}
