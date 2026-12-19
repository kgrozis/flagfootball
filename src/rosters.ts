import { TEAMS, getTeam } from './teams';

export type Position='QB'|'WR'|'RB'|'FLEX'|'RUSH'|'CB'|'S';
export interface Athlete {
  id:string; name:string; number:number; position:Position;
  speed:number; passing:number; rushing:number; catching:number; coverage:number; flags:number;
}
export interface Roster { offense:readonly Athlete[]; defense:readonly Athlete[] }
const first=['Jalen','Miles','Theo','Dante','Eli','Cameron','Nico','Malik','Cole','Jasper','Adrian','Kai','Rowan','Drew','Rafael','Quinn','Isaiah','Rory','Mason','Devin'];
const last=['Hartwell','Crosby','Vega','Hollis','Bennett','Kessler','Rivers','Maddox','Finch','Mercer','Calder','Westbrook','Brooks','Locke','Solis','Vale','Prescott','Reed','Wilder','Monroe'];
const positions:Position[]=['QB','WR','RB','FLEX','WR','RUSH','CB','CB','S','S'];
const numbers=[7,11,22,18,84,9,24,27,31,42];
const clamp=(v:number)=>Math.max(55,Math.min(99,v));
const rosters=new Map<string,Roster>(TEAMS.map((team,t)=>{
  const r=team.ratings;
  const players=positions.map((position,i):Athlete=>{
    const variation=(salt:number)=>((t*11+i*7+salt*3)%9)-4;
    const rating=(base:number,salt:number,modifier=0)=>clamp(base+variation(salt)+modifier);
    return {id:team.id+'-'+i,name:first[(t*10+i)%first.length]+' '+last[(Math.floor((t*10+i)/first.length)*3+i*7)%last.length],
      number:numbers[i]!,position,speed:rating(r.speed,0,position==='WR'||position==='CB'?3:position==='QB'?-3:0),
      passing:rating(r.passing,1,position==='QB'?0:-20),rushing:rating(r.rushing,2,position==='RB'?4:position==='FLEX'?1:-5),
      catching:rating(r.passing,3,position==='WR'?4:position==='QB'?-15:0),
      coverage:rating(r.coverage,4,position==='CB'||position==='S'?3:position==='RUSH'?-5:0),
      flags:rating(r.flags,5,position==='RUSH'?4:0)};
  });
  // Preserve the neutral Lake City / Red Hawks baseline while still distinguishing athletes.
  return [team.id,{offense:players.slice(0,5),defense:players.slice(5)}];
}));
export function rosterFor(teamId:string):Roster{return rosters.get(getTeam(teamId).id)!;}
export function athleteRatings(a:Athlete,offense:boolean):string {
  return offense?(a.position==='QB'?'PASS '+a.passing+' · SPD '+a.speed:'SPD '+a.speed+' · CTH '+a.catching+' · RUN '+a.rushing):
    'SPD '+a.speed+' · COV '+a.coverage+' · FLG '+a.flags;
}
