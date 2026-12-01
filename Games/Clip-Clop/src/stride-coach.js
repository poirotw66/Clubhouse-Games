/** Observe real hoof contacts. Coaching never writes to the horse or its inputs. */
export const HOOF_KEYS = ['KeyQ', 'KeyW', 'KeyO', 'KeyP'];
const PAIR_A = 0b1001;
const PAIR_B = 0b0110;
const CONTACT_WINDOW = 0.18;
const MIN_BEAT_INTERVAL = 0.16;
const MAX_BEAT_INTERVAL = 0.85;

export function hoofMask(held) {
  return HOOF_KEYS.reduce((mask, key, leg) => held[key] ? mask | 1 << leg : mask, 0);
}

export class StrideCoach {
  constructor() { this.reset(); }

  reset() {
    this.pending = { A: null, B: null };
    this.lastPair = null;
    this.lastAt = -Infinity;
    this.nextPair = 'A';
    this.streak = 0;
    this.bestStreak = 0;
    this.beats = 0;
    this.maxDistance = 0;
    this.drills = [false, false, false];
    this.inputPair = '';
    this.inputSince = 0;
    this.guideFreeStreak = 0;
    this.guideFreeComplete = false;
    this.resetTrace();
  }

  resetTrace() {
    this.landings = [];
    this.inputs = [];
    this.traceStart = { time: 0, held: 0 };
    this.fallReview = null;
  }

  breakStride() {
    this.pending = { A: null, B: null };
    this.lastPair = null;
    this.lastAt = -Infinity;
    this.nextPair = 'A';
    this.streak = 0;
    this.inputPair = '';
    this.guideFreeStreak = 0;
  }

  resetGuideChallenge() {
    this.guideFreeStreak = 0;
    this.guideFreeComplete = false;
  }

  recordUnguidedBeat(beat) {
    this.guideFreeStreak = beat.alternated ? this.guideFreeStreak + 1 : 1;
    if (this.guideFreeStreak >= 3) this.guideFreeComplete = true;
  }

  recordInput(time, held) {
    const previous = this.inputs.at(-1) ?? this.traceStart;
    if (previous.held === held) return;
    const pressed = held & ~previous.held;
    const released = previous.held & ~held;
    const sameEdge = previous.time === time && (pressed && !released && previous.pressed && !previous.released
      || released && !pressed && previous.released && !previous.pressed);
    if (sameEdge) {
      previous.held = held;
      previous.pressed |= pressed;
      previous.released |= released;
    } else {
      this.inputs.push({ time, held, pressed, released });
    }
  }

  recordContact(leg, time, beat) {
    const legBit = 1 << leg;
    const diagonal = PAIR_A & legBit ? PAIR_A : PAIR_B;
    let landing = this.landings.at(-1);
    const joinsLanding = landing && (time === landing.end || (
      !(landing.mask & ~diagonal) && !(landing.mask & legBit) && time - landing.start <= CONTACT_WINDOW
    ));
    if (!joinsLanding) {
      landing = { start: time, end: time, mask: 0, contacts: [], beat: null };
      this.landings.push(landing);
      if (this.landings.length > 2) {
        const discarded = this.landings.shift();
        // Preserve the held keys entering the first retained window.
        let count = 0;
        while (count < this.inputs.length && this.inputs[count].time < discarded.end) count++;
        this.traceStart = { time: discarded.end, held: this.inputs[count - 1]?.held ?? this.traceStart.held };
        this.inputs.splice(0, count);
      }
    }
    landing.end = time;
    landing.mask |= legBit;
    const contact = landing.contacts.at(-1);
    if (contact?.time === time) contact.mask |= legBit;
    else landing.contacts.push({ time, mask: legBit });
    if (beat) landing.beat = beat;
  }

  captureFall(time) {
    let start = this.traceStart.time;
    let held = this.traceStart.held;
    const landings = this.landings.length ? this.landings : [null];
    this.fallReview = landings.map((landing, index) => {
      const end = index === landings.length - 1 ? time : landing.end;
      const inputs = this.inputs.filter(event => event.time >= start
        && (index === landings.length - 1 ? event.time <= end : event.time < end))
        .map(event => ({ ...event }));
      const excerpt = { landing, start, end, held, inputs };
      held = inputs.at(-1)?.held ?? held;
      start = end;
      return excerpt;
    });
    this.breakStride();
  }

  beginRecovery(time, held) {
    this.resetTrace();
    this.traceStart = { time, held };
  }

  advance(time, distance) {
    this.maxDistance = Math.max(this.maxDistance, distance);
    if (time - this.lastAt > MAX_BEAT_INTERVAL) {
      this.streak = 0;
      this.guideFreeStreak = 0;
    }
    if (this.bestStreak >= 2 && this.maxDistance >= 0.15) this.drills[0] = true;
    if (this.drills[0] && this.bestStreak >= 6) this.drills[1] = true;
    if (this.drills[1] && this.maxDistance >= 5) this.drills[2] = true;
  }

  recordStep(leg, time, distance) {
    if (!Number.isInteger(leg) || leg < 0 || leg > 3) return null;
    this.advance(time, distance);
    const pair = PAIR_A & 1 << leg ? 'A' : 'B';
    let pending = this.pending[pair];
    // A diagonal's two hooves land up to 140 ms apart in the real simulation.
    // Widely separated contacts or repeated taps of one hoof cannot form a beat.
    if (!pending || time - pending.time > CONTACT_WINDOW) pending = { mask: 0, time };
    pending.mask |= 1 << leg;
    this.pending[pair] = pending;
    if (pending.mask !== (pair === 'A' ? PAIR_A : PAIR_B)) {
      this.recordContact(leg, time, null);
      return null;
    }
    this.pending[pair] = null;
    const interval = time - this.lastAt;
    // Four-hoof landings and bounce chatter are one impact, not a clean alternation.
    if (interval < MIN_BEAT_INTERVAL) {
      this.recordContact(leg, time, null);
      return null;
    }
    const result = !this.lastPair ? 'first'
      : this.lastPair === pair ? 'repeat'
      : interval > MAX_BEAT_INTERVAL ? 'late' : 'alternate';
    const alternated = result === 'alternate';
    this.streak = alternated ? this.streak + 1 : 1;
    this.lastPair = pair;
    this.lastAt = time;
    this.nextPair = pair === 'A' ? 'B' : 'A';
    this.bestStreak = Math.max(this.bestStreak, this.streak);
    this.beats++;
    this.advance(time, distance);
    const beat = { pair, streak: this.streak, beats: this.beats, result, alternated };
    this.recordContact(leg, time, beat);
    return beat;
  }

  cue(held, time) {
    const keys = HOOF_KEYS.filter(key => held[key]);
    const pair = keys.length === 2 && held.KeyQ && held.KeyP ? 'A'
      : keys.length === 2 && held.KeyW && held.KeyO ? 'B' : '';
    if (pair !== this.inputPair) { this.inputPair = pair; this.inputSince = time; }
    if (keys.length >= 3) return { key: 'coach_release_all', pair: '', fill: 1, tone: 'warn' };
    if (keys.length === 2 && !pair) return { key: 'coach_diagonal', pair: '', fill: 0, tone: 'warn' };
    if (keys.length === 1) return { key: 'coach_add_partner', pair: keys[0] === 'KeyQ' || keys[0] === 'KeyP' ? 'A' : 'B', fill: 0, tone: 'neutral' };
    if (pair) {
      const fill = Math.min(1, (time - this.inputSince) / 0.24);
      return { key: fill < 1 ? 'coach_lift' : 'coach_release', pair, fill, tone: fill < 1 ? 'neutral' : 'ready' };
    }
    return { key: 'coach_next', pair: this.nextPair, fill: 0, tone: 'neutral' };
  }
}

export function mountStrideCoach({ tr, onRace }) {
  const element = document.getElementById('strideCoach');
  const title = document.getElementById('coachTitle');
  const cue = document.getElementById('coachCue');
  const streak = document.getElementById('coachStreak');
  const fill = document.getElementById('coachHoldFill');
  const guidance = document.getElementById('coachGuidance');
  const unguided = document.getElementById('coachUnguided');
  const unguidedScore = document.getElementById('coachUnguidedScore');
  const practice = document.getElementById('coachPractice');
  const drillTitle = document.getElementById('coachDrillTitle');
  const drillValue = document.getElementById('coachDrillValue');
  const drillStatus = document.getElementById('coachDrillStatus');
  const raceButton = document.getElementById('coachRaceBtn');
  const setText = (node, value) => { if (node.textContent !== value) node.textContent = value; };
  raceButton.addEventListener('click', onRace);
  return (model, game, held) => {
    const visible = game.state === 'run' && game.countdown <= 0 && !game.fallPose;
    element.classList.toggle('hidden', !visible);
    if (!visible) return;
    const guided = game.rhythmGuide;
    guidance.classList.toggle('hidden', !guided);
    unguided.classList.toggle('hidden', guided);
    element.dataset.beats = String(model.beats);
    element.dataset.streak = String(model.streak);
    element.dataset.unguided = String(model.guideFreeComplete);
    setText(title, tr(game.practice ? 'coach_practice' : 'coach_title'));
    if (guided) {
      const current = model.cue(held, game.elapsed);
      const pairText = current.pair === 'A' ? 'Q + P' : 'W + O';
      element.dataset.tone = current.tone;
      element.dataset.pulse = String(model.beats % 2);
      setText(cue, tr(current.key, { pair: pairText }));
      setText(streak, tr('coach_clean', { n: model.streak }));
      const width = `${Math.round(current.fill * 100)}%`;
      if (fill.style.width !== width) fill.style.width = width;
    } else {
      delete element.dataset.tone;
      delete element.dataset.pulse;
      setText(streak, '');
      setText(unguidedScore, model.guideFreeComplete ? tr('coach_unguided_done') : `${model.guideFreeStreak} / 3`);
    }
    practice.classList.toggle('hidden', !game.practice);
    if (!game.practice) return;
    const completed = model.drills.filter(Boolean).length;
    element.dataset.drills = String(completed);
    setText(drillStatus, tr('coach_progress').replace('{n}', String(completed)));
    setText(drillTitle, tr(`coach_drill_${completed}`));
    const value = completed === 0 ? `${Math.min(2, model.bestStreak)} / 2`
      : completed === 1 ? `${Math.min(6, model.bestStreak)} / 6`
      : completed === 2 ? `${Math.min(5, model.maxDistance).toFixed(1)} / 5 m` : '✓';
    setText(drillValue, value);
    raceButton.classList.toggle('hidden', completed < 3);
    setText(raceButton, tr('coach_race'));
    element.querySelectorAll('[data-coach-drill]').forEach(node => {
      node.classList.toggle('done', model.drills[Number(node.dataset.coachDrill)]);
    });
  };
}

function keysForMask(mask) {
  return HOOF_KEYS.filter((key, leg) => mask & 1 << leg).map(key => key.slice(-1)).join(' + ');
}

function landingResult(landing) {
  if (!landing) return 'empty';
  if (landing.mask === (PAIR_A | PAIR_B)) return 'crowded';
  if (landing.beat) return landing.beat.result;
  const diagonalLanded = (landing.mask & PAIR_A) === PAIR_A || (landing.mask & PAIR_B) === PAIR_B;
  return diagonalLanded ? 'crowded' : 'partial';
}

function textElement(tag, content, className) {
  const element = document.createElement(tag);
  element.textContent = content;
  if (className) element.className = className;
  return element;
}

function hoofIcon(mask) {
  const icon = document.createElement('span');
  icon.className = 'hoof-diagram';
  icon.setAttribute('aria-hidden', 'true');
  // Front hooves across the top, hind hooves across the bottom, as viewed by the rider.
  for (const leg of [2, 3, 0, 1]) {
    const hoof = document.createElement('i');
    if (mask & 1 << leg) hoof.className = 'contact';
    icon.append(hoof);
  }
  return icon;
}

export function mountFallReview({ tr, onRecover, onRetry }) {
  const byId = id => document.getElementById(id);
  const section = byId('fallReview');
  const title = byId('fallReviewTitle');
  const recover = byId('fallPrompt');
  const retry = byId('retryFromStart');
  const diagnosis = byId('fallDiagnosis');
  const headings = ['reviewStepOne', 'reviewStepTwo'].map(byId);
  const inputCells = ['reviewInputOne', 'reviewInputTwo'].map(byId);
  const contactCells = ['reviewContactOne', 'reviewContactTwo'].map(byId);
  const missed = new Set(['empty', 'crowded', 'repeat', 'late', 'partial']);
  let lastReview = null;
  let lastLanguage = '';

  recover.addEventListener('click', onRecover);
  retry.addEventListener('click', onRetry);

  function renderTrace(review) {
    const fallAt = review.at(-1).end;
    const relativeTime = time => `${(time - fallAt).toFixed(2)} s`;
    let latestIssue = null;
    for (let index = 0; index < headings.length; index++) {
      const trace = review[index];
      const landing = trace?.landing;
      const heading = tr('review_step', { n: index + 1 });
      const outcome = landingResult(landing);
      if (landing && missed.has(outcome)) latestIssue = heading;
      headings[index].textContent = heading;
      if (landing) headings[index].append(textElement('span', relativeTime(landing.end), 'review-timestamp'));
      const inputs = inputCells[index];
      const contacts = contactCells[index];
      inputs.replaceChildren();
      contacts.replaceChildren();
      contacts.dataset.outcome = trace ? outcome : '';
      if (!trace) {
        inputs.textContent = '—';
        contacts.textContent = '—';
        continue;
      }

      const inputList = document.createElement('ul');
      if (trace.held) inputList.append(textElement('li', tr('review_held', { keys: keysForMask(trace.held) })));
      for (const { time, pressed, released } of trace.inputs) {
        for (const [key, mask] of [['review_release', released], ['review_press', pressed]]) {
          if (!mask) continue;
          const row = textElement('li', tr(key, { keys: keysForMask(mask) }));
          row.append(textElement('span', relativeTime(time), 'review-timestamp'));
          inputList.append(row);
        }
      }
      inputs.append(inputList.children.length ? inputList : textElement('p', tr('review_no_input')));

      if (landing) {
        const hoofList = document.createElement('ul');
        const keys = textElement('strong', keysForMask(landing.mask), 'review-hooves');
        keys.prepend(hoofIcon(landing.mask));
        contacts.append(keys);
        for (const { mask, time } of landing.contacts) {
          if (landing.contacts.length > 1) {
            const row = textElement('li', keysForMask(mask));
            row.append(textElement('span', relativeTime(time), 'review-timestamp'));
            hoofList.append(row);
          }
        }
        contacts.append(hoofList);
      }
      contacts.append(textElement('p', tr(`review_${outcome}`), 'review-outcome'));
    }
    diagnosis.textContent = latestIssue ? tr('review_issue', { step: latestIssue })
      : tr(review.length > 1 ? 'review_after' : review[0].landing ? 'review_only_one' : 'review_empty');
  }

  return (review, game) => {
    const visible = !!review && game.state === 'fallen' && game.fallPose.rise <= 0;
    const opening = visible && section.classList.contains('hidden');
    section.classList.toggle('hidden', !visible);
    if (!visible) return;
    byId('fallReviewClock').classList.toggle('hidden', game.practice);
    const language = document.documentElement.lang;
    if (lastReview !== review || lastLanguage !== language) {
      renderTrace(review);
      lastReview = review;
      lastLanguage = language;
    }
    const pose = game.fallPose;
    const label = tr(pose.wantsRise ? 'coach_queued' : pose.landed ? 'fallen' : 'coach_tumble');
    if (recover.firstElementChild.textContent !== label) recover.firstElementChild.textContent = label;
    recover.setAttribute('aria-disabled', String(!!pose.wantsRise));
    if (opening) title.focus({ preventScroll: true });
  };
}
