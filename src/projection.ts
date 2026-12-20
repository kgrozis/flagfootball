import type { Point } from './simulation';
// Rotate the original yard-space view another 15 degrees clockwise around midfield.
// Simulation, controls and hit testing are still expressed in yards.
const angle=Math.PI/12,cos=Math.cos(angle),sin=Math.sin(angle);
const cx=550,cy=1000-37*23;
export function project(p:Point):Point{
  const x=(p.x-30)*7+(p.y-14)*24,y=-(p.x-30)*23+(p.y-14)*3.8;
  return {x:cx+x*cos-y*sin,y:cy+x*sin+y*cos};
}
export function unprojectVector(p:Point):Point{
  const x=p.x*cos+p.y*sin,y=-p.x*sin+p.y*cos,det=7*3.8+23*24;
  return {x:(3.8*x-24*y)/det,y:(23*x+7*y)/det};
}
export const SIDELINE_ANGLE=Math.atan2(24*sin+3.8*cos,24*cos-3.8*sin);
export function cameraCenter(spot:number):Point{return project({x:Math.min(64,Math.max(-4,spot)),y:14});}
