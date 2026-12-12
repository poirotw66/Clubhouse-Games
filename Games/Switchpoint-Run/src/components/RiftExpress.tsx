import { useEffect, useReducer, useRef, useState } from 'react';
import { playCombo, playImpact, playLose, playMove, playTone, playWin } from '@clubhouse/shared/synthAudio';
import { fxMultiplier } from '@clubhouse/shared/juice';
import { Rift, sections, LOCK, FINISH, type Action, type Scenario } from '../game/rift';
import { riftArt } from './riftArt';
import './rift.css';

const keys: Record<string, Action> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'jump',
  ArrowDown: 'duck',
};
function record(mode: Scenario, score = 0) {
  const key = 'switchpoint-run:rift:' + mode;
  try {
    const old = Number(localStorage.getItem(key));
    const n = Number.isSafeInteger(old) ? Math.max(score, old) : score;
    if (score) localStorage.setItem(key, String(n));
    return n;
  } catch {
    return score;
  }
}
export default function RiftExpress({ exit }: { exit: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number; id: number } | null>(null);
  const silent = useRef(false);
  const [best, setBest] = useState(() => record('tour'));
  const [paused, pause] = useState(false);
  const [, update] = useReducer((n) => n + 1, 0);
  function create(mode: Scenario) {
    const run = new Rift(mode, (event) => {
      if (event === 'win' || event === 'loss') setBest(record(mode, run.points));
      if (!silent.current) {
        if (event === 'hit') playImpact();
        if (event === 'win') playWin();
        if (event === 'loss') playLose();
        if (event === 'choice') playMove();
        if (event === 'jump' || event === 'duck') playTone(event === 'jump' ? 440 : 220, 'triangle', 0.12);
        if (event === 'clear' || event === 'perfect') playCombo(run.combo);
      }
      update();
    });
    return run;
  }
  const [g, setGame] = useState(() => create('tour'));
  const playing = g.phase === 'run';
  const choose = g.phase === 'ready';
  const send = (action: Action) => {
    if (!paused) g.act(action);
  };
  function start(mode: Scenario, run: boolean) {
    const game = create(mode);
    setBest(record(mode));
    if (run) {
      game.phase = 'run';
      if (!silent.current) playMove();
    }
    setGame(game);
  }
  useEffect(() => {
    const node = canvas.current!;
    const c = node.getContext('2d')!;
    const reduced = fxMultiplier() < 1 || matchMedia('(prefers-reduced-motion: reduce)').matches;
    function resize() {
      const scale = Math.min(2, window.devicePixelRatio || 1);
      node.width = Math.max(1, Math.round(scale * node.clientWidth));
      node.height = Math.max(1, Math.round(scale * node.clientHeight));
      riftArt(c, g, reduced);
    }
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    resize();
    if (!playing || paused) return () => observer.disconnect();
    const key = (e: KeyboardEvent) => {
      if (e.code === 'KeyP' || e.key === 'Escape') pause(true);
      if (keys[e.key]) {
        e.preventDefault();
        if (!e.repeat) g.act(keys[e.key]);
      }
    };
    function blur() {
      pause(true);
    }
    function visibility() {
      if (document.hidden) blur();
    }
    window.addEventListener('keydown', key);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('blur', blur);
    let raf = 0,
      last = performance.now(),
      refresh = 0;
    const tick = (now: number) => {
      const dt = Math.max(0, Math.min(0.15, (now - last) / 1000));
      last = now;
      const n = Math.max(1, Math.ceil(dt * 90));
      for (let i = 0; i < n; i++) g.tick(dt / n);
      riftArt(c, g, reduced);
      if (now - refresh >= 50) {
        update();
        refresh = now;
      }
      if (g.phase === 'run') raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', key);
      window.removeEventListener('blur', blur);
      document.removeEventListener('visibilitychange', visibility);
      drag.current = null;
    };
  }, [g, playing, paused]);
  const imminent = g.eta <= 0.62 && g.eta >= 0.08;
  return (
    <main className="rift">
      <header inert={!playing || paused}>
        <button onClick={exit}>← 大廳</button>
        <b>
          {g.mode === 'limit' ? '極限' : '巡航'} · {sections[g.section].name}
        </b>
        <button
          onClick={() => {
            silent.current = !silent.current;
            update();
          }}
        >
          {silent.current ? '開聲' : '靜音'}
        </button>
        <button onClick={() => pause(true)} disabled={!playing}>
          暫停
        </button>
      </header>
      <div className="rf-view">
        <canvas
          aria-label="滑動選線、跳躍或滑行"
          ref={canvas}
          onPointerDown={(e) => {
            if (!e.isPrimary || !playing || paused) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
          }}
          onPointerMove={(e) => {
            const p = drag.current;
            if (!p || p.id !== e.pointerId) return;
            const x = e.clientX - p.x,
              y = e.clientY - p.y;
            if (Math.max(Math.abs(x), Math.abs(y)) < 19) return;
            send(Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y < 0 ? 'jump' : 'duck');
            drag.current = null;
          }}
          onLostPointerCapture={(e) => {
            if (e.pointerId === drag.current?.id) drag.current = null;
          }}
        />
        <div className="rf-hud">
          <span>
            車距 <b>{g.gap}</b>
          </span>
          <span>
            {Math.floor(g.metres)} m　{g.speed} m/s
          </span>
          <span>{g.points} 分</span>
          <progress aria-label="行駛距離" max={FINISH} value={g.metres} />
        </div>
        {playing && g.hint && (
          <div className={'rf-hint' + (imminent ? ' now' : '')}>
            <b>{g.hint}</b>
            <span>
              {g.open
                ? (g.selected < 0 ? '已選左線' : '已選右線') + '　' + Math.ceil(LOCK - g.offset) + ' m'
                : imminent
                  ? g.pose === g.next?.kind
                    ? '動作中'
                    : '現在！'
                  : g.eta.toFixed(1) + ' 秒'}
            </span>
          </div>
        )}
        {playing && !g.open && g.alertTime > 0 && <strong className="rf-flash">{g.alert}</strong>}
      </div>
      <footer inert={!playing || paused}>
        {(
          [
            ['left', '← 修復'],
            ['right', '高速 →'],
            ['jump', '↑ 跳躍'],
            ['duck', '↓ 滑行'],
          ] as const
        ).map(([action, label], i) => (
          <button
            key={action}
            disabled={!playing || (i < 2 && !g.open)}
            className={(i < 2 ? g.open && (g.selected < 0 ? 0 : 1) === i : g.pose === action) ? 'lit' : ''}
            onPointerDown={(e) => {
              if (e.isPrimary && !e.button) send(action);
            }}
            onClick={(e) => {
              if (!e.detail) send(action);
            }}
          >
            {label}
          </button>
        ))}
      </footer>
      {(!playing || paused) && (
        <div className="rf-scrim">
          <section className="rift-dock" role="dialog" aria-modal="true" aria-label="裂谷特快">
            {paused ? (
              <>
                <h2>休息站</h2>
                <button className="rf-start" onClick={() => pause(false)}>
                  繼續
                </button>
              </>
            ) : choose ? (
              <>
                <small>RIFT EXPRESS　／　1,260 m</small>
                <h2>裂谷特快</h2>
                <p>
                  每區首 95
                  公尺內選線。左線補一格車距，右線加速、通過障礙得雙倍分數。失誤扣一格，歸零就被追上。
                </p>
                <p>按方向鍵、滑動或點下方按鈕。看見「現在」就往上跳過斷橋、往下滑過閘門。</p>
                <button aria-pressed={g.mode === 'tour'} onClick={() => start('tour', false)}>
                  巡航　車距 3 格 · 12 道障礙
                </button>
                <button aria-pressed={g.mode === 'limit'} onClick={() => start('limit', false)}>
                  極限　車距 2 格 · 15 道障礙
                </button>
                <button className="rf-start" onClick={() => start(g.mode, true)}>
                  駛入琥珀港　→
                </button>
              </>
            ) : (
              <>
                <div className="club-report" />
                <h2>{g.phase === 'win' ? '抵達終點' : '列車追上了'}</h2>
                {g.phase === 'win' && (
                  <strong>
                    {'★'.repeat(g.stars)}
                    {'☆'.repeat(3 - g.stars)}
                  </strong>
                )}
                <p>
                  {g.mode === 'limit' ? '極限' : '巡航'} · {g.points} 分　最高 {best} 分
                </p>
                <p>
                  {Math.floor(g.metres)} m　完美 {g.perfect}　失誤 {g.hits}
                </p>
                <p>{g.routes.map((r) => (r === 1 ? '高速' : '修復')).join(' → ')}</p>
                <p>完成全程、零失誤、全選高速各一星。</p>
                <button className="rf-start" onClick={() => start(g.mode, true)}>
                  再試一次
                </button>
                <button onClick={() => start(g.mode, false)}>重選難度</button>
              </>
            )}
            <button onClick={exit}>返回主選單</button>
          </section>
        </div>
      )}
    </main>
  );
}
