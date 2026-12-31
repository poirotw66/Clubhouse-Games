import React from 'react';

interface ScoreBarProps {
  label: string;
  score: number;
  winScore: number;
  accent: 'gold' | 'vermillion';
}

const ScoreBar: React.FC<ScoreBarProps> = ({ label, score, winScore, accent }) => {
  const pct = Math.min(100, (score / winScore) * 100);
  const barClass =
    accent === 'gold'
      ? 'bg-gradient-to-r from-amber-500 via-gold to-gold-light shadow-[0_0_10px_rgba(234,179,8,0.5)]'
      : 'bg-gradient-to-r from-red-700 via-vermillion to-rose-400 shadow-[0_0_10px_rgba(220,38,38,0.5)]';

  return (
    <div className="w-full rounded-xl border border-gold/25 bg-black/28 px-2.5 py-1.5 backdrop-blur-sm">
      <div className="flex justify-between items-baseline gap-1.5 text-xs text-cream/80 mb-1.5">
        <span className="font-display font-semibold truncate">{label}</span>
        <span className="kk-num shrink-0 text-[11px] text-cream/65">
          <strong className="font-display text-lg font-bold text-gold-light leading-none">{score}</strong>
          <span className="mx-0.5">/</span>
          {winScore}
          <span className="ml-0.5 text-[10px]">文</span>
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-indigo-deep/90 overflow-hidden border border-gold/25">
        <div
          className={`h-full rounded-full transition-all duration-500 ${barClass}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};

interface MatchScoreboardProps {
  playerLabel: string;
  botLabel: string;
  playerScore: number;
  botScore: number;
  winScore: number;
  wins?: number;
  losses?: number;
  winStreak?: number;
}

export const MatchScoreboard: React.FC<MatchScoreboardProps> = ({
  playerLabel,
  botLabel,
  playerScore,
  botScore,
  winScore,
  wins,
  losses,
  winStreak,
}) => (
  <div className="flex flex-col gap-1.5 w-full max-w-sm">
    <div className="grid grid-cols-2 gap-2.5 w-full">
      <ScoreBar label={botLabel} score={botScore} winScore={winScore} accent="gold" />
      <ScoreBar label={playerLabel} score={playerScore} winScore={winScore} accent="vermillion" />
    </div>
    {wins !== undefined && losses !== undefined && (
      <p className="kk-num text-[11px] text-cream/70 text-center tracking-wide">
        戰績 <span className="text-cream font-semibold">{wins}</span>勝{' '}
        <span className="text-cream font-semibold">{losses}</span>敗
        {winStreak !== undefined && winStreak > 0 ? (
          <span className="ml-1.5 inline-flex items-center rounded-full border border-gold/40 bg-gold/15 px-1.5 py-0.2 text-[10px] font-bold text-gold-light">
            連勝 {winStreak}
          </span>
        ) : null}
      </p>
    )}
  </div>
);
