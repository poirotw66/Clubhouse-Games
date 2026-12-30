import React, { useEffect, useImperativeHandle, useRef } from 'react';
import type { ParryInput, ParrySide } from '../patterns';

export interface SumieVfxHandle {
  triggerFlashCue: (opts: { side: ParrySide; isFeint?: boolean }) => void;
  triggerSlash: (opts: { side: ParryInput; tier: 'perfect' | 'good' | 'guard' }) => void;
  triggerFeintRead: () => void;
  triggerHitSplatter: () => void;
}

interface SumieVfxCanvasProps {
  className?: string;
  /** Lighter ambient sakura & shoji dust density for the menu backdrop. */
  ambientOnly?: boolean;
  /** Elevates wind/petal energy during high combos or sheathed focus. */
  intensity?: number;
}

interface SakuraPetal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vRot: number;
  flip: number;
  vFlip: number;
  swayPhase: number;
  color: string;
  alpha: number;
}

interface DustMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  phase: number;
  alpha: number;
}

interface InkDroplet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  stretch: number;
  life: number;
  maxLife: number;
  color: string;
  kind: 'ink' | 'spark' | 'petal';
  rot: number;
  vRot: number;
}

interface KatanaArc {
  x: number;
  y: number;
  radius: number;
  startAngle: number;
  endAngle: number;
  life: number;
  maxLife: number;
  tier: 'perfect' | 'good' | 'guard';
  side: ParryInput;
}

interface EnsoRing {
  x: number;
  y: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  rot: number;
}

interface FlashStreak {
  yRatio: number;
  life: number;
  maxLife: number;
  side: ParrySide;
  isFeint: boolean;
}

const PETAL_COLORS = ['#fecdd3', '#ffe4e6', '#fda4af', '#fff1f2', '#fbd5d5'];

export const SumieVfxCanvas = React.forwardRef<SumieVfxHandle, SumieVfxCanvasProps>(
  function SumieVfxCanvas({ className = '', ambientOnly = false, intensity = 0 }, ref) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const intensityRef = useRef(intensity);
    intensityRef.current = intensity;

    const dropletsRef = useRef<InkDroplet[]>([]);
    const arcsRef = useRef<KatanaArc[]>([]);
    const ringsRef = useRef<EnsoRing[]>([]);
    const streaksRef = useRef<FlashStreak[]>([]);
    const sizeRef = useRef({ w: 960, h: 540 });

    useImperativeHandle(
      ref,
      () => ({
        triggerFlashCue({ side, isFeint = false }) {
          const { w, h } = sizeRef.current;
          const yRatio = side === 'left' ? 0.44 : 0.56;
          streaksRef.current.push({
            yRatio,
            life: 0,
            maxLife: 0.34,
            side,
            isFeint,
          });
          // Sparks ripping out from opponent side along the flash beam
          const ox = w * 0.72;
          const oy = h * yRatio;
          for (let i = 0; i < 16; i++) {
            const speed = 220 + Math.random() * 440;
            const angle = Math.PI + (Math.random() - 0.5) * 0.42;
            dropletsRef.current.push({
              x: ox + (Math.random() - 0.5) * 28,
              y: oy + (Math.random() - 0.5) * 18,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed,
              r: 1.8 + Math.random() * 2.6,
              stretch: 3.5 + Math.random() * 3.5,
              life: 0,
              maxLife: 0.28 + Math.random() * 0.18,
              color:
                i % 3 === 0
                  ? '#fef08a'
                  : i % 3 === 1
                    ? '#ef4444'
                    : side === 'left'
                      ? '#67e8f9'
                      : '#fbbf24',
              kind: 'spark',
              rot: angle,
              vRot: 0,
            });
          }
        },

        triggerSlash({ side, tier }) {
          const { w, h } = sizeRef.current;
          const cx = w * 0.45;
          const cy = side === 'left' ? h * 0.46 : side === 'right' ? h * 0.56 : h * 0.51;

          arcsRef.current.push({
            x: cx,
            y: cy,
            radius: Math.min(w, h) * (tier === 'perfect' ? 0.31 : tier === 'good' ? 0.24 : 0.18),
            startAngle: side === 'right' ? -Math.PI * 0.72 : Math.PI * 0.78,
            endAngle: side === 'right' ? Math.PI * 0.36 : -Math.PI * 0.34,
            life: 0,
            maxLife: tier === 'perfect' ? 0.36 : 0.26,
            tier,
            side,
          });

          if (tier === 'perfect') {
            ringsRef.current.push({
              x: cx,
              y: cy,
              maxRadius: Math.min(w, h) * 0.34,
              life: 0,
              maxLife: 0.46,
              color: '#fbbf24',
              rot: Math.random() * Math.PI * 2,
            });
            ringsRef.current.push({
              x: cx,
              y: cy,
              maxRadius: Math.min(w, h) * 0.26,
              life: 0,
              maxLife: 0.38,
              color: '#0e0a09',
              rot: Math.random() * Math.PI * 2,
            });
          } else if (tier === 'guard') {
            ringsRef.current.push({
              x: cx,
              y: cy,
              maxRadius: Math.min(w, h) * 0.18,
              life: 0,
              maxLife: 0.3,
              color: '#e2e8f0',
              rot: Math.random() * Math.PI * 2,
            });
          }

          // Explosive black sumi-e ink + vermilion splatter + gold leaf sparks
          const inkCount = tier === 'perfect' ? 38 : tier === 'good' ? 20 : 10;
          for (let i = 0; i < inkCount; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed =
              (tier === 'perfect' ? 140 : 95) + Math.random() * (tier === 'perfect' ? 420 : 240);
            const roll = Math.random();
            let color = '#0c0908'; // deep sumi black
            let kind: InkDroplet['kind'] = 'ink';
            if (roll < 0.34) {
              color = '#0c0908';
              kind = 'ink';
            } else if (roll < 0.64) {
              color = tier === 'guard' ? '#cbd5e1' : '#dc2626'; // vermilion ink
              kind = 'ink';
            } else if (roll < 0.9) {
              color =
                tier === 'perfect'
                  ? '#fde047'
                  : side === 'left'
                    ? '#67e8f9'
                    : '#fbbf24';
              kind = 'spark';
            } else {
              color = '#fecdd3';
              kind = 'petal';
            }

            dropletsRef.current.push({
              x: cx + (Math.random() - 0.5) * 34,
              y: cy + (Math.random() - 0.5) * 34,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed - (kind === 'ink' ? 35 : 10),
              r: kind === 'ink' ? 3 + Math.random() * 6.5 : 2 + Math.random() * 3.5,
              stretch: kind === 'spark' ? 4.2 : 1.6 + Math.random() * 1.4,
              life: 0,
              maxLife:
                kind === 'petal'
                  ? 0.9 + Math.random() * 0.5
                  : 0.34 + Math.random() * 0.32,
              color,
              kind,
              rot: angle,
              vRot: (Math.random() - 0.5) * 8,
            });
          }
        },

        triggerFeintRead() {
          const { w, h } = sizeRef.current;
          const cx = w * 0.52;
          const cy = h * 0.5;
          ringsRef.current.push({
            x: cx,
            y: cy,
            maxRadius: Math.min(w, h) * 0.24,
            life: 0,
            maxLife: 0.48,
            color: '#34d399',
            rot: Math.random() * Math.PI * 2,
          });
          for (let i = 0; i < 18; i++) {
            const angle = (i / 18) * Math.PI * 2 + Math.random() * 0.2;
            const speed = 60 + Math.random() * 140;
            dropletsRef.current.push({
              x: cx,
              y: cy,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed - 20,
              r: 4 + Math.random() * 3.5,
              stretch: 1,
              life: 0,
              maxLife: 0.75 + Math.random() * 0.45,
              color: i % 3 === 0 ? '#fde68a' : PETAL_COLORS[i % PETAL_COLORS.length],
              kind: 'petal',
              rot: Math.random() * Math.PI * 2,
              vRot: (Math.random() - 0.5) * 5,
            });
          }
        },

        triggerHitSplatter() {
          const { w, h } = sizeRef.current;
          const cx = w * 0.28;
          const cy = h * 0.54;
          for (let i = 0; i < 24; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 90 + Math.random() * 280;
            dropletsRef.current.push({
              x: cx + (Math.random() - 0.5) * 28,
              y: cy + (Math.random() - 0.5) * 32,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed - 25,
              r: 3 + Math.random() * 6,
              stretch: 2.1,
              life: 0,
              maxLife: 0.36 + Math.random() * 0.28,
              color: i % 2 === 0 ? '#b91c1c' : '#090707',
              kind: 'ink',
              rot: angle,
              vRot: 0,
            });
          }
        },
      }),
      [],
    );

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      const resize = () => {
        const rect = canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(rect.width * dpr);
        canvas.height = Math.round(rect.height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        sizeRef.current = { w: rect.width, h: rect.height };
      };

      resize();
      const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
      ro?.observe(canvas);
      window.addEventListener('resize', resize);

      const petalCount = reducedMotion ? 0 : ambientOnly ? 16 : 22;
      const dustCount = reducedMotion ? 0 : ambientOnly ? 18 : 26;

      const petals: SakuraPetal[] = Array.from({ length: petalCount }, () => ({
        x: Math.random() * sizeRef.current.w,
        y: Math.random() * sizeRef.current.h,
        vx: -(18 + Math.random() * 26),
        vy: 14 + Math.random() * 22,
        size: 4.5 + Math.random() * 5.2,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 1.9,
        flip: Math.random() * Math.PI * 2,
        vFlip: 1.6 + Math.random() * 2.2,
        swayPhase: Math.random() * Math.PI * 2,
        color: PETAL_COLORS[Math.floor(Math.random() * PETAL_COLORS.length)],
        alpha: 0.42 + Math.random() * 0.42,
      }));

      const dust: DustMote[] = Array.from({ length: dustCount }, () => ({
        x: Math.random() * sizeRef.current.w,
        y: Math.random() * sizeRef.current.h,
        vx: -(4 + Math.random() * 9),
        vy: -(3 + Math.random() * 7),
        r: 1 + Math.random() * 2,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.16 + Math.random() * 0.34,
      }));

      const drawPetalShape = (
        c: CanvasRenderingContext2D,
        size: number,
        color: string,
        alpha: number,
      ) => {
        c.fillStyle = color;
        c.globalAlpha = alpha;
        c.beginPath();
        c.moveTo(0, -size * 0.85);
        c.bezierCurveTo(size * 0.72, -size * 0.65, size * 0.82, size * 0.45, 0, size * 0.85);
        c.bezierCurveTo(-size * 0.82, size * 0.45, -size * 0.72, -size * 0.65, 0, -size * 0.85);
        c.closePath();
        c.fill();
      };

      let rafId = 0;
      let lastTime = performance.now();

      const frame = (now: number) => {
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        const { w, h } = sizeRef.current;
        ctx.clearRect(0, 0, w, h);

        const windBoost = 1 + Math.min(1.8, intensityRef.current * 0.25);

        // 1. Warm shoji dust motes
        for (const m of dust) {
          m.x += m.vx * dt * windBoost;
          m.y += m.vy * dt + Math.sin(now * 0.0012 + m.phase) * 4 * dt;
          if (m.x < -10) m.x = w + 10;
          if (m.y < -10) m.y = h + 10;
          if (m.y > h + 10) m.y = -10;

          const twinkle = 0.55 + 0.45 * Math.sin(now * 0.002 + m.phase);
          ctx.save();
          ctx.globalAlpha = m.alpha * twinkle;
          ctx.fillStyle = '#fde68a';
          ctx.shadowColor = 'rgba(251, 191, 36, 0.75)';
          ctx.shadowBlur = 6;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // 2. Drifting sakura petals
        for (const p of petals) {
          p.x += (p.vx * windBoost + Math.sin(now * 0.0015 + p.swayPhase) * 14) * dt;
          p.y += p.vy * dt;
          p.rot += p.vRot * dt;
          p.flip += p.vFlip * dt;
          if (p.x < -20) {
            p.x = w + 16;
            p.y = Math.random() * h * 0.85;
          }
          if (p.y > h + 20) {
            p.y = -16;
            p.x = Math.random() * w * 1.15;
          }

          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.scale(1, 0.35 + Math.abs(Math.cos(p.flip)) * 0.65);
          drawPetalShape(ctx, p.size, p.color, p.alpha);
          ctx.restore();
        }

        // 3. Horizontal golden-crimson Iai flash streaks
        const streaks = streaksRef.current;
        for (let i = streaks.length - 1; i >= 0; i--) {
          const s = streaks[i];
          s.life += dt;
          if (s.life >= s.maxLife) {
            streaks.splice(i, 1);
            continue;
          }
          const t = s.life / s.maxLife;
          const alpha = t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8;
          const y = h * s.yRatio;
          const sweep = Math.min(1, t * 5.2);
          const xStart = w * (1 - sweep * 1.05);
          const xEnd = w * 1.05;

          ctx.save();
          // Outer sumi-e ink shadow slash
          ctx.globalAlpha = alpha * 0.65;
          ctx.strokeStyle = '#0c0807';
          ctx.lineWidth = (1 - t * 0.65) * 18;
          ctx.beginPath();
          ctx.moveTo(xStart, y + 2);
          ctx.lineTo(xEnd, y - 2);
          ctx.stroke();

          // Golden-crimson luminous beam
          const grad = ctx.createLinearGradient(xStart, y, xEnd, y);
          grad.addColorStop(0, 'rgba(254, 240, 138, 0)');
          grad.addColorStop(0.25, s.isFeint ? '#f43f5e' : '#ef4444');
          grad.addColorStop(0.62, '#fbbf24');
          grad.addColorStop(0.88, '#ffffff');
          grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

          ctx.globalAlpha = alpha * 0.95;
          ctx.strokeStyle = grad;
          ctx.shadowColor = s.isFeint ? '#f43f5e' : '#f59e0b';
          ctx.shadowBlur = 18;
          ctx.lineWidth = (1 - t * 0.72) * 8;
          ctx.beginPath();
          ctx.moveTo(xStart, y);
          ctx.lineTo(xEnd, y);
          ctx.stroke();

          // Razor white core
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = '#fffbeb';
          ctx.lineWidth = Math.max(1, (1 - t) * 2.5);
          ctx.beginPath();
          ctx.moveTo(xStart, y);
          ctx.lineTo(xEnd, y);
          ctx.stroke();
          ctx.restore();
        }

        // 4. Expanding Sumi-e Enso rings
        const rings = ringsRef.current;
        for (let i = rings.length - 1; i >= 0; i--) {
          const r = rings[i];
          r.life += dt;
          if (r.life >= r.maxLife) {
            rings.splice(i, 1);
            continue;
          }
          const t = r.life / r.maxLife;
          const ease = 1 - Math.pow(1 - t, 3);
          const radius = 18 + r.maxRadius * ease;
          const alpha = (1 - t) * 0.85;

          ctx.save();
          ctx.translate(r.x, r.y);
          ctx.rotate(r.rot);
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = r.color;
          ctx.lineCap = 'round';
          ctx.shadowColor = r.color === '#0e0a09' ? 'rgba(220,38,38,0.4)' : r.color;
          ctx.shadowBlur = r.color === '#0e0a09' ? 6 : 16;
          // Brushed Enso (open sumi-e circle with tapered gap)
          ctx.lineWidth = (1 - t * 0.65) * 7.5;
          ctx.beginPath();
          ctx.arc(0, 0, radius, 0.25, Math.PI * 1.88);
          ctx.stroke();
          ctx.lineWidth = (1 - t * 0.65) * 2.5;
          ctx.beginPath();
          ctx.arc(0, 0, radius + 4, 0.4, Math.PI * 1.6);
          ctx.stroke();
          ctx.restore();
        }

        // 5. Golden & Sumi-e Katana Slash Arcs
        const arcs = arcsRef.current;
        for (let i = arcs.length - 1; i >= 0; i--) {
          const a = arcs[i];
          a.life += dt;
          if (a.life >= a.maxLife) {
            arcs.splice(i, 1);
            continue;
          }
          const t = a.life / a.maxLife;
          const drawProgress = Math.min(1, t * 4.5);
          const fade = t < 0.25 ? 1 : 1 - (t - 0.25) / 0.75;
          const curEnd = a.startAngle + (a.endAngle - a.startAngle) * drawProgress;
          const ccw = a.endAngle < a.startAngle;

          ctx.save();
          ctx.translate(a.x, a.y);
          ctx.lineCap = 'round';

          // Sumi-e black brush outer wash
          ctx.globalAlpha = fade * 0.75;
          ctx.strokeStyle = '#0c0807';
          ctx.lineWidth = (a.tier === 'perfect' ? 24 : 15) * fade;
          ctx.beginPath();
          ctx.arc(0, 0, a.radius, a.startAngle, curEnd, ccw);
          ctx.stroke();

          // Vermilion / directional accent outer glow
          const accent =
            a.tier === 'perfect'
              ? '#ef4444'
              : a.side === 'left'
                ? '#38bdf8'
                : a.side === 'right'
                  ? '#f59e0b'
                  : '#94a3b8';
          ctx.globalAlpha = fade * 0.85;
          ctx.strokeStyle = accent;
          ctx.shadowColor = accent;
          ctx.shadowBlur = a.tier === 'perfect' ? 22 : 12;
          ctx.lineWidth = (a.tier === 'perfect' ? 14 : 9) * fade;
          ctx.beginPath();
          ctx.arc(0, 0, a.radius, a.startAngle, curEnd, ccw);
          ctx.stroke();

          // Blazing gold katana edge
          ctx.globalAlpha = fade;
          ctx.strokeStyle = a.tier === 'guard' ? '#e2e8f0' : '#fde047';
          ctx.shadowColor = '#fbbf24';
          ctx.shadowBlur = 14;
          ctx.lineWidth = (a.tier === 'perfect' ? 6.5 : 4.2) * fade;
          ctx.beginPath();
          ctx.arc(0, 0, a.radius, a.startAngle, curEnd, ccw);
          ctx.stroke();

          // White-hot razor center
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = (a.tier === 'perfect' ? 2.6 : 1.8) * fade;
          ctx.beginPath();
          ctx.arc(0, 0, a.radius, a.startAngle, curEnd, ccw);
          ctx.stroke();
          ctx.restore();
        }

        // 6. Ink splatter droplets & metallic sparks
        const drops = dropletsRef.current;
        for (let i = drops.length - 1; i >= 0; i--) {
          const d = drops[i];
          d.life += dt;
          if (d.life >= d.maxLife) {
            drops.splice(i, 1);
            continue;
          }
          const t = d.life / d.maxLife;
          const drag = d.kind === 'petal' ? 0.96 : 0.92;
          d.vx *= Math.pow(drag, dt * 60);
          d.vy *= Math.pow(drag, dt * 60);
          if (d.kind === 'ink') d.vy += 260 * dt;
          if (d.kind === 'petal') d.vy += 55 * dt;
          d.x += d.vx * dt;
          d.y += d.vy * dt;
          d.rot += d.vRot * dt;

          const alpha = 1 - Math.pow(t, 1.6);
          ctx.save();
          ctx.translate(d.x, d.y);
          if (d.kind === 'petal') {
            ctx.rotate(d.rot);
            drawPetalShape(ctx, d.r * (1 - t * 0.25), d.color, alpha * 0.9);
          } else if (d.kind === 'spark') {
            const velAngle = Math.atan2(d.vy, d.vx);
            ctx.rotate(velAngle);
            ctx.globalAlpha = alpha;
            ctx.fillStyle = d.color;
            ctx.shadowColor = d.color;
            ctx.shadowBlur = 10;
            ctx.beginPath();
            ctx.ellipse(0, 0, d.r * d.stretch, d.r * 0.55, 0, 0, Math.PI * 2);
            ctx.fill();
          } else {
            // Sumi-e ink splatter droplet
            const velAngle = Math.atan2(d.vy, d.vx);
            ctx.rotate(velAngle);
            ctx.globalAlpha = alpha * 0.92;
            ctx.fillStyle = d.color;
            ctx.beginPath();
            ctx.ellipse(
              0,
              0,
              d.r * (1 + (1 - t) * 0.65),
              d.r * (0.72 + t * 0.25),
              0,
              0,
              Math.PI * 2,
            );
            ctx.fill();
          }
          ctx.restore();
        }

        rafId = requestAnimationFrame(frame);
      };

      if (!reducedMotion) {
        rafId = requestAnimationFrame(frame);
      }

      return () => {
        cancelAnimationFrame(rafId);
        ro?.disconnect();
        window.removeEventListener('resize', resize);
      };
    }, [ambientOnly]);

    return (
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={`pointer-events-none select-none ${className}`}
      />
    );
  },
);
