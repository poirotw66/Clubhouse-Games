import { useState, type ReactElement } from 'react';
import { CLOCKWORK_KEEP_LORE } from '@clubhouse/shared/lore/puzzleStrategy';
import { OriginLoreModal } from '@clubhouse/shared/OriginLoreModal';
import { EnemyCodexModal } from './components/EnemyCodexModal';
import { FirstRunGuide } from './components/FirstRunGuide';
import { HotkeysCheatsheetModal } from './components/HotkeysCheatsheetModal';
import { MissionsModal } from './components/MissionsModal';
import { PlayingHud } from './components/PlayingHud';
import { RoutePractice } from './components/RoutePractice';
import { SetupScreen } from './components/SetupScreen';
import type { Difficulty, MapId } from './game/constants';
import { continueMissionIndex, missionById } from './game/missions';
import { useGameHotkeys } from './hooks/useGameHotkeys';
import { useGameStateSession } from './hooks/useGameStateSession';

import { Midnight } from './components/Midnight';
import { ledgerKey, readLedger, starCount } from './game/campaign';

type Screen = 'setup' | 'playing';

export default function App(): ReactElement {
  const [screen, setScreen] = useState<Screen>('setup');
  const [practice, setPractice] = useState(false);
  const [difficulty, setDifficulty] = useState<Difficulty>('standard');
  const [mapId, setMapId] = useState<MapId>('open');
  const [endless, setEndless] = useState(false);

  const [bestWave, setBestWave] = useState(0);
  const [bestScore, setBestScore] = useState(0);
  const [bestTime, setBestTime] = useState(0);

  const [showFirstRun, setShowFirstRun] = useState(false);
  const [showCodex, setShowCodex] = useState(false);
  const [showHotkeys, setShowHotkeys] = useState(false);
  const [showLore, setShowLore] = useState(false);
  const [showMissions, setShowMissions] = useState(false);

  const [midnight, setMidnight] = useState(false);
  const [saved, setSaved] = useState(true);
  const [ledger,setLedger] = useState(() => {
    try { return readLedger(localStorage.getItem(ledgerKey)); } catch { return readLedger(null); }
  });
  const reading = midnight || showFirstRun || showCodex || showHotkeys || showLore || showMissions;
  const session = useGameStateSession({
    reading,
    onClear: state => {
      if (!state.campaign) return;
      const index = state.campaign.chapter;
      const next = ledger.slice();
      next[index] = Math.max(next[index], starCount(state));
      setLedger(next);
      try { localStorage.setItem(ledgerKey, JSON.stringify(next)); setSaved(true); }
      catch { setSaved(false); }
    },
    difficulty,
    mapId,
    endless,
    screen,
    setScreen,
    setShowMissions,
    setBestWave,
    setBestScore,
    setBestTime,
  });

  useGameHotkeys({
    screen: practice ? 'practice' : screen,
    reading,
    paused: session.paused,
    stateRef: session.stateRef,
    togglePause: session.togglePause,
    toggleSpeed: session.toggleSpeed,
    setShowHotkeys,
    setSelectedTowerType: session.setSelectedTowerType,
    setSelectedTowerId: session.setSelectedTowerId,
    handleWindMainspring: session.handleWindMainspring,
    handleTriggerOverdrive: session.handleTriggerOverdrive,
    handleStartWave: session.handleStartWave,
    handleUndo: session.handleUndo,
    startGame: session.startGame,
    startDaily: session.startDaily,
    retryMission: session.retryMission,
    flashMessage: session.flashMessage,
  });

  const activeMission = session.activeMissionId ? (missionById(session.activeMissionId) ?? null) : null;
  const packContinue = continueMissionIndex(session.missionProgress.clearedCount);

  if (practice) return <RoutePractice onBack={() => setPractice(false)} />;

  return (
    <>
      {screen === 'setup' || !session.state ? (
        <SetupScreen
          difficulty={difficulty}
          setDifficulty={setDifficulty}
          mapId={mapId}
          setMapId={setMapId}
          endless={endless}
          setEndless={setEndless}
          missionProgress={session.missionProgress}
          dailyChallenge={session.dailyChallenge}
          dailyBest={session.dailyBest}
          bestWave={bestWave}
          bestScore={bestScore}
          bestTime={bestTime}
          onStartGame={session.startGame}
          onMidnight={() => setMidnight(true)}
          onStartPractice={() => setPractice(true)}
          onStartDaily={session.startDaily}
          onOpenGuide={() => setShowFirstRun(true)}
          onOpenCodex={() => setShowCodex(true)}
          onOpenHotkeys={() => setShowHotkeys(true)}
          onOpenLore={() => setShowLore(true)}
          onOpenMissions={() => setShowMissions(true)}
        />
      ) : (
        <PlayingHud
          state={session.state}
          battlefieldRef={session.battlefieldRef}
          hoverCell={session.hoverCell}
          setHoverCell={session.setHoverCell}
          selectedTowerType={session.selectedTowerType}
          setSelectedTowerType={session.setSelectedTowerType}
          selectedTowerId={session.selectedTowerId}
          setSelectedTowerId={session.setSelectedTowerId}
          shakeClass={session.shakeClass}
          message={session.message}
          paused={session.paused}
          reading={reading}
          gameSpeed={session.gameSpeed}
          bossAlertActive={session.bossAlertActive}
          activeMission={activeMission}
          missionProgress={session.missionProgress}
          lastMissionCleared={session.lastMissionCleared}
          dailyBest={session.dailyBest}
          bestWave={bestWave}
          bestScore={bestScore}
          toggleSpeed={session.toggleSpeed}
          togglePause={session.togglePause}
          handleUndo={session.handleUndo}
          handleCellClick={session.handleCellClick}
          handleStartWave={session.handleStartWave}
          handleUpgrade={session.handleUpgrade}
          handleSell={session.handleSell}
          handleTriggerOverdrive={session.handleTriggerOverdrive}
          handleWindMainspring={session.handleWindMainspring}
          flashMessage={session.flashMessage}
          backToSetup={session.backToSetup}
          viewCampaign={() => { session.backToSetup(); setMidnight(true); }}
          retryGame={session.state.campaign ? session.retryMission : activeMission ? session.retryMission : session.state.dailyDate ? session.startDaily : session.startGame}
          onOpenHotkeys={() => setShowHotkeys(true)}
          onOpenCodex={() => setShowCodex(true)}
          onOpenLore={() => setShowLore(true)}
        />
      )}

      {midnight && <Midnight ledger={ledger} saved={saved} onClose={() => setMidnight(false)}
        onStart={run => { setMidnight(false); session.startCampaign(run); }} />}
      <MissionsModal
        isOpen={showMissions}
        onClose={() => setShowMissions(false)}
        missionProgress={session.missionProgress}
        packContinue={packContinue}
        onStartMission={session.startMission}
      />
      {showFirstRun && <FirstRunGuide onClose={() => setShowFirstRun(false)} />}
      {showCodex && <EnemyCodexModal onClose={() => setShowCodex(false)} />}
      {showHotkeys && <HotkeysCheatsheetModal onClose={() => setShowHotkeys(false)} />}
      {showLore && (
        <OriginLoreModal dossier={CLOCKWORK_KEEP_LORE} onClose={() => setShowLore(false)} />
      )}
    </>
  );
}
