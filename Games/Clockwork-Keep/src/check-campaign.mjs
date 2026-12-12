import assert from 'node:assert/strict';
import { campaignState, step, placeTower, upgradeTower, startNextWave, overlapOffer } from './game/engine.ts';
import { chapters, readLedger, starCount, unlocked, coupling } from './game/campaign.ts';

assert.deepEqual(readLedger('[4,-1,1,2,3,"1"]'), [0,0,1,2,3,0]);
assert.equal(unlocked(5,readLedger(null)),false);
assert.equal(unlocked(5,readLedger('[1,0,2,0,2]')),true);
assert.equal(unlocked(3,readLedger('[1,0,2,0,2]')),false);

// Legal openings, paid upgrades and ordinary simulation only. Both paths are perfectible.
const pilots = [
  ['pierce',[["mortar",5,5],["mortar",7,3],["mortar",7,4]]],
  ['pierce',[["coil",9,4],["mortar",5,3],["mortar",8,4],["coil",7,3]]],
  ['pierce',[["coil",5,3],["mortar",5,5],["mortar",9,2],["crossbow",1,3]]],
  ['haste',[["coil",7,4],["mortar",10,5],["mortar",8,4],["mortar",10,4],["crossbow",3,3]]],
  ['pierce',[["coil",10,4],["mortar",9,4],["coil",9,5],["mortar",6,3],["mortar",9,3]]],
  ['pierce',[["crossbow",9,4],["mortar",10,4],["mortar",9,5],["coil",2,2],["coil",10,3],["crossbow",8,2],["crossbow",5,5]]],
];
assert.equal(pilots.length, chapters.length);
for (const [chapter,[drive,opening]] of pilots.entries()) {
  let state = campaignState({chapter,drive});
  assert.equal(step(state,120),state);
  for(const [type,x,y] of opening) {
    const pick = placeTower(state,x,y,type);
    assert.ok(pick.ok);
    state = pick.state;
  }
  for(let n=0;n<3;n++) {
    for(const id of chapter===5 ? [1,1,2,2,3,3,4,4] : [1,2,3,4,5,1,2,3]) {
      state = upgradeTower(state,id,state.towers[id-1]?.level===1 ? 'a' : undefined).state;
    }
    state = startNextWave(state).state;
    assert.equal(overlapOffer(state).available,false);
    for(let i=0;i<4500 && state.phase==='wave';i++) state=step(state,1/60);
  }
  assert.equal(state.phase,'won');
  assert.equal(starCount(state),3);
}
const t = {type:'coil',x:1,y:1,level:2};
assert.equal(coupling(t,[{...t,x:2}],'haste'),0);
assert.equal(coupling(t,[{...t,x:2,type:'mortar'}],'pierce'),7);
console.log('Six midnight maps cleared with all 18 stars.');
