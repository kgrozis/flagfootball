import { withArchetype } from './archetypes';
import { normalizeDevelopment } from './development';
import { rookieCeiling,normalizedScouting,scoutingBudget } from './draft-combine';
import { newCareer } from './career';
import { ageRosters, leagueLegacy, type Legacy } from './legacy';
import { annualSalary, offseasonDynasty, advanceContracts, withSalaries } from './dynasty';
import { leagueTeams } from './season';
import { TEAMS, type DifficultyId } from './teams';
import { expandRoster, initialRosters, rosterFor, overall, type Athlete, type Position, type RosterBook } from './rosters';
import { createSeason, standings, type Season } from './season';
import { awardRaces, teamAwards } from './awards';
export const DRAFT_ROUNDS=15;
export const draftRounds=(d:DraftState)=>d.rounds??5;
export interface DraftPick { team:string;round:number;number:number;athlete:Athlete;replaced:string }
export interface DraftState { rounds?:number; year:number;order:string[];pool:Athlete[];picks:DraftPick[];rosters:RosterBook;preseason:boolean; legacy?:Legacy; scouted?:string[] }
export interface FranchiseYear{year:number;champion:string;record:string;awards:{title:string;name:string;team:string}[];picks:DraftPick[]}
const roles:Position[]=['QB','WR','RB','FLEX','RUSH','CB','S'];
const names=['Avery','Blaise','Callum','Darian','Emery','Flynn','Gavin','Hugo','Iker','Jude','Kellan','Luca','Milo','Nolan','Orion','Perry','Rey','Soren','Taj','Vance','Wes','Zane','Arlo','Briar','Cian','Dorian','Ellis','Fintan','Gray','Harlan','Idris','Jonah','Kieran','Leif','Marin','Neal','Oren','Penn','Rhys','Silas'];
const surnames=['Ashford','Baskin','Carmody','Dunbar','Ellery','Frost','Galloway','Huxley','Ingram','Jett','Keane','Larkin','Marlowe','Norris','Oakley','Pike','Quill','Ransom','Sutton','Tanner','Ulrich','Voss','Whitaker','Yates'];
export function rookiePool(year:number,expanded=false):Athlete[]{
  const count=expanded?150:40;
  return roles.flatMap((position,r)=>Array.from({length:count},(_,i)=>{const name=names[i%names.length]!;
    const index=r*count+i,quality=70+((index*17+year*3)%26);
    const val=(salt:number,adjust=0)=>Math.max(55,Math.min(99,quality+((index*7+salt*3)%11)-5+adjust));
    const rookie:Athlete={id:'rookie-'+year+'-'+index,name:name+' '+surnames[(i*5+r*3+year)%surnames.length]!,number:0,position,rookieYear:year,age:21+index%3,potential:Math.min(99,quality+5),
      speed:val(0,position==='WR'||position==='CB'?4:0),passing:val(1,position==='QB'?5:-20),rushing:val(2,position==='RB'?5:-4),
      catching:val(3,position==='WR'?5:0),coverage:val(4,position==='CB'||position==='S'?5:0),flags:val(5,position==='RUSH'?5:0)};
    return withArchetype({...rookie,potential:rookieCeiling(rookie)});
  }));
}
export function currentDraftTeam(d:DraftState){return d.picks.length<draftRounds(d)*d.order.length?d.order[d.picks.length%d.order.length]:undefined;}
export function draftComplete(d:DraftState){return !currentDraftTeam(d);}
export function scoutProspect(s:Season,id:string):Season{
  const d=s.draft;if(!d||currentDraftTeam(d)!==s.team||draftComplete(d)||!d.pool.some(p=>p.id===id&&replacement(d,s.team,p)))return s;
  const scouted=normalizedScouting(d);
  if(scouted.includes(id)||scouted.length>=scoutingBudget(d))return s;
  return {...s,draft:{...d,scouted:[...scouted,id]}};
}
export function replacement(d:DraftState,team:string,prospect:Athlete):Athlete|undefined{
  const roster=rosterFor(team,d.rosters);
  return [...roster.offense,...roster.defense,...(draftRounds(d)>5?roster.reserves??[]:[])].filter(a=>a.position===prospect.position&&(a.rookieYear!==d.year||a.id.startsWith('replacement-'))).sort((a,b)=>overall(a)-overall(b)||a.id.localeCompare(b.id))[0];
}
export function draftChoices(d:DraftState,team:string){return d.pool.filter(p=>replacement(d,team,p)).sort((a,b)=>overall(b)-overall(a)||a.id.localeCompare(b.id));}
function addPick(d:DraftState,team:string,prospect:Athlete){
  const old=replacement(d,team,prospect);if(!old)return false;
  const rookie=withArchetype({...prospect,number:old.number,salary:Math.min(annualSalary(prospect),annualSalary(old)),contractYears:3});const r=d.rosters[team]!;
  d.rosters[team]={offense:r.offense.map(a=>a.id===old.id?rookie:a),defense:r.defense.map(a=>a.id===old.id?rookie:a),reserves:r.reserves?.map(a=>a.id===old.id?rookie:a)};
  d.pool=d.pool.filter(p=>p.id!==prospect.id);
  d.picks.push({team,round:Math.floor(d.picks.length/d.order.length)+1,number:d.picks.length+1,athlete:rookie,replaced:old.name});return true;
}
function cpuUntilUser(d:DraftState,user:string){
  while(!draftComplete(d)&&currentDraftTeam(d)!==user){
    const t=currentDraftTeam(d)!;
    const byRole=new Map(roles.map(role=>[role,replacement(d,t,{position:role} as Athlete)]));
    const best=d.pool.filter(a=>byRole.get(a.position)).map(a=>({a,gain:overall(a)-overall(byRole.get(a.position)!)})).sort((a,b)=>b.gain-a.gain||overall(b.a)-overall(a.a)||a.a.id.localeCompare(b.a.id))[0]?.a;
    if(!best||!addPick(d,t,best))throw new Error('No available draft choice');
  }
}
export function beginDraft(s:Season):Season{
  const before=s.week===1&&!s.round&&!s.fixtures.some(f=>f.score)&&s.draftedYear!==s.year;
  if(s.draft||s.career?.fired||(!s.finished&&!before))return s;
  const year=(s.year??2027)+(s.finished?1:0);
  const order=s.finished?[...TEAMS.filter(t=>!leagueTeams(s).some(l=>l.id===t.id)).map(t=>t.id),...standings(s).map(r=>r.team).reverse()]:leagueTeams(s).map(t=>t.id);
  const legacy=s.finished?leagueLegacy(s):undefined;
  const expanded=order.length===40;const raw=legacy?advanceContracts(ageRosters(s.rosters,year,legacy,s.injuries),year):JSON.parse(JSON.stringify(s.rosters??initialRosters(expanded)));
  const d:DraftState={year,rounds:expanded?15:5,order,pool:rookiePool(year,expanded),picks:[],scouted:[],rosters:withSalaries(expanded?Object.fromEntries(Object.entries({...initialRosters(true),...raw}).map(([id,r])=>[id,expandRoster(r as import('./rosters').Roster,id)])):raw),preseason:!s.finished,legacy};
  cpuUntilUser(d,s.team);return {...s,draft:d};
}
export function selectProspect(s:Season,id:string):Season{
  if(!s.draft||currentDraftTeam(s.draft)!==s.team)return s;
  const d:DraftState=JSON.parse(JSON.stringify(s.draft)),p=d.pool.find(p=>p.id===id);
  if(!p||!addPick(d,s.team,p))return s;
  cpuUntilUser(d,s.team);return {...s,draft:d};
}
export function finishDraft(s:Season,random:()=>number=Math.random):Season{
  const d=s.draft;if(!d||!draftComplete(d))return s;
  if(d.preseason)return {...s,rosters:d.rosters,development:normalizeDevelopment(s.development,d.rosters),dynasty:offseasonDynasty(s,d.rosters,d.year,new Set()),draft:undefined,draftedYear:d.year};
  const row=standings(s).find(r=>r.team===s.team)!;
  const past:FranchiseYear={year:s.year??2027,champion:s.champion!,record:row.wins+'–'+row.losses+(row.ties?'–'+row.ties:''),awards:awardRaces(s).flatMap(a=>a.candidates[0]?[{title:a.title,name:a.candidates[0].player.name,team:a.candidates[0].player.team}]:[]),picks:d.picks.filter(p=>p.team===s.team)};
  past.awards.push(...teamAwards(s).map(a=>({title:a.title,name:TEAMS.find(t=>t.id===a.team)!.name,team:a.team})));
  const legacy=d.legacy??leagueLegacy(s);
  const next=createSeason(s.team,s.difficulty as DifficultyId,random,40,s.rules);
  const rosters=withSalaries({...next.rosters,...Object.fromEntries(Object.entries(d.rosters).map(([id,r])=>[id,expandRoster(r,id)]))});
  return {...next,year:d.year,career:newCareer(s.team,d.year,s.career),rosters,development:normalizeDevelopment(s.development,rosters),legacy,dynasty:offseasonDynasty(s,d.rosters,d.year,new Set(legacy.retired.map(r=>r.id))),history:[...(s.history??[]),past],draftedYear:d.year};
}
