import { ROUNDS, type Series } from './postseason.ts';
import type { TeamId } from './teams.ts';
import type { PitchType } from './pitching.ts';

export interface ToyBallparkOptions {
  homeTeamId: TeamId;
  parkName: string;
  fenceDist: number;
  accent: string;
  series: Series | null;
  crowdPulse: number;
  reducedMotion: boolean;
  scoreboardFlash: string | null;
  scoreboardSub: string | null;
  scoreP1: number;
  scoreCpu: number;
  inning: number;
  isTop: boolean;
  onFire: boolean;
}

interface ParkTheme {
  grassDark: string;
  grassLight: string;
  wallFill: string;
  wallShade: string;
  skyGlow: string;
}

const PARK_THEMES: Record<TeamId, ParkTheme> = {
  tigers: {
    grassDark: '#167a3e',
    grassLight: '#1e964d',
    wallFill: '#123a4a',
    wallShade: '#0b2530',
    skyGlow: 'rgba(251, 191, 36, 0.14)',
  },
  bears: {
    grassDark: '#26653a',
    grassLight: '#337c48',
    wallFill: '#2c3645',
    wallShade: '#1b222d',
    skyGlow: 'rgba(249, 115, 22, 0.15)',
  },
  lizards: {
    grassDark: '#0e6956',
    grassLight: '#14826a',
    wallFill: '#0e3b3c',
    wallShade: '#072426',
    skyGlow: 'rgba(52, 211, 153, 0.14)',
  },
  hares: {
    grassDark: '#0f726c',
    grassLight: '#168d85',
    wallFill: '#222b52',
    wallShade: '#141a36',
    skyGlow: 'rgba(167, 139, 250, 0.15)',
  },
};

// Outfield curved wall geometry: passes through LF pole (104, 154), CF (400, 94), RF pole (696, 154)
const WALL_CX = 400;
const WALL_CY = 854;
const WALL_R = 760;
const WALL_START_ANGLE = Math.atan2(154 - WALL_CY, 104 - WALL_CX);
const WALL_END_ANGLE = Math.atan2(154 - WALL_CY, 696 - WALL_CX);

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function nowSec(reducedMotion: boolean): number {
  if (reducedMotion || typeof performance === 'undefined') return 0;
  return performance.now() / 1000;
}

/** Legacy playoff grandstand — preserved for backwards compatibility. */
export function drawGrandstand(
  ctx: CanvasRenderingContext2D,
  series: Series,
  crowd: number,
  reduced: boolean,
) {
  ctx.save();
  const { color, name } = ROUNDS[series.round];
  const time = reduced ? 0 : typeof performance !== 'undefined' ? performance.now() / 1000 : 0;
  const night = ctx.createLinearGradient(0, 0, 0, 136);
  night.addColorStop(0, '#081025');
  night.addColorStop(0.56, '#292354');
  night.addColorStop(1, '#0d1828');
  ctx.fillStyle = night;
  ctx.fillRect(0, 0, 800, 126);
  for (let side = 0; side < 2; side++) {
    ctx.save();
    ctx.translate(side * 800, 0);
    ctx.scale(side ? -1 : 1, 1);
    ctx.fillStyle = '#202842';
    ctx.beginPath();
    ctx.moveTo(0, 100);
    ctx.lineTo(176, 100);
    ctx.lineTo(0, 430);
    ctx.fill();
    const colors = ['#6382b5', '#e3af7a', '#bf5669', color, '#6d6192', '#e4e6d2'];
    for (let row = 0; row < 16; row++) {
      for (let i = 0; i < 23; i++) {
        const x = 9 + i * 17;
        const y = 45 + row * 20;
        if (x > 176 - (y - 100) * 0.52 && y > 116) continue;
        const pulse = reduced ? 0 : Math.sin(time * (crowd ? 16 : 4) + i * 0.6 + row * 0.4) * (crowd ? 6 : 1.6);
        ctx.fillStyle = colors[(i * i + row * 7 + side) % colors.length];
        ctx.beginPath();
        ctx.arc(x, y + pulse, 5, 0, 2 * Math.PI);
        ctx.fill();
        ctx.fillRect(x - 5, y + 5 + pulse, 10, 7);
      }
    }
    ctx.lineWidth = 8;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(-8, 454);
    ctx.lineTo(176, 123);
    ctx.lineTo(400, 123);
    ctx.stroke();
    ctx.fillStyle = '#192544';
    ctx.fillRect(186, 12, 97, 32);
    ctx.shadowColor = '#caefff';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#effeff';
    for (let k = 0; k < 16; k++) {
      ctx.fillRect(191 + (k % 8) * 11, 17 + Math.floor(k / 8) * 12, 8, 9);
    }
    ctx.shadowBlur = 0;
    const beam = ctx.createLinearGradient(202, 40, 270, 185);
    beam.addColorStop(0, '#affaff61');
    beam.addColorStop(1, '#cefbff00');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(190, 41);
    ctx.lineTo(280, 41);
    ctx.lineTo(380, 190);
    ctx.lineTo(140, 190);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#081529';
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(298, 18, 204, 79, 8);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = color;
  ctx.font = 'bold 15px monospace';
  ctx.fillText('★  PLAYOFFS  ★', 400, 45);
  ctx.font = '900 29px sans-serif';
  ctx.fillStyle = 'white';
  ctx.fillText(series.extra ? '延長賽 ' + series.extra : name, 400, 80);
  ctx.restore();
}

/** Legacy turf overlay — preserved for backwards compatibility. */
export function drawTurf(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 412);
  ctx.lineTo(179, 120);
  ctx.lineTo(620, 120);
  ctx.lineTo(800, 412);
  ctx.lineTo(800, 600);
  ctx.lineTo(0, 600);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = '#087361';
  ctx.fillRect(0, 90, 800, 510);
  ctx.fillStyle = '#12856a';
  ctx.translate(400, 450);
  for (let i = 0; i < 16; i++) {
    ctx.rotate(Math.PI / 8);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 670, 0, 0.195);
    ctx.fill();
  }
  ctx.restore();
}

function drawNightSky(ctx: CanvasRenderingContext2D, theme: ParkTheme, opts: ToyBallparkOptions, time: number): void {
  const sky = ctx.createLinearGradient(0, 0, 0, 190);
  sky.addColorStop(0, '#070e23');
  sky.addColorStop(0.5, '#132046');
  sky.addColorStop(1, '#1e325c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 800, 200);

  // Subtle stadium horizon glow
  const horizonGlow = ctx.createRadialGradient(400, 145, 30, 400, 145, 420);
  horizonGlow.addColorStop(0, opts.onFire ? 'rgba(251, 191, 36, 0.25)' : theme.skyGlow);
  horizonGlow.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = horizonGlow;
  ctx.fillRect(0, 0, 800, 200);

  // Crisp twinkling stars
  const stars: ReadonlyArray<[number, number, number]> = [
    [34, 22, 1.3], [92, 14, 1.0], [148, 30, 1.5], [186, 16, 1.1],
    [264, 24, 1.2], [534, 20, 1.4], [614, 15, 1.1], [666, 28, 1.3],
    [716, 18, 1.0], [768, 26, 1.5], [116, 46, 0.9], [684, 44, 1.0],
  ];
  for (let i = 0; i < stars.length; i++) {
    const [sx, sy, sr] = stars[i];
    const twinkle = opts.reducedMotion ? 0.7 : 0.45 + 0.5 * Math.sin(time * 2.4 + i * 1.7);
    ctx.fillStyle = `rgba(254, 249, 195, ${twinkle})`;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Distant silhouette rolling hills & miniature toy pine trees
  ctx.fillStyle = '#0e1d38';
  ctx.beginPath();
  ctx.moveTo(0, 140);
  ctx.quadraticCurveTo(130, 96, 260, 118);
  ctx.quadraticCurveTo(400, 80, 540, 116);
  ctx.quadraticCurveTo(680, 92, 800, 138);
  ctx.lineTo(800, 200);
  ctx.lineTo(0, 200);
  ctx.closePath();
  ctx.fill();
}

function drawManicuredTurf(ctx: CanvasRenderingContext2D, theme: ParkTheme): void {
  ctx.save();
  // Clip to playing field inside the curved outfield wall & sideline fences
  ctx.beginPath();
  ctx.moveTo(0, 446);
  ctx.lineTo(104, 154);
  ctx.arc(WALL_CX, WALL_CY, WALL_R, WALL_START_ANGLE, WALL_END_ANGLE, false);
  ctx.lineTo(800, 446);
  ctx.lineTo(800, 600);
  ctx.lineTo(0, 600);
  ctx.closePath();
  ctx.clip();

  // Base emerald lawn
  ctx.fillStyle = theme.grassDark;
  ctx.fillRect(0, 88, 800, 512);

  // Alternating crisp mowed horizontal stripes
  ctx.fillStyle = theme.grassLight;
  const stripeH = 26;
  for (let y = 92; y < 600; y += stripeH * 2) {
    ctx.fillRect(0, y, 800, stripeH);
  }

  // Subtle radial sunburst mowing sheen from home plate
  ctx.save();
  ctx.translate(400, 450);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
  for (let i = 0; i < 12; i++) {
    const a0 = Math.PI * 1.12 + (i / 12) * Math.PI * 0.76;
    if (i % 2 === 0) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 560, a0, a0 + (Math.PI * 0.76) / 12);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();

  // Warm floodlight pool over the outfield grass
  const turfLight = ctx.createRadialGradient(400, 290, 40, 400, 320, 380);
  turfLight.addColorStop(0, 'rgba(254, 249, 195, 0.11)');
  turfLight.addColorStop(0.6, 'rgba(254, 249, 195, 0.03)');
  turfLight.addColorStop(1, 'rgba(6, 18, 28, 0.24)');
  ctx.fillStyle = turfLight;
  ctx.fillRect(0, 88, 800, 512);

  // Curved terracotta clay warning track hugging the outfield wall
  ctx.strokeStyle = '#b97f50';
  ctx.lineWidth = 26;
  ctx.beginPath();
  ctx.arc(WALL_CX, WALL_CY, WALL_R - 11, WALL_START_ANGLE - 0.02, WALL_END_ANGLE + 0.02, false);
  ctx.stroke();

  // Inner subtle darker soil bevel along grass-to-track edge
  ctx.strokeStyle = 'rgba(84, 48, 22, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(WALL_CX, WALL_CY, WALL_R - 24, WALL_START_ANGLE - 0.02, WALL_END_ANGLE + 0.02, false);
  ctx.stroke();

  // Subtle warning track dirt speckle texture
  ctx.strokeStyle = 'rgba(255, 232, 200, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 12]);
  ctx.beginPath();
  ctx.arc(WALL_CX, WALL_CY, WALL_R - 12, WALL_START_ANGLE, WALL_END_ANGLE, false);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.restore();
}

function drawWoodenGrandstandsAndCrowd(
  ctx: CanvasRenderingContext2D,
  opts: ToyBallparkOptions,
  time: number,
): void {
  const pulseAmp = opts.reducedMotion ? 0 : opts.crowdPulse > 0 ? Math.min(7, 2.5 + opts.crowdPulse * 3.8) : 1.3;
  const pulseFreq = opts.crowdPulse > 0 ? 15 : 3.6;
  const fanPalette = [
    opts.accent,
    '#f87171',
    '#fbbf24',
    '#38bdf8',
    '#a78bfa',
    '#f472b6',
    '#4ade80',
    '#fef3c7',
  ];

  // Outfield wooden bleachers behind LF & RF walls flanking the scoreboard
  for (let side = 0; side < 2; side++) {
    ctx.save();
    ctx.translate(side * 800, 0);
    ctx.scale(side ? -1 : 1, 1);

    // Outfield bleacher wooden deck (x = 96..292)
    const deckGrad = ctx.createLinearGradient(96, 56, 96, 152);
    deckGrad.addColorStop(0, '#5a361d');
    deckGrad.addColorStop(0.5, '#7c4b27');
    deckGrad.addColorStop(1, '#4a2b16');
    ctx.fillStyle = deckGrad;
    ctx.beginPath();
    ctx.moveTo(96, 84);
    ctx.lineTo(294, 56);
    ctx.lineTo(294, 108);
    ctx.lineTo(104, 154);
    ctx.closePath();
    ctx.fill();

    // Wooden bleacher bench planks
    ctx.strokeStyle = 'rgba(254, 215, 170, 0.25)';
    ctx.lineWidth = 1.4;
    for (let r = 0; r < 4; r++) {
      const yL = 94 + r * 14;
      const yR = 66 + r * 11;
      ctx.beginPath();
      ctx.moveTo(100, yL);
      ctx.lineTo(292, yR);
      ctx.stroke();
    }

    // Bobbing plush toy spectators in outfield bleachers
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 11; c++) {
        const t = c / 10;
        const sx = 114 + t * 168;
        const baseY = (98 + r * 13) * (1 - t) + (68 + r * 10) * t;
        const hop = opts.reducedMotion
          ? 0
          : Math.abs(Math.sin(time * pulseFreq + c * 0.75 + r * 1.1 + side * 2)) * pulseAmp;
        const sy = baseY - hop;
        const color = fanPalette[(c * 3 + r * 5 + side * 2) % fanPalette.length];

        // Toy torso
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(sx - 4.5, sy + 2.5, 9, 6.5, 3);
        ctx.fill();

        // Plush head
        ctx.fillStyle = '#fde2c4';
        ctx.beginPath();
        ctx.arc(sx, sy, 3.8, 0, Math.PI * 2);
        ctx.fill();

        // Tiny team cap
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(sx, sy - 1.2, 3.8, Math.PI, Math.PI * 2);
        ctx.fill();

        // Cheering arms when crowd is hyped
        if (opts.crowdPulse > 0.25 && (c + r) % 2 === 0) {
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(sx - 4, sy + 4);
          ctx.lineTo(sx - 6.5, sy - 2.5);
          ctx.moveTo(sx + 4, sy + 4);
          ctx.lineTo(sx + 6.5, sy - 2.5);
          ctx.stroke();
        }
      }
    }

    // Cozy curved wooden foul-side grandstands along left & right baselines
    const standGrad = ctx.createLinearGradient(0, 120, 120, 380);
    standGrad.addColorStop(0, '#6e4021');
    standGrad.addColorStop(0.55, '#8c532b');
    standGrad.addColorStop(1, '#4c2b15');
    ctx.fillStyle = standGrad;
    ctx.beginPath();
    ctx.moveTo(0, 118);
    ctx.lineTo(104, 154);
    ctx.quadraticCurveTo(64, 290, 0, 448);
    ctx.closePath();
    ctx.fill();

    // Wooden tiered step planks along curved grandstand
    ctx.strokeStyle = 'rgba(255, 224, 185, 0.28)';
    ctx.lineWidth = 1.6;
    for (let tier = 1; tier <= 5; tier++) {
      const f = tier / 6;
      ctx.beginPath();
      ctx.moveTo(0, 124 + f * 310);
      ctx.lineTo(102 * (1 - f * 0.85), 156 + f * 265);
      ctx.stroke();
    }

    // Warm wooden front railing along sideline grandstand
    ctx.strokeStyle = '#d99b52';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(104, 154);
    ctx.quadraticCurveTo(64, 290, 0, 448);
    ctx.stroke();

    // Sideline plush toy spectators
    for (let row = 0; row < 10; row++) {
      const yBase = 164 + row * 25;
      const maxX = Math.max(8, 86 - row * 8.2);
      const count = Math.max(1, Math.floor(maxX / 15));
      for (let k = 0; k < count; k++) {
        const sx = 12 + k * 15;
        const hop = opts.reducedMotion
          ? 0
          : Math.abs(Math.sin(time * pulseFreq + row * 0.65 + k * 1.2 + side)) * pulseAmp;
        const sy = yBase - hop;
        const color = fanPalette[(row * 4 + k * 3 + side) % fanPalette.length];

        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(sx - 5, sy + 2.5, 10, 7.5, 3);
        ctx.fill();

        ctx.fillStyle = '#fde2c4';
        ctx.beginPath();
        ctx.arc(sx, sy, 4.1, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(sx, sy - 1.3, 4.1, Math.PI, Math.PI * 2);
        ctx.fill();
      }
    }

    // Playoff bunting / festive pennants on grandstand upper trim
    const pennantColor = opts.series ? ROUNDS[opts.series.round].color : opts.accent;
    for (let p = 0; p < 6; p++) {
      const px = 112 + p * 30;
      const py = 148 - p * 8.5;
      ctx.fillStyle = p % 2 === 0 ? pennantColor : '#fde047';
      ctx.beginPath();
      ctx.moveTo(px - 10, py);
      ctx.lineTo(px + 10, py - 2.5);
      ctx.lineTo(px, py + 9);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }
}

function drawOutfieldWallAndPoles(
  ctx: CanvasRenderingContext2D,
  theme: ParkTheme,
  opts: ToyBallparkOptions,
): void {
  ctx.save();

  // Wall drop shadow onto warning track
  ctx.strokeStyle = 'rgba(7, 14, 28, 0.42)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(WALL_CX, WALL_CY + 7, WALL_R + 1, WALL_START_ANGLE, WALL_END_ANGLE, false);
  ctx.stroke();

  // Padded outfield wall body
  ctx.strokeStyle = theme.wallFill;
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(WALL_CX, WALL_CY, WALL_R + 7, WALL_START_ANGLE, WALL_END_ANGLE, false);
  ctx.stroke();

  // Lower wall bevel
  ctx.strokeStyle = theme.wallShade;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(WALL_CX, WALL_CY, WALL_R - 1, WALL_START_ANGLE, WALL_END_ANGLE, false);
  ctx.stroke();

  // Vertical pad seam dividers along the wall
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1.2;
  const seamCount = 24;
  for (let i = 1; i < seamCount; i++) {
    const a = WALL_START_ANGLE + (i / seamCount) * (WALL_END_ANGLE - WALL_START_ANGLE);
    const x0 = WALL_CX + Math.cos(a) * (WALL_R - 1);
    const y0 = WALL_CY + Math.sin(a) * (WALL_R - 1);
    const x1 = WALL_CX + Math.cos(a) * (WALL_R + 16);
    const y1 = WALL_CY + Math.sin(a) * (WALL_R + 16);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }

  // Bright safety-yellow home run top rail
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(WALL_CX, WALL_CY, WALL_R + 16, WALL_START_ANGLE, WALL_END_ANGLE, false);
  ctx.stroke();

  // Distance markers (LF 95m / CF dynamic m / RF 95m)
  const cfMeters = `${Math.round(opts.fenceDist * 0.22)}m`;
  const markers: ReadonlyArray<{ angle: number; text: string }> = [
    { angle: WALL_START_ANGLE + 0.06, text: '95m' },
    { angle: -Math.PI / 2, text: cfMeters },
    { angle: WALL_END_ANGLE - 0.06, text: '95m' },
  ];

  for (const m of markers) {
    const mx = WALL_CX + Math.cos(m.angle) * (WALL_R + 7);
    const my = WALL_CY + Math.sin(m.angle) * (WALL_R + 7);
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(m.angle + Math.PI / 2);

    ctx.fillStyle = 'rgba(7, 15, 30, 0.78)';
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(-19, -7.5, 38, 15, 3.5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(m.text, 0, 0.5);
    ctx.restore();
  }

  // Glowing yellow foul poles at LF (104, 154) and RF (696, 154)
  const poles: ReadonlyArray<{ x: number; y: number; side: -1 | 1 }> = [
    { x: 104, y: 154, side: -1 },
    { x: 696, y: 154, side: 1 },
  ];
  for (const pole of poles) {
    ctx.save();
    ctx.shadowColor = '#facc15';
    ctx.shadowBlur = 12;

    // Fair-side yellow foul mesh screen wing
    ctx.fillStyle = 'rgba(250, 204, 21, 0.34)';
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.2;
    const screenX = pole.side === -1 ? pole.x + 2 : pole.x - 10;
    ctx.fillRect(screenX, pole.y - 68, 8, 52);
    ctx.strokeRect(screenX, pole.y - 68, 8, 52);

    // Tall glowing pole
    ctx.fillStyle = '#fde047';
    ctx.fillRect(pole.x - 2.5, pole.y - 84, 5, 86);

    // Pole cap finial
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(pole.x, pole.y - 85, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.restore();
  }

  ctx.restore();
}

function drawFloodlightTowers(ctx: CanvasRenderingContext2D, opts: ToyBallparkOptions): void {
  const towers: ReadonlyArray<{
    x: number;
    y: number;
    targetX: number;
    targetY: number;
    tilt: number;
    scale: number;
  }> = [
    { x: 52, y: 42, targetX: 255, targetY: 255, tilt: 0.2, scale: 0.92 },
    { x: 222, y: 20, targetX: 335, targetY: 235, tilt: 0.08, scale: 1.0 },
    { x: 578, y: 20, targetX: 465, targetY: 235, tilt: -0.08, scale: 1.0 },
    { x: 748, y: 42, targetX: 545, targetY: 255, tilt: -0.2, scale: 0.92 },
  ];

  for (const t of towers) {
    ctx.save();

    // Volumetric golden light cone fanning across outfield
    const cone = ctx.createLinearGradient(t.x, t.y + 12, t.targetX, t.targetY);
    cone.addColorStop(0, opts.onFire ? 'rgba(254, 240, 138, 0.24)' : 'rgba(255, 248, 214, 0.19)');
    cone.addColorStop(0.55, opts.onFire ? 'rgba(251, 191, 36, 0.08)' : 'rgba(255, 244, 198, 0.06)');
    cone.addColorStop(1, 'rgba(255, 244, 198, 0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(t.x - 24 * t.scale, t.y + 12);
    ctx.lineTo(t.x + 24 * t.scale, t.y + 12);
    ctx.lineTo(t.targetX + 92, t.targetY);
    ctx.lineTo(t.targetX - 92, t.targetY);
    ctx.closePath();
    ctx.fill();

    // Steel lattice mast
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(t.x - 5, t.y + 16);
    ctx.lineTo(t.x - 9, t.y + 78);
    ctx.moveTo(t.x + 5, t.y + 16);
    ctx.lineTo(t.x + 9, t.y + 78);
    ctx.stroke();

    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.4;
    for (let k = 0; k < 4; k++) {
      const y0 = t.y + 20 + k * 14;
      ctx.beginPath();
      ctx.moveTo(t.x - 6 - k, y0);
      ctx.lineTo(t.x + 6 + k, y0 + 12);
      ctx.moveTo(t.x + 6 + k, y0);
      ctx.lineTo(t.x - 6 - k, y0 + 12);
      ctx.stroke();
    }

    // Angled LED floodlight bank
    ctx.translate(t.x, t.y);
    ctx.rotate(t.tilt);

    const bankW = 54 * t.scale;
    const bankH = 22 * t.scale;
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-bankW / 2, -bankH / 2, bankW, bankH, 4);
    ctx.fill();
    ctx.stroke();

    // Glowing warm LED bulbs (2 rows x 5 cols)
    ctx.shadowColor = opts.onFire ? '#fde047' : '#fef3c7';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#fffbeb';
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 5; col++) {
        const bx = -bankW / 2 + 6 + col * ((bankW - 12) / 4);
        const by = -bankH / 2 + 5.5 + row * (bankH - 11);
        ctx.beginPath();
        ctx.arc(bx, by, 2.7 * t.scale, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.shadowBlur = 0;
    ctx.restore();
  }
}

function drawCenterfieldScoreboard(
  ctx: CanvasRenderingContext2D,
  opts: ToyBallparkOptions,
  time: number,
): void {
  const x = 296;
  const y = 10;
  const w = 208;
  const h = 76;
  const cx = x + w / 2;
  const isFlashing = Boolean(opts.scoreboardFlash);
  const flashPulse = opts.reducedMotion ? 1 : 0.68 + 0.32 * Math.sin(time * 14);
  const seriesRound = opts.series ? ROUNDS[opts.series.round] : null;
  const trimAccent = isFlashing
    ? '#fde047'
    : seriesRound
      ? seriesRound.color
      : opts.onFire
        ? '#fbbf24'
        : opts.accent || '#f59e0b';

  ctx.save();

  // Scoreboard support posts behind the wall
  ctx.fillStyle = '#4a2b16';
  ctx.fillRect(x + 26, y + h - 2, 10, 16);
  ctx.fillRect(x + w - 36, y + h - 2, 10, 16);

  // Outer warm wooden toy frame
  const woodGrad = ctx.createLinearGradient(x, y, x, y + h);
  woodGrad.addColorStop(0, '#9a5b2c');
  woodGrad.addColorStop(0.5, '#78421d');
  woodGrad.addColorStop(1, '#522b12');
  ctx.fillStyle = woodGrad;
  ctx.strokeStyle = isFlashing ? `rgba(253, 224, 71, ${flashPulse})` : '#d99b52';
  ctx.lineWidth = isFlashing ? 3 : 2;
  if (isFlashing || opts.onFire) {
    ctx.shadowColor = '#fbbf24';
    ctx.shadowBlur = isFlashing ? 16 : 8;
  }
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 9);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Brass corner rivets
  ctx.fillStyle = '#facc15';
  const rivets: ReadonlyArray<[number, number]> = [
    [x + 6, y + 6],
    [x + w - 6, y + 6],
    [x + 6, y + h - 6],
    [x + w - 6, y + h - 6],
  ];
  for (const [rx, ry] of rivets) {
    ctx.beginPath();
    ctx.arc(rx, ry, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Recessed electronic LED screen
  const sx = x + 8;
  const sy = y + 8;
  const sw = w - 16;
  const sh = h - 16;
  const screenGrad = ctx.createLinearGradient(sx, sy, sx, sy + sh);
  if (isFlashing) {
    screenGrad.addColorStop(0, '#3b1d06');
    screenGrad.addColorStop(0.5, '#6b3208');
    screenGrad.addColorStop(1, '#2b1304');
  } else {
    screenGrad.addColorStop(0, '#071323');
    screenGrad.addColorStop(1, '#0d1e33');
  }
  ctx.fillStyle = screenGrad;
  ctx.strokeStyle = trimAccent;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(sx, sy, sw, sh, 5);
  ctx.fill();
  ctx.stroke();

  // Subtle LED dot-matrix scanlines
  ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
  for (let ly = sy + 3; ly < sy + sh; ly += 4) {
    ctx.fillRect(sx + 2, ly, sw - 4, 1);
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (isFlashing && opts.scoreboardFlash) {
    // High-impact flashing gold/amber celebration scoreboard
    const bulbCount = 12;
    for (let i = 0; i < bulbCount; i++) {
      const bx = x + 16 + (i / (bulbCount - 1)) * (w - 32);
      const lit = opts.reducedMotion ? true : (Math.floor(time * 10) + i) % 2 === 0;
      ctx.fillStyle = lit ? '#fef08a' : '#b45309';
      ctx.beginPath();
      ctx.arc(bx, y + 4, 2, 0, Math.PI * 2);
      ctx.arc(bx, y + h - 4, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 12;
    ctx.fillStyle = `rgba(254, 240, 138, ${0.82 + 0.18 * flashPulse})`;
    ctx.font = '900 21px sans-serif';
    ctx.fillText(opts.scoreboardFlash, cx, opts.scoreboardSub ? y + 34 : y + 46, sw - 12);
    ctx.shadowBlur = 0;

    if (opts.scoreboardSub) {
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(opts.scoreboardSub, cx, y + 57, sw - 12);
    }
  } else {
    // Standard live ballpark scoreboard
    const header = seriesRound
      ? `★ ${seriesRound.name} · ${opts.parkName} ★`
      : `⚾ ${opts.parkName}`;
    ctx.fillStyle = trimAccent;
    ctx.font = 'bold 10.5px sans-serif';
    ctx.fillText(header, cx, y + 19, sw - 10);

    // Divider line
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sx + 8, y + 27);
    ctx.lineTo(sx + sw - 8, y + 27);
    ctx.stroke();

    // Live score row
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 10px monospace';
    ctx.fillText('P1', cx - 58, y + 42);
    ctx.fillText('CPU', cx + 58, y + 42);

    ctx.shadowColor = 'rgba(253, 224, 71, 0.45)';
    ctx.shadowBlur = 6;
    ctx.fillStyle = '#fef9c3';
    ctx.font = '900 22px monospace';
    ctx.fillText(`${opts.scoreP1} - ${opts.scoreCpu}`, cx, y + 43);
    ctx.shadowBlur = 0;

    // Inning & On-Fire footer
    const inningLabel = `${opts.inning}局${opts.isTop ? '上 ▲' : '下 ▼'}`;
    if (opts.onFire) {
      ctx.fillStyle = '#cbd5e1';
      ctx.font = 'bold 10.5px sans-serif';
      ctx.fillText(inningLabel, cx - 34, y + 60);

      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.roundRect(cx + 8, y + 53, 66, 13, 4);
      ctx.fill();
      ctx.fillStyle = '#fef9c3';
      ctx.font = '900 9px sans-serif';
      ctx.fillText('🔥 ON FIRE', cx + 41, y + 60);
    } else {
      ctx.fillStyle = '#cbd5e1';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(inningLabel, cx, y + 60);
    }
  }

  ctx.restore();
}

export function drawToyBallpark(ctx: CanvasRenderingContext2D, opts: ToyBallparkOptions): void {
  const theme = PARK_THEMES[opts.homeTeamId] ?? PARK_THEMES.tigers;
  const time = nowSec(opts.reducedMotion);

  ctx.save();
  drawNightSky(ctx, theme, opts, time);
  drawManicuredTurf(ctx, theme);
  drawWoodenGrandstandsAndCrowd(ctx, opts, time);
  drawOutfieldWallAndPoles(ctx, theme, opts);
  drawFloodlightTowers(ctx, opts);
  drawCenterfieldScoreboard(ctx, opts, time);
  ctx.restore();
}

export function drawPitchPreviewAndZone(
  ctx: CanvasRenderingContext2D,
  opts: {
    ballPos: { x: number; y: number; z: number } | null;
    ballState: string;
    pitchType: PitchType | null;
    pitchAge: number;
    trailRgb: [number, number, number];
    isPlayerBatting: boolean;
    swingMode: 'normal' | 'power' | 'contact';
    swingTime: number | null;
    handedness: 'right' | 'left';
    reducedMotion: boolean;
  },
): void {
  ctx.save();

  // 1. Pitch release grip flash & sweet-spot timing ring during active pitch
  if (opts.ballState === 'pitching' && opts.ballPos) {
    const [r, g, b] = opts.trailRgb;

    // Mound Grip Flash (pitchAge < 0.22): visual pitch-type release tell
    if (opts.pitchAge >= 0 && opts.pitchAge < 0.22) {
      const t = 1 - opts.pitchAge / 0.22;
      const expand = (1 - t) * (opts.reducedMotion ? 8 : 18);

      // Subtle glowing ring around pitcher's throwing hand on the mound
      ctx.save();
      ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${t * 0.85})`;
      ctx.lineWidth = 2.6 * t + 1;
      ctx.shadowColor = `rgb(${r}, ${g}, ${b})`;
      ctx.shadowBlur = opts.reducedMotion ? 4 : 12;
      ctx.beginPath();
      ctx.arc(400, 236, 10 + expand, 0, Math.PI * 2);
      ctx.stroke();

      // Secondary crisp release ring around the ball itself
      const bx = opts.ballPos.x;
      const by = opts.ballPos.y - opts.ballPos.z;
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${t * 0.28})`;
      ctx.beginPath();
      ctx.arc(bx, by, 7 + expand * 0.65, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${t * 0.75})`;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();
    }

    // Sweet-Spot Timing Ring at Home Plate (400, 450) as ball travels y: 150 -> 450
    const y = opts.ballPos.y;
    if (y >= 145 && y <= 495) {
      const travel = clamp((y - 150) / 300, 0, 1.15);
      const inSweetSpot = y >= 432 && y <= 468;
      const targetR = 19;
      const shrinkR = Math.max(12, 58 - travel * 39);

      const modeColor =
        opts.swingMode === 'power'
          ? { stroke: '251, 146, 60', hex: '#fb923c' }
          : opts.swingMode === 'contact'
            ? { stroke: '34, 211, 238', hex: '#22d3ee' }
            : { stroke: '254, 240, 138', hex: '#fef08a' };

      const activeRgb = inSweetSpot ? '253, 224, 71' : modeColor.stroke;
      const alphaBase = opts.isPlayerBatting ? 0.88 : 0.45;

      ctx.save();
      // Static sweet-spot target ring
      ctx.strokeStyle = inSweetSpot
        ? `rgba(253, 224, 71, ${alphaBase})`
        : `rgba(${activeRgb}, ${alphaBase * 0.42})`;
      ctx.lineWidth = inSweetSpot ? 3 : 1.5;
      if (inSweetSpot) {
        ctx.shadowColor = '#fde047';
        ctx.shadowBlur = opts.reducedMotion ? 6 : 16;
        ctx.fillStyle = 'rgba(253, 224, 71, 0.18)';
        ctx.beginPath();
        ctx.arc(400, 450, targetR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(400, 450, targetR, 0, Math.PI * 2);
      ctx.stroke();

      // Shrinking approach timing ring
      ctx.strokeStyle = `rgba(${activeRgb}, ${alphaBase * (0.35 + travel * 0.65)})`;
      ctx.lineWidth = inSweetSpot ? 3.2 : 2.2;
      ctx.beginPath();
      ctx.arc(400, 450, shrinkR, 0, Math.PI * 2);
      ctx.stroke();

      // Subtle center plate tick marks in sweet spot
      if (inSweetSpot && opts.isPlayerBatting) {
        ctx.strokeStyle = '#fef9c3';
        ctx.lineWidth = 1.6;
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 2;
          ctx.beginPath();
          ctx.moveTo(400 + Math.cos(a) * (targetR + 3), 450 + Math.sin(a) * (targetR + 3));
          ctx.lineTo(400 + Math.cos(a) * (targetR + 8), 450 + Math.sin(a) * (targetR + 8));
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  // 2. Bat Swing Arc Trail while swingTime !== null
  if (opts.swingTime !== null) {
    const progress = clamp((0.18 - opts.swingTime) / 0.36, 0, 1);
    const batterX = opts.handedness === 'right' ? 365 : 435;
    const batterY = 485;
    const pivotX = opts.handedness === 'right' ? batterX + 12 : batterX - 12;
    const pivotY = batterY - 5;

    const fade = Math.sin(progress * Math.PI);
    const span = (opts.reducedMotion ? 0.45 : 0.78) * Math.min(1, progress * 1.6);

    const startAngle =
      opts.handedness === 'right'
        ? -Math.PI / 8 - progress * Math.PI * 1.1
        : -Math.PI * (7 / 8) + progress * Math.PI * 1.1;
    const trailAngle =
      opts.handedness === 'right'
        ? startAngle + span
        : startAngle - span;

    const palette =
      opts.swingMode === 'power'
        ? { inner: 'rgba(249, 115, 22, 0)', mid: `rgba(251, 146, 60, ${0.42 * fade})`, outer: `rgba(253, 224, 71, ${0.85 * fade})`, glow: '#f97316' }
        : opts.swingMode === 'contact'
          ? { inner: 'rgba(16, 185, 129, 0)', mid: `rgba(16, 185, 129, ${0.38 * fade})`, outer: `rgba(34, 211, 238, ${0.82 * fade})`, glow: '#22d3ee' }
          : { inner: 'rgba(255, 255, 255, 0)', mid: `rgba(253, 224, 71, ${0.34 * fade})`, outer: `rgba(255, 255, 255, ${0.8 * fade})`, glow: '#fef08a' };

    ctx.save();
    ctx.translate(pivotX, pivotY);

    const outerR = opts.swingMode === 'power' ? 72 : 66;
    const innerR = 24;
    const grad = ctx.createRadialGradient(0, 0, innerR, 0, 0, outerR);
    grad.addColorStop(0, palette.inner);
    grad.addColorStop(0.55, palette.mid);
    grad.addColorStop(1, palette.outer);

    ctx.fillStyle = grad;
    ctx.beginPath();
    if (opts.handedness === 'right') {
      ctx.arc(0, 0, outerR, startAngle, trailAngle, false);
      ctx.arc(0, 0, innerR, trailAngle, startAngle, true);
    } else {
      ctx.arc(0, 0, outerR, trailAngle, startAngle, false);
      ctx.arc(0, 0, innerR, startAngle, trailAngle, true);
    }
    ctx.closePath();
    ctx.fill();

    // Crisp leading energy edge along bat barrel arc
    ctx.strokeStyle = palette.outer;
    ctx.lineWidth = opts.swingMode === 'power' ? 3.5 : 2.4;
    ctx.shadowColor = palette.glow;
    ctx.shadowBlur = opts.reducedMotion ? 2 : 10;
    ctx.beginPath();
    if (opts.handedness === 'right') {
      ctx.arc(0, 0, outerR - 1, startAngle, startAngle + span * 0.72, false);
    } else {
      ctx.arc(0, 0, outerR - 1, startAngle - span * 0.72, startAngle, false);
    }
    ctx.stroke();

    ctx.restore();
  }

  ctx.restore();
}

export function drawPitchMeterOverlay(
  ctx: CanvasRenderingContext2D,
  pos: number,
  active: boolean,
  staminaPct: number,
  onFire: boolean,
): void {
  if (!active) return;

  const meterX = 452;
  const meterTop = 200;
  const meterH = 95;
  const meterW = 16;
  const clampedPos = clamp(pos, 0, 1);
  const clampedStamina = clamp(staminaPct, 0, 1);

  ctx.save();

  // Outer sleek curved glass housing
  ctx.fillStyle = 'rgba(7, 15, 29, 0.86)';
  ctx.strokeStyle = onFire ? '#fde047' : 'rgba(148, 163, 184, 0.55)';
  ctx.lineWidth = onFire ? 2 : 1.4;
  if (onFire) {
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 10;
  }
  ctx.beginPath();
  ctx.roundRect(meterX - meterW / 2 - 3, meterTop - 4, meterW + 6, meterH + 8, 9);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Clip inner meter track to pill
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(meterX - meterW / 2, meterTop, meterW, meterH, 6);
  ctx.clip();

  const innerX = meterX - meterW / 2;

  // Red miss zones (0..0.22 and 0.78..1.0)
  ctx.fillStyle = 'rgba(239, 68, 68, 0.82)';
  ctx.fillRect(innerX, meterTop, meterW, meterH * 0.22);
  ctx.fillRect(innerX, meterTop + meterH * 0.78, meterW, meterH * 0.22);

  // Amber good zones (0.22..0.41 and 0.59..0.78)
  ctx.fillStyle = 'rgba(245, 158, 11, 0.88)';
  ctx.fillRect(innerX, meterTop + meterH * 0.22, meterW, meterH * 0.19);
  ctx.fillRect(innerX, meterTop + meterH * 0.59, meterW, meterH * 0.19);

  // Emerald green sweet zone (0.41..0.59)
  const sweetGrad = ctx.createLinearGradient(innerX, meterTop + meterH * 0.41, innerX, meterTop + meterH * 0.59);
  sweetGrad.addColorStop(0, '#22c55e');
  sweetGrad.addColorStop(0.5, '#86efac');
  sweetGrad.addColorStop(1, '#22c55e');
  ctx.fillStyle = sweetGrad;
  ctx.fillRect(innerX, meterTop + meterH * 0.41, meterW, meterH * 0.18);

  // Crisp center perfect-release hairline
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(innerX, meterTop + meterH * 0.5 - 0.75, meterW, 1.5);

  // Glossy left specular highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.fillRect(innerX + 1.5, meterTop, 3, meterH);
  ctx.restore();

  // Glowing sliding needle at `pos`
  const needleY = meterTop + clampedPos * meterH;
  const inSweet = clampedPos >= 0.41 && clampedPos <= 0.59;
  const inGood = clampedPos >= 0.22 && clampedPos <= 0.78;
  const needleGlow = inSweet ? '#4ade80' : inGood ? '#fbbf24' : '#f87171';

  ctx.save();
  ctx.shadowColor = needleGlow;
  ctx.shadowBlur = 10;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(meterX - meterW / 2 - 6, needleY - 2.4, meterW + 12, 4.8, 2.4);
  ctx.fill();

  // Left & right micro pointer chevrons
  ctx.fillStyle = needleGlow;
  ctx.beginPath();
  ctx.moveTo(meterX - meterW / 2 - 8, needleY);
  ctx.lineTo(meterX - meterW / 2 - 4, needleY - 3.5);
  ctx.lineTo(meterX - meterW / 2 - 4, needleY + 3.5);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(meterX + meterW / 2 + 8, needleY);
  ctx.lineTo(meterX + meterW / 2 + 4, needleY - 3.5);
  ctx.lineTo(meterX + meterW / 2 + 4, needleY + 3.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Compact stamina micro-bar right underneath
  const stamW = 34;
  const stamH = 6;
  const stamX = meterX - stamW / 2;
  const stamY = meterTop + meterH + 10;

  ctx.fillStyle = 'rgba(7, 15, 29, 0.85)';
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(stamX - 1, stamY - 1, stamW + 2, stamH + 2, 3.5);
  ctx.fill();
  ctx.stroke();

  const stamColor = onFire
    ? '#fde047'
    : clampedStamina >= 0.55
      ? '#34d399'
      : clampedStamina >= 0.28
        ? '#f59e0b'
        : '#ef4444';

  if (clampedStamina > 0) {
    ctx.fillStyle = stamColor;
    ctx.beginPath();
    ctx.roundRect(stamX, stamY, Math.max(3, stamW * clampedStamina), stamH, 2.5);
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(226, 232, 240, 0.88)';
  ctx.font = 'bold 8px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(onFire ? '🔥 滿檔' : '體力', meterX, stamY + stamH + 3);

  ctx.restore();
}
