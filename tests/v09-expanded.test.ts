import { describe,it,expect } from 'vitest';
import { TEAMS,DIFFICULTIES } from '../src/teams';
import { EXPANDED_CONFERENCES,divisionRivals,rivalryName,expandedDivision } from '../src/conferences';
import { createSeason,simulateWeek,currentFixture,recordGame,readSeason,standings } from '../src/season';
import { beginDraft,draftChoices,selectProspect,draftComplete,finishDraft } from '../src/draft';
import { rosterFor } from '../src/rosters';
import { rollInjury } from '../src/health';
import { Simulation,BIG_FIELD } from '../src/simulation';
import { adjustCareer,acceptJob,hireCoordinator } from '../src/career';
const rng=(seed=42)=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
const stats={touchdowns:3,completions:8,attempts:10,rushingYards:20,flags:5,interceptions:0,conversions:3};
describe('Expanded v0.9 league',()=>{
 it('balances 400 games, 20 games and one bye per team, two home/away rivalries',()=>{
  expect(TEAMS).toHaveLength(40);expect(DIFFICULTIES).toHaveLength(6);
  expect(EXPANDED_CONFERENCES.map(c=>c.divisions.map(d=>d.teams.length))).toEqual([[5,5,5,5],[5,5,5,5]]);
  for(const seed of [1,19,42,78]){
   const s=createSeason('lake','pro',rng(seed));expect(s.fixtures).toHaveLength(400);
   for(const t of TEAMS){const games=s.fixtures.filter(f=>f.home===t.id||f.away===t.id),opponents=games.map(f=>f.home===t.id?f.away:f.home);
    expect(games).toHaveLength(20);expect(new Set(games.map(g=>g.week)).size).toBe(20);expect(games.filter(f=>f.home===t.id)).toHaveLength(10);expect(new Set(opponents).size).toBe(18);
    for(const rival of divisionRivals(t.id)){expect(divisionRivals(rival)).toContain(t.id);expect(rivalryName(t.id,rival)).toBe(rivalryName(rival,t.id));expect(games.filter(f=>f.home===rival&&f.away===t.id)).toHaveLength(1);expect(games.filter(f=>f.away===rival&&f.home===t.id)).toHaveLength(1);}
   }expect(readSeason(JSON.stringify(s))).toEqual(s);
  }
 });
 it('crowns both champions and records division/conference titles, trophies and offers',()=>{
  let s=createSeason('lake','pro',rng());const random=rng(123);
  for(let week=1;week<=21;week++){const f=currentFixture(s);s=f?recordGame(s,f.id,40,0,stats,random):simulateWeek(s,random);}
  expect(s.seeds).toHaveLength(32);expect(s.consolationSeeds).toHaveLength(8);expect(new Set([...s.seeds,...s.consolationSeeds!]).size).toBe(40);
  expect(s.seeds.filter(t=>expandedDivision(t)?.conference==='Atlantic')).toHaveLength(16);
  expect(Object.keys(s.divisionChampions!)).toHaveLength(8);
  while(!s.finished){const f=currentFixture(s);s=f?recordGame(s,f.id,24,7,stats,random):simulateWeek(s,random);}
  expect(s.champion).toBe('lake');expect(s.consolationSeeds).toContain(s.consolationChampion);expect(s.playoffs.filter(f=>!f.consolation)).toHaveLength(31);expect(s.playoffs.filter(f=>f.consolation)).toHaveLength(7);
  expect(Object.keys(s.conferenceChampions!)).toHaveLength(2);expect(s.career?.trophies).toHaveLength(3);expect(s.career?.offers).toHaveLength(3);
  expect(readSeason(JSON.stringify(s))).toEqual(s);
  const job=s.career!.offers[0]!;expect(acceptJob(s,job).team).toBe(job);
 });
 it('drafts 600 different rookies into 25-player rosters; no duplicate players',()=>{
  let s=beginDraft(createSeason('lake','pro',rng()));
  for(let i=0;i<15;i++)s=selectProspect(s,draftChoices(s.draft!,s.team)[0]!.id);
  expect(draftComplete(s.draft!)).toBe(true);expect(s.draft!.picks).toHaveLength(600);expect(new Set(s.draft!.picks.map(p=>p.athlete.id)).size).toBe(600);
  s=finishDraft(s);for(const t of TEAMS){const r=rosterFor(t.id,s.rosters),all=[...r.offense,...r.defense,...r.reserves!];expect(all).toHaveLength(25);expect(new Set(all.map(p=>p.id)).size).toBe(25);expect(all.filter(p=>p.rookieYear===2027)).toHaveLength(15);}
  expect(readSeason(JSON.stringify(s))).toEqual(s);
 });
 it('lets a losing coach be fired and accept another offer; allows hiring coordinators',()=>{
  let s=createSeason('lake','pro',rng());s=hireCoordinator(s,'OC',2);
  expect(s.career!.staff.OC.name).not.toBe(createSeason('lake','pro',rng()).career!.staff.OC.name);
  s.fixtures.forEach(f=>{f.score=f.home===s.team?{home:0,away:10}:{home:10,away:0};});
  s.finished=true;s.champion='hawks';adjustCareer(s,()=>0);expect(s.career!.fired).toBe(true);expect(beginDraft(s)).toBe(s);expect(acceptJob(s,s.career!.offers[0]!).career!.fired).toBe(false);
 });
});
describe('Timed rules and injury progression',()=>{
 it('runs a clock on live play, moves between quarters, and preserves the current down in Q1',()=>{
  const g=new Simulation(()=>.99,'play',{timed:true});expect(g.field).toEqual(BIG_FIELD);expect(g.clockLabel).toBe('3:00');g.snap();g.step(.5);expect(g.gameClock).toBeLessThan(180);
  g.gameClock=.001;g.offense[0]!.y=-1;g.step(.01);expect(g.phase).toBe('result');g.nextPlay();expect(g.quarter).toBe(2);expect(g.clockLabel).toBe('3:00');expect(g.down).toBe(2);
  g.snap();g.gameClock=.001;g.offense[0]!.y=-1;g.step(.01);g.nextPlay();expect(g.quarter).toBe(3);expect(g.onDefense).toBe(true);
 });
 it('ends at the fourth-quarter horn or starts paired overtime when tied',()=>{
  for(const tie of [true,false]){const g=new Simulation(()=>.99,'play',{timed:true});g.quarter=4;g.score=tie?0:7;g.snap();g.gameClock=.001;g.offense[0]!.y=-1;g.step(.01);g.nextPlay();expect(g.overtime).toBe(tie);expect(g.phase).toBe(tie?'ready':'finished');}
 });
 it('gives older athletes higher injury probability',()=>{
  const a=rosterFor('lake').offense[0]!,roll=()=>.0035;
  expect(rollInjury(roll,[{...a,age:21}],()=> 'lake')).toBeUndefined();
  expect(rollInjury(roll,[{...a,age:35}],()=> 'lake')).toBeDefined();
 });
 it('can return a pick six and attempt the conversion for the intercepting team',()=>{
  const g=new Simulation(()=>.99,'play',{timed:true});g.snap();
  const d=g.defense[1]!;d.x=.01;d.y=g.field.width/2;
  (g as unknown as {beginReturn(id:number):void}).beginReturn(1);g.step(.02);expect(g.returnTouchdown).toBe(true);expect(g.opponentScore).toBe(6);g.nextPlay();expect(g.onDefense).toBe(true);expect(g.conversionPoints).toBe(1);
 });
});
