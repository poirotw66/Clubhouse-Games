import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ChevronLeft, Crown, RotateCcw, ScanEye } from 'lucide-react';
import { arcadeAudio } from './utils/audioFx';
import { getDropRow, getWinningCells } from './utils/connect4Logic';
import {
  award, cups, explain, opening, playLine, recommend, records, RECORD_KEY, rules, stages, type Line,
} from './utils/arena';
import './arena.css';

function Skyline() {
  return <svg className="au-sky" aria-hidden="true" viewBox="0 0 1440 880" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="au-light" x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="#282367" stopOpacity="0"/><stop offset=".63" stopColor="#268fe9" stopOpacity=".42"/>
        <stop offset=".95" stopColor="#61ffdc"/><stop offset="1" stopColor="#5cfaff" stopOpacity=".15"/>
      </linearGradient>
      <linearGradient id="au-rock" x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="#47609e"/><stop offset="1" stopColor="#080e29"/>
      </linearGradient>
      <pattern id="au-stars" width="209" height="157" patternUnits="userSpaceOnUse">
        <circle fill="#fff" cx="60" cy="93" r="1.2"/><circle fill="#ffeaac" cx="102" cy="42" r=".9"/>
        <circle fill="#5ffff7" cx="192" cy="142" r="1.3"/><circle fill="#fff" cx="174" cy="77" r=".7"/>
      </pattern>
      <pattern id="au-stripe" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(15)">
        <rect width="6" height="7" fill="white"/><rect x="6" width="1" height="7" fill="#ccc"/>
      </pattern>
      <mask id="au-mask"><rect width="1440" height="880" fill="url(#au-stripe)"/></mask>
    </defs>
    <rect width="1440" height="880" fill="url(#au-stars)" opacity=".75"/>
    <g mask="url(#au-mask)">
      <path fill="url(#au-light)" opacity=".76" d="M0 -140H1440V270 Q1400 448 1143 272 T679 311 Q300 542 0 188Z"/>
      <path fill="url(#au-light)" opacity=".55" d="M0 -80H1440V136 Q1260 336 1018 150 T475 262 Q259 531 0 326Z"/>
      <path fill="url(#au-light)" opacity=".56" d="M0 -90H1440V60 Q1040 149 1105 260 T754 497 Q250 490 0 233Z"/>
    </g>
    <path fill="url(#au-rock)" d="M0 579L109 430 149 472 210 407 394 606 711 560 1087 591 1282 389 1361 488 1407 453 1440 476V880H0Z"/>
    <path fill="#92a4d7" d="M0 579L109 430 149 472 210 407 308 513 219 449 229 481 184 463 151 489 110 458 86 500 82 483ZM1145 532L1282 389 1361 488 1407 453 1440 476 1407 472 1357 501 1290 436 1306 486 1266 435Z"/>
    <path fill="#101639" d="M0 536L174 631 305 579 624 670 1166 684 1440 553V880H0Z"/>
    <path fill="#080e24" d="M0 642L316 708 947 787 1319 697 1440 625V880H0Z"/>
  </svg>;
}

export function Arena({ onExit }: { onExit: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [cup, setCup] = useState(0);
  const [stage, setStage] = useState(0);
  const [score, setScore] = useState(0);
  const [retry, setRetry] = useState(false);
  const [history, setHistory] = useState<Line[]>([]);
  const [pending, setPending] = useState<Line | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const [alternate, setAlternate] = useState<number | null>(null);
  const [saved, setSaved] = useState(true);
  const [best, setBest] = useState(() => {
    try { return records(localStorage.getItem(RECORD_KEY)); } catch { return records(null); }
  });

  const start = useMemo(() => opening(cups[cup].moves[stage]), [cup, stage]);
  const last = history[history.length - 1];
  const done = last?.result;
  const final = stage === stages.length - 1;
  const points = done ? award(stage, retry, last) : 0;
  const reviewed = cursor === null ? null : history[cursor];
  const tip = useMemo(() => reviewed && recommend(reviewed.before, reviewed.remaining), [reviewed]);
  const line = reviewed && alternate !== null ? playLine(reviewed.before, alternate, reviewed.remaining) : reviewed;
  const board = line?.after ?? pending?.played ?? last?.after ?? start;
  const victory = getWinningCells(board, rules);
  const remaining = stage + 1 - history.length;
  const mark = line ?? pending ?? last;

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => {
      if (pending.answerRow !== null) arcadeAudio.playChuteDrop(pending.answerRow, rules.rows);
      if (pending.result === 'won') arcadeAudio.playMoveQualityFanfare('win');
      setPending(null);
      setHistory(prev => [...prev, pending]);
    }, pending.answerRow === null ? 390 : 640);
    return () => window.clearTimeout(timer);
  }, [pending]);

  useEffect(() => {
    if (!final || !done || score + points <= best[cup]) return;
    const updated = best.map((n, i) => i === cup ? score + points : n);
    setBest(updated);
    try { localStorage.setItem(RECORD_KEY, JSON.stringify(updated)); } catch { setSaved(false); }
  }, [final, done, best, cup, score, points]);

  function choose(col: number) {
    if (reviewed) {
      if (getDropRow(reviewed.before, col, rules) !== null) setAlternate(col);
      return;
    }
    if (pending || done) return;
    const move = playLine(board, col, remaining);
    if (!move) return;
    arcadeAudio.playChuteDrop(move.row, rules.rows);
    setPending(move);
  }

  function review(index: number | null) {
    setCursor(index);
    setAlternate(null);
  }

  function advance(again: boolean) {
    dialog.current?.focus();
    dialog.current?.scrollTo(0, 0);
    review(null);
    setHistory([]);
    setRetry(again);
    if (again) return;
    if (final) setCup((cup + 1) % cups.length);
    setStage(final ? 0 : stage + 1);
    setScore(final ? 0 : score + points);
  }

  function stateLabel(color: string | null) {
    return color === 'red' ? '紅' : color === 'yellow' ? '黃' : '空';
  }

  const step = stages[stage];
  const disabled = Boolean(pending || (done && !reviewed));
  return <dialog ref={dialog} className="au-dialog" aria-labelledby="au-title" onCancel={onExit}
    onKeyDown={event => {
      if (!event.altKey && !event.metaKey && !event.ctrlKey && /^[1-7]$/.test(event.key)) {
        event.preventDefault();
        if (!event.repeat) choose(Number(event.key) - 1);
      }
    }}>
    <Skyline/>
    <div className="au-wrap">
      <header>
        <button onClick={onExit}><ChevronLeft size={18}/>回棋桌</button>
        <strong id="au-title">極光競技場</strong>
        <span><Crown size={18}/> {score + points} 分</span>
      </header>
      <main>
        <section className="au-game">
          <div className="au-progress">
            {stages.map((item, i) => <b key={item.name} aria-current={i === stage ? 'step' : undefined}>
              <span>0{i + 1}</span> {item.name}
            </b>)}
          </div>
          <div className="au-board" role="group" aria-label="七欄六列，按欄位或數字鍵投子">
            {board[0].map((_, col) => {
              const full = getDropRow(reviewed?.before ?? board, col, rules) === null;
              const cells = board.map(row => stateLabel(row[col])).join('、');
              return <button key={col} aria-label={`第 ${col + 1} 欄，由上至下 ${cells}`}
                aria-disabled={disabled || full} onClick={() => choose(col)}>
                <span>{col + 1}</span>
                {board.map((row, r) => {
                  const yours = mark?.row === r && mark.col === col;
                  const theirs = !pending && mark?.answerRow === r && mark.answer === col;
                  const falling = !reviewed && (pending ? yours : theirs);
                  return <i key={r}>
                    {row[col] && <i data-color={row[col]} data-last={yours || theirs}
                      data-glow={victory?.has(r + ',' + col)} data-drop={falling}
                      style={{ '--c4-drop-from': -(r + 1) * 125 + '%' } as CSSProperties}>
                      {(yours || theirs) && <b>{yours ? '你' : 'AI'}</b>}
                    </i>}
                  </i>;
                })}
              </button>;
            })}
          </div>
          <div className="au-legend"><span>紅子・你</span><span>黃子・AI</span></div>
        </section>
        <aside>
          {done && <div className="club-report" aria-hidden="true" />}
          <div className="au-meta">{cups[cup].name}賽區　／　最佳 {best[cup]} 分</div>
          <div aria-live="polite">
            {!done && <>
              <h2>{stage + 1} 手內連四</h2>
              <p>{step.hint}</p>
              <strong className="au-turn">{pending ? (pending.result === 'won' ? '連線成功' : pending.answer < 0 ? '結算中' : '黃子思考中…') : '輪到你，還有 ' + remaining + ' 手'}</strong>
              <p>點選棋欄，或按數字鍵 1–7 投下紅子。三關各值 100、200、300 分，重試得分減半。</p>
            </>}
            {done && !reviewed && <>
              <h2>{done === 'won' ? '成功連四' : done === 'lost' ? '黃子搶先連四' : '手數用盡'}</h2>
              <p>本關 +{points} 分　{final && `總分 ${score + points} / 600`}</p>
              <p>{final && score + points === 600 ? '三關首試全勝，完美奪冠！' : explain(last)}</p>
              <button className="au-wide" onClick={() => { dialog.current?.focus(); review(Math.max(0, history.findIndex(move => !move.forced))); }}>
                <ScanEye size={18}/>AI 復盤 · 自由試下
              </button>
            </>}
            {reviewed && line && tip && <div className="au-review">
              <div className="au-steps">
                <b>AI 復盤</b>
                {history.map((_, i) => <button key={i} aria-pressed={cursor === i} onClick={() => review(i)}>第 {i + 1} 手</button>)}
              </div>
              <div className="au-choices">
                <button aria-pressed={line.col === reviewed.col} onClick={() => setAlternate(null)}>原著 {reviewed.col + 1} 欄</button>
                <button aria-pressed={line.col === tip.col} onClick={() => setAlternate(tip.col)}>建議 {tip.col + 1} 欄</button>
              </div>
              <p>紅 {line.col + 1} 欄{line.answer < 0 ? '' : ' → 黃 ' + (line.answer + 1) + ' 欄'}。{explain(line)}</p>
              <p>點棋欄試下其他落點，分數不變。</p>
            </div>}
          </div>
          {!saved && <p>本機無法儲存紀錄。</p>}
          {done && <footer>
            {done !== 'won' && <button onClick={() => advance(true)}><RotateCcw size={15}/>重試</button>}
            <button className="au-next" onClick={() => advance(false)}>{final ? '前往' + cups[(cup + 1) % cups.length].name + '賽區' : '下一關'} →</button>
          </footer>}
        </aside>
      </main>
    </div>
  </dialog>;
}
