import { useEffect, useRef, useState } from 'react';
import { generateColor, looseRand } from '../colors.mjs';
import { calculateScore, calibrationHint, hueDelta } from '../score.mjs';
import type { Color } from '../types';
import { ColorSlider } from './ColorSlider';
import { Swatch } from './Swatch';

const neutral = { h: 180, s: 50, l: 50 };
const sliders = [
  { axis: 'h', label: '色相', max: 359, suffix: '°' },
  { axis: 's', label: '飽和度', max: 100, suffix: '%' },
  { axis: 'l', label: '明度', max: 100, suffix: '%' },
] as const;

export function ColorPractice({ target: originalTarget, guess, colorBlind, onClose }: {
  target: Color;
  guess: Color;
  colorBlind: boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [phase, setPhase] = useState<'adjust' | 'compare' | 'preview' | 'recall'>('adjust');
  const [target, setTarget] = useState(originalTarget);
  const [previous, setPrevious] = useState(guess);
  const [draft, setDraft] = useState(guess);
  const before = calculateScore(target, previous);
  const after = calculateScore(target, draft);
  const hint = calibrationHint(target, previous);
  const axis = hint.axis;
  const focusSlider = sliders.find(slider => slider.axis === axis);
  const axisError = (color: Color) => axis === 'h' ? hueDelta(target, color) : axis ? Math.abs(target[axis] - color[axis]) : 0;
  const title = { adjust: '重調這一色', compare: '重調前後', preview: '記住新目標', recall: '憑記憶調出目標色' }[phase];

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  useEffect(() => { heading.current?.focus(); }, [phase]);
  const gradients = {
    h: 'linear-gradient(to right, red, yellow, lime, cyan, blue, magenta, red)',
    s: `linear-gradient(to right, hsl(${draft.h} 0% ${draft.l}%), hsl(${draft.h} 100% ${draft.l}%))`,
    l: `linear-gradient(to right, black, hsl(${draft.h} ${draft.s}% 50%), white)`,
  };

  function newTarget() {
    setTarget(generateColor(looseRand, { lastHue: target.h }));
    setDraft(neutral);
    setPhase('preview');
  }

  return (
    <dialog ref={dialog} aria-labelledby="calibration-title" onCancel={onClose}
      className="practice-sheet fixed inset-0 m-auto w-[min(32rem,94vw)] max-h-[92dvh] overflow-y-auto rounded-2xl border border-[var(--color-line)] bg-[var(--color-ink)] text-[var(--color-paper)] p-5 sm:p-7 backdrop:bg-black/75">
      <div className="flex items-center justify-between gap-4 mb-4">
        <div>
          <h2 ref={heading} tabIndex={-1} id="calibration-title" className="brand-mark text-2xl outline-none">{title}</h2>
          <p className="text-xs text-[var(--color-muted)] mt-1">自由校色 · 練習分不列入紀錄</p>
        </div>
        <button type="button" className="btn-secondary" onClick={onClose}>返回回合</button>
      </div>
      {phase === 'preview' ? (
        <div className="space-y-4">
          <Swatch color={target} colorBlind={colorBlind} className="h-28 rounded-xl" label="新目標色" />
          <button type="button" className="btn-primary w-full" onClick={() => setPhase('recall')}>藏起色票，開始回想</button>
        </div>
      ) : phase === 'compare' ? (
        <div className="space-y-4">
          <div className="practice-triptych">
            {([['目標', target], ['調整前', previous], ['重調後', draft]] as const).map(([label, color]) => (
              <figure key={label}>
                <Swatch color={color} animate={false} colorBlind={colorBlind} className="h-16 rounded-lg" label={label} />
                <figcaption className="mt-1 text-xs">{label}</figcaption>
              </figure>
            ))}
          </div>
          <div className="practice-summary">
            <p className="font-semibold tabular-nums">色彩吻合度 {before} → {after} 分</p>
            <p>{after === before ? '分數持平' : after > before ? `提高 ${after - before} 分` : `降低 ${before - after} 分`}</p>
            {focusSlider && <p className="text-sm">{focusSlider.label}誤差 {axisError(previous)}{focusSlider.suffix} → {axisError(draft)}{focusSlider.suffix}</p>}
            <p className="text-sm">{calibrationHint(target, draft).text}</p>
          </div>
          <button type="button" className="btn-primary w-full" onClick={newTarget}>換一個新目標</button>
          <button type="button" className="btn-secondary w-full" onClick={() => { setPrevious(draft); setPhase('adjust'); }}>再調同一色</button>
        </div>
      ) : (
        <div className="space-y-4">
          {phase === 'adjust' && <p className="calibration-cue">{hint.text}</p>}
          <Swatch color={draft} animate={false} colorBlind={colorBlind} className="h-16 rounded-xl" label="本次調色" />
          {sliders.map(({ axis: channel, label, max, suffix }) => (
            <ColorSlider key={channel} label={label} min={0} max={max} suffix={suffix} gradient={gradients[channel]}
              value={draft[channel]} onChange={value => setDraft({ ...draft, [channel]: value })} />
          ))}
          <button type="button" className="btn-primary w-full" onClick={() => {
            if (phase === 'recall') {
              setPrevious(draft);
              setPhase('adjust');
            } else {
              setPhase('compare');
            }
          }}>{phase === 'recall' ? '檢視第一次調色' : '比較重調結果'}</button>
        </div>
      )}
    </dialog>
  );
}
