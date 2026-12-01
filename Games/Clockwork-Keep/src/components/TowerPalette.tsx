import type { ReactElement } from 'react';
import { TOWER_DEFS, type TowerType } from '../game/constants';
import { purchaseCost } from '../game/economy';
import { isTowerAllowed } from '../game/missions';
import type { GameState } from '../game/types';

export const TOWER_ORDER: TowerType[] = ['crossbow', 'grinder', 'frost', 'coil', 'hammer', 'mortar'];

export interface TowerPaletteProps {
  state: GameState;
  selectedTowerType: TowerType | null;
  onSelectTowerType: (type: TowerType) => void;
  flashMessage: (msg: string) => void;
}

export function TowerPalette({
  state,
  selectedTowerType,
  onSelectTowerType,
  flashMessage,
}: TowerPaletteProps): ReactElement {
  return (
    <div className="w-full max-w-3xl mt-3 grid grid-cols-3 sm:grid-cols-6 gap-2">
      {TOWER_ORDER.map((type, i) => {
        const def = TOWER_DEFS[type];
        const cost = purchaseCost(type);
        const allowed = isTowerAllowed(state, type);
        const affordable = allowed && state.gold >= cost;
        const active = selectedTowerType === type;
        return (
          <button
            key={type}
            type="button"
            disabled={!affordable}
            aria-pressed={active}
            onClick={() => {
              if (!allowed) {
                flashMessage('此任務不開放該塔種');
                return;
              }
              onSelectTowerType(type);
            }}
            className={`flex flex-col items-center gap-0.5 py-2 px-1 rounded-xl border text-xs transition-colors touch-manipulation min-h-[64px] ${
              !allowed
                ? 'border-amber-900/20 bg-black/10 text-amber-200/20 cursor-not-allowed'
                : active
                  ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                  : affordable
                    ? 'border-amber-900/50 bg-black/20 text-amber-100 hover:bg-black/30'
                    : 'border-amber-900/30 bg-black/10 text-amber-200/30 cursor-not-allowed'
            }`}
            title={allowed ? `${def.name}（快捷鍵 ${i + 1}）` : `${def.name}（此任務不開放）`}
          >
            <img
              src={`${import.meta.env.BASE_URL}towers/${type}.jpg`}
              alt=""
              className={`w-9 h-9 rounded-lg object-cover border border-amber-900/40 mb-0.5 ${!allowed ? 'grayscale opacity-40' : ''}`}
              draggable={false}
            />
            <span className="font-semibold">{def.name}</span>
            <span className="font-mono">{allowed ? `${cost}G` : '—'}</span>
          </button>
        );
      })}
    </div>
  );
}
