import { timingLabel } from './timing.js';

export const GRADES = { perfect: '完美', good: '擋下', block: '輕擋', miss: '漏接' };
export const DIAGNOSIS = [
  ['straight', -1], ['cross', 1], ['body', -1],
  ['drop', 1], ['cross', -1], ['straight', 1],
].map(([real, sideSign]) => ({ real, sideSign, tell: real, isFake: false }));

// Capture only approach frames, ending at contact or the closest pass.
export function sampleShot(shot, delta, shuttle, racket, roll, tilt, sweetSpot) {
  if (shot.closed) return;
  shot.time += delta;
  const dx = shuttle.x - sweetSpot.x;
  const dy = shuttle.y - sweetSpot.y;
  const distance = Math.hypot(dx, dy, shuttle.z - sweetSpot.z);
  const closest = !shot.nearest || distance < shot.nearest.distance;
  if (closest) shot.nearest = { time: shot.time, distance, dx, dy };
  const last = shot.frames.at(-1);
  if (!last || shot.time - last.time >= 1 / 90 || closest) {
    shot.frames.push({
      time: shot.time, x: shuttle.x, y: shuttle.y, z: shuttle.z,
      rx: racket.x, ry: racket.y, rz: racket.z, roll, tilt,
    });
  }
}

export function finishShot(shot, grade, offset) {
  shot.closed = true;
  shot.grade = grade;
  shot.offset = offset;
  const { dx, dy } = shot.nearest;
  shot.direction = Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? '左' : '右') : (dy < 0 ? '下' : '上');
  const frame = shot.frames.findIndex(f => f.time === shot.nearest.time);
  shot.frames.length = frame + 1;
  return shot;
}

export function shotAdvice(shot) {
  if (shot.grade === 'miss') {
    return '球從拍面' + shot.direction + '方擦過。先將拍心往' + shot.direction + '移到光圈，再出拍。';
  }
  if (shot.grade === 'perfect') return '拍心已對準，出拍也很準。試著保持節奏，再選擇回殺方向。';
  if (shot.offset === null) return '球碰到了拍面，但沒有主動揮拍。等外圈快縮到靶心時點下。';
  if (shot.grade === 'block' && shot.offset > 82) return '出拍太早，球到時已經收拍。等外圈再縮小一點。';
  if (shot.grade === 'block' && shot.offset < -60) return '球先到，拍子慢了一步。看到光圈收緊就出拍。';
  return '已接到球。試著把拍心稍微往' + shot.direction + '移，讓球落進甜區。';
}

export function weakestShot(shots) {
  const priority = { miss: 3, block: 2, good: 1, perfect: 0 };
  return shots.reduce((worst, shot) => priority[shot.grade] > priority[worst.grade]
    || (priority[shot.grade] === priority[worst.grade] && shot.nearest.distance > worst.nearest.distance)
    ? shot : worst);
}

// Repeat the measured incoming flight without re-rolling the opponent's aim.
export function focusLesson(shot) {
  const launch = shot.launch;
  return Array.from({ length: 6 }, () => ({ ...launch }));
}

export function describeTiming(shot) {
  return shot.offset == null ? '未揮拍' : timingLabel(shot.offset);
}
