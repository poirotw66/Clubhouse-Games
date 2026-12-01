import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, BookOpen, Check, RotateCcw, Undo2 } from 'lucide-react';
import { slideByDirection, type Board, type SlideDir, type ThemeId } from './fifteenLogic.ts';
import { playMechanicalSlide } from './mechanicalAudio.ts';
import { PuzzleBoard, type SlotAnnotation } from './PuzzleBoard.tsx';
import { completesRowLesson, keepsFirstRow, ROW_LESSON_SIZE, ROW_LESSON_STAGES } from './rowLesson.ts';
import './rowLesson.css';

const targets = [6, 7].map((slot): SlotAnnotation => ({ slot, kind: 'goal' }));
const protectedSlots = [0, 1, 2, 3];
const guidedMarks: SlotAnnotation[] = [
  ...targets,
  ...protectedSlots.map((slot): SlotAnnotation => ({ slot, kind: 'preserve' })),
  ...[10, 11, 14, 15].map((slot): SlotAnnotation => ({ slot, kind: 'maneuver' })),
];

const slideKeys = new Map<string, SlideDir>([
  ['ArrowUp', 'up'], ['KeyW', 'up'], ['ArrowDown', 'down'], ['KeyS', 'down'],
  ['ArrowLeft', 'left'], ['KeyA', 'left'], ['ArrowRight', 'right'], ['KeyD', 'right'],
]);

export function FifteenLesson({ theme, onExit }: { theme: ThemeId; onExit: () => void }) {
  const [stageIndex, setStageIndex] = useState(0);
  const [history, setHistory] = useState<{ board: Board; steps: number }[]>([]);
  const [blocked, setBlocked] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const stage = ROW_LESSON_STAGES[stageIndex];
  const lastMove = history.at(-1);
  const board = lastMove?.board ?? stage.board;
  const steps = lastMove?.steps ?? 0;
  const complete = completesRowLesson(board);
  const finalStage = stageIndex === ROW_LESSON_STAGES.length - 1;
  const annotations = stage.guide === 'areas' ? guidedMarks : stage.guide === 'targets' ? targets : undefined;

  useEffect(() => {
    headingRef.current?.focus();
  }, [stageIndex]);

  const move = useCallback((next: Board, _tileIndex: number, count = 1) => {
    if (complete) return;
    if (!keepsFirstRow(next)) {
      setBlocked(true);
      return;
    }
    setBlocked(false);
    setHistory((previous) => [...previous, { board: next, steps: (previous.at(-1)?.steps ?? 0) + count }]);
    playMechanicalSlide(count);
  }, [complete]);

  const undo = useCallback(() => {
    setHistory((previous) => previous.slice(0, -1));
    setBlocked(false);
  }, []);

  const restart = useCallback(() => {
    setHistory([]);
    setBlocked(false);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.defaultPrevented) return;
      const direction = slideKeys.get(event.key) ?? slideKeys.get(event.code);
      if (direction && !complete) {
        event.preventDefault();
        const next = slideByDirection(board, ROW_LESSON_SIZE, direction);
        if (next) move(next, -1);
      } else if (!complete && (event.code === 'KeyZ' || event.key === 'Backspace')) {
        event.preventDefault();
        undo();
      } else if (event.code === 'KeyR') {
        event.preventDefault();
        restart();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [board, complete, move, restart, undo]);

  return (
    <main className="fp-lesson" aria-labelledby="fp-lesson-title">
      <div className="fp-lesson-heading">
        <h1 id="fp-lesson-title"><BookOpen size={20} aria-hidden="true" /> 一列最後兩塊</h1>
        <ol className="fp-lesson-progress" aria-label="練習進度">
          {ROW_LESSON_STAGES.map((entry, index) => (
            <li key={entry.guide} aria-current={stageIndex === index ? 'step' : undefined}>
              {index < stageIndex || (index === stageIndex && complete) ? <Check size={14} aria-hidden="true" /> : <span aria-hidden="true">{index + 1}</span>}
              <span className="sr-only">第 {index + 1} 關{index < stageIndex || (index === stageIndex && complete) ? '已完成' : ''}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="fp-lesson-card">
        <div className="fp-lesson-copy">
          <h2 ref={headingRef} tabIndex={-1}>{stage.title}</h2>
          <p>{stage.instruction}</p>
          {stage.guide === 'areas' && (
            <ul className="fp-lesson-legend" aria-label="盤面標記">
              <li className="fp-lesson-legend--preserve">保留區</li>
              <li className="fp-lesson-legend--maneuver">空格操作區</li>
              <li className="fp-lesson-legend--goal">目標格</li>
            </ul>
          )}
          <div className="fp-lesson-warning" role="status">
            {blocked && '第一列已排好，請在下方移動空格。'}
          </div>
        </div>

        <div className="fp-lesson-board">
          <PuzzleBoard
            key={stageIndex}
            board={board}
            size={ROW_LESSON_SIZE}
            style="number"
            theme={theme}
            showInPlace={false}
            describePositions
            annotations={annotations}
            protectedSlots={protectedSlots}
            hintIndex={null}
            disabled={complete}
            onSlide={move}
            pictureUrl=""
          />
        </div>

        <div className="fp-lesson-actions">
          <div className="fp-lesson-feedback" role="status">
            {complete ? (
              <p className="fp-lesson-success"><Check size={19} aria-hidden="true" /> {finalStage ? '三關完成！' : '第二列已排好！'}</p>
            ) : null}
          </div>
          {complete ? (
            <button
              type="button"
              className="fp-lesson-primary"
              onClick={() => {
                if (finalStage) onExit();
                else {
                  restart();
                  setStageIndex(stageIndex + 1);
                }
              }}
            >
              {finalStage ? '返回遊戲選單' : '下一關'} <ArrowRight size={17} aria-hidden="true" />
            </button>
          ) : (
            <div className="fp-lesson-tools">
              <button type="button" onClick={undo} disabled={!lastMove}><Undo2 size={17} aria-hidden="true" /> 復原</button>
              <button type="button" onClick={restart}><RotateCcw size={16} aria-hidden="true" /> 重來</button>
              <span className="fp-lesson-steps">{steps} 步</span>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
