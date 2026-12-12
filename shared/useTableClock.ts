import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

function subscribe(notify: () => void) {
  document.addEventListener('visibilitychange', notify);
  return () => document.removeEventListener('visibilitychange', notify);
}

const hidden = () => document.hidden;

/** Keep fractional seconds across pauses, so repeated trips to help cannot erase play time. */
export function useTableClock(suspended: boolean) {
  const background = useSyncExternalStore(subscribe, hidden, () => true);
  const paused = suspended || background;
  const [elapsedSec, setElapsedSec] = useState(0);
  const accumulated = useRef(0);
  const start = useRef(0);
  const resetClock = useCallback(() => {
    accumulated.current = 0;
    start.current = performance.now();
    setElapsedSec(0);
  }, []);

  useEffect(() => {
    if (paused) return;
    start.current = performance.now();
    const elapsed = () => accumulated.current + (performance.now() - start.current);
    let timer: number;
    const tick = () => {
      const ms = elapsed();
      setElapsedSec(Math.floor(ms / 1000));
      timer = window.setTimeout(tick, Math.ceil(1000 - ms % 1000));
    };
    tick();
    return () => {
      window.clearTimeout(timer);
      accumulated.current = elapsed();
    };
  }, [paused]);

  return { elapsedSec, paused, resetClock };
}
