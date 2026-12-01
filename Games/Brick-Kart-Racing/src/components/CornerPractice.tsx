import {useEffect, useRef, useState} from 'react';
import {buildCorner, CORNERS, PRACTICE_STEP, stageCorner, stepCorner, type CornerResult} from '../engine/cornerPractice';
import {DRIFT_LEVELS, driftLevel} from '../engine/drift';
import {makeCornerView} from '../engine/cornerView';

type Status = 'ready' | 'holding' | 'released' | 'finished' | 'missed';
const button = 'min-h-11 rounded-xl border border-slate-600 px-4 py-2 text-sm font-bold hover:bg-slate-800';
const tierName = (level: number) => DRIFT_LEVELS[level - 1]?.label ?? '未蓄滿';
const seconds = (value: number) => value.toFixed(2) + ' 秒';
const crossingPosition = (offset: number) => (offset < 0 ? '偏左 ' : '偏右 ') + Math.abs(offset).toFixed(1) + ' 顆積木';

function CornerRun({index, records}: {index: 0 | 1; records: Map<number, CornerResult[]>}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const control = useRef<HTMLButtonElement>(null);
  const commands = useRef<{hold: () => void; release: () => void; reset: () => void} | null>(null);
  const [status, setStatus] = useState<Status>('ready');
  const [meter, setMeter] = useState({time: 0, speed: 300, tier: 0, charge: 0});
  const [results, setResults] = useState(() => records.get(index) ?? []);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const course = buildCorner(index);
    const draw = makeCornerView(canvas.current!, course);
    let attempt = stageCorner(course);
    let phase: Status = 'ready';
    let history = records.get(index) ?? [];
    let raf = 0;
    let last = 0;
    let lag = 0;
    let source: string | null = null;
    function change(next: Status) {
      phase = next;
      setStatus(next);
    }
    function reset() {
      source = null;
      attempt = stageCorner(course);
      change('ready');
      setMeter({time: 0, speed: 300, tier: 0, charge: 0});
      setNotice('');
      draw(attempt, history[0]);
    }
    function start(id: string) {
      if (phase !== 'ready' || source !== null) return;
      source = id;
      last = performance.now();
      lag = 0;
      change('holding');
    }
    function release(id: string) {
      if (source !== id || phase !== 'holding') return;
      source = null;
      change('released');
    }
    function interrupt() {
      if (phase === 'holding' || phase === 'released') {
        reset();
        setNotice('這趟已中斷，按住即可從入彎處重跑。');
      }
    }
    function keyDown(e: KeyboardEvent) {
      if (e.repeat || (e.code !== 'Space' && !e.code.startsWith('Shift'))) return;
      if (e.code === 'Space' && e.target instanceof HTMLButtonElement && e.target !== control.current) return;
      e.preventDefault();
      start(e.code);
    }
    function keyUp(e: KeyboardEvent) {
      if (e.code === source) { e.preventDefault(); release(e.code); }
    }
    function visibility() { if (document.hidden) interrupt(); }
    function frame(now: number) {
      if (phase === 'holding' || phase === 'released') {
        lag += Math.max(0, Math.min(0.1, (now - last) / 1000));
        while (lag >= PRACTICE_STEP) {
          lag -= PRACTICE_STEP;
          const result = stepCorner(course, attempt, phase === 'holding');
          if (result || attempt.state.time >= 7) {
            source = null;
            if (result && result.releasedAt !== null) {
              draw(attempt, history[0]);
              history = [result, ...history].slice(0, 2);
              records.set(index, history);
              setResults(history);
              change('finished');
            } else {
              setNotice(result ? '壓線前仍在飄移。再跑一次，試著在出彎前放開。' : '時間到，這趟未穿過計時線。可以重跑試試另一個放開時機。');
              change('missed');
              draw(attempt, history[0]);
            }
            break;
          }
        }
        const kart = attempt.state.racers[0];
        setMeter({time: attempt.state.time, speed: kart.speed, charge: kart.driftCharge,
          tier: attempt.releasedAt === null ? driftLevel(kart.driftCharge) : attempt.tier});
        if (phase === 'holding' || phase === 'released') draw(attempt, history[0]);
      }
      last = now;
      raf = requestAnimationFrame(frame);
    }
    commands.current = {hold: () => start('pointer'), release: () => release('pointer'), reset};
    draw(attempt, history[0]);
    raf = requestAnimationFrame(frame);
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    window.addEventListener('blur', interrupt);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      commands.current = null;
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('blur', interrupt);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [index, records]);

  const [recent, previous] = results;
  return <>
    <p className="text-sm leading-relaxed text-slate-300">固定以 300 km/h 入彎，自動給油與回正。按住蓄力，放開出彎，比較抵達方格線的時間。</p>
    <div className="kart-course-map relative overflow-hidden rounded-xl border border-slate-600 bg-slate-900">
      <canvas ref={canvas} aria-label="彎道鳥瞰，黃線是本趟路線，藍色虛線是上趟路線" className="mx-auto block h-[clamp(210px,38dvh,410px)] w-full object-contain" />
    </div>
    <div className="kart-session-data">
      <div className="kart-legend"><span>本趟路線</span><span>上趟路線</span></div>
      <div><strong>{meter.time.toFixed(2)}</strong> 秒</div>
      <div><strong>{Math.round(meter.speed)}</strong> km/h</div>
    </div>
    <div className="kart-charge-scale" aria-label={'蓄力等級：' + tierName(meter.tier)}>
      {DRIFT_LEVELS.map((level, i) => {
        const from = i ? DRIFT_LEVELS[i - 1].charge : 0;
        const progress = status === 'holding' ? (meter.charge - from) / (level.charge - from) : Number(meter.tier > i);
        return <div key={level.label}>
          <span>{level.label} <small>{level.charge.toFixed(2)}s</small></span>
          <i><b style={{width: Math.min(100, Math.max(0, progress * 100)) + '%', background: level.color}} /></i>
        </div>;
      })}
    </div>
    <button type="button" ref={control}
      onPointerDown={e => { if (!e.isPrimary || e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); commands.current?.hold(); }}
      onPointerUp={e => { if (e.isPrimary) commands.current?.release(); }}
      onPointerCancel={() => commands.current?.reset()}
      onContextMenu={e => e.preventDefault()}
      disabled={status !== 'ready' && status !== 'holding'}
      className="w-full touch-none select-none rounded-xl border border-amber-300 bg-amber-400 px-4 py-3 font-black text-slate-950 disabled:opacity-70">
      {status === 'ready' ? '按住飄移 · Space / Shift' : status === 'holding' ? tierName(meter.tier) + ' · 放開出彎' : '已結束蓄力'}
    </button>
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" className={button} onClick={() => {commands.current?.reset(); control.current?.focus({preventScroll:true});}}>重跑此彎</button>
      <span role="status" className="text-sm text-slate-300">{notice || (status === 'released' ? '已放開，前往計時線…' : '')}</span>
    </div>
    {recent && <section aria-label="過線成績" className="rounded-xl border border-cyan-700 bg-slate-900 p-4">
      <h2 className="font-black text-cyan-200">最近過線成績</h2>
      <p className="mt-2 font-bold tabular-nums">用時 {seconds(recent.time)}　·　{Math.round(recent.finishSpeed)} km/h</p>
      <p className="mt-1 text-sm text-slate-300">{seconds(recent.releasedAt!)} 放開（{tierName(recent.tier)}），壓線{crossingPosition(recent.offsetStuds)}。</p>
      {previous && <p className="mt-2 border-t border-slate-700 pt-2 text-sm text-cyan-100">上趟 {seconds(previous.releasedAt!)} 放開（{tierName(previous.tier)}），用時 {seconds(previous.time)}，以 {Math.round(previous.finishSpeed)} km/h 壓線{crossingPosition(previous.offsetStuds)}。這趟{recent.time <= previous.time ? '快' : '慢'}了 {seconds(Math.abs(recent.time - previous.time))}。</p>}
    </section>}
  </>;
}

export function CornerPractice({onExit}: {onExit: () => void}) {
  const [index, setIndex] = useState<0 | 1>(0);
  const [records] = useState(() => new Map<number, CornerResult[]>());
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {title.current?.focus({preventScroll:true});}, []);
  return <main className="kart-practice h-dvh overflow-y-auto bg-slate-950 px-4 py-5 text-slate-50">
    <div className="mx-auto grid max-w-2xl gap-3 pb-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 tabIndex={-1} ref={title} className="text-2xl font-black text-amber-300">彎道飄移練習</h1>
        <button type="button" onClick={onExit} className={button}>返回賽車選單</button>
      </header>
      <div role="group" aria-label="選擇彎道" className="flex flex-wrap gap-2">
        {CORNERS.map((c, i) => <button type="button" key={c.name} aria-pressed={i === index} onClick={() => setIndex(i === 0 ? 0 : 1)}
          className={button + (i === index ? ' bg-cyan-900 text-cyan-100' : '')}>{c.name}</button>)}
      </div>
      <CornerRun key={index} index={index} records={records} />
    </div>
  </main>;
}
