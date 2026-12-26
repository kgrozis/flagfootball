import { archetypeFor, hasArchetype, type ArchetypeId } from './archetypes';
import type { Athlete, Roster } from './rosters';
import type { OpponentDrive } from './opponent';
export const STAT_KEYS=['attempts','completions','passYards','passTD','thrownPicks','rushes','rushYards','rushTD','catches','recYards','recTD','flags','breakups','picks'] as const;
export type StatKey=typeof STAT_KEYS[number];
export type StatValues=Record<StatKey,number>;
export type PlayerLine=StatValues & {id:string;name:string;team:string;position:Athlete['position'];archetype?:ArchetypeId;rookieYear?:number};
export type BoxScore=Record<string,PlayerLine>;
const zero=()=>Object.fromEntries(STAT_KEYS.map(k=>[k,0])) as StatValues;
export function lineFor(a:Athlete,team:string):PlayerLine{return {...zero(),id:a.id,name:a.name,team,position:a.position,archetype:archetypeFor(a).id,rookieYear:a.rookieYear};}
export function credit(box:BoxScore,a:Athlete|undefined,team:string,stats:Partial<StatValues>){
  if(!a)return;const row=box[a.id]??(box[a.id]=lineFor(a,team));
  for(const k of STAT_KEYS)row[k]+=stats[k]??0;
}
export function sumBox(target:BoxScore,box:BoxScore){
  for(const row of Object.values(box)){const current=target[row.id]??(target[row.id]={...row,...zero()});current.team=row.team;if(row.archetype)current.archetype=row.archetype;for(const k of STAT_KEYS)current[k]+=row[k];}
}
/** Separate deterministic selection from game RNG, so attribution cannot change a game's score. */
function select(players:readonly Athlete[],rating:(a:Athlete)=>number,seed:number):Athlete{
  const total=players.reduce((s,a)=>s+Math.max(1,rating(a)),0);let roll=((Math.imul(seed+1,2654435761)>>>0)/4294967296)*total;
  for(const a of players){roll-=Math.max(1,rating(a));if(roll<0)return a;}return players.at(-1)!;
}
export function attributeDrive(box:BoxScore,drive:OpponentDrive,off:Roster,def:Roster,attack:string,defend:string,seed:number){
  const qb=off.offense[0]!;
  drive.plays.forEach((p,i)=>{
    if(p.kind==='punt'||p.result==='penalty')return;
    const n=seed*37+i*13,td=Number(p.result==='touchdown');
    const defender=select(def.defense,a=>a.flags*(hasArchetype(a,'flag-snatcher')?1.10:1),n+7);
    if(p.kind==='pass'){
      const caught=p.result==='complete'||p.result==='touchdown'||p.result==='flag'||p.result==='out'||p.result==='timeout';
      credit(box,qb,attack,{attempts:1,completions:Number(caught),passYards:caught?p.yards:0,passTD:caught?td:0,thrownPicks:Number(p.result==='interception')});
      if(caught){const receiver=select(off.offense.slice(1),a=>a.catching*(a.position==='WR'?1.4:1),n+3);credit(box,receiver,attack,{catches:1,recYards:p.yards,recTD:td});}
      if(p.result==='interception')credit(box,select(def.defense.slice(1),a=>a.coverage*(hasArchetype(a,'ball-hawk')?1.20:1),n+11),defend,{picks:1});
      else if(p.result==='defended')credit(box,select(def.defense,a=>a.coverage,n+9),defend,{breakups:1});
      else if(p.result==='complete'||p.result==='flag')credit(box,defender,defend,{flags:1});
    }else{
      const runner=select(off.offense.slice(1).filter(a=>a.position==='RB'||a.position==='FLEX'),a=>a.rushing,n+5);
      credit(box,runner,attack,{rushes:1,rushYards:p.yards,rushTD:td});
      if(p.result==='run'||p.result==='flag')credit(box,defender,defend,{flags:1});
    }
  });
}
export const impact=(p:PlayerLine)=>p.passYards*.035+p.passTD*4-p.thrownPicks*4+(p.rushYards+p.recYards)*.10+(p.rushTD+p.recTD)*6+p.flags*1.4+p.breakups*2+p.picks*7;
