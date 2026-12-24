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

function StatBar({label, value}: {label: string; value: number}) {
  const pct = Math.max(6, Math.min(100, ((value - 0.8) / 0.5) * 100));
  return (
    <div className="flex items-center gap-2">
      <span className="w-10 shrink-0 text-[11px] text-slate-400">{label}</span>
      <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-700">
        <span className="block h-full rounded-full bg-amber-400" style={{width: `${pct}%`}} />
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
      className={`flex-1 min-h-[44px] rounded-xl border-2 py-2 text-sm font-bold transition touch-manipulation disabled:cursor-not-allowed disabled:opacity-40 ${
        active
          ? 'border-amber-400 bg-amber-400 text-slate-950'
          : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600'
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
  const track = TRACKS.find(t => t.id === trackId) ?? TRACKS[0];
  const courseName = grandPrix ? CUPS.find(c => c.id === cupId)?.name : track.name;
  const ghostCount = Object.keys(progress.ghosts).length;

  const stormStars = storm ? readStormBests(bestLapKey(trackId, options)).stars : 0;
  const modeBlurb = storm ? '細雨起跑，穿過暴雨，在夕陽下衝線。' : timeTrial
    ? '獨自刷新單圈 — 幽靈車挑戰最佳紀錄'
    : grandPrix
      ? '三場連跑積分稱霸，對手各有個性'
      : '飄移蓄力、尾流加速、道具攻防';

  return (
    <div
      className="kart-garage h-dvh w-full overflow-y-auto px-4 py-14 text-slate-100 bg-cover bg-center"
      style={{
        backgroundColor: '#020617',
        backgroundImage: [
          'linear-gradient(rgba(2,6,23,0.78), rgba(2,6,23,0.9))',
          `url(${import.meta.env.BASE_URL}menu-bg.jpg)`,
        ].join(', '),
      }}
    >
      {showHowTo && (
        <HowToOverlay itemsEnabled={itemsOn} onClose={() => {
          setShowHowTo(false);
          requestAnimationFrame(() => (helpOpener.current ?? startButton.current)?.focus({preventScroll: true}));
        }} />
      )}
      <div inert={showHowTo} className="mx-auto w-full max-w-4xl">
        <header
          className="kart-garage-hero"
          style={{
            backgroundImage:
              track.hasPhotoArt === false
                ? `linear-gradient(115deg, rgba(5,12,25,0.92) 10%, ${track.theme.skyTop}cc 55%, ${track.theme.curbA}88 100%)`
                : `linear-gradient(100deg,rgba(5,12,25,.98) 8%,rgba(5,12,25,.85) 46%,rgba(5,12,25,.2)),url(${import.meta.env.BASE_URL}tracks/${track.id}.jpg)`,
          }}
        >
          <img
            src="./title-logo.svg"
            alt="Brick Kart Racing"
            className="w-48 max-w-full sm:w-72"
          />
          <h1 className="mt-1 text-3xl font-black tracking-tight">
            <span className="text-amber-400">積木</span>賽車
          </h1>
          <p className="mt-2 text-sm text-slate-200">{modeBlurb}</p>
        </header>
        <div className="kart-launch">
          <div className="min-w-0">
            <p className="text-xs font-bold text-cyan-200">{storm ? '風暴單圈' : grandPrix ? '大獎賽' : timeTrial ? '計時賽' : '對戰賽'} · {character.name}</p>
            <p className="mt-1 text-base font-black leading-tight">{courseName}{options.mirror ? ' · 鏡像' : ''}</p>
          </div>
          <button type="button" ref={startButton} onClick={onStart} className="kart-start">
            {storm ? '挑戰風暴' : timeTrial ? '開始計時' : grandPrix ? '開始大獎賽' : '開始比賽'}
          </button>
        </div>
        <div className="storm-feature" data-active={storm}>
          <button type="button" onClick={() => onOptions({mode: storm ? 'versus' : 'storm'})} aria-pressed={storm}>
            <span><b>風暴單圈</b><small>單人計時賽 · 三段天候</small></span>
            <span>{storm ? '返回對戰' : '選擇輪胎 →'}</span>
          </button>
          {storm && <>
            <div role="group" aria-label="選擇輪胎">
              <ToggleChip active={options.tire !== 'slick'} label="雨胎 · 濕地穩定" onClick={() => onOptions({tire:'rain'})}/>
              <ToggleChip active={options.tire === 'slick'} label="競速胎 · 乾地更快" onClick={() => onOptions({tire:'slick'})}/>
            </div>
            <p>{stormStars > 0 && <b>本賽道最佳　{'★'.repeat(stormStars)}</b>}每段離開賽道少於 0.5 秒可得一星。選好輪胎後，按上方「挑戰風暴」起跑。</p>
          </>}
        </div>
        <div className="mb-5">
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={e => {helpOpener.current = e.currentTarget; setShowHowTo(true);}}
              className="min-h-[44px] rounded-xl border border-amber-400/30 bg-slate-900/70 px-4 py-2 text-xs font-bold text-amber-300 hover:bg-slate-800 touch-manipulation"
            >
              操作教學
            </button>
            <button id="kart-open-practice" type="button" onClick={onPractice} className="min-h-[44px] rounded-xl border border-cyan-400/40 bg-cyan-950/70 px-4 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-900">
              彎道飄移練習
            </button>
            {onOpenLore && (
              <button
                type="button"
                onClick={onOpenLore}
                className="min-h-[44px] rounded-xl border border-amber-400/40 bg-amber-950/60 px-4 py-2 text-xs font-bold text-amber-200 hover:bg-amber-900/60 touch-manipulation"
                aria-label="文化源流與玩法圖鑑"
              >
                文化圖鑑
              </button>
            )}
          </div>
          {(progress.cupsWon.length > 0 || ghostCount > 0) && (
            <p className="mt-2 text-[11px] text-slate-500">
              {progress.cupsWon.length > 0
                ? `已奪盃 ${progress.cupsWon.length} · `
                : ''}
              {ghostCount > 0 ? `幽靈紀錄 ${ghostCount} 條` : ''}
              {progress.racesFinished > 0 ? ` · 完賽 ${progress.racesFinished} 場` : ''}
            </p>
          )}
        </div>

        <section className="mb-6">
          <h2 className="mb-3 text-sm font-bold tracking-widest text-slate-400">賽事模式</h2>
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
            <h2 className="mb-3 text-sm font-bold tracking-widest text-slate-400">選擇盃賽</h2>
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
                    className={`rounded-2xl border-2 p-4 text-left transition disabled:cursor-not-allowed disabled:opacity-45 ${
                      active
                        ? 'border-amber-400 bg-slate-800 shadow-lg shadow-amber-500/10'
                        : 'border-slate-800 bg-slate-900 hover:border-slate-600'
                    }`}
                  >
                    <p className="font-bold">
                      {cup.name}
                      {!unlocked ? ' 🔒' : ''}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">{cup.blurb}</p>
                    <p className="mt-2 text-[11px] text-amber-400/90">
                      {cup.trackIds.length} 場 · 積分 15/12/10/8
                      {best ? ` · 最佳第 ${best} 名` : ''}
                    </p>
                  </button>
                );
              })}
            </div>
            <div className="mt-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <p className="mb-2 text-xs font-bold text-slate-400">本場對手個性</p>
              <ul className="grid gap-1 text-xs text-slate-400 sm:grid-cols-3">
                {CHARACTERS.filter((c) => c.id !== charId)
                  .slice(0, 3)
                  .map((c) => {
                    const rival = rivalForChar(c.id);
                    return (
                      <li key={c.id}>
                        <span className="font-bold text-slate-300">{c.name}</span>
                        <span className="text-slate-500"> — {rival.tagline}</span>
                      </li>
                    );
                  })}
              </ul>
            </div>
          </section>
        )}

        <section className="mb-6">
          <h2 className="mb-3 text-sm font-bold tracking-widest text-slate-400">變化規則</h2>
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
          <p className="mt-2 text-xs text-slate-500">
            {mirrorOk
              ? '計時賽有幽靈車；大獎賽固定開道具。鏡像需先奪得積木盃冠軍。'
              : '奪得積木盃冠軍後解鎖鏡像賽道與鏡像盃。計時賽可挑戰幽靈車。'}
          </p>
        </section>

        <section className="mb-6">
          <h2 className="mb-3 text-sm font-bold tracking-widest text-slate-400">選擇車手</h2>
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
                  className={`rounded-2xl border-2 p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-45 ${
                    active
                      ? 'border-amber-400 bg-slate-800 shadow-lg shadow-amber-500/10'
                      : 'border-slate-800 bg-slate-900 hover:border-slate-600'
                  }`}
                >
                  <div className="flex justify-center">
                    <img
                      src={`${import.meta.env.BASE_URL}portraits/${c.id}.jpg`}
                      alt=""
                      className={`h-[84px] w-[84px] rounded-xl object-cover border border-white/10 ${
                        unlocked ? '' : 'grayscale'
                      }`}
                      draggable={false}
                    />
                  </div>
                  <p className="mt-1 text-center text-sm font-bold">
                    {unlocked ? c.name : '???'}
                  </p>
                  {!unlocked && (
                    <p className="text-center text-[10px] text-slate-500">盃賽解鎖</p>
                  )}
                  {unlocked && (
                    <p className="text-center text-[10px] text-slate-500">{rival.tagline}</p>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        <section className="mb-6 grid gap-4 rounded-2xl border border-slate-800 bg-slate-900 p-4 sm:grid-cols-[auto_1fr] sm:items-center">
          <div className="flex justify-center">
            <BrickPreview bricks={bricks} size={150} spin />
          </div>
          <div>
            <p className="text-lg font-bold">{character.name}</p>
            <p className="mb-3 text-sm text-slate-400">{character.blurb}</p>
            <div className="space-y-1.5">
              <StatBar label="極速" value={character.topSpeed} />
              <StatBar label="加速" value={character.accel} />
              <StatBar label="操控" value={character.grip} />
              <StatBar label="重量" value={character.weight} />
            </div>
          </div>
        </section>

        {!grandPrix && (
          <section className="mb-6">
            <h2 className="mb-3 text-sm font-bold tracking-widest text-slate-400">選擇賽道</h2>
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
                    className={`rounded-2xl border-2 p-3 text-left transition ${
                      active
                        ? 'border-amber-400 bg-slate-800 shadow-lg shadow-amber-500/10'
                        : 'border-slate-800 bg-slate-900 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex justify-center overflow-hidden rounded-xl">
                      {t.hasPhotoArt === false ? (
                        <div
                          className="relative flex h-[116px] w-full items-center justify-center overflow-hidden rounded-xl border border-white/10"
                          style={{
                            background: `linear-gradient(135deg, ${t.theme.skyTop}, ${t.theme.skyBottom} 58%, ${t.theme.ground})`,
                          }}
                        >
                          <TrackPreview def={t} size={108} mirror={options.mirror} />
                          <span className="absolute right-2 top-2 rounded-md bg-slate-950/75 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                            {t.id === 'glacier-loop' ? '❄️ 冰面飄移' : '🌋 雙加速帶'}
                          </span>
                        </div>
                      ) : (
                        <img
                          src={`${import.meta.env.BASE_URL}tracks/${t.id}.jpg`}
                          alt=""
                          className="h-[116px] w-full object-cover"
                          draggable={false}
                        />
                      )}
                    </div>
                    <p className="mt-1 font-bold">
                      {t.name}
                      {options.mirror ? ' · 鏡像' : ''}
                    </p>
                    <p className="text-xs text-slate-400">{t.subtitle}</p>
                    <p className="mt-1 text-xs text-amber-400">
                      {'★'.repeat(t.difficulty)}
                      <span className="text-slate-600">{'★'.repeat(3 - t.difficulty)}</span>
                      {best ? (
                        <span className="ml-2 text-slate-400">最佳 {formatTime(best)}</span>
                      ) : null}
                      {timeTrial && hasGhost ? (
                        <span className="ml-2 text-sky-400">幽靈</span>
                      ) : null}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {!storm && !timeTrial && (
          <section className="mb-8">
            <h2 className="mb-3 text-sm font-bold tracking-widest text-slate-400">難度</h2>
            <div className="flex gap-3">
              {DIFFICULTIES.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onDifficulty(d.id)}
                  aria-pressed={d.id === difficulty}
                  className={`flex-1 min-h-[44px] rounded-xl border-2 py-2 font-bold transition touch-manipulation ${
                    d.id === difficulty
                      ? 'border-amber-400 bg-amber-400 text-slate-950'
                      : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {d.name}
                </button>
              ))}
            </div>
          </section>
        )}

        <div className="mt-6 rounded-2xl border border-slate-800 bg-slate-900/60 p-4 text-sm text-slate-400">
          <p className="mb-2 font-bold text-slate-300">操作說明</p>
          <ul className="grid gap-1 sm:grid-cols-2">
            <li>← → 轉向</li>
            <li>↑ / Z 加速，↓ 煞車</li>
            <li>Shift 飄移（放開觸發小噴射）</li>
            <li>貼前車後方可獲尾流加速</li>
            <li>{itemsOn ? '空白鍵 使用道具' : '本模式無道具'}</li>
            <li>P 暫停，M 靜音 · 手機用觸控鍵</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
