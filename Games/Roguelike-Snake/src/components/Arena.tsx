import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { GRID } from '../game/config';
import { drawArena } from '../render/draw';
import type { GameState } from '../game/types';

export type ArenaHandle = HTMLDivElement & {
  draw: (state: GameState, alpha: number) => void;
};

/** Canvas host: owns sizing/DPR, exposes an imperative draw so the loop lives in App. */
export const Arena = forwardRef<ArenaHandle>(function Arena(_props, ref) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const cellRef = useRef(16);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const size = Math.max(200, Math.floor(wrap.clientWidth));
      const cell = Math.floor((size / GRID) * dpr) / dpr;
      const pixel = cell * GRID;

      canvas.style.width = `${pixel}px`;
      canvas.style.height = `${pixel}px`;
      canvas.width = Math.round(pixel * dpr);
      canvas.height = Math.round(pixel * dpr);
      cellRef.current = cell;

      const ctx = canvas.getContext('2d');
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(wrap);
    return () => observer.disconnect();
  }, []);

  useImperativeHandle(
    ref,
    () => {
      const el = wrapRef.current;
      if (!el) {
        return {} as ArenaHandle;
      }
      return Object.assign(el, {
        draw(state: GameState, alpha: number) {
          const ctx = canvasRef.current?.getContext('2d');
          if (!ctx) return;
          drawArena(ctx, state, alpha, cellRef.current);
        },
      });
    },
    [],
  );

  return (
    <div ref={wrapRef} className="w-full flex justify-center">
      <div className="relative rounded-2xl p-[3px] bg-gradient-to-br from-amber-500/45 via-emerald-700/35 to-amber-700/45 shadow-[0_0_46px_rgba(16,185,129,0.22),0_12px_32px_rgba(0,0,0,0.75)]">
        <div className="relative rounded-[14px] overflow-hidden bg-slate-950">
          <canvas
            ref={canvasRef}
            className="block rounded-[13px] border border-amber-400/20 touch-none"
          />
          {/* Gilded dark-fantasy dungeon corner flourishes */}
          <div className="pointer-events-none absolute top-1.5 left-1.5 w-4 h-4 border-t-2 border-l-2 border-amber-400/85 rounded-tl-sm shadow-[0_0_8px_rgba(251,191,36,0.45)]" />
          <div className="pointer-events-none absolute top-1.5 right-1.5 w-4 h-4 border-t-2 border-r-2 border-amber-400/85 rounded-tr-sm shadow-[0_0_8px_rgba(251,191,36,0.45)]" />
          <div className="pointer-events-none absolute bottom-1.5 left-1.5 w-4 h-4 border-b-2 border-l-2 border-amber-400/85 rounded-bl-sm shadow-[0_0_8px_rgba(251,191,36,0.45)]" />
          <div className="pointer-events-none absolute bottom-1.5 right-1.5 w-4 h-4 border-b-2 border-r-2 border-amber-400/85 rounded-br-sm shadow-[0_0_8px_rgba(251,191,36,0.45)]" />
          <div className="pointer-events-none absolute top-2.5 left-2.5 w-1.5 h-1.5 rounded-full bg-emerald-400/85 shadow-[0_0_6px_rgba(52,211,153,0.9)]" />
          <div className="pointer-events-none absolute top-2.5 right-2.5 w-1.5 h-1.5 rounded-full bg-emerald-400/85 shadow-[0_0_6px_rgba(52,211,153,0.9)]" />
          <div className="pointer-events-none absolute bottom-2.5 left-2.5 w-1.5 h-1.5 rounded-full bg-emerald-400/85 shadow-[0_0_6px_rgba(52,211,153,0.9)]" />
          <div className="pointer-events-none absolute bottom-2.5 right-2.5 w-1.5 h-1.5 rounded-full bg-emerald-400/85 shadow-[0_0_6px_rgba(52,211,153,0.9)]" />
        </div>
      </div>
    </div>
  );
});
