import type { ReactElement } from 'react';
import type { HudSnapshot } from '../engine/scoreSystem';
import { ZONES } from '../engine/zones';
import { HoloFloaties } from './HoloFloaties';
import { SpeedWarpCanvas } from './SpeedWarpCanvas';

interface CockpitHudProps {
  hud: HudSnapshot;
  visible: boolean;
  onOpenLore?: () => void;
  onTriggerOverclock?: () => void;
}

function formatMult(m: number): string {
  return `×${m.toFixed(2)}`;
}

function getGearLabel(
  kmh: number,
  fever: boolean,
  boosting: boolean,
  overdriveActive: boolean,
): string {
  if (overdriveActive || boosting || kmh >= 260) return 'OVERDRIVE';
  if (fever || kmh >= 220) return 'GEAR 5';
  if (kmh >= 170) return 'GEAR 4';
  if (kmh >= 130) return 'GEAR 3';
  if (kmh >= 85) return 'GEAR 2';
  return 'GEAR 1';
}

function hexColor(n: number): string {
  return `#${n.toString(16).padStart(6, '0')}`;
}

export function CockpitHud({
  hud,
  visible,
  onOpenLore,
  onTriggerOverclock,
}: CockpitHudProps): ReactElement | null {
  if (!visible) return null;

  const kmh = Math.round(hud.speed * 3.6);
  const flash = hud.nearMissFlash > 0.05;
  const empFlash = hud.toast === 'emp' && flash;
  const boosting = hud.boostT > 0.05;
  const overdriveActive = hud.overdriveT > 0;
  const powers = hud.powers;
  const gear = getGearLabel(kmh, hud.fever, boosting, overdriveActive);

  // Speed arc calculations (range 0 km/h to 300 km/h)
  const speedRatio = Math.max(0, Math.min(1, kmh / 300));

  // LED gauge color
  const arcColor = empFlash
    ? '#67e8f9'
    : overdriveActive
      ? '#fbbf24'
      : hud.fever
        ? '#f472b6'
        : boosting || kmh >= 240
          ? '#facc15'
          : kmh >= 180
            ? '#a3e635'
            : '#22d3ee';

  // Zone banner metadata
  const zoneIndex = Math.max(0, ZONES.findIndex((z) => z.id === hud.zoneId));
  const zone = ZONES[zoneIndex] ?? ZONES[0];
  const zoneCode = String(zoneIndex + 1).padStart(2, '0');
  const zoneBonusLabel =
    zone.id === 'empStorm'
      ? '×1.5充能'
      : zone.id === 'aurora'
        ? '×1.5分數'
        : '';
  const zoneRim = hexColor(zone.rimColor);

  // Overclock capacitor state
  const overclockPct = Math.max(0, Math.min(100, hud.overclock));
  const overdriveRatio =
    hud.overdriveMax > 0
      ? Math.max(0, Math.min(100, (hud.overdriveT / hud.overdriveMax) * 100))
      : 0;
  const canTrigger = !overdriveActive && (hud.empReady || hud.overdriveReady);
  const overclockClass = overdriveActive
    ? 'is-active-overdrive'
    : hud.overdriveReady
      ? 'is-overdrive-ready'
      : hud.empReady
        ? 'is-emp-ready'
        : 'is-charging';

  return (
    <>
      {/* Hyper-drive speed warp canvas */}
      <SpeedWarpCanvas
        speed={hud.speed}
        boosting={boosting}
        dashing={hud.toast === 'dash' || hud.dashCd > 2.2}
        fever={hud.fever}
        overdrive={overdriveActive}
        slipstreaming={hud.slipstreaming}
        nearMiss={flash}
        active={visible}
      />

      {/* Floating Holographic Floaties */}
      <HoloFloaties hud={hud} />

      {/* Main Cockpit HUD overlay */}
      <div
        className={`scoreboard ${hud.fever ? 'fever' : ''} ${overdriveActive ? 'overdrive' : ''} ${empFlash ? 'emp-flash' : ''} ${flash ? 'near-flash' : ''}`}
        aria-live="polite"
        aria-label="動態計分板與賽博儀表板"
      >
        {/* Top telemetry readouts */}
        <div className="scoreboard-inner">
          <div className={`score-cell ${flash ? 'flash' : ''}`}>
            <div className="score-label">分數</div>
            <div className="score-value neon-text">{hud.score.toLocaleString('zh-Hant')}</div>
          </div>
          <div className="score-cell">
            <div className="score-label">距離 m</div>
            <div className="score-value">{hud.distance.toLocaleString('zh-Hant')}</div>
          </div>
          <div className={`score-cell ${flash || hud.fever ? 'flash' : ''}`}>
            <div className="score-label">{hud.fever ? '狂熱連擊' : '連擊 / 倍率'}</div>
            <div className="score-value">
              {hud.combo}{' '}
              <span
                style={{
                  color: hud.fever || hud.scoreMulActive > 1 ? '#f472b6' : 'var(--neon-lime)',
                }}
              >
                {formatMult(hud.multiplier)}
              </span>
            </div>
          </div>
          <div className={`score-cell ${boosting || overdriveActive ? 'flash' : ''}`}>
            <div className="score-label">
              {overdriveActive
                ? '超頻狂熱'
                : boosting
                  ? '硝基推進'
                  : hud.dashReady
                    ? '衝刺就緒'
                    : '衝刺冷卻'}
            </div>
            <div className="score-value">
              {overdriveActive ? (
                <span style={{ color: '#fbbf24' }}>{hud.overdriveT.toFixed(1)}s</span>
              ) : boosting ? (
                <span style={{ color: '#facc15' }}>BURST</span>
              ) : hud.dashReady ? (
                'OK'
              ) : (
                `${hud.dashCd.toFixed(1)}s`
              )}
            </div>
          </div>
        </div>

        {/* Zone Banner + Slipstream + Active Powerup Modules + Lore button */}
        <div className="mx-auto mt-1.5 flex max-w-[980px] flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <div
              className="zone-banner"
              style={{
                borderColor: zoneRim,
                boxShadow: `0 0 14px ${zoneRim}55`,
              }}
            >
              <span className="zone-code font-display" style={{ color: zoneRim }}>
                ZONE {zoneCode}
              </span>
              <span className="zone-sep">·</span>
              <span className="zone-name">{hud.zoneName || zone.name}</span>
              {zoneBonusLabel && (
                <span className="zone-bonus" style={{ color: zoneRim }}>
                  {zoneBonusLabel}
                </span>
              )}
              {hud.zoneLoop > 1 && (
                <span className="zone-loop-badge font-display">LOOP ×{hud.zoneLoop}</span>
              )}
            </div>

            {hud.slipstreaming && (
              <span className="slipstream-pill">尾流吸速 +充能</span>
            )}

            {(powers.shield || powers.magnet > 0 || powers.multiplier > 0 || powers.slowmo > 0) && (
              <div className="power-chips" style={{ margin: 0 }} aria-label="作用中道具">
                {powers.shield && <span className="power-chip chip-shield">護盾 🛡️</span>}
                {powers.magnet > 0 && (
                  <span className="power-chip chip-magnet">磁鐵 🧲 {powers.magnet.toFixed(1)}s</span>
                )}
                {powers.multiplier > 0 && (
                  <span className="power-chip chip-mult">雙倍 ⚡ {powers.multiplier.toFixed(1)}s</span>
                )}
                {powers.slowmo > 0 && (
                  <span className="power-chip chip-slow">慢動作 ⏳ {powers.slowmo.toFixed(1)}s</span>
                )}
              </div>
            )}
          </div>

          {onOpenLore && (
            <button
              type="button"
              onClick={onOpenLore}
              className="pointer-events-auto inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-cyan-400/50 bg-slate-950/85 px-3 py-1.5 text-xs font-bold text-cyan-200 shadow-lg backdrop-blur-sm transition hover:bg-cyan-950/80 touch-manipulation"
              aria-label="文化源流與玩法圖鑑"
              title="文化源流與玩法圖鑑"
            >
              <span>📜</span>
              <span>圖鑑</span>
            </button>
          )}
        </div>
      </div>

      {/* Bottom Cockpit Instrument Console */}
      <div className="cockpit-console">
        {/* Left: OVERCLOCK / EMP CAPACITOR Pod */}
        <button
          type="button"
          className={`console-pod overclock-pod ${overclockClass} ${canTrigger && onTriggerOverclock ? 'is-clickable' : ''}`}
          disabled={!canTrigger || !onTriggerOverclock}
          onClick={() => {
            if (canTrigger) onTriggerOverclock?.();
          }}
          aria-label={
            overdriveActive
              ? `超頻狂熱作用中 ${hud.overdriveT.toFixed(1)} 秒`
              : hud.overdriveReady
                ? '釋放超頻狂熱'
                : hud.empReady
                  ? '釋放 EMP 脈衝'
                  : `超頻充能 ${Math.floor(overclockPct)}%`
          }
        >
          <div className="pod-header">
            <span className="pod-tag font-display">
              {overdriveActive ? 'OVERDRIVE' : 'OVERCLOCK / EMP'}
            </span>
            <span className={`overclock-state font-display ${overclockClass}`}>
              {overdriveActive
                ? `${hud.overdriveT.toFixed(1)}s`
                : hud.overdriveReady
                  ? 'OVERDRIVE [E]'
                  : hud.empReady
                    ? 'EMP READY [E]'
                    : `OVERCLOCK ${Math.floor(overclockPct)}%`}
            </span>
          </div>

          <div className="overclock-track">
            <div
              className={`overclock-bar ${overclockClass}`}
              style={{
                width: `${overdriveActive ? overdriveRatio : overclockPct}%`,
              }}
            />
            {!overdriveActive && <span className="overclock-notch" aria-hidden="true" />}
          </div>

          <span className="overclock-hint hidden md:block font-display">
            {overdriveActive
              ? `OVERDRIVE ${hud.overdriveT.toFixed(1)}s · 撞碎障礙!`
              : hud.overdriveReady
                ? '按 E / 點擊開啟超頻狂熱'
                : hud.empReady
                  ? '按 E 釋放 EMP · 蓄滿100%超頻'
                  : '擦車 / 尾流 / 充能帶蓄能'}
          </span>
        </button>

        {/* Center: Digital Curved Speedometer & Tachometer */}
        <div
          className={`speedometer-cluster ${overdriveActive ? 'is-overdrive' : ''} ${empFlash ? 'is-emp' : ''}`}
          aria-hidden="true"
        >
          <svg
            className="tachometer-arc"
            viewBox="0 0 160 85"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            {/* Background track arc */}
            <path
              d="M 18 78 A 64 64 0 0 1 142 78"
              stroke="rgba(34, 211, 238, 0.2)"
              strokeWidth="7"
              strokeLinecap="round"
            />
            {/* Dynamic filled arc */}
            <path
              d="M 18 78 A 64 64 0 0 1 142 78"
              stroke={arcColor}
              strokeWidth="7"
              strokeDasharray="195"
              strokeDashoffset={195 * (1 - speedRatio)}
              strokeLinecap="round"
              style={{
                filter: `drop-shadow(0 0 6px ${arcColor})`,
                transition: 'stroke-dashoffset 80ms linear, stroke 180ms ease',
              }}
            />
          </svg>

          {/* Central digital speed readout */}
          <div className="speedometer-center">
            <span className={`speed-gear font-display ${overdriveActive ? 'is-overdrive' : ''}`}>
              {gear}
            </span>
            <div className="speed-digits-row">
              <span className="speed-number font-display" style={{ color: arcColor }}>
                {kmh}
              </span>
              <span className="speed-unit font-display">KM/H</span>
            </div>
          </div>
        </div>

        {/* Right: Desktop Keybind Deck */}
        <div className="console-pod key-deck hidden md:flex flex-col" aria-hidden="true">
          <div className="pod-header">
            <span className="pod-tag font-display">CONTROLS</span>
            <span className="key-ready-tag font-display">
              {overdriveActive ? 'OVERDRIVE' : 'ONLINE'}
            </span>
          </div>
          <div className="key-badges">
            <span className="key-badge">
              <kbd>←</kbd> <kbd>→</kbd> 切道
            </span>
            <span className="key-badge">
              <kbd>SPACE</kbd> 跳躍
            </span>
            <span className={`key-badge ${hud.dashReady ? 'key-ready' : ''}`}>
              <kbd>SHIFT</kbd> 衝刺
            </span>
            <span
              className={`key-badge ${
                overdriveActive || hud.overdriveReady
                  ? 'key-overdrive'
                  : hud.empReady
                    ? 'key-emp'
                    : ''
              }`}
            >
              <kbd>E</kbd> EMP / 超頻
            </span>
          </div>
        </div>
      </div>
    </>
  );
}
