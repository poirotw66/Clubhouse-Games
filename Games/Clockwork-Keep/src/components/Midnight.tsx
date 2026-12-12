import { useEffect, useRef, useState } from 'react';
import { chapters, eliteName, linked, unlocked, type Campaign } from '../game/campaign';
import { ENEMY_DEFS } from '../game/constants';
import type { GameState } from '../game/types';
import './midnight.css';

const positions = [[13,50],[38,25],[38,75],[62,25],[62,75],[87,50]];
const symbols = ['☀','♜','⚓','✦','♖','☾'];

export function Midnight({ ledger, onClose, onStart, saved }: {
  ledger: number[]; onClose: () => void; onStart: (run: Campaign) => void; saved: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index,setIndex] = useState(() => {
    const next = ledger.findIndex((s,i) => unlocked(i,ledger) && !s);
    return next < 0 ? 5 : next;
  });
  const [drive,setDrive] = useState<Campaign['drive']>('haste');
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  const stage = chapters[index];
  const canEnter = unlocked(index,ledger);
  return <dialog ref={dialog} className="midnight" onCancel={onClose} aria-labelledby="midnight-title">
    <header><div><small>CLOCKWORK KEEP　/　VI</small><h2 id="midnight-title">午夜鐘樓</h2></div>
      <strong>★ {ledger.reduce((a,b) => a+b,0)} / 18</strong>
      <button onClick={onClose} aria-label="關閉戰役">✕</button>
    </header>
    <div className="midnight-chart">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        {chapters.map(({from},i) => from.map(j => <line key={j} x1={positions[j][0]} y1={positions[j][1]}
          x2={positions[i][0]} y2={positions[i][1]} stroke={ledger[j] ? '#ffca6b' : '#b9a27d'} strokeWidth=".55" strokeDasharray={ledger[j] ? '' : '1.5 1'}/>))}
      </svg>
      {chapters.map(({name},i) => <button key={name} style={{left:positions[i][0]+'%',top:positions[i][1]+'%'}}
        onClick={() => setIndex(i)} aria-pressed={i===index} className={unlocked(i,ledger) ? '' : 'dormant'}>
        <b aria-hidden>{symbols[i]}</b>{name}
        <span>{unlocked(i,ledger) ? '★'.repeat(ledger[i])+'☆'.repeat(3-ledger[i]) : '未開放'}</span>
      </button>)}
    </div>
    <section className="midnight-plan">
      <article>
        <h3>{stage.name}　<small>三波 · {stage.gold} 金</small></h3>
        <p><b>{eliteName(stage)}</b>　{stage.effect === 'rush' ? '半血時加速 55%' : '每秒恢復 4% 生命'}</p>
        <p>{stage.tip}</p>
        <p>守住得一星，剩四點城防再得一星，六點全守得三星。{index===5 && '首領突破即失守。'}</p>
      </article>
      <div>
        <h3>選擇齒輪核心</h3>
        <p>不同塔上下左右相鄰便啟動連動，升級可強化效果。</p>
        <button onClick={() => setDrive('haste')} aria-pressed={drive==='haste'}>飛輪　連動塔加速 20% → 40%</button>
        <button onClick={() => setDrive('pierce')} aria-pressed={drive==='pierce'}>鑽芯　連動塔穿甲 +3 → +7</button>
      </div>
    </section>
    <footer><span>{!saved ? '儲存空間不可用，進度僅保留於本頁。' : canEnter ? '突破任一路線即可攻入鐘樓。' : '先完成' + stage.from.map(i => chapters[i].name).join('或')}</span>
      <button disabled={!canEnter} onClick={() => onStart({ chapter:index, drive })}>出發迎戰 →</button>
    </footer>
  </dialog>;
}

export function CampaignBar({ state }: { state: GameState }) {
  const { chapter,drive } = state.campaign!;
  const stage = chapters[chapter];
  const wave = stage.waves[state.phase === 'prep' ? state.wave : state.wave - 1];
  return <section className="midnight-bar">
    <div><b>{stage.name}</b> · {drive === 'haste' ? '飛輪' : '鑽芯'}連動 {state.towers.filter(t => linked(t,state.towers)).length} 座
      <span>城防 {state.lives} / 6</span></div>
    <div>{wave.map(([t,n]) => <span key={t} className={t===stage.elite ? 'elite' : ''}>
      {t===stage.elite ? eliteName(stage) : ENEMY_DEFS[t].name} × {n}
    </span>)}</div>
    <p>{state.towers.length ? '不同塔緊鄰連動，金環亮起。' + (drive==='haste' ? '攻速 +20%／30%／40%' : '穿甲 +3／5／7') : stage.tip}</p>
  </section>;
}
