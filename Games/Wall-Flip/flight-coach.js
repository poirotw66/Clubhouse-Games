/* Skill objectives and coaching read the simulation; they never control it or alter scores. */
(function (global) {
  'use strict';
  const TAU = Math.PI * 2;
  const limits = Object.freeze({ tilt: 25 * Math.PI / 180, descent: 5, spin: 2.5 });
  const targetLimits = Object.freeze({ tilt: 6.25 * Math.PI / 180, descent: 6 / 3.6, spin: 2.5 });
  function tiltOf(angle, pitch = 0) {
    const wrapped = ((angle % TAU) + TAU) % TAU;
    return Math.max(Math.min(wrapped, TAU - wrapped), Math.abs(pitch));
  }
  function orientation(state) {
    const roll = state.mode === 'road' ? 0 : state.roll;
    const pitch = state.mode === 'road' ? state.th : state.pitch;
    return {roll, pitch, tilt:tiltOf(roll,pitch), level:Math.cos(roll)*Math.cos(pitch)};
  }
  function analyse(state) {
    const tilt = Math.max(0, state.tilt || 0);
    const descent = Math.max(0, -(state.vy || 0));
    const spin = Math.abs(state.rw || 0);
    const airborne = state.mode === 'air';
    let stage = 'runup', action = 'drive';
    if (state.mode === 'landed') { stage = 'landed'; action = 'landed'; }
    else if (state.mode === 'crash') { stage = 'crash'; action = state.reason || 'tilt'; }
    else if (airborne) {
      stage = state.vy > 0 ? 'climb' : 'descent';
      if (state.air <= 0) action = 'empty';
      else if (tilt > limits.tilt) action = 'level';
      else if (spin > limits.spin) action = 'damp';
      else if (descent > limits.descent) action = 'brake';
      else action = stage === 'climb' ? 'coast' : 'hold';
    } else if (state.u >= 0) {
      stage = 'wall'; action = state.th > Math.PI / 2 ? 'stick' : 'prepare';
    }
    return { stage, action, tilt, descent, spin,
      // This is a current-state envelope, not a probability or impact prediction.
      aligned: airborne && tilt <= limits.tilt,
      slow: airborne && descent <= limits.descent,
      settled: airborne && spin <= limits.spin,
      targetAligned: airborne && tilt <= targetLimits.tilt,
      targetSlow: airborne && descent <= targetLimits.descent,
      targetSettled: airborne && spin <= targetLimits.spin,
      targetZone: airborne && tilt <= targetLimits.tilt && descent <= targetLimits.descent,
    };
  }
  const words = {
    tc: {
      stages:{runup:'01 加速助跑',wall:'02 攀上弧牆',climb:'03 起飛翻滾',descent:'04 準備落地',landed:'著陸成功',crash:'這次先記住一件事'},
      actions:{drive:'按住油門一路上牆，先別用噴射器。',prepare:'繼續油門；彎過頭頂前準備按住吸附。',stick:'反翹段：油門＋吸附一起按住，直到離牆。',level:'用單側噴射把車身轉正；接近水平就放開。',damp:'停止單側翻滾，讓轉速收住；先求穩再求圈數。',brake:'輪胎已朝下：按 B 或雙鍵噴射減緩下墜，留意空氣。',coast:'姿態已扶正；還在上升，放開噴射保留空氣。',hold:'保持輪胎朝下，放開單側噴射，穩住迎接地面。',empty:'空氣用盡：放開噴射；下一輪少做一次修正。',landed:'漂亮落地。下一趟試著收得更穩。',fall:'下次先練吸附：反翹段持續按住 X，再追翻滾。',wall:'下次先留出離牆距離，再開始翻滾。',tilt:'下次提早轉正，輪胎朝下後放開單側噴射。',hard:'下次更早扶正，再用雙鍵噴射減速；別等到貼地。'},
      keys:{drive:'SPACE / W',prepare:'SPACE ＋ 準備 X',stick:'SPACE ＋ X',level:'← 或 → / A 或 D',damp:'放開 ← →',brake:'B / ← ＋ →',coast:'放開 ← →',hold:'保持姿態',empty:'重新規劃用氣'},
      checkpoint:'助跑 → 上牆 → 離牆 → 落地',tilt:'姿態',descent:'下墜',spin:'轉速',live:'目前狀態，不代表落地保證',fold:'收起教練',unfold:'展開教練'
    },
    en: {
      stages:{runup:'01 Build speed',wall:'02 Climb the wall',climb:'03 Airborne',descent:'04 Landing approach',landed:'Touchdown confirmed',crash:'One thing to try next'},
      actions:{drive:'Hold the throttle all the way up. Save the jets for flight.',prepare:'Keep driving. Get ready to hold suction over the overhang.',stick:'Overhang: hold throttle + suction until you leave the wall.',level:'Use one jet to roll upright. Release it as you reach level.',damp:'Release the single jet to settle rotation. Stability before rolls.',brake:'Tires down: hold B or both jets to slow descent. Watch your air.',coast:'Aligned and still climbing. Release the jets to save air.',hold:'Keep tires down. Release the single jet and settle for touchdown.',empty:'Out of air. Next run, make fewer corrections.',landed:'Clean touchdown. Try a softer, flatter landing next run.',fall:'Next run: hold suction over the entire overhang before chasing rolls.',wall:'Next run: clear the wall before starting a roll.',tilt:'Next run: level out earlier and release the single jet when upright.',hard:'Next run: level out earlier, then hold B or both jets to slow descent.'},
      keys:{drive:'SPACE / W',prepare:'SPACE + prepare X',stick:'SPACE + X',level:'← or → / A or D',damp:'Release ← →',brake:'B / ← + →',coast:'Release ← →',hold:'Keep level',empty:'Plan your air'},
      checkpoint:'Run-up → Wall → Launch → Land',tilt:'Tilt',descent:'Descent',spin:'Spin',live:'Current state, not an impact prediction',fold:'Minimize coach',unfold:'Expand coach'
    }
  };
  // Run on fixed physics steps so a stalled render cannot lose a completed hold.
  function createSkyline() {
    let stage = 0, hold = 0, score = null;
    return {
      get stage() { return stage; },
      get progress() { return Math.min(1, hold / (stage === 0 ? 0.35 : 0.25)); },
      get score() { return score; },
      sample(dt, altitude, cosine, spin) {
        if (stage >= 2 || score !== null) return;
        const onTarget = stage === 0 ? cosine <= -0.55 : cosine >= Math.cos(limits.tilt) && Math.abs(spin) <= limits.spin;
        hold = altitude >= 8 && onTarget ? hold + dt : 0;
        if (this.progress >= 1 - 1e-8) { stage++; hold = 0; }
      },
      settle(result) {
        if (score !== null) return score;
        if (stage === 2 && result.win) stage = 3;
        // Only a complete chain banks points. Landing quality provides a replay target.
        score = stage === 3 ? 50 + result.soft + result.level : 0;
        return score;
      },
    };
  }

  const touchWords = {
    tc: {drive:'按住油門', prepare:'油門不放，準備吸附', stick:'按住油門＋吸附', level:'按左或右翻正',
      damp:'放開左右鍵', brake:'按住噴射', coast:'放開噴射', hold:'保持姿態', empty:'空氣用盡',
      fall:'反翹時持續按住吸附，等離開牆面再放開。', hard:'提早翻正，輪胎朝下時按住噴射減速。',
      assist:'放開著陸 · 按快降加速下降', assistDetail:'放開按鍵自動回正著陸。按住快降可加速下降，接近地面會自動減速。'},
    en: {drive:'Hold GO', prepare:'Hold GO · ready STICK', stick:'Hold GO + STICK', level:'Tap ← or →',
      damp:'Release ← →', brake:'Hold BOOST', coast:'Release BOOST', hold:'Keep level', empty:'Out of air',
      fall:'Hold STICK until you leave the wall.', hard:'Level earlier, then hold BOOST to slow the descent.',
      assist:'Release to land · DESCEND', assistDetail:'Release to level and land automatically. Hold DESCEND for a faster descent with automatic braking near the ground.'},
  };
  function touchCue(action) {
    switch (action) {
      case 'drive': case 'prepare': return ['drive'];
      case 'stick': return ['drive', 'stick', 'suck'];
      case 'level': return ['left','right'];
      case 'brake': return ['brake'];
      default: return [];
    }
  }
  function skylineCopy(en) {
    return en ? {
      name:'Skyline trio', steps:['Invert','Level','Land'], enabled:'On', disabled:'Off',
      brief:'Above 8 m, stay inverted for 0.35 s, then level for 0.25 s. Land to bank 50 + SOFT + LEVEL.',
      guide:['Stay inverted 0.35 s','Steady above 8 m','Land on tires'],
      miss:['Leave the wall upside down. Wait 0.35 s before rolling.', 'Settle upright for 0.25 s above 8 m.', 'Finish with a safe touchdown.'],
      best:'Best', complete:'Skyline cleared', retry:'Chain incomplete',
    } : {
      name:'高空三連技', steps:['倒掛','回正','著陸'], enabled:'開啟', disabled:'關閉',
      brief:'在 8 公尺以上倒掛 0.35 秒，再回正穩住 0.25 秒。著陸得 50 分，另加柔軟與水平分。',
      guide:['保持倒掛 0.35 秒','8 公尺以上穩住','輪胎朝下著陸'],
      miss:['離牆後先倒掛 0.35 秒，再開始翻轉。','在 8 公尺以上回正，穩住 0.25 秒。','最後一步，讓輪胎安全著地。'],
      best:'最佳', complete:'高空三連技達成', retry:'連段中斷',
    };
  }
  function mountSkyline({ language, mode }) {
    const key = 'wallflip.skyline.' + mode;
    let enabled = false, best = 0, run = null;
    try {
      enabled = localStorage.getItem('wallflip.skyline') === 'on';
      const value = Number(localStorage.getItem(key));
      if (Number.isInteger(value) && value >= 50 && value <= 100) best = value;
    } catch { /* In-memory progress remains available. */ }
    const live = document.createElement('div');
    live.className = 'wf-sky-live';
    live.hidden = true;
    live.innerHTML = '<ol><li></li><li></li><li></li></ol><span></span>';
    const report = document.createElement('div');
    report.className = 'wf-sky-report';
    report.hidden = true;
    const option = document.createElement('button');
    option.className = 'wf-sky-option';
    option.type = 'button';
    option.innerHTML = '<b></b><span></span><small></small>';
    const labels = () => skylineCopy(language() === 'en');
    let rendered = '';
    function refresh() {
      const t = labels();
      option.setAttribute('aria-pressed', String(enabled));
      option.querySelector('b').textContent = t.name + (best ? ' · ' + t.best + ' ' + best : '');
      option.querySelector('span').textContent = enabled ? t.enabled : t.disabled;
      option.querySelector('small').textContent = enabled ? t.brief : t.steps.join('  →  ');
    }
    option.addEventListener('click', () => {
      enabled = !enabled;
      try { localStorage.setItem('wallflip.skyline', enabled ? 'on' : 'off'); } catch { /* Session only. */ }
      refresh();
    });
    return {
      attach(host) { host.append(option); refresh(); }, refresh, live, report,
      begin(record) {
        run = record && enabled ? createSkyline() : null;
        live.hidden = !run; report.hidden = true; rendered = '';
      },
      get holdingInversion() { return run?.stage === 0 && run.progress > 0; },
      sample(dt, altitude, cosine, spin) { run?.sample(dt, altitude, cosine, spin); },
      finish(result) {
        if (!run) return;
        const score = run.settle(result);
        if (score > best) {
          best = score;
          try { localStorage.setItem(key, String(best)); } catch { /* Session only. */ }
          refresh();
        }
        report.hidden = false;
      },
      render() {
        if (!run) return;
        const pct = Math.floor(run.progress * 100);
        const signature = [language(), run.stage, pct, run.score].join('/');
        if (signature === rendered) return;
        rendered = signature;
        const t = labels();
        live.querySelectorAll('li').forEach((li, i) => {
          li.textContent = (i < run.stage ? '✓ ' : '') + t.steps[i];
          li.className = i < run.stage ? 'done' : i === run.stage ? 'current' : '';
          li.style.setProperty('--progress', pct + '%');
        });
        live.querySelector('span').textContent = t.guide[run.stage] || '';
        if (run.score !== null) {
          report.classList.toggle('success', run.score > 0);
          report.textContent = run.score > 0
            ? t.complete + ' · ' + run.score + ' / 100 · ' + t.best + ' ' + best
            : t.retry + ' ' + run.stage + '/3 · ' + t.miss[run.stage];
        }
      },
    };
  }
  function mount({ language, onRetry, mode, club, garage, onUpload, canUpload = () => false }) {
    let result = null, compact = true;
    const root = document.createElement('section');
    root.className = 'wf-flight-coach compact'; root.hidden = true; root.dataset.testid = 'flight-coach';
    root.setAttribute('aria-label','Flight coach');
    root.innerHTML = '<header><span data-flight-label></span><button type="button" data-flight-toggle aria-expanded="true">−</button></header><div class="wf-flight-body"><div class="wf-flight-checkpoints" aria-hidden="true"></div><div class="wf-flight-instruction" aria-live="polite"><strong data-flight-stage></strong><p data-flight-action></p></div><kbd data-flight-keys></kbd><div class="wf-flight-metrics"><span data-coach-metric="tilt"></span><span data-coach-metric="descent"></span><span data-coach-metric="spin"></span></div><small data-flight-caveat></small></div>';
    const skyline = mountSkyline({ language, mode });
    root.append(skyline.live);
    document.body.append(root);
    let lastCue;
    function highlight(action) {
      if (lastCue === action) return;
      lastCue = action;
      const keys = touchCue(action);
      document.querySelectorAll('#pad [data-act]').forEach(button => {
        button.classList.toggle('wf-cue', keys.includes(button.dataset.act));
      });
    }
    const review = document.createElement('aside'); review.className='wf-flight-review'; review.hidden=true; review.dataset.testid='flight-review';
    review.innerHTML='<span data-review-label></span><strong data-review-title></strong><p data-review-tip></p><button type="button" data-coach-retry></button>';
    const reviewContainer = mode === '3d' ? document.getElementById('result') : document.body;
    review.querySelector('[data-coach-retry]').before(skyline.report);
    reviewContainer.append(review);
    const upload = document.createElement('button');
    upload.type='button'; upload.className='wf-upload-score'; upload.hidden=true; upload.dataset.testid='upload-score';
    upload.addEventListener('click', () => onUpload?.());
    review.append(upload);
    club?.attachCoach(root.querySelector('.wf-flight-body'), review);
    garage?.attachCoach(root.querySelector('.wf-flight-body'));
    garage?.attach(review, true);
    const $ = selector => root.querySelector(selector);
    const text = (el, value) => { if (el.textContent !== value) el.textContent = value; };
    const strings = () => words[language() === 'en' ? 'en' : 'tc'];
    $('[data-flight-toggle]').addEventListener('click', () => {
      compact = !compact; root.classList.toggle('compact',compact); $('[data-flight-toggle]').setAttribute('aria-expanded',String(!compact));
      $('[data-flight-toggle]').blur();
    });
    review.addEventListener('click', event => event.stopPropagation());
    review.querySelector('button').addEventListener('click', () => { onRetry(); review.querySelector('button').blur(); });
    // Each view owns its retry shortcuts and leaves focused controls to the browser.
    function begin(record=true) {
      skyline.begin(record);
      club?.begin(record);
      result = null;
      review.hidden = true;
    }
    function finish(outcome, record=true) {
      if (result) return;
      result = { ...outcome };
      skyline.finish(result);
      club?.finish(result, record);
    }
    function render(state, { active, reviewing, blocked=false } = {}) {
      root.hidden=!active || blocked; review.hidden=!reviewing || blocked || !result;
      const w=strings();
      const touch = mode === '2d' ? navigator.maxTouchPoints > 0 || 'ontouchstart' in window : document.getElementById('pad')?.classList.contains('show');
      const cues = touchWords[language() === 'en' ? 'en' : 'tc'];
      if (!root.hidden || !review.hidden) skyline.render();
      if (root.hidden || !touch) highlight('');
      upload.hidden=!result?.win || !canUpload();
      upload.textContent=language()==='en' ? 'Upload this score' : '上傳這次成績';
      club?.render(state);
      garage?.refresh();
      if (!root.hidden) {
        const a=analyse(state);
        root.dataset.flightStage=a.stage;
        root.dataset.mode=mode;
        text($('[data-flight-label]'), language()==='en' ? 'Flight coach' : '飛行教練');
        text($('.wf-flight-checkpoints'),w.checkpoint);
        text($('[data-flight-stage]'),w.stages[a.stage]);text($('[data-flight-action]'),w.actions[a.action] || w.actions.tilt);
        if (touch && a.action === 'brake') text($('[data-flight-action]'),cues.hard);
        text($('[data-flight-keys]'),(touch ? cues : w.keys)[a.action] || '');
        const invertedHold = skyline.holdingInversion && state.mode === 'air';
        const assisted = garage?.active.handling.landingAssist && state.mode === 'air';
        if (touch) highlight(invertedHold || assisted ? '' : a.action);
        if (invertedHold) {
          text($('[data-flight-action]'),language()==='en'?'Wait for the first check before rolling upright.':'等倒掛亮起勾號後再開始翻轉。');
          text($('[data-flight-keys]'),language()==='en'?'Stay inverted':'保持倒掛');
        } else if (assisted && a.action !== 'empty') {
          text($('[data-flight-action]'),touch ? cues.assistDetail : language()==='en'?'B / both jets push toward the roof. Release for assisted landing. Hold X / ↓ for faster descent with braking near the ground.':'B／雙鍵向車頂噴射；放開自動回正著陸。X／↓ 快降，近地面會自動減速。');
          text($('[data-flight-keys]'),touch ? cues.assist : language()==='en'?'B boost · release to land · X / ↓ descend':'B 噴射 · 放開著陸 · X／↓ 快降');
        }
        const airborne=state.mode==='air'; root.classList.toggle('airborne',airborne);
        const values=[['tilt',a.tilt*180/Math.PI,25,'°',a.aligned,a.targetAligned],['descent',a.descent*3.6,18,' km/h',a.slow,a.targetSlow],['spin',a.spin,2.5,' rad/s',a.settled,a.targetSettled]];
        for(const [name,value,limit,unit,ok,targetOk] of values){const el=$('[data-coach-metric="'+name+'"]');text(el,w[name]+' '+value.toFixed(name==='spin'?1:0)+unit+' / '+limit+unit+(targetOk?' ★':''));el.classList.toggle('within',ok);el.classList.toggle('target',Boolean(targetOk));}
        text($('[data-flight-caveat]'),w.live);
        $('[data-flight-toggle]').setAttribute('aria-expanded',String(!compact));
        text($('[data-flight-toggle]'),compact?'+':'−'); $('[data-flight-toggle]').setAttribute('aria-label',compact?w.unfold:w.fold);
      }
      if (!review.hidden) {
        const en = language()==='en';
        review.classList.toggle('cleared', result.win);
        text(review.querySelector('[data-review-label]'), en ? 'Landing review' : '落地回顧');
        const title = result.win
          ? (en ? 'Touchdown' : '輪胎著地') + ' · ' + result.rolls + (en ? ' rolls' : ' 圈')
          : (en ? 'Try again' : '再試一次');
        text(review.querySelector('[data-review-title]'), title);
        const tip = !result.win ? (touch && ['fall','hard'].includes(result.reason) && cues[result.reason]) || w.actions[result.reason] || w.actions.tilt
          : result.soft < 20 ? (en ? 'Start braking a little higher.' : '下次提早一點減速，讓輪胎輕輕碰地。')
          : result.level < 15 ? (en ? 'Release the roll earlier to settle the body.' : '提早放開翻滾鍵，讓車身在著地前回正。')
          : (en ? 'Soft and level. Try another roll at the top.' : '又穩又輕！下次試著在最高點多翻一圈。');
        text(review.querySelector('[data-review-tip]'), tip);
        text(review.querySelector('[data-coach-retry]'), touch ? (en ? 'Drive again' : '再開一次') : en ? 'Drive again · Space' : '再開一次 · 空白鍵');
      }
    }
    return {begin,finish,render,skyline};
  }
  global.WallFlipFlight=Object.freeze({tiltOf,orientation,analyse,limits,targetLimits,createSkyline,touchCue,mount});
})(globalThis);
