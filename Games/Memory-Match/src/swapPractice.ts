type Slot = 0 | 1 | 2 | 3 | 4 | 5;
type Six<T> = readonly [T, T, T, T, T, T];
type Pair<T> = readonly [T, T];

export const PRACTICE_SLOTS: Six<Slot> = [0, 1, 2, 3, 4, 5];

export const PRACTICE_FACES = {
  kite: { symbol: '🪁', name: '風箏' },
  pear: { symbol: '🍐', name: '梨子' },
  shell: { symbol: '🐚', name: '貝殼' },
  lantern: { symbol: '🏮', name: '燈籠' },
  leaf: { symbol: '🍁', name: '楓葉' },
  key: { symbol: '🔑', name: '鑰匙' },
} as const;

type Face = keyof typeof PRACTICE_FACES;

type PracticeBoard = {
  faces: Six<Face>;
  unseen: Pair<Slot>;
  swap: Pair<Slot>;
  target: Face;
};

export const GUIDED_BOARD: PracticeBoard = {
  faces: ['kite', 'pear', 'shell', 'pear', 'kite', 'shell'],
  unseen: [3, 5],
  swap: [0, 5],
  target: 'pear',
};

export const TRANSFER_BOARDS: readonly [PracticeBoard, ...PracticeBoard[]] = [
  {
    faces: ['key', 'lantern', 'leaf', 'lantern', 'leaf', 'key'],
    unseen: [0, 2],
    swap: [1, 4],
    target: 'leaf',
  },
  {
    faces: ['lantern', 'key', 'leaf', 'key', 'leaf', 'lantern'],
    unseen: [1, 5],
    swap: [2, 5],
    target: 'lantern',
  },
  {
    faces: ['leaf', 'key', 'lantern', 'key', 'leaf', 'lantern'],
    unseen: [0, 2],
    swap: [3, 0],
    target: 'leaf',
  },
];

export function slotLabel(slot: Slot) {
  return `${slot + 1} 號位`;
}

function exchangedSlot(slot: Slot, [first, second]: Pair<Slot>): Slot {
  if (slot === first) return second;
  if (slot === second) return first;
  return slot;
}

export function previewFace(board: PracticeBoard, slot: Slot) {
  return board.unseen.includes(slot) ? undefined : board.faces[slot];
}

export function faceAfterSwap(board: PracticeBoard, slot: Slot) {
  return board.faces[exchangedSlot(slot, board.swap)];
}

export function getPracticeEvidence(board: PracticeBoard) {
  const seen = PRACTICE_SLOTS.flatMap((original) => {
    const face = previewFace(board, original);
    return face === undefined ? [] : [{ face, slot: exchangedSlot(original, board.swap) }];
  });
  const certain = seen
    .filter((entry) => seen.some((other) => other.slot !== entry.slot && other.face === entry.face))
    .map(({ slot }) => slot)
    .sort((a, b) => a - b);
  const possible = PRACTICE_SLOTS.filter((slot) => !seen.some((entry) => entry.slot === slot));
  return { certain, possible };
}

export function checkPracticeAnswer(
  board: PracticeBoard,
  pair: readonly Slot[],
  candidate: Slot | 'uncertain',
) {
  const { certain, possible } = getPracticeEvidence(board);
  return {
    pairConfirmed: pair.length === certain.length && certain.every((slot) => pair.includes(slot)),
    candidateSupported: candidate === 'uncertain' || possible.includes(candidate),
  };
}
