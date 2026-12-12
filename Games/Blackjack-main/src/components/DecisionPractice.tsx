import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, RotateCcw, X } from 'lucide-react';
import { Card } from './Card';
import { STRATEGY_LABELS, recommendAction, type StrategyAction } from '../utils/basicStrategy';
import { availableActions, explainAction, type PracticeSpot } from '../utils/decisionPractice';
import { formatHandTotal } from '../utils/rules';
import { playDealCard } from '../utils/audio';

interface Props {
  spots: PracticeSpot[];
  onClose: () => void;
}

/** All answers live in this modal. No callbacks into the round or the career ledger. */
export default function DecisionPractice({ spots, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [round, setRound] = useState(spots);
  const [answers, setAnswers] = useState<StrategyAction[]>([]);
  const [index, setIndex] = useState(0);
  const current = round[index];
  const choice = answers[index];
  const best = recommendAction(current);
  const correct = best === choice;
  const done = answers.length === round.length;
  const mistakes = round.filter((item, i) => answers[i] && answers[i] !== recommendAction(item));
  const review = !!spots[0].taken;
  const focusTarget = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);

  useLayoutEffect(() => {
    focusTarget.current?.focus({ preventScroll: true });
  }, [index, choice]);

  function restart(next: PracticeSpot[]) {
    setRound(next);
    setAnswers([]);
    setIndex(0);
    playDealCard();
  }

  return (
    <dialog ref={dialog} className="bj-practice" aria-labelledby="practice-title" onCancel={onClose}
      onKeyDown={(event) => event.stopPropagation()}>
      <header>
        <div>
          <small>BLACKJACK　／　{current.dealerRule}</small>
          <h2 id="practice-title">{review ? '本局決策複盤' : '五手決策練習'}</h2>
        </div>
        <button type="button" aria-label="關閉決策練習" onClick={onClose}><X size={20} /></button>
      </header>
      {done && <div className="club-report" aria-hidden="true" />}
      <div className="bj-practice-score">
        <span>第 {index + 1} / {round.length} 手</span>
        <div aria-hidden="true">
          {round.map((spot, i) => (
            <i key={i} data-state={answers[i] ? (answers[i] === recommendAction(spot) ? 'yes' : 'no') : i === index ? 'now' : ''} />
          ))}
        </div>
        <span>答對 {answers.length - mistakes.length} 手</span>
      </div>
      <div className="bj-practice-table" key={index}>
        <div>
          <p>莊家明牌</p>
          <div className="bj-practice-cards"><Card card={current.dealerUpcard} /></div>
        </div>
        <div>
          <p>手牌 · {formatHandTotal(current.playerCards)}</p>
          <div className="bj-practice-cards">
            {current.playerCards.map((card, i) => <Card card={card} key={i} />)}
          </div>
        </div>
      </div>
      <div className="bj-practice-decision" aria-live="polite">
        {!choice ? (
          <>
            <p>{current.phase === 'insurance' ? '莊家亮出 A，要買保險嗎？'
              : current.phase === 'evenMoney' ? '天生二十一點，要接受均分嗎？'
              : '換你決定，這手怎麼打？'}</p>
            <div className="bj-practice-actions">
              {availableActions(current).map((action, i) => (
                <button type="button" key={action} ref={i === 0 ? focusTarget : null}
                  onClick={() => setAnswers([...answers, action])}>
                  {STRATEGY_LABELS[action]}
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <strong data-correct={correct}>
              {correct ? '答對了' : `你選了${STRATEGY_LABELS[choice]}`} · 基本策略建議{STRATEGY_LABELS[best]}
            </strong>
            {current.taken && <p>實戰選擇　{STRATEGY_LABELS[current.taken]}</p>}
            <p>{explainAction(current)}</p>
            {done ? (
              <div className="bj-practice-actions">
                <button type="button" ref={focusTarget} onClick={() => restart(mistakes.length ? mistakes : spots)}>
                  <RotateCcw size={15} />{mistakes.length ? `重練錯題（${mistakes.length}）` : '再練一次'}
                </button>
                <button type="button" className="bj-practice-primary" onClick={onClose}>{review ? '返回結算' : '回到牌桌'}</button>
              </div>
            ) : (
              <button type="button" className="bj-practice-primary" ref={focusTarget}
                onClick={() => { setIndex(index + 1); playDealCard(); }}>
                下一手 <ArrowRight size={17} />
              </button>
            )}
          </>
        )}
      </div>
      <footer>免籌碼練習 · 不改變牌靴與戰績</footer>
    </dialog>
  );
}
