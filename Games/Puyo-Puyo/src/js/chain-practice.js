import { PRACTICE_BOARDS, cellKey, settledPlacement, tracePracticeMove, predictionMatches } from './chain-practice-rules.js';

const L = window.PuyoLogic;
const M = window.PuyoMissions;
const colors = { red: '紅', green: '綠', blue: '藍', yellow: '黃', purple: '紫' };
const direction = ['上', '右', '下', '左'];
const predictionLabels = { first: '首消', fall: '會掉落', second: '第二次消除' };
const noneLabels = { first: '沒有首消', fall: '沒有氣泡掉落', second: '沒有第二組' };
const prompts = {
  first: '先排好落點，再圈選第一批會消除的氣泡。虛線圈是即將落下的一對，也可以圈選。',
  fall: '圈出第一次消除後會離開原位、往下落的氣泡。',
  second: '在現有位置圈出第二批會消除的每一顆氣泡。',
};

const field = document.querySelector('#practice-field');
const title = document.querySelector('#practice-board-title');
const pairLabel = document.querySelector('#practice-pair');
const position = document.querySelector('#practice-position');
const placement = document.querySelector('#practice-placement');
const actionTitle = document.querySelector('#practice-action-title');
const instructions = document.querySelector('#practice-instructions');
const predictions = document.querySelector('#practice-predictions');
const selection = document.querySelector('#practice-selection');
const noneChoice = document.querySelector('#select-none');
const clearSelection = document.querySelector('#clear-selection');
const status = document.querySelector('#practice-status');
const steps = document.querySelector('#practice-steps');
const previous = document.querySelector('#practice-back-step');
const next = document.querySelector('#practice-next');
const reset = document.querySelector('#practice-reset');
const boardButtons = [...document.querySelectorAll('[data-board]')];
const predictionButtons = [...predictions.querySelectorAll('button')];

const attempts = new Map();
let current;
let cursor = null;
const fieldCells = new Map();

for (let row = L.ROWS - 6; row < L.ROWS; row += 1) {
  for (let col = 0; col < L.COLS; col += 1) {
    const key = cellKey(row, col);
    const cell = document.createElement('button');
    const bubble = document.createElement('span');
    cell.type = 'button';
    cell.className = 'practice-cell';
    cell.dataset.cell = key;
    cell.tabIndex = -1;
    bubble.className = 'practice-bubble';
    bubble.setAttribute('aria-hidden', 'true');
    cell.append(bubble);
    field.append(cell);
    fieldCells.set(key, { cell, bubble, row, col });
  }
}

function makeAttempt(definition) {
  const { axis, child } = definition;
  const { col, rot } = definition.placement ?? { col: 1, rot: 1 };
  return {
    definition,
    board: M.boardFromLines(definition.lines),
    pair: M.pairOf(axis, child, col, rot),
    groups: { first: new Set(), fall: new Set(), second: new Set() },
    prediction: definition.placement ? 'second' : 'first',
    result: null,
    step: 0,
    notice: '',
  };
}

function setText(element, value) {
  if (element.textContent !== value) element.textContent = value;
}

function showBoard(id) {
  if (!attempts.has(id)) attempts.set(id, makeAttempt(PRACTICE_BOARDS.find((board) => board.id === id)));
  current = attempts.get(id);
  cursor = null;
  render();
}

function replayFrame(current, placed) {
  const { result, step } = current;
  if (!result) {
    return {
      board: placed.board,
      incoming: new Map(placed.cells.map(({ r, c, kind }) => [cellKey(r, c), kind])),
    };
  }
  if (step === 0) return { board: placed.board };
  if (step === 1) return { board: result.afterFirst, removed: placed.board };
  if (step === 2) {
    return {
      board: result.fall.board,
      moved: new Map(result.fall.moves.map(({ toRow, col, fromRow }) => [cellKey(toRow, col), toRow - fromRow])),
    };
  }
  return { board: result.afterSecond, removed: result.fall.board };
}

function renderField(placed) {
  const { board, incoming, removed, moved } = replayFrame(current, placed);
  const checked = current.groups[current.prediction];
  const focusedCell = document.activeElement?.dataset.cell;
  let firstSelectable = null;

  for (const [key, { cell, bubble, row, col }] of fieldCells) {
    const color = board[row][col];
    const popped = !color && removed?.[row][col];
    const kind = incoming?.get(key);
    const fall = moved?.get(key);
    const selectable = !current.result && Boolean(color);
    cell.disabled = !selectable;
    if (selectable && firstSelectable === null) firstSelectable = key;
    cell.classList.toggle('is-incoming', Boolean(kind));
    cell.classList.toggle('is-popped', Boolean(popped));
    cell.classList.toggle('is-fallen', Boolean(fall));
    cell.setAttribute('aria-label', `第 ${col + 1} 欄，距底部第 ${L.ROWS - row} 格，${
      color || popped ? `${colors[color || popped]}色${popped ? '已消除' : '氣泡'}` : '空格'
    }${kind ? `，待落下的${kind === 'axis' ? '主泡' : '副泡'}` : ''}${fall ? `，已向下移 ${fall} 格` : ''}`);
    if (selectable) cell.setAttribute('aria-pressed', String(checked.has(key)));
    else cell.removeAttribute('aria-pressed');
    if (color || popped) bubble.dataset.color = color || popped;
    else delete bubble.dataset.color;
    bubble.textContent = popped ? '×' : fall ? '↓' : colors[color] ?? '';
  }

  if (cursor === null || fieldCells.get(cursor).cell.disabled) cursor = firstSelectable;
  for (const [key, { cell }] of fieldCells) cell.tabIndex = key === cursor ? 0 : -1;
  if (focusedCell && cursor && focusedCell !== cursor && fieldCells.get(focusedCell)?.cell.disabled) {
    fieldCells.get(cursor).cell.focus();
  }
}

function countSelected(key) {
  if (current.groups[key].has('none')) return '無';
  return `${current.groups[key].size} 顆`;
}

function judge(key) {
  const expected = current.result.expected[key];
  const selected = current.groups[key];
  if (expected.length === 0) return selected.has('none');
  return predictionMatches(selected, expected);
}

function feedback() {
  const { definition, result, step } = current;
  if (step === 0) return '氣泡已就位。下一步看看哪些氣泡先消除。';
  if (step === 1) {
    const count = result.expected.first.length;
    return count ? `第一次消除 ${count} 顆氣泡。標有 × 的位置已空出來。` : '沒有四顆同色氣泡相連，這次落下沒有消除。';
  }
  if (step === 2) {
    const count = result.fall.moves.length;
    return count ? `有 ${count} 顆氣泡往下落。箭頭標記它們落定的位置。` : '沒有氣泡落下，盤面維持原樣。';
  }

  if (definition.placement) {
    const cause = result.second.length
      ? '第 3 欄的紅色支撐泡第一次就被消除，上方藍泡往下掉一格，接成四顆藍泡。'
      : '第 3 欄的綠色支撐泡留在原位，上方藍泡沒有下降，只有三顆藍泡相連。';
    return `${judge('second') ? '預測正確。' : '再對照泡泡的位置。'}${cause}`;
  }

  const verdicts = Object.entries(predictionLabels).map(([key, label]) => `${label}${judge(key) ? '圈對了' : '需要再試'}`);
  const summary = result.second.length ? '這手打出二連鎖。' : '這手沒有打出二連鎖。';
  return `${summary}${verdicts.join('、')}。`;
}

function render() {
  const { definition, pair, prediction, result, step } = current;
  const challenge = !definition.placement;
  const placed = settledPlacement(L, current.board, pair);
  for (const button of boardButtons) button.setAttribute('aria-pressed', String(button.dataset.board === definition.id));
  setText(title, definition.title);
  setText(pairLabel, `這對氣泡　${colors[pair.axis]}主泡・${colors[pair.child]}副泡`);
  setText(position, `主泡在第 ${pair.col + 1} 欄，副泡在${direction[pair.rot]}方`);
  placement.hidden = !challenge || Boolean(result);
  predictions.hidden = !challenge || Boolean(result);
  selection.hidden = Boolean(result);
  setText(noneChoice, noneLabels[prediction]);
  const choseNone = current.groups[prediction].has('none');
  noneChoice.setAttribute('aria-pressed', String(choseNone));
  clearSelection.disabled = current.groups[prediction].size === 0;
  for (const button of predictionButtons) {
    const key = button.dataset.prediction;
    button.setAttribute('aria-pressed', String(key === prediction));
    setText(button, `${predictionLabels[key]} · ${countSelected(key)}`);
  }

  steps.hidden = !result;
  for (const [index, name] of [...steps.children].entries()) {
    if (result && step === index) name.setAttribute('aria-current', 'step');
    else name.removeAttribute('aria-current');
  }
  previous.hidden = !result || step === 0;
  next.hidden = challenge && Boolean(result) && step === 3;
  next.textContent = !result ? '落下並驗證' : [
    '看第一次消除', '看重力落下', '看第二次消除', definition.id === 'a' ? '對照盤面 B' : '前往獨立挑戰',
  ][step];

  if (result) {
    setText(actionTitle, ['氣泡落定', '第一次消除', '重力落下', result.second.length ? '第二次消除' : '連鎖結束'][step]);
    setText(instructions, '');
    setText(status, feedback());
  } else {
    setText(actionTitle, challenge ? '預測這一手' : '先猜第二組');
    const prompt = challenge ? prompts[prediction] : '依照虛線落點，圈選第二批會消除的每一顆氣泡。';
    setText(instructions, definition.id === 'b' ? `B 與 A 只差第 3 欄的一顆支撐泡。${prompt}` : prompt);
    setText(status, current.notice || (choseNone ? `已選擇${noneLabels[prediction]}。` : `已圈選 ${countSelected(prediction)}。`));
  }
  renderField(placed);
}

for (const button of boardButtons) button.addEventListener('click', () => showBoard(button.dataset.board));
for (const button of predictionButtons) button.addEventListener('click', () => {
  current.prediction = button.dataset.prediction;
  current.notice = '';
  render();
});

for (const button of placement.querySelectorAll('button')) button.addEventListener('click', () => {
  const action = button.dataset.place;
  const pair = action === 'rotate'
    ? L.rotatePair(current.board, current.pair, 1)
    : L.movePair(current.board, current.pair, 0, action === 'left' ? -1 : 1);
  if (!pair || pair === current.pair) return;
  const hadSelection = Object.values(current.groups).some((group) => group.size);
  current.pair = pair;
  for (const group of Object.values(current.groups)) group.clear();
  current.prediction = 'first';
  current.notice = hadSelection ? '落點已變更，請重新圈選。' : '';
  render();
});

field.addEventListener('click', (event) => {
  const key = event.target.closest('button')?.dataset.cell;
  if (!key || current.result) return;
  cursor = key;
  current.notice = '';
  const group = current.groups[current.prediction];
  group.delete('none');
  if (group.has(key)) group.delete(key);
  else group.add(key);
  render();
});

field.addEventListener('keydown', (event) => {
  const offsets = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
  const offset = offsets[event.key];
  if (!offset || current.result) return;
  event.preventDefault();
  const cells = [...fieldCells.values()].filter(({ cell }) => !cell.disabled);
  const { row, col } = fieldCells.get(event.target.dataset.cell ?? cursor);
  const [dr, dc] = offset;
  const candidates = cells.filter((cell) => dr ? (cell.row - row) * dr > 0 : (cell.col - col) * dc > 0);
  const distance = (cell) => dr ? Math.abs(cell.row - row) + 2 * Math.abs(cell.col - col)
    : Math.abs(cell.col - col) + 2 * Math.abs(cell.row - row);
  candidates.sort((a, b) => distance(a) - distance(b));
  if (candidates.length) {
    cursor = candidates[0].cell.dataset.cell;
    renderField(settledPlacement(L, current.board, current.pair));
    candidates[0].cell.focus();
  }
});

noneChoice.addEventListener('click', () => {
  const group = current.groups[current.prediction];
  if (group.has('none')) group.delete('none');
  else {
    group.clear();
    group.add('none');
  }
  current.notice = '';
  render();
});

clearSelection.addEventListener('click', () => {
  current.groups[current.prediction].clear();
  current.notice = '';
  render();
  fieldCells.get(cursor)?.cell.focus();
});

previous.addEventListener('click', () => {
  current.step -= 1;
  render();
  if (previous.hidden) next.focus();
});

next.addEventListener('click', () => {
  if (!current.result) {
    const missing = Object.keys(current.groups).filter((key) => !current.definition.placement || key === 'second')
      .find((key) => current.groups[key].size === 0);
    if (missing) {
      current.prediction = missing;
      current.notice = `請先圈選「${predictionLabels[missing]}」的氣泡。`;
      render();
      fieldCells.get(cursor)?.cell.focus();
      return;
    }
    current.result = tracePracticeMove(L, settledPlacement(L, current.board, current.pair).board);
  } else if (current.step < 3) {
    current.step += 1;
  } else {
    const id = current.definition.id === 'a' ? 'b' : 'challenge';
    showBoard(id);
    boardButtons.find(({ dataset }) => dataset.board === id).focus();
    return;
  }
  render();
  if (next.hidden) reset.focus();
});

reset.addEventListener('click', () => {
  const id = current.definition.id;
  attempts.delete(id);
  showBoard(id);
});

showBoard('a');
