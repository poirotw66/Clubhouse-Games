import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Play,
  Zap,
  X,
  Trophy,
  Map,
  ClipboardList,
  Heart,
  Layers,
  Lock,
  Check,
  FlaskConical,
  Timer,
  Footprints,
  BookOpen,
  Flame,
  Share2,
  Sparkles,
  Shield,
  Palette,
} from 'lucide-react';
import { OriginLoreModal } from '@clubhouse/shared/OriginLoreModal';
import { MYSTERY_LIQUID_SORT_LORE } from '@clubhouse/shared/originLoreData';
import { Bottle } from './Bottle';
import { Background } from './Background';
import { ThemeSwitcherModal } from './ThemeSwitcherModal';
import { BottleData, Color, type QpVariant } from '../types';
import { createLayer } from '../services/gameLogic';
import { loadCoins, saveCoins } from '../services/economyService';
import { useDailyMissions } from '../hooks/useDailyMissions';
import { useDailyMissionsModal } from '../hooks/useDailyMissionsModal';
import {
  getSavedBackground,
  saveBackground,
  isBackgroundPinned,
  setBackgroundPinned,
  publicAsset,
  resolveBackgroundUrl,
  type BackgroundConfig,
} from '../utils/backgrounds';
import { DailyMissions } from './DailyMissions';
import { CosmeticsShop } from './CosmeticsShop';
import {
  FirstRunGuide,
  hasSeenFirstRunGuide,
} from './FirstRunGuide';
import {
  INITIAL_COINS,
  loadQpBestMoves,
  QP_DIFFICULTY_LABELS,
  QP_MOVE_LIMITS,
  QP_TIME_LIMITS_SEC,
  qpVariantStorageId,
  type QpDifficultyId,
} from '../constants';
import {
  PUZZLE_PACK_STAGES,
  continuePackIndex,
  isPackStageUnlocked,
  loadPackProgress,
  packStageCount,
} from '../services/puzzlePack';
import {
  MIX_CHALLENGE_STAGES,
  continueMixIndex,
  isMixStageUnlocked,
  loadMixProgress,
  mixStageCount,
} from '../services/mixChallengePack';
import {
  MECHANISM_PACK_STAGES,
  continueMechIndex,
  isMechStageUnlocked,
  loadMechProgress,
  mechStageCount,
} from '../services/mechanismPack';
import {
  getDailyBoard,
  isDailyCleared,
} from '../services/dailyChallenge';
import {
  buildDailyShareText,
  displayStreak,
  loadStreak,
} from '../services/streakService';
import { loadCosmetics, type CosmeticsState } from '../services/cosmeticsService';

const QP_OPTIONS: {
  id: QpDifficultyId;
  level: number;
  subLabel: string;
  color: string;
}[] = [
  { id: 'EASY', level: 4, subLabel: '3–4 色・容量 4・混色初開', color: 'bg-emerald-400' },
  { id: 'MEDIUM', level: 9, subLabel: '4 色・容量 5・較多 ?', color: 'bg-amber-400' },
  { id: 'HARD', level: 15, subLabel: '5–6 色・容量 6・必混', color: 'bg-orange-500' },
  { id: 'EXPERT', level: 25, subLabel: '6–7 色・容量 6・最多 ?', color: 'bg-rose-500' },
];

const QP_VARIANT_OPTIONS: { id: QpVariant; label: string; blurb: string; icon: 'zap' | 'steps' | 'timer' }[] = [
  { id: 'normal', label: '自由', blurb: '無倒次／時間上限', icon: 'zap' },
  { id: 'moves', label: '限步', blurb: '倒次上限・分軌最佳', icon: 'steps' },
  { id: 'timed', label: '限時', blurb: '倒數交單・分軌最佳', icon: 'timer' },
];

export const Home: React.FC = () => {
  const navigate = useNavigate();
  const [showDifficultyModal, setShowDifficultyModal] = useState(false);
  const [showPackModal, setShowPackModal] = useState(false);
  const [showMixModal, setShowMixModal] = useState(false);
  const [showMechModal, setShowMechModal] = useState(false);
  const [showCosmetics, setShowCosmetics] = useState(false);
  const [showThemeModal, setShowThemeModal] = useState(false);
  const [qpVariant, setQpVariant] = useState<QpVariant>('normal');
  const [showFirstRun, setShowFirstRun] = useState(() => !hasSeenFirstRunGuide());
  const [showLore, setShowLore] = useState(false);
  const [shareNote, setShareNote] = useState('');

  // --- Scene Theme State ---
  const [currentBackground, setCurrentBackground] = useState<BackgroundConfig>(() => getSavedBackground());
  const [bgPinned, setBgPinned] = useState<boolean>(() => isBackgroundPinned());

  const handleSelectBackground = (bg: BackgroundConfig) => {
    setCurrentBackground(bg);
    saveBackground(bg.id);
    // Picking a scene explicitly pins it so players see it right away across modes
    setBgPinned(true);
    setBackgroundPinned(true);
  };

  const handleTogglePinned = (pinned: boolean) => {
    setBgPinned(pinned);
    setBackgroundPinned(pinned);
  };

  // --- Missions & Coins State ---
  const [coins, setCoins] = useState<number>(() => loadCoins(INITIAL_COINS));
  const [cosmetics, setCosmetics] = useState<CosmeticsState>(() => loadCosmetics());
  const { missions, hasNotifications, claimMission } = useDailyMissions({ currentCoins: coins });
  const { isOpen: isMissionModalOpen, open: openMissionModal, close: closeMissionModal } = useDailyMissionsModal();

  const handleClaimMission = (missionId: string) => {
    const coinsDelta = claimMission(missionId);
    if (coinsDelta > 0) {
      const newCoins = coins + coinsDelta;
      setCoins(newCoins);
      saveCoins(newCoins);
    }
  };

  // Get saved level for "Continue" text
  const savedLevel = parseInt(localStorage.getItem('mls_level') || '1', 10);
  const qpBests = useMemo(() => loadQpBestMoves(), [showDifficultyModal]);
  const packProgress = useMemo(() => loadPackProgress(), [showPackModal]);
  const packTotal = packStageCount();
  const packContinue = continuePackIndex(packProgress.clearedCount);
  const packSubtitle =
    packProgress.clearedCount >= packTotal
      ? `已完成 ${packTotal}/${packTotal}`
      : packProgress.clearedCount > 0
        ? `進度 ${packProgress.clearedCount}/${packTotal}・繼續`
        : `手編 ${packTotal} 關・開始`;

  const mixProgress = useMemo(() => loadMixProgress(), [showMixModal]);
  const mixTotal = mixStageCount();
  const mixContinue = continueMixIndex(mixProgress.clearedCount);
  const mixSubtitle =
    mixProgress.clearedCount >= mixTotal
      ? `已完成 ${mixTotal}/${mixTotal}`
      : mixProgress.clearedCount > 0
        ? `進度 ${mixProgress.clearedCount}/${mixTotal}・繼續`
        : `必混 ${mixTotal} 關・開始`;

  const mechProgress = useMemo(() => loadMechProgress(), [showMechModal]);
  const mechTotal = mechStageCount();
  const mechContinue = continueMechIndex(mechProgress.clearedCount);
  const mechSubtitle =
    mechProgress.clearedCount >= mechTotal
      ? `已完成 ${mechTotal}/${mechTotal}`
      : mechProgress.clearedCount > 0
        ? `進度 ${mechProgress.clearedCount}/${mechTotal}・繼續`
        : `封鎖／容量 ${mechTotal} 關`;

  const streak = useMemo(() => loadStreak(), [showMechModal, showCosmetics, isMissionModalOpen]);
  const streakShown = displayStreak(streak);
  const daily = useMemo(() => getDailyBoard(), []);
  const dailyDone = isDailyCleared(daily.dateKey);
  const heroArtUrl = publicAsset('alchemy-hero.jpg');
  const currentSceneThumb = resolveBackgroundUrl(currentBackground);

  const handleShareDaily = async () => {
    const text = buildDailyShareText({
      missions,
      streak,
      dailyLabel: `${daily.board.name}（${daily.dateKey}）`,
    });
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setShareNote('已複製分享文字');
      } else {
        setShareNote(text);
      }
    } catch {
      setShareNote('無法複製，請手動選取文字');
    }
    window.setTimeout(() => setShareNote(''), 2500);
  };

  // Decorative bottles data
  const decorativeBottles: BottleData[] = useMemo(
    () => [
      {
        id: 'dec-1',
        capacity: 4,
        isCompleted: true,
        layers: [
          createLayer(Color.PURPLE),
          createLayer(Color.PURPLE),
          createLayer(Color.PURPLE),
          createLayer(Color.PURPLE),
        ],
      },
      {
        id: 'dec-2',
        capacity: 4,
        isCompleted: false,
        layers: [
          createLayer(Color.BLUE),
          createLayer(Color.RED),
          createLayer(Color.YELLOW),
          createLayer(Color.GREEN),
        ],
      },
      {
        id: 'dec-3',
        capacity: 4,
        isCompleted: true,
        layers: [
          createLayer(Color.CYAN),
          createLayer(Color.CYAN),
          createLayer(Color.CYAN),
          createLayer(Color.CYAN),
        ],
      },
    ],
    [],
  );

  const handleAdventureClick = () => {
    navigate('/game', { state: { mode: 'adventure' } });
  };

  const handleQuickPlayClick = (difficultyLevel: number, id: QpDifficultyId) => {
    const storageId =
      qpVariant === 'normal' ? id : qpVariantStorageId(id, qpVariant);
    navigate('/game', {
      state: {
        mode: 'quick_play',
        difficultyLevel,
        difficultyLabel: storageId,
        qpVariant,
        moveLimit: qpVariant === 'moves' ? QP_MOVE_LIMITS[id] : undefined,
        timeLimitSec: qpVariant === 'timed' ? QP_TIME_LIMITS_SEC[id] : undefined,
      },
    });
  };

  const handlePackStageClick = (stageIndex: number) => {
    if (!isPackStageUnlocked(stageIndex, packProgress.clearedCount)) return;
    navigate('/game', { state: { mode: 'puzzle_pack', packStageIndex: stageIndex } });
  };

  const handleMixStageClick = (stageIndex: number) => {
    if (!isMixStageUnlocked(stageIndex, mixProgress.clearedCount)) return;
    navigate('/game', { state: { mode: 'mix_challenge', mixStageIndex: stageIndex } });
  };

  const handleMechStageClick = (stageIndex: number) => {
    if (!isMechStageUnlocked(stageIndex, mechProgress.clearedCount)) return;
    setShowMechModal(false);
    navigate('/game', { state: { mode: 'mechanism_pack', mechStageIndex: stageIndex } });
  };

  const handleDailyClick = () => {
    navigate('/game', { state: { mode: 'daily' } });
  };

  const handleMixTutorial = () => {
    navigate('/game', { state: { mode: 'mix_challenge', mixStageIndex: 0 } });
  };

  return (
    <div className="relative w-full h-screen flex flex-col items-center justify-center text-white overflow-hidden font-sans">
      {/* Dynamic High-Res Apothecary Scene Background */}
      <Background background={currentBackground} />

      {/* --- Top Right Utility Dock (Coins, Streak, Themes, Shop, Guide, Missions) --- */}
      <div className="mls-home-tools absolute top-4 right-4 md:top-6 md:right-6 z-50 flex items-center gap-1.5 md:gap-2.5 safe-top safe-right">
        {/* Coins Badge */}
        <div className="mls-glass-pill flex items-center rounded-full pl-1 md:pl-1.5 pr-3 md:pr-4 py-1 md:py-1.5 animate-fade-in-down">
          <div className="w-7 h-7 md:w-8 md:h-8 bg-gradient-to-br from-amber-200 via-yellow-400 to-amber-600 rounded-full flex items-center justify-center mr-1.5 md:mr-2 shadow-[0_0_12px_rgba(245,196,81,0.45)] border border-amber-100/75">
            <Heart className="w-3.5 h-3.5 md:w-4 md:h-4 text-slate-950 fill-slate-950" />
          </div>
          <span className="text-amber-100 font-black text-sm md:text-lg tabular-nums tracking-wide">
            {coins}
          </span>
        </div>

        {/* Streak Badge */}
        <div
          className="mls-glass-pill flex items-center rounded-full px-2.5 py-1.5 border-amber-400/35 animate-fade-in-down"
          title="連續鍊金天數"
        >
          <Flame size={14} className="text-amber-300 mr-1" />
          <span className="text-amber-100 font-black text-sm tabular-nums">{streakShown}</span>
        </div>

        {/* Scene Theme Switcher Button */}
        <button
          type="button"
          onClick={() => setShowThemeModal(true)}
          className="touch-target w-11 h-11 rounded-full mls-glass-pill flex items-center justify-center text-cyan-200 hover:text-amber-200 hover:border-amber-300/60 active:scale-95 transition-all animate-fade-in-down touch-active"
          aria-label="切換工坊場景"
          title="切換 9 大工坊場景"
        >
          <Palette size={19} />
        </button>

        {/* Cosmetics Shop Button */}
        <button
          type="button"
          onClick={() => setShowCosmetics(true)}
          className="touch-target w-11 h-11 rounded-full bg-gradient-to-br from-cyan-500/85 to-teal-700/90 flex items-center justify-center text-white shadow-[0_0_16px_rgba(34,211,238,0.3)] border border-cyan-200/45 active:scale-95 transition-transform animate-fade-in-down touch-active"
          aria-label="外觀商店"
          title="外觀商店"
        >
          <Sparkles size={19} />
        </button>

        {/* Guide Button */}
        <button
          type="button"
          onClick={() => setShowFirstRun(true)}
          className="touch-target w-11 h-11 rounded-full mls-glass-pill flex items-center justify-center text-slate-200 hover:text-white active:scale-95 transition-transform animate-fade-in-down touch-active"
          style={{ animationDelay: '0.05s' }}
          aria-label="遊戲說明"
          title="遊戲說明"
        >
          <BookOpen size={19} />
        </button>

        {/* Missions Button */}
        <button
          type="button"
          onClick={openMissionModal}
          className="touch-target w-11 h-11 rounded-full bg-gradient-to-br from-indigo-500/90 to-purple-700/90 flex items-center justify-center text-white shadow-[0_0_16px_rgba(129,140,248,0.35)] border border-purple-200/40 relative active:scale-95 transition-transform animate-fade-in-down touch-active"
          style={{ animationDelay: '0.1s' }}
          aria-label="每日任務"
          title="每日任務"
        >
          <ClipboardList size={19} />
          {hasNotifications && (
            <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 bg-rose-500 rounded-full border-2 border-[#070812] animate-pulse" />
          )}
        </button>
      </div>

      {/* Main Scrollable Sanctuary Column */}
      <div className="z-10 flex flex-col items-center space-y-4 w-full max-w-md px-4 overflow-y-auto max-h-[100dvh] pt-20 pb-8 no-scrollbar">
        {/* Hero Apothecary Showcase Card featuring freshly painted alchemy-hero.jpg */}
        <div className="w-full mls-glass-panel rounded-3xl overflow-hidden relative animate-fade-in-down">
          {/* Illuminated Hero Backdrop */}
          <div
            className="absolute inset-0 bg-cover bg-center opacity-50 pointer-events-none"
            style={{ backgroundImage: `url("${heroArtUrl}")` }}
            aria-hidden
          />
          <div
            className="absolute inset-0 bg-gradient-to-b from-[#070812]/55 via-[#0b0e20]/60 to-[#070812]/94 pointer-events-none"
            aria-hidden
          />

          <div className="relative z-10 px-5 pt-5 pb-4 flex flex-col items-center">
            <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-amber-400/15 border border-amber-300/35 text-[10px] font-black tracking-[0.22em] text-amber-200 mb-2">
              <Sparkles size={11} className="text-amber-300" />
              <span>MASTER ALCHEMIST APOTHECARY</span>
            </div>

            <h1 className="text-3xl md:text-4xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-cyan-200 to-purple-300 drop-shadow-[0_4px_16px_rgba(0,0,0,0.75)] tracking-tight text-center">
              神秘液體排序
            </h1>
            <h2 className="text-[11px] md:text-xs font-bold text-amber-100/70 tracking-[0.26em] mt-0.5">
              MYSTERY LIQUID SORT
            </h2>

            {/* Floating Bioluminescent Vials Showcase */}
            <div className="flex items-end justify-center gap-5 pt-4 pb-1 animate-float scale-[0.72] md:scale-[0.82] -my-4">
              <div className="transform scale-90 -rotate-6 opacity-90">
                <Bottle
                  bottle={decorativeBottles[0]}
                  isSelected={false}
                  bottleSkin={cosmetics.equippedBottle}
                  liquidSkin={cosmetics.equippedLiquid}
                  onClick={() => {}}
                />
              </div>
              <div className="transform scale-105 z-10 drop-shadow-[0_0_28px_rgba(56,189,248,0.45)]">
                <Bottle
                  bottle={decorativeBottles[1]}
                  isSelected={false}
                  bottleSkin={cosmetics.equippedBottle}
                  liquidSkin={cosmetics.equippedLiquid}
                  onClick={() => {}}
                />
              </div>
              <div className="transform scale-90 rotate-6 opacity-90">
                <Bottle
                  bottle={decorativeBottles[2]}
                  isSelected={false}
                  bottleSkin={cosmetics.equippedBottle}
                  liquidSkin={cosmetics.equippedLiquid}
                  onClick={() => {}}
                />
              </div>
            </div>

            {/* Scene Quick-Switch Pill */}
            <button
              type="button"
              onClick={() => setShowThemeModal(true)}
              className="mt-3 w-full rounded-2xl bg-black/45 hover:bg-black/60 border border-amber-300/25 hover:border-amber-300/50 px-3 py-2 flex items-center justify-between gap-2.5 transition-all active:scale-[0.98] touch-target"
              aria-label="切換背景場景"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {currentSceneThumb ? (
                  <img
                    src={currentSceneThumb}
                    alt={currentBackground.zhName ?? currentBackground.name}
                    className="w-10 h-7 rounded-lg object-cover border border-amber-300/40 flex-shrink-0"
                  />
                ) : (
                  <span
                    className="w-10 h-7 rounded-lg border border-amber-300/40 flex-shrink-0"
                    style={{
                      background: currentBackground.gradient
                        ? `linear-gradient(135deg, ${currentBackground.gradient.from}, ${currentBackground.accent ?? currentBackground.gradient.to})`
                        : '#1e1b4b',
                    }}
                  />
                )}
                <div className="text-left min-w-0">
                  <div className="text-[10px] text-cyan-200/75 font-bold tracking-wider">
                    工坊場景・{bgPinned ? '已固定' : '隨關卡輪換'}
                  </div>
                  <div className="text-xs font-black text-amber-100 truncate">
                    {currentBackground.zhName ?? currentBackground.name}
                  </div>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-xl bg-amber-400/15 border border-amber-300/35 text-[11px] font-bold text-amber-200 flex items-center gap-1 flex-shrink-0">
                <Palette size={12} />
                <span>切換</span>
              </span>
            </button>
          </div>
        </div>

        {/* Daily + Share Row */}
        <div className="w-full flex gap-2">
          <button
            type="button"
            onClick={handleDailyClick}
            className="touch-target flex-1 px-3.5 py-3 rounded-2xl mls-glass-card hover:border-cyan-300/55 text-left transition-all active:scale-[0.98] relative overflow-hidden"
            aria-label="每日一題"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-cyan-500/15 via-indigo-500/12 to-amber-400/10 pointer-events-none" />
            <div className="relative flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-300/25 to-cyan-400/20 border border-amber-300/40 flex items-center justify-center flex-shrink-0">
                <Trophy size={18} className="text-amber-300" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-black text-white truncate">
                  每日一題・{daily.board.name}
                </div>
                <div className="text-[11px] text-cyan-200/80 font-mono tabular-nums">
                  {daily.dateKey}
                  {dailyDone ? '・✦ 已通關' : '・待解秘儀'}
                </div>
              </div>
            </div>
          </button>
          <button
            type="button"
            onClick={handleShareDaily}
            className="touch-target w-12 rounded-2xl mls-glass-card hover:border-amber-300/50 flex items-center justify-center text-amber-200 active:scale-95 transition-all"
            aria-label="分享每日一題"
            title="分享每日一題"
          >
            <Share2 size={18} />
          </button>
        </div>
        {shareNote && (
          <p className="text-[11px] text-cyan-200 font-bold text-center -mt-1">{shareNote}</p>
        )}

        {/* Main Action Mode Cards */}
        <div className="w-full space-y-2.5 animate-fade-in-up">
          {/* Adventure Mode */}
          <button
            type="button"
            onClick={handleAdventureClick}
            aria-label="冒險模式"
            className="touch-target w-full group relative px-4 md:px-5 py-3.5 md:py-4 rounded-2xl flex items-center justify-between mls-glass-card border-cyan-300/40 hover:border-amber-300/65 hover:shadow-[0_0_26px_rgba(56,189,248,0.28)] active:scale-[0.98] transition-all touch-active overflow-hidden"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-cyan-500/20 via-blue-600/15 to-transparent pointer-events-none" />
            <div className="relative flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-cyan-400 to-indigo-600 flex items-center justify-center shadow-[0_0_16px_rgba(56,189,248,0.4)] border border-white/30">
                <Map className="w-5 h-5 text-white" />
              </div>
              <div className="flex flex-col items-start">
                <span className="text-base md:text-lg font-black tracking-wide text-white">
                  冒險模式
                </span>
                <span className="text-cyan-200/80 text-[11px] tabular-nums">
                  {savedLevel > 1 ? `繼續第 ${savedLevel} 關` : '從第 1 關開始・第 4 關解鎖混色'}
                </span>
              </div>
            </div>
            <Play className="relative w-5 h-5 text-amber-300/80 group-hover:text-amber-200 group-hover:translate-x-0.5 transition-all" />
          </button>

          {/* Quick Play */}
          <button
            type="button"
            onClick={() => setShowDifficultyModal(true)}
            aria-label="快速遊玩"
            className="touch-target w-full group relative px-4 md:px-5 py-3.5 md:py-4 rounded-2xl flex items-center justify-between mls-glass-card border-emerald-400/35 hover:border-emerald-300/65 hover:shadow-[0_0_24px_rgba(16,185,129,0.25)] active:scale-[0.98] transition-all touch-active overflow-hidden"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-emerald-500/18 via-teal-600/12 to-transparent pointer-events-none" />
            <div className="relative flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center shadow-[0_0_16px_rgba(16,185,129,0.35)] border border-white/30">
                <Zap className="w-5 h-5 text-white" />
              </div>
              <div className="flex flex-col items-start">
                <span className="text-base md:text-lg font-black tracking-wide text-white">
                  快速遊玩
                </span>
                <span className="text-emerald-200/80 text-[11px]">難度・限步／限時挑戰</span>
              </div>
            </div>
            <Play className="relative w-5 h-5 text-emerald-300/75 group-hover:text-emerald-200 group-hover:translate-x-0.5 transition-all" />
          </button>

          {/* Mix Challenge Pack */}
          <button
            type="button"
            onClick={() => setShowMixModal(true)}
            className="touch-target w-full group relative px-4 md:px-5 py-3.5 md:py-4 rounded-2xl flex items-center justify-between mls-glass-card border-amber-400/35 hover:border-amber-300/70 hover:shadow-[0_0_24px_rgba(245,158,11,0.26)] active:scale-[0.98] transition-all touch-active overflow-hidden"
            aria-label="混合墨水挑戰"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-amber-500/20 via-rose-500/12 to-transparent pointer-events-none" />
            <div className="relative flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-amber-400 to-rose-600 flex items-center justify-center shadow-[0_0_16px_rgba(245,158,11,0.38)] border border-white/30">
                <FlaskConical className="w-5 h-5 text-white" />
              </div>
              <div className="flex flex-col items-start">
                <span className="text-base md:text-lg font-black tracking-wide text-white">
                  混合墨水挑戰
                </span>
                <span className="text-amber-200/80 text-[11px] tabular-nums">{mixSubtitle}</span>
              </div>
            </div>
            <Play className="relative w-5 h-5 text-amber-300/75 group-hover:text-amber-200 group-hover:translate-x-0.5 transition-all" />
          </button>

          {/* Puzzle Pack & Mechanism Pack 2-col row on larger phones / stacked cleanly */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setShowPackModal(true)}
              className="touch-target group relative px-3.5 py-3.5 rounded-2xl flex flex-col justify-between gap-2 mls-glass-card border-purple-400/35 hover:border-purple-300/65 hover:shadow-[0_0_20px_rgba(168,85,247,0.26)] active:scale-[0.98] transition-all touch-active text-left overflow-hidden"
              aria-label="關卡包"
            >
              <div className="absolute inset-0 bg-gradient-to-br from-purple-500/18 to-transparent pointer-events-none" />
              <div className="relative flex items-center justify-between w-full">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-600 flex items-center justify-center shadow-md border border-white/25">
                  <Layers className="w-4 h-4 text-white" />
                </div>
                <Play className="w-4 h-4 text-purple-300/70 group-hover:text-purple-200" />
              </div>
              <div className="relative">
                <div className="text-sm font-black text-white">關卡包</div>
                <div className="text-[10px] text-purple-200/80 tabular-nums truncate">
                  {packSubtitle}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setShowMechModal(true)}
              className="touch-target group relative px-3.5 py-3.5 rounded-2xl flex flex-col justify-between gap-2 mls-glass-card border-amber-300/30 hover:border-amber-200/60 hover:shadow-[0_0_20px_rgba(245,196,81,0.2)] active:scale-[0.98] transition-all touch-active text-left overflow-hidden"
              aria-label="機制挑戰"
            >
              <div className="absolute inset-0 bg-gradient-to-br from-slate-500/20 to-transparent pointer-events-none" />
              <div className="relative flex items-center justify-between w-full">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-slate-500 to-zinc-800 flex items-center justify-center shadow-md border border-amber-200/30">
                  <Shield className="w-4 h-4 text-amber-200" />
                </div>
                <Play className="w-4 h-4 text-amber-200/70 group-hover:text-amber-100" />
              </div>
              <div className="relative">
                <div className="text-sm font-black text-white">機制挑戰</div>
                <div className="text-[10px] text-slate-300/80 tabular-nums truncate">
                  {mechSubtitle}
                </div>
              </div>
            </button>
          </div>

          {/* Lore and Rules Dossier Button */}
          <button
            type="button"
            onClick={() => setShowLore(true)}
            className="touch-target w-full group relative px-4 py-3 rounded-2xl flex items-center justify-between mls-glass-card border-purple-400/35 hover:border-amber-300/50 active:scale-[0.98] transition-all touch-active"
            aria-label="鍊金由來與規則圖鑑"
          >
            <div className="flex items-center gap-3">
              <div className="bg-purple-500/20 border border-purple-300/35 p-2 rounded-xl">
                <BookOpen className="w-4 h-4 text-purple-200" />
              </div>
              <div className="flex flex-col items-start">
                <span className="text-sm md:text-base font-black tracking-wide text-purple-100">
                  鍊金由來與規則圖鑑
                </span>
                <span className="text-slate-300/70 text-[10px] md:text-xs">
                  赫密斯秘儀・不可逆混色法則與精煉心法
                </span>
              </div>
            </div>
            <span className="text-xs text-amber-200 font-bold px-2.5 py-1 rounded-lg bg-amber-400/15 border border-amber-300/30">
              查看 ➔
            </span>
          </button>
        </div>

        {/* Footer */}
        <div className="text-amber-100/30 text-[11px] font-mono pb-2">v1.4.0 · ARCANE APOTHECARY</div>
      </div>

      {/* --- MODALS --- */}
      <ThemeSwitcherModal
        isOpen={showThemeModal}
        onClose={() => setShowThemeModal(false)}
        currentBackground={currentBackground}
        isPinned={bgPinned}
        onSelectBackground={handleSelectBackground}
        onTogglePinned={handleTogglePinned}
      />

      {showLore && (
        <OriginLoreModal
          dossier={MYSTERY_LIQUID_SORT_LORE}
          onClose={() => setShowLore(false)}
        />
      )}

      <DailyMissions
        isOpen={isMissionModalOpen}
        onClose={closeMissionModal}
        missions={missions}
        onClaim={handleClaimMission}
      />

      {showFirstRun && (
        <FirstRunGuide
          onClose={() => setShowFirstRun(false)}
          onStartMixTutorial={handleMixTutorial}
        />
      )}

      {/* Difficulty Selection Modal */}
      {showDifficultyModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md animate-in fade-in duration-200 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mls-diff-title"
          onClick={() => setShowDifficultyModal(false)}
        >
          <div
            className="mls-glass-panel w-full max-w-sm rounded-3xl p-6 relative overflow-hidden max-h-[85vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowDifficultyModal(false)}
              className="absolute top-4 right-4 min-h-[44px] min-w-[44px] rounded-full bg-white/8 hover:bg-white/15 flex items-center justify-center text-white/60 hover:text-white transition-colors touch-manipulation z-10"
              aria-label="關閉"
            >
              <X size={20} />
            </button>

            <h3 id="mls-diff-title" className="text-2xl font-black text-amber-100 mb-3 text-center">
              選擇難度
            </h3>

            <div className="flex gap-2 mb-4">
              {QP_VARIANT_OPTIONS.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setQpVariant(v.id)}
                  className={`flex-1 rounded-xl px-2 py-2 border text-center transition-all min-h-[44px] ${
                    qpVariant === v.id
                      ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-100 shadow-[0_0_12px_rgba(16,185,129,0.22)]'
                      : 'bg-white/5 border-white/10 text-slate-300/70'
                  }`}
                  aria-pressed={qpVariant === v.id}
                  aria-label={v.label}
                >
                  <div className="flex items-center justify-center gap-1 mb-0.5">
                    {v.icon === 'timer' ? <Timer size={14} /> : v.icon === 'steps' ? <Footprints size={14} /> : <Zap size={14} />}
                    <span className="text-xs font-bold">{v.label}</span>
                  </div>
                  <div className="text-[9px] opacity-75 leading-tight">{v.blurb}</div>
                </button>
              ))}
            </div>

            <div className="space-y-2.5 overflow-y-auto flex-1 pr-1 no-scrollbar">
              {QP_OPTIONS.map((opt) => {
                const bestKey =
                  qpVariant === 'normal' ? opt.id : qpVariantStorageId(opt.id, qpVariant);
                const limitBlurb =
                  qpVariant === 'moves'
                    ? `上限 ${QP_MOVE_LIMITS[opt.id]} 步`
                    : qpVariant === 'timed'
                      ? `${QP_TIME_LIMITS_SEC[opt.id]} 秒`
                      : opt.subLabel;
                return (
                  <DifficultyOption
                    key={`${opt.id}-${qpVariant}`}
                    label={QP_DIFFICULTY_LABELS[opt.id]}
                    subLabel={limitBlurb}
                    color={opt.color}
                    bestMoves={qpBests[bestKey]}
                    onClick={() => handleQuickPlayClick(opt.level, opt.id)}
                  />
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Mix Challenge Stage List */}
      {showMixModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md animate-in fade-in duration-200 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mls-mix-title"
          onClick={() => setShowMixModal(false)}
        >
          <div
            className="mls-glass-panel w-full max-w-sm rounded-3xl p-6 relative overflow-hidden max-h-[85vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowMixModal(false)}
              className="absolute top-4 right-4 min-h-[44px] min-w-[44px] rounded-full bg-white/8 hover:bg-white/15 flex items-center justify-center text-white/60 hover:text-white transition-colors touch-manipulation z-10"
              aria-label="關閉"
            >
              <X size={20} />
            </button>

            <h3 id="mls-mix-title" className="text-2xl font-black text-amber-100 mb-1 text-center">
              混合墨水挑戰
            </h3>
            <p className="text-center text-slate-300/65 text-xs mb-4">
              必混配方關・進度獨立（不覆寫關卡包）
            </p>

            <button
              type="button"
              onClick={() => handleMixStageClick(mixContinue)}
              className="mb-4 w-full py-3 rounded-xl bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 font-black text-slate-950 shadow-[0_0_20px_rgba(245,158,11,0.35)] active:scale-[0.98] transition-transform min-h-[46px]"
            >
              {mixProgress.clearedCount >= mixTotal
                ? '重玩最終關'
                : mixProgress.clearedCount > 0
                  ? `繼續・${MIX_CHALLENGE_STAGES[mixContinue]?.name}`
                  : '開始第一關'}
            </button>

            <div className="space-y-2 overflow-y-auto pr-1 flex-1 no-scrollbar">
              {MIX_CHALLENGE_STAGES.map((stage, index) => {
                const unlocked = isMixStageUnlocked(index, mixProgress.clearedCount);
                const cleared = index < mixProgress.clearedCount;
                const best = mixProgress.bestMoves[stage.id];
                return (
                  <button
                    key={stage.id}
                    type="button"
                    disabled={!unlocked}
                    onClick={() => handleMixStageClick(index)}
                    className={`w-full flex items-center justify-between p-3 rounded-2xl border transition-all text-left min-h-[56px]
                      ${unlocked
                        ? 'bg-white/5 hover:bg-white/10 border-amber-300/20 active:scale-[0.98]'
                        : 'bg-black/25 border-white/5 opacity-45 cursor-not-allowed'}
                    `}
                    aria-label={`${stage.name}${unlocked ? '' : '（未解鎖）'}`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${cleared ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/40' : unlocked ? 'bg-amber-500/25 text-amber-200 border border-amber-400/35' : 'bg-white/5 text-white/30'}`}>
                        {cleared ? <Check size={16} /> : unlocked ? <span className="text-xs font-black tabular-nums">{index + 1}</span> : <Lock size={14} />}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white truncate">{stage.name}</div>
                        <div className="text-[10px] text-slate-300/55 font-mono truncate">{stage.blurb}</div>
                        {best != null && (
                          <div className="text-[10px] text-emerald-300/90 mt-0.5 tabular-nums">最佳 {best} 步</div>
                        )}
                      </div>
                    </div>
                    {unlocked && <Play size={16} className="text-amber-300/60 flex-shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Puzzle Pack Stage List */}
      {showPackModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md animate-in fade-in duration-200 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mls-pack-title"
          onClick={() => setShowPackModal(false)}
        >
          <div
            className="mls-glass-panel w-full max-w-sm rounded-3xl p-6 relative overflow-hidden max-h-[85vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowPackModal(false)}
              className="absolute top-4 right-4 min-h-[44px] min-w-[44px] rounded-full bg-white/8 hover:bg-white/15 flex items-center justify-center text-white/60 hover:text-white transition-colors touch-manipulation z-10"
              aria-label="關閉"
            >
              <X size={20} />
            </button>

            <h3 id="mls-pack-title" className="text-2xl font-black text-amber-100 mb-1 text-center">
              關卡包
            </h3>
            <p className="text-center text-slate-300/65 text-xs mb-4">
              手編固定盤面・進度獨立於冒險／快速遊玩
            </p>

            <button
              type="button"
              onClick={() => handlePackStageClick(packContinue)}
              className="mb-4 w-full py-3 rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-600 font-black text-white shadow-[0_0_20px_rgba(168,85,247,0.35)] active:scale-[0.98] transition-transform min-h-[46px]"
            >
              {packProgress.clearedCount >= packTotal
                ? '重玩最終關'
                : packProgress.clearedCount > 0
                  ? `繼續・${PUZZLE_PACK_STAGES[packContinue]?.name}`
                  : '開始第一關'}
            </button>

            <div className="space-y-2 overflow-y-auto pr-1 flex-1 no-scrollbar">
              {PUZZLE_PACK_STAGES.map((stage, index) => {
                const unlocked = isPackStageUnlocked(index, packProgress.clearedCount);
                const cleared = index < packProgress.clearedCount;
                const best = packProgress.bestMoves[stage.id];
                return (
                  <button
                    key={stage.id}
                    type="button"
                    disabled={!unlocked}
                    onClick={() => handlePackStageClick(index)}
                    className={`w-full flex items-center justify-between p-3 rounded-2xl border transition-all text-left min-h-[56px]
                      ${unlocked
                        ? 'bg-white/5 hover:bg-white/10 border-purple-300/20 active:scale-[0.98]'
                        : 'bg-black/25 border-white/5 opacity-45 cursor-not-allowed'}
                    `}
                    aria-label={`${stage.name}${unlocked ? '' : '（未解鎖）'}`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${cleared ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/40' : unlocked ? 'bg-purple-500/25 text-purple-200 border border-purple-400/35' : 'bg-white/5 text-white/30'}`}>
                        {cleared ? <Check size={16} /> : unlocked ? <span className="text-xs font-black tabular-nums">{index + 1}</span> : <Lock size={14} />}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white truncate">{stage.name}</div>
                        <div className="text-[10px] text-slate-300/55 font-mono truncate">{stage.blurb}</div>
                        {best != null && (
                          <div className="text-[10px] text-emerald-300/90 mt-0.5 tabular-nums">最佳 {best} 步</div>
                        )}
                      </div>
                    </div>
                    {unlocked && <Play size={16} className="text-purple-300/60 flex-shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Mechanism Pack Stage List */}
      {showMechModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md animate-in fade-in duration-200 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mls-mech-title"
          onClick={() => setShowMechModal(false)}
        >
          <div
            className="mls-glass-panel w-full max-w-sm rounded-3xl p-6 relative overflow-hidden max-h-[85vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowMechModal(false)}
              className="absolute top-4 right-4 min-h-[44px] min-w-[44px] rounded-full bg-white/8 hover:bg-white/15 flex items-center justify-center text-white/60 hover:text-white transition-colors touch-manipulation z-10"
              aria-label="關閉"
            >
              <X size={20} />
            </button>

            <h3 id="mls-mech-title" className="text-2xl font-black text-amber-100 mb-1 text-center">
              機制挑戰
            </h3>
            <p className="text-center text-slate-300/65 text-xs mb-4">
              在標準步數內完成且不使用復原，即可獲得三星。
            </p>

            <button
              type="button"
              onClick={() => handleMechStageClick(mechContinue)}
              className="mb-4 w-full py-3 rounded-xl bg-gradient-to-r from-amber-300 to-yellow-500 font-black text-slate-950 shadow-[0_0_20px_rgba(245,196,81,0.3)] active:scale-[0.98] transition-transform min-h-[46px]"
            >
              {mechProgress.clearedCount >= mechTotal
                ? '重玩最終關'
                : mechProgress.clearedCount > 0
                  ? `繼續・${MECHANISM_PACK_STAGES[mechContinue]?.name}`
                  : '開始第一關'}
            </button>

            <div className="space-y-2 overflow-y-auto pr-1 flex-1 no-scrollbar">
              {MECHANISM_PACK_STAGES.map((stage, index) => {
                const unlocked = isMechStageUnlocked(index, mechProgress.clearedCount);
                const cleared = index < mechProgress.clearedCount;
                const best = mechProgress.bestMoves[stage.id];
                const stars = mechProgress.bestStars[stage.id];
                return (
                  <button
                    key={stage.id}
                    type="button"
                    disabled={!unlocked}
                    onClick={() => handleMechStageClick(index)}
                    className={`w-full flex items-center justify-between p-3 rounded-2xl border transition-all text-left min-h-[56px]
                      ${unlocked
                        ? 'bg-white/5 hover:bg-white/10 border-amber-300/20 active:scale-[0.98]'
                        : 'bg-black/25 border-white/5 opacity-45 cursor-not-allowed'}
                    `}
                    aria-label={`${stage.name}${unlocked ? '' : '（未解鎖）'}`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${cleared ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/40' : unlocked ? 'bg-amber-400/20 text-amber-200 border border-amber-300/35' : 'bg-white/5 text-white/30'}`}>
                        {cleared ? <Check size={16} /> : unlocked ? <span className="text-xs font-black tabular-nums">{index + 1}</span> : <Lock size={14} />}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white truncate">{stage.name}</div>
                        <div className="text-[10px] text-slate-300/55 font-mono truncate">{stage.blurb}</div>
                        <div className="text-[10px] text-amber-200/85 mt-0.5 tabular-nums">
                          3★ ≤ {stage.minSteps} 步
                          {best != null ? `・最佳 ${best}` : ''}
                          {stars != null ? `・${'★'.repeat(stars)}` : ''}
                        </div>
                      </div>
                    </div>
                    {unlocked && <Play size={16} className="text-amber-200/60 flex-shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <CosmeticsShop
        isOpen={showCosmetics}
        onClose={() => setShowCosmetics(false)}
        coins={coins}
        cosmetics={cosmetics}
        onCosmeticsChange={(next, nextCoins) => {
          setCosmetics(next);
          setCoins(nextCoins);
          saveCoins(nextCoins);
        }}
      />
    </div>
  );
};

const DifficultyOption: React.FC<{
  label: string;
  subLabel: string;
  color: string;
  bestMoves?: number;
  onClick: () => void;
}> = ({ label, subLabel, color, bestMoves, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="w-full group flex items-center justify-between p-3.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-amber-300/15 hover:border-amber-300/45 transition-all active:scale-95 min-h-[64px]"
  >
    <div className="flex items-center gap-3.5">
      <div className={`w-2.5 h-11 rounded-full ${color} shadow-[0_0_10px_rgba(0,0,0,0.5)]`} />
      <div className="text-left">
        <div className="text-base font-black text-white group-hover:text-amber-200 transition-colors">
          {label}
        </div>
        <div className="text-xs text-slate-300/60 font-mono tabular-nums">{subLabel}</div>
        {bestMoves != null && bestMoves > 0 && (
          <div className="text-[10px] text-emerald-300/90 mt-0.5 tabular-nums">
            最佳 {bestMoves} 步
          </div>
        )}
      </div>
    </div>
    <Trophy size={18} className="text-amber-300/35 group-hover:text-amber-300 transition-colors" />
  </button>
);
