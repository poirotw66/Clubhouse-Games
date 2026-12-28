import React from 'react';
import { bossPortraitUrl } from '../game/assets';
import { ALL_BOSSES, allCards } from '../game/cards';

interface Props {
  capturedSpells: Record<string, true>;
  onPracticeSpell: (stage: number, cardIndex: number) => void;
  onClose: () => void;
}

/**
 * Illustrated 5-Boss / 20-Card Abyssal Guardian Compendium & Direct Spell Practice Launcher.
 * Lets players inspect every guardian's lore & spell phases and jump directly into any card.
 */
export function SpellCompendiumModal({
  capturedSpells,
  onPracticeSpell,
  onClose,
}: Props): React.ReactElement {
  const totalCards = allCards().length;
  const capturedCount = Object.keys(capturedSpells).length;
  const pct = totalCards > 0 ? Math.round((capturedCount / totalCards) * 100) : 0;

  return (
    <div
      className="da-dialog-scrim fixed inset-0 z-40 flex items-end justify-center p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="da-captures-title"
      onClick={onClose}
    >
      <div
        className="da-dialog flex max-h-[88vh] w-full max-w-2xl flex-col rounded-[18px] p-4 sm:p-5 text-left"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="da-captures-title" className="text-xl font-black text-fuchsia-100">
              深淵符卡圖鑑
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              已收卡 <b className="text-amber-300">{capturedCount}</b> / {totalCards} 張 ({pct}%)・
              任選一張即可直接進入單卡演習
            </p>
          </div>
          <button
            type="button"
            aria-label="關閉符卡圖鑑"
            onClick={onClose}
            className="da-close"
          >
            關閉
          </button>
        </div>

        {/* Completion Progress Bar */}
        <div className="mt-3 h-2 w-full rounded-full bg-slate-900 overflow-hidden border border-fuchsia-500/30">
          <div
            className="h-full bg-gradient-to-r from-fuchsia-500 via-cyan-400 to-amber-300 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>

        {/* 5 Abyssal Guardians & 20 Spell Cards */}
        <div className="mt-4 space-y-3 overflow-y-auto pr-1">
          {ALL_BOSSES.map((boss) => {
            const bossCaptured = boss.cards.filter((c) => Boolean(capturedSpells[c.id])).length;
            return (
              <section
                key={boss.id}
                className="rounded-2xl border border-white/10 bg-slate-950/75 p-3.5"
              >
                <div className="flex items-center gap-3">
                  <img
                    src={bossPortraitUrl(boss.id)}
                    alt={`${boss.name}・${boss.title}`}
                    width={64}
                    height={64}
                    className="h-16 w-16 shrink-0 rounded-xl object-cover border border-white/15 bg-slate-900"
                    loading="lazy"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-baseline gap-2">
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-mono font-bold uppercase"
                          style={{
                            color: boss.accentHex,
                            backgroundColor: `${boss.accentHex}1f`,
                            border: `1px solid ${boss.accentHex}55`,
                          }}
                        >
                          STAGE {boss.stage}
                        </span>
                        <h3 className="text-base font-black text-slate-100">{boss.name}</h3>
                        <span className="text-xs text-slate-400">{boss.title}</span>
                      </div>
                      <span className="font-mono text-xs font-bold text-amber-300">
                        ★ {bossCaptured}/{boss.cards.length}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400 leading-relaxed">{boss.quote}</p>
                  </div>
                </div>

                <ul className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {boss.cards.map((card, cardIdx) => {
                    const captured = Boolean(capturedSpells[card.id]);
                    const hasPhases = Boolean(card.phases && card.phases.length > 0);
                    return (
                      <li
                        key={card.id}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition-all ${
                          captured
                            ? 'border-amber-400/50 bg-amber-950/25 text-amber-100'
                            : 'border-white/10 bg-slate-900/75 text-slate-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-bold truncate">
                            <span className={captured ? 'text-amber-300' : 'text-slate-500'}>
                              {captured ? '★' : '◇'}
                            </span>
                            <span className="truncate">{card.name}</span>
                          </div>
                          <div className="mt-0.5 flex items-center gap-2 text-[10px] text-slate-400 font-mono">
                            <span>HP {card.hp}</span>
                            <span>{card.timeLimit}s</span>
                            {hasPhases && (
                              <span className="text-rose-300 font-sans font-bold">多階段</span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onPracticeSpell(boss.stage, cardIdx)}
                          aria-label={`練習 ${boss.name} ${card.name}`}
                          className="shrink-0 rounded-lg border border-cyan-400/40 bg-cyan-950/50 px-2.5 py-1.5 text-[11px] font-bold text-cyan-200 hover:bg-cyan-900/70 transition-colors cursor-pointer touch-manipulation"
                        >
                          演習
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
