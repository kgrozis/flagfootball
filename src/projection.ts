import type { Point } from './simulation';
// The x-axis points up-right and the width axis down-right; players stay upright.
export function project(p: Point): Point { return { x: 76 + (p.x + 7) * 11 + p.y * 5.4, y: 294 - (p.x + 7) * 2.55 + p.y * 8.3 }; }
export function unprojectVector(p: Point): Point {
  const det = 11 * 8.3 + 2.55 * 5.4;
  return { x: (8.3 * p.x - 5.4 * p.y) / det, y: (2.55 * p.x + 11 * p.y) / det };
}
