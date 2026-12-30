/* Shared, keyboard-accessible launch experience for both rendering modes. */
window.WallFlipLaunch = {
  // Keep the menu canvas still between user interactions. Allow a second
  // paint for layout and asynchronous artwork after a selection changes.
  preview() {
    let pending = 2;
    const invalidate = () => { pending = 2; };
    for (const event of ['resize', 'pageshow', 'change', 'click', 'keydown', 'load', 'visibilitychange', 'wallflip-art-ready']) {
      window.addEventListener(event, invalidate, true);
    }
    document.fonts.ready.then(invalidate);
    return { invalidate, needsPaint: () => pending > 0, painted: () => { if (pending) pending--; } };
  },
  mount({ host, mode, onStart, onLanguage, onCourse, onBoard, onGhost, club, garage, skyline, arena }) {
    const old = mode === '3d' ? host.querySelector('.sheet') : null;
    const other = mode === '3d' ? '2d' : '3d';
    const launch = document.createElement('div');
    launch.className = 'wf-launch';
    launch.innerHTML = `
      <section class="wf-launch-hero" aria-labelledby="launchHeadline">
        <div class="wf-hero-top">
          <div class="wf-hero-emblem">
            <img src="assets/stunt-badge.webp" onerror="this.src='assets/stunt-badge.png'" alt="" aria-hidden="true">
            <p class="wf-launch-eyebrow" data-copy="brand">牆上翻滾 / WALL FLIP</p>
          </div>
          <h1 id="launchHeadline"></h1>
          <p class="wf-launch-intro" data-copy="intro"></p>
        </div>
        <canvas class="wf-showroom-2d" width="800" height="400" aria-label="Selected vehicle"></canvas>
        <div class="wf-hero-footer">
          <div class="wf-launch-caption"><span></span><strong data-copy="mission"></strong></div>
          <div class="wf-scene-chips" role="group" aria-label="Scene selector">
            <button type="button" class="wf-scene-chip" data-scene="shuffle" aria-pressed="false"><i class="wf-chip-dot is-shuffle"></i><span data-scene-label="shuffle">隨機</span></button>
            <button type="button" class="wf-scene-chip" data-scene="alpine" aria-pressed="false"><i class="wf-chip-dot is-alpine"></i><span data-scene-label="alpine">雪峰山口</span></button>
            <button type="button" class="wf-scene-chip" data-scene="canyon" aria-pressed="false"><i class="wf-chip-dot is-canyon"></i><span data-scene-label="canyon">赤岩峽谷</span></button>
            <button type="button" class="wf-scene-chip" data-scene="city" aria-pressed="false"><i class="wf-chip-dot is-city"></i><span data-scene-label="city">霓虹雨夜</span></button>
          </div>
        </div>
      </section>
      <section class="wf-launch-console" aria-label="Launch controls">
        <header class="wf-dock-header">
          <div class="wf-launch-console-top">
            <label class="wf-scenery"><span data-copy="scene"></span><select class="wf-scene-select"></select></label>
            <div class="wf-dock-utils">
              <div class="wf-launch-modes"><a data-testid="start-mode-${other}" href="${other === '3d' ? 'index-3d.html' : './'}" data-copy="alternate"></a></div>
              <button type="button" class="wf-launch-lang"></button>
            </div>
          </div>
          <nav class="wf-dock-tabs" role="tablist" aria-label="Cockpit sections">
            <button type="button" class="wf-dock-tab" role="tab" data-tab="garage" aria-selected="true" aria-controls="wfPanelGarage">
              <span class="wf-tab-zh" data-copy="tabGarage">車庫</span>
              <span class="wf-tab-en">GARAGE</span>
            </button>
            <button type="button" class="wf-dock-tab" role="tab" data-tab="arena" aria-selected="false" aria-controls="wfPanelArena">
              <span class="wf-tab-zh" data-copy="tabArena">特技賽道</span>
              <span class="wf-tab-en">ARENA</span>
            </button>
            <button type="button" class="wf-dock-tab" role="tab" data-tab="club" aria-selected="false" aria-controls="wfPanelClub">
              <span class="wf-tab-zh" data-copy="tabClub">俱樂部</span>
              <span class="wf-tab-en">CLUB</span>
            </button>
          </nav>
        </header>
        <div class="wf-dock-body">
          <div class="wf-dock-panel" id="wfPanelGarage" data-panel="garage" role="tabpanel">
            <div class="wf-panel-intro">
              <h2 data-copy="title"></h2>
              <p class="wf-launch-description" data-copy="description"></p>
            </div>
            <div class="wf-garage-slot"></div>
          </div>
          <div class="wf-dock-panel" id="wfPanelArena" data-panel="arena" role="tabpanel" hidden>
            <div class="wf-arena-block">
              <div class="wf-launch-course"></div>
              <div class="wf-launch-arena"></div>
              <div class="wf-launch-skyline"></div>
            </div>
            <details class="wf-launch-guide" open><summary data-copy="guide"></summary><div class="wf-launch-guide-body"></div></details>
          </div>
          <div class="wf-dock-panel" id="wfPanelClub" data-panel="club" role="tabpanel" hidden>
            <div class="wf-club-slot"></div>
            <div class="wf-launch-extras"><button type="button" class="wf-launch-lore-btn" data-copy="lore" aria-haspopup="dialog"></button></div>
          </div>
        </div>
        <footer class="wf-launch-primary">
          <div class="wf-launch-action"></div>
          <p class="wf-launch-keyhint" data-copy="keyHint"></p>
        </footer>
      </section>`;
    host.append(launch);

    const updateScene = window.WallFlipScenes.mount(launch);
    const sceneSelect = launch.querySelector('.wf-scene-select');
    const sceneChips = [...launch.querySelectorAll('.wf-scene-chip')];
    const syncSceneChips = (en) => {
      const labels = en
        ? { shuffle: 'Shuffle', alpine: 'Alpine Pass', canyon: 'Red Mesa', city: 'Neon Rain' }
        : { shuffle: '隨機', alpine: '雪峰山口', canyon: '赤岩峽谷', city: '霓虹雨夜' };
      const val = sceneSelect.value || 'shuffle';
      const activeId = window.WallFlipScenes?.id || 'alpine';
      for (const chip of sceneChips) {
        const id = chip.dataset.scene;
        const pressed = val === id;
        chip.setAttribute('aria-pressed', String(pressed));
        chip.classList.toggle('is-live-scene', val === 'shuffle' && id === activeId);
        const span = chip.querySelector('[data-scene-label]');
        if (span && labels[id]) span.textContent = labels[id];
      }
    };
    for (const chip of sceneChips) {
      chip.addEventListener('click', (e) => {
        e.stopPropagation();
        const nextVal = chip.dataset.scene;
        sceneSelect.value = nextVal;
        sceneSelect.dispatchEvent(new Event('change', { bubbles: true }));
        syncSceneChips(document.documentElement.lang === 'en');
        chip.blur();
      });
    }
    sceneSelect.addEventListener('change', () => {
      syncSceneChips(document.documentElement.lang === 'en');
    });

    const link = launch.querySelector('.wf-launch-modes a');
    link.search = location.search;
    link.hash = location.hash;

    // Segmented Dock Tab Controller
    const tabs = [...launch.querySelectorAll('.wf-dock-tab')];
    const panels = [...launch.querySelectorAll('.wf-dock-panel')];
    const dockBody = launch.querySelector('.wf-dock-body');
    function selectTab(tabId) {
      for (const tab of tabs) {
        const active = tab.dataset.tab === tabId;
        tab.setAttribute('aria-selected', String(active));
        tab.classList.toggle('is-active', active);
      }
      for (const panel of panels) {
        panel.hidden = panel.dataset.panel !== tabId;
      }
      if (dockBody) dockBody.scrollTop = 0;
    }
    for (const tab of tabs) {
      tab.addEventListener('click', (e) => {
        e.stopPropagation();
        selectTab(tab.dataset.tab);
      });
    }
    selectTab('garage');

    if (garage) {
      garage.attach(launch.querySelector('.wf-garage-slot'));
    }
    const arenaSlot = launch.querySelector('.wf-launch-arena');
    if (arena) {
      arena.attach(arenaSlot);
    } else {
      arenaSlot.hidden = true;
    }
    if (club) {
      const options = document.createElement('details');
      options.className = 'wf-launch-guide wf-challenges';
      options.open = true;
      options.innerHTML = '<summary data-copy="challenges"></summary>';
      launch.querySelector('.wf-club-slot').append(options);
      club.attachLaunch(options);
    }
    const action = launch.querySelector('.wf-launch-action');
    skyline.attach(launch.querySelector('.wf-launch-skyline'));
    const guide = launch.querySelector('.wf-launch-guide-body');
    const extras = launch.querySelector('.wf-launch-extras');
    const course = launch.querySelector('.wf-launch-course');
    course.innerHTML = '<button type="button" data-direction="-1" aria-label="Previous course">←</button><span></span><button type="button" data-direction="1" aria-label="Next course">→</button>';
    course.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { onCourse(Number(b.dataset.direction)); b.blur(); }));

    let start;
    if (old) {
      start = old.querySelector('#startBtn');
      action.append(start);
      for (const selector of ['ol', '#startHint']) { const node = old.querySelector(selector); if (node) guide.append(node); }
      for (const selector of ['#ghostBtn', '#boardBtn', '#startBest']) { const node = old.querySelector(selector); if (node) extras.append(node); }
      old.hidden = true;
    } else {
      start = document.createElement('button'); start.type = 'button'; start.id = 'launchStart'; action.append(start);
      guide.innerHTML = '<ol></ol>';
      for (const [label, callback] of [['ranking', onBoard], ['ghost', onGhost]]) {
        const button = document.createElement('button'); button.type = 'button'; button.dataset.copy = label;
        button.addEventListener('click', () => { callback(); button.blur(); }); extras.append(button);
      }
    }
    start.addEventListener('click', e => { e.stopPropagation(); onStart(); start.blur(); });
    // In 3D the old backdrop starts on click; intentional controls own their events.
    launch.addEventListener('click', e => e.stopPropagation());
    launch.querySelector('.wf-launch-lang').addEventListener('click', () => onLanguage());
    const loreBtn = launch.querySelector('.wf-launch-lore-btn');
    if (loreBtn) {
      loreBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        loreBtn.blur();
        window.WallFlipOriginLore?.open();
      });
    }
    const credit = document.createElement('p'); credit.dataset.copy = 'credit'; guide.append(credit);

    let current = '';
    return {
      update(lang, courseLabel, ghost) {
        club?.refresh();
        garage?.refresh();
        arena?.refresh();
        const key = [lang, courseLabel, ghost, garage?.active.id, garage?.surfaceReady, club?.paint.id, arena?.courseId, window.WallFlipScenes?.id, sceneSelect.value].join('|');
        if (key === current) return;
        current = key;
        const en = lang === 'en';
        updateScene(en);
        syncSceneChips(en);
        const track = window.WallFlipSimulation;
        const selected = track?.COURSES[track.courseIndex];
        const name = selected ? selected[en ? 'nameEn' : 'name'] + ' · ' + selected.arcDeg + '°' : courseLabel;
        launch.querySelector('.wf-launch-course span').textContent = (en ? 'COURSE / ' : '賽道 / ') + name;
        document.title = en ? 'Wall Flip ' + mode.toUpperCase() : '牆上翻滾 ' + mode.toUpperCase() + ' · Wall Flip';
        document.documentElement.lang = en ? 'en' : 'zh-Hant';
        skyline.refresh();
        const copy = en ? {
          brand: 'STUNT CLUB // MOTORSPORT',
          intro: 'Up the wall. Over the top. Land on all four.',
          mission: 'Your first clean landing starts here.',
          scene: 'Scene',
          title: 'Ready to fly?',
          description: 'Hold throttle up the arc, stick on the overhang, then level out and brake for touchdown.',
          keyHint: 'W / SPACE throttle · X suction · ← → roll · B brake',
          guide: '30-Second Flight Briefing',
          credit: 'Inspired by tsuyatt.com Wall Flip · Independent recreation.',
          achievements: 'My stunt collection',
          ranking: 'Leaderboard ↗',
          ghost: 'Ghost ' + (ghost ? 'ON' : 'OFF'),
          lore: '📜 Origin & Strategy',
          start: 'Launch this run →',
          tabGarage: 'Garage',
          tabArena: 'Arena',
          tabClub: 'Club',
        } : {
          brand: '飛行特技俱樂部 // MOTORSPORT',
          intro: '衝上弧牆，翻過天際線。輪胎朝下，漂亮收場。',
          mission: '你的第一次完美著陸，從這裡開始。',
          scene: '場景',
          title: '準備出發',
          description: '油門衝上牆，反翹時吸附。離牆後扶正車身，再煞降落地。',
          keyHint: 'W / SPACE 油門 · X 吸附 · ← → 翻滾 · B 煞降',
          guide: '30 秒飛行指南',
          credit: '靈感致敬：tsuyatt.com Wall Flip · 自製復刻',
          achievements: '我的特技成就',
          ranking: '排行榜 ↗',
          ghost: '幽靈 ' + (ghost ? '開啟' : '關閉'),
          lore: '📜 文化源流與玩法圖鑑',
          start: '開始駕駛 →',
          tabGarage: '車庫',
          tabArena: '特技賽道',
          tabClub: '俱樂部',
        };
        copy.challenges = en ? 'Challenges, medals & livery' : '挑戰、獎牌與塗裝';
        copy.alternate = (en ? 'Switch ' : '切換 ') + other.toUpperCase() + (en ? ' →' : ' 版 →');
        launch.querySelector('#launchHeadline').textContent = (en ? 'Wall Flip ' : '牆上翻滾 ') + mode.toUpperCase();
        launch.querySelectorAll('[data-copy]').forEach(el => { if (copy[el.dataset.copy]) el.textContent = copy[el.dataset.copy]; });
        if (garage?.active.handling.landingAssist) {
          launch.querySelector('[data-copy="description"]').textContent = en
            ? 'Use throttle and suction up the wall. One jet rolls; B / both jets boost. Release for assisted landing. X / ↓ descends faster.'
            : '油門與吸附一起上牆。單側翻滾，B／雙鍵噴射；放開自動回正著陸，X／↓ 快降，近地面自動減速。';
          launch.querySelector('[data-copy="keyHint"]').textContent = en
            ? 'W throttle · ← → roll · B boost · X / ↓ descend'
            : 'W 油門 · ← → 翻滾 · B 噴射 · X／↓ 快降';
        }
        if (navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches) {
          launch.querySelector('[data-copy="keyHint"]').textContent = en ? 'Hold GO · STICK on the wall · ← → to roll' : '按住油門 · 上牆加按吸附 · 左右翻正';
          if (garage?.active.handling.landingAssist) {
            launch.querySelector('[data-copy="description"]').textContent = en
              ? 'Roll with one jet. Release to land, or use DESCEND to drop faster.'
              : '按左或右翻滾，放開自動回正著陸。按快降加速下降。';
          }
        }
        start.textContent = copy.start;
        launch.querySelector('.wf-launch-caption strong').textContent = garage
          ? garage.active.name + ' / ' + garage.active[en ? 'en' : 'tc'].title
          : copy.mission;
        const preview = launch.querySelector('.wf-showroom-2d');
        preview.hidden = mode !== '2d';
        if (mode === '2d' && garage) {
          const ctx = preview.getContext('2d'); ctx.clearRect(0, 0, 800, 400);
          ctx.save(); ctx.translate(400, 225); ctx.scale(135, -135);
          ctx.fillStyle = '#030b1655'; ctx.beginPath(); ctx.ellipse(0, -.72, 2.4, .1, 0, 0, Math.PI * 2); ctx.fill();
          window.WallFlipGarage.draw2d(ctx, garage.active, window.WallFlipGarage.paintColor(garage.active, club?.paint));
          for (const x of (garage.active.id === 'mars' ? [-1.38, 0, 1.38] : [-1.38, 1.38])) {
            window.WallFlipGarage.drawWheel2d(ctx, x, -.3, .36, 0, garage.active.finish.wheel);
          }
          ctx.restore();
        }
        launch.querySelector('.wf-launch-lang').textContent = en ? '中文' : 'EN';
        const descentGuide = en
          ? 'B / both jets push toward the roof; inverted jets push down. Release for assisted landing. X / down descends faster with braking near the ground.'
          : 'B／雙鍵向車頂噴射，倒掛時會往地面推。放開自動回正著陸；X／↓ 快降，近地面會自動減速。';
        if (mode === '3d') {
          const s3b = guide.querySelector('#s3b');
          if (s3b) {
            s3b.textContent = garage?.active.handling.landingAssist
              ? descentGuide
              : (en ? 'One jet rolls you; both push toward the roof. Inverted jets push you toward the ground.' : '單側噴射翻滾，雙鍵向車頂方向推；倒掛時雙鍵會往地面推。');
          }
        }
        if (mode === '2d') {
          const steps = en
            ? ['SPACE — Hold the throttle all the way up.', 'X — Hold suction on the overhang.', '← / → — One jet rolls; both push you upward (downward while inverted).', 'Land level on your tires, below 18 km/h.']
            : ['SPACE — 油門一路按住，衝上弧牆。', 'X — 反翹段按住吸附，避免剝離。', '← / → — 單鍵翻滾；扶正後按 B 或雙鍵噴射減緩下墜。', '輪胎朝下、車身扶正，以低於 18 km/h 的速度著地。'];
          if (garage?.active.handling.landingAssist) steps[2] = descentGuide;
          guide.querySelector('ol').replaceChildren(...steps.map(text => { const li = document.createElement('li'); li.textContent = text; return li; }));
        }
      }
    };
  }
};
