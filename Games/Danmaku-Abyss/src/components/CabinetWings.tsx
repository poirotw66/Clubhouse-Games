import React, { useMemo } from 'react';
import { bossPortraitUrl } from '../game/assets';
import { bossFor } from '../game/cards';
import { hitboxRadius, grazeRadius, specialCooldown } from '../game/engine';
import { craftById, DEFAULT_CRAFT_ID } from '../game/crafts';
import { PERFECT_CAPTURE_STAGE_BONUS } from '../game/constants';
import { UPGRADE_BY_ID, CONDITION_TEXT, synergyProgress } from '../game/upgrades';
import type { DailyBestRecord } from '../game/daily';
import type { ModeDef } from '../game/modes';
import type { RunState } from '../game/types';
import { CraftPortrait } from './CraftPortrait';

interface CabinetWingsProps {
  hud: RunState | null;
  best: number;
  dailyBest: DailyBestRecord;
  isDailyRun: boolean;
  activeMode: ModeDef | undefined;
}

const SYNERGY_BADGE_STYLE: Record<string, { active: string; near: string }> = {
  rose: {
    active: 'border-rose-400/80 bg-rose-950/60 text-rose-100 shadow-[0_0_12px_rgba(251,113,133,0.45)]',
    near: 'border-rose-500/30 bg-slate-900/70 text-rose-300/75',
  },
  cyan: {
    active: 'border-cyan-400/80 bg-cyan-950/60 text-cyan-100 shadow-[0_0_12px_rgba(34,211,238,0.45)]',
    near: 'border-cyan-500/30 bg-slate-900/70 text-cyan-300/75',
  },
  fuchsia: {
    active: 'border-fuchsia-400/80 bg-fuchsia-950/60 text-fuchsia-100 shadow-[0_0_12px_rgba(232,121,249,0.45)]',
    near: 'border-fuchsia-500/30 bg-slate-900/70 text-fuchsia-300/75',
  },
  amber: {
    active: 'border-amber-400/80 bg-amber-950/60 text-amber-100 shadow-[0_0_12px_rgba(251,191,36,0.45)]',
    near: 'border-amber-500/30 bg-slate-900/70 text-amber-300/75',
  },
};

export function CabinetLeftWing({
  hud,
  onTriggerOverdrive,
}: {
  hud: RunState | null;
  onTriggerOverdrive?: () => void;
}): React.ReactElement {
  const craft = craftById(hud?.craftId ?? DEFAULT_CRAFT_ID);
  const upgrades = useMemo(() => {
    if (!hud?.upgrades) return [];
    return hud.upgrades.map((id) => UPGRADE_BY_ID[id]).filter(Boolean);
  }, [hud?.upgrades]);

  const synergies = useMemo(() => {
    return synergyProgress(hud?.upgrades ?? []).filter((st) => st.active || st.oneAway);
  }, [hud?.upgrades]);

  const hr = hud ? hitboxRadius(hud) : 3.2;
  const gr = hud ? grazeRadius(hud) : 26;
  const specialCd = hud?.specialCd ?? 0;
  const specialMax = hud ? specialCooldown(hud) : craft.special.cooldown;
  const specialRatio = specialCd <= 0 ? 1 : Math.max(0, 1 - specialCd / specialMax);

  const od = hud?.overdrive ?? 0;
  const odLeft = hud?.overdriveLeft ?? 0;
  const odMax = hud?.overdriveMax || 5;
  const odReady = od >= 100 && odLeft <= 0;
  const odRatio = odLeft > 0 ? Math.max(0, Math.min(1, odLeft / odMax)) : Math.min(1, od / 100);

  const shotLabel =
    craft.shotStyle === 'wide'
      ? '寬幅重擊'
      : craft.shotStyle === 'needle'
        ? '細針穿孔'
        : craft.shotStyle === 'twin'
          ? '雙槍鏡盾'
          : '均衡扇射';

  return (
    <aside
      className="hidden lg:flex w-72 flex-col gap-3 p-3 bg-[#070b18]/85 border-r border-cyan-500/25 backdrop-blur-md overflow-y-auto select-none z-10"
      aria-label="戰術情報座艙"
    >
      {/* Wing Header */}
      <div className="flex items-center justify-between border-b border-cyan-500/20 pb-2">
        <span className="font-display text-xs tracking-widest text-cyan-400">TACTICAL WING // 戰術座艙</span>
        <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-950 text-cyan-300 font-mono">SYS_ONLINE</span>
      </div>

      {/* Craft Hologram Silhouette Card */}
      <div className="rounded-xl border border-cyan-500/30 bg-[#0a1226]/90 p-3 shadow-[0_0_20px_rgba(34,211,238,0.12)]">
        <div className="flex items-center gap-2.5 mb-2">
          <CraftPortrait
            craft={craft}
            className="w-10 h-10 rounded-lg border border-cyan-400/40 object-cover shadow"
          />
          <div className="flex-1">
            <div className="flex items-center justify-between">
              <span className="font-display text-sm font-bold text-slate-100">{craft.name}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-cyan-900/60 text-cyan-200">
                {shotLabel}
              </span>
            </div>
            <span className="text-[10px] text-slate-400 block line-clamp-1">{craft.blurb}</span>
          </div>
        </div>

        {/* Tactical Specs Grid */}
        <div className="grid grid-cols-2 gap-2 mt-2.5 text-xs">
          <div className="rounded-lg bg-slate-900/70 p-2 border border-slate-800">
            <span className="text-[10px] text-slate-400 block">判定半徑 (Hitbox)</span>
            <span className="font-mono text-fuchsia-300 font-bold">{hr.toFixed(1)} px</span>
          </div>
          <div className="rounded-lg bg-slate-900/70 p-2 border border-slate-800">
            <span className="text-[10px] text-slate-400 block">擦彈範圍 (Graze)</span>
            <span className="font-mono text-cyan-300 font-bold">{gr.toFixed(0)} px</span>
          </div>
        </div>

        {/* Special Ability Meter */}
        <div className="mt-2.5 rounded-lg bg-slate-900/70 p-2 border border-slate-800">
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="text-amber-200 font-bold">特技「{craft.special.name}」</span>
            <span className="font-mono text-[10px] text-slate-400">
              {specialCd <= 0 ? 'READY [X]' : `${specialCd.toFixed(1)}s`}
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-all duration-100 ${
                specialCd <= 0
                  ? 'bg-gradient-to-r from-teal-400 to-cyan-300 shadow-[0_0_8px_rgba(45,212,191,0.8)]'
                  : 'bg-slate-600'
              }`}
              style={{ width: `${specialRatio * 100}%` }}
            />
          </div>
        </div>

        {/* Abyss Overdrive Gauge */}
        <div
          className={`mt-2 rounded-lg p-2 border transition-all ${
            odLeft > 0
              ? 'bg-amber-950/50 border-amber-400/80 shadow-[0_0_14px_rgba(251,191,36,0.4)]'
              : odReady
                ? 'bg-cyan-950/60 border-amber-300/80 shadow-[0_0_16px_rgba(251,191,36,0.45)]'
                : 'bg-slate-900/70 border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="font-bold text-amber-200">深淵爆發 [V]</span>
            <span className="font-mono text-[10px] text-cyan-200">
              {odLeft > 0 ? `ACTIVE ${odLeft.toFixed(1)}s` : odReady ? 'READY!' : `${Math.floor(od)}%`}
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-all duration-100 ${
                odLeft > 0 || odReady
                  ? 'bg-gradient-to-r from-amber-300 via-yellow-200 to-cyan-300 shadow-[0_0_10px_rgba(253,224,71,0.9)]'
                  : 'bg-gradient-to-r from-cyan-500 to-amber-400'
              }`}
              style={{ width: `${odRatio * 100}%` }}
            />
          </div>
          {odReady && onTriggerOverdrive && (
            <button
              type="button"
              onClick={onTriggerOverdrive}
              className="mt-1.5 w-full rounded-md bg-gradient-to-r from-amber-400 to-cyan-300 py-1 text-[11px] font-black text-slate-950 shadow hover:brightness-110 cursor-pointer"
            >
              ✦ 啟動深淵爆發 (V)
            </button>
          )}
        </div>
      </div>

      {/* Build Synergies (流派共鳴套裝) */}
      {synergies.length > 0 && (
        <div className="rounded-xl border border-amber-400/35 bg-[#120f24]/90 p-2.5 shadow-[0_0_18px_rgba(251,191,36,0.12)]">
          <div className="flex items-center justify-between mb-1.5">
            <span className="font-display text-[11px] tracking-wider text-amber-300">
              流派共鳴 // SYNERGY
            </span>
          </div>
          <div className="space-y-1.5">
            {synergies.map((st) => {
              const style = SYNERGY_BADGE_STYLE[st.def.accent] ?? SYNERGY_BADGE_STYLE.cyan;
              return (
                <div
                  key={st.def.id}
                  className={`rounded-lg border px-2 py-1.5 text-xs ${st.active ? style.active : style.near}`}
                  title={st.def.desc}
                >
                  <div className="flex items-center justify-between font-bold">
                    <span>{st.active ? `★ ${st.def.name}` : st.def.name}</span>
                    <span className="font-mono text-[10px]">
                      {st.active ? '共鳴啟動' : `${st.owned}/${st.def.required}`}
                    </span>
                  </div>
                  <p className="text-[10px] opacity-85 mt-0.5 leading-snug">{st.def.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Upgrades Loadout */}
      <div className="flex-1 flex flex-col rounded-xl border border-fuchsia-500/25 bg-[#0e0c24]/85 p-3 shadow-[0_0_20px_rgba(232,121,249,0.08)]">
        <div className="flex items-center justify-between mb-2">
          <span className="font-display text-xs tracking-wider text-fuchsia-300">
            本局強化裝備 ({upgrades.length})
          </span>
          <span className="text-[10px] text-slate-400 font-mono">ROGUELIKE LOADOUT</span>
        </div>

        {upgrades.length === 0 ? (
          <div className="flex-1 flex items-center justify-center text-center p-4 text-xs text-slate-500">
            完成每階段擊破即可自選強化，湊齊 2 張同流派強化啟動共鳴套裝。
          </div>
        ) : (
          <ul className="space-y-1.5 overflow-y-auto pr-1 max-h-64 text-xs">
            {upgrades.map((u, idx) => {
              const rarityColor =
                u.rarity === 'epic'
                  ? 'border-fuchsia-500/60 bg-fuchsia-950/40 text-fuchsia-200'
                  : u.rarity === 'rare'
                    ? 'border-cyan-500/60 bg-cyan-950/40 text-cyan-200'
                    : 'border-slate-700 bg-slate-900/60 text-slate-300';
              return (
                <li
                  key={`${u.id}-${idx}`}
                  className={`rounded-lg border px-2.5 py-1.5 transition-all ${rarityColor}`}
                  title={u.text}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold">{u.name}</span>
                    <span className="text-[10px] uppercase opacity-75 font-mono">{u.rarity}</span>
                  </div>
                  <span className="text-[11px] text-slate-400 block line-clamp-1 mt-0.5">{u.text}</span>
                  {u.conditional && (
                    <span className="text-[10px] text-amber-300/90 block mt-0.5">
                      觸發：{CONDITION_TEXT[u.conditional.when]}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
}

export function CabinetRightWing({
  hud,
}: CabinetWingsProps): React.ReactElement {
  const boss = hud?.enemies.find((e) => e.isBoss);
  const grazeMult = hud?.grazeMult ?? 1;
  const grazeCount = hud?.grazeCount ?? 0;
  const grazeRatio = Math.max(0, Math.min(1, (grazeMult - 1) / 3));

  const stageBoss = bossFor(hud?.stage ?? 1);
  const bossFrac = boss ? Math.max(0, boss.hp / boss.maxHp) : 0;
  const inPhase2 = Boolean(boss?.card?.phases?.some((p) => bossFrac <= p.belowHpFrac));
  const totalBossCards = hud?.config.singleCard ? 1 : stageBoss.cards.length;
  const remainingBossCards = boss
    ? hud?.config.singleCard
      ? 1
      : Math.max(1, stageBoss.cards.length - boss.cardIndex)
    : totalBossCards;
  const cardTimeRemaining = boss?.card
    ? Math.max(0, boss.card.timeLimit - boss.cardElapsed)
    : 0;
  const perfectIntact = boss ? !boss.cardDamaged && !boss.cardBombed : false;
  const perfectBonus = PERFECT_CAPTURE_STAGE_BONUS * (hud?.stage ?? 1);

  return (
    <aside
      className="hidden lg:flex w-72 flex-col gap-3 p-3 bg-[#070b18]/85 border-l border-fuchsia-500/25 backdrop-blur-md overflow-y-auto select-none z-10"
      aria-label="深淵威脅雷達"
    >
      {/* Wing Header */}
      <div className="flex items-center justify-between border-b border-fuchsia-500/20 pb-2">
        <span className="font-display text-xs tracking-widest text-fuchsia-400">THREAT RADAR // 威脅雷達</span>
        <span className="text-[10px] px-1.5 py-0.5 rounded bg-fuchsia-950 text-fuchsia-300 font-mono">LIVE_FEED</span>
      </div>

      {/* Boss Spell Card & Guardian Dossier Monitor */}
      <div className="rounded-xl border border-fuchsia-500/30 bg-[#160c28]/90 p-3 shadow-[0_0_20px_rgba(232,121,249,0.12)]">
        <div className="flex items-center justify-between">
          <span className="font-display text-xs text-fuchsia-300">
            {boss ? 'BOSS ENGAGED // 首領戰' : 'SECTOR APPROACH // 道中警戒'}
          </span>
          <span className="font-mono text-[10px] text-slate-400">
            STAGE {hud?.stage ?? 1}/5
          </span>
        </div>

        {/* Guardian Portrait & Identity */}
        <div className="mt-2.5 flex items-center gap-2.5">
          <img
            src={bossPortraitUrl(stageBoss.id)}
            alt={`${stageBoss.name}・${stageBoss.title}`}
            width={48}
            height={48}
            className="h-12 w-12 shrink-0 rounded-lg object-cover border border-white/15 bg-slate-950"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1">
              <span className="font-black text-sm text-slate-100 truncate">{stageBoss.name}</span>
              {inPhase2 && (
                <span className="rounded px-1.5 py-0.5 text-[9px] font-bold bg-rose-500/25 text-rose-200 border border-rose-400/50 animate-pulse">
                  狂化
                </span>
              )}
            </div>
            <span className="block text-[11px] truncate" style={{ color: stageBoss.accentHex }}>
              {stageBoss.title}
            </span>
          </div>
        </div>

        {boss?.card ? (
          <div className="mt-2.5">
            <div className="flex items-center justify-between gap-1">
              <span className="font-bold text-sm text-fuchsia-100 truncate">{boss.card.name}</span>
              {/* Spell Card Remaining Pips */}
              <div className="flex items-center gap-1 shrink-0" aria-label={`剩餘符卡 ${remainingBossCards}/${totalBossCards}`}>
                {Array.from({ length: totalBossCards }, (_, i) => (
                  <span
                    key={i}
                    className="inline-block h-2 w-2 rotate-45 border"
                    style={{
                      backgroundColor: i < remainingBossCards ? stageBoss.accentHex : 'rgba(148,163,184,0.18)',
                      borderColor: i < remainingBossCards ? 'rgba(255,255,255,0.75)' : 'rgba(148,163,184,0.3)',
                    }}
                  />
                ))}
              </div>
            </div>

            {/* Boss HP Bar */}
            <div className="mt-1.5 w-full h-2 rounded-full bg-slate-900 overflow-hidden border border-fuchsia-500/30">
              <div
                className="h-full bg-gradient-to-r from-rose-500 via-fuchsia-500 to-amber-300 transition-all duration-75"
                style={{ width: `${bossFrac * 100}%` }}
              />
            </div>

            {/* Spell Card Timer */}
            <div className="flex items-center justify-between mt-2 text-xs">
              <span className="text-slate-400">Capture 限時</span>
              <span
                className={`font-mono font-bold ${
                  cardTimeRemaining < 5 ? 'text-rose-400 animate-pulse' : 'text-amber-300'
                }`}
              >
                {cardTimeRemaining.toFixed(1)}s
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between text-[11px]">
              <span className={perfectIntact ? 'text-amber-300 font-bold' : 'text-slate-500'}>
                {perfectIntact ? '★ 完封收卡可達成' : '已受擊／使用靈擊'}
              </span>
              <span className={`font-mono ${perfectIntact ? 'text-amber-200 font-bold' : 'text-slate-500 line-through'}`}>
                +{perfectBonus.toLocaleString('en-US')}
              </span>
            </div>
            <p className="mt-2 pt-2 border-t border-white/10 text-[10px] leading-relaxed text-slate-400">
              {stageBoss.quote}
            </p>
          </div>
        ) : (
          <div className="mt-2.5 space-y-1.5">
            <div className="text-xs text-slate-300 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-teal-400 animate-ping" />
                即將遭遇守護者
              </span>
              {typeof hud?.midwayLeft === 'number' && hud.midwayLeft > 0 && (
                <span className="font-mono text-[11px] text-cyan-300">
                  ETA {Math.ceil(hud.midwayLeft)}s
                </span>
              )}
            </div>
            <p className="text-[10px] leading-relaxed text-slate-400">
              {stageBoss.quote}
            </p>
          </div>
        )}
      </div>

      {/* Graze Overdrive Gauge */}
      <div className="rounded-xl border border-cyan-500/30 bg-[#0a1226]/90 p-3 shadow-[0_0_20px_rgba(34,211,238,0.12)]">
        <div className="flex items-center justify-between mb-1.5">
          <span className="font-display text-xs text-cyan-300">GRAZE MULTIPLIER // 擦彈倍率</span>
          <span className="text-[10px] font-mono text-slate-400">{grazeCount} 次擦彈</span>
        </div>

        <div className="flex items-baseline justify-between">
          <span className="font-display text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 via-teal-200 to-amber-300">
            ×{grazeMult.toFixed(2)}
          </span>
          <span className="text-[10px] text-slate-400 font-mono">CAP ×4.00</span>
        </div>

        <div className="w-full h-2 rounded-full bg-slate-900 mt-2 overflow-hidden border border-cyan-500/25">
          <div
            className="h-full bg-gradient-to-r from-cyan-400 via-teal-300 to-amber-400 transition-all duration-75"
            style={{ width: `${grazeRatio * 100}%` }}
          />
        </div>
        {(hud?.spellsCaptured ?? 0) > 0 && (
          <div className="mt-2 flex items-center justify-between text-[11px] text-amber-200">
            <span>★ 本局完封收卡</span>
            <span className="font-mono font-bold">{hud?.spellsCaptured} 張</span>
          </div>
        )}
      </div>

      {/* Arcade Keybinds Guide */}
      <div className="rounded-xl border border-slate-800 bg-[#070b18]/90 p-3 mt-auto text-xs text-slate-300 space-y-1.5">
        <span className="font-display text-[11px] text-slate-400 tracking-wider block mb-1">
          KEYBOARD CONTROLS // 操作指南
        </span>
        <div className="flex justify-between items-center text-[11px]">
          <span className="text-slate-400">戰機移動</span>
          <span className="font-mono text-cyan-300">[WASD / 方向鍵]</span>
        </div>
        <div className="flex justify-between items-center text-[11px]">
          <span className="text-slate-400">集中穿針</span>
          <span className="font-mono text-fuchsia-300">[Shift] 判定點縮小</span>
        </div>
        <div className="flex justify-between items-center text-[11px]">
          <span className="text-slate-400">專屬特技</span>
          <span className="font-mono text-teal-300">[X] 冷卻技</span>
        </div>
        <div className="flex justify-between items-center text-[11px]">
          <span className="text-slate-400">深淵爆發</span>
          <span className="font-mono text-yellow-300">[V] 時緩煉金</span>
        </div>
        <div className="flex justify-between items-center text-[11px]">
          <span className="text-slate-400">全屏靈擊</span>
          <span className="font-mono text-amber-300">[Z] 保命消彈</span>
        </div>
        <div className="flex justify-between items-center text-[11px]">
          <span className="text-slate-400">暫停遊戲</span>
          <span className="font-mono text-slate-400">[P / Esc]</span>
        </div>
      </div>
    </aside>
  );
}
