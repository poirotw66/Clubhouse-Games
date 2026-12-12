import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BackToMenu } from '@clubhouse/shared/BackToMenu';
import { OriginLoreModal } from '@clubhouse/shared/OriginLoreModal';
import { BASEBALL_LIFE_LORE } from '@clubhouse/shared/lore/sportsArcade';
import { playCapture, playGoal, playLose, playScore, playWin } from '@clubhouse/shared/synthAudio';
import {
  applyChallengeResult,
  challengeById,
  challengeIndexById,
  isChallengeCleared,
} from './game/challenges';
import type { CareerChallenge } from './game/challenges';
import { POSITIONS } from './game/config';
import { acknowledge, createGame, resolve } from './game/engine';
import { normalizeSeedCode, randomSeedCode } from './game/rng';
import { evaluate } from './game/achievements';
import type { Achievement, AchievementProgress } from './game/achievements';
import { recordCareerEncyclopedia } from './game/encyclopedia';
import type { EncyclopediaProgress } from './game/encyclopedia';
import { pendingFromCareer } from './game/legacy';
import type { LegacyOption } from './game/legacy';
import {
  clearGame,
  clearPendingLegacy,
  loadAchievements,
  loadArchive,
  loadChallengeProgress,
  loadEncyclopedia,
  loadGame,
  loadPendingLegacy,
  loadRecords,
  pushArchive,
  saveAchievements,
  saveChallengeProgress,
  saveEncyclopedia,
  saveGame,
  savePendingLegacy,
  saveRecords,
} from './game/storage';
import type { ArchiveEntry } from './game/storage';
import type { ChallengeProgress } from './game/challenges';
import { applyCareerToRecords } from './game/records';
import type { PersonalRecords } from './game/records';
import type { GameState, Position } from './game/types';
import { CreateScreen } from './components/CreateScreen';
import { FirstRunGuide } from './components/FirstRunGuide';
import { PlayScreen } from './components/PlayScreen';

import { TitleScreen } from './components/TitleScreen';

const SummaryScreen = React.lazy(() => import('./components/SummaryScreen').then(module => ({ default: module.SummaryScreen })));
const Ninth = React.lazy(() => import('./components/Ninth'));

type Screen = 'ninth' | 'title' | 'create' | 'play' | 'summary';

/** `?seed=64aa2bl7` opens the title screen on someone else's world. */
function seedFromUrl(): string {
  try {
    const param = new URLSearchParams(window.location.search).get('seed');
    return param ? normalizeSeedCode(param) : randomSeedCode();
  } catch {
    return randomSeedCode();
  }
}

function updateSeedUrl(code: string): void {
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('seed', code);
    window.history.replaceState({}, '', url.toString());
  } catch {
    // URL write is best-effort cosmetic for shareable replays.
  }
}

export default function App(): React.ReactElement {
  const [screen, setScreen] = useState<Screen>('title');
  const [seedCode, setSeedCode] = useState(seedFromUrl);
  const [state, setState] = useState<GameState | null>(null);
  // Undo stack. This is safe rather than a re-roll: `rng()` in the engine seeds
  // every random draw on (purpose, turnIndex, choices.length), so stepping back
  // and picking the *same* option reproduces the identical outcome. It undoes a
  // misclick, not a bad roll.
  const [history, setHistory] = useState<GameState[]>([]);
  const [saved, setSaved] = useState<GameState | null>(() => loadGame());
  const [archive, setArchive] = useState<ArchiveEntry[]>(() => loadArchive());
  const [achievements, setAchievements] = useState<AchievementProgress>(() => loadAchievements());
  const [records, setRecords] = useState<PersonalRecords>(() => loadRecords());
  const [encyclopedia, setEncyclopedia] = useState<EncyclopediaProgress>(() => loadEncyclopedia());
  const [pendingLegacy, setPendingLegacy] = useState(() => loadPendingLegacy());
  const [challengeProgress, setChallengeProgress] = useState<ChallengeProgress>(() =>
    loadChallengeProgress(),
  );
  const [activeChallengeId, setActiveChallengeId] = useState<string | null>(null);
  const [challengeResult, setChallengeResult] = useState<boolean | null>(null);
  const [justUnlocked, setJustUnlocked] = useState<Achievement[]>([]);
  // The career invitation teaches progressively; full instructions stay opt-in.
  const [showFirstRun, setShowFirstRun] = useState(false);
  const [showLore, setShowLore] = useState(false);
  const summarySfxKey = useRef<string | null>(null);

  const activeChallenge: CareerChallenge | null = activeChallengeId
    ? (challengeById(activeChallengeId) ?? null)
    : null;

  // Persist after every turn so a closed tab does not cost a career.
  useEffect(() => {
    // The retirement report is resumable until the player opens the summary.
    if (state) saveGame(state);
  }, [state]);

  // Screens are swapped in place, so the window keeps whatever scroll position
  // the last one left behind. The buttons that move between screens sit at the
  // bottom of long pages, which meant the next screen opened part-way down with
  // its header scrolled off above the viewport.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen]);

  // Career summary keeps its own long-form UI (not ResultOverlay); still share
  // suite SFX so retirement lands with the same feedback as other games.
  useEffect(() => {
    if (screen !== 'summary' || !state?.summary) {
      if (screen !== 'summary') summarySfxKey.current = null;
      return;
    }
    const key = `${state.seedCode}:${state.summary.hofScore}:${state.summary.verdict}:${challengeResult ?? 'free'}`;
    if (summarySfxKey.current === key) return;
    summarySfxKey.current = key;
    if (activeChallenge && challengeResult !== null) {
      if (challengeResult) playWin();
      else playLose();
      return;
    }
    const hof = state.summary.hofScore;
    if (hof >= 1450) playWin();
    else if (hof >= 380) playGoal();
    else playLose();
  }, [screen, state, activeChallenge, challengeResult]);

  const finish = useCallback(
    (finished: GameState) => {
      if (!finished.summary) return;
      setArchive(
        pushArchive({
          seedCode: finished.seedCode,
          name: finished.name,
          position: POSITIONS.find((p) => p.id === finished.position)?.label ?? finished.position,
          positionId: finished.position,
          verdict: finished.summary.verdict,
          hofScore: finished.summary.hofScore,
          traits: finished.traits,
        }),
      );
      // Achievements read the freshly loaded progress rather than component state
      // so that a second tab finishing a career cannot silently roll this one back.
      const result = evaluate(finished, loadAchievements());
      saveAchievements(result.progress);
      setAchievements(result.progress);
      setJustUnlocked(result.unlocked);

      const nextRecords = applyCareerToRecords(finished, loadRecords());
      saveRecords(nextRecords);
      setRecords(nextRecords);

      const nextEncyclopedia = recordCareerEncyclopedia(loadEncyclopedia(), finished);
      saveEncyclopedia(nextEncyclopedia);
      setEncyclopedia(nextEncyclopedia);

      const challengeId = finished.challengeId;
      const challenge = challengeId ? challengeById(challengeId) : undefined;
      if (challenge) {
        const index = challengeIndexById(challenge.id);
        const applied = applyChallengeResult(loadChallengeProgress(), index, finished);
        saveChallengeProgress(applied.progress);
        setChallengeProgress(applied.progress);
        setChallengeResult(applied.cleared || isChallengeCleared(challenge, finished));
      } else {
        setChallengeResult(null);
        // Free play: offer New Game+ inherit for the next career.
        const legacy = pendingFromCareer(finished);
        if (legacy) {
          savePendingLegacy(legacy);
          setPendingLegacy(legacy);
        }
      }

      clearGame();
      setSaved(null);
    },
    [],
  );

  const beginFreePlay = useCallback((code: string) => {
    const normalized = normalizeSeedCode(code);
    setActiveChallengeId(null);
    setChallengeResult(null);
    setSeedCode(normalized);
    setScreen('create');
  }, []);

  const beginChallenge = useCallback((challengeId: string) => {
    const challenge = challengeById(challengeId);
    if (!challenge) return;
    setActiveChallengeId(challenge.id);
    setChallengeResult(null);
    setSeedCode(challenge.seedCode);
    setScreen('create');
  }, []);

  const handleCreate = useCallback(
    (input: {
      name: string;
      position: Position;
      originId: string;
      legacy?: LegacyOption | null;
    }) => {
      if (saved && !window.confirm(`建立新球員會覆蓋 ${saved.name}（${saved.age} 歲）的生涯進度。確定開始？`)) return;
      const challenge = activeChallengeId ? challengeById(activeChallengeId) : null;
      const position = challenge?.position ?? input.position;
      const code = challenge?.seedCode ?? seedCode;
      updateSeedUrl(code);
      setSeedCode(code);
      const legacy = challenge ? null : input.legacy ?? null;
      setState(
        createGame({
          seedCode: code,
          name: input.name,
          originId: input.originId,
          position,
          challengeId: challenge?.id ?? null,
          legacy,
        }),
      );
      if (legacy) {
        clearPendingLegacy();
        setPendingLegacy(null);
      }
      setHistory([]);
      setScreen('play');
    },
    [seedCode, activeChallengeId, saved],
  );

  const handleChoose = useCallback(
    (optionId: string, useDestiny = false) => {
      if (!state) return;
      // Twenty steps is well over a high-school year of turns — enough to walk
      // back a mistake, bounded so a full career does not hold forty-plus
      // complete game states.
      setHistory((prev) => [...prev.slice(-19), state]);
      const next = resolve(state, optionId, useDestiny);
      // M2 clutch feedback: a short hit-stop cue so the plate appearance lands.
      if (next.report?.clutchMoment) {
        if (next.report.tone === 'great') playGoal();
        else if (next.report.tone === 'good') playScore();
        else if (next.report.tone === 'bad') playLose();
        else playCapture();
      }
      setState(next);
    },
    [state],
  );

  const handleUndo = useCallback(() => {
    setHistory((prev) => {
      if (prev.length === 0) return prev;
      setState(prev[prev.length - 1]);
      return prev.slice(0, -1);
    });
  }, []);

  // Deliberately not a functional setState: archiving and screen changes are
  // side effects, and StrictMode runs updaters twice, which would file the
  // finished career into the archive twice over.
  const handleAcknowledge = useCallback(() => {
    if (!state) return;
    // The retirement report is the last thing to read before the summary.
    if (state.retired) {
      finish(state);
      setScreen('summary');
      return;
    }
    setState(acknowledge(state));
  }, [state, finish]);

  const backToTitle = useCallback(() => {
    clearGame();
    setSaved(null);
    setState(null);
    setHistory([]);
    setActiveChallengeId(null);
    setChallengeResult(null);
    setSeedCode(randomSeedCode());
    setScreen('title');
  }, []);

  const returnToMenu = useCallback(() => {
    if (screen === 'play') setSaved(state);
    if (screen === 'create' && saved) setSeedCode(saved.seedCode);
    setScreen('title');
  }, [screen, state, saved]);

  const retryChallenge = useCallback(() => {
    if (!activeChallengeId) {
      backToTitle();
      return;
    }
    const challenge = challengeById(activeChallengeId);
    if (!challenge) {
      backToTitle();
      return;
    }
    setState(null);
    setHistory([]);
    setChallengeResult(null);
    setSeedCode(challenge.seedCode);
    setScreen('create');
  }, [activeChallengeId, backToTitle]);

  return (
    <>
      <BackToMenu onBackToTitle={screen !== 'title' ? returnToMenu : undefined} />
      {showFirstRun && <FirstRunGuide onClose={() => setShowFirstRun(false)} />}
      {showLore && (
        <OriginLoreModal dossier={BASEBALL_LIFE_LORE} onClose={() => setShowLore(false)} />
      )}
      {screen === 'ninth' && (
        <React.Suspense fallback={<p className="pt-24 text-center" role="status">開場準備中…</p>}>
          <Ninth onLeave={() => setScreen('title')} />
        </React.Suspense>
      )}
      {screen === 'title' && (
        <TitleScreen
          onFeature={() => setScreen('ninth')}
          initialSeed={seedCode}
          saved={saved}
          archive={archive}
          achievements={achievements}
          records={records}
          encyclopedia={encyclopedia}
          pendingLegacy={pendingLegacy}
          challengeProgress={challengeProgress}
          onShowHowTo={() => setShowFirstRun(true)}
          onOpenLore={() => setShowLore(true)}
          onStart={beginFreePlay}
          onStartChallenge={beginChallenge}
          onContinue={() => {
            if (!saved) return;
            setState(saved);
            setHistory([]);
            updateSeedUrl(saved.seedCode);
            setSeedCode(saved.seedCode);
            // The saved career owns its challenge, even if another challenge
            // was previewed and cancelled on the title screen.
            const savedChallengeId = saved.challengeId ?? null;
            setActiveChallengeId(savedChallengeId);
            setChallengeResult(null);
            setScreen('play');
          }}
        />
      )}

      {screen === 'create' && (
        <CreateScreen
          seedCode={seedCode}
          challenge={activeChallenge}
          pendingLegacy={activeChallenge ? null : pendingLegacy}
          onCreate={handleCreate}
          onBack={returnToMenu}
        />
      )}

      {screen === 'play' && state && (
        <PlayScreen
          state={state}
          challenge={activeChallenge}
          onChoose={handleChoose}
          onAcknowledge={handleAcknowledge}
          onUndo={handleUndo}
          canUndo={history.length > 0}
          onOpenLore={() => setShowLore(true)}
          isLoreOpen={showLore}
          onQuit={() => {
            if (window.confirm(`放棄這段人生會刪除 ${state.name} 的進度。確定放棄？`)) backToTitle();
          }}
        />
      )}

      {screen === 'summary' && state && (
        <React.Suspense fallback={<p role="status" className="pt-24 text-center">整理生涯戰報…</p>}>
          <SummaryScreen
            state={state}
            unlocked={justUnlocked}
            challenge={activeChallenge}
            challengeCleared={challengeResult}
            onRestart={backToTitle}
            onSameSeed={() => {
              setActiveChallengeId(null);
              setChallengeResult(null);
              setState(null);
              setScreen('create');
            }}
            onRetryChallenge={activeChallenge ? retryChallenge : undefined}
          />
        </React.Suspense>
      )}
    </>
  );
}
