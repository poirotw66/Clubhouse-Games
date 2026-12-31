import React, { useMemo, useState } from 'react';
import { TouchButton } from '@clubhouse/shared/TouchButton';
import type { CareerChallenge } from '../game/challenges';
import { POSITIONS } from '../game/config';
import { rollOrigins } from '../game/engine';
import { legacyCompatible } from '../game/legacy';
import type { LegacyOption, PendingLegacy } from '../game/legacy';
import type { Position } from '../game/types';
import { sceneBackgroundStyle } from '../sceneBackground';

interface Props {
  seedCode: string;
  challenge?: CareerChallenge | null;
  pendingLegacy?: PendingLegacy | null;
  onCreate: (input: {
    name: string;
    position: Position;
    originId: string;
    legacy?: LegacyOption | null;
  }) => void;
  onBack: () => void;
}

export function CreateScreen({
  seedCode,
  challenge,
  pendingLegacy,
  onCreate,
  onBack,
}: Props): React.ReactElement {
  const lockedPosition = challenge?.position;
  const [name, setName] = useState('');
  const [position, setPosition] = useState<Position>(lockedPosition ?? 'OF');
  // The three origins are drawn from the seed, so they are part of the world,
  // not a fresh roll each time the player changes their mind about position.
  const origins = useMemo(() => rollOrigins(seedCode), [seedCode]);
  const [originId, setOriginId] = useState(origins[0].id);
  const [legacyId, setLegacyId] = useState<string | 'skip' | null>(
    pendingLegacy ? pendingLegacy.options[0]?.id ?? 'skip' : null,
  );
  const positionChoices = lockedPosition
    ? POSITIONS.filter((p) => p.id === lockedPosition)
    : POSITIONS;

  const legacyOptions = useMemo(() => {
    if (!pendingLegacy || challenge) return [];
    return pendingLegacy.options.filter((o) =>
      legacyCompatible(o, lockedPosition ?? position),
    );
  }, [pendingLegacy, challenge, lockedPosition, position]);

  return (
    <div className="bl-title-shell min-h-screen" style={sceneBackgroundStyle('highschool')}>
      <div className="mx-auto flex min-h-screen w-full max-w-2xl flex-col gap-5 px-4 py-14">
      <header className="bl-banner-frame mt-3">
        <div className="relative h-40 w-full overflow-hidden sm:h-52">
          <img
            src={`${import.meta.env.BASE_URL}chapter-highschool.jpg`}
            alt="高中野球甲子園青春球場"
            className="h-full w-full object-cover object-center"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#060c18] via-[#060c18]/45 to-transparent" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#060c18]/65 via-transparent to-transparent" />
          <div className="absolute top-3 left-4 flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/45 bg-[#060c18]/80 px-2.5 py-0.5 text-[10px] font-black tracking-[0.2em] text-amber-300 backdrop-blur-md">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              HIGH SCHOOL BASEBALL · 啟程之章
            </span>
          </div>
          <div className="absolute bottom-3.5 left-4 right-4 flex items-end justify-between gap-3">
            <div>
              <h1 className="text-2xl font-black tracking-tight text-white drop-shadow sm:text-3xl">
                {challenge ? challenge.name : '建立球員'}
              </h1>
              <p className="mt-0.5 text-xs text-slate-300">
                填寫登錄資料，準備踏上 16 歲春天的紅土球場
              </p>
            </div>
            <p className="bl-num shrink-0 rounded-lg border border-amber-400/35 bg-[#060c18]/80 px-2.5 py-1 font-mono text-xs text-amber-300 backdrop-blur-md">
              SEED <span className="font-bold text-amber-200">{seedCode}</span>
            </p>
          </div>
        </div>
        {challenge && (
          <div className="border-t border-sky-400/30 bg-sky-950/60 px-4 py-3 backdrop-blur-md">
            <p className="text-xs font-bold text-sky-200">
              生涯挑戰目標：{challenge.goalLabel}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-300">{challenge.blurb}</p>
          </div>
        )}
      </header>

      {legacyOptions.length > 0 && pendingLegacy && (
        <section className="bl-card bl-card-gold p-5">
          <h2 className="text-xs font-extrabold tracking-[0.14em] text-amber-300">遺產・NEW GAME+</h2>
          <p className="mt-1 text-xs text-slate-300">
            來自 <strong className="text-amber-200">{pendingLegacy.fromName}</strong>（名人堂 <span className="bl-num font-mono font-bold text-amber-300">{pendingLegacy.fromHof}</span>）的傳承。選一項帶走，或跳過。
          </p>
          <div className="mt-3.5 flex flex-col gap-2.5">
            {legacyOptions.map((option) => {
              const selected = legacyId === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setLegacyId(option.id)}
                  aria-pressed={selected}
                  className="bl-choice px-4 py-3.5 text-left"
                  style={
                    selected
                      ? {
                          borderColor: '#fbbf24',
                          background: 'linear-gradient(155deg, rgba(120,74,12,0.42), rgba(14,26,48,0.92))',
                          boxShadow: 'inset 0 0 0 1px rgba(251,191,36,0.45), 0 0 22px rgba(251,191,36,0.14)',
                        }
                      : undefined
                  }
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-100">{option.label}</span>
                    {selected && (
                      <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                        已選取 ✓
                      </span>
                    )}
                  </span>
                  <span className="mt-1 block text-xs leading-relaxed text-slate-300/80">{option.hint}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setLegacyId('skip')}
              aria-pressed={legacyId === 'skip'}
              className="bl-choice px-4 py-3.5 text-left"
              style={
                legacyId === 'skip'
                  ? {
                      borderColor: '#fbbf24',
                      background: 'linear-gradient(155deg, rgba(120,74,12,0.42), rgba(14,26,48,0.92))',
                      boxShadow: 'inset 0 0 0 1px rgba(251,191,36,0.45)',
                    }
                  : undefined
              }
            >
              <span className="block text-sm font-bold text-slate-100">不繼承</span>
              <span className="mt-1 block text-xs leading-relaxed text-slate-400">
                從空白開始。遺產會保留到下次開局。
              </span>
            </button>
          </div>
        </section>
      )}

      <section className="bl-card p-5">
        <label className="block text-xs font-extrabold tracking-[0.14em] text-amber-300/90" htmlFor="name-input">
          登錄姓名 · PLAYER NAME
        </label>
        <input
          id="name-input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={12}
          className="mt-2.5 min-h-12 w-full rounded-xl border border-slate-500/40 bg-[#060c18]/85 px-4 text-base font-semibold text-slate-100 outline-none transition focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20"
          placeholder="留空則叫做「無名球兒」"
        />
      </section>

      <section className="bl-card p-5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-xs font-extrabold tracking-[0.14em] text-amber-300/90">守備位置 · POSITION</h2>
          <span className="text-[11px] text-slate-400">決定核心能力與養成路線</span>
        </div>
        {lockedPosition && (
          <p className="mt-1.5 text-xs text-sky-300/90">此挑戰鎖定守備位置，不能更換。</p>
        )}
        <div className="mt-3.5 grid grid-cols-2 gap-2.5">
          {positionChoices.map((p) => {
            const selected = position === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setPosition(p.id)}
                aria-pressed={selected}
                className="bl-choice min-h-[72px] px-3.5 py-3 text-left"
                style={
                  selected
                    ? {
                        borderColor: '#fbbf24',
                        background: 'linear-gradient(155deg, rgba(120,74,12,0.42), rgba(14,26,48,0.92))',
                        boxShadow: 'inset 0 0 0 1px rgba(251,191,36,0.45), 0 0 22px rgba(251,191,36,0.14)',
                      }
                    : undefined
                }
              >
                <span className="flex items-center justify-between gap-1">
                  <span className="text-base font-black text-slate-100">{p.label}</span>
                  <span className="font-mono text-[10px] font-bold text-amber-300/80">{p.id}</span>
                </span>
                <span className="mt-1 block text-[11px] leading-snug text-slate-400">{p.blurb}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="bl-card p-5">
        <h2 className="text-xs font-extrabold tracking-[0.14em] text-amber-300/90">出身背景 · ORIGIN</h2>
        <p className="mt-1 text-xs text-slate-400">由世界種子碼決定的三張出身牌。</p>
        <div className="mt-3.5 flex flex-col gap-2.5">
          {origins.map((origin) => {
            const selected = originId === origin.id;
            return (
              <button
                key={origin.id}
                type="button"
                onClick={() => setOriginId(origin.id)}
                aria-pressed={selected}
                className="bl-choice px-4 py-3.5 text-left"
                style={
                  selected
                    ? {
                        borderColor: '#fbbf24',
                        background: 'linear-gradient(155deg, rgba(120,74,12,0.42), rgba(14,26,48,0.92))',
                        boxShadow: 'inset 0 0 0 1px rgba(251,191,36,0.45), 0 0 22px rgba(251,191,36,0.14)',
                      }
                    : undefined
                }
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-100">{origin.label}</span>
                  {selected && (
                    <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                      已選取 ✓
                    </span>
                  )}
                </span>
                <span className="mt-1 block text-xs leading-relaxed text-slate-400">{origin.blurb}</span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="flex gap-3 pt-1">
        <TouchButton
          label="返回"
          ariaLabel="返回標題畫面"
          onClick={onBack}
          className="bl-career-secondary px-6 text-sm"
        />
        <TouchButton
          label={challenge ? '接受挑戰 →' : '正式入部 →'}
          ariaLabel={challenge ? '建立球員並開始生涯挑戰' : '建立球員並開始遊戲'}
          onClick={() => {
            const chosen =
              legacyId && legacyId !== 'skip'
                ? legacyOptions.find((o) => o.id === legacyId) ?? null
                : null;
            onCreate({
              name,
              position: lockedPosition ?? position,
              originId,
              legacy: chosen,
            });
          }}
          className="bl-career-cta flex-1 text-base"
        />
      </div>
      </div>
    </div>
  );
}
