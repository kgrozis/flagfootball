import { rosterFor, type Athlete, type Roster, type RosterBook } from './rosters';
export type Severity='minor'|'moderate'|'significant'|'major'|'season'|'career';
export interface Injury {id:string;name:string;team:string;severity:Severity;remaining:number;plays:number;label:string}
export type InjuryBook=Record<string,Injury>;
export const INJURY_CHANCE=.003;
/** One roll per completed live play, not per athlete or simulation frame. */
export function rollInjury(random:()=>number,players:readonly Athlete[],teamFor:(a:Athlete)=>string):Injury|undefined{
  if(!players.length||random()>=INJURY_CHANCE)return;
  const a=players[Math.min(players.length-1,Math.floor(random()*players.length))]!;
  const r=random();const severity:Severity=r<.45?'minor':r<.75?'moderate':r<.93?'significant':r<.98?'major':r<.999?'season':'career';
  const remainingBase=severity==='significant'?1+Math.min(2,Math.floor(random()*3)):severity==='major'?4+Math.min(4,Math.floor(random()*5)):severity==='season'||severity==='career'?999:0;
  const remaining=remainingBase>0&&remainingBase<999&&((a.age??25)>=30)?Math.min(severity==='major'?8:3,remainingBase+1):remainingBase;
  const label=severity==='minor'?'Minor · 1–3 plays':severity==='moderate'?'Out for the game':severity==='season'?'Season-ending':severity==='career'?'Career-ending':remaining+' game'+(remaining===1?'':'s');
  return {id:a.id,name:a.name,team:teamFor(a),severity,remaining,plays:severity==='minor'?1+Math.min(2,Math.floor(random()*3)):999,label};
}
export function availableRoster(id:string,book?:RosterBook,injuries:InjuryBook={}):Roster{
  const r=rosterFor(id,book),reserves=r.reserves??rosterFor(id).reserves??[];
  const active=(players:readonly Athlete[],reserve:Athlete|undefined)=>{let used=false;return players.map(a=>{
    if(!injuries[a.id])return a;
    if(injuries[a.id]!.remaining===0&&injuries[a.id]!.plays===0){const b={...a};for(const k of ['speed','passing','rushing','catching','coverage','flags'] as const)b[k]=Math.max(55,b[k]-3);return b;}
    if(reserve&&!used&&!injuries[reserve.id]){used=true;return {...reserve,position:a.position};}
    // A replacement-level emergency player keeps every side at five players.
    return {id:'emergency-'+a.id,name:'Emergency '+a.position,number:a.number,position:a.position,age:24,potential:64,speed:64,passing:64,rushing:64,catching:64,coverage:64,flags:64};
  });};
  return {offense:active(r.offense,reserves[0]),defense:active(r.defense,reserves[1]),reserves};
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
