import { Coins, Compass, Heart, Layers, Zap } from 'lucide-react';
import { RelicIcon } from './RelicIcon';
import { FLOOR_MUTATOR_BY_ID } from '../game/mutators';
import type { DirectionClearance, RiskLevel } from '../game/radar';
import { RELIC_BY_ID } from '../game/relics';
import { getSynergyStatuses } from '../game/synergies';
import type { Dir, FloorMutatorId, Phase, RelicId } from '../game/types';

export interface HudSnapshot {
  phase: Phase;
  floor: number;
  layoutName: string;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  coins: number;
  score: number;
  kills: number;
  eaten: number;
  quota: number;
  length: number;
  growth: number;
  relics: RelicId[];
  bossHp: number;
  bossMaxHp: number;
  bossPhase2: boolean;
  exitOpen: boolean;
  dashReady: boolean;
  pulseReady: boolean;
  combo: number;
  maxCombo: number;
  lengthBonusPct: number;
  heavyDashReady: boolean;
  wallBreaks: number;
  floorMutator: FloorMutatorId | null;
  grazes: number;
  coilCrushes: number;
  elitesSlain: number;
  endless: boolean;
  ironsnake: boolean;
  daily: boolean;
  buildName: string;
  speedMs: number;
  stepsPerSecond: number;
  evolutionTier: string;
  evolutionColor: string;
  riskLevel: RiskLevel;
  reachableTiles: number;
  clearance: DirectionClearance;
  archetypeName: string;
  archetypeBadge: string;
  currentDir: Dir;
}

interface HudProps {
  hud: HudSnapshot;
  seedLabel: string;
  onOpenLore?: () => void;
}

export function Hud({ hud, seedLabel, onOpenLore }: HudProps) {
  const energyPercent = Math.round((hud.energy / hud.maxEnergy) * 100);
  const synergies = getSynergyStatuses(hud.relics).filter((s) => s.count > 0);
  const mutator = hud.floorMutator ? FLOOR_MUTATOR_BY_ID[hud.floorMutator] : null;
  const objective = hud.bossMaxHp > 0
    ? `首領 ${hud.bossHp}/${hud.bossMaxHp}${hud.bossPhase2 ? ' · 狂暴' : ''}`
    : hud.exitOpen
      ? '出口已開啟'
      : `果實 ${Math.min(hud.eaten, hud.quota)}/${hud.quota}`;

  const riskBadge =
    hud.riskLevel === 'safe'
      ? { text: '安全', color: 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300' }
      : hud.riskLevel === 'warning'
        ? { text: '緊縮', color: 'border-amber-500/50 bg-amber-950/50 text-amber-300' }
        : { text: '死角！', color: 'border-rose-500/70 bg-rose-950/70 text-rose-200 animate-pulse' };

  return (
    <div className="w-full max-w-xl mx-auto space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-sky-300" />
          <span className="font-bold">
            第 {hud.floor} 層{hud.endless && <span className="text-amber-300"> · 無盡</span>}
            {hud.ironsnake && <span className="text-rose-300"> · 鐵蛇</span>}
            {hud.daily && <span className="text-emerald-300"> · 每日</span>}
          </span>
          <span className="hidden lg:inline text-xs text-slate-400">{hud.layoutName}</span>
          <span className="text-xs text-emerald-300/80">{hud.buildName}</span>
          <span className={`hidden lg:inline text-[10px] px-1.5 py-0.5 rounded border ${riskBadge.color}`}>
            {riskBadge.text}
          </span>
          {onOpenLore && (
            <button
              type="button"
              onClick={onOpenLore}
              className="hidden lg:inline-flex px-2 py-0.5 rounded-lg border border-emerald-500/40 bg-emerald-950/60 hover:bg-emerald-900 text-[11px] font-bold text-emerald-200 items-center gap-1 touch-manipulation min-h-[36px]"
              aria-label="地牢由來與聖物圖鑑"
              title="地牢由來與聖物圖鑑"
            >
              <span>📜</span>
              <span>圖鑑</span>
            </button>
          )}
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span aria-label={`生命 ${hud.hp}/${hud.maxHp}`} className="flex items-center gap-1">
            {Array.from({ length: hud.maxHp }, (_, i) => (
              <Heart
                key={i}
                className={`w-4 h-4 ${i < hud.hp ? 'text-rose-400 fill-rose-400' : 'text-slate-700'}`}
              />
            ))}
          </span>
          <span className="flex items-center gap-1 text-amber-300">
            <Coins className="w-4 h-4" />
            <span className="font-mono tabular-nums">{hud.coins}</span>
          </span>
        </div>
      </div>

      <div className="hidden lg:flex flex-wrap items-center gap-2">
        <div className="flex-1 min-w-[160px] rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span className="flex items-center gap-1">
              <Zap className={`w-3.5 h-3.5 ${hud.dashReady ? 'text-cyan-300' : 'text-slate-600'}`} />
              能量
            </span>
            <span className="font-mono tabular-nums">{Math.floor(hud.energy)}/{hud.maxEnergy}</span>
          </div>
          <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-[width] duration-150"
              style={{ width: `${energyPercent}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2 text-xs space-y-0.5">
          <div className="flex gap-3">
            <span className="text-slate-400">分數</span>
            <span className="font-mono tabular-nums text-slate-100">{hud.score}</span>
          </div>
          <div className="flex gap-3">
            <span className="text-slate-400">目標</span>
            <span className={hud.exitOpen ? 'text-sky-300' : 'text-slate-200'}>{objective}</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2 text-xs space-y-0.5">
          <div className="flex gap-3">
            <span className="text-slate-400">長度</span>
            <span className="font-mono tabular-nums">
              {hud.length}
              {hud.lengthBonusPct > 0 && (
                <span className="ml-1 text-emerald-300">+{hud.lengthBonusPct}%</span>
              )}
            </span>
          </div>
          <div className="flex gap-3">
            <span className="text-slate-400">種子</span>
            <span className="font-mono text-slate-300">{seedLabel}</span>
          </div>
        </div>
      </div>

      {(mutator || synergies.length > 0 || hud.combo >= 2 || hud.heavyDashReady) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {mutator && (
            <span
              title={mutator.detailText}
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${mutator.badgeClass}`}
            >
              <span aria-hidden>{mutator.icon}</span>
              {mutator.name} · {mutator.shortText}
            </span>
          )}
          {hud.combo >= 2 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-orange-400/70 bg-orange-950/60 px-2 py-0.5 text-[11px] font-bold text-orange-200">
              🔥 連段 ×{hud.combo}
            </span>
          )}
          {hud.heavyDashReady && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/70 bg-amber-950/60 px-2 py-0.5 text-[11px] font-bold text-amber-200">
              ⚡ 重鱗就緒
            </span>
          )}
          {synergies.map(({ def, count, tier }) => (
            <span
              key={def.id}
              title={`2件：${def.tier2Text} / 4件：${def.tier4Text}`}
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                tier > 0 ? def.activeClass : def.badgeClass
              }`}
            >
              <span aria-hidden>{def.icon}</span>
              {def.name} {count}{tier > 0 ? ` · 共鳴${tier}` : ''}
            </span>
          ))}
        </div>
      )}

      {hud.relics.length > 0 && (
        <div className="flex flex-wrap gap-1.5 lg:hidden">
          {hud.relics.map((id) => (
            <span
              key={id}
              title={RELIC_BY_ID[id].text}
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-slate-900/85 px-2 py-0.5 text-xs"
            >
              <RelicIcon
                id={id}
                className="w-4 h-4 rounded-sm object-cover border border-amber-300/35"
                fallbackClassName="text-[10px]"
              />
              {RELIC_BY_ID[id].name}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
