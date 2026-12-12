import { currentVolume, volumeKey } from '@clubhouse/shared/mix';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BGM_TRACKS, getBgmUrl, pickRandomTrackIndex } from '../bgm';

const BGM_MUTED_KEY = 'koi-koi-bgm-muted';
const BGM_VOLUME = 0.35;

function syncLevel(audio: HTMLAudioElement, muted: boolean) {
  const level = currentVolume();
  audio.muted = muted || level === 0;
  try { audio.volume = BGM_VOLUME * level; } catch { /* System-controlled media volume. */ }
}

export function useBgm() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const trackIndexRef = useRef(pickRandomTrackIndex(-1));
  const unlockedRef = useRef(false);
  const [muted, setMutedState] = useState(() => {
    try { return localStorage.getItem(BGM_MUTED_KEY) === 'true'; } catch { return false; }
  });
  const mutedRef = useRef(muted);
  const [currentTitle, setCurrentTitle] = useState(BGM_TRACKS[trackIndexRef.current].title);

  const playTrack = useCallback((index: number) => {
    const track = BGM_TRACKS[index];
    trackIndexRef.current = index;
    setCurrentTitle(track.title);

    let audio = audioRef.current;
    if (!audio) {
      audio = new Audio();
      audio.loop = false;
      audioRef.current = audio;

      audio.addEventListener('ended', () => {
        playTrack(pickRandomTrackIndex(trackIndexRef.current));
      });
    }

    audio.src = getBgmUrl(track.file);
    syncLevel(audio, mutedRef.current);
    if (!mutedRef.current && unlockedRef.current) {
      void audio.play().catch(() => {});
    }
  }, []);

  useEffect(() => {
    playTrack(trackIndexRef.current);
    function updateVolume(event: StorageEvent) {
      if (audioRef.current && (!event.key || event.key === volumeKey)) {
        syncLevel(audioRef.current, mutedRef.current);
      }
    }
    window.addEventListener('storage', updateVolume);
    return () => {
      window.removeEventListener('storage', updateVolume);
      audioRef.current?.pause();
      audioRef.current = null;
    };
  }, [playTrack]);

  const unlock = useCallback(() => {
    if (unlockedRef.current) return;
    unlockedRef.current = true;
    const audio = audioRef.current;
    if (audio && !mutedRef.current) {
      void audio.play().catch(() => {});
    }
  }, []);

  const toggleMute = useCallback(() => {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMutedState(next);
    try { localStorage.setItem(BGM_MUTED_KEY, String(next)); } catch { /* Session only. */ }

    const audio = audioRef.current;
    if (!audio) return;

    syncLevel(audio, next);
    if (!next) {
      unlockedRef.current = true;
      void audio.play().catch(() => {});
    }
  }, []);

  return { muted, toggleMute, unlock, currentTitle };
}
