// Five fences are spaced unevenly so the rider must read the approach, not a timer.
export const CLASSIC_FENCES = Object.freeze([22, 32, 42]);
export const SUNSET_FENCES = Object.freeze([12, 20, 27, 38, 45]);

export function cupResult(hurdles, finished) {
  const marks = hurdles.map(h => h.hit ? 'hit' : h.cleared ? h.grade || 'clear' : 'pending');
  const perfect = marks.filter(mark => mark === 'perfect').length;
  const clean = marks.filter(mark => mark === 'perfect' || mark === 'great' || mark === 'clear').length;
  const points = clean * 60 + perfect * 40;
  const medal = !finished ? 0 : clean !== SUNSET_FENCES.length ? 1 : perfect < 3 ? 2 : 3;
  return { marks, perfect, clean, points, medal };
}

export function cupBest(previous, result, seconds) {
  if (!result.medal) return previous;
  const time = Math.round(seconds * 100) / 100;
  // A complete clear always outranks a faster run with a broken fence.
  if (previous && (previous.medal > result.medal ||
    (previous.medal === result.medal && (previous.points > result.points ||
      (previous.points === result.points && previous.time <= time))))) return previous;
  return { medal:result.medal, points:result.points, time };
}

// Pair the last perfect jump with the actual finish. Avoid repeating overlapping frames.
export function cupReplay(frames, hurdles) {
  const jump = hurdles.findLast(h => h.grade === 'perfect');
  const split = jump?.frame;
  if (!Number.isInteger(split) || split < 18 || split + 42 > frames.length - 45) {
    return { frames: frames.slice(-105), cut:0 };
  }
  return { frames:[...frames.slice(split - 18, split + 42), ...frames.slice(-45)], cut:60 };
}

const copy = {
  zh: {
    title:'暮光五欄盃', brief:'五欄全過、三次完美，解鎖金翼騎師服',
    medals:['未完賽','銅盃','銀盃','金盃'], labels:{perfect:'完美',great:'順利',clear:'越過',hit:'撞欄',pending:'未到'},
    best:'最佳', gold:'金翼騎師服', goldWin:'金翼騎師服已解鎖，回主選單即可換裝。',
    points:'每欄 60 分，完美再加 40 分。', goal:'全過五欄並拿三次完美可得金盃。',
    tip:'距離欄架 1.2 至 2.8 公尺，按跨欄或空白鍵。', now:'現在跨欄', finish:'直衝終點',
    replay:'完美跨欄', sprint:'衝線回放', retry:'再跑五欄盃', newBest:'刷新五欄盃紀錄',
  },
  en: {
    title:'Sunset Cup', brief:'Solo · Clear all five with three perfect jumps to unlock gold silks',
    medals:['DNF','Bronze','Silver','Gold'], labels:{perfect:'Perfect',great:'Great',clear:'Clear',hit:'Hit',pending:'Missed'},
    best:'Best', gold:'Gold silks', goldWin:'Gold silks unlocked. Equip them in the paddock.',
    points:'60 per fence, +40 per perfect jump.', goal:'Clear all five with three perfect jumps for gold.',
    tip:'Tap JUMP or press Space 1.2–2.8 m before a fence.', now:'JUMP', finish:'Home stretch',
    replay:'Perfect jump', sprint:'Photo finish', retry:'Retry Sunset Cup', newBest:'Sunset Cup record',
  },
};

export function createCup({ store, language, tier }) {
  const $ = id => document.getElementById(id);
  const t = () => copy[language()];
  const key = () => 'cc_sunset_v1_' + tier();
  const records = new Map();
  let equipped = store.get('cc_sunset_silks', false) === true;
  function record(name = key()) {
    if (records.has(name)) return records.get(name);
    const r = store.get(name, null);
    return [1,2,3].includes(r?.medal) && Number.isFinite(r.points) && Number.isFinite(r.time) ? r : null;
  }
  const unlocked = () => ['arcade','classic'].some(id => record('cc_sunset_v1_' + id)?.medal === 3);
  let result = null, improved = false, previousCue = '';
  function refresh() {
    const w = t(), best = record();
    $('cupName').textContent = w.title;
    $('cupBrief').textContent = best ? w.best + ' · ' + w.medals[best.medal] + ' · ' + best.points + '/500 · ' + best.time.toFixed(2) + ' s' : w.brief;
    $('cupSilks').hidden = !unlocked();
    $('cupSilks').textContent = w.gold;
    $('cupSilks').setAttribute('aria-pressed', String(equipped && unlocked()));
    if (!result) return;
    $('rankIcon').textContent = ['—','🥉','🥈','🏆'][result.medal];
    $('rankText').textContent = w.title + ' · ' + w.medals[result.medal];
    $('retryBtn').textContent = w.retry;
    $('cupBreakdown').replaceChildren(...result.marks.map((mark,i) => {
      const item = document.createElement('li');
      item.className = mark;
      const distance = document.createElement('small');
      distance.textContent = SUNSET_FENCES[i] + ' m';
      item.append(distance, w.labels[mark]);
      return item;
    }));
    $('cupPoints').textContent = result.points + ' / 500' + (improved ? ' · ' + w.newBest : '');
    $('cupAdvice').textContent = w.points + ' ' + (result.medal === 3 ? w.goldWin : w.goal + ' ' + w.tip);
  }
  return {
    refresh,
    get name() { return t().title; },
    get summary() { return t().title + ' · ' + t().medals[result.medal] + ' · ' + result.points + '/500'; },
    get intro() { return t().tip; },
    get wearingGold() { return equipped && unlocked(); },
    toggle() {
      if (!unlocked()) return;
      equipped = !equipped;
      store.set('cc_sunset_silks', equipped);
      refresh();
    },
    begin(active) {
      result = null; improved = false; previousCue = '';
      $('cupReport').hidden = true;
      $('cupCue').hidden = !active;
      $('cupCue').textContent = '';
    },
    settle(hurdles, finished, seconds) {
      if (result) return;
      result = cupResult(hurdles, finished);
      const before = record();
      const next = cupBest(before, result, seconds);
      improved = before !== next;
      if (improved) {
        records.set(key(), next);
        store.set(key(), next);
      }
      $('cupCue').hidden = true;
    },
    show() { $('cupReport').hidden = false; refresh(); },
    replayLabel(perfect) { return perfect ? t().replay : t().sprint; },
    cue(next, x) {
      const distance = next ? next.x - x : 0;
      const perfect = next && distance >= 1.2 && distance <= 2.8;
      const label = next ? next.id + '/5 · ' + (perfect ? t().now : Math.ceil(distance) + ' m') : t().finish;
      if (previousCue === label) return;
      previousCue = label;
      $('cupCue').textContent = label;
      $('cupCue').classList.toggle('perfect', Boolean(perfect));
    },
  };
}
