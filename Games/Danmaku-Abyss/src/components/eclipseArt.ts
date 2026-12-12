import { Eclipse, forms, schools } from '../game/eclipse';

const tau = Math.PI * 2;
export function eclipseArt(c: CanvasRenderingContext2D, g: Eclipse, reduced: boolean) {
  const t = reduced ? 0 : g.time;
  const hue = forms[g.form].color;
  const spark = schools[g.school].color;
  function circle(x: number, y: number, r: number, color: string, width = 0) {
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    if (width) {
      c.lineWidth = width;
      c.strokeStyle = color;
      c.stroke();
    } else {
      c.fillStyle = color;
      c.fill();
    }
  }
  function shard(color: string, ...points: number[]) {
    c.beginPath();
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }
  const sky = c.createRadialGradient(180, 85, 10, 180, 85, 390);
  sky.addColorStop(0, hue + '7c');
  sky.addColorStop(0.4, '#211445');
  sky.addColorStop(1, '#050b1d');
  c.fillStyle = '#040a21';
  c.fillRect(0, 0, 360, 480);
  c.fillStyle = sky;
  c.fillRect(0, 0, 360, 480);
  for (let i = 0; i < 118; i++) {
    const n = i * 71.9;
    c.fillStyle = i % 3 ? '#ecdfff7a' : '#9794ff74';
    c.fillRect(180 + 179 * Math.sin(n), (n * 3.4 + t * (i % 34)) % 480, 1.2, i % 5 === 0 ? 3 : 1);
  }
  // The distant orbital rings stay dim so that every live orb remains legible.
  c.save();
  c.translate(180, 100);
  for (let i = 1; i <= 6; i++) circle(0, 0, 57 * i, hue + '28', 1);
  c.rotate(t * 0.1);
  for (let i = 0; i < 48; i++) {
    c.rotate(tau / 48);
    c.fillStyle = hue + '47';
    c.fillRect(0, 173, 1, i % 4 ? 4 : 13);
  }
  c.restore();
  c.save();
  c.translate(g.bx, 95);
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    c.rotate(Math.sin(t * 3) * 0.09);
    if (g.form === 0) {
      shard(hue, 9, 3, 48, -43, 87, -52, 67, -3, 36, 8);
      shard('#421355', 15, 0, 57, -33, 80, -47, 49, -3);
      shard('#ffeb9f', 9, 2, 61, 6, 38, 32, 28, 19);
      shard('#ad44ae', 14, 6, 52, 8, 40, 23);
      circle(52, -17, 8, hue + '99');
      circle(52, -17, 4, '#fff2e3');
    } else if (g.form === 1) {
      shard(hue, 0, -23, 34, -17, 64, 4, 110, -16, 77, 19, 42, 29, 0, 19);
      shard('#124081', 4, -21, 41, -4, 69, 12, 91, -4, 62, 17, 18, 13);
      shard('#91bdfe', 21, 9, 48, 16, 39, 45);
      shard('#b6fff2', 10, -13, 24, -52, 32, -15);
    } else {
      for (let i = 0; i < 4; i++) {
        c.rotate(-0.45);
        shard(i % 2 ? '#ff6e46' : hue, 2, -24, 13, -61, 25, -21);
        shard('#932651', 8, -24, 13, -45, 19, -23);
      }
    }
    c.restore();
  }
  circle(0, 0, 27, '#17142f');
  circle(0, 0, 25, hue, 2);
  c.rotate(t);
  for (let i = 0; i < 8; i++) {
    c.rotate(tau / 8);
    shard('#ffeca3', -3, 23, 0, 33, 3, 23);
  }
  circle(0, 0, 17, hue + 'aa');
  shard('#fffada', 0, -14, 10, 0, 0, 14, -10, 0);
  c.restore();
  if (g.form === 1 && g.wave % 5 === 1) {
    c.save();
    c.translate(g.bx, 95);
    c.rotate(-g.aim);
    shard('#ff456342', 0, 0, -130, 460, 130, 460);
    c.fillStyle = '#ff7788';
    c.fillRect(-1, 0, 2, 460);
    c.restore();
  }
  // Alignment beam + collapsing sparks at the core.
  if (g.phase !== 'ready') {
    const w = g.close ? 5 : 2;
    shard(spark + '65', g.x - w, g.y, g.bx - w, 95, g.bx + w, 95, g.x + w, g.y);
    shard('#ffffffbb', g.x - 0.6, g.y, g.bx - 1, 95, g.bx + 1, 95, g.x + 0.6, g.y);
    for (let i = 0; i < 20; i++) {
      const a = i * 7.5,
        r = (i * 11 + t * 55) % 40;
      c.fillStyle = i % 2 ? '#fff' : spark;
      c.fillRect(g.bx + Math.cos(a) * r, 95 + Math.sin(a) * r, 2, 2);
      const f = (i * 0.05 + t * 1.7) % 1;
      circle(g.x + (g.bx - g.x) * f, g.y + (95 - g.y) * f, i % 4 ? 1 : 2, spark);
    }
  }
  if (g.blast) {
    const radius = (1 - g.blast / 0.55) * 430;
    circle(g.x, g.y, radius, spark, 3);
    if (!reduced)
      for (let i = 0; i < 85; i++) {
        const a = i * 7.6,
          d = radius * (0.3 + (i % 13) / 18);
        circle(g.x + Math.sin(a) * d, g.y + Math.cos(a) * d, 2, i % 3 ? spark : '#fff');
      }
  }
  // Keep a separate angular silhouette and luminous centre for the player.
  c.save();
  c.translate(g.x, g.y);
  if (g.grace) {
    circle(0, 0, 22, spark + '44');
    circle(0, 0, 22, spark, 1.4);
  }
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    shard(spark, 0, -18, 20, 14, 5, 10, 0, 14);
    shard('#2d214f', 2, -3, 17, 12, 4, 6);
    shard('#ffffff', 5, 9, 11, 11, 7, 20 + Math.sin(t * 20) * 4);
    c.restore();
  }
  circle(0, 0, 6, '#050825');
  circle(0, 0, 3, '#fff');
  c.restore();
  for (const o of g.orbs) {
    const color = o.gold ? '#ffad3c' : '#ff428d';
    if (!reduced) {
      shard(color + '95', o.x - 3, o.y, o.x - 0.14 * o.vx, o.y - 0.14 * o.vy, o.x + 3, o.y);
      circle(o.x, o.y, 8, color + '4d');
    }
    circle(o.x, o.y, 5, color);
    circle(o.x, o.y, 2.8, '#fffbea');
  }
}
