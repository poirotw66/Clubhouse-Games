import { pusherFrontY } from '../game/engine';
import { slot, timing, type Voyage } from '../game/regatta';

const sprites = new Map<number, HTMLCanvasElement>();
function medal(type: number) {
  if (sprites.has(type)) return sprites.get(type)!;
  const tile = document.createElement('canvas');
  tile.width = tile.height = 78;
  const c = tile.getContext('2d')!;
  c.scale(3, 3);
  c.translate(13, 12);
  const [light, body, shade, ink] = [
    ['#fffad0', '#f5af46', '#a84a24', '#82331b'],
    ['#ffefbb', '#e57740', '#953221', '#742c1d'],
    ['#bbffff', '#40e4cd', '#088a92', '#084e6e'],
    ['#ffe6ec', '#f67ba4', '#bd185a', '#701434'],
  ][type];
  const ring = (radius: number, y = 0) => {
    c.beginPath();
    c.arc(0, y, radius, 0, Math.PI * 2);
  };
  ring(11, 2);
  c.fillStyle = '#1e0e20';
  c.fill();
  ring(10.7, 1.6);
  c.fillStyle = shade;
  c.fill();
  const g = c.createLinearGradient(-4, -10, 5, 9);
  [light, body, shade, body].forEach((tone, i) => g.addColorStop(i / 3, tone));
  ring(10.4);
  c.fillStyle = g;
  c.fill();
  c.strokeStyle = light;
  c.lineWidth = 0.75;
  c.stroke();
  ring(8);
  c.fillStyle = body;
  c.fill();
  c.strokeStyle = ink;
  c.stroke();
  ring(7.3);
  c.strokeStyle = light;
  c.lineWidth = 0.48;
  c.stroke();
  c.fillStyle = ink;
  if (type > 1) {
    c.font = 'bold 12px serif';
    c.textAlign = 'center';
    c.fillText(type === 2 ? '✦' : '♛', 0, 4);
  } else {
    c.rotate(0.4);
    c.fillRect(-2.8, -2.8, 5.6, 5.6);
    c.strokeStyle = light;
    c.strokeRect(-3.1, -3.1, 6.2, 6.2);
  }
  sprites.set(type, tile);
  return tile;
}

export function paint(canvas: HTMLCanvasElement, v: Voyage, x: number, still: boolean) {
  const c = canvas.getContext('2d')!;
  c.setTransform(2, 0, 0, 2, 0, 0);
  const { run, active } = v;
  const { tick } = run;
  const surge = timing(run);
  const teal = '#90fff1',
    gold = '#ffdb85';
  const rect = (x: number, y: number, w: number, h: number, color: string | CanvasGradient, r = 0) => {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  };
  const label = (str: string, x: number, y: number, size: number, color: string) => {
    c.fillStyle = color;
    c.font = '900 ' + size + 'px system-ui';
    c.textAlign = 'center';
    c.fillText(str, x, y);
  };
  const gradient = (y: number, h: number, colors: string[]) => {
    const g = c.createLinearGradient(0, y, 0, y + h);
    colors.forEach((s, i) => g.addColorStop(i / (colors.length - 1), s));
    return g;
  };
  rect(0, 0, 420, 390, gradient(0, 390, ['#102535', '#1b4e5a', '#052431', '#031625']));
  for (let i = 0; i < 42; i++) {
    rect(i * 10, 0, 1, 320, '#ffffff0a');
    c.fillStyle = '#ffe394';
    c.beginPath();
    c.arc(i * 10 + 5, 8, 1.25, 0, 7);
    c.fill();
  }
  rect(140 * active, 25, 140, 300, '#48f5e326');
  const y = pusherFrontY(run.pusherTick!, run.config.physics);
  rect(0, y - 21, 420, 23, '#050c18');
  rect(0, y - 20, 420, 20, gradient(y - 20, 20, [gold, '#a95432', '#562d33', gold]));
  rect(0, y - 17, 420, 13, surge ? '#8affe4' : '#1d4255');
  for (let i = 0; i < 5; i++) label('❯ ❯ ❯', i * 84 + 42, y - 6, 12, surge ? '#046071' : '#83adba');
  for (const coin of run.coins) {
    const type = coin.kind === 'trigger' ? 3 : !coin.prefilled ? 2 : coin.id % 5 === 0 ? 1 : 0;
    c.drawImage(medal(type), coin.x - 13, coin.y - 12, 26, 26);
  }
  if (!still)
    for (const r of v.ripples) {
      const cy = (tick - r.start) * 13;
      c.strokeStyle = r.timed ? gold : teal;
      c.lineWidth = 3;
      c.shadowColor = c.strokeStyle;
      c.shadowBlur = 16;
      c.beginPath();
      c.arc(r.x, cy - 42, 53, 0.52, 2.62);
      c.stroke();
      c.shadowBlur = 0;
    }
  rect(x - 28, 17, 56, 302, '#01ffde1f');
  c.strokeStyle = '#fff8de';
  c.setLineDash([4, 5]);
  c.lineWidth = 1.3;
  c.beginPath();
  c.moveTo(x, 24);
  c.lineTo(x, 320);
  c.stroke();
  c.setLineDash([]);
  rect(x - 13, 2, 26, 17, '#071524', 6);
  label('▼', x, 17, 17, teal);
  rect(0, 326, 420, 64, '#031622');
  for (let j = 0; j < 3; j++) {
    const hot = j === active;
    rect(j * 140 + 3, 329, 134, 42, hot ? teal : '#38627a', 7);
    rect(j * 140 + 5, 331, 130, 38, hot ? '#075550' : '#0b2439', 6);
    label(
      hot ? '✦ 亮槽 ×' + (v.choice[0] === 1 ? 4 : 2) : '×1',
      70 + j * 140,
      357,
      18,
      hot ? teal : '#acc3d7',
    );
  }
  rect(5, 377, 410, 5, '#1c344b', 2);
  rect(5, 377, 410 * (1 - run.cooldown / 44), 5, run.cooldown ? gold : teal, 2);
  for (const [i, p] of v.prizes.slice(-5).entries()) {
    const age = tick - p.start;
    const px = Math.min(385, Math.max(35, p.x)),
      py = 300 - i * 20 - (still ? 0 : age * 0.72);
    c.globalAlpha = Math.min(1, (54 - age) / 15);
    rect(px - 31, py - 19, 62, 24, '#160e23ec', 8);
    label('+' + p.gain, px, py, 17, slot(p.x) === active ? teal : gold);
    c.globalAlpha = 1;
  }
}
