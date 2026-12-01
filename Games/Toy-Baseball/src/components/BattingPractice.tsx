import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, CircleHelp, RotateCcw } from 'lucide-react';
import {
  PRACTICE_TIMELINE_MS,
  WINDUP_MS,
  practiceBallAt,
  practiceDelivery,
  practiceImprovement,
  practiceResult,
  type PracticeDelivery,
  type PracticeMode,
  type PracticeResult,
  type TimingGuess,
} from '../battingPractice';
import { drawBatterSprite, drawPitcherSprite, fieldDirtImage, fieldGrassImage } from '../fieldArt';
import { MOUND, PITCH_DEFS, PLATE_Y } from '../pitching';

const MODES: ReadonlyArray<{ id: PracticeMode; label: string }> = [
  { id: 'fastball', label: '速球' },
  { id: 'changeup', label: '變速球' },
  { id: 'mixed', label: '混合盲測' },
];

interface ActivePitch {
  startedAt: number;
  mode: PracticeMode;
  delivery: PracticeDelivery;
  first: PracticeResult | null;
  swingMs: number | null;
  pausedAt: number | null;
}

interface CompletedPitch {
  attempt: PracticeResult;
  first: PracticeResult | null;
  guess: TimingGuess | null;
}

const FIELD_WIDTH = 600;
const FIELD_HEIGHT = 414;
const fieldX = (x: number) => FIELD_WIDTH / 2 + (x - MOUND.x) * 1.25;
const fieldY = (y: number) => 44 + y * 0.63;

function drawPracticeField(
  ctx: CanvasRenderingContext2D,
  active: ActivePitch | null,
  time: number,
  handedness: 'left' | 'right',
) {
  const grass = fieldGrassImage();
  const dirt = fieldDirtImage();
  ctx.fillStyle = '#17342c';
  ctx.fillRect(0, 0, FIELD_WIDTH, FIELD_HEIGHT);
  if (grass.complete && grass.naturalWidth > 0) ctx.drawImage(grass, 0, 0, FIELD_WIDTH, FIELD_HEIGHT);
  ctx.fillStyle = 'rgba(5, 24, 22, 0.5)';
  ctx.fillRect(0, 0, FIELD_WIDTH, FIELD_HEIGHT);

  const x = fieldX(MOUND.x);
  const moundY = fieldY(MOUND.y);
  const plateY = fieldY(PLATE_Y);
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x, plateY + 5, 142, 72, 0, 0, Math.PI * 2);
  ctx.ellipse(x, moundY, 62, 32, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#9b5c42';
  ctx.fillRect(0, 0, FIELD_WIDTH, FIELD_HEIGHT);
  if (dirt.complete && dirt.naturalWidth > 0) ctx.drawImage(dirt, 0, 0, FIELD_WIDTH, FIELD_HEIGHT);
  ctx.fillStyle = 'rgba(88, 46, 34, .32)';
  ctx.fillRect(0, 0, FIELD_WIDTH, FIELD_HEIGHT);
  ctx.restore();

  ctx.strokeStyle = 'rgba(252, 242, 212, .85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(8, 65);
  ctx.lineTo(x, plateY);
  ctx.lineTo(FIELD_WIDTH - 8, 65);
  ctx.stroke();
  ctx.strokeRect(x - 95, plateY - 25, 61, 65);
  ctx.strokeRect(x + 34, plateY - 25, 61, 65);
  ctx.fillStyle = '#fff8dc';
  ctx.beginPath();
  ctx.moveTo(x - 17, plateY - 8);
  ctx.lineTo(x + 17, plateY - 8);
  ctx.lineTo(x + 17, plateY + 3);
  ctx.lineTo(x, plateY + 15);
  ctx.lineTo(x - 17, plateY + 3);
  ctx.closePath();
  ctx.fill();

  const elapsed = active ? (active.pausedAt ?? time) - active.startedAt : 0;
  const afterRelease = elapsed >= WINDUP_MS;
  const windup = active && !afterRelease ? Math.sin(Math.PI * elapsed / WINDUP_MS) : 0;
  const pitcherX = x - 30 - windup * 13;
  const pitcherY = moundY - 15 - windup * 12;
  const batterX = x + (handedness === 'right' ? -65 : 65);
  const batterY = plateY + 14;

  ctx.fillStyle = '#b75442';
  ctx.beginPath();
  ctx.arc(pitcherX, pitcherY, 25, 0, Math.PI * 2);
  ctx.fill();
  drawPitcherSprite(ctx, pitcherX, pitcherY, 46);
  ctx.fillStyle = '#386b82';
  ctx.beginPath();
  ctx.arc(batterX, batterY, 28, 0, Math.PI * 2);
  ctx.fill();
  drawBatterSprite(ctx, batterX, batterY, 52);

  const swingAge = active && active.swingMs !== null ? elapsed - active.swingMs : 1000;
  const swingProgress = swingAge >= 0 && swingAge < 290 ? Math.min(1, swingAge / 190) : 0;
  const side = handedness === 'right' ? 1 : -1;
  ctx.save();
  ctx.translate(batterX + 14 * side, batterY - 7);
  ctx.scale(side, 1);
  ctx.rotate(-2.1 + swingProgress * 3.5);
  ctx.strokeStyle = '#f4cb94';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(48, 0);
  ctx.stroke();
  ctx.restore();

  if (!active) return;

  if (active.mode !== 'mixed') {
    ctx.strokeStyle = '#8bf2e1';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(x - 33, plateY);
    ctx.lineTo(x + 33, plateY);
    ctx.stroke();
    ctx.setLineDash([]);
    if (afterRelease) {
      const progress = Math.min(1, (elapsed - WINDUP_MS) / (active.delivery.plateMs - WINDUP_MS));
      ctx.fillStyle = '#284a43';
      ctx.fillRect(16, FIELD_HEIGHT - 17, FIELD_WIDTH - 32, 4);
      ctx.fillStyle = '#8bf2e1';
      ctx.fillRect(16, FIELD_HEIGHT - 17, (FIELD_WIDTH - 32) * progress, 4);
    }
  }

  const ball = practiceBallAt(active.delivery, elapsed);
  if (!ball) return;

  ctx.fillStyle = 'rgba(8, 23, 17, 0.48)';
  ctx.beginPath();
  ctx.ellipse(fieldX(ball.x), fieldY(ball.y), 7, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  for (const delay of [70, 46, 23]) {
    const trail = practiceBallAt(active.delivery, elapsed - delay);
    if (!trail) continue;
    ctx.fillStyle = `rgba(255, 246, 211, ${0.55 - delay / 180})`;
    ctx.beginPath();
    ctx.arc(fieldX(trail.x), fieldY(trail.y) - Math.max(0, trail.z) * 0.7, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  const ballX = fieldX(ball.x);
  const ballY = fieldY(ball.y) - Math.max(0, ball.z) * 0.7;
  ctx.fillStyle = '#171b15';
  ctx.beginPath();
  ctx.arc(ballX, ballY, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff9e2';
  ctx.beginPath();
  ctx.arc(ballX, ballY, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ad473c';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(ballX - 4, ballY + 1, 5, -0.9, 1.2);
  ctx.stroke();
}

function timingText(delta: number) {
  if (delta === 0) return '與進壘同時';
  return `${delta < 0 ? '早' : '晚'} ${Math.abs(delta)} 毫秒`;
}

const timelinePercent = (ms: number) => `${(ms / PRACTICE_TIMELINE_MS) * 100}%`;

function Timeline({ pitch }: { pitch: CompletedPitch }) {
  const { attempt, first } = pitch;
  const improvement = first ? practiceImprovement(first, attempt) : null;
  return (
    <div className="space-y-3" data-testid="practice-result">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <strong className="text-amber-100">{PITCH_DEFS[attempt.delivery.pitch].label}</strong>
        <span className="text-sm font-bold text-zinc-100">
          {attempt.kind === 'take' ? '這球沒有揮棒' : `${attempt.contact ? '擊中' : '揮空'} · ${timingText(attempt.deltaMs)}`}
        </span>
      </div>
      <div className="relative mx-1 h-10" aria-hidden="true">
        <div className="absolute inset-x-0 top-4 h-px bg-zinc-500" />
        <i className="absolute top-[10px] h-3 w-px bg-zinc-400" style={{ left: timelinePercent(WINDUP_MS) }} />
        <i className="absolute top-1 h-7 w-0.5 -translate-x-1/2 bg-teal-200" style={{ left: timelinePercent(attempt.delivery.plateMs) }} />
        {first?.kind === 'swing' && <i className="absolute top-4 size-2.5 -translate-x-1/2 rounded-full border-2 border-zinc-300 bg-[#1a201e]" style={{ left: timelinePercent(first.swingMs) }} />}
        {attempt.kind === 'swing' && <i className="absolute top-1.5 size-2.5 -translate-x-1/2 rotate-45 border border-zinc-950 bg-amber-300" style={{ left: timelinePercent(attempt.swingMs) }} />}
        <span className="absolute bottom-0 left-0 text-[10px] text-zinc-400">起手</span>
        <span className="absolute bottom-0 -translate-x-1/2 text-[10px] text-zinc-400" style={{ left: timelinePercent(WINDUP_MS) }}>出手</span>
        <span className="absolute bottom-0 right-0 text-[10px] text-zinc-400 tabular-nums">{PRACTICE_TIMELINE_MS / 1000} 秒</span>
      </div>
      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs tabular-nums">
        <li className="text-teal-200">│ 進壘 {Math.round(attempt.delivery.plateMs)} 毫秒</li>
        {attempt.kind === 'swing' && <li className="text-amber-200">◆ {first ? '這次' : '揮棒'} {Math.round(attempt.swingMs)} 毫秒</li>}
        {first?.kind === 'swing' && <li className="text-zinc-300">○ 第一次 {Math.round(first.swingMs)} 毫秒</li>}
      </ul>
      {pitch.guess && (
        <p className="text-xs text-zinc-300">你猜{pitch.guess === 'early' ? '偏早' : '偏晚'}，實際{attempt.kind === 'swing' ? timingText(attempt.deltaMs) : '未揮棒'}。</p>
      )}
      {improvement !== null && (
        <p className="rounded-lg bg-teal-950/80 px-3 py-2 text-sm font-bold text-teal-100" data-testid="practice-comparison">
          {improvement > 0 ? `比第一次更接近進壘 ${improvement} 毫秒` : improvement < 0 ? `比第一次多差 ${Math.abs(improvement)} 毫秒` : '與第一次相差一樣多'}
        </p>
      )}
    </div>
  );
}

export function BattingPractice({ onClose, handedness }: { onClose: () => void; handedness: 'left' | 'right' }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const activeRef = useRef<ActivePitch | null>(null);
  const [mode, setMode] = useState<PracticeMode>('fastball');
  const [phase, setPhase] = useState<'ready' | 'windup' | 'flight' | 'swung'>('ready');
  const [completed, setCompleted] = useState<CompletedPitch | null>(null);
  const [stats, setStats] = useState({ pitches: 0, contacts: 0 });
  const running = phase !== 'ready';
  const awaitingGuess = mode === 'mixed' && completed?.attempt.kind === 'swing' && !completed.first && !completed.guess;

  const begin = (repeat = false) => {
    if (activeRef.current || (repeat && !completed)) return;
    activeRef.current = {
      startedAt: performance.now(),
      mode,
      delivery: repeat && completed ? completed.attempt.delivery : practiceDelivery(mode),
      first: repeat && completed ? completed.first ?? (completed.attempt.kind === 'swing' ? completed.attempt : null) : null,
      swingMs: null,
      pausedAt: document.hidden ? performance.now() : null,
    };
    setCompleted(null);
    setPhase('windup');
  };

  const swing = () => {
    const active = activeRef.current;
    if (!active || active.swingMs !== null || active.pausedAt !== null || document.hidden) return;
    const elapsed = performance.now() - active.startedAt;
    if (elapsed > active.delivery.endMs) return;
    active.swingMs = elapsed;
    setPhase('swung');
  };

  useEffect(() => {
    titleRef.current?.focus();
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    let animation = 0;
    const draw = (time: number) => {
      const active = activeRef.current;
      if (active && active.pausedAt === null) {
        const elapsed = time - active.startedAt;
        if (elapsed >= active.delivery.endMs) {
          const attempt = practiceResult(active.delivery, active.swingMs);
          activeRef.current = null;
          setCompleted({ attempt, first: active.first, guess: null });
          setStats((old) => ({ pitches: old.pitches + 1, contacts: old.contacts + Number(attempt.kind === 'swing' && attempt.contact) }));
          setPhase('ready');
        } else if (elapsed >= WINDUP_MS && active.swingMs === null) {
          setPhase('flight');
        }
      }
      drawPracticeField(ctx, activeRef.current, time, handedness);
      animation = requestAnimationFrame(draw);
    };
    const visibility = () => {
      const active = activeRef.current;
      if (!active) return;
      const time = performance.now();
      if (document.hidden) active.pausedAt ??= time;
      else if (active.pausedAt !== null) {
        active.startedAt += time - active.pausedAt;
        active.pausedAt = null;
      }
    };
    animation = requestAnimationFrame(draw);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      cancelAnimationFrame(animation);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [handedness]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      if (event.code === 'Space' && activeRef.current) {
        event.preventDefault();
        swing();
      } else if (event.code === 'KeyR' && completed && !awaitingGuess) {
        event.preventDefault();
        begin(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [completed, mode, awaitingGuess]);

  return (
    <main className="baseball-practice w-full max-w-5xl px-1 pb-4 sm:px-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-white/10 pb-3 sm:mb-6">
        <h1 tabIndex={-1} ref={titleRef} className="text-2xl font-extrabold tracking-tight text-amber-50 focus:outline-none sm:text-4xl">打擊節奏練習</h1>
        <button type="button" onClick={onClose} className="baseball-practice-button inline-flex min-h-11 items-center gap-2 px-3 text-xs"><ArrowLeft aria-hidden="true" size={16} />回到主選單</button>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:gap-5">
        <section className="min-w-0 overflow-hidden rounded-2xl border border-white/15 bg-[#131e19]">
          <div className="grid grid-cols-3 gap-2 p-2 sm:p-3" aria-label="練習球路" role="group">
            {MODES.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                disabled={running}
                aria-pressed={mode === id}
                className="baseball-practice-button min-h-11 px-1 text-xs sm:text-sm"
                onClick={() => { setMode(id); setCompleted(null); }}
              >{label}</button>
            ))}
          </div>
          <div className="relative border-y border-white/10">
            <canvas aria-label="從投手丘飛向本壘的練習球" ref={canvasRef} width={FIELD_WIDTH} height={FIELD_HEIGHT} className="block h-auto w-full" data-testid="practice-field" />
            <p className="absolute left-2 top-2 rounded-md bg-black/75 px-2 py-1 text-xs font-bold text-amber-50" data-testid="practice-cue">
              {mode === 'mixed'
                ? running ? phase === 'swung' ? '已揮棒' : '看球飛向本壘' : '混合盲測'
                : phase === 'windup' ? '投手起手' : phase === 'flight' ? '看球，接近本壘時揮棒' : phase === 'swung' ? '已揮棒' : `${PITCH_DEFS[mode].label}練習`}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 p-2 sm:p-3">
            {completed && !awaitingGuess ? (
              <button type="button" onClick={() => begin(true)} className="baseball-practice-button min-h-12 px-2 text-sm"><RotateCcw className="mr-1 inline size-3.5" aria-hidden="true" />重投同一球</button>
            ) : (
              <button type="button" disabled={running || awaitingGuess} onClick={() => begin()} className="baseball-practice-button min-h-12 px-2 text-sm">投球</button>
            )}
            <button
              type="button"
              disabled={!running || phase === 'swung'}
              className="baseball-practice-button baseball-practice-swing min-h-12 px-2 text-base"
              onPointerDown={(event) => { if (event.isPrimary && event.button === 0) swing(); }}
              onClick={swing}
            >揮棒 <kbd className="ml-1 rounded border border-current px-1.5 py-0.5 text-[10px] max-sm:hidden">空白鍵</kbd></button>
          </div>
        </section>

        <aside className="min-w-0 rounded-2xl border border-white/15 bg-[#191e1b] p-3 text-zinc-100 sm:p-5">
          <header className="mb-3 flex flex-wrap items-center justify-between gap-1 border-b border-white/10 pb-2">
            <h2 className="font-bold">揮棒時機</h2>
            <span className="text-xs tabular-nums text-zinc-300">
              完成 {stats.pitches} 球{!awaitingGuess && ` · 擊中 ${stats.contacts} 球`}
            </span>
          </header>
          <div role="status" aria-atomic="true">
            {awaitingGuess ? (
              <p className="text-sm text-amber-100">你覺得自己揮早了，還是揮晚了？</p>
            ) : completed ? (
              <Timeline pitch={completed} />
            ) : (
              <div className="flex items-start gap-2 text-sm text-zinc-300">
                <CircleHelp className="mt-0.5 size-4 shrink-0 text-teal-200" aria-hidden="true" />
                <p>{mode === 'mixed' ? '投手會混投兩種球。揮棒後先猜早晚，再重投同一球。' : '選擇球種並投球。球過本壘時點「揮棒」或按空白鍵。'}</p>
              </div>
            )}
          </div>
          {awaitingGuess ? (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" className="baseball-practice-button min-h-11 text-sm" onClick={() => completed && setCompleted({ ...completed, guess: 'early' })}>我揮早了</button>
              <button type="button" className="baseball-practice-button min-h-11 text-sm" onClick={() => completed && setCompleted({ ...completed, guess: 'late' })}>我揮晚了</button>
            </div>
          ) : completed && (
            <button type="button" className="baseball-practice-button mt-3 min-h-11 w-full px-3 text-sm" onClick={() => begin()}>{mode === 'mixed' ? '下一球盲測' : '再投一球'}</button>
          )}
        </aside>
      </div>
    </main>
  );
}
