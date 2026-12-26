import { withArchetype } from './archetypes';
import { cultureOf,normalizeDevelopment,personality } from './development';
import { overall, rosterFor, type Athlete, type Position, type Roster, type RosterBook } from './rosters';
import type { Season } from './season';
import { TEAMS } from './teams';

export const SALARY_CAP=96;
export const capFor=(s:Season)=>s.leagueSize===40?180:SALARY_CAP; // millions of fictional league dollars, per season
export const annualSalary=(a:Athlete)=>Number.isInteger(a.salary)&&a.salary!>0&&a.salary!<=30?a.salary!:(a.rookieYear?Math.max(2,Math.min(5,Math.floor((overall(a)-55)/9))):Math.max(2,Math.min(10,2+Math.floor((overall(a)-60)/5))));
/** Legacy players receive deterministic two-to-four season terms; no existing salary is increased. */
export const contractYears=(a:Athlete)=>Number.isInteger(a.contractYears)&&a.contractYears!>=1&&a.contractYears!<=4?a.contractYears!:2+Array.from(a.id).reduce((n,c)=>n+c.charCodeAt(0),0)%3;
export interface ContractOffer {years:number;salary:number}
export const payroll=(r:Roster)=>[...r.offense,...r.defense,...(r.reserves??[])].reduce((n,a)=>n+annualSalary(a),0);
export const rosterPlayers=(r:Roster)=>[...r.offense,...r.defense,...(r.reserves??[])];
export interface Transaction {year:number;week:number;detail:string}
export interface Dynasty {freeAgents:Athlete[];transactions:Transaction[]}
const ROLES:Position[]=['QB','WR','RB','FLEX','RUSH','CB','S'];
const FIRST=['Flynn','Avery','Ronan','Carter','Jordan','Ari','Nico','Reed'];
const LAST=['Morrow','Dawson','Rook','Steele','Palmer','Shaw','Cross','Hale'];
export function freeAgentClass(year:number):Athlete[]{
  return ROLES.flatMap((position,j)=>Array.from({length:7},(_,i)=>{
    const seed=year*13+j*97+i*31,base=69+seed%21;
    const stat=(n:number,adj=0)=>Math.max(55,Math.min(96,base+((seed+n*7)%9)-4+adj));
    const a:Athlete={id:'fa-'+year+'-'+j+'-'+i,name:FIRST[(j+i)%FIRST.length]+' '+LAST[(i*3+j)%LAST.length],number:0,position,age:24+seed%8,potential:Math.min(97,base+6),
      speed:stat(0),passing:stat(1,position==='QB'?3:-20),rushing:stat(2,position==='RB'?6:-3),catching:stat(3,position==='WR'?5:0),coverage:stat(4,position==='CB'||position==='S'?4:0),flags:stat(5,position==='RUSH'?5:0)};
    return withArchetype({...a,salary:annualSalary(a)});
  }));
}
export const initialDynasty=(year=2027):Dynasty=>({freeAgents:freeAgentClass(year),transactions:[]});
export const withSalaries=(book:RosterBook):RosterBook=>Object.fromEntries(Object.entries(book).map(([id,r])=>{const salary=(a:Athlete)=>({...a,salary:annualSalary(a),contractYears:contractYears(a)});return [id,{offense:r.offense.map(salary),defense:r.defense.map(salary),reserves:r.reserves?.map(salary)}];}));
export function replaceAthlete(r:Roster,old:Athlete,next:Athlete):Roster{
  const replace=(a:Athlete)=>a.id===old.id?withArchetype({...next,number:a.number,salary:annualSalary(next),contractYears:contractYears(next)}):a;
  return {offense:r.offense.map(replace),defense:r.defense.map(replace),reserves:r.reserves?.map(replace)};
}
export type MoveResult={season:Season;message:string;ok:boolean};
const fail=(season:Season,message:string):MoveResult=>({season,message,ok:false});
const allowed=(s:Season)=>!s.draft&&(!s.round||s.finished); // no postseason roster manipulation
const find=(r:Roster,id:string)=>rosterPlayers(r).find(a=>a.id===id);
function commit(s:Season,book:RosterBook,pool:Athlete[],detail:string):MoveResult{
  const d=s.dynasty??initialDynasty(s.year);
  return {season:{...s,rosters:book,development:normalizeDevelopment(s.development,book),dynasty:{freeAgents:pool,transactions:[{year:s.year??2027,week:s.week,detail},...d.transactions].slice(0,100)}},message:detail,ok:true};
}
const value=(a:Athlete)=>overall(a)+Math.max(0,29-(a.age??25))*.5+(a.potential??80)*.1-annualSalary(a)*.5;
export function tradePlayer(s:Season,ownId:string,partner:string,targetId:string):MoveResult{
  if(!allowed(s)||s.team===partner||!TEAMS.slice(0,s.leagueSize??24).some(t=>t.id===partner))return fail(s,'Trades are closed during the draft or playoffs.');
  const book=s.rosters!,own=rosterFor(s.team,book),other=rosterFor(partner,book),a=find(own,ownId),b=find(other,targetId);
  if(!a||!b||a.position!==b.position)return fail(s,'Choose two players at the same position.');
  if(s.injuries?.[a.id]||s.injuries?.[b.id])return fail(s,'Injured players cannot be traded.');
  if(value(a)+5<value(b))return fail(s,'Trade declined: the other club wants a more valuable player.');
  const ours=replaceAthlete(own,a,b),theirs=replaceAthlete(other,b,a);
  if(payroll(ours)>capFor(s)||payroll(theirs)>capFor(s))return fail(s,'Trade declined: a team would exceed its salary cap.');
  return commit(s,{...book,[s.team]:ours,[partner]:theirs},(s.dynasty??initialDynasty(s.year)).freeAgents,'Traded '+a.name+' to '+TEAMS.find(t=>t.id===partner)!.name+' for '+b.name+'.');
}
export function askingSalary(s:Season,a:Athlete,years:number,isFreeAgent=false){
  const market=annualSalary({...a,salary:undefined}),base=isFreeAgent?market:Math.max(market,annualSalary(a));
  const p=personality(a),mood=isFreeAgent?65:cultureOf(s,s.team,a).morale;
  return Math.max(1,Math.min(30,base+(p==='Ambitious'&&years<=2?1:0)+(mood<45?1:0)-(years>=3&&p==='Team-first'&&isFreeAgent?1:0)));
}
const validOffer=(o:ContractOffer)=>Number.isInteger(o.years)&&o.years>=1&&o.years<=4&&Number.isInteger(o.salary)&&o.salary>=1&&o.salary<=30;
export function negotiateContract(s:Season,id:string,offer:ContractOffer):MoveResult{
  if(!allowed(s))return fail(s,'Negotiations are closed during the draft or playoffs.');
  const r=rosterFor(s.team,s.rosters),a=find(r,id);
  if(!a||!validOffer(offer))return fail(s,'Choose a current player and a 1–4 year, $1–30M annual offer.');
  if(offer.years<=contractYears(a)&&offer.salary<=annualSalary(a))return fail(s,'Agent wants a longer term or higher salary than the current deal.');
  const wanted=askingSalary(s,a,offer.years);
  if(offer.salary<wanted)return fail(s,'Agent counters at $'+wanted+'M/year for '+offer.years+' year(s).');
  const next=replaceAthlete(r,a,{...a,salary:offer.salary,contractYears:offer.years});
  if(payroll(next)>capFor(s))return fail(s,'Contract rejected: insufficient cap space.');
  return commit(s,{...s.rosters!,[s.team]:next},(s.dynasty??initialDynasty(s.year)).freeAgents,'Extended '+a.name+' for '+offer.years+' year(s) at $'+offer.salary+'M/year.');
}
export function signFreeAgent(s:Season,ownId:string,agentId:string,offer?:ContractOffer):MoveResult{
  if(!allowed(s))return fail(s,'Free agency is closed during the draft or playoffs.');
  const d=s.dynasty??initialDynasty(s.year),r=rosterFor(s.team,s.rosters),old=find(r,ownId),a=d.freeAgents.find(a=>a.id===agentId);
  if(!old||!a||old.position!==a.position)return fail(s,'Choose a free agent at the same position.');
  if(s.injuries?.[old.id])return fail(s,'An injured player cannot be released.');
  if(offer&&(!validOffer(offer)||offer.salary<askingSalary(s,a,offer.years,true)))return fail(s,'Offer declined: agent wants $'+askingSalary(s,a,offer.years,true)+'M/year at a valid 1–4 year term.');
  const signing={...a,salary:offer?.salary??annualSalary(a),contractYears:offer?.years??2},next=replaceAthlete(r,old,signing);
  if(payroll(next)>capFor(s))return fail(s,'Signing rejected: insufficient cap space.');
  return commit(s,{...s.rosters!,[s.team]:next},[...d.freeAgents.filter(p=>p.id!==a.id),{...old,contractYears:undefined}],'Signed '+a.name+' ('+signing.contractYears+' yr, $'+signing.salary+'M/yr); released '+old.name+'.');
}
export function releasePlayer(s:Season,ownId:string):MoveResult{
  if(!allowed(s))return fail(s,'Releases are closed during the draft or playoffs.');
  const r=rosterFor(s.team,s.rosters),old=find(r,ownId);
  if(!old||s.injuries?.[old.id]||old.id.startsWith('minimum-'))return fail(s,'This player cannot be released.');
  const id='minimum-'+(s.year??2027)+'-'+old.id;
  const replacement:Athlete={id,name:'Reserve '+old.position,position:old.position,number:old.number,age:23,potential:76,speed:65,passing:65,rushing:65,catching:65,coverage:65,flags:65,salary:1,contractYears:1};
  const d=s.dynasty??initialDynasty(s.year);
  return commit(s,{...s.rosters!,[s.team]:replaceAthlete(r,old,replacement)},[...d.freeAgents,old],'Released '+old.name+'; signed a $1M reserve to maintain the roster.');
}
/** Draft replacement never creates a duplicate player. Released veterans enter free agency. */
export function offseasonDynasty(s:Season,book:RosterBook,year:number,departed:ReadonlySet<string>):Dynasty{
  const prior=s.dynasty??initialDynasty(s.year);
  const active=new Set(Object.values(book).flatMap(r=>rosterPlayers(r).map(a=>a.id)));
  const available=new Map<string,Athlete>();
  for(const a of [...prior.freeAgents,...Object.values(s.rosters??{}).flatMap(rosterPlayers),...freeAgentClass(year)]){
    if(active.has(a.id)||departed.has(a.id)||a.id.startsWith('minimum-')||a.id.startsWith('emergency-')||(a.age??25)>=36)continue;
    if(a.id.startsWith('fa-'+year+'-'))available.set(a.id,a);
    else available.set(a.id,{...a,contractYears:undefined,age:(a.age??25)+Number(year!==(s.year??2027)),salary:annualSalary(a)});
  }
  return {freeAgents:[...available.values()],transactions:prior.transactions};
}

/** Contract time advances once when entering the next year's draft. Expired slots get a minimum reserve
 * so the 5-on-5 lineup, position counts and cap stay intact; former players enter free agency at finishDraft. */
export function advanceContracts(book:RosterBook,year:number):RosterBook{
  const advance=(a:Athlete):Athlete=>{
    if(a.rookieYear===year)return {...a,contractYears:contractYears(a)};
    const years=contractYears(a);
    if(years>1)return {...a,contractYears:years-1};
    return withArchetype({id:'replacement-'+year+'-contract-'+a.id,name:'Reserve '+a.position,number:a.number,position:a.position,age:23,rookieYear:year,potential:77,speed:65,passing:65,rushing:65,catching:65,coverage:65,flags:65,salary:1,contractYears:1});
  };
  return Object.fromEntries(Object.entries(book).map(([team,r])=>[team,{offense:r.offense.map(advance),defense:r.defense.map(advance),reserves:r.reserves?.map(advance)}]));
}
