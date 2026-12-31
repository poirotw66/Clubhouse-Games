import React, { useEffect, useState } from 'react';
import { TouchButton } from '@clubhouse/shared/TouchButton';
import type { GameHighlight } from '../game/types';
import { clubCrestUrl, clubIdByName, publicAsset } from '../utils/assetUrl';

const KIND_META: Record<
  GameHighlight['kind'],
  { label: string; tag: string; border: string; pill: string }
> = {
  playoff: {
    label: '十月季後賽',
    tag: 'OCTOBER POSTSEASON',
    border: 'border-amber-400/50',
    pill: 'bg-amber-400/20 text-amber-200 border-amber-400/50',
  },
  rivalry: {
    label: '宿敵焦點戰',
    tag: 'RIVALRY SPOTLIGHT',
    border: 'border-emerald-400/45',
    pill: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/45',
  },
  milestone: {
    label: '王朝里程碑',
    tag: 'HISTORIC MILESTONE',
    border: 'border-amber-300/65',
    pill: 'bg-amber-300/25 text-amber-100 border-amber-300/65',
  },
};

interface Props {
  highlight: GameHighlight;
}

/**
 * Skippable MLB Network-style broadcast play-by-play scorebug with team crests,
 * inning beat progress bar, and animated die / baseball pulse.
 */
export function HighlightReel({ highlight }: Props): React.ReactElement {
  const [beatIndex, setBeatIndex] = useState(0);
  const [skipped, setSkipped] = useState(false);
  const [dieKey, setDieKey] = useState(0);

  const done = skipped || beatIndex >= highlight.beats.length;
  const beat = done ? null : highlight.beats[beatIndex];
  const meta = KIND_META[highlight.kind];
  const awayId = clubIdByName(highlight.awayName);
  const homeId = clubIdByName(highlight.homeName);
  const isChampionship =
    highlight.title.includes('總冠軍') || highlight.subtitle.includes('總冠軍');

  useEffect(() => {
    setBeatIndex(0);
    setSkipped(false);
    setDieKey(0);
  }, [highlight.title, highlight.finalScore, highlight.beats.length]);

  useEffect(() => {
    if (done || skipped) return;
    const timer = window.setTimeout(() => {
      setBeatIndex((i) => i + 1);
      setDieKey((k) => k + 1);
    }, 1450);
    return () => window.clearTimeout(timer);
  }, [beatIndex, done, skipped]);

  const handleReplay = () => {
    setBeatIndex(0);
    setSkipped(false);
    setDieKey((k) => k + 1);
  };

  return (
    <div
      className={`dy-highlight relative mt-3.5 overflow-hidden rounded-2xl border bg-slate-950/85 shadow-xl ${meta.border}`}
      style={{
        backgroundImage: [
          'linear-gradient(160deg, rgba(6, 18, 28, 0.88) 0%, rgba(4, 12, 20, 0.94) 100%)',
          `url("${publicAsset('stadium-night.jpg')}")`,
        ].join(', '),
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      {/* Broadcast Top Scorebug Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/60 bg-slate-950/80 px-3.5 py-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-black tracking-wider ${meta.pill}`}
            >
              <span className="dy-live-dot bg-amber-300" aria-hidden="true" />
              <span>{meta.tag}</span>
            </span>
            <span className="text-[11px] font-bold text-slate-300">比賽精華・{meta.label}</span>
          </div>
          <h3 className="mt-1 text-sm font-black text-white sm:text-base">{highlight.title}</h3>
          <p className="text-[11px] text-slate-400">{highlight.subtitle}</p>
        </div>

        <div className="flex items-center gap-2">
          {!done ? (
            <TouchButton
              label="跳過"
              ariaLabel="跳過比賽精華"
              onClick={() => setSkipped(true)}
              className="shrink-0 rounded-lg border border-slate-600/80 bg-slate-800/85 px-3 text-xs font-bold text-slate-200"
            />
          ) : (
            <button
              type="button"
              onClick={handleReplay}
              className="shrink-0 rounded-lg border border-emerald-400/45 bg-emerald-950/75 px-2.5 py-1.5 text-[11px] font-bold text-emerald-200 hover:bg-emerald-900/75"
            >
              ↺ 重播精華
            </button>
          )}
        </div>
      </div>

      {/* Away vs Home Club Crest Matchup Ribbon */}
      <div className="flex items-center justify-center gap-3 border-b border-slate-800/80 bg-slate-900/55 px-3 py-2 text-xs">
        <div className="flex items-center gap-1.5">
          {awayId && (
            <img
              src={clubCrestUrl(awayId)}
              alt=""
              aria-hidden="true"
              className="h-6 w-6 rounded-md border border-slate-600/70 object-cover"
            />
          )}
          <span className="font-bold text-slate-200">{highlight.awayName}</span>
        </div>
        <span className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-[10px] font-black text-amber-300">
          AT
        </span>
        <div className="flex items-center gap-1.5">
          {homeId && (
            <img
              src={clubCrestUrl(homeId)}
              alt=""
              aria-hidden="true"
              className="h-6 w-6 rounded-md border border-slate-600/70 object-cover"
            />
          )}
          <span className="font-bold text-slate-200">{highlight.homeName}</span>
        </div>
      </div>

      {/* Play-by-Play Beat Stage */}
      <div className="relative px-3.5 py-3.5">
        <div className="dy-diamond pointer-events-none absolute inset-0 opacity-35" aria-hidden="true" />

        {!done && beat && (
          <div className="relative flex items-start gap-3">
            <div className="dy-die-wrap flex h-11 w-11 shrink-0 items-center justify-center">
              {beat.die !== undefined ? (
                <span key={dieKey} className="dy-die dy-die-face" aria-hidden="true">
                  {beat.die}
                </span>
              ) : (
                <span key={dieKey} className="dy-ball" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-[11px] font-black tracking-wider text-amber-300">
                  {beat.moment}
                </p>
                <p className="font-mono text-[10px] text-slate-400 dy-tabular">
                  {beatIndex + 1} / {highlight.beats.length}
                </p>
              </div>
              <p
                className={`mt-1 text-sm leading-relaxed font-medium ${
                  beat.tone === 'great'
                    ? 'text-amber-200 font-bold'
                    : beat.tone === 'good'
                      ? 'text-emerald-300'
                      : beat.tone === 'bad'
                        ? 'text-rose-200'
                        : 'text-slate-100'
                }`}
              >
                {beat.text}
              </p>

              {/* Progress Stepper */}
              <div className="mt-2.5 flex gap-1" aria-hidden="true">
                {highlight.beats.map((_, i) => (
                  <span
                    key={i}
                    className={`h-1 flex-1 rounded-full transition-all duration-300 ${
                      i < beatIndex
                        ? 'bg-emerald-400'
                        : i === beatIndex
                          ? 'bg-amber-300'
                          : 'bg-slate-700/80'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        {done && (
          <div className="relative py-1 text-center dy-tabular">
            {isChampionship && (
              <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-full border border-amber-300/60 bg-amber-400/20 px-2.5 py-0.5 font-mono text-[10px] font-black text-amber-200">
                <span>🏆</span>
                <span>CHAMPIONSHIP SERIES FINAL</span>
              </div>
            )}
            <p className="text-[11px] font-semibold text-slate-400">
              {highlight.awayName} ＠ {highlight.homeName}
            </p>
            <p className="mt-1 font-mono text-2xl font-black tracking-wide text-emerald-300">
              {highlight.finalScore}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">終場比數・精華播畢</p>
          </div>
        )}
      </div>
    </div>
  );
}
