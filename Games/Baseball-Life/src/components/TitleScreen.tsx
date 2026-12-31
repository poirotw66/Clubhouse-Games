import React, { useMemo, useState } from 'react';
import { JuiceSettingsPanel } from '@clubhouse/shared/JuiceSettings';
import { TouchButton } from '@clubhouse/shared/TouchButton';
import { ACHIEVEMENTS, progressOf } from '../game/achievements';
import type { AchievementProgress } from '../game/achievements';
import { ABILITIES } from '../game/abilities';
import {
  CAREER_CHALLENGES,
  challengeCount,
  continueChallengeIndex,
  isChallengeUnlocked,
} from '../game/challenges';
import type { ChallengeProgress } from '../game/challenges';
import { POSITIONS } from '../game/config';
import { encyclopediaStats } from '../game/encyclopedia';
import type { EncyclopediaProgress } from '../game/encyclopedia';
import type { PendingLegacy } from '../game/legacy';
import { normalizeSeedCode, randomSeedCode } from '../game/rng';
import { hasAnyRecords, totalMilestoneHits } from '../game/records';
import type { PersonalRecords } from '../game/records';
import type { ArchiveEntry } from '../game/storage';
import type { GameState } from '../game/types';
import { traitById } from '../game/traits';

interface Props {
  onFeature: () => void;
  initialSeed: string;
  saved: GameState | null;
  archive: ArchiveEntry[];
  achievements: AchievementProgress;
  records: PersonalRecords;
  encyclopedia: EncyclopediaProgress;
  pendingLegacy: PendingLegacy | null;
  challengeProgress: ChallengeProgress;
  onShowHowTo: () => void;
  onOpenLore?: () => void;
  onStart: (seedCode: string) => void;
  onStartChallenge: (challengeId: string) => void;
  onContinue: () => void;
}

export function TitleScreen({
  onFeature,
  initialSeed,
  saved,
  archive,
  achievements,
  records,
  encyclopedia,
  pendingLegacy,
  challengeProgress,
  onShowHowTo,
  onOpenLore,
  onStart,
  onStartChallenge,
  onContinue,
}: Props): React.ReactElement {
  const [seed, setSeed] = useState(initialSeed);
  const [chapter, setChapter] = useState(0);
  const chapters = [
    { age: '16', label: '高中篇', title: '一副手套，一個還沒被看見的夢。', detail: '從高中棒球部出發。安排訓練與休息，在全國賽讓球探記住你的名字。', tag: '養成 × 全國賽' },
    { age: '18', label: '選秀篇', title: '電話響起的那一刻，未來開始改變。', detail: '三年的每次選擇都會留下痕跡。帶著你的能力與成績，迎接職業球團的選擇。', tag: '成績 × 命運' },
    { age: '20+', label: '職業篇', title: '從一名新人，打成被記住的名字。', detail: '在漫長職業生涯裡追逐紀錄。引退後，將這一代的故事與傳承留給下一位球員。', tag: '紀錄 × 傳承' },
  ];
  const selectedChapter = chapters[chapter];
  const [showAchievements, setShowAchievements] = useState(false);
  const [showEncyclopedia, setShowEncyclopedia] = useState(false);
  const [showChallenges, setShowChallenges] = useState(false);
  const [showRecords, setShowRecords] = useState(false);
  const earned = ACHIEVEMENTS.filter((a) => achievements.unlocked[a.id]).length;
  const encyclopediaProgress = encyclopediaStats(encyclopedia);
  const packTotal = challengeCount();
  const packContinue = continueChallengeIndex(challengeProgress.clearedCount);
  const packSubtitle = useMemo(() => {
    if (challengeProgress.clearedCount >= packTotal) return `已完成 ${packTotal}/${packTotal}`;
    if (challengeProgress.clearedCount > 0) {
      return `進度 ${challengeProgress.clearedCount}/${packTotal}・繼續`;
    }
    return `固定種子 ${packTotal} 關・開始`;
  }, [challengeProgress.clearedCount, packTotal]);

  const showRecordsCta = hasAnyRecords(records, archive.length, achievements.careers);
  const milestoneTotal = totalMilestoneHits(records.milestoneCounts);
  const bestFilled = POSITIONS.filter((p) => records.bestByPosition[p.id]).length;

  const replaySeed = (code: string) => {
    setShowRecords(false);
    onStart(normalizeSeedCode(code));
  };

  return (
    <div
      className="bl-title-shell"
      style={{
        backgroundImage: [
          'radial-gradient(920px 520px at 78% 12%, rgba(251, 191, 36, 0.14), transparent 62%)',
          'linear-gradient(92deg, rgba(6, 12, 24, 0.92) 6%, rgba(6, 12, 24, 0.68) 48%, rgba(6, 12, 24, 0.24) 100%)',
          'linear-gradient(0deg, #060c18 6%, rgba(6, 12, 24, 0.45) 45%, rgba(6, 12, 24, 0.15) 100%)',
          `url(${import.meta.env.BASE_URL}title-bg.jpg)`,
        ].join(', '),
      }}
    >
      <main className="bl-career-home">
        <section className="bl-invitation" aria-labelledby="bl-invitation-title">
          <div className="bl-story">
            <p className="bl-eyebrow"><span /> ON AIR · 一個選擇，一段棒球人生</p>
            <p className="bl-wordmark">BASEBALL LIFE // CAREER BROADCAST SIMULATION</p>
            <h1 id="bl-invitation-title">棒球人生<span>你的名字，<br />值得出現在球場上。</span></h1>
            <p className="bl-story-copy">16 歲的春天，你走進高中棒球部。<br />從第一次練習，到最後一次站上打擊區——<br className="bl-wide-break" />這段生涯，由你決定。</p>
            <div className="bl-story-facts" aria-label="遊戲特色">
              <span>單人・生涯養成</span>
              <span>每回合自動存檔</span>
              <span>種子碼同世界競逐</span>
            </div>
            <button
              className="ninth-ticket"
              type="button"
              onClick={onFeature}
              style={{
                backgroundImage: [
                  'linear-gradient(100deg, rgba(10, 18, 34, 0.92) 14%, rgba(16, 42, 48, 0.66) 65%, rgba(10, 18, 34, 0.38))',
                  `url(${import.meta.env.BASE_URL}chapter-pro-stadium.jpg)`,
                ].join(', '),
              }}
            >
              <span>
                <span className="mb-1 inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-extrabold tracking-widest text-amber-200">
                  <span className="h-1.5 w-1.5 rounded-full bg-rose-400 animate-pulse" />
                  SPECIAL MODE
                </span>
                <strong>逆轉九局</strong>
                <small>三個年紀，三次再見安打的機會。</small>
              </span>
              <b aria-hidden="true">→</b>
            </button>
          </div>

          <section className="bl-entry-ticket" aria-label="生涯入場券">
            <div className="bl-ticket-top">
              <span className="text-amber-300">CAREER PASS</span>
              <span className="bl-num">01 / 新的篇章</span>
            </div>
            <div className="bl-ticket-diamond" aria-hidden="true"><span>BL</span></div>
            <p className="bl-ticket-kicker">球場已經準備好了</p>
            <h2>{saved ? '你的故事，還沒結束。' : '下一位傳奇，會是你嗎？'}</h2>
            <p className="bl-ticket-description">選擇位置與出身，走進你的第一個賽季。</p>
            {saved && <TouchButton label="繼續上次的人生" ariaLabel="繼續上次的人生" onClick={onContinue} className="bl-career-cta" />}
            <TouchButton label={saved ? '開始新的棒球人生' : '開始新的棒球人生 →'} ariaLabel="開始新的棒球人生" onClick={() => onStart(normalizeSeedCode(seed))} className={saved ? 'bl-career-secondary' : 'bl-career-cta'} />
            {saved && <p className="bl-ticket-note">{saved.name}・<span className="bl-num">{saved.age}</span> 歲・{saved.retired ? '待查看生涯總結' : saved.decision?.title}。建立新球員後將取代目前的進度。</p>}
            <p className="bl-ticket-note">不用先懂規則。從選一個位置開始。</p>
            <details className="bl-seed-settings">
              <summary>與朋友開啟相同世界 <span>種子設定 ＋</span></summary>
              <label htmlFor="seed-input">世界種子碼</label>
              <p>相同種子碼 ＋ 相同選擇 ＝ 相同人生。</p>
              <div className="bl-seed-row">
                <input id="seed-input" value={seed} onChange={(e) => setSeed(e.target.value)} spellCheck={false} autoComplete="off" placeholder="例如 64aa2bl7" />
                <TouchButton label="重骰" ariaLabel="隨機產生新的種子碼" onClick={() => setSeed(randomSeedCode())} className="bl-career-secondary" />
              </div>
            </details>
            {pendingLegacy && <p className="bl-ticket-note bl-legacy-note">✦ 來自 {pendingLegacy.fromName} 的遺產，等待你繼承。</p>}
          </section>
        </section>

        <section className="bl-career-road" aria-labelledby="bl-road-title">
          <div className="bl-road-heading"><p className="bl-eyebrow" id="bl-road-title">你將走過的三個篇章</p><span>每一次選擇，都算數。</span></div>
          <div className="bl-chapter-tabs" role="tablist" aria-label="預覽生涯篇章">
            {chapters.map((item, index) => <button key={item.label} id={`bl-chapter-${index}`} type="button" role="tab" aria-selected={chapter === index} aria-controls="bl-chapter-panel" tabIndex={chapter === index ? 0 : -1} onClick={() => setChapter(index)} onKeyDown={(event) => {
              const next = event.key === 'ArrowRight' ? (index + 1) % chapters.length : event.key === 'ArrowLeft' ? (index + chapters.length - 1) % chapters.length : event.key === 'Home' ? 0 : event.key === 'End' ? chapters.length - 1 : null;
              if (next !== null) { event.preventDefault(); setChapter(next); document.getElementById(`bl-chapter-${next}`)?.focus(); }
            }}><span className="bl-chapter-age">{item.age}<small>歲</small></span><span>{item.label}<small>{item.tag}</small></span><span className="bl-chapter-arrow" aria-hidden="true">↗</span></button>)}
          </div>
          <div id="bl-chapter-panel" role="tabpanel" aria-labelledby={`bl-chapter-${chapter}`} className="bl-chapter-panel overflow-hidden" tabIndex={0}>
            <div className="bl-banner-frame mb-4 h-40 w-full sm:h-52">
              <img
                src={
                  chapter === 0
                    ? `${import.meta.env.BASE_URL}chapter-highschool.jpg`
                    : chapter === 1
                      ? `${import.meta.env.BASE_URL}chapter-draft.jpg`
                      : `${import.meta.env.BASE_URL}chapter-pro-stadium.jpg`
                }
                alt={selectedChapter.label}
                className="h-full w-full object-cover object-center"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#060c18] via-[#060c18]/30 to-transparent" />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#060c18]/55 via-transparent to-transparent" />
              <div className="absolute top-3 left-3.5 flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/45 bg-[#060c18]/80 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-widest text-amber-300 backdrop-blur-md">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  CHAPTER 0{chapter + 1}
                </span>
              </div>
              <div className="absolute bottom-3 left-3.5 right-3.5 flex items-end justify-between gap-2">
                <span className="rounded-md bg-gradient-to-r from-amber-400 to-amber-500 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-slate-950 shadow-md">
                  {selectedChapter.tag}
                </span>
                <span className="bl-num rounded-md border border-slate-400/25 bg-[#060c18]/75 px-2.5 py-0.5 font-mono text-xs font-bold text-amber-200 backdrop-blur-md">
                  {selectedChapter.age} 歲開始
                </span>
              </div>
            </div>
            <h2>{selectedChapter.title}</h2>
            <p>{selectedChapter.detail}</p>
          </div>
        </section>

        <nav className="bl-career-extras" aria-label="更多玩法與教學">
          <button type="button" onClick={() => setShowChallenges(true)} className="min-h-[44px] touch-manipulation"><span className="bl-extra-icon" aria-hidden="true">↗</span><span><strong>生涯挑戰</strong><small className="bl-num">{packSubtitle}</small></span><span aria-hidden="true">→</span></button>
          <button type="button" onClick={onShowHowTo} className="min-h-[44px] touch-manipulation"><span className="bl-extra-icon" aria-hidden="true">?</span><span><strong>第一次當球員？</strong><small>三步上手・操作教學</small></span><span aria-hidden="true">→</span></button>
          {onOpenLore && (
            <button type="button" onClick={onOpenLore} className="min-h-[44px] touch-manipulation" aria-label="文化源流與玩法圖鑑">
              <span className="bl-extra-icon" aria-hidden="true">📜</span>
              <span><strong>文化源流與圖鑑</strong><small>甲子園・骰率・櫻井心法</small></span>
              <span aria-hidden="true">→</span>
            </button>
          )}
          {showRecordsCta && <button type="button" onClick={() => setShowRecords(true)} className="min-h-[44px] touch-manipulation"><span className="bl-extra-icon" aria-hidden="true">★</span><span><strong>紀錄牆</strong><small className="bl-num">位置最佳 {bestFilled}/5・里程碑 {milestoneTotal}</small></span><span aria-hidden="true">→</span></button>}
        </nav>
        <div className="bl-home-collection">
      <section className="bl-card p-5">
        <h2 className="text-sm font-bold tracking-wide text-slate-200 mb-2.5">打擊回饋偏好</h2>
        <JuiceSettingsPanel compact />
      </section>
      <section className="bl-card p-5">
        <button
          type="button"
          onClick={() => setShowEncyclopedia((v) => !v)}
          aria-expanded={showEncyclopedia}
          className="flex min-h-11 w-full items-center justify-between text-left"
        >
          <span className="text-sm font-bold text-slate-200">
            特殊能力圖鑑
            <span className="bl-num ml-2 font-mono text-xs font-bold text-sky-300">
              {encyclopediaProgress.unlocked}/{encyclopediaProgress.total}
            </span>
          </span>
          <span className="text-xs font-semibold text-slate-400">{showEncyclopedia ? '收起 ▲' : '展開 ▼'}</span>
        </button>
        <div className="bl-stat-track mt-2.5">
          <div
            className="bl-stat-fill bg-sky-400 text-sky-400"
            style={{
              width: `${(encyclopediaProgress.unlocked / Math.max(1, encyclopediaProgress.total)) * 100}%`,
            }}
          />
        </div>
        {showEncyclopedia && (
          <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {ABILITIES.map((ability) => {
              const unlocked = Boolean(encyclopedia.unlocked[ability.id]);
              return (
                <li
                  key={ability.id}
                  className={`rounded-lg border px-2.5 py-2 text-left ${
                    unlocked
                      ? ability.negative
                        ? 'border-rose-500/40 bg-rose-500/10'
                        : 'border-sky-500/40 bg-sky-500/10'
                      : 'border-slate-700/60 bg-slate-900/40'
                  }`}
                >
                  <p
                    className={`text-xs font-bold ${
                      unlocked
                        ? ability.negative
                          ? 'text-rose-200'
                          : 'text-sky-100'
                        : 'text-slate-500'
                    }`}
                  >
                    {unlocked ? ability.label : '？？？'}
                    {ability.negative && unlocked && (
                      <span className="ml-1 text-[10px] font-normal text-rose-300/80">負面</span>
                    )}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
                    {unlocked ? ability.desc : ability.unlockHint}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {achievements.careers > 0 && (
        <section className="bl-card p-5">
          <button
            type="button"
            onClick={() => setShowAchievements((v) => !v)}
            aria-expanded={showAchievements}
            className="flex min-h-11 w-full items-center justify-between text-left"
          >
            <span className="text-sm font-bold text-slate-200">
              成就
              <span className="bl-num ml-2 font-mono text-xs font-bold text-amber-300">
                {earned}/{ACHIEVEMENTS.length}
              </span>
            </span>
            <span className="text-xs font-semibold text-slate-400">{showAchievements ? '收起 ▲' : '展開 ▼'}</span>
          </button>

          <div className="bl-stat-track mt-2.5">
            <div
              className="bl-stat-fill bg-amber-400 text-amber-400"
              style={{ width: `${(earned / ACHIEVEMENTS.length) * 100}%` }}
            />
          </div>

          {showAchievements && (
            <ul className="mt-3.5 space-y-2.5">
              {ACHIEVEMENTS.map((achievement) => {
                const done = Boolean(achievements.unlocked[achievement.id]);
                const count = progressOf(achievement.id, achievements);
                return (
                  <li key={achievement.id} className="flex items-start gap-2.5 rounded-xl border border-slate-700/40 bg-slate-950/35 px-3 py-2">
                    <span aria-hidden="true" className="text-base leading-tight">
                      {done ? '🏅' : '🔒'}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-xs font-bold ${done ? 'text-amber-200' : 'text-slate-400'}`}
                      >
                        {achievement.label}
                        {achievement.goal !== undefined && count !== null && (
                          <span className="bl-num ml-2 font-mono text-[10px] font-normal text-slate-500">
                            {Math.min(count, achievement.goal)}/{achievement.goal}
                          </span>
                        )}
                      </p>
                      {/* Locked descriptions stay visible: they are the to-do list. */}
                      <p className="text-[11px] leading-snug text-slate-400/80">{achievement.desc}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {archive.length > 0 && (
        <section className="bl-card p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-slate-200">歷代球員</h2>
            <button
              type="button"
              onClick={() => setShowRecords(true)}
              className="min-h-11 text-xs font-bold text-amber-300 underline-offset-2 hover:underline"
            >
              開紀錄牆 →
            </button>
          </div>
          <ul className="mt-2 divide-y divide-slate-700/45">
            {archive.slice(0, 6).map((entry, index) => (
              <li key={`${entry.seedCode}-${index}`}>
                <button
                  type="button"
                  onClick={() => replaySeed(entry.seedCode)}
                  className="flex min-h-12 w-full items-baseline justify-between gap-3 rounded-lg px-2 py-2.5 text-left transition hover:bg-slate-800/45"
                  aria-label={`用種子 ${entry.seedCode} 重玩 ${entry.name}`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-100">
                      {entry.name}
                      <span className="ml-2 text-xs font-normal text-slate-400">{entry.position}</span>
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      <span className="bl-num font-mono text-slate-400">{entry.seedCode}</span>
                      {entry.traits.length > 0 && (
                        <span className="ml-2 text-slate-400">
                          {entry.traits.map((id) => traitById(id)?.label ?? id).join('・')}
                        </span>
                      )}
                      <span className="ml-2 text-amber-300/80">點擊重玩</span>
                    </p>
                  </div>
                  <span className="shrink-0 rounded-md border border-amber-400/25 bg-amber-500/10 px-2 py-0.5 text-xs font-bold text-amber-300">
                    {entry.verdict}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
        </div>
      </main>

      {showChallenges && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-[#040812]/80 p-4 backdrop-blur-md sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bl-challenge-title"
          onClick={() => setShowChallenges(false)}
        >
          <div
            className="bl-card bl-card-gold flex max-h-[85vh] w-full max-w-lg flex-col p-5"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-extrabold tracking-[0.2em] text-amber-400">CAREER CHALLENGES</p>
                <h2 id="bl-challenge-title" className="mt-0.5 text-xl font-black text-amber-200">
                  生涯挑戰
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  固定種子與位置・達成目標才算通關・部分關卡含必遇抉擇・進度獨立於自由遊玩
                </p>
              </div>
              <TouchButton
                label="關閉"
                ariaLabel="關閉生涯挑戰"
                onClick={() => setShowChallenges(false)}
                className="bl-career-secondary shrink-0 px-3 text-xs"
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
                onStartChallenge(challenge.id);
              }}
              className="mt-4 w-full rounded-xl bg-gradient-to-r from-sky-400 to-sky-500 px-4 text-sm font-black text-slate-950 shadow-lg"
            />

            <ul className="mt-4 space-y-2.5 overflow-y-auto pr-1">
              {CAREER_CHALLENGES.map((challenge, index) => {
                const unlocked = isChallengeUnlocked(index, challengeProgress.clearedCount);
                const done = Boolean(challengeProgress.cleared[challenge.id]);
                const best = challengeProgress.bestHof[challenge.id];
                const positionLabel =
                  POSITIONS.find((p) => p.id === challenge.position)?.label ?? challenge.position;
                return (
                  <li key={challenge.id}>
                    <button
                      type="button"
                      disabled={!unlocked}
                      onClick={() => {
                        if (!unlocked) return;
                        setShowChallenges(false);
                        onStartChallenge(challenge.id);
                      }}
                      className="bl-choice flex min-h-16 w-full flex-col px-3.5 py-3 text-left disabled:cursor-not-allowed disabled:opacity-45"
                      style={
                        done
                          ? { borderColor: 'rgba(56,189,248,0.55)', background: 'rgba(12,74,110,0.32)' }
                          : undefined
                      }
                    >
                      <span className="flex w-full items-center justify-between gap-2">
                        <span className="text-sm font-bold text-slate-100">
                          <span className="bl-num mr-2 font-mono text-[11px] text-slate-500">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          {unlocked ? challenge.name : '？？？'}
                        </span>
                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${done ? 'bg-sky-400/20 text-sky-200' : unlocked ? 'bg-amber-400/15 text-amber-300' : 'text-slate-500'}`}>
                          {!unlocked ? '未解鎖' : done ? '已通關 ✓' : '挑戰'}
                        </span>
                      </span>
                      {unlocked && (
                        <>
                          <span className="mt-1 text-[11px] leading-snug text-slate-400">
                            {challenge.blurb}
                          </span>
                          <span className="mt-1 text-[11px] text-sky-200/90">
                            目標：{challenge.goalLabel}
                            <span className="ml-2 text-slate-400">
                              {positionLabel}・
                              <span className="bl-num font-mono">{challenge.seedCode}</span>
                            </span>
                          </span>
                          {challenge.situationHooks && challenge.situationHooks.length > 0 && (
                            <span className="mt-1 text-[11px] text-amber-200/85">
                              含固定回合必遇抉擇
                              {challenge.requirePicks && challenge.requirePicks.length > 0
                                ? '・通關需特定選項'
                                : ''}
                            </span>
                          )}
                          {best !== undefined && (
                            <span className="bl-num mt-1 font-mono text-[10px] text-amber-300/85">
                              最佳積分 {best}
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

      {showRecords && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-[#040812]/80 p-4 backdrop-blur-md sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bl-records-title"
          onClick={() => setShowRecords(false)}
        >
          <div
            className="bl-card bl-card-gold flex max-h-[85vh] w-full max-w-lg flex-col p-5"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-extrabold tracking-[0.2em] text-amber-400">HALL OF RECORDS</p>
                <h2 id="bl-records-title" className="mt-0.5 text-xl font-black text-amber-200">
                  紀錄牆
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  位置最佳與歷代球員可點擊，帶種子碼開新人生
                </p>
              </div>
              <TouchButton
                label="關閉"
                ariaLabel="關閉紀錄牆"
                onClick={() => setShowRecords(false)}
                className="bl-career-secondary shrink-0 px-3 text-xs"
              />
            </div>

            <section className="mt-4">
              <h3 className="text-xs font-bold tracking-wider text-slate-400">位置別最佳名人堂積分</h3>
              <ul className="mt-2 space-y-2">
                {POSITIONS.map((pos) => {
                  const best = records.bestByPosition[pos.id];
                  if (!best) {
                    return (
                      <li
                        key={pos.id}
                        className="rounded-xl border border-slate-700/50 bg-slate-950/45 px-3.5 py-3 text-xs text-slate-500"
                      >
                        <span className="font-bold text-slate-400">{pos.label}</span>
                        <span className="ml-2">尚無紀錄</span>
                      </li>
                    );
                  }
                  return (
                    <li key={pos.id}>
                      <button
                        type="button"
                        onClick={() => replaySeed(best.seedCode)}
                        className="bl-choice flex min-h-14 w-full flex-col px-3.5 py-3 text-left"
                        aria-label={`用種子 ${best.seedCode} 重玩 ${pos.label} 最佳 ${best.name}`}
                      >
                        <span className="flex w-full items-center justify-between gap-2">
                          <span className="text-sm font-bold text-slate-100">
                            {pos.label}
                            <span className="ml-2 font-normal text-slate-300">{best.name}</span>
                          </span>
                          <span className="bl-num shrink-0 font-mono text-xs font-black text-amber-300">
                            {best.hofScore}
                          </span>
                        </span>
                        <span className="mt-1 text-[11px] text-slate-400">
                          <span className="bl-num font-mono text-amber-200/80">{best.seedCode}</span>
                          <span className="ml-2">{best.verdict}</span>
                          <span className="ml-2 text-amber-300/75">點擊重玩</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>

            <section className="mt-5">
              <h3 className="text-xs font-bold tracking-wider text-slate-400">通算里程碑</h3>
              <ul className="mt-2 grid grid-cols-2 gap-2.5">
                {(
                  [
                    ['生涯門檻', records.milestoneCounts.career],
                    ['單場壯舉', records.milestoneCounts.feat],
                    ['名人堂結局', records.milestoneCounts.hof],
                    ['首輪入選', records.milestoneCounts.firstBallot],
                  ] as const
                ).map(([label, value]) => (
                  <li
                    key={label}
                    className="rounded-xl border border-slate-700/50 bg-slate-950/50 px-3.5 py-3"
                  >
                    <p className="text-[11px] text-slate-400">{label}</p>
                    <p className="bl-num mt-0.5 font-mono text-xl font-black text-amber-200">{value}</p>
                  </li>
                ))}
              </ul>
              {achievements.bestHof > 0 && (
                <p className="mt-2.5 text-[11px] text-slate-400">
                  生涯最高名人堂積分{' '}
                  <span className="bl-num font-mono font-bold text-amber-300">{achievements.bestHof}</span>
                  <span className="bl-num ml-2">・已完成 {achievements.careers} 段人生</span>
                </p>
              )}
            </section>

            {archive.length > 0 && (
              <section className="mt-5 min-h-0 flex-1 overflow-hidden">
                <h3 className="text-xs font-bold tracking-wider text-slate-400">歷代球員</h3>
                <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto pr-1">
                  {archive.map((entry, index) => (
                    <li key={`${entry.seedCode}-wall-${index}`}>
                      <button
                        type="button"
                        onClick={() => replaySeed(entry.seedCode)}
                        className="flex min-h-11 w-full items-baseline justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition hover:bg-slate-800/60"
                        aria-label={`用種子 ${entry.seedCode} 重玩 ${entry.name}`}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-100">
                            {entry.name}
                            <span className="ml-2 text-xs font-normal text-slate-400">
                              {entry.position}
                            </span>
                          </p>
                          <p className="truncate font-mono text-[11px] text-slate-500">
                            <span className="bl-num">{entry.seedCode}</span>
                            <span className="ml-2 font-sans text-amber-300/75">點擊重玩</span>
                          </p>
                        </div>
                        <span className="shrink-0 text-right text-[11px] text-amber-300">
                          <span className="bl-num block font-mono font-bold">{entry.hofScore}</span>
                          <span className="block text-slate-400">{entry.verdict}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
