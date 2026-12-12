import React from 'react';
import { Coins, Play, RotateCcw, Undo2 } from 'lucide-react';
import type { GameState, PlayerHand } from '../types';
import { TABLES, isTableUnlocked, type TableTier } from '../utils/tables';
import { maxPerfectPairsBet } from '../utils/sideBet';
import { MAX_RECOVERIES, type BlackjackStats } from '../utils/storage';
import { ClayChipButton } from './ClayChip';

export interface TableActionDockProps {
  gameState: GameState;
  resolving: boolean;
  tableMode: 'career' | 'daily' | 'tournament';
  table: TableTier;
  stats: BlackjackStats;
  balance: number;
  currentBet: number;
  sideBet: number;
  sideBetsAllowed: boolean;
  isBankrupt: boolean;
  hasSessionResult: boolean;
  canUndoBet: boolean;
  canDouble: boolean;
  canSplit: boolean;
  canSurrender: boolean;
  activeHand: PlayerHand | undefined;
  insuranceCost: number;
  hintLabel: string | null;
  onSwitchTable: (tableId: string) => void;
  onPlaceBet: (amount: number) => void;
  onPlaceSideBet: (amount: number) => void;
  onClearBet: () => void;
  onSetMinBet: () => void;
  onUndoBet: () => void;
  onDeal: () => void;
  onHit: () => void;
  onStand: () => void;
  onDouble: () => void;
  onSplit: () => void;
  onSurrender: () => void;
  onTakeInsurance: () => void;
  onDeclineInsurance: () => void;
  onTakeEvenMoney: () => void;
  onDeclineEvenMoney: () => void;
  onResetRound: () => void;
  onTryRecovery: () => void;
  onHardReset: () => void;
  onFinishSpecialBankrupt: () => void;
}

const HINT_RING = 'ring-2 ring-[#e4c680] ring-offset-2 ring-offset-[#22150d]';

export const TableActionDock: React.FC<TableActionDockProps> = ({
  gameState,
  resolving,
  tableMode,
  table,
  stats,
  balance,
  currentBet,
  sideBet,
  sideBetsAllowed,
  isBankrupt,
  hasSessionResult,
  canUndoBet,
  canDouble,
  canSplit,
  canSurrender,
  activeHand,
  insuranceCost,
  hintLabel,
  onSwitchTable,
  onPlaceBet,
  onPlaceSideBet,
  onClearBet,
  onSetMinBet,
  onUndoBet,
  onDeal,
  onHit,
  onStand,
  onDouble,
  onSplit,
  onSurrender,
  onTakeInsurance,
  onDeclineInsurance,
  onTakeEvenMoney,
  onDeclineEvenMoney,
  onResetRound,
  onTryRecovery,
  onHardReset,
  onFinishSpecialBankrupt,
}) => {
  return (
    <fieldset data-phase={gameState} disabled={resolving} aria-busy={resolving} className="min-w-0 w-full max-w-xl bj-walnut-surface rounded-2xl px-2.5 py-2 sm:px-4 sm:py-3 z-20 shrink-0">
      {isBankrupt ? (
        <div className="flex flex-col items-center gap-2.5 py-1.5">
          <p className="text-[#e2857f] font-bold tracking-widest text-sm">籌碼不足（破產）</p>
          {tableMode === 'career' ? (
            <>
              <p className="text-[#c7b79e] text-xs text-center">
                {table.name}下限 ${table.minBet}。已用救濟 {stats.recoveriesUsed} 次
                {stats.recoveriesUsed < MAX_RECOVERIES
                  ? `（剩餘標準額度 ${MAX_RECOVERIES - stats.recoveriesUsed} 次）`
                  : '（已啟用緊急無上限救濟，生涯戰績完全保留）'}
                。
              </p>
              <button
                type="button"
                onClick={onTryRecovery}
                className="px-6 py-2.5 min-h-[44px] rounded-full bg-gradient-to-b from-[#d9b66b] to-[#b78a3a] hover:from-[#e3c47d] hover:to-[#c49644] text-[#22140b] font-black text-sm tracking-widest shadow-lg transition-all flex items-center gap-2 touch-manipulation"
              >
                <Coins className="w-4 h-4" />
                {stats.recoveriesUsed < MAX_RECOVERIES ? '領取救濟籌碼' : '領取應急籌碼（$200）'}
              </button>
              {stats.recoveriesUsed >= MAX_RECOVERIES && (
                <button
                  type="button"
                  onClick={onHardReset}
                  className="px-4 py-1.5 min-h-[36px] rounded-full bg-[#312015] hover:bg-[#412b1d] border border-[#c8a45c]/25 text-[#d6c7ae] text-xs font-semibold tracking-wider transition-all flex items-center gap-1.5 touch-manipulation"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  手動重置生涯進度（可選）
                </button>
              )}
            </>
          ) : (
            <>
              <p className="text-[#c7b79e] text-xs text-center">
                {tableMode === 'tournament'
                  ? '錫標賽不可領取救濟，本場以目前籌碼結算。'
                  : '每日牌靴以目前結餘記錄成績。'}
              </p>
              <button
                type="button"
                onClick={onFinishSpecialBankrupt}
                className="px-6 py-2.5 min-h-[44px] rounded-full bg-gradient-to-b from-[#d9b66b] to-[#b78a3a] hover:from-[#e3c47d] hover:to-[#c49644] text-[#22140b] font-black text-sm tracking-widest shadow-lg touch-manipulation"
              >
                查看結算
              </button>
            </>
          )}
        </div>
      ) : gameState === 'betting' ? (
        <div className="flex flex-col items-center gap-1.5 sm:gap-2.5">
          {tableMode === 'career' && (
            <div className="w-full flex justify-start sm:justify-center gap-1.5 overflow-x-auto pb-0.5">
              {TABLES.map(t => {
                const unlocked = isTableUnlocked(t.id, stats.peakBankroll);
                const active = t.id === stats.tableId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    disabled={!unlocked}
                    onClick={() => onSwitchTable(t.id)}
                    className={`shrink-0 px-2.5 py-1 min-h-[32px] sm:min-h-[34px] rounded-full text-[11px] font-bold border transition-colors touch-manipulation ${
                      active
                        ? 'bg-[#c8a45c]/22 border-[#e4c680]/65 text-[#f7e7c4]'
                        : unlocked
                          ? 'bg-[#1a100a]/70 border-[#c8a45c]/20 text-[#cbbba2] hover:bg-[#2d1e15]'
                          : 'bg-[#150d08]/50 border-[#c8a45c]/10 text-[#7d6e5b] cursor-not-allowed'
                    }`}
                    title={unlocked ? `下限 $${t.minBet}` : `峰值籌碼達 $${t.unlockPeak} 解鎖`}
                  >
                    {t.name}
                    {!unlocked && ' 🔒'}
                  </button>
                );
              })}
            </div>
          )}

          {/* Clay Chip Rail */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3.5 py-0.5">
            {table.chipValues.map((amount, idx) => (
              <ClayChipButton
                key={amount}
                amount={amount}
                index={idx}
                hotkey={idx < 5 ? idx + 1 : undefined}
                disabled={
                  currentBet + sideBet + amount > balance || currentBet + amount > table.maxBet
                }
                onClick={() => onPlaceBet(amount)}
              />
            ))}
          </div>

          {/* Optional Perfect Pairs Side Bet */}
          {sideBetsAllowed && (
            <div className="w-full flex flex-nowrap items-center justify-center gap-1 sm:gap-1.5 text-[10.5px] sm:text-[11px]">
              <span className="text-[#b8a58b] font-semibold whitespace-nowrap mr-0.5 sm:mr-1">
                <span className="sm:hidden">對子</span>
                <span className="hidden sm:inline">對子邊注</span>
                {sideBet > 0 ? ` $${sideBet}` : ''}
              </span>
              {[10, 25, 50].map(amount => (
                <button
                  key={`pp-${amount}`}
                  type="button"
                  onClick={() => onPlaceSideBet(amount)}
                  disabled={
                    currentBet < table.minBet ||
                    sideBet + amount > maxPerfectPairsBet(currentBet, balance - currentBet) ||
                    currentBet + sideBet + amount > balance
                  }
                  className="min-h-[30px] sm:min-h-[32px] px-2 sm:px-2.5 rounded-full bg-[#193b2e] hover:bg-[#214f3d] border border-[#c8a45c]/30 text-[#e6dfd1] text-[10.5px] sm:text-[11px] font-bold tracking-wide whitespace-nowrap disabled:opacity-30 touch-manipulation"
                >
                  邊注 +${amount}
                </button>
              ))}
            </div>
          )}

          {/* Primary Betting Controls */}
          <div className="flex items-center justify-center gap-2 w-full pt-0.5">
            <button
              type="button"
              onClick={onClearBet}
              className="px-3 py-2.5 min-h-[44px] rounded-full bg-[#312015] hover:bg-[#412b1d] border border-[#c8a45c]/25 text-[#e8dcc6] font-bold text-xs sm:text-sm tracking-wider transition-colors flex items-center justify-center gap-1 touch-manipulation"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>清除</span>
              <kbd aria-hidden="true" className="text-[10px] opacity-55 font-mono hidden sm:inline">
                C
              </kbd>
            </button>
            <button
              type="button"
              onClick={onUndoBet}
              disabled={!canUndoBet}
              aria-label="復原下注"
              title="復原上一步下注 [Z]"
              className="px-3 py-2.5 min-h-[44px] rounded-full bg-[#312015] hover:bg-[#412b1d] border border-[#c8a45c]/25 text-[#e8dcc6] font-bold text-xs sm:text-sm tracking-wider transition-colors disabled:opacity-35 flex items-center justify-center gap-1 touch-manipulation"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">復原</span>
              <kbd aria-hidden="true" className="text-[10px] opacity-55 font-mono hidden sm:inline">
                Z
              </kbd>
            </button>
            <button
              type="button"
              onClick={onSetMinBet}
              className="px-3 py-2.5 min-h-[44px] rounded-full bg-[#312015] hover:bg-[#412b1d] border border-[#c8a45c]/25 text-[#e8dcc6] font-bold text-xs sm:text-sm tracking-wider transition-colors touch-manipulation"
            >
              下限{' '}
              <kbd aria-hidden="true" className="text-[10px] opacity-55 font-mono hidden sm:inline">
                M
              </kbd>
            </button>
            <button
              type="button"
              onClick={onDeal}
              disabled={
                currentBet < table.minBet || currentBet + sideBet > balance || hasSessionResult
              }
              className="flex-1 max-w-[12rem] py-2.5 min-h-[44px] rounded-full bg-gradient-to-b from-[#d9b66b] to-[#b58938] hover:from-[#e3c47d] hover:to-[#c49644] text-[#21130a] font-black text-sm sm:text-base tracking-widest shadow-lg disabled:opacity-40 transition-all flex items-center justify-center gap-1.5 touch-manipulation"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>發牌</span>
              <kbd aria-hidden="true" className="ml-0.5 text-[10px] opacity-70 font-mono hidden sm:inline">
                Space
              </kbd>
            </button>
          </div>
        </div>
      ) : gameState === 'evenMoney' ? (
        <div className="flex flex-wrap justify-center gap-2.5">
          <button
            type="button"
            onClick={onTakeEvenMoney}
            className={`px-5 py-2.5 min-h-[44px] rounded-full bg-gradient-to-b from-[#d9b66b] to-[#b58938] hover:from-[#e3c47d] hover:to-[#c49644] text-[#21130a] font-black text-sm sm:text-base tracking-widest shadow hover:-translate-y-0.5 active:translate-y-0 transition-all touch-manipulation ${
              hintLabel === '均分 1:1' ? HINT_RING : ''
            }`}
          >
            均分 1:1{' '}
            <kbd aria-hidden="true" className="ml-1 text-[11px] opacity-70 font-mono hidden sm:inline">
              Y
            </kbd>
          </button>
          <button
            type="button"
            onClick={onDeclineEvenMoney}
            className={`px-5 py-2.5 min-h-[44px] rounded-full bg-[#332116] hover:bg-[#442d1f] border border-[#c8a45c]/35 text-[#f5ede0] font-black text-sm sm:text-base tracking-widest shadow hover:-translate-y-0.5 active:translate-y-0 transition-all touch-manipulation ${
              hintLabel === '繼續比牌' ? HINT_RING : ''
            }`}
          >
            繼續比牌{' '}
            <kbd aria-hidden="true" className="ml-1 text-[11px] opacity-65 font-mono hidden sm:inline">
              N
            </kbd>
          </button>
        </div>
      ) : gameState === 'insurance' ? (
        <div className="flex flex-wrap justify-center gap-2.5">
          <button
            type="button"
            onClick={onTakeInsurance}
            disabled={balance < insuranceCost}
            className={`px-5 py-2.5 min-h-[44px] rounded-full bg-gradient-to-b from-[#d9b66b] to-[#b58938] hover:from-[#e3c47d] hover:to-[#c49644] text-[#21130a] font-black text-sm sm:text-base tracking-widest shadow disabled:opacity-35 hover:-translate-y-0.5 active:translate-y-0 transition-all touch-manipulation ${
              hintLabel === '買保險' ? HINT_RING : ''
            }`}
          >
            保險 ${insuranceCost}{' '}
            <kbd aria-hidden="true" className="ml-1 text-[11px] opacity-70 font-mono hidden sm:inline">
              I
            </kbd>
          </button>
          <button
            type="button"
            onClick={onDeclineInsurance}
            className={`px-5 py-2.5 min-h-[44px] rounded-full bg-[#332116] hover:bg-[#442d1f] border border-[#c8a45c]/35 text-[#f5ede0] font-black text-sm sm:text-base tracking-widest shadow hover:-translate-y-0.5 active:translate-y-0 transition-all touch-manipulation ${
              hintLabel === '不保險' ? HINT_RING : ''
            }`}
          >
            不保險{' '}
            <kbd aria-hidden="true" className="ml-1 text-[11px] opacity-65 font-mono hidden sm:inline">
              N
            </kbd>
          </button>
          {canSurrender && (
            <button
              type="button"
              onClick={onSurrender}
              className={`px-5 py-2.5 min-h-[44px] rounded-full bg-[#4a372c] hover:bg-[#5c4537] border border-[#c8a45c]/25 text-[#efe5d1] font-bold text-sm sm:text-base tracking-widest shadow hover:-translate-y-0.5 active:translate-y-0 transition-all touch-manipulation ${
                hintLabel === '投降' ? HINT_RING : ''
              }`}
            >
              投降{' '}
              <kbd aria-hidden="true" className="ml-1 text-[11px] opacity-65 font-mono hidden sm:inline">
                R
              </kbd>
            </button>
          )}
        </div>
      ) : gameState === 'playing' ? (
        <div className="flex flex-wrap justify-center gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={onHit}
            disabled={!!activeHand?.fromSplitAces}
            className={`px-5 py-2.5 min-h-[44px] rounded-full bg-[#f6efe2] hover:bg-[#fffaf0] border border-[#d6c29b] text-[#21150e] font-black text-sm sm:text-base tracking-widest shadow-md hover:-translate-y-0.5 active:translate-y-0 transition-all touch-manipulation disabled:opacity-35 ${
              hintLabel === '要牌' ? HINT_RING : ''
            }`}
          >
            要牌{' '}
            <kbd aria-hidden="true" className="ml-1 text-[11px] opacity-60 font-mono hidden sm:inline">
              H
            </kbd>
          </button>
          <button
            type="button"
            onClick={onStand}
            className={`px-5 py-2.5 min-h-[44px] rounded-full bg-[#7c2429] hover:bg-[#912c32] border border-[#c8a45c]/40 text-[#faf6ee] font-black text-sm sm:text-base tracking-widest shadow-md hover:-translate-y-0.5 active:translate-y-0 transition-all touch-manipulation ${
              hintLabel === '停牌' ? HINT_RING : ''
            }`}
          >
            停牌{' '}
            <kbd aria-hidden="true" className="ml-1 text-[11px] opacity-70 font-mono hidden sm:inline">
              S
            </kbd>
          </button>
          <button
            type="button"
            onClick={onDouble}
            disabled={!canDouble}
            className={`px-5 py-2.5 min-h-[44px] rounded-full bg-gradient-to-b from-[#d9b66b] to-[#b58938] hover:from-[#e3c47d] hover:to-[#c49644] text-[#21130a] font-black text-sm sm:text-base tracking-widest shadow-md disabled:opacity-30 hover:-translate-y-0.5 active:translate-y-0 transition-all touch-manipulation ${
              hintLabel === '加倍' ? HINT_RING : ''
            }`}
          >
            加倍{' '}
            <kbd aria-hidden="true" className="ml-1 text-[11px] opacity-70 font-mono hidden sm:inline">
              D
            </kbd>
          </button>
          {canSplit && (
            <button
              type="button"
              onClick={onSplit}
              className={`px-5 py-2.5 min-h-[44px] rounded-full bg-[#245946] hover:bg-[#2d6e57] border border-[#c8a45c]/40 text-[#faf6ee] font-black text-sm sm:text-base tracking-widest shadow-md hover:-translate-y-0.5 active:translate-y-0 transition-all touch-manipulation ${
                hintLabel === '分牌' ? HINT_RING : ''
              }`}
            >
              分牌{' '}
              <kbd aria-hidden="true" className="ml-1 text-[11px] opacity-70 font-mono hidden sm:inline">
                P
              </kbd>
            </button>
          )}
          {canSurrender && (
            <button
              type="button"
              onClick={onSurrender}
              className={`px-4 py-2.5 min-h-[44px] rounded-full bg-[#38251a] hover:bg-[#493122] border border-[#c8a45c]/28 text-[#e6d9c2] font-bold text-sm sm:text-base tracking-widest shadow hover:-translate-y-0.5 active:translate-y-0 transition-all touch-manipulation ${
                hintLabel === '投降' ? HINT_RING : ''
              }`}
            >
              投降{' '}
              <kbd aria-hidden="true" className="ml-1 text-[11px] opacity-65 font-mono hidden sm:inline">
                R
              </kbd>
            </button>
          )}
        </div>
      ) : gameState === 'gameOver' ? (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={onResetRound}
            className="px-7 py-2.5 min-h-[44px] rounded-full bg-gradient-to-b from-[#d9b66b] to-[#b58938] hover:from-[#e3c47d] hover:to-[#c49644] text-[#21130a] font-black text-base tracking-widest shadow-lg hover:-translate-y-0.5 active:translate-y-0 transition-all flex items-center gap-2 touch-manipulation"
          >
            <RotateCcw className="w-4 h-4" />
            <span>再下一局</span>
            <kbd aria-hidden="true" className="ml-1 text-[11px] opacity-70 font-mono hidden sm:inline">
              Space
            </kbd>
          </button>
        </div>
      ) : (
        <div className="flex justify-center items-center h-11">
          <div className="flex items-center gap-2 text-[#d6c7ae] font-bold tracking-widest text-sm">
            <span className="w-1.5 h-1.5 bg-[#e4c680] rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
            <span className="w-1.5 h-1.5 bg-[#e4c680] rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
            <span className="w-1.5 h-1.5 bg-[#e4c680] rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
            <span className="ml-1">莊家補牌中</span>
          </div>
        </div>
      )}
    </fieldset>
  );
};
