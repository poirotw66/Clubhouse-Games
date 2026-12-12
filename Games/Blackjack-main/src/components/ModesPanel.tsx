import React from 'react';
import {
  DAILY_HANDS,
  DAILY_START_BALANCE,
  currentStreak,
  formatDailyShareText,
  strategyAccuracyPercent,
  type DailyPersist,
  type DailyRunRecord,
} from '../utils/daily.ts';
import {
  TIN_BUY_IN,
  TIN_HANDS,
  TIN_RIVALS,
  TIN_START_CHIPS,
  formatTournamentShare,
  prizeForRank,
  tinPotSize,
  type TournamentBest,
} from '../utils/tournament.ts';

interface ModesPanelProps {
  open: boolean;
  canChangeMode: boolean;
  onClose: () => void;
  careerBalance: number;
  dailyPersist: DailyPersist;
  todayKey: string;
  todayRecord: DailyRunRecord | undefined;
  tournamentBest: TournamentBest;
  onStartDaily: () => void;
  onStartTournament: () => void;
  /** Abort active special mode without saving a full completion. */
  onReturnCareer: () => void;
  activeMode: 'career' | 'daily' | 'tournament';
  onOpenLore?: () => void;
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export const ModesPanel: React.FC<ModesPanelProps> = ({
  open,
  canChangeMode,
  onClose,
  careerBalance,
  dailyPersist,
  todayKey,
  todayRecord,
  tournamentBest,
  onStartDaily,
  onStartTournament,
  onReturnCareer,
  activeMode,
  onOpenLore,
}) => {
  const [copied, setCopied] = React.useState<string | null>(null);
  if (!open) return null;

  const streak = currentStreak(dailyPersist, todayKey);
  const acc = todayRecord
    ? strategyAccuracyPercent(todayRecord.strategyCorrect, todayRecord.strategyTotal)
    : null;
  const canEnterTournament = careerBalance >= TIN_BUY_IN;
  const pot = tinPotSize();

  const shareDaily = async () => {
    if (!todayRecord) return;
    const text = formatDailyShareText(
      todayKey,
      todayRecord.bestBalance,
      todayRecord.strategyCorrect,
      todayRecord.strategyTotal,
      streak,
    );
    const ok = await copyText(text);
    setCopied(ok ? 'daily' : null);
  };

  const shareTournament = async () => {
    const rank = tournamentBest.bestRank <= 5 ? tournamentBest.bestRank : 5;
    const text = formatTournamentShare(
      rank,
      tournamentBest.bestBalance,
      prizeForRank(rank, pot),
    );
    const ok = await copyText(text);
    setCopied(ok ? 'tin' : null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-[2px] p-3">
      <div className="w-full max-w-md max-h-[85vh] overflow-y-auto rounded-2xl bg-[#1f1510] border border-[#c8a45c]/35 shadow-2xl p-4 sm:p-5 text-[#f5ede0]">
        <div className="flex items-center justify-between mb-3 gap-2 pb-2.5 border-b border-[#c8a45c]/20">
          <h2 className="text-lg font-black tracking-wider text-[#f3dfb4]">模式</h2>
          <div className="flex items-center gap-2">
            {onOpenLore && (
              <button
                type="button"
                onClick={onOpenLore}
                className="min-h-[44px] px-3 rounded-xl border border-[#c8a45c]/40 bg-[#2d1e15] hover:bg-[#3c281c] text-[#f3dfb4] text-xs font-bold touch-manipulation"
                aria-label="由來與圖鑑"
              >
                📜 由來與圖鑑
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] rounded-xl bg-[#2d1e15] hover:bg-[#3d291d] border border-[#c8a45c]/25 font-bold touch-manipulation"
              aria-label="關閉"
            >
              ✕
            </button>
          </div>
        </div>

        {!canChangeMode && (
          <p role="status" className="mb-3 text-sm text-[#f3dfb4]">
            本局進行中，請先完成這一手再切換模式。
          </p>
        )}
        {activeMode !== 'career' && (
          <div className="mb-3 rounded-xl border border-[#c8a45c]/45 bg-[#c8a45c]/12 p-3">
            <p className="text-sm font-bold text-[#f3dfb4]">
              目前在{activeMode === 'daily' ? '每日牌靴' : '錫標賽'}中
            </p>
            <button
              type="button"
              disabled={!canChangeMode}
              onClick={onReturnCareer}
              className="mt-2 disabled:opacity-40 w-full min-h-[44px] rounded-xl bg-[#342217] hover:bg-[#442d1f] border border-[#c8a45c]/30 text-[#f5ede0] font-bold touch-manipulation"
            >
              返回生涯桌（不計完整通關）
            </button>
          </div>
        )}

        <section className="space-y-2.5 mb-4">
          <h3 className="text-sm font-black tracking-wider text-[#8fd3ae]">每日牌靴</h3>
          <p className="text-[12px] text-[#c7b79e] leading-relaxed">
            以台北日期為種子的固定牌靴。起手 ${DAILY_START_BALANCE}，共 {DAILY_HANDS}{' '}
            手；記錄今日最佳結餘與基本策略正確率。不影響生涯籌碼。
          </p>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <div className="bg-[#150e0a] rounded-lg px-3 py-2 border border-[#c8a45c]/20">
              <dt className="text-[10px] text-[#a9977e] font-bold">今日</dt>
              <dd className="font-black text-[#f3dfb4]">{todayKey}</dd>
            </div>
            <div className="bg-[#150e0a] rounded-lg px-3 py-2 border border-[#c8a45c]/20">
              <dt className="text-[10px] text-[#a9977e] font-bold">連續天數</dt>
              <dd className="font-black text-[#8fd3ae]">{streak}</dd>
            </div>
            <div className="bg-[#150e0a] rounded-lg px-3 py-2 border border-[#c8a45c]/20">
              <dt className="text-[10px] text-[#a9977e] font-bold">今日最佳</dt>
              <dd className="font-black text-[#f3dfb4]">
                {todayRecord ? `$${todayRecord.bestBalance}` : '—'}
              </dd>
            </div>
            <div className="bg-[#150e0a] rounded-lg px-3 py-2 border border-[#c8a45c]/20">
              <dt className="text-[10px] text-[#a9977e] font-bold">策略命中</dt>
              <dd className="font-black text-[#8fd3ae]">
                {todayRecord && todayRecord.strategyTotal
                  ? `${todayRecord.strategyCorrect}/${todayRecord.strategyTotal}${
                      acc != null ? `（${acc}%）` : ''
                    }`
                  : '—'}
              </dd>
            </div>
          </dl>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={!canChangeMode || activeMode !== 'career'}
              onClick={onStartDaily}
              className="flex-1 min-h-[44px] rounded-xl bg-[#1f6b4b] hover:bg-[#26805a] border border-[#8fd3ae]/30 disabled:opacity-40 text-[#faf6ee] font-black tracking-widest touch-manipulation"
            >
              開始每日
            </button>
            <button
              type="button"
              disabled={!todayRecord}
              onClick={() => void shareDaily()}
              className="flex-1 min-h-[44px] rounded-xl bg-[#2f1f16] hover:bg-[#3f2a1e] border border-[#c8a45c]/25 disabled:opacity-40 text-[#e8dcc6] font-bold touch-manipulation"
            >
              {copied === 'daily' ? '已複製' : '複製分享'}
            </button>
          </div>
        </section>

        <section className="space-y-2.5 pt-3.5 border-t border-[#c8a45c]/20">
          <h3 className="text-sm font-black tracking-wider text-[#e4c680]">錫標賽</h3>
          <p className="text-[12px] text-[#c7b79e] leading-relaxed">
            買入 ${TIN_BUY_IN}，起手 ${TIN_START_CHIPS}，打完 {TIN_HANDS}{' '}
            手後與具名 CPU 比最終籌碼。獎池 ${pot}。賽中不可領取破產救濟。
          </p>
          <ul className="text-[12px] text-[#dfd2bc] space-y-1">
            {TIN_RIVALS.map(r => (
              <li key={r.id}>
                <span className="font-bold text-[#faf6ee]">{r.name}</span>
                <span className="text-[#a9977e]"> — {r.blurb}</span>
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-[#a9977e]">
            生涯紀錄：參賽 {tournamentBest.entries} · 冠軍 {tournamentBest.wins} · 最佳名次{' '}
            {tournamentBest.bestRank <= 5 ? `第 ${tournamentBest.bestRank}` : '—'}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={!canChangeMode || activeMode !== 'career' || !canEnterTournament}
              onClick={onStartTournament}
              className="flex-1 min-h-[44px] rounded-xl bg-gradient-to-b from-[#d9b66b] to-[#b78a3a] hover:from-[#e3c47d] hover:to-[#c49644] disabled:opacity-40 text-[#23140b] font-black tracking-widest touch-manipulation"
            >
              {canEnterTournament ? `買入 $${TIN_BUY_IN}` : `需 $${TIN_BUY_IN}`}
            </button>
            <button
              type="button"
              disabled={tournamentBest.entries === 0}
              onClick={() => void shareTournament()}
              className="flex-1 min-h-[44px] rounded-xl bg-[#2f1f16] hover:bg-[#3f2a1e] border border-[#c8a45c]/25 disabled:opacity-40 text-[#e8dcc6] font-bold touch-manipulation"
            >
              {copied === 'tin' ? '已複製' : '複製分享'}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
