/* Shared, keyboard-accessible launch experience for both rendering modes. */
window.WallFlipLaunch = {
  // Keep the menu canvas still between user interactions. Allow a second
  // paint for layout and asynchronous artwork after a selection changes.
  preview() {
    let pending = 2;
    const invalidate = () => { pending = 2; };
    for (const event of ['resize','pageshow','change','click','keydown','load','visibilitychange','wallflip-art-ready']) {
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
        <p class="wf-launch-eyebrow" data-copy="brand">牆上翻滾 / WALL FLIP</p>
        <h1 id="launchHeadline"></h1><p class="wf-launch-intro" data-copy="intro"></p>
        <canvas class="wf-showroom-2d" width="800" height="400" aria-label="Selected vehicle"></canvas>
        <div class="wf-launch-caption"><span></span><strong data-copy="mission"></strong></div>
      </section>
      <section class="wf-launch-console" aria-label="Launch controls">
        <div class="wf-launch-console-top"><label class="wf-scenery"><span data-copy="scene"></span><select class="wf-scene-select"></select></label><button type="button" class="wf-launch-lang"></button></div>
        <h2 data-copy="title"></h2><p class="wf-launch-description" data-copy="description"></p>
        <div class="wf-launch-primary"><div class="wf-launch-action"></div><p class="wf-launch-keyhint" data-copy="keyHint"></p></div>
        <div class="wf-launch-modes"><a data-testid="start-mode-${other}" href="${other === '3d' ? 'index-3d.html' : './'}" data-copy="alternate"></a></div>
        <div class="wf-launch-course"></div>
        <details class="wf-launch-guide"><summary data-copy="guide"></summary><div class="wf-launch-guide-body"></div></details>
        <div class="wf-launch-extras"><button type="button" class="wf-launch-lore-btn" data-copy="lore" aria-haspopup="dialog"></button></div>
      </section>`;
    host.append(launch);
    const updateScene = window.WallFlipScenes.mount(launch);
    const link = launch.querySelector('.wf-launch-modes a');
    link.search = location.search;
    link.hash = location.hash;
    if (garage) {
      const slot = document.createElement('div');
      launch.querySelector('.wf-launch-modes').before(slot);
      garage.attach(slot);
    }
    if (arena) {
      const slot = document.createElement('div');
      slot.className = 'wf-launch-arena';
      launch.querySelector('.wf-launch-course').after(slot);
      arena.attach(slot);
    }
    if (club) {
      const options = document.createElement('details');
      options.className = 'wf-launch-guide wf-challenges';
      options.innerHTML = '<summary data-copy="challenges"></summary>';
      (launch.querySelector('.wf-launch-arena') || launch.querySelector('.wf-launch-course')).after(options);
      club.attachLaunch(options);
    }
    const action = launch.querySelector('.wf-launch-action');
    skyline.attach(launch.querySelector('.wf-launch-primary'));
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
        const button = document.createElement('button'); button.type='button'; button.dataset.copy=label;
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
    const credit = document.createElement('p'); credit.dataset.copy='credit'; guide.append(credit);
    let current = '';
    return {
      update(lang, course, ghost) {
        club?.refresh();
        garage?.refresh();
        arena?.refresh();
        const key = [lang, course, ghost, garage?.active.id, garage?.surfaceReady, club?.paint.id, arena?.courseId].join('|'); if (key === current) return; current = key;
        const en = lang === 'en';
        updateScene(en);
        const track = window.WallFlipSimulation;
        const selected = track?.COURSES[track.courseIndex];
        const name = selected ? selected[en ? 'nameEn' : 'name'] + ' · ' + selected.arcDeg + '°' : course;
        launch.querySelector('.wf-launch-course span').textContent = (en ? 'COURSE / ' : '賽道 / ') + name;
        document.title = en ? 'Wall Flip ' + mode.toUpperCase() : '牆上翻滾 ' + mode.toUpperCase() + ' · Wall Flip';
        document.documentElement.lang = en ? 'en' : 'zh-Hant';
        skyline.refresh();
        const copy = en ? {
          brand:'STUNT CLUB', intro:'Up the wall. Over the top. Land on all four.', mission:'Your first clean landing starts here.', scene:'Scene', title:'Ready to fly?', description:'Hold the throttle. Stick to the wall. Level out and brake before touchdown.', keyHint:'W / SPACE throttle · X suction · ← → roll · B brake', guide:'The 30-second flight guide', credit:'Inspired by tsuyatt.com Wall Flip · Independent recreation.', achievements:'My stunt collection', ranking:'Leaderboard ↗', ghost:'Ghost ' + (ghost ? 'ON' : 'OFF'), lore:'📜 Origin & Strategy', start:'Launch this run →'
        } : {
          brand:'飛行特技俱樂部', intro:'衝上弧牆，翻過天際線。輪胎朝下，漂亮收場。', mission:'你的第一次完美著陸，從這裡開始。', scene:'場景', title:'準備出發', description:'油門衝上牆，反翹時吸附。離牆後扶正車身，再煞降落地。', keyHint:'W / SPACE 油門 · X 吸附 · ← → 翻滾 · B 煞降', guide:'30 秒飛行指南', credit:'靈感致敬：tsuyatt.com Wall Flip · 自製復刻', achievements:'我的特技成就', ranking:'排行榜 ↗', ghost:'幽靈 ' + (ghost ? '開啟' : '關閉'), lore:'📜 文化源流與玩法圖鑑', start:'開始駕駛 →'
        };
        copy.challenges = en ? 'Challenges, medals & paint' : '挑戰、獎牌與塗裝';
        copy.alternate = (en ? 'Open ' : '開啟 ') + other.toUpperCase() + (en ? ' edition →' : ' 版 →');
        launch.querySelector('#launchHeadline').textContent = (en ? 'Wall Flip ' : '牆上翻滾 ') + mode.toUpperCase();
        launch.querySelectorAll('[data-copy]').forEach(el => { if (copy[el.dataset.copy]) el.textContent=copy[el.dataset.copy]; });
        if(garage?.active.handling.landingAssist) {
          launch.querySelector('[data-copy="description"]').textContent=en?'Use throttle and suction up the wall. One jet rolls; B / both jets boost. Release for assisted landing. X / ↓ descends faster.':'油門與吸附一起上牆。單側翻滾，B／雙鍵噴射；放開自動回正著陸，X／↓ 快降，近地面自動減速。';
          launch.querySelector('[data-copy="keyHint"]').textContent=en?'W throttle · ← → roll · B boost · X / ↓ descend':'W 油門 · ← → 翻滾 · B 噴射 · X／↓ 快降';
        }
        if (navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches) {
          launch.querySelector('[data-copy="keyHint"]').textContent = en ? 'Hold GO · STICK on the wall · ← → to roll' : '按住油門 · 上牆加按吸附 · 左右翻正';
          if (garage?.active.handling.landingAssist) launch.querySelector('[data-copy="description"]').textContent = en ? 'Roll with one jet. Release to land, or use DESCEND to drop faster.' : '按左或右翻滾，放開自動回正著陸。按快降加速下降。';
        }
        start.textContent=copy.start;
        launch.querySelector('.wf-launch-caption strong').textContent=garage ? garage.active.name+' / '+garage.active[en?'en':'tc'].title : copy.mission;
        const preview=launch.querySelector('.wf-showroom-2d');
        preview.hidden=mode!=='2d';
        if(mode==='2d' && garage) {
          const ctx=preview.getContext('2d'); ctx.clearRect(0,0,800,400);
          ctx.save(); ctx.translate(400,225);ctx.scale(135,-135);
          ctx.fillStyle='#030b1655';ctx.beginPath();ctx.ellipse(0,-.72,2.4,.1,0,0,Math.PI*2);ctx.fill();
          window.WallFlipGarage.draw2d(ctx,garage.active,window.WallFlipGarage.paintColor(garage.active,club?.paint));
          for(const x of (garage.active.id==='mars'?[-1.38,0,1.38]:[-1.38,1.38]))window.WallFlipGarage.drawWheel2d(ctx,x,-.3,.36,0,garage.active.finish.wheel);
          ctx.restore();
        }
        launch.querySelector('.wf-launch-lang').textContent=en ? '中文' : 'EN';
        const descentGuide=en?'B / both jets push toward the roof; inverted jets push down. Release for assisted landing. X / down descends faster with braking near the ground.':'B／雙鍵向車頂噴射，倒掛時會往地面推。放開自動回正著陸；X／↓ 快降，近地面會自動減速。';
        if(mode==='3d')guide.querySelector('#s3b').textContent=garage?.active.handling.landingAssist?descentGuide:(en?'One jet rolls you; both push toward the roof. Inverted jets push you toward the ground.':'單側噴射翻滾，雙鍵向車頂方向推；倒掛時雙鍵會往地面推。');
        if (mode === '2d') {
          const steps=en ? ['SPACE — Hold the throttle all the way up.', 'X — Hold suction on the overhang.', '← / → — One jet rolls; both push you upward (downward while inverted).', 'Land level on your tires, below 18 km/h.'] : ['SPACE — 油門一路按住，衝上弧牆。', 'X — 反翹段按住吸附，避免剝離。', '← / → — 單鍵翻滾；扶正後按 B 或雙鍵噴射減緩下墜。', '輪胎朝下、車身扶正，以低於 18 km/h 的速度著地。'];
          if(garage?.active.handling.landingAssist)steps[2]=descentGuide;
          guide.querySelector('ol').replaceChildren(...steps.map(text => { const li=document.createElement('li');li.textContent=text;return li; }));
        }
      }
    };
  }
};
