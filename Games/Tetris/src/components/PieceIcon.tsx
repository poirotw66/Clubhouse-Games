import { getTrimmedShape } from '../utils/tetrisLogic';
import type { TetrominoType } from '../utils/tetrisLogic';
import { resinBlockStyle } from './pieceStyles';

interface PieceIconProps {
  type: TetrominoType;
  /** Cell size in px. */
  cell?: number;
}

/**
 * Tactile sculpted resin tetromino icon used by Hold and Next trays.
 * Matches the playfield block shading so previews read identically to live pieces.
 */
export function PieceIcon({ type, cell = 12 }: PieceIconProps) {
  const shape = getTrimmedShape(type);
  const blockStyle = resinBlockStyle(type);

  return (
    <div
      className="grid gap-[2px]"
      style={{ gridTemplateColumns: `repeat(${shape[0]?.length ?? 0}, ${cell}px)` }}
      role="img"
      aria-label={`${type} 方塊`}
    >
      {shape.flatMap((row, r) =>
        row.map((filled, c) => (
          <div
            key={`${r}-${c}`}
            className={filled ? 'tetris-resin-cell' : 'bg-transparent'}
            style={
              filled
                ? { width: cell, height: cell, ...blockStyle }
                : { width: cell, height: cell }
            }
          />
        )),
      )}
    </div>
  );
}
