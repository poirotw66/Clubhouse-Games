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
    const trim = danger ? '#ffb644' : '#72fdea';
    const gate = g.gates.find((v) => Math.abs(v.at - g.metres - z) < 1.51);
    const hole = g.gates.some((v) => v.kind === 'jump' && Math.abs(v.at - g.metres - z) < 5);
    function stripe(l: number, r: number, color: string) {
      poly(color, a.x + a.k * l, a.y, a.x + a.k * r, a.y, b.x + b.k * r, b.y, b.x + b.k * l, b.y);
    }
    if (!hole) {
      stripe(-65, 65, '#1a1b33');
      box('#634259', a.x - 71 * a.k, a.y - 3 * a.k, 142 * a.k, 5 * a.k);
      for (const d of [-1, 1]) {
        stripe(39 * d, 49 * d, '#797493');
        stripe(39 * d, 43 * d, '#fff3c2');
        stripe(61 * d, 65 * d, trim);
      }
      stripe(-1, 1, '#f4b65f');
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
      for (const d of [-1, 1]) box('#24192f', a.x + (d * 67 - 6) * k, a.y - 116 * k, 12 * k, 116 * k);
      const bottom = a.y - (25 + Math.min(60, Math.max(0, z - 8) * 1.5)) * k;
      box('#310f32', a.x - 79 * k, bottom - 46 * k, 158 * k, 46 * k);
      box('#ff4470', a.x - 79 * k, bottom - 5 * k, 158 * k, 5 * k);
      for (let i = -2; i <= 2; i++) {
        const x = a.x + i * 28 * k;
        poly(
          '#ff7794',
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
    // Highlight the selected rail before the two branches diverge.
    const { x, y } = project(Math.max(0, LOCK - g.offset), g.selected);
    poly('#fff3b1', x - 12, y - 30, x + 12, y - 30, x, y - 12);
  }
  if (g.speed >= 38 && !reduced)
    for (let i = 0; i < 24; i++) {
      const u = (i / 24 + t * 1.6) % 1;
      const d = (i % 2 ? 1 : -1) * (85 + ((i * 131) % 300));
      const y = horizon + 390 * u;
      poly('#ffefb47e', half + d * u, y, half + d * u + 2, y, half + d * (u + 0.1), y + 39);
    }
  const bounce = sin((g.animation / 0.78) * PI);
  const jump = g.pose === 'jump' ? bounce * 82 : 0;
  if (g.eta > 0.13) {
    c.fillStyle = '#0e0a25bb';
    c.beginPath();
    c.ellipse(half, feet, 39, 11, 0, 0, PI * 2);
    c.fill();
  }
  c.save();
  c.translate(half, feet - jump + sin(t * 25) * 1.1);
  if (g.pose === 'duck') c.scale(1.2, 1 - 0.56 * bounce);
  const accent = g.branch === 1 ? '#ffad45' : '#66fde2';
  // Racing capsule, pilot, retractable side fins and exhaust.
  poly('#14213c', -35, -11, -25, -35, 25, -35, 35, -11, 23, 0, -23, 0);
  poly('#ff7752', -29, -17, -19, -37, 19, -37, 29, -17, 21, -7, -21, -7);
  circle('#fce4ad', 0, -43, 16);
  circle('#243357', 0, -45, 14);
  box(accent, -13, -49, 26, 5);
  box('#152042', -14, -24, 28, 14);
  for (const d of [-1, 1]) {
    poly(accent, d * 19, -20, d * 43, -31, d * 32, -6, d * 22, -3);
    circle('#121127', d * 22, -9, 8);
    circle('#ffead1', d * 22, -9, 5);
    poly(accent + 'bd', d * 16, -6, d * 28, -6, d * 22, 26 + sin(t * 40) * 8);
  }
  box('#ffe792', -10, -18, 20, 4);
  c.restore();
  if (g.damage && !reduced) {
    c.strokeStyle = '#ff4b7277';
    c.lineWidth = 20;
    c.strokeRect(0, 0, width, height);
  }
}
