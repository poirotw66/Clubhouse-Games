import {
  GUIDES,
  PURSUIT_CONTRACTS,
  getPursuitContract,
  pursuitContractRecord,
  type PursuitContractId,
} from './engine/pursuit';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent, type ReactElement } from 'react';
import { BackToMenu } from '@clubhouse/shared/BackToMenu';
import { JuiceSettingsPanel } from '@clubhouse/shared/JuiceSettings';
import { OriginLoreModal } from '@clubhouse/shared/OriginLoreModal';
import { ResultOverlay } from '@clubhouse/shared/ResultOverlay';
import { CYBER_NEON_RUSH_LORE } from '@clubhouse/shared/lore/sportsArcade';
import { haptic, shake } from '@clubhouse/shared/juice';
import {
  playCapture,
  playCombo,
  playError,
  playGoal,
  playLose,
  playMove,
  playScore,
  playTone,
  playWin,
} from '@clubhouse/shared/synthAudio';
import { GameCanvas } from './components/GameCanvas';
import { MetaHub } from './components/MetaHub';
import { Scoreboard } from './components/Scoreboard';
import { TouchControls } from './components/TouchControls';
import type { GameWorld, RunConfig } from './engine/GameWorld';
import {
  OVERDRIVE_DURATION,
  RUSH_DIFFICULTIES,
  RUSH_DIFFICULTY_LABELS,
  TIP_SEEN_KEY,
  type RushDifficulty,
} from './engine/constants';
import {
  playEmpBlast,
  playOverdriveStart,
  playRampLaunch,
  playSlam,
  playSlipstreamPing,
  playZoneShift,
} from './engine/engineAudio';
import {
  buyCosmetic,
  buyUpgrade,
  claimMission,
  equipCosmetic,
  loadMeta,
  recordRunEnd,
  type CosmeticId,
  type MetaSave,
  type UpgradeId,
} from './engine/progress';
import { loadBests, type HudSnapshot, type RunResult } from './engine/scoreSystem';
import { ZONES } from './engine/zones';
import type { MenuPanel, Screen } from './types';

function hasSeenTip(): boolean {
  try {
    return localStorage.getItem(TIP_SEEN_KEY) === '1';
  } catch {
    return true;
  }
}

function markTipSeen(): void {
  try {
    localStorage.setItem(TIP_SEEN_KEY, '1');
  } catch {
    /* private mode */
  }
}

const LANE_NAMES = ['左車道', '中車道', '右車道'] as const;

const EMPTY_HUD: HudSnapshot = {
  score: 0,
  distance: 0,
  combo: 0,
  multiplier: 1,
  speed: 0,
  nearMissFlash: 0,
  bestScore: 0,
  bestDistance: 0,
  fever: false,
  boostT: 0,
  toast: null,
  pickups: 0,
  powerups: 0,
  dashCd: 0,
  dashReady: true,
  jumpAir: false,
  shake: 0,
  powers: { shield: false, magnet: 0, multiplier: 0, slowmo: 0 },
  scoreMulActive: 1,
  overclock: 0,
  empReady: false,
  overdriveReady: false,
  overdriveT: 0,
  overdriveMax: OVERDRIVE_DURATION,
  slipstreaming: false,
  zoneId: 'highway',
  zoneName: ZONES[0].name,
  zoneLoop: 1,
  smashes: 0,
  airstrikeWarn: null,
};

export default function App(): ReactElement {
  const [screen, setScreen] = useState<Screen>('menu');
  const [panel, setPanel] = useState<MenuPanel>('none');
  const [difficulty, setDifficulty] = useState<RushDifficulty>('normal');
  const [contractId, setContractId] = useState<PursuitContractId>('sunset');
  const [meta, setMeta] = useState<MetaSave>(() => loadMeta());
  const [bests, setBests] = useState(() => loadBests());
  const modeBest = bests[difficulty];
  const activeContract = useMemo(() => getPursuitContract(contractId), [contractId]);
  const [hud, setHud] = useState<HudSnapshot>(() => ({
    ...EMPTY_HUD,
    bestScore: modeBest.score,
    bestDistance: modeBest.distance,
  }));
  const [result, setResult] = useState<RunResult | null>(null);
  const [pursuit, setPursuit] = useState(false);
  const [runId, setRunId] = useState(0);
  const [showTip, setShowTip] = useState(false);
  const worldRef = useRef<GameWorld | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const toastRef = useRef<string | null>(null);
  const wasOverdriveRef = useRef<boolean>(false);
  const swipeStart = useRef<{ id: number; x: number; y: number } | null>(null);

  const runConfig: RunConfig = useMemo(
    () => ({
      difficulty,
      pursuit,
      contractId,
      upgrades: meta.upgrades,
      cosmeticId: meta.equippedCosmetic,
    }),
    [pursuit, contractId, difficulty, meta.upgrades, meta.equippedCosmetic],
  );

  const onHud = useCallback((next: HudSnapshot) => {
    const enteringOverdrive = next.overdriveT > 0 && !wasOverdriveRef.current;
    if (next.toast && next.toast !== toastRef.current) {
      if (next.toast === 'emp') {
        playEmpBlast();
        if (containerRef.current) shake(containerRef.current, 0.85);
      } else if (next.toast === 'overdrive') {
        if (enteringOverdrive || !wasOverdriveRef.current) {
          playOverdriveStart();
          if (containerRef.current) shake(containerRef.current, 0.9);
        }
      } else if (next.toast === 'slam') {
        playSlam();
        if (containerRef.current) shake(containerRef.current, 0.8);
      } else if (next.toast === 'ramp') {
        playRampLaunch();
      } else if (next.toast === 'zone') {
        playZoneShift();
      } else if (next.toast === 'slipstream') {
        playSlipstreamPing();
      } else if (next.toast === 'airstrike') {
        playScore();
        playCombo(Math.min(8, next.combo || 2));
      } else if (next.toast === 'perfect' || next.toast === 'fever') {
        playGoal();
        playCombo(Math.min(8, next.combo || 1));
        if (containerRef.current) shake(containerRef.current, 0.7);
      } else if (next.toast === 'boost' || next.toast === 'dash') {
        playCapture();
      } else if (
        next.toast === 'shield' ||
        next.toast === 'magnet' ||
        next.toast === 'multiplier' ||
        next.toast === 'slowmo'
      ) {
        playCapture();
        playScore();
      } else if (next.toast === 'near') {
        playTone(1200 + Math.min(800, (next.combo || 1) * 80), 'sawtooth', 0.05, 0, 0.25);
        playScore();
        if (containerRef.current) shake(containerRef.current, 0.35);
      } else {
        playMove();
      }
    } else if (enteringOverdrive) {
      playOverdriveStart();
      if (containerRef.current) shake(containerRef.current, 0.9);
    }
    wasOverdriveRef.current = next.overdriveT > 0;
    toastRef.current = next.toast;
    setHud(next);
  }, []);

  const onGameOver = useCallback((r: RunResult) => {
    setResult(r);
    setScreen('gameover');
    setShowTip(false);
    if (!r.escape?.stars) {
      if (containerRef.current) shake(containerRef.current, 1.4);
      playTone(80, 'sawtooth', 0.25, 0, 0.4);
    }
    setBests(loadBests());
    setMeta((prev) =>
      recordRunEnd(prev, {
        score: r.score,
        distance: r.distance,
        avoids: r.avoids,
        perfects: r.perfects,
        pickups: r.pickups,
        powerups: r.powerups,
        dashes: r.dashes,
        reachedFever: r.reachedFever,
        creditsEarned: r.creditsEarned,
        emps: r.emps,
        overdrives: r.overdrives,
        smashes: r.smashes,
      }),
    );
    if (r.escape ? r.escape.stars : r.isNewBest || r.score >= 5000) {
      playWin();
      haptic('win');
    } else {
      playError();
      playLose();
      // Crash already pulsed impact/error in GameWorld; keep end soft.
    }
  }, []);

  const dismissTip = useCallback(() => {
    if (!pursuit) markTipSeen();
    setShowTip(false);
  }, [pursuit]);

  const startRun = (chase = screen === 'gameover' && pursuit) => {
    setPursuit(chase);
    setResult(null);
    setPanel('none');
    wasOverdriveRef.current = false;
    toastRef.current = null;
    const b = loadBests()[difficulty];
    setHud({ ...EMPTY_HUD, bestScore: b.score, bestDistance: b.distance });
    setRunId((n) => n + 1);
    setScreen('playing');
    setShowTip(chase ? screen === 'menu' : !hasSeenTip());
  };

  const nudge = useCallback((dir: -1 | 1) => {
    worldRef.current?.nudgeLane(dir);
  }, []);

  const jump = useCallback(() => {
    worldRef.current?.jump();
  }, []);

  const dash = useCallback(() => {
    worldRef.current?.dash();
  }, []);

  const triggerOverclock = useCallback(() => {
    worldRef.current?.triggerOverclock();
  }, []);

  const onSwipePointerDown = useCallback((e: PointerEvent<HTMLDivElement>) => {
    if (screen !== 'playing' || showTip || panel !== 'none' || !e.isPrimary) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, [role="dialog"]')) return;
    swipeStart.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  }, [screen, showTip, panel]);

  const onSwipePointerUp = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      if (swipeStart.current?.id !== e.pointerId) return;
      const dx = e.clientX - swipeStart.current.x;
      const dy = e.clientY - swipeStart.current.y;
      swipeStart.current = null;
      if (Math.abs(dx) < 48 && Math.abs(dy) < 48) return;
      if (Math.abs(dx) > Math.abs(dy)) {
        nudge(dx < 0 ? -1 : 1);
      } else if (dy < 0) {
        jump();
      } else {
        dash();
      }
    },
    [nudge, jump, dash],
  );

  const canDrive = screen === 'playing' && !showTip && panel === 'none';
  useEffect(() => {
    if (!canDrive) swipeStart.current = null;
  }, [canDrive]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
      if (panel === 'lore') {
        return;
      }
      if (panel === 'howto' && e.code === 'Escape') {
        e.preventDefault();
        setPanel('none');
        return;
      }
      if (panel === 'meta' && e.code === 'Escape') {
        e.preventDefault();
        setPanel('none');
        return;
      }
      if ((e.code === 'Enter' || e.code === 'Space') && e.target instanceof Element &&
          e.target.closest('button, a, input, select, [role="button"]')) return;
      if (screen === 'playing' && showTip && (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape')) {
        e.preventDefault();
        dismissTip();
        return;
      }
      if (screen === 'playing' && showTip) return;
      if (screen === 'menu' && panel === 'none' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        startRun();
        return;
      }
      if (screen === 'playing' || screen === 'paused') {
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
          e.preventDefault();
          nudge(-1);
        } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
          e.preventDefault();
          nudge(1);
        } else if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Space') {
          e.preventDefault();
          jump();
        } else if (e.code === 'ArrowDown' || e.code === 'KeyS' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
          e.preventDefault();
          dash();
        } else if (e.code === 'KeyE' || e.code === 'KeyF') {
          e.preventDefault();
          triggerOverclock();
        } else if (e.code === 'KeyP' || e.code === 'Escape') {
          e.preventDefault();
          setScreen((s) => (s === 'paused' ? 'playing' : 'paused'));
        }
      }
      if (screen === 'gameover' && (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyR')) {
        e.preventDefault();
        startRun();
      }
    };
    // The result dialog keeps key events inside it. Catch R before the dialog,
    // leaving Space and Enter on focused buttons to their native actions.
    const capture = screen === 'gameover';
    window.addEventListener('keydown', onKey, capture);
    return () => window.removeEventListener('keydown', onKey, capture);
  }, [screen, nudge, jump, dash, triggerOverclock, panel, showTip, dismissTip, difficulty]);

  // Keep the run paused until the player explicitly resumes after leaving the tab.
  useEffect(() => {
    const interruptRun = () => {
      if (screen !== 'playing' || showTip) return;
      swipeStart.current = null;
      worldRef.current?.setPaused(true);
      setScreen((current) => current === 'playing' ? 'paused' : current);
    };
    const pauseWhenHidden = () => { if (document.hidden) interruptRun(); };
    document.addEventListener('visibilitychange', pauseWhenHidden);
    window.addEventListener('blur', interruptRun);
    return () => {
      document.removeEventListener('visibilitychange', pauseWhenHidden);
      window.removeEventListener('blur', interruptRun);
    };
  }, [screen, showTip]);

  const handleBuyUpgrade = (id: UpgradeId) => {
    setMeta((prev) => {
      const next = buyUpgrade(prev, id);
      if (next) playScore();
      else playError();
      return next ?? prev;
    });
  };

  const handleBuyCosmetic = (id: CosmeticId) => {
    setMeta((prev) => {
      const next = buyCosmetic(prev, id);
      if (next) playGoal();
      else playError();
      return next ?? prev;
    });
  };

  const handleEquipCosmetic = (id: CosmeticId) => {
    setMeta((prev) => {
      const next = equipCosmetic(prev, id);
      if (next) playMove();
      return next ?? prev;
    });
  };

  const handleClaimMission = (id: string) => {
    setMeta((prev) => {
      const next = claimMission(prev, id);
      if (next.credits > prev.credits) playWin();
      return next;
    });
  };

  const showCanvas = screen !== 'menu';
  const showBoard = screen === 'playing' || screen === 'paused' || screen === 'gameover';
  const overdriveActive = hud.overdriveT > 0;
  const empActive = hud.toast === 'emp' && hud.nearMissFlash > 0.04;
  const flashOpacity = empActive
    ? Math.min(0.9, Math.max(0.38, hud.nearMissFlash * 0.9))
    : overdriveActive
      ? Math.max(0.76, Math.min(0.96, 0.76 + hud.nearMissFlash * 0.2))
      : Math.min(0.55, hud.nearMissFlash * 0.5);
  const showVignette = showBoard && (overdriveActive || empActive || flashOpacity > 0.02);
  const shakeHard = hud.shake > 0.22;
  const shakeSoft = hud.shake > 0.06;
  const unclaimed = meta.missions.filter((m) => m.progress >= m.target && !m.claimed).length;
  const selectedContractStars = pursuitContractRecord(activeContract.id, difficulty);
  const activeGrazeTarget = Math.max(8, Math.ceil(activeContract.marks.length * 0.65));

  return (
    <div
      ref={containerRef}
      data-pursuit={pursuit || undefined}
      className={`relative w-full h-dvh overflow-hidden select-none${shakeHard ? ' screen-shake-hard' : shakeSoft ? ' screen-shake' : ''}`}
      style={{ touchAction: canDrive ? 'none' : 'auto' }}
      onPointerDown={onSwipePointerDown}
      onPointerUp={onSwipePointerUp}
      onPointerCancel={(event) => {
        if (swipeStart.current?.id === event.pointerId) swipeStart.current = null;
      }}
    >
      {screen !== 'gameover' && <BackToMenu onBackToTitle={screen !== 'menu' ? () => setScreen('menu') : undefined} />}

      {showCanvas && (
        <GameCanvas
          key={runId}
          config={runConfig}
          running={screen === 'playing' || screen === 'paused' || screen === 'gameover'}
          paused={!canDrive}
          onHud={onHud}
          onGameOver={onGameOver}
          worldRef={worldRef}
        />
      )}

      {showVignette && (
        <div
          className={`feedback-vignette ${
            empActive
              ? 'is-emp'
              : overdriveActive
                ? 'is-overdrive'
                : hud.fever
                  ? 'is-fever'
                  : ''
          } ${!empActive && !overdriveActive && hud.toast === 'perfect' ? 'is-perfect' : ''}`}
          style={{ opacity: flashOpacity }}
          aria-hidden="true"
        />
      )}

      <Scoreboard
        hud={hud}
        visible={showBoard && !pursuit}
        onOpenLore={canDrive ? () => setPanel('lore') : undefined}
        onTriggerOverclock={canDrive ? triggerOverclock : undefined}
      />

      {canDrive && hud.pursuit && (
        <div className="chase-hud">
          <div>
            <span>
              {activeContract.code} {activeContract.name} · {hud.pursuit.district} {hud.distance} m
            </span>
            <b>極限 × {hud.pursuit.grazes}</b>
            <span style={{ color: hud.pursuit.gap < 20 ? '#ff777f' : '#92fff2' }}>
              領先 {hud.pursuit.gap} m
            </span>
          </div>
          <progress max={hud.pursuit.finish} value={hud.distance} />
          <strong className={hud.pursuit.signal ? 'signal' : ''}>
            {hud.pursuit.mark ? GUIDES[hud.pursuit.mark.action] : '終點衝刺'}
            <small>
              　
              {hud.pursuit.mark?.lane === hud.pursuit.lane
                ? '保持'
                : hud.pursuit.signal
                  ? '現在'
                  : hud.pursuit.seconds.toFixed(1) + ' s'}
            </small>
          </strong>
          {hud.empReady && (
            <button
              type="button"
              className="chase-emp-pill"
              onClick={triggerOverclock}
              aria-label="釋放 EMP 震退追兵"
            >
              ⚡ EMP 震退追兵 [E]
            </button>
          )}
          {hud.airstrikeWarn && (
            <div className="airstrike-alert" role="alert">
              <div className="airstrike-alert-row">
                <span className="airstrike-alert-icon">⚠</span>
                <span>
                  軌道空襲鎖定 · {LANE_NAMES[hud.airstrikeWarn.lane] ?? '車道'}！快切道
                </span>
              </div>
              <div className="airstrike-progress-track">
                <div
                  className="airstrike-progress-bar"
                  style={{
                    width: `${Math.max(0, Math.min(100, hud.airstrikeWarn.progress * 100))}%`,
                  }}
                />
              </div>
            </div>
          )}
          <output>{hud.pursuit.notice}</output>
        </div>
      )}

      {canDrive && (
        <button type="button" className="run-pause" aria-label="暫停疾馳" onClick={() => setScreen('paused')}>
          Ⅱ 暫停
        </button>
      )}

      {screen === 'menu' && (
        <div className="menu-shell" data-ui="cyber-neon-start">
          <div className="menu-poster">
            <div className="menu-marquee" aria-hidden="true">
              <div className="menu-marquee-track">
                <span>霓虹疾馳 · CYBER NEON RUSH · 切道 · 跳躍 · 衝刺 · EMP脈衝 · 超頻狂熱 · 霓虹幣 ·</span>
                <span>霓虹疾馳 · CYBER NEON RUSH · 切道 · 跳躍 · 衝刺 · EMP脈衝 · 超頻狂熱 · 霓虹幣 ·</span>
              </div>
            </div>
            <div className="menu-waterline">
              <div className="menu-backdrop" aria-hidden="true">
                <img
                  src={`${import.meta.env.BASE_URL}menu-bg.jpg`}
                  alt=""
                  width={1350}
                  height={900}
                  decoding="async"
                />
              </div>
              <div className="menu-field-top" />
              <div className="menu-field-bottom" />
              <div className="menu-waterline-scrim" aria-hidden="true" />
              <div className="menu-hero-copy">
                <p className="menu-brand-kicker">Clubhouse Arcade</p>
                <h1 className="menu-title-stack" aria-label="霓虹疾馳">
                  <span className="menu-title-line" aria-hidden="true">
                    <span>霓虹</span>
                  </span>
                  <span className="menu-title-line" aria-hidden="true">
                    <span>疾馳</span>
                  </span>
                </h1>
                <p className="menu-en">Cyber Neon Rush</p>
                <p className="menu-support">
                  切換三條車道，跳過矮牆，衝過橫桿。擦車蓄能釋放 EMP 與超頻狂熱。
                </p>
              </div>
              <div className="menu-sticker" aria-hidden="true">
                <img
                  src={`${import.meta.env.BASE_URL}menu-bg.jpg`}
                  alt=""
                  width={640}
                  height={427}
                  decoding="async"
                />
              </div>
            </div>
            <div className="menu-actions">
              <div className="menu-actions-inner">
                <div className="mode-chips" role="group" aria-label="難度">
                  {RUSH_DIFFICULTIES.map((id) => {
                    const selected = difficulty === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        className={`mode-chip${selected ? ' is-active' : ''}`}
                        aria-pressed={selected}
                        onClick={() => setDifficulty(id)}
                      >
                        {RUSH_DIFFICULTY_LABELS[id]}
                      </button>
                    );
                  })}
                </div>
                <button type="button" className="cta" onClick={() => startRun(false)}>
                  開始疾馳
                </button>
                <div className="pursuit-block">
                  <button type="button" className="pursuit-entry" onClick={() => startRun(true)}>
                    <b>天際追逐</b>
                    <span>
                      {activeContract.code} {activeContract.name} · {activeContract.finish} m ／{' '}
                      {'★'.repeat(selectedContractStars)}
                      {'☆'.repeat(3 - selectedContractStars)}
                    </span>
                  </button>
                  <div className="pursuit-contracts" role="group" aria-label="追逐合約">
                    {PURSUIT_CONTRACTS.map((c) => {
                      const stars = pursuitContractRecord(c.id, difficulty);
                      const active = contractId === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          className={`contract-chip${active ? ' is-active' : ''}`}
                          aria-pressed={active}
                          onClick={() => setContractId(c.id)}
                          title={c.subtitle}
                        >
                          <span className="contract-chip-top">
                            <span className="contract-code font-display">{c.code}</span>
                            <span className="contract-name">{c.name}</span>
                          </span>
                          <span className="contract-chip-meta">
                            <span>{c.finish}m</span>
                            <span className="contract-stars">
                              {'★'.repeat(stars)}
                              {'☆'.repeat(3 - stars)}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="menu-secondary-row">
                  <button type="button" className="cta-secondary min-h-[44px] touch-manipulation" onClick={() => setPanel('meta')}>
                    車庫與任務{unclaimed > 0 ? `（${unclaimed}）` : ''}
                  </button>
                  <button type="button" className="cta-secondary min-h-[44px] touch-manipulation" onClick={() => setPanel('howto')}>
                    操作教學
                  </button>
                  <button
                    type="button"
                    className="cta-secondary col-span-2 min-h-[44px] touch-manipulation"
                    onClick={() => setPanel('lore')}
                  >
                    📜 文化源流與玩法圖鑑
                  </button>
                </div>
                <p className="hint">
                  <span className="hidden sm:inline md:whitespace-nowrap">←→ 切道・↑／空白鍵跳・↓／Shift 衝刺・E 超頻/EMP・P／Esc 暫停</span>
                  <span className="sm:hidden">左右滑切道・上滑跳躍・下滑衝刺</span>
                  <br />
                  {RUSH_DIFFICULTY_LABELS[difficulty]} ・ 最佳 {modeBest.score || '—'} ・ 最遠{' '}
                  {modeBest.distance || '—'} m ・ 幣 {meta.credits}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {panel === 'howto' && (
        <div
          className="howto-shell"
          role="dialog"
          aria-modal="true"
          aria-label="操作教學"
          onClick={() => setPanel('none')}
        >
          <div className="howto-card" onClick={(e) => e.stopPropagation()}>
            <h2 className="font-display text-2xl neon-text mb-3">操作教學</h2>
            <ol className="howto-list">
              <li>
                <strong>切道</strong>
                ：← → / A D，或左右滑動／觸控左右鍵。
              </li>
              <li>
                <strong>跳躍與急墜破障</strong>
                ：↑ / W / 空白鍵（或上滑）越過矮障；<strong>空中按衝刺</strong>可急墜震波破障！
              </li>
              <li>
                <strong>衝刺</strong>：按 ↓ / S / Shift 或下滑，加速鑽過橫桿。
                遇到實心路障、高門或無人機，請切道或使用護盾。
              </li>
              <li>
                <strong>超頻能量與 EMP</strong>
                ：擦車、尾流吸速與充能帶累積超頻值；達 50% 按 <strong>E</strong> 釋放{' '}
                <strong>EMP 破障</strong>（追逐模式可震退追兵），滿 100% 開啟{' '}
                <strong>超頻狂熱</strong>直接撞碎障礙！
              </li>
              <li>
                <strong>道具與連擊</strong>
                ：護盾、磁鐵、雙倍、慢動作與硝基環並存；擦身連擊滿 5 進入狂熱。
              </li>
            </ol>
            <p className="hint" style={{ marginTop: '0.75rem' }}>
              按右上角暫停鍵、P 或 Esc 暫停 ・ 霓虹幣存於本機車庫
            </p>
            <button type="button" className="cta" onClick={() => setPanel('none')}>
              知道了
            </button>
          </div>
        </div>
      )}

      {panel === 'meta' && (
        <MetaHub
          meta={meta}
          onBuyUpgrade={handleBuyUpgrade}
          onBuyCosmetic={handleBuyCosmetic}
          onEquipCosmetic={handleEquipCosmetic}
          onClaimMission={handleClaimMission}
          onClose={() => setPanel('none')}
        />
      )}

      {panel === 'lore' && (
        <OriginLoreModal dossier={CYBER_NEON_RUSH_LORE} onClose={() => setPanel('none')} />
      )}

      {screen === 'paused' && (
        <div className="menu-shell is-pause">
          <div className="menu-card">
            <h2 className="font-display text-3xl neon-text mb-2">暫停</h2>
            <p className="hint" style={{ color: '#94a3b8' }}>
              按 P 或 Esc 繼續
            </p>
            <div className="mb-4 text-left">
              <JuiceSettingsPanel compact />
            </div>
            <div className="flex flex-col gap-2 w-full mt-2">
              <button type="button" className="cta" onClick={() => setScreen('playing')}>
                繼續疾馳
              </button>
              <button
                type="button"
                className="cta-secondary min-h-[44px] touch-manipulation"
                onClick={() => setPanel('lore')}
              >
                📜 文化源流與圖鑑
              </button>
              <button
                type="button"
                className="btn-ghost"
                style={{ minHeight: '44px', width: '100%', borderRadius: '0.75rem', border: '1px solid rgba(255,255,255,0.2)', background: 'rgba(0,0,0,0.4)', color: '#cbd5e1', fontWeight: 700 }}
                onClick={() => setScreen('menu')}
              >
                回到主選單
              </button>
            </div>
          </div>
        </div>
      )}

      {showTip && screen === 'playing' && pursuit && (
        <section className="chase-brief">
          <small>
            合約 {activeContract.code} · {activeContract.name}（{activeContract.finish} m）
          </small>
          <h2>{activeContract.name}</h2>
          <p>{activeContract.subtitle}</p>
          <p>
            在追兵趕上前穿越 {activeContract.finish} 公尺。見到黃燈就行動，撞上障礙會縮短 16 公尺的領先距離。
          </p>
          <b>← → 切道　 ↑ 跳躍　 ↓ 衝刺　 E EMP震退</b>
          <p>
            ★ 逃離封鎖　★ 零碰撞　★ 極限閃避 {activeGrazeTarget} 次
          </p>
          {activeContract.airstrikeEnabled && (
            <p style={{ color: '#fda4af' }}>
              ⚠ 本合約啟用軌道空襲：見紅框鎖定立刻切道閃避！充能達 50% 按 E 可發射 EMP 震退追兵並中斷空襲。
            </p>
          )}
          <button type="button" className="cta" onClick={dismissTip}>
            突圍出發
          </button>
        </section>
      )}

      {showTip && !pursuit && screen === 'playing' && (
        <div className="run-tip" role="status">
          <p>
            矮障用<strong>跳躍</strong>（<strong>空中按衝刺急墜破障</strong>），橫桿用<strong>衝刺</strong>，實心路障與無人機要<strong>切道</strong>。
            擦車充能後按 <strong>E</strong> 釋放 <strong>50% EMP 破障</strong>或 <strong>100% 超頻狂熱</strong>。按「知道了」後起跑。
          </p>
          <button type="button" className="run-tip-dismiss" onClick={dismissTip}>
            知道了
          </button>
        </div>
      )}

      <TouchControls
        visible={canDrive}
        onLeft={() => nudge(-1)}
        onRight={() => nudge(1)}
        onJump={jump}
        onDash={dash}
        dashReady={hud.dashReady}
        overclock={hud.overclock}
        empReady={hud.empReady}
        overdriveReady={hud.overdriveReady}
        overdriveActive={hud.overdriveT > 0}
        onOverclock={triggerOverclock}
      />

      {screen === 'gameover' && result && (
        <ResultOverlay
          compactStats
          hubHref="../../"
          title={result.escape ? (result.escape.stars ? '突破天際' : '追兵趕上了') : '衝撞出局'}
          subtitle={
            result.escape
              ? result.escape.stars
                ? `${'★'.repeat(result.escape.stars)}${'☆'.repeat(3 - result.escape.stars)}　完成合約「${activeContract.name}」`
                : '黃燈亮起時跳躍或衝刺，充能達 50% 按 E 可用 EMP 震退追兵。'
              : result.isNewBest
                ? '新紀錄！霓虹幣已入庫，車庫等你升級。'
                : `本局賺取 ${result.creditsEarned} 霓虹幣。再來一趟，閃得更漂亮。`
          }
          badge={result.isNewBest ? '新紀錄' : undefined}
          variant={(result.escape ? result.escape.stars : result.isNewBest) ? 'win' : 'lose'}
          stats={
            result.escape
              ? [
                  { label: '合約', value: activeContract.name },
                  { label: '距離', value: result.distance + ' m' },
                  { label: '領先', value: result.escape.gap + ' m' },
                  { label: '極限閃避', value: String(result.escape.grazes) },
                  { label: '碰撞', value: String(result.escape.hits) },
                  { label: '霓虹幣', value: '+' + result.creditsEarned },
                ]
              : [
                  { label: '難度', value: RUSH_DIFFICULTY_LABELS[difficulty] },
                  { label: '分數', value: result.score.toLocaleString('zh-Hant') },
                  { label: '距離', value: `${result.distance} m` },
                  { label: '閃避', value: String(result.avoids) },
                  { label: '完美', value: String(result.perfects) },
                  { label: '擊碎', value: String(result.smashes) },
                  { label: '衝刺', value: String(result.dashes) },
                  { label: '道具', value: String(result.powerups) },
                  { label: '區域', value: result.zoneReached || ZONES[0].name },
                  { label: '霓虹幣', value: `+${result.creditsEarned}` },
                  { label: '最高連擊', value: String(result.maxCombo) },
                ]
          }
          primaryLabel="再試一次 (Space / Enter / R)"
          onPrimary={() => startRun()}
          secondaryLabel={result.escape ? '回到主選單' : '回到車庫 (主選單)'}
          onSecondary={() => {
            setScreen('menu');
            setPanel(result.escape ? 'none' : 'meta');
          }}
        />
      )}
    </div>
  );
}
