import { NO_GO } from './sailing.js';
import { gatePosts } from './marks.js';

export const PRACTICE_WINDS = {
  east: { label: '右偏風', degrees: 12 },
  west: { label: '左偏風', degrees: -12 },
};

export function createBeatPractice(windId) {
  return {
    id: 'beat-practice',
    name: PRACTICE_WINDS[windId].label,
    start: { x: 0, z: 0, heading: 0, surge: 3.5 },
    gates: [{ id: 0, name: '迎風終點門', x: 0, z: 48, facing: 0, halfWidth: 10 }],
    wind: {
      baseFrom: PRACTICE_WINDS[windId].degrees * Math.PI / 180,
      baseSpeed: 8,
      shiftAmp: 0,
      gustAmp: 0,
      stepPeriod: 0,
    },
  };
}

export function speedTowardGate(boat, gate) {
  const dx = gate.x - boat.x;
  const dz = gate.z - boat.z;
  const distance = Math.hypot(dx, dz);
  return distance > 0 ? (boat.vx * dx + boat.vz * dz) / distance : 0;
}

export function createPracticeTrack(boat) {
  const points = [];
  let lastSample = -Infinity;
  let sampleInterval = 0.2;
  let timeInIrons = 0;
  let stallPeak = null;
  let speedLoss = 0;
  let wasInIrons = false;

  function record(boat, time, dt, force = false) {
    const inIrons = Math.abs(boat.awa) < NO_GO;
    if (inIrons) {
      timeInIrons += dt;
      stallPeak = Math.max(stallPeak ?? 0, boat.speed);
      speedLoss = Math.max(speedLoss, stallPeak - boat.speed);
    } else {
      stallPeak = null;
    }
    if (force || time - lastSample >= sampleInterval || inIrons !== wasInIrons) {
      points.push({ x: boat.x, z: boat.z, inIrons });
      lastSample = time;
      if (points.length > 2048) {
        let write = 1;
        for (let read = 2; read < points.length; read += 2) points[write++] = points[read];
        points.length = write;
        sampleInterval *= 2;
      }
    }
    wasInIrons = inIrons;
  }

  record(boat, 0, 0, true);
  return {
    record,
    finish(boat, time) {
      record(boat, time, 0, true);
      return { points, time, timeInIrons, speedLoss };
    },
  };
}

export function drawPracticeChart(canvas, course, { boat, runs = [] } = {}) {
  const ctx = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  const [gate] = course.gates;
  const { left, right } = gatePosts(gate);
  const start = course.start;
  const points = [start, left, right];
  if (boat) points.push(boat);
  let minX = -27;
  let maxX = 27;
  let minZ = -6;
  let maxZ = gate.z + 5;
  function include(p) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z);
    maxZ = Math.max(maxZ, p.z);
  }
  for (const p of points) include(p);
  for (const run of runs) for (const p of run.points) include(p);
  const scale = Math.min((w - 70) / (maxX - minX), (h - 55) / (maxZ - minZ));
  const x = (p) => w / 2 + (p.x - (minX + maxX) / 2) * scale;
  const y = (p) => h / 2 - (p.z - (minZ + maxZ) / 2) * scale;

  function line(a, b, color, width, dash = []) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(x(a), y(a));
    ctx.lineTo(x(b), y(b));
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function dot(p, color, radius) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x(p), y(p), radius, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#0b2a3a';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#1d4251';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = w / 2 % 24; i < w; i += 24) { ctx.moveTo(i, 0); ctx.lineTo(i, h); }
  for (let i = h / 2 % 24; i < h; i += 24) { ctx.moveTo(0, i); ctx.lineTo(w, i); }
  ctx.stroke();
  ctx.font = '600 15px sans-serif';
  ctx.fillStyle = '#d2e9eb';
  ctx.textAlign = 'center';
  ctx.fillText('起點', x(start), y(start) + 21);
  ctx.fillText('終點', x(gate), y(gate) - 13);
  dot(start, '#d2e9eb', 4);
  line(left, right, '#d2e9eb', 2);
  dot(left, '#87e9d9', 4);
  dot(right, '#87e9d9', 4);

  runs.forEach(({ points }, i) => {
    const previous = i < runs.length - 1;
    const color = previous ? '#ffd087' : '#75dfd0';
    for (let j = 1; j < points.length; j++) {
      const a = points[j - 1];
      const b = points[j];
      line(a, b, color, previous ? 4 : 3);
      if (a.inIrons) dot(a, '#ff8883', 2.4);
    }
  });

  if (boat) {
    ctx.save();
    ctx.translate(x(boat), y(boat));
    ctx.rotate(boat.heading);
    ctx.fillStyle = '#fff9df';
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6, 6);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(w - 27, 29);
  ctx.rotate(course.wind.baseFrom);
  ctx.strokeStyle = '#ffbd80';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -12);
  ctx.lineTo(0, 10);
  ctx.lineTo(-4, 4);
  ctx.moveTo(0, 10);
  ctx.lineTo(4, 4);
  ctx.stroke();
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffbd80';
  ctx.fillText('風', w - 27, 58);
}
