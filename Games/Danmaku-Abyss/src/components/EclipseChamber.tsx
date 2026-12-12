import { useEffect, useReducer, useRef, useState } from 'react';
import { playGoal, playImpact, playLose, playTone, playWin } from '@clubhouse/shared/synthAudio';
import { fxMultiplier } from '@clubhouse/shared/juice';
import { Eclipse, schools, forms } from '../game/eclipse';
import { eclipseArt } from './eclipseArt';
import './eclipse.css';

const bestKey = 'danmaku-abyss:eclipse-v1';
function record(score: number) {
  try {
    const old = Number(localStorage.getItem(bestKey));
    const best = Number.isSafeInteger(old) ? Math.max(old, score) : score;
    if (score) localStorage.setItem(bestKey, String(best));
    return best;
  } catch {
    return score;
  }
}

export default function EclipseChamber({ exit }: { exit: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [paused, setPaused] = useState(false);
  const [best, setBest] = useState(() => record(0));
  const [muted, mute] = useState(false);
  const silent = useRef(false);
  const [, update] = useReducer((n) => n + 1, 0);
  const drag = useRef<{ x: number; y: number; id: number } | null>(null);

  function newGame(i: number) {
    const run = new Eclipse(i, (event) => {
      if (event === 'lost' || event === 'victory') setBest(record(run.score));
      if (!silent.current) {
        if (event === 'pulse') playTone(266, 'triangle', 0.32);
        if (event === 'hurt') playImpact();
        if (event === 'lost') playLose();
        if (event === 'victory') playWin();
        if (event === 'tune') playGoal();
        if (event === 'graze') playTone(890 + (run.grazes % 5) * 75, 'sine', 0.1, 0, 0.026);
      }
      if (run.phase !== 'run' || event === 'pulse') update();
    });
    return run;
  }
  const [g, setGame] = useState(() => newGame(1));
  function start(repair: boolean) {
    if (!muted) playGoal();
    g.begin(repair);
    update();
  }
  const playing = g.phase === 'run';
  useEffect(() => {
    const keys = new Set<string>();
    const c = canvas.current!.getContext('2d')!;
    const reduced = fxMultiplier() < 1 || matchMedia('(prefers-reduced-motion:reduce)').matches;
    c.setTransform(2, 0, 0, 2, 0, 0);
    eclipseArt(c, g, reduced);
    if (!playing || paused) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.code === 'KeyP') setPaused(true);
      if (e.code === 'Space' && e.target instanceof HTMLButtonElement) return;
      if (e.key.startsWith('Arrow') || e.code === 'Space') {
        e.preventDefault();
        if (e.code === 'Space' && !e.repeat) g.pulse();
        keys.add(e.key);
      }
    };
    const release = (e: KeyboardEvent) => keys.delete(e.key);
    const blur = () => setPaused(true);
    function visibility() {
      if (document.hidden) blur();
    }
    window.addEventListener('keydown', key);
    window.addEventListener('keyup', release);
    window.addEventListener('blur', blur);
    document.addEventListener('visibilitychange', visibility);
    let last = performance.now(),
      refresh = 0,
      raf = 0;
    const frame = (now: number) => {
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
      last = now;
      const dx = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
      const dy = Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp'));
      const n = Math.max(1, Math.ceil(dt * 90));
      const step = ((dt / n) * (keys.has('Shift') ? 76 : 210)) / Math.max(1, Math.hypot(dx, dy));
      for (let i = 0; i < n; i++) g.tick(dt / n, dx * step, dy * step);
      eclipseArt(c, g, reduced);
      if (now - refresh >= 66 || g.phase !== 'run') {
        update();
        refresh = now;
      }
      if (g.phase === 'run') raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      drag.current = null;
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', release);
      window.removeEventListener('blur', blur);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [g, playing, paused]);

  const choose = g.phase === 'ready';
  const form = forms[g.form];
  const school = schools[g.school];
  return (
    <main className="eclipse">
      <header inert={!playing || paused}>
        <button onClick={exit}>← 大廳</button>
        <b>星蝕三相</b>
        <button
          onClick={() => {
            silent.current = !muted;
            mute(!muted);
          }}
        >
          {muted ? '開聲' : '靜音'}
        </button>
      </header>
      <div className="ec-stage">
        <div className="ec-panel">
          <small>ECLIPSE　/　0{g.form + 1}</small>
          <h2 style={{ color: form.color }}>{form.name}</h2>
          <p>{form.move}</p>
          <progress aria-label="首領體力" value={g.hp} max={form.hp} style={{ accentColor: form.color }} />
          <strong>
            {Math.ceil(g.hp)} / {form.hp}　 · 　{Math.ceil(g.remaining)} 秒
          </strong>
        </div>
        <div className="ec-glass">
          <canvas
            width="720"
            height="960"
            ref={canvas}
            aria-label="拖曳避開彈幕"
            onPointerDown={(e) => {
              if (!e.isPrimary || !playing || paused) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
            }}
            onPointerMove={(e) => {
              const p = drag.current;
              if (!p || p.id !== e.pointerId || g.phase !== 'run' || paused) return;
              const scale = 360 / e.currentTarget.clientWidth;
              g.x = Math.max(10, Math.min(350, g.x + (e.clientX - p.x) * scale));
              g.y = Math.max(152, Math.min(468, g.y + (e.clientY - p.y) * scale));
              p.x = e.clientX;
              p.y = e.clientY;
            }}
            onLostPointerCapture={(e) => {
              if (e.pointerId === drag.current?.id) drag.current = null;
            }}
          />
        </div>
        <div className="ec-panel ec-vitals">
          <small style={{ color: school.color }}>
            {school.name}　× {g.power.toFixed(2)}
          </small>
          <h2>{g.score} 分</h2>
          <p>
            護盾 {g.life}　擦彈 {g.grazes}
          </p>
          <strong>{g.close ? '近距增幅' : '遠距連線'}</strong>
          <p className="ec-help">
            方向鍵或拖曳移動
            <br />
            靠近提高傷害，擦彈充能
            <br />
            空白鍵釋放脈衝
          </p>
        </div>
      </div>
      <footer inert={!playing || paused}>
        <button onClick={() => setPaused(true)} disabled={!playing}>
          暫停
        </button>
        <button
          className="ec-skill"
          disabled={!playing || g.charge < 100}
          onClick={(e) => {
            e.currentTarget.blur();
            g.pulse();
          }}
        >
          脈衝消彈　{Math.floor(g.charge)}%
        </button>
      </footer>
      {(!playing || paused) && (
        <div className="ec-scrim">
          <section className="eclipse-dock" role="dialog" aria-modal="true" aria-label="星蝕三相">
            {paused ? (
              <>
                <h2>時間凍結</h2>
                <button className="ec-start" onClick={() => setPaused(false)}>
                  繼續
                </button>
              </>
            ) : choose ? (
              <>
                <small>星蝕三相　／　最高 {best} 分</small>
                <h2>選擇共鳴流派</h2>
                <p>
                  每相限時 24 秒。方向鍵或拖曳閃避，靠近首領自動增傷。擦過光點蓄能，按空白鍵或點脈衝消彈。
                </p>
                {schools.map((s, i) => (
                  <button key={s.name} aria-pressed={g.school === i} onClick={() => setGame(newGame(i))}>
                    <b style={{ color: s.color }}>{s.name}</b>　{s.hint}
                  </button>
                ))}
                <button className="ec-start" onClick={() => start(false)}>
                  挑戰織月蛾
                </button>
              </>
            ) : g.phase === 'tune' ? (
              <>
                <small>
                  第 {g.form + 1} 相突破　／　護盾 {g.life}
                </small>
                <h2>下一相 · {forms[g.form + 1].name}</h2>
                <p>{forms[g.form + 1].move}</p>
                <button onClick={() => start(false)}>增幅　連線傷害 +35%</button>
                <button onClick={() => start(true)}>修復　護盾 +2，脈衝充滿</button>
              </>
            ) : (
              <>
                <div className="club-report" />
                <h2>{g.phase === 'clear' ? '三相破曉' : g.life ? '時間耗盡' : '護盾耗盡'}</h2>
                <p>
                  {school.name} · {g.score} 分　最高 {best} 分
                </p>
                <p>
                  擦彈 {g.grazes}　受擊 {g.hits}　用時 {g.time.toFixed(1)} 秒
                </p>
                <button
                  className="ec-start"
                  onClick={() => {
                    const fresh = newGame(g.school);
                    fresh.begin();
                    setGame(fresh);
                  }}
                >
                  再試一次
                </button>
                <button onClick={() => setGame(newGame(g.school))}>重選流派</button>
              </>
            )}
            <button onClick={exit}>返回主選單</button>
          </section>
        </div>
      )}
    </main>
  );
}
