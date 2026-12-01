import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  GUIDED_BOARD,
  PRACTICE_FACES,
  PRACTICE_SLOTS,
  TRANSFER_BOARDS,
  checkPracticeAnswer,
  faceAfterSwap,
  getPracticeEvidence,
  previewFace,
  slotLabel,
} from './swapPractice';
import './swapPractice.css';

type Slot = (typeof PRACTICE_SLOTS)[number];
type Board = typeof GUIDED_BOARD;
type Candidate = Slot | 'uncertain';
type Answer = ReturnType<typeof checkPracticeAnswer>;
type Result = { flipped: Slot; answer?: Answer };
type Turn =
  | { step: 'preview' | 'covered' | 'swap' | 'predict' }
  | { step: 'verify'; answer?: Answer }
  | { step: 'result'; result: Result }
  | { step: 'replay'; frame: number; result: Result };

const REPLAY_STEPS = ['看牌', '蓋牌', '換位', '實際翻牌'];

function CardMark({ face }: { face?: keyof typeof PRACTICE_FACES }) {
  if (!face) return <span className="mm-practice-card__back" aria-hidden="true">✧</span>;
  const { symbol, name } = PRACTICE_FACES[face];
  return <><span className="mm-practice-card__symbol" aria-hidden="true">{symbol}</span><span>{name}</span></>;
}

function SwapTrail({ swap }: { swap: Board['swap'] }) {
  return (
    <div className="mm-practice-trail" aria-hidden="true">
      {swap.map((from, index) => {
        const to = index === 0 ? swap[1] : swap[0];
        const col = from % 3;
        const row = Math.floor(from / 3);
        const style: CSSProperties & Record<`--${string}`, number | string> = {
          gridColumn: col + 1,
          gridRow: row + 1,
          '--travel-x': to % 3 - col,
          '--travel-y': Math.floor(to / 3) - row,
          '--arc': index === 0 ? '-1' : '1',
        };
        return <div key={from} className="mm-practice-card mm-practice-card--travel" style={style}><CardMark /></div>;
      })}
    </div>
  );
}

export function SwapPractice() {
  const [round, setRound] = useState(-1);
  const [turn, setTurn] = useState<Turn>({ step: 'preview' });
  const [pair, setPair] = useState<Slot[]>([]);
  const [candidate, setCandidate] = useState<Candidate | null>(null);
  const [swapPlayback, setSwapPlayback] = useState(0);
  const title = useRef<HTMLHeadingElement>(null);
  const guided = round < 0;
  const board = guided ? GUIDED_BOARD : (TRANSFER_BOARDS[round] ?? TRANSFER_BOARDS[0]);
  const target = PRACTICE_FACES[board.target].name;
  const { step } = turn;
  const replayStep = turn.step === 'replay' ? turn.frame : null;
  const showPreview = step === 'preview' || replayStep === 0;
  const showSwap = step === 'swap' || replayStep === 2;
  const openedSlot = turn.step === 'result' || (turn.step === 'replay' && turn.frame === 3)
    ? turn.result.flipped : null;

  useEffect(() => {
    title.current?.focus({ preventScroll: true });
  }, [step, replayStep, round]);

  function startRound(nextRound: number) {
    setRound(nextRound);
    setPair([]);
    setCandidate(null);
    setTurn({ step: 'preview' });
  }

  function choosePairSlot(slot: Slot) {
    setPair((previous) => previous.includes(slot)
      ? previous.filter((entry) => entry !== slot)
      : [...previous.slice(-1), slot]);
  }

  const heading = {
    preview: '記住亮出的四張牌',
    covered: '六張牌都已蓋上',
    swap: '看兩張牌交換位置',
    predict: '換位後，你能確定什麼？',
    verify: guided ? '你會先翻哪一張？' : '選一張牌翻開驗證',
    result: '這次翻牌告訴你什麼？',
    replay: replayStep === null ? '逐步回放' : `回放 ${replayStep + 1}／4　${REPLAY_STEPS[replayStep]}`,
  }[step];

  return (
    <main className="mm-practice" aria-label="換位練習">
      <div className="mm-practice__table">
        <p className="mm-practice__mode">{guided ? '示範局' : '陌生局'}</p>
        <h2 tabIndex={-1} ref={title}>{heading}</h2>
        <div className="mm-practice-board" role="group" aria-label="六張牌">
          {PRACTICE_SLOTS.map((slot) => {
            const isOpened = slot === openedSlot;
            const face = showPreview ? previewFace(board, slot) : isOpened ? faceAfterSwap(board, slot) : undefined;
            const moving = showSwap && board.swap.includes(slot);
            const picking = step === 'predict';
            const selected = picking && pair.includes(slot);
            const card = (
              <>
                <span className="mm-practice-card__slot" aria-hidden="true">{slot + 1}</span>
                {!moving && <CardMark face={face} />}
              </>
            );
            const label = `${slotLabel(slot)}，${face ? PRACTICE_FACES[face].name : '背面牌'}`;
            const className = `mm-practice-card${face ? ' is-face-up' : ''}${moving ? ' is-in-transit' : ''}`;
            return picking || step === 'verify' ? (
              <button
                key={slot}
                type="button"
                className={className}
                aria-pressed={picking ? selected : undefined}
                aria-label={label}
                onClick={() => {
                  if (picking) choosePairSlot(slot);
                  else if (turn.step === 'verify') {
                    setTurn({ step: 'result', result: { flipped: slot, answer: turn.answer } });
                  }
                }}
              >{card}</button>
            ) : <div key={slot} role="img" aria-label={label} className={className}>{card}</div>;
          })}
          {showSwap && <SwapTrail key={swapPlayback} swap={board.swap} />}
        </div>
        {showSwap && (
          <div className="mm-practice-path">
            <span>移動路線</span>
            {board.swap.map((from, index) => (
              <span key={from} className="mm-practice-path__route">
                {slotLabel(from)} <span role="img" aria-label="移到">→</span> {slotLabel(index === 0 ? board.swap[1] : board.swap[0])}
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="mm-practice__controls">
        {step === 'preview' && (
          <>
            <p>這裡有三組配對。先記住看得到的圖案和位置，準備好再蓋牌。</p>
            <button type="button" className="mm-btn mm-btn--primary" onClick={() => setTurn({ step: 'covered' })}>蓋牌</button>
            {guided && <button type="button" className="mm-btn mm-btn--ghost" onClick={() => startRound(0)}>直接做陌生局</button>}
          </>
        )}
        {step === 'covered' && (
          <>
            <p>接下來兩張蓋牌會交換。追蹤它們各自移到哪裡。</p>
            <button type="button" className="mm-btn mm-btn--primary" onClick={() => setTurn({ step: 'swap' })}>觀看交換</button>
          </>
        )}
        {step === 'swap' && (
          <>
            <p>各張牌的圖案保持原樣。用路線追蹤換位後的位置。</p>
            <div className="mm-practice__buttons">
              <button type="button" className="mm-btn mm-btn--primary" onClick={() => setTurn({ step: guided ? 'verify' : 'predict' })}>交換完成，繼續</button>
              <button type="button" className="mm-btn mm-btn--ghost" onClick={() => setSwapPlayback((playback) => playback + 1)}>再看一次交換</button>
            </div>
          </>
        )}
        {step === 'predict' && (
          <>
            <p>選出確定成對的兩張牌（已選 {pair.length} 張）。</p>
            <fieldset className="mm-practice__choices">
              <legend>另一張{target}可能在哪？</legend>
              {([...PRACTICE_SLOTS, 'uncertain'] satisfies Candidate[]).map((choice) => (
                <label key={choice}>
                  <input type="radio" name="mm-practice-candidate" checked={candidate === choice} onChange={() => setCandidate(choice)} />
                  {choice === 'uncertain' ? '位置不確定' : slotLabel(choice)}
                </label>
              ))}
            </fieldset>
            <button
              type="button"
              className="mm-btn mm-btn--primary"
              disabled={pair.length !== 2 || candidate === null}
              onClick={() => {
                if (candidate !== null) setTurn({ step: 'verify', answer: checkPracticeAnswer(board, pair, candidate) });
              }}
            >確認判斷</button>
          </>
        )}
        {step === 'verify' && (
          <p>{guided ? '想先確認記得的牌，或探索沒見過的位置？選一張牌翻開。' : `用一次翻牌查證你的判斷。翻到沒見過的位置，才會得到關於另一張${target}的新線索。`}</p>
        )}
        {turn.step === 'result' && (
          <>
            <PracticeResult board={board} result={turn.result} />
            <div className="mm-practice__buttons">
              <button type="button" className="mm-btn" onClick={() => setTurn({ step: 'replay', frame: 0, result: turn.result })}>逐步回放</button>
              <button type="button" className="mm-btn mm-btn--primary" onClick={() => startRound((round + 1) % TRANSFER_BOARDS.length)}>
                {guided ? '挑戰陌生局' : '下一個陌生局'}
              </button>
              <button type="button" className="mm-btn mm-btn--ghost" onClick={() => startRound(round)}>同局再練</button>
              {!guided && <button type="button" className="mm-btn mm-btn--ghost" onClick={() => startRound(-1)}>回示範局</button>}
            </div>
          </>
        )}
        {turn.step === 'replay' && (
          <>
            <p>{[
              '起初亮出的四張牌。其餘位置當時是蓋著的。',
              '亮過的牌蓋上，圖案都留在原位。',
              '兩張蓋牌沿著各自的路線換位。',
              `只重現你當時翻開的 ${slotLabel(turn.result.flipped)}。`,
            ][turn.frame]}</p>
            <div className="mm-practice__buttons">
              <button type="button" className="mm-btn" disabled={turn.frame === 0} onClick={() => setTurn({ ...turn, frame: turn.frame - 1 })}>上一步</button>
              <button type="button" className="mm-btn" disabled={turn.frame === REPLAY_STEPS.length - 1} onClick={() => setTurn({ ...turn, frame: turn.frame + 1 })}>下一步</button>
              <button type="button" className="mm-btn mm-btn--ghost" onClick={() => setTurn({ step: 'result', result: turn.result })}>關閉回放</button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}

function PracticeResult({ board, result }: { board: Board; result: Result }) {
  const { certain, possible } = getPracticeEvidence(board);
  const target = PRACTICE_FACES[board.target].name;
  const found = faceAfterSwap(board, result.flipped);
  const learned = possible.includes(result.flipped);
  const remaining = possible.filter((slot) => slot !== result.flipped).map(slotLabel).join('、');
  const check = learned
    ? found === board.target
      ? `這次翻到了另一張${target}。`
      : `這次排除 ${slotLabel(result.flipped)}，因此另一張${target}只能在 ${remaining}。`
    : certain.includes(result.flipped)
      ? `你先確認了確定成對的其中一張。另一張${target}的位置仍未確定。`
      : `你翻回了先前看過的牌。另一張${target}的位置仍未確定。`;

  return (
    <div className="mm-practice-result" role="status">
      {result.answer && (
        <p>
          {result.answer.pairConfirmed ? '確定配對答對了。' : '你選的兩張無法從當時看到的牌確認成對。'}
          {result.answer.candidateSupported ? '你對可能位置的判斷符合線索。' : '你選的位置已有看過的牌，可以排除。'}
        </p>
      )}
      <p>翻牌前，{certain.map(slotLabel).join('和')}能確定成對。另一張{target}可能在 {possible.map(slotLabel).join('或 ')}。</p>
      <p>{check}</p>
    </div>
  );
}
