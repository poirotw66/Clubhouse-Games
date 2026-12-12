export const WEATHER = [
  {name: '細雨', color: '#78f3f0', wet: .38, tip: '直線加速，入彎前先收油'},
  {name: '暴雨', color: '#90b6ff', wet: 1, tip: '抓地力下降，提前小幅轉向'},
  {name: '放晴', color: '#ffd56f', wet: 0, tip: '出彎放開飄移，衝刺終點'},
];

export type Tire = 'rain' | 'slick';
export type Split = {seconds: number; offRoad: number; peak: number; boosts: number};
export type StormRun = {
  tire: Tire;
  splits: Split[];
  started: number;
  current: Split;
  previous: number[];
};

function emptySplit(): Split {
  return {seconds: 0, offRoad: 0, peak: 0, boosts: 0};
}

export function startStorm(tire: Tire = 'rain'): StormRun {
  return {tire, splits: [], started: 0, current: emptySplit(), previous: []};
}

export function roadCondition(run: StormRun) {
  const index = Math.min(2, run.splits.length);
  const weather = WEATHER[index];
  const wet = weather.wet;
  const rain = run.tire === 'rain';
  return {
    index, weather,
    grip: rain ? 1 - .12 * wet : 1 - .53 * wet,
    speed: rain ? .92 - .02 * wet : 1.06 - .19 * wet,
  };
}

// Bank each sector only once, even after reversing through the timing line.
export function sampleStorm(run: StormRun, fraction: number, elapsed: number,
  dt: number, speed: number, onRoad: boolean, boosted: boolean) {
  if (run.splits.length >= 3) return;
  const split = run.current;
  split.seconds = elapsed - run.started;
  if (!onRoad) split.offRoad += dt;
  split.peak = Math.max(split.peak, speed);
  if (boosted) split.boosts++;
  if (fraction * 3 >= run.splits.length + 1) {
    run.splits.push(split);
    run.current = emptySplit();
    run.started = elapsed;
  }
}

export function sectorCoach(split: Split, index: number) {
  if (split.offRoad >= .5) {
    return index === 1 ? '濕彎滑出，試試雨胎並提早收油。' : '進彎前短放油門，讓車身留在線內。';
  }
  if (!split.boosts) return '路線穩定。下次入彎時按住飄移，出彎放開蓄力。';
  return '守住路線又用上加速，試著晚一點收油。';
}

/** The lap record is separate. A sector record can be earned on any completed lap. */
export function readStormBests(key: string): {stars: number; times: number[]} {
  try {
    const data = JSON.parse(localStorage.getItem('brick-kart-racing:sectors:' + key) || 'null');
    if (Number.isInteger(data?.stars) && data.stars >= 0 && data.stars <= 3 &&
      Array.isArray(data.times) && data.times.length === 3 &&
      data.times.every((n: number) => Number.isFinite(n) && n > 0)) return data;
  } catch { /* Read-only session. */ }
  return {stars:0, times:[]};
}

export function saveStormBests(key: string, run: StormRun) {
  if (run.splits.length !== 3) return;
  const past = readStormBests(key);
  const stars = Math.max(past.stars, run.splits.filter(s => s.offRoad < .5).length);
  const times = run.splits.map((s,i) => Math.min(s.seconds, past.times[i] ?? Infinity));
  try {
    localStorage.setItem('brick-kart-racing:sectors:' + key, JSON.stringify({stars,times}));
  } catch { /* The result remains available without persistence. */ }
}
