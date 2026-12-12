import type { ReactElement } from 'react';
import { TOWER_DEFS, type BranchId } from '../game/constants';
import {
  branchUpgradeCost,
  isBranchUnlocked,
  sellRefund,
  sharedUpgradeCost,
} from '../game/economy';
import type { MissionProgress } from '../game/missions';
import type { GameState, Tower } from '../game/types';

export interface SelectedTowerPanelProps {
  state: GameState;
  selectedTower: Tower;
  missionProgress: MissionProgress;
  onUpgrade: (branch?: BranchId) => void;
  onSell: () => void;
  onClose: () => void;
}

export function SelectedTowerPanel({
  state,
  selectedTower,
  missionProgress,
  onUpgrade,
  onSell,
  onClose,
}: SelectedTowerPanelProps): ReactElement {
  return (
    <div className="w-full max-w-3xl mt-3 p-3 rounded-xl bg-black/30 border border-amber-900/50 flex flex-col gap-2 text-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <img
            src={`${import.meta.env.BASE_URL}towers/${selectedTower.type}.jpg`}
            alt=""
            className="w-12 h-12 rounded-xl object-cover border border-amber-600/60 shadow-md shrink-0"
          />
          <div>
            <p className="font-semibold text-amber-100">
              {TOWER_DEFS[selectedTower.type].name} · Lv.{selectedTower.level + 1}
              {selectedTower.branch
                ? ` · ${TOWER_DEFS[selectedTower.type].branches.find((b) => b.id === selectedTower.branch)?.name ?? ''}`
                : ''}
            </p>
            <p className="text-amber-200/60 text-xs">已投入 {selectedTower.investedGold}G</p>
          </div>
        </div>
        <div className="flex gap-2 shrink-0">
          <button
            type="button"
            onClick={onSell}
            disabled={!state.allowSell}
            title={state.allowSell ? undefined : '此任務禁止售出塔'}
            className="px-3 py-2 rounded-lg bg-rose-800 hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed font-medium min-h-[44px]"
          >
            {state.allowSell ? `售出 +${sellRefund(selectedTower.investedGold)}G` : '禁售'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-2 rounded-lg bg-black/30 hover:bg-black/40 min-h-[44px]"
          >
            關閉
          </button>
        </div>
      </div>
      {selectedTower.level === 0 && (
        <button
          type="button"
          onClick={() => onUpgrade()}
          disabled={state.gold < (sharedUpgradeCost(selectedTower.type, 0) ?? Infinity)}
          className="w-full px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed font-medium min-h-[44px]"
        >
          基礎升級 {sharedUpgradeCost(selectedTower.type, 0)}G
        </button>
      )}
      {selectedTower.level === 1 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {TOWER_DEFS[selectedTower.type].branches.map((br) => {
            const unlocked = state.campaign || isBranchUnlocked(br.id, missionProgress.clearedCount);
            const cost = branchUpgradeCost(selectedTower.type, br.id);
            return (
              <button
                key={br.id}
                type="button"
                disabled={!unlocked || state.gold < cost}
                onClick={() => onUpgrade(br.id)}
                className="text-left px-3 py-2 rounded-lg border border-emerald-700/60 bg-emerald-900/40 hover:bg-emerald-800/50 disabled:opacity-40 disabled:cursor-not-allowed min-h-[44px]"
                title={unlocked ? br.blurb : '通關更多任務後解鎖'}
              >
                <span className="font-semibold block">
                  {br.name} {cost}G{!unlocked ? ' 🔒' : ''}
                </span>
                <span className="text-[11px] text-amber-100/70 leading-snug">{br.blurb}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
