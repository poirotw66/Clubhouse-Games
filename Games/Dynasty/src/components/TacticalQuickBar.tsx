import React from 'react';
import { TRUST_DANGER, formatMoney } from '../game/config';
import { humanTeam } from '../game/engine';
import type { GameState } from '../game/types';
import { getSeasonPhaseLabel } from '../game/warRoomStats';
import { clubCrestUrl, clubTheme } from '../utils/assetUrl';

interface Props {
  barRef: React.Ref<HTMLElement>;
  state: GameState;
  onOpenWarRoom: () => void;
  onToggleRoster: () => void;
  isRosterOpen: boolean;
  viewMode: 'dual' | 'standard';
  onToggleViewMode: () => void;
}

function phaseBadgeStyle(phase: GameState['phase']): string {
  switch (phase) {
    case 'deadline':
      return 'border-rose-400/70 bg-rose-950/85 text-rose-200 shadow-sm shadow-rose-500/20';
    case 'draft':
      return 'border-sky-400/60 bg-sky-950/80 text-sky-200';
    case 'board':
    case 'contracts':
      return 'border-amber-400/60 bg-amber-950/75 text-amber-200';
    case 'storyline':
      return 'border-fuchsia-400/55 bg-fuchsia-950/75 text-fuchsia-200';
    case 'over':
      return 'border-amber-300/75 bg-amber-900/70 text-amber-100';
    default:
      return 'border-emerald-400/45 bg-emerald-950/80 text-emerald-200';
  }
}

export function TacticalQuickBar({
  barRef,
  state,
  onOpenWarRoom,
  onToggleRoster,
  isRosterOpen,
  viewMode,
  onToggleViewMode,
}: Props): React.ReactElement {
  const team = humanTeam(state);
  const theme = clubTheme(team.id);
  const phaseLabel = getSeasonPhaseLabel(state.phase, state.block);
  const isTrustDanger = state.board.trust < TRUST_DANGER;
  const isDeadline = state.phase === 'deadline';

  return (
    <header
      ref={barRef}
      className="dy-glass-bar sticky top-14 z-30 mb-4 w-full rounded-2xl px-3 py-2 sm:px-4 sm:py-2.5 dy-tabular"
      style={{
        borderColor: isDeadline
          ? 'rgba(251, 113, 133, 0.58)'
          : isTrustDanger
            ? 'rgba(244, 63, 94, 0.52)'
            : theme.border,
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        {/* Left: Club Crest, Year & Broadcast Phase */}
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-2">
            <img
              src={clubCrestUrl(team.id)}
              alt={team.name}
              className="h-8 w-8 rounded-lg border object-cover shadow"
              style={{ borderColor: theme.border }}
            />
            <span className="font-black text-sm sm:text-base text-slate-100">{team.name}</span>
          </div>

          <span className="rounded-lg border border-slate-700/80 bg-slate-900/90 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-200">
            第 {Math.min(state.seasonIndex + 1, 10)}/10 年・{state.year}
          </span>

          <span
            className={`hidden sm:inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[11px] font-bold ${phaseBadgeStyle(
              state.phase,
            )}`}
          >
            <span
              className={`dy-live-dot ${isDeadline ? 'bg-rose-400' : 'bg-emerald-400'}`}
              aria-hidden="true"
            />
            <span>{phaseLabel}</span>
          </span>

          <span className="rounded-md bg-slate-900/70 px-2 py-0.5 font-mono text-xs font-bold text-slate-200">
            {team.wins}勝 {team.losses}敗
          </span>
        </div>

        {/* Center: Live Executive Vitals */}
        <div className="flex items-center gap-3 font-mono text-xs">
          <div className="flex items-center gap-1.5 rounded-lg bg-slate-950/60 px-2 py-1 border border-slate-800/80">
            <span className="text-slate-400 text-[10px]">資金</span>
            <span
              className={`font-bold ${
                state.finance.cash < 0 ? 'text-rose-400' : 'text-emerald-300'
              }`}
            >
              {formatMoney(state.finance.cash)}
            </span>
          </div>

          <div className="flex items-center gap-1.5 rounded-lg bg-slate-950/60 px-2 py-1 border border-slate-800/80">
            <span className="text-slate-400 text-[10px]">信任</span>
            <span
              className={`font-bold ${
                isTrustDanger ? 'text-rose-400 animate-pulse' : 'text-slate-100'
              }`}
            >
              {state.board.trust}
            </span>
          </div>

          <div className="flex items-center gap-1.5 rounded-lg bg-slate-950/60 px-2 py-1 border border-slate-800/80">
            <span className="text-slate-400 text-[10px]">熱度</span>
            <span className="font-bold text-amber-300">{state.heat}</span>
          </div>
        </div>

        {/* Right: Quick Action Buttons */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenWarRoom}
            className="flex items-center gap-1.5 rounded-lg border border-emerald-400/50 bg-emerald-950/70 hover:bg-emerald-900/70 px-2.5 py-1.5 text-xs font-bold text-emerald-200 transition-colors"
            title="開啟十年間球團戰略沙盤 (快捷鍵 W)"
          >
            <span>🧭</span>
            <span>戰略沙盤</span>
            <kbd className="hidden md:inline rounded bg-emerald-900/90 px-1 py-0.2 font-mono text-[9px] text-emerald-200">
              W
            </kbd>
          </button>

          <button
            type="button"
            onClick={onToggleRoster}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors ${
              isRosterOpen
                ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                : 'border-slate-700 bg-slate-900/85 hover:bg-slate-800 text-slate-200'
            }`}
            title="開關一二軍名單面板 (快捷鍵 R)"
          >
            <span>⚾</span>
            <span>球員名單</span>
            <kbd className="hidden md:inline rounded bg-slate-950/90 px-1 py-0.2 font-mono text-[9px] text-slate-400">
              R
            </kbd>
          </button>

          <button
            type="button"
            onClick={onToggleViewMode}
            className="hidden xl:flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/90 px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 hover:border-emerald-400/50 hover:text-emerald-200 transition-colors"
            title="切換雙翼作戰中心 / 標準視野"
          >
            <span>{viewMode === 'dual' ? '雙翼佈局' : '標準雙欄'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
