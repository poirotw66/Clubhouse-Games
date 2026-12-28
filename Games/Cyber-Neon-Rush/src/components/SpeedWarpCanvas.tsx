import { useEffect, useRef, type ReactElement } from 'react';

interface SpeedWarpCanvasProps {
  speed: number;
  boosting: boolean;
  dashing: boolean;
  fever: boolean;
  overdrive?: boolean;
  slipstreaming?: boolean;
  active: boolean;
}

interface WarpState {
  speed: number;
  boosting: boolean;
  dashing: boolean;
  fever: boolean;
  overdrive: boolean;
  slipstreaming: boolean;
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
  });

  stateRef.current.speed = speed;
  stateRef.current.boosting = boosting;
  stateRef.current.dashing = dashing;
  stateRef.current.fever = fever;
  stateRef.current.overdrive = overdrive;
  stateRef.current.slipstreaming = slipstreaming;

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

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width;
      canvas.height = height;
      centerX = width * 0.5;
      centerY = height * 0.42; // Match horizon vanishing point
      maxDist = Math.hypot(centerX, centerY) * 1.05;
    };

    resize();
    window.addEventListener('resize', resize);

    const MAX_STREAKS = 52;
    const streaks: Streak[] = [];

    const pickStreakColor = (st: WarpState, idx: number): string => {
      if (st.overdrive) return idx % 2 === 0 ? '#fbbf24' : '#f472b6'; // Blazing gold & magenta
      if (st.fever) return '#f472b6'; // Neon magenta
      if (st.boosting) return '#facc15'; // Neon gold
      if (st.dashing) return '#a3e635'; // Neon lime
      if (st.slipstreaming) return idx % 3 === 0 ? '#e0f2fe' : '#38bdf8'; // Focused cyan draft
      return '#22d3ee'; // Neon cyan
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
        dist: 40 + Math.random() * maxDist,
        speed: 1.5 + Math.random() * 2.2,
        length: 20 + Math.random() * 40,
        hue: pickStreakColor(initState, i),
      });
    }

    let lastTime = performance.now();

    const loop = (time: number) => {
      const dt = Math.min(0.05, (time - lastTime) / 1000);
      lastTime = time;

      ctx.clearRect(0, 0, width, height);

      const st = stateRef.current;
      const speedFactor = Math.max(0.6, st.speed / 30);
      const isOverdrive = st.overdrive;
      const isHyper = st.boosting || st.dashing || st.fever || isOverdrive;
      const isSlip = st.slipstreaming && !isHyper;

      const activeCount = isOverdrive ? MAX_STREAKS : isSlip ? 44 : 36;
      const speedMult = isOverdrive
        ? 4.25
        : isHyper
          ? 3.2
          : isSlip
            ? Math.max(2.1, speedFactor * 1.55)
            : speedFactor;

      ctx.lineWidth = isOverdrive ? 3.1 : isHyper ? 2.4 : isSlip ? 1.9 : 1.4;
      ctx.lineCap = 'round';

      for (let i = 0; i < activeCount; i++) {
        const s = streaks[i];
        s.dist += s.speed * speedMult * 280 * dt;
        if (s.dist > maxDist) {
          s.dist = 36 + Math.random() * 82;
          s.angle = pickAngle(isSlip);
          s.speed = (isOverdrive ? 1.9 : 1.4) + Math.random() * 2.0;
          s.length = (isOverdrive ? 60 : isHyper ? 45 : isSlip ? 38 : 20) +
            Math.random() * (isOverdrive ? 90 : isHyper ? 70 : isSlip ? 50 : 35);
          s.hue = pickStreakColor(st, i);
        }

        const cos = Math.cos(s.angle);
        const sin = Math.sin(s.angle);

        const startX = centerX + cos * s.dist;
        const startY = centerY + sin * s.dist;
        const streakLen = s.length * (isOverdrive ? 2.6 : isHyper ? 2.2 : isSlip ? 1.65 : 1.2);
        const endX = centerX + cos * (s.dist + streakLen);
        const endY = centerY + sin * (s.dist + streakLen);

        const norm = s.dist / maxDist;
        const peakAlpha = isOverdrive ? 0.92 : isHyper ? 0.82 : isSlip ? 0.68 : 0.42;
        const alpha = Math.sin(norm * Math.PI) * peakAlpha;

        if (alpha > 0.02) {
          ctx.strokeStyle = isOverdrive ? pickStreakColor(st, i) : isSlip ? pickStreakColor(st, i) : s.hue;
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.moveTo(startX, startY);
          ctx.lineTo(endX, endY);
          ctx.stroke();
        }
      }

      ctx.globalAlpha = 1;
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
