import type { CSSProperties, ReactElement, Ref } from 'react';
import type { Board, Cell } from '../utils/reversiLogic';
import { SIZE } from '../utils/reversiLogic';
import {
  getCellRiskType,
  toAlgebraic,
  type CascadeStep,
  type DangerZoneType,
  type StabilityAnalysis,
} from '../utils/tactics';

export type { CascadeStep };

export interface BoardGridProps {
  board: Board;
  legalSet: Set<string>;
  lastMove: [number, number] | null;
  hintCell: [number, number] | null;
  cursorCell: [number, number] | null;
  refutationCell?: [number, number] | null;
  flipCells: Set<string>;
  cascadeMap?: Map<string, CascadeStep>;
  previewFlips?: Set<string>;
  teachCells?: Set<string>;
  showLegalHints: boolean;
  humanCanClick: boolean;
  phasePlaying: boolean;
  tacticalVision: boolean;
  flipsMap?: Map<string, number>;
  goldenFortressCorners?: Set<string>;
  recentCornerLocked?: string | null;
  stabilityAnalysis?: StabilityAnalysis;
  onCellClick: (r: number, c: number) => void;
  onCellHover?: (r: number | null, c: number | null) => void;
  /** Outer board shell — used for shake / particle anchors. */
  shellRef?: Ref<HTMLDivElement>;
}

const COL_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const ROW_LABELS = ['1', '2', '3', '4', '5', '6', '7', '8'];

/** Canonical tournament calibration intersections bordering B2/C3, F2/G3, B6/C7, F6/G7. */
const CALIBRATION_DOTS: ReadonlyArray<{ left: string; top: string }> = [
  { left: '25%', top: '25%' },
  { left: '75%', top: '25%' },
  { left: '25%', top: '75%' },
  { left: '75%', top: '75%' },
];

export function BoardGrid({
  board,
  legalSet,
  lastMove,
  hintCell,
  cursorCell,
  refutationCell,
  flipCells,
  cascadeMap,
  previewFlips = new Set(),
  teachCells,
  showLegalHints,
  humanCanClick,
  phasePlaying,
  tacticalVision,
  flipsMap,
  goldenFortressCorners,
  recentCornerLocked,
  stabilityAnalysis,
  onCellClick,
  onCellHover,
  shellRef,
}: BoardGridProps): ReactElement {
  return (
    <div
      ref={shellRef}
      data-reversi-board
      className="rv-walnut-frame rv-walnut-frame--board rv-board-size relative inline-block p-2.5 sm:p-4 rounded-[20px] box-border aspect-square shrink-0 select-none"
    >
      <div className="flex flex-col w-full h-full">
        {/* Top brushed-brass coordinate row (A-H) */}
        <div className="grid grid-cols-8 px-4 sm:px-6 pb-1 sm:pb-1.5 text-center rv-mono text-[10px] sm:text-xs font-medium rv-brass-coord">
          {COL_LABELS.map((col) => (
            <span key={col}>{col}</span>
          ))}
        </div>

        {/* Middle row: Left coords, Inlaid 8x8 Baize Field, Right coords */}
        <div className="flex-1 flex items-stretch min-h-0">
          {/* Left brushed-brass coordinate column (1-8) */}
          <div className="flex flex-col justify-around w-4 sm:w-6 pr-1 text-center rv-mono text-[10px] sm:text-xs font-medium rv-brass-coord">
            {ROW_LABELS.map((row) => (
              <span key={row} className="h-full flex items-center justify-center">
                {row}
              </span>
            ))}
          </div>

          {/* Inlaid Forest Baize 8x8 Playing Field */}
          <div className="rv-felt-surface relative flex-1 rounded-md overflow-hidden">
            {/* Classic 4 tournament calibration dots */}
            {CALIBRATION_DOTS.map((dot) => (
              <span
                key={`${dot.left}-${dot.top}`}
                className="rv-calibration-dot"
                style={{ left: dot.left, top: dot.top }}
                aria-hidden="true"
              />
            ))}

            {/* 8x8 Recessed Grid */}
            <div
              className="grid w-full h-full"
              style={{
                gridTemplateColumns: `repeat(${SIZE}, minmax(0, 1fr))`,
                gridTemplateRows: `repeat(${SIZE}, minmax(0, 1fr))`,
              }}
            >
              {Array.from({ length: SIZE * SIZE }, (_, i) => {
                const r = Math.floor(i / SIZE);
                const c = i % SIZE;
                const cell: Cell = board[r][c];
                const key = `${r},${c}`;
                const isLegal = legalSet.has(key);
                const isLastMove = lastMove !== null && lastMove[0] === r && lastMove[1] === c;
                const isHint = hintCell !== null && hintCell[0] === r && hintCell[1] === c;
                const isCursor = cursorCell !== null && cursorCell[0] === r && cursorCell[1] === c;
                const isTeach = Boolean(tacticalVision && teachCells?.has(key));
                const isFlipping = flipCells.has(key);
                const isPreviewFlip = previewFlips.has(key);
                const cascadeStep = cascadeMap?.get(key);

                const isCorner = (r === 0 || r === 7) && (c === 0 || c === 7);
                const isCornerLocked =
                  isCorner && (cell !== null || (goldenFortressCorners?.has(key) ?? false));
                const isRecentBeam = recentCornerLocked === key;
                const isRefutation = Boolean(
                  refutationCell && refutationCell[0] === r && refutationCell[1] === c,
                );

                const isStable = stabilityAnalysis?.stableSet.has(key) ?? false;
                const isFrontier = stabilityAnalysis?.frontierSet.has(key) ?? false;
                const isInterior = stabilityAnalysis?.interiorSet.has(key) ?? false;

                const flipCount = flipsMap?.get(key);
                const riskType: DangerZoneType = tacticalVision
                  ? getCellRiskType(board, r, c)
                  : 'safe';

                const isClickableLegal = showLegalHints && isLegal && !cell;

                return (
                  <button
                    key={key}
                    type="button"
                    data-reversi-cell={`${r},${c}`}
                    onClick={() => onCellClick(r, c)}
                    onMouseEnter={() => onCellHover?.(r, c)}
                    onMouseLeave={() => onCellHover?.(null, null)}
                    disabled={!phasePlaying || !humanCanClick || (humanCanClick && !isLegal)}
                    className={`
                      rv-felt-cell w-full h-full flex items-center justify-center touch-manipulation
                      relative transition-colors duration-150 select-none overflow-hidden
                      ${cell ? 'cursor-default' : ''}
                      ${isClickableLegal ? 'rv-felt-cell-legal cursor-pointer' : ''}
                      ${!phasePlaying ? 'cursor-default' : ''}
                      ${isRefutation ? 'bg-rose-900/55 ring-2 ring-rose-400 ring-inset z-30' : ''}
                      ${isLastMove && !isRefutation ? 'bg-[#d5b27a]/12' : ''}
                      ${isHint ? 'bg-[#e6c68a]/18' : ''}
                      ${isTeach && !isHint ? 'bg-amber-400/12' : ''}
                      ${isCursor ? 'ring-2 ring-[#e5c488]/90 ring-inset z-10' : ''}
                      ${isFlipping ? 'cell-cascade-ripple' : ''}
                    `}
                    style={{
                      animationDelay: cascadeStep ? `${cascadeStep.delayMs}ms` : undefined,
                    }}
                    aria-label={
                      cell
                        ? `第 ${r + 1} 列 ${c + 1} 欄 ${cell === 'black' ? '黑' : '白'}`
                        : isHint
                          ? `提示：第 ${r + 1} 列 ${c + 1} 欄`
                          : isLegal
                            ? `可下於第 ${r + 1} 列 ${c + 1} 欄`
                            : `空格第 ${r + 1} 列 ${c + 1} 欄`
                    }
                    title={`${toAlgebraic(r, c)}${cell ? (cell === 'black' ? ' 黑子' : ' 白子') : isLegal && flipCount ? ` (+${flipCount})` : ''}`}
                  >
                    {/* Subtle brass gleam on newly claimed corner */}
                    {isRecentBeam && (
                      <div className="golden-pillar absolute inset-0 z-30 pointer-events-none" />
                    )}

                    {/* Subtle wooden impact wave for newly placed disc */}
                    {cell && isLastMove && (
                      <span className="drop-ring absolute inset-1.5 z-20 pointer-events-none" />
                    )}

                    {/* Sculptural 3D Dual-Sided Stone */}
                    {cell && (
                      <div className="w-full h-full flex items-center justify-center piece-3d-scene pointer-events-none">
                        <div
                          className={`piece-disc-3d flex items-center justify-center ${
                            isLastMove ? 'piece-drop' : ''
                          } ${isFlipping ? 'piece-domino-flip' : ''} ${
                            isPreviewFlip
                              ? 'ring-2 ring-[#e5c68c]/90 shadow-[0_0_12px_rgba(229,198,140,0.45)]'
                              : ''
                          }`}
                          key={cell}
                          style={{
                            animationDelay: cascadeStep ? `${cascadeStep.delayMs}ms` : undefined,
                            '--flip-axis': `${-(cascadeStep?.dr ?? 0)}, ${cascadeStep?.dc ?? 1}, 0`,
                          } as CSSProperties}
                        >
                          {/* Front Face (Current disc color) */}
                          <div
                            className={`piece-face piece-face-front ${
                              cell === 'black' ? 'disc-black' : 'disc-white'
                            }`}
                          >
                            {/* Quiet last-move inlaid center pip */}
                            {isLastMove && !tacticalVision && (
                              <span
                                className={`w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full pointer-events-none ${
                                  cell === 'black'
                                    ? 'bg-[#d9b474] shadow-[0_0_6px_rgba(217,180,116,0.75)]'
                                    : 'bg-[#9c422a] shadow-[0_0_4px_rgba(156,66,42,0.5)]'
                                }`}
                                aria-hidden="true"
                              />
                            )}

                            {/* Optional Analysis Overlay: Stable Disc brass emblem */}
                            {tacticalVision && isStable && (
                              <span
                                className={`w-2 h-2 rounded-full border ${
                                  cell === 'black'
                                    ? 'bg-[#d5b27a]/90 border-[#fff3d6]/60'
                                    : 'bg-[#8c6434]/90 border-[#f4ead8]/70'
                                }`}
                                title="永久安定子"
                              />
                            )}
                          </div>

                          {/* Back Face (Opposing color shown during flip) */}
                          <div
                            className={`piece-face piece-face-back ${
                              cell === 'black' ? 'disc-white' : 'disc-black'
                            }`}
                          />
                        </div>
                      </div>
                    )}

                    {/* Subtle inlaid brass corner indicator when locked & tactical vision is active */}
                    {tacticalVision && isCornerLocked && (
                      <span
                        className="absolute top-0.5 right-0.5 text-[8px] sm:text-[9px] font-bold text-[#f3dfb8] bg-[#3a2414]/90 px-1 rounded border border-[#d5b27a]/65 z-20 pointer-events-none"
                        title="角地安定位"
                      >
                        ★角
                      </span>
                    )}

                    {/* Opponent Refutation Move Badge in Puzzle Mode */}
                    {isRefutation && (
                      <span
                        className="absolute top-0.5 right-0.5 text-[8px] sm:text-[9px] font-bold text-rose-100 bg-rose-900/95 px-1 py-0.5 rounded border border-rose-400/80 z-40 pointer-events-none"
                        title="對手破著反擊"
                      >
                        反擊
                      </span>
                    )}

                    {/* Quiet Legal Move Ring */}
                    {!cell && showLegalHints && isLegal && !isHint && !tacticalVision && (
                      <span className="rv-legal-ring" aria-hidden="true" />
                    )}

                    {/* Warm Brass Hint Marker */}
                    {!cell && isHint && (
                      <span
                        className="rv-hint-ring w-[46%] h-[46%] rounded-full border-2 border-[#f2d399] bg-[#e5bc74]/25 shadow-[0_0_12px_rgba(232,192,118,0.55)] flex items-center justify-center"
                        aria-hidden="true"
                      >
                        <span className="w-2 h-2 rounded-full bg-[#fff2d2]" />
                      </span>
                    )}

                    {/* Optional Analysis Vision Overlay (toggled in Analysis Drawer or hotkey T) */}
                    {tacticalVision && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none z-10">
                        {!cell && (
                          <>
                            {riskType === 'corner' && (
                              <span className="absolute top-0.5 right-0.5 text-[8px] sm:text-[9px] font-bold text-[#f4d89e] bg-[#3a2513]/90 px-1 rounded border border-[#d5b27a]/60">
                                ★角
                              </span>
                            )}
                            {riskType === 'x-square' && (
                              <span className="absolute top-0.5 right-0.5 text-[8px] sm:text-[9px] font-bold text-rose-200 bg-rose-950/90 px-1 rounded border border-rose-500/60">
                                危X
                              </span>
                            )}
                            {riskType === 'c-square' && (
                              <span className="absolute top-0.5 right-0.5 text-[8px] sm:text-[9px] font-bold text-amber-200 bg-amber-950/90 px-1 rounded border border-amber-500/60">
                                慎C
                              </span>
                            )}

                            {isLegal && flipCount !== undefined && (
                              <span className="px-1.5 py-0.5 rounded-full bg-[#1e140d]/90 border border-[#d5b27a]/70 text-[#f5e5c8] rv-mono text-[9px] sm:text-[10px] font-semibold shadow-sm">
                                +{flipCount}
                              </span>
                            )}
                          </>
                        )}

                        {cell && !isCorner && (
                          <>
                            {isFrontier && (
                              <span
                                className="absolute bottom-1 right-1 w-1.5 h-1.5 rounded-full bg-amber-300/85"
                                title="前線暴露子"
                              />
                            )}
                            {isInterior && (
                              <span
                                className="absolute bottom-1 right-1 w-1.5 h-1.5 rounded-full bg-emerald-300/80"
                                title="內部核心子"
                              />
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right brushed-brass coordinate column (1-8) */}
          <div className="flex flex-col justify-around w-4 sm:w-6 pl-1 text-center rv-mono text-[10px] sm:text-xs font-medium rv-brass-coord">
            {ROW_LABELS.map((row) => (
              <span key={row} className="h-full flex items-center justify-center">
                {row}
              </span>
            ))}
          </div>
        </div>

        {/* Bottom brushed-brass coordinate row (A-H) */}
        <div className="grid grid-cols-8 px-4 sm:px-6 pt-1 sm:pt-1.5 text-center rv-mono text-[10px] sm:text-xs font-medium rv-brass-coord">
          {COL_LABELS.map((col) => (
            <span key={col}>{col}</span>
          ))}
        </div>
      </div>
    </div>
  );
}
