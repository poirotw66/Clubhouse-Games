import { useCallback, useLayoutEffect, useRef, useState } from 'react';

// Preserve partial seconds across pauses. Timer callbacks only refresh the display.
export function usePlayClock(active: boolean, run: object | null) {
  const bank = useRef(0);
  const since = useRef<number | null>(null);
  const [seconds, setSeconds] = useState(0);
  const read = useCallback(() => bank.current + (since.current == null ? 0 : performance.now() - since.current), []);
  const stop = useCallback(() => {
    bank.current = read();
    since.current = null;
  }, [read]);
  const reset = useCallback((ms: number) => {
    since.current = null;
    bank.current = ms;
    setSeconds(Math.floor(ms / 1000));
  }, []);

  useLayoutEffect(() => {
    if (!active) return;
    since.current = performance.now();
    let id: number;
    const tick = () => {
      const ms = read();
      setSeconds(Math.floor(ms / 1000));
      id = window.setTimeout(tick, Math.ceil(1000 - ms % 1000));
    };
    tick();
    return () => {
      window.clearTimeout(id);
      stop();
    };
  }, [active, run, read, stop]);
  return {seconds, read, reset, stop};
}
