import { useEffect, useRef, useState } from 'react';
import { feltBackgroundStyle } from '../artBackground';
import { cardLabel } from '../game/cards';
import { isDingDaViolation } from '../game/engine';
import { ENDGAMES, loadEndgame, publicEndgame, reviewEndgame } from '../game/endgamePractice';
import { TYPE_LABEL } from '../game/plays';
import type { Card, CardId, Play, Seat } from '../game/types';
import { CardView } from './CardView';

const SEAT_LABELS = ['你', '下家', '對家', '上家'];
const OPPONENTS = [1, 2, 3];

const CLUES = [
  { value: 'count', text: '下家和對家都只剩 2 張', seats: [1, 2] },
  { value: 'turn', text: '下家在我後面，第一個有機會接牌', seats: [1] },
  { value: 'prior', text: '對家上輪用 ♣J 壓過下家的 ♠9', seats: [2] },
];

const RISKS = [
  { value: 'single', text: '被更大的單張壓過，讓出領出權' },
  { value: 'pair', text: '被更大的對子壓過，兩張牌的對手直接出完' },
  { value: 'split', text: '拆掉原本的對子，手上留下兩張單牌' },
];

type Evaluation = ReturnType<typeof reviewEndgame>;
type PublicEndgame = ReturnType<typeof publicEndgame>;

function cardsLabel(cards: readonly Card[]) {
  return cards.map(cardLabel).join(' ');
}

function playLabel(play: Play) {
  return `${TYPE_LABEL[play.type]} ${cardsLabel(play.cards)}`;
}

export function EndgamePractice({ exitLabel, onExit }: { exitLabel: string; onExit: () => void }) {
  const [step, setStep] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const endgame = ENDGAMES[step];
  return (
    <main className="bt-endgame">
      <header className="bt-endgame-nav">
        <button type="button" className="bt-endgame-secondary" onClick={onExit}>← {exitLabel}</button>
        <span>末盤練習 <strong>{step + 1} / {ENDGAMES.length}</strong></span>
      </header>
      <PracticeHand
        key={`${step}:${attempt}`}
        endgame={endgame}
        step={step}
        onRetry={() => setAttempt((value) => value + 1)}
        onNext={step === ENDGAMES.length - 1 ? onExit : () => setStep((value) => value + 1)}
        nextLabel={step === ENDGAMES.length - 1 ? exitLabel : '下一局'}
      />
    </main>
  );
}

function PracticeHand({ endgame, step, onRetry, onNext, nextLabel }: {
  endgame: (typeof ENDGAMES)[number];
  step: number;
  onRetry: () => void;
  onNext: () => void;
  nextLabel: string;
}) {
  const [state] = useState(() => loadEndgame(endgame));
  const [selected, setSelected] = useState<CardId[]>([]);
  const [danger, setDanger] = useState<Seat | null>(null);
  const [clue, setClue] = useState('');
  const [risk, setRisk] = useState('');
  const [review, setReview] = useState<Evaluation | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const reviewRef = useRef<HTMLHeadingElement>(null);
  const table = publicEndgame(state);
  const transfer = step === ENDGAMES.length - 1;
  const choice = table.leads.find((lead) =>
    lead.cards.length === selected.length && lead.cards.every((card) => selected.includes(card.id)));
  const needsDingDa = table.counts[1] === 1;
  const dingDaRisk = Boolean(choice && isDingDaViolation(table.cards, choice, table.counts[1]));
  const canCommit = Boolean(choice && (!transfer || (danger !== null && clue && risk)));

  useEffect(() => {
    window.scrollTo(0, 0);
    titleRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (!review) return;
    const heading = reviewRef.current;
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: window.innerWidth < 768 ? 'start' : 'nearest' });
  }, [review]);

  const selectCard = (cardId: CardId) => {
    setSelected((cards) => cards.includes(cardId)
      ? cards.filter((id) => id !== cardId)
      : [...cards, cardId]);
  };

  return (
    <>
      <h1 ref={titleRef} tabIndex={-1}>{endgame.title}</h1>
      <p className="bt-endgame-intro">
        {transfer ? '從桌上線索判斷誰最危險，再領出一手牌。' : '你拿到領出權。選單張或對子，看看誰有機會接牌。'}
      </p>

      <div className="bt-endgame-layout" data-side-panel={Boolean(review || transfer) || undefined}>
        <div className="bt-endgame-board" style={feltBackgroundStyle()}>
          {review && <p className="bt-endgame-snapshot">出牌前的剩牌</p>}
          <div className="bt-endgame-seats" role="group" aria-label="對手剩牌">
            {OPPONENTS.map((seat) => (
              <div key={seat} className="bt-endgame-seat" data-threat={table.counts[seat] === 1 || undefined}>
                <strong>{SEAT_LABELS[seat]}</strong>
                <span>剩 <b>{table.counts[seat]}</b> 張</span>
              </div>
            ))}
          </div>

          <section className="bt-endgame-center" aria-label="檯面">
            {review ? (
              <>
                <strong>你領出{TYPE_LABEL[review.choice.type]}</strong>
                <div className="bt-endgame-cards">
                  {review.choice.cards.map((card) => <CardView key={card.id} card={card} size="sm" />)}
                </div>
              </>
            ) : (
              <>
                <strong>你領出</strong>
                <p>你決定張數，其餘座位必須用相同張數壓牌。</p>
              </>
            )}
          </section>

          {transfer && (
            <section className="bt-endgame-evidence" aria-label="上輪出牌">
              <strong>上輪尾聲</strong>
              <ol>
                {table.lastTrick.map((entry, index) => (
                  <li key={index}>
                    {SEAT_LABELS[entry.seat]} {entry.play ? cardsLabel(entry.play.cards) : '過牌'}
                  </li>
                ))}
              </ol>
            </section>
          )}

          <section className="bt-endgame-hand" aria-label="練習手牌">
            <h2>{review ? '出牌前的手牌' : '你的手牌'} <span>· {table.cards.length} 張</span></h2>
            <div className="bt-endgame-cards">
              {table.cards.map((card) => (
                <CardView
                  key={card.id}
                  card={card}
                  selected={!review && selected.includes(card.id)}
                  onClick={review ? undefined : () => selectCard(card.id)}
                />
              ))}
            </div>
            {!review && (
              <>
                <p className="bt-endgame-selection" aria-live="polite">
                  {choice ? `已選 ${playLabel(choice)}` : selected.length ? '請選單張或兩張同點數的牌。' : '選擇要領出的牌。'}
                </p>
                {needsDingDa && (
                  <p className="bt-endgame-warning">
                    {dingDaRisk
                      ? '這張違反頂大。若下家接牌就出完，你將包賠。'
                      : '下家剩 1 張。若領出單張，頂大規則要求出手中最大的一張。'}
                  </p>
                )}
              </>
            )}
          </section>
        </div>

        {review ? (
          <section className="bt-endgame-review" aria-labelledby="endgame-review-title">
            <h2 id="endgame-review-title" ref={reviewRef} tabIndex={-1}>出牌回看</h2>
            <p className="bt-endgame-result">
              {review.decision.kind === 'lead'
                ? `${SEAT_LABELS[review.decision.seat]}拿回領出權`
                : `${SEAT_LABELS[review.decision.seat]}出完，牌局結束`}
              {review.decision.kind === 'winner' && review.decision.dingDaViolator !== null
                && `。頂大包賠：${SEAT_LABELS[review.decision.dingDaViolator]}付 ${review.decision.pot} 分。`}
            </p>
            {transfer && danger !== null && (
              <TransferFeedback table={table} choice={review.choice} danger={danger} clue={clue} risk={risk} />
            )}
            <ol className="bt-endgame-replies">
              {review.replies.map((reply, index) => {
                const { seat, hand, target, options, played } = reply;
                return (
                  <li key={index}>
                    <strong>{SEAT_LABELS[seat]}</strong>
                    <div>
                      <p><b>{played ? `接牌 · ${playLabel(played)}` : '過牌'}</b></p>
                      <p>當時手牌 {cardsLabel(hand)}</p>
                      <p>{options.length
                        ? `可接 ${options.map((option) => cardsLabel(option.cards)).join('、')}`
                        : hand.length < target.cards.length
                          ? `張數不足，無法接${TYPE_LABEL[target.type]}`
                          : `手上沒有能壓過 ${cardsLabel(target.cards)} 的${TYPE_LABEL[target.type]}`}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
            {!transfer && (
              <p className="bt-endgame-takeaway">
                {needsDingDa
                  ? '領出對子時，下家的一張牌接不了。即使遵守頂大，最大的單張仍可能被下家壓過。'
                  : '下家兩張牌可能剛好成對。大單張讓兩張牌的對手無法一次出完，但仍得留意更大的單張。'}
              </p>
            )}
            <div className="bt-endgame-actions">
              <button type="button" className="bt-endgame-secondary" onClick={onRetry}>重試本局</button>
              <button type="button" className="bt-endgame-primary" onClick={onNext}>{nextLabel}</button>
            </div>
          </section>
        ) : (
          <div className="bt-endgame-choice">
            {transfer && (
              <>
                <fieldset>
                  <legend>你最提防哪一席？</legend>
                  <div className="bt-endgame-radios">
                    {OPPONENTS.map((seat) => (
                      <label key={seat}>
                        <input type="radio" name="endgame-danger" checked={danger === seat} onChange={() => setDanger(seat)} />
                        {SEAT_LABELS[seat]}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <label>
                  你根據哪個線索？
                  <select value={clue} onChange={(event) => setClue(event.target.value)}>
                    <option value="" disabled>選擇桌上線索</option>
                    {CLUES.map((option) => <option key={option.value} value={option.value}>{option.text}</option>)}
                  </select>
                </label>
                <label>
                  這手牌有什麼風險？
                  <select value={risk} onChange={(event) => setRisk(event.target.value)}>
                    <option value="" disabled>選擇出牌風險</option>
                    {RISKS.map((option) => <option key={option.value} value={option.value}>{option.text}</option>)}
                  </select>
                </label>
              </>
            )}
            <button
              type="button"
              className="bt-endgame-primary"
              disabled={!canCommit}
              onClick={() => choice && setReview(reviewEndgame(state, choice))}
            >
              領出這手
            </button>
          </div>
        )}
      </div>
    </>
  );
}

function TransferFeedback({ table, choice, danger, clue, risk }: {
  table: PublicEndgame;
  choice: Play;
  danger: Seat;
  clue: string;
  risk: string;
}) {
  const clueMatches = CLUES.find((option) => option.value === clue)?.seats.includes(danger);
  const riskMatches = risk === choice.type
    || (risk === 'split' && choice.type === 'single'
      && table.leads.some((option) => option.type === 'pair' && option.cards.some((card) => card.id === choice.cards[0].id)));

  return (
    <div className="bt-endgame-thinking">
      <strong>{clueMatches && riskMatches ? '這個判斷有依據' : '再核對線索和風險'}</strong>
      <p>
        {clueMatches
          ? `這條線索和${SEAT_LABELS[danger]}有關。`
          : `你選了${SEAT_LABELS[danger]}，再找一條能指向這個座位的線索。`}
        兩個座位各剩 2 張，上輪都過了 ♠J，是否持有對子仍未知。
      </p>
      <p>
        {riskMatches ? '你指出了這手牌的風險。' : '比較你選的風險和實際領出的牌。'}
        {choice.type === 'pair'
          ? '出對子能保留你的單張，但更大的對子可能一次出完。'
          : '領出單張能避開對子一次出完的風險，但更大的單張仍可能搶走領出權。'}
      </p>
    </div>
  );
}
