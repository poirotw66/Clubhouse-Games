import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
const sandbox = {};
vm.runInNewContext(fs.readFileSync(new URL('../flight-coach.js', import.meta.url), 'utf8'), sandbox);
const { analyse, tiltOf, limits, targetLimits } = sandbox.WallFlipFlight;

test('road orientation follows the track instead of the uninitialized airborne roll', () => {
  const {orientation}=sandbox.WallFlipFlight;
  assert.equal(orientation({mode:'road',th:0,roll:Math.PI,pitch:0}).tilt,0);
  assert.equal(orientation({mode:'road',th:Math.PI/2,roll:Math.PI,pitch:0}).pitch,Math.PI/2);
  assert.equal(orientation({mode:'air',th:0,roll:Math.PI,pitch:0}).tilt,Math.PI);
});

test('wheels-down angle preserves full-turn parity and includes 3D pitch', () => {
  for (const angle of [0, Math.PI * 2, -Math.PI * 4]) assert.ok(tiltOf(angle) < 1e-8);
  assert.ok(Math.abs(tiltOf(Math.PI) - Math.PI) < 1e-8);
  assert.equal(tiltOf(0, -0.7), 0.7);
});
test('stage coaching responds to actual motion and the overhang', () => {
  const road = Object.freeze({mode:'road',u:-10,th:0,air:100});
  assert.equal(analyse(road).action,'drive');
  assert.equal(analyse({...road,u:1,th:0.5}).action,'prepare');
  assert.equal(analyse({...road,u:20,th:2}).action,'stick');
  assert.equal(analyse({mode:'air',vy:2,tilt:0,rw:0,air:80}).stage,'climb');
  assert.equal(analyse({mode:'air',vy:-2,tilt:0,rw:0,air:80}).stage,'descent');
  assert.equal(analyse({mode:'air',vy:-8,tilt:Math.PI,rw:0,air:80}).action,'level', 'Never advise inverted braking');
});
test('landing envelope uses original physical thresholds; no probability or auto control', () => {
  const air = Object.freeze({mode:'air',vy:-limits.descent,tilt:limits.tilt,rw:-limits.spin,air:50});
  const state = analyse(air);
  assert.equal(state.aligned,true);assert.equal(state.slow,true);assert.equal(state.settled,true);
  assert.equal(analyse({...air,tilt:limits.tilt+0.001}).aligned,false);
  assert.equal(analyse({...air,vy:-limits.descent-0.001}).slow,false);
  assert.equal(analyse({...air,rw:limits.spin+0.001}).settled,false);
  assert.equal(analyse({...air,tilt:0,rw:0,vy:-8}).action,'brake');
  assert.equal(analyse({...air,air:0}).action,'empty');
  assert.equal(air.vy,-5);assert.equal(air.air,50);
});
test('Precision target zone recognizes tilt <= 6.25 deg and descent <= 6 km/h', () => {
  assert.ok(targetLimits.tilt < limits.tilt);
  assert.ok(targetLimits.descent < limits.descent);

  const inTarget = analyse({ mode: 'air', vy: -1.5, tilt: 5 * Math.PI / 180, rw: 1.0, air: 50 });
  assert.equal(inTarget.targetAligned, true);
  assert.equal(inTarget.targetSlow, true);
  assert.equal(inTarget.targetZone, true);

  const outsideTilt = analyse({ mode: 'air', vy: -1.5, tilt: 7 * Math.PI / 180, rw: 1.0, air: 50 });
  assert.equal(outsideTilt.aligned, true, 'Still within safe envelope');
  assert.equal(outsideTilt.targetAligned, false, 'Exceeds precision tilt');
  assert.equal(outsideTilt.targetZone, false);

  const outsideDescent = analyse({ mode: 'air', vy: -2.5, tilt: 5 * Math.PI / 180, rw: 1.0, air: 50 });
  assert.equal(outsideDescent.slow, true, 'Still within safe envelope');
  assert.equal(outsideDescent.targetSlow, false, 'Exceeds precision descent');
  assert.equal(outsideDescent.targetZone, false);
});

test('skyline needs sustained inversion then recovery at altitude, and a safe landing', () => {
  const line = sandbox.WallFlipFlight.createSkyline();
  line.sample(1, 20, 1, 0);
  line.sample(1, 7, -1, 0);
  assert.equal(line.stage, 0);
  line.sample(0.25, 18, -1, 0);
  line.sample(0.01, 18, 0, 0);
  line.sample(0.1, 18, -1, 0);
  assert.equal(line.stage, 0);
  line.sample(0.25, 18, -1, 0);
  line.sample(0.3, 18, 1, 3);
  line.sample(0.3, 7, 1, 0);
  assert.equal(line.stage, 1);
  line.sample(0.25, 8, 1, 0);
  assert.equal(line.stage, 2);
  assert.equal(line.settle({win:false}), 0);
  assert.equal(line.settle({win:true, soft:30, level:20}), 0);
  assert.equal(sandbox.WallFlipFlight.createSkyline().settle({win:true, soft:30, level:20}), 0);
});

test('a real controlled flight can complete the skyline chain without changing physics', () => {
  const env = {};
  vm.runInNewContext(fs.readFileSync(new URL('../simulation.js', import.meta.url), 'utf8'), env);
  const {createSim, scoreOf} = env.WallFlipSimulation;
  const line = sandbox.WallFlipFlight.createSkyline();
  const sim = createSim({onFlight:(...sample) => line.sample(...sample)});
  const baseline = createSim();
  const st = sim.state;
  for (let i = 0; i < 6000 && ['road','air'].includes(st.mode); i++) {
    const controls = {drive:st.mode==='road', suck:st.mode==='road' && st.u>0, left:false, right:false};
    if (st.mode==='air' && st.airTime >= 0.4) {
      const error = st.roll + st.rw / 7 - 2*Math.PI;
      if (Math.abs(error) > 0.015) {
        controls.left = error < 0 && st.air > 2;
        controls.right = error > 0 && st.air > 2;
      } else if (st.vy < -Math.max(0.3, Math.min(8, (st.y - 0.7) * 1.1)) && st.air > 1) {
        controls.left = controls.right = true;
      }
    }
    sim.step(1/240, controls);
    baseline.step(1/240, controls);
  }
  assert.equal(st.mode,'landed');
  assert.deepEqual(st.land, baseline.state.land);
  const score = scoreOf(st.land);
  assert.equal(line.settle({win:true, ...score}), 50+score.soft+score.level);
  assert.equal(line.stage, 3);
});

test('touch coach highlights actual 2D and 3D control IDs and never suggests inverted braking', () => {
  const {touchCue} = sandbox.WallFlipFlight;
  assert.deepEqual([...touchCue('drive')], ['drive']);
  assert.deepEqual([...touchCue('stick')], ['drive', 'stick', 'suck']);
  assert.deepEqual([...touchCue('level')], ['left', 'right']);
  assert.deepEqual([...touchCue('brake')], ['brake']);
  assert.deepEqual([...touchCue('hold')], []);
});
