(function (global) {
  'use strict';
  global.ClubEdition?.presentGame('24', '魔法氣泡', '星靈對決');
  const { trial, drop, solutions } = global.SpiritRules;
  const audio = global.PuyoAudio;
  const $ = id => document.getElementById('spirit-' + id);
  const court = $('court');
  const grid = $('grid');
  const status = $('status');
  const colors = ['', '珊瑚紅', '薄荷綠', '天藍', '金黃'];
  const signs = ['', '♥', '✤', '◆', '★'];
  const key = 'bubble:constellation:v1';
  const spirits = [
    {name: '鏡湖狐', power: '鏡像', line: '失手時，棋盤會左右翻轉。', hue: '#65eddc'},
    {name: '暮光梟', power: '換色', line: '失手時，所有氣泡會換色。', hue: '#ffc473'},
    {name: '彗尾龍', power: '星移', line: '失手時，翻轉棋盤並換色。', hue: '#ee98ff'},
  ];
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches ||
    global.PuyoJuice.loadSettings().fx !== 'full';
  let index = 0, misses = 0, hinted = false, turn = 0;
  let puzzle, busy, result, steps;
  let best = Array(9).fill(0);
  let canSave = true;
  try {
    const local = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(local) && local.length === 9 && local.every(n => Number.isInteger(n) && n >= 0 && n <= 3)) best = local;
  } catch { canSave = false; }

  function portrait(id) {
    const mask = [
      '<path d="M30 59 19 6 61 33 103 6 92 59" fill="#17627a"/><path d="M33 45 29 22 52 38 M70 38 94 22 89 45" fill="#f68799"/>',
      '<path d="M26 65 Q4 47 9 12 Q40 35 55 19 L68 19 Q87 33 113 12 Q118 53 95 65" fill="#863f3c"/>',
      '<path d="M38 51 Q9 31 33 2 Q37 29 53 23 L67 23 Q85 26 88 2 Q111 34 82 51 M26 39 3 27 11 65 34 76 M89 41 118 29 110 67 90 74" fill="#ffc662"/>'
    ][id];
    return '<svg viewBox="0 0 120 112"><circle cx="60" cy="56" r="48" fill="#261b4d" stroke="currentColor" stroke-dasharray="5 5"/>'+
      mask+'<path fill="currentColor" d="M20 72 Q13 24 60 22 Q107 24 100 72 Q98 96 60 106 Q22 96 20 72"/> '+
      '<path d="M19 61 Q22 29 60 31 Q98 29 101 61 Q92 55 84 73 Q70 92 60 92 Q43 86 35 73 Q27 54 19 61" fill="#311e55"/>'+
      '<path d="M60 18 68 33 60 44 52 33Z" fill="#fff6b3"/>'+
      [41,79].map(x => '<circle cx="'+x+'" cy="56" r="14" fill="currentColor"/><ellipse cx="'+x+'" cy="56" rx="8" ry="11" fill="#24163e"/><circle cx="'+(x-3)+'" cy="51" r="3" fill="white"/>').join('')+
      '<path d="M54 67 66 67 60 75Z" fill="#ffd488"/><path d="M38 92 60 99 82 92 60 110Z" fill="#fea357"/><circle cx="60" cy="99" r="5" fill="#fff8d5"/></svg>';
  }
  function createButton(text, action) {
    const el = document.createElement('button');
    el.type = 'button';
    el.textContent = text;
    el.onclick = action;
    return el;
  }
  function bubble(color) {
    const orb = document.createElement('i');
    orb.className = 'spirit-orb pigment-' + color;
    orb.textContent = signs[color];
    orb.title = colors[color];
    return orb;
  }
  const columns = Array.from({length: 6}, (_, c) => {
    const column = createButton('', () => play(c));
    column.dataset.col = c;
    grid.append(column);
    return column;
  });

  function paint(board, moves = []) {
    columns.forEach((button, col) => {
      const stack = [];
      button.classList.remove('spark');
      const label = document.createElement('b');
      label.textContent = col+1;
      button.replaceChildren(label);
      for (let r = board.length - 1; r >= 0; r--) {
        const color = board[r][col];
        if (!color) continue;
        const orb = bubble(color);
        stack.push(colors[color]);
        orb.dataset.row = r;
        button.append(orb);
        const move = moves.find(m => m.col === col && m.toRow === r);
        if (move && !reduced()) {
          orb.animate([{transform: 'translateY(-'+(r-move.fromRow)*105+'%)'}, {transform:'translateY(0)'}],
            {duration:240, easing:'cubic-bezier(.45,.1,.65,1.25)'});
        }
      }
      button.setAttribute('aria-label','第 '+(col+1)+' 欄，由下而上 '+(stack.join('、') || '空白'));
    });
  }

  function updatePanel() {
    $('hint').hidden = Boolean(result);
    $('next').hidden = !result;
    $('report').hidden = !result;
    $('next').textContent = result === 'win' ? index === 8 ? '回到首關' : '下一題 →' : '再戰一次';
    $('reset').textContent = result ? '重玩本題' : '復原起手';
    $('reset').disabled = busy || (!result && steps === 0);
    $('hint').disabled = busy;
    const hand = $('hand');
    hand.replaceChildren();
    const target = document.createElement('strong');
    target.textContent = puzzle.target + ' 連鎖破盾';
    const hearts = document.createElement('b');
    hearts.textContent = '♥'.repeat(3-misses)+'♡'.repeat(misses);
    hand.append(hearts, target);
    if (puzzle.hand.length && !result) {
      hand.append('觸媒');
      for (const color of puzzle.hand) hand.append(bubble(color));
    }
    for (const button of columns) button.setAttribute('aria-disabled', String(busy || Boolean(result)));
    for (const button of $('rounds').children) {
      const id = Number(button.dataset.stage);
      button.textContent = '第'+(id%3+1)+'題 '+'★'.repeat(best[id])+'☆'.repeat(3-best[id]);
    }
  }
  function openTrial(n) {
    index = n;
    misses = 0;
    hinted = false;
    const enemy = Math.floor(n/3);
    const spirit = spirits[enemy];
    court.style.setProperty('--spirit', spirit.hue);
    $('name').textContent = spirit.name+'　·　'+spirit.power;
    $('remark').textContent = spirit.line;
    $('art').innerHTML = portrait(enemy);
    $('map').replaceChildren(...spirits.map((entry, i) => {
      const button = createButton(entry.name, () => openTrial(i*3));
      button.setAttribute('aria-pressed',String(i === enemy));
      return button;
    }));
    $('rounds').replaceChildren(...[0,1,2].map(i => {
      const stage = enemy*3+i;
      const button = createButton('', () => openTrial(stage));
      button.dataset.stage = stage;
      button.setAttribute('aria-pressed',String(stage === index));
      return button;
    }));
    reset();
  }

  function reset(message) {
    turn++;
    busy = false;
    result = null;
    steps = 0;
    $('chain').hidden = true;
    puzzle = trial(index, misses);
    status.textContent = message || '依序點欄或按 1–6 落下觸媒。四顆同色相連就消除，讓下一組接著落下。';
    paint(puzzle.board);
    updatePanel();
  }
  function finish(won) {
    result = won ? 'win' : 'loss';
    busy = false;
    if (won) {
      const points = Math.max(1, 3 - misses - Number(hinted));
      best[index] = Math.max(best[index], points);
      try { localStorage.setItem(key, JSON.stringify(best)); } catch { canSave = false; }
      status.textContent = '破盾成功　'+'★'.repeat(points)+'　累計 '+best.reduce((a,b) => a+b, 0)+' / 27 星'+(canSave ? '' : '（本次限定）');
      audio.playWin();
    } else {
      status.textContent = '星靈守住了護盾。再試一次，看看提示建議的落點。';
      audio.playLose();
    }
    updatePanel();
    $('next').focus({preventScroll:true});
  }

  const wait = ms => new Promise(resolve => setTimeout(resolve, reduced() ? 75 : ms));
  async function play(column) {
    if (busy || result) return;
    busy = true;
    steps++;
    const token = ++turn;
    const valid = () => turn === token && court.open;
    const sequence = drop(puzzle.board, column, puzzle.hand[0]);
    puzzle.hand = puzzle.hand.slice(1);
    puzzle.board = sequence.board;
    updatePanel();
    $('chain').hidden = true;
    paint(sequence.placed, [{col:column, fromRow:6, toRow:sequence.landing}]);
    status.textContent = '觸媒落在第 '+(column+1)+' 欄。';
    audio.playLand();
    await wait(300);
    if (!valid()) return;
    for (const [i, wave] of sequence.waves.entries()) {
      audio.playPop(i+1);
      $('chain').hidden = false;
      $('chain').textContent = (i+1)+' 連鎖';
      status.textContent = '護盾剩下 '+Math.max(0, puzzle.target-1-i)+' 層。';
      if (!reduced()) $('art').animate([{transform:'translateY(-9px) rotate(10deg)'},{transform:'none'}], 330);
      for (const group of wave.groups) for (const {r,c} of group.cells) {
        const orb = columns[c].querySelector('[data-row="'+r+'"]');
        if (!reduced()) orb.classList.add('burst');
        else orb.style.outline = '3px solid white';
      }
      await wait(390);
      if (!valid()) return;
      paint(wave.board,wave.moves);
      await wait(310);
      if (!valid()) return;
    }
    if (sequence.waves.length >= puzzle.target) return finish(true);
    $('chain').hidden = true;
    if (puzzle.hand.length) {
      busy = false;
      updatePanel();
      status.textContent = '還有一枚觸媒，下一手要連續消除 '+puzzle.target+' 次。';
      return;
    }
    if (++misses === 3) return finish(false);
    const enemy = spirits[Math.floor(index/3)];
    audio.playRotate();
    reset(enemy.name+'使出「'+enemy.power+'」，失去一顆心。再觀察一次。');
  }

  $('hint').onclick = () => {
    hinted = true;
    const path = solutions(puzzle)[0];
    if (!path) {
      reset('這一步已無法破盾，已復原起手。再按提示查看落點。');
      return;
    }
    status.textContent = '試試第 '+(path[0]+1)+' 欄，留意會落下的色塊。使用提示少一星。';
    columns[path[0]].classList.add('spark');
  };
  $('reset').onclick = () => {
    if (result) openTrial(index);
    else reset();
  };
  $('next').onclick = () => openTrial(result === 'win' ? (index+1)%9 : index);
  $('exit').onclick = () => court.close();
  court.addEventListener('close', () => { if (!court.open) turn++; });
  document.addEventListener('keydown', event => {
    if (!court.open || event.defaultPrevented) return;
    if (/^[1-6]$/.test(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      if (!event.repeat) play(Number(event.key)-1);
    }
  });
  global.openSpiritCourt = toggleMute => {
    const updateAudio = () => { $('sound').textContent = audio.isMuted() ? '開啟音效' : '靜音'; };
    $('sound').onclick = () => { toggleMute(); updateAudio(); };
    updateAudio();
    const next = best.indexOf(0);
    openTrial(next < 0 ? 0 : next);
    court.showModal();
  };
})(window);
