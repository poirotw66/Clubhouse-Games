import { useEffect, useState } from 'react';
import { playCard, playGoal, playLose, playWin } from '@clubhouse/shared/synthAudio';
import { CLUBS } from '../game/config';
import {
  balance,
  budget,
  classes,
  firstWinter,
  lineup,
  manage,
  needs,
  plans,
  quote,
  readWinter,
  rivals,
  roles,
  strength,
  targets,
  targetsByClub,
} from '../game/winter';
import type { Contract } from '../game/winter';
import { clubCrestUrl } from '../utils/assetUrl';
import './winter.css';

const key = 'clubhouse:dynasty:winter:v1';
const names = { draft: '選秀', trade: '交易', plan: '經營', review: '揭曉', end: '戰報' };
const change = (n: number) => (n > 0 ? '+' + n : String(n));
const badge = (id: string) => clubCrestUrl(id, 'svg');

function Jersey({ player }: { player: Contract }) {
  return (
    <svg
      className="winter-jersey"
      viewBox="0 0 96 90"
      aria-hidden="true"
      style={{ color: ['#27abb8', '#e5aa4d', '#9782e4'][player.role] }}
    >
      <path
        fill="currentColor"
        stroke="#fff9"
        strokeWidth="2"
        d="M32 7L16 14 3 37 19 45 25 35V81Q48 87 71 81V35L77 45 93 37 80 14 64 7Q48 14 32 7Z"
      />
      <path d="M32 7Q48 36 64 7Q48 14 32 7Z" fill="#062230" />
      <path
        d="M5 33L21 41M75 41L91 33M25 76Q48 82 71 76M32 7Q48 36 64 7"
        fill="none"
        stroke="white"
        strokeWidth="3"
      />
      <path d="M27 36V78L34 80V24Z" fill="#041b2e18" />
      <text x="48" y="60" textAnchor="middle" fontSize="32" fontFamily="system-ui" fontWeight="900" fill="#041a28">
        {player.rating}
      </text>
    </svg>
  );
}

export default function Winter({ onLeave }: { onLeave: () => void }) {
  const [actions, setActions] = useState<number[]>(() => {
    try {
      return readWinter(localStorage.getItem(key));
    } catch {
      return [];
    }
  });
  const [expanded, setExpanded] = useState(false);
  const [selection, setSelection] = useState(0);
  const [slot, setSlot] = useState(0);
  const [muted, setMuted] = useState(false);
  const [unsaved, setUnsaved] = useState(false);
  const team = actions.reduce(manage, firstWinter());
  const { players, year, phase, history } = team;
  const rival = CLUBS.find((c) => c.id === rivals[year])!;
  const funds = balance(team);
  const current = strength(players);
  const squad = lineup(players);
  const trading = phase === 'trade';
  const drafting = phase === 'draft';
  const planning = phase === 'plan';
  const review = phase === 'review';
  const ended = phase === 'end';
  const outgoing = players[slot];
  const action = review ? 0 : trading ? (selection === 2 ? -1 : slot * 2 + selection) : selection;
  const preview = manage(team, action);
  const allowed = preview !== team;
  const report = history[year];
  const titles = history.filter((entry) => entry.title).length;
  const offer = trading && selection < 2 ? quote(team, slot, selection) : null;
  const projection = planning ? budget(team, selection) : null;
  const afterSign = drafting ? [...players, classes[year][selection]] : (offer?.players ?? players);
  const rating = projection?.score ?? report?.strength ?? strength(afterSign);
  const remaining = projection?.funds ?? report?.funds ?? offer?.funds ?? balance({ ...team, players: afterSign });
  const diff = rating - targets[year];
  const decision = drafting
    ? '簽下' + classes[year][selection].name
    : trading
      ? offer
        ? '完成交換'
        : '保留原陣容'
      : planning
        ? '執行方案，結算本季'
        : year === 2
          ? '查看三季戰報'
          : '前進下一季';
  const note = drafting
    ? '選秀後還能交易。請預留薪資。'
    : trading
      ? team.drafted + ' 加盟。' + rival.name + ' 需要' + roles[needs[year]] + '，對口折抵 6 百萬。'
      : planning
        ? '交易結果　' + team.deal
        : '';

  function save(list: number[]) {
    setActions(list);
    try {
      localStorage.setItem(key, JSON.stringify(list));
      setUnsaved(false);
    } catch {
      setUnsaved(true);
    }
  }
  function advance() {
    if (ended || !allowed) return;
    if (!muted) {
      if (planning) {
        if (diff >= 0) playWin();
        else playLose();
      } else if (review) playCard();
      else playGoal();
    }
    save([...actions, action]);
    setExpanded(false);
    setSelection(0);
    setSlot(0);
    window.scrollTo(0, 0);
  }

  function select(i: number) {
    setSelection(i);
    if (!muted && selection !== i) playCard();
  }

  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (event.metaKey || event.altKey || event.ctrlKey) return;
      if (event.repeat) {
        if (event.key === 'Enter') event.preventDefault();
        return;
      }
      if (event.key === 'Escape') onLeave();
      else if (!ended && !review && /^[123]$/.test(event.key)) select(Number(event.key) - 1);
      else if (trading && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
        setSlot((slot + (event.key === 'ArrowLeft' ? -1 : 1) + players.length) % players.length);
      } else if (event.key === 'Enter' && !ended) {
        if (event.target instanceof HTMLElement && event.target.closest('summary,button:not([aria-pressed=true])'))
          return;
        advance();
      } else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  });

  return (
    <main className="winter-desk">
      <div className="winter-inner">
        <header>
          <img alt="" src={badge('eagles')} />
          <div>
            <small>台南飛鷹　／　總管辦公室</small>
            <h1>冬季交易會</h1>
          </div>
          <button onClick={() => setMuted(!muted)}>{muted ? '開啟音效' : '靜音'}</button>
        </header>
        <div className="winter-steps">
          <b>第 {year + 1} 季 / 3</b>
          {['draft', 'trade', 'plan', 'review'].map((step, i) => (
            <span key={step} aria-current={step === phase ? 'step' : undefined}>
              {i + 1}　{names[step as keyof typeof names]}
            </span>
          ))}
        </div>
        <div className="winter-content">
          <section className="winter-board">
            <div className="winter-rival">
              <img alt="" src={badge(rival.id)} />
              <div>
                <small>爭冠門檻　／　{rival.name}</small>
                <strong>{targets[year]}</strong>
              </div>
              <div>
                <small>{review || ended ? '本季戰力' : '預估戰力'}</small>
                <strong>{rating}</strong>
              </div>
              <div>
                <small>餘額・百萬</small>
                <strong className={remaining < 0 ? 'winter-deficit' : undefined}>{remaining}</strong>
              </div>
            </div>
            <div className="winter-lines">
              {squad.map((value, i) => (
                <div key={i}>
                  <span>{roles[i]}</span>
                  <meter min="0" max="100" value={value} />
                  <b>{value}</b>
                </div>
              ))}
            </div>
            <p className="winter-tip">各位置取最強者，空缺計 40。現有戰力 {current}。</p>
            {trading ? (
              <>
                <h3>選擇送出的球員　←　→</h3>
                <div className="winter-roster">
                  {players.map((p, i) => (
                    <button key={p.name} aria-pressed={slot === i} onClick={() => setSlot(i)}>
                      <b>
                        {p.name}　{p.rating}
                      </b>
                      <small>
                        {roles[p.role]}・薪 {p.pay}・年 {change(p.growth)}
                      </small>
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div className="winter-salaries">
                <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                  {expanded ? '收起' : '檢視'}球員合約（{players.length} 人）
                </button>
                <ul className="winter-contracts">
                  {players.map((p) => (
                    <li key={p.name}>
                      <span>{roles[p.role]}</span>
                      <b>{p.name}</b>
                      <b>{p.rating}</b>
                      <span>年 {change(p.growth)}</span>
                      <span>薪 {p.pay}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <p className="winter-tip">年為每年成長，薪為年薪。年度預算 {team.cap} 百萬。</p>
          </section>
          <section className="winter-office" key={actions.length}>
            {ended ? (
              <>
                <div className="club-report" aria-hidden="true" />
                <h2>
                  {['重整旗鼓', '飛鷹登頂', '雙冠總管', '三連霸王朝'][titles]}　{titles} 冠
                </h2>
                {history.map((entry, i) => (
                  <div key={i} className="winter-result">
                    <strong>
                      第 {i + 1} 季　{entry.title ? '★ 冠軍' : '未奪冠'}　{entry.strength} / {targets[i]}
                    </strong>
                    <p>
                      選秀 {entry.drafted}　／　{entry.deal}
                    </p>
                    <p>
                      {entry.plan}　／　餘款 {entry.funds} 百萬
                    </p>
                  </div>
                ))}
                <div className="winter-replay">
                  <button
                    onClick={() => {
                      save([]);
                      setExpanded(false);
                      window.scrollTo(0, 0);
                    }}
                    className="winter-confirm"
                  >
                    再拚三季
                  </button>
                  <button onClick={onLeave}>回到主選單</button>
                </div>
              </>
            ) : (
              <>
                <h2>
                  {drafting
                    ? '首輪選秀'
                    : trading
                      ? '交換提案'
                      : planning
                        ? '球團經營'
                        : report.title
                          ? '門檻達成，飛鷹奪冠！'
                          : '差 ' + -diff + ' 點，與冠軍擦身而過'}
                </h2>
                {review ? (
                  <>
                    <div className="winter-result">
                      <strong>
                        戰力 {report.strength}　／　門檻 {targets[year]}
                      </strong>
                      <p>選秀　{report.drafted}</p>
                      <p>交易　{report.deal}</p>
                      <p>經營　{report.plan}</p>
                      <p>結餘　{report.funds} 百萬</p>
                    </div>
                    <p>
                      {year < 2
                        ? '球員將依成長值升降。結餘的一半轉至下季，奪冠另加 4 百萬。'
                        : '第三個賽季落幕，董事會即將為你的任期評分。'}
                    </p>
                  </>
                ) : (
                  <>
                    <p>{note}</p>
                    <div className="winter-options">
                      {planning
                        ? plans.map((plan, i) => (
                            <button key={i} aria-pressed={selection === i} onClick={() => select(i)}>
                              <i>0{i + 1}</i>
                              <span>
                                <strong>
                                  {plan.name}　{plan.cost} 百萬
                                </strong>
                                <small>{plan.detail}</small>
                              </span>
                            </button>
                          ))
                        : (drafting ? classes[year] : targetsByClub[year]).map((p, i) => {
                            const fee = trading ? quote(team, slot, i).fee : 0;
                            const cost = funds - p.pay + (trading ? outgoing.pay - fee : 0);
                            return (
                              <button key={p.name} aria-pressed={selection === i} onClick={() => select(i)}>
                                <Jersey player={p} />
                                <span>
                                  <strong>{p.name}</strong>　{roles[p.role]}
                                  <small>
                                    年 {change(p.growth)}　薪 {p.pay}
                                    {trading && '　補差 ' + fee}
                                  </small>
                                </span>
                                <em>{cost < 0 ? '超支' : '0' + (i + 1)}</em>
                              </button>
                            );
                          })}
                      {trading && (
                        <button aria-pressed={selection === 2} onClick={() => select(2)}>
                          <i>03</i>婉拒交易，保留陣容
                        </button>
                      )}
                    </div>
                    <div className="winter-summary" role="status">
                      {offer && (
                        <span>
                          {outgoing.name} → {offer.players[slot].name}
                        </span>
                      )}
                      <b>
                        {allowed
                          ? '戰力 ' + change(rating - current) + '　餘 ' + remaining + ' 百萬'
                          : '超出預算 ' + -remaining + ' 百萬，請改選其他方案'}
                      </b>
                    </div>
                  </>
                )}
                <button className="winter-confirm" onClick={advance} disabled={!allowed}>
                  {decision}　→
                </button>
              </>
            )}
          </section>
        </div>
        <footer>
          {unsaved ? '本機儲存失敗，離開將失去進度。' : '自動保存，與十年任期分開。'}　1–3 選擇　／　Enter 確認
        </footer>
      </div>
    </main>
  );
}
