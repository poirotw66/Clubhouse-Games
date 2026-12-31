import React, { useEffect, useState } from 'react';
import { TouchButton } from '@clubhouse/shared/TouchButton';
import { haptic, particles, shake } from '@clubhouse/shared/juice';
import {
  ATTR_LABELS,
  POSITIONS,
  attrsForPosition,
  formatMoney,
  grade,
  gradeColor,
} from '../game/config';
import type { Achievement } from '../game/achievements';
import type { CareerChallenge } from '../game/challenges';
import { pitchInfo } from '../game/pitches';
import { traitById } from '../game/traits';
import type { GameState } from '../game/types';
import { sceneBackgroundStyle } from '../sceneBackground';
import { CareerTable } from './CareerTable';
import { ShareCard } from './ShareCard';

interface Props {
  state: GameState;
  unlocked: Achievement[];
  challenge?: CareerChallenge | null;
  challengeCleared?: boolean | null;
  onRestart: () => void;
  onSameSeed: () => void;
  onRetryChallenge?: () => void;
}

export function SummaryScreen({
  state,
  unlocked,
  challenge,
  challengeCleared,
  onRestart,
  onSameSeed,
  onRetryChallenge,
}: Props): React.ReactElement {
  const [copied, setCopied] = useState(false);
  const summary = state.summary;
  if (!summary) return <p className="p-8 text-slate-300">生涯資料遺失了。</p>;

  const isTwoWay = state.position === 'TW';
  const isPitcher = state.position === 'P';
  const positionLabel = POSITIONS.find((p) => p.id === state.position)?.label ?? '';
  const shareUrl = `${window.location.origin}${window.location.pathname}?seed=${encodeURIComponent(state.seedCode)}`;

  const copyShare = () => {
    const text = `${state.name}（${positionLabel}）｜${summary.verdict}｜種子碼 ${state.seedCode}\n${shareUrl}`;
    // clipboard is unavailable over plain http and in some in-app browsers, so
    // the seed stays visible on screen as the fallback.
    void navigator.clipboard?.writeText(text).then(
      () => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      },
      () => setCopied(false),
    );
  };

  const totals = summary.totals;

  useEffect(() => {
    if (summary.hofScore >= 1450 || challengeCleared) {
      shake(document.body, 0.65);
      haptic('win');
      particles('confetti');
    } else {
      shake(document.body, 0.25);
      haptic('success');
    }
  }, [summary.hofScore, challengeCleared]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (event.key === ' ' || event.key === 'Enter' || event.key === 'r' || event.key === 'R') {
        event.preventDefault();
        haptic('tap');
        if (challenge && onRetryChallenge) {
          onRetryChallenge();
        } else {
          onRestart();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [challenge, onRetryChallenge, onRestart]);

  return (
    <div className="bl-title-shell min-h-screen" style={sceneBackgroundStyle('over')}>
      <div className="mx-auto w-full max-w-3xl px-4 pb-16 pt-14">
      <header className="bl-title-hero mt-3 text-center">
        <p className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-500/10 px-3 py-0.5 text-[10px] font-black tracking-[0.26em] text-amber-300">
          CAREER OVER · 引退典禮
        </p>
        <div className="club-report" aria-hidden="true" />
        <h1 className="mt-3 text-3xl font-black tracking-tight text-slate-50 sm:text-4xl">
          {state.name}
          <span className="ml-2.5 text-base font-semibold text-slate-300">{positionLabel}</span>
        </h1>
        <p className="mt-3 text-2xl font-black text-amber-300 drop-shadow sm:text-3xl">{summary.verdict}</p>
        <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-slate-200/90">{summary.epitaph}</p>
        <p className="mt-3.5 text-xs text-slate-400">
          名人堂綜合積分{' '}
          <span className="bl-num ml-1 rounded-md border border-amber-400/35 bg-amber-500/12 px-2 py-0.5 font-mono text-sm font-black text-amber-200">
            {summary.hofScore}
          </span>
        </p>
      </header>

      {/* Hall of Fame Memorial Hero Card */}
      <div className="bl-banner-frame mt-6">
        <div className="relative h-52 w-full overflow-hidden sm:h-64">
          <img
            src={`${import.meta.env.BASE_URL}chapter-hall-of-fame.jpg`}
            alt="棒球殿堂名人堂光榮紀念館"
            className="h-full w-full object-cover object-center"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#060c18] via-[#060c18]/38 to-transparent" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#060c18]/65 via-transparent to-transparent" />
          <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div className="bl-portrait-frame h-16 w-16 shrink-0 sm:h-20 sm:w-20">
                <img
                  src={`${import.meta.env.BASE_URL}trophy-gold.jpg`}
                  alt="殿堂金盃"
                  className="h-full w-full object-cover object-center"
                />
              </div>
              <div>
                <span className="inline-block rounded-md bg-gradient-to-r from-amber-400 to-amber-500 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-slate-950 shadow">
                  HALL OF FAME · 光榮引退
                </span>
                <p className="mt-1.5 text-lg font-black text-amber-100 drop-shadow sm:text-xl">
                  {summary.verdict}
                </p>
              </div>
            </div>
            <div className="rounded-xl border border-amber-400/40 bg-[#060c18]/80 px-3.5 py-2 text-right backdrop-blur-md">
              <span className="block text-[9px] font-extrabold uppercase tracking-widest text-slate-400">
                HOF SCORE
              </span>
              <p className="bl-num font-mono text-xl font-black text-amber-300 drop-shadow sm:text-2xl">
                {summary.hofScore} <span className="text-xs font-bold text-amber-200/80">pts</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      {challenge && challengeCleared !== null && challengeCleared !== undefined && (
        <section
          className={`bl-card mt-6 p-5 ${
            challengeCleared
              ? 'border-sky-400/55 bg-sky-500/12'
              : 'border-rose-400/45 bg-rose-500/12'
          }`}
        >
          <p className="text-[10px] font-extrabold tracking-[0.2em] text-slate-400">CAREER CHALLENGE</p>
          <h2
            className={`mt-1 text-lg font-black ${
              challengeCleared ? 'text-sky-200' : 'text-rose-200'
            }`}
          >
            {challengeCleared ? '挑戰成功 ✓' : '挑戰未過'}
            <span className="ml-2 text-sm font-bold text-slate-100">{challenge.name}</span>
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-slate-200/90">
            目標：{challenge.goalLabel}
            {!challengeCleared && '　這次沒達標，可以用同一組種子再試一次。'}
            {challengeCleared && '　已記入生涯挑戰進度。'}
          </p>
        </section>
      )}

      <section className="bl-card mt-6 p-5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-extrabold text-slate-100">生涯通算（職業以上）</h2>
          <span className="text-[10px] font-bold tracking-widest text-slate-500">CAREER TOTALS</span>
        </div>
        <dl className="mt-3.5 grid grid-cols-3 gap-2.5 text-center sm:grid-cols-6">
          <Stat label="球季" value={String(totals.seasons)} />
          <Stat label="出賽" value={String(totals.games)} />
          {isTwoWay ? (
            <>
              <Stat label="安打" value={String(totals.hits)} />
              <Stat label="全壘打" value={String(totals.hr)} />
              <Stat label="打率" value={totals.avg.toFixed(3).replace(/^0/, '')} accent />
              <Stat label="勝-敗" value={`${totals.wins}-${totals.losses}`} />
              <Stat label="奪三振" value={String(totals.so)} />
              <Stat label="防禦率" value={totals.era.toFixed(2)} accent />
            </>
          ) : isPitcher ? (
            <>
              <Stat label="勝" value={String(totals.wins)} />
              <Stat label="敗" value={String(totals.losses)} />
              <Stat label="奪三振" value={String(totals.so)} />
              <Stat label="防禦率" value={totals.era.toFixed(2)} accent />
            </>
          ) : (
            <>
              <Stat label="安打" value={String(totals.hits)} />
              <Stat label="全壘打" value={String(totals.hr)} />
              <Stat label="打點" value={String(totals.rbi)} />
              <Stat label="打率" value={totals.avg.toFixed(3).replace(/^0/, '')} accent />
            </>
          )}
        </dl>
      </section>

      {unlocked.length > 0 && (
        <section className="bl-card bl-card-gold mt-5 p-5">
          <h2 className="text-sm font-extrabold text-amber-200">
            解鎖成就
            <span className="bl-num ml-2 font-mono text-xs font-bold text-amber-300/80">
              +{unlocked.length}
            </span>
          </h2>
          <ul className="mt-3 space-y-2.5">
            {unlocked.map((achievement) => (
              <li key={achievement.id} className="flex items-start gap-2.5 rounded-xl border border-amber-400/20 bg-amber-500/8 px-3 py-2">
                <span aria-hidden="true" className="text-lg leading-none">
                  🏅
                </span>
                <div>
                  <p className="text-sm font-bold text-amber-100">{achievement.label}</p>
                  <p className="text-xs text-amber-200/80">{achievement.desc}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="bl-card mt-4 p-5">
        <h2 className="text-sm font-extrabold text-slate-100">生涯合約收入</h2>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-center">
          <Stat label="生涯總收入" value={formatMoney(summary.earnings)} accent />
          <Stat label="生涯最高年薪" value={formatMoney(summary.peakSalary)} />
        </dl>
      </section>

      {state.chapterHistory?.length > 0 && (
        <section className="bl-card mt-4 p-4">
          <h2 className="text-sm font-bold text-slate-200">
            生涯章節
            <span className="ml-2 text-xs font-normal text-slate-500">
              {state.chapterHistory.length} 章
            </span>
          </h2>
          <ul className="mt-2 space-y-1.5">
            {state.chapterHistory.map((ch, index) => (
              <li key={index} className="flex items-baseline gap-2 text-xs">
                <span className="shrink-0 font-mono text-slate-500">
                  {ch.year}・{ch.age}歲
                </span>
                <span className="text-sky-200">{ch.title}</span>
              </li>
            ))}
          </ul>
          {state.rival && (
            <p className="mt-3 text-[11px] text-slate-400">
              宿敵 {state.rival.name}・對決 {state.rival.meetings} 次・對抗心 {state.rival.rivalry}
            </p>
          )}
        </section>
      )}

      {(state.storyHighlights?.length ?? 0) > 0 && (
        <section className="bl-card mt-4 p-4">
          <h2 className="text-sm font-bold text-slate-200">人際剪影</h2>
          <ul className="mt-2 space-y-1.5">
            {state.storyHighlights.map((line, index) => (
              <li key={index} className="text-xs leading-relaxed text-emerald-200/90">
                {line}
              </li>
            ))}
          </ul>
        </section>
      )}

      {state.clutchHighlights.length > 0 && (
        <section className="bl-card mt-4 p-4">
          <h2 className="text-sm font-bold text-slate-200">
            關鍵時刻
            <span className="ml-2 text-xs font-normal text-slate-500">
              {state.clutchHighlights.length} 則
            </span>
          </h2>
          <p className="mt-1 text-[11px] text-slate-500">比賽裡親手操盤過的高張力局面。</p>
          <ul className="mt-2 space-y-1.5">
            {state.clutchHighlights.map((highlight, index) => (
              <li key={index} className="text-xs leading-relaxed">
                <span
                  className={
                    highlight.tone === 'great'
                      ? 'text-amber-200'
                      : highlight.tone === 'bad'
                        ? 'text-rose-200'
                        : 'text-emerald-200'
                  }
                >
                  {highlight.text}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {state.milestones.length > 0 && (
        <section className="bl-card mt-4 p-4">
          <h2 className="text-sm font-bold text-slate-200">
            生涯紀錄
            <span className="ml-2 text-xs font-normal text-slate-500">{state.milestones.length} 項</span>
          </h2>
          <ul className="mt-2 space-y-1.5">
            {state.milestones.map((milestone, index) => (
              <li key={index} className="flex items-baseline gap-2 text-xs">
                <span className="shrink-0 font-mono text-slate-500">
                  {milestone.year}・{milestone.age}歲
                </span>
                <span className={milestone.kind === 'feat' ? 'text-sky-200' : 'text-slate-300'}>
                  {milestone.text}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {summary.awardCounts.length > 0 && (
        <section className="bl-card mt-4 p-4">
          <h2 className="text-sm font-bold text-slate-200">獎項</h2>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {summary.awardCounts.map((award) => (
              <li
                key={award.name}
                className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-200"
              >
                {award.name}
                {award.count > 1 && <span className="ml-1 font-mono">×{award.count}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="bl-card mt-4 p-4">
        <h2 className="text-sm font-bold text-slate-200">隱藏特質</h2>
        {state.traits.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">這一生沒有覺醒任何特質。換個走法也許就不一樣。</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {state.traits.map((id) => {
              const trait = traitById(id);
              if (!trait) return null;
              return (
                <li key={id} className="text-xs">
                  <span className="font-bold text-amber-200">{trait.label}</span>
                  <span className="mt-0.5 block text-slate-400">{trait.desc}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="bl-card mt-4 p-4">
        <h2 className="text-sm font-bold text-slate-200">最終能力</h2>
        <div className="mt-2 flex flex-wrap gap-2">
          {attrsForPosition(state.position).map((key) => (
            <span key={key} className="rounded-lg bg-slate-800/80 px-2.5 py-1 text-xs text-slate-300">
              {ATTR_LABELS[key]}
              <span className="ml-1.5 font-bold" style={{ color: gradeColor(state.attrs[key]) }}>
                {grade(state.attrs[key])}
              </span>
            </span>
          ))}
        </div>
        {state.arsenal.length > 0 && (
          <div className="mt-3 border-t border-slate-700/60 pt-3">
            <p className="text-[10px] tracking-wider text-slate-500">最終球種</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {[...state.arsenal]
                .sort((a, b) => b.level - a.level)
                .map((slot) => (
                  <span
                    key={slot.id}
                    className="rounded-lg bg-slate-800/80 px-2.5 py-1 text-xs text-slate-300"
                  >
                    {pitchInfo(slot.id).label}
                    <span className="ml-1.5 font-bold" style={{ color: gradeColor(slot.level) }}>
                      {grade(slot.level)}
                    </span>
                  </span>
                ))}
            </div>
          </div>
        )}
      </section>

      <section className="bl-card mt-4 p-4">
        <h2 className="text-sm font-bold text-slate-200">逐年成績</h2>
        <div className="mt-3">
          <CareerTable history={state.history} />
        </div>
      </section>

      <ShareCard state={state} />

      <section className="bl-card mt-4 p-5">
        <h2 className="text-sm font-extrabold text-slate-100">分享這個世界</h2>
        <p className="mt-1 text-xs text-slate-400">
          種子碼 <span className="bl-num font-mono font-bold text-amber-300">{state.seedCode}</span>
          ，朋友用同一組種子碼開局，會遇到一模一樣的出身牌與骰運。
        </p>
        <TouchButton
          label={copied ? '已複製 ✓' : '複製種子碼與連結'}
          ariaLabel="複製種子碼與連結"
          onClick={copyShare}
          className="bl-career-secondary mt-3 w-full text-sm"
        />
      </section>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        {challenge && onRetryChallenge ? (
          <TouchButton
            label="再試一次挑戰 (Space / Enter / R)"
            ariaLabel="用同一組挑戰設定重新開始"
            onClick={() => {
              haptic('tap');
              onRetryChallenge();
            }}
            className="flex-1 rounded-xl border border-sky-400/50 bg-sky-500/18 px-4 text-sm font-extrabold text-sky-100 transition hover:bg-sky-500/28"
          />
        ) : (
          <TouchButton
            label="用同一組種子碼重來"
            ariaLabel="用同一組種子碼重新開始"
            onClick={() => {
              haptic('tap');
              onSameSeed();
            }}
            className="bl-career-secondary flex-1 text-sm"
          />
        )}
        <TouchButton
          label={challenge && onRetryChallenge ? '回到標題畫面' : '開始新的人生 (Space / Enter / R)'}
          ariaLabel="回到標題畫面開始新的人生"
          onClick={() => {
            haptic('tap');
            onRestart();
          }}
          className="bl-career-cta flex-1 text-base"
        />
      </div>
      <p className="mt-2.5 text-center text-xs text-slate-400">提示：按 Space / Enter / R 鍵可立即展開下一輪</p>
      </div>
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }): React.ReactElement {
  return (
    <div className="rounded-xl border border-slate-700/45 bg-[#060c18]/65 px-2.5 py-2.5 shadow-inner">
      <dt className="text-[10px] font-bold tracking-wider text-slate-400">{label}</dt>
      <dd className={`bl-num mt-0.5 font-mono text-lg font-black ${accent ? 'text-amber-300' : 'text-slate-100'}`}>
        {value}
      </dd>
    </div>
  );
}
