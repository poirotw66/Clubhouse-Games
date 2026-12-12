import { rivals, type Bout } from './belt';
import type { CharacterId } from './characters';

export function drawBelt(ctx: CanvasRenderingContext2D, b: Bout, hero: CharacterId, reduced: boolean) {
  const rival = rivals[b.stage];
  const tint = rival.color;
  const cyan = '#43dfff';
  const gold = '#ffcf54';
  const progress = b.elapsed / b.duration;
  const slow = b.phase === 'counter';
  const hit = b.phase === 'impact';
  const incoming = b.phase === 'read' || b.phase === 'fake';
  const high = b.phase === 'fake' ? b.guard !== 'high' : b.guard === 'high';
  const attack = hit && b.damage > 0;
  const motion = reduced ? 0 : 1;
  const charge = slow ? progress : 0;
  const strike = attack ? Math.max(0, 1 - progress * 1.6) : 0;
  const burst = !reduced && hit && progress < .72;
  function box(x: number, y: number, w: number, h: number, color: string | CanvasGradient, r = 0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  }
  function disc(x: number, y: number, r: number, color: string) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  function vinyl(x: number, y: number, w: number, h: number, color: string, r = h / 2) {
    const paint = ctx.createLinearGradient(x, y, x + w * .2, y + h);
    paint.addColorStop(0, '#ffffff');
    paint.addColorStop(.24, color);
    paint.addColorStop(.63, color);
    paint.addColorStop(1, '#262443');
    box(x-2, y-2, w+4, h+4, '#0b1228', r+2);
    box(x, y, w, h, paint, r);
  }
  function fighter(left: boolean, id: CharacterId, color: string) {
    const stagger = (left ? hit && !b.damage && !b.choice || hit && b.choice !== null && b.choice !== b.guard : attack);
    const offset = stagger ? 34 * Math.sin(progress * Math.PI) : 0;
    const shift = left ? strike * 32 - charge * 12 : incoming ? progress * 32 : slow ? 34 - charge * 12 : 0;
    ctx.save();
    ctx.translate(left ? 245 : 475, 308);
    ctx.scale(left ? 1 : -1, 1);
    ctx.fillStyle = '#020b2199';
    ctx.beginPath();
    ctx.ellipse(0, 3, 85, 13, 0, 0, Math.PI*2);
    ctx.fill();
    for (const x of [-42, 14]) {
      vinyl(x, -42, 28, 38, '#afcce4');
      vinyl(x - 8, -22, 54, 25, color);
    }
    ctx.translate(shift - offset * motion, -36);
    ctx.rotate(stagger ? -.31 * motion : shift / 210);
    vinyl(-48,-95,96,104,color,32);
    box(-47,-33,94,23,'#202441',6);
    vinyl(-24,-38,48,32,gold,8);
    if (id === 'bear') for (const x of [-44, 44]) vinyl(x - 20, -171, 40, 40, color);
    if (id === 'bunny') for (const x of [-34, 34]) vinyl(x - 13, -204, 26, 75, color);
    if (id === 'bot') {
      box(-4,-186,8,32, '#8996c6');
      disc(0,-186,11, gold);
    }
    if (id === 'dino') for (const x of [-42,-10,22]) {
      ctx.fillStyle = gold;
      ctx.beginPath(); ctx.moveTo(x-16,-150); ctx.lineTo(x,-187); ctx.lineTo(x+17,-150); ctx.fill();
    }
    vinyl(-58,-162,116,86,color,30);
    box(-37,-141,91,44,'#101832',17);
    for (const x of [-13,34]) {
      ctx.save();
      ctx.translate(x,-117);
      ctx.rotate(stagger ? 0 : x < 0 ? .35 : -.35);
      box(-10,-6,20,stagger ? 3 : 11,'#fff',5);
      ctx.restore();
    }
    const guard = left && (slow || hit && b.choice);
    const punch = !left && (incoming || slow || (hit && !attack));
    const gy = punch || guard ? (high ? -112 : -43) : -73;
    const gx = left ? (attack ? 90+65*strike : slow ? 55-charge*34 : 76)
      : incoming ? 55-progress*15 : slow ? 134-charge*24 : hit && !attack ? 117 : 71;
    vinyl(25,gy-12,Math.max(4,gx-25),26,'#c4d9ec');
    const glove = !left && incoming ? b.phase === 'fake' ? '#a175ff' : gold : color;
    vinyl(gx-31,gy-31,62,62,glove);
    vinyl(gx-37,gy+2,23,23,glove);
    vinyl(-74, guard ? gy-22 : -84,55,54,color);
    ctx.restore();
  }

  ctx.save();
  const zoom = 1 + motion * (charge * .15 + strike * .12);
  ctx.translate(360,183);
  ctx.scale(zoom,zoom);
  ctx.translate(-360,-183);
  const light = ctx.createLinearGradient(0,0,720,0);
  light.addColorStop(0,'#18599b');
  light.addColorStop(.53,'#101730');
  light.addColorStop(1,tint+'99');
  box(0,0,720,360,'#101832');
  box(0,0,720,310,light);
  for (const x of [80,640]) {
    ctx.fillStyle = '#e4f7ff17';
    ctx.beginPath(); ctx.moveTo(x - 36,0); ctx.lineTo(x+36,0); ctx.lineTo(540,270); ctx.lineTo(180,270); ctx.fill();
    for (let i=-3;i<=3;i++) disc(x+i*15,11,5,'#fff7cf');
  }
  for (let i=0;i<120;i++) {
    disc((137*i)%720, 86 + (53*i)%130, 2.2, i%2 ? '#fff9da88' : '#081d3566');
  }
  box(0,248,720,112,'#243454');
  for (const y of [151,194,238]) {
    box(0,y,720,8, '#111b33');
    box(0,y,720,4, '#f4f4ff99');
  }
  for (const x of [18,650]) {
    vinyl(x,112,52,164,x===18 ? cyan : tint,8);
    box(x+19,126,11,135,'#16183077');
  }
  box(0,326,720,3,'#f6daa688');
  if (slow) {
    box(0,0,720,360,'#0b092e66');
    ctx.strokeStyle=gold;
    ctx.lineWidth=3;
    ctx.beginPath();ctx.arc(360,186,128,0,Math.PI*2*(1-charge));ctx.stroke();
  }
  fighter(true, hero, cyan);
  fighter(false, rival.animal, tint);
  if (burst || slow) {
    ctx.save();
    ctx.translate(attack ? 398 : 326, high ? 156 : 220);
    for (let i=0;i<22;i++) {
      ctx.rotate(Math.PI*2/22);
      const r = slow ? 8+progress*13 : progress*220;
      box(r+12,0,(slow ? 8 : 38)*(i%3+1)/2,4,i%2 ? gold : '#fff');
    }
    ctx.restore();
  }
  ctx.restore();
}
