import { useEffect, useRef, useState } from 'react';
import { getCharacter, ringFloorImage, ringSkyImage, type CharacterId } from './characters';
import { startAttack, tickAttack, type Height } from './combat';
import { drawToyBoxer } from './drawBoxer';
import { coach, exchangesPerRound, nextCue, playExchange, selectReplay, type Cue, type Exchange } from './readingPractice';

const level = (height: Height) => height === 'high' ? '上段' : '下段';
const move = (cue: Cue) => cue.role === 'attack' ? '出拳' : '架擋';
const pose = (cue: Cue) => level(cue.height) + (cue.role === 'attack' ? '架擋' : '蓄拳');
const resultText = (e: Exchange) => e.role === 'attack'
  ? (e.success ? '打進空檔' : '被對手架住')
  : (e.success ? '守住來拳' : '漏守來拳');
const button = 'min-h-11 rounded-lg border border-cyan-400/50 bg-cyan-950 px-4 py-2 font-bold text-cyan-50 focus-visible:outline-2 focus-visible:outline-cyan-200';

function SparringScene({ characterId, cue, choice }: { characterId: CharacterId; cue: Cue; choice?: Height }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    function draw() {
      if (!ctx) return;
      ctx.clearRect(0, 0, 380, 196);
      const sky = ringSkyImage();
      if (sky.complete && sky.naturalWidth > 0) {
        ctx.drawImage(sky, 0, 0, 380, 134);
        ctx.fillStyle = 'rgba(10, 18, 34, 0.28)';
        ctx.fillRect(0, 0, 380, 134);
      } else {
        ctx.fillStyle = '#0f1d30';
        ctx.fillRect(0, 0, 380, 134);
      }
      const floor = ringFloorImage();
      if (floor.complete && floor.naturalWidth > 0) {
        ctx.drawImage(floor, 0, 132, 380, 64);
      } else {
        ctx.fillStyle = '#132b3e';
        ctx.fillRect(0, 132, 380, 64);
      }
      for (const y of [76, 102, 128]) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.7)';
        ctx.fillRect(0, y + 2, 380, 3);
        ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
        ctx.fillRect(0, y, 380, 2.2);
      }
      for (const player of [true, false]) {
        const active = !player || choice !== undefined;
        const attacking = player === (cue.role === 'attack');
        const height = player ? choice ?? 'high' : cue.height;
        const jab = startAttack('jab', height);
        const attack = active && attacking ? tickAttack(jab, choice ? jab.profile.windup + jab.profile.active / 2 : jab.profile.windup / 2) : null;
        drawToyBoxer(ctx, {
          x: player ? 72 : 248, y: 54, facing: player ? 1 : -1,
          action: !active ? 'IDLE' : attacking ? 'JAB' : 'BLOCK', actionTimer: 0,
          character: getCharacter(player ? characterId : coach.visual), height, attack,
          opponentId: player ? undefined : coach.id,
          scale: 0.74,
        });
      }
    }
    draw();
    const timer = window.setInterval(draw, 80);
    return () => window.clearInterval(timer);
  }, [characterId, cue, choice]);
  return <canvas className="w-full rounded-xl bg-slate-900" ref={canvas} width={380} height={196} role="img"
    aria-label={`右方${coach.name}${pose(cue)}。左方是你${choice ? '，' + level(choice) + move(cue) : ''}。`} />;
}

export function ReadingRing({ characterId, onClose }: { characterId: CharacterId; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [history, setHistory] = useState<Exchange[]>([]);
  const [cue, setCue] = useState<Cue>(() => nextCue([]));
  const [stage, setStage] = useState<'read' | 'result' | 'replay' | 'finish'>('read');
  const [showReplayChoice, setShowReplayChoice] = useState(false);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const firstAction = useRef<HTMLButtonElement>(null);
  useEffect(() => { firstAction.current?.focus(); }, [stage]);
  const stored = stage === 'replay' ? selectReplay(history) : history.at(-1);
  const displayCue = stage === 'replay' ? stored! : cue;
  const showChoice = stage === 'result' || (stage === 'replay' && showReplayChoice);
  const index = stage === 'read' ? history.length : history.length - 1;
  const round = Math.floor(index / exchangesPerRound) + 1;

  function choose(choice: Height) {
    if (stage !== 'read') return;
    setHistory([...history, playExchange(cue, choice, getCharacter(characterId).power)]);
    setStage('result');
  }
  function advance() {
    if (stage === 'result' && history.length === exchangesPerRound) {
      setShowReplayChoice(false);
      setStage('replay');
    } else if (history.length === exchangesPerRound * 2) {
      setStage('finish');
    } else {
      setCue(nextCue(history));
      setStage('read');
    }
  }
  function reset() {
    setHistory([]);
    setCue(nextCue([]));
    setStage('read');
  }

  return <dialog ref={dialog} aria-labelledby="ring-title" onCancel={onClose}
    onKeyDown={e => {
      if (stage === 'read' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault();
        if (!e.repeat) choose(e.key === 'ArrowUp' ? 'high' : 'low');
      }
    }}
    className="boxing-practice m-auto w-[min(94vw,29rem)] max-h-[90dvh] overflow-y-auto rounded-2xl border border-cyan-400/40 bg-slate-950 p-4 text-white backdrop:bg-black/80 sm:p-6">
    <div className="flex items-center justify-between gap-2">
      <h2 id="ring-title" className="text-xl font-black">讀招短擂台</h2>
      <button type="button" className="min-h-11 px-2 text-sm text-slate-300 underline" onClick={onClose}>返回選單</button>
    </div>
    <p className="mb-3 text-sm text-slate-300">陪練對手・{coach.name}　會記住你常出的高度。</p>
    {stage === 'finish' ? <div aria-live="polite" className="space-y-4">
      <h3 className="text-lg font-bold">兩回合完成</h3>
      {[0, 1].map(r => {
        const exchanges = history.slice(r * exchangesPerRound, (r + 1) * exchangesPerRound);
        const count = (role: Cue['role']) => exchanges.filter(e => e.role === role && e.success).length;
        return <p key={r}>第 {r + 1} 回合　打進空檔 {count('attack')}/2・守住來拳 {count('defend')}/2</p>;
      })}
      <button type="button" ref={firstAction} className={button} onClick={reset}>再練一次</button>
    </div> : <>
      <p className="mb-2 font-bold text-amber-300">{stage === 'replay' ? `中場回放・第一回合第 ${history.indexOf(stored!) + 1} 次交鋒` :
        `第 ${round} 回合・交鋒 ${index % exchangesPerRound + 1} / ${exchangesPerRound}`}</p>
      <div className="boxing-progress" aria-hidden="true">
        {Array.from({length: exchangesPerRound}, (_, i) =>
          <span key={i} className={stage === 'replay' || i <= index % exchangesPerRound ? 'complete' : ''} />)}
      </div>
      <SparringScene characterId={characterId} cue={displayCue} choice={showChoice ? stored?.choice : undefined} />
      <div aria-live="polite" className="my-3 min-h-14">
        {stage === 'read' && <>
          <p className="font-bold">{cue.role === 'attack' ? '你先攻。觀察對手的防守位置。' : '對手先攻。觀察對手的預備動作。'}</p>
          <p className="text-sm text-slate-300">{round === 1 ? (cue.role === 'attack' ? '尋找拳套沒守住的一段。' : '讓防守高度對上來拳。') : '自行決定這次的高度。'} ↑ 上段・↓ 下段</p>
        </>}
        {stage === 'replay' && <p className="font-bold">當時對手的姿勢是{pose(displayCue)}。</p>}
        {showChoice && stored && <p>你{level(stored.choice)}{move(stored)}，{resultText(stored)}。{stored.role === 'attack' ? '對手' : '你'}受到 {stored.damage.toFixed(1)} 傷害。</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {stage === 'read' && (['high', 'low'] as const).map(h =>
          <button type="button" key={h} ref={h === 'high' ? firstAction : undefined} className={button + ' flex-1'} onClick={() => choose(h)}>{level(h)}{move(cue)}</button>)}
        {stage === 'result' && <button ref={firstAction} type="button" className={button} onClick={advance}>{history.length === exchangesPerRound ? '觀看中場回放' : history.length === exchangesPerRound * 2 ? '查看練習結果' : '下一次交鋒'}</button>}
        {stage === 'replay' && <>
          <button type="button" ref={firstAction} className={button} onClick={() => setShowReplayChoice(!showReplayChoice)}>{showReplayChoice ? '重看架勢' : '重播我的動作'}</button>
          {showReplayChoice && <button type="button" className={button} onClick={advance}>進入第二回合</button>}
        </>}
      </div>
    </>}
  </dialog>;
}
