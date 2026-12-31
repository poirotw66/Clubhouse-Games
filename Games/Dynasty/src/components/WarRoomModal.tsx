import React, { useEffect, useState } from 'react';
import type { GameState } from '../game/types';
import { humanTeam } from '../game/engine';
import { clubCrestUrl } from '../utils/assetUrl';
import { GMDossier } from './GMDossier';
import { StrategicWarRoom } from './StrategicWarRoom';

interface Props {
  state: GameState;
  isOpen: boolean;
  onClose: () => void;
}

export function WarRoomModal({ state, isOpen, onClose }: Props): React.ReactElement | null {
  const [activeTab, setActiveTab] = useState<'strategy' | 'dossier'>('strategy');
  const team = humanTeam(state);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="warroom-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/85 p-2 backdrop-blur-md sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="dy-card relative my-auto flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden border-emerald-400/40 shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-700/80 bg-slate-950/85 px-4 py-3">
          <div className="flex items-center gap-3">
            <img
              src={clubCrestUrl(team.id)}
              alt={team.name}
              className="h-9 w-9 rounded-lg border border-emerald-400/45 object-cover shadow"
            />
            <div>
              <h2 id="warroom-modal-title" className="text-sm font-black text-slate-100">
                {team.name} · 球團戰略作戰中心 (Operations War Room)
              </h2>
              <p className="text-[11px] text-slate-400">
                十年王朝沙盤、董事會信任天秤、薪資豪華稅雷達與總管大師檔案
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex rounded-lg bg-slate-800 p-0.5 text-xs lg:hidden">
              <button
                type="button"
                onClick={() => setActiveTab('strategy')}
                className={`rounded-md px-2.5 py-1 font-bold ${
                  activeTab === 'strategy'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                戰略沙盤
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('dossier')}
                className={`rounded-md px-2.5 py-1 font-bold ${
                  activeTab === 'dossier'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                總管檔案
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 bg-slate-800/85 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-slate-700"
              aria-label="關閉戰略作戰中心"
            >
              關閉 ✕
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 dy-tactical-grid">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className={`space-y-4 ${activeTab === 'strategy' ? 'block' : 'hidden lg:block'}`}>
              <StrategicWarRoom state={state} />
            </div>
            <div className={`space-y-4 ${activeTab === 'dossier' ? 'block' : 'hidden lg:block'}`}>
              <GMDossier state={state} />
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between border-t border-slate-800 bg-slate-950/75 px-4 py-2.5 text-[11px] text-slate-400">
          <span>按 ESC 或點擊外部可隨時關閉</span>
          <span className="font-mono text-emerald-300">種子碼 {state.seedCode}</span>
        </div>
      </div>
    </div>
  );
}
