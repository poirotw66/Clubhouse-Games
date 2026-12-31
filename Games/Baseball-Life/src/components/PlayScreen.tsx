import React, { useEffect, useRef, useState } from 'react';
import { TouchButton } from '@clubhouse/shared/TouchButton';
import { haptic, shake } from '@clubhouse/shared/juice';
import type { CareerChallenge } from '../game/challenges';
import { ATTR_LABELS, LEAGUES, formatMoney } from '../game/config';
import { DESTINY_COST, deltaLabel, previewTrainingPlan } from '../game/engine';
import { loadQuickTraining, saveQuickTraining } from '../game/storage';
import { stepTrainingSelection } from '../game/trainingFlow';
import { TrainingPayoff, TrainingPlan, signed } from './TrainingPlan';
import { DESTINY_SITUATION_COST, situationById } from '../game/situations';
import { describeLine } from '../game/season';
import { abilityById } from '../game/abilities';
import { traitById } from '../game/traits';
import type { AttrKey, GameState, TurnReport } from '../game/types';
import { CareerTable } from './CareerTable';
import { CareerTimeline } from './CareerTimeline';
import { DiceRoll } from './DiceRoll';
import { DraftShowcase } from './DraftShowcase';
import { StadiumDiamond } from './StadiumDiamond';
import { StatusPanel } from './StatusPanel';
import {
  isAudioMuted,
  playBatCrack,
  playDestinySurge,
  playMittCatch,
  playStadiumRoar,
  toggleAudioMuted,
} from '../game/baseballAudio';
import { sceneBackgroundStyle } from '../sceneBackground';

const TONE_RING: Record<TurnReport['tone'], string> = {
  normal: 'rgba(148,163,184,0.32)',
  good: 'rgba(52,211,153,0.58)',
  bad: 'rgba(248,113,113,0.58)',
  great: 'rgba(251,191,36,0.82)',
};

interface BroadcastFlash {
  kicker: string;
  tag: string;
  styleClass: string;
}

/** Classifies dramatic plays (HR, Strikeout, Clutch, Milestones, Draft) for the ESPN broadcast flash banner. */
function getBroadcastFlash(report: TurnReport): BroadcastFlash | null {
  const text = `${report.headline} ${report.lines.join(' ')}`;
  if (/滿貫|再見轟|全壘打|開轟|紅不讓/.test(text)) {
    return {
      kicker: 'HOME RUN',
      tag: '炸裂開轟 · GOING, GOING, GONE!',
      styleClass:
        'border border-amber-400/60 bg-gradient-to-r from-amber-500/25 via-amber-400/15 to-emerald-500/15 text-amber-200',
    };
  }
  if (/完全比賽|無安打|完封|三振/.test(text) && report.tone !== 'bad') {
    return {
      kicker: 'STRIKEOUT',
      tag: '壓制全場 · DOMINANT PITCHING',
      styleClass:
        'border border-sky-400/55 bg-gradient-to-r from-sky-500/25 via-cyan-500/15 to-emerald-500/10 text-sky-100',
    };
  }
  if (report.headline.includes('指名')) {
    return {
      kicker: 'DRAFT NIGHT',
      tag: '職棒指名 · WELCOME TO THE PROS',
      styleClass:
        'border border-amber-400/65 bg-gradient-to-r from-amber-500/30 via-yellow-400/15 to-transparent text-amber-100',
    };
  }
  if (report.milestones.length > 0) {
    return {
      kicker: 'MILESTONE',
      tag: `生涯里程碑達成 · ${report.milestones.length} 項新紀錄`,
      styleClass:
        'border border-sky-400/60 bg-gradient-to-r from-sky-500/25 via-amber-400/15 to-transparent text-sky-100',
    };
  }
  if (report.clutchMoment) {
    if (report.tone === 'bad') {
      return {
        kicker: 'CLUTCH RESULT',
        tag: '關鍵對決受挫 · HIGH-LEVERAGE OUT',
        styleClass:
          'border border-rose-400/50 bg-gradient-to-r from-rose-500/25 via-rose-500/10 to-transparent text-rose-200',
      };
    }
    return {
      kicker: 'CLUTCH MOMENT',
      tag: '關鍵時刻建功 · GAME CHANGER',
      styleClass:
        'border border-emerald-400/60 bg-gradient-to-r from-emerald-500/25 via-amber-400/15 to-transparent text-emerald-100',
    };
  }
  if (report.tone === 'great') {
    return {
      kicker: 'HIGHLIGHT PLAY',
      tag: '大爆發表現 · BREAKOUT TURN',
      styleClass:
        'border border-amber-400/55 bg-gradient-to-r from-amber-500/22 via-amber-400/10 to-transparent text-amber-200',
    };
  }
  return null;
}

function DeltaList({ deltas }: { deltas: TurnReport['deltas'] }): React.ReactElement | null {
  const entries = Object.entries(deltas).filter(([, value]) => value !== 0) as [string, number][];
  if (entries.length === 0) return null;
  return (
    <ul className="mt-3.5 flex flex-wrap gap-1.5">
      {entries.map(([key, value]) => {
        const positive = key === 'fatigue' ? value < 0 : value > 0;
        return (
          <li
            key={key}
            className={`bl-num rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold ${
              positive
                ? 'border-emerald-400/35 bg-emerald-500/12 text-emerald-300'
                : 'border-rose-400/35 bg-rose-500/12 text-rose-300'
            }`}
          >
            <span className="font-sans font-semibold">{deltaLabel(key)}</span> {value > 0 ? '+' : ''}
            {value}
          </li>
        );
      })}
    </ul>
  );
}

interface Props {
  state: GameState;
  challenge?: CareerChallenge | null;
  onChoose: (optionId: string, useDestiny?: boolean) => void;
  onAcknowledge: () => void;
  onUndo: () => void;
  canUndo: boolean;
  onOpenLore?: () => void;
  isLoreOpen?: boolean;
  onQuit: () => void;
}

export function PlayScreen({
  state,
  challenge,
  onChoose,
  onAcknowledge,
  onUndo,
  canUndo,
  onOpenLore,
  isLoreOpen = false,
  onQuit,
}: Props): React.ReactElement {
  const [showCareer, setShowCareer] = useState(false);
  const [showDraftShowcase, setShowDraftShowcase] = useState(false);
  const [muted, setMuted] = useState(() => isAudioMuted());
  const [hoveredOptionId, setHoveredOptionId] = useState<string | null>(null);
  const [useDestiny, setUseDestiny] = useState(false);
  const lastDraftReportKey = useRef<string | null>(null);
  const [trainingSelection, setTrainingSelection] = useState<{ state: GameState; id: string } | null>(null);
  const [quickTraining, setQuickTraining] = useState<boolean>(() => loadQuickTraining());
  const selectedTrainingId = trainingSelection?.state === state ? trainingSelection.id : null;
  const activePreviewId = selectedTrainingId ?? (quickTraining ? hoveredOptionId : null);
  const isHoveredPreview = !selectedTrainingId && Boolean(quickTraining && hoveredOptionId);
  const decisionPanel = useRef<HTMLElement>(null);
  const reportPanel = useRef<HTMLElement>(null);
  const lastCommit = useRef<GameState | null>(null);
  useEffect(() => { lastCommit.current = null; }, [state]);
  const { report, decision } = state;

  const hoveredOption = decision?.options.find((o) => o.id === hoveredOptionId);
  const highlightKeys =
    decision?.options.find((option) => option.id === activePreviewId)?.focus ??
    hoveredOption?.focus ??
    [];
  const situationDestiny =
    decision?.kind === 'event' && state.pendingSituation
      ? situationById(state.pendingSituation)
          ?.options(state)
          .some((option) => option.destinyBoost)
      : false;
  const destinyCost = decision?.kind === 'event' ? DESTINY_SITUATION_COST : DESTINY_COST;
  const trainingRollsDice =
    decision?.kind === 'training' &&
    (state.pendingPrimaryId != null || !decision.title.includes('・主課'));
  const canAffordDestiny =
    decision?.kind === 'training'
      ? trainingRollsDice && state.meta.destiny >= DESTINY_COST
      : Boolean(situationDestiny && state.meta.destiny >= DESTINY_SITUATION_COST);
  const destinyArmed = useDestiny && canAffordDestiny;
  const showDestinyToggle =
    decision?.kind !== 'clutch' &&
    decision?.kind !== 'chapter' &&
    decision?.kind !== 'story' &&
    ((decision?.kind === 'training' && trainingRollsDice) || Boolean(situationDestiny));

  // Reset 天命 toggle on fresh turn
  useEffect(() => {
    setUseDestiny(false);
  }, [state.choices.length, state.turnIndex]);

  // Auto-trigger Draft Showcase modal when draft resolution report arrives
  useEffect(() => {
    if (!report) return;
    const isDraftHeadline =
      report.headline.includes('指名') || report.headline.includes('選秀落選');
    if (isDraftHeadline) {
      const draftKey = `${state.turnIndex}-${state.team}-${state.pendingDraftRank}-${report.headline}`;
      if (lastDraftReportKey.current !== draftKey) {
        lastDraftReportKey.current = draftKey;
        setShowDraftShowcase(true);
      }
    }
  }, [report, state.turnIndex, state.team, state.pendingDraftRank]);

  // Tactical SFX audio juice when reports land
  useEffect(() => {
    if (!report) return;
    if (report.clutchMoment) {
      if (report.tone === 'great' || report.tone === 'good') {
        playBatCrack('sweet');
        playStadiumRoar(1.0);
        shake(document.body, 0.25);
        haptic('win');
      } else if (report.tone === 'bad') {
        playMittCatch();
        shake(document.body, 0.15);
        haptic('error');
      }
    }
  }, [report]);

  const toggleDestiny = () => {
    setUseDestiny((prev) => {
      const next = !prev;
      if (next && canAffordDestiny) {
        playDestinySurge();
      }
      return next;
    });
  };

  const handleUndo = () => {
    haptic('tap');
    onUndo();
  };

  const handleAcknowledge = () => {
    haptic('impact');
    shake(document.body, 0.12);
    onAcknowledge();
  };

  const commitOption = (optionId: string) => {
    // A held key or Enter's native button click must never execute two choices.
    if (lastCommit.current === state) return;
    lastCommit.current = state;
    haptic('tap');
    shake(document.body, 0.08);
    if (decision?.kind === 'clutch') {
      const opt = decision.options.find((o) => o.id === optionId);
      if (
        opt &&
        (opt.label.includes('打') ||
          opt.label.includes('擊') ||
          opt.label.includes('速球') ||
          opt.label.includes('變化球') ||
          opt.label.includes('長打'))
      ) {
        playBatCrack('solid');
      } else {
        playMittCatch();
      }
    } else if (decision?.kind === 'training') {
      playMittCatch();
    }
    onChoose(optionId, destinyArmed);
    if (decision?.kind === 'training') {
      const choosingPrimary = state.stage === 'highschool' && !state.pendingPrimaryId && decision.title.endsWith('・主課');
      requestAnimationFrame(() => {
        const panel = choosingPrimary ? decisionPanel.current : reportPanel.current;
        panel?.scrollIntoView({ block: 'start' });
        panel?.focus({ preventScroll: true });
      });
    }
  };

  const toggleQuickTraining = () => {
    setQuickTraining((prev) => {
      const next = !prev;
      saveQuickTraining(next);
      if (next) setTrainingSelection(null);
      haptic('tap');
      return next;
    });
  };

  const handleChooseOption = (optionId: string) => {
    if (decision?.kind === 'training') {
      const step = stepTrainingSelection({
        optionId,
        selectedOptionId: selectedTrainingId,
        quickConfirm: quickTraining,
        canPreview: Boolean(previewTrainingPlan(state, optionId)),
      });
      if (step.action === 'commit') {
        setTrainingSelection(null);
        commitOption(step.optionId);
      } else if (step.action === 'preview') {
        haptic('tap');
        setTrainingSelection({ state, id: step.nextSelectedId });
        requestAnimationFrame(() =>
          decisionPanel.current
            ?.querySelector('[data-training-workspace]')
            ?.scrollIntoView({ block: 'nearest' }),
        );
      }
      return;
    }
    commitOption(optionId);
  };

  const ended = state.retired;
  const pickable = ended ? [] : (decision?.options ?? []).filter((o) => !o.disabled);

  // Keyboard navigation & hotkeys
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || showDraftShowcase || isLoreOpen) return;
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (event.repeat && /^(?:[1-9]|Enter|Backspace|[dDhHmMqQ])$/.test(event.key)) {
        event.preventDefault();
        return;
      }

      if (event.key === 'Backspace' && canUndo) {
        event.preventDefault();
        handleUndo();
        return;
      }

      if (event.key === 'm' || event.key === 'M') {
        event.preventDefault();
        const nextMuted = toggleAudioMuted();
        setMuted(nextMuted);
        return;
      }

      if (event.key === 'h' || event.key === 'H') {
        event.preventDefault();
        setShowCareer((v) => !v);
        return;
      }

      if ((event.key === 'q' || event.key === 'Q') && !ended && decision?.kind === 'training') {
        event.preventDefault();
        toggleQuickTraining();
        return;
      }

      if (event.key === 'd' || event.key === 'D') {
        if (showDestinyToggle && canAffordDestiny) {
          event.preventDefault();
          toggleDestiny();
          return;
        }
      }

      if (ended) {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          handleAcknowledge();
        }
        return;
      }

      if (event.key === 'Enter' && decision?.kind === 'training') {
        const optionButton = target?.closest<HTMLElement>('[data-training-option]');
        if (optionButton) {
          event.preventDefault();
          const id = optionButton.dataset.trainingOption;
          if (id && id === selectedTrainingId) commitOption(id);
          else if (id) handleChooseOption(id);
          return;
        }
        if (target?.closest('button') && !target.closest('[data-training-confirm]')) return;
        if (selectedTrainingId) {
          event.preventDefault();
          commitOption(selectedTrainingId);
          return;
        }
      }

      const index = Number(event.key) - 1;
      if (Number.isInteger(index) && index >= 0 && index < pickable.length) {
        event.preventDefault();
        handleChooseOption(pickable[index].id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    ended,
    pickable,
    decision?.kind,
    quickTraining,
    showDraftShowcase,
    isLoreOpen,
    selectedTrainingId,
    canUndo,
    showDestinyToggle,
    canAffordDestiny,
    destinyArmed,
    onAcknowledge,
    onUndo,
  ]);

  const broadcastFlash = report ? getBroadcastFlash(report) : null;
  const isDraftMoment =
    state.pendingDraftRank !== null &&
    (Boolean(report?.headline.includes('指名')) ||
      Boolean(report?.headline.includes('選秀')) ||
      Boolean(decision?.title.includes('選秀')));
  const stageBannerSrc = isDraftMoment
    ? `${import.meta.env.BASE_URL}chapter-draft.jpg`
    : state.stage === 'pro'
      ? `${import.meta.env.BASE_URL}chapter-pro-stadium.jpg`
      : `${import.meta.env.BASE_URL}chapter-highschool.jpg`;
  const stageBannerAlt = isDraftMoment
    ? '職棒年度選秀會現場實況'
    : state.stage === 'pro'
      ? '職業球團大巨蛋夜間決賽現場'
      : '甲子園青春黑土球場';

  return (
    <div
      className="min-h-screen w-full transition-colors duration-700"
      style={sceneBackgroundStyle(isDraftMoment ? 'draft' : state.stage)}
    >
      <div className="mx-auto w-full max-w-5xl px-4 pb-16 pt-14">
        {/* Draft Showcase Broadcast Modal */}
        {showDraftShowcase && (
          <DraftShowcase state={state} onDismiss={() => setShowDraftShowcase(false)} />
        )}

        {/* ESPN-style Broadcast Header Bar */}
        <header className="bl-glass-bug mt-3 mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 rounded-2xl px-4 py-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-black tracking-tight text-slate-50">
                {state.name}
              </h1>
              <span className="bl-num rounded-md border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-200">
                {state.age} 歲・{LEAGUES[state.league].short}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-400">
              {state.originLabel}・種子碼{' '}
              <span className="bl-num font-mono font-bold text-amber-300/90">{state.seedCode}</span>
            </p>
            {challenge && (
              <p className="mt-1 inline-flex flex-wrap items-center gap-1.5 rounded-md border border-sky-400/30 bg-sky-500/10 px-2 py-0.5 text-[11px] font-semibold text-sky-200">
                <span>挑戰・{challenge.name}</span>
                <span className="font-normal text-slate-300">目標：{challenge.goalLabel}</span>
              </p>
            )}
          </div>

          {/* Quick Toolbar Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {state.pendingDraftRank !== null && (
              <button
                type="button"
                onClick={() => setShowDraftShowcase(true)}
                className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-400/55 bg-amber-500/20 px-3 py-1.5 text-xs font-extrabold text-amber-200 shadow-sm transition hover:bg-amber-500/30"
              >
                <span>📋</span>
                <span>選秀現場實況</span>
              </button>
            )}

            {onOpenLore && (
              <button
                type="button"
                onClick={onOpenLore}
                className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-950/55 px-3 py-1.5 text-xs font-bold text-amber-200 transition hover:border-amber-400/65 hover:bg-amber-900/60 touch-manipulation"
                aria-label="文化源流與玩法圖鑑"
                title="文化源流與玩法圖鑑"
              >
                <span>📜</span>
                <span>圖鑑</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                const nextMuted = toggleAudioMuted();
                setMuted(nextMuted);
              }}
              className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-600/60 bg-[#060c18]/75 px-3 py-1 text-xs font-semibold text-slate-200 transition hover:border-amber-400/50 hover:text-white touch-manipulation"
              aria-label={muted ? '開啟音效 (快捷鍵 M)' : '靜音 (快捷鍵 M)'}
            >
              <span>{muted ? '🔇' : '🔊'}</span>
              <span className="hidden sm:inline">{muted ? '靜音' : '音效'}</span>
              <kbd className="hidden rounded border border-slate-700 bg-slate-900 px-1 font-mono text-[9px] text-slate-400 sm:inline">
                M
              </kbd>
            </button>

            <TouchButton
              label="放棄這段人生"
              ariaLabel="放棄目前進度並回到標題"
              onClick={onQuit}
              className="rounded-xl border border-slate-700/80 bg-[#060c18]/70 px-3 text-xs font-semibold text-slate-400 transition hover:border-rose-400/45 hover:text-rose-200"
            />
          </div>
        </header>

        {/* Chapter Stage Visual Banner */}
        <section className="bl-banner-frame mb-4">
          <div className="relative h-32 w-full overflow-hidden sm:h-40">
            <img
              src={stageBannerSrc}
              alt={stageBannerAlt}
              className="h-full w-full object-cover object-center"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#060c18] via-[#060c18]/38 to-transparent" />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#060c18]/65 via-transparent to-transparent" />
            <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-md bg-gradient-to-r from-amber-400 to-amber-500 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-slate-950 shadow">
                  {state.stage === 'pro'
                    ? `STAGE 3 · ${LEAGUES[state.league].label}`
                    : state.stage === 'amateur'
                      ? 'STAGE 2 · 成棒業餘組'
                      : 'STAGE 1 · 高中棒球甲子園'}
                </span>
                <p className="mt-1.5 text-base font-black text-amber-50 drop-shadow sm:text-lg">
                  {state.team}
                  <span className="bl-num ml-2 text-xs font-bold text-amber-200/90 sm:text-sm">
                    {state.stage === 'pro' ? `第 ${state.year} 年賽季` : `${state.age} 歲世代`}
                  </span>
                </p>
              </div>
              <div className="rounded-xl border border-emerald-400/30 bg-[#060c18]/80 px-3 py-1.5 text-right backdrop-blur-md">
                <span className="block text-[9px] font-extrabold uppercase tracking-widest text-slate-400">
                  CAREER EARNINGS
                </span>
                <p className="bl-num font-mono text-xs font-black text-emerald-300 drop-shadow sm:text-sm">
                  {formatMoney(state.finance.earnings)}
                </p>
              </div>
            </div>
          </div>
        </section>

        <div className="mb-4">
          <CareerTimeline state={state} />
        </div>

      <div className="grid gap-4 lg:grid-cols-[20.5rem_1fr] lg:items-start">
        <div className="bl-scouting-column"><StatusPanel state={state} highlightKeys={highlightKeys} /></div>

        <div className="bl-live-column flex flex-col gap-4">
          <StadiumDiamond
            state={state}
            isClutch={decision?.kind === 'clutch'}
            clutchPrompt={decision?.prompt}
          />

          {report && (
            <section
              ref={reportPanel}
              tabIndex={-1}
              className={`bl-card bl-report-panel p-5 ${report.clutchMoment ? 'bl-clutch-hit' : ''}`}
              style={{ borderColor: TONE_RING[report.tone] }}
              aria-live="polite"
            >
              {broadcastFlash && (
                <div
                  key={`flash-${state.turnIndex}-${state.choices.length}-${report.headline}`}
                  className={`bl-broadcast-flash mb-3 flex flex-wrap items-center justify-between gap-2 ${broadcastFlash.styleClass}`}
                >
                  <span className="inline-flex items-center gap-2 text-[11px] font-black tracking-[0.18em]">
                    <span className="h-2 w-2 rounded-full bg-current animate-pulse" />
                    {broadcastFlash.kicker}
                  </span>
                  <span className="text-xs font-extrabold tracking-wide">{broadcastFlash.tag}</span>
                </div>
              )}

              <p className="text-[11px] font-bold tracking-[0.14em] text-slate-400">
                {report.clutchMoment ? 'CLUTCH REPORT · 關鍵局面' : report.label}
              </p>
              <div className="mt-1.5 flex items-center gap-3.5">
                {report.dice !== null && (
                  <DiceRoll
                    value={report.dice}
                    rollKey={`${state.turnIndex}-${state.choices.length}`}
                    intervened={report.destinyUsed}
                  />
                )}
                <h2 className="text-lg font-black leading-snug text-slate-50 sm:text-xl">{report.headline}</h2>
              </div>

              {report.dice !== null && <TrainingPayoff report={report} />}

              <div className="mt-3.5 space-y-2">
                {report.lines.map((line, index) => (
                  <p key={index} className="text-sm leading-relaxed text-slate-200/90">
                    {line}
                  </p>
                ))}
              </div>

              {report.season && (
                <p className="bl-num mt-3.5 rounded-xl border border-amber-400/25 bg-[#060c18]/80 px-3.5 py-2.5 font-mono text-xs font-bold text-amber-200">
                  {describeLine(report.season.line)}
                </p>
              )}

              {report.milestones.length > 0 && (
                <ul className="mt-3.5 space-y-1.5 rounded-xl border border-sky-400/45 bg-gradient-to-r from-sky-500/15 to-amber-500/10 p-3.5">
                  {report.milestones.map((milestone, index) => (
                    <li key={index} className="text-xs font-bold text-sky-100">
                      🏆 {milestone.text}
                    </li>
                  ))}
                </ul>
              )}

              {report.income !== null && report.income > 0 && (
                <p className="bl-num mt-3 text-xs font-bold text-emerald-300">
                  本季收入 {formatMoney(report.income)}
                  <span className="ml-2 font-normal text-slate-400">
                    生涯累計 {formatMoney(state.finance.earnings)}
                  </span>
                </p>
              )}

              <DeltaList deltas={report.deltas} />

              {(report.abilitiesUnlocked?.length ?? 0) > 0 && (
                <div className="mt-3.5 rounded-xl border border-sky-400/45 bg-sky-500/12 p-3.5">
                  {report.abilitiesUnlocked.map((id) => {
                    const ability = abilityById(id);
                    if (!ability) return null;
                    return (
                      <p key={id} className="text-xs text-sky-100">
                        <span className="font-black">✦ 特殊能力解鎖：{ability.label}</span>
                        <span className="mt-0.5 block text-sky-200/85">{ability.desc}</span>
                      </p>
                    );
                  })}
                </div>
              )}

              {report.traitsUnlocked.length > 0 && (
                <div className="mt-3.5 rounded-xl border border-amber-400/50 bg-amber-500/12 p-3.5">
                  {report.traitsUnlocked.map((id) => {
                    const trait = traitById(id);
                    if (!trait) return null;
                    return (
                      <p key={id} className="text-xs text-amber-100">
                        <span className="font-black">★ 特質覺醒：{trait.label}</span>
                        <span className="mt-0.5 block text-amber-200/85">{trait.desc}</span>
                      </p>
                    );
                  })}
                </div>
              )}

              {ended && (
                <TouchButton
                  label="看生涯總結 →"
                  ariaLabel="看生涯總結"
                  onClick={handleAcknowledge}
                  className="bl-career-cta mt-5 w-full text-base"
                />
              )}
            </section>
          )}

          {!ended && decision && (
            <section
              ref={decisionPanel}
              tabIndex={-1}
              className={`bl-card bl-decision-panel p-5 ${decision.kind === 'training' ? 'bl-training-workbench' : ''} ${decision.kind === 'clutch' ? 'bl-card-gold' : ''}`}
              data-decision-kind={decision.kind}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-md px-2 py-0.5 text-[10px] font-black tracking-[0.14em] ${
                    decision.kind === 'event'
                      ? 'border border-rose-400/40 bg-rose-500/15 text-rose-200'
                      : decision.kind === 'clutch'
                        ? 'border border-amber-400/50 bg-amber-500/20 text-amber-200'
                        : decision.kind === 'chapter'
                          ? 'border border-sky-400/40 bg-sky-500/15 text-sky-200'
                          : decision.kind === 'story'
                            ? 'border border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                            : 'border border-slate-500/40 bg-slate-800/70 text-amber-200'
                  }`}
                >
                  {decision.kind === 'event'
                    ? '高風險抉擇'
                    : decision.kind === 'clutch'
                      ? '比賽關鍵局面'
                      : decision.kind === 'chapter'
                        ? '生涯章節'
                        : decision.kind === 'story'
                          ? '人際事件'
                          : decision.title}
                </span>
                {decision.kind === 'event' && (
                  <p className="text-xs font-extrabold text-rose-300">{decision.title}</p>
                )}
                {decision.kind === 'clutch' && (
                  <p className="text-xs font-extrabold text-amber-300">{decision.title}</p>
                )}
                {decision.kind === 'chapter' && (
                  <p className="text-xs font-extrabold text-sky-300">{decision.title}</p>
                )}
                {decision.kind === 'story' && (
                  <p className="text-xs font-extrabold text-emerald-300">{decision.title}</p>
                )}
              </div>

              <h2 className="mt-2 whitespace-pre-line text-base font-medium leading-relaxed text-slate-100">
                {decision.prompt}
              </h2>

              {showDestinyToggle && (
                <button
                  type="button"
                  onClick={toggleDestiny}
                  disabled={!canAffordDestiny}
                  aria-pressed={destinyArmed}
                  className={`mt-3.5 flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-left transition disabled:cursor-not-allowed disabled:opacity-45 ${
                    destinyArmed
                      ? 'border-amber-400 bg-amber-500/18 shadow-[0_0_22px_rgba(251,191,36,0.32)]'
                      : 'border-slate-700/80 bg-[#060c18]/70 hover:border-amber-400/50'
                  }`}
                >
                  <span className="flex flex-col">
                    <span className="text-sm font-extrabold text-amber-200 flex items-center gap-1.5">
                      <span>✦ 傾注天命{destinyArmed ? '　已啟動' : ''}</span>
                      <kbd className="hidden rounded border border-amber-400/30 bg-slate-900 px-1 font-mono text-[9px] text-amber-300 sm:inline">
                        D
                      </kbd>
                    </span>
                    <span className="mt-0.5 text-[11px] leading-snug text-slate-300/80">
                      {decision?.kind === 'event'
                        ? canAffordDestiny
                          ? `消耗約 ${destinyCost} 天命：壓過代價或翻倍報酬（失敗仍可能受傷）；僅標示天命的選項生效`
                          : `天命不足：需約 ${destinyCost}，目前 ${state.meta.destiny}`
                        : canAffordDestiny
                          ? `消耗 ${DESTINY_COST} 天命，強行讓這次訓練骰出 6（大成功）`
                          : `天命不足：需 ${DESTINY_COST}，目前 ${state.meta.destiny}`}
                    </span>
                  </span>
                  <span className="bl-num shrink-0 rounded-lg border border-amber-400/35 bg-amber-500/10 px-2.5 py-1 font-mono text-xs font-black text-amber-300">
                    天命 {state.meta.destiny}
                  </span>
                </button>
              )}

              {decision.kind === 'training' && (
                <TrainingPlan
                  state={state}
                  optionId={activePreviewId}
                  quickConfirm={quickTraining}
                  isHoveredPreview={isHoveredPreview}
                  onToggleQuickConfirm={toggleQuickTraining}
                  onConfirm={() => {
                    if (selectedTrainingId) commitOption(selectedTrainingId);
                  }}
                />
              )}

              <div className={`mt-4 gap-2.5 ${decision.kind === 'training' ? 'bl-training-options' : 'flex flex-col'}`}>
                {decision.options.map((option) => {
                  const hotkey = pickable.findIndex((o) => o.id === option.id);
                  const trainingCost = decision.kind === 'training' ? previewTrainingPlan(state, option.id) : null;
                  const cardActionLabel = quickTraining
                    ? '點選即執行'
                    : selectedTrainingId === option.id
                      ? '已選・再點確認 ✓'
                      : '點選預覽';
                  return (
                    <button
                      key={option.id}
                      type="button"
                      disabled={option.disabled}
                      data-training-option={trainingCost ? option.id : undefined}
                      aria-pressed={trainingCost ? selectedTrainingId === option.id : undefined}
                      onClick={() => handleChooseOption(option.id)}
                      onMouseEnter={() => setHoveredOptionId(option.id)}
                      onMouseLeave={() => setHoveredOptionId(null)}
                      onFocus={() => setHoveredOptionId(option.id)}
                      onBlur={() => setHoveredOptionId(null)}
                      className="bl-choice min-h-16 px-4 py-3.5 text-left transition"
                    >
                      <span className="flex items-baseline gap-2">
                        {hotkey >= 0 && (
                          <kbd className="bl-num hidden shrink-0 rounded border border-slate-600/80 bg-[#060c18]/90 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300/85 sm:inline-block">
                            {hotkey + 1}
                          </kbd>
                        )}
                        <span className="text-base font-extrabold text-slate-50">{option.label}</span>
                        {option.veteranCraft && (
                          <span className="ml-auto rounded border border-amber-400/45 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                            老將火候
                          </span>
                        )}
                      </span>
                      <span className="mt-1 block text-xs leading-relaxed text-slate-300/80">
                        {option.disabled && option.disabledReason
                          ? `${option.hint}（${option.disabledReason}）`
                          : option.hint}
                      </span>
                      {trainingCost && <span className="bl-card-load">{state.pendingPrimaryId ? '合計課表' : '本課'}疲勞 <b className={trainingCost.fatigueChange > 0 ? 'bl-cost-up' : 'bl-cost-down'}>{signed(trainingCost.fatigueChange)}</b><span>{cardActionLabel}</span></span>}
                      {option.focus && option.focus.length > 0 && (
                        <span className="mt-2 flex flex-wrap gap-1">
                          {option.focus.map((key: AttrKey) => (
                            <span
                              key={key}
                              className="rounded-md border border-slate-600/50 bg-[#060c18]/75 px-2 py-0.5 text-[10px] font-semibold text-slate-200"
                            >
                              {ATTR_LABELS[key]}
                            </span>
                          ))}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 pt-2 border-t border-slate-700/40">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={!canUndo}
                  className="min-h-11 rounded-xl border border-slate-700/80 bg-[#060c18]/70 px-3.5 text-xs font-bold text-slate-300 transition hover:border-amber-400/50 hover:text-amber-200 disabled:opacity-35"
                >
                  ← 上一步
                </button>
                <p className="hidden text-right text-[10px] text-slate-400 sm:block">
                  按 1–{Math.min(pickable.length, 9)}{' '}
                  {decision.kind === 'training'
                    ? quickTraining
                      ? '直接執行・Q 預覽模式'
                      : '預覽（再按或 Enter 確認）・Q 單擊模式'
                    : '選擇'}
                  ・D 傾注天命・H 成績・M 靜音・Backspace 上一步
                </p>
              </div>
            </section>
          )}

          <section className="bl-card p-5">
            <button
              type="button"
              onClick={() => setShowCareer((v) => !v)}
              aria-expanded={showCareer}
              className="flex min-h-11 w-full items-center justify-between text-left"
            >
              <span className="text-sm font-extrabold text-slate-100">
                生涯成績
                <span className="bl-num ml-2 font-mono text-xs font-semibold text-amber-300/85">
                  {state.history.length} 季
                </span>
              </span>
              <span className="text-xs font-semibold text-slate-400">{showCareer ? '收起 ▲' : '展開 ▼'}</span>
            </button>
            {showCareer && (
              <div className="mt-3">
                <CareerTable history={state.history} />
              </div>
            )}
          </section>

          <section className="bl-card p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-slate-100">生涯日誌</h2>
              <span className="text-[10px] font-bold tracking-widest text-slate-500">PLAY-BY-PLAY LOG</span>
            </div>
            <ol className="mt-3 max-h-64 space-y-2.5 overflow-y-auto pr-1">
              {[...state.log].reverse().map((entry) => (
                <li
                  key={entry.id}
                  className={`border-l-2 pl-3 ${
                    entry.tone === 'great'
                      ? 'border-amber-400/70'
                      : entry.tone === 'good'
                        ? 'border-emerald-400/60'
                        : entry.tone === 'bad'
                          ? 'border-rose-400/60'
                          : 'border-slate-700'
                  }`}
                >
                  <p className="text-[10px] font-bold tracking-wider text-slate-500">{entry.label}</p>
                  <p
                    className={`text-xs leading-relaxed ${
                      entry.tone === 'great'
                        ? 'text-amber-200'
                        : entry.tone === 'good'
                          ? 'text-emerald-200'
                          : entry.tone === 'bad'
                            ? 'text-rose-200'
                            : 'text-slate-300'
                    }`}
                  >
                    {entry.text}
                  </p>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
      </div>
    </div>
  );
}
