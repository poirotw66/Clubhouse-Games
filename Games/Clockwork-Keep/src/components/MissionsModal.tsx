import type { ReactElement } from 'react';
import {
  MISSION_PACK,
  isMissionUnlocked,
  missionAt,
  type MissionDef,
  type MissionProgress,
} from '../game/missions';

export interface MissionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  missionProgress: MissionProgress;
  packContinue: number;
  onStartMission: (mission: MissionDef) => void;
}

export function MissionsModal({
  isOpen,
  onClose,
  missionProgress,
  packContinue,
  onStartMission,
}: MissionsModalProps): ReactElement | null {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ck-missions-title"
    >
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[#1c1409] border border-amber-900/50 rounded-2xl p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            <h2 id="ck-missions-title" className="text-xl font-bold text-amber-100">
              任務包
            </h2>
            <p className="text-xs text-amber-200/70 mt-1">
              固定約束、清晰通關目標。進度與自由遊玩紀錄分開保存。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-lg hover:bg-white/10 text-amber-200/80 inline-flex items-center justify-center"
            aria-label="關閉任務包"
          >
            ✕
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            const next = missionAt(packContinue);
            if (next) onStartMission(next);
          }}
          className="w-full mb-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 font-semibold text-sm min-h-[44px]"
          aria-label="繼續任務"
        >
          繼續・{missionAt(packContinue)?.name ?? '任務'}
        </button>

        <ul className="space-y-2">
          {MISSION_PACK.map((mission, index) => {
            const unlocked = isMissionUnlocked(index, missionProgress.clearedCount);
            const done = Boolean(missionProgress.cleared[mission.id]);
            const best = missionProgress.bestScore[mission.id] ?? 0;
            const waveBest = missionProgress.bestWave[mission.id] ?? 0;
            return (
              <li
                key={mission.id}
                className={`rounded-xl border p-3 ${
                  unlocked
                    ? 'border-amber-800/60 bg-black/25'
                    : 'border-amber-950/40 bg-black/10 opacity-55'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-amber-100">
                      {String(index + 1).padStart(2, '0')}・{mission.name}
                      {done ? (
                        <span className="ml-2 text-emerald-300/90 text-xs font-medium">已通關</span>
                      ) : !unlocked ? (
                        <span className="ml-2 text-amber-200/50 text-xs font-medium">未解鎖</span>
                      ) : null}
                    </p>
                    <p className="text-xs text-amber-200/65 mt-0.5">{mission.blurb}</p>
                    <p className="text-xs text-amber-300/80 mt-1">目標：{mission.goalLabel}</p>
                    {(best > 0 || waveBest > 0) && (
                      <p className="text-[11px] text-amber-200/50 mt-1 font-mono">
                        最佳分數 {best}
                        {waveBest > 0 ? ` ・ 波次 ${waveBest}` : ''}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={!unlocked}
                    onClick={() => onStartMission(mission)}
                    className="shrink-0 px-3 py-2 rounded-lg bg-amber-700/80 hover:bg-amber-600 disabled:opacity-40 disabled:cursor-not-allowed text-sm font-medium min-h-[44px]"
                  >
                    {!unlocked ? '未解鎖' : done ? '再挑戰' : '挑戰'}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
