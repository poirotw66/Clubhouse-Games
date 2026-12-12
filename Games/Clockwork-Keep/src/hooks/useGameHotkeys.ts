import { useEffect } from 'react';
import type { TowerType } from '../game/constants';
import { isTowerAllowed } from '../game/missions';
import type { GameState } from '../game/types';

export const TOWER_HOTKEYS: Record<string, TowerType> = {
  '1': 'crossbow',
  '2': 'grinder',
  '3': 'frost',
  '4': 'coil',
  '5': 'hammer',
  '6': 'mortar',
};

export interface GameHotkeysOptions {
  reading: boolean;
  paused: boolean;
  screen: 'setup' | 'playing' | 'practice';
  stateRef: React.RefObject<GameState | null>;
  togglePause: () => void;
  toggleSpeed: () => void;
  setShowHotkeys: (show: boolean) => void;
  setSelectedTowerType: React.Dispatch<React.SetStateAction<TowerType | null>>;
  setSelectedTowerId: (id: number | null) => void;
  handleWindMainspring: () => void;
  handleTriggerOverdrive: () => void;
  handleStartWave: () => void;
  handleUndo: () => void;
  startGame: () => void;
  startDaily: () => void;
  retryMission: () => void;
  flashMessage: (msg: string) => void;
}

export function useGameHotkeys({
  reading,
  paused,
  screen,
  stateRef,
  togglePause,
  toggleSpeed,
  setShowHotkeys,
  setSelectedTowerType,
  setSelectedTowerId,
  handleWindMainspring,
  handleTriggerOverdrive,
  handleStartWave,
  handleUndo,
  startGame,
  startDaily,
  retryMission,
  flashMessage,
}: GameHotkeysOptions): void {
  useEffect(() => {
    if (screen === 'practice' || reading) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const target = e.target;
      if (target instanceof HTMLElement && (target.matches('input, textarea, select') || target.isContentEditable)) {
        return;
      }

      if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        e.preventDefault();
        togglePause();
        return;
      }

      if (paused) return;
      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setShowHotkeys(true);
        return;
      }

      if (screen !== 'playing') return;

      if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        toggleSpeed();
        return;
      }

      if (e.key in TOWER_HOTKEYS) {
        const type = TOWER_HOTKEYS[e.key];
        const cur = stateRef.current;
        if (cur && !isTowerAllowed(cur, type)) {
          flashMessage('此任務不開放該塔種');
          return;
        }
        setSelectedTowerType((t) => (t === type ? null : type));
        setSelectedTowerId(null);
        return;
      }

      if (e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        handleWindMainspring();
        return;
      }

      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        handleTriggerOverdrive();
        return;
      }

      if (e.key === ' ') {
        if (target instanceof HTMLElement && target.closest('button, a, summary')) return;
        e.preventDefault();
        const cur = stateRef.current;
        if (!cur) return;
        if (cur.phase === 'won' || cur.phase === 'lost') {
          if (cur.missionId || cur.campaign) retryMission();
          else if (cur.dailyDate) startDaily();
          else startGame();
        } else {
          handleStartWave();
        }
        return;
      }

      if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        handleUndo();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    reading,
    paused,
    screen,
    stateRef,
    togglePause,
    toggleSpeed,
    setShowHotkeys,
    setSelectedTowerType,
    setSelectedTowerId,
    handleWindMainspring,
    handleTriggerOverdrive,
    handleStartWave,
    handleUndo,
    startGame,
    startDaily,
    retryMission,
    flashMessage,
  ]);
}
