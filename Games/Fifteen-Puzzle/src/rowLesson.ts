import { type Board } from './fifteenLogic.ts';

export const ROW_LESSON_SIZE = 4;

type RowLessonStage = {
  guide: 'areas' | 'targets' | 'none';
  title: string;
  instruction: string;
  board: Board;
};

export const ROW_LESSON_STAGES = [
  {
    guide: 'areas',
    title: '先把兩塊排成一組',
    instruction: '保留第一列。把 7 暫放在 8 的目標格，再把 8 移到 7 正下方。把空格移到 7 的目標格，接著把 7 往左推、8 往上推。',
    board: [1, 2, 3, 4, 5, 6, 11, null, 9, 10, 15, 7, 13, 14, 12, 8],
  },
  {
    guide: 'targets',
    title: '看目標格，自己找路',
    instruction: '保留已完成的第一列，把 7 和 8 移到標記的位置，排好第二列。',
    board: [1, 2, 3, 4, 5, 6, 11, 7, 9, null, 8, 12, 13, 10, 14, 15],
  },
  {
    guide: 'none',
    title: '換個盤面，獨立完成',
    instruction: '保留已完成的第一列，排好第二列。',
    board: [1, 2, 3, 4, 5, 6, 15, 11, 9, 7, null, 8, 13, 10, 14, 12],
  },
] satisfies RowLessonStage[];

export function keepsFirstRow(board: Board): boolean {
  return [1, 2, 3, 4].every((tile, index) => board[index] === tile);
}

export function completesRowLesson(board: Board): boolean {
  return keepsFirstRow(board) && [5, 6, 7, 8].every((tile, index) => board[ROW_LESSON_SIZE + index] === tile);
}
