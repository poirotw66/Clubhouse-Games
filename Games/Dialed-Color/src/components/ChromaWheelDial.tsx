import type { PointerEvent } from 'react';
import type { Color } from '../types';
import { colorToCss, huePatternId } from '../colors.mjs';
import { ColorSlider } from './ColorSlider';

const anchors = ['紅', '黃', '綠', '青', '藍', '紫'];
const channels = [
  { axis: 'h', label: '色相', max: 360, unit: '°' },
  { axis: 's', label: '飽和度', max: 100, unit: '%' },
  { axis: 'l', label: '明度', max: 100, unit: '%' },
] as const;

export function ChromaWheelDial({ color, targetColor, showTarget, colorBlind, onChange, activeSlider, onSelectSlider }: {
  color: Color;
  targetColor?: Color;
  showTarget?: boolean;
  colorBlind?: boolean;
  onChange: (color: Color) => void;
  activeSlider: keyof Color;
  onSelectSlider: (slider: keyof Color) => void;
}) {
  const shown = showTarget && targetColor ? targetColor : color;
  const angle = color.h * Math.PI / 180;
  const gradients = {
    h: 'linear-gradient(to right, red, yellow, lime, cyan, blue, magenta, red)',
    s: `linear-gradient(to right, hsl(${color.h} 0% ${color.l}%), hsl(${color.h} 100% ${color.l}%))`,
    l: `linear-gradient(to right, black, hsl(${color.h} ${color.s}% 50%), white)`,
  };
  function setAxis(axis: keyof Color, value: number) {
    onSelectSlider(axis);
    onChange({ ...color, [axis]: value });
  }
  function turnWheel(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const dx = event.clientX - box.left - box.width / 2;
    const dy = event.clientY - box.top - box.height / 2;
    if (Math.hypot(dx, dy) < box.width * 0.12) return;
    setAxis('h', (360 + Math.round(Math.atan2(dx, -dy) * 180 / Math.PI)) % 360);
  }
  return (
    <div className="color-console">
      <div className="dial-overview">
        <div className="hue-wheel" onPointerDown={event => {
          event.currentTarget.setPointerCapture(event.pointerId);
          turnWheel(event);
        }} onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) turnWheel(event); }}>
          <div className="dial-sample" style={{ backgroundColor: colorToCss(shown) }}>
            {colorBlind && <span aria-hidden className={`cb-pattern cb-pattern-${huePatternId(shown.h)}`} />}
          </div>
          <span className="dial-pointer" style={{ left: `${50 + 46 * Math.sin(angle)}%`, top: `${50 - 46 * Math.cos(angle)}%` }} />
        </div>
        <div className="dial-palette">
          <p className="font-semibold">{showTarget ? '透視中的目標色' : '你的猜色'}</p>
          <p className="text-xs font-mono text-[var(--color-muted)] tabular-nums">{showTarget ? '透視結束後繼續調色' : `H${color.h}° S${color.s}% L${color.l}%`}</p>
          <div className="anchor-colors" role="group" aria-label="快速選色">
            {anchors.map((label, i) => (
              <button type="button" key={label} onClick={() => setAxis('h', i * 60)}
                aria-label={`選擇${label}色色相`} aria-pressed={color.h % 360 === i * 60}>
                <span style={{ backgroundColor: `hsl(${i * 60} 80% 55%)` }} />{label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="precision-controls" role="group" aria-label="調整猜色">
        {channels.map(({ axis, label, max, unit }) => (
          <div key={axis} onFocus={() => onSelectSlider(axis)}>
            <ColorSlider label={label} min={0} max={max} value={color[axis]} suffix={unit}
              onChange={value => setAxis(axis, value)} gradient={gradients[axis]} />
          </div>
        ))}
        <details className="precision-steps">
          <summary>逐格微調</summary>
          <div className="stepper-grid">
            {channels.map(({ axis, label, unit }) => (
              <div key={axis} className="stepper-row" aria-label={label} role="group">
                <span>{label}</span>
                {[-10, -1, 1, 10].map(delta => (
                  <button key={delta} type="button" aria-label={`${label}${delta > 0 ? '增加' : '減少'}${Math.abs(delta)}${unit}`}
                    onClick={() => setAxis(axis, axis === 'h' ? (color.h + delta + 360) % 360 : Math.max(0, Math.min(100, color[axis] + delta)))}>
                    {delta > 0 ? '+' : ''}{delta}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </details>
        <p className="sr-only">鍵盤目前調整{channels.find(channel => channel.axis === activeSlider)?.label}</p>
      </div>
    </div>
  );
}
