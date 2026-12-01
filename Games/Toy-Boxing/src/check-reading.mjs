import assert from 'node:assert/strict';
import { nextCue, playExchange, selectReplay } from './readingPractice.ts';

const history = [];
const roles = [];
for (let i = 0; i < 8; i++) {
  const cue = nextCue(history, () => 0);
  roles.push(cue.role);
  const same = playExchange(cue, cue.height, 1);
  const different = playExchange(cue, cue.height === 'high' ? 'low' : 'high', 1);
  assert.ok(same.damage < different.damage);
  assert.equal(same.success, cue.role === 'defend');
  assert.equal(different.success, cue.role === 'attack');
  history.push(i === 0 ? different : same);
  if (i === 0) assert.equal(nextCue(history, () => 0).height, different.choice, 'champ guards last opening');
}
assert.equal(nextCue([], () => 0).height, 'high');
assert.equal(nextCue([], () => 1).height, 'low');
assert.notDeepEqual(roles.slice(0, 4), roles.slice(4));
assert.equal(roles.filter(role => role === 'defend').length, 4);
assert.equal(selectReplay(history.slice(0, 4)), history[1]);
assert.equal(selectReplay([history[0]]), history[0]);
console.log('Reading ring: randomized cue, habit memory, guard damage, role transfer and actual replay verified.');
