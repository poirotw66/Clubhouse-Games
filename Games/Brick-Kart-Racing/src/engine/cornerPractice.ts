import {TRACKS} from '../data/tracks';
import {STUD_PX} from './constants';
import {driftLevel} from './drift';
import {createRace, DEFAULT_RACE_OPTIONS, stepRace} from './race';
import {nearestIndex, pointAt, type Vec2} from './spline';
import {buildTrackAssets} from './trackAssets';

export const CORNERS = [
  {name: '窄口直角彎', degrees: 85, radius: 230, width: 175, straight: 240},
  {name: '寬口迴旋彎', degrees: 180, radius: 275, width: 240, straight: 340},
] as const;

export function buildCorner(index: 0 | 1) {
  const corner = CORNERS[index];
  const start = {x: 820, y: 630};
  const radius = corner.radius;
  const angle = corner.degrees * Math.PI / 180;
  const forward = {x: Math.cos(angle), y: Math.sin(angle)};
  const points = [{x: 430, y: start.y}, {x: 680, y: start.y}];
  for (let i = 0; i <= 12; i++) {
    const a = angle * i / 12;
    points.push({x: start.x + radius * Math.sin(a), y: start.y + radius * (1 - Math.cos(a))});
  }
  const exit = points[points.length - 1];
  const finish = {x: exit.x + forward.x * corner.straight, y: exit.y + forward.y * corner.straight};
  points.push(finish, {x: finish.x + forward.x * 130, y: finish.y + forward.y * 130},
    {x: 250, y: 1450}, {x: 170, y: 820});
  const theme = TRACKS[index];
  const assets = buildTrackAssets({...theme, boostPads: [], itemRows: []}, points, corner.width);
  const line = assets.centerline;
  const startIndex = nearestIndex(line, start.x, start.y, -1);
  const finishIndex = nearestIndex(line, finish.x, finish.y, -1);
  return {corner, assets, start, finish, forward, startIndex, finishIndex};
}

export type CornerCourse = ReturnType<typeof buildCorner>;

export interface CornerResult {
  time: number;
  finishSpeed: number;
  offsetStuds: number;
  releasedAt: number | null;
  tier: number;
  trace: Vec2[];
}

export function stageCorner(course: CornerCourse) {
  const state = createRace(course.assets.def.id, 'red', 'normal',
    {...DEFAULT_RACE_OPTIONS, mode: 'timeTrial'}, {assets: course.assets});
  const kart = state.racers[0];
  Object.assign(kart, course.start, {angle: 0, speed: 300, vx: 300, vy: 0, lastIdx: course.startIndex, progress: course.startIndex});
  state.phase = 'racing';
  state.countdown = 0;
  return {state, releasedAt: null as number | null, tier: 0, trace: [{...course.start}]};
}

export type CornerAttempt = ReturnType<typeof stageCorner>;
export const PRACTICE_STEP = 1 / 120;

/** The player owns the release; throttle and recovery steering are identical on every run. */
export function stepCorner(course: CornerCourse, attempt: CornerAttempt, held: boolean): CornerResult | null {
  const {state} = attempt;
  const kart = state.racers[0];
  const drifting = held && attempt.releasedAt === null;
  if (!drifting && attempt.releasedAt === null) {
    attempt.releasedAt = state.time;
    attempt.tier = driftLevel(kart.driftCharge);
  }
  const line = course.assets.centerline;
  const aim = pointAt(line, kart.lastIdx + Math.ceil(95 / line.spacing), 0);
  const error = Math.atan2(aim.y - kart.y, aim.x - kart.x) - kart.angle;
  const recoverySteer = Math.max(-1, Math.min(1, Math.atan2(Math.sin(error), Math.cos(error)) * 2));
  const steer = drifting ? (kart.drifting ? 0 : 1) : recoverySteer;
  const before = {x: kart.x, y: kart.y, speed: kart.speed};
  stepRace(state, {drift: drifting, steer, throttle: true, brake: false, useItem: false}, PRACTICE_STEP);
  state.events.length = 0;
  const last = attempt.trace[attempt.trace.length - 1];
  if (Math.hypot(kart.x - last.x, kart.y - last.y) >= 7) attempt.trace.push({x: kart.x, y: kart.y});

  // Interpolate the forward crossing of the finite finish stripe, including its lateral offset.
  const {finish, forward} = course;
  const d0 = (before.x - finish.x) * forward.x + (before.y - finish.y) * forward.y;
  const d1 = (kart.x - finish.x) * forward.x + (kart.y - finish.y) * forward.y;
  if (d0 >= 0 || d1 < 0 || Math.abs(kart.lastIdx - course.finishIndex) > 2) return null;
  const fraction = -d0 / (d1 - d0);
  const x = before.x + fraction * (kart.x - before.x);
  const y = before.y + fraction * (kart.y - before.y);
  const offset = -(x - finish.x) * forward.y + (y - finish.y) * forward.x;
  if (Math.abs(offset) > course.corner.width / 2) return null;
  return {
    time: state.time - PRACTICE_STEP * (1 - fraction),
    finishSpeed: before.speed + fraction * (kart.speed - before.speed),
    offsetStuds: offset / STUD_PX,
    releasedAt: attempt.releasedAt, tier: attempt.tier,
    trace: [...attempt.trace, {x, y}],
  };
}
