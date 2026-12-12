import type { CSSProperties } from 'react';
import type { ActivePiece, Cell, TetrominoType } from '../utils/tetrisLogic';
import { BOARD_SIZE, getCellsForActive, movePiece } from '../utils/tetrisLogic';
import { ghostBlockStyle, resinBlockStyle } from './pieceStyles';

interface BoardWellProps {
  board: Cell[][];
  active: ActivePiece | null;
  clearing: number[] | null;
  /** Pixel width of the well; height follows the 10:20 aspect ratio. */
  widthPx: number;
  showGhost?: boolean;
  className?: string;
  dangerZone?: 'safe' | 'warning' | 'critical';
  showDangerLine?: boolean;
  isGoldenClear?: boolean;
  dropFlashKey?: number;
  targetGhost?: { row: number; col: number; rotation: 0 | 1 | 2 | 3 } | null;
}

function ghostCellsFor(board: Cell[][], active: ActivePiece | null): Set<string> {
  if (!active) return new Set();
  let ghost = active;
  for (;;) {
    const moved = movePiece(board, ghost, 1, 0);
    if (!moved) break;
    ghost = moved;
  }
  return new Set(getCellsForActive(ghost).map((p) => `${p.row},${p.col}`));
}

export function BoardWell({
  board,
  active,
  clearing,
  widthPx,
  showGhost = true,
  className = '',
  dangerZone = 'safe',
  showDangerLine = true,
  isGoldenClear = false,
  dropFlashKey = 0,
  targetGhost = null,
}: BoardWellProps) {
  const ghostCells = showGhost ? ghostCellsFor(board, active) : new Set<string>();
  const activeCells = active
    ? new Set(getCellsForActive(active).map((p) => `${p.row},${p.col}`))
    : new Set<string>();
  const targetCells = targetGhost
    ? new Set(
        getCellsForActive({
          type: 'T',
          position: { row: targetGhost.row, col: targetGhost.col },
          rotation: targetGhost.rotation,
        }).map((p) => `${p.row},${p.col}`),
      )
    : new Set<string>();

  const isCritical = dangerZone === 'critical';
  const isWarning = dangerZone === 'warning';

  const dangerBorderClass = isCritical
    ? 'border-[#c95246] tetris-danger-glow'
    : isWarning
      ? 'border-[#d4a02c]/80'
      : 'border-[#c7a257]/45';

  return (
    <div className="relative inline-block select-none">
      <div
        key={dropFlashKey > 0 ? `well-${dropFlashKey}` : 'well-base'}
        className={`relative grid gap-[1px] rounded-[7px] p-[5px] border transition-colors duration-300 tetris-well-pit ${dangerBorderClass} ${
          dropFlashKey > 0 ? 'tetris-cushion-flash' : ''
        } ${className}`}
        style={{
          gridTemplateColumns: `repeat(${BOARD_SIZE.cols}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${BOARD_SIZE.rows}, minmax(0, 1fr))`,
          width: widthPx,
        }}
      >
        {clearing?.map(row => (
          <span key={row} className="orbit-sweep" aria-hidden="true"
            style={{ top: `calc(5px + (100% - 10px) * ${row / BOARD_SIZE.rows})`, height: '5%' }} />
        ))}
        {/* Warn when the stack approaches the top. */}
        {showDangerLine && (
          <div
            className={`absolute left-[5px] right-[5px] top-[20%] pointer-events-none z-10 flex items-center justify-end border-b transition-opacity duration-300 ${
              isCritical
                ? 'border-[#c95246]/90 tetris-danger-pulse'
                : isWarning
                  ? 'border-[#d4a02c]/70'
                  : 'border-[#c7a257]/18'
            }`}
            style={{ transform: 'translateY(-50%)' }}
          >
            {(isWarning || isCritical) && (
              <span
                className={`text-[9px] font-mono tracking-wider px-1.5 py-[1px] rounded-t ${
                  isCritical
                    ? 'bg-[#c95246]/90 text-[#fdf7f0]'
                    : 'bg-[#b38320]/90 text-[#fdf7f0]'
                }`}
              >
                警戒線
              </span>
            )}
          </div>
        )}

        {Array.from({ length: BOARD_SIZE.rows * BOARD_SIZE.cols }, (_, index) => {
          const row = Math.floor(index / BOARD_SIZE.cols);
          const col = index % BOARD_SIZE.cols;
          const cell = board[row][col];
          const isActive = activeCells.has(`${row},${col}`);
          const isGhost = ghostCells.has(`${row},${col}`) && !cell && !isActive;
          const isTarget = targetCells.has(`${row},${col}`);
          const isClearing = clearing?.includes(row) ?? false;
          const clearingClass = isClearing
            ? isGoldenClear
              ? ' tetris-clearing tetris-clearing-golden'
              : ' tetris-clearing'
            : '';

          let cellClass = 'orbit-well-slot';
          let tileStyle: CSSProperties | undefined;

          if (cell === 'G') {
            cellClass = 'tetris-resin-cell';
            tileStyle = resinBlockStyle('G');
          } else if (cell || isActive) {
            const type = (cell || active?.type) as TetrominoType;
            cellClass = 'tetris-resin-cell';
            tileStyle = resinBlockStyle(type);
          } else if (isGhost && active) {
            cellClass = isTarget
              ? 'rounded-[3px] border-[1.5px] border-[#c492cc] bg-[#8d5b97]/35'
              : 'rounded-[3px] border-[1.5px]';
            tileStyle = isTarget ? undefined : ghostBlockStyle(active.type);
          } else if (isTarget) {
            cellClass = 'rounded-[3px] border border-dashed border-[#c492cc]/80 bg-[#8d5b97]/22';
          }

          return (
            <div
              key={`${row}-${col}`}
              className={`aspect-square rounded-[2px] ${cellClass}${clearingClass}`}
              style={tileStyle}
            />
          );
        })}
      </div>
    </div>
  );
}
