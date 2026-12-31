import React from 'react';
import type { MomentumMetrics } from '../game/tactics';

interface Props {
  metrics: MomentumMetrics;
  myScore: number;
  par: number;
  compact?: boolean;
}

export function ScoreOscilloscope({
  metrics,
  par,
  compact = false,
}: Props): React.ReactElement {
  const {
    trend,
    trendLabel,
    winProbability,
    doubleScoreTarget,
    doubleScoreRemaining,
    hasDoubleScoreAchieved,
    zeroScoreAlert,
    points,
  } = metrics;

  const pathD = points.reduce((acc, pt, idx) => {
    if (idx === 0) return `M ${pt.x} ${pt.y}`;
    const prev = points[idx - 1];
    const cpX1 = prev.x + (pt.x - prev.x) / 2;
    const cpX2 = prev.x + (pt.x - prev.x) / 2;
    return `${acc} C ${cpX1} ${prev.y}, ${cpX2} ${pt.y}, ${pt.x} ${pt.y}`;
  }, '');

  const currentPoint = points[points.length - 1] ?? { x: 100, y: 50 };

  const strokeColor =
    trend === 'surging'
      ? '#34d399'
      : trend === 'steady'
        ? '#fbbf24'
        : '#fb7185';

  if (compact) {
    return (
      <div className="pr-parlor-glass flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-xs">
        <div className="flex items-center gap-1.5">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-400" />
          </span>
          <span className="font-bold text-[11px] text-amber-100">心電儀</span>
          <span className="text-[10px] text-emerald-300 font-mono tabular-nums">勝率 {winProbability}%</span>
        </div>
        <div className="text-[10px] text-amber-300 font-bold tabular-nums">
          {hasDoubleScoreAchieved ? '👑 雙倍壓制' : `倍額差 ${doubleScoreRemaining}分`}
        </div>
      </div>
    );
  }

  return (
    <div
      className="pr-parlor-glass rounded-2xl p-3 flex flex-col gap-2 relative overflow-hidden"
      aria-label="紅點勝負心電儀"
    >
      {/* Background lantern glow decoration */}
      <div
        className="absolute -right-8 -top-8 w-24 h-24 rounded-full blur-2xl pointer-events-none opacity-20"
        style={{ backgroundColor: strokeColor }}
      />

      {/* Header with Title and Trend Badge */}
      <div className="flex items-center justify-between pb-1.5 border-b border-amber-400/15">
        <div className="flex items-center gap-1.5">
          <span className="text-sm" role="img" aria-label="心電圖">⚡</span>
          <span className="text-xs font-black tracking-wide text-amber-100">勝負心電儀</span>
        </div>
        <span
          className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${
            trend === 'surging'
              ? 'bg-emerald-950/80 border-emerald-400/55 text-emerald-300'
              : trend === 'steady'
                ? 'bg-amber-950/80 border-amber-400/55 text-amber-200'
                : 'bg-rose-950/80 border-rose-500/60 text-rose-200'
          }`}
        >
          {trendLabel}
        </span>
      </div>

      {/* Oscilloscope Waveform Monitor */}
      <div className="relative w-full h-20 rounded-xl bg-stone-950/75 border border-amber-400/15 overflow-hidden pr-oscilloscope-grid">
        {/* Par reference line */}
        <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-amber-300/30 -translate-y-1/2 flex justify-between px-1.5 pointer-events-none">
          <span className="text-[8px] text-amber-300/65 font-mono -mt-3.5 tabular-nums">標準分線 ({par}分)</span>
          <span className="text-[8px] text-amber-300/65 font-mono -mt-3.5">均勢</span>
        </div>

        {/* Dynamic SVG Waveform */}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="w-full h-full relative z-10"
        >
          <defs>
            <linearGradient id="waveGlow" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.42" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.02" />
            </linearGradient>
            <filter id="neonBlur" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <path
            d={`${pathD} L 100 100 L 0 100 Z`}
            fill="url(#waveGlow)"
            className="transition-all duration-300"
          />

          <path
            d={pathD}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.5"
            strokeLinecap="round"
            filter="url(#neonBlur)"
            className="transition-all duration-300"
          />

          <circle
            cx={currentPoint.x}
            cy={currentPoint.y}
            r="3.5"
            fill="#ffffff"
            stroke={strokeColor}
            strokeWidth="2"
            className="animate-ping"
          />
          <circle
            cx={currentPoint.x}
            cy={currentPoint.y}
            r="3"
            fill="#ffffff"
            stroke={strokeColor}
            strokeWidth="1.5"
          />
        </svg>

        {/* Scanning beam overlay */}
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-amber-300/10 to-transparent pr-oscilloscope-scan pointer-events-none" />
      </div>

      {/* Real-time Leverage Projections */}
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-xl bg-stone-950/55 p-2 border border-amber-200/10">
          <div className="text-[10px] text-amber-100/55 font-medium">勝勢預估率</div>
          <div className="flex items-baseline gap-1 mt-0.5">
            <span
              className={`text-lg font-black font-mono tabular-nums ${
                winProbability >= 70
                  ? 'text-emerald-300'
                  : winProbability >= 40
                    ? 'text-amber-300'
                    : 'text-rose-300'
              }`}
            >
              {winProbability}%
            </span>
            <span className="text-[10px] text-amber-100/55">
              {winProbability >= 70 ? '優勢' : winProbability >= 40 ? '拉鋸' : '苦戰'}
            </span>
          </div>
        </div>

        <div className="rounded-xl bg-stone-950/55 p-2 border border-amber-200/10">
          <div className="text-[10px] text-amber-100/55 font-medium tabular-nums">雙倍壓制線 ({doubleScoreTarget}分)</div>
          <div className="flex items-baseline gap-1 mt-0.5">
            {hasDoubleScoreAchieved ? (
              <span className="text-sm font-black text-amber-300">👑 已達成！</span>
            ) : (
              <>
                <span className="text-base font-black text-amber-50 tabular-nums">
                  差 {doubleScoreRemaining}
                </span>
                <span className="text-[10px] text-amber-100/55">分</span>
              </>
            )}
          </div>
        </div>
      </div>

      {zeroScoreAlert && (
        <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-rose-950/80 border border-rose-500/45 text-[10px] text-rose-200 animate-pulse">
          <span>⚠️</span>
          <span>拼零分警戒：有對手尚未開胡，進入尾盤嚴防送分牌！</span>
        </div>
      )}
    </div>
  );
}
