import React, { useState } from 'react';
import { CLUBS, formatMoney, grade, gradeColor } from '../game/config';
import { humanTeam } from '../game/engine';
import { ability } from '../game/players';
import { standings } from '../game/season';
import type { GameState } from '../game/types';
import { calculateLiveDynastyScore, getRosterStructure } from '../game/warRoomStats';
import { clubCrestUrl, clubTheme, publicAsset } from '../utils/assetUrl';

interface Props {
  state: GameState;
  className?: string;
}

export function GMDossier({ state, className = '' }: Props): React.ReactElement {
  const [showFullLog, setShowFullLog] = useState(false);
  const team = humanTeam(state);
  const club = CLUBS.find((c) => c.id === state.teamId);
  const theme = clubTheme(state.teamId);
  const dynastyRank = calculateLiveDynastyScore(state);
  const rosterStructure = getRosterStructure(team);
  const leagueStandings = standings(state.teams);

  const pastWins = state.history.reduce((sum, h) => sum + h.wins, 0);
  const pastLosses = state.history.reduce((sum, h) => sum + h.losses, 0);
  const totalWins = pastWins + team.wins;
  const totalLosses = pastLosses + team.losses;
  const totalGames = totalWins + totalLosses;
  const winRate = totalGames > 0 ? (totalWins / totalGames) * 100 : 0;

  const titles = state.history.filter((h) => h.playoffResult === '總冠軍').length;
  const playoffs = state.history.filter((h) => h.playoffResult !== '未晉級').length;

  return (
    <aside className={`flex flex-col gap-4 dy-tabular ${className}`} aria-label="總管大師檔案與情報監控">
      {/* 1. 總管大師檔案與即時王朝分數 */}
      <section className="dy-card p-4 border-sky-400/30">
        <div className="flex items-center justify-between border-b border-slate-700/60 pb-2">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-sky-400" />
            <h2 className="text-xs font-black tracking-wider uppercase text-sky-300">
              總管大師檔案 (GM Dossier)
            </h2>
          </div>
          <span
            className="rounded px-1.5 py-0.5 font-mono text-[10px] font-bold"
            style={{ color: theme.accent, background: theme.accentSoft }}
          >
            {club?.name}
          </span>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={publicAsset('staff/gm.jpg')}
              alt="球團總經理"
              className="h-12 w-12 shrink-0 rounded-full border-2 border-emerald-400/50 object-cover shadow-md"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="truncate text-lg font-black text-slate-100">{state.gmName}</h3>
                {titles > 0 && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-400/50 bg-amber-950/70 px-1.5 py-0.5 text-[11px] font-black text-amber-300">
                    <img
                      src={publicAsset('trophy.jpg')}
                      alt="總冠軍"
                      className="h-3.5 w-3.5 rounded-full object-cover"
                    />
                    {titles}冠
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400">
                生涯戰績 <span className="font-mono font-bold text-slate-100">{totalWins}勝 {totalLosses}敗</span>
                <span className="ml-1 font-mono text-sky-300">({winRate.toFixed(1)}%)</span>
              </p>
            </div>
          </div>
          <div className="shrink-0 text-right">
            <span className="block text-[10px] text-slate-400">即時評級</span>
            <span
              className="text-sm font-black tracking-wide"
              style={{ color: dynastyRank.badgeColor }}
            >
              {dynastyRank.verdict}
            </span>
          </div>
        </div>

        {/* Live Dynasty Score Metric Bar */}
        <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
          <div className="flex items-baseline justify-between text-xs">
            <span className="text-slate-400">目前累積王朝分數</span>
            <span className="font-mono text-base font-extrabold text-amber-300">
              {dynastyRank.score} 分
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${dynastyRank.progressPercent}%`,
                background: dynastyRank.badgeColor,
              }}
            />
          </div>
          <p className="mt-1.5 text-right font-mono text-[10px] text-slate-400">
            {dynastyRank.nextThreshold
              ? `距離下個評級「${
                  dynastyRank.nextThreshold === 2800
                    ? '王朝締造者'
                    : dynastyRank.nextThreshold === 1900
                      ? '名總管'
                      : dynastyRank.nextThreshold === 1100
                        ? '稱職經營者'
                        : '平淡十年'
                }」還差 ${dynastyRank.pointsToNext} 分`
              : '🌟 已奠定至高榮耀・名垂青史！'}
          </p>
        </div>

        {/* Trophy & Honors Grid */}
        <div className="mt-3 grid grid-cols-3 gap-1.5 text-center text-xs">
          <div className="rounded-xl border border-slate-800/80 bg-slate-950/55 p-2">
            <span className="text-sm">🏆</span>
            <p className="mt-0.5 text-[10px] text-slate-400">總冠軍</p>
            <p className="mt-0.5 font-mono text-sm font-bold text-amber-300">{titles} 座</p>
          </div>
          <div className="rounded-xl border border-slate-800/80 bg-slate-950/55 p-2">
            <span className="text-sm">🎖️</span>
            <p className="mt-0.5 text-[10px] text-slate-400">季後賽</p>
            <p className="mt-0.5 font-mono text-sm font-bold text-sky-300">{playoffs} 次</p>
          </div>
          <div className="rounded-xl border border-slate-800/80 bg-slate-950/55 p-2">
            <span className="text-sm">🌟</span>
            <p className="mt-0.5 text-[10px] text-slate-400">自產球星</p>
            <p className="mt-0.5 font-mono text-sm font-bold text-emerald-300">
              {team.players.filter((p) => p.homegrown && ability(p) >= 70).length} 人
            </p>
          </div>
        </div>
      </section>

      {/* 2. 陣容年齡結構與合約到期雷達 */}
      <section className="dy-card p-4">
        <div className="flex items-baseline justify-between border-b border-slate-700/60 pb-2">
          <div className="flex items-center gap-1.5">
            <span className="text-sm">👥</span>
            <h2 className="text-xs font-black tracking-wider uppercase text-slate-100">
              陣容年齡與合約雷達
            </h2>
          </div>
          <span className="font-mono text-xs text-slate-400">一軍主力</span>
        </div>

        <div className="mt-3 grid grid-cols-4 gap-1.5 text-center">
          <div className="rounded-lg border border-slate-800 bg-slate-950/65 p-1.5">
            <p className="text-[9px] text-slate-400">新秀 (≤23)</p>
            <p className="mt-0.5 font-mono text-xs font-bold text-emerald-300">
              {rosterStructure.youngCore.length} 人
            </p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/65 p-1.5">
            <p className="text-[9px] text-slate-400">巔峰 (24–28)</p>
            <p className="mt-0.5 font-mono text-xs font-bold text-sky-300">
              {rosterStructure.primeVeterans.length} 人
            </p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/65 p-1.5">
            <p className="text-[9px] text-slate-400">中堅 (29–31)</p>
            <p className="mt-0.5 font-mono text-xs font-bold text-amber-300">
              {rosterStructure.experienced.length} 人
            </p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/65 p-1.5">
            <p className="text-[9px] text-slate-400">老將 (≥32)</p>
            <p className="mt-0.5 font-mono text-xs font-bold text-rose-400">
              {rosterStructure.agingRisk.length} 人
            </p>
          </div>
        </div>

        <div className="mt-3">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-semibold tracking-wider text-slate-400">
              合約到期潮預警（剩餘 1 年）
            </p>
            <span
              className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                rosterStructure.expiringContracts.length > 4
                  ? 'bg-rose-950 text-rose-300 border border-rose-500/40'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              {rosterStructure.expiringContracts.length} 人約滿
            </span>
          </div>

          <div className="mt-1.5 space-y-1">
            {rosterStructure.expiringContracts.slice(0, 3).map((p) => {
              const val = ability(p);
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-lg border border-slate-800/70 bg-slate-950/50 px-2.5 py-1.5 text-xs"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-slate-100">{p.name}</span>
                    <span className="font-mono text-[10px] text-slate-400">{p.age}歲</span>
                    <span className="text-[10px] font-black" style={{ color: gradeColor(val) }}>
                      {grade(val)}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-amber-300">
                    {formatMoney(p.salary)}
                  </div>
                </div>
              );
            })}
            {rosterStructure.expiringContracts.length === 0 && (
              <p className="text-xs text-slate-500">本季主力合約穩固，無即刻到期風險。</p>
            )}
          </div>
        </div>
      </section>

      {/* 3. 聯盟各隊戰績即時態勢 (with Metallic Club Crests) */}
      <section className="dy-card p-4">
        <div className="flex items-baseline justify-between border-b border-slate-700/60 pb-2">
          <div className="flex items-center gap-1.5">
            <span className="text-sm">🏆</span>
            <h2 className="text-xs font-black tracking-wider uppercase text-slate-100">
              聯盟即時戰績榜
            </h2>
          </div>
          <span className="font-mono text-[11px] text-slate-400">前四晉級季後賽</span>
        </div>

        <ol className="mt-3 space-y-1.5">
          {leagueStandings.map((t, index) => {
            const isMe = t.id === state.teamId;
            const played = t.wins + t.losses;
            const pct = played > 0 ? (t.wins / played).toFixed(3).replace('0.', '.') : '.000';
            const playoffCutoff = index === 3;

            return (
              <React.Fragment key={t.id}>
                <li
                  className={`flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs transition-colors ${
                    isMe
                      ? 'border border-emerald-400/55 bg-emerald-950/45 font-bold text-emerald-100 shadow-sm'
                      : 'border border-slate-800/60 bg-slate-950/50 text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded font-mono text-[10px] font-black ${
                        index === 0
                          ? 'bg-amber-400 text-slate-950'
                          : index < 4
                            ? 'bg-sky-500/25 text-sky-200'
                            : 'bg-slate-800 text-slate-500'
                      }`}
                    >
                      {index + 1}
                    </span>
                    <img
                      src={clubCrestUrl(t.id)}
                      alt=""
                      aria-hidden="true"
                      className="h-5 w-5 shrink-0 rounded object-cover border border-slate-700/70"
                    />
                    <span className={`truncate ${isMe ? 'text-white' : 'text-slate-200'}`}>{t.name}</span>
                    {isMe && (
                      <span className="shrink-0 rounded bg-emerald-500/25 px-1 text-[9px] font-bold text-emerald-300">
                        我隊
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5 font-mono text-[11px]">
                    <span className="font-semibold">
                      {t.wins}勝 {t.losses}敗
                    </span>
                    <span className="w-9 text-right text-slate-400">{pct}</span>
                  </div>
                </li>
                {playoffCutoff && (
                  <li aria-hidden="true" className="flex items-center gap-2 px-1 py-0.5">
                    <span className="h-px flex-1 bg-amber-400/35" />
                    <span className="font-mono text-[9px] font-bold tracking-widest text-amber-300/80 uppercase">
                      POSTSEASON CUTOFF
                    </span>
                    <span className="h-px flex-1 bg-amber-400/35" />
                  </li>
                )}
              </React.Fragment>
            );
          })}
        </ol>
      </section>

      {/* 4. 營運情報日誌流 */}
      <section className="dy-card p-4">
        <div className="flex items-baseline justify-between border-b border-slate-700/60 pb-2">
          <div className="flex items-center gap-1.5">
            <span className="text-sm">📜</span>
            <h2 className="text-xs font-black tracking-wider uppercase text-slate-100">
              營運決策情報日誌
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setShowFullLog((v) => !v)}
            className="text-[10px] font-semibold text-sky-400 hover:text-sky-300"
          >
            {showFullLog ? '收合' : '完整回顧'}
          </button>
        </div>

        <ol
          className={`mt-2 space-y-2 overflow-y-auto pr-1 transition-all ${
            showFullLog ? 'max-h-80' : 'max-h-40'
          }`}
        >
          {[...state.log].reverse().slice(0, showFullLog ? 50 : 6).map((entry) => (
            <li
              key={entry.id}
              className={`border-l-2 pl-2.5 ${
                entry.tone === 'great'
                  ? 'border-amber-400/75'
                  : entry.tone === 'good'
                    ? 'border-emerald-400/65'
                    : entry.tone === 'bad'
                      ? 'border-rose-400/75'
                      : 'border-slate-700'
              }`}
            >
              <p className="font-mono text-[9px] tracking-wider text-slate-400">{entry.label}</p>
              <p
                className={`mt-0.5 text-[11px] leading-relaxed ${
                  entry.tone === 'great'
                    ? 'font-semibold text-amber-200'
                    : entry.tone === 'good'
                      ? 'text-emerald-300'
                      : entry.tone === 'bad'
                        ? 'font-semibold text-rose-300'
                        : 'text-slate-300'
                }`}
              >
                {entry.text}
              </p>
            </li>
          ))}
        </ol>
      </section>
    </aside>
  );
}
