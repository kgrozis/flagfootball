import { ageRosters, leagueLegacy, hallEligible, type Legacy } from './legacy';
import { leagueTeams } from './season';
import { TEAMS, type DifficultyId } from './teams';
import { initialRosters, rosterFor, overall, type Athlete, type Position, type RosterBook } from './rosters';
import { createSeason, standings, type Season } from './season';
import { awardRaces, teamAwards } from './awards';
export const DRAFT_ROUNDS=5;
export interface DraftPick { team:string;round:number;number:number;athlete:Athlete;replaced:string }
export interface DraftState { year:number;order:string[];pool:Athlete[];picks:DraftPick[];rosters:RosterBook;preseason:boolean; legacy?:Legacy }
export interface FranchiseYear{year:number;champion:string;record:string;awards:{title:string;name:string;team:string}[];picks:DraftPick[]}
const roles:Position[]=['QB','WR','RB','FLEX','RUSH','CB','S'];
const names=['Avery','Blaise','Callum','Darian','Emery','Flynn','Gavin','Hugo','Iker','Jude','Kellan','Luca','Milo','Nolan','Orion','Perry','Rey','Soren','Taj','Vance','Wes','Zane','Arlo','Briar','Cian','Dorian','Ellis','Fintan','Gray','Harlan','Idris','Jonah','Kieran','Leif','Marin','Neal','Oren','Penn','Rhys','Silas'];
const surnames=['Ashford','Baskin','Carmody','Dunbar','Ellery','Frost','Galloway','Huxley','Ingram','Jett','Keane','Larkin','Marlowe','Norris','Oakley','Pike','Quill','Ransom','Sutton','Tanner','Ulrich','Voss','Whitaker','Yates'];
export function rookiePool(year:number):Athlete[]{
  return roles.flatMap((position,r)=>Array.from({length:40},(_,i)=>{const name=names[i%names.length]!;
    const index=r*40+i,quality=70+((index*17+year*3)%26);
    const val=(salt:number,adjust=0)=>Math.max(55,Math.min(99,quality+((index*7+salt*3)%11)-5+adjust));
    return {id:'rookie-'+year+'-'+index,name:name+' '+surnames[(i*5+r*3+year)%surnames.length]!,number:0,position,rookieYear:year,age:21+index%3,potential:Math.min(99,quality+5),
      speed:val(0,position==='WR'||position==='CB'?4:0),passing:val(1,position==='QB'?5:-20),rushing:val(2,position==='RB'?5:-4),
      catching:val(3,position==='WR'?5:0),coverage:val(4,position==='CB'||position==='S'?5:0),flags:val(5,position==='RUSH'?5:0)};
  }));
}
export function currentDraftTeam(d:DraftState){return d.picks.length<DRAFT_ROUNDS*d.order.length?d.order[d.picks.length%d.order.length]:undefined;}
export function draftComplete(d:DraftState){return !currentDraftTeam(d);}
export function replacement(d:DraftState,team:string,prospect:Athlete):Athlete|undefined{
  const roster=rosterFor(team,d.rosters);
  return [...roster.offense,...roster.defense].filter(a=>a.position===prospect.position&&(a.rookieYear!==d.year||a.id.startsWith('replacement-'))).sort((a,b)=>overall(a)-overall(b)||a.id.localeCompare(b.id))[0];
}
export function draftChoices(d:DraftState,team:string){return d.pool.filter(p=>replacement(d,team,p)).sort((a,b)=>overall(b)-overall(a)||a.id.localeCompare(b.id));}
function addPick(d:DraftState,team:string,prospect:Athlete){
  const old=replacement(d,team,prospect);if(!old)return false;
  const rookie={...prospect,number:old.number};const r=d.rosters[team]!;
  d.rosters[team]={offense:r.offense.map(a=>a.id===old.id?rookie:a),defense:r.defense.map(a=>a.id===old.id?rookie:a),reserves:r.reserves};
  d.pool=d.pool.filter(p=>p.id!==prospect.id);
  d.picks.push({team,round:Math.floor(d.picks.length/d.order.length)+1,number:d.picks.length+1,athlete:rookie,replaced:old.name});return true;
}
function cpuUntilUser(d:DraftState,user:string){
  while(!draftComplete(d)&&currentDraftTeam(d)!==user){
    const t=currentDraftTeam(d)!;
    const best=draftChoices(d,t).sort((a,b)=>(overall(b)-overall(replacement(d,t,b)!))-(overall(a)-overall(replacement(d,t,a)!))||overall(b)-overall(a)||a.id.localeCompare(b.id))[0];
    if(!best||!addPick(d,t,best))throw new Error('No available draft choice');
  }
}
export function beginDraft(s:Season):Season{
  const before=s.week===1&&!s.round&&!s.fixtures.some(f=>f.score)&&s.draftedYear!==s.year;
  if(s.draft||(!s.finished&&!before))return s;
  const year=(s.year??2027)+(s.finished?1:0);
  const order=s.finished?[...TEAMS.filter(t=>!leagueTeams(s).some(l=>l.id===t.id)).map(t=>t.id),...standings(s).map(r=>r.team).reverse()]:leagueTeams(s).map(t=>t.id);
  const legacy=s.finished?leagueLegacy(s):undefined;
  const d:DraftState={year,order,pool:rookiePool(year),picks:[],rosters:legacy?ageRosters(s.rosters,year,legacy,s.injuries):JSON.parse(JSON.stringify(s.rosters??initialRosters())),preseason:!s.finished,legacy};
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
  if(d.preseason)return {...s,rosters:d.rosters,draft:undefined,draftedYear:d.year};
  const row=standings(s).find(r=>r.team===s.team)!;
  const past:FranchiseYear={year:s.year??2027,champion:s.champion!,record:row.wins+'–'+row.losses+(row.ties?'–'+row.ties:''),awards:awardRaces(s).flatMap(a=>a.candidates[0]?[{title:a.title,name:a.candidates[0].player.name,team:a.candidates[0].player.team}]:[]),picks:d.picks.filter(p=>p.team===s.team)};
  past.awards.push(...teamAwards(s).map(a=>({title:a.title,name:TEAMS.find(t=>t.id===a.team)!.name,team:a.team})));
  const legacy=d.legacy??leagueLegacy(s);
  // Veteran releases are permanent departures in the arcade roster model.
  const newIds=new Set(Object.values(d.rosters).flatMap(r=>[...r.offense,...r.defense,...(r.reserves??[])]).map(a=>a.id));
  for(const [team,r] of Object.entries(s.rosters??{}))for(const a of [...r.offense,...r.defense,...(r.reserves??[])])if(!newIds.has(a.id)&&!legacy.retired.some(x=>x.id===a.id))legacy.retired.push({id:a.id,name:a.name,team,age:a.age??25,year:d.year,reason:"Released",hallOfFame:hallEligible(a.id,legacy)});
  const next=createSeason(s.team,s.difficulty as DifficultyId,random);
  return {...next,year:d.year,rosters:{...next.rosters,...d.rosters},legacy,history:[...(s.history??[]),past],draftedYear:d.year};
}
