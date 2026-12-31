import React from 'react';
import { EXPECTATIONS, formatMoney, grade, gradeColor } from '../game/config';
import { humanTeam } from '../game/engine';
import { ability } from '../game/players';
import type { GameState } from '../game/types';
import {
  getBoardTrustStatus,
  getFarmDepthChart,
  getSalaryCapRadar,
  getTenureTimeline,
} from '../game/warRoomStats';
import { publicAsset } from '../utils/assetUrl';

interface Props {
  state: GameState;
  className?: string;
}

export function StrategicWarRoom({ state, className = '' }: Props): React.ReactElement {
  const team = humanTeam(state);
  const timeline = getTenureTimeline(state);
  const trustStatus = getBoardTrustStatus(state);
  const capRadar = getSalaryCapRadar(state);
  const farmChart = getFarmDepthChart(team);

  return (
    <aside className={`flex flex-col gap-4 dy-tabular ${className}`} aria-label="球團戰略情報沙盤">
      {/* 1. 十年王朝戰略沙盤 */}
      <section className="dy-card p-4 border-emerald-500/30">
        <div className="flex items-center justify-between border-b border-slate-700/60 pb-2">
          <div className="flex items-center gap-2">
            <span className="dy-live-dot bg-emerald-400" />
            <h2 className="text-xs font-black tracking-wider uppercase text-emerald-300">
              十年王朝戰略沙盤
            </h2>
          </div>
          <span className="font-mono text-[11px] font-bold text-slate-300">
            {Math.min(state.seasonIndex + 1, 10)} / 10 年
          </span>
        </div>

        <p className="mt-2 text-[11px] text-slate-400">
          全任期戰略軌跡：即時追蹤每季戰績、季後賽戰果與董事會檢核。
        </p>

        {/* 10-Year Timeline Grid */}
        <div className="mt-3 grid grid-cols-5 gap-1.5">
          {timeline.map((slot) => {
            const isCompleted = slot.status === 'completed' && slot.record;
            const isCurrent = slot.status === 'current';

            let borderClass = 'border-slate-800/90 bg-slate-950/50 text-slate-500';
            let statusPill = '未開始';
            let pillColor = 'text-slate-500 bg-slate-800/50';

            if (isCompleted && slot.record) {
              const wonTitle = slot.record.playoffResult === '總冠軍';
              const madePlayoffs = slot.record.playoffResult !== '未晉級';
              if (wonTitle) {
                borderClass = 'border-amber-400/80 bg-amber-950/45 text-amber-200 shadow-sm shadow-amber-500/20';
                statusPill = '🏆 總冠軍';
                pillColor = 'text-amber-200 bg-amber-900/70';
              } else if (madePlayoffs) {
                borderClass = 'border-sky-400/60 bg-sky-950/35 text-sky-200';
                statusPill = slot.record.playoffResult === '總冠軍賽敗' ? '🥈 決賽' : '🥉 準決';
                pillColor = 'text-sky-200 bg-sky-900/55';
              } else {
                borderClass = 'border-slate-700/80 bg-slate-900/65 text-slate-300';
                statusPill = '例行賽';
                pillColor = 'text-slate-300 bg-slate-800/90';
              }
            } else if (isCurrent) {
              borderClass = 'border-emerald-400 ring-2 ring-emerald-400/30 bg-emerald-950/45 text-emerald-200';
              statusPill = '進行中';
              pillColor = 'text-emerald-200 bg-emerald-900/80';
            }

            return (
              <div
                key={slot.yearIndex}
                className={`flex flex-col justify-between rounded-lg border p-1.5 text-center transition-all ${borderClass}`}
              >
                <div className="flex flex-col items-center leading-tight">
                  <span className="whitespace-nowrap font-mono text-[10px] font-bold">第{slot.yearIndex + 1}年</span>
                  <span className="font-mono text-[9px] opacity-65">{slot.year}</span>
                </div>

                <div className="my-1">
                  <span className={`inline-block rounded px-1 py-0.5 text-[9px] font-bold ${pillColor}`}>
                    {statusPill}
                  </span>
                </div>

                {isCompleted && slot.record ? (
                  <div className="text-[9px] font-mono leading-tight">
                    <p className="text-slate-200 font-bold">{slot.record.wins}勝{slot.record.losses}敗</p>
                    <p className={slot.record.net >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                      {slot.record.net >= 0 ? '+' : ''}{formatMoney(slot.record.net)}
                    </p>
                  </div>
                ) : isCurrent ? (
                  <div className="text-[9px] font-mono text-emerald-300">
                    <p className="font-semibold">{slot.phaseLabel?.split('・')[0] ?? '戰事推進'}</p>
                  </div>
                ) : (
                  <div className="text-[9px] text-slate-600 font-mono">
                    <p>規劃中</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. 董事會信任與期望值天秤 */}
      <section className={`dy-card p-4 ${trustStatus.isDanger ? 'border-rose-500/60' : ''}`}>
        <div className="flex items-center justify-between border-b border-slate-700/60 pb-2.5">
          <div className="flex items-center gap-2.5">
            <img
              src={publicAsset('staff/owner.jpg')}
              alt="球團董事長"
              className="h-9 w-9 rounded-full border border-amber-400/50 object-cover shadow"
            />
            <div>
              <h2 className="text-xs font-black tracking-wider uppercase text-slate-100">
                董事會信任與期望值
              </h2>
              <p className="font-mono text-[9.5px] text-slate-400">CHAIRMAN BOARDROOM</p>
            </div>
          </div>
          <span
            className={`font-mono text-sm font-extrabold ${
              trustStatus.isDanger
                ? 'text-rose-400'
                : trustStatus.trust < 40
                  ? 'text-amber-400'
                  : 'text-emerald-300'
            }`}
          >
            {trustStatus.trust} / 100
          </span>
        </div>

        {/* Visual Trust Meter Scale */}
        <div className="mt-3">
          <div className="mb-1 flex justify-between font-mono text-[10px] text-slate-400">
            <span className="font-semibold text-rose-400">危險 (&lt;20)</span>
            <span className="text-amber-300">觀察 (20–59)</span>
            <span className="text-emerald-400">授權 (≥60)</span>
          </div>
          <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-800/90">
            <div
              className="absolute bottom-0 left-[20%] top-0 z-10 w-0.5 bg-rose-500/90"
              title="解僱危險門檻 (20)"
            />
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${Math.max(3, trustStatus.trust)}%`,
                background: trustStatus.isDanger
                  ? 'linear-gradient(90deg, #ef4444 0%, #dc2626 100%)'
                  : trustStatus.trust < 40
                    ? 'linear-gradient(90deg, #f59e0b 0%, #d97706 100%)'
                    : 'linear-gradient(90deg, #10b981 0%, #34d399 100%)',
              }}
            />
          </div>
        </div>

        {trustStatus.isDanger && (
          <div className="mt-2.5 rounded-xl border border-rose-500/60 bg-rose-950/65 p-2.5 text-xs text-rose-200">
            <p className="flex items-center gap-1.5 font-bold">
              <span>🚨</span>
              <span>{trustStatus.threatDescription}</span>
            </p>
          </div>
        )}

        <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950/65 p-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-slate-400">本季董事會承諾目標</span>
            <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-xs font-bold text-emerald-300">
              {EXPECTATIONS[trustStatus.expectation].label}
            </span>
          </div>
          <p className="mt-1 text-xs leading-snug text-slate-300">
            {trustStatus.expectationDemand}
          </p>
        </div>
      </section>

      {/* 3. 薪資空間與豪華稅雷達 */}
      <section className="dy-card p-4">
        <div className="flex items-baseline justify-between border-b border-slate-700/60 pb-2">
          <div className="flex items-center gap-1.5">
            <span className="text-sm">📊</span>
            <h2 className="text-xs font-black tracking-wider uppercase text-slate-100">
              薪資空間與豪華稅雷達
            </h2>
          </div>
          <span className="font-mono text-xs text-slate-400">
            上限 {formatMoney(capRadar.cap)}
          </span>
        </div>

        <div className="mt-3">
          <div className="mb-1 flex justify-between text-[11px]">
            <span className="text-slate-400">目前一軍薪資總額</span>
            <span className={`font-mono font-bold ${capRadar.isOverCap ? 'text-amber-300' : 'text-slate-100'}`}>
              {formatMoney(capRadar.payroll)}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800/90">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${Math.min(100, Math.round(capRadar.usageRatio * 100))}%`,
                background: capRadar.isOverCap
                  ? 'linear-gradient(90deg, #f59e0b 0%, #ef4444 100%)'
                  : 'linear-gradient(90deg, #38bdf8 0%, #34d399 100%)',
              }}
            />
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-xl border border-slate-800/80 bg-slate-950/65 p-2">
            <p className="text-[10px] text-slate-400">
              {capRadar.isOverCap ? '超過薪資上限' : '剩餘薪資空間'}
            </p>
            <p
              className={`mt-0.5 font-mono font-bold ${
                capRadar.isOverCap ? 'text-amber-300' : 'text-emerald-300'
              }`}
            >
              {capRadar.isOverCap ? `+${formatMoney(capRadar.overCap)}` : formatMoney(capRadar.cap - capRadar.payroll)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800/80 bg-slate-950/65 p-2">
            <p className="text-[10px] text-slate-400">季末預估豪華稅</p>
            <p
              className={`mt-0.5 font-mono font-bold ${
                capRadar.luxuryTax > 0 ? 'text-rose-400' : 'text-slate-400'
              }`}
            >
              {capRadar.luxuryTax > 0 ? `−${formatMoney(capRadar.luxuryTax)}` : '0 萬'}
            </p>
          </div>
        </div>

        <div className="mt-2.5 rounded-xl border border-slate-800/80 bg-slate-950/65 p-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">目前資金儲備</span>
            <span
              className={`font-mono font-bold ${
                capRadar.cash < 0 ? 'text-rose-400' : 'text-emerald-300'
              }`}
            >
              {formatMoney(capRadar.cash)}
            </span>
          </div>
          <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-500">
            <span>破產防線：−5,000 萬</span>
            <span>安全墊：{formatMoney(capRadar.bankruptcyBuffer)}</span>
          </div>
        </div>
      </section>

      {/* 4. 農場新秀星級潛力熱圖 */}
      <section className="dy-card p-4">
        <div className="flex items-center justify-between border-b border-slate-700/60 pb-2.5">
          <div className="flex items-center gap-2.5">
            <img
              src={publicAsset('staff/scout.jpg')}
              alt="首席球探長"
              className="h-9 w-9 rounded-full border border-sky-400/50 object-cover shadow"
            />
            <div>
              <h2 className="text-xs font-black tracking-wider uppercase text-slate-100">
                農場新秀潛力雷達
              </h2>
              <p className="font-mono text-[9.5px] text-slate-400">SCOUTING PIPELINE</p>
            </div>
          </div>
          <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-xs font-bold text-emerald-300">
            Lv.{state.farmLevel}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-4 gap-1.5 text-center">
          {farmChart.groups.map((grp) => (
            <div
              key={grp.position}
              className="rounded-lg border border-slate-800 bg-slate-950/65 p-1.5"
            >
              <p className="text-[10px] text-slate-400">{grp.label}</p>
              <p className="mt-0.5 font-mono text-xs font-bold text-slate-100">
                {grp.count} 人
              </p>
              <p
                className="mt-0.5 font-mono text-[9px] font-bold"
                style={{ color: gradeColor(grp.averagePotentialHigh) }}
              >
                頂級~{grade(grp.averagePotentialHigh)}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-3">
          <p className="text-[10px] font-semibold tracking-wider text-slate-400">重點潛力新秀梯隊</p>
          <div className="mt-1.5 space-y-1.5">
            {team.players
              .filter((p) => p.level === 'farm')
              .sort((a, b) => b.band.high - a.band.high)
              .slice(0, 3)
              .map((prospect) => {
                const cur = ability(prospect);
                return (
                  <div
                    key={prospect.id}
                    className="flex items-center justify-between rounded-lg border border-slate-800/70 bg-slate-950/50 px-2.5 py-1.5 text-xs"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-slate-100">{prospect.name}</span>
                      <span className="font-mono text-[10px] text-slate-400">
                        {prospect.age}歲
                      </span>
                      {prospect.age <= 21 && (
                        <span className="rounded bg-sky-950/90 px-1 text-[9px] font-semibold text-sky-300">
                          保護中
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 font-mono text-[11px]">
                      <span className="text-slate-400">目前 {grade(cur)}</span>
                      <span className="font-bold text-sky-300">
                        潛力 {prospect.band.low}–{prospect.band.high}
                      </span>
                    </div>
                  </div>
                );
              })}
            {farmChart.totalFarm === 0 && (
              <p className="text-xs text-slate-500">二軍農場目前無球員。</p>
            )}
          </div>
        </div>

        <p className="mt-2.5 text-[10px] leading-relaxed text-slate-400">
          💡 農場鐵律：21 歲以下新秀過早升上一軍，該季成長量將折損 50%。耐心培育才能養成頂尖球星。
        </p>
      </section>
    </aside>
  );
}
