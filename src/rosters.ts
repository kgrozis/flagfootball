import { TEAMS, getTeam, type Team } from './teams';
import { withArchetype, type ArchetypeId } from './archetypes';

export type Position='QB'|'WR'|'RB'|'FLEX'|'RUSH'|'CB'|'S';
export interface Athlete {
  id:string; name:string; number:number; position:Position;
  archetype?:ArchetypeId; rookieYear?:number; age?:number; potential?:number; salary?:number; contractYears?:number;
  speed:number; passing:number; rushing:number; catching:number; coverage:number; flags:number;
}
export interface Roster { offense:readonly Athlete[]; defense:readonly Athlete[]; reserves?:readonly Athlete[] }
const first=['Jalen','Miles','Theo','Dante','Eli','Cameron','Nico','Malik','Cole','Jasper','Adrian','Kai','Rowan','Drew','Rafael','Quinn','Isaiah','Rory','Mason','Devin'];
const last=['Hartwell','Crosby','Vega','Hollis','Bennett','Kessler','Rivers','Maddox','Finch','Mercer','Calder','Westbrook','Brooks','Locke','Solis','Vale','Prescott','Reed','Wilder','Monroe'];
const positions:Position[]=['QB','WR','RB','FLEX','WR','RUSH','CB','CB','S','S','FLEX','CB'];
const numbers=[7,11,22,18,84,9,24,27,31,42,89,45];
const clamp=(v:number)=>Math.max(55,Math.min(99,v));
const rosters=new Map<string,Roster>(TEAMS.map((team,t)=>{
  const r=team.ratings;
  const players=positions.map((position,i):Athlete=>{
    const variation=(salt:number)=>((t*11+i*7+salt*3)%9)-4;
    const rating=(base:number,salt:number,modifier=0)=>clamp(base+variation(salt)+modifier);
    return withArchetype({id:team.id+'-'+i,name:first[(t*10+i)%first.length]+' '+last[(Math.floor((t*10+i)/first.length)*3+i*7)%last.length]+(t>=24?' '+team.abbr:''),
      number:numbers[i]!,position,age:21+(t*7+i*3)%12,potential:75+(t*13+i*7)%24,speed:rating(r.speed,0,position==='WR'||position==='CB'?3:position==='QB'?-3:0),
      passing:rating(r.passing,1,position==='QB'?0:-20),rushing:rating(r.rushing,2,position==='RB'?4:position==='FLEX'?1:-5),
      catching:rating(r.passing,3,position==='WR'?4:position==='QB'?-15:0),
      coverage:rating(r.coverage,4,position==='CB'||position==='S'?3:position==='RUSH'?-5:0),
      flags:rating(r.flags,5,position==='RUSH'?4:0)});
  });
  // Preserve the neutral Lake City / Red Hawks baseline while still distinguishing athletes.
  return [team.id,{offense:players.slice(0,5),defense:players.slice(5,10),reserves:players.slice(10)}];
}));
export type RosterBook=Record<string,Roster>;
export function rosterFor(teamId:string,book?:RosterBook):Roster{return book?.[teamId]??rosters.get(getTeam(teamId).id)!;}
export function expandRoster(r:Roster,id:string):Roster{
  const reserves=[...(r.reserves??[])];const roles:Position[]=['QB','WR','RB','FLEX','WR','RUSH','CB','CB','S','S','QB','WR','RUSH'];
  for(let i=reserves.length;i<15;i++){
    const position=roles[i-2]??'FLEX',base=[...r.offense,...r.defense].find(a=>a.position===position)!;
    const value=(n:number)=>Math.max(55,n-7-(i%4));
    reserves.push(withArchetype({...base,archetype:undefined,id:id+'-bench-'+i,name:'Reserve '+base.name+' '+(i+1),number:50+i,age:21+i%9,potential:Math.max(78,base.potential??85),salary:2,speed:value(base.speed),passing:value(base.passing),rushing:value(base.rushing),catching:value(base.catching),coverage:value(base.coverage),flags:value(base.flags)}));
  }return {...r,reserves};
}
export function normalizeRosters(book?:RosterBook,expanded=false):RosterBook{
  return Object.fromEntries(TEAMS.slice(0,expanded||Object.keys(book??{}).length>=40?40:24).map(t=>{
    const base=rosters.get(t.id)!,existing=book?.[t.id]??base,old=expanded?expandRoster(existing,t.id):existing;
    const enrich=(a:Athlete,i:number)=>withArchetype({...a,age:a.age??(a.rookieYear?22:base.offense.concat(base.defense)[i]?.age??25),potential:a.potential??Math.max(80,overall(a))});
    return [t.id,{offense:old.offense.map(enrich),defense:old.defense.map((a,i)=>enrich(a,i+5)),reserves:(old.reserves??base.reserves??[]).map((a,i)=>enrich(a,i+10))}];
  }));
}
export function initialRosters(expanded=false):RosterBook{return Object.fromEntries(TEAMS.slice(0,expanded?40:24).map(t=>[t.id,JSON.parse(JSON.stringify(expanded?expandRoster(rosterFor(t.id),t.id):rosterFor(t.id)))]));}
export function overall(a:Athlete){
  const values=a.position==='QB'?[a.passing,a.speed]:a.position==='RB'||a.position==='FLEX'?[a.rushing,a.speed,a.catching]:a.position==='WR'?[a.catching,a.speed]:[a.coverage,a.flags,a.speed];
  return Math.round(values.reduce((n,v)=>n+v,0)/values.length);
}
/** Team simulation ratings shift with roster changes, relative to the original roster. */
export function rosterTeam(id:string,book?:RosterBook):Team {
  const team=getTeam(id);if(!book)return team;
  const original=rosterFor(id),current=rosterFor(id,book);
  const avg=(rs:readonly Athlete[],k:keyof Pick<Athlete,'passing'|'rushing'|'speed'|'coverage'|'flags'|'catching'>)=>rs.reduce((n,a)=>n+a[k],0)/rs.length;
  const value=(base:number,old:readonly Athlete[],now:readonly Athlete[],key:Parameters<typeof avg>[1])=>clamp(Math.round(base+avg(now,key)-avg(old,key)));
  return {...team,ratings:{passing:clamp(Math.round(team.ratings.passing + .70*(current.offense[0]!.passing-original.offense[0]!.passing)+.30*(avg(current.offense.slice(1),'catching')-avg(original.offense.slice(1),'catching')))),
    rushing:value(team.ratings.rushing,original.offense.slice(2,4),current.offense.slice(2,4),'rushing'),
    speed:value(team.ratings.speed,[...original.offense,...original.defense],[...current.offense,...current.defense],'speed'),
    coverage:value(team.ratings.coverage,original.defense,current.defense,'coverage'),
    flags:value(team.ratings.flags,original.defense,current.defense,'flags')}};
}

export function athleteRatings(a:Athlete,offense:boolean):string {
  return offense?(a.position==='QB'?'PASS '+a.passing+' · SPD '+a.speed:'SPD '+a.speed+' · CTH '+a.catching+' · RUN '+a.rushing):
    'SPD '+a.speed+' · COV '+a.coverage+' · FLG '+a.flags;
}
