import * as THREE from 'three';
import { GRADES, describeTiming, shotAdvice, weakestShot, focusLesson } from './lesson.js';
import { SMASH_DEFS } from './smashTypes.js';
import { IMPACT_Z, POS_GOOD, POS_PERFECT } from './timing.js';
import './studio.css';

export function createStudio(renderer, player, shuttle, train) {
  const el = id => document.getElementById('film-' + id);
  const modal = el('studio');
  const host = renderer.domElement.parentElement;
  let shots = [], selected, playing = false, time = 0, side = false, lastTime;
  let view, courtRatio;
  const sweetSpotVec = new THREE.Vector3();

  // Reuse the live WebGL context and geometry. Replay never writes back into the simulation.
  function buildView() {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x041216);
    scene.fog = new THREE.FogExp2(0x041216, 0.011);
    const camera = new THREE.PerspectiveCamera(49, 1, 0.1, 320);

    // Hawk-Eye tournament court reference floor + impact plane marker
    const courtFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 98),
      new THREE.MeshStandardMaterial({ color: 0x0f3b28, roughness: 0.9, metalness: 0.05 }),
    );
    courtFloor.rotation.x = -Math.PI / 2;
    courtFloor.position.set(0, -5.14, -38);
    scene.add(courtFloor);

    const grid = new THREE.GridHelper(220, 44, 0x38d9a9, 0x154a42);
    grid.position.y = -5.1;
    scene.add(grid);

    const impactPlaneLine = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 0.24),
      new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.65 }),
    );
    impactPlaneLine.rotation.x = -Math.PI / 2;
    impactPlaneLine.position.set(0, -5.06, IMPACT_Z);
    scene.add(impactPlaneLine);

    const light = new THREE.DirectionalLight(0xe6ffff, 3.2);
    light.position.set(4, 11, 6);
    scene.add(light, new THREE.HemisphereLight(0xd0fffa, 0x20525c, 2.1));

    const racket = player.clone();
    // Attach Hawk-Eye sweet-spot tolerance rings (Perfect = gold, Good = cyan) to the replay racket head
    const racketHead = racket.children[0]?.children[0];
    if (racketHead) {
      const perfectRing = new THREE.Mesh(
        new THREE.RingGeometry(POS_PERFECT - 0.09, POS_PERFECT + 0.07, 40),
        new THREE.MeshBasicMaterial({
          color: 0xffe566,
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      perfectRing.position.z = 0.06;
      const goodRing = new THREE.Mesh(
        new THREE.RingGeometry(POS_GOOD - 0.08, POS_GOOD + 0.06, 48),
        new THREE.MeshBasicMaterial({
          color: 0x00e5ff,
          transparent: true,
          opacity: 0.36,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      goodRing.position.z = 0.05;
      racketHead.add(perfectRing, goodRing);
    }

    const ball = new THREE.Group();
    for (const mesh of shuttle.children) ball.add(mesh.clone());
    ball.rotation.x = -Math.PI / 2;

    const path = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: 0xffd578 }),
    );
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 0.92, 40),
      new THREE.MeshBasicMaterial({ color: 0xffd578, side: THREE.DoubleSide }),
    );

    // 3D error vector connecting racket sweet spot to shuttlecock at closest pass
    const errLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineBasicMaterial({ color: 0xff4d79 }),
    );

    // Ghost trajectory breadcrumbs showing flight cadence (-120ms, -60ms, -25ms)
    const ghosts = [0.22, 0.36, 0.55].map(opacity => {
      const g = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity }),
      );
      g.visible = false;
      scene.add(g);
      return g;
    });

    scene.add(racket, ball, path, ring, errLine);
    return { scene, camera, racket, ball, path, ring, errLine, ghosts };
  }

  function resize() {
    if (!modal.open) return;
    // A paused replay needs a sharp still even after a slow rally or a rotation.
    const box = el('view');
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);
    renderer.setSize(box.clientWidth, box.clientHeight, false);
    view.camera.aspect = box.clientWidth / Math.max(box.clientHeight, 1);
    view.camera.updateProjectionMatrix();
    draw();
  }

  function draw() {
    const { scene, camera, racket, ball, ring, errLine } = view;
    const frames = selected.frames;
    const i = frames.findIndex(f => f.time >= time);
    const a = frames[Math.max(0, i - 1)];
    const b = frames[i < 0 ? frames.length - 1 : i];
    const t = a === b ? 0 : (time - a.time) / (b.time - a.time);
    const at = key => THREE.MathUtils.lerp(a[key], b[key], t);

    ball.position.set(at('x'), at('y'), at('z'));
    racket.position.set(at('rx'), at('ry'), at('rz'));
    racket.rotation.z = at('roll');
    racket.children[0].rotation.x = at('tilt');
    racket.children[0].children[0].rotation.z = selected.hand === 'left' ? -Math.PI / 2 : Math.PI / 2;
    racket.updateMatrixWorld(true);

    // Update 3D error laser connecting live racket sweet spot to current shuttle position near contact
    const head = racket.children[0]?.children[0];
    if (head) {
      head.getWorldPosition(sweetSpotVec);
      const nearEnd = selected.nearest.time - time < 0.08;
      errLine.visible = nearEnd;
      if (nearEnd) {
        errLine.geometry.setFromPoints([sweetSpotVec.clone(), ball.position.clone()]);
        errLine.material.color.setHex(
          selected.grade === 'perfect' ? 0x00ffaa : selected.grade === 'miss' ? 0xff4d79 : 0xffe566,
        );
      }
    }

    const end = frames.at(-1);
    const x = (end.x + end.rx) / 2, y = (end.y + end.ry + 5) / 2;
    const distance = Math.max(
      19,
      ((Math.abs(end.x - end.rx) + 11) / camera.aspect) * 1.28,
      (Math.abs(end.y - end.ry - 5) + 10) * 1.25,
    );
    camera.position.set(
      x + (side ? 0.75 * distance : 0),
      y + distance * 0.29,
      end.z + distance * (side ? 0.72 : 1),
    );
    camera.lookAt(x, y, end.z - 1);
    ring.quaternion.copy(camera.quaternion);
    el('time').textContent = Math.round((time - end.time) * 1000) + ' ms';
    el('seek').value = String(time);
    renderer.render(scene, camera);
  }

  function pause() {
    playing = false;
    el('play').textContent = time >= selected.nearest.time ? '重播' : '播放';
  }

  function play() {
    if (time >= selected.nearest.time) time = 0;
    playing = true;
    lastTime = performance.now();
    el('play').textContent = '暫停';
  }

  function stepFrame(deltaSec) {
    if (!selected) return;
    pause();
    time = Math.max(0, Math.min(selected.nearest.time, time + deltaSec));
    draw();
  }

  function select(shot) {
    selected = shot;
    time = shot.nearest.time;
    const label = SMASH_DEFS[shot.launch.real].label;
    el('name').textContent = '第 ' + shot.number + ' 球 · ' + label;
    el('grade').textContent = GRADES[shot.grade] + '　' + describeTiming(shot);
    el('note').textContent = shotAdvice(shot);

    const metricEl = el('metric');
    if (metricEl) {
      const distCm = Math.round(shot.nearest.distance * 10);
      const zoneText =
        shot.nearest.distance <= POS_PERFECT
          ? '甜區內'
          : shot.nearest.distance <= POS_GOOD
            ? '有效區'
            : `偏${shot.direction}`;
      metricEl.textContent = `甜心偏差 ${distCm} cm · ${zoneText}`;
      metricEl.dataset.grade = shot.grade;
    }

    el('seek').max = String(time);
    el('train').textContent = '重練這一球 × 6';
    [...el('list').children].forEach((button, i) => button.setAttribute('aria-pressed', String(shots[i] === shot)));
    const active = el('list').querySelector('[aria-pressed=true]');
    if (active) {
      el('list').scrollLeft = active.offsetLeft - el('list').clientWidth / 2 + active.offsetWidth / 2;
    }

    const points = shot.frames.map(f => new THREE.Vector3(f.x, f.y, f.z));
    view.path.geometry.dispose();
    view.path.geometry = new THREE.BufferGeometry().setFromPoints(points);
    view.path.material.color.setHex(SMASH_DEFS[shot.launch.real].trailColor || 0xffd578);
    view.ring.position.copy(points.at(-1));
    view.ring.material.color.setHex(
      shot.grade === 'perfect' ? 0x00ffaa : shot.grade === 'miss' ? 0xff4d79 : 0xffd578,
    );

    // Position 3 ghost trajectory breadcrumbs before impact
    const endTime = shot.nearest.time;
    const offsets = [0.12, 0.06, 0.025];
    view.ghosts.forEach((g, idx) => {
      const targetT = endTime - offsets[idx];
      const f = shot.frames.find(fr => fr.time >= targetT);
      if (f && targetT > 0) {
        g.position.set(f.x, f.y, f.z);
        g.visible = true;
      } else {
        g.visible = false;
      }
    });

    pause();
    resize();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) play();
  }

  function open(shown) {
    if (modal.open) return;
    courtRatio = renderer.getPixelRatio();
    view ??= buildView();
    shots = shown;
    el('list').replaceChildren(...shots.map(shot => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = shot.grade;
      b.textContent = shot.number + ' · ' + GRADES[shot.grade];
      b.onclick = () => select(shot);
      return b;
    }));
    el('view').prepend(renderer.domElement);
    modal.showModal();
    select(weakestShot(shots));
  }

  function close() {
    if (!modal.open) return;
    pause();
    modal.close();
    host.append(renderer.domElement);
    renderer.setPixelRatio(courtRatio);
    renderer.setSize(innerWidth, innerHeight);
    shots = [];
    selected = null;
  }

  function render() {
    if (!playing) return;
    const now = performance.now();
    time = Math.min(selected.nearest.time, time + ((now - lastTime) / 1000) * Number(el('rate').value));
    lastTime = now;
    if (time >= selected.nearest.time) pause();
    draw();
  }

  el('play').onclick = () => (playing ? pause() : play());
  const prevBtn = el('prev');
  const nextBtn = el('next');
  if (prevBtn) prevBtn.onclick = () => stepFrame(-0.015);
  if (nextBtn) nextBtn.onclick = () => stepFrame(0.015);
  el('angle').onclick = () => {
    side = !side;
    el('angle').textContent = side ? '切回正面' : '側看球路';
    draw();
  };
  el('seek').oninput = () => {
    time = Math.min(selected.nearest.time, Number(el('seek').value));
    pause();
    draw();
  };
  el('close').onclick = close;
  modal.oncancel = e => {
    e.preventDefault();
    close();
  };
  el('train').onclick = () => {
    const plan = focusLesson(selected);
    close();
    train(plan);
  };

  window.addEventListener('keydown', e => {
    if (!modal.open) return;
    if (e.code === 'ArrowLeft') {
      e.preventDefault();
      stepFrame(-0.015);
    } else if (e.code === 'ArrowRight') {
      e.preventDefault();
      stepFrame(0.015);
    } else if (e.code === 'KeyV') {
      e.preventDefault();
      el('angle').click();
    }
  });
  window.addEventListener('resize', resize);
  return { open, close, render, active: () => modal.open };
}
