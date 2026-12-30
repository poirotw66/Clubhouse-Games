import React from 'react';
import { MODIFIERS, type ModifierId } from '../game/modifiers';
import { RUNNERS, type RunnerId } from '../game/profiles';
import type { MetaProgress } from '../game/progress';
import { THEMES, type ThemeId } from '../game/themes';

interface Props {
  meta: MetaProgress;
  onClose: () => void;
  onSelectRunner: (id: RunnerId) => void;
  onBuyRunner: (id: RunnerId) => void;
  onSelectTheme: (id: ThemeId) => void;
  onBuyTheme: (id: ThemeId) => void;
  onToggleModifier: (id: ModifierId) => void;
}

export function GaragePanel({
  meta,
  onClose,
  onSelectRunner,
  onBuyRunner,
  onSelectTheme,
  onBuyTheme,
  onToggleModifier,
}: Props): React.ReactElement {
  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-slate-950/75 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sr-garage-title"
      onClick={onClose}
    >
      <div
        className="sr-panel flex max-h-[86vh] w-full max-w-xl flex-col rounded-2xl p-4 sm:p-5 text-left"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-emerald-500/20 pb-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
              <h2 id="sr-garage-title" className="text-xl font-black text-emerald-200 tracking-wide">
                調度車庫與整備
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              鐵道螺栓{' '}
              <strong className="font-mono text-amber-300 tabular-nums">
                {meta.bolts.toLocaleString('zh-Hant')}
              </strong>
              ・每款車體與路線皆改變實戰性能與追越節奏
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] shrink-0 rounded-lg border border-slate-600 bg-slate-800/90 px-3.5 text-xs font-bold text-slate-200 hover:bg-slate-700 transition-colors cursor-pointer"
          >
            關閉
          </button>
        </div>

        <div className="mt-4 space-y-5 overflow-y-auto pr-1">
          <section aria-label="扳道車">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-100">夜間高速扳道編組</h3>
              <span className="text-[10px] font-mono text-cyan-300/75 uppercase">FLEET ROSTER</span>
            </div>
            <ul className="space-y-2.5">
              {RUNNERS.map((runner) => {
                const unlocked = meta.unlockedRunners.includes(runner.id);
                const selected = meta.selectedRunnerId === runner.id;
                const canAfford = meta.bolts >= runner.cost;
                return (
                  <li key={runner.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (unlocked) onSelectRunner(runner.id);
                        else onBuyRunner(runner.id);
                      }}
                      className={`group flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                        selected
                          ? 'border-emerald-400/75 bg-emerald-950/35 shadow-[0_0_18px_rgba(52,211,153,0.16)]'
                          : unlocked
                            ? 'border-white/10 bg-slate-900/60 hover:border-cyan-400/45'
                            : 'border-white/10 bg-slate-950/60 hover:border-amber-400/45'
                      }`}
                    >
                      <div className="relative w-24 sm:w-28 aspect-[16/10] shrink-0 overflow-hidden rounded-lg border border-emerald-400/35 bg-slate-950 shadow">
                        <img
                          src={`${import.meta.env.BASE_URL}runners/${runner.id}.jpg`}
                          alt={runner.name}
                          className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 ${
                            unlocked ? '' : 'grayscale-[30%] brightness-75'
                          }`}
                        />
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/65 via-transparent to-transparent" />
                      </div>
                      <div className="flex flex-1 flex-col min-w-0">
                        <span className="flex w-full items-center justify-between gap-2">
                          <span className="text-sm font-bold text-slate-100 truncate">{runner.name}</span>
                          <span
                            className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-mono font-bold ${
                              selected
                                ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50'
                                : unlocked
                                  ? 'bg-cyan-950/60 text-cyan-200 border border-cyan-400/35'
                                  : canAfford
                                    ? 'bg-amber-500/20 text-amber-200 border border-amber-400/50'
                                    : 'bg-slate-800/80 text-slate-400 border border-white/10'
                            }`}
                          >
                            {selected
                              ? '使用中'
                              : unlocked
                                ? '裝備'
                                : canAfford
                                  ? `${runner.cost} 螺栓`
                                  : `需 ${runner.cost}`}
                          </span>
                        </span>
                        <span className="mt-1 text-[11px] leading-snug text-slate-400">
                          {runner.blurb}
                        </span>
                        <div className="mt-1.5 flex flex-wrap gap-1.5 text-[10px] font-mono">
                          <span className="rounded bg-slate-950/80 px-1.5 py-0.5 text-cyan-300 border border-white/5">
                            極速 ×{runner.speedMul.toFixed(2)}
                          </span>
                          <span className="rounded bg-slate-950/80 px-1.5 py-0.5 text-emerald-300 border border-white/5">
                            緩衝 ×{runner.maxBufferMul.toFixed(2)}
                          </span>
                          <span className="rounded bg-slate-950/80 px-1.5 py-0.5 text-amber-300 border border-white/5">
                            靈敏 ×{(1 / runner.laneCooldownMul).toFixed(2)}
                          </span>
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          <section aria-label="路線主題">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-100">路線主題與夜間調度區</h3>
              <span className="text-[10px] font-mono text-cyan-300/75 uppercase">ROUTE SECTORS</span>
            </div>
            <ul className="space-y-2">
              {THEMES.map((theme) => {
                const unlocked = meta.unlockedThemes.includes(theme.id);
                const selected = meta.selectedThemeId === theme.id;
                return (
                  <li key={theme.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (unlocked) onSelectTheme(theme.id);
                        else onBuyTheme(theme.id);
                      }}
                      className="flex min-h-14 w-full flex-col rounded-xl border border-white/10 bg-slate-900/55 px-3 py-2.5 text-left transition-colors hover:border-white/25 cursor-pointer"
                      style={
                        selected
                          ? {
                              borderColor: theme.palette.accent,
                              background: 'rgba(10, 22, 32, 0.8)',
                            }
                          : undefined
                      }
                    >
                      <span className="flex w-full items-center justify-between gap-2">
                        <span className="flex items-center gap-2 min-w-0">
                          <span className="flex items-center gap-1 shrink-0" aria-hidden="true">
                            <span
                              className="h-3 w-3 rounded-sm border border-white/20"
                              style={{ background: theme.palette.ballastMid }}
                            />
                            <span
                              className="h-3 w-3 rounded-sm border border-white/20"
                              style={{ background: theme.palette.accent }}
                            />
                            <span
                              className="h-3 w-3 rounded-sm border border-white/20"
                              style={{ background: theme.palette.hazard }}
                            />
                          </span>
                          <span className="text-sm font-bold text-slate-100 truncate">{theme.name}</span>
                        </span>
                        <span className="shrink-0 text-[11px] font-mono font-semibold text-slate-400">
                          {selected
                            ? '使用中'
                            : unlocked
                              ? '裝備'
                              : meta.bolts >= theme.cost
                                ? `${theme.cost} 螺栓`
                                : `需 ${theme.cost}`}
                        </span>
                      </span>
                      <span className="mt-1 text-[11px] leading-snug text-slate-400">{theme.blurb}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          <section aria-label="修飾規則">
            <h3 className="mb-2 text-sm font-bold text-slate-200">修飾規則</h3>
            <p className="mb-2 text-[11px] text-slate-500">
              以自由遊玩最佳距離解鎖；挑戰種子包不套用修飾。
            </p>
            <ul className="space-y-2">
              {MODIFIERS.map((mod) => {
                const unlocked = meta.unlockedModifiers.includes(mod.id);
                const equipped = meta.equippedModifiers.includes(mod.id);
                return (
                  <li key={mod.id}>
                    <button
                      type="button"
                      disabled={!unlocked}
                      onClick={() => unlocked && onToggleModifier(mod.id)}
                      className="flex min-h-14 w-full flex-col rounded-xl border border-white/10 bg-slate-900/50 px-3 py-2.5 text-left disabled:cursor-not-allowed disabled:opacity-45"
                      style={
                        equipped
                          ? {
                              borderColor: 'rgba(251,191,36,0.55)',
                              background: 'rgba(69,26,3,0.28)',
                            }
                          : undefined
                      }
                    >
                      <span className="flex w-full items-center justify-between gap-2">
                        <span className="text-sm font-bold text-slate-100">{mod.name}</span>
                        <span className="shrink-0 text-[11px] font-semibold text-slate-400">
                          {!unlocked
                            ? `距離 ${mod.unlockBestDistance.toLocaleString('zh-Hant')}`
                            : equipped
                              ? '已啟用'
                              : mod.equipCost > 0
                                ? `啟用（結算 −${mod.equipCost}）`
                                : '啟用'}
                        </span>
                      </span>
                      <span className="mt-1 text-[11px] leading-snug text-slate-400">{mod.blurb}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          <section aria-label="模式紀錄" className="pb-2">
            <h3 className="mb-2 text-sm font-bold text-slate-200">模式紀錄</h3>
            <div className="grid grid-cols-1 gap-2 text-[11px] text-slate-400 sm:grid-cols-3">
              <div className="rounded-lg border border-white/10 bg-slate-900/40 px-3 py-2">
                <div className="font-semibold text-slate-200">自由遊玩</div>
                <div>距離 {meta.free.bestDistance.toLocaleString('zh-Hant')}</div>
                <div>分數 {meta.free.bestScore.toLocaleString('zh-Hant')}</div>
                <div>場次 {meta.free.runs}</div>
              </div>
              <div className="rounded-lg border border-white/10 bg-slate-900/40 px-3 py-2">
                <div className="font-semibold text-slate-200">每日挑戰</div>
                {meta.daily.date ? (
                  <>
                    <div>{meta.daily.date}</div>
                    <div>距離 {meta.daily.bestDistance.toLocaleString('zh-Hant')}</div>
                    <div>分數 {meta.daily.bestScore.toLocaleString('zh-Hant')}</div>
                  </>
                ) : (
                  <div>尚無紀錄</div>
                )}
              </div>
              <div className="rounded-lg border border-white/10 bg-slate-900/40 px-3 py-2">
                <div className="font-semibold text-slate-200">挑戰包</div>
                <div>距離 {meta.challenge.bestDistance.toLocaleString('zh-Hant')}</div>
                <div>分數 {meta.challenge.bestScore.toLocaleString('zh-Hant')}</div>
                <div>場次 {meta.challenge.runs}</div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
