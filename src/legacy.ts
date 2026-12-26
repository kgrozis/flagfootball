import { withArchetype } from './archetypes';
import { normalizeRosters, overall, type Athlete, type RosterBook } from './rosters';
import { impact, sumBox, type BoxScore, type PlayerLine, type StatKey } from './player-stats';
import { awardRaces, championshipMVP } from './awards';
import { standings, type Season } from './season';
import type { InjuryBook } from './health';
export interface Retirement {id:string;name:string;team:string;age:number;year:number;reason:string;hallOfFame:boolean}
export interface RecordMark {title:string;name:string;team:string;value:number;year:number}
export interface Legacy {career:BoxScore;records:RecordMark[];retired:Retirement[];awards:Record<string,number>;teams:Record<string,{wins:number;losses:number;ties:number;titles:number;streak:number;bestStreak:number}>}
export const emptyLegacy=():Legacy=>({career:{},records:[],retired:[],awards:{},teams:{}});
const categories:[string,StatKey][]=[['Passing yards','passYards'],['Passing touchdowns','passTD'],['Rushing yards','rushYards'],['Receiving yards','recYards'],['Receiving touchdowns','recTD'],['Rushing touchdowns','rushTD'],['Flag pulls','flags'],['Interceptions','picks'],['Pass breakups','breakups'],['Receptions','catches']];
export function leagueLegacy(s:Season):Legacy{
 const l:Legacy=JSON.parse(JSON.stringify(s.legacy??emptyLegacy())),season:BoxScore={},year=s.year??2027;
 const mark=(title:string,p:PlayerLine,value:number)=>{if(value<=0)return;const old=l.records.find(x=>x.title===title);if(!old||value>old.value){l.records=l.records.filter(x=>x.title!==title);l.records.push({title,name:p.name,team:p.team,value,year});}};
 for(const f of [...s.fixtures,...s.playoffs].filter(f=>f.score)){
   if(f.box){sumBox(l.career,f.box);sumBox(season,f.box);for(const p of Object.values(f.box))for(const [title,key] of categories)mark('Game · '+title,p,p[key]);}
   for(const [id,points,against] of [[f.home,f.score!.home,f.score!.away],[f.away,f.score!.away,f.score!.home]] as const){
     const t=l.teams[id]??(l.teams[id]={wins:0,losses:0,ties:0,titles:0,streak:0,bestStreak:0});
     if(points>against){t.wins++;t.streak++;t.bestStreak=Math.max(t.bestStreak,t.streak);}else{if(points<against)t.losses++;else t.ties++;t.streak=0;}
   }
 }
 for(const p of Object.values(season))for(const [title,key] of categories)mark('Season · '+title,p,p[key]);
 for(const p of Object.values(l.career))for(const [title,key] of categories)mark('Career · '+title,p,p[key]);
 if(s.finished&&s.champion){const t=l.teams[s.champion];if(t)t.titles++;for(const race of awardRaces(s)){const p=race.candidates[0]?.player;if(p)l.awards[p.id]=(l.awards[p.id]??0)+1;}const mvp=championshipMVP(s.playoffs.find(f=>f.round==='Championship'));if(mvp)l.awards[mvp.id]=(l.awards[mvp.id]??0)+1;}
 return l;
}
const statKeys=['speed','passing','rushing','catching','coverage','flags'] as const;
export function advanceAthlete(a:Athlete):Athlete{
 const age=(a.age??25)+1,delta=age<=24?2:age<=29?1:age<=32?-1:-3;
 const next={...a,age};
 for(const k of statKeys)next[k]=Math.max(55,Math.min(99,a[k]+(delta>0?Math.min(delta,Math.max(0,(a.potential??90)-a[k])):delta)));
 return next;
}
export function hallEligible(id:string,l:Legacy){const p=l.career[id];return !!p&&((l.awards[id]??0)>=3||impact(p)>=850||p.passTD>=75||p.picks>=40||p.flags>=300);}
export function ageRosters(book:RosterBook|undefined,year:number,legacy:Legacy,injuries:InjuryBook={}):RosterBook{
 const r=normalizeRosters(book);
 for(const [team,roster] of Object.entries(r)){
   const age=(a:Athlete):Athlete=>{
     const next=advanceAthlete(a),n=next.age!,careerEnd=injuries[a.id]?.severity==='career';
     // Deterministic staggered retirement ages 33–38, or career-ending injury.
     const target=33+Array.from(a.id).reduce((sum,c)=>sum+c.charCodeAt(0),0)%6;
     if(!careerEnd&&n<target)return next;
     legacy.retired.push({id:a.id,name:a.name,team,age:n,year,reason:careerEnd?'Career-ending injury':'Retired',hallOfFame:hallEligible(a.id,legacy)});
     const rookie={...a,archetype:undefined,id:'replacement-'+year+'-'+a.id,name:'Rookie '+a.name.split(' ').at(-1),age:22,potential:86,rookieYear:year,contractYears:3};
     for(const k of statKeys)rookie[k]=Math.max(62,Math.min(78,a[k]-5));return withArchetype(rookie);
   };
   r[team]={offense:roster.offense.map(age),defense:roster.defense.map(age),reserves:roster.reserves?.map(age)};
 }
 return r;
}
