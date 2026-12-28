import { useEffect, useRef, useState, type ReactElement } from 'react';
import { BackToMenu } from '@clubhouse/shared/BackToMenu';
import { ResultOverlay } from '@clubhouse/shared/ResultOverlay';
import { TouchButton } from '@clubhouse/shared/TouchButton';
import { getBiomeForWave } from '../game/biomes';
import {
  ENTRANCE,
  TOTAL_WAVES,
  type BranchId,
  type TowerType,
} from '../game/constants';
import type { DailyBestRecord } from '../game/daily';
import { buildOccupancy, isCellFree, overlapOffer } from '../game/engine';
import {
  evaluateMissionGoal,
  type MissionDef,
  type MissionProgress,
} from '../game/missions';
import { cloneOccupancy, pathLength, wouldSealExit } from '../game/pathfinding';
import type { Cell, GameState } from '../game/types';
import { Battlefield } from './Battlefield';
import { ClockworkOverdriveGauge } from './ClockworkOverdriveGauge';
import { SelectedTowerPanel } from './SelectedTowerPanel';
import { BIOME_BADGE_STYLES, MAP_LABELS } from './SetupScreen';
import { TowerPalette } from './TowerPalette';
import { CampaignBar } from './Midnight';
import { chapters,starCount } from '../game/campaign';
import { WaveThreatRadar } from './WaveThreatRadar';

export const TOWER_ORDER: TowerType[] = ['crossbow', 'grinder', 'frost', 'coil', 'hammer', 'mortar'];

export interface PlayingHudProps {
  state: GameState;
  battlefieldRef: React.RefObject<HTMLDivElement | null>;
  hoverCell: Cell | null;
  setHoverCell: (cell: Cell | null) => void;
  selectedTowerType: TowerType | null;
  setSelectedTowerType: React.Dispatch<React.SetStateAction<TowerType | null>>;
  selectedTowerId: number | null;
  setSelectedTowerId: (id: number | null) => void;
  shakeClass: string;
  message: string | null;
  paused: boolean;
  reading: boolean;
  gameSpeed: 1 | 2 | 3;
  bossAlertActive: boolean;
  activeMission: MissionDef | null;
  missionProgress: MissionProgress;
  lastMissionCleared: boolean | null;
  dailyBest: DailyBestRecord | null;
  bestWave: number;
  bestScore: number;
  toggleSpeed: () => void;
  togglePause: () => void;
  handleUndo: () => void;
  handleCellClick: (x: number, y: number) => void;
  handleStartWave: () => void;
  handleUpgrade: (branch?: BranchId) => void;
  handleSell: () => void;
  handleTriggerOverdrive: () => void;
  handleWindMainspring: () => void;
  flashMessage: (msg: string) => void;
  viewCampaign: () => void;
  backToSetup: () => void;
  retryGame: () => void;
  onOpenHotkeys: () => void;
  onOpenCodex: () => void;
  onOpenLore: () => void;
}

export function PlayingHud({
  state,
  battlefieldRef,
  hoverCell,
  setHoverCell,
  selectedTowerType,
  setSelectedTowerType,
  selectedTowerId,
  setSelectedTowerId,
  shakeClass,
  message,
  paused,
  reading,
  gameSpeed,
  bossAlertActive,
  activeMission,
  missionProgress,
  lastMissionCleared,
  dailyBest,
  bestWave,
  bestScore,
  toggleSpeed,
  togglePause,
  handleUndo,
  handleCellClick,
  handleStartWave,
  handleUpgrade,
  handleSell,
  handleTriggerOverdrive,
  handleWindMainspring,
  flashMessage,
  viewCampaign,
  backToSetup,
  retryGame,
  onOpenHotkeys,
  onOpenCodex,
  onOpenLore,
}: PlayingHudProps): ReactElement {
  const selectedTower = selectedTowerId != null ? state.towers.find((t) => t.id === selectedTowerId) ?? null : null;
  const canUndo = state.phase === 'prep' && state.lastReversible != null;
  const overlap = overlapOffer(state);
  const biome = getBiomeForWave(state.wave);
  const biomeStyle = BIOME_BADGE_STYLES[biome.id];
  const winWave = state.winAtWave ?? (state.endless ? null : TOTAL_WAVES);
  const waveLabel = state.endless
    ? winWave != null
      ? `第 ${state.wave} / ${winWave} 波（無盡任務）`
      : `第 ${state.wave} 波（無盡）`
    : `第 ${state.wave} / ${winWave ?? TOTAL_WAVES} 波`;
  const enemiesLeft = state.pendingSpawns.length + state.enemies.length;
  const isOver = state.phase === 'won' || state.phase === 'lost';
  const missionGoalMet =
    activeMission && state.phase === 'won' ? evaluateMissionGoal(activeMission, state) : false;
  const isDailyRun = Boolean(state.dailyDate);

  // Non-blocking Boss Incoming Cut-in Warning Banner (~3.8s once per wave when a boss spawns)
  const hasAliveBoss = state.enemies.some(
    (e) => e.type === 'boss' && !e.dead && !e.reachedExit && e.hp > 0,
  );
  const lastBossCutinWaveRef = useRef<number | null>(null);
  const bossFadeTimerRef = useRef<number | null>(null);
  const bossHideTimerRef = useRef<number | null>(null);
  const [bossCutinPhase, setBossCutinPhase] = useState<'hidden' | 'visible' | 'fading'>('hidden');

  useEffect(() => {
    if (lastBossCutinWaveRef.current !== null && state.wave < lastBossCutinWaveRef.current) {
      lastBossCutinWaveRef.current = null;
    }

    if (isOver) {
      if (bossFadeTimerRef.current !== null) window.clearTimeout(bossFadeTimerRef.current);
      if (bossHideTimerRef.current !== null) window.clearTimeout(bossHideTimerRef.current);
      bossFadeTimerRef.current = null;
      bossHideTimerRef.current = null;
      setBossCutinPhase('hidden');
      return;
    }

    if (hasAliveBoss && lastBossCutinWaveRef.current !== state.wave) {
      lastBossCutinWaveRef.current = state.wave;
      if (bossFadeTimerRef.current !== null) window.clearTimeout(bossFadeTimerRef.current);
      if (bossHideTimerRef.current !== null) window.clearTimeout(bossHideTimerRef.current);
      setBossCutinPhase('visible');
      bossFadeTimerRef.current = window.setTimeout(() => {
        setBossCutinPhase('fading');
      }, 3300);
      bossHideTimerRef.current = window.setTimeout(() => {
        setBossCutinPhase('hidden');
        bossFadeTimerRef.current = null;
        bossHideTimerRef.current = null;
      }, 3800);
    }
  }, [hasAliveBoss, state.wave, isOver]);

  useEffect(() => {
    return () => {
      if (bossFadeTimerRef.current !== null) window.clearTimeout(bossFadeTimerRef.current);
      if (bossHideTimerRef.current !== null) window.clearTimeout(bossHideTimerRef.current);
    };
  }, []);

  // Maze Path Telemetry
  const occupancy = buildOccupancy(state);
  const primaryEntrance = state.entrances[0] ?? ENTRANCE;
  const currentPathLen = pathLength(occupancy, state.gridW, state.gridH, primaryEntrance, state.exit);
  let previewPathLen: number | null = null;
  let isSealed = false;
  let previewDelta: number | null = null;

  if (hoverCell && selectedTowerType && isCellFree(state, hoverCell.x, hoverCell.y)) {
    isSealed = wouldSealExit(
      occupancy,
      hoverCell.x,
      hoverCell.y,
      state.gridW,
      state.gridH,
      state.entrances,
      state.exit,
    );
    if (!isSealed) {
      const trial = cloneOccupancy(occupancy);
      trial[hoverCell.y][hoverCell.x] = true;
      previewPathLen = pathLength(trial, state.gridW, state.gridH, primaryEntrance, state.exit);
      if (previewPathLen !== Infinity && currentPathLen !== Infinity) {
        previewDelta = previewPathLen - currentPathLen;
      }
    }
  }

  return (
    <main
      className={`ck-battle-shell min-h-screen text-amber-50 flex flex-col items-center px-3 pb-8 min-w-0 ${shakeClass}`}
    >
      <BackToMenu onBackToTitle={backToSetup} />

      <header className="ck-battle-header w-full max-w-3xl flex flex-wrap items-center justify-between gap-2 mb-3 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-lg font-bold">
            發條守城
            <span className="ml-2 text-xs font-normal text-amber-200/60">
              {MAP_LABELS[state.mapId]}
              {isDailyRun ? '・每日' : ''}
            </span>
          </h1>
          <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-medium ${biomeStyle.badgeClass}`}
            data-testid="wave-biome-indicator"
          >
            <span className={`w-1.5 h-1.5 rounded-full ${biomeStyle.dotClass}`} aria-hidden="true" />
            <span>波次氛圍：{biome.name}</span>
          </span>
        </div>
        <div className="ck-battle-vitals flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
          <span>{waveLabel}</span>
          <span className="text-rose-300">城防 <b>{state.lives}</b></span>
          <span className="text-amber-300">金幣 <b>{state.gold}</b></span>
          <span className="text-sky-300">得分 <b>{Math.round(state.score)}</b></span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={toggleSpeed}
            className="min-h-[44px] px-2.5 rounded-lg bg-amber-950/40 border border-amber-700/50 hover:bg-amber-900/50 active:scale-95 text-amber-300 font-mono text-xs font-bold transition-all touch-manipulation inline-flex items-center justify-center gap-1 shadow-sm"
            aria-label={`切換遊戲速度（目前 ${gameSpeed}x）`}
            title="倍速 (T)"
          >
            ⚡ {gameSpeed}x
          </button>
          <button
            type="button"
            onClick={handleUndo}
            disabled={!canUndo}
            className="min-h-[44px] min-w-[44px] p-2 rounded-lg hover:bg-white/10 disabled:opacity-30 transition-colors touch-manipulation inline-flex items-center justify-center"
            aria-label="撤銷"
            title="撤銷 (Z)"
          >
            ↩
          </button>
          <button
            type="button"
            onClick={togglePause}
            className="min-h-[44px] min-w-[44px] p-2 rounded-lg hover:bg-white/10 transition-colors touch-manipulation inline-flex items-center justify-center"
            aria-label="暫停"
            title="暫停 (P)"
          >
            {paused ? '▶' : '⏸'}
          </button>
          <button
            type="button"
            onClick={onOpenHotkeys}
            className="min-h-[44px] min-w-[44px] p-2 rounded-lg hover:bg-white/10 transition-colors touch-manipulation inline-flex items-center justify-center text-amber-300"
            aria-label="快捷鍵小抄"
            title="快捷鍵小抄 (?)"
          >
            ⌨️
          </button>
          <button
            type="button"
            onClick={onOpenCodex}
            className="min-h-[44px] min-w-[44px] p-2 rounded-lg hover:bg-white/10 transition-colors touch-manipulation inline-flex items-center justify-center text-amber-300"
            aria-label="敵軍圖鑑"
            title="敵軍圖鑑"
          >
            📖
          </button>
          <button
            type="button"
            onClick={onOpenLore}
            className="min-h-[44px] min-w-[44px] px-2.5 py-2 rounded-lg border border-amber-500/40 bg-amber-950/50 hover:bg-amber-900/60 transition-colors touch-manipulation inline-flex items-center justify-center gap-1 text-xs font-semibold text-amber-200"
            aria-label="由來與決策心法"
            title="由來與決策心法"
          >
            <span>📜</span>
            <span className="hidden sm:inline">心法</span>
          </button>
        </div>
      </header>

      {state.campaign && <CampaignBar state={state} />}

      {activeMission && (
        <div className="w-full max-w-3xl mb-2 py-1.5 px-3 rounded-lg bg-amber-900/35 border border-amber-500/35 text-sm flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-amber-100">任務・{activeMission.name}</span>
          <span className="text-amber-200/75 text-xs">{activeMission.goalLabel}</span>
        </div>
      )}

      {isDailyRun && (
        <div className="w-full max-w-3xl mb-2 py-1.5 px-3 rounded-lg bg-sky-950/50 border border-sky-500/35 text-sm flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-sky-100">每日挑戰・{state.dailyDate}</span>
          <span className="text-sky-100/75 text-xs">{state.dailyAffixes.join('・')}</span>
        </div>
      )}

      {message && (
        <div className="w-full max-w-3xl mb-2 py-1.5 px-3 rounded-lg bg-rose-900/50 border border-rose-500/40 text-sm text-center">
          {message}
        </div>
      )}

      {/* Maze Path Telemetry Bar */}
      <div className="w-full max-w-3xl mb-2 py-1.5 px-3 rounded-xl bg-[#1c1409]/90 border border-amber-900/50 text-xs flex flex-wrap items-center justify-between gap-2 shadow-lg backdrop-blur-sm">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 font-semibold text-amber-200">
            迷宮步數
            <span className="font-mono text-sm text-amber-100 font-bold">
              {currentPathLen === Infinity ? '—' : currentPathLen}
            </span> 格
          </span>
          {selectedTowerType && hoverCell && (
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-mono font-bold text-xs ${
                isSealed
                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                  : previewDelta && previewDelta > 0
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 animate-pulse'
                  : previewDelta && previewDelta < 0
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : 'bg-white/10 text-amber-200/70 border border-white/10'
              }`}
            >
              {isSealed ? (
                '⛔ 封路警告：無路可通'
              ) : previewDelta != null ? (
                <>
                  預覽 {previewPathLen} 格 ({previewDelta >= 0 ? `+${previewDelta}` : previewDelta} 步)
                </>
              ) : (
                '已佔用'
              )}
            </span>
          )}
        </div>
        <div className="text-xs text-amber-200/75">
          {isSealed
            ? '保留一條通往出口的路'
            : previewDelta && previewDelta > 0
            ? '路線變長。觀察有多少路段穿過射程。'
            : '圈線標示塔的射程'}
        </div>
      </div>

      <div
        ref={battlefieldRef}
        className="w-full max-w-3xl mx-auto relative transition-transform"
        data-testid="battlefield-container"
      >
        <Battlefield
          frozen={paused || reading}
          state={state}
          hoverCell={hoverCell}
          selectedTowerType={selectedTowerType}
          selectedTowerId={selectedTowerId}
          onCellHover={setHoverCell}
          onCellClick={handleCellClick}
          previewDelta={previewDelta}
          isSealed={isSealed}
        />

        {(bossAlertActive || bossCutinPhase !== 'hidden') && (
          <div
            className={`absolute inset-0 pointer-events-none rounded-xl border-4 border-red-600/90 shadow-[inset_0_0_50px_rgba(220,38,38,0.7)] z-20 transition-opacity duration-500 ${
              bossCutinPhase === 'fading' && !bossAlertActive ? 'opacity-0' : 'opacity-100 animate-pulse'
            }`}
            aria-hidden="true"
          />
        )}

        {bossCutinPhase !== 'hidden' && (
          <div
            className={`absolute inset-x-2 sm:inset-x-8 top-3 z-30 pointer-events-none flex justify-center transition-all duration-500 ease-out ${
              bossCutinPhase === 'fading'
                ? 'opacity-0 -translate-y-2 scale-[0.98]'
                : 'opacity-100 translate-y-0 scale-100'
            }`}
            role="alert"
            aria-live="assertive"
            data-testid="boss-cutin-banner"
          >
            <div className="w-full max-w-xl rounded-xl border-2 border-amber-400/85 bg-gradient-to-r from-[#2c0909]/95 via-[#1e0d06]/95 to-[#2c0909]/95 px-3 py-2 sm:px-4 sm:py-2.5 shadow-[0_12px_36px_rgba(220,38,38,0.58),inset_0_1px_0_rgba(251,191,36,0.38)] backdrop-blur-sm flex items-center gap-3 overflow-hidden">
              <div className="p-[2px] rounded-lg bg-gradient-to-br from-amber-300 via-rose-500 to-amber-700 shadow-[0_0_18px_rgba(239,68,68,0.65)] shrink-0">
                <img
                  src={`${import.meta.env.BASE_URL}enemies/boss.jpg`}
                  alt="發條泰坦"
                  className="w-12 h-12 sm:w-14 sm:h-14 rounded-[6px] object-cover bg-[#180707] block"
                  draggable={false}
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs sm:text-sm font-black tracking-wider text-amber-200 drop-shadow truncate">
                  ⚠ 首領來襲 // 發條泰坦
                </p>
                <p className="text-[11px] sm:text-xs font-mono font-bold text-rose-200 mt-0.5 truncate">
                  護甲 10 · 突破扣除 5 城池生命
                </p>
                <p className="text-[11px] font-semibold text-amber-300/95 mt-0.5 truncate">
                  按 F 啟動全城超頻集中火力！
                </p>
              </div>
            </div>
          </div>
        )}

        {bossAlertActive && bossCutinPhase === 'hidden' && (
          <div
            className="absolute top-4 left-1/2 -translate-x-1/2 z-30 pointer-events-none flex items-center gap-2 px-5 py-2.5 rounded-full bg-red-950/95 border-2 border-red-500 shadow-[0_0_30px_rgba(239,68,68,0.85)] text-red-100 animate-bounce"
            role="alert"
            aria-live="assertive"
          >
            <span className="text-xl">⚠️</span>
            <div className="flex flex-col items-center">
              <span className="text-[10px] font-black tracking-widest text-red-400 uppercase">
                BOSS ALERT · 首領進犯
              </span>
              <span className="text-xs sm:text-sm font-extrabold text-white tracking-wider">
                【蒸氣泰坦·發條巨獸】現身！
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Prep / wave status bar */}
      <div className="w-full max-w-3xl mt-3 flex items-center justify-between gap-2 text-sm">
        {state.phase === 'prep' ? (
          <>
            <span className="text-amber-200/80">
              {state.campaign ? '自由佈防 · 準備好再出發' : `準備中… ${Math.max(0, Math.ceil(state.prepTimer))}s`}
            </span>
            <TouchButton
              label="開始下一波"
              ariaLabel="開始下一波"
              accent
              onClick={handleStartWave}
            />
          </>
        ) : (
          <>
            <span className="text-amber-200/80">戰鬥中… 剩餘敵人 {enemiesLeft}</span>
            {!state.campaign && <TouchButton
              label={overlap.available ? `強行加壓（+${overlap.bonus} 金）` : '強行加壓'}
              ariaLabel="把下一波直接疊到這一波上面"
              title={overlap.reason}
              accent
              disabled={!overlap.available}
              onClick={handleStartWave}
            />}
          </>
        )}
      </div>

      {/* Tower palette */}
      <TowerPalette
        state={state}
        selectedTowerType={selectedTowerType}
        onSelectTowerType={(type) => {
          setSelectedTowerType((t) => (t === type ? null : type));
          setSelectedTowerId(null);
        }}
        flashMessage={flashMessage}
      />

      {/* Selected tower panel */}
      {selectedTower && (
        <SelectedTowerPanel
          state={state}
          selectedTower={selectedTower}
          missionProgress={missionProgress}
          onUpgrade={handleUpgrade}
          onSell={handleSell}
          onClose={() => setSelectedTowerId(null)}
        />
      )}

      <div className="ck-battle-support w-full max-w-3xl">
        {!state.campaign && <WaveThreatRadar
          currentWave={state.wave}
          totalWaves={winWave}
          phase={state.phase}
          onOpenCodex={onOpenCodex}
          onOpenHotkeys={onOpenHotkeys}
        />}
        <ClockworkOverdriveGauge
          phase={state.phase}
          steamPressure={state.steamPressure}
          overdriveRemaining={state.overdriveRemaining}
          mainspringCooldown={state.mainspringCooldown}
          currentCombo={state.currentCombo}
          onTriggerOverdrive={handleTriggerOverdrive}
          onWindMainspring={handleWindMainspring}
        />
      </div>

      {paused && !reading && !isOver && (
        <dialog
          aria-label="已暫停"
          ref={dialog => { if (dialog && !dialog.open) dialog.showModal(); }}
          onCancel={event => { event.preventDefault(); togglePause(); }}
          className="m-auto rounded-2xl bg-transparent text-amber-50 backdrop:bg-black/70"
        >
          <div className="bg-[#1c1409] border border-amber-900/50 rounded-2xl p-6 text-center">
            <h2 className="text-xl font-bold mb-2">已暫停</h2>
            <p className="text-amber-200/70 text-sm mb-4">按 P 或 Esc 繼續</p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={togglePause}
                className="w-full min-h-[44px] px-6 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 font-bold text-white touch-manipulation cursor-pointer"
              >
                繼續遊戲
              </button>
              <button
                type="button"
                onClick={() => {
                  togglePause();
                  backToSetup();
                }}
                className="w-full min-h-[44px] px-6 py-2 rounded-xl border border-amber-500/40 bg-black/40 hover:bg-black/60 font-bold text-amber-200 touch-manipulation cursor-pointer"
              >
                回到主選單
              </button>
            </div>
          </div>
        </dialog>
      )}

      {isOver && (
        <ResultOverlay
          title={
            state.campaign ? chapters[state.campaign.chapter].name + (state.phase === 'won' ? ' · 守城成功' : ' · 城池失守') :
            activeMission
              ? lastMissionCleared || missionGoalMet
                ? '任務成功'
                : state.phase === 'won'
                  ? '任務未過'
                  : '城池失守'
              : isDailyRun
                ? state.phase === 'won'
                  ? '每日通關！'
                  : '每日挑戰失守'
                : state.phase === 'won'
                  ? '守城成功！'
                  : '城池失守'
          }
          variant={
            activeMission
              ? lastMissionCleared || missionGoalMet
                ? 'win'
                : 'lose'
              : state.phase === 'won'
                ? 'win'
                : 'lose'
          }
          subtitle={
            state.campaign ? (state.phase === 'won' ? '★'.repeat(starCount(state)) + '☆'.repeat(3-starCount(state)) + (state.campaign.chapter===5 ? '　午夜鐘聲響起，戰役完成！' : '　返回戰役地圖查看進度。') : chapters[state.campaign.chapter].tip) :
            activeMission
              ? lastMissionCleared || missionGoalMet
                ? `「${activeMission.name}」達成：${activeMission.goalLabel}`
                : state.phase === 'won'
                  ? `未達成：${activeMission.goalLabel}`
                  : `倒在「${activeMission.name}」第 ${state.wave} 波。`
              : isDailyRun
                ? state.phase === 'won'
                  ? `${state.dailyDate} 詞綴：${state.dailyAffixes.join('・')}`
                  : `倒在第 ${state.wave} 波。${state.dailyAffixes.join('・')}`
                : state.phase === 'won'
                  ? '你撐過了全部波次。'
                  : `倒在第 ${state.wave} 波。`
          }
          stats={[
            ...(activeMission ? [{ label: '任務', value: activeMission.name }] : []),
            ...(isDailyRun ? [{ label: '日期', value: state.dailyDate ?? '' }] : []),
            {
              label: '工匠稱號',
              value:
                state.score >= 7500 || (state.phase === 'won' && (winWave == null || state.wave >= winWave))
                  ? '傳奇發條主宰 👑'
                  : state.score >= 5000
                    ? '皇家蒸氣工匠 🎖️'
                    : state.score >= 3000
                      ? '熟練機械守衛 ⚙️'
                      : '學徒機關手 🔧',
            },
            {
              label: '波次',
              value:
                state.phase === 'won'
                  ? `${state.wave}${winWave != null && state.wave >= winWave ? '（通關）' : ''}`
                  : state.wave,
            },
            { label: '擊殺數', value: state.kills },
            { label: '最高連擊', value: `${state.maxCombo || 0} 連殺` },
            { label: '超頻爆發', value: `${state.overdriveCount || 0} 次` },
            { label: '手動上發條', value: `${state.totalWindings || 0} 週` },
            { label: '剩餘生命', value: state.lives },
            { label: '未花費金幣', value: state.gold },
            { label: '分數', value: Math.round(state.score) },
            ...(state.campaign ? [] : activeMission
              ? [
                  {
                    label: '任務最佳分數',
                    value: missionProgress.bestScore[activeMission.id] ?? Math.round(state.score),
                  },
                ]
              : isDailyRun
                ? [
                    {
                      label: '今日最佳',
                      value: dailyBest?.date === state.dailyDate ? dailyBest.bestScore : Math.round(state.score),
                    },
                  ]
                : [
                    { label: '最佳波次', value: bestWave },
                    { label: '最佳分數', value: bestScore },
                  ]),
          ]}
          primaryLabel={state.campaign ? (state.phase === 'won' ? '前往戰役地圖' : '再戰本城') : activeMission ? '再挑戰' : isDailyRun ? '再挑戰今日' : '再玩一次'}
          onPrimary={state.campaign && state.phase === 'won' ? viewCampaign : retryGame}
          secondaryLabel={state.campaign ? (state.phase === 'won' ? '再戰本城' : '戰役地圖') : '回到主選單'}
          onSecondary={state.campaign ? (state.phase === 'won' ? retryGame : viewCampaign) : backToSetup}
        />
      )}
    </main>
  );
}
