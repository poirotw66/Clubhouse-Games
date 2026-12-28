/**
 * Pro badminton racket progression, visual specs, and storage helpers.
 */

export const RACKET_STORAGE_KEY = 'clubhouse:block-the-smash-racket-v1';

/**
 * @typedef {'zephyr' | 'aegis' | 'thunder' | 'eclipse'} RacketId
 */

/**
 * @typedef {object} RacketDef
 * @property {RacketId} id
 * @property {string} name
 * @property {string} perk
 * @property {string} unlockHint
 * @property {number} frameHex
 * @property {number} accentHex
 * @property {number} emissiveHex
 * @property {string} sweetSpotCss
 * @property {number} trailHex
 * @property {number} particleHex
 * @property {number} sweetSpotVisScale
 * @property {number} counterSpeedMul
 * @property {number} scoreBonusMul
 */

/**
 * @typedef {object} RacketStatsLike
 * @property {number} [careerPerfects]
 * @property {number} [careerCounters]
 * @property {Record<string, number>} [versusWins]
 */

/**
 * @typedef {{ getItem(key: string): string | null, setItem(key: string, value: string): void }} StorageLike
 */

/** @type {readonly RacketDef[]} */
export const RACKETS = Object.freeze([
  Object.freeze({
    id: 'zephyr',
    name: '疾風・碳纖',
    perk: '均衡操控・標準甜區',
    unlockHint: '初始配備',
    frameHex: 0x162438,
    accentHex: 0x00e5ff,
    emissiveHex: 0x005c70,
    sweetSpotCss: 'rgba(0, 255, 170, 0.72)',
    trailHex: 0x00e5ff,
    particleHex: 0xe6fff5,
    sweetSpotVisScale: 1.0,
    counterSpeedMul: 1.0,
    scoreBonusMul: 1.0,
  }),
  Object.freeze({
    id: 'aegis',
    name: '鐵壁・大甜區',
    perk: '甜區光環 +15%・護手穩防',
    unlockHint: '生涯累計 20 次完美解鎖',
    frameHex: 0x11352b,
    accentHex: 0x34d399,
    emissiveHex: 0x065f46,
    sweetSpotCss: 'rgba(52, 211, 153, 0.85)',
    trailHex: 0x34d399,
    particleHex: 0xa7f3d0,
    sweetSpotVisScale: 1.15,
    counterSpeedMul: 1.0,
    scoreBonusMul: 1.0,
  }),
  Object.freeze({
    id: 'thunder',
    name: '雷鳴・重砲',
    perk: '烈焰回殺加速 +18%・高能拖尾',
    unlockHint: '生涯累計 15 次完美回殺解鎖',
    frameHex: 0x2b1218,
    accentHex: 0xff4d6d,
    emissiveHex: 0x9f1239,
    sweetSpotCss: 'rgba(255, 120, 90, 0.82)',
    trailHex: 0xff5533,
    particleHex: 0xffb703,
    sweetSpotVisScale: 1.0,
    counterSpeedMul: 1.18,
    scoreBonusMul: 1.05,
  }),
  Object.freeze({
    id: 'eclipse',
    name: '星蝕・羽王金拍',
    perk: '黑金傳奇・金色羽爆・全能增幅',
    unlockHint: '於對戰階梯擊敗「羽球魔王」解鎖',
    frameHex: 0x121216,
    accentHex: 0xfbbf24,
    emissiveHex: 0x92400e,
    sweetSpotCss: 'rgba(251, 191, 36, 0.88)',
    trailHex: 0xfde047,
    particleHex: 0xfef08a,
    sweetSpotVisScale: 1.08,
    counterSpeedMul: 1.15,
    scoreBonusMul: 1.08,
  }),
]);

/**
 * Look up a racket definition by ID, falling back to the starter racket (`zephyr`).
 * @param {string | null | undefined} id
 * @returns {RacketDef}
 */
export function getRacket(id) {
  if (typeof id === 'string') {
    const found = RACKETS.find((r) => r.id === id);
    if (found) return found;
  }
  return RACKETS[0];
}

/**
 * Check whether the given racket is unlocked under the player's career stats.
 * @param {RacketStatsLike | null | undefined} stats
 * @param {RacketDef | string | null | undefined} racket
 * @returns {boolean}
 */
export function isRacketUnlocked(stats, racket) {
  const def = typeof racket === 'string' ? getRacket(racket) : racket;
  if (!def) return false;
  const s = stats ?? {};
  switch (def.id) {
    case 'zephyr':
      return true;
    case 'aegis':
      return (s.careerPerfects ?? 0) >= 20;
    case 'thunder':
      return (s.careerCounters ?? 0) >= 15;
    case 'eclipse':
      return (s.versusWins?.king ?? 0) >= 1;
    default:
      return false;
  }
}

/**
 * Format a compact Traditional Chinese unlock progress label for a racket.
 * @param {RacketStatsLike | null | undefined} stats
 * @param {RacketDef | string | null | undefined} racket
 * @returns {string}
 */
export function racketProgressText(stats, racket) {
  const def = typeof racket === 'string' ? getRacket(racket) : racket;
  if (!def) return '';
  if (isRacketUnlocked(stats, def)) return '已裝備可用';
  const s = stats ?? {};
  switch (def.id) {
    case 'aegis': {
      const n = Math.min(20, Math.max(0, Math.floor(Number(s.careerPerfects) || 0)));
      return `${n}/20 完美`;
    }
    case 'thunder': {
      const n = Math.min(15, Math.max(0, Math.floor(Number(s.careerCounters) || 0)));
      return `${n}/15 回殺`;
    }
    case 'eclipse':
      return '未擊敗羽球魔王';
    default:
      return def.unlockHint;
  }
}

/**
 * Load the persisted racket ID, validating unlock eligibility and falling back to `'zephyr'`.
 * @param {StorageLike | null | undefined} storage
 * @param {RacketStatsLike | null | undefined} stats
 * @returns {RacketId}
 */
export function loadSelectedRacket(storage, stats) {
  if (!storage) return RACKETS[0].id;
  try {
    const saved = storage.getItem(RACKET_STORAGE_KEY);
    if (saved) {
      const candidate = getRacket(saved);
      if (isRacketUnlocked(stats, candidate)) {
        return candidate.id;
      }
    }
  } catch {
    /* private mode or storage unavailable */
  }
  return RACKETS[0].id;
}

/**
 * Persist the selected racket ID safely to storage.
 * @param {StorageLike | null | undefined} storage
 * @param {string | null | undefined} id
 * @returns {void}
 */
export function saveSelectedRacket(storage, id) {
  if (!storage) return;
  try {
    const def = getRacket(id);
    storage.setItem(RACKET_STORAGE_KEY, def.id);
  } catch {
    /* private mode or storage unavailable */
  }
}
