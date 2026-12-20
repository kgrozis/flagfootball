import type { Point } from './simulation';
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
/** Scramble drill: choose a reachable patch of open field, away from coverage and other routes. */
export function scrambleTarget(receiver:Point,defenders:readonly Point[],teammates:readonly Point[],spot:number):Point{
  const offsets=[[4,0],[3,4],[3,-4],[0,5],[0,-5],[-3,4],[-3,-4],[-4,0]];
  const candidates=offsets.map(([x,y])=>({x:clamp(receiver.x+x!,spot+.15,64),y:clamp(receiver.y+y!,1,27)})).filter(p=>distance(p,receiver)>1);
  const score=(p:Point)=>Math.min(12,...defenders.map(d=>distance(p,d)))+Math.min(7,...teammates.map(a=>distance(p,a)))*.65+(p.x-receiver.x)*.12;
  return candidates.sort((a,b)=>score(b)-score(a))[0]??{x:clamp(spot+1,1,64),y:receiver.y<14?20:8};
}
