import type { ReactElement } from 'react';
import { TOWER_DEFS, type TowerDef, type TowerType } from '../game/constants';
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

interface CompactCapability {
  icon: string;
  label: string;
  badgeClass: string;
}

function getCompactCapabilities(def: TowerDef): CompactCapability[] {
  const tags: CompactCapability[] = [];
  if (def.targetsAir) {
    tags.push({
      icon: '✈',
      label: '對空',
      badgeClass: 'bg-sky-500/15 text-sky-200 border-sky-400/35',
    });
  }
  if (def.slowPercent > 0) {
    tags.push({
      icon: '❄',
      label: '緩速',
      badgeClass: 'bg-cyan-500/15 text-cyan-200 border-cyan-400/35',
    });
  } else if (def.splashRadius > 0) {
    tags.push({
      icon: '✹',
      label: '濺射',
      badgeClass: 'bg-orange-500/15 text-orange-200 border-orange-400/35',
    });
  }
  if (def.chainTargets > 1) {
    tags.push({
      icon: '⚡',
      label: '連鎖',
      badgeClass: 'bg-violet-500/15 text-violet-200 border-violet-400/35',
    });
  }
  if ((def.levels[0].armorPierce ?? 0) > 0) {
    tags.push({
      icon: '⚒',
      label: '破甲',
      badgeClass: 'bg-rose-500/15 text-rose-200 border-rose-400/35',
    });
  }
  if (tags.length === 0) {
    tags.push({
      icon: '◎',
      label: '速射',
      badgeClass: 'bg-amber-500/15 text-amber-200 border-amber-400/35',
    });
  }
  return tags;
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
        const capabilities = getCompactCapabilities(def);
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
            className={`relative flex flex-col items-center gap-0.5 py-2 px-1 rounded-xl border text-xs transition-all touch-manipulation min-h-[78px] min-w-0 overflow-hidden ${
              !allowed
                ? 'border-amber-900/20 bg-black/15 text-amber-200/20 cursor-not-allowed'
                : active
                  ? 'border-amber-400 bg-gradient-to-b from-amber-500/25 via-amber-800/30 to-[#1f1509] text-amber-50 ring-1 ring-amber-300/60 shadow-[0_0_16px_rgba(251,191,36,0.28)] cursor-pointer'
                  : affordable
                    ? 'border-amber-800/60 bg-gradient-to-b from-[#261b0e]/85 to-black/45 text-amber-100 hover:border-amber-500/70 hover:bg-[#2d2010]/90 shadow-sm cursor-pointer'
                    : 'border-amber-900/30 bg-black/20 text-amber-200/35 cursor-not-allowed'
            }`}
            title={allowed ? `${def.name}（快捷鍵 ${i + 1}）` : `${def.name}（此任務不開放）`}
          >
            {/* Hotkey indicator chip */}
            <span
              aria-hidden="true"
              className={`absolute top-1 left-1 h-4 min-w-[16px] px-1 rounded font-mono text-[9px] font-bold flex items-center justify-center border ${
                active
                  ? 'bg-amber-400 text-[#1b1105] border-amber-200'
                  : 'bg-black/55 text-amber-300/80 border-amber-800/60'
              }`}
            >
              {i + 1}
            </span>

            {/* Framed brass portrait */}
            <div
              className={`p-[2px] rounded-lg transition-all mb-0.5 ${
                active
                  ? 'bg-gradient-to-br from-amber-200 via-amber-400 to-amber-700 shadow-[0_0_10px_rgba(251,191,36,0.45)]'
                  : affordable
                    ? 'bg-gradient-to-br from-amber-500/70 via-amber-700/65 to-amber-950/90 shadow-inner'
                    : 'bg-amber-950/50'
              }`}
            >
              <img
                src={`${import.meta.env.BASE_URL}towers/${type}.jpg`}
                alt=""
                className={`w-10 h-10 rounded-[6px] object-cover bg-[#130d06] block ${
                  !allowed ? 'grayscale opacity-40' : !affordable ? 'opacity-55' : ''
                }`}
                draggable={false}
              />
            </div>

            <span className="font-bold text-[11px] sm:text-xs leading-tight truncate max-w-full">
              {def.name}
            </span>
            <span
              className={`font-mono text-[11px] font-bold leading-tight ${
                !allowed
                  ? 'text-amber-200/25'
                  : active
                    ? 'text-amber-300'
                    : affordable
                      ? 'text-amber-300/90'
                      : 'text-rose-300/50'
              }`}
            >
              {allowed ? `${cost}G` : '—'}
            </span>

            {/* Compact capability indicator pills */}
            <div
              aria-hidden="true"
              className={`mt-0.5 flex flex-wrap items-center justify-center gap-0.5 max-w-full ${
                !allowed ? 'opacity-30' : !affordable ? 'opacity-55' : ''
              }`}
            >
              {capabilities.map((cap) => (
                <span
                  key={cap.label}
                  className={`inline-flex items-center gap-[2px] px-1 py-[1px] rounded border text-[9px] font-semibold leading-none whitespace-nowrap ${cap.badgeClass}`}
                >
                  <span>{cap.icon}</span>
                  <span>{cap.label}</span>
                </span>
              ))}
            </div>
          </button>
        );
      })}
    </div>
  );
}
