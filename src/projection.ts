import type { Point } from './simulation';

// A balanced diamond: both yard axes make 45° with the screen axes.
// Equal scale in the two directions keeps yard geometry independent of rendering.
const axis=17;
const cx=550,cy=1000-37*23;
export function project(p:Point):Point{
  return {x:cx+axis*((p.x-30)+(p.y-14)),y:cy+axis*(-(p.x-30)+(p.y-14))};
}
export function unprojectVector(p:Point):Point{
  return {x:(p.x-p.y)/(2*axis),y:(p.x+p.y)/(2*axis)};
}
export const SIDELINE_ANGLE=Math.PI/4;
export function cameraCenter(spot:number,field={length:60,width:28}):Point{return project({x:Math.min(field.length+4,Math.max(-4,spot)),y:field.width/2});}
