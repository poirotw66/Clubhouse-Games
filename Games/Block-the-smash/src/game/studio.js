import * as THREE from 'three';
import { GRADES, describeTiming, shotAdvice, weakestShot, focusLesson } from './lesson.js';
import { SMASH_DEFS } from './smashTypes.js';
import './studio.css';

export function createStudio(renderer, player, shuttle, train) {
  const el = id => document.getElementById('film-' + id);
  const modal = el('studio');
  const host = renderer.domElement.parentElement;
  let shots = [], selected, playing = false, time = 0, side = false, lastTime;
  let view, courtRatio;
  // Reuse the live WebGL context and geometry. Replay never writes back into the simulation.
  function buildView() {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x041318);
    scene.fog = new THREE.FogExp2(0x041318, 0.014);
    const camera = new THREE.PerspectiveCamera(49, 1, 0.1, 320);
    const grid = new THREE.GridHelper(240, 48, 0x60dbc4, 0x1d635e);
    grid.position.y = -5.1;
    scene.add(grid);
    const light = new THREE.DirectionalLight(0xd5feff, 3);
    light.position.set(3, 9, 4);
    scene.add(light, new THREE.HemisphereLight(0xd0fffa, 0x4183a4, 2));
    const racket = player.clone();
    const ball = new THREE.Group();
    for (const mesh of shuttle.children) ball.add(mesh.clone());
    ball.rotation.x = -Math.PI / 2;
    const path = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({color: 0xffd578}));
    const ring = new THREE.Mesh(new THREE.RingGeometry(.8, .89, 40),
      new THREE.MeshBasicMaterial({color: 0xffd578, side: THREE.DoubleSide}));
    scene.add(racket, ball, path, ring);
    return { scene, camera, racket, ball, path, ring };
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
    const { scene, camera, racket, ball, ring } = view;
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
    const end = frames.at(-1);
    const x = (end.x + end.rx) / 2, y = (end.y + end.ry + 5) / 2;
    const distance = Math.max(19, (Math.abs(end.x - end.rx) + 11) / camera.aspect * 1.28,
      (Math.abs(end.y - end.ry - 5) + 10) * 1.25);
    camera.position.set(x + (side ? .75 * distance : 0), y + distance * .29, end.z + distance * (side ? .72 : 1));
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
  function select(shot) {
    selected = shot;
    time = shot.nearest.time;
    const label = SMASH_DEFS[shot.launch.real].label;
    el('name').textContent = '第 ' + shot.number + ' 球 · ' + label;
    el('grade').textContent = GRADES[shot.grade] + '　' + describeTiming(shot);
    el('note').textContent = shotAdvice(shot);
    el('seek').max = String(time);
    el('train').textContent = '重練這一球 × 6';
    [...el('list').children].forEach((button, i) => button.setAttribute('aria-pressed', String(shots[i] === shot)));
    const active = el('list').querySelector('[aria-pressed=true]');
    el('list').scrollLeft = active.offsetLeft - el('list').clientWidth / 2 + active.offsetWidth / 2;
    const points = shot.frames.map(f => new THREE.Vector3(f.x, f.y, f.z));
    view.path.geometry.dispose();
    view.path.geometry = new THREE.BufferGeometry().setFromPoints(points);
    view.ring.position.copy(points.at(-1));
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
    time = Math.min(selected.nearest.time, time + (now - lastTime) / 1000 * Number(el('rate').value));
    lastTime = now;
    if (time >= selected.nearest.time) pause();
    draw();
  }
  el('play').onclick = () => playing ? pause() : play();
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
  modal.oncancel = e => { e.preventDefault(); close(); };
  el('train').onclick = () => {
    const plan = focusLesson(selected);
    close();
    train(plan);
  };
  window.addEventListener('resize', resize);
  return { open, close, render, active: () => modal.open };
}
