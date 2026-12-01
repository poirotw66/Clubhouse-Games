import { useEffect, useRef, useState } from 'react';
import { ArrowRight, RotateCcw, Undo2, X } from 'lucide-react';
import { LayoutGroup } from 'motion/react';
import type { Card, GameState, Position } from '../types';
import { SUITS } from '../utils/deck';
import { canMove, executeMove, getMoveCapacity, isValidSequence } from '../utils/gameLogic';
import { isPracticeTransfer, spaceAssessment, spaceLesson } from '../utils/spacePractice';
import type { WorkshopTheme } from '../utils/theme';
import { PlayingCard } from './PlayingCard';

const suitSymbols = ['♠', '♥', '♦', '♣'];

export default function SpacePractice({ theme, onClose }: { theme: WorkshopTheme; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [phase, setPhase] = useState<'lesson' | 'prediction' | 'assessment' | 'passed'>('lesson');
  const exercise = phase === 'lesson' ? spaceLesson : spaceAssessment;
  const [board, setBoard] = useState<GameState>(spaceLesson.state);
  const [selected, setSelected] = useState<Position | null>(null);
  const [observed, setObserved] = useState({ blocked: false, moved: false });
  const [feedback, setFeedback] = useState('');
  const { emptyFreeCells, emptyTableaus, maxCards } = getMoveCapacity(board, exercise.targetColumn);
  const pairSelected = selected !== null && isPracticeTransfer(exercise, board, selected);
  const enabled = phase === 'lesson' || phase === 'assessment';
  const predictionFailed = phase === 'prediction' && Boolean(feedback);
  const stageHeading = useRef<HTMLHeadingElement>(null);
  const sourceCard = selected?.zone === 'freeCell' ? board.freeCells[selected.index]
    : selected?.zone === 'tableau' ? board.tableaus[selected.index][selected.cardIndex ?? -1] : null;

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  useEffect(() => {
    stageHeading.current?.focus();
  }, [phase]);

  function closePractice() {
    dialog.current?.close();
    onClose();
  }

  function selectOrMove(position: Position, isFace: boolean, isDestination: boolean) {
    if (!enabled) return;
    const samePile = selected?.zone === position.zone && selected.index === position.index;
    if (samePile && selected.cardIndex === position.cardIndex) {
      setSelected(null);
      setFeedback('');
      return;
    }

    if (selected && !samePile && isDestination) {
      const allowed = canMove(board, selected, position);
      const testsPair = pairSelected && position.zone === 'tableau' && position.index === exercise.targetColumn;
      if (testsPair && !allowed) {
        const targetColumn = board.tableaus[exercise.targetColumn];
        const exposedKing = targetColumn[targetColumn.length - 1]?.id === exercise.state.tableaus[exercise.targetColumn][0].id;
        if (phase === 'lesson' && exposedKing && emptyFreeCells === 0 && emptyTableaus === 0) {
          setObserved((previous) => ({ ...previous, blocked: true }));
        }
        setFeedback(maxCards === 1
          ? '現在只能搬 1 張，這 2 張留在原列。按「撤銷一步」拿回剛用掉的空間。'
          : '這列的末牌接不上這兩張。');
        return;
      }
      if (allowed) {
        const next = executeMove(board, selected, position);
        setBoard({ ...next, history: [...board.history, board] });
        setSelected(null);
        if (testsPair && emptyFreeCells > 0) {
          if (phase === 'lesson') {
            setObserved((previous) => ({ ...previous, moved: true }));
            setFeedback('兩張一起搬過去了！把 ♥J 接到別列，就能保留空暫存格。');
          } else {
            setPhase('passed');
            setFeedback('你保留了最後一個空暫存格，並把兩張牌一起搬到了第 6 列。');
          }
        } else if (testsPair) {
          setFeedback('兩張牌已搬過去。請再試一次，搬牌時至少留一個空暫存格。');
        } else {
          setFeedback('');
        }
        return;
      }
    }

    if (isFace && position.zone === 'tableau' && !isValidSequence(board.tableaus[position.index].slice(position.cardIndex))) {
      setFeedback('這裡的牌沒有按紅黑交錯、由大到小連成一串。');
      return;
    }
    setSelected(isFace && position.zone !== 'foundation' ? position : null);
    setFeedback(selected && isDestination && !samePile && !isFace ? '這裡放不下選取的牌。' : '');
  }

  function targetAvailable(position: Position) {
    return enabled && selected !== null &&
      (selected.zone !== position.zone || selected.index !== position.index) &&
      canMove(board, selected, position);
  }

  function undo() {
    const previous = board.history[board.history.length - 1];
    if (!previous || !enabled) return;
    setBoard(previous);
    setSelected(null);
    setFeedback('已撤銷一步。');
  }

  function reset() {
    setBoard(exercise.state);
    setSelected(null);
    setFeedback('');
  }

  function startAssessment() {
    setBoard(spaceAssessment.state);
    setSelected(null);
    setPhase('prediction');
    setFeedback('');
  }

  return (
    <dialog
      ref={dialog}
      className="fc-practice-dialog"
      aria-labelledby="fc-practice-title"
      onCancel={(event) => { event.preventDefault(); closePractice(); }}
    >
      <div className="fc-practice-content">
        <header className="flex items-start justify-between gap-3">
          <div>
            <h2 id="fc-practice-title" className="text-xl font-bold text-amber-200">留一格練習</h2>
            <h3 ref={stageHeading} tabIndex={-1} className="mt-0.5 text-sm font-semibold text-emerald-100">
              {phase === 'lesson' ? '比較兩條路線' : phase === 'passed' ? '驗收完成' : '陌生牌局驗收'}
            </h3>
          </div>
          <button type="button" className="fc-control" onClick={closePractice} aria-label="關閉練習"><X size={18} /></button>
        </header>

        {phase === 'lesson' && (
          <p className="text-sm leading-relaxed text-emerald-50">
            先移動第 2 列末尾的 ♥J，露出 ♠K。你可以放進空暫存格，也可以接到第 4 列。
            再選第 1 列的 ♥Q，點第 2 列試搬 {exercise.sequence}。用「撤銷一步」回去比較另一條路。
          </p>
        )}
        {phase === 'prediction' && (
          <fieldset className="space-y-2">
            <legend className="text-sm leading-relaxed">如果先把第 6 列末尾的 ♠J 放進最後一個空暫存格，還能把第 5 列的 {exercise.sequence} 一起搬到第 6 列嗎？</legend>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="fc-control" onClick={() => setFeedback('再想一下。暫存格用滿後，還剩空列能幫忙搬牌嗎？')}>可以一起搬</button>
              <button type="button" className="fc-control" onClick={() => {
                setPhase('assessment');
                setFeedback('預測正確。現在請在牌桌上找出另一條路。');
              }}>不能一起搬</button>
            </div>
          </fieldset>
        )}
        {phase === 'assessment' && (
          <p className="text-sm leading-relaxed text-emerald-50">
            保留至少一個空暫存格，將第 5 列的 {exercise.sequence} 一起搬到第 6 列。
          </p>
        )}
        <div className="fc-practice-counts" aria-label="目前可用空間">
          <span>空暫存格 <strong>{emptyFreeCells}</strong></span>
          <span>空列 <strong>{emptyTableaus}</strong></span>
        </div>
        <LayoutGroup id="freecell-space-practice">
          <div className="fc-practice-board">
            <div className="grid grid-cols-2 gap-2 sm:gap-4">
              <div>
                <div className="mb-1 text-xs font-medium text-emerald-100">暫存格</div>
                <div className="grid grid-cols-4 gap-1 sm:gap-2">
                  {board.freeCells.map((card, index) => {
                    const position: Position = { zone: 'freeCell', index };
                    return <PlayingCard key={index} card={card} placeholder="空" theme={theme}
                      labelContext={`暫存格 ${index + 1}`} isSelected={selected?.zone === 'freeCell' && selected.index === index}
                      isMoveTarget={targetAvailable(position)}
                      onClick={enabled ? () => selectOrMove(position, Boolean(card), !card) : undefined} />;
                  })}
                </div>
              </div>
              <div>
                <div className="mb-1 text-xs font-medium text-emerald-100">回收區</div>
                <div className="grid grid-cols-4 gap-1 sm:gap-2">
                  {SUITS.map((suit, index) => {
                    const position: Position = { zone: 'foundation', index };
                    const rank = board.foundations[suit];
                    const topCard: Card = { id: `practice-foundation-${suit}-${rank}`, suit, rank, color: suit === 'hearts' || suit === 'diamonds' ? 'red' : 'black' };
                    const isFoundationTarget = sourceCard?.suit === suit;
                    return <PlayingCard key={suit} card={rank > 0 ? topCard : null} placeholder={suitSymbols[index]}
                      labelContext="回收區" theme={theme} isMoveTarget={isFoundationTarget && targetAvailable(position)}
                      onClick={enabled ? () => selectOrMove(position, false, isFoundationTarget) : undefined} />;
                  })}
                </div>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-8 items-start gap-1 sm:gap-2">
              {board.tableaus.map((column, index) => {
                const isTargetColumn = index === exercise.targetColumn;
                const position: Position = { zone: 'tableau', index };
                const label = `第 ${index + 1} 列`;
                const destinationLabel = isTargetColumn ? `${label}，練習目標` : label;
                return (
                  <div key={index} className="fc-tableau-col flex min-w-0 flex-col" data-practice-column={index + 1}>
                    <div className={`mb-1 text-center text-xs ${isTargetColumn ? 'font-bold text-amber-200' : 'text-emerald-100'}`}>
                      {index + 1}{isTargetColumn && <span aria-hidden="true"> ◎</span>}
                    </div>
                    {column.length === 0 && (
                      <PlayingCard placeholder="空" theme={theme} labelContext={destinationLabel} isMoveTarget={targetAvailable(position)}
                        onClick={enabled ? () => selectOrMove(position, false, true) : undefined} />
                    )}
                    {column.map((card, cardIndex) => {
                      const isLast = cardIndex === column.length - 1;
                      return (
                        <div key={card.id} className={`relative ${cardIndex > 0 ? 'fc-tableau-slot--stacked' : ''} ${isLast ? '' : 'fc-tableau-slot--covered'}`} style={{ zIndex: cardIndex }}>
                          <PlayingCard card={card} theme={theme}
                            labelContext={isLast ? destinationLabel : label}
                            isSelected={selected?.zone === 'tableau' && selected.index === index && cardIndex >= (selected.cardIndex ?? 0)}
                            isMoveTarget={isLast && targetAvailable(position)}
                            onClick={enabled ? () => selectOrMove({ ...position, cardIndex }, true, isLast) : undefined} />
                        </div>
                      );
                    })}
                    {isTargetColumn && pairSelected && (
                      <span className={`fc-practice-cap ${!targetAvailable(position) ? 'fc-practice-cap--blocked' : ''}`} role="status">
                        可搬 {maxCards} 張
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </LayoutGroup>
        <div className="min-h-5 text-sm leading-normal text-emerald-100" role="status">
          {feedback && <p className={predictionFailed ? 'text-amber-200' : ''}>{feedback}</p>}
        </div>
        {phase === 'lesson' && (
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-emerald-100">
            <li>{observed.blocked ? '✓' : '○'} 用掉空格，最多搬 1 張</li>
            <li>{observed.moved ? '✓' : '○'} 保留空格，可以搬 2 張</li>
          </ul>
        )}
        <footer className="flex flex-wrap gap-2">
          {enabled && <>
            <button type="button" className="fc-control" onClick={undo} disabled={!board.history.length}><Undo2 size={16} />撤銷一步</button>
            <button type="button" className="fc-control" onClick={reset}><RotateCcw size={16} />重置牌局</button>
          </>}
          {phase === 'lesson' && observed.blocked && observed.moved && (
            <button type="button" className="fc-control fc-control--primary" onClick={startAssessment}>前往驗收<ArrowRight size={16} /></button>
          )}
          {phase === 'passed' && <button type="button" className="fc-control fc-control--primary" onClick={closePractice}>回到牌局</button>}
        </footer>
      </div>
    </dialog>
  );
}
