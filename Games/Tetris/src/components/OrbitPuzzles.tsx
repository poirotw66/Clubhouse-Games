import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowDownToLine, ArrowLeft, ArrowRight, Check, Lightbulb, RotateCcw, RotateCw, Star, Undo2, X } from 'lucide-react';
import { haptic } from '@clubhouse/shared/juice';
import { playCombo, playError, playImpact, playMove, playWin } from '@clubhouse/shared/synthAudio';
import { getTrimmedShape, isBoardEmpty, type Cell, type Rotation } from '../utils/tetrisLogic';
import {
  EDGE, ORBIT_KEY, SECTORS, aimPiece, awardStars, centerAim, findRoute, land, project, sectorBoard,
  type Aim, type OrbitRecord,
} from '../utils/orbit';
import { PieceIcon } from './PieceIcon';
import { ghostBlockStyle, resinBlockStyle } from './pieceStyles';

interface OrbitProps {
  record: OrbitRecord;
  onRecord: (record: OrbitRecord) => void;
  onClose: () => void;
  effects: string;
}

interface Turn {
  board: Cell[][];
  aim: Aim;
}

export function OrbitPuzzles({ record, onRecord, onClose, effects }: OrbitProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(() => Math.max(0, SECTORS.findIndex(sector => !record[sector.id])));
  const sector = SECTORS[index];
  const [board, setBoard] = useState(() => sectorBoard(sector.rows));
  const [aim, setAim] = useState(() => centerAim(sector.queue[0]));
  const [history, setHistory] = useState<Turn[]>([]);
  const [hinted, setHinted] = useState(false);
  const [undone, setUndone] = useState(false);
  const [note, setNote] = useState('');
  const [sweep, setSweep] = useState<number[]>([]);
  const [saveFailed, setSaveFailed] = useState(false);

  const type = sector.queue[history.length];
  const slots = type ? project(board, type, aim) : null;
  const won = !type && isBoardEmpty(board);
  const stars = hinted ? 1 : undone ? 2 : 3;
  const allClear = SECTORS.every(level => record[level.id]);

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    boardRef.current?.focus({ preventScroll: true });
    return () => element.close();
  }, []);

  function start(next: number) {
    setIndex(next);
    setBoard(sectorBoard(SECTORS[next].rows));
    setAim(centerAim(SECTORS[next].queue[0]));
    setHistory([]);
    setHinted(false);
    setUndone(false);
    setNote('');
    setSweep([]);
    boardRef.current?.focus({ preventScroll: true });
  }

  function undo() {
    if (!history.length || won) return;
    const turn = history[history.length - 1];
    setBoard(turn.board);
    setAim(turn.aim);
    setUndone(true);
    setHistory(history.slice(0, -1));
    setNote('已復原上一手，換個落點試試。');
    setSweep([]);
    playMove();
  }

  function suggest() {
    if (!type) return;
    const route = findRoute(board, sector.queue.slice(history.length));
    setHinted(true);
    if (!route) {
      setNote('剩下的方塊無法全消，請先復原。');
      return;
    }
    setAim(route[0]);
    setNote('已對準可全消的落點，按「落下」試試。');
    playMove();
  }

  function adjust(col: number, rotate = 0) {
    if (!type) return;
    const next = aimPiece(type, col, ((aim.rotation + rotate + 4) % 4) as Rotation);
    setAim(next);
    setNote('');
    if (next.col !== aim.col || next.rotation !== aim.rotation) playMove();
  }

  function drop() {
    if (!type || !slots) return;
    const result = land(board, type, slots);
    const next = sector.queue[history.length + 1];
    setHistory([...history, { board, aim }]);
    setBoard(result.board);
    setSweep(result.swept);
    if (!next && isBoardEmpty(result.board)) {
      const updated = awardStars(record, sector.id, stars);
      onRecord(updated);
      try {
        localStorage.setItem(ORBIT_KEY, JSON.stringify(updated));
        setSaveFailed(false);
      } catch { setSaveFailed(true); }
      playWin();
      haptic('win');
    } else if (!next) {
      playError();
    } else {
      const initialAim = centerAim(next);
      setAim(initialAim);
      setNote(!project(result.board, next, initialAim) ? '' : result.linesCleared ? '消除 ' + result.linesCleared + ' 行，接著安排下一塊。' : '再看看下一塊會落在哪裡。');
      if (result.linesCleared) playCombo(history.length + 1);
      else playImpact();
      haptic('tap');
    }
    boardRef.current?.focus({ preventScroll: true });
  }

  function keyDown(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.metaKey || event.altKey || event.ctrlKey || event.nativeEvent.isComposing) return;
    const key = event.key.toLowerCase();
    if (key === ' ' && (event.target as HTMLElement).closest('button')) return;
    const actions: Record<string, () => void> = {
      arrowleft: () => adjust(aim.col - 1),
      arrowright: () => adjust(aim.col + 1),
      arrowup: () => adjust(aim.col, 1),
      x: () => adjust(aim.col, 1),
      z: () => adjust(aim.col, -1),
      ' ': drop,
      h: suggest,
      backspace: undo,
      r: () => start(index),
    };
    if (!Object.prototype.hasOwnProperty.call(actions, key)) return;
    event.preventDefault();
    if (event.repeat && key !== 'arrowleft' && key !== 'arrowright') return;
    actions[key]();
    boardRef.current?.focus({ preventScroll: true });
  }

  const message = won
    ? (saveFailed ? '瀏覽器無法儲存，成績只保留到關閉分頁。' : allClear ? '八關全數點亮！可以回頭挑戰滿星。' : '成功清空盤面！')
    : !type ? '還有方塊沒消掉。復原一手，試試其他落點。'
      : note || (!slots ? '這裡太高了，試著旋轉、移動或復原。'
        : '依序放完方塊，填滿橫行並清空整個盤面。');

  return (
    <dialog ref={dialog} className="orbit-dialog" data-effects={effects} aria-labelledby="orbit-title"
      onCancel={onClose} onKeyDown={keyDown}>
      <div className="orbit-stage">
        <header>
          <div>
            <div className="orbit-caption">ORBIT · 0{index + 1} / 08</div>
            <h2 id="orbit-title">星軌全消 <span>／ {sector.title}</span></h2>
          </div>
          <button type="button" aria-label="離開星軌全消" onClick={onClose}><X /></button>
        </header>
        <nav aria-label="選擇星軌關卡">
          {SECTORS.map((level, n) => (
            <button type="button" key={level.id} aria-current={n === index ? 'step' : undefined}
              aria-label={`第 ${n + 1} 關 ${level.title} · ${record[level.id] ?? 0} 星`}
              onClick={() => start(n)}>
              {n + 1}
              <span aria-hidden="true">{[1, 2, 3].map(star => <i key={star} className={star <= record[level.id] ? 'lit' : ''} />)}</span>
            </button>
          ))}
        </nav>
        <div className="orbit-queue">
          <span>方塊順序</span>
          {sector.queue.map((piece, i) => (
            <div key={i} aria-current={i === history.length ? 'true' : undefined}>
              {i < history.length ? <Check size={17} aria-label="已放置"/> : <PieceIcon type={piece} cell={9} />}
            </div>
          ))}
        </div>
        <div className="orbit-grid" ref={boardRef} tabIndex={-1} role="group"
          aria-label={type ? `${type} 方塊，左側在第 ${aim.col + 1} 欄，旋轉 ${aim.rotation * 90} 度` : '本關已結束'}>
          {board.flatMap((line, r) => line.map((cell, c) => {
            const target = slots?.some(p => p.row === r && p.col === c);
            return <div key={r * EDGE + c}
              className={cell ? 'tetris-resin-cell' : target ? 'orbit-target' : 'orbit-empty'}
              style={cell ? resinBlockStyle(cell) : target ? ghostBlockStyle(type) : undefined} />;
          }))}
          {type && Array.from({ length: EDGE }, (_, col) => (
            <button type="button" key={col} className="orbit-column"
              aria-label={`移到第 ${col + 1} 欄`} style={{ left: col * 100 / EDGE + '%' }}
              onClick={() => adjust(col - Math.floor((getTrimmedShape(type, aim.rotation)[0].length - 1) / 2))} />
          ))}
          {sweep.map(row => <span key={`${history.length}-${row}`} aria-hidden="true" className="orbit-sweep"
            style={{ top: row * 100 / EDGE + '%' }} />)}
          {won && <div className="orbit-win">
            <div className="club-report" aria-hidden="true" />
            <div aria-label={`本次獲得 ${stars} 星`}>
              {[1, 2, 3].map(n => <Star key={n} size={32} fill={n <= stars ? 'currentColor' : 'none'} />)}
            </div>
            <strong>全消成功</strong>
            <span>最佳紀錄 {record[sector.id]} 星</span>
          </div>}
        </div>
        <p role="status">{message}</p>
        {type ? (
          <div className="orbit-move">
            <button type="button" onClick={() => adjust(aim.col - 1)} aria-label="左移"><ArrowLeft /></button>
            <button type="button" onClick={() => adjust(aim.col, 1)} aria-label="旋轉"><RotateCw /></button>
            <button type="button" onClick={() => adjust(aim.col + 1)} aria-label="右移"><ArrowRight /></button>
            <button type="button" className="orbit-primary" disabled={!slots} onClick={drop}><ArrowDownToLine />落下</button>
          </div>
        ) : won && (!allClear || index < SECTORS.length - 1) ? (
          <button type="button" className="orbit-primary" onClick={() => start(index < SECTORS.length - 1
            ? index + 1 : SECTORS.findIndex(level => !record[level.id]))}>下一關 <ArrowRight /></button>
        ) : won ? <button type="button" className="orbit-primary" onClick={onClose}>完成挑戰</button>
          : <button type="button" className="orbit-primary" onClick={undo}><Undo2 />復原上一手</button>}
        <div className="orbit-tools">
          <button type="button" disabled={!type} onClick={suggest}><Lightbulb />提示</button>
          <button type="button" disabled={!history.length || won} onClick={undo}><Undo2 />復原</button>
          <button type="button" onClick={() => start(index)}><RotateCcw />重試</button>
        </div>
        <small>直接全消 3 星 · 用過復原 2 星 · 看過提示 1 星</small>
        <small className="orbit-keys">← → 移動　↑ 旋轉　空白 落下　H 提示　退格 復原</small>
      </div>
    </dialog>
  );
}
