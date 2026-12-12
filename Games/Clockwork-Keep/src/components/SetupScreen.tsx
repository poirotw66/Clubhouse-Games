import { useState, type ReactElement } from 'react';
import { BackToMenu } from '@clubhouse/shared/BackToMenu';
import { getBiomeForWave, type BiomeId } from '../game/biomes';
import {
  DIFFICULTIES,
  MAP_UNLOCK_CLEARS,
  type Difficulty,
  type MapId,
} from '../game/constants';
import type { DailyBestRecord, DailyChallenge } from '../game/daily';
import { missionCount, type MissionProgress } from '../game/missions';
import { AttractBackdrop } from './AttractBackdrop';

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  relaxed: '悠閒',
  standard: '標準',
  harsh: '嚴苛',
};

export const MAP_LABELS: Record<MapId, string> = {
  open: '開闊',
  corridor: '窄廊',
  fork: '分岔',
  islands: '群島',
  dual: '雙口',
  gauntlet: '隘道',
};

export const MAP_ORDER: MapId[] = ['open', 'corridor', 'fork', 'islands', 'dual', 'gauntlet'];

export const BIOME_BADGE_STYLES: Record<BiomeId, { badgeClass: string; dotClass: string }> = {
  'ash-workshop': {
    badgeClass: 'border-amber-700/45 bg-amber-950/55 text-amber-200/90',
    dotClass: 'bg-amber-400',
  },
  'frost-clocktower': {
    badgeClass: 'border-sky-600/45 bg-sky-950/55 text-sky-200/90',
    dotClass: 'bg-sky-400',
  },
  'ember-forge': {
    badgeClass: 'border-orange-600/45 bg-orange-950/55 text-orange-200/90',
    dotClass: 'bg-orange-400',
  },
  'void-foundry': {
    badgeClass: 'border-violet-600/45 bg-violet-950/55 text-violet-200/90',
    dotClass: 'bg-violet-400',
  },
};

export interface SetupScreenProps {
  difficulty: Difficulty;
  setDifficulty: (d: Difficulty) => void;
  mapId: MapId;
  setMapId: (m: MapId) => void;
  endless: boolean;
  setEndless: (e: boolean) => void;
  missionProgress: MissionProgress;
  dailyChallenge: DailyChallenge;
  dailyBest: DailyBestRecord | null;
  bestWave: number;
  bestScore: number;
  bestTime: number;
  onStartGame: () => void;
  onMidnight: () => void;
  onStartPractice: () => void;
  onStartDaily: () => void;
  onOpenGuide: () => void;
  onOpenCodex: () => void;
  onOpenHotkeys: () => void;
  onOpenLore: () => void;
  onOpenMissions: () => void;
}

export function SetupScreen({
  difficulty,
  setDifficulty,
  mapId,
  setMapId,
  endless,
  setEndless,
  missionProgress,
  dailyChallenge,
  dailyBest,
  bestWave,
  bestScore,
  bestTime,
  onStartGame,
  onMidnight,
  onStartPractice,
  onStartDaily,
  onOpenGuide,
  onOpenCodex,
  onOpenHotkeys,
  onOpenLore,
  onOpenMissions,
}: SetupScreenProps): ReactElement {
  const [attractWave, setAttractWave] = useState(1);
  const attractBiome = getBiomeForWave(attractWave);
  const attractBiomeStyle = BIOME_BADGE_STYLES[attractBiome.id];
  const packSubtitle = `${missionProgress.clearedCount} / ${missionCount()} 通關`;

  return (
    <main
      className="ck-title relative min-h-screen overflow-x-hidden text-amber-50 flex flex-col items-center justify-center bg-cover bg-center"
      style={{
        backgroundColor: '#0b0804',
        backgroundImage: [
          'linear-gradient(rgba(18,12,6,0.72), rgba(18,12,6,0.88))',
          `url(${import.meta.env.BASE_URL}setup-bg.jpg)`,
        ].join(', '),
      }}
    >
      <AttractBackdrop onWaveChange={setAttractWave} />
      <BackToMenu />

      <div className="ck-title-layout">
        <section className="ck-title-hero">
          <h1>發條守城</h1>
          <p>擺塔改寫敵人的最短路，讓敵軍在火力內多停一會。</p>
          <div className="ck-title-actions">
            <button type="button" onClick={onStartGame} className="ck-title-play">
              開始遊戲
              <span aria-hidden="true">{MAP_LABELS[mapId]}・{DIFFICULTY_LABELS[difficulty]}</span>
            </button>
            <button type="button" onClick={onStartPractice} className="ck-title-practice">
              塔位實驗
              <span aria-hidden="true">同波比較・新圖預測</span>
            </button>
            <button type="button" onClick={onMidnight} className="midnight-entry">
              午夜鐘樓
              <span>分岔戰役 · 六座城 · 齒輪連動</span>
            </button>
          </div>
          <p className="ck-title-demo" data-testid="attract-status-pill">
            <span className={`w-2 h-2 rounded-full ${attractBiomeStyle.dotClass} ck-attract-dot`} />
            自動演武展示中・第 {Math.max(1, attractWave)} 波
            <span>波次氛圍：{attractBiome.name}</span>
          </p>
        </section>

        <section className="ck-title-config" aria-labelledby="ck-title-config">
        <h2 id="ck-title-config" className="text-lg font-bold mb-3">守城設定</h2>
        <button
          type="button"
          onClick={onOpenMissions}
          className="mb-3 w-full py-2.5 rounded-lg border border-amber-500/50 bg-amber-600/25 text-sm font-semibold text-amber-100 hover:bg-amber-600/35 transition-colors min-h-[44px] touch-manipulation"
          aria-label={`開啟任務包。${packSubtitle}`}
        >
          任務包・{packSubtitle}
        </button>

        <button
          type="button"
          onClick={onStartDaily}
          className="mb-4 w-full py-2.5 rounded-lg border border-sky-500/45 bg-sky-900/35 text-sm font-semibold text-sky-100 hover:bg-sky-800/45 transition-colors min-h-[44px] touch-manipulation text-left px-3"
          aria-label={`開始每日挑戰 ${dailyChallenge.date}`}
        >
          <span className="block">每日挑戰・{dailyChallenge.date}</span>
          <span className="block text-[11px] font-normal text-sky-100/70 mt-0.5">
            {MAP_LABELS[dailyChallenge.mapId]}・{DIFFICULTY_LABELS[dailyChallenge.difficulty]}・
            {dailyChallenge.affixLabels.join('／')}
            {dailyBest?.date === dailyChallenge.date
              ? `・今日最佳 ${dailyBest.bestScore}`
              : '・尚未挑戰'}
          </span>
        </button>

        <div className="mb-4">
          <p className="text-xs text-amber-300/80 mb-2 font-semibold">難度</p>
          <div className="flex gap-2">
            {(Object.keys(DIFFICULTIES) as Difficulty[]).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDifficulty(d)}
                aria-pressed={difficulty === d}
                className={`min-h-[44px] flex-1 py-2 rounded-lg border text-sm font-medium transition-colors ${
                  difficulty === d
                    ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                    : 'border-amber-900/50 bg-black/20 text-amber-200/70 hover:bg-black/30'
                }`}
              >
                {DIFFICULTY_LABELS[d]}
              </button>
            ))}
          </div>
        </div>

        <div className="mb-4">
          <p className="text-xs text-amber-300/80 mb-2 font-semibold">地圖</p>
          <div className="grid grid-cols-3 gap-2">
            {MAP_ORDER.map((m) => {
              const unlocked = missionProgress.clearedCount >= MAP_UNLOCK_CLEARS[m];
              return (
                <button
                  key={m}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => setMapId(m)}
                  aria-pressed={mapId === m}
                  className={`py-2 rounded-lg border text-sm font-medium transition-colors min-h-[44px] ${
                    !unlocked
                      ? 'border-amber-900/30 bg-black/10 text-amber-200/30 cursor-not-allowed'
                      : mapId === m
                        ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                        : 'border-amber-900/50 bg-black/20 text-amber-200/70 hover:bg-black/30'
                  }`}
                  title={
                    unlocked
                      ? MAP_LABELS[m]
                      : `通關 ${MAP_UNLOCK_CLEARS[m]} 則任務後解鎖`
                  }
                >
                  {MAP_LABELS[m]}
                  {!unlocked ? ' 🔒' : ''}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-[11px] text-amber-200/50">
            分岔／群島／雙口／隘道依任務進度解鎖；分支 B 通關 2 則任務後開放。
          </p>
        </div>

        <div className="mb-4">
          <p className="text-xs text-amber-300/80 mb-2 font-semibold">模式</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setEndless(false)}
              aria-pressed={!endless}
              className={`min-h-[44px] flex-1 py-2 rounded-lg border text-sm font-medium transition-colors ${
                !endless
                  ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                  : 'border-amber-900/50 bg-black/20 text-amber-200/70 hover:bg-black/30'
              }`}
            >
              20 波挑戰
            </button>
            <button
              type="button"
              onClick={() => setEndless(true)}
              aria-pressed={endless}
              className={`min-h-[44px] flex-1 py-2 rounded-lg border text-sm font-medium transition-colors ${
                endless
                  ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                  : 'border-amber-900/50 bg-black/20 text-amber-200/70 hover:bg-black/30'
              }`}
            >
              無盡模式
            </button>
          </div>
        </div>

        <p className="text-xs text-amber-200/75 mb-3">
          最佳波次 {bestWave} ・ 最佳分數 {bestScore}
          {bestTime > 0 ? ` ・ 最短時間 ${bestTime}s` : ''}
        </p>

        <div className="ck-title-tools" aria-label="遊戲說明">
          <button type="button" onClick={onOpenGuide}>操作教學</button>
          <button type="button" onClick={onOpenCodex}>敵軍圖鑑</button>
          <button type="button" onClick={onOpenHotkeys}>快捷鍵指南</button>
          <button type="button" onClick={onOpenLore}>由來與決策心法</button>
        </div>
        </section>
      </div>
    </main>
  );
}
