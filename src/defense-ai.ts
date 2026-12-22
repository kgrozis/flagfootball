import type { Point } from './simulation';
import type { DifficultyId } from './teams';
import type { DefenseDisguiseId } from './tactics';
export type PlayRead={kind:'pass'|'run';index:number;receiver?:number;depth?:number;lane?:number;yards?:number};
export type DefenseRead={receiver:number|null;depth:number;lane:number;message:string};
/** Recognize repeated calls and targeted receivers, but only from completed historical reads. */
export function defensiveRead(history:readonly PlayRead[],level:DifficultyId):DefenseRead{
  const none={receiver:null,depth:0,lane:0,message:''};if(level==='rookie')return none;
  const recent=history.slice(-8),throws=recent.filter(p=>p.receiver!==undefined&&p.depth!==undefined);
  const threshold=level==='pro'?4:3;
  const counts=[1,2,3,4].map(receiver=>({receiver,calls:throws.filter(p=>p.receiver===receiver)})).sort((a,b)=>b.calls.length-a.calls.length);
  const favored=counts[0]!;
  if(favored.calls.length>=threshold&&favored.calls.length/throws.length>=.55){
    const depth=favored.calls.reduce((n,p)=>n+p.depth!,0)/favored.calls.length,lane=favored.calls.reduce((n,p)=>n+(p.lane??14),0)/favored.calls.length;
    return {receiver:favored.receiver,depth,lane,message:'Defense is shading receiver '+favored.receiver+' after repeated targets.'};
  }
  return none;
}
const clamp=(n:number,l:number,h:number)=>Math.max(l,Math.min(h,n));
/** Learn only from previous snaps; never read the selected offensive play before it is snapped. */
export function defensiveCall(history:readonly PlayRead[],base:number,yards:number,level:DifficultyId){
  if(level==='rookie'||history.length<3)return base;
  const recent=history.slice(-6),passes=recent.filter(p=>p.kind==='pass').length;
  const read=defensiveRead(history,level);
  if(read.receiver!==null){if(read.depth>=12)return 3;if(read.lane<=7||read.lane>=21)return 4;return 0;}
  if(yards>=12&&passes>=recent.length-1)return 1; // protect deep routes
  if(passes<=1)return 2; // extra pressure against repeated runs
  if(['legend','elite','hall-of-fame'].includes(level)&&recent.slice(-3).every(p=>p.index===recent.at(-1)!.index)&&passes>=3)return 2;
  return base;
}
/** A defender leads a moving runner rather than chasing the spot they just left. */
export function pursuitTarget(carrier:Point,previous:Point,defender:Point,dt:number,level:DifficultyId,runner:boolean,width=28):Point{
  const rate=level==='rookie'?.08:level==='pro'?.15:level==='all-star'?.24:level==='legend'?.32:level==='elite'?.43:.46;
  const distance=Math.hypot(carrier.x-defender.x,carrier.y-defender.y);
  const lead=runner&&distance>2.5?rate:0;
  const vx=clamp((carrier.x-previous.x)/Math.max(dt,.001),-12,12),vy=clamp((carrier.y-previous.y)/Math.max(dt,.001),-12,12);
  return {x:carrier.x+.35+vx*lead,y:clamp(carrier.y+vy*lead,0,width)};
}
export function zoneThreat<T extends Point>(players:readonly T[],lane:number,depth:number):T|undefined{
  return players.filter(p=>Math.abs(p.y-lane)<=6).sort((a,b)=>Math.abs(a.y-lane)+Math.abs(a.x-depth)*.35-(Math.abs(b.y-lane)+Math.abs(b.x-depth)*.35))[0];
}

/** A look can be set from completed play history only, never the offense's current call. */
export function chooseDefenseDisguise(history:readonly PlayRead[],actualScheme:'man'|'zone'|'blitz'|undefined,level:DifficultyId):DefenseDisguiseId{
  if(level==='rookie'||level==='pro'||history.length<2)return 'none';
  // More advanced defenses vary the shell more often, without extra RNG on audibles.
  const frequency=level==='all-star'?3:2;
  const recent=history.slice(-3),lastCall=recent.at(-1)!.index;
  if((history.length+lastCall)%frequency!==0)return 'none';
  if(actualScheme==='zone')return recent.some(p=>p.kind==='run')?'show-man':'show-blitz';
  if(actualScheme==='blitz')return 'show-zone';
  return recent.every(p=>p.kind==='pass')?'show-zone':'show-blitz';
}
