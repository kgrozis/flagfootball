import { isRivalry,validTeam } from './teams';
import { rivalryName } from './conferences';
import { rosterFor,type Athlete,type RosterBook } from './rosters';
import type { Fixture, Season } from './season';
import { rosterPlayers } from './dynasty';

const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const personalityTypes=['Captain','Competitor','Team-first','Ambitious','Steady'] as const;
export type Personality=typeof personalityTypes[number];
export function personality(a:Athlete):Personality{
  let n=2166136261;for(const c of a.id)n=Math.imul(n^c.charCodeAt(0),16777619);
  return personalityTypes[(n>>>0)%personalityTypes.length]!;
}
export interface Culture {team:string;chemistry:number;morale:number}
export interface RivalryGame {year:number;team:string;rival:string;fixture:string;ours:number;theirs:number}
export interface RivalryTrophy {year:number;team:string;rival:string;name:string;winner:string|null}
export const TRAINING_FOCUS={
 passing:{label:'QB film & passing',stat:'passing',positions:['QB']},
 hands:{label:'Receiver hands',stat:'catching',positions:['WR','RB','FLEX']},
 rushing:{label:'Running drills',stat:'rushing',positions:['RB','FLEX']},
 coverage:{label:'Coverage drills',stat:'coverage',positions:['CB','S']},
 flags:{label:'Flag pulling',stat:'flags',positions:['RUSH','CB','S']},
 bonding:{label:'Team chemistry',stat:null,positions:[]},
} as const;
export type TrainingFocus=keyof typeof TRAINING_FOCUS;
export interface TrainingReport {key:string;team:string;focus:TrainingFocus;improved:string[]}
export interface Development {players:Record<string,Culture>;lastTraining:Record<string,TrainingReport>;rivalryGames:RivalryGame[];rivalryTrophies:RivalryTrophy[]}
const empty=():Development=>({players:{},lastTraining:{},rivalryGames:[],rivalryTrophies:[]});
function defaultCulture(team:string):Culture{return {team,chemistry:60,morale:65};}
function bounded(raw:unknown,def:number){return typeof raw==='number'&&Number.isFinite(raw)?clamp(Math.round(raw),0,100):def;}
function goodCulture(raw:unknown,team:string):Culture{
 const prior=raw as Partial<Culture>|undefined;
 if(!prior||typeof prior!=='object'||!validTeam(prior.team))return defaultCulture(team);
 if(prior.team!==team)return {team,chemistry:38,morale:bounded(prior.morale,65)};
 return {team,chemistry:bounded(prior.chemistry,60),morale:bounded(prior.morale,65)};
}
const validFocus=(x:unknown):x is TrainingFocus=>typeof x==='string'&&Object.hasOwn(TRAINING_FOCUS,x);
export function normalizeDevelopment(raw:unknown,book?:RosterBook):Development{
 const prior=raw&&typeof raw==='object'?raw as Partial<Development>:empty(),d=empty();
 for(const [team,r] of Object.entries(book??{}))for(const a of rosterPlayers(r))d.players[a.id]=goodCulture(prior.players?.[a.id],team);
 for(const [team,entry] of Object.entries(prior.lastTraining&&typeof prior.lastTraining==='object'?prior.lastTraining:{})){
   if(validTeam(team)&&entry?.team===team&&typeof entry.key==='string'&&validFocus(entry.focus)&&Array.isArray(entry.improved)&&entry.improved.every(x=>typeof x==='string'))d.lastTraining[team]={...entry,improved:entry.improved.slice(0,8)};
 }
 const score=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
 const games=new Map<string,RivalryGame>(),trophies=new Map<string,RivalryTrophy>();
 for(const g of Array.isArray(prior.rivalryGames)?prior.rivalryGames:[]){if(g&&validTeam(g.team)&&validTeam(g.rival)&&g.team!==g.rival&&Number.isInteger(g.year)&&typeof g.fixture==='string'&&score(g.ours)&&score(g.theirs))games.set(g.year+'|'+g.team+'|'+g.fixture,g);}
 for(const t of Array.isArray(prior.rivalryTrophies)?prior.rivalryTrophies:[]){if(t&&validTeam(t.team)&&validTeam(t.rival)&&t.team!==t.rival&&Number.isInteger(t.year)&&typeof t.name==='string'&&(t.winner===null||t.winner===t.team||t.winner===t.rival))trophies.set(t.year+'|'+t.team+'|'+t.rival,t);}
 d.rivalryGames=[...games.values()].slice(-2000);d.rivalryTrophies=[...trophies.values()].slice(-1000);
 return d;
}
export function cultureOf(s:Season,team:string,a:Athlete){return goodCulture(s.development?.players[a.id],team);}
export function condition(c:Culture){return clamp(1+(c.chemistry-60)*.0007+(c.morale-65)*.0008,.96,1.06);}
export function matchCondition(s:Season,teams:readonly string[]):Record<string,number>{
 const result:Record<string,number>={};
 for(const team of teams)for(const a of rosterPlayers(rosterFor(team,s.rosters)))result[a.id]=condition(cultureOf(s,team,a));
 return result;
}
export function teamCondition(s:Season,team:string){
 const r=rosterFor(team,s.rosters);
 const mean=(players:readonly Athlete[])=>players.reduce((sum,a)=>sum+condition(cultureOf(s,team,a)),0)/Math.max(1,players.length);
 return {attack:mean(r.offense),defend:mean(r.defense)};
}
export const trainingKey=(s:Season)=>(s.year??2027)+'|'+s.week+'|'+(s.round??'regular');
export function canTrain(s:Season){return !s.finished&&!s.draft&&!s.career?.fired&&s.development?.lastTraining[s.team]?.key!==trainingKey(s);}
export function trainWeek(s:Season,focus:TrainingFocus):Season{
 if(!validFocus(focus)||!canTrain(s))return s;
 const r=rosterFor(s.team,s.rosters),d=normalizeDevelopment(s.development,s.rosters),f=TRAINING_FOCUS[focus];
 const eligible=f.stat?rosterPlayers(r).filter(a=>f.positions.some(p=>p===a.position)&&!s.injuries?.[a.id]&&(a.age??25)<33&&a[f.stat!]<Math.min(99,a.potential??90)).sort((a,b)=>a[f.stat!]-b[f.stat!]||a.id.localeCompare(b.id)).slice(0,4):[];
 const improve=new Set(eligible.map(a=>a.id));
 const apply=(a:Athlete):Athlete=>{
   const c=goodCulture(d.players[a.id],s.team),p=personality(a),healthy=!s.injuries?.[a.id];
   if(healthy)d.players[a.id]={...c,chemistry:clamp(c.chemistry+(focus==='bonding'?5:1),0,100),morale:clamp(c.morale+(focus==='bonding'?(p==='Team-first'||p==='Captain'?7:4):improve.has(a.id)?(p==='Ambitious'?5:3):1),0,100)};
   return f.stat&&improve.has(a.id)?{...a,[f.stat]:a[f.stat]+1}:a;
 };
 const roster={offense:r.offense.map(apply),defense:r.defense.map(apply),reserves:r.reserves?.map(apply)};
 d.lastTraining[s.team]={key:trainingKey(s),team:s.team,focus,improved:eligible.map(a=>a.name)};
 return {...s,rosters:{...s.rosters,[s.team]:roster},development:d};
}
/** Called by the fixture recorder once, after the score is committed. The CPU and user share progression rules. */
export function developAfterGame(s:Season,f:Fixture){
 if(!f.score)return;
 const d=s.development??(s.development=normalizeDevelopment(undefined,s.rosters));
 for(const [team,own,other] of [[f.home,f.score.home,f.score.away],[f.away,f.score.away,f.score.home]] as const){
   for(const a of rosterPlayers(rosterFor(team,s.rosters))){
     const c=goodCulture(d.players[a.id],team),p=personality(a);
     const mood=own>other?(p==='Competitor'?6:p==='Steady'?2:4):own<other?(p==='Competitor'?-6:p==='Steady'?-1:-3):0;
     d.players[a.id]={...c,chemistry:clamp(c.chemistry+(!s.injuries?.[a.id]?2:0),0,100),morale:clamp(c.morale+mood,0,100)};
   }
 }
 recordRivalry(s,f);
}
/** Historical scores from a legacy current-season schedule can be backfilled without double-awarding morale. */
export function recordRivalry(s:Season,f:Fixture){
 if(!f.score)return;
 const d=s.development??(s.development=normalizeDevelopment(undefined,s.rosters));
 const rival= f.home===s.team?f.away:f.away===s.team?f.home:null;
 if(!rival||f.round||!(s.leagueSize===40?rivalryName(s.team,rival):isRivalry(s.team,rival)))return;
 const year=s.year??2027,team=s.team,ours=f.home===team?f.score.home:f.score.away,theirs=f.home===team?f.score.away:f.score.home;
 if(!d.rivalryGames.some(g=>g.year===year&&g.team===team&&g.fixture===f.id))d.rivalryGames.push({year,team,rival,fixture:f.id,ours,theirs});
 const scheduled=s.fixtures.filter(g=>(g.home===team&&g.away===rival)||(g.away===team&&g.home===rival));
 if(!scheduled.length||scheduled.some(g=>!g.score)||d.rivalryTrophies.some(t=>t.year===year&&t.team===team&&t.rival===rival))return;
 let wins=0,points=0;
 for(const g of scheduled){const diff=g.home===team?g.score!.home-g.score!.away:g.score!.away-g.score!.home;wins+=Math.sign(diff);points+=diff;}
 d.rivalryTrophies.push({year,team,rival,name:(rivalryName(team,rival)??'Rivalry Series')+' Trophy',winner:(wins||points)>0?team:(wins||points)<0?rival:null});
}
