import { pass, play } from './engine';
import { dealHand } from './match';
import { HUMAN, type GameState, type MatchState } from './types';

export interface HandProgress {
  seed: string;
  moves: (string[] | null)[];
  selected: string[];
}

export function handProgress(state: GameState, selected: string[]): HandProgress {
  return {
    seed: state.seedCode,
    moves: state.log.map(entry => entry.play?.cards.map(card => card.id) ?? null),
    selected,
  };
}

/** Rebuild passes, ownership, liability and undo positions using the actual rules. */
export function replayHand(match: MatchState, progress: HandProgress) {
  let state = dealHand(match);
  // Each play consumes at least one of 52 cards, with at most three intervening passes.
  if (state.seedCode !== progress.seed || !Array.isArray(progress.moves) ||
      progress.moves.length > 52 * 4 || !Array.isArray(progress.selected)) return null;
  const history: GameState[] = [];
  for (const ids of progress.moves) {
    const before = state;
    if (before.turn === HUMAN) history.push(before);
    if (ids === null) {
      state = pass(before);
    } else {
      if (!Array.isArray(ids) || !ids.length || ids.length > 5) return null;
      const cards = before.hands[before.turn].filter(card => ids.includes(card.id));
      if (cards.length !== ids.length) return null;
      state = play(before, cards);
    }
    if (state === before || state.phase !== 'playing') return null;
  }
  const selected = state.turn === HUMAN
    ? state.hands[HUMAN].filter(card => progress.selected.includes(card.id)).map(card => card.id)
    : [];
  return { state, history, selected };
}

export function tableKey(state: GameState) {
  return state.table ? state.tableOwner + ':' + state.table.cards.map(card => card.id).join(',') : null;
}
