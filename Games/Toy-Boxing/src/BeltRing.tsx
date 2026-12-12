import { useEffect, useRef, useState } from 'react';
import { fxMultiplier } from '@clubhouse/shared/juice';
import { playWin, playLose } from '@clubhouse/shared/synthAudio';
import { getCharacter, type CharacterId } from './characters';
import { playBlock, playWhoosh, playCounterCrunch, playWrongBlock, playImpact } from './boxingAudio';
import { beginExchange, bout, command, record, rivals, stars, step, windowRadius, type Command } from './belt';
import { drawBelt } from './drawBelt';
import './belt.css';

const saveKey = 'toy-boxing:belt:v1';
function load() {
  try { return record(localStorage.getItem(saveKey)); } catch { return record(null); }
}
const medals = (n: number) => '★'.repeat(n) + '☆'.repeat(3-n);

export function BeltRing({characterId, onClose}: {characterId: CharacterId; onClose: () => void}) {
  const [scores, setScores] = useState(load);
  const [saved, setSaved] = useState(true);
  const [muted, setMuted] = useState(false);
  const [fight, setFight] = useState(() => bout(scores.indexOf(0) < 0 ? 2 : scores.indexOf(0)));
  const [view, setView] = useState({...fight});
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLCanvasElement>(null);
  const needle = useRef<HTMLDivElement>(null);
  const soundOff = useRef(false);
  const rival = rivals[view.stage];
  const ready = view.phase === 'ready';
  const over = view.phase === 'won' || view.phase === 'lost';
  const won = view.phase === 'won';
  const read = view.phase === 'read';
  const slow = view.phase === 'counter';
  const high = view.guard === 'high';

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);

  useEffect(() => {
    const ctx = stage.current!.getContext('2d');
    const reduced = fxMultiplier() === 0;
    let last = performance.now();
    let frame = 0;
    let prior = '';
    function update(now: number) {
      const elapsed = Math.max(0, now - last);
      last = now;
      step(fight, elapsed / 1000);
      if (ctx) drawBelt(ctx, fight, characterId, reduced);
      const position = fight.elapsed / fight.duration;
      if (needle.current) needle.current.style.left = (fight.phase === 'read' ? 1-position : position)*100+'%';
      if (fight.phase !== prior) {
        prior = fight.phase;
        setView({...fight});
        if (prior === 'won') {
          setScores(previous => {
            const next = previous.slice();
            next[fight.stage] = Math.max(next[fight.stage], stars(fight));
            return next;
          });
        }
        if (!soundOff.current && !fight.paused) {
          if (prior === 'read') playWhoosh();
          if (prior === 'counter') playBlock();
          if (prior === 'impact' && fight.damage >= 3) playCounterCrunch();
          if (prior === 'impact' && fight.damage === 1) playImpact();
          if (prior === 'impact' && !fight.damage) playWrongBlock();
          if (prior === 'won') playWin();
          if (prior === 'lost') playLose();
        }
      }
      if (!fight.paused && !['ready','won','lost'].includes(fight.phase)) frame = requestAnimationFrame(update);
    }
    update(last);
    return () => cancelAnimationFrame(frame);
  }, [fight, characterId]);

  useEffect(() => {
    if (scores.some(Boolean)) {
      try { localStorage.setItem(saveKey, JSON.stringify(scores)); } catch { setSaved(false); }
    }
  }, [scores]);

  function pause(paused: boolean) {
    if (!ready && !over) setFight({...fight, paused});
  }
  useEffect(() => {
    const hide = () => { if (document.hidden) pause(true); };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  });

  function select(i: number) {
    const next = bout(i, fight.assist);
    setFight(next);
    setView({...next});
  }
  function start() {
    const next = bout(view.stage, fight.assist, fight.power);
    stage.current?.focus({preventScroll:true});
    beginExchange(next);
    setFight(next);
  }
  function press(input: Command) {
    if (!view.paused && fight.phase === view.phase) command(fight, input);
  }
  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || over || ready) return;
      const key = event.code;
      if (!['ArrowUp','ArrowDown','Space','KeyP'].includes(key)) return;
      if (key === 'ArrowUp' || key === 'ArrowDown') stage.current?.focus({preventScroll:true});
      if (view.paused && key !== 'KeyP') return;
      if (key === 'Space' && event.target instanceof Element && event.target.closest('header button')) return;
      event.preventDefault();
      if (event.repeat) return;
      if (key === 'KeyP') pause(!fight.paused);
      else press(key === 'ArrowUp' ? 'high' : key === 'ArrowDown' ? 'low' : 'counter');
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  });
  return <dialog className="belt-ring" ref={dialog} onCancel={onClose} aria-label="拳王生涯">
    <header><strong>拳王生涯</strong>
      <button onClick={() => {soundOff.current = !muted; setMuted(!muted);}}>{muted ? '開啟音效' : '靜音'}</button>
      {!ready && !over && <button onClick={() => pause(!fight.paused)}>{view.paused ? '繼續' : '暫停'}</button>}
      <button onClick={onClose}>離開</button>
    </header>
    {ready && <nav aria-label="生涯賽程">{rivals.map((op,i) =>
      <button key={op.name} disabled={i>0 && !scores[i-1]} aria-pressed={i===view.stage} onClick={() => select(i)}>
        {op.venue}<small>{medals(scores[i])}</small>
      </button>)}</nav>}
    <div className="belt-status">
      <span>{getCharacter(characterId).name}<b>{'♥'.repeat(view.health)}{'♡'.repeat(3-view.health)}</b></span>
      <small>{view.turn ? '交鋒 '+view.turn+' / '+rival.limit : '挑戰者'}</small>
      <span>{rival.name}<b style={{color:rival.color}}>耐久 {view.hp} / {rival.hp}</b></span>
    </div>
    <div className="belt-scene">
      <canvas ref={stage} tabIndex={-1} width="720" height="360" aria-label="左方是你，右方是對手" />
      <strong data-phase={view.phase} aria-live="polite">{view.paused ? '已暫停' : ready ? rival.venue :
        over ? won ? view.stage === 2 ? '拳王誕生' : '晉級成功' : '挑戰失利' :
        read ? high ? '↑　上段來拳' : '↓　下段來拳' : slow ? '慢動作　× 0.25' : view.phase === 'fake' ? '佯攻・等待' : view.message}</strong>
    </div>
    {ready ? <section>
      <p>{rival.hint} 擋住來拳後，等游標進入金區再反擊，完美命中扣 {view.power ? 4 : 3} 點，擦中扣 1 點。</p>
      {view.stage > 0 && <div className="belt-training" role="group" aria-label="賽前特訓">
        <button aria-pressed={!view.power} onClick={() => setFight(bout(view.stage, fight.assist))}>穩拳特訓 · 寬金區</button>
        <button aria-pressed={view.power} onClick={() => setFight(bout(view.stage, fight.assist, true))}>重拳特訓 · 窄金區</button>
      </div>}
      <button aria-pressed={view.assist} onClick={() => setFight({...fight, assist: !fight.assist})}>節奏輔助　{view.assist ? '開' : '關'}</button>
      <button className="belt-main" onClick={start}>登上擂台</button>
    </section> : over ? <section>
      <div className="club-report" />
      <p>{won ? medals(stars(view)) : view.health ? '交鋒用盡，試著多打出完美反擊。' : '體力用盡，可開啟節奏輔助。'}　完美反擊 {view.perfect} 次{!saved ? '（僅限本次）' : ''}</p>
      <button onClick={() => select(view.stage)}>回到賽程</button>
      <button className="belt-main" onClick={() => won && view.stage < 2 ? select(view.stage+1) : start()}>{won && view.stage < 2 ? '挑戰下一場' : '再戰一次'}</button>
    </section> : <section>
      <div className="belt-track" style={{visibility: slow || read ? 'visible' : 'hidden'}}>
        {slow && <div className="belt-zone" style={{left:(view.gold-windowRadius(view))*100+'%', width:windowRadius(view)*200+'%'}} />}
        <div className="belt-needle" ref={needle} />
      </div>
      {view.paused ? <button className="belt-main" onClick={() => pause(false)}>繼續比賽</button> : <>
        <button disabled={!read && view.phase !== 'fake'} onClick={() => press('high')}>↑ 上段架擋</button>
        <button disabled={!read && view.phase !== 'fake'} onClick={() => press('low')}>↓ 下段架擋</button>
        <button disabled={!slow} className="belt-main" onClick={() => press('counter')}>反擊 ␣</button>
        <p>{slow ? '金區內按反擊或空白鍵，打出完美一擊。' : rival.hint}</p>
      </>}
    </section>}
  </dialog>;
}
