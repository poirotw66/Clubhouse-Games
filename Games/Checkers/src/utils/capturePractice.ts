import {
  applyMove,
  colLabels,
  getLegalMoves,
  isCaptureMove,
  placePieces,
  type Move,
  type Piece,
} from './checkersLogic';

export type Square = Move['from'];
export const PRACTICE_SIZE = 8;
export const PRACTICE_RULESET = 'american';

export function squareName([row, column]: Square): string {
  return `${colLabels(PRACTICE_SIZE)[column]}${PRACTICE_SIZE - row}`;
}

export function sameSquare(first: Square | null, second: Square): boolean {
  return first?.[0] === second[0] && first[1] === second[1];
}

export function moveName(move: Move): string {
  return move.path.map(squareName).join(' → ');
}

type BranchSpec = { from: Square; replyFrom: Square; replyLanding: Square; explanation: string };
type PositionSpec = {
  title: string;
  prompt: string;
  pieces: Parameters<typeof placePieces>[1];
  safer: BranchSpec;
  exposed: BranchSpec;
  winBy: number;
};

const black: Piece = { color: 'black', king: false };
const white: Piece = { color: 'white', king: false };
const blackKing: Piece = { color: 'black', king: true };
const whiteKing: Piece = { color: 'white', king: true };

const POSITION_SPECS: [PositionSpec, PositionSpec, PositionSpec] = [
  {
    title: '同一格，兩種結果',
    prompt: '兩顆黑棋都能跳到 C3。選一顆跳吃，看看白方怎麼接。',
    pieces: [[7, 0, black], [7, 4, black], [3, 0, black], [6, 3, white], [6, 1, whiteKing], [7, 2, whiteKing]],
    safer: { from: [7, 0], replyFrom: [7, 2], replyLanding: [6, 1], explanation: '黑棋先吃掉 B2 的白王。白方下一手只能平移，黑棋留在 C3。' },
    exposed: { from: [7, 4], replyFrom: [6, 1], replyLanding: [4, 3], explanation: 'B2 的白王還在，能跳過剛到 C3 的黑棋，落在 D4 把它吃回來。' },
    winBy: 3,
  },
  {
    title: '白王的第二跳',
    prompt: '兩條路都只吃一顆白棋。選一條走走看，留意白王所在的斜線。',
    pieces: [[2, 5, black], [3, 2, black], [3, 4, black], [0, 5, whiteKing], [2, 3, white], [1, 0, white]],
    safer: { from: [3, 4], replyFrom: [0, 5], replyLanding: [1, 4], explanation: '黑棋從 E5 跳到 C7，避開 F8 白王的第一跳，也把 E5 的棋子移出白王的連跳路線。白方這回合沒有跳吃。' },
    exposed: { from: [3, 2], replyFrom: [0, 5], replyLanding: [4, 5], explanation: '白王先跳過 E7 的黑棋到 D6，再跳過 E5 的黑棋到 F4，一口氣吃回兩顆。' },
    winBy: 3,
  },
  {
    title: '換個盤面，自己找',
    prompt: '假設這是黑方走完後的盤面。白棋下一手能跳吃，會落在哪一格？點選那個空格。',
    pieces: [[5, 4, black], [0, 1, blackKing], [1, 2, blackKing], [2, 3, white], [4, 3, white], [1, 4, white]],
    safer: { from: [1, 2], replyFrom: [1, 4], replyLanding: [2, 3], explanation: '黑王從 C7 連跳兩步，先吃掉能反擊的 D6 白棋。白方只能平移。' },
    exposed: { from: [5, 4], replyFrom: [2, 3], replyLanding: [4, 1], explanation: 'D6 的白棋越過剛到 C5 的黑棋，落在 B4，吃回一顆。' },
    winBy: 3,
  },
];

function buildPosition(spec: PositionSpec, index: number) {
  const board = placePieces(PRACTICE_SIZE, spec.pieces);
  const moves = getLegalMoves(board, 'black', PRACTICE_RULESET);

  function buildBranch(branch: BranchSpec, id: 'safer' | 'exposed') {
    const move = moves.find((candidate) => sameSquare(candidate.from, branch.from));
    if (!move || !isCaptureMove(move)) throw new Error(`Invalid capture in practice position ${index + 1}`);
    const afterMove = applyMove(board, move, PRACTICE_RULESET);
    const reply = getLegalMoves(afterMove, 'white', PRACTICE_RULESET).find((candidate) =>
      sameSquare(candidate.from, branch.replyFrom) && sameSquare(candidate.path.at(-1) ?? null, branch.replyLanding),
    );
    if (!reply) throw new Error(`Invalid reply in practice position ${index + 1}`);
    return {
      id,
      move,
      afterMove,
      reply,
      afterReply: applyMove(afterMove, reply, PRACTICE_RULESET),
      explanation: branch.explanation,
    };
  }

  const safer = buildBranch(spec.safer, 'safer');
  const exposed = buildBranch(spec.exposed, 'exposed');
  const branches = [exposed, safer].sort((a, b) =>
    a.move.from[0] - b.move.from[0] || a.move.from[1] - b.move.from[1],
  );
  return { board, branches, safer, exposed, title: spec.title, prompt: spec.prompt, winBy: spec.winBy };
}

export const CAPTURE_POSITIONS = POSITION_SPECS.map(buildPosition);
export type CapturePosition = (typeof CAPTURE_POSITIONS)[number];
export type CaptureBranch = CapturePosition['safer'];
