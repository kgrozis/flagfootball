import type { DraftState } from './draft';
import type { Athlete } from './rosters';
import { overall } from './rosters';

/** Stable fictional combine measurements; independent of the game RNG and reload time. */
export function prospectHash(id:string,salt=0){
  let hash=(2166136261^salt)>>>0;
  for(const c of id)hash=Math.imul(hash^c.charCodeAt(0),16777619)>>>0;
  return hash;
}
export function rookieCeiling(a:Athlete){
  // Athletes with the same visible rookie ratings can have distinct ceilings.
  // A late-round project can have higher potential than an immediate starter.
  return Math.max(overall(a),Math.min(99,70+prospectHash(a.id,0xc07e)%30));
}
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
export function combineReport(a:Athlete,revealPotential=false){
  const jitter=(salt:number)=>(prospectHash(a.id,salt)%9-4)*.008;
  const forty=clamp(5.55-a.speed*.013+jitter(0),4.21,4.95);
  const shuttle=clamp(4.95-(a.speed*.006+Math.max(a.rushing,a.coverage)*.005)+jitter(1),3.73,4.67);
  const drill=a.position==='QB'?'Accuracy':(['RUSH','CB','S'].includes(a.position)?'Coverage':'Hands');
  const rating=a.position==='QB'?a.passing:drill==='Coverage'?a.coverage:a.catching;
  const successful=clamp(Math.round(rating*.10+(prospectHash(a.id,7)%5-2)*.35),0,10);
  return {forty:forty.toFixed(2)+'s',shuttle:shuttle.toFixed(2)+'s',drill:drill+' '+successful+'/10',...(revealPotential?{potential:a.potential??rookieCeiling(a)}:{})};
}

export const scoutingBudget=(d:DraftState)=>(d.rounds??5)>5?24:8;
export function normalizedScouting(d:DraftState){
  const ids=new Set([...d.pool.map(p=>p.id),...d.picks.map(p=>p.athlete.id)]);
  return (Array.isArray(d.scouted)?[...new Set(d.scouted.filter(id=>typeof id==='string'&&ids.has(id)))]:[]).slice(0,scoutingBudget(d));
}
