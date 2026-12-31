import React from 'react';
import { MIX_RECIPES } from '../services/gameLogic';

interface RecipeHudProps {
  /** Compact strip (default) vs slightly larger panel. */
  expanded?: boolean;
  /** Highlight irreversible warning on first adventure mix unlock. */
  showIrreversibleWarning?: boolean;
}

/** On-screen three-recipe strip for mix-enabled boards. */
export const RecipeHud: React.FC<RecipeHudProps> = ({
  expanded = false,
  showIrreversibleWarning = false,
}) => {
  return (
    <div
      className="w-full max-w-lg mx-auto mb-2 md:mb-3 px-1"
      role="region"
      aria-label="混色配方"
    >
      <div className="mls-glass-card rounded-2xl px-3 py-2">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[10px] md:text-xs font-black tracking-[0.14em] text-amber-300/95">
            ⚗ 鍊金混色配方
          </span>
          {showIrreversibleWarning && (
            <span className="text-[10px] font-bold text-rose-300 animate-pulse">
              混色不可逆
            </span>
          )}
        </div>
        <div className={`flex ${expanded ? 'flex-col gap-1.5' : 'flex-wrap justify-center gap-1.5 md:gap-2'}`}>
          {MIX_RECIPES.map((recipe) => (
            <div
              key={recipe.label}
              className="flex items-center gap-1.5 rounded-xl bg-black/45 border border-amber-300/20 px-2.5 py-1 shadow-inner"
            >
              <span
                className="w-3 h-3 rounded-full border border-white/45"
                style={{ background: recipe.a, boxShadow: `0 0 8px ${recipe.a}88` }}
                aria-hidden
              />
              <span className="text-amber-200/60 text-[10px] font-bold">+</span>
              <span
                className="w-3 h-3 rounded-full border border-white/45"
                style={{ background: recipe.b, boxShadow: `0 0 8px ${recipe.b}88` }}
                aria-hidden
              />
              <span className="text-amber-200/60 text-[10px] font-bold">→</span>
              <span
                className="w-3 h-3 rounded-full border border-white/60"
                style={{ background: recipe.result, boxShadow: `0 0 10px ${recipe.result}` }}
                aria-hidden
              />
              <span className="text-[10px] md:text-xs font-bold text-amber-50/90 ml-0.5">
                {recipe.label}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
