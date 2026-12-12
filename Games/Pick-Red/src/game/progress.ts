import { choosePick, flip, playCard } from './engine';
import { dealHand } from './match';
import { HUMAN, type Card, type GameState, type MatchState } from './types';

// Store decisions, not duplicated snapshots of every hand, table and undo step.
export type HandProgress = {
  seed: string;
  actions: [string, string | null][];
  pending: string | null;
  selected: string | null;
};

export function handProgress(state: GameState, selected: Card | null): HandProgress {
  return {
    seed: state.seedCode,
    actions: state.log.map(event => [event.played.id, event.taken?.id ?? null]),
    pending: state.pending?.id ?? null,
    selected: selected?.id ?? null,
  };
}

/** Replay from the original deal without rerolling CPU choices or replaying effects. */
export function replayHand(match: MatchState, progress: HandProgress) {
  let state = dealHand(match);
  if (progress.seed !== state.seedCode || !Array.isArray(progress.actions) || progress.actions.length >= 48) return null;
  const history: GameState[] = [];
  for (const action of progress.actions) {
    if (!Array.isArray(action) || action.length !== 2) return null;
    const [played, taken] = action;
    const before = state.log.length;
    if (state.phase === 'play') {
      if (state.turn === HUMAN) history.push(state);
      state = playCard(state, played, taken === null);
    } else if (state.phase === 'flip') {
      state = flip(state);
    } else return null;

    if (state.phase === 'pick_flip' || state.phase === 'pick_play') {
      if (state.phase === 'pick_flip' && state.turn === HUMAN) history.push(state);
      state = choosePick(state, taken);
    }
    const event = state.log[before];
    if (!event || event.played.id !== played || (event.taken?.id ?? null) !== taken) return null;
  }

  if (progress.pending !== null) {
    if (state.phase === 'play') {
      if (state.turn === HUMAN) history.push(state);
      state = playCard(state, progress.pending);
    } else if (state.phase === 'flip') {
      state = flip(state);
    }
    if (state.pending?.id !== progress.pending) return null;
  }
  const selected = state.turn === HUMAN && state.phase === 'play'
    ? state.hands[HUMAN].find(card => card.id === progress.selected) ?? null
    : null;
  return { state, history, selected };
}
