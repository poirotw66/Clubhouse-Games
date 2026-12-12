import { useState, type ReactElement } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  EyeOff,
  Keyboard,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import type { Board, Difficulty, Piece } from '../utils/reversiLogic';
import { DIFFICULTY_BLURBS, DIFFICULTY_LABELS } from '../utils/reversiLogic';
import type { SeriesMatch } from '../utils/match';
import { seriesLabel } from '../utils/match';
import type { OpponentDef } from '../utils/opponents';
import type { PuzzleRuntime } from '../utils/puzzles';
import { describePuzzleObjective } from '../utils/puzzles';
import {
  calculateCornerControl,
  calculateMobility,
  calculateStability,
  getGameStage,
  type GameStage,
  type MobilityPressureStatus,
  type StabilityAnalysis,
} from '../utils/tactics';

export interface AnalysisDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  board: Board;
  currentTurn: Piece;
  blackCount: number;
  whiteCount: number;
  tacticalVision: boolean;
  onToggleTacticalVision: () => void;
  playMode: 'two' | 'bot' | 'ladder' | 'puzzle';
  playerSide: Piece;
  difficulty: Difficulty;
  activeOpponent?: OpponentDef;
  series: SeriesMatch | null;
  puzzle: PuzzleRuntime | null;
  puzzlePlies: number;
  stabilityAnalysis?: StabilityAnalysis;
  teachTip?: { title: string; detail: string } | null;
  onReview?: () => void;
  onOpenShortcuts: () => void;
}

const STAGE_LABELS: Record<GameStage, string> = {
  opening: '開局佈局',
  midgame: '中盤機動',
  endgame: '終局收官',
};

const PRESSURE_LABELS: Record<MobilityPressureStatus, { label: string; desc: string }> = {
  squeeze: {
    label: '逼迫 Pass 優勢',
    desc: '對手已無合法落點，即將跳過回合。',
  },
  dominant: {
    label: '行動力領先',
    desc: '我方可選落點顯著較多，握有盤面主動權。',
  },
  balanced: {
    label: '勢均力敵',
    desc: '雙方機動空間相近，留意邊角先機。',
  },
  constrained: {
    label: '行動力受限',
    desc: '可下點偏少，小心被迫踏入角旁危險格。',
  },
};

const STRATEGY_NOTES = [
  {
    id: 'quiet-moves',
    name: '安靜落子',
    summary: '少翻外圍子，保留盤面彈性',
    body: '開局與中盤過早翻轉大量外圍子，容易替對手製造落點。優先選擇翻子少、貼近內腹的安靜手。',
  },
  {
    id: 'corner-lock',
    name: '角地鎖定',
    summary: '四角永不被翻，築起安定邊牆',
    body: '一旦佔領角落，該子永久無法被翻轉，並能沿著邊線擴展出更多不可逆的安定子。',
  },
  {
    id: 'danger-squares',
    name: '避開 C / X 格',
    summary: '未取角前，慎踩角旁跳板',
    body: '斜對角 X 格（B2、G2、B7、G7）與鄰角 C 格常會直接送角給對手，務必先確認該角歸屬。',
  },
  {
    id: 'parity-play',
    name: '奇偶收官',
    summary: '搶佔奇數空格區的最後一手',
    body: '終局階段統計各獨立空格區域的奇偶數，設法在奇數區落下最後一手以擴大勝差。',
  },
];

export function AnalysisDrawer({
  isOpen,
  onClose,
  board,
  currentTurn,
  blackCount,
  whiteCount,
  tacticalVision,
  onToggleTacticalVision,
  playMode,
  playerSide,
  difficulty,
  activeOpponent,
  series,
  puzzle,
  puzzlePlies,
  stabilityAnalysis,
  teachTip,
  onReview,
  onOpenShortcuts,
}: AnalysisDrawerProps): ReactElement | null {
  const [expandedNote, setExpandedNote] = useState<string | null>('quiet-moves');

  if (!isOpen) return null;

  const totalPieces = blackCount + whiteCount;
  const empties = 64 - totalPieces;
  const blackPct = totalPieces > 0 ? Math.round((blackCount / totalPieces) * 100) : 50;
  const whitePct = 100 - blackPct;

  const stage = getGameStage(board);
  const corners = calculateCornerControl(board);
  const mobility = calculateMobility(board, currentTurn);
  const pressure = PRESSURE_LABELS[mobility.pressure];
  const stability = stabilityAnalysis ?? calculateStability(board);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="analysis-drawer-title"
      onClick={onClose}
    >
      <aside
        className="rv-walnut-panel w-full max-w-[360px] h-full flex flex-col overflow-hidden text-left border-l border-[#d5b27a]/30"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#d5b27a]/18 bg-[#22160f]/90">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#d5b27a]" />
            <h2 id="analysis-drawer-title" className="rv-serif text-base font-bold text-[#f6ebd8]">
              對局分析筆記
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-full text-[11px] bg-[#13422b]/80 border border-[#d5b27a]/30 text-[#e8d5b3]">
              {STAGE_LABELS[stage]}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-[#c7b08e] hover:text-[#fff6e6] hover:bg-white/10 transition-colors"
              aria-label="關閉對局分析"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-[#eadbc3]">
          {onReview && (
            <button type="button" onClick={onReview} className="rv-baize-cta w-full p-3 rounded-xl text-sm font-bold">
              對局複盤 · 試下另一手
            </button>
          )}
          {/* Board Heatmap / Tactical Overlay Toggle */}
          <button
            type="button"
            onClick={onToggleTacticalVision}
            aria-pressed={tacticalVision}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs font-medium transition-colors ${
              tacticalVision
                ? 'bg-[#164a30]/90 border-[#d5b27a]/70 text-[#fdf5e6]'
                : 'bg-[#2a1c13]/90 border-[#d5b27a]/22 text-[#d8c4a4] hover:border-[#d5b27a]/45'
            }`}
          >
            <span className="flex items-center gap-2">
              {tacticalVision ? (
                <Eye className="w-4 h-4 text-[#e5c384]" />
              ) : (
                <EyeOff className="w-4 h-4 text-[#a89072]" />
              )}
              <span>棋盤透視輔助（翻子數・角地・C/X 提醒）</span>
            </span>
            <kbd className="rv-mono px-1.5 py-0.5 text-[10px] rounded bg-[#18100b] border border-[#d5b27a]/25 text-[#d5b27a]">
              T
            </kbd>
          </button>

          {/* Contextual Tabletop Tip */}
          {teachTip && (
            <div className="rounded-xl border border-[#d5b27a]/25 bg-[#2a1c12]/80 px-3.5 py-2.5">
              <p className="text-xs font-semibold text-[#e6c384]">{teachTip.title}</p>
              <p className="text-xs text-[#d6c2a5] mt-1 leading-relaxed">{teachTip.detail}</p>
            </div>
          )}

          {/* Stone Balance */}
          <section className="rounded-xl border border-[#d5b27a]/18 bg-[#1b120c]/75 p-3 space-y-2">
            <div className="flex justify-between items-baseline text-xs">
              <span className="font-semibold text-[#eadbc3]">盤面子力比例</span>
              <span className="text-[11px] text-[#aa9273]">尚餘 {empties} 格</span>
            </div>
            <div className="h-3 w-full bg-[#100a06] rounded-full overflow-hidden flex border border-[#d5b27a]/20">
              <div
                className="h-full bg-gradient-to-r from-[#2c3138] to-[#1d2024] transition-all duration-300"
                style={{ width: `${blackPct}%` }}
              />
              <div
                className="h-full bg-gradient-to-r from-[#dfd3bd] to-[#f8f3e8] transition-all duration-300"
                style={{ width: `${whitePct}%` }}
              />
            </div>
            <div className="flex justify-between text-[11px] text-[#c7b295] rv-mono">
              <span>黑棋 {blackCount} ({blackPct}%)</span>
              <span>白棋 {whiteCount} ({whitePct}%)</span>
            </div>
          </section>

          {/* Corner Control */}
          <section className="rounded-xl border border-[#d5b27a]/18 bg-[#1b120c]/75 p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#e5c488] flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5" />
                四角歸屬
              </span>
              <span className="text-[11px] text-[#b49d7e] rv-mono">
                黑 {corners.black} · 白 {corners.white} · 空 {corners.empty}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <CornerChip pos="A1 左上" cell={corners.tl} />
              <CornerChip pos="H1 右上" cell={corners.tr} />
              <CornerChip pos="A8 左下" cell={corners.bl} />
              <CornerChip pos="H8 右下" cell={corners.br} />
            </div>
          </section>

          {/* Stability & Mobility */}
          <section className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-[#d5b27a]/18 bg-[#1b120c]/75 p-3 space-y-1.5">
              <p className="text-[11px] font-semibold text-[#e5c488] flex items-center gap-1">
                <Shield className="w-3.5 h-3.5" />
                永久安定子
              </p>
              <div className="flex justify-between text-xs rv-mono text-[#f3e6d0]">
                <span>黑 {stability.blackStable}</span>
                <span>白 {stability.whiteStable}</span>
              </div>
              <p className="text-[10px] text-[#9e876b]">
                前線暴露 黑{stability.blackFrontierRate}% · 白{stability.whiteFrontierRate}%
              </p>
            </div>

            <div className="rounded-xl border border-[#d5b27a]/18 bg-[#1b120c]/75 p-3 space-y-1.5">
              <p className="text-[11px] font-semibold text-[#e5c488] flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />
                行動力對比
              </p>
              <p className="text-xs rv-mono text-[#f3e6d0]">
                {mobility.currentLegalCount} vs {mobility.opponentLegalCount} 手
              </p>
              <p className="text-[10px] text-[#c7b192] leading-snug">{pressure.label}</p>
            </div>
          </section>

          {/* Opponent / Mode Dossier */}
          <section className="rounded-xl border border-[#d5b27a]/18 bg-[#1b120c]/75 p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#eadbc3]">本局資訊</span>
              <span className="text-[11px] text-[#aa9273]">
                {playMode === 'two'
                  ? '雙人同桌'
                  : playerSide === 'black'
                    ? '我方執黑（先手）'
                    : '我方執白（後手）'}
              </span>
            </div>

            {playMode === 'ladder' && activeOpponent && (
              <div className="space-y-1.5 text-xs">
                <p className="font-semibold text-[#f3d9a8]">
                  {activeOpponent.name} · {activeOpponent.tagline}
                </p>
                <p className="text-[11px] italic text-[#cbb697]">
                  「{activeOpponent.catchphrases.intro}」
                </p>
                <p className="text-[11px] text-[#a99276]">{activeOpponent.blurb}</p>
              </div>
            )}

            {playMode === 'bot' && (
              <div className="space-y-1 text-xs">
                <p className="font-semibold text-[#f3d9a8]">
                  標準電腦 · {DIFFICULTY_LABELS[difficulty]}
                </p>
                <p className="text-[11px] text-[#b49d7e]">{DIFFICULTY_BLURBS[difficulty]}</p>
              </div>
            )}

            {playMode === 'puzzle' && puzzle && (
              <div className="space-y-1 text-xs">
                <p className="font-semibold text-[#f3d9a8]">
                  第 {puzzle.index + 1} 題：{puzzle.title}（{puzzlePlies}/{puzzle.maxPlies} 手）
                </p>
                <p className="text-[11px] text-[#cbb697]">目標：{describePuzzleObjective(puzzle)}</p>
              </div>
            )}

            {playMode === 'two' && (
              <p className="text-[11px] text-[#b49d7e] leading-relaxed">
                黑白雙方同桌輪流落子，專注邊角佈局與終局奇偶計算。
              </p>
            )}

            {series && series.length > 1 && (
              <div className="pt-2 border-t border-[#d5b27a]/14 flex items-center justify-between text-xs">
                <span className="flex items-center gap-1 text-[#e5c488]">
                  <Trophy className="w-3.5 h-3.5" />
                  {seriesLabel(series.length)}（第 {series.gameIndex + 1} 局）
                </span>
                <span className="rv-mono text-[#f3e6d0]">
                  {series.playerWins} 勝 {series.draws} 和 {series.cpuWins} 負
                </span>
              </div>
            )}
          </section>

          {/* Strategy Notes Accordion */}
          <section className="rounded-xl border border-[#d5b27a]/18 bg-[#1b120c]/75 p-3 space-y-2">
            <p className="text-xs font-semibold text-[#e5c488] flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5" />
              黑白棋經典要訣
            </p>
            <div className="space-y-1.5">
              {STRATEGY_NOTES.map((note) => {
                const expanded = expandedNote === note.id;
                return (
                  <div
                    key={note.id}
                    className="rounded-lg border border-[#d5b27a]/15 bg-[#241811]/70 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedNote(expanded ? null : note.id)}
                      className="w-full flex items-center justify-between px-2.5 py-2 text-left text-xs hover:bg-white/5 transition-colors"
                    >
                      <span className="font-medium text-[#f1e4ce]">{note.name}</span>
                      {expanded ? (
                        <ChevronUp className="w-3.5 h-3.5 text-[#d5b27a]" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 text-[#9a8266]" />
                      )}
                    </button>
                    {expanded && (
                      <div className="px-2.5 pb-2.5 pt-1 border-t border-[#d5b27a]/12 text-[11px] space-y-1">
                        <p className="text-[#e4c287] font-medium">{note.summary}</p>
                        <p className="text-[#cbb697] leading-relaxed">{note.body}</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Keyboard Shortcuts trigger */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenShortcuts();
            }}
            className="rv-walnut-pill w-full py-2.5 px-3.5 rounded-xl text-xs font-medium flex items-center justify-center gap-2 transition-colors"
          >
            <Keyboard className="w-4 h-4 text-[#d5b27a]" />
            <span>鍵盤操作快捷鍵指南（按 ?）</span>
          </button>
        </div>
      </aside>
    </div>
  );
}

function CornerChip({ pos, cell }: { pos: string; cell: Piece | null }): ReactElement {
  return (
    <div
      className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-[11px] ${
        cell
          ? 'bg-[#2c1e14] border-[#d5b27a]/45 text-[#f4e4c7]'
          : 'bg-[#170f0a] border-[#d5b27a]/12 text-[#9a8366]'
      }`}
    >
      <span className="rv-mono">{pos}</span>
      {cell ? (
        <span
          className={`w-3.5 h-3.5 rounded-full ${
            cell === 'black' ? 'rv-mini-disc-black' : 'rv-mini-disc-white'
          }`}
          title={cell === 'black' ? '黑方佔領' : '白方佔領'}
        />
      ) : (
        <span className="w-3 h-3 rounded-full border border-dashed border-[#8a7358]" />
      )}
    </div>
  );
}
