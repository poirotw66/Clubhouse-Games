import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

/** At most one action is pending. Pauses preserve the remaining reveal time. */
export function useTurnDelay(overlayOpen: boolean) {
  const [hidden, setHidden] = useState(() => document.hidden);
  const [step, setStep] = useState<{ run: () => void; ms: number } | null>(null);
  const remaining = useRef(0);
  const paused = hidden || overlayOpen;

  useEffect(() => {
    const sync = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);

  const schedule = useCallback((run: () => void, ms: number) => {
    setStep({ run, ms });
  }, []);
  const cancel = useCallback(() => setStep(null), []);

  useLayoutEffect(() => {
    remaining.current = step?.ms ?? 0;
  }, [step]);

  useLayoutEffect(() => {
    if (!step || paused) return;
    const start = performance.now();
    const timer = window.setTimeout(() => {
      setStep(null);
      step.run();
    }, remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current = Math.max(0, remaining.current - (performance.now() - start));
    };
  }, [step, paused]);

  return { schedule, cancel, paused };
}
