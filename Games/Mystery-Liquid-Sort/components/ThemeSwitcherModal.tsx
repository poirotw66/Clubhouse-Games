import React from 'react';
import { X, Check, Sparkles, Pin, Shuffle } from 'lucide-react';
import {
  SCENE_BACKGROUNDS,
  GRADIENT_BACKGROUNDS,
  resolveBackgroundUrl,
  type BackgroundConfig,
} from '../utils/backgrounds';

interface ThemeSwitcherModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentBackground: BackgroundConfig;
  isPinned: boolean;
  onSelectBackground: (bg: BackgroundConfig) => void;
  onTogglePinned: (pinned: boolean) => void;
}

export const ThemeSwitcherModal: React.FC<ThemeSwitcherModalProps> = ({
  isOpen,
  onClose,
  currentBackground,
  isPinned,
  onSelectBackground,
  onTogglePinned,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/75 backdrop-blur-md p-3 md:p-5 safe-top safe-bottom safe-left safe-right"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mls-theme-switcher-title"
      onClick={onClose}
    >
      <div
        className="mls-glass-panel w-full max-w-2xl rounded-3xl overflow-hidden flex flex-col max-h-[88vh] shadow-[0_24px_80px_rgba(0,0,0,0.75)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-amber-300/20 bg-gradient-to-r from-[#131730]/95 via-[#1c1538]/90 to-[#111b2e]/95 flex items-center justify-between gap-3 flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-300/25 via-cyan-400/20 to-purple-500/30 border border-amber-300/40 flex items-center justify-center shadow-[0_0_20px_rgba(245,196,81,0.2)] flex-shrink-0">
              <Sparkles className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h2
                id="mls-theme-switcher-title"
                className="text-lg md:text-xl font-black tracking-wide text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-yellow-100 to-cyan-200 truncate"
              >
                秘境工坊場景切換
              </h2>
              <p className="text-[11px] text-slate-300/75 truncate">
                9 大精繪光影場景・即時預覽並套用至實驗室
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="touch-target w-10 h-10 rounded-full bg-white/8 hover:bg-white/15 border border-white/15 flex items-center justify-center text-white/75 hover:text-white transition-all active:scale-95 flex-shrink-0"
            aria-label="關閉場景切換"
          >
            <X size={20} />
          </button>
        </div>

        {/* Mode toggle bar: Pin vs Auto-Cycle */}
        <div className="px-5 py-3 border-b border-white/10 bg-black/25 flex flex-wrap items-center justify-between gap-2 flex-shrink-0">
          <div className="text-xs text-slate-300/80 flex items-center gap-2">
            <span className="inline-block w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
            <span>
              目前：<strong className="text-amber-200 font-bold">{currentBackground.zhName ?? currentBackground.name}</strong>
            </span>
          </div>
          <div className="flex items-center gap-1.5 bg-black/40 p-1 rounded-xl border border-white/10">
            <button
              type="button"
              onClick={() => onTogglePinned(true)}
              className={`min-h-[36px] px-3 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-all ${
                isPinned
                  ? 'bg-gradient-to-r from-amber-400/25 to-yellow-500/20 text-amber-200 border border-amber-300/45 shadow-[0_0_12px_rgba(245,196,81,0.2)]'
                  : 'text-slate-300/70 hover:text-white border border-transparent'
              }`}
              aria-pressed={isPinned}
            >
              <Pin size={12} />
              <span>固定場景</span>
            </button>
            <button
              type="button"
              onClick={() => onTogglePinned(false)}
              className={`min-h-[36px] px-3 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-all ${
                !isPinned
                  ? 'bg-gradient-to-r from-cyan-500/25 to-indigo-500/25 text-cyan-200 border border-cyan-400/45 shadow-[0_0_12px_rgba(34,211,238,0.2)]'
                  : 'text-slate-300/70 hover:text-white border border-transparent'
              }`}
              aria-pressed={!isPinned}
            >
              <Shuffle size={12} />
              <span>隨關卡輪換</span>
            </button>
          </div>
        </div>

        {/* Scrollable Gallery */}
        <div className="p-4 md:p-5 overflow-y-auto flex-1 space-y-5 no-scrollbar">
          {/* 9 Illustrated Apothecary & World Scenes */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-black tracking-[0.18em] uppercase text-amber-300/90">
                精繪場景 GALLERY（9）
              </h3>
              <span className="text-[10px] text-cyan-200/70 font-mono tabular-nums">
                HD APOTHECARY SCENES
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {SCENE_BACKGROUNDS.map((bg) => {
                const selected = currentBackground.id === bg.id;
                const url = resolveBackgroundUrl(bg);
                return (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => onSelectBackground(bg)}
                    aria-pressed={selected}
                    className={`group relative rounded-2xl overflow-hidden text-left transition-all duration-200 active:scale-[0.98] touch-target ${
                      selected
                        ? 'ring-2 ring-amber-300 shadow-[0_0_24px_rgba(245,196,81,0.38)]'
                        : 'ring-1 ring-white/15 hover:ring-cyan-300/60 hover:shadow-[0_0_18px_rgba(56,189,248,0.22)]'
                    }`}
                  >
                    <div className="aspect-[16/10] w-full relative overflow-hidden bg-slate-950">
                      {url && (
                        <img
                          src={url}
                          alt={bg.zhName ?? bg.name}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-[#060814]/92 via-[#060814]/25 to-transparent" />
                      {selected && (
                        <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-gradient-to-br from-amber-300 to-yellow-500 text-slate-950 flex items-center justify-center shadow-[0_0_12px_rgba(250,204,21,0.7)]">
                          <Check size={14} strokeWidth={3} />
                        </div>
                      )}
                      <div className="absolute inset-x-2.5 bottom-2">
                        <div className="text-xs font-black text-white drop-shadow truncate">
                          {bg.zhName ?? bg.name}
                        </div>
                        <div className="text-[10px] text-slate-200/75 truncate">
                          {bg.subtitle ?? bg.name}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 12 Arcane Gradient Atmospheres */}
          <section>
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-xs font-black tracking-[0.18em] uppercase text-purple-300/85">
                奧術漸層氛圍（12）
              </h3>
              <span className="text-[10px] text-slate-400">極簡專注背景</span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {GRADIENT_BACKGROUNDS.map((bg) => {
                const selected = currentBackground.id === bg.id;
                return (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => onSelectBackground(bg)}
                    aria-pressed={selected}
                    className={`relative rounded-xl px-2.5 py-2.5 min-h-[44px] flex items-center gap-2 border transition-all active:scale-95 ${
                      selected
                        ? 'border-amber-300 bg-white/10 shadow-[0_0_14px_rgba(245,196,81,0.28)]'
                        : 'border-white/10 bg-white/5 hover:border-white/25'
                    }`}
                  >
                    <span
                      className="w-5 h-5 rounded-full flex-shrink-0 border border-white/30 shadow-inner"
                      style={{
                        background: bg.gradient
                          ? `linear-gradient(135deg, ${bg.gradient.from}, ${bg.accent ?? bg.gradient.to})`
                          : '#1e1b4b',
                      }}
                    />
                    <span className="text-[11px] font-bold text-white/90 truncate">
                      {bg.zhName ?? bg.name}
                    </span>
                    {selected && (
                      <Check size={12} className="ml-auto text-amber-300 flex-shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
