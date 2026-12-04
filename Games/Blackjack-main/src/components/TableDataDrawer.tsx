import React from 'react';
import type { Card, GameState, PlayerHand } from '../types';
import type { ShoeState } from '../utils/shoe';
import { cardsRemaining } from '../utils/shoe';
import {
  calculateBustProbability,
  getDealerBustProbability,
  calculatePlayerEdge,
  calculateShoeDensity,
  getStreakPrestige,
} from '../utils/telemetry';
import { recommendAction, STRATEGY_LABELS } from '../utils/basicStrategy';
import { ShoeMeter } from './ShoeMeter';
import {
  X,
  Lightbulb,
  BarChart3,
  BookOpen,
  Keyboard,
  Flame,
  Compass,
  Activity,
} from 'lucide-react';

export interface TableDataDrawerProps {
  open: boolean;
  onClose: () => void;
  shoe: ShoeState;
  dealerCards: Card[];
  playerHands: PlayerHand[];
  activeHandIndex: number;
  gameState: GameState;
  runningHiLo: number;
  trueCountVal: number;
  showCountSetting: boolean;
  streak: number;
  canDouble: boolean;
  canSplit: boolean;
  canSurrender: boolean;
  canHint: boolean;
  hintLabel: string | null;
  onRequestHint: () => void;
  onOpenStats: () => void;
  onOpenLore: () => void;
  onOpenShortcuts: () => void;
}

export const TableDataDrawer: React.FC<TableDataDrawerProps> = ({
  open,
  onClose,
  shoe,
  dealerCards,
  playerHands,
  activeHandIndex,
  gameState,
  runningHiLo,
  trueCountVal,
  showCountSetting,
  streak,
  canDouble,
  canSplit,
  canSurrender,
  canHint,
  hintLabel,
  onRequestHint,
  onOpenStats,
  onOpenLore,
  onOpenShortcuts,
}) => {
  if (!open) return null;

  const activeHand = playerHands[activeHandIndex];
  const dealerUpcard = dealerCards[0];
  const isPlaying = gameState === 'playing';
  const totalCards = cardsRemaining(shoe);
  const decksLeftApprox = totalCards / 52;
  const playerEdge = calculatePlayerEdge(trueCountVal);
  const shoeDensity = calculateShoeDensity(shoe.cards);
  const streakPrestige = getStreakPrestige(streak);

  const bustChance =
    isPlaying && activeHand ? calculateBustProbability(activeHand.cards, shoe.cards) : 0;
  const dealerBustChance = dealerUpcard ? getDealerBustProbability(dealerUpcard, trueCountVal) : 0;

  let liveRecommendation: string | null = null;
  if (isPlaying && activeHand && dealerUpcard) {
    const action = recommendAction({
      phase: 'playing',
      playerCards: activeHand.cards,
      dealerUpcard,
      canDouble,
      canSplit,
      canSurrender,
    });
    liveRecommendation = STRATEGY_LABELS[action];
  }

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <aside
        aria-label="牌桌數據與輔助抽屜"
        onClick={e => e.stopPropagation()}
        className="w-full max-w-[21rem] h-full bg-[#1e140e] border-l border-[#c8a45c]/35 shadow-2xl text-[#f5ede0] flex flex-col"
      >
        {/* Drawer header */}
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-[#c8a45c]/25 bg-[#281a12]">
          <div>
            <h2 className="text-sm font-black tracking-widest text-[#f3dfb4]">牌桌數據與輔助</h2>
            <p className="text-[11px] text-[#b4a186]">算牌、機率、策略與規則手冊</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-full bg-[#3a2519] hover:bg-[#4c3222] border border-[#c8a45c]/30 flex items-center justify-center text-[#f5ede0] touch-manipulation"
            aria-label="關閉牌桌數據"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable folio body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Strategy Hint & Live Odds */}
          <section className="rounded-xl bg-[#271911] border border-[#c8a45c]/25 p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-[#e4c680]">
                <Activity className="w-3.5 h-3.5" />
                <span>即時機率與策略</span>
              </div>
              <button
                type="button"
                onClick={onRequestHint}
                disabled={!canHint}
                aria-label="提示"
                className="min-h-[34px] px-2.5 rounded-lg bg-[#c8a45c]/20 hover:bg-[#c8a45c]/30 border border-[#c8a45c]/45 text-[#f5e3b8] text-xs font-bold disabled:opacity-35 flex items-center gap-1 touch-manipulation"
              >
                <Lightbulb className="w-3.5 h-3.5" />
                <span>{hintLabel ? `建議：${hintLabel}` : '策略提示'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg bg-[#19100b] border border-[#c8a45c]/15 p-2.5">
                <div className="text-[10px] text-[#b4a186] font-bold">要牌爆牌機率</div>
                <div className="text-base font-black font-mono text-[#f5ede0] mt-0.5">
                  {isPlaying ? `${bustChance}%` : '—'}
                </div>
                <div className="mt-1.5 h-1.5 w-full rounded-full bg-[#2e1e15] overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      bustChance < 35
                        ? 'bg-[#3b946c]'
                        : bustChance < 65
                          ? 'bg-[#c8a45c]'
                          : 'bg-[#c44b48]'
                    }`}
                    style={{ width: `${isPlaying ? bustChance : 0}%` }}
                  />
                </div>
              </div>

              <div className="rounded-lg bg-[#19100b] border border-[#c8a45c]/15 p-2.5">
                <div className="text-[10px] text-[#b4a186] font-bold">莊家爆牌預估</div>
                <div className="text-base font-black font-mono text-[#e4c680] mt-0.5">
                  {dealerUpcard ? `${dealerBustChance}%` : '—'}
                </div>
                <div className="text-[10px] text-[#9b8970] mt-1 truncate">
                  {dealerUpcard ? `明牌 ${dealerUpcard.rank}` : '等待發牌'}
                </div>
              </div>
            </div>

            {isPlaying && liveRecommendation && (
              <div className="rounded-lg bg-[#c8a45c]/12 border border-[#c8a45c]/35 px-3 py-2 flex items-center justify-between text-xs">
                <span className="text-[#d6c7ae] font-bold">基本策略參考</span>
                <span className="font-black text-[#f5e3b8]">{liveRecommendation}</span>
              </div>
            )}

            <div className="flex items-center justify-between rounded-lg bg-[#19100b] border border-[#c8a45c]/15 px-3 py-2 text-xs">
              <div className="flex items-center gap-1.5 text-[#e4c680] font-bold">
                <Flame className="w-3.5 h-3.5" />
                <span>{streakPrestige.title}</span>
              </div>
              <span className="text-[11px] font-mono text-[#d6c7ae]">
                {streak} 連勝 · {streakPrestige.multiplierLabel}
              </span>
            </div>
          </section>

          {/* Shoe & Hi-Lo Counter */}
          <section className="rounded-xl bg-[#271911] border border-[#c8a45c]/25 p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-[#e4c680]">
                <Compass className="w-3.5 h-3.5" />
                <span>牌靴與 Hi-Lo 計數</span>
              </div>
              <span className="text-[10px] text-[#b4a186]">約 {decksLeftApprox.toFixed(1)} 副</span>
            </div>

            <ShoeMeter shoe={shoe} />

            {showCountSetting ? (
              <div className="space-y-2 pt-1">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-[#19100b] border border-[#c8a45c]/15 p-2">
                    <div className="text-[10px] text-[#b4a186]">流水數 RC</div>
                    <div className="text-sm font-black font-mono text-[#f5ede0]">
                      {runningHiLo >= 0 ? `+${runningHiLo}` : runningHiLo}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#19100b] border border-[#c8a45c]/15 p-2">
                    <div className="text-[10px] text-[#b4a186]">真實數 TC</div>
                    <div className="text-sm font-black font-mono text-[#e4c680]">
                      {trueCountVal >= 0 ? `+${trueCountVal}` : trueCountVal}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#19100b] border border-[#c8a45c]/15 p-2">
                    <div className="text-[10px] text-[#b4a186]">玩家優勢</div>
                    <div
                      className={`text-sm font-black font-mono ${
                        playerEdge.tone === 'player'
                          ? 'text-[#6fd1a2]'
                          : playerEdge.tone === 'neutral'
                            ? 'text-[#e4c680]'
                            : 'text-[#e2857f]'
                      }`}
                    >
                      {playerEdge.edge >= 0 ? `+${playerEdge.edge}%` : `${playerEdge.edge}%`}
                    </div>
                  </div>
                </div>
                <div className="text-[10px] text-[#b4a186] text-right">{playerEdge.label}</div>
              </div>
            ) : (
              <div className="rounded-lg bg-[#19100b] border border-[#c8a45c]/15 px-3 py-2 text-[11px] text-[#b4a186] text-center">
                算牌透視未開啟（可於「規則」啟用 Hi-Lo）
              </div>
            )}

            {/* Remaining card distribution */}
            <div className="space-y-1.5 pt-1 text-[11px]">
              <div className="flex justify-between text-[#d6c7ae]">
                <span>大牌 (10-A)</span>
                <span className="font-mono">
                  {shoeDensity.high} 張 ({shoeDensity.highPct}%)
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-[#150c07] overflow-hidden">
                <div
                  className="h-full bg-[#c8a45c]"
                  style={{ width: `${shoeDensity.highPct}%` }}
                />
              </div>
              <div className="flex justify-between text-[#b4a186] pt-1">
                <span>中性牌 (7-9)：{shoeDensity.mid} 張</span>
                <span>
                  小牌 (2-6)：{shoeDensity.low} 張 ({shoeDensity.lowPct}%)
                </span>
              </div>
            </div>
          </section>

          {/* Club Folio Tools */}
          <section className="rounded-xl bg-[#271911] border border-[#c8a45c]/25 p-3.5 space-y-2">
            <div className="text-xs font-bold tracking-wider text-[#e4c680] mb-1">俱樂部手冊</div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenStats();
              }}
              aria-label="戰績"
              className="w-full min-h-[42px] px-3 rounded-lg bg-[#19100b] hover:bg-[#322117] border border-[#c8a45c]/20 flex items-center justify-between text-xs font-bold text-[#f5ede0] touch-manipulation"
            >
              <span className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#c8a45c]" />
                生涯戰績與紀錄
              </span>
              <span className="text-[#9b8970]">查看</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenLore();
              }}
              aria-label="由來與圖鑑"
              className="w-full min-h-[42px] px-3 rounded-lg bg-[#19100b] hover:bg-[#322117] border border-[#c8a45c]/20 flex items-center justify-between text-xs font-bold text-[#f5ede0] touch-manipulation"
            >
              <span className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#c8a45c]" />
                文化由來與決策圖鑑
              </span>
              <span className="text-[#9b8970]">開啟</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenShortcuts();
              }}
              aria-label="快速鍵"
              className="w-full min-h-[42px] px-3 rounded-lg bg-[#19100b] hover:bg-[#322117] border border-[#c8a45c]/20 flex items-center justify-between text-xs font-bold text-[#f5ede0] touch-manipulation"
            >
              <span className="flex items-center gap-2">
                <Keyboard className="w-4 h-4 text-[#c8a45c]" />
                鍵盤快速鍵一覽
              </span>
              <kbd className="px-1.5 py-0.5 rounded bg-[#2c1d14] border border-[#c8a45c]/30 text-[10px] font-mono text-[#e4c680]">
                K
              </kbd>
            </button>
          </section>
        </div>
      </aside>
    </div>
  );
};
