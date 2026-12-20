import type { Point } from './simulation';
// A steeper original diagonal: offense advances toward the top, defense toward the bottom.
// Yard coordinates remain authoritative; the camera moves independently.
export function project(p:Point):Point{return {x:550+(p.x-30)*7+(p.y-14)*24,y:1000-(p.x+7)*23+(p.y-14)*3.8};}
export function unprojectVector(p:Point):Point{
  const det=7*3.8+23*24;
  return {x:(3.8*p.x-24*p.y)/det,y:(23*p.x+7*p.y)/det};
}
/** Field-centered focus for the close tracking view; adaptive framing lives in camera.ts. */
export function cameraCenter(spot:number):Point{return project({x:Math.min(64,Math.max(-4,spot)),y:14});}
