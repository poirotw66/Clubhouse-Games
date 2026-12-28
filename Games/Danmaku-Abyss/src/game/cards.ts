/**
 * Spell cards and midway patterns. Every entry here is data: a list of emitter
 * parameter sets. Nothing in this file contains behaviour, and adding a new
 * pattern never means touching engine.ts — which is the whole reason the pool
 * can be this size.
 *
 * Difficulty is NOT authored per stage. Each card is written once at its
 * natural shape and the engine's `intensity` scalar tightens it: more bullets,
 * shorter gaps, faster, and odd fixed sprays start tracking the player. So a
 * stage-1 card met again at stage 5 is the same idea turned vicious.
 *
 * Each boss's final card also carries PHASES: emitters that switch on as its HP
 * falls. Without them a card is a loop — whatever it opens with is what it does
 * for its whole timer, and the only thing that changes is your patience. With
 * them, breaking a threshold is what makes the fight worse, so pushing damage
 * becomes a decision instead of a formality. Note that some emitters moved from
 * the base set INTO a phase rather than being added on top: the last two cards
 * already ran three emitters at once from the opening second, which was
 * pressure without shape.
 *
 * The first draft of this file broke that rule while claiming it: stage-1 rings
 * were authored at 10-14 bullets and stage-5 rings at 24-26, so hand-written
 * escalation multiplied the scalar's escalation. The balance harness measured
 * the result as a wall rather than a curve — survival ran 100/100/88/88/13%
 * across the five stages while peak bullets on screen jumped 720 to 1701 on the
 * last one. Counts are now kept in a similar band across every boss; cards
 * differ by SHAPE (waveform, aim, rotation, timing), and the scalar alone
 * supplies the escalation.
 */
import type { Emitter, SpellCard } from './constants';

/** A field-spanning wall with a walking gap. Escalates by closing the gap, not by adding bullets. */
function wall(e: Partial<Emitter>): Emitter {
  return em({ pattern: 'wall', count: 14, gap: 3, speed: 105, interval: 2.2, lifetime: 9, bulletR: 5, ...e });
}

function em(e: Partial<Emitter>): Emitter {
  return {
    count: 8,
    spread: Math.PI * 2,
    speed: 90,
    angularVel: 0,
    aim: 'fixed',
    waveform: 'linear',
    interval: 0.9,
    delay: 0,
    lifetime: 9,
    bulletR: 4,
    hue: 200,
    ...e,
  };
}

// ── Midway patterns ──────────────────────────────────────────────────────────

const MIDWAY: Emitter[][] = [
  [em({ count: 3, spread: 0.7, speed: 130, aim: 'aimed', interval: 1.4, hue: 190 })],
  [em({ count: 6, spread: Math.PI * 2, speed: 80, interval: 1.7, hue: 280 })],
  [em({ count: 2, spread: 0.28, speed: 165, aim: 'aimed', interval: 1.1, hue: 20, bulletR: 3.4 })],
  [em({ count: 5, spread: 1.5, speed: 105, waveform: 'accel', interval: 1.6, hue: 320 })],
  [em({ count: 7, spread: Math.PI * 2, speed: 95, angularVel: 2.1, aim: 'rotating', interval: 0.8, hue: 160 })],
  [em({ count: 4, spread: 1.1, speed: 120, waveform: 'reverse', interval: 1.8, hue: 45, lifetime: 7 })],
  // Taught in the midway, alone and slow, before any boss combines it with a
  // ring. A mechanic first met inside a dense pattern reads as unfair rather
  // than as a rule.
  [wall({ speed: 88, interval: 2.8, gap: 4, hue: 210 })],
];

export function midwayCardFor(stage: number, salt: number): SpellCard {
  const emitters = MIDWAY[(stage + salt) % MIDWAY.length];
  return {
    id: `midway-${(stage + salt) % MIDWAY.length}`,
    name: '道中',
    timeLimit: 999,
    hp: 26 + stage * 14,
    emitters,
  };
}

// ── Bosses ───────────────────────────────────────────────────────────────────

export type BossId = 'lantern' | 'tide' | 'frost' | 'ash' | 'abyss';

export interface Boss {
  id: BossId;
  stage: number;
  name: string;
  title: string;
  quote: string;
  accentHue: number;
  accentHex: string;
  stageBg: readonly [string, string, string, string];
  cards: SpellCard[];
}

function card(id: string, name: string, hp: number, timeLimit: number, emitters: Emitter[]): SpellCard {
  return { id, name, hp, timeLimit, emitters };
}

const BOSSES: Boss[] = [
  {
    id: 'lantern',
    stage: 1,
    name: '燈守',
    title: '深海司燈・巡夜構造體',
    quote: '「無光之海不容迷途者——在殘照熄滅前，證明你的航跡。」',
    accentHue: 38,
    accentHex: '#fbbf24',
    stageBg: ['#040510', '#0c0b22', '#171230', '#24172b'],
    cards: [
      card('lamp-1', '燈符「環巡」', 900, 30, [
        em({ count: 10, spread: Math.PI * 2, speed: 82, angularVel: 1.4, aim: 'rotating', interval: 0.55, hue: 195 }),
        em({ count: 3, spread: 0.5, speed: 140, aim: 'aimed', interval: 1.6, delay: 3, hue: 40 }),
      ]),
      card('lamp-2', '灯符「夜盲」', 1200, 34, [
        em({ count: 14, spread: Math.PI * 2, speed: 70, waveform: 'spiral', angularVel: 0.9, interval: 0.7, hue: 265 }),
        em({ count: 5, spread: 1.2, speed: 120, aim: 'aimed', interval: 1.3, delay: 2, hue: 190 }),
      ]),
      // Stage 1 used to stop at two cards while every other stage had three,
      // which made the opening stage noticeably shorter than the rest for no
      // designed reason.
      {
        ...card('lamp-3', '灼符「殘照」', 1450, 36, [
          em({ count: 11, spread: Math.PI * 2, speed: 86, angularVel: 1.9, aim: 'rotating', interval: 0.6, hue: 35 }),
          em({ count: 4, spread: 0.7, speed: 145, aim: 'aimed', interval: 1.2, delay: 2.5, hue: 200 }),
        ]),
        phases: [{ belowHpFrac: 0.5, emitters: [em({ count: 6, spread: 1.4, speed: 118, waveform: 'accel', interval: 1.1, hue: 320 })] }],
      },
      // Beacon + walking gap: teach reading a safe lane under a slow rotating ring.
      {
        ...card('lamp-4', '灯符「導標」', 1350, 34, [
          em({ count: 10, spread: Math.PI * 2, speed: 78, angularVel: 1.2, aim: 'rotating', interval: 0.65, hue: 200 }),
          wall({ speed: 92, interval: 2.6, gap: 4, hue: 45 }),
        ]),
        phases: [
          {
            belowHpFrac: 0.45,
            emitters: [em({ count: 4, spread: 0.55, speed: 155, aim: 'aimed', interval: 1.15, hue: 30, bulletR: 3.3 })],
          },
        ],
      },
    ],
  },
  {
    id: 'tide',
    stage: 2,
    name: '潮鳴',
    title: '深淵潮汐・蒼穹巨鱝',
    quote: '「聽見暗流的低吟了嗎？每一次退潮，都只為將你拉入更深之處。」',
    accentHue: 202,
    accentHex: '#38bdf8',
    stageBg: ['#030816', '#06132b', '#0a1c3d', '#102448'],
    cards: [
      card('tide-1', '潮符「引汐」', 1100, 30, [
        em({ count: 9, spread: 2.4, speed: 100, waveform: 'reverse', interval: 1.1, hue: 200, lifetime: 8 }),
        em({ count: 4, spread: 0.8, speed: 150, aim: 'aimed', interval: 1.5, delay: 2.5, hue: 320 }),
      ]),
      card('tide-2', '波符「碎浪」', 1400, 34, [
        em({ count: 12, spread: Math.PI * 2, speed: 88, angularVel: -1.8, aim: 'rotating', interval: 0.5, hue: 170 }),
        em({ count: 6, spread: 1.6, speed: 110, waveform: 'accel', interval: 1.4, delay: 3, hue: 30 }),
      ]),
      {
        ...card('tide-3', '深符「暗流」', 1700, 38, [
          em({ count: 13, spread: Math.PI * 2, speed: 76, waveform: 'spiral', angularVel: 1.3, interval: 0.62, hue: 245 }),
          em({ count: 3, spread: 0.34, speed: 185, aim: 'aimed', interval: 0.95, delay: 1.5, hue: 15, bulletR: 3.2 }),
        ]),
        phases: [
          { belowHpFrac: 0.6, emitters: [em({ count: 7, spread: 2.0, speed: 104, waveform: 'reverse', interval: 1.3, hue: 190 })] },
          { belowHpFrac: 0.3, emitters: [em({ count: 9, spread: Math.PI * 2, speed: 92, angularVel: -2.2, aim: 'rotating', interval: 0.8, hue: 330 })] },
        ],
      },
      // Cross-current: reverse spray intersecting a slow spiral — read both clocks.
      {
        ...card('tide-4', '潮符「交錯」', 1600, 36, [
          em({ count: 10, spread: 2.2, speed: 108, waveform: 'reverse', interval: 1.15, hue: 185, lifetime: 8 }),
          em({ count: 11, spread: Math.PI * 2, speed: 80, waveform: 'spiral', angularVel: 1.1, interval: 0.7, hue: 220 }),
        ]),
        phases: [
          {
            belowHpFrac: 0.4,
            emitters: [em({ count: 5, spread: 0.7, speed: 165, aim: 'aimed', interval: 1.0, hue: 320, bulletR: 3.3 })],
          },
        ],
      },
    ],
  },
  {
    id: 'frost',
    stage: 3,
    name: '刃霜',
    title: '六翼晶霜・零度熾天使',
    quote: '「時間與彈雨一同凝固——能在雙弦之間起舞者，方有資格前進。」',
    accentHue: 215,
    accentHex: '#bae6fd',
    stageBg: ['#050816', '#0c112a', '#15193d', '#221b4a'],
    cards: [
      card('frost-1', '霜符「銀線」', 1500, 32, [
        em({ count: 7, spread: 0.9, speed: 155, aim: 'aimed', interval: 1.0, hue: 185, bulletR: 3.4 }),
        em({ count: 11, spread: Math.PI * 2, speed: 84, angularVel: 2.4, aim: 'rotating', interval: 0.58, hue: 300 }),
      ]),
      card('frost-2', '刃符「割雪」', 1800, 36, [
        em({ count: 13, spread: Math.PI * 2, speed: 92, waveform: 'spiral', angularVel: -1.6, interval: 0.52, hue: 210 }),
        em({ count: 5, spread: 1.0, speed: 135, waveform: 'reverse', interval: 1.25, delay: 2, hue: 50 }),
      ]),
      {
        ...card('frost-3', '凍符「靜止的雨」', 1800, 36, [
          em({ count: 12, spread: Math.PI * 2, speed: 66, waveform: 'reverse', interval: 1.6, hue: 195, lifetime: 8 }),
          em({ count: 3, spread: 0.65, speed: 150, aim: 'aimed', interval: 1.15, delay: 1, hue: 350 }),
        ]),
        phases: [
          { belowHpFrac: 0.55, emitters: [wall({ speed: 88, interval: 2.6, gap: 4, hue: 195 })] },
          { belowHpFrac: 0.25, emitters: [em({ count: 3, spread: 0.7, speed: 140, aim: 'aimed', interval: 1.25, hue: 20, bulletR: 3.0 })] },
        ],
      },
      // New pattern: twin counter-rotating rings that force a weave, not a hold.
      {
        ...card('frost-4', '霜符「雙弦」', 2000, 38, [
          em({ count: 11, spread: Math.PI * 2, speed: 90, angularVel: 2.6, aim: 'rotating', interval: 0.55, hue: 185 }),
          em({ count: 11, spread: Math.PI * 2, speed: 90, angularVel: -2.6, aim: 'rotating', interval: 0.55, delay: 0.28, hue: 310 }),
        ]),
        phases: [
          {
            belowHpFrac: 0.45,
            emitters: [em({ count: 4, spread: 0.55, speed: 170, aim: 'aimed', interval: 1.05, hue: 40, bulletR: 3.3 })],
          },
        ],
      },
    ],
  },
  {
    id: 'ash',
    stage: 4,
    name: '燼裔',
    title: '熔核燼凰・焦土要塞',
    quote: '「灰燼永不冷卻！在烈焰綻放的瞬間，退縮即是焚滅！」',
    accentHue: 18,
    accentHex: '#f97316',
    stageBg: ['#0b0408', '#1a0910', '#290d16', '#381415'],
    cards: [
      card('ember-1', '燼符「餘火」', 1900, 32, [
        em({ count: 13, spread: Math.PI * 2, speed: 96, waveform: 'accel', interval: 0.75, hue: 20 }),
        em({ count: 6, spread: 1.3, speed: 130, aim: 'aimed', interval: 1.15, delay: 2, hue: 45 }),
      ]),
      card('ember-2', '炎符「捲舌」', 2200, 36, [
        em({ count: 13, spread: Math.PI * 2, speed: 88, angularVel: 3.0, aim: 'rotating', interval: 0.45, hue: 12 }),
        em({ count: 8, spread: 2.0, speed: 105, waveform: 'spiral', angularVel: 1.1, interval: 0.9, delay: 2.5, hue: 300 }),
      ]),
      {
        ...card('ember-3', '滅符「回燒」', 2600, 40, [
          em({ count: 10, spread: 1.8, speed: 145, waveform: 'reverse', interval: 0.95, hue: 35, lifetime: 9 }),
          em({ count: 12, spread: Math.PI * 2, speed: 78, waveform: 'spiral', angularVel: -2.0, interval: 0.6, delay: 1.5, hue: 265 }),
        ]),
        phases: [
          { belowHpFrac: 0.5, emitters: [wall({ speed: 108, interval: 2.1, gap: 3, hue: 35 })] },
          { belowHpFrac: 0.2, emitters: [em({ count: 8, spread: Math.PI * 2, speed: 100, angularVel: 3.2, aim: 'rotating', interval: 0.55, hue: 45 })] },
        ],
      },
      // Ember bloom: accel ring that opens soft then snaps — punish standing still.
      {
        ...card('ember-4', '燼符「花開」', 2400, 38, [
          em({ count: 12, spread: Math.PI * 2, speed: 70, waveform: 'accel', interval: 0.85, hue: 18 }),
          em({ count: 6, spread: 1.4, speed: 125, aim: 'aimed', interval: 1.2, delay: 1.8, hue: 40 }),
        ]),
        phases: [
          {
            belowHpFrac: 0.5,
            emitters: [
              em({ count: 10, spread: Math.PI * 2, speed: 95, angularVel: 2.8, aim: 'rotating', interval: 0.55, hue: 8 }),
            ],
          },
          {
            belowHpFrac: 0.22,
            emitters: [wall({ speed: 112, interval: 2.0, gap: 3, hue: 25 })],
          },
        ],
      },
    ],
  },
  {
    id: 'abyss',
    stage: 5,
    name: '深淵',
    title: '星蝕奇點・終末司空',
    quote: '「當你凝視星蝕奇點——深淵亦在凝視你的核心。」',
    accentHue: 288,
    accentHex: '#e879f9',
    stageBg: ['#05020e', '#110626', '#1e0a3c', '#2c0d48'],
    cards: [
      card('abyss-1', '淵符「無底」', 2400, 34, [
        em({ count: 13, spread: Math.PI * 2, speed: 82, waveform: 'spiral', angularVel: 1.5, interval: 0.5, hue: 250 }),
        em({ count: 5, spread: 0.9, speed: 165, aim: 'aimed', interval: 1.0, delay: 2, hue: 190 }),
      ]),
      card('abyss-2', '闇符「不返」', 2800, 38, [
        em({ count: 14, spread: 2.6, speed: 120, waveform: 'reverse', interval: 0.85, hue: 275, lifetime: 9 }),
        em({ count: 12, spread: Math.PI * 2, speed: 92, angularVel: -2.6, aim: 'rotating', interval: 0.48, hue: 210 }),
      ]),
      {
        ...card('abyss-3', '終符「深淵回望」', 3400, 45, [
          em({ count: 14, spread: Math.PI * 2, speed: 86, waveform: 'spiral', angularVel: 2.2, interval: 0.45, hue: 265 }),
          em({ count: 8, spread: 2.2, speed: 128, waveform: 'accel', interval: 0.8, delay: 2, hue: 320 }),
        ]),
        phases: [
          { belowHpFrac: 0.66, emitters: [em({ count: 4, spread: 0.42, speed: 195, aim: 'aimed', interval: 0.7, hue: 0, bulletR: 3.2 })] },
          {
            belowHpFrac: 0.33,
            emitters: [
              em({ count: 9, spread: Math.PI * 2, speed: 96, angularVel: -2.8, aim: 'rotating', interval: 0.6, hue: 175 }),
              wall({ speed: 118, interval: 1.9, gap: 3, hue: 265 }),
            ],
          },
        ],
      },
      // New pattern: walking walls + ring + reverse spray — deny lanes, then punish the dodge.
      // Density kept in the same band as sibling abyss cards so stage-average pressure
      // (used by the balance self-check) does not dilute when the card is added.
      {
        ...card('abyss-4', '淵符「裂壁」', 3000, 42, [
          wall({ speed: 108, interval: 1.7, gap: 3, hue: 255 }),
          em({ count: 12, spread: Math.PI * 2, speed: 90, angularVel: 2.4, aim: 'rotating', interval: 0.5, hue: 270 }),
          em({ count: 8, spread: 2.0, speed: 120, waveform: 'reverse', interval: 0.95, delay: 1.0, hue: 290, lifetime: 8 }),
        ]),
        phases: [
          {
            belowHpFrac: 0.5,
            emitters: [
              wall({ speed: 118, interval: 1.6, gap: 3, hue: 210 }),
              em({ count: 5, spread: 0.7, speed: 180, aim: 'aimed', interval: 0.9, hue: 15, bulletR: 3.2 }),
            ],
          },
        ],
      },
    ],
  },
];

export function bossFor(stage: number): Boss {
  return BOSSES[Math.min(BOSSES.length - 1, Math.max(0, stage - 1))];
}

export const ALL_BOSSES = BOSSES;

/** Every authored spell card, for the self-check's coverage assertions. */
export function allCards(): SpellCard[] {
  return BOSSES.flatMap((b) => b.cards);
}
