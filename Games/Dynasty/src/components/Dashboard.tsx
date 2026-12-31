import React from 'react';
import {
  EXPECTATIONS,
  SALARY_CAP,
  TRUST_DANGER,
  formatMoney,
  grade,
  gradeColor,
} from '../game/config';
import { humanTeam } from '../game/engine';
import { lineupStrength, payroll, pitchingStrength, starCount } from '../game/roster';
import { TENURE } from '../game/types';
import type { GameState } from '../game/types';
import { clubCrestUrl, clubTheme } from '../utils/assetUrl';

function Meter({ label, value, danger }: { label: string; value: number; danger?: boolean }): React.ReactElement {
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="text-[10px] font-semibold tracking-wider text-slate-400">{label}</span>
        <span
          className={`font-mono text-sm font-bold dy-tabular ${danger ? 'text-rose-400' : 'text-slate-100'}`}
        >
          {value}
        </span>
      </div>
      <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-800/90">
        <div
          className="h-full rounded-full transition-[width] duration-300"
          style={{
            width: `${Math.max(2, value)}%`,
            background: danger
              ? 'linear-gradient(90deg, #ef4444, #f43f5e)'
              : 'linear-gradient(90deg, #10b981, #34d399)',
          }}
        />
      </div>
    </div>
  );
}

export function Dashboard({ state }: { state: GameState }): React.ReactElement {
  const team = humanTeam(state);
  const theme = clubTheme(team.id);
  const wages = payroll(team);
  const overCap = wages > SALARY_CAP;
  const lineup = lineupStrength(team);
  const pitching = pitchingStrength(team);

  return (
    <section className="dy-card p-4 dy-tabular" style={{ borderColor: theme.border }}>
      <div className="flex items-center justify-between gap-2 border-b border-slate-700/60 pb-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <img
            src={clubCrestUrl(team.id)}
            alt={team.name}
            className="h-10 w-10 flex-none rounded-xl border object-cover shadow"
            style={{ borderColor: theme.border }}
          />
          <div className="min-w-0">
            <h2 className="truncate text-sm font-black text-slate-100">{team.name}</h2>
            <p className="truncate font-mono text-[9.5px] tracking-wider text-slate-400">{theme.en}</p>
          </div>
        </div>
        <p className="shrink-0 rounded-md bg-slate-950/70 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-300">
          {Math.min(state.seasonIndex + 1, TENURE)}/{TENURE} 年・{state.year}
        </p>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-2.5">
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
          <dt className="text-[10px] text-slate-400">球團資金</dt>
          <dd
            className={`mt-0.5 font-mono text-base font-extrabold ${state.finance.cash < 0 ? 'text-rose-400' : 'text-emerald-300'}`}
          >
            {formatMoney(state.finance.cash)}
          </dd>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
          <dt className="text-[10px] text-slate-400">薪資總額</dt>
          <dd className={`mt-0.5 font-mono text-base font-extrabold ${overCap ? 'text-amber-300' : 'text-slate-100'}`}>
            {formatMoney(wages)}
            {overCap && <span className="ml-1 text-[10px] font-normal text-amber-400">超帽</span>}
          </dd>
        </div>
      </dl>

      <div className="mt-3 space-y-2.5">
        <Meter label="董事會信任" value={state.board.trust} danger={state.board.trust < TRUST_DANGER} />
        <Meter label="球迷熱度" value={state.heat} />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-700/60 pt-3 text-center">
        <div className="rounded-lg bg-slate-950/55 py-1.5 border border-slate-800/80">
          <p className="text-[10px] text-slate-400">打線戰力</p>
          <p className="text-sm font-black" style={{ color: gradeColor(lineup) }}>
            {grade(lineup)}
            <span className="ml-1 font-mono text-[10px] text-slate-400">{lineup.toFixed(0)}</span>
          </p>
        </div>
        <div className="rounded-lg bg-slate-950/55 py-1.5 border border-slate-800/80">
          <p className="text-[10px] text-slate-400">投手戰力</p>
          <p className="text-sm font-black" style={{ color: gradeColor(pitching) }}>
            {grade(pitching)}
            <span className="ml-1 font-mono text-[10px] text-slate-400">{pitching.toFixed(0)}</span>
          </p>
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-[11px]">
        <div className="rounded-lg bg-slate-950/50 py-1.5 border border-slate-800/70">
          <dt className="text-slate-400">明星</dt>
          <dd className="font-mono font-bold text-slate-100">{starCount(team)}</dd>
        </div>
        <div className="rounded-lg bg-slate-950/50 py-1.5 border border-slate-800/70">
          <dt className="text-slate-400">農場</dt>
          <dd className="font-mono font-bold text-emerald-300">Lv.{state.farmLevel}</dd>
        </div>
        <div className="rounded-lg bg-slate-950/50 py-1.5 border border-slate-800/70">
          <dt className="text-slate-400">票價</dt>
          <dd className="font-mono font-bold text-amber-200">{state.finance.ticketPrice}</dd>
        </div>
      </dl>

      <p className="mt-3 rounded-xl border border-emerald-500/25 bg-slate-950/70 px-3 py-2 text-[11px] text-slate-300">
        今年董事會的期望：
        <span className="ml-1 font-bold text-emerald-300">
          {EXPECTATIONS[state.board.expectation].label}
        </span>
        <span className="mt-0.5 block text-slate-400">{EXPECTATIONS[state.board.expectation].demand}</span>
      </p>
    </section>
  );
}
