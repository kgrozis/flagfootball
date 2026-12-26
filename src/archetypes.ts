import type { Athlete, Position, Roster } from './rosters';

/** A trait is distinct from the team's one star ability. It never permanently raises base ratings. */
export const ARCHETYPES = [
  {id:'gunslinger',label:'Gunslinger',description:'10% higher throw velocity within normal flight limits.',positions:['QB']},
  {id:'field-general',label:'Field General',description:'12% wider catch window for his passes.',positions:['QB']},
  {id:'speed-demon',label:'Speed Demon',description:'6% faster on-field movement.',positions:['WR','RB','FLEX','RUSH','CB','S']},
  {id:'route-artist',label:'Route Artist',description:'7% faster receiver routes.',positions:['WR','FLEX']},
  {id:'clutch-performer',label:'Clutch Performer',description:'+6 live ratings in close late-game formations and overtime.',positions:['QB','WR','RB','FLEX','RUSH','CB','S']},
  {id:'ball-hawk',label:'Ball Hawk',description:'20% better interception odds when legally in the passing lane.',positions:['CB','S']},
  {id:'flag-snatcher',label:'Flag Snatcher',description:'10% more flag-pull reach.',positions:['RUSH','CB','S']},
  {id:'iron-man',label:'Iron Man',description:'25% less stamina loss and 20% lower injury risk.',positions:['WR','RB','FLEX','RUSH','CB','S']},
  {id:'playmaker',label:'Playmaker',description:'Longer jukes and a little extra catch protection.',positions:['WR','RB','FLEX']},
  {id:'energizer',label:'Energizer',description:'Other active teammates lose 8% less stamina (does not stack).',positions:['WR','RB','FLEX','RUSH','CB','S']},
] as const satisfies readonly {id:string;label:string;description:string;positions:readonly Position[]}[];
export type ArchetypeId=typeof ARCHETYPES[number]['id'];
export type Archetype=typeof ARCHETYPES[number];
const byId=new Map<ArchetypeId,Archetype>(ARCHETYPES.map(a=>[a.id,a]));
const allowed=(a:Archetype,position:Position)=>(a.positions as readonly Position[]).includes(position);
function derived(a:Pick<Athlete,'id'|'position'>):Archetype{
  const choices=ARCHETYPES.filter(t=>allowed(t,a.position));
  // Stable, engine-independent hash; independent of gameplay RNG, trades and changing ratings.
  let hash=2166136261;
  for(const ch of a.id)hash=Math.imul(hash^ch.charCodeAt(0),16777619);
  return choices[(hash>>>0)%choices.length]??ARCHETYPES[4];
}
/** In a substituted live lineup position describes the slot, not the athlete's natural role.
 * Honor an already materialized trait, so a player's identity survives that role change. */
export function archetypeFor(a:Pick<Athlete,'id'|'position'|'archetype'>):Archetype{
  return (a.archetype?byId.get(a.archetype):undefined)??derived(a);
}
/** Apply at roster generation/import, where position is the athlete's natural role. */
export function withArchetype(a:Athlete):Athlete{
  const descriptor=archetypeFor(a);
  const id=allowed(descriptor,a.position)?descriptor.id:derived(a).id;
  return a.archetype===id?a:{...a,archetype:id};
}
export function hasArchetype(a:Athlete|undefined,id:ArchetypeId):boolean{return !!a&&archetypeFor(a).id===id;}

/** Identity traits apply to actions, not permanent salary/OVR ratings. */
export const archetypeMovement=(a:Athlete|undefined)=>hasArchetype(a,'speed-demon')?1.06:1;
export const archetypeRoute=(a:Athlete|undefined)=>archetypeMovement(a)*(hasArchetype(a,'route-artist')?1.07:1);
export const archetypeThrow=(a:Athlete|undefined)=>hasArchetype(a,'gunslinger')?1.10:1;
export const archetypeCatch=(qb:Athlete|undefined)=>hasArchetype(qb,'field-general')?1.12:1;
export const archetypeFlag=(a:Athlete|undefined)=>hasArchetype(a,'flag-snatcher')?1.10:1;
export const archetypeInterception=(a:Athlete|undefined)=>hasArchetype(a,'ball-hawk')?1.20:1;
export const archetypeJuke=(a:Athlete|undefined)=>hasArchetype(a,'playmaker')?.60:.48;
export const archetypeCatchGrace=(a:Athlete|undefined)=>hasArchetype(a,'playmaker')?.10:0;
export const archetypeInjury=(a:Athlete)=>hasArchetype(a,'iron-man')?.80:1;
export function archetypeFatigue(players:readonly Athlete[]):Record<string,number>{
  const energizers=players.filter(a=>hasArchetype(a,'energizer')).length;
  return Object.fromEntries(players.map(a=>[a.id,(hasArchetype(a,'iron-man')?.75:1)*(energizers>Number(hasArchetype(a,'energizer'))?.92:1)]));
}
const attributes=['speed','passing','rushing','catching','coverage','flags'] as const;
export function clutchRatings(a:Athlete,active:boolean):Athlete{
  if(!active||!hasArchetype(a,'clutch-performer'))return a;
  const next={...a};for(const key of attributes)next[key]=Math.min(99,next[key]+6);return next;
}
export const clutchSituation=(home:number,away:number,late:boolean,overtime:boolean)=>overtime||late&&Math.abs(home-away)<=8;

/** Approximate the live advantages for simulation-only drives, without modifying
 * underlying ratings or multiplying fatigue/health effects twice. */
export function archetypePossessionFactor(off:Pick<Roster,'offense'>,def:Pick<Roster,'defense'>,clutch=false):{pass:number;run:number}{
  const qb=off.offense[0];const receivers=off.offense.slice(1),defenders=def.defense;
  const mean=(players:readonly Athlete[],weight:(a:Athlete)=>number)=>players.reduce((n,a)=>n+weight(a),0)/Math.max(1,players.length);
  const clutchEdge=(a:Athlete)=>clutch&&hasArchetype(a,'clutch-performer')?.04:0;
  const passing=1+(hasArchetype(qb,'gunslinger')||hasArchetype(qb,'field-general')?.025:0)+(qb?clutchEdge(qb):0)+mean(receivers,a=>(hasArchetype(a,'route-artist')?.04:hasArchetype(a,'playmaker')?.025:hasArchetype(a,'speed-demon')?.025:0)+clutchEdge(a));
  const rushing=1+mean(receivers,a=>(hasArchetype(a,'speed-demon')?.035:hasArchetype(a,'playmaker')?.035:0)+clutchEdge(a));
  const coverage=1+mean(defenders,(a)=>(hasArchetype(a,'ball-hawk')?.045:hasArchetype(a,'speed-demon')?.025:0)+clutchEdge(a));
  const flags=1+mean(defenders,a=>(hasArchetype(a,'flag-snatcher')?.045:hasArchetype(a,'speed-demon')?.025:0)+clutchEdge(a));
  return {pass:passing/coverage,run:rushing/flags};
}
