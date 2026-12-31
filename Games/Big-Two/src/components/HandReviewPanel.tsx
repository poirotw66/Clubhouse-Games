import React from 'react';
import { publicAssetUrl } from '../artBackground';
import { sizeMultiplier } from '../game/engine';
import { computeMatchMvp, isSeriesMode } from '../game/match';
import { avatarForSeat, opponentById } from '../game/opponents';
import type { HandReview } from '../game/review';
import type { MatchMvp, MatchState } from '../game/types';
import { HUMAN } from '../game/types';

const SEAT_NAMES = ['你', '下家', '對家', '上家'];

interface Props {
  review: HandReview;
  match: MatchState;
  matchOver: boolean;
  onContinue: () => void;
  onSetup: () => void;
  shareLabel?: string | null;
  onShare?: (() => void) | null;
}

export function HandReviewPanel({
  review,
  match,
  matchOver,
  onContinue,
  onSetup,
  shareLabel,
  onShare,
}: Props): React.ReactElement {
  const single = match.config.mode === 'single';
  const daily = match.config.mode === 'daily';
  const series = isSeriesMode(match.config.mode);
  const wonHand = review.winner === HUMAN;
  const wonMatch = matchOver && match.winner === HUMAN;
  // Keep single-hand settlement short — MVP is a series wrap-up.
  const mvp = matchOver && series ? computeMatchMvp(match) : null;

  const ladderOpp = match.config.ladderOpponentId
    ? opponentById(match.config.ladderOpponentId)
    : null;
  const seatName = (seat: number): string =>
    ladderOpp && seat === 1 ? ladderOpp.name : SEAT_NAMES[seat] ?? `座位${seat}`;

  const title = single
    ? '單局結束'
    : daily && matchOver
      ? '每日牌桌結束'
      : matchOver
        ? '系列賽結束'
        : '本局複盤';

  const headline = single
    ? wonHand
      ? '你贏了'
      : `${seatName(review.winner)}贏了`
    : matchOver
      ? wonMatch
        ? daily
          ? '今日牌桌獲勝'
          : '系列賽獲勝'
        : `${seatName(match.winner ?? 0)}拿下${daily ? '今日牌桌' : '系列賽'}`
      : wonHand
        ? '你贏了這一局'
        : `${seatName(review.winner)}贏了這一局`;

  const continueLabel = single
    ? '再打一局'
    : matchOver
      ? daily
        ? '再挑戰今日'
        : match.config.ladderOpponentId
          ? '再挑戰'
          : '再打一場系列賽'
      : '下一局';

  // Podium ranking: series matchOver ranks by total balance; otherwise by round delta/remaining.
  const podiumEntries = [...review.scores]
    .map((entry) => {
      const roundDelta =
        review.deltas?.[entry.seat] ??
        (entry.seat === review.winner ? review.pot : -entry.penalty);
      const metric = matchOver && series ? match.balances[entry.seat] : roundDelta;
      return {
        seat: entry.seat,
        metric,
        remaining: entry.remaining,
        isWinner: matchOver && series ? entry.seat === match.winner : entry.seat === review.winner,
      };
    })
    .sort((a, b) => {
      if (a.isWinner !== b.isWinner) return a.isWinner ? -1 : 1;
      if (b.metric !== a.metric) return b.metric - a.metric;
      return a.remaining - b.remaining;
    });

  // Visual podium order: 2nd (left), 1st (center elevated), 3rd (right)
  const topThree = [podiumEntries[1], podiumEntries[0], podiumEntries[2]].filter(Boolean);

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#020a08]/82 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="bt-review-panel bt-glass-panel relative w-full max-w-md rounded-3xl p-5 sm:p-6 max-h-[90vh] overflow-y-auto">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-8 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-amber-300/80 to-transparent"
        />
        <div className="club-report" aria-hidden="true" />

        <p className="text-center text-[11px] font-bold tracking-[0.28em] text-amber-200/80 uppercase">
          VIP 結算頒獎台 · {title}
        </p>
        <h2
          className={`mt-1 text-center text-2xl font-black tracking-tight ${
            matchOver
              ? wonMatch
                ? 'text-emerald-300'
                : 'text-rose-300'
              : wonHand
                ? 'text-emerald-300'
                : 'text-rose-300'
          }`}
        >
          {headline}
        </h2>
        <p className="mt-1 text-center font-mono text-3xl font-black tabular-nums text-amber-200 drop-shadow-[0_2px_12px_rgba(235,190,92,0.35)]">
          {review.highlight}
        </p>
        <p className="mt-1 text-center text-xs tabular-nums text-emerald-100/65">
          {single ? (
            <>本局籌碼 {review.highlight}</>
          ) : (
            <>
              累計籌碼 {match.balances[HUMAN] >= 0 ? '+' : ''}
              {match.balances[HUMAN]}
              {match.config.mode === 'hands'
                ? ` · 已打 ${match.history.length}/${match.config.hands} 局`
                : match.config.mode === 'daily'
                  ? ` · 已打 ${match.history.length}/5 局`
                  : ` · 目標 ${match.config.target}`}
            </>
          )}
        </p>

        {/* VIP Settlement Podium (Top 3 Visual Crest) */}
        <div
          aria-label="頒獎台名次"
          className="mt-4 grid grid-cols-3 items-end gap-2 rounded-2xl border border-amber-300/20 bg-emerald-950/45 px-2.5 pt-4 pb-3"
        >
          {topThree.map((slot, visualIdx) => {
            const rank = visualIdx === 1 ? 1 : visualIdx === 0 ? 2 : 3;
            const avatar = avatarForSeat(slot.seat, match.config.ladderOpponentId);
            const isFirst = rank === 1;
            const pedestalHeight = isFirst ? 'pt-3 pb-2.5' : rank === 2 ? 'pt-2 pb-2' : 'pt-1.5 pb-1.5';
            return (
              <div
                key={slot.seat}
                className={`flex flex-col items-center text-center rounded-xl border px-1.5 ${pedestalHeight} ${
                  isFirst
                    ? 'border-amber-300/55 bg-gradient-to-b from-amber-400/20 via-amber-500/10 to-emerald-950/60 shadow-[0_8px_20px_rgba(0,0,0,0.38)] -mt-2'
                    : 'border-amber-200/15 bg-emerald-950/50'
                }`}
              >
                <div className="relative mb-1.5">
                  <div
                    className={`bt-gilded-ring ${isFirst ? 'w-12 h-12' : 'w-10 h-10'}`}
                    data-state={isFirst ? 'owner' : undefined}
                  >
                    <div className="w-full h-full rounded-full overflow-hidden bg-emerald-950">
                      <img
                        src={publicAssetUrl(avatar)}
                        alt={seatName(slot.seat)}
                        className="w-full h-full object-cover object-top"
                      />
                    </div>
                  </div>
                  <span
                    className={`absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full flex items-center justify-center text-[10px] font-black shadow ${
                      isFirst
                        ? 'bg-gradient-to-br from-amber-200 to-amber-500 text-[#1b1104]'
                        : rank === 2
                          ? 'bg-slate-200 text-slate-900'
                          : 'bg-amber-700/90 text-amber-100'
                    }`}
                  >
                    {isFirst ? '👑' : `#${rank}`}
                  </span>
                </div>
                <span className="text-[11px] font-bold text-amber-50 truncate max-w-full">
                  {seatName(slot.seat)}
                </span>
                <span
                  className={`mt-0.5 font-mono text-xs font-black tabular-nums ${
                    slot.metric > 0
                      ? 'text-emerald-300'
                      : slot.metric < 0
                        ? 'text-rose-300'
                        : 'text-emerald-100/70'
                  }`}
                >
                  {slot.metric > 0 ? `+${slot.metric}` : slot.metric}
                </span>
              </div>
            );
          })}
        </div>

        {/* Detailed 4-seat chip & card-penalty breakdown */}
        <dl className="mt-3.5 grid gap-1.5 text-sm">
          {review.scores.map((entry) => {
            const isDingDaActive = review.dingDaViolator != null;
            const isViolator = isDingDaActive && entry.seat === review.dingDaViolator;
            const isWinner = entry.seat === review.winner;
            const delta = review.deltas?.[entry.seat];
            return (
              <div
                key={entry.seat}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                  isViolator
                    ? 'border-rose-400/50 bg-rose-950/45'
                    : isWinner
                      ? 'border-amber-300/35 bg-amber-400/10'
                      : 'border-amber-200/10 bg-emerald-950/55'
                }`}
              >
                <dt className="flex items-center gap-1.5 text-emerald-100/85 font-semibold truncate">
                  <span>{seatName(entry.seat)}</span>
                  {isWinner && <span className="text-amber-300 text-xs">★</span>}
                  {isViolator && (
                    <span className="text-[10px] rounded-full bg-rose-500/25 border border-rose-400/40 px-1.5 py-0.5 text-rose-200 font-bold">
                      頂大包賠
                    </span>
                  )}
                </dt>
                <dd className="font-mono text-xs sm:text-sm font-semibold tabular-nums text-amber-50 shrink-0">
                  {isDingDaActive && delta !== undefined ? (
                    isWinner ? (
                      `+${delta}（勝）`
                    ) : isViolator ? (
                      `−${Math.abs(delta)}（包賠全場）`
                    ) : (
                      `0（免賠 · 原牌分 ${entry.penalty}）`
                    )
                  ) : (
                    <>
                      {entry.penalty}（剩 {entry.remaining}×
                      {sizeMultiplier(entry.remaining, match.config.rules.sizeLadder)}
                      {entry.deuces > 0 && match.config.rules.deuceDouble
                        ? `×${2 ** entry.deuces}`
                        : ''}
                      ）
                    </>
                  )}
                </dd>
              </div>
            );
          })}
        </dl>

        {mvp && <MvpBlock mvp={mvp} seatName={seatName} />}

        <ul className="mt-4 space-y-2">
          {review.lessons.map((lesson) => (
            <li
              key={lesson.title}
              className="rounded-xl border border-amber-300/18 bg-emerald-950/55 px-3.5 py-2.5 text-left"
            >
              <p className="text-sm font-bold text-amber-200">{lesson.title}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-emerald-100/70">{lesson.detail}</p>
            </li>
          ))}
        </ul>

        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={onContinue}
            className="bt-brass-btn min-h-[50px] w-full rounded-xl px-6 py-3 font-black tracking-wide touch-manipulation"
          >
            {continueLabel}
          </button>
          {onShare && (
            <button
              type="button"
              onClick={onShare}
              className="min-h-[46px] w-full rounded-xl border border-amber-300/40 bg-amber-400/12 px-6 py-3 font-semibold text-amber-100 touch-manipulation hover:bg-amber-400/20 transition-colors"
            >
              {shareLabel ?? '複製分享'}
            </button>
          )}
          <button
            type="button"
            onClick={onSetup}
            className="min-h-[46px] w-full rounded-xl border border-amber-200/20 bg-emerald-950/60 px-6 py-3 font-semibold text-emerald-100/85 touch-manipulation hover:bg-emerald-900/60 transition-colors"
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
  seatName,
}: {
  mvp: MatchMvp;
  seatName: (seat: number) => string;
}): React.ReactElement {
  const rows: { label: string; seat: number; value: string }[] = [
    {
      label: '最快出完',
      seat: mvp.fastestSeat,
      value: `${mvp.fastestPlays} 手`,
    },
    {
      label: '最多炸彈',
      seat: mvp.mostBombsSeat,
      value: `${mvp.mostBombsCount} 次`,
    },
    {
      label: '最大翻盤',
      seat: mvp.biggestComebackSeat,
      value: `+${mvp.biggestComebackDelta}`,
    },
    {
      label: '籌碼王',
      seat: mvp.chipLeaderSeat,
      value: `${mvp.chipLeaderTotal >= 0 ? '+' : ''}${mvp.chipLeaderTotal}`,
    },
  ];

  return (
    <section
      className="mt-4 rounded-2xl border border-amber-300/32 bg-gradient-to-br from-amber-400/14 via-emerald-950/55 to-amber-500/8 px-3.5 py-3"
      aria-label="MVP 統計"
    >
      <p className="text-center text-[11px] font-bold tracking-[0.24em] text-amber-200/90">
        ★ MVP 統計 ★
      </p>
      <ul className="mt-2.5 space-y-1.5">
        {rows.map((row) => (
          <li
            key={row.label}
            className="flex items-baseline justify-between gap-2 text-sm"
          >
            <span className="text-amber-100/75">{row.label}</span>
            <span className="text-right font-semibold text-amber-50">
              {seatName(row.seat)}
              <span className="ml-2 font-mono text-xs font-semibold tabular-nums text-amber-200/80">
                {row.value}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
