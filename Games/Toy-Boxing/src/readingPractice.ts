import { emptyHabit, recordPlayerHeight, resolveHit, startAttack, tickAttack, type Height } from './combat.ts';
import { pickAttackHeight, pickGuardHeight } from './cpuAi.ts';
import { getOpponent } from './opponents.ts';

export const coach = getOpponent('champ');
const rounds = [
  ['attack', 'attack', 'defend', 'defend'],
  ['defend', 'attack', 'defend', 'attack'],
] as const;
export const exchangesPerRound = rounds[0].length;
export type Cue = { role: 'attack' | 'defend'; height: Height };
export type Exchange = Cue & { choice: Height; damage: number; success: boolean };

export function nextCue(history: Exchange[], rng = Math.random): Cue {
  const round = Math.floor(history.length / exchangesPerRound);
  const role = rounds[round][history.length % exchangesPerRound];
  const shots = history.filter(e => e.role === 'attack');
  if (role === 'defend' || !shots.length) return { role, height: pickAttackHeight(coach.style, rng) };
  const habit = shots.reduce((mem, e) => recordPlayerHeight(mem, e.choice), emptyHabit());
  const landed = shots.filter(e => e.success).at(-1);
  return { role, height: pickGuardHeight(coach.style, habit, landed?.choice ?? null, null, rng) };
}

export function playExchange(cue: Cue, choice: Height, playerPower: number): Exchange {
  const attacking = cue.role === 'attack';
  const jab = startAttack('jab', attacking ? choice : cue.height);
  const attack = tickAttack(jab, jab.profile.windup)!;
  const result = resolveHit({
    attack, attackerPower: attacking ? playerPower : coach.power, defenderGuarding: true,
    defenderGuardHeight: attacking ? cue.height : choice, defenderDodging: false,
    defenderParrying: false, defenderParryHeight: null, defenderAttacking: false,
  });
  if (result.type !== 'hit') throw new Error('Expected a resolved sparring jab');
  return { ...cue, choice, damage: result.damage, success: attacking ? !result.guardCorrect : !!result.guardCorrect };
}

export function selectReplay(history: Exchange[]) {
  // Prefer an adjustment worth revisiting, otherwise replay a successful read.
  return history.find(e => !e.success) ?? history[0];
}
