import { motion } from 'motion/react';
import { calibrationHint, distanceComponents, scoreBandLabel, scoreEmoji } from '../score.mjs';
import type { Color } from '../types';
import { ColorComparison } from './ColorComparison';
import { MatchParticles } from './MatchParticles';

function DiffBar({
  label,
  value,
  impact,
  unit,
}: {
  label: string;
  value: number;
  impact: number;
  unit: string;
}) {
  const pct = Math.min(100, impact * 100);
  const good = pct < 20;
  return (
    <div className="space-y-1.5">
      <div className="flex justify-between text-xs">
        <span className="text-[var(--color-muted)]">{label}</span>
        <span className="font-mono tabular-nums">
          Δ{value}
          {unit}
        </span>
      </div>
      <div className="h-2 rounded-full bg-white/10 overflow-hidden">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className={`h-full rounded-full ${good ? 'bg-emerald-400' : pct < 45 ? 'bg-amber-400' : 'bg-rose-400'}`}
        />
      </div>
    </div>
  );
}

export function FeedbackReveal({
  target,
  guess,
  score,
  colorBlind,
  onPractice,
  onContinue,
  continueLabel = '繼續',
}: {
  target: Color;
  guess: Color;
  score: number;
  colorBlind?: boolean;
  onPractice: () => void;
  onContinue: () => void;
  continueLabel?: string;
}) {
  const d = distanceComponents(target, guess);
  const great = score >= 850;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      className="feedback-sheet max-w-md w-full relative"
    >
      {great && <MatchParticles />}
      <div className="text-center space-y-2">
        <p className="kicker">回合回饋</p>
        <p className="brand-mark text-5xl tabular-nums">
          {scoreEmoji(score)} {score}
        </p>
        <p className="text-[var(--color-muted)] text-sm">{scoreBandLabel(score)}</p>
      </div>

      <div className="feedback-sample">
        <ColorComparison target={target} guess={guess} colorBlind={colorBlind} />
      </div>

      <div className="feedback-metrics">
        <p className="calibration-cue">
          {calibrationHint(target, guess).text}
        </p>
        <DiffBar label="色相差" value={Math.round(d.hueDeg)} impact={d.effectiveHueNorm} unit="°" />
        <DiffBar label="飽和差" value={Math.round(d.satPct)} impact={d.effectiveSatNorm} unit="%" />
        <DiffBar label="明度差" value={Math.round(d.lightPct)} impact={d.lightNorm} unit="%" />
      </div>

      <div className="feedback-actions">
        <button type="button" onClick={onPractice} className="btn-secondary w-full">重調這一色</button>
        <button type="button" onClick={onContinue} className="btn-primary w-full">
          {continueLabel}
        </button>
      </div>
    </motion.div>
  );
}
