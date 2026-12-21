import { normalizeTraining, skillBonuses, type CoachTraining } from './coach-skills';
import { TEAMS,getTeam } from './teams';
import { standings,type Season } from './season';
export type CoachRole='HC'|'OC'|'DC';
export interface Coach {name:string;role:CoachRole;rating:number}
export interface Trophy {title:string;year:number;team:string}
export interface Career {staff:Record<CoachRole,Coach>;security:number;goal:number;fired:boolean;offers:string[];trophies:Trophy[];history:{year:number;team:string;wins:number;losses:number;goal:number;fired:boolean}[];evaluatedYear?:number;training?:CoachTraining}
const first=['Reed','Jordan','Casey','Terry','Cameron','Devin','Mack','Drew','Avery','Morgan','Jesse','Taylor'];
const last=['Hale','West','Rivers','Cade','Pierce','Cole','Knox','Bennett','Fields','Wells','Hayes','Ward'];
export function coachFor(team:string,role:CoachRole,year=2027,variant=0):Coach{
 const i=TEAMS.findIndex(t=>t.id===team),n=Math.max(0,i)*19+year*7+variant*11+['HC','OC','DC'].indexOf(role)*13;
 return {name:role==='HC'?'Coach '+getTeam(team).name.split(' ').at(-1):first[n%first.length]+' '+last[Math.floor(n/7)%last.length],role,rating:68+n%27};
}
export const seasonGoal=(id:string)=>Math.round(9+(Object.values(getTeam(id).ratings).reduce((a,b)=>a+b,0)/5-74)*.45);
export function newCareer(team:string,year=2027,prior?:Career):Career{
 return {staff:{HC:prior?.staff.HC??coachFor(team,'HC',year),OC:prior?.staff.OC??coachFor(team,'OC',year),DC:prior?.staff.DC??coachFor(team,'DC',year)},security:prior?Math.max(55,prior.security):75,goal:seasonGoal(team),fired:false,offers:[],trophies:[...(prior?.trophies??[])],history:[...(prior?.history??[])],training:normalizeTraining(prior?.training)};
}
export function staffRatings(c:Career|undefined,team:string,year:number){
 const b=skillBonuses(c);
 return {hc:Math.min(113,(c?.staff.HC.rating??coachFor(team,'HC',year).rating)+b.hc),oc:Math.min(113,(c?.staff.OC.rating??coachFor(team,'OC',year).rating)+b.oc),dc:Math.min(113,(c?.staff.DC.rating??coachFor(team,'DC',year).rating)+b.dc)};
}
export function adjustCareer(s:Season,random:()=>number){
 if(s.leagueSize!==40)return;
 const c=s.career??(s.career=newCareer(s.team,s.year)),row=standings(s).find(r=>r.team===s.team)!;
 const played=row.wins+row.losses+row.ties;
 c.security=Math.max(5,Math.min(100,76+Math.round((row.wins+row.ties*.5-played*c.goal/20)*7)+(s.champion===s.team?20:0)));
 if(!s.finished||c.evaluatedYear===s.year)return;
 const year=s.year??2027;c.evaluatedYear=year;
 const trophy=(title:string)=>{if(!c.trophies.some(t=>t.title===title&&t.year===year&&t.team===s.team))c.trophies.push({title,year,team:s.team});};
 for(const [d,id] of Object.entries(s.divisionChampions??{}))if(id===s.team)trophy(d+' Division Champion');
 for(const [d,id] of Object.entries(s.conferenceChampions??{}))if(id===s.team)trophy(d+' Conference Champion');
 if(s.champion===s.team)trophy('Retro Flag Championship');if(s.consolationChampion===s.team)trophy('Comet Cup');
 const shortfall=c.goal-row.wins;
 c.fired=shortfall>=3&&random()<Math.min(.85,.14*shortfall);
 const rank=standings(s);const pool=rank.filter(r=>r.team!==s.team);
 c.offers=(c.fired?pool.slice(-8):row.wins>=c.goal?pool.slice(0,16):pool.slice(18)).sort((a,b)=>((a.seed*31+year)%19)-((b.seed*31+year)%19)).slice(0,3).map(r=>r.team);
 c.history.push({year,team:s.team,wins:row.wins,losses:row.losses,goal:c.goal,fired:c.fired});
 c.staff.HC.rating=Math.max(60,Math.min(99,c.staff.HC.rating+(row.wins>=c.goal?2:-2)));
}
export function hireCoordinator(s:Season,role:'OC'|'DC',variant:number):Season{
 if(s.round||s.draft||!s.career||!Number.isInteger(variant)||variant<1||variant>3)return s;
 const staff={...s.career.staff,[role]:coachFor(s.team,role,s.year,variant)};
 return {...s,career:{...s.career,staff}};
}
export function acceptJob(s:Season,team:string):Season{
 if(!s.finished||s.draft||!s.career?.offers.includes(team))return s;
 return {...s,team,career:{...s.career,staff:{...s.career.staff,OC:coachFor(team,'OC',s.year),DC:coachFor(team,'DC',s.year)},security:65,fired:false,offers:[]}};
}
