import type { CSSProperties } from 'react';
import type { ActivePiece, Cell, TetrominoType } from '../utils/tetrisLogic';
import { BOARD_SIZE, getCellsForActive, movePiece } from '../utils/tetrisLogic';
import { RESIN_PALETTE, ghostBlockStyle, resinBlockStyle } from './pieceStyles';

export type CosmicEnergyTier = 'calm' | 'flow' | 'surge' | 'overdrive';
export type ClearBurstTier = 'normal' | 'tspin' | 'tetris' | 'b2b' | 'perfect';

export interface HardDropTrail {
  key: number;
  minCol: number;
  maxCol: number;
  startRow: number;
  endRow: number;
  type: TetrominoType;
}

export interface LockFlashState {
  key: number;
  cells: Set<string>;
}

export interface ClearBurstState {
  key: number;
  centerRow: number;
  tier: ClearBurstTier;
}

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
  /** Dynamic 0..1 visual energy from level, combo, and B2B state. */
  energy?: number;
  energyTier?: CosmicEnergyTier;
  dropTrail?: HardDropTrail | null;
  lockFlash?: LockFlashState | null;
  clearBurst?: ClearBurstState | null;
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
  energy = 0,
  energyTier = 'calm',
  dropTrail = null,
  lockFlash = null,
  clearBurst = null,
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
    ? 'border-[#ff5a78]/90 tetris-danger-glow'
    : isWarning
      ? 'border-[#ffbe47]/75'
      : 'border-[#6ee7ff]/30';

  const trailColor = dropTrail ? RESIN_PALETTE[dropTrail.type].base : '#38f2ff';
  const trailGlow = dropTrail ? RESIN_PALETTE[dropTrail.type].glow : 'rgba(56,242,255,0.5)';

  return (
    <div className="relative inline-block select-none">
      <div
        data-energy-tier={energyTier}
        className={`relative grid gap-[1.5px] rounded-[10px] p-[5px] border transition-colors duration-300 tetris-well-pit overflow-hidden ${dangerBorderClass} ${className}`}
        style={{
          gridTemplateColumns: `repeat(${BOARD_SIZE.cols}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${BOARD_SIZE.rows}, minmax(0, 1fr))`,
          width: widthPx,
          ['--well-energy' as string]: String(Math.max(0, Math.min(1, energy))),
        }}
      >
        {/* Ambient cosmic energy veil inside well */}
        <span className="cosmic-well-aura" aria-hidden="true" />

        {/* Hard-drop tactile cushion flash rim (keyed overlay avoids remounting the grid) */}
        {dropFlashKey > 0 && (
          <span
            key={`impact-${dropFlashKey}`}
            className="tetris-cushion-flash-layer"
            aria-hidden="true"
          />
        )}

        {/* Hard-drop luminous vertical warp trail */}
        {dropTrail && dropTrail.endRow > dropTrail.startRow && (
          <span
            key={`trail-${dropTrail.key}`}
            className="cosmic-drop-trail"
            aria-hidden="true"
            style={{
              left: `calc(5px + (100% - 10px) * ${dropTrail.minCol / BOARD_SIZE.cols})`,
              width: `calc((100% - 10px) * ${(dropTrail.maxCol - dropTrail.minCol + 1) / BOARD_SIZE.cols})`,
              top: `calc(5px + (100% - 10px) * ${Math.max(0, dropTrail.startRow) / BOARD_SIZE.rows})`,
              height: `calc((100% - 10px) * ${Math.max(1, dropTrail.endRow - Math.max(0, dropTrail.startRow) + 1) / BOARD_SIZE.rows})`,
              ['--trail-color' as string]: trailColor,
              ['--trail-glow' as string]: trailGlow,
            }}
          />
        )}

        {/* Expanding cosmic shockwave ring on line clears / Tetris / T-Spin / B2B */}
        {clearBurst && (
          <span
            key={`burst-${clearBurst.key}`}
            data-burst-tier={clearBurst.tier}
            className="cosmic-shockwave"
            aria-hidden="true"
            style={{
              top: `calc(5px + (100% - 10px) * ${(clearBurst.centerRow + 0.5) / BOARD_SIZE.rows})`,
            }}
          />
        )}

        {/* Prismatic clear-beam sweep across completing rows */}
        {clearing?.map((row) => (
          <span
            key={`sweep-${row}`}
            className={`orbit-sweep${isGoldenClear ? ' orbit-sweep--golden' : ''}`}
            aria-hidden="true"
            style={{
              top: `calc(5px + (100% - 10px) * ${row / BOARD_SIZE.rows})`,
              height: `${100 / BOARD_SIZE.rows}%`,
            }}
          />
        ))}

        {/* Warn when the stack approaches the top. */}
        {showDangerLine && (
          <div
            className={`absolute left-[5px] right-[5px] top-[20%] pointer-events-none z-10 flex items-center justify-end border-b transition-opacity duration-300 ${
              isCritical
                ? 'border-[#ff5a78]/90 tetris-danger-pulse'
                : isWarning
                  ? 'border-[#ffbe47]/70'
                  : 'border-[#7ce8ff]/16'
            }`}
            style={{ transform: 'translateY(-50%)' }}
          >
            {(isWarning || isCritical) && (
              <span
                className={`text-[9px] font-mono tracking-wider px-1.5 py-[1px] rounded-t backdrop-blur-sm ${
                  isCritical
                    ? 'bg-[#ff476c]/85 text-white shadow-[0_0_10px_rgba(255,71,108,0.6)]'
                    : 'bg-[#d9941e]/85 text-[#fffaf0]'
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
          const coordKey = `${row},${col}`;
          const cell = board[row][col];
          const isActive = activeCells.has(coordKey);
          const isGhost = ghostCells.has(coordKey) && !cell && !isActive;
          const isTarget = targetCells.has(coordKey);
          const isClearing = clearing?.includes(row) ?? false;
          const isJustLocked = !isActive && Boolean(cell) && Boolean(lockFlash?.cells.has(coordKey));
          const clearingClass = isClearing
            ? isGoldenClear
              ? ' tetris-clearing tetris-clearing-golden'
              : ' tetris-clearing'
            : '';
          const lockClass = isJustLocked ? ' tetris-lock-flash' : '';

          let cellClass = 'orbit-well-slot';
          let tileStyle: CSSProperties | undefined;

          if (cell === 'G') {
            cellClass = 'tetris-resin-cell tetris-garbage-cell';
            tileStyle = resinBlockStyle('G', { energy });
          } else if (cell || isActive) {
            const type = (cell || active?.type) as TetrominoType;
            cellClass = isActive
              ? 'tetris-resin-cell tetris-active-cell'
              : 'tetris-resin-cell';
            tileStyle = resinBlockStyle(type, { active: isActive, energy });
          } else if (isGhost && active) {
            cellClass = isTarget
              ? 'tetris-ghost-cell rounded-[4px] border-[1.5px] border-[#d89eff] bg-[#a855f7]/35'
              : 'tetris-ghost-cell rounded-[4px] border-[1.5px]';
            tileStyle = isTarget ? undefined : ghostBlockStyle(active.type);
          } else if (isTarget) {
            cellClass =
              'rounded-[4px] border border-dashed border-[#d89eff]/85 bg-[#a855f7]/22 shadow-[inset_0_0_8px_rgba(192,132,252,0.35)]';
          }

          return (
            <div
              key={`${row}-${col}`}
              className={`aspect-square rounded-[3px] ${cellClass}${clearingClass}${lockClass}`}
              style={tileStyle}
            />
          );
        })}
      </div>
    </div>
  );
}
