import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { BackToMenu } from '@clubhouse/shared/BackToMenu';
import { FIXED_DT, TOWER_DEFS } from '../game/constants';
import {
  advancePractice, cellCenter, PRACTICE_SITES, practiceScenario, practiceTotals,
  predictionTotals, SEGMENTS, SITE_LABELS, startPractice,
  type PracticeRun, type PracticeScenario, type PracticeStage, type SiteId,
} from '../game/routePractice';
import type { Cell } from '../game/types';

import './routePractice.css';

const SITES: SiteId[] = ['A', 'B'];
const SPEED = 3;
const linePoints = (cells: Cell[]) => cells.map((cell) => {
  const { x, y } = cellCenter(cell);
  return `${x},${y}`;
}).join(' ');

function MapBoard({ scenario, run, locked, onSite }: {
  scenario: PracticeScenario;
  run: PracticeRun | null;
  locked: boolean;
  onSite: (site: SiteId) => void;
}): ReactElement {
  const { gridW, gridH, entrance, exit } = {
    gridW: scenario.state.gridW,
    gridH: scenario.state.gridH,
    entrance: cellCenter(scenario.state.entrances[0]),
    exit: cellCenter(scenario.state.exit),
  };
  const center = cellCenter(scenario.tower);
  const shots = run?.events.filter((event) => event.kind === 'shot') ?? [];
  const latest = shots[shots.length - 1];
  const leaks = run?.events.filter((event) => event.kind === 'leak') ?? [];
  const leak = leaks[leaks.length - 1];
  const mapLabel = scenario.site
    ? `分流閘地圖，${scenario.site} 位預覽，路線 ${scenario.route.length - 1} 步`
    : '折返渠地圖，標出甲入場彎和乙下緣走廊';

  return (
    <figure className="ck-lab-figure">
      <div className="ck-lab-map" style={{ aspectRatio: `${gridW} / ${gridH}` }}>
        <svg viewBox={`0 0 ${gridW} ${gridH}`} role="img" aria-label={mapLabel} data-testid="route-practice-board">
          <defs>
            <pattern id="ck-lab-grid" width="1" height="1" patternUnits="userSpaceOnUse">
              <rect width="1" height="1" fill="#162120" stroke="#30413c" strokeWidth=".035" />
              <circle cx=".08" cy=".08" r=".022" fill="#668074" />
            </pattern>
            <pattern id="ck-lab-hatch" width=".2" height=".2" patternUnits="userSpaceOnUse" patternTransform="rotate(42)">
              <rect width=".2" height=".2" fill="#3a3831" />
              <path d="M0 0v.2" stroke="#4d493d" strokeWidth=".09" />
            </pattern>
          </defs>
          <rect width={gridW} height={gridH} fill="url(#ck-lab-grid)" />
          <circle className="ck-lab-radius" cx={center.x} cy={center.y} r={scenario.range} />
          {scenario.state.rocks.map(({ x, y }) => (
            <g key={`${x},${y}`}>
              <rect x={x + 0.07} y={y + 0.07} width=".86" height=".86" rx=".08" fill="url(#ck-lab-hatch)" stroke="#82715a" strokeWidth=".03" />
              <path d={`M${x + 0.15} ${y + 0.85}v-.67h.68`} fill="none" stroke="#746651" strokeWidth=".023" />
            </g>
          ))}
          <polyline className="ck-lab-route" points={linePoints(scenario.route)} />
          {scenario.site
            ? scenario.covered.map(({ from, to }, i) => (
                <line className="ck-lab-covered" key={i} x1={from.x} y1={from.y} x2={to.x} y2={to.y} />
              ))
            : SEGMENTS.map(({ id, start, end }) => (
                <polyline key={id} className={`ck-lab-segment ck-lab-segment--${id}`} points={linePoints(scenario.route.slice(start, end + 1))} />
              ))}
          <g className="ck-lab-port">
            <rect x={entrance.x - 0.34} y={entrance.y - 0.27} width=".68" height=".54" rx=".1" />
            <text x={entrance.x} y={entrance.y}>入</text>
          </g>
          <g className={`ck-lab-port ck-lab-port--exit ${leak ? 'ck-lab-port--leak' : ''}`} data-testid={leak ? 'route-practice-leak' : undefined}>
            <rect x={exit.x - 0.34} y={exit.y - 0.27} width=".68" height=".54" rx=".1" />
            <text x={exit.x} y={exit.y}>出</text>
            {leak && <circle cx={leak.x} cy={leak.y} r=".43" fill="none" stroke="#ff998a" strokeWidth=".05" />}
            {leak && <text className="ck-lab-leak-label" x={exit.x} y={exit.y - 0.63}>{leaks.length} 漏</text>}
          </g>
          {!scenario.site && (
            <>
              <text className="ck-lab-map-label ck-lab-map-label--entry" x="1.82" y="3.02">甲</text>
              <text className="ck-lab-map-label ck-lab-map-label--bottom" x="3.66" y="4.12">乙</text>
            </>
          )}
          <g className="ck-lab-tower" transform={`translate(${center.x} ${center.y})`}>
            <circle r=".31" />
            <path d="M-.17 -.11 Q0 .14 .17 -.11 M0 -.17V.15 M-.06 -.1L0 -.18l.06 .08" />
          </g>
          {shots.map((shot, i) => <circle key={i} className="ck-lab-shot" cx={shot.x} cy={shot.y} r=".083" />)}
          {latest && run && run.state.phase === 'wave' && run.state.waveElapsed - latest.time < 0.25 && (
            <line className="ck-lab-tracer" x1={center.x} y1={center.y} x2={latest.x} y2={latest.y} />
          )}
          {run?.state.enemies.filter((enemy) => !enemy.dead).map((enemy) => (
            <g key={enemy.id} transform={`translate(${enemy.worldX} ${enemy.worldY})`} className="ck-lab-enemy">
              <rect x="-.12" y="-.12" width=".24" height=".24" rx=".06" transform="rotate(45)" />
              <path d={`M-.13 -.26h${0.26 * enemy.hp / enemy.maxHp}`} />
            </g>
          ))}
        </svg>
        {scenario.site && SITES.map((site) => {
          const { x, y } = PRACTICE_SITES[site];
          return (
            <button
              key={site}
              type="button"
              className="ck-lab-map-choice"
              style={{ left: `${(x + 0.5) / gridW * 100}%`, top: `${(y + 0.5) / gridH * 100}%` }}
              aria-label={`地圖選位 ${site}・${SITE_LABELS[site]}`}
              aria-pressed={site === scenario.site}
              disabled={locked}
              onClick={() => onSite(site)}
            >
              <span>{site}</span>
            </button>
          );
        })}
      </div>
      <figcaption className="ck-lab-legend">
        <span><i className="ck-lab-key ck-lab-key--route" />敵軍路線</span>
        <span><i className="ck-lab-key ck-lab-key--range" />{scenario.site ? '射程圈／圈內路段' : '射程圈'}</span>
        <span><i className="ck-lab-key ck-lab-key--shot" />實際命中位置</span>
        <span><i className="ck-lab-key ck-lab-key--leak" />漏怪出口</span>
      </figcaption>
    </figure>
  );
}

type Session = {
  stage: PracticeStage;
  active: PracticeRun | null;
  reports: Partial<Record<SiteId, PracticeRun>>;
};

export function RoutePractice({ onBack }: { onBack: () => void }): ReactElement {
  const [session, setSession] = useState<Session>({ stage: { kind: 'comparison', site: 'A' }, active: null, reports: {} });
  const { stage, active, reports } = session;
  const comparison = stage.kind === 'comparison';
  const site = comparison ? stage.site : null;
  const scenario = useMemo(() => practiceScenario(site ? { kind: 'comparison', site } : { kind: 'prediction', choice: null }), [site]);
  const displayed = active ?? (site ? reports[site] ?? null : null);
  const playing = active?.state.phase === 'wave';
  const complete = Boolean(displayed && displayed.state.phase !== 'wave');
  const both = reports.A && reports.B;
  const heading = useRef<HTMLHeadingElement>(null);
  const action = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    heading.current?.focus();
  }, [comparison]);

  useEffect(() => {
    if (complete) action.current?.focus({ preventScroll: true });
  }, [complete]);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let prior = performance.now();
    let accumulated = 0;
    const update = (now: number) => {
      frame = requestAnimationFrame(update);
      accumulated += Math.min(100, now - prior) * SPEED / 1000;
      prior = now;
      const ticks = Math.floor(accumulated / FIXED_DT);
      if (!ticks) return;
      accumulated -= ticks * FIXED_DT;
      setSession((previous) => {
        if (!previous.active || previous.active.state.phase !== 'wave') return previous;
        const run = advancePractice(previous.active, ticks);
        if (run.scenario.site && run.state.phase !== 'wave') {
          return { ...previous, active: null, reports: { ...previous.reports, [run.scenario.site]: run } };
        }
        return { ...previous, active: run };
      });
    };
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  function chooseSite(next: SiteId): void {
    setSession((prev) => ({ ...prev, stage: { kind: 'comparison', site: next }, active: null }));
  }

  function runSite(next: SiteId): void {
    const trial = { kind: 'comparison', site: next } satisfies PracticeStage;
    setSession((prev) => ({ ...prev, stage: trial, active: startPractice(practiceScenario(trial)) }));
  }

  const totals = displayed ? practiceTotals(displayed) : null;
  const prediction = !comparison && complete && displayed ? predictionTotals(displayed) : null;
  const winner = prediction
    ? prediction.entry === prediction.bottom ? null : prediction.entry > prediction.bottom ? 'entry' : 'bottom'
    : null;
  const other = site === 'A' ? 'B' : 'A';

  return (
    <main className="ck-lab">
      <BackToMenu onBackToTitle={onBack} />
      <div className="ck-lab-shell">
        <header className="ck-lab-header">
          <div>
            <p>{comparison ? '分流閘・配置比較' : '折返渠・路段預測'}</p>
            <h1 tabIndex={-1} ref={heading}>{comparison ? '塔位實驗' : '哪段會挨更多箭？'}</h1>
          </div>
          <span>第 1 波 <b>·</b> {TOWER_DEFS.crossbow.name}</span>
        </header>

        <div className="ck-lab-console">
          <div className="ck-lab-field">
            <MapBoard scenario={scenario} run={displayed} locked={playing} onSite={chooseSite} />
            <dl className="ck-lab-stats">
              <div><dt>路線步數</dt><dd>{scenario.route.length - 1}<small> 步</small></dd></div>
              <div><dt>圈內路段</dt><dd>{scenario.coveredLength.toFixed(1)}<small> 格</small></dd></div>
              <div><dt>開火</dt><dd>{totals?.shots ?? '—'}<small> 發</small></dd></div>
              <div><dt>漏怪</dt><dd>{totals?.leaks ?? '—'}<small> 隻</small></dd></div>
            </dl>
          </div>

          <section className="ck-lab-controls" aria-label={comparison ? '比較操作' : '預測操作'}>
            <h2>{comparison ? '選一個位置放塔' : '先選路段，再放行'}</h2>
            <p>
              {comparison
                ? `原路 ${scenario.originalSteps} 步。兩次用同一座弩台，迎擊同一波步兵玩偶。`
                : '甲、乙各長四步。看弩台射程和敵軍接近的方向，猜哪段會收到更多次攻擊。'}
            </p>
            <div className="ck-lab-options">
              {comparison
                ? SITES.map((option) => (
                    <button key={option} type="button" aria-pressed={option === site} disabled={playing} onClick={() => chooseSite(option)}>
                      <b>{option}</b> {SITE_LABELS[option]}{reports[option] && <span className="ck-lab-observed">已測</span>}
                    </button>
                  ))
                : SEGMENTS.map(({ id, label }) => (
                    <button
                      key={id}
                      type="button"
                      className={`ck-lab-choice--${id}`}
                      aria-pressed={stage.choice === id}
                      disabled={playing || complete}
                      onClick={() => setSession((prev) => ({ ...prev, stage: { kind: 'prediction', choice: id } }))}
                    >{label}</button>
                  ))}
            </div>
            {playing ? (
              <p className="ck-lab-running" role="status">實戰進行中 · {SPEED} 倍速</p>
            ) : site ? (
              complete ? (
                <button ref={action} type="button" className="ck-lab-primary" onClick={() => runSite(other)}>改用 {other} 位重跑同一波</button>
              ) : (
                <button type="button" className="ck-lab-primary" onClick={() => runSite(site)}>
                  用 {site} 位開始這一波
                </button>
              )
            ) : prediction ? (
              <button
                ref={action}
                type="button"
                className="ck-lab-primary"
                onClick={() => setSession((prev) => ({ ...prev, stage: { kind: 'prediction', choice: null }, active: null }))}
              >再猜一次</button>
            ) : (
              <button
                type="button"
                className="ck-lab-primary"
                disabled={stage.kind !== 'prediction' || stage.choice == null}
                onClick={() => setSession((prev) => ({ ...prev, active: startPractice(scenario) }))}
              >開始驗證</button>
            )}
            {totals && complete && comparison && (
              <p className="ck-lab-observed" role="status">{site} 位戰報 · 擊倒 {totals.kills} 隻，漏怪 {totals.leaks} 隻</p>
            )}
          </section>
        </div>

        {both && comparison && (
          <section className="ck-lab-debrief" aria-labelledby="ck-lab-compare">
            <h2 id="ck-lab-compare">同波戰報</h2>
            <table>
              <thead><tr><th scope="col">塔位</th><th scope="col">步數</th><th scope="col">圈內格數</th><th scope="col">開火</th><th scope="col">擊倒</th><th scope="col">漏怪</th></tr></thead>
              <tbody>
                {SITES.map((option) => {
                  const report = reports[option];
                  if (!report) return null;
                  const { steps, covered, shots, kills, leaks } = practiceTotals(report);
                  return <tr key={option}><th scope="row">{option}・{SITE_LABELS[option]}</th><td>{steps}</td><td>{covered.toFixed(1)}</td><td>{shots}</td><td>{kills}</td><td>{leaks}</td></tr>;
                })}
              </tbody>
            </table>
            <p>A 位把敵軍趕到下緣，增加的步數大多落在射程外。B 位讓敵軍沿著射程走過轉角，弩台能多開幾發。</p>
            <button type="button" className="ck-lab-primary" disabled={playing} onClick={() => setSession((prev) => ({ ...prev, stage: { kind: 'prediction', choice: null }, active: null }))}>
              前往新地圖・折返渠 →
            </button>
          </section>
        )}

        {prediction && stage.kind === 'prediction' && (
          <section className="ck-lab-debrief" aria-live="polite" aria-labelledby="ck-lab-prediction">
            <h2 id="ck-lab-prediction">{winner == null ? '兩段開火次數相同' : stage.choice === winner ? '預測命中' : '實測結果不同'}</h2>
            <p className="ck-lab-prediction-counts">
              {SEGMENTS.map(({ id, label }) => <span key={id}>{label} <strong>{prediction[id]} 發</strong></span>)}
            </p>
            <p>你選了{SEGMENTS.find(({ id }) => id === stage.choice)?.label}。甲段在射程邊緣，乙段沿下緣經過弩台，圈內的路更長。圖上的圓點是弩箭實際命中的位置。</p>
            <button type="button" className="ck-lab-secondary" onClick={() => chooseSite('A')}>← 回到塔位比較</button>
          </section>
        )}
      </div>
    </main>
  );
}
