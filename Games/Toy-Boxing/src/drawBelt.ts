import { rivals, type Bout } from './belt';
import { drawFighterBody, ringFloorImage, ringSkyImage, type CharacterId } from './characters';

const RIVAL_SPRITE_IDS = ['rush', 'feint', undefined] as const;

export function drawBelt(ctx: CanvasRenderingContext2D, b: Bout, hero: CharacterId, reduced: boolean) {
  const rival = rivals[b.stage];
  const rivalOpponentId = RIVAL_SPRITE_IDS[b.stage];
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
    box(x - 2, y - 2, w + 4, h + 4, '#0b1228', r + 2);
    box(x, y, w, h, paint, r);
  }
  function drawActionGlove(gx: number, gy: number, color: string, glow?: string) {
    ctx.save();
    if (glow) {
      ctx.shadowColor = glow;
      ctx.shadowBlur = 18;
    }
    vinyl(gx - 28, gy - 28, 56, 56, color);
    vinyl(gx - 34, gy + 2, 22, 22, color);
    ctx.restore();
  }

  function fighter(left: boolean, id: CharacterId, color: string, opponentId?: string) {
    const stagger = left
      ? (hit && !b.damage && !b.choice) || (hit && b.choice !== null && b.choice !== b.guard)
      : attack;
    const offset = stagger ? 34 * Math.sin(progress * Math.PI) : 0;
    const shift = left
      ? strike * 36 - charge * 14
      : incoming ? progress * 30 : slow ? 34 - charge * 12 : 0;

    ctx.save();
    ctx.translate(left ? 235 : 485, 314);
    ctx.scale(left ? 1 : -1, 1);

    // Grounded contact shadow + red/blue corner ring
    ctx.fillStyle = '#020b2199';
    ctx.beginPath();
    ctx.ellipse(0, 4, 72, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = left ? 'rgba(67, 223, 255, 0.45)' : `${tint}88`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, 4, 76, 15, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.translate(shift - offset * motion, -64);
    ctx.rotate(stagger ? -0.28 * motion : shift / 230);

    // Render 3D transparent figurine sprite with hit-flash tint when staggered
    ctx.save();
    ctx.shadowColor = stagger ? 'rgba(255,255,255,0.75)' : 'rgba(2, 6, 23, 0.72)';
    ctx.shadowBlur = stagger ? 16 : 12;
    ctx.shadowOffsetY = 4;
    const usedSprite = drawFighterBody(ctx, id, 60, 128, opponentId, {
      tintColor: stagger ? '#ffffff' : undefined,
      tintAlpha: stagger ? 0.55 : 0,
      scale: 1.08,
    });
    ctx.restore();

    if (!usedSprite) {
      // Fallback procedural vinyl fighter while sprite is loading / in headless checks
      ctx.save();
      ctx.translate(0, 28);
      for (const x of [-42, 14]) {
        vinyl(x, -42, 28, 38, '#afcce4');
        vinyl(x - 8, -22, 54, 25, color);
      }
      vinyl(-48, -95, 96, 104, color, 32);
      box(-47, -33, 94, 23, '#202441', 6);
      vinyl(-24, -38, 48, 32, gold, 8);
      if (id === 'bear') for (const x of [-44, 44]) vinyl(x - 20, -171, 40, 40, color);
      if (id === 'bunny') for (const x of [-34, 34]) vinyl(x - 13, -204, 26, 75, color);
      if (id === 'bot') {
        box(-4, -186, 8, 32, '#8996c6');
        disc(0, -186, 11, gold);
      }
      if (id === 'dino') for (const x of [-42, -10, 22]) {
        ctx.fillStyle = gold;
        ctx.beginPath(); ctx.moveTo(x - 16, -150); ctx.lineTo(x, -187); ctx.lineTo(x + 17, -150); ctx.fill();
      }
      vinyl(-58, -162, 116, 86, color, 30);
      box(-37, -141, 91, 44, '#101832', 17);
      for (const x of [-13, 34]) {
        ctx.save();
        ctx.translate(x, -117);
        ctx.rotate(stagger ? 0 : x < 0 ? 0.35 : -0.35);
        box(-10, -6, 20, stagger ? 3 : 11, '#fff', 5);
        ctx.restore();
      }
      ctx.restore();
    }

    // Dynamic action overlays: incoming windup tell, guard shield, and slow-mo counter strike
    const guard = left && (slow || (hit && b.choice));
    const punch = !left && (incoming || slow || (hit && !attack));
    const gy = punch || guard ? (high ? -68 : -8) : -38;

    if (left && (attack || slow || guard)) {
      const gx = attack ? 96 + 68 * strike : slow ? 56 - charge * 26 : 64;
      if (guard && !attack) {
        ctx.save();
        ctx.strokeStyle = high ? '#38bdf8' : '#fb923c';
        ctx.shadowColor = high ? '#38bdf8' : '#fb923c';
        ctx.shadowBlur = 14;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(54, gy, 34, -Math.PI * 0.45, Math.PI * 0.45);
        ctx.stroke();
        ctx.restore();
      }
      if (attack) {
        ctx.strokeStyle = 'rgba(255, 207, 84, 0.75)';
        ctx.lineWidth = 14;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(22, gy);
        ctx.lineTo(gx, gy);
        ctx.stroke();
        drawActionGlove(gx, gy, gold, '#fbbf24');
      }
    } else if (!left && punch) {
      const gx = incoming ? 58 - progress * 16 : slow ? 130 - charge * 22 : 114;
      const glove = incoming ? (b.phase === 'fake' ? '#c084fc' : gold) : tint;
      if (incoming) {
        ctx.save();
        ctx.strokeStyle = b.phase === 'fake' ? 'rgba(192,132,252,0.8)' : 'rgba(255,207,84,0.85)';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(gx, gy, 34 + (1 - progress) * 18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      drawActionGlove(gx, gy, glove, b.phase === 'fake' ? '#c084fc' : gold);
    }

    ctx.restore();
  }

  ctx.save();
  const zoom = 1 + motion * (charge * 0.14 + strike * 0.11);
  ctx.translate(360, 183);
  ctx.scale(zoom, zoom);
  ctx.translate(-360, -183);

  const sky = ringSkyImage();
  if (sky.complete && sky.naturalWidth > 0) {
    ctx.drawImage(sky, 0, 0, 720, 246);
    const stageWash = ctx.createLinearGradient(0, 0, 720, 0);
    stageWash.addColorStop(0, 'rgba(14, 48, 92, 0.28)');
    stageWash.addColorStop(0.5, 'rgba(10, 16, 36, 0.22)');
    stageWash.addColorStop(1, `${tint}33`);
    box(0, 0, 720, 246, stageWash);
  } else {
    const light = ctx.createLinearGradient(0, 0, 720, 0);
    light.addColorStop(0, '#18599b');
    light.addColorStop(0.53, '#101730');
    light.addColorStop(1, `${tint}99`);
    box(0, 0, 720, 360, '#101832');
    box(0, 0, 720, 310, light);
  }

  const floor = ringFloorImage();
  if (floor.complete && floor.naturalWidth > 0) {
    ctx.drawImage(floor, 0, 242, 720, 118);
  } else {
    box(0, 242, 720, 118, '#243454');
  }

  // Crisp shaded ring ropes + red/rival corner posts
  for (const y of [154, 194, 234]) {
    box(0, y + 2, 720, 5, 'rgba(2, 6, 23, 0.65)');
    box(0, y, 720, 3.5, 'rgba(244, 244, 255, 0.78)');
  }
  for (const x of [12, 678]) {
    vinyl(x, 128, 30, 126, x === 12 ? cyan : tint, 6);
  }

  if (slow) {
    box(0, 0, 720, 360, '#0b092e55');
    ctx.strokeStyle = gold;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(360, 186, 124, 0, Math.PI * 2 * (1 - charge));
    ctx.stroke();
  }

  fighter(true, hero, cyan);
  fighter(false, rival.animal, tint, rivalOpponentId);

  if (burst || slow) {
    ctx.save();
    ctx.translate(attack ? 398 : 326, high ? 156 : 220);
    for (let i = 0; i < 22; i++) {
      ctx.rotate((Math.PI * 2) / 22);
      const r = slow ? 8 + progress * 13 : progress * 220;
      box(r + 12, 0, (slow ? 8 : 38) * ((i % 3) + 1) / 2, 4, i % 2 ? gold : '#fff');
    }
    ctx.restore();
  }
  ctx.restore();
}

