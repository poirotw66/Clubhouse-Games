import React from 'react';
import { Radar, Droplet, Layers, HelpCircle } from 'lucide-react';
import type { LabPuritySummary, StepRatingResult } from '../utils/cockpitMetrics.ts';

interface TacticalStripProps {
  purity: LabPuritySummary;
  legalMovesCount: number;
  bufferTubesCount: number;
  moves: number;
  parSteps: number;
  rating: StepRatingResult;
  onOpenLeftWing: () => void;
  onOpenRightWing: () => void;
  onOpenKeypadGuide: () => void;
}

export const TacticalStrip: React.FC<TacticalStripProps> = ({
  purity,
  legalMovesCount,
  bufferTubesCount,
  moves,
  parSteps,
  rating,
  onOpenLeftWing,
  onOpenRightWing,
  onOpenKeypadGuide,
}) => {
  const isDeadlock = legalMovesCount === 0;

  return (
    <div className="w-full flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-2xl mls-glass-card text-white mb-2 max-w-lg mx-auto">
      {/* Purity Badge & Modal Trigger */}
      <button
        type="button"
        onClick={onOpenLeftWing}
        className="flex items-center gap-1 px-2 py-1 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-[10px] font-bold text-cyan-200 transition-all active:scale-95 tabular-nums"
        title="開啟化學純度光譜儀"
      >
        <Droplet className="w-3 h-3 text-cyan-300 flex-shrink-0" />
        <span>純度 {purity.overallPurityPct}%</span>
      </button>

      {/* Legal Moves & Deadlock Radar Trigger */}
      <button
        type="button"
        onClick={onOpenRightWing}
        className={`
          flex items-center gap-1 px-2 py-1 rounded-xl border text-[10px] font-bold transition-all active:scale-95 tabular-nums
          ${
            isDeadlock
              ? 'bg-rose-500/30 border-rose-400 text-rose-100 animate-pulse shadow-[0_0_12px_rgba(244,63,94,0.4)]'
              : legalMovesCount <= 2
                ? 'bg-amber-500/20 border-amber-400/45 text-amber-200'
                : 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
          }
        `}
        title="開啟態勢雷達與通關錦囊"
      >
        <Radar className="w-3 h-3 flex-shrink-0" />
        <span>航道 {legalMovesCount}</span>
      </button>

      {/* Buffer Tubes indicator */}
      <div className="hidden sm:flex items-center gap-1 px-2 py-1 rounded-xl bg-black/35 border border-amber-300/20 text-[10px] font-bold text-amber-100/90 tabular-nums">
        <Layers className="w-3 h-3 text-amber-300" />
        <span>空管 {bufferTubesCount}</span>
      </div>

      {/* Steps rating pill */}
      <div
        className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-black/40 border border-white/10 text-[10px] font-mono tabular-nums"
        title={`目標基準 ${parSteps} 步`}
      >
        <span className="text-slate-300/80">{moves}/{parSteps}步</span>
        <span className={`px-1.5 py-0.2 rounded font-black text-[9px] ${rating.badgeClass}`}>
          {rating.rating}
        </span>
      </div>

      {/* Keypad Guide Button */}
      <button
        type="button"
        onClick={onOpenKeypadGuide}
        className="w-8 h-8 flex items-center justify-center rounded-xl bg-white/8 hover:bg-amber-300/15 border border-white/15 text-amber-200/80 hover:text-amber-200 active:scale-95 transition-all"
        title="鍵盤直選倒水說明"
        aria-label="鍵盤直選倒水說明"
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
