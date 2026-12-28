/**
 * Tactical HUD bar: Keyboard shortcuts guide, mobile quick strip, and collapsible cockpit drawers.
 */

import React, { useState } from 'react';
import { Activity, Shield, X, Zap, Footprints, Flame } from 'lucide-react';
import type { HitTelemetry, PitchTelemetry, StrikeZonePitch } from '../telemetry.ts';
import type { DefenseAlignment } from '../fielding.ts';
import type { PitcherProfile, PitchType } from '../pitching.ts';
import type { SwingMode } from '../hitting.ts';
import type { TeamId } from '../teams.ts';
import { MAX_MOJO } from '../arcadeDepth.ts';
import { TelemetryWing } from './TelemetryWing.tsx';
import { DossierWing } from './DossierWing.tsx';

interface TacticalHudBarProps {
  isPlayerBatting: boolean;
  pitchTelemetry: PitchTelemetry | null;
  hitTelemetry: HitTelemetry | null;
  strikeZonePitches: StrikeZonePitch[];
  currentPitch: StrikeZonePitch | null;
  activePitchType: PitchType | null;
  pitcherProfile: PitcherProfile | null;
  defenseAlignment: DefenseAlignment;
  bases: [boolean, boolean, boolean];
  outs: number;
  strikes: number;
  balls: number;
  parkFenceDist: number;
  parkGapMul: number;
  parkName?: string;
  isBunting: boolean;
  onToggleBunt: () => void;
  canBunt: boolean;
  stealAttempt: boolean;
  onTriggerSteal: () => void;
  canSteal: boolean;
  swingMode?: SwingMode;
  onSetSwingMode?: (m: SwingMode) => void;
  announcerText?: string;
  mojoValue?: number;
  isOnFire?: boolean;
  opponentTeamId?: TeamId;
}

export function TacticalHudBar(props: TacticalHudBarProps): React.ReactElement {
  const [mobileDrawer, setMobileDrawer] = useState<'telemetry' | 'dossier' | null>(null);

  const hasRisp = props.bases[1] || props.bases[2];
  const swingMode: SwingMode = props.swingMode ?? 'normal';
  const mojoValue = Math.max(0, Math.min(MAX_MOJO, props.mojoValue ?? 0));
  const mojoPct = Math.round((mojoValue / MAX_MOJO) * 100);
  const isOnFire = Boolean(props.isOnFire);
  const announcerText = props.announcerText ?? '歡迎來到玩具夜間大球場！準備投出第一球！';

  return (
    <div className="w-full flex flex-col gap-2">
      {/* Live Play-by-Play Announcer Broadcast Bar */}
      <div
        className={`announcer-ticker flex items-center gap-2.5 bg-zinc-900/95 border rounded-2xl px-3.5 py-2 shadow-lg transition-colors ${
          isOnFire
            ? 'border-amber-400/50 bg-amber-950/30 on-fire-glow'
            : 'border-white/10'
        }`}
        role="status"
        aria-live="polite"
      >
        <span className="inline-flex items-center gap-1.5 shrink-0 px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/40 text-rose-200 text-[10px] sm:text-[11px] font-extrabold tracking-wide">
          <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-pulse" />
          🎙️ LIVE 球場廣播
        </span>
        <p className="text-xs sm:text-sm font-semibold text-zinc-100 truncate min-w-0 flex-1">
          {announcerText}
        </p>
        {isOnFire && (
          <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-500/30 to-orange-500/30 border border-amber-400/60 text-amber-200 text-[10px] font-extrabold animate-pulse">
            🔥 ON FIRE!
          </span>
        )}
      </div>

      {/* Desktop Keyboard HUD */}
      <div className="hidden lg:flex items-center justify-between gap-3 bg-zinc-900/90 border border-white/10 rounded-2xl px-4 py-2.5 text-xs text-zinc-300 shadow-lg">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-1.5">
            <kbd className="bg-zinc-800 px-2 py-0.5 rounded font-mono text-[11px] border border-white/10 font-bold">
              Space
            </kbd>
            <span>{props.isPlayerBatting ? '揮棒擊球' : '抓準節奏投球'}</span>
          </div>
          <div className="w-px h-3.5 bg-white/10" />
          <div className="flex items-center gap-1.5">
            <kbd className="bg-zinc-800 px-2 py-0.5 rounded font-mono text-[11px] border border-white/10 font-bold">
              ← →
            </kbd>
            <span>{props.isPlayerBatting ? '拉打 / 推打' : '出手後微調'}</span>
          </div>
          <div className="w-px h-3.5 bg-white/10" />
          <button
            type="button"
            onClick={() => props.onSetSwingMode?.(swingMode === 'power' ? 'normal' : 'power')}
            className={`flex items-center gap-1.5 px-2 py-0.5 rounded-lg border transition-colors ${
              swingMode === 'power'
                ? 'bg-orange-500/25 border-orange-400 text-orange-200 font-bold'
                : 'bg-transparent border-transparent hover:border-white/15 text-zinc-300'
            }`}
          >
            <kbd
              className={`px-1.5 py-0.5 rounded font-mono text-[10px] border font-bold ${
                swingMode === 'power'
                  ? 'bg-orange-500/30 border-orange-400 text-orange-100'
                  : 'bg-zinc-800 border-white/10'
              }`}
            >
              Shift
            </kbd>
            <span>強力豪打</span>
          </button>
          <button
            type="button"
            onClick={() => props.onSetSwingMode?.(swingMode === 'contact' ? 'normal' : 'contact')}
            className={`flex items-center gap-1.5 px-2 py-0.5 rounded-lg border transition-colors ${
              swingMode === 'contact'
                ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200 font-bold'
                : 'bg-transparent border-transparent hover:border-white/15 text-zinc-300'
            }`}
          >
            <kbd
              className={`px-1.5 py-0.5 rounded font-mono text-[10px] border font-bold ${
                swingMode === 'contact'
                  ? 'bg-cyan-500/30 border-cyan-400 text-cyan-100'
                  : 'bg-zinc-800 border-white/10'
              }`}
            >
              C
            </kbd>
            <span>巧打護球</span>
          </button>
          <div className="w-px h-3.5 bg-white/10" />
          <div className="flex items-center gap-1.5">
            <kbd
              className={`px-1.5 py-0.5 rounded font-mono text-[10px] border font-bold ${
                props.isBunting
                  ? 'bg-amber-500/30 border-amber-400 text-amber-200'
                  : 'bg-zinc-800 border-white/10'
              }`}
            >
              B
            </kbd>
            <span className={props.isBunting ? 'text-amber-300 font-bold' : ''}>
              {props.isBunting ? '短打中' : '短打'}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <kbd
              className={`px-1.5 py-0.5 rounded font-mono text-[10px] border font-bold ${
                props.stealAttempt
                  ? 'bg-emerald-500/30 border-emerald-400 text-emerald-200'
                  : 'bg-zinc-800 border-white/10'
              }`}
            >
              S
            </kbd>
            <span className={props.stealAttempt ? 'text-emerald-300 font-bold' : ''}>
              {props.stealAttempt ? '盜壘中' : '盜壘'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 text-[11px] font-mono shrink-0">
          {/* Compact Mojo 氣勢條 */}
          <div
            className={`flex items-center gap-2 px-2.5 py-1 rounded-xl border ${
              isOnFire
                ? 'bg-amber-500/20 border-amber-400/60 text-amber-200 on-fire-glow'
                : 'bg-zinc-950/70 border-white/10 text-zinc-300'
            }`}
            title="Mojo 氣勢條：累積好表現進入 🔥 ON FIRE 狀態，全面強化打擊與投球！"
          >
            <Flame className={`w-3.5 h-3.5 ${isOnFire ? 'text-amber-400 animate-bounce' : 'text-orange-400'}`} />
            <span className="text-[10px] font-bold">
              {isOnFire ? '🔥 ON FIRE!' : '氣勢'}
            </span>
            <div className="w-16 h-2 rounded-full bg-zinc-800 overflow-hidden border border-white/10">
              <div
                className={`mojo-meter-fill h-full rounded-full transition-all duration-300 ${
                  isOnFire
                    ? 'bg-gradient-to-r from-amber-400 via-orange-400 to-rose-400'
                    : 'bg-gradient-to-r from-amber-500 to-orange-500'
                }`}
                style={{ width: `${mojoPct}%` }}
              />
            </div>
            <span className="text-[10px] tabular-nums w-7 text-right">{mojoPct}%</span>
          </div>

          {hasRisp && (
            <span className="bg-red-500/20 text-red-300 px-2 py-0.5 rounded-full border border-red-500/30 animate-pulse font-bold">
              ● RISP
            </span>
          )}
          {props.hitTelemetry && (
            <span className="text-zinc-400">
              <strong className="text-emerald-400">{props.hitTelemetry.exitVeloKmh}k</strong> ·{' '}
              <strong className="text-yellow-400">{props.hitTelemetry.launchAngleDeg}°</strong>
            </span>
          )}
        </div>
      </div>

      {/* Mobile Tactical Quick Bar (Visible only on < lg screens) */}
      <div className="flex lg:hidden flex-col gap-2 bg-zinc-900/95 border border-white/10 rounded-2xl p-2 px-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 overflow-x-auto min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawer('telemetry')}
              className="flex items-center gap-1.5 bg-cyan-950/60 border border-cyan-800/50 text-cyan-200 px-2.5 py-1.5 rounded-xl text-xs font-bold shrink-0 min-h-[40px] touch-manipulation"
            >
              <Activity className="w-3.5 h-3.5 text-cyan-400" />
              <span>遙測儀</span>
              {props.pitchTelemetry && (
                <span className="font-mono text-[10px] text-cyan-300 ml-1">
                  {props.pitchTelemetry.speedKmh}k
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileDrawer('dossier')}
              className="flex items-center gap-1.5 bg-amber-950/60 border border-amber-800/50 text-amber-200 px-2.5 py-1.5 rounded-xl text-xs font-bold shrink-0 min-h-[40px] touch-manipulation"
            >
              <Shield className="w-3.5 h-3.5 text-amber-400" />
              <span>戰略情資</span>
              {hasRisp && (
                <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              )}
            </button>
          </div>

          {/* Mobile quick action buttons for Bunt and Steal */}
          {props.isPlayerBatting && (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={!props.canBunt}
                onClick={props.onToggleBunt}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all min-h-[40px] touch-manipulation ${
                  !props.canBunt
                    ? 'bg-zinc-900/40 border-white/5 text-zinc-600'
                    : props.isBunting
                      ? 'bg-amber-500/30 border-amber-400 text-amber-200'
                      : 'bg-zinc-800 border-white/10 text-zinc-300'
                }`}
              >
                <Zap className="w-3.5 h-3.5 text-amber-400" />
                <span>{props.isBunting ? '短打中' : '短打'}</span>
              </button>

              <button
                type="button"
                disabled={!props.canSteal}
                onClick={props.onTriggerSteal}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all min-h-[40px] touch-manipulation ${
                  !props.canSteal
                    ? 'bg-zinc-900/40 border-white/5 text-zinc-600'
                    : props.stealAttempt
                      ? 'bg-emerald-500/30 border-emerald-400 text-emerald-200'
                      : 'bg-zinc-800 border-white/10 text-zinc-300'
                }`}
              >
                <Footprints className="w-3.5 h-3.5 text-emerald-400" />
                <span>{props.stealAttempt ? '盜壘中' : '盜壘'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Mobile Swing Mode + Mojo quick row */}
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/5">
          {props.isPlayerBatting && props.onSetSwingMode ? (
            <div className="flex items-center gap-1 flex-1">
              {(
                [
                  { id: 'normal' as SwingMode, label: '標準', active: 'bg-zinc-700 border-zinc-400 text-white' },
                  { id: 'power' as SwingMode, label: '🔥 強力', active: 'bg-orange-500/30 border-orange-400 text-orange-100' },
                  { id: 'contact' as SwingMode, label: '🎯 巧打', active: 'bg-cyan-500/30 border-cyan-400 text-cyan-100' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => props.onSetSwingMode?.(opt.id)}
                  className={`flex-1 py-1.5 px-2 rounded-xl text-[11px] font-bold border transition-all min-h-[36px] touch-manipulation ${
                    swingMode === opt.id
                      ? opt.active
                      : 'bg-zinc-950/60 border-white/10 text-zinc-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          ) : (
            <span className="text-[11px] text-zinc-400 font-bold">氣勢 Mojo</span>
          )}

          <div
            className={`flex items-center gap-1.5 px-2 py-1 rounded-xl border shrink-0 ${
              isOnFire
                ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                : 'bg-zinc-950/70 border-white/10 text-zinc-300'
            }`}
          >
            <Flame className="w-3 h-3 text-amber-400" />
            <div className="w-12 h-1.5 rounded-full bg-zinc-800 overflow-hidden">
              <div
                className="mojo-meter-fill h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500"
                style={{ width: `${mojoPct}%` }}
              />
            </div>
            <span className="font-mono text-[10px] tabular-nums">{mojoPct}%</span>
          </div>
        </div>
      </div>

      {/* Mobile Drawer Modal */}
      {mobileDrawer && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-sm lg:hidden">
          <div className="relative w-full max-w-md max-h-[85vh] overflow-y-auto bg-zinc-950 border border-white/15 rounded-3xl p-4 shadow-2xl flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <span className="text-xs font-bold text-zinc-300 tracking-wider">
                {mobileDrawer === 'telemetry' ? '戰術遙測儀 · STATCAST' : '戰略情資儀 · DUGOUT'}
              </span>
              <button
                type="button"
                onClick={() => setMobileDrawer(null)}
                className="w-8 h-8 rounded-full bg-zinc-800 hover:bg-zinc-700 flex items-center justify-center text-zinc-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {mobileDrawer === 'telemetry' ? (
              <TelemetryWing
                pitchTelemetry={props.pitchTelemetry}
                hitTelemetry={props.hitTelemetry}
                strikeZonePitches={props.strikeZonePitches}
                currentPitch={props.currentPitch}
                activePitchType={props.activePitchType}
                isPlayerBatting={props.isPlayerBatting}
              />
            ) : (
              <DossierWing
                pitcherProfile={props.pitcherProfile}
                defenseAlignment={props.defenseAlignment}
                bases={props.bases}
                outs={props.outs}
                strikes={props.strikes}
                balls={props.balls}
                parkFenceDist={props.parkFenceDist}
                parkGapMul={props.parkGapMul}
                parkName={props.parkName}
                isBunting={props.isBunting}
                onToggleBunt={props.onToggleBunt}
                canBunt={props.canBunt}
                stealAttempt={props.stealAttempt}
                onTriggerSteal={props.onTriggerSteal}
                canSteal={props.canSteal}
                isPlayerBatting={props.isPlayerBatting}
                opponentTeamId={props.opponentTeamId}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
