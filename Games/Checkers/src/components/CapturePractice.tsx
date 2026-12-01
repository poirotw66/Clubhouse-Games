import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowLeft, ArrowRight, CornerDownLeft, GitBranch, RotateCcw } from 'lucide-react';
import { captureHopCount, colLabels, countPieces, isCaptureMove, isDarkSquare, type Board, type Move } from '../utils/checkersLogic';
import { CAPTURE_POSITIONS, PRACTICE_SIZE, moveName, sameSquare, squareName, type CaptureBranch, type CapturePosition, type Square } from '../utils/capturePractice';
import './CapturePractice.css';

type Stage = 'start' | 'move' | 'reply';
type Frame = { stage: 'start'; branch: CaptureBranch | null } | { stage: 'move' | 'reply'; branch: CaptureBranch };
const stages: Stage[] = ['start', 'move', 'reply'];
const stepLabels: Record<Stage, string> = { start: '起始局面', move: '黑方跳吃', reply: '白方應手' };
const arrows: Record<string, Square> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

function Route({ move, white }: { move: Move; white?: boolean }) {
  return move.path.slice(1).map(([row, column], i) => {
    const [previousRow, previousColumn] = move.path[i];
    const rise = row - previousRow;
    const run = column - previousColumn;
    return <span
      key={i}
      className={`ck-practice-route${white ? ' ck-practice-route--white' : ''}`}
      style={{
        top: `${(previousRow + 0.5) * 100 / PRACTICE_SIZE}%`,
        left: `${(previousColumn + 0.5) * 100 / PRACTICE_SIZE}%`,
        width: `${Math.hypot(rise, run) * 100 / PRACTICE_SIZE}%`,
        rotate: `${Math.atan2(rise, run)}rad`,
      }}
    />;
  });
}

function PracticeBoard({ board, origins, selected, landing, guess, correct, move, reply, onSquare }: {
  board: Board;
  origins: Square[];
  selected: Square | null;
  landing: Square | null;
  guess: Square | null;
  correct: boolean;
  move: Move | null;
  reply: Move | null;
  onSquare: (square: Square) => void;
}) {
  const focusDefault: Square = origins[0] ?? move?.path.at(-1) ?? [0, 1];
  const [focus, setFocus] = useState<Square>(focusDefault);
  const grid = useRef<HTMLDivElement>(null);

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, [row, column]: Square) {
    const direction = arrows[event.key];
    if (!direction) return;
    event.preventDefault();
    const nextRow = row + direction[0];
    const nextColumn = column + direction[1];
    grid.current?.querySelector<HTMLButtonElement>(`[data-position="${nextRow},${nextColumn}"]`)?.focus();
  }

  return <div className="ck-practice-board-frame">
    <div className="ck-practice-file-labels" aria-hidden>{colLabels(PRACTICE_SIZE).map((label) => <span key={label}>{label}</span>)}</div>
    <div className="ck-practice-rank-labels" aria-hidden>{board.map((_, row) => <span key={row}>{PRACTICE_SIZE - row}</span>)}</div>
    <div className="ck-practice-board" ref={grid} role="group" aria-label="練習棋盤" aria-describedby="ck-practice-instructions">
      {board.flatMap((rank, row) => rank.map((piece, column) => {
        const square: Square = [row, column];
        const dark = isDarkSquare(row, column);
        const origin = origins.some((position) => sameSquare(position, square));
        const chosen = sameSquare(selected, square);
        const target = sameSquare(landing, square);
        const forecast = sameSquare(guess, square);
        const traversed = reply?.path.some((position) => sameSquare(position, square));
        const destination = reply?.path.at(-1);
        const replyEnd = destination && sameSquare(destination, square);
        const pieceName = piece ? `${piece.color === 'black' ? '黑' : '白'}${piece.king ? '王' : '棋'}` : '空格';
        const action = chosen ? '，已選取' : origin ? '，可跳吃' : target ? '，可落子' : '';
        const forecastResult = forecast ? (correct ? '，答對' : '，再試一次') : '';
        return <button
          key={`${row},${column}`}
          type="button"
          className="ck-practice-square"
          data-dark={dark}
          data-position={`${row},${column}`}
          data-origin={origin}
          data-selected={chosen}
          data-landing={target}
          data-forecast={forecast ? (correct ? 'correct' : 'retry') : undefined}
          data-reply-end={replyEnd || undefined}
          tabIndex={sameSquare(focus, square) ? 0 : -1}
          aria-label={`${squareName(square)}，${pieceName}${action}${forecastResult}${replyEnd ? '，白方落點' : ''}`}
          aria-disabled={!dark || undefined}
          onFocus={() => setFocus(square)}
          onKeyDown={(event) => moveFocus(event, square)}
          onClick={() => { if (dark) onSquare(square); }}
        >
          {piece && <span className={`ck-practice-piece ck-practice-piece--${piece.color}`} aria-hidden>{piece.king ? '王' : ''}</span>}
          {target && <span className="ck-practice-target" aria-hidden />}
          {forecast && <span className="ck-practice-guess" aria-hidden>{correct ? '✓' : '×'}</span>}
          {traversed && !piece && <span className="ck-practice-reply-point" aria-hidden />}
        </button>;
      }))}
      <div className="ck-practice-routes" aria-hidden>
        {move && <Route move={move} />}
        {reply && <Route move={reply} white />}
      </div>
    </div>
  </div>;
}

function PracticeRound({ position, transfer, next }: { position: CapturePosition; transfer: boolean; next: () => void }) {
  const [frame, setFrame] = useState<Frame>({ stage: 'start', branch: null });
  const [selected, setSelected] = useState<CaptureBranch | null>(null);
  const [seen, setSeen] = useState<CaptureBranch['id'][]>([]);
  const [forecasting, setForecasting] = useState(transfer);
  const [guess, setGuess] = useState<Square | null>(null);
  const [completed, setCompleted] = useState(false);
  const boardFocus = useRef<HTMLDivElement>(null);
  const correct = guess !== null && sameSquare(guess, position.exposed.reply.path.at(-1) ?? position.exposed.reply.from);
  const active = frame.branch;
  const reply = frame.stage === 'reply' ? frame.branch.reply : null;
  const board = forecasting ? position.exposed.afterMove
    : frame.stage === 'start' ? position.board
    : frame.stage === 'move' ? frame.branch.afterMove : frame.branch.afterReply;
  const counts = countPieces(board);
  const move = forecasting ? position.exposed.move : frame.stage === 'start' ? null : frame.branch.move;

  function focusBoard() {
    boardFocus.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus();
  }

  function choose(branch: CaptureBranch) {
    setFrame({ stage: 'move', branch });
    setSelected(null);
  }

  function rewind() {
    setFrame({ stage: 'start', branch: active });
    setSelected(null);
  }

  function jumpTo(stage: Stage) {
    if (stage === 'start') rewind();
    else if (active) {
      setFrame({ stage, branch: active });
      setSelected(null);
      if (stage === 'reply') {
        setSeen((visited) => visited.includes(active.id) ? visited : [...visited, active.id]);
        if (transfer && active.id === 'safer') setCompleted(true);
      }
    }
  }

  function selectSquare(square: Square) {
    if (forecasting) {
      if (!correct && !board[square[0]][square[1]]) setGuess(square);
      return;
    }
    if (frame.stage !== 'start') return;
    if (selected && sameSquare(selected.move.path[1], square)) {
      choose(selected);
      return;
    }
    const branch = position.branches.find(({ move: candidate }) => sameSquare(candidate.from, square));
    if (branch) setSelected(branch === selected ? null : branch);
  }

  const instruction = forecasting
    ? (guess ? correct ? `答對了！白棋會落在 ${squareName(guess)}。` : `${squareName(guess)} 不是白棋的落點。從白棋出發，找越過黑棋後的空格。` : position.prompt)
    : frame.stage === 'reply' ? frame.branch.explanation
    : frame.stage === 'move' ? '輪到白方。先想一想白棋有沒有跳吃，再揭曉應手。'
    : selected ? '點亮起的落點，走出這條跳吃路線。'
    : transfer ? '現在輪到你下黑棋，選一條能避開白方跳吃的走法。'
    : position.prompt;

  return <div className="ck-practice-layout">
    <header className="ck-practice-brief">
      <h2>{position.title}</h2>
      <p className="ck-practice-instructions" id="ck-practice-instructions" role="status">{instruction}</p>
    </header>
    <section className="ck-practice-workspace" aria-label="棋盤與步驟">
      <div className="ck-practice-board-head">
        <span>{forecasting ? '預想盤面・白方待走' : stepLabels[frame.stage]}</span>
        <span className="ck-practice-count"><i /> 黑 {counts.black} <i /> 白 {counts.white}</span>
      </div>
      <div ref={boardFocus}>
        <PracticeBoard
          board={board}
          origins={!forecasting && frame.stage === 'start' ? position.branches.map((branch) => branch.move.from) : []}
          selected={selected?.move.from ?? null}
          landing={selected?.move.path[1] ?? null}
          guess={forecasting ? guess : null}
          correct={correct}
          move={move}
          reply={reply}
          onSquare={selectSquare}
        />
      </div>
      {forecasting ? null : <div className="ck-practice-timeline" role="group" aria-label="盤面步驟">
        {stages.map((stage) => <button
          type="button"
          key={stage}
          aria-pressed={stage === frame.stage}
          disabled={stage !== 'start' && (!active || (stage === 'reply' && !seen.includes(active.id)))}
          onClick={() => jumpTo(stage)}
        >{stepLabels[stage]}</button>)}
      </div>}
    </section>

    <section className="ck-practice-panel" aria-label="解題步驟和路線比較">
      {forecasting ? <>
        <p className="ck-practice-notation">假設黑方走了 <strong>{moveName(position.exposed.move)}</strong></p>
        {correct && <button type="button" className="ck-practice-primary" onClick={() => { setForecasting(false); focusBoard(); }}>回到起始局面選走法 <ArrowRight size={17} aria-hidden /></button>}
      </> : <>
        <div className="ck-practice-actions">
          {frame.stage === 'move' && <button type="button" className="ck-practice-primary" onClick={() => { jumpTo('reply'); focusBoard(); }}>揭曉白方應手 <ArrowRight size={17} aria-hidden /></button>}
          {frame.stage !== 'start' && <button type="button" className="ck-practice-secondary" onClick={() => { rewind(); focusBoard(); }}><RotateCcw size={17} aria-hidden /> 回到起始局面</button>}
        </div>
        {reply && <p className="ck-practice-notation"><i className="ck-practice-legend" />白方 {moveName(reply)}</p>}
        <div className="ck-practice-options" role="group" aria-label="比較黑方走法">
          <h3>兩條跳吃路線</h3>
          {position.branches.map((branch) => {
            const visited = seen.includes(branch.id);
            return <button
              type="button"
              key={branch.id}
              aria-pressed={active?.id === branch.id}
              onClick={() => choose(branch)}
              className="ck-practice-option"
            >
              <span className="ck-practice-option-main"><GitBranch size={17} aria-hidden /><strong>{moveName(branch.move)}</strong><span>吃 {captureHopCount(branch.move)} 子</span></span>
              {visited && <span className="ck-practice-option-result">{isCaptureMove(branch.reply) ? `白方跳吃 ${captureHopCount(branch.reply)} 子` : '白方平移'}</span>}
            </button>;
          })}
        </div>
        {!transfer && seen.length === 2 && <button type="button" className="ck-practice-primary" onClick={next}>下一題 <ArrowRight size={17} aria-hidden /></button>}
        {completed && <p role="status" className="ck-practice-completed">練習完成。你找出白方的落點，也選了能避開反吃的走法。</p>}
      </>}
    </section>
  </div>;
}

export function CapturePractice({ onExit }: { onExit: () => void }) {
  const [index, setIndex] = useState(0);
  const title = useRef<HTMLHeadingElement>(null);
  const activePositionButton = useRef<HTMLButtonElement>(null);
  const changed = useRef(false);
  useEffect(() => { title.current?.focus(); }, []);
  useEffect(() => { if (changed.current) activePositionButton.current?.focus(); }, [index]);

  function selectPosition(next: number) {
    changed.current = true;
    setIndex(next);
  }

  return <main className="ck-practice-page">
    <div className="ck-practice-shell">
      <div className="ck-practice-top">
        <button type="button" className="ck-practice-exit" onClick={onExit}><ArrowLeft size={18} aria-hidden /> 返回對弈</button>
        <span>西洋跳棋 · 美式 8×8</span>
      </div>
      <header className="ck-practice-header">
        <h1 ref={title} tabIndex={-1}>跳吃與反擊</h1>
        <p>選一步跳吃，再看看對手的下一步。</p>
      </header>
      <nav className="ck-practice-nav" aria-label="練習題目">
        {['同一落點', '連跳反擊', '換局練習'].map((label, i) => <button
          key={label}
          type="button"
          aria-current={index === i ? 'step' : undefined}
          ref={index === i ? activePositionButton : undefined}
          onClick={() => selectPosition(i)}
        ><span>{i + 1}</span>{label}</button>)}
      </nav>
      <PracticeRound
        key={index}
        position={CAPTURE_POSITIONS[index]}
        transfer={index === CAPTURE_POSITIONS.length - 1}
        next={() => selectPosition(index + 1)}
      />
      <p className="ck-practice-shortcut"><CornerDownLeft size={15} aria-hidden /> 也能用方向鍵移動棋盤焦點，按 Enter 或空白鍵選格。</p>
    </div>
  </main>;
}
