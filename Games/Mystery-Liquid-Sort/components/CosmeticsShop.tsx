import React from 'react';
import { X, Check, Lock, Sparkles } from 'lucide-react';
import {
  BOTTLE_SKINS,
  LIQUID_SKINS,
  unlockBottleSkin,
  unlockLiquidSkin,
  equipBottleSkin,
  equipLiquidSkin,
  type CosmeticsState,
} from '../services/cosmeticsService';
import type { BottleSkinId, LiquidSkinId } from '../types';

interface CosmeticsShopProps {
  isOpen: boolean;
  onClose: () => void;
  coins: number;
  cosmetics: CosmeticsState;
  onCosmeticsChange: (next: CosmeticsState, coins: number) => void;
}

export const CosmeticsShop: React.FC<CosmeticsShopProps> = ({
  isOpen,
  onClose,
  coins,
  cosmetics,
  onCosmeticsChange,
}) => {
  if (!isOpen) return null;

  const buyOrEquipBottle = (id: BottleSkinId) => {
    if (cosmetics.unlockedBottles.includes(id)) {
      onCosmeticsChange(equipBottleSkin(cosmetics, id), coins);
      return;
    }
    const result = unlockBottleSkin(cosmetics, id, coins);
    if (result.ok) onCosmeticsChange(result.state, result.coins);
  };

  const buyOrEquipLiquid = (id: LiquidSkinId) => {
    if (cosmetics.unlockedLiquids.includes(id)) {
      onCosmeticsChange(equipLiquidSkin(cosmetics, id), coins);
      return;
    }
    const result = unlockLiquidSkin(cosmetics, id, coins);
    if (result.ok) onCosmeticsChange(result.state, result.coins);
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 backdrop-blur-md px-3 md:px-4 safe-top safe-bottom"
      onClick={onClose}
    >
      <div
        className="mls-glass-panel w-full max-w-md rounded-3xl overflow-hidden max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 md:p-5 border-b border-amber-300/20 bg-gradient-to-r from-[#0e2230]/95 via-[#181938]/90 to-[#1c1433]/95 flex justify-between items-center flex-shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400/25 to-amber-400/25 border border-cyan-300/40 flex items-center justify-center">
              <Sparkles size={18} className="text-amber-300" />
            </div>
            <div>
              <h2 className="text-lg md:text-xl font-black text-amber-100">鍊金外觀商店</h2>
              <p className="text-cyan-200/75 text-xs mt-0.5">以金幣解鎖試管與輝光液體材質</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="touch-target w-9 h-9 rounded-full bg-white/8 hover:bg-white/15 border border-white/15 flex items-center justify-center text-white/75"
            aria-label="關閉"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-4 space-y-5 overflow-y-auto flex-1 no-scrollbar">
          <div className="flex items-center justify-between px-3.5 py-2.5 rounded-2xl bg-black/40 border border-amber-300/25">
            <span className="text-slate-200/80 text-sm font-bold">持有鍊金代幣</span>
            <span className="text-amber-300 font-black text-base font-mono tabular-nums">
              {coins}
            </span>
          </div>

          <section>
            <h3 className="text-amber-200/95 font-black text-xs tracking-[0.14em] uppercase mb-2.5">
              試管玻璃外觀
            </h3>
            <div className="space-y-2">
              {BOTTLE_SKINS.map((skin) => {
                const unlocked = cosmetics.unlockedBottles.includes(skin.id);
                const equipped = cosmetics.equippedBottle === skin.id;
                return (
                  <button
                    key={skin.id}
                    type="button"
                    onClick={() => buyOrEquipBottle(skin.id)}
                    className={`w-full flex items-center justify-between gap-3 rounded-2xl px-3.5 py-3 border text-left min-h-[48px] transition-all active:scale-[0.98] ${
                      equipped
                        ? 'bg-gradient-to-r from-cyan-500/20 to-amber-400/15 border-amber-300/60 shadow-[0_0_16px_rgba(245,196,81,0.18)]'
                        : 'bg-white/5 hover:bg-white/10 border-white/12'
                    }`}
                  >
                    <div>
                      <div className="text-white font-bold text-sm">{skin.name}</div>
                      <div className="text-slate-300/65 text-[11px]">{skin.blurb}</div>
                    </div>
                    <div
                      className={`text-xs font-black flex items-center gap-1 px-2.5 py-1 rounded-xl tabular-nums ${
                        equipped
                          ? 'bg-amber-300/20 text-amber-200 border border-amber-300/40'
                          : unlocked
                            ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/35'
                            : 'bg-black/45 text-amber-200/90 border border-white/15'
                      }`}
                    >
                      {equipped ? (
                        <><Check size={13} /> 使用中</>
                      ) : unlocked ? (
                        '裝備'
                      ) : (
                        <><Lock size={12} /> {skin.cost}</>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section>
            <h3 className="text-cyan-200/95 font-black text-xs tracking-[0.14em] uppercase mb-2.5">
              靈藥液面質感
            </h3>
            <div className="space-y-2">
              {LIQUID_SKINS.map((skin) => {
                const unlocked = cosmetics.unlockedLiquids.includes(skin.id);
                const equipped = cosmetics.equippedLiquid === skin.id;
                return (
                  <button
                    key={skin.id}
                    type="button"
                    onClick={() => buyOrEquipLiquid(skin.id)}
                    className={`w-full flex items-center justify-between gap-3 rounded-2xl px-3.5 py-3 border text-left min-h-[48px] transition-all active:scale-[0.98] ${
                      equipped
                        ? 'bg-gradient-to-r from-purple-500/25 to-cyan-500/20 border-cyan-300/60 shadow-[0_0_16px_rgba(56,189,248,0.2)]'
                        : 'bg-white/5 hover:bg-white/10 border-white/12'
                    }`}
                  >
                    <div>
                      <div className="text-white font-bold text-sm">{skin.name}</div>
                      <div className="text-slate-300/65 text-[11px]">{skin.blurb}</div>
                    </div>
                    <div
                      className={`text-xs font-black flex items-center gap-1 px-2.5 py-1 rounded-xl tabular-nums ${
                        equipped
                          ? 'bg-cyan-400/20 text-cyan-200 border border-cyan-300/40'
                          : unlocked
                            ? 'bg-purple-500/20 text-purple-200 border border-purple-400/35'
                            : 'bg-black/45 text-amber-200/90 border border-white/15'
                      }`}
                    >
                      {equipped ? (
                        <><Check size={13} /> 使用中</>
                      ) : unlocked ? (
                        '裝備'
                      ) : (
                        <><Lock size={12} /> {skin.cost}</>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
