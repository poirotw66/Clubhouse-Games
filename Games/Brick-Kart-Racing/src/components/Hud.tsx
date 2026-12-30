import {useEffect, useMemo, useRef} from 'react';
import {itemIconBricks} from '../engine/models';
import {formatTime, type ItemId} from '../engine/race';
import type {TelemetryData} from '../engine/telemetry';
import {BrickPreview} from './BrickPreview';

export interface HudCallout {
  text: string;
  sub?: string;
  tone: 'gold' | 'purple' | 'cyan' | 'amber';
}

export interface HudSnapshot {
  place: number;
  lap: number;
  laps: number;
  time: number;
  bestLap: number;
  speed: number;
  item: ItemId | null;
  itemCharges: number;
  itemRoll: number;
  shields: number;
  coins: number;
  coinDelta: number;
  magnetTime: number;
  driftLevel: number;
  /** 0–1 progress toward max drift charge while drifting. */
  driftFill: number;
  boosting: boolean;
  countdown: number;
  phase: string;
  lapFlash: number;
  /** Optional callout under lap banner (e.g. new best lap). */
  lapNote: string;
  /** Prominent action callout (Rocket Start, Ultra Turbo, Lightning, Magnet). */
  callout: HudCallout | null;
  itemsEnabled: boolean;
  timeTrial: boolean;
  storm?: import('../engine/storm').StormRun | null;
  /** Draft strength 0–1; shows slipstream chip when > 0. */
  slipstream: number;
  /** Grand Prix race label, e.g. "盃賽 2/3". */
  cupLabel: string;
  /** Signed delta vs ghost lap time (negative = ahead). */
  ghostDelta: number | null;
  /** Dual-wing F1 telemetry and pit wall dossier data. */
  telemetry: TelemetryData;
  /** True when incoming homing missile is tracking the player within warning range. */
  incomingHoming?: boolean;
}

const ITEM_LABEL: Record<ItemId, string> = {
  boost: '加速磚',
  'triple-boost': '三連黃金菇',
  oil: '油漬磚',
  homing: '追蹤飛磚',
  shield: '三連盾',
  lightning: '雷霆風暴',
  magnet: '磁力超載',
};

const ALL_ITEMS: ItemId[] = [
  'boost',
  'triple-boost',
  'oil',
  'homing',
  'shield',
  'lightning',
  'magnet',
];

const PLACE_SUFFIX = ['', 'st', 'nd', 'rd', 'th'];
const DRIFT_COLOR = ['#94a3b8', '#4fc3ff', '#ff9a2e', '#c084fc'];
const DRIFT_LABEL = ['蓄力', '藍噴', '橘噴', '紫電 ULTRA'];

function ItemSlot({
  item,
  charges,
  roll,
}: {
  item: ItemId | null;
  charges: number;
  roll: number;
}) {
  // While the roulette spins, cycle the icon for a beat before it settles.
  const spinning = roll > 0;
  const shown = useMemo<string | null>(() => {
    if (!spinning) return item;
    return ALL_ITEMS[Math.floor(roll * 14) % ALL_ITEMS.length];
  }, [item, roll, spinning]);

  const bricks = useMemo(() => itemIconBricks(shown), [shown]);
  const slotRef = useRef<HTMLDivElement>(null);
  const prevSettled = useRef(false);

  useEffect(() => {
    const settled = Boolean(item && !spinning);
    if (settled && !prevSettled.current && slotRef.current) {
      slotRef.current.animate(
        [
          {transform: 'scale(1.22)', boxShadow: '0 0 32px rgba(250,204,21,0.95)'},
          {transform: 'scale(0.96)', boxShadow: '0 0 18px rgba(250,204,21,0.55)'},
          {transform: 'scale(1)', boxShadow: '0 0 14px rgba(250,204,21,0.35)'},
        ],
        {duration: 380, easing: 'cubic-bezier(0.22, 1, 0.36, 1)'},
      );
    }
    prevSettled.current = settled;
  }, [item, spinning]);

  return (
    <div className="flex flex-col items-center">
      <div
        ref={slotRef}
        className={`relative grid h-20 w-20 place-items-center rounded-2xl border-2 bg-slate-900/75 backdrop-blur-sm transition-colors ${
          item && !spinning
            ? 'border-amber-400 shadow-[0_0_16px_rgba(250,204,21,0.4)]'
            : spinning
              ? 'border-sky-300/80 shadow-[0_0_14px_rgba(56,189,248,0.45)]'
              : 'border-white/25'
        }`}
      >
        {item || spinning ? (
          <BrickPreview bricks={bricks} size={68} yaw={0.58} />
        ) : (
          <span className="text-2xl text-white/25">?</span>
        )}
        {item === 'triple-boost' && !spinning && charges > 0 && (
          <span className="absolute -right-1.5 -top-1.5 rounded-full border border-amber-200 bg-amber-400 px-1.5 py-0.5 font-mono text-[11px] font-black leading-none text-slate-950 shadow">
            ×{charges}
          </span>
        )}
      </div>
      <span className="mt-1 text-[11px] font-bold text-white/85 drop-shadow">
        {item && !spinning ? ITEM_LABEL[item] : '道具'}
      </span>
    </div>
  );
}

const CALLOUT_STYLE: Record<HudCallout['tone'], string> = {
  gold: 'border-amber-300 bg-amber-500/90 text-slate-950 shadow-[0_0_24px_rgba(251,191,36,0.75)]',
  purple: 'border-fuchsia-300 bg-purple-600/90 text-white shadow-[0_0_24px_rgba(192,132,252,0.8)]',
  cyan: 'border-cyan-300 bg-cyan-600/90 text-white shadow-[0_0_22px_rgba(34,211,238,0.75)]',
  amber: 'border-yellow-200 bg-yellow-500/90 text-slate-950 shadow-[0_0_24px_rgba(250,204,21,0.8)]',
};

export function Hud({
  snap,
  minimapRef,
}: {
  snap: HudSnapshot;
  minimapRef: React.RefObject<HTMLCanvasElement | null>;
}) {
  const lapFlashRef = useRef<HTMLDivElement>(null);
  const lapActive = snap.lapFlash > 0;
  const isFinalLap = snap.lap === snap.laps && snap.laps > 1;

  useEffect(() => {
    const el = lapFlashRef.current;
    if (!el || !lapActive) return;
    el.animate(
      [
        {opacity: 0, transform: 'scale(0.76) translateY(8px)'},
        {opacity: 1, transform: 'scale(1.04) translateY(0)'},
        {opacity: 1, transform: 'scale(1) translateY(0)', offset: 0.72},
        {opacity: 0, transform: 'scale(1.08) translateY(-6px)'},
      ],
      {duration: 1350, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards'},
    );
  }, [lapActive, snap.lap]);

  return (
    <div className="pointer-events-none absolute inset-0 select-none">
      {/* Lap / time */}
      <div className="kart-lap absolute left-3 top-3 rounded-xl bg-slate-950/55 px-3 py-2 backdrop-blur-sm">
        <p className="text-[11px] font-bold tracking-widest text-amber-300">圈數</p>
        <p className="-mt-1 text-2xl font-black leading-tight text-white">
          {snap.lap}
          <span className="text-base text-white/60">/{snap.laps}</span>
        </p>
        <p className="font-mono text-xs text-white/80">{formatTime(snap.time)}</p>
        {snap.bestLap > 0 && (
          <p className="font-mono text-[10px] text-amber-300/90">最佳 {formatTime(snap.bestLap)}</p>
        )}
      </div>

      {/* Track Coins Counter (0..10, up to +12% top speed) */}
      {!snap.storm && (
        <div className="kart-coins absolute left-[122px] top-3 flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-slate-950/65 px-2.5 py-1.5 backdrop-blur-sm">
          <span className="text-sm leading-none" aria-hidden="true">🪙</span>
          <span className="font-mono text-sm font-black tabular-nums text-amber-300">
            {snap.coins}
            <span className="text-[11px] text-amber-200/60">/10</span>
          </span>
          {snap.coinDelta !== 0 && (
            <span
              className={`font-mono text-[11px] font-black ${
                snap.coinDelta > 0 ? 'text-emerald-300' : 'text-rose-400'
              }`}
            >
              {snap.coinDelta > 0 ? `+${snap.coinDelta}` : snap.coinDelta}
            </span>
          )}
        </div>
      )}

      {/* Minimap */}
      <div className="kart-radar absolute right-3 top-3 rounded-xl bg-slate-950/55 p-1 backdrop-blur-sm">
        <canvas ref={minimapRef} width={132} height={132} style={{width: 108, height: 108}} />
      </div>

      {/* Item slot */}
      {snap.itemsEnabled && (
        <div className="kart-item absolute left-3 top-28">
          <ItemSlot item={snap.item} charges={snap.itemCharges} roll={snap.itemRoll} />
          {snap.shields > 0 && (
            <p className="mt-1 text-center text-[11px] font-bold text-cyan-300 drop-shadow">
              盾 × {snap.shields}
            </p>
          )}
          {snap.magnetTime > 0 && (
            <p className="mt-1 text-center font-mono text-[11px] font-black text-cyan-300 drop-shadow">
              🧲 {snap.magnetTime.toFixed(1)}s
            </p>
          )}
        </div>
      )}

      {/* Place + speed */}
      <div className="kart-place absolute bottom-3 right-3 text-right">
        {snap.cupLabel ? (
          <p className="kart-cup mb-0.5 text-xs font-bold tracking-wider text-amber-200/90 drop-shadow">
            {snap.cupLabel}
          </p>
        ) : null}
        {snap.timeTrial ? (
          <p className="kart-mode text-2xl font-black leading-none text-amber-300 drop-shadow-[0_2px_0_rgba(0,0,0,0.5)]">
            {snap.storm ? '風暴單圈' : '計時賽'}
          </p>
        ) : (
          <p className="kart-rank text-5xl font-black leading-none text-white drop-shadow-[0_2px_0_rgba(0,0,0,0.5)]">
            {snap.place}
            <span className="text-xl text-amber-300">{PLACE_SUFFIX[snap.place] ?? 'th'}</span>
          </p>
        )}
        {snap.ghostDelta != null && (
          <p
            className={`font-mono text-xs font-bold drop-shadow ${
              snap.ghostDelta <= 0 ? 'text-emerald-300' : 'text-rose-300'
            }`}
          >
            幽靈 {snap.ghostDelta <= 0 ? '' : '+'}
            {snap.ghostDelta.toFixed(2)}s
          </p>
        )}
      </div>

      {/* Action Callout (Rocket Start, Ultra Turbo, Lightning, Magnet) */}
      {snap.callout && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-10">
          <div
            className={`rounded-full border-2 px-4 py-1 text-center backdrop-blur-sm ${CALLOUT_STYLE[snap.callout.tone]}`}
          >
            <p className="text-xs font-black tracking-wider whitespace-nowrap sm:text-sm">
              {snap.callout.text}
            </p>
            {snap.callout.sub && (
              <p className="text-[10px] font-bold opacity-90">{snap.callout.sub}</p>
            )}
          </div>
        </div>
      )}

      {/* Slipstream callout */}
      {snap.slipstream > 0.25 && (
        <div className="absolute bottom-28 left-1/2 -translate-x-1/2 rounded-full border border-sky-300/40 bg-sky-500/25 px-4 py-1 backdrop-blur-sm">
          <p className="text-xs font-black tracking-widest text-sky-100 drop-shadow">尾流加速</p>
        </div>
      )}

      {/* Incoming homing missile chevron warning */}
      {snap.incomingHoming && (
        <div className="absolute top-24 left-1/2 -translate-x-1/2 flex items-center gap-2 rounded-full border-2 border-rose-500 bg-rose-950/90 px-4 py-1.5 text-rose-200 shadow-[0_0_20px_rgba(244,63,94,0.7)] animate-pulse">
          <svg className="h-4 w-4 fill-current text-rose-400" viewBox="0 0 24 24">
            <path d="M12 2L4 10l1.41 1.41L12 4.83l6.59 6.58L20 10 12 2zm0 7L4 17l1.41 1.41L12 11.83l6.59 6.58L20 17 12 9z"/>
          </svg>
          <span className="text-xs font-black tracking-wider text-white">飛磚鎖定警報！</span>
          <svg className="h-4 w-4 fill-current text-rose-400" viewBox="0 0 24 24">
            <path d="M12 2L4 10l1.41 1.41L12 4.83l6.59 6.58L20 10 12 2zm0 7L4 17l1.41 1.41L12 11.83l6.59 6.58L20 17 12 9z"/>
          </svg>
        </div>
      )}

      {/* Drift charge — progressive fill + level label */}
      {snap.driftFill > 0 && (
        <div className="kart-charge absolute bottom-16 left-1/2 w-48 -translate-x-1/2">
          <p
            className="mb-1 text-center text-xs font-black tracking-wider drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]"
            style={{color: DRIFT_COLOR[snap.driftLevel] ?? '#94a3b8'}}
          >
            {DRIFT_LABEL[snap.driftLevel] ?? '蓄力'}
            {snap.driftLevel >= 3 ? ' MAX' : ''}
          </p>
          <div className="h-3 overflow-hidden rounded-full border border-white/25 bg-slate-950/70 p-[1px]">
            <div
              className="h-full rounded-full transition-[width] duration-75"
              style={{
                width: `${Math.max(6, snap.driftFill * 100)}%`,
                background:
                  snap.driftLevel >= 3
                    ? 'linear-gradient(90deg, #a855f7, #ec4899, #facc15, #38bdf8, #c084fc)'
                    : DRIFT_COLOR[snap.driftLevel] ?? '#94a3b8',
                boxShadow:
                  snap.driftLevel >= 3
                    ? '0 0 14px rgba(232, 121, 249, 0.95)'
                    : snap.driftLevel > 0
                      ? `0 0 10px ${DRIFT_COLOR[snap.driftLevel]}`
                      : undefined,
              }}
            />
          </div>
        </div>
      )}

      {/* Countdown */}
      {snap.phase === 'countdown' && (
        <div className="absolute inset-0 grid place-items-center">
          <div className="text-center">
            <p
              className={`text-8xl font-black italic tracking-tight drop-shadow-[0_6px_0_rgba(2,6,23,0.75)] ${
                snap.countdown > 3
                  ? 'text-white'
                  : snap.countdown > 2
                    ? 'text-rose-400'
                    : snap.countdown > 1
                      ? 'text-amber-300'
                      : snap.countdown > 0
                        ? 'text-yellow-200'
                        : 'text-emerald-300'
              }`}
            >
              {snap.countdown > 3
                ? '準備'
                : snap.countdown > 0
                  ? Math.ceil(snap.countdown)
                  : 'GO!'}
            </p>
            {snap.countdown > 0 && snap.countdown <= 0.95 && (
              <p className="mt-2 inline-block rounded-full border border-amber-200 bg-amber-400/95 px-3.5 py-1 text-xs font-black tracking-wider text-slate-950 shadow-[0_0_20px_rgba(250,204,21,0.8)]">
                ⚡ 現在按住油門可觸發完美起跑！
              </p>
            )}
          </div>
        </div>
      )}

      {/* Crisp Lap / Final-Lap checkered flash banner */}
      {lapActive && (
        <div ref={lapFlashRef} className="absolute inset-x-0 top-[26%] z-20 grid place-items-center px-4">
          <div
            className={`relative overflow-hidden rounded-2xl border-2 px-7 py-2.5 text-center backdrop-blur-md ${
              isFinalLap
                ? 'border-amber-200 bg-gradient-to-r from-rose-700/95 via-red-600/95 to-amber-500/95 shadow-[0_0_34px_rgba(244,63,94,0.85)]'
                : 'border-amber-200/90 bg-gradient-to-r from-amber-500/95 via-yellow-400/95 to-amber-400/95 shadow-[0_0_28px_rgba(250,204,21,0.7)]'
            }`}
          >
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-1.5 opacity-85"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(90deg, #ffffff 0 10px, #0f172a 10px 20px)',
              }}
            />
            <p
              className={`text-[11px] font-black tracking-[0.28em] uppercase ${
                isFinalLap ? 'text-amber-200' : 'text-amber-950/80'
              }`}
            >
              {isFinalLap ? '🏁 FINAL LAP 🏁' : `LAP ${snap.lap} / ${snap.laps}`}
            </p>
            <p
              className={`text-3xl font-black italic tracking-tight drop-shadow ${
                isFinalLap ? 'text-white' : 'text-slate-950'
              }`}
            >
              {isFinalLap ? '最後一圈！' : `第 ${snap.lap} 圈`}
            </p>
            {snap.lapNote ? (
              <p
                className={`mt-0.5 text-xs font-extrabold ${
                  isFinalLap ? 'text-amber-100' : 'text-emerald-950'
                }`}
              >
                {snap.lapNote}
              </p>
            ) : null}
            <div
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-1.5 opacity-85"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(90deg, #0f172a 0 10px, #ffffff 10px 20px)',
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
