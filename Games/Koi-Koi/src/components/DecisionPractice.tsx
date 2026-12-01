import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronDown, RotateCcw, X } from 'lucide-react';
import { getCardImageUrl } from '../cardImages';
import type { Card } from '../types';
import { PRACTICE_ROUNDS, practiceScore } from '../utils/decisionPractice';

type Decision = 'takePoints' | 'continue';

const DECISION_LABEL: Record<Decision, string> = {
  takePoints: '勝負（結算）',
  continue: '來來（繼續）',
};

function cardLabel(card: Card) {
  return `${card.month}月 ${card.name}`;
}

interface CardRowProps {
  title: string;
  cards: Card[];
  kind: 'face' | 'capture';
  evidence?: string | null;
  onSelect?: (id: string) => void;
}

function PracticeCardRow({ title, cards, kind, evidence, onSelect }: CardRowProps) {
  const byMonth = [...cards].sort((a, b) => a.month - b.month);
  return (
    <section className={`kk-practice-zone kk-practice-zone--${kind}`} aria-label={title}>
      <h3>{title} <span>{cards.length} 張</span></h3>
      <ul>
        {byMonth.map(card => {
          const label = cardLabel(card);
          const selected = evidence === card.id;
          const picture = <img src={getCardImageUrl(card.id)} alt={label} draggable={false} />;
          const marker = selected && <span className="kk-practice-card-check"><Check size={13} aria-hidden="true" /></span>;
          return (
            <li key={card.id}>
              {onSelect ? (
                <button type="button" aria-pressed={selected} aria-label={label} title={label} onClick={() => onSelect(card.id)}>
                  {picture}{marker}
                </button>
              ) : (
                <div title={label} className={selected ? 'kk-practice-card-selected' : undefined}>{picture}{marker}</div>
              )}
              <span className="kk-practice-card-caption" aria-hidden="true">{label}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function DecisionPractice({ onClose }: { onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const actionRef = useRef<HTMLParagraphElement>(null);
  const [round, setRound] = useState<0 | 1 | 2>(0);
  const [decision, setDecision] = useState<Decision | null>(null);
  const [evidence, setEvidence] = useState<string | null>(null);
  const [reward, setReward] = useState('');
  const [risk, setRisk] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [done, setDone] = useState(false);
  const scenario = PRACTICE_ROUNDS[round];
  const { yaku, totalPoints, finalPoints } = practiceScore(scenario.playerCaptured);
  const transfer = scenario.id === 'transfer';
  const canReview = decision !== null && (!transfer || submitted);
  const publicCards = [...scenario.field, ...scenario.playerCaptured, ...scenario.botCaptured];
  const evidenceCard = publicCards.find(card => evidence === card.id);
  const selectEvidence = transfer && !submitted
    ? (id: string) => setEvidence(current => current === id ? null : id)
    : undefined;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => { if (dialog.open) dialog.close(); };
  }, []);

  useEffect(() => {
    headingRef.current?.focus();
    dialogRef.current?.scrollTo(0, 0);
  }, [round, done]);

  function close() {
    dialogRef.current?.close();
    onClose();
  }

  function choose(value: Decision) {
    setDecision(value);
    requestAnimationFrame(() => actionRef.current?.focus());
  }

  function move(next: 0 | 1 | 2) {
    setDecision(null);
    setEvidence(null);
    setReward('');
    setRisk('');
    setSubmitted(false);
    setRound(next);
    setDone(false);
  }

  return (
    <dialog
      ref={dialogRef}
      className="kk-practice"
      aria-labelledby="kk-practice-title"
      onCancel={event => { event.preventDefault(); close(); }}
    >
      <header className="kk-practice-header">
        <div>
          <p>{done ? '三局練習完成' : `第 ${round + 1} / ${PRACTICE_ROUNDS.length} 局`}</p>
          <h2 id="kk-practice-title" ref={headingRef} tabIndex={-1}>來來決策練習</h2>
        </div>
        <button type="button" className="kk-icon-button" onClick={close} aria-label="關閉練習" title="關閉練習">
          <X size={21} aria-hidden="true" />
        </button>
      </header>

      {done ? (
        <div className="kk-practice-content kk-practice-finish">
          <p>前兩局都能結算 1 分，蝴蝶的位置與對手的短冊進度卻不同。第三局同時有加分機會和成役威脅。實戰輪到你決定時，可以先找出能配的牌，再數對手離成役還差幾張。</p>
          <div className="kk-practice-actions">
            <button type="button" className="wafu-btn-secondary" onClick={() => move(0)}>
              <RotateCcw size={16} aria-hidden="true" /> 重練三局
            </button>
            <button type="button" className="wafu-btn-primary" onClick={close}>結束練習</button>
          </div>
        </div>
      ) : (
        <div className="kk-practice-content">
          <div className="kk-practice-brief">
            <div>
              <p>你剛成役。要結算，還是喊來來等下一手？</p>
              <p className="kk-practice-meta">對手手牌 {scenario.botHandCount} 張 · 山札 {scenario.deckCount} 張 · 本局雙方尚未喊來來</p>
              <p className="kk-practice-meta">練習採七文倍額。役分滿 7 分翻倍，若對手喊過來來，結算再翻倍。</p>
            </div>
            <div className="kk-practice-score">
              <span>現在結算</span>
              <strong>{finalPoints}<small> 分</small></strong>
              <span>{yaku.map(item => item.name.split(' (')[0]).join('、')} · {totalPoints} 役分</span>
            </div>
          </div>

          <div className="kk-practice-board">
            {transfer && (
              <p className="kk-practice-instruction" id="kk-practice-evidence">
                從場牌或雙方取牌中，點選一張最影響你決定的公開牌。
              </p>
            )}
            <div className="kk-practice-rows" aria-describedby={transfer ? 'kk-practice-evidence' : undefined}>
              <PracticeCardRow title="場牌" kind="face" cards={scenario.field} evidence={evidence} onSelect={selectEvidence} />
              <PracticeCardRow title="你的手牌" kind="face" cards={scenario.playerHand} />
              <PracticeCardRow title="你的取牌" kind="capture" cards={scenario.playerCaptured} evidence={evidence} onSelect={selectEvidence} />
              <PracticeCardRow title="對手取牌" kind="capture" cards={scenario.botCaptured} evidence={evidence} onSelect={selectEvidence} />
            </div>
            {transfer && (
              <p className="kk-practice-instruction" aria-live="polite">
                {evidenceCard ? `已選 ${cardLabel(evidenceCard)}` : '尚未選擇公開牌'}
              </p>
            )}
          </div>

          {decision === null ? (
            <div className="kk-practice-actions" role="group" aria-label="做出決定">
              <button type="button" className="wafu-btn-secondary" onClick={() => choose('takePoints')}>{DECISION_LABEL.takePoints}</button>
              <button type="button" className="wafu-btn-secondary" onClick={() => choose('continue')}>{DECISION_LABEL.continue}</button>
            </div>
          ) : (
            <p ref={actionRef} tabIndex={-1} className="kk-practice-choice"><Check size={17} aria-hidden="true" /> 你的選擇　{DECISION_LABEL[decision]}</p>
          )}

          {decision !== null && transfer && !submitted && (
            <form className="kk-practice-reasoning" onSubmit={event => {
              event.preventDefault();
              if (!evidence || !reward.trim() || !risk.trim()) return;
              setSubmitted(true);
              requestAnimationFrame(() => actionRef.current?.focus());
            }}>
              <p>用剛才看到的牌，寫下喊來來可能帶來的收益和風險。</p>
              <label>
                繼續可能的收益
                <textarea rows={2} value={reward} onChange={event => setReward(event.target.value)} required />
              </label>
              <label>
                繼續可能的風險
                <textarea rows={2} value={risk} onChange={event => setRisk(event.target.value)} required />
              </label>
              <button type="submit" className="wafu-btn-secondary" disabled={!evidence || !reward.trim() || !risk.trim()}>確認我的判斷</button>
            </form>
          )}

          {canReview && (
            <>
              {submitted && (
                <dl className="kk-practice-answer">
                  {evidenceCard && <div><dt>你選的公開牌</dt><dd>{cardLabel(evidenceCard)}</dd></div>}
                  <div><dt>你寫的收益</dt><dd>{reward.trim()}</dd></div>
                  <div><dt>你寫的風險</dt><dd>{risk.trim()}</dd></div>
                </dl>
              )}
              <details className="kk-practice-review">
                <summary>展開復盤 <ChevronDown size={18} aria-hidden="true" /></summary>
                <dl>
                  <div><dt>公開線索</dt><dd>{scenario.review.evidence}</dd></div>
                  <div><dt>繼續的收益</dt><dd>{scenario.review.reward}</dd></div>
                  <div><dt>繼續的風險</dt><dd>{scenario.review.risk}</dd></div>
                  <div><dt>回看你的選擇</dt><dd>{scenario.review[decision]}</dd></div>
                </dl>
              </details>
              <div className="kk-practice-actions kk-practice-actions--next">
                <button type="button" className="wafu-btn-primary" onClick={() => {
                  if (round === 2) setDone(true);
                  else move(round === 0 ? 1 : 2);
                }}>
                  {round === 2 ? '完成練習' : '下一局'} <ArrowRight size={17} aria-hidden="true" />
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </dialog>
  );
}
