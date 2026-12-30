import {useMemo, useRef, useState} from 'react';
import {CHARACTERS, DIFFICULTIES, type DifficultyId} from '../data/characters';
import {CUPS} from '../data/cups';
import {rivalForChar} from '../data/rivals';
import {TRACKS} from '../data/tracks';
import {kartBricks} from '../engine/models';
import {
  isCupUnlocked,
  isKartUnlocked,
  isMirrorUnlocked,
  type KartProgress,
} from '../engine/progress';
import {bestLapKey, formatTime, type RaceMode, type RaceOptions} from '../engine/race';
import {readStormBests} from '../engine/storm';
import {BrickPreview} from './BrickPreview';
import {hasSeenHowTo, HowToOverlay} from './HowToOverlay';
import {TrackPreview} from './TrackPreview';

interface Props {
  charId: string;
  trackId: string;
  cupId: string;
  difficulty: DifficultyId;
  options: RaceOptions;
  bestTimes: Record<string, number>;
  progress: KartProgress;
  onChar: (id: string) => void;
  onTrack: (id: string) => void;
  onCup: (id: string) => void;
  onDifficulty: (id: DifficultyId) => void;
  onOptions: (patch: Partial<RaceOptions>) => void;
  onStart: () => void;
  onPractice: () => void;
  onOpenLore?: () => void;
}

function StatBar({
  label,
  value,
  accent = 'from-amber-400 to-yellow-300',
}: {
  label: string;
  value: number;
  accent?: string;
}) {
  const pct = Math.max(8, Math.min(100, ((value - 0.8) / 0.5) * 100));
  const rating = Math.round(pct);
  return (
    <div className="flex items-center gap-2.5">
      <span className="w-9 shrink-0 text-[11px] font-bold text-slate-300">{label}</span>
      <span className="h-2.5 flex-1 overflow-hidden rounded-full border border-white/10 bg-slate-950/75 p-[1px]">
        <span
          className={`block h-full rounded-full bg-gradient-to-r ${accent} shadow-[0_0_8px_rgba(250,204,21,0.35)] transition-[width] duration-300`}
          style={{width: `${pct}%`}}
        />
      </span>
      <span className="w-7 shrink-0 text-right font-mono text-[11px] font-bold tabular-nums text-slate-300">
        {rating}
      </span>
    </div>
  );
}

function ToggleChip({
  active,
  label,
  onClick,
  disabled,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-pressed={active}
      className={`flex-1 min-h-[44px] rounded-xl border-2 px-3 py-2 text-sm font-bold transition touch-manipulation disabled:cursor-not-allowed disabled:opacity-40 ${
        active
          ? 'border-amber-300 bg-gradient-to-b from-amber-300 to-amber-400 text-slate-950 shadow-[0_4px_16px_rgba(250,204,21,0.32)]'
          : 'border-slate-700/80 bg-slate-900/85 text-slate-200 backdrop-blur-sm hover:border-slate-500 hover:bg-slate-800/90'
      }`}
    >
      {label}
    </button>
  );
}

export function MainMenu({
  charId,
  trackId,
  cupId,
  difficulty,
  options,
  bestTimes,
  progress,
  onChar,
  onTrack,
  onCup,
  onDifficulty,
  onOptions,
  onStart,
  onPractice,
  onOpenLore,
}: Props) {
  const character = CHARACTERS.find((c) => c.id === charId) ?? CHARACTERS[0];
  const bricks = useMemo(() => kartBricks(character), [character]);
  const storm = options.mode === 'storm';
  const timeTrial = options.mode === 'timeTrial';
  const grandPrix = options.mode === 'grandPrix';
  const itemsOn = !storm && !timeTrial && options.itemsEnabled;
  const mirrorOk = isMirrorUnlocked(progress);
  const [showHowTo, setShowHowTo] = useState(() => !hasSeenHowTo());
  const startButton = useRef<HTMLButtonElement>(null);
  const helpOpener = useRef<HTMLButtonElement | null>(null);
  const track = TRACKS.find((t) => t.id === trackId) ?? TRACKS[0];
  const courseName = grandPrix ? CUPS.find((c) => c.id === cupId)?.name : track.name;
  const ghostCount = Object.keys(progress.ghosts).length;

  const stormStars = storm ? readStormBests(bestLapKey(trackId, options)).stars : 0;
  const modeBlurb = storm
    ? '細雨起跑，穿過暴雨，在夕陽下衝線。'
    : timeTrial
      ? '獨自刷新單圈 — 幽靈車挑戰最佳紀錄'
      : grandPrix
        ? '三場連跑積分稱霸，對手各有個性'
        : '飄移蓄力、尾流加速、道具攻防';

  return (
    <div
      className="kart-garage h-dvh w-full overflow-y-auto px-3 py-14 text-slate-100 bg-cover bg-center bg-fixed sm:px-5"
      style={{
        backgroundColor: '#020617',
        backgroundImage: [
          'linear-gradient(180deg, rgba(4,10,24,0.46) 0%, rgba(4,10,24,0.72) 44%, rgba(2,6,23,0.92) 100%)',
          `url(${import.meta.env.BASE_URL}menu-bg.jpg)`,
        ].join(', '),
      }}
    >
      {showHowTo && (
        <HowToOverlay
          itemsEnabled={itemsOn}
          onClose={() => {
            setShowHowTo(false);
            requestAnimationFrame(() =>
              (helpOpener.current ?? startButton.current)?.focus({preventScroll: true}),
            );
          }}
        />
      )}
      <div inert={showHowTo} className="mx-auto w-full max-w-4xl">
        <header
          className="kart-garage-hero"
          style={{
            backgroundImage:
              track.hasPhotoArt === false
                ? `linear-gradient(115deg, rgba(5,12,25,0.92) 10%, ${track.theme.skyTop}cc 55%, ${track.theme.curbA}88 100%)`
                : `linear-gradient(98deg, rgba(5,12,25,0.94) 8%, rgba(5,12,25,0.68) 46%, rgba(5,12,25,0.12) 100%), url(${import.meta.env.BASE_URL}tracks/${track.id}.jpg)`,
          }}
        >
          <img
            src={`${import.meta.env.BASE_URL}title-logo.svg`}
            alt="Brick Kart Racing"
            className="w-56 max-w-full drop-shadow-[0_6px_18px_rgba(2,6,23,0.7)] sm:w-80"
            draggable={false}
          />
          <h1 className="mt-2 text-2xl font-black tracking-tight drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)] sm:text-3xl">
            <span className="text-amber-300">積木</span>賽車
          </h1>
          <p className="mt-1.5 max-w-md text-sm font-medium text-slate-100/95 drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]">
            {modeBlurb}
          </p>
        </header>

        <div className="kart-launch">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src={`${import.meta.env.BASE_URL}portraits/${character.id}.jpg`}
              alt=""
              className="h-11 w-11 shrink-0 rounded-xl border-2 border-amber-300/80 object-cover object-top shadow-md"
              draggable={false}
            />
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-cyan-200">
                {storm ? '風暴單圈' : grandPrix ? '大獎賽' : timeTrial ? '計時賽' : '對戰賽'} ·{' '}
                {character.name}
              </p>
              <p className="mt-0.5 truncate text-base font-black leading-tight text-white">
                {courseName}
                {options.mirror ? ' · 鏡像' : ''}
              </p>
            </div>
          </div>
          <button type="button" ref={startButton} onClick={onStart} className="kart-start">
            {storm ? '挑戰風暴' : timeTrial ? '開始計時' : grandPrix ? '開始大獎賽' : '開始比賽'}
          </button>
        </div>

        <div className="storm-feature" data-active={storm}>
          <button
            type="button"
            onClick={() => onOptions({mode: storm ? 'versus' : 'storm'})}
            aria-pressed={storm}
          >
            <span>
              <b>風暴單圈</b>
              <small>單人計時賽 · 三段天候</small>
            </span>
            <span>{storm ? '返回對戰' : '選擇輪胎 →'}</span>
          </button>
          {storm && (
            <>
              <div role="group" aria-label="選擇輪胎">
                <ToggleChip
                  active={options.tire !== 'slick'}
                  label="雨胎 · 濕地穩定"
                  onClick={() => onOptions({tire: 'rain'})}
                />
                <ToggleChip
                  active={options.tire === 'slick'}
                  label="競速胎 · 乾地更快"
                  onClick={() => onOptions({tire: 'slick'})}
                />
              </div>
              <p>
                {stormStars > 0 && <b>本賽道最佳　{'★'.repeat(stormStars)}</b>}
                每段離開賽道少於 0.5 秒可得一星。選好輪胎後，按上方「挑戰風暴」起跑。
              </p>
            </>
          )}
        </div>

        <div className="mb-5">
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                helpOpener.current = e.currentTarget;
                setShowHowTo(true);
              }}
              className="min-h-[44px] rounded-xl border border-amber-400/35 bg-slate-900/80 px-4 py-2 text-xs font-bold text-amber-300 backdrop-blur-sm transition hover:bg-slate-800 touch-manipulation"
            >
              操作教學
            </button>
            <button
              id="kart-open-practice"
              type="button"
              onClick={onPractice}
              className="min-h-[44px] rounded-xl border border-cyan-400/45 bg-cyan-950/75 px-4 py-2 text-xs font-bold text-cyan-200 backdrop-blur-sm transition hover:bg-cyan-900"
            >
              彎道飄移練習
            </button>
            {onOpenLore && (
              <button
                type="button"
                onClick={onOpenLore}
                className="min-h-[44px] rounded-xl border border-amber-400/45 bg-amber-950/65 px-4 py-2 text-xs font-bold text-amber-200 backdrop-blur-sm transition hover:bg-amber-900/70 touch-manipulation"
                aria-label="文化源流與玩法圖鑑"
              >
                文化圖鑑
              </button>
            )}
          </div>
          {(progress.cupsWon.length > 0 || ghostCount > 0) && (
            <p className="mt-2 text-xs font-medium text-slate-300/80">
              {progress.cupsWon.length > 0 ? `已奪盃 ${progress.cupsWon.length} · ` : ''}
              {ghostCount > 0 ? `幽靈紀錄 ${ghostCount} 條` : ''}
              {progress.racesFinished > 0 ? ` · 完賽 ${progress.racesFinished} 場` : ''}
            </p>
          )}
        </div>

        <section className="mb-6">
          <h2 className="mb-3 text-sm font-bold tracking-widest">賽事模式</h2>
          <div className="flex gap-2 sm:gap-3">
            <ToggleChip
              label="對戰賽"
              active={options.mode === 'versus'}
              onClick={() => onOptions({mode: 'versus' as RaceMode})}
            />
            <ToggleChip
              label="大獎賽"
              active={grandPrix}
              onClick={() =>
                onOptions({
                  mode: 'grandPrix' as RaceMode,
                  itemsEnabled: true,
                  mirror: CUPS.find((c) => c.id === cupId)?.mirror ?? false,
                })
              }
            />
            <ToggleChip
              label="計時賽"
              active={timeTrial}
              onClick={() => onOptions({mode: 'timeTrial' as RaceMode, itemsEnabled: false})}
            />
          </div>
        </section>

        {grandPrix && (
          <section className="mb-6">
            <h2 className="mb-3 text-sm font-bold tracking-widest">選擇盃賽</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              {CUPS.map((cup) => {
                const unlocked = isCupUnlocked(progress, cup.id);
                const active = cup.id === cupId;
                const best = progress.cupBestPlace[cup.id];
                return (
                  <button
                    key={cup.id}
                    type="button"
                    disabled={!unlocked}
                    onClick={() => {
                      onCup(cup.id);
                      onOptions({mirror: cup.mirror});
                    }}
                    aria-pressed={active}
                    className={`rounded-2xl border-2 p-4 text-left backdrop-blur-sm transition disabled:cursor-not-allowed disabled:opacity-45 ${
                      active
                        ? 'border-amber-400 bg-slate-800/90 shadow-lg shadow-amber-500/15'
                        : 'border-slate-700/80 bg-slate-900/80 hover:border-slate-500'
                    }`}
                  >
                    <p className="font-bold text-white">
                      {cup.name}
                      {!unlocked ? ' 🔒' : ''}
                    </p>
                    <p className="mt-1 text-xs text-slate-300/85">{cup.blurb}</p>
                    <p className="mt-2 text-[11px] font-semibold text-amber-300">
                      {cup.trackIds.length} 場 · 積分 15/12/10/8
                      {best ? ` · 最佳第 ${best} 名` : ''}
                    </p>
                  </button>
                );
              })}
            </div>
            <div className="mt-3 rounded-xl border border-slate-700/70 bg-slate-900/80 p-3 backdrop-blur-sm">
              <p className="mb-2 text-xs font-bold text-slate-300">本場對手個性</p>
              <ul className="grid gap-1 text-xs text-slate-300/85 sm:grid-cols-3">
                {CHARACTERS.filter((c) => c.id !== charId)
                  .slice(0, 3)
                  .map((c) => {
                    const rival = rivalForChar(c.id);
                    return (
                      <li key={c.id} className="truncate">
                        <span className="font-bold text-white">{c.name}</span>
                        <span className="text-slate-400"> — {rival.tagline}</span>
                      </li>
                    );
                  })}
              </ul>
            </div>
          </section>
        )}

        <section className="mb-6">
          <h2 className="mb-3 text-sm font-bold tracking-widest">變化規則</h2>
          <div className="flex flex-col gap-3 sm:flex-row">
            <ToggleChip
              label={
                !mirrorOk
                  ? '鏡像賽道 🔒'
                  : options.mirror
                    ? '鏡像賽道 ON'
                    : '鏡像賽道'
              }
              active={options.mirror && mirrorOk}
              disabled={!mirrorOk || grandPrix}
              onClick={() => onOptions({mirror: !options.mirror})}
            />
            <ToggleChip
              label={itemsOn ? '道具 ON' : '道具 OFF'}
              active={itemsOn}
              disabled={storm || timeTrial || grandPrix}
              onClick={() => onOptions({itemsEnabled: !options.itemsEnabled})}
            />
          </div>
          <p className="mt-2 text-xs text-slate-300/75">
            {mirrorOk
              ? '計時賽有幽靈車；大獎賽固定開道具。鏡像需先奪得積木盃冠軍。'
              : '奪得積木盃冠軍後解鎖鏡像賽道與鏡像盃。計時賽可挑戰幽靈車。'}
          </p>
        </section>

        {/* Racer Selector Cards — showcases the 4 vibrant brick racer portraits cleanly */}
        <section className="mb-6">
          <h2 className="mb-3 text-sm font-bold tracking-widest">選擇車手</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {CHARACTERS.map((c) => {
              const unlocked = isKartUnlocked(progress, c.id);
              const active = c.id === charId;
              const rival = rivalForChar(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => onChar(c.id)}
                  aria-pressed={active}
                  className={`group relative flex flex-col overflow-hidden rounded-2xl border-2 text-left backdrop-blur-sm transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-55 ${
                    active
                      ? 'border-amber-400 bg-slate-800/95 shadow-[0_0_24px_rgba(251,191,36,0.28)] -translate-y-0.5'
                      : 'border-slate-700/80 bg-slate-900/85 hover:border-slate-400/80 hover:-translate-y-0.5'
                  }`}
                >
                  <div className="relative aspect-square w-full overflow-hidden bg-slate-950">
                    <img
                      src={`${import.meta.env.BASE_URL}portraits/${c.id}.jpg`}
                      alt=""
                      className={`h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-105 ${
                        unlocked ? '' : 'grayscale brightness-75'
                      }`}
                      draggable={false}
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-slate-950/85 via-slate-950/30 to-transparent"
                    />
                    {active && (
                      <span className="absolute right-2 top-2 rounded-full border border-amber-200/90 bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950 shadow">
                        出戰中
                      </span>
                    )}
                    {!unlocked && (
                      <span className="absolute inset-0 grid place-items-center bg-slate-950/35">
                        <span className="rounded-full border border-white/25 bg-slate-950/85 px-2.5 py-1 text-[11px] font-bold text-slate-200 shadow">
                          🔒 盃賽解鎖
                        </span>
                      </span>
                    )}
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-1"
                      style={{background: c.body}}
                    />
                  </div>
                  <div className="min-w-0 px-2.5 py-2.5 text-center">
                    <p className="truncate text-sm font-black text-white">
                      {unlocked ? c.name : '???'}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-300/80">
                      {unlocked ? rival.tagline : '完成積木盃解鎖'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Selected Kart & Racer Showcase */}
        <section className="mb-6 grid gap-4 rounded-2xl border border-slate-700/80 bg-slate-900/85 p-4 shadow-xl backdrop-blur-md sm:grid-cols-[auto_1fr] sm:items-center">
          <div className="relative flex items-center justify-center rounded-xl border border-white/10 bg-gradient-to-b from-slate-800/75 to-slate-950/90 p-2">
            <BrickPreview bricks={bricks} size={148} spin />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <span
                className="h-3.5 w-3.5 shrink-0 rounded-sm border border-white/30 shadow-sm"
                style={{background: character.body}}
                aria-hidden="true"
              />
              <p className="truncate text-lg font-black text-white">{character.name}</p>
            </div>
            <p className="mb-3 mt-0.5 text-sm text-slate-300/90">{character.blurb}</p>
            <div className="space-y-1.5">
              <StatBar label="極速" value={character.topSpeed} accent="from-amber-400 to-yellow-300" />
              <StatBar label="加速" value={character.accel} accent="from-sky-400 to-cyan-300" />
              <StatBar label="操控" value={character.grip} accent="from-emerald-400 to-teal-300" />
              <StatBar label="重量" value={character.weight} accent="from-rose-400 to-orange-300" />
            </div>
          </div>
        </section>

        {/* Track Selector Cards — crisp widescreen thumbnails with zero clipping/overflow */}
        {!grandPrix && (
          <section className="mb-6">
            <h2 className="mb-3 text-sm font-bold tracking-widest">選擇賽道</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              {TRACKS.map((t) => {
                const active = t.id === trackId;
                const best = bestTimes[bestLapKey(t.id, options, difficulty)];
                const hasGhost = Boolean(
                  progress.ghosts[options.mirror ? `${t.id}:tt:mir` : `${t.id}:tt`],
                );
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onTrack(t.id)}
                    aria-pressed={active}
                    className={`group flex flex-col overflow-hidden rounded-2xl border-2 text-left backdrop-blur-sm transition-all duration-200 ${
                      active
                        ? 'border-amber-400 bg-slate-800/95 shadow-[0_0_24px_rgba(251,191,36,0.24)] -translate-y-0.5'
                        : 'border-slate-700/80 bg-slate-900/85 hover:border-slate-400/80 hover:-translate-y-0.5'
                    }`}
                  >
                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-950">
                      {t.hasPhotoArt === false ? (
                        <div
                          className="relative flex h-full w-full items-center justify-center overflow-hidden"
                          style={{
                            background: `linear-gradient(135deg, ${t.theme.skyTop}, ${t.theme.skyBottom} 58%, ${t.theme.ground})`,
                          }}
                        >
                          <TrackPreview def={t} size={112} mirror={options.mirror} />
                          <span className="absolute left-2 top-2 rounded-md bg-slate-950/80 px-2 py-0.5 text-[10px] font-bold text-amber-300 backdrop-blur-sm">
                            {t.id === 'glacier-loop' ? '❄️ 冰面飄移' : '🌋 雙加速帶'}
                          </span>
                        </div>
                      ) : (
                        <img
                          src={`${import.meta.env.BASE_URL}tracks/${t.id}.jpg`}
                          alt=""
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          draggable={false}
                        />
                      )}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-slate-950/80 to-transparent"
                      />
                      {active && (
                        <span className="absolute right-2 top-2 rounded-full border border-amber-200/90 bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950 shadow">
                          已選擇
                        </span>
                      )}
                      {timeTrial && hasGhost && (
                        <span className="absolute bottom-2 right-2 rounded-md border border-sky-300/40 bg-slate-950/80 px-1.5 py-0.5 text-[10px] font-bold text-sky-300 backdrop-blur-sm">
                          👻 幽靈
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1 p-3">
                      <p className="truncate font-black text-white">
                        {t.name}
                        {options.mirror ? ' · 鏡像' : ''}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-slate-300/80">{t.subtitle}</p>
                      <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
                        <span className="shrink-0 text-amber-400" aria-label={`難度 ${t.difficulty} 顆星`}>
                          {'★'.repeat(t.difficulty)}
                          <span className="text-slate-600">{'★'.repeat(3 - t.difficulty)}</span>
                        </span>
                        {best ? (
                          <span className="truncate font-mono text-[11px] font-bold text-emerald-300">
                            最佳 {formatTime(best)}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {!storm && !timeTrial && (
          <section className="mb-8">
            <h2 className="mb-3 text-sm font-bold tracking-widest">難度</h2>
            <div className="flex gap-3">
              {DIFFICULTIES.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onDifficulty(d.id)}
                  aria-pressed={d.id === difficulty}
                  className={`flex-1 min-h-[44px] rounded-xl border-2 py-2 font-bold transition touch-manipulation ${
                    d.id === difficulty
                      ? 'border-amber-300 bg-gradient-to-b from-amber-300 to-amber-400 text-slate-950 shadow-[0_4px_16px_rgba(250,204,21,0.3)]'
                      : 'border-slate-700/80 bg-slate-900/85 text-slate-200 backdrop-blur-sm hover:border-slate-500'
                  }`}
                >
                  {d.name}
                </button>
              ))}
            </div>
          </section>
        )}

        <div className="mt-6 rounded-2xl border border-slate-700/75 bg-slate-900/75 p-4 text-sm text-slate-300 backdrop-blur-md">
          <p className="mb-2 font-bold text-amber-300">操作說明</p>
          <ul className="grid gap-1.5 sm:grid-cols-2">
            <li>← → 轉向</li>
            <li>↑ / Z 加速，↓ 煞車</li>
            <li>Shift 飄移（放開觸發藍 / 橘 / 紫電極速）</li>
            <li>貼前車後方可獲尾流加速</li>
            <li>{itemsOn ? '空白鍵 使用道具' : '本模式無道具'}</li>
            <li>P 暫停，M 靜音 · 手機用觸控鍵</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
