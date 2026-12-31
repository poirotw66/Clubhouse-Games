import React, { useMemo, useState } from 'react';
import { JuiceSettingsPanel } from '@clubhouse/shared/JuiceSettings';
import { TouchButton } from '@clubhouse/shared/TouchButton';
import {
  CAREER_CHALLENGES,
  challengeCount,
  clubNameForChallenge,
  continueChallengeIndex,
  isChallengeUnlocked,
} from '../game/challenges';
import type { ChallengeProgress } from '../game/challenges';
import { CLUBS } from '../game/config';
import { hasAnyRecords, totalMilestoneHits } from '../game/records';
import type { PersonalRecords } from '../game/records';
import { normalizeSeedCode, randomSeedCode } from '../game/rng';
import type { ArchiveEntry } from '../game/storage';
import { sceneBackgroundStyle, winterTicketStyle } from '../sceneBackground';
import { clubCrestUrl, clubTheme, publicAsset } from '../utils/assetUrl';

interface Props {
  onFeature: () => void;
  initialSeed: string;
  saveLabel: string | null;
  archive: ArchiveEntry[];
  challengeProgress: ChallengeProgress;
  records: PersonalRecords;
  onShowHowTo: () => void;
  onOpenLore?: () => void;
  onStart: (seedCode: string, gmName: string, teamId: string) => void;
  onStartChallenge: (challengeId: string, gmName: string) => void;
  onContinue: () => void;
}

export function TitleScreen({
  onFeature,
  initialSeed,
  saveLabel,
  archive,
  challengeProgress,
  records,
  onShowHowTo,
  onOpenLore,
  onStart,
  onStartChallenge,
  onContinue,
}: Props): React.ReactElement {
  const [seed, setSeed] = useState(initialSeed);
  const [name, setName] = useState('');
  const [teamId, setTeamId] = useState(CLUBS[4].id);
  const [showChallenges, setShowChallenges] = useState(false);
  const [showRecords, setShowRecords] = useState(false);

  const packTotal = challengeCount();
  const packContinue = continueChallengeIndex(challengeProgress.clearedCount);
  const packSubtitle = useMemo(() => {
    if (challengeProgress.clearedCount >= packTotal) return `已完成 ${packTotal}/${packTotal}`;
    if (challengeProgress.clearedCount > 0) {
      return `進度 ${challengeProgress.clearedCount}/${packTotal}・繼續`;
    }
    return `固定種子 ${packTotal} 關・開始`;
  }, [challengeProgress.clearedCount, packTotal]);

  const showRecordsCta = hasAnyRecords(records, archive.length);
  const milestoneTotal = totalMilestoneHits(records.milestoneCounts);
  const bestFilled = CLUBS.filter((c) => records.bestByClub[c.id]).length;

  const selectedClub = CLUBS.find((c) => c.id === teamId) ?? CLUBS[0];
  const selectedTheme = clubTheme(selectedClub.id);

  const replaySeed = (code: string, replayTeamId?: string) => {
    setShowRecords(false);
    onStart(normalizeSeedCode(code), name, replayTeamId ?? teamId);
  };

  return (
    <div className="dy-title-shell" style={sceneBackgroundStyle()}>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 pb-16 pt-14">
        {/* Executive Front-Office Broadcast Hero */}
        <header className="dy-title-hero mt-3 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-emerald-950/70 px-3 py-1 text-[10px] font-bold tracking-[0.26em] text-emerald-300 uppercase">
            <span className="dy-live-dot bg-emerald-400" aria-hidden="true" />
            <span>FRONT OFFICE WAR ROOM · DYNASTY</span>
          </div>

          <div className="mt-4 flex items-center justify-center gap-4">
            <img
              src={clubCrestUrl(selectedClub.id)}
              alt={selectedClub.name}
              className="h-16 w-16 rounded-2xl border-2 object-cover shadow-xl sm:h-20 sm:w-20"
              style={{
                borderColor: selectedTheme.border,
                boxShadow: `0 10px 28px ${selectedTheme.glow}`,
              }}
            />
            <div className="text-left">
              <p className="font-mono text-[11px] font-bold tracking-[0.34em] text-amber-300/90">
                BASEBALL GM SIMULATION
              </p>
              <h1 className="mt-0.5 bg-gradient-to-r from-emerald-200 via-white to-amber-200 bg-clip-text text-4xl font-black tracking-tight text-transparent sm:text-5xl">
                球團王朝
              </h1>
            </div>
            <img
              src={publicAsset('trophy.jpg')}
              alt="總冠軍金盃"
              className="hidden h-16 w-16 rounded-2xl border border-amber-400/45 object-cover shadow-xl sm:block sm:h-20 sm:w-20"
            />
          </div>

          <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-slate-200">
            你是總管，任期十年。
            <span className="mx-1.5 text-emerald-400/60">｜</span>
            贏球要花錢，而錢來自贏球。董事會的耐心是有限的。
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[11px] text-slate-300">
            <span className="rounded-lg border border-slate-700/70 bg-slate-950/60 px-2.5 py-1">
              🏟️ 六隊聯盟 120 場賽季
            </span>
            <span className="rounded-lg border border-slate-700/70 bg-slate-950/60 px-2.5 py-1">
              🔁 交易截止日＆豪華稅博弈
            </span>
            <span className="rounded-lg border border-slate-700/70 bg-slate-950/60 px-2.5 py-1">
              🏆 十月季後賽＆王朝封王
            </span>
          </div>
        </header>

        {/* Winter Meetings VIP Pass */}
        <button
          className="winter-ticket"
          type="button"
          onClick={onFeature}
          style={winterTicketStyle()}
        >
          <span className="flex items-center gap-3">
            <span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-300/45 bg-slate-950/75 text-lg sm:flex">
              ❄️
            </span>
            <span>
              <span className="inline-block rounded bg-amber-400/20 px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-amber-200">
                HOT STOVE SPECIAL
              </span>
              <strong className="mt-0.5 block">冬季交易會</strong>
              <small>選秀、換將、配預算，三季內率台南飛鷹登頂奪冠。</small>
            </span>
          </span>
          <b aria-hidden="true">→</b>
        </button>

        {/* Resume Active Tenure */}
        {saveLabel && (
          <section className="dy-card border-emerald-400/40 p-4 text-center">
            <p className="text-[10px] font-mono font-bold tracking-[0.25em] text-emerald-300/90 uppercase">
              ACTIVE TENURE DETECTED
            </p>
            <p className="mb-3 mt-1 break-words text-sm font-semibold text-emerald-100">{saveLabel}</p>
            <TouchButton
              label="繼續上次的任期"
              ariaLabel="繼續上次的任期"
              onClick={onContinue}
              className="w-full rounded-xl bg-gradient-to-r from-emerald-400 to-teal-300 px-4 text-base font-black text-slate-950 shadow-lg shadow-emerald-500/20"
            />
          </section>
        )}

        {/* Seed & GM Identity Row */}
        <div className="grid gap-4 sm:grid-cols-2">
          <section className="dy-card p-4">
            <label className="block text-xs font-bold tracking-wider text-emerald-300/90" htmlFor="seed-input">
              世界種子碼
            </label>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
              決定初始名單、選秀梯隊與事件。同種子＋同決策＝相同十年。
            </p>
            <div className="mt-3 flex gap-2">
              <input
                id="seed-input"
                value={seed}
                onChange={(e) => setSeed(e.target.value)}
                spellCheck={false}
                autoComplete="off"
                className="min-h-11 w-full rounded-xl border border-slate-600/80 bg-slate-950/75 px-3 font-mono text-sm text-emerald-200 outline-none focus:border-emerald-400"
                placeholder="例如 dyn2026a"
              />
              <TouchButton
                label="重骰"
                ariaLabel="隨機產生新的種子碼"
                onClick={() => setSeed(randomSeedCode())}
                className="shrink-0 rounded-xl border border-slate-600/80 bg-slate-800/90 px-4 text-sm font-bold text-slate-100"
              />
            </div>
          </section>

          <section className="dy-card p-4">
            <label className="block text-xs font-bold tracking-wider text-amber-300/90" htmlFor="gm-input">
              總管姓名
            </label>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
              將銘刻在球團總管名錄、季後賽戰報與十年王朝紀錄牆。
            </p>
            <input
              id="gm-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={12}
              className="mt-3 min-h-11 w-full rounded-xl border border-slate-600/80 bg-slate-950/75 px-3 text-sm text-slate-100 outline-none focus:border-amber-400"
              placeholder="留空則叫做「無名總管」"
            />
          </section>
        </div>

        {/* 6-Club MLB Crest Selection Grid */}
        <section className="dy-card p-4 sm:p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-700/60 pb-2.5">
            <div>
              <h2 className="text-xs font-black tracking-[0.2em] text-slate-200 uppercase">
                選擇接掌球團 · FRANCHISE SELECT
              </h2>
              <p className="mt-0.5 text-[11px] text-slate-400">
                六支球團的陣容基底、農場厚度與財務壓力各異，挑戰難度截然不同。
              </p>
            </div>
            <span
              className="rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold"
              style={{
                color: selectedTheme.accent,
                background: selectedTheme.accentSoft,
                border: `1px solid ${selectedTheme.border}`,
              }}
            >
              已選：{selectedClub.name}
            </span>
          </div>

          <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {CLUBS.map((club) => {
              const theme = clubTheme(club.id);
              const isSelected = teamId === club.id;
              const strPercent = Math.max(15, Math.min(100, Math.round(((club.strength + 4) / 8) * 100)));
              const cashPercent = Math.max(18, Math.min(100, Math.round((club.cash / 20000) * 100)));
              return (
                <button
                  key={club.id}
                  type="button"
                  onClick={() => setTeamId(club.id)}
                  aria-pressed={isSelected}
                  className="dy-choice flex flex-col gap-2.5 p-3 text-left"
                  style={
                    isSelected
                      ? {
                          borderColor: theme.accent,
                          background: `linear-gradient(155deg, ${theme.accentSoft} 0%, rgba(7, 20, 29, 0.95) 100%)`,
                          boxShadow: `0 10px 26px ${theme.glow}, inset 0 1px 0 rgba(255,255,255,0.14)`,
                        }
                      : undefined
                  }
                >
                  <div className="flex items-center gap-3">
                    <img
                      src={clubCrestUrl(club.id)}
                      alt={club.name}
                      aria-hidden="true"
                      className="h-14 w-14 flex-none rounded-xl border object-cover shadow-md"
                      style={{ borderColor: isSelected ? theme.accent : 'rgba(148,163,184,0.28)' }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="truncate text-base font-black text-slate-100">{club.name}</span>
                        <span
                          className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold"
                          style={{
                            color: theme.accent,
                            background: theme.accentSoft,
                          }}
                        >
                          {theme.badgeTag}
                        </span>
                      </div>
                      <p className="truncate font-mono text-[9.5px] tracking-wider text-slate-400">
                        {theme.en}
                      </p>
                      <div className="mt-1.5 grid grid-cols-2 gap-2 dy-tabular">
                        <div>
                          <div className="flex justify-between font-mono text-[10px]">
                            <span className="text-slate-400">戰力</span>
                            <span className="font-bold text-slate-200">
                              {club.strength >= 0 ? `+${club.strength}` : club.strength}
                            </span>
                          </div>
                          <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-slate-800">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${strPercent}%`, background: theme.accent }}
                            />
                          </div>
                        </div>
                        <div>
                          <div className="flex justify-between font-mono text-[10px]">
                            <span className="text-slate-400">資金</span>
                            <span className="font-bold text-emerald-300">
                              {(club.cash / 10000).toFixed(1)}億
                            </span>
                          </div>
                          <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-slate-800">
                            <div
                              className="h-full rounded-full bg-emerald-400"
                              style={{ width: `${cashPercent}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                  <p className="text-xs leading-snug text-slate-300/90">{club.blurb}</p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Primary Launch & Mode Controls */}
        <div className="flex flex-col gap-3">
          <TouchButton
            label={`接下 ${selectedClub.name} 總管職務`}
            ariaLabel="接下總管職務並開始遊戲"
            onClick={() => onStart(normalizeSeedCode(seed), name, teamId)}
            className="w-full rounded-xl bg-gradient-to-r from-emerald-400 via-emerald-500 to-teal-400 px-4 py-3.5 text-base font-black text-slate-950 shadow-xl shadow-emerald-500/25"
          />

          <div className="grid gap-2.5 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <TouchButton
                label="生涯挑戰"
                ariaLabel={`開啟生涯挑戰。${packSubtitle}`}
                onClick={() => setShowChallenges(true)}
                className="w-full rounded-xl border border-sky-400/50 bg-sky-500/15 px-4 text-sm font-bold text-sky-100"
              />
              <p className="text-center text-[11px] text-slate-400">{packSubtitle}</p>
            </div>

            {showRecordsCta ? (
              <div className="flex flex-col gap-1">
                <TouchButton
                  label="紀錄牆"
                  ariaLabel={`開啟紀錄牆。球團最佳 ${bestFilled}/6・里程碑 ${milestoneTotal}`}
                  onClick={() => setShowRecords(true)}
                  className="w-full rounded-xl border border-amber-400/50 bg-amber-500/12 px-4 text-sm font-bold text-amber-100"
                />
                <p className="text-center text-[11px] text-slate-400">
                  球團最佳 {bestFilled}/6・里程碑 {milestoneTotal}
                </p>
              </div>
            ) : (
              <TouchButton
                label="操作教學"
                ariaLabel="開啟操作教學"
                onClick={onShowHowTo}
                className="w-full rounded-xl border border-slate-600/80 bg-slate-800/80 px-4 text-sm font-bold text-slate-200"
              />
            )}
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {showRecordsCta && (
              <TouchButton
                label="操作教學"
                ariaLabel="開啟操作教學"
                onClick={onShowHowTo}
                className="w-full rounded-xl border border-slate-600/80 bg-slate-800/80 px-4 text-sm font-bold text-slate-200"
              />
            )}
            {onOpenLore && (
              <TouchButton
                label="📜 文化源流與玩法圖鑑"
                ariaLabel="開啟文化源流與玩法圖鑑"
                onClick={onOpenLore}
                className={`w-full min-h-[44px] rounded-xl border border-emerald-500/40 bg-emerald-950/60 px-4 text-sm font-bold text-emerald-200 touch-manipulation ${
                  showRecordsCta ? '' : 'sm:col-span-2'
                }`}
              />
            )}
          </div>
        </div>

        <section className="dy-card p-4">
          <h2 className="mb-2 text-xs font-bold tracking-wider text-slate-300 uppercase">打擊回饋偏好</h2>
          <JuiceSettingsPanel compact />
        </section>

        {archive.length > 0 && (
          <section className="dy-card p-4">
            <h2 className="text-xs font-bold tracking-wider text-slate-300 uppercase">歷代總管名錄</h2>
            <ul className="mt-2 divide-y divide-slate-700/60">
              {archive.slice(0, 6).map((entry, index) => {
                const entryTeamId =
                  CLUBS.find((c) => c.name === entry.club)?.id ??
                  CLUBS.find((c) => c.id === entry.club)?.id;
                return (
                  <li key={`${entry.seedCode}-${index}`}>
                    <button
                      type="button"
                      onClick={() => replaySeed(entry.seedCode, entryTeamId)}
                      className="flex w-full items-center justify-between gap-3 py-2.5 text-left transition-colors hover:bg-slate-800/40 rounded-lg px-1.5"
                      aria-label={`用種子碼 ${entry.seedCode} 重玩`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {entryTeamId && (
                          <img
                            src={clubCrestUrl(entryTeamId)}
                            alt=""
                            aria-hidden="true"
                            className="h-7 w-7 shrink-0 rounded-md border border-slate-600/60 object-cover"
                          />
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-100">
                            {entry.gmName}
                            <span className="ml-2 text-xs font-normal text-slate-400">{entry.club}</span>
                          </p>
                          <p className="truncate font-mono text-xs text-slate-500">{entry.seedCode}</p>
                        </div>
                      </div>
                      <span className="shrink-0 text-right text-xs font-semibold text-emerald-300 dy-tabular">
                        {entry.verdict}
                        {entry.titles > 0 && <span className="ml-1.5 text-amber-300">🏆{entry.titles}</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-[11px] text-slate-500">點一列即可用該種子碼自由重玩。</p>
          </section>
        )}
      </div>

      {/* Career Challenges Modal */}
      {showChallenges && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-slate-950/80 p-4 backdrop-blur-sm sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dy-challenge-title"
          onClick={() => setShowChallenges(false)}
        >
          <div
            className="dy-card flex max-h-[85vh] w-full max-w-lg flex-col p-4"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="dy-challenge-title" className="text-xl font-black text-emerald-300">
                  生涯挑戰
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  固定種子與球團・達成目標才算通關・進度獨立於自由遊玩
                </p>
              </div>
              <TouchButton
                label="關閉"
                ariaLabel="關閉生涯挑戰"
                onClick={() => setShowChallenges(false)}
                className="shrink-0 rounded-lg border border-slate-600 bg-slate-800 px-3 text-xs font-bold text-slate-200"
              />
            </div>

            <TouchButton
              label={
                challengeProgress.clearedCount >= packTotal
                  ? '重玩最終關'
                  : challengeProgress.clearedCount > 0
                    ? `繼續・${CAREER_CHALLENGES[packContinue]?.name}`
                    : '開始第一關'
              }
              ariaLabel="繼續生涯挑戰"
              onClick={() => {
                const challenge = CAREER_CHALLENGES[packContinue];
                if (!challenge) return;
                setShowChallenges(false);
                onStartChallenge(challenge.id, name);
              }}
              className="mt-4 w-full rounded-xl bg-sky-500 px-4 text-sm font-black text-slate-950"
            />

            <ul className="mt-4 space-y-2 overflow-y-auto pr-1">
              {CAREER_CHALLENGES.map((challenge, index) => {
                const unlocked = isChallengeUnlocked(index, challengeProgress.clearedCount);
                const done = Boolean(challengeProgress.cleared[challenge.id]);
                const best = challengeProgress.bestScore[challenge.id];
                const clubLabel = clubNameForChallenge(challenge.teamId);
                return (
                  <li key={challenge.id}>
                    <button
                      type="button"
                      disabled={!unlocked}
                      onClick={() => {
                        if (!unlocked) return;
                        setShowChallenges(false);
                        onStartChallenge(challenge.id, name);
                      }}
                      className="dy-choice flex min-h-16 w-full flex-col px-3 py-3 text-left disabled:cursor-not-allowed disabled:opacity-45"
                      style={
                        done
                          ? { borderColor: 'rgba(56,189,248,0.55)', background: 'rgba(12,74,110,0.28)' }
                          : undefined
                      }
                    >
                      <span className="flex w-full items-center justify-between gap-2">
                        <span className="flex items-center gap-2 text-sm font-bold text-slate-100">
                          {unlocked && (
                            <img
                              src={clubCrestUrl(challenge.teamId)}
                              alt=""
                              aria-hidden="true"
                              className="h-6 w-6 rounded-md border border-slate-600/60 object-cover"
                            />
                          )}
                          <span className="font-mono text-[11px] text-slate-500">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          <span>{unlocked ? challenge.name : '？？？'}</span>
                        </span>
                        <span className="shrink-0 text-[11px] font-semibold text-slate-400">
                          {!unlocked ? '未解鎖' : done ? '已通關' : '挑戰'}
                        </span>
                      </span>
                      {unlocked && (
                        <>
                          <span className="mt-1 text-[11px] leading-snug text-slate-400">
                            {challenge.blurb}
                          </span>
                          <span className="mt-1 text-[11px] text-sky-200/90">
                            目標：{challenge.goalLabel}
                            <span className="ml-2 text-slate-500">
                              {clubLabel}・
                              <span className="font-mono">{challenge.seedCode}</span>
                            </span>
                          </span>
                          {best !== undefined && (
                            <span className="mt-1 font-mono text-[10px] text-amber-300/80 dy-tabular">
                              最佳分數 {best}
                            </span>
                          )}
                        </>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}

      {/* Records Wall Modal */}
      {showRecords && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-slate-950/80 p-4 backdrop-blur-sm sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dy-records-title"
          onClick={() => setShowRecords(false)}
        >
          <div
            className="dy-card flex max-h-[85vh] w-full max-w-lg flex-col p-4"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="dy-records-title" className="text-xl font-black text-amber-300">
                  紀錄牆
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  各球團最佳任期・點一列可用該種子碼自由重玩
                </p>
              </div>
              <TouchButton
                label="關閉"
                ariaLabel="關閉紀錄牆"
                onClick={() => setShowRecords(false)}
                className="shrink-0 rounded-lg border border-slate-600 bg-slate-800 px-3 text-xs font-bold text-slate-200"
              />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 dy-tabular">
              {(
                [
                  ['任期', records.milestoneCounts.tenures],
                  ['撐完', records.milestoneCounts.survived],
                  ['總冠軍', records.milestoneCounts.titles],
                  ['名總管', records.milestoneCounts.namedGm],
                  ['王朝', records.milestoneCounts.dynasty],
                ] as const
              ).map(([label, value]) => (
                <div key={label} className="rounded-xl border border-slate-700/70 bg-slate-950/60 px-3 py-2 text-center">
                  <p className="text-[10px] text-slate-400">{label}</p>
                  <p className="font-mono text-lg font-bold text-amber-200">{value}</p>
                </div>
              ))}
            </div>

            <ul className="mt-4 space-y-2 overflow-y-auto pr-1">
              {CLUBS.map((club) => {
                const best = records.bestByClub[club.id];
                return (
                  <li key={club.id}>
                    <button
                      type="button"
                      disabled={!best}
                      onClick={() => {
                        if (!best) return;
                        replaySeed(best.seedCode, best.teamId);
                      }}
                      className="dy-choice flex min-h-14 w-full flex-col px-3 py-3 text-left disabled:cursor-default disabled:opacity-50"
                    >
                      <span className="flex w-full items-center justify-between gap-2">
                        <span className="flex items-center gap-2 text-sm font-bold text-slate-100">
                          <img
                            src={clubCrestUrl(club.id)}
                            alt=""
                            aria-hidden="true"
                            className="h-6 w-6 rounded-md border border-slate-600/60 object-cover"
                          />
                          <span>{club.name}</span>
                        </span>
                        {best ? (
                          <span className="font-mono text-[11px] text-amber-300 dy-tabular">分數 {best.score}</span>
                        ) : (
                          <span className="text-[11px] text-slate-500">尚無紀錄</span>
                        )}
                      </span>
                      {best && (
                        <span className="mt-1 text-[11px] text-slate-400">
                          {best.gmName}・{best.verdict}
                          {best.titles > 0 ? `・冠 ${best.titles}` : ''}
                          <span className="ml-2 font-mono text-slate-500">{best.seedCode}</span>
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>

            {archive.length > 0 && (
              <>
                <h3 className="mt-4 text-xs font-bold tracking-wider text-slate-400">歷代總管（點列重玩）</h3>
                <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto pr-1">
                  {archive.slice(0, 12).map((entry, index) => {
                    const entryTeamId =
                      CLUBS.find((c) => c.name === entry.club)?.id ??
                      CLUBS.find((c) => c.id === entry.club)?.id;
                    return (
                      <li key={`rec-${entry.seedCode}-${index}`}>
                        <button
                          type="button"
                          onClick={() => replaySeed(entry.seedCode, entryTeamId)}
                          className="flex w-full items-baseline justify-between gap-2 rounded-lg px-2 py-2 text-left hover:bg-slate-800/60"
                        >
                          <span className="min-w-0 truncate text-xs text-slate-200">
                            {entry.gmName}
                            <span className="ml-1 text-slate-500">{entry.club}</span>
                            <span className="ml-2 font-mono text-slate-500">{entry.seedCode}</span>
                          </span>
                          <span className="shrink-0 text-[11px] text-emerald-300">{entry.verdict}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
