import { archetypePossessionFactor, clutchSituation } from './archetypes';
import { normalizeDevelopment, developAfterGame, recordRivalry, teamCondition, type Development } from './development';
import { coachTrainingFactors, earnCoachXP, normalizeTraining } from './coach-skills';
import { starTeam,starFor } from './star-players';
import { DEFAULT_RULES,parseRules,type LeagueRules } from './customization';
import { adjustCareer,newCareer,normalizeCarousel,carouselRatings,type Career } from './career';
import { conferenceSchedule, expandedSchedule, expandedDivision, EXPANDED_CONFERENCES } from './conferences';
import { initialDynasty, withSalaries, type Dynasty } from './dynasty';
import { healthyBook, availableRoster, recoverGame, rollInjury, type Injury, type InjuryBook } from './health';
import type { Legacy } from './legacy';
import { rosterFor, rosterTeam, initialRosters, normalizeRosters, type RosterBook } from './rosters';
import { attributeDrive, STAT_KEYS, type BoxScore } from './player-stats';
import type { DraftState, FranchiseYear } from './draft';
import { normalizedScouting } from './draft-combine';
import { WEATHER, fixtureWeather } from './match-day';
import { TEAMS, getTeam, validTeam, validDifficulty, difficultyFor, ratingFactor, rivalId, type DifficultyId, type Team } from './teams';
import { opponentPossession, type PossessionProfile } from './opponent';

export const SEASON_WEEKS=21;
export const REGULAR_GAMES=20;
export const PLAYOFF_TEAMS=32;
export const SEASON_KEY='retro-flag-season-v1';
export const ROUND_NAMES=['Wild Card','Round of 16','Quarterfinal','Semifinal','Championship'] as const;
export type Round=typeof ROUND_NAMES[number];
/** Names are tied to stable bracket slots, so previously saved seasons need no migration. */
export const PLAYOFF_GAME_NAMES:Readonly<Record<Round,readonly string[]>>={
  'Wild Card':['Pixel Kickoff Bowl','Crossfire Bowl','Blitz City Bowl','End Zone Express Bowl','Copper Canyon Bowl','Lakeshore Bowl','Sunset Sprint Bowl','Moonlight Bowl','Prairie Classic Bowl','Summit Sprint Bowl','Midnight Flag Bowl','Redwood Bowl','Sunrise Bowl','Capital Cup Bowl','Iron Trail Bowl','Neon Rush Bowl'],
  'Round of 16':['Harbor Classic Bowl','Glacier Bowl','River City Bowl','Lightning Bowl','Pinecrest Bowl','Beacon Bowl','Starlight Bowl','Ironwood Bowl'],
  'Quarterfinal':['Neon Skyline Bowl','Iron Flag Bowl','Turbo Turf Bowl','Thunder Route Bowl'],
  'Semifinal':['Golden Flag Bowl','Gridiron Crown Bowl'],
  'Championship':['Retro Flag Championship']
};
export function playoffGameName(fixture:Pick<Fixture,'id'|'round'|'consolation'|'consolationFinal'>):string|null{
  if(!fixture.round)return null;
  if(fixture.consolation)return (fixture.consolationFinal??fixture.round==='Quarterfinal')?'Comet Cup Championship':'Comet Cup · '+fixture.round;
  const slot=Number(fixture.id.split('-')[1]);
  return PLAYOFF_GAME_NAMES[fixture.round][slot]??fixture.round;
}
export interface Score { home:number; away:number }
export interface Fixture { id:string; week:number; round?:Round; consolation?:boolean; consolationFinal?:boolean; home:string; away:string; score:Score|null; box?:BoxScore; injuries?:Injury[] }
export interface PlayerStats { games:number; touchdowns:number; completions:number; attempts:number; rushingYards:number; flags:number; interceptions:number; conversions:number }
export interface Season {
  version:1; team:string; difficulty:DifficultyId; week:number; fixtures:Fixture[];
  seeds:string[]; round:Round|null; playoffs:Fixture[]; champion:string|null; finished:boolean;
  stats:PlayerStats;
  rules?:LeagueRules; year?:number; rosters?:RosterBook; draft?:DraftState; history?:FranchiseYear[]; draftedYear?:number; leagueSize?:16|24|40; consolationSeeds?:string[]; consolationChampion?:string; divisionChampions?:Record<string,string>; conferenceChampions?:Record<string,string>; career?:Career; injuries?:InjuryBook; legacy?:Legacy; dynasty?:Dynasty; allStar?:{atlantic:number;continental:number}; conferenceFormat?:boolean; development?:Development;
}
export type Standing={team:string; wins:number; losses:number; ties:number; pf:number; pa:number; seed:number};
const newStats=():PlayerStats=>({games:0,touchdowns:0,completions:0,attempts:0,rushingYards:0,flags:0,interceptions:0,conversions:0});
export function leagueSize(s:Season):16|24|40{return s.leagueSize??(s.fixtures.length===400?40:s.fixtures.length===80?16:24);}
export const seasonWeeks=(s:Season)=>leagueSize(s)===40?21:s.fixtures.length===180?15:10;
export const leagueTeams=(s:Season)=>TEAMS.slice(0,leagueSize(s));
export const byeCount=(s:Season)=>leagueSize(s)===40?0:leagueSize(s)===16?4:8;
export const playoffCount=(s:Season)=>leagueSize(s)===40?(s.rules?.playoffTeams??32):leagueSize(s)===16?12:24;
export const roundsFor=(s:Season):readonly Round[]=>leagueSize(s)===16?ROUND_NAMES.filter(r=>r!=='Round of 16'):leagueSize(s)===40&&playoffCount(s)===16?ROUND_NAMES.filter(r=>r!=='Wild Card'):ROUND_NAMES;
export const bowlsFor=(s:Season,r:Round)=>r==='Wild Card'&&leagueSize(s)!==40?PLAYOFF_GAME_NAMES[r].slice(0,leagueSize(s)===16?4:8):PLAYOFF_GAME_NAMES[r];
export function makeSchedule(ids:readonly string[]=TEAMS.map(t=>t.id)):Fixture[]{
  if(ids.length===40&&new Set(ids).size===40&&ids.every(validTeam))return expandedSchedule(ids);
  if(![16,24].includes(ids.length)||new Set(ids).size!==ids.length||!ids.every(validTeam)||!ids.every(id=>ids.includes(rivalId(id)!)))throw new Error('The league requires complete rival pairs.');
  if(ids.length===24)return conferenceSchedule(ids);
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
  for(let w=1;w<10;w++){
    for(let i=0;i<wheel.length/2;i++){
      const a=wheel[i]!,b=wheel[wheel.length-1-i]!;
      const flip=(w+i)%2===0;
      fixtures.push({id:'w'+w+'-'+i,week:w,home:flip?b:a,away:flip?a:b,score:null});
    }
    wheel.splice(1,0,wheel.pop()!);
  }
  // The finale is the second rivalry matchup, reversing designated home/away.
  for(const [i,f] of fixtures.filter(f=>f.week===1).entries()){
    fixtures.push({id:'w10-'+i,week:10,home:f.away,away:f.home,score:null});
  }
  return fixtures;
}
export function createSeason(team:string,difficulty:DifficultyId,random:()=>number=Math.random,size:24|40=40,rules?:LeagueRules):Season{
  if(!TEAMS.slice(0,size).some(t=>t.id===team)||!validDifficulty(difficulty))throw new Error('Invalid season settings');
  const ids=TEAMS.slice(0,size).map(t=>t.id);
  for(let i=ids.length-1;i>0;i--){const j=Math.min(i,Math.floor(random()*(i+1)));[ids[i],ids[j]]=[ids[j]!,ids[i]!];}
  const rosters=withSalaries(initialRosters(size===40));
  return {version:1,team,difficulty,week:1,fixtures:makeSchedule(ids),seeds:[],round:null,playoffs:[],champion:null,finished:false,stats:newStats(),year:2027,rosters,development:normalizeDevelopment(undefined,rosters),history:[],leagueSize:size,injuries:{},dynasty:initialDynasty(),conferenceFormat:true,career:size===40?newCareer(team):undefined,rules:rules?parseRules(rules)??undefined:undefined};
}
export function standings(s:Season):Standing[]{
  const rows=leagueTeams(s).map(t=>({team:t.id,wins:0,losses:0,ties:0,pf:0,pa:0,seed:0}));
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
export function simulateMatch(home:string,away:string,random:()=>number=Math.random,playoff=false,weather:{speed:number;catching:number}=WEATHER.clear,box?:BoxScore,rosters?:RosterBook,seed=1,health?:{book:InjuryBook;events:Injury[]},context?:{user:string;difficulty:DifficultyId;conversions:{home:number;away:number};training?:{attack:number;defend:number}},timed=false,neutral=false,rules?:LeagueRules,culture?:Record<string,{attack:number;defend:number}>):Score{
  if(rules?.injuries===false)health=undefined;
  const active=health?healthyBook(rosters,health.book,[home,away]):rosters;
  const a=starTeam(home,active,starFor(home,rosters)),b=starTeam(away,active,starFor(away,rosters)),field=timed?{length:80,midfield:40,start:5}:{length:60,midfield:30,start:5};
  const result={home:0,away:0};let start=5,seconds=240*(rules?.quarterMinutes??3);
  const homeRoster=rosterFor(home,active),awayRoster=rosterFor(away,active);
  const regularTraits=[archetypePossessionFactor(homeRoster,awayRoster),archetypePossessionFactor(awayRoster,homeRoster)];
  const clutchTraits=[archetypePossessionFactor(homeRoster,awayRoster,true),archetypePossessionFactor(awayRoster,homeRoster,true)];
  const factor=(isHome:boolean)=>(isHome&&!neutral?1.025:1)*(context&&(isHome?home:away)!==context.user?difficultyFor(context.difficulty).simulation:1);
  const conversion=(side:'home'|'away')=>{if(context)context.conversions[side]++;};
  const applyTraining=(profile:PossessionProfile,isHome:boolean)=>{
    const attack=isHome?home:away,defend=isHome?away:home;
    const training=context?.training?(attack===context.user?context.training.attack:1/context.training.defend):1;
    const factor=training*(culture?.[attack]?.attack??1)/(culture?.[defend]?.defend??1);
    profile.pass*=factor;profile.run*=factor;
  };
  for(let d=0;d<(timed?50:10)&&(!timed||seconds>0);d++){
    const isHome=d%2===0,profile=possessionProfile(isHome?a:b,isHome?b:a,factor(isHome));
    const traits=(clutchSituation(result.home,result.away,timed?seconds<=60:d>=8,false)?clutchTraits:regularTraits)[Number(!isHome)]!;profile.pass*=traits.pass;profile.run*=traits.run;
    applyTraining(profile,isHome);profile.pass*=weather.catching;profile.run*=weather.speed;profile.penalties=rules?.penalties??true;if(timed&&weather.catching<1)profile.runPreference=Math.min(.75,profile.runPreference+.12);
    const drive=opponentPossession(start,field,random,profile);
    if(box)attributeDrive(box,drive,rosterFor(isHome?home:away,active),rosterFor(isHome?away:home,active),isHome?home:away,isHome?away:home,seed*31+d);
    seconds-=Math.max(12,drive.plays.reduce((n,p)=>n+(p.result==='punt'?0:p.result==='incomplete'?4:12),0));
    let points=drive.points;
    if(drive.result==='touchdown'){
      const two=random()<.23,success=random()<Math.min(.9,(two?.38:.55)*(two?Math.max(profile.pass,profile.run):profile.pass));
      points+=success?(two?2:1):0;if(success)conversion(isHome?'home':'away');
    }
    if(drive.result==='safety')result[isHome?'away':'home']+=2;else result[isHome?'home':'away']+=points;
    if(health){const players=[...rosterFor(isHome?home:away,active).offense,...rosterFor(isHome?away:home,active).defense].filter(p=>!p.id.startsWith('emergency-')&&!health.events.some(i=>i.id===p.id));for(const p of drive.plays)if(p.result!=='punt'&&p.result!=='penalty'){const injury=rollInjury(random,players.filter(a=>!health.events.some(i=>i.id===a.id)),a=>rosterFor(home,active).offense.concat(rosterFor(home,active).defense).some(x=>x.id===a.id)?home:away);if(injury)health.events.push(injury);}}
    start=drive.result==='touchdown'||drive.result==='punt'||drive.result==='safety'?5:Math.min(field.length-1,Math.max(1,field.length-drive.end));
  }
  // NCAA-style paired overtime; 25 yards to goal, mandatory two in OT2, two-point shootout thereafter.
  for(let ot=1;result.home===result.away&&ot<=14;ot++){
    for(const isHome of [true,false]){
      const profile=possessionProfile(isHome?a:b,isHome?b:a,factor(isHome)),side=isHome?'home':'away';
      const traits=clutchTraits[Number(!isHome)]!;profile.pass*=traits.pass;profile.run*=traits.run;
      applyTraining(profile,isHome);profile.pass*=weather.catching;profile.run*=weather.speed;profile.penalties=rules?.penalties??true;if(timed&&weather.catching<1)profile.runPreference=Math.min(.75,profile.runPreference+.12);profile.noPunt=true;
      if(ot>=3){if(random()<Math.min(.9,.38*Math.max(profile.pass,profile.run))){result[side]+=2;conversion(side);}continue;}
      const drive=opponentPossession(field.length-25,field,random,profile);
      if(box)attributeDrive(box,drive,rosterFor(isHome?home:away,active),rosterFor(isHome?away:home,active),isHome?home:away,isHome?away:home,seed*31+10+ot*2+Number(isHome));
      if(drive.result==='safety')result[isHome?'away':'home']+=2;
      else if(drive.result==='touchdown'){result[side]+=6;const two=ot===2||random()<.23;if(random()<Math.min(.9,(two?.38:.55)*(two?Math.max(profile.pass,profile.run):profile.pass))){result[side]+=two?2:1;conversion(side);}}
    }
  }
  // Bounded shootout fallback for pathological RNG inputs, always a two-point score.
  if(result.home===result.away)result[random()<.5?'home':'away']+=2;
  return result;
}
function winner(f:Fixture):string{
  if(!f.score||f.score.home===f.score.away)throw new Error('A playoff match must have a winner.');
  return f.score.home>f.score.away?f.home:f.away;
}
function pairRound(s:Season,round:Round,teams:string[],consolation=false):Fixture[]{
  if(leagueSize(s)===40){
    const seeds=consolation?s.consolationSeeds??[]:s.seeds;
    const groups=round==='Championship'||consolation&&round===(playoffCount(s)===16?'Semifinal':'Quarterfinal')?[teams]:EXPANDED_CONFERENCES.map(c=>teams.filter(t=>expandedDivision(t)?.conference===c.name));
    const pairs=groups.flatMap(group=>{const ordered=[...group].sort((a,b)=>seeds.indexOf(a)-seeds.indexOf(b));return ordered.slice(0,ordered.length/2).map((t,i)=>[t,ordered[ordered.length-1-i]!] as const);});
    return pairs.map(([home,away],i)=>({id:(consolation?'c':'p')+roundsFor(s).indexOf(round)+'-'+i,week:seasonWeeks(s)+roundsFor(s).indexOf(round)+1,round,consolation,...(consolation?{consolationFinal:round===(playoffCount(s)===16?'Semifinal':'Quarterfinal')}:{}),home,away,score:null}));
  }
  const ordered=[...teams].sort((a,b)=>s.seeds.indexOf(a)-s.seeds.indexOf(b));
  return ordered.slice(0,ordered.length/2).map((t,i)=>({id:'p'+roundsFor(s).indexOf(round)+'-'+i,week:seasonWeeks(s)+roundsFor(s).indexOf(round)+1,round,home:t,away:ordered[ordered.length-1-i]!,score:null}));
}
export function currentFixture(s:Season):Fixture|undefined{
  if(s.finished)return;
  const candidates=s.round?s.playoffs.filter(f=>f.round===s.round):s.fixtures.filter(f=>f.week===s.week);
  return candidates.find(f=>!f.score&&(f.home===s.team||f.away===s.team));
}
export function nextOpponent(s:Season):string|undefined{const f=currentFixture(s);return f?(f.home===s.team?f.away:f.home):undefined;}
export function playerAlive(s:Season):boolean{
  if(!s.round)return !s.finished;
  if(s.finished)return s.champion===s.team||s.consolationChampion===s.team;
  if(!s.seeds.includes(s.team)&&!s.consolationSeeds?.includes(s.team))return false;
  return !s.playoffs.some(f=>f.score&&(f.home===s.team||f.away===s.team)&&winner(f)!==s.team);
}
function clone(s:Season):Season{return JSON.parse(JSON.stringify(s)) as Season;}

function fixtureCondition(s:Season,team:string){
  const culture=teamCondition(s,team),staff=carouselRatings(s,team);
  return {attack:culture.attack*staff.attack,defend:culture.defend*staff.defend};
}
/** Advance exactly one week/round, only after user game is resolved or when the user has a bye/is eliminated. */
function advance(s:Season,random:()=>number){
  const matches=s.round?s.playoffs.filter(f=>f.round===s.round):s.fixtures.filter(f=>f.week===s.week);
  for(const f of matches)if(!f.score){
    f.box={};const health={book:s.injuries??{},events:[] as Injury[]};
    f.score=simulateMatch(f.home,f.away,random,!!f.round,WEATHER[fixtureWeather(f.id,f.week,s.year)],f.box,s.rosters,f.week*24+Number(f.id.split('-')[1]),health,undefined,leagueSize(s)===40,!!f.round&&f.round!==roundsFor(s)[0],s.rules,{[f.home]:fixtureCondition(s,f.home),[f.away]:fixtureCondition(s,f.away)});
    f.injuries=health.events;s.injuries=recoverGame(health.book,[f.home,f.away],health.events);developAfterGame(s,f);
  }
  if(!s.round){
    if(s.week<seasonWeeks(s)){adjustCareer(s,random);s.week++;return;}
    const rows=standings(s);
    if(leagueSize(s)===40){
      const qualified=EXPANDED_CONFERENCES.flatMap(c=>rows.filter(r=>expandedDivision(r.team)?.conference===c.name).slice(0,playoffCount(s)/2).map(r=>r.team));
      s.seeds=rows.filter(r=>qualified.includes(r.team)).map(r=>r.team);
      s.consolationSeeds=s.rules?.consolation===false?[]:EXPANDED_CONFERENCES.flatMap(c=>rows.filter(r=>expandedDivision(r.team)?.conference===c.name&&!qualified.includes(r.team)).slice(-4).map(r=>r.team));
      s.divisionChampions=Object.fromEntries(EXPANDED_CONFERENCES.flatMap(c=>c.divisions.map(d=>[c.name+' '+d.name,rows.find(r=>(d.teams as readonly string[]).includes(r.team))!.team])));
      s.round=roundsFor(s)[0]!;s.playoffs=[...pairRound(s,s.round,s.seeds),...pairRound(s,s.round,s.consolationSeeds,true)];adjustCareer(s,random);return;
    }
    s.seeds=rows.slice(0,playoffCount(s)).map(r=>r.team);
    s.round='Wild Card';s.playoffs=pairRound(s,'Wild Card',s.seeds.slice(byeCount(s)));return;
  }
  const winners=matches.filter(f=>!f.consolation).map(winner);
  if(leagueSize(s)===40){
    const consolation=matches.filter(f=>f.consolation).map(winner);
    if(s.round===(playoffCount(s)===16?'Semifinal':'Quarterfinal')&&consolation.length)s.consolationChampion=consolation[0];
    if(s.round==='Semifinal')s.conferenceChampions=Object.fromEntries(winners.map(t=>[expandedDivision(t)!.conference,t]));
    if(s.round==='Championship'){s.champion=winners[0]!;s.finished=true;adjustCareer(s,random);return;}
    const next=roundsFor(s)[roundsFor(s).indexOf(s.round)+1]!;
    s.round=next;s.playoffs.push(...pairRound(s,next,winners));
    if(consolation.length>1)s.playoffs.push(...pairRound(s,next,consolation,true));return;
  }
  if(s.round==='Championship'){s.champion=winners[0]!;s.finished=true;adjustCareer(s,random);return;}
  const next=roundsFor(s)[roundsFor(s).indexOf(s.round)+1]!;
  const remaining=s.round==='Wild Card'?[...s.seeds.slice(0,byeCount(s)),...winners]:winners;
  s.round=next;s.playoffs.push(...pairRound(s,next,remaining));
}
/** Scores are from the player's perspective, even when scheduled as visitor. Idempotent fixture check. */
export function recordGame(s:Season,fixtureId:string,points:number,opponentPoints:number,stats:Omit<PlayerStats,'games'>,random:()=>number=Math.random,box?:BoxScore,injuries:Injury[]=[]):Season{
  const current=currentFixture(s);
  if(s.draft||!current||current.id!==fixtureId||!Number.isInteger(points)||!Number.isInteger(opponentPoints)||points<0||opponentPoints<0||(current.round&&points===opponentPoints))return s;
  const next=clone(s),f=currentFixture(next)!;
  if(box)f.box=JSON.parse(JSON.stringify(box));
  f.injuries=injuries;next.injuries=recoverGame(next.injuries??{},[f.home,f.away],injuries);
  f.score=f.home===next.team?{home:points,away:opponentPoints}:{home:opponentPoints,away:points};
  developAfterGame(next,f);
  next.stats.games++;if(next.career)next.career=earnCoachXP(next.career,points>opponentPoints);
  for(const key of Object.keys(stats) as (keyof typeof stats)[])next.stats[key]+=stats[key];
  advance(next,random);return next;
}
export function simulateRound(s:Season,random:()=>number=Math.random):Season{
  if(s.finished||s.draft||currentFixture(s))return s;
  const next=clone(s);advance(next,random);return next;
}
/** Resolve an entire week including the controlled team's fixture, or a playoff round. */
export function simulateWeek(s:Season,random:()=>number=Math.random):Season{
  if(s.finished||s.draft)return s;
  const f=currentFixture(s);
  if(!f)return simulateRound(s,random);
  const box:BoxScore={},health={book:s.injuries??{},events:[] as Injury[]},conversions={home:0,away:0};
  const score=simulateMatch(f.home,f.away,random,!!f.round,WEATHER[fixtureWeather(f.id,f.week,s.year)],box,s.rosters,f.week*24+Number(f.id.split('-')[1]),health,{user:s.team,difficulty:s.difficulty,conversions,training:coachTrainingFactors(s.career)},leagueSize(s)===40,!!f.round&&f.round!==roundsFor(s)[0],s.rules,{[f.home]:fixtureCondition(s,f.home),[f.away]:fixtureCondition(s,f.away)});
  const players=Object.values(box).filter(p=>p.team===s.team);
  const sums=(k:keyof typeof players[number])=>players.reduce((n,p)=>n+Number(p[k]??0),0);
  const home=f.home===s.team;
  return recordGame(s,f.id,home?score.home:score.away,home?score.away:score.home,{touchdowns:sums('passTD')+sums('rushTD'),completions:sums('completions'),attempts:sums('attempts'),rushingYards:sums('rushYards'),flags:sums('flags'),interceptions:sums('picks'),conversions:conversions[home?'home':'away']},random,box,health.events);
}
export function rosterSchedule(s:Season):Fixture[]{return s.fixtures.filter(f=>f.home===s.team||f.away===s.team);}
export function playoffSeed(s:Season,id:string):number{return s.seeds.includes(id)?s.seeds.indexOf(id)+1:s.consolationSeeds?.includes(id)?s.seeds.length+s.consolationSeeds.indexOf(id)+1:0;}

/** Reject incompatible/corrupt saves rather than breaking the game on load. */
export function readSeason(raw:string|null):Season|null{
  try{
    if(!raw)return null;const s=JSON.parse(raw) as Season;if(s.rules&&!parseRules(s.rules))return null;
    if(s.version!==1||!validTeam(s.team)||!validDifficulty(s.difficulty)||!Number.isInteger(s.week)||s.week<1||s.week>SEASON_WEEKS||typeof s.finished!=='boolean')return null;
    const goodScore=(x:Score|null)=>x===null||(!!x&&Number.isInteger(x.home)&&Number.isInteger(x.away)&&x.home>=0&&x.away>=0);
    const goodFixture=(f:Fixture)=>!!f&&typeof f.id==='string'&&validTeam(f.home)&&validTeam(f.away)&&f.home!==f.away&&Number.isInteger(f.week)&&goodScore(f.score);
    if(!Array.isArray(s.fixtures)||![80,120,180,400].includes(s.fixtures.length)||!s.fixtures.every(f=>goodFixture(f)&&!f.round&&f.week>=1&&f.week<=seasonWeeks(s)))return null;
    s.leagueSize=s.fixtures.length===400?40:s.fixtures.length===80?16:24;s.conferenceFormat=s.fixtures.length===180||s.leagueSize===40;if(s.week>seasonWeeks(s)||!leagueTeams(s).some(t=>t.id===s.team))return null;
    const ids=new Set(leagueTeams(s).map(t=>t.id));if(s.fixtures.some(f=>!ids.has(f.home)||!ids.has(f.away)))return null;
    if(new Set(s.fixtures.map(f=>f.id)).size!==s.fixtures.length||!Array.isArray(s.playoffs)||!s.playoffs.every(f=>goodFixture(f)&&ROUND_NAMES.includes(f.round!)&&(!f.score||f.score.home!==f.score.away)))return null;
    if(!Array.isArray(s.seeds)||s.seeds.some(id=>!validTeam(id))||new Set(s.seeds).size!==s.seeds.length||!(s.round===null||ROUND_NAMES.includes(s.round)))return null;
    if(s.round?(s.seeds.length!==playoffCount(s)||!s.playoffs.some(f=>f.round===s.round)):(s.seeds.length!==0||s.playoffs.length!==0||s.finished))return null;
    if(s.finished?(!validTeam(s.champion)||!s.seeds.includes(s.champion)):s.champion!==null)return null;
    if(!s.stats||Object.keys(newStats()).some(k=>!Number.isFinite(s.stats[k as keyof PlayerStats])))return null;
    for(let w=1;w<=seasonWeeks(s);w++){const fs=s.fixtures.filter(f=>f.week===w);if((leagueSize(s)!==40&&fs.length!==leagueSize(s)/2)||(leagueSize(s)===40&&fs.length!==(w===11||w===12?10:20))||new Set(fs.flatMap(f=>[f.home,f.away])).size!==fs.length*2)return null;}
    if(leagueSize(s)===40){
      if(TEAMS.some(t=>s.fixtures.filter(f=>f.home===t.id||f.away===t.id).length!==20||s.fixtures.filter(f=>f.home===t.id).length!==10))return null;
      if(s.round&&(!Array.isArray(s.consolationSeeds)||s.consolationSeeds.length!==(s.rules?.consolation===false?0:8)||s.consolationSeeds.some(id=>!validTeam(id))||new Set([...s.seeds,...s.consolationSeeds]).size!==playoffCount(s)+(s.rules?.consolation===false?0:8)))return null;
      if(s.consolationChampion&&!s.consolationSeeds?.includes(s.consolationChampion))return null;
    }
    const goodRoster=(book:RosterBook)=>leagueTeams(s).every(t=>{
      const r=book[t.id];if(!r||!Array.isArray(r.offense)||!Array.isArray(r.defense)||r.offense.length!==5||r.defense.length!==5)return false;
      return [...r.offense,...r.defense].every(a=>a&&typeof a.id==='string'&&typeof a.name==='string'&&Number.isInteger(a.number)&&['QB','WR','RB','FLEX','RUSH','CB','S'].includes(a.position)&&['passing','rushing','speed','coverage','flags','catching'].every(k=>Number.isFinite(a[k as keyof typeof a])));
    });
    if(s.career&&(!s.career.staff||!(['HC','OC','DC'] as const).every(role=>{const c=s.career!.staff[role];return c&&typeof c.name==='string'&&Number.isFinite(c.rating)&&c.role===role;})||!Number.isFinite(s.career.security)||!Number.isFinite(s.career.goal)||!Array.isArray(s.career.offers)||!s.career.offers.every(validTeam)||!Array.isArray(s.career.history)||!Array.isArray(s.career.trophies)))return null;
    if(s.dynasty&&(!Array.isArray(s.dynasty.freeAgents)||!Array.isArray(s.dynasty.transactions)))return null;
    if(s.legacy&&(!s.legacy.career||!Array.isArray(s.legacy.records)||!Array.isArray(s.legacy.retired)||!s.legacy.awards||!s.legacy.teams))return null;
    if(s.history&&!Array.isArray(s.history))return null;
    if(s.year!==undefined&&(!Number.isInteger(s.year)||s.year<2027))return null;
    if(s.rosters&&!goodRoster(s.rosters))return null;
    if(s.draft&&(!goodRoster(s.draft.rosters)||!Array.isArray(s.draft.order)||![16,24,40].includes(s.draft.order.length)||new Set(s.draft.order).size!==s.draft.order.length||!s.draft.order.every(validTeam)||!Array.isArray(s.draft.pool)||!Array.isArray(s.draft.picks)||s.draft.picks.length>s.draft.order.length*(s.draft.rounds??5)))return null;
    for(const f of [...s.fixtures,...s.playoffs])if(f.box&&Object.values(f.box).some(p=>!p||typeof p.id!=='string'||typeof p.name!=='string'||!validTeam(p.team)||STAT_KEYS.some(k=>!Number.isFinite(p[k]))))return null;
    s.year??=2027;if(s.leagueSize===40){s.career??=newCareer(s.team,s.year);s.career.training=normalizeTraining(s.career.training);s.career.carousel=normalizeCarousel(s.career.carousel);}s.rosters=withSalaries(normalizeRosters(s.rosters,leagueSize(s)===40));s.dynasty??=initialDynasty(s.year);s.history??=[];s.injuries??={};s.development=normalizeDevelopment(s.development,s.rosters);for(const f of s.fixtures)if(f.score)recordRivalry(s,f);if(s.draft){s.draft.rosters=withSalaries(normalizeRosters(s.draft.rosters,s.draft.order.length===40));s.draft.scouted=normalizedScouting(s.draft);}
    return s;
  }catch{return null;}
}
