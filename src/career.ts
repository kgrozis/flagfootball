import { normalizeTraining, skillBonuses, type CoachTraining } from './coach-skills';
import { TEAMS,getTeam,validTeam } from './teams';
import { standings,type Season } from './season';
export type CoachRole='HC'|'OC'|'DC';
export interface Coach {name:string;role:CoachRole;rating:number}
export interface Trophy {title:string;year:number;team:string}
export type CoordinatorRole='OC'|'DC';
export interface CoachMove {year:number;week:number;role:CoachRole;name:string;from:string;to:string;detail:string}
export interface Carousel {clubs:Record<string,Record<CoordinatorRole,Coach>>;moves:CoachMove[]}
export function normalizeCarousel(raw:unknown):Carousel{
 const prior=raw&&typeof raw==='object'?raw as Partial<Carousel>:undefined;
 const clubs:Carousel['clubs']={};
 const good=(c:Coach|undefined,role:CoordinatorRole)=>!!c&&c.role===role&&typeof c.name==='string'&&c.name.length>0&&c.name.length<=80&&Number.isInteger(c.rating)&&c.rating>=60&&c.rating<=99;
 for(const [team,staff] of Object.entries(prior?.clubs&&typeof prior.clubs==='object'?prior.clubs:{})){
   if(validTeam(team)&&staff&&good(staff.OC,'OC')&&good(staff.DC,'DC'))clubs[team]={OC:{...staff.OC},DC:{...staff.DC}};
 }
 const moves=(Array.isArray(prior?.moves)?prior.moves:[]).filter(m=>m&&Number.isSafeInteger(m.year)&&Number.isSafeInteger(m.week)&&['HC','OC','DC'].includes(m.role)&&typeof m.name==='string'&&validTeam(m.from)&&validTeam(m.to)&&typeof m.detail==='string').slice(0,100);
 return {clubs,moves};
}
export interface Career {staff:Record<CoachRole,Coach>;security:number;goal:number;fired:boolean;offers:string[];trophies:Trophy[];history:{year:number;team:string;wins:number;losses:number;goal:number;fired:boolean}[];evaluatedYear?:number;training?:CoachTraining;carousel?:Carousel}
const first=['Reed','Jordan','Casey','Terry','Cameron','Devin','Mack','Drew','Avery','Morgan','Jesse','Taylor'];
const last=['Hale','West','Rivers','Cade','Pierce','Cole','Knox','Bennett','Fields','Wells','Hayes','Ward'];
export function coachFor(team:string,role:CoachRole,year=2027,variant=0):Coach{
 const i=TEAMS.findIndex(t=>t.id===team),n=Math.max(0,i)*19+year*7+variant*11+['HC','OC','DC'].indexOf(role)*13;
 return {name:role==='HC'?'Coach '+getTeam(team).name.split(' ').at(-1):first[n%first.length]+' '+last[Math.floor(n/7)%last.length],role,rating:68+n%27};
}
export const seasonGoal=(id:string)=>Math.round(9+(Object.values(getTeam(id).ratings).reduce((a,b)=>a+b,0)/5-74)*.45);
export function newCareer(team:string,year=2027,prior?:Career):Career{
 return {staff:{HC:prior?.staff.HC??coachFor(team,'HC',year),OC:prior?.staff.OC??coachFor(team,'OC',year),DC:prior?.staff.DC??coachFor(team,'DC',year)},security:prior?Math.max(55,prior.security):75,goal:seasonGoal(team),fired:false,offers:[],trophies:[...(prior?.trophies??[])],history:[...(prior?.history??[])],training:normalizeTraining(prior?.training),carousel:normalizeCarousel(prior?.carousel)};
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
export function cpuCoaches(s:Season,team:string):Record<CoordinatorRole,Coach>{
 return s.career?.carousel?.clubs[team]??{OC:coachFor(team,'OC',s.year),DC:coachFor(team,'DC',s.year)};
}
export function opponentStaff(s:Season,team:string){
 const cpu=cpuCoaches(s,team);return {hc:coachFor(team,'HC',s.year).rating,oc:cpu.OC.rating,dc:cpu.DC.rating};
}
export function carouselRatings(s:Season,team:string){
 const staff=team===s.team&&s.career?s.career.staff:cpuCoaches(s,team),base=cpuCoaches({...s,career:undefined},team);
 const modifier=(actual:number,old:number)=>Math.max(.94,Math.min(1.06,1+(actual-old)*.0025));
 return {attack:modifier(staff.OC.rating,base.OC.rating),defend:modifier(staff.DC.rating,base.DC.rating)};
}
export function coachingMarket(s:Season,role:CoordinatorRole){
 if(!['OC','DC'].includes(role))return [];
 return standings(s).filter(r=>r.team!==s.team).map(r=>({source:r.team,coach:cpuCoaches(s,r.team)[role],record:r.wins+'–'+r.losses,style:getTeam(r.team).style})).sort((a,b)=>b.coach.rating-a.coach.rating||a.source.localeCompare(b.source));
}
/** Recruit a named coordinator from an actual league club, which immediately promotes a replacement. */
export function recruitCoordinator(s:Season,role:CoordinatorRole,source:string):Season{
 if(!s.career||s.career.fired||s.draft||(s.round&&!s.finished)||!['OC','DC'].includes(role)||!validTeam(source)||source===s.team||!standings(s).some(r=>r.team===source))return s;
 const carousel=normalizeCarousel(s.career.carousel),previous=cpuCoaches(s,source),coach=previous[role];
 if(coach.name===s.career.staff[role].name)return s;
 // One external hire per coordinator role and season: do not strip the whole league.
 if(carousel.moves.some(m=>m.year===(s.year??2027)&&m.role===role&&m.from!==s.team&&m.to===s.team))return s;
 const replacement=coachFor(source,role,s.year,4+carousel.moves.length);
 carousel.clubs[source]={...previous,[role]:replacement};
 carousel.moves.unshift({year:s.year??2027,week:s.week,role,name:coach.name,from:source,to:s.team,detail:coach.name+' recruited from '+getTeam(source).name+'; '+getTeam(source).name+' promotes '+replacement.name+'.'});carousel.moves=carousel.moves.slice(0,100);
 return {...s,career:{...s.career,staff:{...s.career.staff,[role]:coach},carousel}};
}
export function hireCoordinator(s:Season,role:'OC'|'DC',variant:number):Season{
 if(s.round||s.draft||!s.career||s.career.fired||!['OC','DC'].includes(role)||!Number.isInteger(variant)||variant<1||variant>3)return s;
 const coach=coachFor(s.team,role,s.year,variant);
 if(s.career.staff[role].name===coach.name)return s;
 const staff={...s.career.staff,[role]:coach};
 const carousel=normalizeCarousel(s.career.carousel);carousel.moves.unshift({year:s.year??2027,week:s.week,role,name:coach.name,from:s.team,to:s.team,detail:'Promoted '+coach.name+' to '+role+'.'});carousel.moves=carousel.moves.slice(0,100);
 return {...s,career:{...s.career,staff,carousel}};
}
export function acceptJob(s:Season,team:string):Season{
 if(!s.finished||s.draft||!s.career?.offers.includes(team))return s;
 const incoming=cpuCoaches(s,team),carousel=normalizeCarousel(s.career.carousel);
 carousel.clubs[s.team]={OC:s.career.staff.OC,DC:s.career.staff.DC};delete carousel.clubs[team];
 carousel.moves.unshift({year:s.year??2027,week:s.week,role:'HC',name:s.career.staff.HC.name,from:s.team,to:team,detail:'Accepted the '+getTeam(team).name+' head coaching job.'});carousel.moves=carousel.moves.slice(0,100);
 return {...s,team,career:{...s.career,staff:{...s.career.staff,...incoming},carousel,security:65,goal:seasonGoal(team),fired:false,offers:[]}};
}
