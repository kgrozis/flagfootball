import { rosterFor, type Athlete, type Roster, type RosterBook } from './rosters';
import { archetypeFor, archetypeInjury } from './archetypes';
export type Severity='minor'|'quarter'|'moderate'|'significant'|'major'|'severe'|'season'|'career';
export interface Injury {id:string;name:string;team:string;severity:Severity;remaining:number;plays:number;label:string}
export type InjuryBook=Record<string,Injury>;
export const INJURY_CHANCE=.003;
/** One roll per completed live play, not per athlete or simulation frame. */
export function rollInjury(random:()=>number,players:readonly Athlete[],teamFor:(a:Athlete)=>string):Injury|undefined{
  if(!players.length)return;
  const weights=players.map(a=>(1+Math.max(0,(a.age??25)-25)*.07)*archetypeInjury(a));
  const total=weights.reduce((n,w)=>n+w,0);
  if(random()>=INJURY_CHANCE*total/players.length)return;
  let ticket=random()*total;let index=weights.findIndex(w=>(ticket-=w)<0);if(index<0)index=players.length-1;
  const a=players[index]!;
  const r=random();const severity:Severity=r<.35?'minor':r<.45?'quarter':r<.75?'moderate':r<.93?'significant':r<.97?'major':r<.985?'severe':r<.999?'season':'career';
  const remainingBase=severity==='significant'?1+Math.min(1,Math.floor(random()*2)):severity==='major'?3+Math.min(2,Math.floor(random()*3)):severity==='severe'?6+Math.min(4,Math.floor(random()*5)):severity==='season'||severity==='career'?999:0;
  const remaining=remainingBase>0&&remainingBase<999&&((a.age??25)>=30)?Math.min(severity==='major'?5:severity==='severe'?10:2,remainingBase+1):remainingBase;
  const label=severity==='minor'?'Minor · 1–3 plays':severity==='quarter'?'Out for the quarter':severity==='moderate'?'Out for the game':severity==='season'?'Season-ending':severity==='career'?'Career-ending':remaining+' game'+(remaining===1?'':'s');
  return {id:a.id,name:a.name,team:teamFor(a),severity,remaining,plays:severity==='minor'?1+Math.min(2,Math.floor(random()*3)):severity==='quarter'?12:999,label};
}
export function availableRoster(id:string,book?:RosterBook,injuries:InjuryBook={}):Roster{
  const r=rosterFor(id,book),reserves=r.reserves??rosterFor(id).reserves??[];
  const used=new Set<string>();const active=(players:readonly Athlete[],unit:'offense'|'defense')=>{return players.map(a=>{
    if(!injuries[a.id])return a;
    if(injuries[a.id]!.remaining===0&&injuries[a.id]!.plays===0){const b={...a};for(const k of ['speed','passing','rushing','catching','coverage','flags'] as const)b[k]=Math.max(55,b[k]-3);return b;}
    const candidates=reserves.length<=2?[reserves[unit==='offense'?0:1]]:reserves.filter(r=>unit==='offense'?['QB','WR','RB','FLEX'].includes(r.position):['RUSH','CB','S'].includes(r.position)).sort((x,y)=>Number(y.position===a.position)-Number(x.position===a.position));
    const reserve=candidates.find(r=>r&&!used.has(r.id)&&!injuries[r.id]);if(reserve){used.add(reserve.id);return {...reserve,archetype:archetypeFor(reserve).id,position:a.position};}
    // A replacement-level emergency player keeps every side at five players.
    return {id:'emergency-'+a.id,name:'Emergency '+a.position,number:a.number,position:a.position,age:24,potential:64,speed:64,passing:64,rushing:64,catching:64,coverage:64,flags:64};
  });};
  return {offense:active(r.offense,'offense'),defense:active(r.defense,'defense'),reserves};
}
export function healthyBook(book:RosterBook|undefined,injuries:InjuryBook,ids:string[]):RosterBook{
  return Object.fromEntries(ids.map(id=>[id,availableRoster(id,book,injuries)]));
}
export function recoverGame(book:InjuryBook,teams:readonly string[],events:readonly Injury[]):InjuryBook{
  const next:InjuryBook={};
  for(const i of Object.values(book)){if(!teams.includes(i.team)){next[i.id]={...i};continue;}const remaining=i.remaining<999?i.remaining-1:i.remaining;if(remaining>0)next[i.id]={...i,remaining};else if(i.remaining>0&&remaining===0)next[i.id]={...i,remaining:0,plays:0,label:'Returning · reduced ratings for one game'};}
  for(const i of events)if(i.remaining>0)next[i.id]={...i};
  return next;
}
export function recoverPlay(book:InjuryBook):InjuryBook{
  return Object.fromEntries(Object.values(book).map(i=>({...i,plays:i.plays<999?i.plays-1:i.plays})).filter(i=>i.plays>0||i.remaining===0&&i.plays===0&&i.label.startsWith('Returning')).map(i=>[i.id,i]));
}

export function recoverQuarter(book:InjuryBook):InjuryBook{return Object.fromEntries(Object.entries(book).filter(([,i])=>i.severity!=='quarter'));}
