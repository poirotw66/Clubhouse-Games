import { useEffect, useMemo, useRef, useState } from 'react';
import { haptic } from '@clubhouse/shared/juice';
import { playCard, playScore, playWin } from '@clubhouse/shared/synthAudio';
import { cardLabel, rankLabel, SUIT_SYMBOL } from '../game/cards';
import {
  act, advanceCup, beginCup, CUP_SAVE, cupChoice, playerAt, predictionPoints, restoreCup,
  RIVALS, ROUNDS, saveCup, standings, type Cup, type Read,
} from '../game/cup';
import { canPass, isDingDaViolation, isOpeningPlay, outcome, playsFor } from '../game/engine';
import { handDeltas } from '../game/match';
import { TYPE_LABEL } from '../game/plays';
import { randomSeedCode } from '../game/rng';
import type { Card, Play } from '../game/types';
import { Finch, Portrait } from './CupArt';

const bestKey = CUP_SAVE + ':best';

function load() {
  try { return restoreCup(localStorage.getItem(CUP_SAVE)); } catch { return null; }
}

function Face({ card }: { card: Card }) {
  const red = card.suit === 'diamonds' || card.suit === 'hearts';
  return <span className="finch-card" data-red={red}>
    <b>{rankLabel(card.rank)}</b><span>{SUIT_SYMBOL[card.suit]}</span>
  </span>;
}

function Rankings({ cup }: { cup: Cup }) {
  const rank = standings(cup);
  return <table className="finch-rank">
    <caption className="sr-only">即時積分榜</caption>
    <thead><tr><th>牌手</th>{ROUNDS.map(name => <th key={name}>{name}</th>)}<th>總分</th></tr></thead>
    <tbody>{rank.map(row => <tr key={row.name} data-human={row.player === 0}>
      <th>{row.name}</th>
      {ROUNDS.map((name, i) => <td key={name}>{cup.rounds[i]?.state.phase === 'over' ? row.points[i] : '—'}</td>)}
      <td>{row.total}</td>
    </tr>)}</tbody>
  </table>;
}

export function GoldfinchCup({ onExit }: { onExit: () => void }) {
  const [cup, setCup] = useState(() => load() ?? beginCup(randomSeedCode()));
  const [best, setBest] = useState<number | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [guess, setGuess] = useState<Read>();
  const [failure, setFailure] = useState(false);
  const [details, setDetails] = useState(false);
  const [fast, setFast] = useState(false);
  const [hidden, setHidden] = useState(document.hidden);
  const modal = useRef<HTMLDialogElement>(null);
  const focus = useRef<HTMLHeadingElement>(null);
  const index = cup.rounds.length - 1;
  const seats = RIVALS.map((_, i) => RIVALS[playerAt(index, i + 1) - 1]);
  const names = ['你', ...seats.map(r => r.name)];
  const round = cup.rounds[index];
  const { state, prediction } = round;
  const { turn, table, hands, log } = state;
  const hand = hands[0];
  const over = state.phase === 'over';
  const final = over && index === 2;
  const myTurn = !over && turn === 0;
  const place = standings(cup);
  const me = place.find(row => !row.player)!;
  const leaders = place.filter(row => row.total === place[0].total);
  const options = useMemo(() => myTurn ? playsFor(state) : [], [myTurn, state]);
  const choice = options.find(p => p.cards.length === selected.length && p.cards.every(c => selected.includes(c.id)));
  const target = [1, 2, 3].find(i => !state.passed.includes(i))!;
  const canRead = myTurn && !prediction && hand.length > 1 && options.some(p => p.cards.length < hand.length);
  const finishing = choice?.cards.length === hand.length;
  const risk = choice && !state.passed.includes(1) && isDingDaViolation(hand, choice, hands[1].length);
  const readScore = predictionPoints(round);
  const last = log.at(-1);

  useEffect(() => {
    const sync = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);

  useEffect(() => {
    focus.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [index, over, cup.seed]);

  useEffect(() => {
    try {
      localStorage.setItem(CUP_SAVE, saveCup(cup));
      const value = localStorage.getItem(bestKey);
      const record = value === null ? null : Number(value);
      const previous = record != null && Number.isInteger(record) && record >= -4 && record <= 36 ? record : null;
      if (final && (previous === null || me.total > previous)) {
        localStorage.setItem(bestKey, String(me.total));
        setBest(me.total);
      } else setBest(previous);
      setFailure(false);
    } catch { setFailure(true); }
  }, [cup, final, me.total]);

  useEffect(() => {
    if (over || myTurn || details || hidden) return;
    const timer = window.setTimeout(() => {
      const move = cupChoice(state, index);
      const next = act(cup, move);
      if (move) playCard();
      if (prediction && log.length === prediction.at && predictionPoints(next.rounds[index]) > 0) playScore();
      setCup(next);
    }, fast ? 170 : 690);
    return () => window.clearTimeout(timer);
  }, [cup, state, over, myTurn, details, hidden, fast, index, log.length, prediction]);

  const confirm = (move: Play | null) => {
    if (!myTurn) return;
    setCup(act(cup, move, guess));
    if (move) playCard();
    if (finishing && move) { playWin(); haptic('win'); }
    setGuess(undefined);
    setSelected([]);
  };

  const suggest = () => {
    const next = [...options].sort((a, b) =>
      Number(isDingDaViolation(hand, a, hands[1].length)) - Number(isDingDaViolation(hand, b, hands[1].length))
      || b.cards.length - a.cards.length)[0];
    setSelected(next?.cards.map(c => c.id) ?? []);
  };
  const toggle = (id: string) => {
    setSelected(old => old.includes(id) ? old.filter(c => c !== id) : [...old, id]);
  };
  const tip = !myTurn ? names[turn] + ' 正在想牌…'
    : !options.length ? '沒有能接的牌，請跳過'
    : risk ? '下家剩一張，未頂大可能包賠'
    : choice ? TYPE_LABEL[choice.type] + (finishing ? ' · 出完最後一手' : ' · 可以出牌')
    : isOpeningPlay(state) ? '首手必須包含 ♣3'
    : selected.length ? '請改選' + (table ? table.cards.length + ' 張更大的牌' : '單張、對子或五張牌型')
    : table ? '接 ' + table.cards.length + ' 張，或跳過' : '你領出 · 選 1、2 或 5 張';

  const result = outcome(state);
  const readLine = prediction && (
    readScore ? names[prediction.target] + (log[prediction.at].play ? ' 接牌' : ' 跳過') +
      (readScore > 0 ? ' · 看準了 ＋2' : ' · 猜錯了 −1') :
      '預判' + names[prediction.target] + (prediction.guess === 'cover' ? '會接牌' : '會跳過')
  );

  return <main className="finch">
    <div className="finch-hall">
      <header className="finch-head">
        <button onClick={onExit}>‹ 主選單</button>
        <h1 tabIndex={-1} ref={focus}>金雀盃</h1>
        <button onClick={() => { setDetails(true); modal.current?.showModal(); }}>賽況與規則</button>
      </header>
      <div className="finch-stages">
        {ROUNDS.map((name, i) => <span key={name} aria-current={index === i ? 'step' : undefined}>
          {i < index || (over && i === index) ? '✓' : '0' + (i + 1)}　{name}{i === 2 && ' ×2'}
        </span>)}
      </div>
      {failure && <p role="alert">本機無法儲存，離開後將失去進度。</p>}
      {result ? <section className="finch-final">
        <div className="club-report" aria-hidden="true" />
        <Finch/>
        <small>{final ? 'GOLDFINCH CUP' : ROUNDS[index] + ' · 本局戰報'}</small>
        <h2>{final ? leaders.map(r => r.name).join('、') + (leaders.length > 1 ? '並列冠軍' : '奪冠') : names[result.winner] + '先出完！'}</h2>
        <p>{names[result.winner]} 以{TYPE_LABEL[table!.type]}收尾　{table!.cards.map(cardLabel).join(' ')}</p>
        <p>{readLine ?? '本局沒有預判'}{final && ' · 決賽雙倍'}</p>
        <Rankings cup={cup}/>
        <p>本局牌分　{handDeltas(result).map((d, i) => names[i] + ' ' + d).join('　')}</p>
        {result.dingDaViolator != null && <p>{names[result.dingDaViolator]} 未頂大，包賠本局。</p>}
        <strong>你的總分 {me.total}　{best != null && '歷屆最佳 ' + best}</strong>
        <div className="finch-actions">
          {final ? <>
            <button onClick={() => setCup(beginCup(cup.seed))}>同牌再戰</button>
            <button className="finch-gold" onClick={() => setCup(beginCup(randomSeedCode()))}>新一屆比賽</button>
          </> : <button className="finch-gold" onClick={() => setCup(advanceCup(cup))}>進入{ROUNDS[index + 1]} →</button>}
        </div>
      </section> : <>
        <div className="finch-roster" aria-label="參賽對手">
          {seats.map((r, i) => {
            const seat = i + 1;
            const action = [...log].reverse().find(entry => entry.seat === seat);
            return <article key={r.name} data-current={turn === seat} data-out={state.passed.includes(seat)}>
              <Portrait id={playerAt(index, seat) - 1}/>
              <div>
                <h2>{r.name} <small>{r.style}</small></h2>
                <p data-danger={hands[seat].length <= 2}>剩 {hands[seat].length} 張　{place.find(s => s.player === playerAt(index, seat))!.total} 分</p>
              </div>
              <span>{turn === seat ? '思考中…' : state.passed.includes(seat) ? '已跳過' :
                action?.play ? TYPE_LABEL[action.play.type] + ' · ' + cardLabel(action.play.cards.at(-1)!) : r.voice}</span>
            </article>;
          })}
        </div>
        <section className="finch-felt" aria-label="檯面">
          <Finch/>
          {table && <div className="finch-pile" key={state.tableOwner + ':' + table.cards[0].id}>
            <b>{names[state.tableOwner!]}　{TYPE_LABEL[table.type]}</b>
            <div>{table.cards.map(c => <Face key={c.id} card={c}/>)}</div>
          </div>}
          {!table && <strong>{names[turn]}{log.length ? '領出' : '持 ♣3 先出'}</strong>}
          <p aria-live="polite">{last && !last.play ? names[last.seat] + ' 跳過' : '金雀盃　◆　' + ROUNDS[index]}</p>
        </section>

        <section className="finch-read" aria-label="本局預判">
          {prediction ? <b role="status">{readLine}</b> : canRead && !finishing ? <>
            <div>
              <b>預判{names[target]}　<span>＋2 / −1</span></b>
              <p>{seats[target - 1].cue}</p>
            </div>
            <div className="finch-guess">
              {(['cover', 'pass'] as const).map(v => <button key={v} aria-pressed={guess === v}
                onClick={() => setGuess(guess === v ? undefined : v)}>{v === 'cover' ? '會接' : '會跳過'}</button>)}
            </div>
          </> : <p>{finishing ? '出完即結算，不消耗預判。' : '每局可預判一次，出牌時確認。'}</p>}
        </section>
        <section className="finch-player" aria-label="你的手牌">
          <div className="finch-status">
            <b>你　{me.total} 分</b><p role="status">{tip}</p>
          </div>
          <div className="finch-hand">
            {hand.map(card => <button key={card.id} aria-label={cardLabel(card)} aria-pressed={selected.includes(card.id)}
              onClick={() => toggle(card.id)}>
              <Face card={card}/>
            </button>)}
          </div>
          <div className="finch-actions">
            <button onClick={() => setFast(!fast)} aria-pressed={fast} aria-label="對手加速">{fast ? '快轉' : '原速'}</button>
            <button disabled={!options.length} onClick={suggest}>提示</button>
            <button disabled={!myTurn || !canPass(state)} onClick={() => confirm(null)}>跳過</button>
            <button className="finch-gold" disabled={!choice} onClick={() => choice && confirm(choice)}>
              {guess && !finishing ? '預判並出牌' : '出牌'}
            </button>
          </div>
        </section>
      </>}
      <dialog ref={modal} className="finch-info" onClose={() => setDetails(false)} aria-label="賽況與規則">
        <h2>金雀盃 · 賽況</h2>
        <Rankings cup={cup}/>
        <p>每局對手輪換座位。依一般牌分排名，依序得 7、4、2、0 分。同分並列，決賽積分加倍。三局總分最高者奪冠。</p>
        <p>出牌前可猜下一位會接或跳過。猜中加 2 分，猜錯扣 1 分。每局一次，再點取消，跳過不消耗。</p>
        <p>持 ♣3 先出。跟牌要出相同張數且更大。下家剩一張時，打單張要出最大的一張。</p>
        {RIVALS.map(r => <p key={r.name}><b>{r.name}　</b>{r.cue}</p>)}
        <p>牌局碼 {cup.seed}　{best != null && '最佳 ' + best + ' 分'}</p>
        <button className="finch-gold" onClick={() => modal.current?.close()}>回到賽場</button>
      </dialog>
    </div>
  </main>;
}
