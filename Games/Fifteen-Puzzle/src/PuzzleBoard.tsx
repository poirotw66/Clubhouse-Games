import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
} from 'react';
import {
  canMultiSlide,
  emptyIndex,
  goalIndex,
  solvedBoard,
  multiSlide,
  OBSTACLE_TILE,
  slideByDirection,
  tileManhattan,
  type Board,
  type BoardSize,
  type SlideDir,
  type ThemeId,
  type VisualStyle,
} from './fifteenLogic.ts';

const SLIDE_MS = 170;
const SWIPE_PX = 24;

type SparkParticle = {
  id: string;
  xPct: number;
  yPct: number;
  dx: number;
  dy: number;
  color: string;
};

export type SlotAnnotation = { slot: number; kind: 'preserve' | 'maneuver' | 'goal' };

type Props = {
  board: Board;
  size: BoardSize;
  style: VisualStyle;
  theme?: ThemeId;
  showHeatmap?: boolean;
  highlightedTile?: number | null;
  hintIndex: number | null;
  disabled: boolean;
  onSlide: (next: Board, tileIndex: number, movedCount?: number) => void;
  pictureUrl: string;
  showGhost?: boolean;
  onTileHover?: (tile: number | null) => void;
  obstacleIndex?: number | null;
  annotations?: readonly SlotAnnotation[];
  protectedSlots?: readonly number[];
  showInPlace?: boolean;
  describePositions?: boolean;
};

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function PuzzleBoard({
  board,
  size,
  style,
  theme = 'walnut',
  showHeatmap = false,
  highlightedTile = null,
  hintIndex,
  disabled,
  onSlide,
  pictureUrl,
  showGhost = false,
  onTileHover,
  obstacleIndex = null,
  annotations,
  protectedSlots,
  showInPlace = true,
  describePositions = false,
}: Props): ReactElement {
  const boardRef = useRef<HTMLDivElement>(null);
  const pointerStart = useRef<{ x: number; y: number; index: number | null } | null>(null);
  const [reduced, setReduced] = useState(prefersReducedMotion);

  // Spark burst particles for tile lock
  const [particles, setParticles] = useState<SparkParticle[]>([]);
  const prevBoardRef = useRef<Board>(board);
  const [snappedTiles, setSnappedTiles] = useState<Set<number>>(new Set());

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(motion.matches);
    motion.addEventListener('change', update);
    return () => motion.removeEventListener('change', update);
  }, []);

  // Detect newly in-place tiles to trigger lock particle burst & gear snap animation
  useEffect(() => {
    const prev = prevBoardRef.current;
    prevBoardRef.current = board;
    if (reduced || !showInPlace || prev.length !== board.length) {
      setSnappedTiles(new Set());
      setParticles([]);
      return;
    }

    const newlyLocked: { tile: number; index: number }[] = [];
    for (let i = 0; i < board.length; i++) {
      const tile = board[i];
      if (tile !== null && tile !== OBSTACLE_TILE && goalIndex(tile, obstacleIndex) === i) {
        const prevTileAtSlot = prev[i];
        if (prevTileAtSlot !== tile) {
          newlyLocked.push({ tile, index: i });
        }
      }
    }

    if (newlyLocked.length > 0) {
      const newSnapped = new Set<number>();
      const newParticles: SparkParticle[] = [];

      for (const item of newlyLocked) {
        newSnapped.add(item.tile);
        const row = Math.floor(item.index / size);
        const col = item.index % size;
        const xPct = ((col + 0.5) / size) * 100;
        const yPct = ((row + 0.5) / size) * 100;

        // 8 radiating micro spark particles
        for (let p = 0; p < 8; p++) {
          const angle = (p * 45 * Math.PI) / 180;
          const dist = 22 + (p % 2) * 10;
          newParticles.push({
            id: `spark-${item.tile}-${p}-${Date.now()}`,
            xPct,
            yPct,
            dx: Math.round(Math.cos(angle) * dist),
            dy: Math.round(Math.sin(angle) * dist),
            color: theme === 'cyber' ? '#38bdf8' : '#34d399',
          });
        }
      }

      setSnappedTiles(newSnapped);
      setParticles(newParticles);

      const clearTimer = window.setTimeout(() => {
        setSnappedTiles(new Set());
        setParticles([]);
      }, 500);

      return () => window.clearTimeout(clearTimer);
    }
    setSnappedTiles(new Set());
    setParticles([]);
  }, [board, showInPlace, size, theme, reduced, obstacleIndex]);

  const trySlideTile = useCallback(
    (tileIndex: number) => {
      if (disabled) return;
      const res = multiSlide(board, tileIndex, size);
      if (!res) return;
      onSlide(res.nextBoard, tileIndex, res.movedCount);
    },
    [board, disabled, onSlide, size],
  );

  const trySlideDir = useCallback(
    (dir: SlideDir) => {
      if (disabled) return;
      const next = slideByDirection(board, size, dir);
      if (!next) return;
      const e = emptyIndex(board);
      let tileIndex = -1;
      if (dir === 'up') tileIndex = e + size;
      else if (dir === 'down') tileIndex = e - size;
      else if (dir === 'left') tileIndex = e + 1;
      else tileIndex = e - 1;
      onSlide(next, tileIndex, 1);
    },
    [board, disabled, onSlide, size],
  );

  const onPointerDown = (index: number, e: ReactPointerEvent) => {
    if (!e.isPrimary || e.button !== 0 || disabled || board[index] === OBSTACLE_TILE) return;
    pointerStart.current = { x: e.clientX, y: e.clientY, index };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  const onPointerUp = (e: ReactPointerEvent) => {
    if (!e.isPrimary) return;
    const start = pointerStart.current;
    pointerStart.current = null;
    if (!start || disabled) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (absX < SWIPE_PX && absY < SWIPE_PX) {
      if (start.index != null) trySlideTile(start.index);
      return;
    }

    if (absX > absY) trySlideDir(dx > 0 ? 'right' : 'left');
    else trySlideDir(dy > 0 ? 'down' : 'up');
  };

  const gap = size >= 5 ? 4 : 7;
  const duration = reduced ? '0ms' : `${SLIDE_MS}ms`;
  const cell = `calc((100% - ${(size - 1) * gap}px) / ${size})`;
  const eIdx = emptyIndex(board);
  const eRow = Math.floor(eIdx / size);
  const eCol = eIdx % size;

  const themeClass =
    theme === 'obsidian'
      ? 'fp-theme-obsidian'
      : theme === 'cyber'
        ? 'fp-theme-cyber'
        : 'fp-theme-walnut';

  const rivetColor =
    theme === 'obsidian'
      ? 'bg-amber-500/40 border-amber-400/50'
      : theme === 'cyber'
        ? 'bg-sky-400/40 border-sky-300/50'
        : 'bg-amber-600/50 border-amber-300/60';

  return (
    <div
      ref={boardRef}
      className={`relative w-[min(92vw,440px)] aspect-square rounded-2xl p-2.5 touch-none select-none transition-all ${themeClass}`}
      onPointerDown={(ev) => {
        if (disabled || !ev.isPrimary || ev.button !== 0) return;
        if (pointerStart.current == null) {
          pointerStart.current = { x: ev.clientX, y: ev.clientY, index: null };
        }
      }}
      onPointerUp={onPointerUp}
      onPointerCancel={(ev) => {
        if (ev.isPrimary) pointerStart.current = null;
      }}
      role="grid"
      aria-label={`${size} 乘 ${size} 推盤`}
    >
      {/* Decorative Corner Rivets */}
      <span
        aria-hidden="true"
        className={`absolute top-1.5 left-1.5 w-2 h-2 rounded-full border shadow-sm ${rivetColor}`}
      />
      <span
        aria-hidden="true"
        className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full border shadow-sm ${rivetColor}`}
      />
      <span
        aria-hidden="true"
        className={`absolute bottom-1.5 left-1.5 w-2 h-2 rounded-full border shadow-sm ${rivetColor}`}
      />
      <span
        aria-hidden="true"
        className={`absolute bottom-1.5 right-1.5 w-2 h-2 rounded-full border shadow-sm ${rivetColor}`}
      />

      {/* Recessed Slots & Blueprint Ghost Coordinates */}
      {solvedBoard(size, obstacleIndex).map((targetNum, slotIdx) => {
        const sRow = Math.floor(slotIdx / size);
        const sCol = slotIdx % size;
        const sLeft = `calc(${sCol} * (${cell} + ${gap}px))`;
        const sTop = `calc(${sRow} * (${cell} + ${gap}px))`;
        const isGoalLast = slotIdx === size * size - 1;
        const describeEmpty = describePositions && slotIdx === eIdx;

        return (
          <div
            key={`slot-${slotIdx}`}
            className="fp-slot absolute rounded-xl flex items-center justify-center pointer-events-none select-none transition-all"
            role={describeEmpty ? 'gridcell' : undefined}
            aria-label={describeEmpty ? `空格，第 ${sRow + 1} 列、第 ${sCol + 1} 欄` : undefined}
            style={{
              width: cell,
              height: cell,
              left: sLeft,
              top: sTop,
            }}
          >
            {showGhost && !isGoalLast && targetNum !== OBSTACLE_TILE && (
              <span className="text-emerald-400/35 font-bold font-mono text-xs sm:text-sm tracking-wider">
                #{targetNum}
              </span>
            )}
            {showGhost && isGoalLast && (
              <span className="text-amber-400/40 font-semibold font-mono text-[10px] tracking-widest">
                TARGET
              </span>
            )}
          </div>
        );
      })}

      {annotations?.map(({ slot, kind }) => (
        <div
          key={slot}
          className={`fp-lesson-mark fp-lesson-mark--${kind}`}
          style={{
            width: cell,
            height: cell,
            left: `calc(${slot % size} * (${cell} + ${gap}px))`,
            top: `calc(${Math.floor(slot / size)} * (${cell} + ${gap}px))`,
          }}
          aria-hidden="true"
        >
          {kind === 'goal' && <span>目標 {slot + 1}</span>}
        </div>
      ))}

      {/* Tiles: direct neighbors first for accessible navigation */}
      {Array.from({ length: board.length }, (_, i) => i)
        .sort((a, b) => {
          const tileA = board[a];
          const tileB = board[b];
          if (tileA === null) return 1;
          if (tileB === null) return -1;
          const rA = Math.floor(a / size);
          const cA = a % size;
          const rB = Math.floor(b / size);
          const cB = b % size;
          const distA = Math.abs(rA - eRow) + Math.abs(cA - eCol);
          const distB = Math.abs(rB - eRow) + Math.abs(cB - eCol);
          const moveA = canMultiSlide(board, a, size);
          const moveB = canMultiSlide(board, b, size);
          if (moveA && distA === 1 && (!moveB || distB !== 1)) return -1;
          if (moveB && distB === 1 && (!moveA || distA !== 1)) return 1;
          if (moveA && !moveB) return -1;
          if (!moveA && moveB) return 1;
          return a - b;
        })
        .map((i) => {
          const tile = board[i];
          if (tile === null) return null;
        const row = Math.floor(i / size);
        const col = i % size;
        const left = `calc(${col} * (${cell} + ${gap}px))`;
        const top = `calc(${row} * (${cell} + ${gap}px))`;

        if (tile === OBSTACLE_TILE) {
          return (
            <div
              key="bolted-obstacle"
              role="gridcell"
              className="absolute rounded-xl font-bold border-2 border-stone-600/90 overflow-hidden bg-gradient-to-br from-stone-800 via-stone-900 to-stone-950 text-stone-200 select-none shadow-inner flex flex-col items-center justify-center pointer-events-auto cursor-not-allowed z-10"
              style={{
                width: cell,
                height: cell,
                left,
                top,
              }}
              aria-label="釘死石柱（固定障礙）"
            >
              <span className="absolute top-1.5 left-1.5 w-2 h-2 rounded-full bg-stone-400 border border-stone-200 shadow" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-stone-400 border border-stone-200 shadow" />
              <span className="absolute bottom-1.5 left-1.5 w-2 h-2 rounded-full bg-stone-400 border border-stone-200 shadow" />
              <span className="absolute bottom-1.5 right-1.5 w-2 h-2 rounded-full bg-stone-400 border border-stone-200 shadow" />
              <div className="flex flex-col items-center justify-center pointer-events-none">
                <span className="text-xl sm:text-2xl drop-shadow">🔩</span>
                <span className="text-[10px] sm:text-xs font-mono font-bold tracking-widest text-stone-300 uppercase mt-0.5 drop-shadow">
                  釘死石柱
                </span>
              </div>
            </div>
          );
        }

        const goal = goalIndex(tile, obstacleIndex);
        const gRow = Math.floor(goal / size);
        const gCol = goal % size;
        const isHint = hintIndex === i;
        const canMove = !disabled && canMultiSlide(board, i, size);
        const hasSlideAffordance = canMove && !protectedSlots?.includes(i);
        const isInPlace = showInPlace && goal === i;
        const isMultiPush = hasSlideAffordance && (Math.abs(row - eRow) > 1 || Math.abs(col - eCol) > 1);
        const isSpotlight = highlightedTile === tile;
        const dist = tileManhattan(tile, i, size, obstacleIndex);
        const isSnapped = snappedTiles.has(tile);

        // Heatmap class
        const heatClass = showHeatmap
          ? dist === 0
            ? 'fp-heat-0'
            : dist === 1
              ? 'fp-heat-1'
              : dist === 2
                ? 'fp-heat-2'
                : ''
          : isInPlace
            ? 'fp-heat-0'
            : '';

        const pictureStyle: CSSProperties =
          style === 'picture'
            ? {
                backgroundImage: `url(${pictureUrl})`,
                backgroundSize: `${size * 100}% ${size * 100}%`,
                backgroundPosition: `${(gCol / Math.max(1, size - 1)) * 100}% ${(gRow / Math.max(1, size - 1)) * 100}%`,
                backgroundRepeat: 'no-repeat',
              }
            : {};

        return (
          <button
            key={tile}
            type="button"
            role="gridcell"
            disabled={!canMove}
            onPointerDown={(ev) => onPointerDown(i, ev)}
            onClick={(ev) => {
              // Pointer taps are handled on release; keyboard/assistive clicks have no pointer.
              if (ev.detail === 0) trySlideTile(i);
            }}
            onPointerEnter={() => onTileHover?.(tile)}
            onPointerLeave={() => onTileHover?.(null)}
            className={`absolute rounded-xl font-bold touch-manipulation border overflow-hidden transition-all ${
              style === 'picture' ? 'fp-tile-picture text-white' : 'fp-tile-num'
            } ${
              size <= 3 ? 'text-2xl sm:text-3xl' : size === 4 ? 'text-xl sm:text-2xl' : 'text-sm sm:text-base'
            } ${
              isSpotlight
                ? 'fp-spotlight-active'
                : isHint
                  ? 'border-amber-300 ring-4 ring-amber-400/90 z-20 animate-pulse'
                  : heatClass
            } ${isSnapped ? 'fp-gear-snapped z-20' : ''} ${
              hasSlideAffordance ? 'hover:brightness-110 cursor-pointer active:scale-95' : 'opacity-95'
            }`}
            style={{
              width: cell,
              height: cell,
              left,
              top,
              transitionProperty: 'left, top, transform, box-shadow, filter',
              transitionDuration: duration,
              transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
              textShadow:
                style === 'picture'
                  ? '0 1px 3px rgba(0,0,0,0.95), 0 0 4px rgba(0,0,0,0.8)'
                  : undefined,
              ...pictureStyle,
            }}
            aria-label={`第 ${tile} 格${isInPlace ? '（已歸位）' : ''}${isHint ? '（建議）' : ''}${describePositions ? `，第 ${row + 1} 列、第 ${col + 1} 欄` : ''}`}
          >
            {/* Solved Latch Lock / In-Place Indicator */}
            {isInPlace && (
              <span
                className="absolute top-1 right-1.5 flex h-2.5 w-2.5"
                title="已歸位鎖定"
              >
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400 border border-emerald-200/60 shadow-sm" />
              </span>
            )}

            {/* Heatmap Distance Badge */}
            {showHeatmap && !isInPlace && (
              <span
                className={`absolute top-1 right-1 px-1 py-0.2 rounded text-[9px] font-mono font-bold leading-none ${
                  dist === 1
                    ? 'bg-amber-500/80 text-black'
                    : dist === 2
                      ? 'bg-orange-500/70 text-white'
                      : 'bg-slate-800/80 text-slate-300'
                }`}
                title={`距目標 ${dist} 步`}
              >
                +{dist}
              </span>
            )}

            {/* Multi-slide train indicator on distant tiles */}
            {isMultiPush && (
              <span className="absolute bottom-1 left-1.5 text-[9px] font-mono text-emerald-950 bg-emerald-300/80 rounded px-1 py-0.2 leading-none font-bold shadow-sm">
                連動
              </span>
            )}

            {/* Tile Number Display */}
            {style === 'number' ? (
              <span className="drop-shadow-sm">{tile}</span>
            ) : (
              <span className="absolute bottom-1 right-1 text-[10px] sm:text-xs font-mono font-bold bg-black/60 px-1 py-0.5 rounded shadow">
                {tile}
              </span>
            )}
          </button>
        );
      })}

      {/* Micro Spark Burst Particles */}
      {particles.map((p) => (
        <span
          key={p.id}
          className="fp-spark-particle absolute pointer-events-none select-none rounded-full w-1.5 h-1.5 shadow"
          style={
            {
              left: `${p.xPct}%`,
              top: `${p.yPct}%`,
              backgroundColor: p.color,
              boxShadow: `0 0 6px ${p.color}`,
              '--dx': `${p.dx}px`,
              '--dy': `${p.dy}px`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
