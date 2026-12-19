import { rosterFor, rosterTeam, initialRosters, type RosterBook } from './rosters';
import { attributeDrive, STAT_KEYS, type BoxScore } from './player-stats';
import type { DraftState, FranchiseYear } from './draft';
import { WEATHER, fixtureWeather } from './match-day';
import { TEAMS, getTeam, validTeam, validDifficulty, ratingFactor, rivalId, type DifficultyId, type Team } from './teams';
import { opponentPossession, type PossessionProfile } from './opponent';

export const SEASON_WEEKS=10;
export const PLAYOFF_TEAMS=12;
export const SEASON_KEY='retro-flag-season-v1';
export const ROUND_NAMES=['Wild Card','Quarterfinal','Semifinal','Championship'] as const;
export type Round=typeof ROUND_NAMES[number];
/** Names are tied to stable bracket slots, so previously saved seasons need no migration. */
export const PLAYOFF_GAME_NAMES:Readonly<Record<Round,readonly string[]>>={
  'Wild Card':['Pixel Kickoff Bowl','Crossfire Bowl','Blitz City Bowl','End Zone Express Bowl'],
  'Quarterfinal':['Neon Skyline Bowl','Iron Flag Bowl','Turbo Turf Bowl','Thunder Route Bowl'],
  'Semifinal':['Golden Flag Bowl','Gridiron Crown Bowl'],
  'Championship':['Retro Flag Championship']
};
export function playoffGameName(fixture:Pick<Fixture,'id'|'round'>):string|null{
  if(!fixture.round)return null;
  const slot=Number(fixture.id.split('-')[1]);
  return PLAYOFF_GAME_NAMES[fixture.round][slot]??fixture.round;
}
export interface Score { home:number; away:number }
export interface Fixture { id:string; week:number; round?:Round; home:string; away:string; score:Score|null; box?:BoxScore }
export interface PlayerStats { games:number; touchdowns:number; completions:number; attempts:number; rushingYards:number; flags:number; interceptions:number; conversions:number }
export interface Season {
  version:1; team:string; difficulty:DifficultyId; week:number; fixtures:Fixture[];
  seeds:string[]; round:Round|null; playoffs:Fixture[]; champion:string|null; finished:boolean;
  stats:PlayerStats;
  year?:number; rosters?:RosterBook; draft?:DraftState; history?:FranchiseYear[]; draftedYear?:number;
}
export type Standing={team:string; wins:number; losses:number; ties:number; pf:number; pa:number; seed:number};
const newStats=():PlayerStats=>({games:0,touchdowns:0,completions:0,attempts:0,rushingYards:0,flags:0,interceptions:0,conversions:0});
export function makeSchedule(ids:readonly string[]=TEAMS.map(t=>t.id)):Fixture[]{
  if(ids.length!==16||new Set(ids).size!==16||!ids.every(validTeam))throw new Error('The league requires 16 distinct teams.');
  // Mirror the permanent rival pairs on the initial round-robin wheel.
  // The shuffled input changes the eight non-rival matchups, not the rival pairings.
  const pairs:[string,string][]=[],seen=new Set<string>();
  for(const id of ids){
    if(seen.has(id))continue;
    const rival=rivalId(id)!;pairs.push([id,rival]);seen.add(id);seen.add(rival);
  }
  const wheel=[...pairs.map(p=>p[0]),...pairs.map(p=>p[1]).reverse()];
  const fixtures:Fixture[]=[];
  // Week 1 is the rivalry round; weeks 2–9 are distinct non-rival rounds.
  for(let w=1;w<SEASON_WEEKS;w++){
    for(let i=0;i<wheel.length/2;i++){
      const a=wheel[i]!,b=wheel[wheel.length-1-i]!;
      const flip=(w+i)%2===0;
      fixtures.push({id:'w'+w+'-'+i,week:w,home:flip?b:a,away:flip?a:b,score:null});
    }
    wheel.splice(1,0,wheel.pop()!);
  }
  // The finale is the second rivalry matchup, reversing designated home/away.
  for(const [i,f] of fixtures.filter(f=>f.week===1).entries()){
    fixtures.push({id:'w'+SEASON_WEEKS+'-'+i,week:SEASON_WEEKS,home:f.away,away:f.home,score:null});
  }
  return fixtures;
}
export function createSeason(team:string,difficulty:DifficultyId,random:()=>number=Math.random):Season{
  if(!validTeam(team)||!validDifficulty(difficulty))throw new Error('Invalid season settings');
  const ids=TEAMS.map(t=>t.id);
  for(let i=ids.length-1;i>0;i--){const j=Math.min(i,Math.floor(random()*(i+1)));[ids[i],ids[j]]=[ids[j]!,ids[i]!];}
  return {version:1,team,difficulty,week:1,fixtures:makeSchedule(ids),seeds:[],round:null,playoffs:[],champion:null,finished:false,stats:newStats(),year:2027,rosters:initialRosters(),history:[]};
}
export function standings(s:Season):Standing[]{
  const rows=TEAMS.map(t=>({team:t.id,wins:0,losses:0,ties:0,pf:0,pa:0,seed:0}));
  const map=new Map(rows.map(r=>[r.team,r]));
  for(const f of s.fixtures){
    if(!f.score)continue;
    const a=map.get(f.home)!,b=map.get(f.away)!,{home,away}=f.score;
    a.pf+=home;a.pa+=away;b.pf+=away;b.pa+=home;
    if(home>away){a.wins++;b.losses++}else if(away>home){b.wins++;a.losses++}else{a.ties++;b.ties++;}
  }
  rows.sort((a,b)=>(b.wins+b.ties*.5)-(a.wins+a.ties*.5)||(b.pf-b.pa)-(a.pf-a.pa)||b.pf-a.pf||a.team.localeCompare(b.team));
  return rows.map((r,i)=>({...r,seed:i+1}));
}
export function possessionProfile(attack:Team,defense:Team,difficulty=1):PossessionProfile{
  const pass=ratingFactor(attack.ratings.passing,.009)/ratingFactor(defense.ratings.coverage,.007)*difficulty;
  const run=ratingFactor(attack.ratings.rushing,.009)*ratingFactor(attack.ratings.speed,.004)/ratingFactor(defense.ratings.flags,.006)*difficulty;
  return {pass,run,runPreference:Math.max(.19,Math.min(.58,.35+(attack.ratings.rushing-attack.ratings.passing)*.009))};
}
/** Rules-aware simulated match: five possessions each, including conversions. No fabricated fixed scores. */
export function simulateMatch(home:string,away:string,random:()=>number=Math.random,playoff=false,weather:{speed:number;catching:number}=WEATHER.clear,box?:BoxScore,rosters?:RosterBook,seed=1):Score{
  const a=rosterTeam(home,rosters),b=rosterTeam(away,rosters),field={length:60,midfield:30,start:5};
  const result={home:0,away:0};let start=5;
  for(let d=0;d<10;d++){
    const isHome=d%2===0,profile=possessionProfile(isHome?a:b,isHome?b:a);
    profile.pass*=weather.catching;profile.run*=weather.speed;profile.penalties=true;
    const drive=opponentPossession(start,field,random,profile);
    if(box)attributeDrive(box,drive,rosterFor(isHome?home:away,rosters),rosterFor(isHome?away:home,rosters),isHome?home:away,isHome?away:home,seed*31+d);
    let points=drive.points;
    if(drive.result==='touchdown'){
      const two=random()<.23,success=random()<Math.min(.9,(two?.38:.55)*(two?Math.max(profile.pass,profile.run):profile.pass));
      points+=success?(two?2:1):0;
    }
    result[isHome?'home':'away']+=points;
    start=drive.result==='touchdown'||drive.result==='punt'?5:Math.min(59,Math.max(1,60-drive.end));
  }
  // Tied CPU playoff games simulate a one-point conversion shootout. Bounded fallback avoids endless seeded RNG ties.
  if(playoff&&result.home===result.away){
    const p=possessionProfile(a,b).pass,q=possessionProfile(b,a).pass;
    for(let i=0;i<12&&result.home===result.away;i++){
      result.home+=random()<Math.min(.9,.55*p)?1:0;
      result.away+=random()<Math.min(.9,.55*q)?1:0;
    }
    if(result.home===result.away)result[random()<p/(p+q)?'home':'away']++;
  }
  return result;
}
function winner(f:Fixture):string{
  if(!f.score||f.score.home===f.score.away)throw new Error('A playoff match must have a winner.');
  return f.score.home>f.score.away?f.home:f.away;
}
function pairRound(s:Season,round:Round,teams:string[]):Fixture[]{
  const ordered=[...teams].sort((a,b)=>s.seeds.indexOf(a)-s.seeds.indexOf(b));
  return ordered.slice(0,ordered.length/2).map((t,i)=>({id:'p'+ROUND_NAMES.indexOf(round)+'-'+i,week:SEASON_WEEKS+ROUND_NAMES.indexOf(round)+1,round,home:t,away:ordered[ordered.length-1-i]!,score:null}));
}
export function currentFixture(s:Season):Fixture|undefined{
  if(s.finished)return;
  const candidates=s.round?s.playoffs.filter(f=>f.round===s.round):s.fixtures.filter(f=>f.week===s.week);
  return candidates.find(f=>!f.score&&(f.home===s.team||f.away===s.team));
}
export function nextOpponent(s:Season):string|undefined{const f=currentFixture(s);return f?(f.home===s.team?f.away:f.home):undefined;}
export function playerAlive(s:Season):boolean{
  if(!s.round)return !s.finished;
  if(s.finished)return s.champion===s.team;
  if(!s.seeds.includes(s.team))return false;
  return !s.playoffs.some(f=>f.score&&(f.home===s.team||f.away===s.team)&&winner(f)!==s.team);
}
function clone(s:Season):Season{return JSON.parse(JSON.stringify(s)) as Season;}
/** Advance exactly one week/round, only after user game is resolved or when the user has a bye/is eliminated. */
function advance(s:Season,random:()=>number){
  const matches=s.round?s.playoffs.filter(f=>f.round===s.round):s.fixtures.filter(f=>f.week===s.week);
  for(const f of matches)if(!f.score){f.box={};f.score=simulateMatch(f.home,f.away,random,!!f.round,WEATHER[fixtureWeather(f.id,f.week,s.year)],f.box,s.rosters,f.week*10+Number(f.id.split('-')[1]));}
  if(!s.round){
    if(s.week<SEASON_WEEKS){s.week++;return;}
    s.seeds=standings(s).slice(0,PLAYOFF_TEAMS).map(r=>r.team);
    s.round='Wild Card';s.playoffs=pairRound(s,'Wild Card',s.seeds.slice(4));return;
  }
  const winners=matches.map(winner);
  if(s.round==='Championship'){s.champion=winners[0]!;s.finished=true;return;}
  const next=ROUND_NAMES[ROUND_NAMES.indexOf(s.round)+1]!;
  const remaining=s.round==='Wild Card'?[...s.seeds.slice(0,4),...winners]:winners;
  s.round=next;s.playoffs.push(...pairRound(s,next,remaining));
}
/** Scores are from the player's perspective, even when scheduled as visitor. Idempotent fixture check. */
export function recordGame(s:Season,fixtureId:string,points:number,opponentPoints:number,stats:Omit<PlayerStats,'games'>,random:()=>number=Math.random,box?:BoxScore):Season{
  const current=currentFixture(s);
  if(s.draft||!current||current.id!==fixtureId||!Number.isInteger(points)||!Number.isInteger(opponentPoints)||points<0||opponentPoints<0||(current.round&&points===opponentPoints))return s;
  const next=clone(s),f=currentFixture(next)!;
  if(box)f.box=JSON.parse(JSON.stringify(box));
  f.score=f.home===next.team?{home:points,away:opponentPoints}:{home:opponentPoints,away:points};
  next.stats.games++;
  for(const key of Object.keys(stats) as (keyof typeof stats)[])next.stats[key]+=stats[key];
  advance(next,random);return next;
}
export function simulateRound(s:Season,random:()=>number=Math.random):Season{
  if(s.finished||s.draft||currentFixture(s))return s;
  const next=clone(s);advance(next,random);return next;
}
export function rosterSchedule(s:Season):Fixture[]{return s.fixtures.filter(f=>f.home===s.team||f.away===s.team);}
export function playoffSeed(s:Season,id:string):number{return s.seeds.indexOf(id)+1;}

/** Reject incompatible/corrupt saves rather than breaking the game on load. */
export function readSeason(raw:string|null):Season|null{
  try{
    if(!raw)return null;const s=JSON.parse(raw) as Season;
    if(s.version!==1||!validTeam(s.team)||!validDifficulty(s.difficulty)||!Number.isInteger(s.week)||s.week<1||s.week>SEASON_WEEKS||typeof s.finished!=='boolean')return null;
    const goodScore=(x:Score|null)=>x===null||(!!x&&Number.isInteger(x.home)&&Number.isInteger(x.away)&&x.home>=0&&x.away>=0);
    const goodFixture=(f:Fixture)=>!!f&&typeof f.id==='string'&&validTeam(f.home)&&validTeam(f.away)&&f.home!==f.away&&Number.isInteger(f.week)&&goodScore(f.score);
    if(!Array.isArray(s.fixtures)||s.fixtures.length!==80||!s.fixtures.every(f=>goodFixture(f)&&!f.round&&f.week>=1&&f.week<=10))return null;
    if(new Set(s.fixtures.map(f=>f.id)).size!==80||!Array.isArray(s.playoffs)||!s.playoffs.every(f=>goodFixture(f)&&ROUND_NAMES.includes(f.round!)&&(!f.score||f.score.home!==f.score.away)))return null;
    if(!Array.isArray(s.seeds)||s.seeds.some(id=>!validTeam(id))||new Set(s.seeds).size!==s.seeds.length||!(s.round===null||ROUND_NAMES.includes(s.round)))return null;
    if(s.round?(s.seeds.length!==12||!s.playoffs.some(f=>f.round===s.round)):(s.seeds.length!==0||s.playoffs.length!==0||s.finished))return null;
    if(s.finished?(!validTeam(s.champion)||!s.seeds.includes(s.champion)):s.champion!==null)return null;
    if(!s.stats||Object.keys(newStats()).some(k=>!Number.isFinite(s.stats[k as keyof PlayerStats])))return null;
    for(let w=1;w<=10;w++){const fs=s.fixtures.filter(f=>f.week===w);if(fs.length!==8||new Set(fs.flatMap(f=>[f.home,f.away])).size!==16)return null;}
    const goodRoster=(book:RosterBook)=>TEAMS.every(t=>{
      const r=book[t.id];if(!r||!Array.isArray(r.offense)||!Array.isArray(r.defense)||r.offense.length!==5||r.defense.length!==5)return false;
      return [...r.offense,...r.defense].every(a=>a&&typeof a.id==='string'&&typeof a.name==='string'&&Number.isInteger(a.number)&&['QB','WR','RB','FLEX','RUSH','CB','S'].includes(a.position)&&['passing','rushing','speed','coverage','flags','catching'].every(k=>Number.isFinite(a[k as keyof typeof a])));
    });
    if(s.year!==undefined&&(!Number.isInteger(s.year)||s.year<2027))return null;
    if(s.rosters&&!goodRoster(s.rosters))return null;
    if(s.draft&&(!goodRoster(s.draft.rosters)||!Array.isArray(s.draft.order)||s.draft.order.length!==16||new Set(s.draft.order).size!==16||!s.draft.order.every(validTeam)||!Array.isArray(s.draft.pool)||!Array.isArray(s.draft.picks)||s.draft.picks.length>80))return null;
    for(const f of [...s.fixtures,...s.playoffs])if(f.box&&Object.values(f.box).some(p=>!p||typeof p.id!=='string'||typeof p.name!=='string'||!validTeam(p.team)||STAT_KEYS.some(k=>!Number.isFinite(p[k]))))return null;
    s.year??=2027;s.rosters??=initialRosters();s.history??=[];
    return s;
  }catch{return null;}
}
