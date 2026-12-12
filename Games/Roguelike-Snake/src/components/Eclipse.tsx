import { useLayoutEffect, useRef, useState, useEffect, type ReactNode } from 'react';
import { relicImageUrl } from '../artUrls';
import { paths, loadEclipseBest, type Path } from '../game/eclipse';
import type { GameState } from '../game/types';
import { RELIC_BY_ID } from '../game/relics';
import { drawArena } from '../render/draw';
import { GRID } from '../game/config';
import './eclipse.css';

function Chamber({ title, close, children }: { title:string; close?:()=>void; children:ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} className="lunar" aria-label={title}
    onCancel={e => { e.preventDefault(); close?.(); }}>
    <header>
      <div><small>ECLIPSE　／　SERPENT</small><h2>{title}</h2></div>
      {close && <button aria-label="關閉" onClick={close}>✕</button>}
    </header>
    {children}
  </dialog>;
}

export function EclipseGate({ start }: { start:(path:Path)=>void }) {
  const [open,setOpen] = useState(false);
  const best = loadEclipseBest();
  return <>
    <button className="lunar-gate" onClick={() => setOpen(true)}>
      月蝕秘境　<span>{best ? '通關紀錄 '+best : '三層探險 · 隱藏首領'}</span>
    </button>
    {open && <Chamber title="月蝕秘境" close={() => setOpen(false)}>
      <div className="lunar-sky"><span>Ⅰ　採果</span><i/><span>Ⅱ　祭壇</span><i/><span>Ⅲ　月蝕</span></div>
      <p>選一對遺物出發。吃滿果實找到出口，穿過兩座祭壇。集齊兩枚月印，第三層將出現隱藏首領。</p>
      {(['tide','spark'] as const).map(path => <button key={path} className="lunar-path" onClick={() => start(path)}>
        <span>{paths[path].relics.map(id => <img key={id} src={relicImageUrl(id)} alt={RELIC_BY_ID[id].name}/>)}</span>
        <div><b>{paths[path].name}流</b>　{paths[path].relics.map(id=>RELIC_BY_ID[id].name).join(' × ')}
          <p>{paths[path].effect}</p></div>
        <b>→</b>
      </button>)}
      <p>沿用主選單種子，獨立記錄秘境通關最高分。</p>
    </Chamber>}
  </>;
}

export function Altar({ state, choose }: {state:GameState;choose:(accept:boolean)=>void}) {
  return <Chamber title={state.floor === 1 ? '新月祭壇' : '滿月祭壇'}>
    <div className="lunar-sky">月印　{state.eclipse!.seals} / 2</div>
    <p>{state.floor === 2 && state.eclipse!.seals === 0
      ? '你已錯過第一枚月印。仍可接受祝福換取分數，或休整後挑戰最後一層。'
      : '兩枚月印能喚醒蝕月之眼。交出一部分力量，還是蓄滿能量繼續探索？'}</p>
    <button className="lunar-choice" onClick={() => choose(true)}>接受月印　＋250 分
      <p>{state.floor === 1 ? '生命上限減少 1' : '能量上限減少 20'}</p></button>
    <button className="lunar-choice" onClick={() => choose(false)}>飲用泉水
      <p>回復 1 點生命並補滿能量，放棄本層月印。</p></button>
  </Chamber>;
}

export function LastSteps({ frames, close }: {frames:GameState[];close:()=>void}) {
  const [index,setIndex] = useState(0);
  const [playing,setPlaying] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches);
  const canvas = useRef<HTMLCanvasElement>(null);
  const frame = frames[index];
  const last = frames.length-1;
  useEffect(() => {
    drawArena(canvas.current!.getContext('2d')!,frame,1,24);
    if (!playing || index >= last) return;
    const timer = setTimeout(()=>setIndex(i=>i+1),220);
    return () => clearTimeout(timer);
  }, [frame,index,playing,last]);
  return <Chamber title="最後足跡" close={close}>
    <p>{frames[last].deathTip}</p>
    <canvas ref={canvas} width={GRID*24} height={GRID*24} aria-label="最後一層的逐步回放"/>
    <div className="lunar-controls">
      <button onClick={() => {if(index===last)setIndex(0);setPlaying(index===last || !playing)}}>
        {index===last ? '重播' : playing ? '暫停' : '播放'}</button>
      <input aria-label="回放進度" type="range" min={0} max={last} value={index} onChange={e=>{setPlaying(false);setIndex(+e.target.value)}}/>
      <span>{index+1}/{last+1}　♥ {frame.hp}</span>
    </div>
  </Chamber>;
}
