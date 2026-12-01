import {
  createSet, dealDominoes, getValidMoves, pass, playTile, tileSum,
  type BotMove, type DominoesState, type EndId, type Tile,
} from './dominoesLogic';

export type PracticeDeal = 0 | 1;

// Each player starts with seven bones. Only the player's final double-three / three-six
// changes between deals; the displaced bone stays in the unused block boneyard.
export function dealBlockPractice(deal: PracticeDeal): DominoesState {
  const player = ['16', '02', '45', '25', '56', '03', deal === 0 ? '33' : '36'];
  const opponent = ['66', '01', '46', '04', '06', '13', '34'];
  const deck = createSet();
  const dealt = [...player, ...opponent].map(key => {
    const tile = deck.find(t => `${t.left}${t.right}` === key);
    if (!tile) throw new Error(`Unknown practice tile: ${key}`);
    return tile;
  });
  return dealDominoes([...dealt, ...deck.filter(tile => !dealt.includes(tile))], 'block', 2);
}

export function startBlockPractice(deal: PracticeDeal): DominoesState {
  let state = dealBlockPractice(deal);
  const opening: [string, EndId][] = [
    ['16', 'left'], ['01', 'left'], ['02', 'left'], ['46', 'right'], ['45', 'right'],
  ];
  for (const [key, end] of opening) {
    const tile = state.hands[state.currentPlayer].find(t => `${t.left}${t.right}` === key);
    const next = tile && playTile(state, state.currentPlayer, tile.id, end);
    if (!next) throw new Error(`Invalid opening play: ${key}`);
    state = next;
  }
  return state;
}

export function tileLabel(tile: Tile) {
  return `${tile.left}–${tile.right}`;
}

export interface PracticeTurn {
  game: DominoesState;
  log: string[];
  firstPlay?: { tile: Tile; end: EndId };
}

export function takePracticeTurn(turn: PracticeTurn, move: BotMove | null): PracticeTurn {
  const { game } = turn;
  const seat = game.currentPlayer;
  const tile = move && game.hands[seat].find(t => t.id === move.tileId);
  const next = move ? playTile(game, seat, move.tileId, move.end) : pass(game, seat);
  if (!next) return turn;
  const actor = seat === 0 ? '你' : '對手';
  const action = tile && move
    ? `${actor}把 ${tileLabel(tile)} 接到${move.end === 'left' ? '左' : '右'}端。`
    : `${actor}無牌可接，跳過。`;
  return {
    game: next,
    log: [...turn.log, action],
    firstPlay: turn.firstPlay ?? (seat === 0 && tile && move ? { tile, end: move.end } : undefined),
  };
}

/** A reproducible opponent sheds the heaviest legal bone using only its own hand. */
export function practiceOpponentMove(game: DominoesState): BotMove | null {
  const hand = game.hands[1];
  const tiles = [...hand].sort((a, b) => tileSum(b) - tileSum(a) || a.id - b.id);
  for (const tile of tiles) {
    const [move] = getValidMoves([tile], game.board, 'block');
    if (move) return move;
  }
  return null;
}
