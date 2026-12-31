import React from 'react';
import { DAILY_HANDS } from '../game/daily';
import { computeMatchMvp, isSeriesMode } from '../game/match';
import type { HandReview } from '../game/review';
import type { MatchMvp, MatchState } from '../game/types';
import { HUMAN } from '../game/types';
import { MilestoneBadges, type MilestoneId } from './MilestoneBadges';

const SEAT_NAMES = ['你', '對家甲', '對家乙', '對家丙'];

interface Props {
  review: HandReview;
  match: MatchState;
  matchOver: boolean;
  onContinue: () => void;
  onSetup: () => void;
  shareLabel?: string | null;
  onShare?: (() => void) | null;
  seatNames?: string[];
  earnedMilestones?: ReadonlySet<MilestoneId>;
}

export function HandReviewPanel({
  review,
  match,
  matchOver,
  onContinue,
  onSetup,
  shareLabel,
  onShare,
  seatNames = SEAT_NAMES,
  earnedMilestones,
}: Props): React.ReactElement {
  const series = isSeriesMode(match.config.mode);
  const daily = match.config.mode === 'daily';
  const wonHand = review.winners.length === 1 && review.winners[0] === HUMAN;
  const drewHand = review.winners.includes(HUMAN) && review.winners.length > 1;
  const wonMatch = matchOver && match.winner === HUMAN;
  const mvp = matchOver && series ? computeMatchMvp(match) : null;

  const title = !series
    ? '單局結束'
    : daily && matchOver
      ? '每日牌桌結束'
      : matchOver
        ? '系列賽結束'
        : '本局複盤';

  const headline = !series
    ? wonHand
      ? '你贏了'
      : drewHand
        ? '平手'
        : `${seatNames[review.winners[0] ?? 0]}贏了`
    : matchOver
      ? wonMatch
        ? daily
          ? '今日牌桌獲勝'
          : '系列賽獲勝'
        : `${seatNames[match.winner ?? 0]}拿下${daily ? '今日牌桌' : '系列賽'}`
      : wonHand
        ? '你贏了這一局'
        : drewHand
          ? '本局平手'
          : `${seatNames[review.winners[0] ?? 0]}贏了這一局`;

  const continueLabel = !series
    ? '再打一局'
    : matchOver
      ? daily
        ? '再挑戰今日'
        : match.config.ladderOpponentId
          ? '再挑戰'
          : '再打一場系列賽'
      : '下一圈';

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="pr-review-panel pr-parlor-glass-crimson w-full max-w-md rounded-3xl p-5 sm:p-6 max-h-[90vh] overflow-y-auto">
        <p className="text-center text-xs font-bold tracking-[0.25em] text-amber-300/90">
          {title}
        </p>
        <h2
          className={`mt-1 text-center text-2xl font-black ${
            matchOver && series
              ? wonMatch
                ? 'text-emerald-300'
                : 'text-rose-300'
              : wonHand
                ? 'text-emerald-300'
                : drewHand
                  ? 'text-amber-300'
                  : 'text-rose-300'
          }`}
        >
          {headline}
        </h2>
        <p className="mt-1 text-center font-mono text-3xl font-black tabular-nums text-amber-200 drop-shadow-[0_2px_12px_rgba(251,191,36,0.45)]">
          {review.highlight}
        </p>
        <p className="mt-1 text-center text-xs text-amber-100/65 tabular-nums">
          {series ? (
            <>
              累計籌碼 {match.balances[HUMAN] >= 0 ? '+' : ''}
              {match.balances[HUMAN]}
              {match.config.mode === 'hands'
                ? ` · 已打 ${match.history.length}/${match.config.hands} 圈`
                : match.config.mode === 'daily'
                  ? ` · 已打 ${match.history.length}/${DAILY_HANDS} 圈`
                  : ` · 目標 ${match.config.target}`}
              {` · 標準分 ${review.par}`}
            </>
          ) : (
            <>本局籌碼 {review.highlight} · 標準分 {review.par}</>
          )}
        </p>

        <dl className="mt-4 grid gap-1.5 text-sm">
          {review.scores.map((points, seat) => (
            <div
              key={seat}
              className={`flex justify-between rounded-xl border px-3.5 py-2 ${
                seat === HUMAN
                  ? 'border-amber-400/35 bg-emerald-950/55'
                  : 'border-amber-200/12 bg-stone-950/55'
              }`}
            >
              <dt className="text-amber-100/80 font-medium">
                {seatNames[seat] ?? SEAT_NAMES[seat]}
                {review.winners.includes(seat) ? ' ★' : ''}
                {points > review.par ? (
                  <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 font-bold">
                    合格
                  </span>
                ) : null}
              </dt>
              <dd className="font-mono font-semibold tabular-nums text-amber-50">
                {points}
                <span
                  className={`ml-2 text-xs font-bold ${
                    review.deltas[seat] > 0
                      ? 'text-emerald-300'
                      : review.deltas[seat] < 0
                        ? 'text-rose-300'
                        : 'text-stone-400'
                  }`}
                >
                  {review.deltas[seat] > 0 ? '+' : ''}
                  {review.deltas[seat]}
                </span>
              </dd>
            </div>
          ))}
        </dl>

        {mvp && <MvpBlock mvp={mvp} seatNames={seatNames} />}

        {earnedMilestones && earnedMilestones.size > 0 && (
          <div className="mt-4">
            <MilestoneBadges
              earned={earnedMilestones}
              variant="compact"
              heading="本局點亮徽章"
            />
          </div>
        )}

        <ul className="mt-4 space-y-2">
          {review.lessons.map((lesson) => (
            <li
              key={lesson.title}
              className="rounded-xl border border-emerald-400/20 bg-emerald-950/45 px-3.5 py-2.5 text-left"
            >
              <p className="text-sm font-bold text-amber-200">{lesson.title}</p>
              <p className="text-xs leading-relaxed text-amber-50/75 mt-0.5">{lesson.detail}</p>
            </li>
          ))}
        </ul>

        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={onContinue}
            className="min-h-[48px] w-full rounded-xl bg-gradient-to-r from-rose-700 via-rose-600 to-amber-600 hover:from-rose-600 hover:to-amber-500 border border-amber-300/40 px-6 py-3 font-black text-amber-50 shadow-lg touch-manipulation transition-all"
          >
            {continueLabel}
          </button>
          {onShare && (
            <button
              type="button"
              onClick={onShare}
              className="min-h-[44px] w-full rounded-xl border border-amber-400/40 bg-amber-500/15 px-6 py-3 font-semibold text-amber-100 touch-manipulation hover:bg-amber-500/25 transition-colors"
            >
              {shareLabel ?? '複製分享'}
            </button>
          )}
          <button
            type="button"
            onClick={onSetup}
            className="min-h-[44px] w-full rounded-xl border border-amber-200/20 bg-stone-950/45 px-6 py-3 font-semibold text-amber-100/85 touch-manipulation hover:bg-stone-900/70 transition-colors"
          >
            設定
          </button>
        </div>
      </div>
    </div>
  );
}

function MvpBlock({
  mvp,
  seatNames = SEAT_NAMES,
}: {
  mvp: MatchMvp;
  seatNames?: string[];
}): React.ReactElement {
  const rows: { label: string; seat: number; value: string }[] = [
    {
      label: '最多紅點',
      seat: mvp.mostPointsSeat,
      value: `${mvp.mostPointsTotal} 分`,
    },
    {
      label: '單局最高',
      seat: mvp.bestHandSeat,
      value: `${mvp.bestHandScore} 分（第 ${mvp.bestHandIndex + 1} 圈）`,
    },
    {
      label: '籌碼王',
      seat: mvp.chipLeaderSeat,
      value: `${mvp.chipLeaderTotal >= 0 ? '+' : ''}${mvp.chipLeaderTotal}`,
    },
  ];

  return (
    <section
      className="mt-4 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3.5 py-3"
      aria-label="MVP 統計"
    >
      <p className="text-center text-[11px] font-bold tracking-[0.2em] text-amber-200/90">
        MVP 統計
      </p>
      <ul className="mt-2 space-y-1.5">
        {rows.map((row) => (
          <li
            key={row.label}
            className="flex items-baseline justify-between gap-2 text-sm"
          >
            <span className="text-amber-100/75">{row.label}</span>
            <span className="text-right font-semibold text-amber-50">
              {seatNames[row.seat] ?? SEAT_NAMES[row.seat]}
              <span className="ml-2 font-mono text-xs font-normal tabular-nums text-amber-200/75">
                {row.value}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
