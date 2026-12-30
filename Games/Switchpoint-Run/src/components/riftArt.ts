import { Rift, sections, LEG, LOCK, FINISH } from '../game/rift';

const { sin, cos, PI } = Math;

export function riftArt(c: CanvasRenderingContext2D, g: Rift, reduced: boolean) {
  const height = 480;
  const scale = c.canvas.height / height;
  const width = c.canvas.width / scale;
  const half = width / 2;
  const horizon = 137,
    feet = 395;
  const t = reduced ? 0 : g.elapsed;
  const s = sections[g.section];
  c.setTransform(scale, 0, 0, scale, 0, 0);
  function poly(color: string, ...p: number[]) {
    c.fillStyle = color;
    c.beginPath();
    for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
    c.closePath();
    c.fill();
  }
  function box(color: string, x: number, y: number, w: number, h: number) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function circle(color: string, x: number, y: number, r: number) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, 2 * PI);
    c.fill();
  }
  const sky = c.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, s.sky);
  sky.addColorStop(0.28, s.haze);
  sky.addColorStop(0.65, s.water);
  sky.addColorStop(1, '#170f31');
  c.fillStyle = sky;
  c.fillRect(0, 0, width, height);
  const sunX = width * (0.64 + 0.09 * sin(g.metres * 0.009));
  for (let i = 6; i > 0; i--) circle(s.sun + '10', sunX, 103, 45 + i * 9);
  circle(s.sun, sunX, 103, 46);
  for (let i = 0; i < 6; i++) box(s.haze, sunX - 47, 107 + i * 6, 94, i * 0.65 + 0.4);
  if (g.section === 1) {
    for (let x = 0; x < width; x += 3) {
      const y = 61 + sin(x * 0.017 + t) * 13 + sin(x * 0.03 - t) * 6;
      box('#5efec829', x, 0, 3, y);
      box('#b9ffdf4d', x, y, 3, 2);
    }
  }
  for (let i = 0; i < 60; i++) {
    const x = (i * 77.7 + (width * 3 - t * 7)) % width;
    box('#ffebd9aa', x, 60 + sin(i * 11) * 55, i % 4 === 0 ? 23 : 1.25, 1);
  }
  for (let layer = 0; layer < 2; layer++) {
    const dx = g.metres * (layer ? 0.17 : 0.055);
    for (let i = -2; i <= width / 32 + 2; i++) {
      const index = i + Math.floor(dx / 32);
      const x = i * 32 - (dx % 32);
      const h = 12 + (1 + sin(index * 0.93)) * (layer ? 9 : 21) + sin(index * 41) * 6;
      if (g.section === 0 && layer === 1) {
        box(s.ridge, x, horizon - h, 33, h);
        box(s.ridge, x + 4, horizon - h - 9, 15, 10);
        for (let k = 0; k < 3; k++) box(s.sun + 'ac', x + 7 + k * 7, horizon - h + 3, 3, 3);
      } else {
        poly(s.ridge + (layer ? 'ee' : '93'), x - 39, horizon, x, horizon - h, x + 41, horizon);
        poly(s.sun + '32', x, horizon - h, x + 12, horizon - h * 0.46, x + 41, horizon);
      }
    }
  }
  for (let i = 0; i < 54; i++) {
    const z = (i / 54 + g.metres * 0.005) % 1;
    const y = horizon + 340 * z * z;
    const x = sunX + sin(i * 99) * 60 * (z + 0.4);
    box(s.sun + '58', x, y, 12 + z * 62, 1 + z);
    box(s.haze + '68', width * (0.5 + 0.5 * cos(i * 734)), y, 35 + z * 44, 1.5);
  }
  // Project the same moving track centre for rails, rifts, gates and the rider.
  const bend = (m: number) => sin(m * 0.028) * 37 + sin(m * 0.012) * 55;
  const split = (m: number) => Math.max(0, Math.min(1, (m - LOCK + 58) / 58, (LEG - m) / 55));
  const center = bend(g.metres) + (reduced ? g.branch : g.turn) * 88 * split(g.offset);
  function project(z: number, side: number) {
    const k = 32 / (32 + z);
    const m = g.metres + z;
    const leg = Math.max(0, Math.floor(m / LEG));
    const rising = leg === 1 ? 31 : leg === 2 ? 45 : 20;
    const lift = rising * (sin(m * 0.055) - sin(g.metres * 0.055));
    return {
      x: half + k * (bend(m) + 88 * side * split(m % LEG) - center),
      y: horizon + k * (feet - horizon + lift),
      k,
    };
  }
  // Cliff columns rise and subside alongside the road.
  for (let i = 16; i >= 0; i--) {
    const z = i * 12 - (g.metres % 12);
    const index = i + Math.floor(g.metres / 12);
    const { x, y, k } = project(z, 0);
    const dir = index % 2 === 0 ? -1 : 1;
    const edge = x + dir * k * (180 + 65 * (1 + sin(index * 3.4)));
    const top = y - k * (87 + 55 * sin(index * 4 + t * 2));
    poly('#231b39', edge, top, edge + dir * 65 * k, top - 23 * k, edge + dir * 65 * k, height, edge, height);
    poly(s.ridge, edge, top, edge + dir * 13 * k, top + 15 * k, edge + dir * 27 * k, height, edge, height);
    poly(
      s.haze,
      edge,
      top,
      edge + dir * 13 * k,
      top + 15 * k,
      edge + dir * 65 * k,
      top - 23 * k,
      edge + dir * 34 * k,
      top - 29 * k,
    );
    if (g.section === 2) box('#ff9b50', edge + dir * 6 * k, top + 42 * k, 3 * k, 110 * k);
  }
  function route(z: number, direction: number) {
    const a = project(z, direction),
      b = project(z + 3, direction);
    const danger = direction > 0;
    const isChosen = !g.open || direction === g.selected || direction === 0;
    const trim = danger ? '#ffb644' : '#34d399';
    const railGlow = danger ? '#fbbf24' : '#67e8f9';
    const gate = g.gates.find((v) => Math.abs(v.at - g.metres - z) < 1.51);
    const hole = g.gates.some((v) => v.kind === 'jump' && Math.abs(v.at - g.metres - z) < 5);
    function stripe(l: number, r: number, color: string) {
      poly(color, a.x + a.k * l, a.y, a.x + a.k * r, a.y, b.x + b.k * r, b.y, b.x + b.k * l, b.y);
    }
    if (!hole) {
      // Dark night railbed & metallic sleeper tie
      stripe(-67, 67, '#0d1426');
      box('#3a334a', a.x - 71 * a.k, a.y - 3 * a.k, 142 * a.k, 5 * a.k);
      box('#94a3b844', a.x - 52 * a.k, a.y - 3 * a.k, 104 * a.k, 1.4 * a.k);

      // Active illuminated lane wash
      if (isChosen) {
        stripe(-36, 36, danger ? '#fbbf2418' : '#34d3991c');
      }

      // Metallic steel rails + glowing active rail crowns
      for (const d of [-1, 1]) {
        stripe(38 * d, 50 * d, '#64748b');
        stripe(39 * d, 44 * d, isChosen ? '#f8fafc' : '#cbd5e1');
        stripe(60 * d, 66 * d, isChosen ? trim : '#475569');
        if (isChosen) {
          stripe(43 * d, 46 * d, railGlow + 'cc');
        }
      }

      // Animated directional chevron pulses along the currently switched path
      const chevBucket = Math.floor((g.metres + z - t * 34) / 15);
      if (isChosen && !reduced && Math.abs(((g.metres + z - t * 34) % 15 + 15) % 15) < 3.2 && chevBucket % 2 === 0) {
        const w = 18 * a.k;
        const h = 8 * a.k;
        poly(
          railGlow + 'bb',
          a.x - w,
          a.y,
          a.x,
          a.y - h,
          a.x + w,
          a.y,
          a.x,
          a.y - h * 0.45,
        );
      } else {
        stripe(-1.2, 1.2, isChosen ? railGlow + '99' : '#f4b65f44');
      }
    }
    if (!gate || gate.done) return;
    const k = a.k;
    if (gate.kind === 'jump') {
      for (let i = -2; i <= 2; i++) {
        const x = a.x + i * 20 * k;
        const drop = Math.max(0, 32 - z) * 2.9;
        box('#292644', x, a.y + drop * k, 17 * k, 12 * k);
        box('#ff8048', x, a.y + drop * k, 17 * k, 3 * k);
      }
      for (let i = -1; i <= 1; i++) {
        const x = a.x + i * 42 * k;
        const y = a.y - 10 * k;
        poly('#ffe574', x - 17 * k, y, x, y - 21 * k, x + 17 * k, y, x, y - 10 * k);
      }
    } else {
      for (const d of [-1, 1]) box('#1e1b33', a.x + (d * 67 - 6) * k, a.y - 116 * k, 12 * k, 116 * k);
      const bottom = a.y - (25 + Math.min(60, Math.max(0, z - 8) * 1.5)) * k;
      box('#2a0d2e', a.x - 79 * k, bottom - 46 * k, 158 * k, 46 * k);
      box('#f43f5e', a.x - 79 * k, bottom - 5 * k, 158 * k, 5 * k);
      for (let i = -2; i <= 2; i++) {
        const x = a.x + i * 28 * k;
        poly(
          '#fb7185',
          x - 13 * k,
          bottom - 35 * k,
          x,
          bottom - 20 * k,
          x + 13 * k,
          bottom - 35 * k,
          x,
          bottom - 11 * k,
        );
      }
    }
  }
  for (let i = 73; i >= -5; i--) {
    const z = i * 3 - (g.metres % 3);
    const m = g.metres + z;
    if (m < 0) {
      route(z, 0);
      continue;
    }
    const leg = Math.floor(m / LEG);
    if (m < FINISH && g.routes[leg] === undefined && split(m % LEG) > 0) {
      route(z, -g.selected);
      route(z, g.selected);
    } else route(z, g.routes[leg] ?? 0);
  }
  if (g.open) {
    // Glowing interlocking switch signal beacons before the two branches diverge
    const lockZ = Math.max(0, LOCK - g.offset);
    const selPt = project(lockZ, g.selected);
    const altPt = project(lockZ, -g.selected);
    const beaconPulse = reduced ? 1 : 0.75 + 0.25 * sin(t * 14);
    circle(`rgba(52, 211, 153, ${0.3 * beaconPulse})`, selPt.x, selPt.y - 24, 18);
    poly('#6ee7b7', selPt.x - 13, selPt.y - 34, selPt.x + 13, selPt.y - 34, selPt.x, selPt.y - 12);
    circle('#fb718566', altPt.x, altPt.y - 22, 9);
    circle('#fecdd3', altPt.x, altPt.y - 22, 3.5);
  }
  if (g.speed >= 38 && !reduced)
    for (let i = 0; i < 24; i++) {
      const u = (i / 24 + t * 1.6) % 1;
      const d = (i % 2 ? 1 : -1) * (85 + ((i * 131) % 300));
      const y = horizon + 390 * u;
      poly('#67e8f970', half + d * u, y, half + d * u + 2, y, half + d * (u + 0.1), y + 39);
    }
  const bounce = sin((g.animation / 0.78) * PI);
  const jump = g.pose === 'jump' ? bounce * 82 : 0;

  // Volumetric headlight cone projecting onto the night rails ahead of the locomotive
  c.save();
  c.globalCompositeOperation = 'lighter';
  const beamOriginY = feet - jump - 26;
  const coneGrad = c.createLinearGradient(half, beamOriginY, half, horizon + 44);
  coneGrad.addColorStop(0, 'rgba(254, 249, 195, 0.34)');
  coneGrad.addColorStop(0.45, g.branch === 1 ? 'rgba(251, 191, 36, 0.14)' : 'rgba(103, 232, 249, 0.16)');
  coneGrad.addColorStop(1, 'rgba(103, 232, 249, 0)');
  c.fillStyle = coneGrad;
  c.beginPath();
  c.moveTo(half - 16, beamOriginY);
  c.lineTo(half + 16, beamOriginY);
  c.lineTo(half + 92, horizon + 44);
  c.lineTo(half - 92, horizon + 44);
  c.closePath();
  c.fill();
  c.restore();

  if (g.eta > 0.13) {
    c.fillStyle = '#0a081fbb';
    c.beginPath();
    c.ellipse(half, feet, 41, 11, 0, 0, PI * 2);
    c.fill();
  }
  c.save();
  c.translate(half, feet - jump + sin(t * 25) * 1.1);
  if (g.pose === 'duck') c.scale(1.2, 1 - 0.56 * bounce);
  const accent = g.branch === 1 ? '#fbbf24' : '#34d399';
  // High-speed night rail capsule, illuminated pilot visor, fins, and crimson taillight streaks
  poly('#0f172a', -37, -11, -26, -36, 26, -36, 37, -11, 24, 0, -24, 0);
  poly('#1e293b', -31, -17, -20, -38, 20, -38, 31, -17, 22, -7, -22, -7);
  circle('#e0f2fe', 0, -43, 16);
  circle('#0f172a', 0, -45, 14);
  box(accent, -13, -49, 26, 5);
  box('#091326', -14, -24, 28, 14);
  for (const d of [-1, 1]) {
    poly(accent, d * 19, -20, d * 44, -31, d * 32, -6, d * 22, -3);
    circle('#0f172a', d * 22, -9, 8.5);
    // Glowing crimson taillight emitters + twin streak plasma trails
    circle('#f43f5e', d * 22, -9, 5.5);
    circle('#ffe4e6', d * 22, -9, 2.5);
    poly('#f43f5ecc', d * 17, -6, d * 27, -6, d * 22, 34 + sin(t * 44) * 9);
    poly(accent + '99', d * 19, -6, d * 25, -6, d * 22, 22 + sin(t * 36) * 6);
  }
  box('#fef08a', -11, -18, 22, 4);
  c.restore();

  // Pulsing crimson warning strobe on damage or imminent hazard
  const imminentHazard = g.eta <= 0.48 && g.eta >= 0.08 && g.pose !== g.next?.kind;
  if ((g.damage || imminentHazard) && !reduced) {
    const pulse = g.damage ? 0.55 : 0.22 + 0.22 * Math.abs(sin(t * 16));
    c.strokeStyle = `rgba(244, 63, 94, ${pulse})`;
    c.lineWidth = g.damage ? 22 : 12;
    c.strokeRect(0, 0, width, height);
  }
}
