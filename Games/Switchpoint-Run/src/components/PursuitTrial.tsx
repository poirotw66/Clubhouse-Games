import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { haptic } from '@clubhouse/shared/juice';
import { playError, playLose, playMove, playWin } from '@clubhouse/shared/synthAudio';
import { FIXED_DT, MAX_BUFFER, PLAYER_Y, laneCenterX } from '../game/constants';
import { step } from '../game/engine';
import { createFx, triggerHit, triggerSwitch } from '../game/juice';
import {
  PURSUIT_ROUTES,
  PURSUIT_ROUTE_LABEL,
  PURSUIT_TRIAL_IDS,
  createPursuitRun,
  predictClosingRoute,
  pursuitResult,
  pursuitTrial,
  type PursuitResult,
  type PursuitRoute,
  type PursuitTrialId,
} from '../game/pursuitTrial';
import type { PlayerInput, RunState } from '../game/types';
import { GameCanvas } from './GameCanvas';
import './PursuitTrial.css';

type Attempt = { route: PursuitRoute; prediction: PursuitRoute | null };
type CompletedAttempt = Attempt & { result: PursuitResult };
type Phase = { kind: 'preview' } | ({ kind: 'running' } & Attempt) | ({ kind: 'result' } & CompletedAttempt);

const IDLE: PlayerInput = { laneStep: 0, jump: false, slide: false };
const CONTROLS = [
  { keys: ['ArrowLeft', 'KeyA'], label: '← 左移', input: { laneStep: -1 } },
  { keys: ['ArrowRight', 'KeyD'], label: '→ 右移', input: { laneStep: 1 } },
  { keys: ['ArrowUp', 'KeyW'], label: '↑ 跳躍', input: { jump: true } },
  { keys: ['ArrowDown', 'KeyS'], label: '↓ 滑行', input: { slide: true } },
] satisfies Array<{ keys: string[]; label: string; input: Partial<PlayerInput> }>;

function metres(value: number): string {
  return `${value.toFixed(1)} m`;
}

function signedMetres(value: number): string {
  if (Math.abs(value) < 0.05) return '0.0 m';
  return `${value > 0 ? '+' : '−'}${metres(Math.abs(value))}`;
}

export function PursuitTrial({ onExit }: { onExit: () => void }): ReactElement {
  const [trialId, setTrialId] = useState<PursuitTrialId>('comfortable');
  const [phase, setPhase] = useState<Phase>({ kind: 'preview' });
  const [prediction, setPrediction] = useState<PursuitRoute | null>(null);
  const [completed, setCompleted] = useState<Partial<Record<PursuitTrialId, CompletedAttempt>>>({});
  const [paused, setPaused] = useState(false);
  const [hud, setHud] = useState({ gap: 0, progress: 0, locked: false });
  const stateRef = useRef<RunState | null>(null);
  const fxRef = useRef(createFx());
  const inputRef = useRef(IDLE);
  const scrollRef = useRef<HTMLElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const trial = useMemo(() => pursuitTrial(trialId), [trialId]);
  const running = phase.kind === 'running';
  const canTransfer = Boolean(completed.comfortable && completed.tight);
  const gap = running ? hud.gap : trial.gap;
  const nextTrial = !completed.comfortable ? 'comfortable' : !completed.tight ? 'tight' : 'transfer';

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
    titleRef.current?.focus({ preventScroll: true });
  }, [phase.kind, trialId]);

  useEffect(() => {
    if (phase.kind !== 'running' || paused) return;
    let frame = 0;
    let previous = performance.now();
    let accumulator = 0;
    let nextHud = 0;
    const branch = trial.routes[phase.route];
    const advance = (now: number) => {
      const state = stateRef.current;
      if (!state) return;
      accumulator += Math.min(0.1, (now - previous) / 1000);
      previous = now;
      let next = state;
      while (accumulator >= FIXED_DT) {
        accumulator -= FIXED_DT;
        next = step(next, next.activeBranch ? inputRef.current : IDLE, FIXED_DT);
        inputRef.current = IDLE;
        const result = pursuitResult(next, trial.gap);
        if (result) {
          stateRef.current = next;
          const attempt = { route: phase.route, prediction: phase.prediction, result };
          if (result.caught) playLose();
          else playWin();
          setCompleted((current) => ({ ...current, [trialId]: attempt }));
          setPhase({ kind: 'result', ...attempt });
          return;
        }
      }
      stateRef.current = next;
      if (next.hitsTotal > state.hitsTotal) {
        triggerHit(fxRef.current, laneCenterX(next.lane), PLAYER_Y);
        playError();
        haptic('impact');
      }
      if (!state.activeBranch && next.activeBranch) {
        triggerSwitch(fxRef.current, laneCenterX(next.lane), PLAYER_Y - 40, '#34d399');
        playMove();
      }
      if (now >= nextHud) {
        nextHud = now + 80;
        setHud({
          gap: next.buffer,
          progress: Math.max(0, Math.min(100, ((next.distance - trial.lockDistance) / branch.length) * 100)),
          locked: Boolean(next.activeBranch),
        });
      }
      frame = requestAnimationFrame(advance);
    };
    frame = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(frame);
  }, [phase, paused, trial, trialId]);

  useEffect(() => {
    if (!running) return;
    const pauseAway = () => {
      inputRef.current = IDLE;
      setPaused(true);
    };
    const onVisibility = () => {
      if (document.hidden) pauseAway();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.code === 'Escape' || event.code === 'KeyP') {
        event.preventDefault();
        if (!event.repeat) {
          inputRef.current = IDLE;
          setPaused((value) => !value);
        }
        return;
      }
      const control = CONTROLS.find(({ keys }) => keys.includes(event.code));
      if (paused || !control) return;
      event.preventDefault();
      if (!event.repeat) inputRef.current = { ...inputRef.current, ...control.input };
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('blur', pauseAway);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', pauseAway);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [running, paused]);

  function selectTrial(id: PursuitTrialId) {
    setTrialId(id);
    setPrediction(null);
    setPhase({ kind: 'preview' });
  }

  function launch(route: PursuitRoute) {
    stateRef.current = createPursuitRun(trialId, route);
    fxRef.current = createFx();
    inputRef.current = IDLE;
    setHud({ gap: trial.gap, progress: 0, locked: false });
    setPaused(false);
    setPhase({ kind: 'running', route, prediction });
  }

  const closingRoute = predictClosingRoute(trial.routes);

  return (
    <main className={`sr-trial${running ? ' sr-trial-running' : ''}`} ref={scrollRef}>
      <div className="sr-trial-inner">
        <header className="sr-trial-top">
          <button className="sr-trial-button" type="button" onClick={onExit}>← 回到調度中心</button>
          <span>岔道疾走</span>
        </header>

        <section aria-labelledby="pursuit-title" className="sr-trial-header">
          <h1 id="pursuit-title" ref={titleRef} tabIndex={-1}>
            {phase.kind === 'preview' ? '追車距離演練' : phase.kind === 'running' ? trial.name : '本次車距紀錄'}
          </h1>
          {phase.kind === 'preview' && <p>比較同一岔口在兩種起始車距下的走法，再到新岔口做一次判斷。</p>}
        </section>

        {!running && (
          <nav className="sr-trial-stages" aria-label="演練進度">
            {PURSUIT_TRIAL_IDS.map((id) => (
              <button className="sr-trial-button" type="button" key={id}
                aria-current={trialId === id ? 'step' : undefined}
                disabled={id === 'transfer' && !canTransfer}
                onClick={() => selectTrial(id)}>
                {pursuitTrial(id).label}{completed[id] && <span aria-label="已試跑"> ✓</span>}
              </button>
            ))}
          </nav>
        )}

        {phase.kind === 'preview' && (
          <>
            <section className="sr-trial-board" aria-label="目前車距與路線預告">
              <div className="sr-trial-gap" data-tight={gap <= 160}>
                <div className="sr-trial-gap-readout">
                  <span>目前車距</span>
                  <strong>{metres(gap)}</strong>
                  <meter className="sr-trial-meter" aria-label="目前車距" min={0} max={MAX_BUFFER} value={gap} />
                </div>
                <p>{trial.name}<br /><span>車距歸零即被追上</span></p>
              </div>
              <div className="sr-trial-routes" aria-label="可選路線">
                {PURSUIT_ROUTES.map((route) => {
                  const branch = trial.routes[route];
                  const faster = branch.speedMult > 1;
                  return (
                    <article key={route} className="sr-trial-route" data-pace={faster ? 'fast' : 'slow'}>
                      <div className="sr-trial-route-line"><span>{PURSUIT_ROUTE_LABEL[route]}</span><span>{faster ? '↑ 加速' : '↓ 減速'}</span></div>
                      <h2>{branch.name}</h2>
                      <dl>
                        <div><dt>車速</dt><dd>×{branch.speedMult.toFixed(2)}</dd></div>
                        <div><dt>障礙</dt><dd>{branch.density} 處</dd></div>
                        <div><dt>路長</dt><dd>{branch.length} m</dd></div>
                      </dl>
                      <button className="sr-trial-button sr-trial-launch" type="button"
                        disabled={trialId === 'transfer' && prediction === null}
                        onClick={() => launch(route)}>走{PURSUIT_ROUTE_LABEL[route]}</button>
                    </article>
                  );
                })}
              </div>
            </section>

            {trialId === 'transfer' && (
              <fieldset className="sr-trial-predict">
                <legend>哪條路即使零擦撞，追車還是會逼近？</legend>
                <div>
                  {PURSUIT_ROUTES.map((route) => (
                    <label key={route}>
                      <input type="radio" name="pursuit-prediction" value={route}
                        checked={prediction === route} onChange={() => setPrediction(route)} />
                      {PURSUIT_ROUTE_LABEL[route]}
                    </label>
                  ))}
                </div>
                <p>先做預判。再想想目前車距能承受多少減速，決定要不要走障礙較密的加速線。</p>
              </fieldset>
            )}
            <p className="sr-trial-legend">進岔後用 ← → 變道、↑ 跳過低欄、↓ 滑過橫樑，遇到牆就換道。</p>
          </>
        )}

        {phase.kind === 'running' && (
          <section className="sr-trial-live" aria-label="演練跑道與控制">
            <div className="sr-trial-gap" data-tight={gap <= 160}>
              <div className="sr-trial-gap-readout">
                <span>目前車距</span>
                <strong data-testid="pursuit-live-gap">{metres(gap)}</strong>
                <meter className="sr-trial-meter" aria-label="目前車距" min={0} max={MAX_BUFFER} value={gap} />
              </div>
              <div className="sr-trial-live-meta">
                <span>{PURSUIT_ROUTE_LABEL[phase.route]}・{trial.routes[phase.route].name}</span>
                <span>{hud.locked ? '通過進度' : '即將進岔'}</span>
                <progress aria-label="通過進度" value={hud.progress} max={100} />
              </div>
              <button className="sr-trial-button" type="button" onClick={() => {
                inputRef.current = IDLE;
                setPaused((value) => !value);
              }}>{paused ? '繼續' : '暫停'}</button>
            </div>
            <div className="sr-trial-canvas">
              <GameCanvas stateRef={stateRef} fxRef={fxRef} paused={paused} showNextJunction={false} />
              {paused && <span className="sr-trial-pause" role="status">已暫停</span>}
            </div>
            <div className="sr-trial-controls" aria-label="跑道控制">
              {CONTROLS.map(({ label, input }) => (
                <button className="sr-trial-button" type="button" key={label} disabled={paused}
                  onClick={() => { inputRef.current = { ...inputRef.current, ...input }; }}>{label}</button>
              ))}
            </div>
          </section>
        )}

        {phase.kind === 'result' && (
          <section className="sr-trial-report" aria-label="路線結果">
            <div className="sr-trial-report-top">
              <div>
                <p>{trial.label}・{PURSUIT_ROUTE_LABEL[phase.route]}・{trial.routes[phase.route].name}</p>
                <h2>{phase.result.caught ? '被追車追上' : '成功出岔'}</h2>
              </div>
              <div className="sr-trial-delta" data-loss={phase.result.delta < 0}>
                <span>實際車距變化</span>
                <strong>{signedMetres(phase.result.delta)}</strong>
              </div>
            </div>
            <dl className="sr-trial-outcome">
              <div><dt>進岔車距</dt><dd>{metres(phase.result.startGap)}</dd></div>
              <div><dt>{phase.result.caught ? '被追上時' : '出岔車距'}</dt><dd>{metres(phase.result.endGap)}</dd></div>
              <div><dt>擦撞</dt><dd>{phase.result.hits} 次</dd></div>
            </dl>
            <p className="sr-trial-result-note">
              {phase.prediction ? <>
                {phase.prediction === closingRoute ? '預判正確。' : '再看一次速度標示。'}
                {PURSUIT_ROUTE_LABEL[closingRoute]}的{trial.routes[closingRoute].name}會減速，即使零擦撞，追車也會逼近。
                加速線能拉開車距，擦撞失速時仍會掉車距。
              </> : phase.route === closingRoute
                ? '這條路的速度低於追車，即使零擦撞，車距也會一路縮短。'
                : '這條路的速度高於追車，閃過障礙就能拉開車距。擦撞後失速時，追車會趁機逼近。'}
            </p>
            {completed.comfortable && completed.tight && (
              <dl className="sr-trial-compare" aria-label="礦區岔口兩次紀錄">
                {(['comfortable', 'tight'] as const).map((id) => {
                  const attempt = completed[id];
                  if (!attempt) return null;
                  return <div key={id}>
                    <dt>{pursuitTrial(id).label} · {PURSUIT_ROUTE_LABEL[attempt.route]}</dt>
                    <dd>{metres(attempt.result.startGap)} → {metres(attempt.result.endGap)}</dd>
                  </div>;
                })}
              </dl>
            )}
            <div className="sr-trial-actions">
              <button className="sr-trial-button" type="button" onClick={() => selectTrial(trialId)}>重選路線</button>
              {trialId === 'transfer'
                ? <button className="sr-trial-button sr-trial-next" type="button" onClick={onExit}>返回調度中心</button>
                : <button className="sr-trial-button sr-trial-next" type="button" onClick={() => selectTrial(nextTrial)}>
                    {nextTrial === 'transfer' ? '前往新岔口' : `試跑${pursuitTrial(nextTrial).label}`}
                  </button>}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
