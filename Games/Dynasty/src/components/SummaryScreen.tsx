import React, { useEffect } from 'react';
import { haptic, particles, shake } from '@clubhouse/shared/juice';
import { TouchButton } from '@clubhouse/shared/TouchButton';
import type { CareerChallenge } from '../game/challenges';
import { CLUBS, EXPECTATIONS, formatMoney } from '../game/config';
import type { GameState } from '../game/types';
import { sceneBackgroundStyle } from '../sceneBackground';
import { clubCrestUrl, clubTheme, publicAsset } from '../utils/assetUrl';

interface Props {
  state: GameState;
  challenge?: CareerChallenge | null;
  challengeCleared?: boolean | null;
  onRestart: () => void;
  onRetryChallenge?: () => void;
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }): React.ReactElement {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-2 py-2.5 dy-tabular">
      <dt className="text-[10px] font-semibold text-slate-400">{label}</dt>
      <dd className={`mt-0.5 font-mono text-lg font-black ${accent ? 'text-amber-300' : 'text-slate-100'}`}>
        {value}
      </dd>
    </div>
  );
}

export function SummaryScreen({
  state,
  challenge,
  challengeCleared,
  onRestart,
  onRetryChallenge,
}: Props): React.ReactElement {
  const summary = state.summary;

  useEffect(() => {
    if (!summary) return;
    const failed = challengeCleared === false || summary.fired;
    if (!failed && (challengeCleared || summary.score >= 1900 || summary.titles > 0)) {
      haptic('win');
      shake(document.body, 0.65);
      particles('confetti');
    } else if (failed) {
      haptic('error');
      shake(document.body, 0.45);
    } else {
      haptic('success');
      shake(document.body, 0.25);
    }
  }, [summary, challengeCleared]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if ((e.key === ' ' || e.key === 'Enter') && target?.closest('button,a')) return;
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        if (onRetryChallenge) onRetryChallenge();
        else onRestart();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onRetryChallenge, onRestart]);

  if (!summary) return <p className="p-8 text-slate-300">任期資料遺失了。</p>;
  const club = CLUBS.find((c) => c.id === state.teamId);
  const theme = clubTheme(state.teamId);

  return (
    <div className="dy-title-shell min-h-screen dy-tabular" style={sceneBackgroundStyle()}>
      <div className="mx-auto w-full max-w-3xl px-4 pb-16 pt-14">
        <header
          className={`dy-title-hero mt-3 text-center ${
            summary.titles > 0 ? 'border-amber-300/60' : ''
          }`}
        >
          <p className="font-mono text-xs font-bold tracking-[0.32em] text-amber-300/90 uppercase">
            {summary.titles > 0 ? 'DYNASTY LEGACY · HALL OF FAME' : 'TENURE OVER · FINAL DOSSIER'}
          </p>
          <div className="club-report" aria-hidden="true" />

          <div className="mt-4 flex items-center justify-center gap-4">
            <img
              src={clubCrestUrl(state.teamId)}
              alt={club?.name ?? state.teamId}
              className="h-16 w-16 rounded-2xl border-2 object-cover shadow-xl"
              style={{
                borderColor: theme.border,
                boxShadow: `0 10px 28px ${theme.glow}`,
              }}
            />
            {summary.titles > 0 && (
              <img
                src={publicAsset('trophy.jpg')}
                alt="總冠軍金盃"
                className="h-16 w-16 rounded-2xl border-2 border-amber-300/75 object-cover shadow-xl shadow-amber-500/30"
              />
            )}
          </div>

          <h1 className="mt-3 text-3xl font-black text-white">
            {state.gmName}
            <span className="ml-2 text-base font-bold" style={{ color: theme.accent }}>
              {club?.name}
            </span>
          </h1>
          <p className="mt-2.5 text-2xl font-black text-emerald-300">{summary.verdict}</p>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-200">{summary.epitaph}</p>
          <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-amber-400/45 bg-slate-950/75 px-4 py-1.5 text-xs text-slate-300">
            <span>王朝總評分</span>
            <span className="font-mono text-base font-black text-amber-300">{summary.score}</span>
          </div>
        </header>

        {challenge && challengeCleared !== null && challengeCleared !== undefined && (
          <section
            className={`dy-card mt-6 p-4 ${
              challengeCleared ? 'border-sky-400/55' : 'border-rose-400/50'
            }`}
          >
            <p className="font-mono text-[11px] font-bold tracking-wider text-slate-400">CAREER CHALLENGE</p>
            <h2
              className={`mt-1 text-lg font-black ${
                challengeCleared ? 'text-sky-200' : 'text-rose-200'
              }`}
            >
              {challengeCleared ? '挑戰成功' : '挑戰未過'}
              <span className="ml-2 text-sm font-bold text-slate-200">{challenge.name}</span>
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              目標：{challenge.goalLabel}
              {!challengeCleared && '　這次沒達標，可以用同一組種子再試一次。'}
              {challengeCleared && '　已記入生涯挑戰進度。'}
            </p>
          </section>
        )}

        <section className="dy-card mt-6 p-4">
          <h2 className="text-xs font-black tracking-wider text-slate-300 uppercase">任期總計</h2>
          <dl className="mt-3 grid grid-cols-3 gap-2.5 text-center sm:grid-cols-5">
            <Stat label="在任球季" value={String(summary.seasonsServed)} />
            <Stat label="總冠軍" value={String(summary.titles)} accent />
            <Stat label="季後賽" value={String(summary.playoffs)} />
            <Stat label="自產球星" value={String(summary.homegrownStars)} />
            <Stat label="累積損益" value={formatMoney(summary.totalNet)} />
          </dl>
        </section>

        <section className="dy-card mt-4 p-4">
          <h2 className="text-xs font-black tracking-wider text-slate-300 uppercase">逐年戰績與財務履歷</h2>
          <div className="dy-scroll-x mt-3 rounded-xl border border-slate-800/80 bg-slate-950/55">
            <table className="w-full min-w-[32rem] border-collapse text-xs">
              <thead>
                <tr className="bg-slate-900/85 text-[10px] uppercase tracking-wider text-slate-400">
                  <th className="px-2.5 py-2.5 text-left font-bold">年度</th>
                  <th className="px-2 py-2.5 font-bold">戰績</th>
                  <th className="px-2 py-2.5 font-bold">名次</th>
                  <th className="px-2 py-2.5 font-bold">季後賽</th>
                  <th className="px-2 py-2.5 font-bold">期望</th>
                  <th className="px-2.5 py-2.5 text-right font-bold">損益</th>
                  <th className="px-2 py-2.5 font-bold">信任</th>
                </tr>
              </thead>
              <tbody>
                {state.history.map((record) => (
                  <tr key={record.year} className="border-t border-slate-700/50 hover:bg-slate-800/35">
                    <td className="px-2.5 py-2 text-left font-mono font-bold text-slate-200">{record.year}</td>
                    <td className="px-2 py-2 text-center font-mono text-slate-200">
                      {record.wins}-{record.losses}
                    </td>
                    <td className="px-2 py-2 text-center font-mono text-slate-300">{record.finish}</td>
                    <td
                      className={`px-2 py-2 text-center ${
                        record.playoffResult === '總冠軍' ? 'font-black text-amber-300' : 'text-slate-300'
                      }`}
                    >
                      {record.playoffResult === '總冠軍' ? '🏆 總冠軍' : record.playoffResult}
                    </td>
                    <td className="px-2 py-2 text-center">
                      <span className={record.met ? 'font-semibold text-emerald-300' : 'text-rose-300'}>
                        {EXPECTATIONS[record.expectation].label}
                        {record.met ? ' ✓' : ' ✗'}
                      </span>
                    </td>
                    <td
                      className={`px-2.5 py-2 text-right font-mono font-semibold ${
                        record.net >= 0 ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {formatMoney(record.net)}
                    </td>
                    <td className="px-2 py-2 text-center font-mono text-slate-300">{record.trust}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="dy-card mt-4 p-4">
          <h2 className="text-xs font-black tracking-wider text-slate-300 uppercase">分享這個聯盟</h2>
          <p className="mt-1.5 text-xs text-slate-300">
            種子碼 <span className="rounded bg-slate-950/80 px-1.5 py-0.5 font-mono font-bold text-emerald-300">{state.seedCode}</span>
            ，朋友用同一組種子碼接手，會遇到一模一樣的聯盟、選秀梯隊與突發事件。
          </p>
        </section>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          {onRetryChallenge ? (
            <TouchButton
              label="再試一次挑戰 (Space / Enter / R)"
              ariaLabel="用同一組挑戰設定重新開始"
              onClick={onRetryChallenge}
              className="flex-1 rounded-xl border border-sky-400/55 bg-sky-500/15 px-4 text-sm font-bold text-sky-100"
            />
          ) : null}
          <TouchButton
            label={onRetryChallenge ? '回到標題畫面' : '再接一次任期 (Space / Enter / R)'}
            ariaLabel="回到標題畫面重新開始"
            onClick={onRestart}
            className="flex-1 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-300 px-4 text-base font-black text-slate-950 shadow-lg"
          />
        </div>
        <p className="mt-2 text-center text-xs text-slate-400">
          Space / Enter / R 鍵立即重啟
        </p>
      </div>
    </div>
  );
}
