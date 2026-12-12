const Expedition = (() => {
  const { stages, arrivals, grade, read } = ExpeditionRules;
  const key = 'clubhouse:cinder-keep:stars:v1';
  const el = name => document.getElementById('ck-' + name);
  const map = el('map');
  const report = el('report');
  let prepare, selected = 0;
  let records = read(null);
  let canSave = true;

  function loadRecords() {
    try {
      const saved = read(localStorage.getItem(key));
      records = records.map((score, i) => Math.max(score, saved[i]));
      canSave = true;
    } catch { canSave = false; }
  }
  function select(index) {
    selected = index;
    const stage = stages[index];
    for (const [i, pin] of [...el('regions').children].entries()) {
      pin.setAttribute('aria-pressed', String(index === i));
      pin.setAttribute('aria-label', I18N.biomes[stages[i].key].name + '，最佳 ' + records[i] + ' 星');
      pin.querySelector('small').textContent = '★'.repeat(records[i]) + '☆'.repeat(3 - records[i]);
    }
    el('region').textContent = I18N.biomes[stage.key].name;
    el('goals').lastElementChild.textContent = stage.objective;
    el('boss').textContent = '首領 · ' + I18N.monsters[stage.boss][0];
    el('total').textContent = records.reduce((sum, n) => sum + n, 0) + ' / 15 ★';
    el('deploy').textContent = G.expedition ? '重新出發' : '開始遠征';
  }
  function openMap() {
    if (map.open || report.open || (G.expedition && !G.expedition.ended && G.phase !== 'play')) return;
    prepare();
    loadRecords();
    const current = G.expedition;
    const first = records.findIndex(n => !n);
    el('leave').hidden = !current;
    el('map-warning').textContent = current ? '重新出發或回自由觀戰會結束本局。' : '選一境出發，將重新開局並由你全程指揮。';
    el('map-close').textContent = current ? '繼續本局' : '返回沙盤';
    if (current?.ended) {
      el('map-warning').textContent = '再戰一境，或回到自由觀戰。';
      el('map-close').textContent = '返回戰報';
    }
    if (current) el(current.reserve ? 'reserve' : 'advance').checked = true;
    select(current ? current.index : Math.max(0, first));
    map.showModal();
  }
  function leaveMap() {
    map.close();
    if (G.expedition?.ended) report.showModal();
  }
  function reset(index, reserve, free = false) {
    const stage = stages[index];
    prepare();
    map.close();
    report.close();
    G.expedition = free ? null : { index, reserve, peak: 0, sold: false, ended: false };
    G.boardSeed = free ? 1 + Math.floor(Math.random() * 9000) : stage.seed;
    G.boardIndex = free ? 0 : index;
    G.press = 1;
    G.slain = G.slowmo = G.waveKills = G.waveLeaks = 0;
    G.speed = 1;
    G.bossAlive = G.bossDown = false;
    UI.hover = null;
    UI.btns.length = 0;
    UI.menuRect = null;
    // Don't carry a zoomed, moving camera from the previous terrain into setup.
    CAM.x = CAM.z = CAM.sx = CAM.sz = CAM.fx = CAM.fz = 0;
    CAM.zoom = 1;
    CAM.y = .4;
    UI.gp.active = false;
    UI.gp.sel = -1;
    UI.setManual(!free);
    UI.titleT = free ? 0 : 20;
    el('biome-wrap').hidden = !free;
    el('journey').querySelector('span').textContent = free ? '五境遠征' : '戰役地圖';
    el('launch').hidden = free;
    switchBiome(stage.key);
    if (!free) {
      UI.banner('點金旗建塔，再迎戰', 3.2, false);
      syncControls();
    }
    if (document.activeElement?.closest('[data-ck-ui]')) document.activeElement.blur();
    R.needsRedraw = true;
  }
  function syncControls() {
    const action = el('launch');
    const hidden = G.spawning || G.phase !== 'play';
    if (action.hidden !== hidden) action.hidden = hidden;
    if (hidden) return;
    const label = G.k === 2 ? '迎戰' + I18N.monsters[stages[G.expedition.index].boss][0] : '迎戰第 ' + (G.k + 1) + ' 波';
    if (action.textContent !== label) action.textContent = label;
    const disabled = !G.towers.length || G.paused;
    if (action.disabled !== disabled) action.disabled = disabled;
  }
  function launch() {
    if (!G.expedition || G.spawning || G.phase !== 'play' || G.paused || !G.towers.length || isOpen()) return;
    prepare();
    G.queue = arrivals(G.expedition.index, G.k);
    G.k++;
    G.spawning = true;
    G.bossWave = G.k === 3;
    G.waveT = G.waveKills = G.waveLeaks = 0;
    const boss = I18N.monsters[stages[G.expedition.index].boss][0];
    UI.banner(G.bossWave ? '最後一波 · ' + boss : '第 ' + G.k + ' 波', 2.4, G.bossWave);
    sfx(G.bossWave ? 'hornBoss' : 'horn', G.B.cave.x, G.B.cave.z, 1.1);
    syncControls();
  }
  function update(dt) {
    if (G.lives <= 0) return setPhase('defeat');
    if (!G.spawning) return;
    G.waveT += dt;
    while (G.queue.length && G.queue[0].t <= G.waveT) {
      const { type, hpMul } = G.queue.shift();
      spawnMonster(type, { hpMul });
    }
    if (G.queue.length || G.mons.some(m => !m.dead)) return;
    G.spawning = false;
    if (G.bossWave) return setPhase(G.bossDown ? 'clear' : 'defeat');
    const bonus = G.expedition.reserve ? 135 : 60;
    G.gold += bonus;
    UI.goldShown += bonus;
    UI.banner('第 ' + G.k + ' 波結束 · +' + bonus + ' 金幣', 2.8, false);
    sfx('ignite', CAM.x, CAM.z, .65);
  }
  function finish() {
    const run = G.expedition;
    if (run.ended) return;
    run.ended = true;
    prepare();
    const stage = stages[run.index];
    const marks = grade(G);
    const stars = marks.filter(Boolean).length;
    loadRecords();
    const improved = records[run.index] < stars;
    if (improved) {
      records[run.index] = stars;
      try { localStorage.setItem(key, JSON.stringify(records)); } catch { canSave = false; }
    }
    el('outcome').textContent = stars ? G.B.bio.name + '告捷' : '烽火失守';
    el('report').style.setProperty('--region-x', stage.position[0] + '%');
    el('stars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    el('stars').setAttribute('aria-label', stars + ' 星');
    el('summary').textContent = G.B.bio.name + '　·　第 ' + G.k + ' 波　·　生命 ' + G.lives + ' / ' + G.maxLives;
    el('report-goals').lastElementChild.textContent = stage.objective;
    for (const [i, item] of [...el('report-goals').children].entries()) item.classList.toggle('earned', marks[i]);
    const threat = Object.entries(G.leakTypes).sort((a, b) => b[1] - a[1])[0];
    el('debrief').textContent = stars
      ? (improved ? '刷新本境紀錄！' : '') + '最佳 ' + records[run.index] + ' 星，五境累積 ' + records.reduce((a, n) => a + n, 0) + ' / 15 星。'
      : G.lives > 0 ? I18N.monsters[stage.boss][0] + '突破防線，必須攔下首領才能過關。'
      : threat ? I18N.monsters[threat[0]][0] + '造成最多損失，共扣除 ' + threat[1] + ' 點生命。' : '生命已耗盡。';
    el('save-note').hidden = canSave;
    el('next').hidden = !stars || run.index === stages.length - 1;
    report.showModal();
  }
  function init(beforeAction) {
    prepare = beforeAction;
    for (const [i, stage] of stages.entries()) {
      const pin = document.createElement('button');
      pin.type = 'button';
      pin.style.left = stage.position[0] + '%';
      pin.style.top = stage.position[1] + '%';
      pin.innerHTML = '<span>0' + (i + 1) + '</span><small></small>';
      pin.onclick = () => select(i);
      el('regions').append(pin);
    }
    el('journey').onclick = openMap;
    el('map-close').onclick = leaveMap;
    map.oncancel = e => { e.preventDefault(); leaveMap(); };
    el('deploy').onclick = () => reset(selected, el('reserve').checked);
    el('leave').onclick = () => reset(G.expedition.index, false, true);
    el('launch').onclick = launch;
    report.oncancel = e => e.preventDefault();
    el('again').onclick = () => reset(G.expedition.index, G.expedition.reserve);
    el('next').onclick = () => reset(G.expedition.index + 1, G.expedition.reserve);
    el('review-map').onclick = () => {
      report.close();
      openMap();
    };
  }
  const isOpen = () => map.open || report.open;
  return { init, launch, update, syncControls, finish, isOpen, openMap };
})();
