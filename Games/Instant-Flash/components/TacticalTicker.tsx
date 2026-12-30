import React from 'react';
import type { DanRankStatus } from '../danRank';
import { Activity, BookOpen, Zap } from 'lucide-react';

interface TacticalTickerProps {
  danRank: DanRankStatus;
  bestReactionMs: number | null;
  combo: number;
  onPause: () => void;
  onToggleLeftWing?: () => void;
  onToggleRightWing?: () => void;
  onOpenLore?: () => void;
  className?: string;
}

export const TacticalTicker: React.FC<TacticalTickerProps> = ({
  danRank,
  bestReactionMs,
  combo,
  onPause,
  onToggleLeftWing,
  onToggleRightWing,
  onOpenLore,
  className = '',
}) => {
  return (
    <div
      className={`w-full bg-[#120d0a]/92 border-b border-amber-500/25 px-2 min-[641px]:pl-[250px] py-1.5 flex items-center justify-between text-xs font-display backdrop-blur-md z-30 select-none shadow-[0_4px_20px_rgba(0,0,0,0.45)] ${className}`}
    >
      <div className="flex items-center gap-3 overflow-hidden">
        {/* Dan Rank */}
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className="hanko-seal w-5 h-5 rounded-[3px] text-[10px]"
            aria-hidden="true"
          >
            段
          </span>
          <span className="font-bold text-amber-100 tracking-wide">
            {danRank.currentRank.name}
          </span>
        </div>

        {/* Reaction speed metric */}
        <div className="hidden sm:flex items-center gap-1 text-stone-400 shrink-0">
          <Zap size={13} className="text-amber-400" />
          <span>最速:</span>
          <span className="text-amber-200 font-bold tabular-nums">
            {bestReactionMs != null ? `${bestReactionMs}ms` : '—'}
          </span>
        </div>

        {/* Combo */}
        {combo > 0 && (
          <div className="hidden md:flex items-center gap-1 text-amber-300 shrink-0 px-2 py-0.5 rounded bg-amber-950/50 border border-amber-500/30">
            <span>連段:</span>
            <span className="font-bold tabular-nums text-amber-200">{combo}</span>
          </div>
        )}
      </div>

      {/* Drawer Toggle buttons for Mobile/Tablet & Lore Dossier */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onPause}
          className="min-h-[44px] px-2.5 rounded border border-amber-500/35 text-xs font-bold bg-[#1a130f] hover:bg-[#281d16] text-amber-100 transition-colors"
          aria-label="暫停遊戲"
        >
          暫停
        </button>
        {onOpenLore && (
          <button
            type="button"
            onClick={onOpenLore}
            className="flex items-center gap-1 min-h-[44px] px-2.5 py-1 rounded bg-red-950/70 border border-amber-500/45 text-amber-100 hover:bg-red-900/75 text-xs font-display font-bold transition-colors touch-manipulation"
            aria-label="由來與決策心法"
            title="由來與決策心法"
          >
            <span>📜</span>
            <span>由來</span>
          </button>
        )}
        {onToggleLeftWing && (
          <button
            type="button"
            onClick={onToggleLeftWing}
            className="flex items-center gap-1 px-2 py-1 min-h-[44px] rounded bg-[#18120e] border border-cyan-500/40 text-cyan-200 hover:bg-[#241b15] text-[11px] font-display transition-colors"
          >
            <Activity size={12} />
            <span className="hidden xs:inline">神經</span>光譜
          </button>
        )}
        {onToggleRightWing && (
          <button
            type="button"
            onClick={onToggleRightWing}
            className="flex items-center gap-1 px-2 py-1 min-h-[44px] rounded bg-[#18120e] border border-amber-500/40 text-amber-200 hover:bg-[#241b15] text-[11px] font-display transition-colors"
          >
            <BookOpen size={12} />
            <span className="hidden xs:inline">劍豪</span>心法
          </button>
        )}
      </div>
    </div>
  );
};
