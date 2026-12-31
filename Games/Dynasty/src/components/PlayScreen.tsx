import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { haptic, shake } from '@clubhouse/shared/juice';
import { TouchButton } from '@clubhouse/shared/TouchButton';
import type { CareerChallenge } from '../game/challenges';
import { TRUST_DANGER, formatMoney } from '../game/config';
import { humanTeam } from '../game/engine';
import type { GameState, Report } from '../game/types';
import { stadiumBackdropStyle } from '../sceneBackground';
import { clubCrestUrl, clubTheme, publicAsset } from '../utils/assetUrl';
import { Dashboard } from './Dashboard';
import { GMDossier } from './GMDossier';
import { HighlightReel } from './HighlightReel';
import { RosterPanel } from './RosterPanel';
import { StrategicWarRoom } from './StrategicWarRoom';
import { TacticalQuickBar } from './TacticalQuickBar';
import { WarRoomModal } from './WarRoomModal';

const TONE_RING: Record<Report['tone'], string> = {
  normal: 'rgba(148,163,184,0.34)',
  good: 'rgba(52,211,153,0.58)',
  bad: 'rgba(244,63,94,0.58)',
  great: 'rgba(251,191,36,0.78)',
};

function Ledger({ ledger }: { ledger: NonNullable<Report['ledger']> }): React.ReactElement {
  const rows: [string, number][] = [
    ['門票', ledger.tickets],
    ['週邊', ledger.merch],
    ['轉播與分潤', ledger.broadcast],
    ['贊助', ledger.sponsor],
    ['董事會獎金', ledger.boardBonus ?? 0],
    ['球員薪資', -ledger.salaries],
    ['奢侈稅', -ledger.luxuryTax],
    ['訓練・球探・行銷', -ledger.spending],
    ['球場與農場維護', -ledger.upkeep],
  ];
  return (
    <div className="mt-3.5 rounded-xl border border-slate-800/90 bg-slate-950/75 p-3.5 dy-tabular">
      <div className="flex items-center justify-between border-b border-slate-800 pb-2">
        <span className="text-[11px] font-bold tracking-wider text-slate-300">球季財務結算表</span>
        <p className="text-[11px] text-slate-400">
          季均進場 <span className="font-mono font-bold text-slate-100">{ledger.attendance.toLocaleString('en-US')}</span> 人
        </p>
      </div>
      <dl className="mt-2 space-y-1.5">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between text-[11px]">
            <dt className="text-slate-400">{label}</dt>
            <dd className={`font-mono font-semibold ${value >= 0 ? 'text-slate-200' : 'text-rose-300'}`}>
              {formatMoney(value)}
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-2.5 flex justify-between border-t border-slate-700/70 pt-2 text-xs font-black">
        <span className="text-slate-200">本季損益</span>
        <span className={`font-mono ${ledger.net >= 0 ? 'text-emerald-300' : 'text-rose-400'}`}>
          {formatMoney(ledger.net)}
        </span>
      </div>
    </div>
  );
}

/**
 * Contextual MLB Broadcast Drama Strip that elevates Trade Deadline,
 * October Postseason, Championship Pennant, Draft Room, and Board Crisis moments.
 */
function BroadcastDramaBanner({ state }: { state: GameState }): React.ReactElement | null {
  const { phase, report, board, year, deadlineShops } = state;
  const team = humanTeam(state);

  const reportText = report ? `${report.headline} ${report.lines.join(' ')}` : '';
  const wonChampionship =
    Boolean(report) &&
    (reportText.includes('拿下總冠軍') ||
      reportText.includes('奪下總冠軍') ||
      reportText.includes('總冠軍賽勝出') ||
      (report?.tone === 'great' && reportText.includes('總冠軍')));

  if (wonChampionship) {
    return (
      <div className="dy-broadcast-banner dy-broadcast-champion px-4 py-3.5">
        <div className="flex items-center gap-3.5">
          <img
            src={publicAsset('trophy.jpg')}
            alt="總冠軍金盃"
            className="h-14 w-14 shrink-0 rounded-xl border-2 border-amber-300/75 object-cover shadow-lg shadow-amber-500/30"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/70 bg-amber-400/20 px-2 py-0.5 font-mono text-[10px] font-black tracking-widest text-amber-200 uppercase">
                <span className="dy-live-dot bg-amber-300" aria-hidden="true" />
                <span>CHAMPIONSHIP PENNANT CLINCHED</span>
              </span>
              <span className="font-mono text-[10px] font-bold text-amber-200/80">{year} DYNASTY</span>
            </div>
            <p className="mt-1 text-sm font-black text-amber-100 sm:text-base">
              🏆 {team.name} 登上總冠軍之巔！全城香檳與金色彩帶齊飛！
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'deadline') {
    const shopsLeft = Math.max(0, 2 - deadlineShops);
    return (
      <div className="dy-broadcast-banner dy-broadcast-deadline px-4 py-3.5">
        <div className="flex items-center gap-3.5">
          <img
            src={publicAsset('staff/scout.jpg')}
            alt="首席球探長"
            className="h-12 w-12 shrink-0 rounded-full border-2 border-rose-400/75 object-cover shadow-lg"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/75 bg-rose-500/25 px-2 py-0.5 font-mono text-[10px] font-black tracking-widest text-rose-100 uppercase">
                <span className="dy-live-dot bg-rose-400" aria-hidden="true" />
                <span>BREAKING · TRADE DEADLINE</span>
              </span>
              <span className="rounded bg-amber-400/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                最後衝刺談判窗・可重詢 {shopsLeft} 次
              </span>
            </div>
            <p className="mt-1 text-sm font-black text-white">
              🔥 季中交易截止日倒數！各隊熱線湧入，決定拚冠豪賭或出清換未來！
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (report?.highlight?.kind === 'playoff') {
    return (
      <div className="dy-broadcast-banner dy-broadcast-playoff px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={clubCrestUrl(team.id)}
              alt={team.name}
              className="h-11 w-11 shrink-0 rounded-xl border border-amber-300/60 object-cover shadow"
            />
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/55 bg-amber-400/15 px-2 py-0.5 font-mono text-[9.5px] font-black tracking-widest text-amber-200 uppercase">
                <span className="dy-live-dot bg-amber-300" aria-hidden="true" />
                <span>OCTOBER POSTSEASON BROADCAST</span>
              </span>
              <p className="mt-0.5 truncate text-sm font-black text-slate-100">
                🏟️ 十月季後賽戰火點燃・每一場都是生死殊死戰
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!state.over && board.trust < TRUST_DANGER) {
    return (
      <div className="dy-broadcast-banner dy-broadcast-crisis px-4 py-3">
        <div className="flex items-center gap-3">
          <img
            src={publicAsset('staff/owner.jpg')}
            alt="球團董事長"
            className="h-11 w-11 shrink-0 rounded-full border-2 border-rose-400/75 object-cover shadow"
          />
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/65 bg-rose-500/20 px-2 py-0.5 font-mono text-[9.5px] font-black tracking-widest text-rose-200 uppercase">
              <span className="dy-live-dot bg-rose-400" aria-hidden="true" />
              <span>BOARDROOM HOT SEAT</span>
            </span>
            <p className="mt-0.5 text-xs font-bold text-rose-100 sm:text-sm">
              🚨 董事會信任跌破警戒線 ({board.trust}/100)！再不挽回戰績恐遭解僱。
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!state.over && phase === 'draft') {
    return (
      <div className="dy-broadcast-banner dy-broadcast-draft px-4 py-3">
        <div className="flex items-center gap-3">
          <img
            src={publicAsset('staff/scout.jpg')}
            alt="首席球探長"
            className="h-11 w-11 shrink-0 rounded-full border border-sky-400/60 object-cover shadow"
          />
          <div className="min-w-0">
            <span className="font-mono text-[10px] font-black tracking-widest text-sky-300 uppercase">
              WAR ROOM · DRAFT BOARD {year}
            </span>
            <p className="mt-0.5 text-xs font-bold text-slate-100 sm:text-sm">
              📋 球探團已彙整潛力區間，鎖定下一個十年核心基石！
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!state.over && phase === 'board') {
    return (
      <div className="dy-broadcast-banner dy-broadcast-board px-4 py-3">
        <div className="flex items-center gap-3">
          <img
            src={publicAsset('staff/owner.jpg')}
            alt="球團董事長"
            className="h-11 w-11 shrink-0 rounded-full border border-amber-400/55 object-cover shadow"
          />
          <div className="min-w-0">
            <span className="font-mono text-[10px] font-black tracking-widest text-amber-300 uppercase">
              EXECUTIVE BOARDROOM SUMMIT · {year}
            </span>
            <p className="mt-0.5 text-xs font-bold text-slate-100 sm:text-sm">
              🏛️ 新賽季董事會期望協商：承諾越高獎金越豐，但失約代價也更沉重。
            </p>
          </div>
        </div>
      </div>
    );
  }

  return null;
}

interface Props {
  state: GameState;
  challenge?: CareerChallenge | null;
  onChoose: (optionId: string) => void;
  onAcknowledge: () => void;
  onUndo: () => void;
  canUndo: boolean;
  onOpenLore?: () => void;
  isLoreOpen?: boolean;
  onQuit: () => void;
}

function loadViewMode(): 'dual' | 'standard' {
  try {
    const val = localStorage.getItem('clubhouse:dynasty:view-mode');
    return val === 'standard' ? 'standard' : 'dual';
  } catch {
    return 'dual';
  }
}

function saveViewMode(mode: 'dual' | 'standard'): void {
  try {
    localStorage.setItem('clubhouse:dynasty:view-mode', mode);
  } catch {
    // ignore
  }
}

export function PlayScreen({
  state,
  challenge,
  onChoose,
  onAcknowledge,
  onUndo,
  canUndo,
  onOpenLore,
  isLoreOpen = false,
  onQuit,
}: Props): React.ReactElement {
  const [showRoster, setShowRoster] = useState(false);
  const [showWarRoomModal, setShowWarRoomModal] = useState(false);
  const [viewMode, setViewMode] = useState<'dual' | 'standard'>(loadViewMode);

  const { report, decision } = state;
  const team = humanTeam(state);
  const theme = clubTheme(team.id);

  const toggleViewMode = () => {
    setViewMode((prev) => {
      const next = prev === 'dual' ? 'standard' : 'dual';
      saveViewMode(next);
      return next;
    });
  };

  const ended = state.over;
  const barRef = useRef<HTMLElement>(null);
  const reportRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (!reportRef.current || !barRef.current) return;
    const top = reportRef.current.getBoundingClientRect().top;
    const inset = barRef.current.offsetHeight + 12;
    if (top < inset || top > window.innerHeight * 0.65) {
      window.scrollBy({ top: top - inset, behavior: 'instant' });
    }
  }, [state.decisions.length]);
  const pickable = ended ? [] : (decision?.options ?? []).filter((o) => !o.disabled);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      if (showWarRoomModal || isLoreOpen) return;
      const target = event.target as HTMLElement | null;
      if (target?.isContentEditable || (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;

      if (event.key === 'r' || event.key === 'R') {
        event.preventDefault();
        setShowRoster((v) => !v);
        return;
      }
      if (event.key === 'w' || event.key === 'W') {
        event.preventDefault();
        setShowWarRoomModal((v) => !v);
        return;
      }
      if (!ended && event.key === 'Backspace' && canUndo) {
        event.preventDefault();
        haptic('tap');
        onUndo();
        return;
      }
      if (ended) {
        if (event.repeat || target?.closest('button,a')) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          haptic('impact');
          shake(document.body, 0.12);
          onAcknowledge();
        }
        return;
      }
      const index = Number(event.key) - 1;
      if (Number.isInteger(index) && index >= 0 && index < pickable.length) {
        event.preventDefault();
        haptic('tap');
        shake(document.body, 0.08);
        onChoose(pickable[index].id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ended, pickable, onChoose, onAcknowledge, onUndo, canUndo, showWarRoomModal, isLoreOpen]);

  const commandHub = (
    <main className="flex min-w-0 flex-col gap-4" aria-label="球團決策指揮中心">
      <BroadcastDramaBanner state={state} />

      {report && (
        <section
          className="dy-card p-4 sm:p-5 shadow-xl"
          style={{ borderColor: TONE_RING[report.tone] }}
          ref={reportRef}
          aria-live="polite"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="font-mono text-[11px] font-bold tracking-wider text-slate-400 uppercase">
              {report.label}
            </p>
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                report.tone === 'great'
                  ? 'bg-amber-300 shadow-sm shadow-amber-300/60'
                  : report.tone === 'good'
                    ? 'bg-emerald-400'
                    : report.tone === 'bad'
                      ? 'bg-rose-500'
                      : 'bg-slate-500'
              }`}
            />
          </div>
          <h2 className="mt-1 text-lg font-black text-white sm:text-xl">
            {report.headline}
          </h2>

          <div className="mt-3 space-y-2">
            {report.lines.map((line, index) => (
              <p key={index} className="text-sm leading-relaxed text-slate-200">
                {line}
              </p>
            ))}
          </div>

          {report.highlight && <HighlightReel highlight={report.highlight} />}

          {report.standings && (
            <ol className="mt-3.5 space-y-1.5 rounded-xl border border-slate-800/90 bg-slate-950/70 p-3 dy-tabular">
              {report.standings.map((row, index) => {
                const isMe = row.teamId === state.teamId;
                return (
                  <li
                    key={row.teamId}
                    className={`flex items-center justify-between rounded-lg px-2 py-1 text-xs ${
                      isMe
                        ? 'border border-emerald-400/45 bg-emerald-950/45 font-bold text-emerald-200'
                        : 'text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className={`inline-flex h-4 w-4 items-center justify-center rounded font-mono text-[10px] font-black ${
                          index === 0
                            ? 'bg-amber-400 text-slate-950'
                            : index < 4
                              ? 'bg-sky-500/20 text-sky-200'
                              : 'bg-slate-800 text-slate-500'
                        }`}
                      >
                        {index + 1}
                      </span>
                      <img
                        src={clubCrestUrl(row.teamId)}
                        alt=""
                        aria-hidden="true"
                        className="h-5 w-5 rounded object-cover border border-slate-700/70"
                      />
                      <span>{row.name}</span>
                    </span>
                    <span className="font-mono font-semibold">
                      {row.wins}勝 {row.losses}敗
                    </span>
                  </li>
                );
              })}
            </ol>
          )}

          {report.ledger && <Ledger ledger={report.ledger} />}

          {ended && (
            <TouchButton
              label="看任期總結"
              ariaLabel="看任期總結"
              onClick={() => {
                haptic('impact');
                shake(document.body, 0.12);
                onAcknowledge();
              }}
              className="mt-4 w-full rounded-xl bg-gradient-to-r from-amber-400 to-emerald-400 px-4 py-3 text-base font-black text-slate-950 shadow-lg"
            />
          )}
        </section>
      )}

      {!ended && decision && (
        <section
          className="dy-card p-4 sm:p-5 shadow-2xl"
          style={{
            borderColor:
              decision.phase === 'deadline'
                ? 'rgba(251, 113, 133, 0.58)'
                : decision.phase === 'draft'
                  ? 'rgba(56, 189, 248, 0.45)'
                  : 'rgba(52, 211, 153, 0.36)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/60 pb-2.5">
            <div className="flex items-center gap-2">
              <span
                className={`font-mono text-xs font-black tracking-wider uppercase ${
                  decision.phase === 'deadline'
                    ? 'text-rose-300'
                    : decision.phase === 'draft'
                      ? 'text-sky-300'
                      : 'text-emerald-300'
                }`}
              >
                ◆ 總管審批決策
              </span>
              <span className="text-slate-600">/</span>
              <span className="text-xs font-semibold text-slate-300">{decision.title}</span>
            </div>
            <span className="rounded bg-slate-950/75 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-400 dy-tabular">
              可選方案 {pickable.length}
            </span>
          </div>

          <h2 className="mt-3 text-base font-bold leading-relaxed text-white sm:text-lg">
            {decision.prompt}
          </h2>

          <div className="mt-4 flex flex-col gap-2.5">
            {decision.options.map((option) => {
              const hotkey = pickable.findIndex((o) => o.id === option.id);
              return (
                <button
                  key={option.id}
                  type="button"
                  disabled={option.disabled}
                  onClick={() => {
                    haptic('tap');
                    shake(document.body, 0.08);
                    onChoose(option.id);
                  }}
                  className="dy-choice min-h-16 px-4 py-3 text-left focus:outline-none"
                >
                  <span className="flex items-baseline gap-2.5">
                    {hotkey >= 0 && (
                      <kbd className="hidden shrink-0 rounded-md border border-emerald-400/45 bg-emerald-950/85 px-2 py-0.5 font-mono text-[11px] font-black text-emerald-200 sm:inline-block">
                        {hotkey + 1}
                      </kbd>
                    )}
                    <span className="text-sm font-black text-slate-100 sm:text-base">
                      {option.label}
                    </span>
                    {option.cost !== undefined && option.cost > 0 && (
                      <span className="ml-auto shrink-0 rounded-md border border-rose-500/35 bg-rose-950/60 px-2 py-0.5 font-mono text-xs font-bold text-rose-200 dy-tabular">
                        −{formatMoney(option.cost)}
                      </span>
                    )}
                  </span>
                  <span className="mt-1 block text-xs leading-snug text-slate-300/90">
                    {option.disabled && option.disabledReason
                      ? `${option.hint}（${option.disabledReason}）`
                      : option.hint}
                  </span>
                  {option.detail && option.detail.length > 0 && (
                    <span className="mt-2 block space-y-0.5 border-t border-slate-700/60 pt-1.5">
                      {option.detail.map((line, index) => (
                        <span key={index} className="block text-[11px] text-slate-400">
                          ▫ {line}
                        </span>
                      ))}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-slate-800/90 pt-3">
            <button
              type="button"
              onClick={() => {
                haptic('tap');
                onUndo();
              }}
              disabled={!canUndo}
              className="min-h-11 rounded-xl border border-slate-700 bg-slate-900/80 px-3.5 text-xs font-bold text-slate-200 transition-colors hover:bg-slate-800 disabled:opacity-35"
            >
              ← 上一步
            </button>
            <p className="hidden text-right font-mono text-[11px] text-slate-400 sm:block">
              按 1–{Math.max(pickable.length, 1)} 審批・Backspace 返回・W 戰略沙盤・R 名單
            </p>
          </div>
        </section>
      )}

      {/* Collapsible Roster Panel */}
      <section className="dy-card p-4">
        <button
          type="button"
          onClick={() => setShowRoster((v) => !v)}
          aria-expanded={showRoster}
          className="flex min-h-11 w-full items-center justify-between text-left"
        >
          <span className="flex items-center gap-2 text-sm font-bold text-slate-100">
            <span>⚾ 一二軍球員名單</span>
            <span className="rounded-md bg-slate-900/90 border border-slate-700/70 px-2 py-0.5 font-mono text-xs font-semibold text-slate-300 dy-tabular">
              {team.players.length} 人
            </span>
          </span>
          <span className="text-xs font-bold text-sky-300">
            {showRoster ? '收起名單 ▲' : '展開名單 ▼'}
          </span>
        </button>
        {showRoster && (
          <div className="mt-3">
            <RosterPanel team={team} />
          </div>
        )}
      </section>
    </main>
  );

  return (
    <div className="dy-warroom-shell" style={stadiumBackdropStyle()}>
      <div
        className={`mx-auto w-full px-3 pb-16 pt-12 transition-all sm:px-4 ${
          viewMode === 'dual' ? 'max-w-[100rem]' : 'max-w-5xl'
        }`}
      >
        {/* Top Broadcast Glass Status Bar */}
        <TacticalQuickBar
          barRef={barRef}
          state={state}
          onOpenWarRoom={() => setShowWarRoomModal(true)}
          onToggleRoster={() => setShowRoster((v) => !v)}
          isRosterOpen={showRoster}
          viewMode={viewMode}
          onToggleViewMode={toggleViewMode}
        />

        {/* Executive Front-Office Header */}
        <header className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-slate-700/60 pb-3">
          <div className="flex items-center gap-3">
            <img
              src={clubCrestUrl(team.id)}
              alt={team.name}
              className="h-12 w-12 rounded-xl border-2 object-cover shadow-lg"
              style={{
                borderColor: theme.border,
                boxShadow: `0 6px 20px ${theme.glow}`,
              }}
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-black text-white sm:text-2xl">
                  {state.gmName}
                  <span className="ml-2 text-xs font-semibold text-slate-400">球團總管</span>
                </h1>
                <span
                  className="rounded-md px-2 py-0.5 text-xs font-black"
                  style={{
                    color: theme.accent,
                    background: theme.accentSoft,
                    border: `1px solid ${theme.border}`,
                  }}
                >
                  {team.name}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-slate-400">
                世界種子碼 <span className="font-mono font-bold text-emerald-300">{state.seedCode}</span>
                {challenge && (
                  <span className="ml-3 font-semibold text-sky-300">
                    生涯挑戰・{challenge.name}
                    <span className="ml-1.5 font-normal text-slate-400">({challenge.goalLabel})</span>
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onOpenLore && (
              <button
                type="button"
                onClick={onOpenLore}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-950/65 px-3 py-2 text-xs font-bold text-emerald-200 transition-colors hover:bg-emerald-900/65 touch-manipulation"
                aria-label="文化源流與玩法圖鑑"
                title="文化源流與玩法圖鑑"
              >
                <span>📜</span>
                <span>圖鑑</span>
              </button>
            )}
            {!ended && (
              <TouchButton
                label="放棄任期"
                ariaLabel="放棄目前進度並回到標題"
                onClick={onQuit}
                className="rounded-xl border border-slate-700 bg-slate-900/80 px-3 text-xs font-semibold text-slate-300 hover:border-rose-500/50 hover:text-rose-300"
              />
            )}
          </div>
        </header>

        {/* Operations Center Layout */}
        {viewMode === 'dual' ? (
          <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start xl:grid-cols-[21rem_minmax(0,1fr)_21rem]">
            <div className="hidden space-y-4 lg:block">
              <StrategicWarRoom state={state} />
            </div>

            <div className="flex min-w-0 flex-col gap-4">
              {commandHub}
              <div className="xl:hidden">
                <GMDossier state={state} />
              </div>
            </div>

            <div className="hidden space-y-4 xl:block">
              <GMDossier state={state} />
            </div>
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-[20rem_1fr] lg:items-start">
            <div className="space-y-4">
              <Dashboard state={state} />
              <div className="dy-card p-3 text-center">
                <button
                  type="button"
                  onClick={() => setShowWarRoomModal(true)}
                  className="w-full rounded-xl border border-emerald-400/50 bg-emerald-500/20 py-2.5 text-xs font-bold text-emerald-200 transition-colors hover:bg-emerald-500/30"
                >
                  🧭 開啟完整球團戰略作戰室 (W)
                </button>
              </div>
            </div>

            {commandHub}
          </div>
        )}

        <WarRoomModal
          state={state}
          isOpen={showWarRoomModal}
          onClose={() => setShowWarRoomModal(false)}
        />
      </div>
    </div>
  );
}
