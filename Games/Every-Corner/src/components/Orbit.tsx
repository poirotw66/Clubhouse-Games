import { useEffect, useRef, useState } from 'react';
import { dateKey } from '../game/daily';
import {
  buildOrbit,
  canVisit,
  ledger,
  mark,
  orbitKey,
  readChart,
  realms,
  starsFor,
  validate,
  type Chart,
  type Orbit,
} from '../game/orbit';
import {
  playCircuitExtend,
  playCircuitRetract,
  playFullGridDischarge,
  isAudioMuted,
  setAudioMuted,
} from '../game/circuitAudio';
import './orbit.css';

const rating = (stars = 0) => '★'.repeat(stars) + '☆'.repeat(3 - stars);
const load = () => {
  try {
    return readChart(localStorage.getItem(orbitKey));
  } catch {
    return {};
  }
};

function Horizon({ world }: { world: number }) {
  const [sky, haze, sun, far, ridge] = [
    ['#103769', '#65c9ca', '#ffe9ad', '#248390', '#104052'],
    ['#642857', '#eb8b64', '#ffea9d', '#a64943', '#4a2443'],
    ['#262063', '#7487cf', '#c6fcff', '#4874b6', '#17294f'],
  ][world];
  return (
    <svg
      aria-hidden="true"
      className="orbit-art"
      viewBox="0 0 540 160"
      preserveAspectRatio="xMaxYMid slice"
    >
      <defs>
        <linearGradient id={'horizon' + world} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor={sky} />
          <stop offset="1" stopColor={haze} />
        </linearGradient>
      </defs>
      <path fill={'url(#horizon' + world + ')'} d="M0 0h540v160H0z" />
      {Array.from({ length: 42 }, (_, i) => (
        <circle
          key={i}
          cx={(i * 167) % 540}
          cy={(i * i * 11) % 90}
          r={i % 4 === 1 ? 1.35 : 0.62}
          fill="#fff9"
        />
      ))}
      {world === 2 && (
        <path d="M219 -15Q360 123 499 -41L508 8Q373 127 219 4L263 51Q344 103 508 14" fill="#6fffd18c" />
      )}
      <circle cx="415" cy="73" r="56" fill={sun} opacity=".12" />
      <circle cx="415" cy="73" r="40" fill={sun} />
      <ellipse
        cx="415"
        cy="73"
        rx="71"
        ry="12"
        transform="rotate(-15 415 73)"
        fill="none"
        stroke={sun}
        strokeWidth="2"
      />
      {world === 0 ? (
        <>
          <path fill={far} d="M218 82 Q290 75 357 88 L308 119L282 116Z M386 123L524 97L478 155Z" />
          <path
            fill={ridge}
            d="M260 85L283 57L314 85M280 56V24H298L284 35L283 60 M445 116L446 56L462 26L476 57L480 115Z"
          />
          <path stroke={sun} strokeWidth="3" d="M454 67H466M454 79H466M455 91H467" />
          <path
            d="M250 29L259 33L266 27M229 40L237 45L245 39M353 61L361 65L369 59"
            stroke={ridge}
            strokeWidth="2"
            fill="none"
          />
        </>
      ) : world === 1 ? (
        <>
          <path fill={far} d="M246 127L315 44L385 134L412 98L449 144L509 47L554 144Z" />
          <path fill={ridge} d="M315 44L353 124L384 132ZM509 47L501 135L559 146Z" />
          <path
            fill={ridge}
            fillRule="evenodd"
            d="M383 155V87Q410 53 437 87V155ZM397 155V99Q410 72 423 99V155Z"
          />
          <path stroke={sun} strokeWidth="2" d="M387 84L410 68L434 84" />
        </>
      ) : (
        <>
          <path fill={far} d="M206 121L322 26L388 119L430 95L479 36L569 128Z" />
          <path
            fill="#e6f8ff"
            d="M274 65L322 26L350 66L326 56L314 76L303 56ZM453 68L479 36L513 70L478 56L467 69Z"
          />
          <path fill={ridge} d="M322 26L341 120L388 119ZM471 144L479 36L546 118Z" opacity=".55" />
        </>
      )}
      <path fill={ridge} d="M0 118Q132 79 283 130T550 90V169H0Z" />
      <path fill="#06122a" opacity=".65" d="M0 131Q84 162 230 133T540 143V161H0Z" />
    </svg>
  );
}

export function OrbitGate({ open }: { open: () => void }) {
  return (
    <button onClick={open} className="orbit-gate">
      <Horizon world={0} />
      <span>
        <small>STAR ATLAS　／　12</small>
        <b>星軌巡旅　→</b>三個世界 · 每日三關接力
      </span>
    </button>
  );
}

interface Stage {
  orbit: Orbit;
  index: number;
  day: string;
}

export function Atlas({ exit, today }: { exit: () => void; today: string }) {
  const [chart, setChart] = useState(load);
  const [stage, setStage] = useState<Stage | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const start = (index: number, day = '') => {
    if (!canVisit(chart, index, day)) return;
    const orbit = buildOrbit(day ? index : Math.floor(index / 4), day ? index : index % 4, day);
    setStage({ orbit, index, day });
    window.scrollTo(0, 0);
  };
  const win = (stage: Stage, stars: number) => {
    const next = ledger(chart, stage.index, stage.day, stars);
    setChart(next);
    try {
      localStorage.setItem(orbitKey, JSON.stringify(next));
    } catch {
      setUnavailable(true);
    }
  };
  const sum = (day: string) =>
    Array.from({ length: day ? 3 : 12 }, (_, i) => chart[mark(i, day)] || 0).reduce((a, b) => a + b, 0);
  const score = sum(today);
  return (
    <main className="atlas">
      {stage ? (
        <Flight
          key={stage.orbit.puzzle.seedCode}
          {...{ stage, win, start, chart, unavailable }}
          back={() => setStage(null)}
        />
      ) : (
        <section className="orbit-map">
          <header>
            <button onClick={exit}>← 主選單</button>
            <b>★ {sum('')} / 36</b>
          </header>
          <small>STAR ATLAS　／　12</small>
          <h1>星軌巡旅</h1>
          <p>從 1 依序走完所有數字，每格只能走一次。填滿整張圖再進終點。</p>
          {unavailable && <p role="status">瀏覽器無法儲存，目前只保留本頁進度。</p>}
          <section className="orbit-relay">
            <div>
              <h2>每日三關接力</h2>
              <p>
                {today} · {chart[mark(2, today)] ? '今日通關' : '依序挑戰三個世界'} · ★ {score}/9
              </p>
            </div>
            <div className="orbit-steps">
              {[0, 1, 2].map((i) => (
                <button
                  key={i}
                  aria-label={'每日第 ' + (i + 1) + ' 關'}
                  disabled={!canVisit(chart, i, today)}
                  onClick={() => start(i, today)}
                >
                  0{i + 1}
                  <span>{rating(chart[mark(i, today)])}</span>
                </button>
              ))}
            </div>
          </section>
          {realms.map((realm, w) => (
            <section className="orbit-world" key={realm.tag}>
              <Horizon world={w} />
              <div>
                <small>
                  0{w + 1}　／　{realm.tag}
                </small>
                <h2>{realm.name}</h2>
                <p>{realm.hint}</p>
              </div>
              <div className="orbit-steps">
                {realm.stages.map((title, i) => {
                  const index = w * 4 + i;
                  return (
                    <button
                      key={title}
                      aria-label={realm.name + ' ' + title}
                      disabled={!canVisit(chart, index, '')}
                      onClick={() => start(index)}
                    >
                      {title}
                      <span>{rating(chart[mark(index, '')])}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </section>
      )}
    </main>
  );
}

interface FlightProps {
  stage: Stage;
  win: (stage: Stage, stars: number) => void;
  start: (index: number, day: string) => void;
  chart: Chart;
  unavailable: boolean;
  back: () => void;
}

function Flight({ stage, win, start, chart, unavailable, back }: FlightProps) {
  const { orbit, index, day } = stage;
  const { puzzle: p, world, wind, key, lock } = orbit;
  const realm = realms[world];
  const [path, setPath] = useState<number[]>([]);
  const line = useRef<number[]>([]);
  const [rewinds, setRewinds] = useState(0);
  const [hints, setHints] = useState(0);
  const [glow, setGlow] = useState(-1);
  const [notice, setNotice] = useState('');
  const [muted, setMuted] = useState(isAudioMuted);
  const done = path.length === p.solution.length;

  const n = p.size.cols;
  const x = (c: number) => (c % n) * 80 + 40,
    y = (c: number) => Math.floor(c / n) * 80 + 40;
  const drag = useRef<{ x: number; y: number; id: number } | null>(null);
  const stars = starsFor(hints, rewinds);
  const update = (next: number[]) => {
    const old = line.current;
    line.current = next;
    setPath(next);
    setGlow(-1);
    setNotice('');
    if (next.length < old.length) {
      setRewinds((v) => v + 1);
      playCircuitRetract();
    } else if (next.length === p.solution.length) {
      win(stage, stars);
      playFullGridDischarge();
    } else if (next.length) playCircuitExtend(next.length, !!p.checkpoints[next[next.length - 1]]);
  };
  const move = (cell: number, tap = false) => {
    const current = line.current;
    if (current.length === p.solution.length || cell === current.at(-1) || cell < 0 || cell >= n * n)
      return;
    const prev = current.indexOf(cell);
    if (prev >= 0) {
      if (tap || prev === current.length - 2) update(current.slice(0, prev + 1));
      return;
    }
    const next = [...current, cell];
    const result = validate(orbit, next);
    if (result.message) {
      setNotice(result.message);
      return;
    }
    update(next);
  };
  const hint = () => {
    const current = line.current;
    const i = current.findIndex((c, i) => c !== p.solution[i]);
    setHints((v) => v + 1);
    if (i >= 0) update(current.slice(0, i));
    setGlow(p.solution[i >= 0 ? i : current.length]);
    setNotice(i >= 0 ? '已退到岔路，接著走亮格。' : '下一步在金色方框內。');
  };
  const undo = () => {
    if (line.current.length) update(line.current.slice(0, -1));
  };
  useEffect(() => {
    if (done) return;
    const keydown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const offset: Record<string, number> = { ArrowUp: -n, ArrowDown: n, ArrowLeft: -1, ArrowRight: 1 };
      if (e.code in offset) {
        e.preventDefault();
        const last = line.current.at(-1);
        move(last === undefined ? p.solution[0] : last + offset[e.code]);
      } else if (e.code === 'Backspace' || e.code === 'KeyZ') {
        e.preventDefault();
        undo();
      } else if (e.code === 'KeyH' && !e.repeat) hint();
    };
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  });
  const point = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - box.left) * n) / box.width,
      y: ((e.clientY - box.top) * n) / box.height,
      id: e.pointerId,
    };
  };
  const visit = (x: number, y: number, tap = false) => {
    if (x >= 0 && y >= 0 && x < n && y < n) move(Math.floor(y) * n + Math.floor(x), tap);
  };
  const final = index === (day ? 2 : 11);
  const next = path.reduce((count, c) => count + Number(!!p.checkpoints[c]), 1);
  const title = day ? '每日接力 ' + (index + 1) + ' / 3' : realm.stages[index % 4];
  const restart = () => {
    setPath([]);
    line.current = [];
    setHints(0);
    setRewinds(0);
    setGlow(-1);
    setNotice('');
    drag.current = null;
  };
  return (
    <section className={'orbit-flight realm-' + world}>
      <header inert={done}>
        <button onClick={back}>← 星圖</button>
        <span>{title}</span>
        <button
          onClick={() => {
            setAudioMuted(!muted);
            setMuted(!muted);
          }}
        >
          {muted ? '開聲音' : '靜音'}
        </button>
      </header>
      <div className="orbit-field" inert={done}>
        <div className="orbit-notes">
          <div className="orbit-scene">
            <Horizon world={world} />
            <h2>{realm.name}</h2>
          </div>
          <p>{realm.hint}</p>
          <div className="orbit-read">
            <span>
              已走 {path.length} / {p.solution.length}
            </span>
            <b>{done ? '完整連線' : '下一站 ' + next}</b>
          </div>
          <div className="orbit-earned">
            {rating(stars)}{' '}
            <span>
              提示 {hints} · 回退 {rewinds}
            </span>
          </div>
          <p className="orbit-bonus">完成得一星，不用提示再得一星，全程不回退可拿三星。</p>
        </div>
        <svg
          className="orbit-grid"
          viewBox={'0 0 ' + n * 80 + ' ' + n * 80}
          role="img"
          aria-label={n + ' 乘 ' + n + ' 星圖，已走 ' + path.length + ' 格'}
          onPointerDown={(e) => {
            if (!e.isPrimary || done) return;
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            const a = (drag.current = point(e));
            visit(a.x, a.y, true);
          }}
          onPointerMove={(e) => {
            const a = drag.current;
            if (!a || a.id !== e.pointerId || done) return;
            const b = point(e);
            const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * 4);
            for (let i = 1; i <= steps; i++)
              visit(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps);
            drag.current = b;
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
        >
          {Array.from({ length: n * n }, (_, c) => (
            <g key={c}>
              <rect
                x={x(c) - 37}
                y={y(c) - 37}
                width={74}
                height={74}
                rx="13"
                fill={path.includes(c) ? 'var(--used)' : '#192b49'}
                stroke={glow === c ? '#ffd274' : '#58759755'}
                strokeWidth={glow === c ? 5 : 1.6}
              />
              <circle cx={x(c)} cy={y(c)} r="3" fill="#83acae99" />
            </g>
          ))}
          <polyline
            fill="none"
            stroke="var(--ink)"
            points={path.map((c) => x(c) + ',' + y(c)).join(' ')}
            strokeWidth="12"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {p.walls.map((w) => {
            const [a, b] = w.split(':').map(Number);
            const dx = (y(a) - y(b)) * 0.43,
              dy = (x(a) - x(b)) * 0.43;
            const mx = (x(a) + x(b)) / 2,
              my = (y(a) + y(b)) / 2;
            return (
              <line
                key={w}
                x1={mx + dx}
                x2={mx - dx}
                y1={my + dy}
                y2={my - dy}
                strokeWidth="8"
                strokeLinecap="round"
                stroke="#ff7b86"
              />
            );
          })}
          {Object.entries(wind).map(([cell, to]) => {
            const c = Number(cell);
            return (
              <g
                key={cell}
                transform={
                  'translate(' +
                  x(c) +
                  ' ' +
                  y(c) +
                  ') rotate(' +
                  (Math.atan2(y(to) - y(c), x(to) - x(c)) * 180) / Math.PI +
                  ')'
                }
              >
                <circle r="21" fill="#093b4e" stroke="#80ebf7" strokeWidth="2" />
                <path
                  d="M-11 0H10M0 -10L10 0L0 10"
                  stroke="#cbffff"
                  strokeWidth="5"
                  fill="none"
                  strokeLinecap="round"
                />
              </g>
            );
          })}
          {world !== 0 && (
            <>
              <g
                transform={'translate(' + x(key) + ' ' + y(key) + ')'}
                stroke="#ffda78"
                strokeWidth="5"
                fill="#63391b"
              >
                <circle cx="-9" cy="-8" r="10" />
                <path d="M-3 -1L16 18M8 11L14 5M14 16L20 10" />
              </g>
              <g
                transform={'translate(' + x(lock) + ' ' + y(lock) + ')'}
                stroke="#ffda78"
                strokeWidth="5"
                fill="#63391b"
              >
                <path
                  d={path.includes(key) ? 'M-10 1V-10Q-10 -29 12 -15' : 'M-10 1V-10Q0 -31 10 -10V1'}
                  fill="none"
                />
                <rect
                  x="-15"
                  y="-2"
                  width="30"
                  height="20"
                  rx="4"
                  fill={path.includes(key) ? '#5edfc9' : '#63391b'}
                />
              </g>
            </>
          )}
          {Object.entries(p.waypoints || {}).map(([c, kind]) => (
            <path
              key={c}
              transform={'translate(' + x(+c) + ' ' + y(+c) + ')'}
              d={kind === 'turn' ? 'M0 -17L17 0L0 17L-17 0Z' : 'M-17 -7H17M-17 7H17'}
              fill="#462c6c"
              stroke="#e6afff"
              strokeWidth="6"
            />
          ))}
          {Object.entries(p.checkpoints).map(([c, no]) => (
            <g key={c} transform={'translate(' + x(+c) + ' ' + y(+c) + ')'}>
              <circle
                r="24"
                fill={no === next ? '#ffdf86' : path.includes(+c) ? 'var(--ink)' : '#0a192e'}
                stroke={no === next ? '#ffefc1' : 'var(--ink)'}
                strokeWidth="3"
              />
              <text
                y="10"
                textAnchor="middle"
                fontSize="29"
                fontWeight="900"
                fill={no <= next ? '#081528' : '#ffffff'}
              >
                {no}
              </text>
            </g>
          ))}
          {!!path.length && (
            <circle
              cx={x(path.at(-1)!)}
              cy={y(path.at(-1)!)}
              r="31"
              stroke="white"
              strokeWidth="3"
              fill="none"
            />
          )}
        </svg>
        <div className="orbit-tools">
          <p role="status">
            {notice ||
              (!path.length
                ? '從 1 拖曳或點格，填滿星圖再進終點。'
                : '點已走過的格子可回退，紅牆不可穿越。')}
          </p>
          <div>
            <button onClick={undo} disabled={!path.length}>
              回退
            </button>
            <button onClick={restart}>重新畫</button>
            <button onClick={hint}>提示</button>
          </div>
        </div>
      </div>
      {done && (
        <div className="orbit-veil">
          <article role="dialog" aria-modal="true">
            <div className="club-report" aria-hidden="true" />
            <small>
              {realm.name}　／　{title}
            </small>
            <h2>{final ? (day ? '今日三關接力完成' : '極光冰原通關') : '星軌接通！'}</h2>
            <strong>{rating(stars)}</strong>
            <p>
              提示 {hints} 次 · 回退 {rewinds} 次 · 本關最佳 {chart[mark(index, day)]} 星
            </p>
            {day && (
              <p>
                {day}　接力累計 {[0, 1, 2].reduce((s, i) => s + (chart[mark(i, day)] || 0), 0)} / 9 星
              </p>
            )}
            {unavailable && <p>無法儲存進度。</p>}
            {!final && (
              <button autoFocus onClick={() => start(index + 1, day)}>
                前往下一關 →
              </button>
            )}
            <button onClick={restart}>再挑戰</button>
            <button onClick={back}>返回星圖</button>
          </article>
        </div>
      )}
    </section>
  );
}
