import type { Point } from './simulation';
import type { DifficultyId } from './teams';
export type PlayRead={kind:'pass'|'run';index:number};
const clamp=(n:number,l:number,h:number)=>Math.max(l,Math.min(h,n));
/** Learn only from previous snaps; never read the selected offensive play before it is snapped. */
export function defensiveCall(history:readonly PlayRead[],base:number,yards:number,level:DifficultyId){
  if(level==='rookie'||history.length<3)return base;
  const recent=history.slice(-6),passes=recent.filter(p=>p.kind==='pass').length;
  if(yards>=12&&passes>=recent.length-1)return 1; // protect deep routes
  if(passes<=1)return 2; // extra pressure against repeated runs
  if(['legend','elite','hall-of-fame'].includes(level)&&recent.slice(-3).every(p=>p.index===recent.at(-1)!.index)&&passes>=3)return 2;
  return base;
}
/** A defender leads a moving runner rather than chasing the spot they just left. */
export function pursuitTarget(carrier:Point,previous:Point,defender:Point,dt:number,level:DifficultyId,runner:boolean,width=28):Point{
  const rate=level==='rookie'?.08:level==='pro'?.15:level==='all-star'?.24:level==='legend'?.32:level==='elite'?.39:.46;
  const distance=Math.hypot(carrier.x-defender.x,carrier.y-defender.y);
  const lead=runner&&distance>2.5?rate:0;
  const vx=clamp((carrier.x-previous.x)/Math.max(dt,.001),-12,12),vy=clamp((carrier.y-previous.y)/Math.max(dt,.001),-12,12);
  return {x:carrier.x+.35+vx*lead,y:clamp(carrier.y+vy*lead,0,width)};
}
export function zoneThreat<T extends Point>(players:readonly T[],lane:number,depth:number):T|undefined{
  return players.filter(p=>Math.abs(p.y-lane)<=6).sort((a,b)=>Math.abs(a.y-lane)+Math.abs(a.x-depth)*.35-(Math.abs(b.y-lane)+Math.abs(b.x-depth)*.35))[0];
}
