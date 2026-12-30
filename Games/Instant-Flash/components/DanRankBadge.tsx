import React from 'react';
import type { DanRankStatus } from '../danRank';
import { Award, ChevronRight } from 'lucide-react';

interface DanRankBadgeProps {
  status: DanRankStatus;
  compact?: boolean;
  onOpenLadder?: () => void;
  className?: string;
}

export const DanRankBadge: React.FC<DanRankBadgeProps> = ({
  status,
  compact = false,
  onOpenLadder,
  className = '',
}) => {
  const { currentRank, nextRank, progressPercent } = status;

  if (compact) {
    return (
      <div
        className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border bg-[#16100d]/90 text-xs font-display shadow-lg backdrop-blur-sm ${className}`}
        style={{ borderColor: `${currentRank.accent}77` }}
      >
        <span className="hanko-seal px-1.5 py-0.5 rounded-[3px] text-[10px]">
          {currentRank.badge}
        </span>
        <span className="font-bold text-amber-50 tracking-wider">
          {currentRank.name}
        </span>
        <span className="text-[10px] text-amber-200/75 hidden sm:inline font-calligraphy">
          {currentRank.title}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`ukiyo-scroll-card rounded-xl p-3.5 backdrop-blur-md transition-all ${className}`}
      style={{
        borderColor: `${currentRank.accent}55`,
        boxShadow: `0 6px 24px -6px ${currentRank.glowColor}`,
      }}
    >
      <div className="flex items-center justify-between pb-2 mb-2 border-b border-amber-500/20">
        <div className="flex items-center gap-1.5">
          <Award size={15} style={{ color: currentRank.accent }} />
          <span
            className="font-display text-xs font-bold tracking-widest uppercase"
            style={{ color: currentRank.accent }}
          >
            九段拔刀段位
          </span>
        </div>
        <span className="hanko-seal text-[10px] px-1.5 py-0.5 rounded-[3px]">
          {currentRank.badge}
        </span>
      </div>

      <div className="flex items-start justify-between gap-3 mb-2">
        <div>
          <div className="text-lg font-black font-calligraphy text-amber-50 tracking-wider">
            {currentRank.name}
          </div>
          <div className="text-xs text-stone-400 mt-0.5 font-display">
            心法境界：<span className="text-amber-100">{currentRank.title}</span>
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] text-stone-400 font-display">段位晉階</div>
          <div className="text-sm font-bold font-display text-amber-300">
            {currentRank.level} / 9
          </div>
        </div>
      </div>

      {/* Progress bar to next rank */}
      <div className="space-y-1 mb-2">
        <div className="flex justify-between text-[10px] text-stone-400 font-display">
          <span>{currentRank.name}</span>
          <span>{nextRank ? nextRank.name : '皆傳極意'}</span>
        </div>
        <div className="h-1.5 w-full bg-stone-900 rounded-full overflow-hidden border border-amber-500/15">
          <div
            className="h-full rounded-full transition-all duration-500 ease-out"
            style={{
              width: `${progressPercent}%`,
              backgroundColor: currentRank.accent,
            }}
          />
        </div>
      </div>

      {/* Next rank requirement hint */}
      {nextRank ? (
        <div className="text-[11px] text-stone-300 leading-snug bg-black/35 p-2 rounded border border-amber-500/15">
          <span className="text-amber-400 font-bold font-display">下段試煉：</span>
          {nextRank.requirement}
        </div>
      ) : (
        <div className="text-[11px] text-amber-200 leading-snug bg-amber-950/30 p-2 rounded border border-amber-500/35 font-calligraphy">
          已晉陞至皆傳最高境界！剎那一閃，人刀合一。
        </div>
      )}

      {onOpenLadder && (
        <button
          type="button"
          onClick={onOpenLadder}
          className="mt-2.5 w-full flex items-center justify-center gap-1 py-1.5 px-3 rounded bg-[#1d1510] hover:bg-[#2a1f18] text-amber-100 border border-amber-500/30 text-xs font-display transition-colors"
        >
          <span>查看天下劍豪對決錄</span>
          <ChevronRight size={13} />
        </button>
      )}
    </div>
  );
};
