import React, { useEffect, useRef, useState } from 'react';
import { BackToMenu } from '@clubhouse/shared/BackToMenu';
import { CINDER_KEEP_LORE } from '@clubhouse/shared/originLoreData';
import { OriginLoreModal } from '@clubhouse/shared/OriginLoreModal';
import { soundEngine } from './game/audio.ts';
import { runAutoCommander } from './game/autoCommander.ts';
import {
  BIOME_CONFIGS,
  ENTRANCES,
  EXIT,
  GRID_H,
  GRID_W,
  TOWER_DEFS,
} from './game/constants.ts';
import {
  createInitialState,
  placeTower,
  sellTower,
  startNextWave,
  stepGame,
  upgradeTower,
} from './game/engine.ts';
import { wouldSealExit } from './game/pathfinding.ts';
import type { BiomeId, Cell, GameState, Tower, TowerType } from './game/types.ts';
import { isBossWave } from './game/waves.ts';
import { DioramaRenderer } from './render/DioramaRenderer.ts';

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<DioramaRenderer | null>(null);
  const stateRef = useRef<GameState>(createInitialState());

  // Throttled UI State
  const [uiState, setUiState] = useState<{
    wave: number;
    gold: number;
    lives: number;
    score: number;
    speed: 1 | 2 | 3;
    isPaused: boolean;
    isManual: boolean;
    inWave: boolean;
    timeUntilNextWave: number;
    biomeId: BiomeId;
    biomeName: string;
    towerCount: number;
    enemyCount: number;
    gameOver: boolean;
    selectedTower: Tower | null;
  }>({
    wave: 0,
    gold: 420,
    lives: 20,
    score: 0,
    speed: 1,
    isPaused: false,
    isManual: false,
    inWave: false,
    timeUntilNextWave: 4.0,
    biomeId: 'ashen_pass',
    biomeName: BIOME_CONFIGS.ashen_pass.name,
    towerCount: 0,
    enemyCount: 0,
    gameOver: false,
    selectedTower: null,
  });

  const [selectedBuildType, setSelectedBuildType] = useState<TowerType | null>(null);
  const [showLore, setShowLore] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);

  // Initialize Renderer & Game Loop
  useEffect(() => {
    if (!mountRef.current) return;

    const renderer = new DioramaRenderer(mountRef.current);
    rendererRef.current = renderer;
    const state = stateRef.current;

    let lastTime = performance.now();
    let animId: number;
    let uiSyncTimer = 0;

    const loop = (currentTime: number) => {
      const dt = Math.min((currentTime - lastTime) / 1000, 0.1);
      lastTime = currentTime;

      // AI Commander runs if in autonomous demo mode
      if (!state.isManual) {
        runAutoCommander(state, dt);
      }

      // Step physics and game logic
      const soundEvents = stepGame(state, dt);

      // Play audio (strictly muted when in autonomous AI demo mode)
      for (const evt of soundEvents) {
        soundEngine.play(evt.type, state.isManual);
      }

      // Sync 3D Scene
      renderer.sync(state, dt);
      renderer.render();

      // Throttled UI Update (10Hz)
      uiSyncTimer += dt;
      if (uiSyncTimer >= 0.1) {
        uiSyncTimer = 0;
        const curSelectedTower = state.towers.find((t) => t.id === state.selectedTowerId) ?? null;
        setUiState({
          wave: state.wave,
          gold: state.gold,
          lives: state.lives,
          score: state.score,
          speed: state.speed,
          isPaused: state.isPaused,
          isManual: state.isManual,
          inWave: state.inWave,
          timeUntilNextWave: Math.max(0, state.timeUntilNextWave),
          biomeId: state.biome.id,
          biomeName: state.biome.name,
          towerCount: state.towers.length,
          enemyCount: state.enemies.length,
          gameOver: state.gameOver,
          selectedTower: curSelectedTower,
        });
      }

      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(animId);
      renderer.dispose();
      rendererRef.current = null;
    };
  }, []);

  // Handle pointer interactions for placing towers and selecting
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.target !== mountRef.current && (e.target as HTMLElement).tagName !== 'CANVAS') {
      return;
    }

    const renderer = rendererRef.current;
    if (!renderer) return;

    const cell = renderer.getCellUnderPointer(e.clientX, e.clientY);
    if (!cell) return;

    const state = stateRef.current;

    // Player action always takes manual control!
    if (!state.isManual) {
      state.isManual = true;
    }

    // Check if clicking on an existing tower
    const existingTower = state.towers.find((t) => t.x === cell.x && t.y === cell.y);
    if (existingTower) {
      state.selectedTowerId = existingTower.id;
      setSelectedBuildType(null);
      renderer.setHoverCell(null);
      return;
    }

    // If placing a new tower
    if (selectedBuildType) {
      const def = TOWER_DEFS[selectedBuildType];
      if (state.gold >= def.cost[0]) {
        const success = placeTower(state, selectedBuildType, cell.x, cell.y);
        if (success) {
          state.selectedTowerId = null;
        }
      }
    } else {
      state.selectedTowerId = null;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const renderer = rendererRef.current;
    if (!renderer) return;

    const cell = renderer.getCellUnderPointer(e.clientX, e.clientY);
    if (cell && selectedBuildType) {
      const state = stateRef.current;
      const isBlocked = state.occupancy[cell.y][cell.x];
      const seals = wouldSealExit(state.occupancy, cell.x, cell.y, GRID_W, GRID_H, ENTRANCES, EXIT);
      const canAfford = state.gold >= TOWER_DEFS[selectedBuildType].cost[0];
      const isValid = !isBlocked && !seals && canAfford;
      renderer.setHoverCell(cell, isValid);
    } else {
      renderer.setHoverCell(null);
    }
  };

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const state = stateRef.current;

      if (e.key === '1') {
        setSelectedBuildType('crossbow');
        state.selectedTowerId = null;
        state.isManual = true;
      } else if (e.key === '2') {
        setSelectedBuildType('mortar');
        state.selectedTowerId = null;
        state.isManual = true;
      } else if (e.key === '3') {
        setSelectedBuildType('coil');
        state.selectedTowerId = null;
        state.isManual = true;
      } else if (e.key === '4') {
        setSelectedBuildType('guard');
        state.selectedTowerId = null;
        state.isManual = true;
      } else if (e.key === 'u' || e.key === 'U') {
        if (state.selectedTowerId) {
          upgradeTower(state, state.selectedTowerId);
        }
      } else if (e.key === 'x' || e.key === 'X') {
        if (state.selectedTowerId) {
          sellTower(state, state.selectedTowerId);
        }
      } else if (e.key === 'c' || e.key === 'C') {
        state.isManual = !state.isManual;
      } else if (e.key === ' ') {
        e.preventDefault();
        state.isManual = true;
        if (!state.inWave || state.timeUntilNextWave > 0) {
          startNextWave(state, true);
        }
      } else if (e.key === 'p' || e.key === 'P') {
        state.isPaused = !state.isPaused;
      } else if (e.key === 'Escape') {
        setSelectedBuildType(null);
        state.selectedTowerId = null;
        if (rendererRef.current) rendererRef.current.setHoverCell(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleRestart = () => {
    stateRef.current = createInitialState();
    setSelectedBuildType(null);
    if (rendererRef.current) {
      rendererRef.current.resetCamera();
    }
  };

  const BIOME_BADGE_MAP: Record<BiomeId, { label: string; style: string }> = {
    ashen_pass: { label: '🌋 灰燼山口', style: 'bg-amber-950/70 border-amber-500/50 text-amber-200' },
    frostfall: { label: '❄️ 霜落冰原', style: 'bg-sky-950/70 border-sky-500/50 text-sky-200' },
    mirefen: { label: '🌿 螢火泥沼', style: 'bg-emerald-950/70 border-emerald-500/50 text-emerald-200' },
    emberscar: { label: '🔥 餘燼裂谷', style: 'bg-red-950/70 border-red-500/50 text-red-200' },
    duskmesa: { label: '🏜️ 黃昏沙丘', style: 'bg-yellow-950/70 border-yellow-500/50 text-yellow-200' },
  };

  const biomeBadge = BIOME_BADGE_MAP[uiState.biomeId] ?? BIOME_BADGE_MAP.ashen_pass;
  const bossWave = isBossWave(uiState.wave);

  return (
    <div
      className="relative w-full h-full overflow-hidden select-none bg-stone-950 font-sans"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
    >
      {/* 3D Three.js Canvas Container */}
      <div ref={mountRef} className="absolute inset-0 z-0 cursor-crosshair" />

      {/* Top Non-Blocking HUD Bar */}
      <header className="absolute top-0 left-0 right-0 z-20 flex flex-wrap items-center justify-between p-2 sm:p-3 gap-2 pointer-events-none bg-gradient-to-b from-stone-950/90 via-stone-950/50 to-transparent backdrop-blur-[2px]">
        {/* Left: BackToMenu + Biome & Wave */}
        <div className="flex items-center gap-2 sm:gap-3 pointer-events-auto">
          <BackToMenu />

          {/* Biome Badge */}
          <div
            className={`px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full text-[11px] sm:text-xs font-semibold tracking-wider flex items-center gap-1.5 border shadow-sm ${biomeBadge.style}`}
          >
            <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full animate-ping bg-current" />
            {biomeBadge.label}
          </div>

          {/* Wave Number */}
          <div className="bg-stone-900/80 border border-stone-700/60 px-2 sm:px-3 py-0.5 sm:py-1 rounded-lg text-stone-100 font-bold text-xs sm:text-sm flex items-center gap-1.5 sm:gap-2">
            <span>波次</span>
            <span className="text-amber-400 text-sm sm:text-base">{uiState.wave}</span>
            {bossWave && (
              <span className="bg-red-600/90 text-white text-[9px] sm:text-[10px] px-1 py-0.2 sm:px-1.5 sm:py-0.5 rounded font-extrabold uppercase animate-pulse">
                巨獸來襲
              </span>
            )}
          </div>
        </div>

        {/* Center: Lives & Gold */}
        <div className="flex items-center gap-2.5 sm:gap-4 pointer-events-auto bg-stone-900/85 border border-stone-800/80 px-2.5 sm:px-4 py-1 sm:py-1.5 rounded-xl shadow-lg">
          {/* Gold */}
          <div className="flex items-center gap-1 sm:gap-1.5 text-amber-400 font-bold text-sm sm:text-base">
            <span className="text-base sm:text-lg">🪙</span>
            <span className="tracking-wide">{uiState.gold}</span>
          </div>

          <div className="w-[1px] h-3.5 sm:h-4 bg-stone-700" />

          {/* Beacon Lives */}
          <div className="flex items-center gap-1 sm:gap-1.5 text-red-400 font-bold text-sm sm:text-base">
            <span className="text-base sm:text-lg">❤️</span>
            <span className="tracking-wide">
              {uiState.lives}
              <span className="text-[10px] sm:text-xs text-stone-400 font-normal"> / 20</span>
            </span>
          </div>

          <div className="w-[1px] h-3.5 sm:h-4 bg-stone-700 hidden sm:block" />

          {/* Score */}
          <div className="text-stone-300 text-[11px] sm:text-xs font-mono hidden sm:block">
            得分 <span className="text-amber-300 font-semibold">{uiState.score}</span>
          </div>
        </div>

        {/* Right: Controls & AI Status */}
        <div className="flex items-center gap-1 sm:gap-2 pointer-events-auto flex-wrap">
          {/* Commander Switcher Button */}
          <button
            type="button"
            onClick={() => {
              stateRef.current.isManual = !stateRef.current.isManual;
            }}
            className={`px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all border flex items-center gap-1 sm:gap-1.5 shadow-md ${
              uiState.isManual
                ? 'bg-emerald-950/80 border-emerald-500/60 text-emerald-200 hover:bg-emerald-900/80'
                : 'bg-indigo-950/80 border-indigo-500/60 text-indigo-200 hover:bg-indigo-900/80'
            }`}
            title="快捷鍵 [C] 切換指揮模式"
          >
            <span>{uiState.isManual ? '🎮 玩家指揮中' : '🤖 AI 巡航中'}</span>
            <span className="text-[9px] sm:text-[10px] opacity-70 underline hidden md:inline">
              {uiState.isManual ? '交給 AI [C]' : '接管 [C]'}
            </span>
          </button>

          {/* Speed Button */}
          <button
            type="button"
            onClick={() => {
              const speeds: (1 | 2 | 3)[] = [1, 2, 3];
              const nextIdx = (speeds.indexOf(stateRef.current.speed) + 1) % speeds.length;
              stateRef.current.speed = speeds[nextIdx];
            }}
            className="bg-stone-900/80 border border-stone-700/60 text-stone-200 text-[11px] sm:text-xs px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg font-bold hover:bg-stone-800"
          >
            {uiState.speed}x
          </button>

          {/* Pause */}
          <button
            type="button"
            onClick={() => {
              stateRef.current.isPaused = !stateRef.current.isPaused;
            }}
            className="bg-stone-900/80 border border-stone-700/60 text-stone-200 text-[11px] sm:text-xs px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg hover:bg-stone-800"
            title="快捷鍵 [P]"
          >
            {uiState.isPaused ? '▶' : '⏸'}
          </button>

          {/* Reset Camera */}
          <button
            type="button"
            onClick={() => rendererRef.current?.resetCamera()}
            className="bg-stone-900/80 border border-stone-700/60 text-stone-200 text-[11px] sm:text-xs px-1.5 sm:px-2 py-1 sm:py-1.5 rounded-lg hover:bg-stone-800"
            title="復位視角 [F]"
          >
            🎯
          </button>

          {/* Mute */}
          <button
            type="button"
            onClick={() => {
              const nextMute = !isMuted;
              setIsMuted(nextMute);
              soundEngine.setMuted(nextMute);
            }}
            className="bg-stone-900/80 border border-stone-700/60 text-stone-200 text-[11px] sm:text-xs px-1.5 sm:px-2 py-1 sm:py-1.5 rounded-lg hover:bg-stone-800"
            title="音效開關"
          >
            {isMuted ? '🔇' : '🔊'}
          </button>

          {/* Lore Modal Button */}
          <button
            type="button"
            onClick={() => setShowLore(true)}
            className="bg-amber-900/60 border border-amber-600/50 text-amber-200 text-[11px] sm:text-xs px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg hover:bg-amber-800 font-bold"
          >
            📜 秘卷
          </button>
        </div>
      </header>

      {/* Floating Early Wave Call Banner */}
      {!uiState.inWave && uiState.timeUntilNextWave > 0 && !uiState.gameOver && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-20 pointer-events-auto">
          <button
            type="button"
            onClick={() => {
              stateRef.current.isManual = true;
              startNextWave(stateRef.current, true);
            }}
            className="bg-gradient-to-r from-amber-600 via-orange-500 to-amber-600 hover:brightness-110 text-stone-950 font-black px-6 py-2.5 rounded-full shadow-2xl border border-amber-300/60 transition-transform active:scale-95 flex items-center gap-2"
          >
            <span className="text-base animate-bounce">⚡</span>
            <span>提前召波 [Space]</span>
            <span className="bg-stone-950/20 text-stone-950 px-2 py-0.5 rounded-full text-xs font-bold">
              +{Math.round(uiState.timeUntilNextWave * 6)} 🪙
            </span>
          </button>
        </div>
      )}

      {/* Selected Tower Inspector Drawer (if tower is selected) */}
      {uiState.selectedTower && (
        <div className="absolute bottom-28 left-1/2 -translate-x-1/2 z-30 pointer-events-auto bg-stone-900/90 border border-amber-500/40 backdrop-blur-md px-5 py-3 rounded-2xl shadow-2xl flex items-center gap-6">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-amber-400 font-bold text-sm">
                {TOWER_DEFS[uiState.selectedTower.type].name}
              </span>
              <span className="text-xs bg-amber-500/20 text-amber-300 border border-amber-500/30 px-1.5 py-0.2 rounded font-mono">
                LV.{uiState.selectedTower.level}
              </span>
            </div>
            <div className="text-[11px] text-stone-400 mt-0.5 flex gap-3 font-mono">
              <span>傷害: {uiState.selectedTower.damage}</span>
              <span>射程: {uiState.selectedTower.range}</span>
              <span>擊殺: {uiState.selectedTower.kills}</span>
              <span className="text-emerald-400">
                扭力加速: +{Math.round((uiState.selectedTower.torqueSynergy - 1) * 100)}%
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {uiState.selectedTower.level < 3 ? (
              <button
                type="button"
                onClick={() => {
                  if (uiState.selectedTower) {
                    upgradeTower(stateRef.current, uiState.selectedTower.id);
                  }
                }}
                disabled={
                  uiState.gold <
                  TOWER_DEFS[uiState.selectedTower.type].cost[uiState.selectedTower.level as 1 | 2]
                }
                className="bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-stone-950 font-bold px-3 py-1.5 rounded-lg text-xs transition"
              >
                升級 [U] (
                {TOWER_DEFS[uiState.selectedTower.type].cost[uiState.selectedTower.level as 1 | 2]}🪙)
              </button>
            ) : (
              <span className="text-xs text-amber-400 font-bold px-2 py-1 bg-amber-950/60 rounded border border-amber-600/40">
                已達滿階
              </span>
            )}

            <button
              type="button"
              onClick={() => {
                if (uiState.selectedTower) {
                  sellTower(stateRef.current, uiState.selectedTower.id);
                }
              }}
              className="bg-stone-800 hover:bg-stone-700 text-red-400 border border-red-500/30 px-3 py-1.5 rounded-lg text-xs font-bold transition"
            >
              拆解變賣 [X]
            </button>

            <button
              type="button"
              onClick={() => {
                stateRef.current.selectedTowerId = null;
              }}
              className="text-stone-400 hover:text-stone-200 text-xs px-2 py-1"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Bottom Tower Building Bar */}
      <footer className="absolute bottom-2 sm:bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 sm:gap-3 max-w-[96vw] overflow-x-auto py-1 px-1 pointer-events-auto">
        {(['crossbow', 'mortar', 'coil', 'guard'] as TowerType[]).map((type, idx) => {
          const def = TOWER_DEFS[type];
          const isSelected = selectedBuildType === type;
          const canAfford = uiState.gold >= def.cost[0];

          return (
            <button
              key={type}
              type="button"
              onClick={() => {
                stateRef.current.isManual = true;
                stateRef.current.selectedTowerId = null;
                setSelectedBuildType(isSelected ? null : type);
              }}
              className={`relative p-2 sm:px-4 sm:py-2.5 rounded-xl border text-left transition-all backdrop-blur-md shadow-xl flex flex-col min-w-[85px] sm:min-w-[145px] shrink-0 ${
                isSelected
                  ? 'bg-amber-600/30 border-amber-400 scale-105 shadow-amber-500/30'
                  : canAfford
                    ? 'bg-stone-900/85 border-stone-700/80 hover:bg-stone-800/90 hover:border-stone-500'
                    : 'bg-stone-900/50 border-stone-800/60 opacity-60'
              }`}
            >
              {/* Hotkey Tag */}
              <span className="absolute top-1.5 right-1.5 sm:top-2 sm:right-2 text-[9px] sm:text-[10px] font-mono px-1 sm:px-1.5 py-0.2 rounded bg-stone-800 text-stone-300 border border-stone-700">
                {idx + 1}
              </span>

              <div className="flex items-center gap-1.5 sm:gap-2">
                <span className="text-sm sm:text-base">
                  {type === 'crossbow' ? '🏹' : type === 'mortar' ? '💣' : type === 'coil' ? '⚡' : '🛡️'}
                </span>
                <span className="text-stone-100 font-bold text-xs sm:text-sm tracking-wide">{def.name}</span>
              </div>

              <div className="flex items-center justify-between mt-0.5 sm:mt-1 text-[11px] sm:text-xs">
                <span className="text-amber-400 font-semibold">{def.cost[0]} 🪙</span>
                <span className="text-[9px] sm:text-[10px] text-stone-400 hidden xs:inline">
                  {def.canHitAir ? '對地/對空' : '僅對地'}
                </span>
              </div>

              <div className="text-[10px] text-stone-400 mt-1 line-clamp-1 leading-snug hidden md:block">
                {def.desc}
              </div>
            </button>
          );
        })}
      </footer>

      {/* Game Over Modal */}
      {uiState.gameOver && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 pointer-events-auto">
          <div className="bg-stone-900 border border-amber-500/50 rounded-2xl p-6 max-w-sm w-full text-center shadow-2xl animate-in fade-in zoom-in-95">
            <div className="text-4xl mb-2">🛡️</div>
            <h2 className="text-2xl font-black text-amber-400 tracking-wide mb-1">守城陷落</h2>
            <p className="text-stone-400 text-xs mb-6">
              浮島要塞的晶核光芒熄滅，但發條工匠的技藝將永續傳承。
            </p>

            <div className="bg-stone-950/80 border border-stone-800 rounded-xl p-4 mb-6 space-y-2 text-sm text-stone-300 text-left font-mono">
              <div className="flex justify-between">
                <span>最高波次:</span>
                <span className="text-amber-400 font-bold">{uiState.wave}</span>
              </div>
              <div className="flex justify-between">
                <span>終局得分:</span>
                <span className="text-amber-400 font-bold">{uiState.score}</span>
              </div>
              <div className="flex justify-between">
                <span>守護要塞:</span>
                <span className="text-stone-100">{uiState.biomeName}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleRestart}
              className="w-full bg-gradient-to-r from-amber-600 to-orange-500 hover:brightness-110 text-stone-950 font-black py-3 rounded-xl transition shadow-lg"
            >
              再次守城
            </button>
          </div>
        </div>
      )}

      {/* Origin & Culture Lore Dossier Modal */}
      {showLore && (
        <OriginLoreModal dossier={CINDER_KEEP_LORE} onClose={() => setShowLore(false)} />
      )}
    </div>
  );
}
