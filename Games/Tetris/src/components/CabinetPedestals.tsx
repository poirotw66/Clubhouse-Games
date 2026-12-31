import { BarChart3, Flame, Zap } from 'lucide-react';
import type { TetrominoType } from '../utils/tetrisLogic';
import { PieceIcon } from './PieceIcon';
import { RESIN_PALETTE } from './pieceStyles';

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
  const holdGlow = hold && canHold && holdEnabled ? RESIN_PALETTE[hold].glow : undefined;
  const levelProgressPct = ((lines % 10) / 10) * 100;

  return (
    <aside className={`flex flex-col gap-3 ${className}`} aria-label="暫存與計分台座">
      {/* HOLD Floating Cosmic Glass Chamber */}
      <div className="tetris-pedestal rounded-2xl p-3.5">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[10px] font-bold tracking-[0.2em] uppercase text-[#8ceeff]">
            HOLD · 暫存
          </span>
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-md bg-white/8 text-[#cfe7ff] border border-white/15">
            C
          </span>
        </div>
        <div
          className={`tetris-mini-well w-full h-[78px] rounded-xl flex items-center justify-center transition-all duration-200 ${
            holdEnabled ? (canHold ? 'opacity-100' : 'opacity-50 grayscale-[30%]') : 'opacity-35'
          }`}
          style={
            holdGlow
              ? {
                  boxShadow: `inset 0 0 18px ${holdGlow.replace('0.72', '0.18').replace('0.78', '0.2')}, inset 0 2px 6px rgba(2, 6, 20, 0.72)`,
                }
              : undefined
          }
        >
          {hold ? (
            <PieceIcon type={hold} cell={14} />
          ) : (
            <span className="text-[11px] text-[#7e98bd] tracking-wide">
              {holdEnabled ? '空置' : '本模式停用'}
            </span>
          )}
        </div>
        {hold && (
          <p className="mt-1.5 text-center text-[10px] text-[#8ca8cf]">
            {canHold ? '可隨時交換' : '本手已使用'}
          </p>
        )}
      </div>

      {/* Score / Level / Lines Cosmic Telemetry Module */}
      <div className="tetris-pedestal rounded-2xl p-3.5 space-y-2.5">
        <div className="flex items-center justify-between border-b border-white/10 pb-2">
          <span className="text-[10px] font-bold tracking-[0.2em] uppercase text-[#8ceeff]">
            TELEMETRY
          </span>
          <span className="text-[10px] font-semibold text-[#ffe08a] bg-[#ffd166]/12 border border-[#ffd166]/35 px-2 py-0.5 rounded-full">
            {modeLabel}
          </span>
        </div>

        <div>
          <div className="text-[10px] font-semibold tracking-[0.14em] text-[#8faad0] uppercase">
            分數 SCORE
          </div>
          <div className="text-[26px] font-mono font-extrabold tabular-nums tracking-tight text-white drop-shadow-[0_0_12px_rgba(110,231,255,0.28)] leading-tight mt-0.5">
            {score.toLocaleString('en-US')}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10">
          <div className="rounded-xl bg-white/[0.04] border border-white/[0.07] px-2.5 py-1.5">
            <div className="text-[10px] text-[#8faad0] tracking-wider">等級 LV</div>
            <div className="text-lg font-mono font-bold tabular-nums text-[#7ef4ff]">
              {level}
            </div>
          </div>
          <div className="rounded-xl bg-white/[0.04] border border-white/[0.07] px-2.5 py-1.5">
            <div className="text-[10px] text-[#8faad0] tracking-wider">消行 LINES</div>
            <div className="text-lg font-mono font-bold tabular-nums text-[#f4f8ff]">
              {lines}
            </div>
          </div>
        </div>

        {/* Subtle level resonance bar */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px] text-[#8faad0] tabular-nums">
            <span>下階加速</span>
            <span className="font-mono text-[#b7d6ff]">{lines % 10}/10</span>
          </div>
          <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#2ae7ff] via-[#a978ff] to-[#ffd166] transition-all duration-300"
              style={{ width: `${Math.max(6, levelProgressPct)}%` }}
            />
          </div>
        </div>

        {!isVersus && (
          <div className="pt-2 border-t border-white/10 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#8faad0]">{timeLabel}</span>
              <span className="font-mono font-semibold tabular-nums text-[#f3f8ff]">
                {timeDisplay}
              </span>
            </div>
            {remainingLines !== undefined && (
              <div className="flex items-center justify-between">
                <span className="text-[#8faad0]">剩餘目標</span>
                <span className="font-mono font-bold tabular-nums text-[#ffd479]">
                  {remainingLines} 行
                </span>
              </div>
            )}
            {classicBestText && (
              <div className="flex items-center justify-between text-[11px] text-[#b4cce8]">
                <span>個人最佳</span>
                <span className="font-mono font-semibold tabular-nums text-[#e5f1ff]">
                  {classicBestText}
                </span>
              </div>
            )}
            {practiceStarsText && (
              <div className="flex items-center justify-between text-[11px] text-[#b4cce8]">
                <span>精通星級</span>
                <span className="font-mono text-[#ffd479]">{practiceStarsText}</span>
              </div>
            )}
            {isDaily && dailyBar && (
              <div className="pt-1.5 border-t border-white/10 space-y-1">
                <div className="flex justify-between text-[11px] text-[#5ef7c6] font-semibold">
                  <span>每日進度</span>
                  <span className="tabular-nums">連勝 {dailyStreak} 天</span>
                </div>
                <div
                  className="relative h-1.5 rounded-full bg-white/10 overflow-hidden"
                  role="progressbar"
                  aria-valuenow={Math.round(dailyBar.current * 100)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#2ae8b0] to-[#5ef7ff] tetris-daily-fill"
                    style={{ width: `${dailyBar.current * 100}%` }}
                  />
                </div>
                {todayBestText && (
                  <div className="flex justify-between text-[10px] text-[#8faad0]">
                    <span>今日最佳</span>
                    <span className="font-mono tabular-nums">{todayBestText}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {isVersus && (
          <div className="pt-2 border-t border-white/10 space-y-1.5 text-xs">
            {incomingGarbage > 0 && (
              <div className="flex items-center justify-between text-[#ff738f] font-bold">
                <span>待落垃圾</span>
                <span className="font-mono tabular-nums">↓ {incomingGarbage}</span>
              </div>
            )}
            {versusStats && (
              <div className="flex items-center justify-between text-[11px] text-[#b4cce8]">
                <span>對戰紀錄</span>
                <span className="font-mono tabular-nums">
                  {versusStats.wins}勝 {versusStats.losses}敗
                </span>
              </div>
            )}
            {versusMeta?.bo3 && (
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#ffd479]">
                <span>BO3 比數</span>
                <span className="font-mono tabular-nums">
                  {versusMeta.seriesPlayer}–{versusMeta.seriesCpu}
                </span>
              </div>
            )}
          </div>
        )}

        {(backToBackReady || combo > 0) && (
          <div className="pt-2 border-t border-white/10 flex flex-wrap gap-1.5">
            {backToBackReady && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold tracking-wider px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#7e3af2]/45 to-[#ffd166]/25 text-[#ffe6a8] border border-[#ffd166]/65 shadow-[0_0_12px_rgba(196,125,255,0.35)] tetris-b2b-ready">
                <Zap className="w-2.5 h-2.5 text-[#ffd479]" />
                B2B READY
              </span>
            )}
            {combo > 0 && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold font-mono tabular-nums px-2.5 py-0.5 rounded-full bg-[#38f2ff]/18 text-[#8bf8ff] border border-[#38f2ff]/55 shadow-[0_0_12px_rgba(56,242,255,0.32)]">
                <Flame className="w-2.5 h-2.5 text-[#ffd479]" />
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
      {/* NEXT Cosmic Queue Chamber */}
      <div className="tetris-pedestal rounded-2xl p-3.5">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[10px] font-bold tracking-[0.2em] uppercase text-[#8ceeff]">
            NEXT · 佇列
          </span>
          <span className="text-[10px] font-mono tabular-nums text-[#8faad0]">
            {previewCount} 步
          </span>
        </div>

        <div className="flex flex-col gap-1.5">
          {queue.slice(0, previewCount).map((type, idx) => {
            const isFirst = idx === 0;
            const glow = RESIN_PALETTE[type].glow;
            return (
              <div
                key={`${type}-${idx}`}
                className={`tetris-mini-well rounded-xl flex items-center justify-between px-2.5 transition-all duration-200 ${
                  isFirst ? 'h-[56px] border-[#6ee7ff]/55' : 'h-[40px] opacity-85'
                }`}
                style={
                  isFirst
                    ? {
                        boxShadow: `inset 0 0 16px ${glow.replace('0.72', '0.18').replace('0.78', '0.2')}, 0 0 12px rgba(56, 242, 255, 0.14)`,
                      }
                    : undefined
                }
              >
                <span
                  className={`text-[10px] font-mono tracking-wider ${
                    isFirst ? 'text-[#ffe08a] font-bold' : 'text-[#88a3c9]'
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

      {/* Minimalist Key Legend + Stats Drawer Trigger */}
      <div className="tetris-pedestal rounded-2xl p-3.5 space-y-2.5">
        <div className="text-[11px] text-[#9fb9dc] leading-relaxed space-y-1">
          <div className="flex justify-between items-center">
            <span>移動 / 軟降</span>
            <span className="font-mono text-[10px] text-[#e6f3ff] bg-white/8 px-1.5 py-0.5 rounded border border-white/10">
              ← → ↓
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span>旋轉</span>
            <span className="font-mono text-[10px] text-[#e6f3ff] bg-white/8 px-1.5 py-0.5 rounded border border-white/10">
              ↑ / X / Z
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span>硬降 / 暫存</span>
            <span className="font-mono text-[10px] text-[#e6f3ff] bg-white/8 px-1.5 py-0.5 rounded border border-white/10">
              空白 / C
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenDrawer}
          aria-expanded={drawerOpen}
          className="cosmic-pill-btn w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all touch-manipulation cursor-pointer"
        >
          <BarChart3 className="w-3.5 h-3.5 text-[#ffd479]" />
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
        <span className="text-[9px] font-bold tracking-wider uppercase text-[#8ceeff] leading-none mb-0.5">
          暫存
        </span>
        <div
          className={`tetris-mini-well w-[46px] h-[30px] rounded-lg flex items-center justify-center ${
            holdEnabled && canHold ? 'opacity-100' : 'opacity-45'
          }`}
        >
          {hold ? (
            <PieceIcon type={hold} cell={7} />
          ) : (
            <span className="text-[10px] text-[#7c94b5]">—</span>
          )}
        </div>
      </div>

      {/* Score / Level / Lines */}
      <div className="flex-1 min-w-0 text-center">
        <div className="text-[10px] text-[#8faad0] leading-none flex items-center justify-center gap-1">
          <span>分數</span>
          {backToBackReady && (
            <span className="text-[9px] font-bold text-[#ffd479] bg-[#ffd166]/15 px-1 rounded">
              B2B
            </span>
          )}
          {combo > 0 && (
            <span className="text-[9px] font-bold font-mono tabular-nums text-[#7ef4ff]">
              ×{combo}
            </span>
          )}
        </div>
        <div className="text-[17px] font-mono font-bold tabular-nums text-white leading-tight">
          {score.toLocaleString('en-US')}
        </div>
        <div className="text-[10px] font-mono tabular-nums text-[#9eb8dc] leading-none mt-0.5">
          Lv.{level} · {remainingLines !== undefined ? `剩 ${remainingLines} 行` : `${lines} 行`}
          {timeDisplay ? ` · ${timeDisplay}` : ''}
        </div>
      </div>

      {/* Mini Next (3 pieces) */}
      <div className="flex flex-col items-center shrink-0">
        <span className="text-[9px] font-bold tracking-wider uppercase text-[#8ceeff] leading-none mb-0.5">
          接下來
        </span>
        <div className="tetris-mini-well px-1.5 h-[30px] rounded-lg flex items-center gap-1.5">
          {queue.slice(0, 3).map((type, idx) => (
            <div key={`${type}-${idx}`} className={idx === 0 ? 'opacity-100' : 'opacity-70'}>
              <PieceIcon type={type} cell={idx === 0 ? 7 : 6} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
