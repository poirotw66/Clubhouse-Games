import type { ReactNode } from 'react';
import { useState } from 'react';
import { X, BarChart3, SlidersHorizontal, BookOpen } from 'lucide-react';
import type { Difficulty, Mode } from '../utils/tetrisLogic';
import { MODES } from '../utils/tetrisLogic';
import type { BagStatusItem, CombatStats, StackTelemetry } from '../utils/telemetry';
import { DIFFICULTY_PRESETS, PLAYER_GARBAGE_DROP_CAP } from '../utils/cpuAi';
import { TSPIN_PUZZLES } from '../utils/practice';
import { CPU_STYLES, CPU_STYLE_ORDER, isStyleUnlocked, type CpuStyleId } from '../utils/versusMeta';

export type DrawerTab = 'stats' | 'modes' | 'guide';

const MODE_ORDER: Mode[] = ['marathon', 'sprint', 'ultra', 'versus'];
const DAILY_ORDER: Mode[] = ['dailySprint', 'dailyUltra'];
const PRACTICE_ORDER: Mode[] = ['cheese', 'tspin'];
const DIFFICULTY_ORDER: Difficulty[] = ['easy', 'normal', 'hard'];

const KEY_REFERENCE = [
  { id: 'left', keys: ['ArrowLeft'], cap: '←', action: '左移' },
  { id: 'down', keys: ['ArrowDown'], cap: '↓', action: '軟降' },
  { id: 'right', keys: ['ArrowRight'], cap: '→', action: '右移' },
  { id: 'ccw', keys: ['z', 'Z'], cap: 'Z', action: '逆時針轉' },
  { id: 'cw', keys: ['x', 'X', 'ArrowUp'], cap: 'X / ↑', action: '順時針轉' },
  { id: 'drop', keys: [' '], cap: 'SPACE', action: '瞬間落下' },
  { id: 'hold', keys: ['c', 'C', 'Shift'], cap: 'C / Shift', action: '暫存交換' },
  { id: 'pause', keys: ['p', 'P'], cap: 'P', action: '暫停' },
];

const MASTER_TIPS = [
  {
    title: '側井留空術（9-0 堆疊）',
    tag: '四行消除',
    summary:
      '保留最右側（或最左側）第 10 列淨空，其餘 9 列平整堆疊，等待長條 I 塊硬降觸發 4 行 Tetris 高分。',
  },
  {
    title: 'T-Spin 旋轉卡槽（T-Slot）',
    tag: '進階加分',
    summary:
      '預留 3 格底寬與 1 格懸空屋簷，利用 SRS 旋轉與踢牆將 T 塊卡入窄縫，打出高分並維持 Back-to-Back。',
  },
  {
    title: '全清契機（Perfect Clear）',
    tag: '滿貫全消',
    summary:
      '開局前 4 行規劃互補幾何，清空盤面所有方塊即可觸發全清加分與強力對戰垃圾。',
  },
  {
    title: '相殺反制（Garbage Offset）',
    tag: '對戰必備',
    summary:
      '對戰中敵方垃圾進入佇列時，抓緊下個方塊落定前消行抵消，化解危機並順勢反壓對手。',
  },
];

function starsLabel(n: number): string {
  if (n <= 0) return '';
  return ' ' + '★'.repeat(n) + '☆'.repeat(3 - n);
}

interface TabletopDrawerProps {
  orbitButton: ReactNode;
  open: boolean;
  initialTab: DrawerTab;
  onClose: () => void;
  mode: Mode;
  difficulty: Difficulty;
  versusWins: number;
  versusBo3: boolean;
  versusStyle: CpuStyleId;
  puzzleIndex: number;
  tspinStarsMap: Record<string, number>;
  telemetry: StackTelemetry;
  bagStatus: BagStatusItem[];
  combatStats: CombatStats;
  pressedKeys: Set<string>;
  onSelectMode: (nextMode: Mode, nextDiff?: Difficulty, options?: { puzzleIndex?: number }) => void;
  onSetBo3: (bo3: boolean) => void;
  onSetCpuStyle: (style: CpuStyleId) => void;
}

export function TabletopDrawer({
  orbitButton,
  open,
  initialTab,
  onClose,
  mode,
  difficulty,
  versusWins,
  versusBo3,
  versusStyle,
  puzzleIndex,
  tspinStarsMap,
  telemetry,
  bagStatus,
  combatStats,
  pressedKeys,
  onSelectMode,
  onSetBo3,
  onSetCpuStyle,
}: TabletopDrawerProps) {
  const [tab, setTab] = useState<DrawerTab>(initialTab);
  const [selectedTip, setSelectedTip] = useState(0);

  if (!open) return null;

  const { peakHeight, holesCount, dangerZone, colHeights, wellColumn, wellDepth } = telemetry;
  const { tetrisRate, linesPerMinute, piecesPerSecond, feverRatio, feverLabel } = combatStats;

  const dangerLabel =
    dangerZone === 'critical' ? '頂出危機' : dangerZone === 'warning' ? '高度警戒' : '盤面平穩';

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-[#030612]/72 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="牌局統計與進階選單"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cosmic-drawer w-full max-w-md h-full text-[#e8f2ff] border-l border-[#74ccff]/25 shadow-2xl flex flex-col">
        {/* Drawer Header */}
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between bg-[#0a122a]/70">
          <div>
            <h2 className="text-sm font-bold text-[#ffe08a] tracking-wide">本局統計與設定</h2>
            <p className="text-[11px] text-[#9ab4d9]">查看面板時停表。切換標準模式或難度會重新開局。</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            autoFocus
            aria-label="關閉牌局統計"
            className="cosmic-pill-btn min-h-[44px] min-w-[44px] rounded-xl inline-flex items-center justify-center text-[#dcecff] touch-manipulation cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Drawer Tabs */}
        <div
          className="grid grid-cols-3 gap-1.5 p-2 bg-[#070d20]/80 border-b border-white/10"
          role="tablist"
          aria-label="抽屜分頁"
        >
          {(
            [
              { id: 'stats', label: '進階數據', icon: BarChart3 },
              { id: 'modes', label: '模式與題目', icon: SlidersHorizontal },
              { id: 'guide', label: '操作與圖鑑', icon: BookOpen },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(id)}
                className={`min-h-[40px] px-2 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-[#20c9e8]/30 to-[#9366ff]/30 text-white border border-[#6ceeff]/55 shadow-[0_0_14px_rgba(56,242,255,0.22)]'
                    : 'text-[#9ab4d9] border border-transparent hover:bg-white/6 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {tab === 'stats' && (
            <>
              {/* Efficiency & Speed */}
              <section className="cosmic-drawer-card rounded-2xl p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-[#8ceeff] tracking-wide">消行效率與節奏</h3>
                  <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-[#ffd166]/14 border border-[#ffd166]/35 text-[#ffe08a]">
                    {feverLabel}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-white/[0.04] p-2.5 border border-white/10">
                    <div className="text-[10px] text-[#8faad0]">四行消率</div>
                    <div className="text-base font-mono font-bold tabular-nums text-[#ffd479] mt-0.5">
                      {tetrisRate}%
                    </div>
                  </div>
                  <div className="rounded-xl bg-white/[0.04] p-2.5 border border-white/10">
                    <div className="text-[10px] text-[#8faad0]">消行速度</div>
                    <div className="text-base font-mono font-bold tabular-nums text-[#7ef4ff] mt-0.5">
                      {linesPerMinute}
                      <span className="text-[10px] font-normal text-[#8faad0] ml-0.5">LPM</span>
                    </div>
                  </div>
                  <div className="rounded-xl bg-white/[0.04] p-2.5 border border-white/10">
                    <div className="text-[10px] text-[#8faad0]">落塊手速</div>
                    <div className="text-base font-mono font-bold tabular-nums text-[#d8a8ff] mt-0.5">
                      {piecesPerSecond}
                      <span className="text-[10px] font-normal text-[#8faad0] ml-0.5">PPS</span>
                    </div>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[10px] text-[#8faad0]">
                    <span>連擊共振熱度</span>
                    <span className="font-mono tabular-nums text-[#dbeeff]">
                      {Math.round(feverRatio * 100)}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#28e2ff] via-[#b57cff] to-[#ffd166] transition-all duration-300"
                      style={{ width: `${Math.max(4, feverRatio * 100)}%` }}
                    />
                  </div>
                </div>
              </section>

              {/* Stack Profile */}
              <section className="cosmic-drawer-card rounded-2xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-[#8ceeff] tracking-wide">盤面堆疊截面</h3>
                  <span className="text-[11px] font-mono tabular-nums font-semibold text-[#c3d9f7]">
                    {dangerLabel} · {peakHeight}/20
                  </span>
                </div>
                <div
                  className="flex items-end justify-between gap-1 h-16 rounded-xl bg-[#040917]/90 p-2 border border-[#6ceeff]/25 shadow-inner"
                  aria-label="10 列高度圖"
                >
                  {colHeights.map((h, i) => {
                    const pct = (h / 20) * 100;
                    const barColor =
                      h >= 16
                        ? 'bg-gradient-to-t from-[#ff476c] to-[#ff92a8] shadow-[0_0_8px_rgba(255,71,108,0.65)]'
                        : h >= 12
                          ? 'bg-gradient-to-t from-[#e59d23] to-[#ffe17d]'
                          : 'bg-gradient-to-t from-[#19b5dc] to-[#7ef7ff]';
                    return (
                      <div key={i} className="flex-1 h-full flex items-end">
                        <div
                          className={`w-full rounded-t-[3px] transition-all duration-200 ${barColor}`}
                          style={{ height: `${pct}%`, minHeight: h > 0 ? '2px' : '0' }}
                        />
                      </div>
                    );
                  })}
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-xl bg-white/[0.04] px-2.5 py-2 border border-white/10 flex justify-between">
                    <span className="text-[#8faad0]">覆蓋空洞</span>
                    <span className="font-mono font-bold tabular-nums text-[#f2f8ff]">
                      {holesCount === 0 ? '0 良好' : `${holesCount} 個`}
                    </span>
                  </div>
                  <div className="rounded-xl bg-white/[0.04] px-2.5 py-2 border border-white/10 flex justify-between">
                    <span className="text-[#8faad0]">側井深度</span>
                    <span className="font-mono font-bold tabular-nums text-[#f2f8ff]">
                      {wellDepth >= 2 && wellColumn !== null
                        ? `C${wellColumn + 1} · ${wellDepth}行`
                        : '平整'}
                    </span>
                  </div>
                </div>
              </section>

              {/* 7-Bag Sequence */}
              <section className="cosmic-drawer-card rounded-2xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-[#8ceeff] tracking-wide">7-Bag 循環分佈</h3>
                  <span className="text-[10px] text-[#8faad0]">每 7 塊各出 1 枚</span>
                </div>
                <div className="grid grid-cols-7 gap-1 text-center">
                  {bagStatus.map((item) => {
                    const tone =
                      item.status === 'active'
                        ? 'bg-[#38f2ff]/25 text-white border-[#6ceeff] shadow-[0_0_10px_rgba(56,242,255,0.35)]'
                        : item.status === 'next'
                          ? 'bg-[#ffd166]/20 text-[#ffe6a8] border-[#ffd166]/65'
                          : item.status === 'queue'
                            ? 'bg-white/[0.07] text-[#dceeff] border-white/20'
                            : 'bg-white/[0.02] text-[#6d84a6] border-white/8 opacity-65';
                    return (
                      <div key={item.type} className={`py-1.5 rounded-lg border ${tone}`}>
                        <div className="font-mono font-bold text-xs">{item.type}</div>
                        <div className="text-[9px]">{item.label}</div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}

          {tab === 'modes' && (
            <div className="space-y-4">
              <div className="cosmic-orbit-banner rounded-2xl p-3 flex items-center gap-3 text-xs text-[#cde3ff]">
                {orbitButton}
                <span>八關全消解謎，可隨時返回原局。</span>
              </div>
              <section className="space-y-2">
                <h3 className="font-bold text-[#8ceeff] uppercase tracking-[0.16em] text-[11px]">
                  標準模式
                </h3>
                <div className="grid grid-cols-2 gap-2" role="group" aria-label="遊戲模式">
                  {MODE_ORDER.map((id) => {
                    const selected = mode === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => {
                          onSelectMode(id, difficulty);
                          if (id !== 'versus') onClose();
                        }}
                        className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                          selected
                            ? 'cosmic-mode-card--cyan-active text-white'
                            : 'cosmic-mode-card--idle text-[#e5f1ff] hover:border-[#6ceeff]/55'
                        }`}
                      >
                        <div className="font-bold text-xs">{MODES[id].label}</div>
                        <div className="text-[10px] mt-0.5 text-[#9eb8dc]">{MODES[id].blurb}</div>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="space-y-2">
                <h3 className="font-bold text-[#5ef7c6] uppercase tracking-[0.16em] text-[11px]">
                  每日挑戰
                </h3>
                <div className="grid grid-cols-2 gap-2" role="group" aria-label="每日挑戰">
                  {DAILY_ORDER.map((id) => {
                    const selected = mode === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => {
                          onSelectMode(id, difficulty);
                          onClose();
                        }}
                        className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                          selected
                            ? 'cosmic-mode-card--emerald-active text-white'
                            : 'cosmic-mode-card--idle text-[#e5f1ff] hover:border-[#5ef7c6]/55'
                        }`}
                      >
                        <div className="font-bold text-xs">{MODES[id].label}</div>
                        <div className="text-[10px] mt-0.5 text-[#9eb8dc]">{MODES[id].blurb}</div>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="space-y-2">
                <h3 className="font-bold text-[#d3a4ff] uppercase tracking-[0.16em] text-[11px]">
                  精通訓練
                </h3>
                <div className="grid grid-cols-2 gap-2" role="group" aria-label="精通訓練">
                  {PRACTICE_ORDER.map((id) => {
                    const selected = mode === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => {
                          onSelectMode(id, difficulty);
                          if (id !== 'tspin') onClose();
                        }}
                        className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                          selected
                            ? 'cosmic-mode-card--violet-active text-white'
                            : 'cosmic-mode-card--idle text-[#e5f1ff] hover:border-[#d3a4ff]/55'
                        }`}
                      >
                        <div className="font-bold text-xs">{MODES[id].label}</div>
                        <div className="text-[10px] mt-0.5 text-[#9eb8dc]">{MODES[id].blurb}</div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {mode === 'versus' && (
                <section className="cosmic-drawer-card rounded-2xl p-3 space-y-3">
                  <h3 className="font-bold text-[#ffd479]">CPU 對戰設定</h3>
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label="CPU 難度">
                    {DIFFICULTY_ORDER.map((id) => (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={difficulty === id}
                        onClick={() => onSelectMode('versus', id)}
                        className={`min-h-[36px] px-3 py-1 rounded-full border text-xs font-semibold transition-all cursor-pointer ${
                          difficulty === id
                            ? 'bg-[#20c9e8]/28 text-white border-[#6ceeff]'
                            : 'bg-white/5 text-[#b5cde9] border-white/15 hover:bg-white/10'
                        }`}
                      >
                        {DIFFICULTY_PRESETS[id].label}
                      </button>
                    ))}
                    <button
                      type="button"
                      aria-pressed={versusBo3}
                      onClick={() => onSetBo3(!versusBo3)}
                      className={`min-h-[36px] px-3 py-1 rounded-full border text-xs font-semibold transition-all cursor-pointer ${
                        versusBo3
                          ? 'bg-[#ff4f79]/30 text-white border-[#ff86a4]'
                          : 'bg-white/5 text-[#b5cde9] border-white/15 hover:bg-white/10'
                      }`}
                    >
                      BO3 系列賽
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label="CPU 打法">
                    {CPU_STYLE_ORDER.map((id) => {
                      const unlocked = isStyleUnlocked(id, versusWins);
                      const selected = versusStyle === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          disabled={!unlocked}
                          aria-pressed={selected}
                          onClick={() => {
                            onSetCpuStyle(id);
                            onSelectMode('versus', difficulty);
                          }}
                          title={
                            unlocked
                              ? CPU_STYLES[id].blurb
                              : `勝場 ${CPU_STYLES[id].unlockWins} 解鎖`
                          }
                          className={`min-h-[36px] px-2.5 py-1 rounded-full border text-xs transition-all ${
                            !unlocked
                              ? 'bg-white/[0.03] text-[#6d84a6] border-white/8 cursor-not-allowed'
                              : selected
                                ? 'bg-[#a855f7]/30 text-white border-[#d3a4ff] font-semibold cursor-pointer'
                                : 'bg-white/5 text-[#b5cde9] border-white/15 hover:bg-white/10 cursor-pointer'
                          }`}
                        >
                          {unlocked ? CPU_STYLES[id].label : `${CPU_STYLES[id].label}（鎖）`}
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {mode === 'tspin' && (
                <section className="cosmic-drawer-card rounded-2xl p-3 space-y-2">
                  <h3 className="font-bold text-[#d3a4ff]">選擇 T-Spin 題目</h3>
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label="T-Spin 題目">
                    {TSPIN_PUZZLES.map((puzzle, idx) => {
                      const selected = puzzleIndex === idx;
                      const bestStars = tspinStarsMap[puzzle.id] ?? 0;
                      return (
                        <button
                          key={puzzle.id}
                          type="button"
                          aria-pressed={selected}
                          title={puzzle.blurb}
                          onClick={() => {
                            onSelectMode('tspin', difficulty, { puzzleIndex: idx });
                            onClose();
                          }}
                          className={`min-h-[36px] px-2.5 py-1 rounded-full border text-xs transition-all cursor-pointer ${
                            selected
                              ? 'bg-[#a855f7]/30 text-white border-[#d3a4ff] font-semibold'
                              : 'bg-white/5 text-[#b5cde9] border-white/15 hover:bg-white/10'
                          }`}
                        >
                          {puzzle.name}
                          {starsLabel(bestStars)}
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          )}

          {tab === 'guide' && (
            <div className="space-y-4">
              {/* Scoring & Battle Essentials */}
              <section className="cosmic-drawer-card rounded-2xl p-3.5 space-y-1.5">
                <h3 className="font-bold text-[#ffd479]">計分與對戰要訣</h3>
                <p className="text-xs text-[#b5cde9] leading-relaxed">
                  <strong className="text-white">T-Spin</strong>：最後一步旋轉卡入空隙；
                  <strong className="text-white">Combo</strong> 連續消行與{' '}
                  <strong className="text-white">B2B</strong> 連續難度消行可倍增加分與抵消垃圾（單次上限{' '}
                  {PLAYER_GARBAGE_DROP_CAP} 行）。
                </p>
              </section>

              {/* Tactile Keycap Reference */}
              <section className="cosmic-drawer-card rounded-2xl p-3.5 space-y-2.5">
                <h3 className="font-bold text-[#8ceeff]">鍵盤配置一覽</h3>
                <div className="grid grid-cols-2 gap-2">
                  {KEY_REFERENCE.map((item) => {
                    const isPressed = item.keys.some((k) => pressedKeys.has(k));
                    return (
                      <div
                        key={item.id}
                        className={`flex items-center justify-between px-2.5 py-2 rounded-xl border transition-all ${
                          isPressed
                            ? 'bg-[#38f2ff]/25 text-white border-[#7ef7ff] shadow-[0_0_12px_rgba(56,242,255,0.4)]'
                            : 'bg-white/[0.04] text-[#dbeeff] border-white/10'
                        }`}
                      >
                        <span className="font-mono font-bold text-xs">{item.cap}</span>
                        <span className="text-[11px] text-[#9ab4d9]">{item.action}</span>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Master Tactician Pocket Guide */}
              <section className="cosmic-drawer-card rounded-2xl p-3.5 space-y-2.5">
                <h3 className="font-bold text-[#d3a4ff]">經典手法圖鑑</h3>
                <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="技巧分類">
                  {MASTER_TIPS.map((tip, idx) => (
                    <button
                      key={tip.title}
                      type="button"
                      role="tab"
                      aria-selected={selectedTip === idx}
                      onClick={() => setSelectedTip(idx)}
                      className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-all cursor-pointer ${
                        selectedTip === idx
                          ? 'bg-[#a855f7]/30 text-white border-[#d3a4ff]'
                          : 'bg-white/5 text-[#9eb8dc] border-white/12 hover:bg-white/10'
                      }`}
                    >
                      {tip.tag}
                    </button>
                  ))}
                </div>
                <div className="rounded-xl bg-white/[0.04] p-3 border border-white/10 space-y-1">
                  <div className="font-bold text-white">{MASTER_TIPS[selectedTip]?.title}</div>
                  <p className="text-[#b5cde9] leading-relaxed">
                    {MASTER_TIPS[selectedTip]?.summary}
                  </p>
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
