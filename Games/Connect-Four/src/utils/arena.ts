import {
  buildRules, createInitialBoard, dropPiece, getDropRow, hasWonAt, opponent,
  type Board, type PieceColor,
} from './connect4Logic';

export const rules = buildRules('classic', '7x6');
const order = [3, 2, 4, 1, 5, 0, 6];

export function opening(moves: string): Board {
  let board = createInitialBoard(rules);
  for (const [i, token] of [...moves].entries()) {
    const next = dropPiece(board, Number(token) - 1, i % 2 ? 'yellow' : 'red', rules);
    if (!next) throw new Error('Invalid arena position');
    board = next;
  }
  return board;
}

// Every leaf is either a win or the end of the player's move budget.
// A faster victory is worth more. Centre first gives a stable tie-break.
function search(board: Board, side: PieceColor, depth: number, alpha: number, beta: number) {
  let best = -Infinity;
  let move = -1;
  for (const col of order) {
    const row = getDropRow(board, col, rules);
    if (row === null) continue;
    const next = dropPiece(board, col, side, rules)!;
    const score: number = hasWonAt(next, row, col, side, rules)
      ? depth
      : depth <= 1 ? 0 : -search(next, opponent(side), depth - 1, -beta, -alpha).score;
    if (score > best) { move = col; best = score; }
    alpha = Math.max(best, alpha);
    if (alpha >= beta || score === depth) break;
  }
  return { col: move, score: move < 0 ? 0 : best };
}

export function recommend(board: Board, remaining: number) {
  return search(board, 'red', remaining * 2 - 1, -Infinity, Infinity);
}

export function winningDrops(board: Board, side: PieceColor) {
  return order.filter(col => {
    const row = getDropRow(board, col, rules);
    return row !== null && hasWonAt(dropPiece(board, col, side, rules)!, row, col, side, rules);
  });
}

export function playLine(before: Board, col: number, remaining: number) {
  const row = getDropRow(before, col, rules);
  if (row === null || remaining < 1) return null;
  const played = dropPiece(before, col, 'red', rules)!;
  const won = hasWonAt(played, row, col, 'red', rules);
  const reply = won || remaining === 1 ? null : search(played, 'yellow', remaining * 2 - 2, -Infinity, Infinity);
  const answer = reply?.col ?? -1;
  const after = answer < 0 ? played : dropPiece(played, answer, 'yellow', rules)!;
  const answerRow = answer < 0 ? null : getDropRow(played, answer, rules);
  const lost = answerRow !== null && hasWonAt(after, answerRow, answer, 'yellow', rules);
  const result = won ? 'won' : lost ? 'lost' : remaining === 1 || answer < 0 ? 'expired' : null;
  return { before, col, row, played, after, answer, answerRow, remaining, result, forced: won || (reply?.score ?? 0) < 0 };
}

export type Line = NonNullable<ReturnType<typeof playLine>>;

export const cups = [
  { name: '冰灣', moves: ['12525653664132261431', '167261256236245515', '73164512272556'] },
  { name: '霜林', moves: ['6773634645643316', '3433274457363473', '2614437355272611567264'] },
  { name: '星峽', moves: ['3117374576211246', '37646773145145', '6461462715651552516774'] },
];
export const stages = [
  { name: '破冰', hint: '已有三枚紅子就位，找出能立刻連線的空格。' },
  { name: '雙峰', hint: '讓兩個欄位同時有機會連四，逼對手二選一。' },
  { name: '逆光', hint: '先擋住黃子的致命連線，再找出反擊的落點。' },
];

export function explain(line: Line): string {
  if (line.result === 'won') return '這一步直接連成四子。';
  if (line.result === 'expired') return '未在限手內連四，試著回看前面的落點。';
  if (line.result === 'lost') return '漏防了第 ' + (line.answer + 1) + ' 欄，黃子可以立即連四。';
  if (!line.forced) return '黃子這樣回應，你就無法在限手內取勝。';
  const targets = winningDrops(line.played, 'red');
  if (targets.length > 1) {
    return '紅子下一手可在第 ' + targets.map(c => c + 1).sort().join('、') + ' 欄連四，黃子無法全擋。';
  }
  return winningDrops(line.before, 'yellow').includes(line.col)
    ? '擋住黃子的連線後，紅子仍能在限手內取勝。'
    : '這一步保留了限手內的必勝路線。';
}

export const RECORD_KEY = 'clubhouse:connect-four:arena:v1';
export function records(raw: string | null): number[] {
  let data: unknown;
  try { data = JSON.parse(raw || '[]'); } catch { data = []; }
  return cups.map((_, i) => {
    const value = Array.isArray(data) ? data[i] : null;
    return Number.isInteger(value) && value >= 0 && value <= 600 && value % 50 === 0 ? value : 0;
  });
}

export function award(stage: number, retry: boolean, line: Line) {
  return line.result === 'won' ? (stage + 1) * (retry ? 50 : 100) : 0;
}
