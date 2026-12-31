import React, { useState } from 'react';
import {
  ATTR_LABELS,
  LEAGUES,
  META_LABELS,
  attrsForPosition,
  formatMoney,
  grade,
  gradeColor,
  overall,
} from '../game/config';
import { abilityById } from '../game/abilities';
import { chapterShort, chapterById } from '../game/chapters';
import { coachStyleInfo, teamChemistry } from '../game/people';
import { pitchInfo } from '../game/pitches';
import { traitById } from '../game/traits';
import type { AttrKey, GameState } from '../game/types';
import { ScoutRadar } from './ScoutRadar';

interface StatusPanelProps {
  state: GameState;
  highlightKeys?: AttrKey[];
}

/**
 * Fatigue runs the other way to every other number on this panel: the grade
 * palette treats "hot" as elite, which would paint a well-rested player red.
 */
function fatigueColor(value: number): string {
  if (value >= 65) return '#f87171';
  if (value >= 35) return '#fbbf24';
  return '#34d399';
}

/** Motivation uses the normal grade palette — higher is better. */
function motivationColor(value: number): string {
  if (value >= 70) return '#34d399';
  if (value >= 40) return '#fbbf24';
  return '#f87171';
}

function Bar({ value, color }: { value: number; color?: string }): React.ReactElement {
  const fill = color ?? gradeColor(value);
  return (
    <div className="bl-stat-track">
      <div
        className="bl-stat-fill"
        style={{
          width: `${Math.max(3, Math.min(100, value))}%`,
          background: fill,
          color: fill,
        }}
      />
    </div>
  );
}

export function StatusPanel({ state, highlightKeys = [] }: StatusPanelProps): React.ReactElement {
  const [viewMode, setViewMode] = useState<'radar' | 'bars'>('radar');
  const keys = attrsForPosition(state.position);
  const rating = overall(state.attrs, state.position);
  const league = LEAGUES[state.league];
  const ratingColor = gradeColor(rating);

  return (
    <section className="bl-card p-4 sm:p-5">
      {/* Scouting Card Broadcast Header */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-700/50">
        <div className="flex items-center gap-2.5">
          <div>
            <p className="text-[9px] font-extrabold tracking-[0.2em] text-amber-400/90">SCOUTING REPORT</p>
            <h2 className="text-sm font-black text-slate-100">能力評鑑</h2>
          </div>
          <div className="flex rounded-lg bg-[#060c18]/90 p-0.5 border border-slate-700/70 text-[10px]">
            <button
              type="button"
              onClick={() => setViewMode('radar')}
              className={`rounded-md px-2 py-0.5 font-bold transition ${
                viewMode === 'radar'
                  ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              雷達
            </button>
            <button
              type="button"
              onClick={() => setViewMode('bars')}
              className={`rounded-md px-2 py-0.5 font-bold transition ${
                viewMode === 'bars'
                  ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              列表
            </button>
          </div>
        </div>

        {/* OVR Scorebug Pill */}
        <div className="flex items-center gap-2 rounded-xl border border-amber-400/30 bg-[#060c18]/85 px-2.5 py-1 shadow-inner">
          <span className="text-[9px] font-extrabold tracking-widest text-slate-400">OVR</span>
          <span
            className="text-lg font-black leading-none"
            style={{ color: ratingColor, textShadow: `0 0 12px ${ratingColor}55` }}
          >
            {grade(rating)}
          </span>
          <span className="bl-num font-mono text-xs font-bold text-slate-300">{rating.toFixed(0)}</span>
        </div>
      </div>

      {viewMode === 'radar' ? (
        <div className="mt-3 flex flex-col items-center">
          <ScoutRadar
            attrs={state.attrs}
            position={state.position}
            highlightKeys={highlightKeys}
            size={220}
          />
          {highlightKeys.length > 0 && (
            <p className="mt-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/10 px-3 py-0.5 text-[11px] font-bold text-emerald-300 animate-pulse text-center">
              預計提升：{highlightKeys.map((k) => ATTR_LABELS[k]).join('、')}
            </p>
          )}
        </div>
      ) : (
        <dl className="mt-3.5 space-y-2.5">
          {keys.map((key) => {
            const isHighlighted = highlightKeys.includes(key);
            const val = state.attrs[key];
            return (
              <div
                key={key}
                className={`grid grid-cols-[3.5rem_1fr_3rem] items-center gap-2.5 rounded-lg px-2 py-1 transition ${
                  isHighlighted
                    ? 'bg-emerald-500/15 border border-emerald-400/45 shadow-[0_0_12px_rgba(52,211,153,0.12)]'
                    : 'bg-[#060c18]/40 border border-transparent'
                }`}
              >
                <dt className={`text-xs ${isHighlighted ? 'font-bold text-emerald-300' : 'font-medium text-slate-300'}`}>
                  {ATTR_LABELS[key]}
                </dt>
                <dd>
                  <Bar value={val} />
                </dd>
                <dd className="bl-num text-right">
                  <span className="text-sm font-black" style={{ color: gradeColor(val) }}>
                    {grade(val)}
                  </span>
                  <span className="ml-1 font-mono text-[10px] text-slate-400">{val}</span>
                </dd>
              </div>
            );
          })}
        </dl>
      )}

      {/* Vitals Telemetry Grid */}
      <div className="mt-4 grid grid-cols-5 gap-1.5 border-t border-slate-700/50 pt-3.5 text-center">
        {(['body', 'mind', 'fame', 'fatigue', 'motivation'] as const).map((key) => {
          const val = state.meta[key];
          const color =
            key === 'fatigue'
              ? fatigueColor(val)
              : key === 'motivation'
                ? motivationColor(val)
                : gradeColor(val);
          return (
            <div
              key={key}
              className="rounded-xl border border-slate-700/45 bg-[#060c18]/65 px-1 py-2 shadow-inner"
            >
              <p className="text-[10px] font-semibold text-slate-400">{META_LABELS[key]}</p>
              <p className="bl-num mt-0.5 font-mono text-sm font-black" style={{ color }}>
                {val}
              </p>
              <div className="mx-1.5 mt-1 h-1 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full transition-[width] duration-300"
                  style={{ width: `${Math.max(4, Math.min(100, val))}%`, background: color }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Golden Destiny Meter */}
      <div className="mt-3 flex items-center gap-2.5 rounded-xl border border-amber-400/35 bg-gradient-to-r from-amber-500/12 via-amber-500/5 to-transparent px-3 py-2.5">
        <span className="text-[11px] font-extrabold tracking-wide text-amber-200">{META_LABELS.destiny}</span>
        <div className="bl-stat-track flex-1">
          <div
            className="bl-stat-fill bg-gradient-to-r from-amber-500 to-amber-300 text-amber-400"
            style={{ width: `${Math.max(3, Math.min(100, state.meta.destiny))}%` }}
          />
        </div>
        <span className="bl-num font-mono text-xs font-black text-amber-300">{state.meta.destiny}</span>
      </div>

      {state.injury && (
        <p className="mt-3 rounded-xl border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-xs font-semibold text-rose-200">
          傷勢：{state.injury.name}
          {state.injury.seasonsLeft > 0 && `（復健中，還需 ${state.injury.seasonsLeft} 季）`}
        </p>
      )}

      {(state.flags.preferBullpen ||
        state.flags.tradeCooldown > 0 ||
        state.flags.surgeryMiss > 0) && (
        <ul className="mt-3 space-y-1 rounded-xl border border-sky-400/35 bg-sky-500/10 px-3 py-2 text-[11px] font-medium text-sky-100">
          {state.flags.preferBullpen && <li>路線：後援固定</li>}
          {state.flags.surgeryMiss > 0 && (
            <li className="bl-num">手術缺席：還剩 {state.flags.surgeryMiss} 季</li>
          )}
          {state.flags.tradeCooldown > 0 && (
            <li className="bl-num">交易冷卻：還剩 {state.flags.tradeCooldown} 季</li>
          )}
        </ul>
      )}

      {/* Chapter, Coach Portrait Card & Rival Telemetry */}
      {(state.coach || state.rival) && (
        <div className="mt-3.5 border-t border-slate-700/50 pt-3.5 space-y-3">
          <p className="text-[10px] font-extrabold tracking-[0.14em] text-amber-300/80">
            章節・{chapterShort(state.chapterId)}
            {chapterById(state.chapterId) ? `　${chapterById(state.chapterId)!.title}` : ''}
          </p>
          {state.coach && (
            <div className="flex items-center gap-3 rounded-xl border border-slate-700/60 bg-[#060c18]/65 p-2.5">
              <div className="bl-portrait-frame h-14 w-14 shrink-0">
                <img
                  src={`${import.meta.env.BASE_URL}coaches/coach-${state.coach.style}.jpg`}
                  alt={coachStyleInfo(state.coach.style).label}
                  className="h-full w-full object-cover object-top"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="truncate text-xs font-bold text-slate-100">
                    {state.coach.name}
                    <span className="ml-1.5 rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                      {coachStyleInfo(state.coach.style).label}
                    </span>
                  </p>
                  <span className="bl-num shrink-0 font-mono text-xs font-black text-sky-300">
                    {state.coach.bond}
                  </span>
                </div>
                <p className="mt-0.5 text-[10px] text-slate-400">指導教練羈絆</p>
                <div className="mt-1.5">
                  <Bar value={state.coach.bond} color="#38bdf8" />
                </div>
              </div>
            </div>
          )}
          {state.teammates?.length > 0 && (
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-950/20 px-3 py-2 text-[11px] text-slate-300">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-400">隊伍默契</span>
                <span className="bl-num font-mono font-black text-emerald-300">{teamChemistry(state)}</span>
              </div>
              <p className="mt-1 truncate text-[11px] text-slate-400">
                {state.teammates.map((t) => t.name).join('・')}
              </p>
            </div>
          )}
          {state.rival && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/25 bg-rose-950/25 px-3 py-2 text-[11px]">
              <span className="font-bold text-slate-200 truncate">宿敵 {state.rival.name}</span>
              <span className="bl-num shrink-0 font-mono">
                <span className="font-bold text-rose-300">對抗 {state.rival.rivalry}</span>
                <span className="ml-2 text-slate-400">OVR {state.rival.overall}</span>
              </span>
            </div>
          )}
        </div>
      )}

      {state.abilities.length > 0 && (
        <div className="mt-3.5 border-t border-slate-700/50 pt-3">
          <p className="text-[10px] font-extrabold tracking-[0.14em] text-slate-400">特殊能力</p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {state.abilities.map((id) => {
              const ability = abilityById(id);
              if (!ability) return null;
              return (
                <li
                  key={id}
                  title={ability.desc}
                  className="rounded-lg border border-sky-400/45 bg-sky-500/12 px-2.5 py-0.5 text-[11px] font-bold text-sky-200"
                >
                  {ability.label}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {state.traits.length > 0 && (
        <div className="mt-3.5 border-t border-slate-700/50 pt-3">
          <p className="text-[10px] font-extrabold tracking-[0.14em] text-slate-400">已覺醒特質</p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {state.traits.map((id) => {
              const trait = traitById(id);
              if (!trait) return null;
              return (
                <li
                  key={id}
                  title={trait.desc}
                  className="rounded-full border border-amber-400/50 bg-amber-500/12 px-2.5 py-0.5 text-[11px] font-bold text-amber-200"
                >
                  ✦ {trait.label}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {state.arsenal.length > 0 && (
        <div className="mt-3.5 border-t border-slate-700/50 pt-3">
          <p className="text-[10px] font-extrabold tracking-[0.14em] text-slate-400">球種配球</p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {[...state.arsenal]
              .sort((a, b) => b.level - a.level)
              .map((slot) => (
                <li
                  key={slot.id}
                  title={pitchInfo(slot.id).blurb}
                  className="rounded-lg border border-slate-700/70 bg-[#060c18]/75 px-2.5 py-0.5 text-[11px] font-semibold text-slate-200"
                >
                  {pitchInfo(slot.id).label}
                  <span className="ml-1.5 font-black" style={{ color: gradeColor(slot.level) }}>
                    {grade(slot.level)}
                  </span>
                </li>
              ))}
          </ul>
        </div>
      )}

      {(state.finance.salary > 0 || state.finance.earnings > 0) && (
        <dl className="mt-3.5 flex items-baseline justify-between border-t border-slate-700/50 pt-3 text-[11px]">
          <div>
            <dt className="inline text-slate-400">年薪 </dt>
            <dd className="bl-num inline font-mono font-bold text-emerald-300">{formatMoney(state.finance.salary)}</dd>
          </div>
          <div>
            <dt className="inline text-slate-400">生涯收入 </dt>
            <dd className="bl-num inline font-mono font-bold text-amber-200">{formatMoney(state.finance.earnings)}</dd>
          </div>
        </dl>
      )}

      <p className="mt-3 text-[11px] font-medium text-slate-400">
        {league.label}・<span className="text-slate-300">{state.team}</span>
      </p>
    </section>
  );
}
