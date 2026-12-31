import React, { useMemo } from 'react';
import type { YakuId } from '../types';
import { resolvePublicAsset } from '../assetUrl';
import {
  ALL_YAKU_IDS,
  YAKU_CATALOG,
  isYakuUnlocked,
  unlockedCount,
  type YakuCodexState,
} from '../utils/yakuCodex';

const YAKU_BANNER_IDS = new Set([
  'gokou',
  'shikou',
  'ame_shikou',
  'sankou',
  'ino_shika_cho',
  'hanami_zake',
  'tsukimi_zake',
  'akatan',
  'aotan',
]);

const YAKU_ACCENT: Record<YakuId, string> = {
  gokou: 'border-gold/70 bg-gradient-to-br from-gold/16 to-amber-500/8',
  shikou: 'border-gold/65 bg-gradient-to-br from-gold/14 to-amber-500/6',
  ame_shikou: 'border-gold/60 bg-gold/10',
  sankou: 'border-gold/55 bg-gold/10',
  ino_shika_cho: 'border-emerald-400/55 bg-emerald-500/10',
  tsukimi_zake: 'border-sky-400/55 bg-sky-500/10',
  hanami_zake: 'border-pink-400/55 bg-pink-500/10',
  tane: 'border-emerald-400/50 bg-emerald-500/10',
  akatan: 'border-vermillion/65 bg-vermillion/12',
  aotan: 'border-blue-400/55 bg-blue-500/10',
  tanzaku: 'border-vermillion-light/55 bg-vermillion/10',
  kasu: 'border-gold/30 bg-cream/6',
};

interface YakuCodexModalProps {
  codex: YakuCodexState;
  onClose: () => void;
}

export const YakuCodexModal: React.FC<YakuCodexModalProps> = ({ codex, onClose }) => {
  const unlocked = useMemo(() => unlockedCount(codex), [codex]);

  return (
    <div
      className="fixed inset-0 bg-indigo-deep/85 backdrop-blur-md flex items-center justify-center z-50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="koi-koi-codex-title"
      onClick={onClose}
    >
      <div
        className="wafu-modal rounded-2xl p-5 sm:p-7 max-w-xl w-full max-h-[86vh] overflow-y-auto relative"
        onClick={e => e.stopPropagation()}
      >
        <div className="corner-ornament corner-ornament-tl" />
        <div className="corner-ornament corner-ornament-tr" />
        <div className="corner-ornament corner-ornament-bl" />
        <div className="corner-ornament corner-ornament-br" />

        <div className="flex items-center justify-between gap-3 mb-2">
          <h2 id="koi-koi-codex-title" className="font-display text-2xl font-bold text-gold-light tracking-wide">
            役種圖鑑
          </h2>
          <p className="kk-num text-xs text-gold-light font-semibold shrink-0 px-2.5 py-1 rounded-full border border-gold/40 bg-gold/12">
            已收集 {unlocked} / {ALL_YAKU_IDS.length}
          </p>
        </div>
        <p className="text-sm text-cream/65 mb-4">
          完成過的役會解鎖紀錄；未見過的只顯示剪影與提示。
        </p>
        <div className="sakura-divider mb-5" />

        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
          {ALL_YAKU_IDS.map(id => {
            const meta = YAKU_CATALOG[id];
            const entry = codex.entries[id];
            const unlockedEntry = isYakuUnlocked(codex, id);

            return (
              <li
                key={id}
                className={`rounded-xl border px-3.5 py-3 min-h-[92px] ${
                  unlockedEntry ? YAKU_ACCENT[id] : 'border-gold/15 bg-indigo-deep/55'
                }`}
              >
                {unlockedEntry && entry ? (
                  <>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <p className="font-display text-sm font-bold text-cream">{meta.name}</p>
                      <span className="kk-num text-[10px] font-bold text-gold-light shrink-0 px-1.5 py-0.5 rounded bg-black/30 border border-gold/30">
                        {meta.pointsBlurb}
                      </span>
                    </div>
                    {YAKU_BANNER_IDS.has(id) && (
                      <div className="w-full h-14 rounded-lg overflow-hidden my-1.5 border border-gold/50 shadow-sm relative">
                        <img
                          src={resolvePublicAsset(`textures/yaku/${id}.jpg`)}
                          alt={meta.name}
                          className="w-full h-full object-cover"
                          loading="lazy"
                        />
                      </div>
                    )}
                    <p className="text-[11px] text-cream/70 leading-snug mb-1.5">{meta.hint}</p>
                    <p className="kk-num text-[10px] text-cream/50 space-x-2">
                      <span>首成 {entry.firstCompletedAt}</span>
                      <span>·</span>
                      <span>×{entry.timesAchieved}</span>
                      <span>·</span>
                      <span>最佳 {entry.bestHandScore} 文</span>
                    </p>
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <p className="font-display text-sm text-cream/35 tracking-widest">？？？</p>
                      <span className="text-[10px] text-cream/35">未解鎖</span>
                    </div>
                    <div
                      className="h-6 w-24 rounded bg-cream/10 mb-2 yaku-silhouette"
                      aria-hidden
                    />
                    <p className="text-[11px] text-cream/45 leading-snug">{meta.hint}</p>
                  </>
                )}
              </li>
            );
          })}
        </ul>

        <button
          type="button"
          onClick={onClose}
          className="wafu-btn-gold w-full py-3 min-h-[44px] rounded-xl touch-manipulation cursor-pointer"
        >
          關閉
        </button>
      </div>
    </div>
  );
};
