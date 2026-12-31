import React, { useEffect, useMemo } from 'react';
import type { GameState } from '../game/types';
import { LEAGUES, POSITIONS } from '../game/config';
import { playHeartbeat } from '../game/baseballAudio';

interface StadiumDiamondProps {
  state: GameState;
  isClutch?: boolean;
  clutchPrompt?: string;
}

interface RunnerState {
  first: boolean;
  second: boolean;
  third: boolean;
}

function parseRunners(text: string): RunnerState {
  if (text.includes('滿壘')) {
    return { first: true, second: true, third: true };
  }
  if (text.includes('二三壘') || text.includes('得點圈有人')) {
    return { first: false, second: true, third: true };
  }
  if (text.includes('一三壘')) {
    return { first: true, second: false, third: true };
  }
  if (text.includes('一二壘')) {
    return { first: true, second: true, third: false };
  }
  if (text.includes('二壘')) {
    return { first: false, second: true, third: false };
  }
  if (text.includes('三壘')) {
    return { first: false, second: false, third: true };
  }
  if (text.includes('一壘')) {
    return { first: true, second: false, third: false };
  }
  // Default runner on 2nd (scoring position) for tension
  return { first: false, second: true, third: false };
}

/**
 * Interactive baseball diamond field, ESPN-style broadcast scorebug HUD,
 * Biometric Heart-Rate ECG Telemetry, and Batter-Pitcher Duel Radar.
 */
export function StadiumDiamond({
  state,
  isClutch = false,
  clutchPrompt = '',
}: StadiumDiamondProps): React.ReactElement {
  const runners = isClutch ? parseRunners(clutchPrompt) : { first: false, second: false, third: false };
  const leagueName = LEAGUES[state.league]?.label ?? '棒球聯賽';
  const posLabel = POSITIONS.find((p) => p.id === state.position)?.label ?? '球員';
  const isPitcher = state.position === 'P';

  // Calculate dynamic clutch pressure & biometric heart rate (BPM)
  const { bpm, dbLevel, cardiacLabel, runnerTension } = useMemo(() => {
    let baseBpm = 76;
    let baseDb = 86;
    let label = '正常心率 · 平穩';
    let tension = '壘上無人';

    const runnerCount = (runners.first ? 1 : 0) + (runners.second ? 1 : 0) + (runners.third ? 1 : 0);

    if (runnerCount === 3) {
      baseBpm += 45;
      baseDb += 19;
      tension = '滿壘大危機！';
    } else if (runners.second || runners.third) {
      baseBpm += 28;
      baseDb += 13;
      tension = '得點圈有人！';
    } else if (runnerCount > 0) {
      baseBpm += 15;
      baseDb += 7;
      tension = '壘上有人';
    }

    // Guts modifier: high guts cools heart down; low guts makes heart race
    const guts = state.attrs.guts ?? 40;
    if (guts < 35) {
      baseBpm += 16;
    } else if (guts > 70) {
      baseBpm -= 10;
    }

    // Motivation modifier: high motivation increases focus & adrenaline
    if (state.meta.motivation > 70) {
      baseBpm += 6;
      baseDb += 3;
    }

    if (baseBpm >= 135) {
      label = '心率狂飆 · 極度緊繃';
    } else if (baseBpm >= 105) {
      label = '腎上腺素激增 · 專注對決';
    } else {
      label = '大心臟 · 冷靜沉著';
    }

    return {
      bpm: Math.min(168, Math.max(72, baseBpm)),
      dbLevel: Math.min(112, Math.max(82, baseDb)),
      cardiacLabel: label,
      runnerTension: tension,
    };
  }, [runners, state.attrs.guts, state.meta.motivation]);

  // Audio heartbeat pulse in clutch mode
  useEffect(() => {
    if (!isClutch) return;
    playHeartbeat(bpm);
    const interval = window.setInterval(() => {
      playHeartbeat(bpm);
    }, Math.max(1200, (60 / bpm) * 2000));
    return () => window.clearInterval(interval);
  }, [isClutch, bpm]);

  return (
    <div
      className={`bl-glass-bug relative overflow-hidden rounded-2xl p-3.5 transition-all ${
        isClutch
          ? 'border-rose-400/55 shadow-[0_0_32px_rgba(244,63,94,0.18)]'
          : 'border-emerald-400/25'
      }`}
    >
      {/* Top Broadcast Scorebug Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-700/55">
        <div className="flex items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-widest ${
              isClutch
                ? 'border border-rose-400/50 bg-rose-500/20 text-rose-200'
                : 'border border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                isClutch ? 'bg-rose-400 animate-ping' : 'bg-emerald-400 animate-pulse'
              }`}
            />
            {isClutch ? 'CLUTCH LIVE' : 'ON FIELD'}
          </span>
          <span className="text-xs font-extrabold tracking-wide text-slate-100">
            {isClutch ? '賽事關鍵局面 · 即時戰況' : `${leagueName} · ${state.team}`}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {isClutch && (
            <span className="bl-num rounded-md border border-rose-400/40 bg-rose-500/20 px-2 py-0.5 font-mono text-[10px] font-black text-rose-200">
              HR {bpm} BPM
            </span>
          )}
          <span className="bl-num rounded-md border border-amber-400/35 bg-[#060c18]/85 px-2.5 py-0.5 font-mono text-[11px] font-bold text-amber-300">
            {state.age} 歲 · 第 {state.turnIndex + 1} 回合
          </span>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3.5 sm:grid-cols-[112px_1fr] sm:items-center">
        {/* Crisp Broadcast Diamond SVG */}
        <div className="relative flex items-center justify-center rounded-xl border border-slate-700/50 bg-[#060c18]/75 p-2">
          <div className="relative" style={{ width: 96, height: 86 }}>
            <svg viewBox="0 0 100 90" className="w-full h-full select-none">
              <defs>
                <linearGradient id="bl-infield-turf" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#065f46" stopOpacity="0.85" />
                </linearGradient>
              </defs>
              {/* Outer dirt arc hint */}
              <path
                d="M14,45 Q50,2 86,45 Q50,86 14,45 Z"
                fill="rgba(180, 118, 48, 0.14)"
                stroke="rgba(251, 191, 36, 0.25)"
                strokeWidth="1"
              />
              {/* Infield Grass diamond */}
              <polygon
                points="50,15 80,45 50,75 20,45"
                fill="url(#bl-infield-turf)"
                stroke="#f59e0b"
                strokeWidth="1.6"
              />
              {/* Pitcher's mound */}
              <circle cx="50" cy="45" r="5.5" fill="#92400e" stroke="#fbbf24" strokeWidth="0.9" />
              <circle cx="50" cy="45" r="1.8" fill="#fef3c7" />

              {/* Basepaths */}
              <line x1="50" y1="75" x2="80" y2="45" stroke="#fef3c7" strokeWidth="1.1" strokeOpacity="0.8" strokeDasharray="2 2" />
              <line x1="80" y1="45" x2="50" y2="15" stroke="#fef3c7" strokeWidth="1.1" strokeOpacity="0.8" strokeDasharray="2 2" />
              <line x1="50" y1="15" x2="20" y2="45" stroke="#fef3c7" strokeWidth="1.1" strokeOpacity="0.8" strokeDasharray="2 2" />
              <line x1="20" y1="45" x2="50" y2="75" stroke="#fef3c7" strokeWidth="1.1" strokeOpacity="0.8" strokeDasharray="2 2" />

              {/* 2nd Base (Top) */}
              <rect
                x="45.5"
                y="10.5"
                width="9"
                height="9"
                rx="1"
                transform="rotate(45 50 15)"
                fill={runners.second ? '#fbbf24' : '#e2e8f0'}
                stroke={runners.second ? '#f97316' : '#1e293b'}
                strokeWidth="1.5"
                className={runners.second ? 'animate-pulse' : ''}
              />

              {/* 1st Base (Right) */}
              <rect
                x="75.5"
                y="40.5"
                width="9"
                height="9"
                rx="1"
                transform="rotate(45 80 45)"
                fill={runners.first ? '#fbbf24' : '#e2e8f0'}
                stroke={runners.first ? '#f97316' : '#1e293b'}
                strokeWidth="1.5"
                className={runners.first ? 'animate-pulse' : ''}
              />

              {/* 3rd Base (Left) */}
              <rect
                x="15.5"
                y="40.5"
                width="9"
                height="9"
                rx="1"
                transform="rotate(45 20 45)"
                fill={runners.third ? '#fbbf24' : '#e2e8f0'}
                stroke={runners.third ? '#f97316' : '#1e293b'}
                strokeWidth="1.5"
                className={runners.third ? 'animate-pulse' : ''}
              />

              {/* Home Plate (Bottom) */}
              <polygon
                points="50,79 55,73.5 55,70 45,70 45,73.5"
                fill="#ffffff"
                stroke="#1e293b"
                strokeWidth="1.1"
              />
            </svg>
          </div>
        </div>

        {/* Telemetry & ECG Monitor Section */}
        <div className="flex flex-col justify-center gap-2.5">
          {isClutch ? (
            <div className="space-y-2.5">
              {/* Broadcast Scorebug Strip: Runners + BSO LEDs + Decibel Meter */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/25 bg-[#060c18]/85 px-3 py-2 text-xs">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="rounded bg-amber-400/15 px-2 py-0.5 font-extrabold text-amber-200">
                    {runnerTension}
                  </span>
                  {/* B-S-O Broadcast Lamps */}
                  <div className="flex items-center gap-2.5 font-mono text-[10px] font-black">
                    <span className="flex items-center gap-1 text-emerald-400">
                      B
                      <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]" />
                      <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]" />
                    </span>
                    <span className="flex items-center gap-1 text-amber-400">
                      S
                      <span className="h-2 w-2 rounded-full bg-amber-400 shadow-[0_0_6px_#fbbf24]" />
                      <span className="h-2 w-2 rounded-full bg-amber-400 shadow-[0_0_6px_#fbbf24]" />
                    </span>
                    <span className="flex items-center gap-1 text-rose-400">
                      O
                      <span className="h-2 w-2 rounded-full bg-rose-500 shadow-[0_0_6px_#f43f5e] animate-pulse" />
                      <span className="h-2 w-2 rounded-full bg-rose-500 shadow-[0_0_6px_#f43f5e] animate-pulse" />
                    </span>
                  </div>
                </div>

                {/* Stadium Crowd Decibel Meter */}
                <div className="flex items-center gap-2">
                  <span className="bl-num font-mono text-[10px] text-slate-400">
                    場內音壓 <span className="font-black text-amber-300">{dbLevel} dB</span>
                  </span>
                  <div className="flex h-3.5 items-end gap-0.5">
                    <span className="h-1.5 w-1 rounded-sm bg-emerald-500" />
                    <span className="h-2 w-1 rounded-sm bg-emerald-400" />
                    <span className="h-2.5 w-1 rounded-sm bg-amber-400" />
                    <span className="h-3.5 w-1 rounded-sm bg-rose-500 animate-pulse" />
                  </div>
                </div>
              </div>

              {/* Biometric ECG Heart Rate Monitor Panel */}
              <div className="relative overflow-hidden rounded-xl border border-rose-500/35 bg-[#060c18]/90 p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-4 w-4 items-center justify-center text-rose-400 animate-bounce">
                      ♥
                    </span>
                    <span className="bl-num font-mono text-sm font-black text-rose-300">
                      {bpm} <span className="text-[10px] font-semibold text-slate-400">BPM</span>
                    </span>
                    <span className="text-[10px] text-slate-600">|</span>
                    <span className="text-[11px] font-bold text-rose-200">
                      {cardiacLabel}
                    </span>
                  </div>

                  {/* Duel Radar Gun Badge */}
                  <div className="bl-num rounded-md bg-sky-500/15 border border-sky-400/35 px-2 py-0.5 text-[10px] font-extrabold text-sky-200">
                    {isPitcher
                      ? '🎯 決勝配球預判'
                      : '⚡ 雷達測速 152 km/h 戒備'}
                  </div>
                </div>

                {/* Simulated Animated ECG Waveform Canvas */}
                <div className="mt-2 h-6 w-full overflow-hidden rounded-md bg-slate-950/90 border border-rose-500/15">
                  <svg
                    viewBox="0 0 300 24"
                    preserveAspectRatio="none"
                    className="h-full w-full stroke-rose-400 select-none"
                    style={{ strokeWidth: 1.6, fill: 'none' }}
                  >
                    <line x1="0" y1="12" x2="300" y2="12" stroke="rgba(244,63,94,0.18)" strokeDasharray="4 4" />
                    <path
                      d="M 0,12 L 20,12 L 24,10 L 28,12 L 35,12 L 38,14 L 42,2 L 46,22 L 50,12 L 60,12 L 68,9 L 76,12 L 100,12 L 120,12 L 124,10 L 128,12 L 135,12 L 138,14 L 142,2 L 146,22 L 150,12 L 160,12 L 168,9 L 176,12 L 200,12 L 220,12 L 224,10 L 228,12 L 235,12 L 238,14 L 242,2 L 246,22 L 250,12 L 260,12 L 268,9 L 276,12 L 300,12"
                      className="animate-pulse"
                    />
                  </svg>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-700/50 bg-[#060c18]/70 px-3 py-2">
                <p className="text-[10px] font-bold tracking-wider text-slate-400">登錄守位 / 所屬球團</p>
                <p className="mt-0.5 text-xs font-extrabold text-slate-100">
                  {posLabel}
                  <span className="mx-1.5 text-slate-600">·</span>
                  <span className="text-amber-200">{state.team}</span>
                </p>
              </div>
              {state.coach ? (
                <div className="flex items-center gap-2.5 rounded-xl border border-slate-700/50 bg-[#060c18]/70 px-2.5 py-1.5">
                  <div className="bl-portrait-frame h-9 w-9 shrink-0 rounded-lg">
                    <img
                      src={`${import.meta.env.BASE_URL}coaches/coach-${state.coach.style}.jpg`}
                      alt={state.coach.name}
                      className="h-full w-full object-cover object-top"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold tracking-wider text-slate-400">指導教練</p>
                    <p className="truncate text-xs font-bold text-sky-200">{state.coach.name}</p>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-slate-700/50 bg-[#060c18]/70 px-3 py-2">
                  <p className="text-[10px] font-bold tracking-wider text-slate-400">所屬聯賽</p>
                  <p className="mt-0.5 truncate text-xs font-bold text-emerald-200">{leagueName}</p>
                </div>
              )}
              {state.rival && (
                <div className="sm:col-span-2 flex items-center justify-between gap-2 rounded-xl border border-rose-500/25 bg-rose-950/20 px-3 py-1.5 text-[11px]">
                  <span className="text-slate-300">
                    生涯宿敵：<strong className="text-rose-200">{state.rival.name}</strong>
                  </span>
                  <span className="bl-num font-mono text-[10px] font-bold text-rose-300">
                    宿敵熱度 {state.rival.rivalry}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
