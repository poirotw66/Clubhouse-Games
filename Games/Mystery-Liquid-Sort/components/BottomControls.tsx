import React from 'react';
import { RotateCcw, Shuffle, Plus, Eye, Lightbulb, RefreshCw } from 'lucide-react';
import { COST_ADD_BOTTLE, COST_HINT, COST_REVEAL, COST_SHUFFLE, COST_UNDO } from '../constants';

interface BottomControlsProps {
  onShuffle: () => void;
  onUndo: () => void;
  onAddBottle: () => void;
  onReveal: () => void;
  hintAvailable: boolean;
  onHint: () => void;
  onRestart?: () => void;
  coins?: number;
}

const ControlButton: React.FC<{
  onClick: () => void;
  icon: React.ReactNode;
  accentClass: string;
  cost: number | null;
  label: string;
  shortLabel: string;
  affordable?: boolean;
}> = ({ onClick, icon, accentClass, cost, label, shortLabel, affordable = true }) => (
  <div className="flex flex-col items-center gap-1 group min-w-0">
    <button
      type="button"
      onClick={onClick}
      className={`
        relative touch-target w-11 h-11 md:w-13 md:h-13 rounded-2xl flex items-center justify-center text-white
        border transition-all duration-150 ease-out touch-active
        active:scale-95 hover:-translate-y-0.5 hover:brightness-110
        ${accentClass}
        ${affordable ? '' : 'opacity-65'}
      `}
      aria-label={label}
      title={label}
    >
      <div className="drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)] relative z-10">{icon}</div>
      {/* Specular crystal top sheen */}
      <div className="absolute inset-x-1 top-0.5 h-[42%] bg-gradient-to-b from-white/25 to-transparent rounded-t-xl pointer-events-none" />
    </button>

    {/* Label + Cost micro-pill */}
    <div className="flex flex-col items-center leading-none gap-0.5">
      <span className="text-[9px] md:text-[10px] font-bold text-slate-200/85 tracking-wide">
        {shortLabel}
      </span>
      {cost !== null ? (
        <div className="bg-black/50 backdrop-blur-sm px-1.5 py-0.5 rounded-full flex items-center gap-1 border border-amber-300/20">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              cost === 0
                ? 'bg-emerald-400 shadow-[0_0_6px_#34d399]'
                : 'bg-amber-300 shadow-[0_0_6px_#fcd34d]'
            }`}
          />
          <span
            className={`text-[9px] font-black tabular-nums ${
              cost === 0 ? 'text-emerald-200' : 'text-amber-100'
            }`}
          >
            {cost === 0 ? '免費' : cost}
          </span>
        </div>
      ) : (
        <div className="bg-black/40 px-1.5 py-0.5 rounded-full border border-white/10">
          <span className="text-[9px] font-bold text-slate-300/80">本關</span>
        </div>
      )}
    </div>
  </div>
);

export const BottomControls: React.FC<BottomControlsProps> = ({
  onShuffle,
  onUndo,
  onAddBottle,
  onReveal,
  hintAvailable,
  onHint,
  onRestart,
  coins = Infinity,
}) => {
  const hintCost = hintAvailable ? 0 : COST_HINT;

  return (
    <div className="w-full px-2 md:px-4 pb-3 md:pb-5 pt-2 flex justify-between items-center max-w-lg mx-auto safe-bottom safe-left safe-right">
      {/* Arcane Obsidian & Molten-Gold Glass Tool Dock */}
      <div className="w-full mls-glass-card rounded-2xl md:rounded-3xl px-2 md:px-4 py-2.5 flex justify-around items-center gap-1 relative overflow-hidden">
        {/* Subtle molten-gold top filament */}
        <div
          className="absolute inset-x-6 top-0 h-[1px] bg-gradient-to-r from-transparent via-amber-300/60 to-transparent pointer-events-none"
          aria-hidden
        />

        <ControlButton
          onClick={onUndo}
          icon={<RotateCcw size={20} strokeWidth={2.4} />}
          accentClass="bg-gradient-to-br from-amber-500/85 to-orange-600/90 border-amber-200/45 shadow-[0_6px_18px_rgba(245,158,11,0.3)]"
          cost={COST_UNDO}
          label="復原上一步"
          shortLabel="復原"
          affordable={coins >= COST_UNDO}
        />
        <ControlButton
          onClick={onHint}
          icon={<Lightbulb size={20} strokeWidth={2.4} />}
          accentClass="bg-gradient-to-br from-cyan-500/85 to-sky-700/90 border-cyan-200/50 shadow-[0_6px_18px_rgba(56,189,248,0.32)]"
          cost={hintCost}
          label="奧術提示"
          shortLabel="提示"
          affordable={coins >= hintCost}
        />
        <ControlButton
          onClick={onAddBottle}
          icon={<Plus size={24} strokeWidth={2.8} />}
          accentClass="bg-gradient-to-br from-emerald-500/85 to-teal-700/90 border-emerald-200/45 shadow-[0_6px_18px_rgba(16,185,129,0.3)]"
          cost={COST_ADD_BOTTLE}
          label="新增空試管"
          shortLabel="加管"
          affordable={coins >= COST_ADD_BOTTLE}
        />
        <ControlButton
          onClick={onShuffle}
          icon={<Shuffle size={20} strokeWidth={2.4} />}
          accentClass="bg-gradient-to-br from-indigo-500/85 to-blue-700/90 border-indigo-200/45 shadow-[0_6px_18px_rgba(99,102,241,0.3)]"
          cost={COST_SHUFFLE}
          label="秘儀重排"
          shortLabel="洗牌"
          affordable={coins >= COST_SHUFFLE}
        />
        <ControlButton
          onClick={onReveal}
          icon={<Eye size={20} strokeWidth={2.4} />}
          accentClass="bg-gradient-to-br from-purple-500/85 to-fuchsia-700/90 border-purple-200/45 shadow-[0_6px_18px_rgba(168,85,247,0.32)]"
          cost={COST_REVEAL}
          label="洞察隱藏層"
          shortLabel="揭開"
          affordable={coins >= COST_REVEAL}
        />
        {onRestart && (
          <ControlButton
            onClick={onRestart}
            icon={<RefreshCw size={19} strokeWidth={2.4} />}
            accentClass="bg-gradient-to-br from-slate-700/90 to-slate-900/95 border-rose-300/35 shadow-[0_6px_16px_rgba(0,0,0,0.45)]"
            cost={null}
            label="重新開始本關"
            shortLabel="重開"
          />
        )}
      </div>
    </div>
  );
};
