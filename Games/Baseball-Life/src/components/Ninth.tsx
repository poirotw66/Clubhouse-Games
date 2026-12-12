import { useEffect, useRef, useState } from 'react';
import { beginNinth, effects, goals, memories, nextNinth, readNinth, talents, zone } from '../game/ninth';
import type { NinthAction } from '../game/ninth';
import {
  isAudioMuted,
  playBatCrack,
  playHeartbeat,
  playMittCatch,
  playStadiumRoar,
  toggleAudioMuted,
} from '../game/baseballAudio';
import './ninth.css';

const key = 'clubhouse:baseball-life:ninth:v1';
const imageRoot = import.meta.env.BASE_URL;
const coach = ['nurture', 'strict', 'tactician'];

function contactYield(round: number, team: number) {
  const low = Math.min(round + 1, 1 + team);
  const high = Math.min(round + 1, 2 + team);
  return '送回 ' + (low === high ? low : low + ' 至 ' + high) + ' 分';
}

function Grandstand({ round }: { round: number }) {
  const color = ['#ffb265', '#f58a88', '#82adff'][round];
  return (
    <svg className="ninth-sky" viewBox="0 0 680 470" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="ninth-dusk" x2="0" y2="1">
          <stop stopColor="#071528" />
          <stop offset=".38" stopColor={color} />
          <stop offset=".75" stopColor="#0f2b3a" />
        </linearGradient>
        <pattern id="ninth-fans" width="52" height="20" patternUnits="userSpaceOnUse">
          <rect width="52" height="20" fill="#162943" />
          {[
            '#eb6b47',
            '#eee0a1',
            '#62bdea',
            '#cfcedf',
            '#365279',
            '#6b85a8',
            '#607699',
            '#fbae93',
            '#365279',
            '#de6676',
            '#607699',
            '#f1d396',
          ].map((c, i) => (
            <circle key={i} r="2.6" cx={4 + (i % 6) * 8.6 + (i > 5 ? 2 : 0)} cy={i > 5 ? 14 : 5} fill={c} />
          ))}
          <path d="M0 19H52" stroke="#8cb6d5" opacity=".42" />
        </pattern>
        <pattern id="ninth-lights" width="10" height="9" patternUnits="userSpaceOnUse">
          <circle cx="4" cy="4" r="3.4" fill="#fffde3" />
        </pattern>
        <radialGradient id="ninth-halo">
          <stop stopColor="white" stopOpacity=".7" />
          <stop offset="1" stopColor="#cff8ff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path fill="url(#ninth-dusk)" d="M0 0H680V470H0Z" />
      <circle cx="480" cy="149" r="38" fill="#fff7d9" opacity=".8" />
      {Array.from({ length: 26 }, (_, i) => (
        <g key={i} transform={'translate(' + i * 28 + ' ' + (120 + ((i * 41 + round * 19) % 80)) + ')'}>
          <rect width={26 + (i % 3) * 3} height="130" fill={i % 2 ? '#33425a' : '#3b4c61'} />
          <rect x="6" y="8" width="13" height="3" fill="#ffdb84" />
          <rect x="6" y="17" width="8" height="3" fill="#ffe2aa" />
        </g>
      ))}
      {[0, 1].map((i) => (
        <g key={i} transform={i ? 'translate(680 0) scale(-1 1)' : undefined}>
          <path d="M82 94V200" stroke="#172b41" strokeWidth="9" />
          <path d="M35 80H125L386 345Z" fill="#eeffff" opacity=".17" />
          <rect
            x="34"
            y="75"
            width="96"
            height="31"
            fill="url(#ninth-lights)"
            stroke="#2d4d67"
            strokeWidth="4"
            rx="3"
          />
          <circle cx="81" cy="88" r="102" fill="url(#ninth-halo)" className="ninth-glare" />
        </g>
      ))}
      <path d="M0 139Q340 260 680 139V470H0Z" fill="url(#ninth-fans)" stroke="#b8ccdb" strokeWidth="9" />
      <path d="M0 183Q340 304 680 183" stroke="#1e3d57" strokeWidth="10" fill="none" />
      <path d="M0 245Q340 366 680 245V470H0Z" fill="#075b53" stroke="#f5be76" strokeWidth="9" />
      <path d="M0 302Q340 430 680 302V470H0Z" fill="#1d715a" />
    </svg>
  );
}

function Park({ inning, bases }: { inning: number; bases: number }) {
  const path = ['', 'M180 188 Q 70 73 87 89', 'M180 188 Q 291 7 303 84', '', 'M180 188 Q 160 91 225 8'][bases];
  return (
    <svg className="ninth-diamond" viewBox="0 0 360 218" aria-label={goals[inning]} role="img">
      <defs>
        <pattern
          id="ninth-grass"
          width="28"
          height="28"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-30)"
        >
          <rect width="28" height="28" fill="#26796b" />
          <rect width="14" height="28" fill="#226f61" />
        </pattern>
      </defs>
      <path d="M180 188L36 81Q180 -45 324 81Z" stroke="#eab276" strokeWidth="8" fill="url(#ninth-grass)" />
      <path d="M180 188L93 123Q180 31 267 123Z" fill="#c1764c" />
      <path d="M180 179L119 134 180 89 241 134Z" fill="url(#ninth-grass)" />
      <path d="M25 73L180 188 335 73M108 134L180 81 252 134" fill="none" stroke="#fff3df" strokeWidth="2" />
      <ellipse cx="180" cy="134" rx="13" ry="8" fill="#d99268" />
      <path d="M174 183h12v7l-6 5-6-5Z" fill="white" />
      {[
        [108, 134],
        [180, 81],
        [252, 134],
      ].map(([x, y], i) => (
        <g key={i} transform={'translate(' + x + ' ' + y + ')'}>
          <path
            d="M0 -8L11 0 0 8 -11 0Z"
            stroke="#fff"
            strokeWidth="2"
            fill={i <= inning ? '#ffc747' : '#324750'}
          />
          {i <= inning && <circle cy="-14" r="6" stroke="#23202e" strokeWidth="2" fill="#ffd762" />}
        </g>
      ))}
      {[
        [180, 132],
        [131, 103],
        [223, 102],
        [72, 77],
        [180, 41],
        [283, 80],
      ].map(([x, y]) => (
        <circle key={x + '-' + y} cx={x} cy={y} r="4.5" fill="#ef6d57" stroke="#ffe7bc" strokeWidth="1.8" />
      ))}
      {path && (
        <>
          <path d={path} fill="none" stroke="#fff9b2" strokeWidth="3" pathLength="1" className="ninth-ball" />
          <circle
            r="6"
            fill="#fff"
            cx={bases === 1 ? 87 : bases === 2 ? 303 : 225}
            cy={bases === 1 ? 89 : bases === 2 ? 84 : 8}
          />
        </>
      )}
    </svg>
  );
}

export default function Ninth({ onLeave }: { onLeave: () => void }) {
  const [actions, setActions] = useState<NinthAction[]>(() => {
    try {
      return readNinth(localStorage.getItem(key));
    } catch {
      return [];
    }
  });
  const [muted, setMuted] = useState(isAudioMuted);
  const [unsaved, setUnsaved] = useState(false);
  const [power, setPower] = useState(false);
  const [last, setLast] = useState('揮空！');
  const returning = useRef(false);
  const needle = useRef<HTMLSpanElement>(null);
  const position = useRef(0);
  const state = actions.reduce(nextNinth, beginNinth());
  const { round, history, stage, strikes, talent } = state;
  const memory = memories[round];
  const result = history[round];
  const { radius, center, duration } = zone(state, power);
  const wins = history.filter((entry) => entry.win).length;
  const runs = history.reduce((total, entry) => total + entry.runs, 0);
  const home = memory.score + (result?.runs ?? 0);
  const away = memory.score + round;
  const final = stage === 'finish';
  const batting = stage === 'box';

  useEffect(() => {
    if (!batting) return;
    let loop = 0;
    const start = performance.now();
    const tick = (time: number) => {
      const t = (Math.max(0, time - start) / duration) % 2;
      returning.current = t > 1;
      position.current = (1 - Math.abs(1 - t)) * 100;
      if (needle.current) needle.current.style.left = position.current + '%';
      loop = requestAnimationFrame(tick);
    };
    tick(start);
    return () => cancelAnimationFrame(loop);
  }, [duration, batting]);

  function save(next: NinthAction[]) {
    setActions(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setUnsaved(false);
    } catch {
      setUnsaved(true);
    }
  }
  function act(action: NinthAction) {
    const next = nextNinth(state, action);
    if (next === state) return;
    if (typeof action === 'object') {
      setLast(action.position < center !== returning.current ? '太早了！' : '慢了一步！');
      const result = next.history[round];
      if (result?.hits) {
        playBatCrack(result.hits === 1 ? 'solid' : 'sweet');
        if (result.win) playStadiumRoar(1.2);
      } else playMittCatch();
    } else {
      setLast('揮空！');
      setPower(false);
      if (typeof action === 'number') playHeartbeat();
    }
    save([...actions, action]);
  }
  function hit() {
    if (batting) act({ power, position: position.current });
  }
  useEffect(() => {
    function handle(e: KeyboardEvent) {
      if (e.metaKey || e.altKey || e.ctrlKey) return;
      if (e.repeat) {
        if ([' ', 'Enter'].includes(e.key)) e.preventDefault();
        return;
      }
      if (e.key === 'Escape') onLeave();
      else if (stage === 'story' && /^[123]$/.test(e.key)) act(Number(e.key) - 1);
      else if (batting && /^[12]$/.test(e.key)) setPower(e.key === '2');
      else if (e.key === ' ' || e.key === 'Enter') {
        if (
          e.target instanceof HTMLButtonElement &&
          !e.target.matches('.ninth-swing') &&
          !(e.key === ' ' && e.target.matches('.ninth-plan button'))
        )
          return;
        if (batting) hit();
        else if (stage === 'recap') act('next');
        else return;
      } else return;
      e.preventDefault();
    }
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  });

  return (
    <main className="ninth-stage">
      <div className="ninth-shell">
        <header>
          <div>
            <small>BASEBALL LIFE　/　09</small>
            <h1>逆轉九局</h1>
          </div>
          <button onClick={() => setMuted(toggleAudioMuted())}>{muted ? '開啟音效' : '靜音'}</button>
        </header>
        <ol className="ninth-ages">
          {memories.map((m, i) => (
            <li key={i} aria-current={round === i && !final ? 'step' : undefined}>
              {m.age} 歲　{m.cup}
              <b>{history[i] ? (history[i].win ? '★' : '—') : ''}</b>
            </li>
          ))}
        </ol>
        <div className="ninth-card">
          <section className="ninth-park">
            <Grandstand round={round} />
            {stage === 'story' || final ? (
              <div className="ninth-banner">
                <small>{final ? 'CAREER RECORD' : 'CHAPTER　0' + (round + 1)}</small>
                <h2>{final ? wins + ' 次再見安打' : memory.title}</h2>
              </div>
            ) : (
              <>
                <div className="ninth-score">
                  <span>{memory.rival}</span>
                  <b>
                    {away} <em>：</em> {home}
                  </b>
                  <span>{memory.team}</span>
                </div>
                <Park inning={round} bases={result?.hits ?? 0} />
                <div className="ninth-status">
                  <span>{memory.venue}</span>
                  {result ? result.label : '九局下・兩出局・' + goals[round]}
                </div>
              </>
            )}
          </section>
          <section className="ninth-call">
            <div className="ninth-stats">
              {talents.map((label, i) => (
                <span key={label}>
                  {label} <b>＋{talent[i]}</b>
                </span>
              ))}
            </div>
            {stage === 'story' && (
              <>
                <div className="ninth-coach">
                  <img src={imageRoot + 'coaches/coach-' + coach[round] + '.jpg'} alt="" />
                  <p>{memory.story}</p>
                </div>
                <p className="ninth-hint">選一項帶進打席，能力保留至生涯結束。</p>
                {memory.choices.map((choice, i) => (
                  <button key={choice} className="ninth-choice" onClick={() => act(i)}>
                    <b>{i + 1}</b>
                    <span>
                      {choice}
                      <small>
                        {talents[i]} ＋1　{effects[i]}
                      </small>
                    </span>
                  </button>
                ))}
              </>
            )}
            {batting && (
              <>
                <div className="ninth-pitch">
                  <h2>{memory.pitch}</h2>
                  <b>第 {strikes + 1} 球</b>
                </div>
                <p role="status">
                  {strikes ? last + '指針已減速。' : '選擇打法，白線進入金色區時揮棒。'}三振即出局。
                </p>
                <div className="ninth-plan">
                  {['巧打', '強振'].map((label, i) => (
                    <button key={label} aria-pressed={Number(power) === i} onClick={() => setPower(i === 1)}>
                      {i + 1}　{label}
                      <small>{i ? '命中即全壘打' : contactYield(round, talent[2])}</small>
                    </button>
                  ))}
                </div>
                <div className="ninth-meter">
                  <i style={{ left: center - radius + '%', width: radius * 2 + '%' }}>{!power && <b />}</i>
                  <span ref={needle} />
                </div>
                <button type="button" className="ninth-swing" onClick={hit}>
                  揮棒　／　空白鍵
                </button>
                <p className="ninth-hint">搶下 {round + 1} 分逆轉。巧打命中亮區能多推進一壘。</p>
              </>
            )}
            {stage === 'recap' && (
              <>
                <small>
                  {memory.cup}　／　{goals[round]}
                </small>
                <h2>{result.win ? '再見' + result.label : result.label}！</h2>
                <p>
                  {result.runs} 分打點。
                  {result.win
                    ? [
                        '球棒還在地上滾，學長們就先把你抬了起來。',
                        '全場起立，球探在你的背號旁畫上一顆星。',
                        '隊友從一壘一路狂奔，整座巨蛋都在喊你的名字。',
                      ][round]
                    : result.hits
                      ? home === away
                        ? '追平！延長賽由隊友接手。'
                        : '追分未果，後續打者出局。'
                      : '比賽結束。下一場試試把專注留給決勝球。'}
                </p>
                <button className="ninth-swing" onClick={() => act('next')}>
                  {round === 2 ? '查看生涯戰報' : '前往 ' + memories[round + 1].age + ' 歲'} →
                </button>
              </>
            )}
            {final && (
              <>
                <div className="club-report" aria-hidden="true" />
                <h2>
                  {['重新出發', '關鍵代打', '逆轉專家', '九局傳奇'][wins]}　{runs} 打點
                </h2>
                {history.map((h, i) => (
                  <p key={i}>
                    {memories[i].age} 歲　{talents[h.training]}　{h.label}　{h.runs} 分
                  </p>
                ))}
                <button className="ninth-swing" onClick={() => save([])}>
                  再走一次
                </button>
                <button onClick={onLeave}>回到主選單</button>
              </>
            )}
          </section>
        </div>
        <footer>{unsaved ? '無法寫入本機，進度只保留到離開畫面。' : '本機自動保存　／　與原生涯存檔分開'}</footer>
      </div>
    </main>
  );
}
