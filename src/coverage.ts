import type { Point } from './simulation';
export interface CoverageChance {
  breakup: number; // Total chance of disrupting the pass, including a possible pick
  interception: number; // Subset of breakup chance
  distance: number;
  inLane: boolean;
}
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** A defender must reach the ball, not merely be close to the intended receiver.
 * The interception bonus models inside position: a defender on the QB-facing
 * side of the receiver, in the throw's lane and with a better angle to the ball.
 * The values are tuning parameters for arcade play, not real-world statistics.
 */
export function coverageChance(
  from: Point, to: Point, ball: Point, defender: Point, receiver: Point, progress: number, arc=1
): CoverageChance {
  const dx = to.x - from.x, dy = to.y - from.y, length = Math.hypot(dx, dy);
  const d = dist(defender, ball);
  const none = { breakup: 0, interception: 0, distance: d, inLane: false };
  if (length < 0.01 || progress < 0.16 || progress > 1.001 || Math.sin(Math.PI * progress) * arc > 0.57 || d >= 1.65) return none;
  const ux = dx / length, uy = dy / length;
  const along = (p: Point) => (p.x - from.x) * ux + (p.y - from.y) * uy;
  const lateral = Math.abs((defender.x - from.x) * uy - (defender.y - from.y) * ux);
  const reach = clamp01(1 - d / 1.65);
  const lane = clamp01(1 - lateral / 1.5);
  const receiverNear = clamp01(1 - dist(defender, receiver) / 3);
  const inside = clamp01((along(receiver) - along(defender) + 0.1) / 1.5);
  const betterAngle = clamp01((dist(receiver, ball) - d + 0.15) / 1.4);
  const breakup = Math.min(0.65, reach * (0.22 + 0.31 * receiverNear + 0.12 * lane));
  const interception = Math.min(breakup * 0.8, 0.42 * reach * lane * inside * betterAngle);
  return { breakup, interception, distance: d, inLane: lane > 0.5 && inside > 0.2 };
}

/** Roll once per opportunity. Interceptions are a subset, not an extra roll. */
export function resolveCoverage(chance: CoverageChance, roll: number): 'interception' | 'defended' | null {
  if (roll < chance.interception) return 'interception';
  if (roll < chance.breakup) return 'defended';
  return null;
}
