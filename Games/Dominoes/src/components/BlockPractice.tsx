import { useEffect, useRef, useState } from 'react';
import { DominoTile } from './DominoTile';
import { boardToChain, getChainEnds, getValidMoves, handSum, tileSum } from '../utils/dominoesLogic';
import {
  practiceOpponentMove, startBlockPractice, takePracticeTurn, tileLabel,
  type PracticeDeal, type PracticeTurn,
} from '../utils/blockPractice';

const actionClass = 'min-h-11 rounded-lg border border-amber-400/60 bg-stone-900 px-3 py-2 text-sm font-bold text-amber-100 hover:bg-stone-700 focus-visible:outline-2 focus-visible:outline-amber-300';

export function BlockPractice({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [deal, setDeal] = useState<PracticeDeal>(0);
  const [turn, setTurn] = useState<PracticeTurn>(() => ({ game: startBlockPractice(0), log: [] }));
  const { game } = turn;
  const ends = getChainEnds(game.board)!;
  const over = game.phase === 'roundOver';
  const humanTurn = !over && game.currentPlayer === 0;
  const moves = getValidMoves(game.hands[0], game.board, 'block');

  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);

  useEffect(() => {
    if (game.phase !== 'playing' || game.currentPlayer !== 1) return;
    const timer = window.setTimeout(() => {
      setTurn(current => current.game === game
        ? takePracticeTurn(current, practiceOpponentMove(game))
        : current);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [game]);

  function restart(nextDeal: PracticeDeal) {
    setDeal(nextDeal);
    setTurn({ game: startBlockPractice(nextDeal), log: [] });
    dialog.current?.scrollTo(0, 0);
  }

  function close() {
    dialog.current?.close();
    onClose();
  }

  return (
    <dialog ref={dialog} onCancel={event => { event.preventDefault(); close(); }} aria-labelledby="block-practice-title"
      className="fixed inset-0 m-auto max-h-[92dvh] w-[min(44rem,96vw)] overflow-y-auto overscroll-contain rounded-2xl border border-amber-600/60 bg-slate-950 p-4 text-slate-100 shadow-2xl backdrop:bg-black/80 sm:p-6">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 id="block-practice-title" className="text-xl font-bold text-amber-200">封鎖讀牌練習</h2>
          <p className="mt-1 text-sm">第 {deal + 1} 局 · {deal === 0 ? '觀察跳過' : '換手再戰'}</p>
        </div>
        <button type="button" className={actionClass} onClick={close}>離開練習</button>
      </header>
      <p className="my-3 text-sm text-slate-300">
        {deal === 1 && '牌鏈與對手相同。你的 3–3 換成了 3–6。'}
        封鎖制不能摸牌。先出完者勝；雙方都接不了時，剩點較少者勝。
      </p>
      <section aria-label="公開桌面" className="rounded-xl border border-emerald-700/70 bg-emerald-950 p-3">
        <div className="mb-3 flex flex-wrap justify-between gap-1 text-sm font-bold text-emerald-100">
          <span>左端 {ends.left}　右端 {ends.right}</span>
          <span>對手剩 {game.hands[1].length} 張</span>
        </div>
        <ol className="flex flex-wrap gap-1" aria-label="牌鏈，由左至右">
          {boardToChain(game.board).map(p => (
            <li key={p.tile.id} aria-label={`${p.displayLeft} 接 ${p.displayRight}`}>
              <DominoTile tile={p.tile} displayLeft={p.displayLeft} displayRight={p.displayRight} size="mini" pipMode="both" />
            </li>
          ))}
        </ol>
      </section>
      <div aria-live="polite" aria-atomic="true" className="my-3 rounded-lg bg-slate-800 p-3 text-sm">
        <p>{turn.log[turn.log.length - 1] ?? '端點為 2 和 5，輪到對手。'}</p>
        {!over && <p className="mt-1 font-bold">{humanTurn ? '輪到你。' : '對手回合…'}</p>}
      </div>
      <h3 className="mb-2 font-bold">你的手牌 <span className="text-sm font-normal text-slate-300">{game.hands[0].length} 張 · 剩 {handSum(game.hands[0])} 點</span></h3>
      <ul className="flex flex-wrap gap-2">
        {game.hands[0].map(tile => (
          <li key={tile.id} className="flex min-w-16 flex-col items-center gap-1 rounded-lg bg-slate-800 p-2">
            <DominoTile tile={tile} size="small" pipMode="both" />
            {humanTurn && moves.filter(m => m.tileId === tile.id).map(move => (
              <button key={move.end} type="button" className={actionClass}
                aria-label={`${tileLabel(tile)} 接${move.end === 'left' ? '左' : '右'}端`}
                onClick={() => setTurn(current => current.game === game ? takePracticeTurn(current, move) : current)}>
                接{move.end === 'left' ? '左' : '右'}端
              </button>
            ))}
          </li>
        ))}
      </ul>
      {humanTurn && moves.length === 0 && (
        <button type="button" className={`${actionClass} mt-3`} onClick={() => setTurn(current => current.game === game ? takePracticeTurn(current, null) : current)}>無牌可接，跳過</button>
      )}
      {over && game.winner !== null && (
        <section className="mt-4 rounded-xl border border-amber-500/50 bg-slate-900 p-4" aria-label="練習結算">
          <h3 className="font-bold text-amber-200">{game.winner === 0 ? '你' : '對手'}{game.roundEndReason === 'domino' ? '出完手牌' : '贏得封局'}，得 {game.handScores[game.winner]} 分</h3>
          <p className="mt-1 text-sm">你剩 {handSum(game.hands[0])} 點，對手剩 {handSum(game.hands[1])} 點。</p>
          {turn.firstPlay && (
            <p className="my-3 text-sm text-slate-200">
              對手在兩端 2、5 時跳過，手中沒有這兩種點數。
              你先用 {tileLabel(turn.firstPlay.tile)} 接{turn.firstPlay.end === 'left' ? '左' : '右'}端，
              {turn.firstPlay.tile.left === 2
                ? turn.firstPlay.end === 'left'
                  ? '讓兩端同為 5。對手仍接不上，你還能用 5–6 續接。'
                  : '讓兩端同為 2。你也沒有剩餘的 2 點牌，雙方立刻比剩點。'
                : `卸下 ${tileSum(turn.firstPlay.tile)} 點，但也打開了新的 6 點端。`}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={actionClass} onClick={() => restart(deal)}>重試本局</button>
            <button type="button" className={actionClass} onClick={() => restart(deal === 0 ? 1 : 0)}>
              {deal === 0 ? '換手再戰' : '回到第一局'}
            </button>
          </div>
        </section>
      )}
      {turn.log.length > 0 && (
        <details className="mt-3 text-sm text-slate-300">
          <summary className="flex min-h-11 cursor-pointer items-center underline">查看本局出牌紀錄</summary>
          <ol className="ms-5 list-decimal space-y-1">{turn.log.map((line, i) => <li key={i}>{line}</li>)}</ol>
        </details>
      )}
    </dialog>
  );
}
