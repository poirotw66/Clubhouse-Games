import { useEffect, useRef, useState } from 'react';
import * as audio from '../audio';
import {
  allotment,
  blessings,
  choose,
  goal,
  multiplier,
  sail,
  settling,
  SHOALS,
  timing,
  voyage,
} from '../game/regatta';
import { paint } from './reef';
import './festival.css';

const recordKey = 'coin-cascade:festival:v1';
function bestScore() {
  try {
    const n = Number(localStorage.getItem(recordKey));
    return Number.isSafeInteger(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

function Kraken() {
  return (
    <svg className="sea-monster" viewBox="0 0 480 140" aria-hidden="true">
      <defs>
        <linearGradient id="squid" x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="#ffbe7a" />
          <stop offset=".42" stopColor="#ec6361" />
          <stop offset=".85" stopColor="#802858" />
        </linearGradient>
        <path
          id="tentacle"
          d="M205 106 Q156 127 130 72 C95 0 23 40 49 79 C65 102 93 85 81 70 C87 94 43 75 63 57 Q89 40 111 84 Q141 147 221 128 M189 123 C126 122 162 58 124 35 Q144 42 143 73 Q149 96 185 83 M127 131 Q77 84 42 101 Q4 105 18 57 Q-22 137 56 126 L85 137Z"
        />
      </defs>
      <g fill="url(#squid)" stroke="#451740" strokeWidth="3">
        <use href="#tentacle" />
        <use href="#tentacle" transform="translate(480) scale(-1 1)" />
        <path d="M184 113Q153 12 240 12Q327 12 296 113L302 145H178Z" />
        <path d="M204 39L195 8L221 21L240 1L259 21L285 8L276 39Z" fill="#ffd882" />
      </g>
      {[-1, 1].map((d) => (
        <g key={d} transform={'translate(240 84) scale(' + d + ' 1)'}>
          <path d="M8 7L49 -12 Q45 33 8 7Z" fill="#ffefbd" stroke="#411735" strokeWidth="5" />
          <ellipse cx="28" cy="6" rx="5" ry="9" fill="#201632" />
          {[0, 1, 2, 3].map((i) => (
            <circle key={i} cx={92 + i * 8} cy={108 - i * 8 - 84} r="3" fill="#ffbf84" />
          ))}
        </g>
      ))}
      <path d="M230 102L240 123L250 102L240 98Z" fill="#ffcc70" />
    </svg>
  );
}

export function FestivalGate({ open }: { open: () => void }) {
  return (
    <button className="festival-gate" onClick={open}>
      <Kraken />
      <span>
        海神祭 <small>限投 24 枚 · 選祝福，搶亮槽</small>
      </span>
      <b>→</b>
    </button>
  );
}

export function Festival({ exit }: { exit: () => void }) {
  const [view, setView] = useState(voyage);
  const state = useRef(view);
  const board = useRef<HTMLCanvasElement>(null);
  const aim = useRef(210),
    pending = useRef(false),
    held = useRef(false);
  const [pause, setPause] = useState(false);
  const [muted, setMuted] = useState(audio.isMuted);
  const [best, setBest] = useState(bestScore);
  const [saved, setSaved] = useState(true);
  const stage = view.choice.length;
  const done = view.phase === 'done';
  const overlay = pause || view.phase !== 'sail';
  const focusGame = () => board.current?.focus({ preventScroll: true });
  useEffect(() => {
    if (!overlay) focusGame();
  }, [overlay]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  useEffect(() => {
    if (overlay) {
      held.current = pending.current = false;
      return;
    }
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let raf = 0,
      acc = 0,
      last = performance.now();
    const frame = (now: number) => {
      acc += Math.min(100, now - last);
      last = now;
      while (acc >= 1000 / 60 && state.current.phase === 'sail') {
        acc -= 1000 / 60;
        const old = state.current;
        const drop = (held.current || pending.current) && !old.run.cooldown;
        if (drop) pending.current = false;
        const v = (state.current = sail(old, drop ? aim.current : undefined));
        if (v.run.creditsSpent !== old.run.creditsSpent) audio.playDrop();
        if (v.run.events.cascadeFinalized) audio.playCascade(v.run.events.cascadeFinalized);
        else if (v.score !== old.score) audio.playCoinFall(v.run.events.fallen.length);
        if (v.phase === 'done') {
          if (v.score >= goal) audio.playJackpot();
          setBest((prev) => Math.max(prev, v.score));
          try {
            localStorage.setItem(recordKey, String(Math.max(bestScore(), v.score)));
          } catch {
            setSaved(false);
          }
        }
        if (v.phase !== 'sail' || v.run.tick % 4 === 0 || v.score !== old.score || drop) setView(v);
      }
      if (board.current) paint(board.current, state.current, aim.current, motion.matches);
      if (state.current.phase === 'sail') raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const stop = () => {
      if (state.current.phase === 'sail') setPause(true);
    };
    const key = (e: KeyboardEvent) => {
      if (!e.repeat && (e.key === 'Escape' || e.code === 'KeyP')) stop();
      if (e.target instanceof HTMLButtonElement || e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
        e.preventDefault();
        aim.current = Math.max(13, Math.min(407, aim.current + (e.code === 'ArrowLeft' ? -14 : 14)));
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) pending.current = held.current = true;
      }
    };
    const release = (e: KeyboardEvent) => {
      if (e.code === 'Space') held.current = false;
    };
    const visibility = () => {
      if (document.hidden) stop();
    };
    window.addEventListener('blur', stop);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('keydown', key);
    window.addEventListener('keyup', release);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('blur', stop);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', release);
    };
  }, [overlay]);

  const point = (clientX: number) => {
    const box = board.current!.getBoundingClientRect();
    aim.current = Math.max(13, Math.min(407, ((clientX - box.left) * 420) / box.width));
  };
  const retry = () => {
    state.current = voyage();
    setView(state.current);
    setPause(false);
    aim.current = 210;
    focusGame();
  };
  const select = (index: 0 | 1) => {
    state.current = choose(state.current, index);
    setView(state.current);
    audio.playBonus();
    focusGame();
  };
  return (
    <main className="festival">
      <section className="reef-cabinet" inert={overlay}>
        <header>
          <div>
            <small>TRIDENT　／　0{stage + 1}</small>
            <h1>
              海神祭 <em>{SHOALS[stage]}</em>
            </h1>
          </div>
          <button
            onClick={() => {
              audio.setMuted(!muted);
              setMuted(!muted);
              focusGame();
            }}
          >
            {muted ? '開聲音' : '靜音'}
          </button>
          <button onClick={() => setPause(true)} disabled={overlay}>
            暫停
          </button>
        </header>
        <div className="reef-deck">
          <div className="reef-table">
            <Kraken />
            <canvas
              ref={board}
              width={840}
              height={780}
              tabIndex={0}
              aria-label="海神祭推幣台，點擊投幣或用方向鍵瞄準、空白鍵投幣"
              onPointerDown={(e) => {
                if (!overlay && e.isPrimary && !settling(state.current)) {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  point(e.clientX);
                  pending.current = held.current = true;
                }
              }}
              onPointerMove={(e) => {
                if (e.isPrimary) point(e.clientX);
              }}
              onLostPointerCapture={() => {
                held.current = false;
              }}
              onPointerCancel={() => {
                pending.current = held.current = false;
              }}
              onPointerUp={() => {
                held.current = false;
              }}
            />
          </div>
          <aside>
            <div className="reef-read">
              <div>
                <span>航程得分</span>
                <strong>{view.score.toLocaleString('en')}</strong>
                <small>目標 {goal.toLocaleString('en')}</small>
              </div>
              <div>
                <span>本站餘幣</span>
                <strong>{allotment * (stage + 1) - view.run.creditsSpent}</strong>
                <small>共剩 {view.run.creditsRemaining} 枚</small>
              </div>
              <div>
                <span>{view.streak} 連鎖</span>
                <strong>×{multiplier(view)}</strong>
                <small>亮槽 {view.hits} 枚</small>
              </div>
            </div>
            <div className="reef-meter">
              <i style={{ width: Math.min(100, (100 * view.score) / goal) + '%' }} />
            </div>
            <h2>海神祝福</h2>
            <p>
              {view.choice.map((card, i) => blessings[i][card].name).join(' ＋ ') ||
                '每投完 8 枚，選一次祝福，共兩次。'}
            </p>
            <p>一般幣 10 分，皇冠幣 50 分。同一推程掉落 3 枚以上，每枚另加 30 分。</p>
            <button
              className="cast"
              disabled={overlay || settling(view)}
              onClick={() => {
                pending.current = true;
                focusGame();
              }}
            >
              {settling(view)
                ? '等待潮水退去…'
                : timing(view.run)
                  ? '滿潮！投出強浪'
                  : '投幣　·　空白鍵'}
            </button>
            <small>按住檯面連投，拖曳或 ← → 瞄準。推板亮起時浪更強。</small>
            <p>最高 {best.toLocaleString('en')} 分</p>
          </aside>
        </div>
      </section>
      {overlay && (
        <div className="reef-veil">
          <article role="dialog" aria-modal="true">
            {done && <div className="club-report" aria-hidden="true" />}
            <small>TRIDENT　／　{SHOALS[stage]}</small>
            <h2>
              {done ? (view.score >= goal ? '奪回海神冠' : '航程結束') : pause ? '暫停航程' : '海神獻禮'}
            </h2>
            <p>
              {view.score} / {goal} 分 · 最長 {view.longest} 連鎖 · 亮槽 {view.hits} 枚
            </p>
            {done && (
              <p>
                最佳 {best} 分　
                {!saved
                  ? '無法寫入紀錄。'
                  : view.score < goal
                    ? '瞄準亮槽，在推板亮起時投幣。'
                    : '三站全數完成！'}
              </p>
            )}
            {view.phase === 'event' ? (
              <>
                <p>下一站 {SHOALS[stage + 1]}，選一種祝福帶到終點。</p>
                {blessings[stage].map((b, i) => (
                  <button
                    autoFocus={i === 0}
                    key={b.name}
                    className="blessing"
                    onClick={() => select(i === 0 ? 0 : 1)}
                  >
                    {b.name}
                    <span>{b.detail}</span>
                  </button>
                ))}
              </>
            ) : (
              <button
                autoFocus
                className="cast"
                onClick={() => {
                  if (done) retry();
                  else {
                    setPause(false);
                    focusGame();
                  }
                }}
              >
                {done ? '再航一次' : '繼續'}
              </button>
            )}
            <button onClick={exit}>返回主選單</button>
          </article>
        </div>
      )}
    </main>
  );
}
