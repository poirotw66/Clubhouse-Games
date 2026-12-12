// Charts share the same navigable islands. Positions are world metres, north is -Z.
export const ISLANDS = [
  { x: -99, z: -13, radius: 22, kind: 'pine' },
  { x: 11, z: -124, radius: 21, kind: 'spire' },
  { x: 106, z: -23, radius: 23, kind: 'light' },
  { x: 0, z: -17, radius: 13, kind: 'light' },
  { x: -67, z: 75, radius: 17, kind: 'spire' },
  { x: 75, z: 65, radius: 16, kind: 'pine' },
];
const west = [-51, -10, '松林岬'];
const north = [10, -79, '雙峰礁'];
const east = [55, -16, '赤燈塔'];
const start = [0, 53, '出港'];
const finish = [0, 53, '返港'];
export const VOYAGES = [
  { name: '松林巡遊', id: 'pine', route: [west, north, east], current: .55,
    note: '往西北，沿松林岬順時針航行。', from: .1, width: 16 },
  { name: '逆潮燈塔', id: 'lantern', route: [east, north, west], current: 1.45,
    note: '向東逆繞，提早轉舵抵消側流。', from: -.28, width: 14 },
  { name: '雙峰海峽', id: 'strait', route: [west, [-31,-54,'西礁口'], north, [49,-49,'東礁口'], east], current: 2.1,
    note: '穿越兩道窄門，避開礁岩與急流。', from: .34, width: 10 },
];

export function makeVoyage(route) {
  const stops = [start, ...route.route, finish];
  return {
    id: route.id, name: route.name, current: route.current,
    start: { x: 0, z: 98, heading: Math.PI },
    wind: { baseFrom: route.from, baseSpeed: 7.2, shiftAmp: .19, shiftRate: .14,
      gustAmp: 1.5, gustRate: .21, stepPeriod: 15, stepAmp: .18 },
    gates: stops.map(([x, z, name], id) => {
      const [px, pz] = stops[id - 1] || [0, 98];
      const isFinish = id === stops.length - 1;
      return { x, z, id, name, kind: 'gate', isStart: !id, isFinish,
        halfWidth: isFinish || !id ? 17 : route.width,
        facing: isFinish ? 0 : Math.atan2(x - px, z - pz) };
    }),
  };
}

export function tideAt(route, elapsed) {
  const phase = elapsed * .22 + route.current;
  const east = Math.sin(phase) * route.current;
  return { east, swell: .74 + route.current * (.27 + .16 * Math.sin(phase - .9)) };
}

export function carryBoat(boat, current, dt) {
  boat.x += current.east * dt;
  for (const island of ISLANDS) {
    const dx = boat.x - island.x;
    const dz = boat.z - island.z;
    const dist = Math.hypot(dx, dz);
    const safe = island.radius + 1.5;
    if (dist >= safe) continue;
    // Keep enough headway to steer clear, but do not allow shortcuts across land.
    boat.x = island.x + (dist ? dx / dist : 1) * safe;
    boat.z = island.z + (dist ? dz / dist : 0) * safe;
    boat.surge *= Math.exp(-3.4 * dt);
    return true;
  }
  return false;
}

export const LOG_KEY = 'clubhouse:sailing:voyages:v1';
export function readLog(raw) {
  let entries;
  try { entries = JSON.parse(raw); } catch { return {}; }
  const log = {};
  for (const route of VOYAGES) {
    for (const helm of ['easy', 'pro']) {
      const key = route.id + '-' + helm;
      const saved = entries?.[key];
      if (Number.isFinite(saved?.time) && saved.time >= 0 &&
        Number.isInteger(saved.stars) && saved.stars > 0 && saved.stars <= 3) {
        log[key] = {time: saved.time, stars: saved.stars};
      }
    }
  }
  return log;
}

export function logVoyage(previous, time, grounded, perfect) {
  const stars = 1 + Number(!grounded) + Number(perfect >= 2);
  return { stars, record: {time: Math.min(previous?.time ?? Infinity, time), stars: Math.max(previous?.stars ?? 0, stars)} };
}
