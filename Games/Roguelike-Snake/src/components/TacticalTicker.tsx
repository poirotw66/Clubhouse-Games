import { BookOpen, Zap } from 'lucide-react';
import type { RiskLevel } from '../game/radar';

type Props = {
  score: number;
  energy: number;
  objective: string;
  riskLevel: RiskLevel;
  onOpenDossier: () => void;
};

export function TacticalTicker({ score, energy, objective, riskLevel, onOpenDossier }: Props) {
  return (
    <div className="flex items-center justify-between gap-1 rounded-xl border border-slate-800 bg-slate-900/90 pl-3 text-xs">
      <span className="flex items-center gap-1 text-cyan-300" aria-label={'能量 ' + energy}>
        <Zap size={14} />{energy}
      </span>
      <span className="tabular-nums">{score} 分</span>
      <span className="text-emerald-200">{objective}</span>
      {riskLevel !== 'safe' && <span className="text-amber-300">{riskLevel === 'warning' ? '緊縮' : '死角'}</span>}
      <button type="button" onClick={onOpenDossier} className="flex min-h-11 items-center gap-1 rounded-lg bg-slate-800 px-2">
        <BookOpen size={14} className="text-amber-300" />情報
      </button>
    </div>
  );
}
