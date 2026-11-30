import { useEffect, useRef, useState, type ReactElement } from 'react';
import {
  createAttractState,
  createAutoCommander,
  stepAutoCommander,
  type AutoCommander,
} from '../game/autoCommander';
import { FIXED_DT } from '../game/constants';
import type { Cell, GameState } from '../game/types';
import { Battlefield } from './Battlefield';

const noopHover = (_cell: Cell | null): void => {};
const noopClick = (_x: number, _y: number): void => {};

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export interface AttractBackdropProps {
  onWaveChange?: (wave: number) => void;
}

/**
 * Self-contained AI attract demo backdrop.
 * Runs the AutoCommander combat simulation loop internally without causing
 * 60Hz full-application React re-renders on the title screen.
 */
export function AttractBackdrop({ onWaveChange }: AttractBackdropProps): ReactElement {
  const [attractState, setAttractState] = useState<GameState | null>(null);
  const attractCommanderRef = useRef<AutoCommander | null>(null);
  const attractStateRef = useRef<GameState | null>(null);
  const onWaveChangeRef = useRef(onWaveChange);
  onWaveChangeRef.current = onWaveChange;
  const lastReportedWaveRef = useRef<number>(1);

  useEffect(() => {
    let commander = createAutoCommander({
      difficulty: 'relaxed',
      endless: true,
      actionIntervalSec: 0.6,
      mapId: 'corridor',
    });
    let demo = createAttractState(commander);

    // Fast-forward initial simulation ticks so the title screen opens with an active fortification
    for (let i = 0; i < 210; i += 1) {
      const stepped = stepAutoCommander(commander, demo, FIXED_DT);
      commander = stepped.commander;
      demo = stepped.state;
    }

    attractCommanderRef.current = commander;
    attractStateRef.current = demo;
    setAttractState(demo);
    lastReportedWaveRef.current = demo.wave;
    onWaveChangeRef.current?.(demo.wave);

    if (prefersReducedMotion()) return;

    let raf = 0;
    let last = performance.now();
    let acc = 0;

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dtReal = Math.min(0.25, (now - last) / 1000);
      last = now;
      if (document.hidden) return;

      let curCmd = attractCommanderRef.current;
      let curDemo = attractStateRef.current;
      if (!curCmd || !curDemo) return;

      acc += dtReal;
      let iterations = 0;
      while (acc >= FIXED_DT && iterations < 12) {
        const res = stepAutoCommander(curCmd, curDemo, FIXED_DT);
        curCmd = res.commander;
        curDemo = res.state;
        acc -= FIXED_DT;
        iterations += 1;
      }

      if (curDemo !== attractStateRef.current) {
        attractCommanderRef.current = curCmd;
        attractStateRef.current = curDemo;
        setAttractState(curDemo);

        if (curDemo.wave !== lastReportedWaveRef.current) {
          lastReportedWaveRef.current = curDemo.wave;
          onWaveChangeRef.current?.(curDemo.wave);
        }
      }
    };

    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      attractCommanderRef.current = null;
      attractStateRef.current = null;
    };
  }, []);

  if (!attractState) {
    return <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none select-none" data-testid="attract-battlefield" aria-hidden="true" />;
  }

  return (
    <div
      className="fixed inset-0 z-0 overflow-hidden pointer-events-none select-none"
      data-testid="attract-battlefield"
      aria-hidden="true"
    >
      <div className="ck-attract-backdrop">
        <div className="ck-attract-stage">
          <Battlefield
            state={attractState}
            hoverCell={null}
            selectedTowerType={null}
            selectedTowerId={null}
            onCellHover={noopHover}
            onCellClick={noopClick}
            isAttract={true}
          />
        </div>
      </div>
      <div className="ck-attract-vignette" />
    </div>
  );
}
