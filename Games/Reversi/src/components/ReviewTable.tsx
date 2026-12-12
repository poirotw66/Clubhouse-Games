import { useMemo, useRef, useState, useLayoutEffect } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw, X } from 'lucide-react';
import { BoardGrid } from './BoardGrid';
import { inspectTurn, previewMove, sameMove, type PlacedMove } from '../utils/review';
import { countPieces, opponent } from '../utils/reversiLogic';
import { calculateCascadeWave, toAlgebraic } from '../utils/tactics';
import { playTactileDrop } from '../utils/reversiAudio';

type Move = [number, number];
const cellKey = (move: Move) => move.join(',');

function StudyBoard({ entry }: { entry: PlacedMove }) {
  const { boardBefore, move, side } = entry;
  const [trial, setTrial] = useState<Move | null>(null);
  const [reply, setReply] = useState<Move | null>(null);
  const { suggestion, exact, ranked } = useMemo(() => inspectTurn(entry), [entry]);
  const original = previewMove(boardBefore, side, move);
  const alternative = sameMove(move, suggestion) ? ranked[1]?.move : suggestion;
  const options = [{ title: '實戰', cell: move, result: original }];
  if (alternative) {
    options.push({
      title: sameMove(move, suggestion) ? '另一手' : '建議',
      cell: alternative,
      result: previewMove(boardBefore, side, alternative),
    });
  }
  const line = trial && previewMove(boardBefore, side, trial);
  const counter = line && reply && previewMove(line.after, opponent(side), reply);
  const current = counter || line;
  const board = current?.after ?? boardBefore;
  const nextMoves = counter ? [] : line ? line.replies : ranked.map((item) => item.move);
  const wave = reply && line
    ? calculateCascadeWave(line.after, ...reply, opponent(side))
    : trial && calculateCascadeWave(boardBefore, ...trial, side);
  const { black, white } = countPieces(board);
  const other = side === 'black' ? '白' : '黑';
  const own = side === 'black' ? '黑' : '白';
  const selectedScore = trial && ranked.find((item) => sameMove(item.move, trial))?.score;
  const multiple = ranked[1]?.score === ranked[0].score;
  const advice = !trial ? `輪到${own}棋。點選任一光圈，試下不同的棋路。`
    : counter ? `${other}棋回應 ${toAlgebraic(...reply!)}，翻了 ${counter.flips.length} 子。黑 ${black} 比白 ${white}。`
    : line?.terminal ? `棋局結束。黑 ${black} 比白 ${white}。`
    : !line?.replies.length ? `${other}棋無處可下，${own}棋可以連下。`
    : line.corners.length ? `${other}棋可以搶下 ${line.corners.join('、')}。點光圈模擬反擊。`
    : `${other}棋有 ${line.replies.length} 個落點，沒有角可拿。點光圈模擬反擊。`;

  function choose(next: Move | null) {
    setTrial(next);
    setReply(null);
    if (next) playTactileDrop(false);
  }

  return (
    <>
      <BoardGrid
        key={trial ? cellKey(trial) + '/' + (reply ? cellKey(reply) : '') : 'before'}
        board={board}
        legalSet={new Set(nextMoves.map(cellKey))}
        lastMove={reply || trial}
        hintCell={null}
        cursorCell={null}
        flipCells={new Set(wave?.items.map((item) => item.key))}
        cascadeMap={new Map(wave?.items.map((item) => [item.key, item]))}
        showLegalHints={true}
        humanCanClick={true}
        phasePlaying={true}
        tacticalVision={false}
        onCellClick={(r, c) => {
          if (!trial) choose([r, c]);
          else {
            playTactileDrop(false);
            setReply([r, c]);
          }
        }}
      />
      <section className="rv-study-notes">
        <div className="rv-study-options">
          {options.map(({ title, cell, result }) => (
            <button key={title} type="button" onClick={() => choose(cell)}
              aria-pressed={!!trial && sameMove(trial, cell)}>
              <strong>{title}　{toAlgebraic(...cell)}</strong>
              <span>翻 {result.flips.length} 子 · 對手 {result.replies.length} 手</span>
            </button>
          ))}
        </div>
        <div aria-live="polite" className="rv-study-feedback">
          {trial && line && (
            <strong>{own}棋 {toAlgebraic(...trial)} · 翻 {line.flips.length} 子
              {selectedScore === ranked[0].score ? (multiple ? ' · 並列首選' : ' · 首選') : ''}
            </strong>
          )}
          <p>{advice}</p>
        </div>
        <button className="rv-walnut-pill" type="button" onClick={() => choose(null)}>
          <RotateCcw size={15} /> 回到落子前
        </button>
        <small>{exact ? '已推算至終局' : '以三手預判局勢'} · 試下不影響原局</small>
      </section>
    </>
  );
}

interface ReviewTableProps {
  log: PlacedMove[];
  marked: number[];
  onClose: () => void;
}

export function ReviewTable({ log, marked, onClose }: ReviewTableProps) {
  const entries = log.filter((entry) => entry.byPlayer);
  const [index, setIndex] = useState(marked[0] ?? entries.length - 1);
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  const nextMark = marked.find((ply) => ply > index) ?? marked[0];
  return (
    <dialog className="rv-study rv-walnut-panel" ref={dialog} aria-label="對局複盤" onCancel={onClose}>
      <header>
        <h2 className="rv-serif">對局複盤</h2>
        {marked.length > 0 && (
          <button type="button" disabled={nextMark === index} onClick={() => setIndex(nextMark)} className="rv-study-jump">
            {marked.length === 1 ? '關鍵手' : '下個關鍵手'} ↗
          </button>
        )}
        <button type="button" aria-label="關閉複盤" onClick={onClose}><X size={20} /></button>
      </header>
      <nav aria-label="選擇手數">
        <button type="button" aria-label="上一手" disabled={index === 0} onClick={() => setIndex(index - 1)}><ChevronLeft /></button>
        <span>{entries[index].side === 'black' ? '黑' : '白'}棋 · 第 {index + 1} / {entries.length} 手{marked.includes(index) && ' · 關鍵手'}</span>
        <button type="button" aria-label="下一手" disabled={index === entries.length - 1} onClick={() => setIndex(index + 1)}><ChevronRight /></button>
      </nav>
      <div className="rv-study-body">
        <StudyBoard key={index} entry={entries[index]} />
      </div>
    </dialog>
  );
}
