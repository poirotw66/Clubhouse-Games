import {FINISH, GUIDES, pursuitRecord} from './engine/pursuit';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent, type ReactElement } from 'react';
import { BackToMenu } from '@clubhouse/shared/BackToMenu';
import { JuiceSettingsPanel } from '@clubhouse/shared/JuiceSettings';
import { OriginLoreModal } from '@clubhouse/shared/OriginLoreModal';
import { ResultOverlay } from '@clubhouse/shared/ResultOverlay';
import { CYBER_NEON_RUSH_LORE } from '@clubhouse/shared/lore/sportsArcade';
import { haptic, particles, shake } from '@clubhouse/shared/juice';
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
  RUSH_DIFFICULTIES,
  RUSH_DIFFICULTY_LABELS,
  TIP_SEEN_KEY,
  type RushDifficulty,
} from './engine/constants';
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
};

export default function App(): ReactElement {
  const [screen, setScreen] = useState<Screen>('menu');
  const [panel, setPanel] = useState<MenuPanel>('none');
  const [difficulty, setDifficulty] = useState<RushDifficulty>('normal');
  const [meta, setMeta] = useState<MetaSave>(() => loadMeta());
  const [bests, setBests] = useState(() => loadBests());
  const modeBest = bests[difficulty];
  const [hud, setHud] = useState<HudSnapshot>(() => ({
    ...EMPTY_HUD,
    bestScore: modeBest.score,
    bestDistance: modeBest.distance,
  }));
  const [result, setResult] = useState<RunResult | null>(null);
  const [pursuit,setPursuit] = useState(false);
  const [runId, setRunId] = useState(0);
  const [showTip, setShowTip] = useState(false);
  const worldRef = useRef<GameWorld | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const toastRef = useRef<string | null>(null);
  const swipeStart = useRef<{ id: number; x: number; y: number } | null>(null);

  const runConfig: RunConfig = useMemo(
    () => ({
      difficulty,
      pursuit,
      upgrades: meta.upgrades,
      cosmeticId: meta.equippedCosmetic,
    }),
    [pursuit, difficulty, meta.upgrades, meta.equippedCosmetic],
  );

  const onHud = useCallback((next: HudSnapshot) => {
    if (next.toast && next.toast !== toastRef.current) {
      if (next.toast === 'perfect' || next.toast === 'fever') {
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
    }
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
  }, [screen, nudge, jump, dash, panel, showTip, dismissTip, difficulty]);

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
  const flashOpacity = Math.min(0.55, hud.nearMissFlash * 0.5);
  const shakeHard = hud.shake > 0.22;
  const shakeSoft = hud.shake > 0.06;
  const unclaimed = meta.missions.filter((m) => m.progress >= m.target && !m.claimed).length;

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

      {showBoard && flashOpacity > 0.02 && (
        <div
          className={`feedback-vignette ${hud.fever ? 'is-fever' : ''} ${hud.toast === 'perfect' ? 'is-perfect' : ''}`}
          style={{ opacity: flashOpacity }}
          aria-hidden="true"
        />
      )}

      <Scoreboard hud={hud} visible={showBoard && !pursuit} onOpenLore={canDrive ? () => setPanel('lore') : undefined} />
      {canDrive && hud.pursuit && <div className="chase-hud">
        <div><span>{hud.pursuit.district}　{hud.distance} m</span><b>極限 × {hud.pursuit.grazes}</b>
          <span style={{color:hud.pursuit.gap < 20 ? '#ff777f' : '#92fff2'}}>領先 {hud.pursuit.gap} m</span></div>
        <progress max={FINISH} value={hud.distance} />
        <strong className={hud.pursuit.signal ? 'signal' : ''}>
          {hud.pursuit.mark ? GUIDES[hud.pursuit.mark.action] : '終點衝刺'}
          <small>　{hud.pursuit.mark?.lane === hud.pursuit.lane ? '保持' : hud.pursuit.signal ? '現在' : hud.pursuit.seconds.toFixed(1)+' s'}</small>
        </strong>
        <output>{hud.pursuit.notice}</output>
      </div>}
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
                <span>霓虹疾馳 · CYBER NEON RUSH · 切道 · 跳躍 · 衝刺 · 擦身連擊 · 霓虹幣 ·</span>
                <span>霓虹疾馳 · CYBER NEON RUSH · 切道 · 跳躍 · 衝刺 · 擦身連擊 · 霓虹幣 ·</span>
              </div>
            </div>
            <div className="menu-waterline">
              <div className="menu-field-top" />
              <div className="menu-field-bottom" />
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
                  切換三條車道，跳過矮牆，衝過橫桿。貼近障礙閃避可累積連擊。
                </p>
              </div>
              <div className="menu-sticker" aria-hidden="true">
                <img
                  src={`${import.meta.env.BASE_URL}menu-bg.jpg`}
                  alt=""
                  width={640}
                  height={480}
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
                <button type="button" className="pursuit-entry" onClick={() => startRun(true)}>
                  <b>天際追逐</b><span>960 m　／　{'★'.repeat(pursuitRecord(difficulty))}{'☆'.repeat(3-pursuitRecord(difficulty))}</span>
                </button>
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
                  <span className="hidden sm:inline">←→ 切道・↑／空白鍵跳・↓／Shift 衝刺・P／Esc 暫停</span>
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
                <strong>跳躍</strong>
                ：↑ / W / 空白鍵，或上滑；可越過矮障與錐桶。
              </li>
              <li>
                <strong>衝刺</strong> 按 ↓ / S / Shift 或下滑，加速鑽過橫桿。
                遇到實心路障、高門或無人機，請切道或使用護盾。
              </li>
              <li>
                <strong>道具</strong>
                ：護盾擋一次、磁鐵吸拾取、分數加倍、慢動作；與硝基加速環並存。
              </li>
              <li>
                <strong>擦身連擊</strong>
                ：貼近閃過加分並短暫提速；滿 5 進入狂熱。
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

      {showTip && screen === 'playing' && pursuit && <section className="chase-brief">
        <small>01　夕照港　／　02　電波城　／　03　極光橋</small>
        <h2>天際追逐</h2>
        <p>在追兵趕上前穿越 960 公尺。見到黃燈就行動，撞上障礙會縮短 16 公尺的領先距離。</p>
        <b>← → 切道　 ↑ 跳躍　 ↓ 衝刺</b>
        <p>★ 逃離城市　★ 零碰撞　★ 極限閃避 8 次</p>
        <p>越過矮障、衝過橫桿或最後半秒切入正確車道，能拉開 8 公尺。</p>
        <button type="button" className="cta" onClick={dismissTip}>突圍出發</button>
      </section>}
      {showTip && !pursuit && screen === 'playing' && (
        <div className="run-tip" role="status">
          <p>
            矮障用<strong>跳躍</strong>，橫桿用<strong>衝刺</strong>，實心路障和無人機要<strong>切道</strong>。
            擦身而過可連擊並短暫加速。按「知道了」後起跑。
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
      />

      {screen === 'gameover' && result && (
        <ResultOverlay
          compactStats
          hubHref="../../"
          title={result.escape ? result.escape.stars ? '突破天際' : '追兵趕上了' : '衝撞出局'}
          subtitle={result.escape ? result.escape.stars ? '★'.repeat(result.escape.stars)+'☆'.repeat(3-result.escape.stars)+'　成功逃離三座城區' : '黃燈亮起時跳躍或衝刺，過關就能拉開距離。' :
            result.isNewBest
              ? '新紀錄！霓虹幣已入庫，車庫等你升級。'
              : `本局賺取 ${result.creditsEarned} 霓虹幣。再來一趟，閃得更漂亮。`
          }
          badge={result.isNewBest ? '新紀錄' : undefined}
          variant={(result.escape ? result.escape.stars : result.isNewBest) ? 'win' : 'lose'}
          stats={result.escape ? [
            {label:'距離',value:result.distance+' m'},
            {label:'領先',value:result.escape.gap+' m'},
            {label:'極限閃避',value:String(result.escape.grazes)},
            {label:'碰撞',value:String(result.escape.hits)},
            {label:'霓虹幣',value:'+'+result.creditsEarned},
          ] : [
            { label: '難度', value: RUSH_DIFFICULTY_LABELS[difficulty] },
            { label: '分數', value: result.score.toLocaleString('zh-Hant') },
            { label: '距離', value: `${result.distance} m` },
            { label: '閃避', value: String(result.avoids) },
            { label: '完美', value: String(result.perfects) },
            { label: '道具', value: String(result.powerups) },
            { label: '衝刺', value: String(result.dashes) },
            { label: '霓虹幣', value: `+${result.creditsEarned}` },
            { label: '最高連擊', value: String(result.maxCombo) },
          ]}
          primaryLabel="再試一次 (Space / Enter / R)"
          onPrimary={() => startRun()}
          secondaryLabel={result.escape ? "回到主選單" : "回到車庫 (主選單)"}
          onSecondary={() => {
            setScreen('menu');
            setPanel(result.escape ? 'none' : 'meta');
          }}
        />
      )}
    </div>
  );
}
