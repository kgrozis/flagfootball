import { describe,it,expect } from 'vitest';
import { createSeason as createLeagueSeason,currentFixture,recordGame,simulateRound,readSeason,simulateMatch,type Season,standings } from '../src/season';
import { Simulation } from '../src/simulation';
import { awardRaces, statLeaders, seasonBox, teamAwards, weeklyPlayers } from '../src/awards';
import { rosterFor, overall } from '../src/rosters';
import { beginDraft,draftChoices,draftComplete,selectProspect,finishDraft,currentDraftTeam,rookiePool } from '../src/draft';
import { credit, type BoxScore } from '../src/player-stats';
import { stadiumFor, STADIUMS } from '../src/stadiums';
import { leagueDate } from '../src/match-day';
import { TEAMS as ALL_TEAMS } from '../src/teams';
const TEAMS=ALL_TEAMS.slice(0,24);
const createSeason=(team:Parameters<typeof createLeagueSeason>[0],difficulty:Parameters<typeof createLeagueSeason>[1],random?:()=>number)=>createLeagueSeason(team,difficulty,random,24);
const stats={touchdowns:2,completions:3,attempts:4,rushingYards:10,flags:3,interceptions:0,conversions:2};
const seeded=()=>{let x=123;return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return .02+.96*x/4294967296;};};
function finishSelections(s:Season){for(let i=0;i<(s.draft!.rounds??5);i++){const d=s.draft!;expect(currentDraftTeam(d)).toBe(s.team);s=selectProspect(s,draftChoices(d,s.team)[0]!.id);}return s;}
describe('v0.6 individual stats and awards',()=>{
 it('records actual live passing, receiving and rushing TDs without counting conversions',()=>{
   const g=new Simulation(()=>.999,'play');
   g.snap();g.pass(1);const flight=g.flight!;
   Object.assign(g.offense[1]!,flight.to,{waypoint:99});for(const d of g.defense)Object.assign(d,{x:60,y:27});
   flight.elapsed=flight.duration-1/120;g.step(1/120);expect(g.carrier).toBe(1);
   g.offense[1]!.x=60;g.step(1/120);const qb=g.box[rosterFor('lake').offense[0]!.id]!,wr=g.box[rosterFor('lake').offense[1]!.id]!;
   expect(qb).toMatchObject({attempts:1,completions:1,passTD:1,passYards:55});expect(wr).toMatchObject({catches:1,recTD:1,recYards:55});
   g.nextPlay();g.chooseConversion(2);g.selectPlay(3);g.snap();g.offense[g.carrier]!.x=60;g.step(1/120);expect(Object.values(g.box).reduce((n,p)=>n+p.rushTD,0)).toBe(0);
   const run=new Simulation(()=>.999);run.selectPlay(3);run.snap();run.offense[2]!.x=60;run.step(1/120);expect(run.box[rosterFor('lake').offense[2]!.id]).toMatchObject({rushes:1,rushTD:1,rushYards:55});
 });
 it('attributes CPU score to actual simulated touchdowns and QB/receiver yardage without changing score RNG',()=>{
   const box:BoxScore={};const score=simulateMatch('lake','hawks',seeded(),false,undefined,box);
   expect(score).toEqual(simulateMatch('lake','hawks',seeded()));
   for(const team of ['lake','hawks']){
     const rows=Object.values(box).filter(p=>p.team===team);
     expect(rows.reduce((n,p)=>n+p.passYards,0)).toBe(rows.reduce((n,p)=>n+p.recYards,0));
     const tds=rows.reduce((n,p)=>n+p.recTD+p.rushTD,0);expect(tds*6).toBeLessThanOrEqual(score[team==='lake'?'home':'away']);
     expect(tds*8).toBeGreaterThanOrEqual(score[team==='lake'?'home':'away']);
   }
 });
 it('saves live and CPU box scores and keeps award races historically accurate',()=>{
   let s=createSeason('lake','pro',seeded());const box:BoxScore={};credit(box,rosterFor('lake').offense[0],'lake',{passYards:120,passTD:3,attempts:6,completions:5});
   s=recordGame(s,currentFixture(s)!.id,21,7,stats,seeded(),box);
   expect(s.fixtures.filter(f=>f.week===1&&f.box)).toHaveLength(12);
   const week1=awardRaces(s,1);expect(statLeaders(s,1).length).toBe(8);expect(teamAwards(s,1)).toHaveLength(3);expect(weeklyPlayers(s,1)[0]!.player).toBeDefined();
   s=recordGame(s,currentFixture(s)!.id,21,7,stats,seeded(),box);expect(awardRaces(s,1)).toEqual(week1);
   expect(seasonBox(s,2)[rosterFor('lake').offense[0]!.id]!.passYards).toBe(240);expect(readSeason(JSON.stringify(s))).toEqual(s);
 });
 it('does not invent player stats for legacy score-only games',()=>{
   const s=createSeason('lake','pro',seeded());s.fixtures[0]!.score={home:21,away:7};expect(seasonBox(s)).toEqual({});expect(awardRaces(s)[0]!.candidates).toEqual([]);
 });
});
describe('draft and franchises',()=>{
 it('drafts 120 distinct rookies, five per team, and preserves 240 active players',()=>{
   let s=createSeason('lake','pro',seeded());s=beginDraft(s);const d=s.draft!;
   expect(new Set(rookiePool(2027).map(p=>p.name)).size).toBe(280);expect(d.picks).toHaveLength(0);
   s=selectProspect(s,draftChoices(d,s.team)[0]!.id);expect(readSeason(JSON.stringify(s))).toEqual(s);
   for(let i=1;i<5;i++)s=selectProspect(s,draftChoices(s.draft!,s.team)[0]!.id);
   expect(draftComplete(s.draft!)).toBe(true);expect(s.draft!.picks).toHaveLength(120);expect(new Set(s.draft!.picks.map(p=>p.athlete.id)).size).toBe(120);
   for(const t of TEAMS){expect(s.draft!.picks.filter(p=>p.team===t.id)).toHaveLength(5);const r=rosterFor(t.id,s.draft!.rosters);expect([...r.offense,...r.defense].filter(a=>a.rookieYear===2027)).toHaveLength(5);}
   s=finishDraft(s);expect(s.year).toBe(2027);expect(s.draftedYear).toBe(2027);expect(s.draft).toBeUndefined();expect(beginDraft(s)).toBe(s);
   const g=new Simulation(()=>.999,'play',{rosters:s.rosters});expect(g.offense[0]!.athlete).toEqual(rosterFor('lake',s.rosters).offense[0]);
 });
 it('drafts in reverse standings order after the championship, advances year and preserves history',()=>{
   let s=createSeason('lake','pro',seeded());while(!s.finished){const f=currentFixture(s);s=f?recordGame(s,f.id,35,0,stats,seeded()):simulateRound(s,seeded());}
   const champion=s.champion,order=standings(s).map(r=>r.team).reverse();
   s=beginDraft(s);expect(s.draft!.order).toEqual([...ALL_TEAMS.slice(24).map(t=>t.id),...order]);expect(s.draft!.year).toBe(2028);s=finishSelections(s);expect(draftComplete(s.draft!)).toBe(true);
   s=finishDraft(s,seeded());expect(s.year).toBe(2028);expect(s.fixtures.every(f=>!f.score)).toBe(true);expect(s.history?.[0]?.champion).toBe(champion);expect(s.draftedYear).toBe(2028);expect(leagueDate(1,2028)).toBe('2028-09-03');
 });
 it('has twenty-four distinct stadium names, visual themes and field colors',()=>{
   expect(Object.keys(STADIUMS)).toHaveLength(42);expect(new Set(TEAMS.map(t=>stadiumFor(t.id).name)).size).toBe(24);expect(new Set(TEAMS.map(t=>stadiumFor(t.id).style)).size).toBe(24);
 });
});

describe('original pixel-art assets',()=>{
 it('keeps every pose on a consistent 15 by 21 cell grid',async()=>{
   const { athleteSprite,digitPixels }=await import('../src/pixel-art');
   const poses=[0,1,2,3].map(frame=>athleteSprite(true,frame));
   for(const pose of poses){
     expect(pose).toHaveLength(21);
     expect(pose.every(row=>row.length===15 && /^[.OHLSTCJDFQPW]+$/.test(row))).toBe(true);
   }
   expect(new Set(poses.map(p=>p.join('\n'))).size).toBe(3);
   expect(athleteSprite(false,3)).toEqual(poses[0]);
   const digits=digitPixels('27');
   expect(digits.length).toBeGreaterThan(10);
   expect(digits.every(p=>p.x>=0&&p.x<7&&p.y>=0&&p.y<5)).toBe(true);
 });
});
