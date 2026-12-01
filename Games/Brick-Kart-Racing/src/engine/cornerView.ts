import type {CornerAttempt, CornerCourse, CornerResult} from './cornerPractice';
import type {Vec2} from './spline';

/** Bake the local map once. Kart, stripe and ghost all share its world coordinates. */
export function makeCornerView(canvas: HTMLCanvasElement, course: CornerCourse) {
  const ctx = canvas.getContext('2d')!;
  const {assets, start, finish, forward, corner} = course;
  const points = assets.centerline.points.slice(course.startIndex, course.finishIndex + 1);
  const xs = points.map(p => p.x);
  const ys = points.map(p => p.y);
  const margin = corner.width / 2 + 35;
  const x0 = Math.floor(Math.min(...xs) - margin);
  const y0 = Math.floor(Math.min(...ys) - margin);
  const width = Math.ceil(Math.max(...xs) + margin - x0);
  const height = Math.ceil(Math.max(...ys) + margin - y0);
  const map = document.createElement('canvas');
  map.width = width;
  map.height = height;
  const mc = map.getContext('2d')!;
  const rgba = mc.createImageData(width, height);
  for (let row = 0; row < height; row++) {
    const i = ((y0 + row) * assets.width + x0) * 4;
    rgba.data.set(assets.pixels.subarray(i, i + width * 4), row * width * 4);
  }
  mc.putImageData(rgba, 0, 0);
  canvas.width = width;
  canvas.height = height;
  function trace(path: Vec2[], color: string, dashed: boolean) {
    ctx.beginPath();
    for (const [i, p] of path.entries()) {
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.setLineDash(dashed ? [12, 7] : []);
    ctx.strokeStyle = color;
    ctx.lineWidth = dashed ? 8 : 4;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  return (attempt: CornerAttempt, previous?: CornerResult) => {
    ctx.drawImage(map, 0, 0);
    ctx.save();
    ctx.translate(-x0, -y0);
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(start.x, start.y, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(finish.x, finish.y);
    ctx.rotate(Math.atan2(forward.y, forward.x));
    const tile = corner.width / 16;
    for (let row = 0; row < 16; row++) {
      for (let col = 0; col < 2; col++) {
        ctx.fillStyle = (row + col) % 2 ? '#182033' : '#fff';
        ctx.fillRect((col - 1) * tile, (row - 8) * tile, tile + 0.3, tile + 0.3);
      }
    }
    ctx.restore();
    if (previous) trace(previous.trace, '#73deff', true);
    trace(attempt.trace, '#ffcb48', false);
    const kart = attempt.state.racers[0];
    ctx.translate(kart.x, kart.y);
    ctx.rotate(kart.angle + kart.bodyYaw);
    ctx.fillStyle = '#141926';
    for (const x of [-13, 6]) for (const y of [-13, 7]) ctx.fillRect(x, y, 8, 6);
    ctx.fillStyle = '#dd3834';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.fillRect(-15, -8, 31, 16);
    ctx.strokeRect(-15, -8, 31, 16);
    ctx.fillStyle = '#ffe67a';
    ctx.fillRect(7, -6, 7, 12);
    ctx.restore();
  };
}
