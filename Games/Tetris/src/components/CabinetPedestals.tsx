import { BarChart3 } from 'lucide-react';
import type { TetrominoType } from '../utils/tetrisLogic';
import { PieceIcon } from './PieceIcon';

export interface LeftPedestalProps {
  modeLabel: string;
  score: number;
  lines: number;
  level: number;
  combo: number;
  backToBackReady: boolean;
  hold: TetrominoType | null;
  canHold: boolean;
  holdEnabled: boolean;
  isVersus: boolean;
  timeDisplay: string;
  timeLabel: string;
  remainingLines?: number;
  isDaily: boolean;
  dailyBar: { current: number; ghost: number | null } | null;
  dailyStreak: number;
  todayBestText?: string;
  practiceStarsText?: string;
  classicBestText?: string;
  versusStats?: { wins: number; losses: number; streak: number };
  versusMeta?: { bo3: boolean; seriesPlayer: number; seriesCpu: number };
  incomingGarbage: number;
  className?: string;
}

export function LeftPedestal({
  modeLabel,
  score,
  lines,
  level,
  combo,
  backToBackReady,
  hold,
  canHold,
  holdEnabled,
  isVersus,
  timeDisplay,
  timeLabel,
  remainingLines,
  isDaily,
  dailyBar,
  dailyStreak,
  todayBestText,
  practiceStarsText,
  classicBestText,
  versusStats,
  versusMeta,
  incomingGarbage,
  className = '',
}: LeftPedestalProps) {
  return (
    <aside className={`flex flex-col gap-3 ${className}`} aria-label="暫存與計分台座">
      {/* HOLD Recessed Tray */}
      <div className="tetris-pedestal rounded-2xl p-3.5">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-bold tracking-[0.14em] uppercase text-[#becee5]">
            HOLD · 暫存
          </span>
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#203450] text-[#c5d8fa] border border-[#536b84]">
            C
          </span>
        </div>
        <div
          className={`tetris-mini-well w-full h-[78px] rounded-xl flex items-center justify-center transition-opacity ${
            holdEnabled ? (canHold ? 'opacity-100' : 'opacity-55') : 'opacity-35'
          }`}
        >
          {hold ? (
            <PieceIcon type={hold} cell={14} />
          ) : (
            <span className="text-[11px] text-[#a4b5ca] tracking-wide">
              {holdEnabled ? '空置' : '本模式停用'}
            </span>
          )}
        </div>
        {hold && (
          <p className="mt-1.5 text-center text-[10px] text-[#a4b5ca]">
            {canHold ? '可隨時交換' : '本手已使用'}
          </p>
        )}
      </div>

      {/* Score / Level / Lines Pedestal */}
      <div className="tetris-pedestal rounded-2xl p-3.5 space-y-2.5">
        <div className="flex items-center justify-between border-b border-[#334865] pb-2">
          <span className="text-[11px] font-bold tracking-[0.12em] uppercase text-[#becee5]">
            計分儀表
          </span>
          <span className="text-[11px] font-semibold text-[#ffe1a5] bg-[#2a4663] px-2 py-0.5 rounded-full">
            {modeLabel}
          </span>
        </div>

        <div>
          <div className="text-[10px] font-semibold tracking-wider text-[#a7bdd7] uppercase">
            分數
          </div>
          <div className="text-2xl font-mono font-bold tabular-nums tracking-tight text-[#fff8e9] leading-tight mt-0.5">
            {score.toLocaleString('en-US')}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#334865]">
          <div>
            <div className="text-[10px] text-[#a7bdd7]">等級</div>
            <div className="text-base font-mono font-bold tabular-nums text-[#fff8e9]">
              {level}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-[#a7bdd7]">消行</div>
            <div className="text-base font-mono font-bold tabular-nums text-[#fff8e9]">
              {lines}
            </div>
          </div>
        </div>

        {!isVersus && (
          <div className="pt-2 border-t border-[#334865] space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#a7bdd7]">{timeLabel}</span>
              <span className="font-mono font-semibold tabular-nums text-[#fff8e9]">
                {timeDisplay}
              </span>
            </div>
            {remainingLines !== undefined && (
              <div className="flex items-center justify-between">
                <span className="text-[#a7bdd7]">剩餘目標</span>
                <span className="font-mono font-bold tabular-nums text-[#ffce72]">
                  {remainingLines} 行
                </span>
              </div>
            )}
            {classicBestText && (
              <div className="flex items-center justify-between text-[11px] text-[#becee5]">
                <span>個人最佳</span>
                <span className="font-mono font-semibold tabular-nums">{classicBestText}</span>
              </div>
            )}
            {practiceStarsText && (
              <div className="flex items-center justify-between text-[11px] text-[#becee5]">
                <span>精通星級</span>
                <span className="font-mono text-[#ffce72]">{practiceStarsText}</span>
              </div>
            )}
            {isDaily && dailyBar && (
              <div className="pt-1.5 border-t border-[#334865] space-y-1">
                <div className="flex justify-between text-[11px] text-[#5afddb] font-semibold">
                  <span>每日進度</span>
                  <span>連勝 {dailyStreak} 天</span>
                </div>
                <div
                  className="relative h-1.5 rounded-full bg-[#334865] overflow-hidden"
                  role="progressbar"
                  aria-valuenow={Math.round(dailyBar.current * 100)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="absolute inset-y-0 left-0 bg-[#4b9b6d] tetris-daily-fill"
                    style={{ width: `${dailyBar.current * 100}%` }}
                  />
                </div>
                {todayBestText && (
                  <div className="flex justify-between text-[10px] text-[#a7bdd7]">
                    <span>今日最佳</span>
                    <span className="font-mono">{todayBestText}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {isVersus && (
          <div className="pt-2 border-t border-[#334865] space-y-1 text-xs">
            {incomingGarbage > 0 && (
              <div className="flex items-center justify-between text-[#a93c31] font-semibold">
                <span>待落垃圾</span>
                <span className="font-mono">↓ {incomingGarbage}</span>
              </div>
            )}
            {versusStats && (
              <div className="flex items-center justify-between text-[11px] text-[#becee5]">
                <span>對戰紀錄</span>
                <span className="font-mono">
                  {versusStats.wins}勝 {versusStats.losses}敗
                </span>
              </div>
            )}
            {versusMeta?.bo3 && (
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#ffe1a5]">
                <span>BO3 比數</span>
                <span className="font-mono">
                  {versusMeta.seriesPlayer}–{versusMeta.seriesCpu}
                </span>
              </div>
            )}
          </div>
        )}

        {(backToBackReady || combo > 0) && (
          <div className="pt-2 border-t border-[#334865] flex flex-wrap gap-1.5">
            {backToBackReady && (
              <span className="text-[10px] font-bold tracking-wider px-2 py-0.5 rounded-full bg-[#321e4e] text-[#f5e5c4] border border-[#c7a257] tetris-b2b-ready">
                B2B READY
              </span>
            )}
            {combo > 0 && (
              <span className="text-[10px] font-bold font-mono px-2 py-0.5 rounded-full bg-[#e9d8b4] text-[#6d4910] border border-[#c7a257]/70">
                COMBO ×{combo}
              </span>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}

export interface RightPedestalProps {
  queue: TetrominoType[];
  previewCount: number;
  onOpenDrawer: () => void;
  drawerOpen: boolean;
  className?: string;
}

export function RightPedestal({
  queue,
  previewCount,
  onOpenDrawer,
  drawerOpen,
  className = '',
}: RightPedestalProps) {
  return (
    <aside className={`flex flex-col gap-3 ${className}`} aria-label="預覽佇列台座">
      {/* NEXT Queue Tray */}
      <div className="tetris-pedestal rounded-2xl p-3.5">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-bold tracking-[0.14em] uppercase text-[#becee5]">
            NEXT · 佇列
          </span>
          <span className="text-[10px] font-mono text-[#a7bdd7]">{previewCount} 步</span>
        </div>

        <div className="flex flex-col gap-1.5">
          {queue.slice(0, previewCount).map((type, idx) => {
            const isFirst = idx === 0;
            return (
              <div
                key={`${type}-${idx}`}
                className={`tetris-mini-well rounded-xl flex items-center justify-between px-2.5 transition-all ${
                  isFirst ? 'h-[54px] border-[#c7a257]/75' : 'h-[40px] opacity-90'
                }`}
              >
                <span
                  className={`text-[10px] font-mono ${
                    isFirst ? 'text-[#e5c989] font-semibold' : 'text-[#b4c3d7]'
                  }`}
                >
                  {isFirst ? 'NEXT' : `+${idx + 1}`}
                </span>
                <div className="flex items-center justify-center w-14">
                  <PieceIcon type={type} cell={isFirst ? 12 : 9} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Subtle Key Summary + Optional Stats Drawer Trigger */}
      <div className="tetris-pedestal rounded-2xl p-3.5 space-y-2.5">
        <div className="text-[11px] text-[#becee5] leading-relaxed space-y-1">
          <div className="flex justify-between">
            <span>移動 / 軟降</span>
            <span className="font-mono text-[#edf6ff]">← → ↓</span>
          </div>
          <div className="flex justify-between">
            <span>旋轉</span>
            <span className="font-mono text-[#edf6ff]">↑ / X / Z</span>
          </div>
          <div className="flex justify-between">
            <span>硬降 / 暫存</span>
            <span className="font-mono text-[#edf6ff]">空白 / C</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenDrawer}
          aria-expanded={drawerOpen}
          className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#c7a257]/55 bg-[#223857] hover:bg-[#325074] text-[#edf6ff] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors touch-manipulation cursor-pointer"
        >
          <BarChart3 className="w-3.5 h-3.5 text-[#ffce72]" />
          <span>本局統計與圖鑑</span>
        </button>
      </div>
    </aside>
  );
}

export interface MobileSummaryStripProps {
  hold: TetrominoType | null;
  holdEnabled: boolean;
  canHold: boolean;
  score: number;
  level: number;
  lines: number;
  queue: TetrominoType[];
  combo: number;
  backToBackReady: boolean;
  remainingLines?: number;
  timeDisplay?: string;
}

export function MobileSummaryStrip({
  hold,
  holdEnabled,
  canHold,
  score,
  level,
  lines,
  queue,
  combo,
  backToBackReady,
  remainingLines,
  timeDisplay,
}: MobileSummaryStripProps) {
  return (
    <div
      className="md:hidden shrink-0 w-full max-w-[366px] tetris-pedestal rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2"
      aria-label="行動端精簡計分列"
    >
      {/* Mini Hold */}
      <div className="flex flex-col items-center shrink-0">
        <span className="text-[10px] font-bold tracking-wider uppercase text-[#a7bdd7] leading-none mb-0.5">
          暫存
        </span>
        <div
          className={`tetris-mini-well w-[46px] h-[30px] rounded-lg flex items-center justify-center ${
            holdEnabled && canHold ? 'opacity-100' : 'opacity-50'
          }`}
        >
          {hold ? <PieceIcon type={hold} cell={7} /> : <span className="text-[10px] text-[#7c7267]">—</span>}
        </div>
      </div>

      {/* Score / Level / Lines */}
      <div className="flex-1 min-w-0 text-center">
        <div className="text-[10px] text-[#a7bdd7] leading-none">
          分數
          {backToBackReady && (
            <span className="ml-1.5 text-[10px] font-bold text-[#ffce72]">B2B</span>
          )}
          {combo > 0 && (
            <span className="ml-1 text-[10px] font-bold text-[#ffce72]">×{combo}</span>
          )}
        </div>
        <div className="text-[17px] font-mono font-bold tabular-nums text-[#fff8e9] leading-tight">
          {score.toLocaleString('en-US')}
        </div>
        <div className="text-[10px] font-mono text-[#becee5] leading-none mt-0.5">
          Lv.{level} · {remainingLines !== undefined ? `剩 ${remainingLines} 行` : `${lines} 行`}
          {timeDisplay ? ` · ${timeDisplay}` : ''}
        </div>
      </div>

      {/* Mini Next (3 pieces) */}
      <div className="flex flex-col items-center shrink-0">
        <span className="text-[10px] font-bold tracking-wider uppercase text-[#a7bdd7] leading-none mb-0.5">
          接下來
        </span>
        <div className="tetris-mini-well px-1.5 h-[30px] rounded-lg flex items-center gap-1.5">
          {queue.slice(0, 3).map((type, idx) => (
            <div key={`${type}-${idx}`} className={idx === 0 ? 'opacity-100' : 'opacity-75'}>
              <PieceIcon type={type} cell={idx === 0 ? 7 : 6} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
