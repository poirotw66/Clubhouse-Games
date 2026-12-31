import { playTone } from '@clubhouse/shared/synthAudio';
import type { ScoreBreakdown } from './tetrisLogic';

/**
 * Pentatonic / diatonic musical scale frequencies in Hz:
 * C4, D4, E4, G4, A4, C5, D5, E5
 */
export const PENTATONIC_SCALE = [
  261.63, // C4
  293.66, // D4
  329.63, // E4
  392.00, // G4
  440.00, // A4
  523.25, // C5
  587.33, // D5
  659.25, // E5
] as const;

/**
 * Map combo (1–8) to pentatonic pitch frequency.
 * Combo <= 1 maps to C4 (index 0).
 * Combo 8+ clamps to E5 (index 7).
 */
export function getPentatonicPitch(combo: number): number {
  const count = Math.max(1, Math.floor(combo));
  const noteIndex = Math.min(PENTATONIC_SCALE.length - 1, count - 1);
  return PENTATONIC_SCALE[noteIndex];
}

/**
 * Determine if a line clearance qualifies as a 4-line Tetris or T-Spin
 * for triumphant fanfare and heavy ground-slam shake escalation.
 */
export function isFanfareClear(breakdown?: {
  label?: string;
  linesCleared?: number;
} | null): boolean {
  if (!breakdown) return false;
  if (breakdown.linesCleared === 4) return true;
  const label = breakdown.label ?? '';
  return label.includes('TETRIS') || label.includes('T-SPIN');
}

/**
 * Keyboard input recognizer for Sakurai gameplay-ux-009 Rapid Retry.
 * Detects Space, Enter, or KeyR (r / R).
 */
export function isRapidRetryKey(event: {
  key: string;
  code?: string;
}): boolean {
  const { key, code } = event;
  return (
    key === ' ' ||
    key === 'Enter' ||
    key === 'r' ||
    key === 'R' ||
    code === 'Space' ||
    code === 'Enter' ||
    code === 'KeyR'
  );
}

/**
 * Play pentatonic chime tone with crystalline cosmic overtones.
 */
export function playPentatonicChime(frequency: number): void {
  playTone(frequency, 'sine', 0.24, 0, 0.085);
  playTone(frequency * 1.5, 'triangle', 0.19, 0.025, 0.055);
  playTone(frequency * 2, 'sine', 0.18, 0.05, 0.042);
  playTone(frequency * 3, 'sine', 0.12, 0.08, 0.02);
}

/**
 * Play triumphant major triad chime fanfare with shimmering cosmic octave bloom:
 * C5 (523.25 Hz), E5 (659.25 Hz), G5 (783.99 Hz), C6 (1046.50 Hz).
 */
export function playMajorTriadFanfare(): void {
  playTone(523.25, 'triangle', 0.24, 0, 0.095);
  playTone(1046.5, 'sine', 0.24, 0, 0.05);

  playTone(659.25, 'triangle', 0.24, 0.065, 0.095);
  playTone(1318.5, 'sine', 0.24, 0.065, 0.05);

  playTone(783.99, 'triangle', 0.28, 0.13, 0.105);
  playTone(1567.98, 'sine', 0.28, 0.13, 0.05);

  playTone(1046.5, 'triangle', 0.48, 0.195, 0.115);
  playTone(1567.98, 'sine', 0.44, 0.21, 0.045);
  playTone(2093.0, 'sine', 0.48, 0.22, 0.055);
}

/**
 * Sakurai coordinate-audio-visual-priority:
 * Replace flat playScore() with pentatonic pitch escalation or major triad fanfare,
 * plus an ethereal Back-to-Back / Perfect Clear shimmer harmonic.
 */
export function playClearFeedback(breakdown: ScoreBreakdown): void {
  if (isFanfareClear(breakdown)) {
    playMajorTriadFanfare();
    if (breakdown.isBackToBack || breakdown.perfectClearScore > 0) {
      playTone(1318.5, 'sine', 0.42, 0.28, 0.042);
      playTone(2637.0, 'sine', 0.36, 0.31, 0.024);
    }
    return;
  }
  const combo = breakdown.combo ?? breakdown.nextCombo ?? 1;
  const pitch = getPentatonicPitch(combo);
  playPentatonicChime(pitch);
}
