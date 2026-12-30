import { useEffect, useRef, type ReactElement } from 'react';

interface SpeedWarpCanvasProps {
  speed: number;
  boosting: boolean;
  dashing: boolean;
  fever: boolean;
  overdrive?: boolean;
  slipstreaming?: boolean;
  nearMiss?: boolean;
  active: boolean;
}

interface WarpState {
  speed: number;
  boosting: boolean;
  dashing: boolean;
  fever: boolean;
  overdrive: boolean;
  slipstreaming: boolean;
  nearMiss: boolean;
}

interface Streak {
  angle: number;
  dist: number;
  speed: number;
  length: number;
  hue: string;
}

export function SpeedWarpCanvas({
  speed,
  boosting,
  dashing,
  fever,
  overdrive = false,
  slipstreaming = false,
  nearMiss = false,
  active,
}: SpeedWarpCanvasProps): ReactElement {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<WarpState>({
    speed,
    boosting,
    dashing,
    fever,
    overdrive,
    slipstreaming,
    nearMiss,
  });

  stateRef.current.speed = speed;
  stateRef.current.boosting = boosting;
  stateRef.current.dashing = dashing;
  stateRef.current.fever = fever;
  stateRef.current.overdrive = overdrive;
  stateRef.current.slipstreaming = slipstreaming;
  stateRef.current.nearMiss = nearMiss;

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;
    let centerX = 0;
    let centerY = 0;
    let maxDist = 0;
    const isCompact =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(pointer: coarse) and (max-width: 900px)').matches;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width;
      canvas.height = height;
      centerX = width * 0.5;
      centerY = height * 0.42; // Match horizon vanishing point
      maxDist = Math.hypot(centerX, centerY) * 1.08;
    };

    resize();
    window.addEventListener('resize', resize);

    const MAX_STREAKS = isCompact ? 46 : 74;
    const streaks: Streak[] = [];

    const pickStreakColor = (st: WarpState, idx: number): string => {
      if (st.overdrive) return idx % 3 === 0 ? '#fef08a' : idx % 2 === 0 ? '#fbbf24' : '#f472b6';
      if (st.nearMiss) return idx % 2 === 0 ? '#67e8f9' : '#a3e635';
      if (st.fever) return idx % 2 === 0 ? '#f472b6' : '#e879f9';
      if (st.boosting) return idx % 2 === 0 ? '#facc15' : '#67e8f9';
      if (st.dashing) return '#a3e635';
      if (st.slipstreaming) return idx % 3 === 0 ? '#e0f2fe' : '#38bdf8';
      return '#22d3ee';
    };

    const pickAngle = (slip: boolean): number => {
      if (!slip) return Math.random() * Math.PI * 2;
      // Focus slipstream draft lines along the left/right peripheral corridors
      const side = Math.random() < 0.5 ? 0 : Math.PI;
      return side + (Math.random() - 0.5) * 1.15;
    };

    const initState = stateRef.current;
    for (let i = 0; i < MAX_STREAKS; i++) {
      streaks.push({
        angle: pickAngle(initState.slipstreaming),
        dist: 42 + Math.random() * maxDist,
        speed: 1.5 + Math.random() * 2.2,
        length: 20 + Math.random() * 42,
        hue: pickStreakColor(initState, i),
      });
    }

    let lastTime = performance.now();

    const loop = (time: number) => {
      const dt = Math.min(0.05, (time - lastTime) / 1000);
      lastTime = time;

      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, width, height);

      const st = stateRef.current;
      const speedFactor = Math.max(0.6, st.speed / 28);
      const isOverdrive = st.overdrive;
      const isHyper = st.boosting || st.dashing || st.fever || isOverdrive;
      const isNear = st.nearMiss;
      const isSlip = st.slipstreaming && !isHyper;

      const activeCount = isOverdrive
        ? MAX_STREAKS
        : isHyper || isNear
          ? Math.round(MAX_STREAKS * 0.85)
          : isSlip
            ? Math.round(MAX_STREAKS * 0.72)
            : Math.round(MAX_STREAKS * 0.52);

      const speedMult = isOverdrive
        ? 4.8
        : isHyper
          ? 3.65
          : isNear
            ? Math.max(2.9, speedFactor * 1.8)
            : isSlip
              ? Math.max(2.2, speedFactor * 1.55)
              : speedFactor;

      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      const baseWidth = isOverdrive ? 3.4 : isHyper ? 2.6 : isNear ? 2.3 : isSlip ? 1.9 : 1.45;

      for (let i = 0; i < activeCount; i++) {
        const s = streaks[i];
        s.dist += s.speed * speedMult * 295 * dt;
        if (s.dist > maxDist) {
          s.dist = 38 + Math.random() * 88;
          s.angle = pickAngle(isSlip);
          s.speed = (isOverdrive ? 2.1 : isHyper ? 1.7 : 1.4) + Math.random() * 2.1;
          s.length =
            (isOverdrive ? 72 : isHyper ? 52 : isNear ? 44 : isSlip ? 38 : 22) +
            Math.random() * (isOverdrive ? 105 : isHyper ? 78 : isNear ? 62 : isSlip ? 50 : 36);
          s.hue = pickStreakColor(st, i);
        }

        const cos = Math.cos(s.angle);
        const sin = Math.sin(s.angle);

        const startX = centerX + cos * s.dist;
        const startY = centerY + sin * s.dist;
        const streakLen =
          s.length * (isOverdrive ? 2.85 : isHyper ? 2.35 : isNear ? 1.95 : isSlip ? 1.65 : 1.25);
        const endX = centerX + cos * (s.dist + streakLen);
        const endY = centerY + sin * (s.dist + streakLen);

        const norm = s.dist / maxDist;
        const peakAlpha = isOverdrive
          ? 0.96
          : isHyper
            ? 0.86
            : isNear
              ? 0.78
              : isSlip
                ? 0.68
                : 0.44;
        const alpha = Math.sin(norm * Math.PI) * peakAlpha;

        if (alpha > 0.02) {
          const strokeColor =
            isOverdrive || isNear || isSlip ? pickStreakColor(st, i) : s.hue;
          ctx.lineWidth = baseWidth * (0.65 + norm * 0.75);
          ctx.strokeStyle = strokeColor;
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.moveTo(startX, startY);
          ctx.lineTo(endX, endY);
          ctx.stroke();

          // Hot incandescent leading tip during Overdrive / Boost / Dash / Near-Miss
          if (isOverdrive || isHyper || isNear) {
            const tipStart = s.dist + streakLen * 0.72;
            ctx.lineWidth = Math.max(1.2, baseWidth * 0.55);
            ctx.strokeStyle = '#ffffff';
            ctx.globalAlpha = alpha * 0.68;
            ctx.beginPath();
            ctx.moveTo(centerX + cos * tipStart, centerY + sin * tipStart);
            ctx.lineTo(endX, endY);
            ctx.stroke();
          }
        }
      }

      // Subtle peripheral hyperspace energy glow during Overdrive or Boost
      if (isOverdrive || st.boosting) {
        const edgeGrad = ctx.createRadialGradient(
          centerX,
          centerY,
          Math.min(width, height) * 0.36,
          centerX,
          centerY,
          maxDist,
        );
        edgeGrad.addColorStop(0, 'rgba(0,0,0,0)');
        edgeGrad.addColorStop(
          1,
          isOverdrive ? 'rgba(250,204,21,0.16)' : 'rgba(34,211,238,0.12)',
        );
        ctx.globalAlpha = 1;
        ctx.fillStyle = edgeGrad;
        ctx.fillRect(0, 0, width, height);
      }

      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [active]);

  if (!active) return <></>;

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-[8400]"
      aria-hidden="true"
    />
  );
}
