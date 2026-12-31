import React from 'react';
import { LEAGUES } from '../game/config';
import type { SeasonRecord } from '../game/types';

function avgText(value: number): string {
  return value.toFixed(3).replace(/^0/, '');
}

export function CareerTable({ history }: { history: SeasonRecord[] }): React.ReactElement {
  if (history.length === 0) {
    return <p className="px-1 py-3 text-xs text-slate-500">還沒有任何出賽紀錄。</p>;
  }

  // A two-way player has two records to show, so the table is rendered twice —
  // one pass per half — rather than trying to cram ten columns into one row.
  if (history.some((r) => r.secondary)) {
    return (
      <div className="space-y-4">
        <div>
          <h3 className="mb-1.5 text-xs font-bold text-slate-400">打擊成績</h3>
          <RoleTable history={history.map((r) => ({ ...r, secondary: undefined }))} />
        </div>
        <div>
          <h3 className="mb-1.5 text-xs font-bold text-slate-400">投球成績</h3>
          <RoleTable
            history={history
              .filter((r) => r.secondary)
              .map((r) => ({ ...r, line: r.secondary!, secondary: undefined, awards: [] }))}
          />
        </div>
      </div>
    );
  }

  return <RoleTable history={history} />;
}

function RoleTable({ history }: { history: SeasonRecord[] }): React.ReactElement {
  if (history.length === 0) {
    return <p className="px-1 py-3 text-xs text-slate-500">還沒有任何出賽紀錄。</p>;
  }

  // Within one table every row is the same kind, so one look picks the columns.
  const pitching = history[0].line.kind === 'pitcher';

  return (
    <div className="bl-scroll-x rounded-xl border border-slate-700/50 bg-[#060c18]/70">
      <table className="w-full min-w-[34rem] border-collapse text-right text-xs">
        <thead>
          <tr className="border-b border-slate-700/60 bg-slate-900/80 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
            <th className="px-3 py-2.5 text-left">年度</th>
            <th className="px-3 py-2.5 text-left">球隊</th>
            {pitching ? (
              <>
                <th className="px-2.5 py-2.5">出賽</th>
                <th className="px-2.5 py-2.5">局數</th>
                <th className="px-2.5 py-2.5">勝敗</th>
                <th className="px-2.5 py-2.5">救援</th>
                <th className="px-2.5 py-2.5">奪三振</th>
                <th className="px-3 py-2.5 text-amber-300">防禦率</th>
              </>
            ) : (
              <>
                <th className="px-2.5 py-2.5">出賽</th>
                <th className="px-2.5 py-2.5">打數</th>
                <th className="px-2.5 py-2.5">安打</th>
                <th className="px-2.5 py-2.5">全壘打</th>
                <th className="px-2.5 py-2.5">打點</th>
                <th className="px-3 py-2.5 text-amber-300">打率</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {history.map((record, index) => (
            <tr
              key={`${record.year}-${index}`}
              className="border-t border-slate-800/70 transition hover:bg-slate-800/45"
            >
              <td className="bl-num whitespace-nowrap px-3 py-2 text-left font-mono font-semibold text-slate-200">
                {record.year}
                <span className="ml-1.5 font-sans text-[10px] font-normal text-slate-400">{record.age}歲</span>
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-left text-slate-300">
                <span className="rounded bg-slate-800/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400">
                  {LEAGUES[record.league].short}
                </span>{' '}
                {record.team}
                {record.awards.length > 0 && (
                  <span className="ml-1.5 text-[10px] font-bold text-amber-300">
                    ★ {record.awards.join('・')}
                  </span>
                )}
              </td>
              {record.line.kind === 'pitcher' ? (
                <>
                  <td className="bl-num px-2.5 py-2 font-mono text-slate-300">{record.line.games}</td>
                  <td className="bl-num px-2.5 py-2 font-mono text-slate-300">{record.line.ip.toFixed(1)}</td>
                  <td className="bl-num px-2.5 py-2 font-mono text-slate-200 font-semibold">
                    {record.line.wins}-{record.line.losses}
                  </td>
                  <td className="bl-num px-2.5 py-2 font-mono text-slate-300">{record.line.saves}</td>
                  <td className="bl-num px-2.5 py-2 font-mono text-slate-300">{record.line.so}</td>
                  <td className="bl-num px-3 py-2 font-mono font-black text-amber-300">{record.line.era.toFixed(2)}</td>
                </>
              ) : (
                <>
                  <td className="bl-num px-2.5 py-2 font-mono text-slate-300">{record.line.games}</td>
                  <td className="bl-num px-2.5 py-2 font-mono text-slate-300">{record.line.ab}</td>
                  <td className="bl-num px-2.5 py-2 font-mono text-slate-200 font-semibold">{record.line.hits}</td>
                  <td className="bl-num px-2.5 py-2 font-mono text-slate-200 font-semibold">{record.line.hr}</td>
                  <td className="bl-num px-2.5 py-2 font-mono text-slate-300">{record.line.rbi}</td>
                  <td className="bl-num px-3 py-2 font-mono font-black text-amber-300">{avgText(record.line.avg)}</td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
