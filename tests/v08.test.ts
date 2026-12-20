import { describe,it,expect } from 'vitest';
import { createSeason as createLeagueSeason, currentFixture, simulateWeek, recordGame, readSeason, seasonWeeks, standings } from '../src/season';
import { CONFERENCES, divisionOf as findDivision, powerRankings } from '../src/conferences';
import { TEAMS as ALL_TEAMS, rivalId } from '../src/teams';
import { annualSalary, payroll, rosterPlayers, SALARY_CAP, tradePlayer, signFreeAgent, releasePlayer } from '../src/dynasty';
import { rosterFor, type Athlete, type Roster } from '../src/rosters';
import { allStarRosters, allStarEligible, simulateAllStar } from '../src/allstar';
import { CENTER_ID, Simulation } from '../src/simulation';
import { CrowdMomentum } from '../src/team-momentum';
import { Fatigue, swapReserve } from '../src/fatigue';
import { runPenalty } from '../src/penalties';
import { fixtureNight } from '../src/match-day';
import { ReplayBuffer } from '../src/replay';
const TEAMS=ALL_TEAMS.slice(0,24);
const createSeason=(team:Parameters<typeof createLeagueSeason>[0],difficulty:Parameters<typeof createLeagueSeason>[1],random?:()=>number)=>createLeagueSeason(team,difficulty,random,24);
const divisionOf=(id:string)=>findDivision(id,24);
const rng=(seed=42)=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
describe('v0.8 dynasty',()=>{
 it('builds two conferences with three divisions and a balanced 15-week calendar',()=>{
   expect(CONFERENCES.map(c=>c.divisions.map(d=>d.teams.length))).toEqual([[4,4,4],[4,4,4]]);
   for(let seed=1;seed<5;seed++){
     const s=createSeason('lake','rookie',rng(seed));expect(seasonWeeks(s)).toBe(15);expect(s.fixtures).toHaveLength(180);
     for(const t of TEAMS){
       const games=s.fixtures.filter(f=>f.home===t.id||f.away===t.id),opps=games.map(f=>f.home===t.id?f.away:f.home);
       const home=games.filter(f=>f.home===t.id).length;
       expect([7,8]).toContain(home);expect(opps.filter(id=>id===rivalId(t.id))).toHaveLength(2);
       expect(opps.filter(id=>divisionOf(id)?.conference===divisionOf(t.id)?.conference)).toHaveLength(12);
       expect(new Set(opps).size).toBe(14);
     }
   }
 });
 it('simulates exactly one complete week with recorded user stats and keeps old 10-week saves intact',()=>{
   let s=createSeason('lake','pro',rng());const f=currentFixture(s)!;
   const next=simulateWeek(s,rng());expect(next.week).toBe(2);expect(next.fixtures.filter(f=>f.score)).toHaveLength(12);
   expect(next.stats.games).toBe(1);expect(next.fixtures.find(m=>m.id===f.id)?.box).toBeDefined();expect(s.fixtures.every(f=>!f.score)).toBe(true);
   expect(readSeason(JSON.stringify(next))).toEqual(next);
   s={...s,fixtures:s.fixtures.filter(f=>f.week<=10),conferenceFormat:false};
   const legacy=readSeason(JSON.stringify(s))!;expect(seasonWeeks(legacy)).toBe(10);expect(legacy.fixtures).toEqual(s.fixtures);
 });
 it('enforces roster positions and salary cap, and saves trades, releases and free agents',()=>{
   const start=createSeason('lake','pro',rng());for(const r of Object.values(start.rosters!))expect(payroll(r)).toBeLessThanOrEqual(SALARY_CAP);
   const r=rosterFor('lake',start.rosters),qb=r.offense[0]!,their=rosterFor('hawks',start.rosters).offense[0]!;
   const trade=tradePlayer(start,qb.id,'hawks',their.id);expect(trade.ok).toBe(true);
   expect(rosterFor('lake',trade.season.rosters).offense[0]!.id).toBe(their.id);
   expect(rosterFor('hawks',trade.season.rosters).offense[0]!.id).toBe(qb.id);
   expect(tradePlayer(start,qb.id,'hawks',rosterFor('hawks',start.rosters).offense[1]!.id).ok).toBe(false);
   const available=trade.season.dynasty!.freeAgents.find(a=>a.position==='QB')!;
   const signed=signFreeAgent(trade.season,their.id,available.id);expect(signed.ok).toBe(true);
   expect(signed.season.dynasty!.freeAgents.some(a=>a.id===their.id)).toBe(true);
   expect(signed.season.dynasty!.freeAgents.some(a=>a.id===available.id)).toBe(false);
   const released=releasePlayer(signed.season,available.id);expect(released.ok).toBe(true);
   expect(annualSalary(rosterFor('lake',released.season.rosters).offense[0]!)).toBe(1);
   const ids=Object.values(released.season.rosters!).flatMap(rosterPlayers).map(a=>a.id);
   expect(new Set(ids).size).toBe(288);expect(readSeason(JSON.stringify(released.season))).toEqual(released.season);
   const a=(p:Athlete)=>({...p,salary:8}),capRoster:Roster={offense:r.offense.map(a),defense:r.defense.map(a),reserves:r.reserves!.map(a)};
   const capped={...start,rosters:{...start.rosters!,lake:capRoster},dynasty:{...start.dynasty!,freeAgents:[{...available,salary:10}]}};
   expect(payroll(capRoster)).toBe(SALARY_CAP);
   expect(signFreeAgent(capped,qb.id,available.id).ok).toBe(false);
 });
 it('calculates rankings each week from completed games and holds a separate All-Star contest',()=>{
   let s=createSeason('lake','pro',rng());const random=rng();const before=powerRankings(s,0);
   s=simulateWeek(s,random);expect(powerRankings(s,1)).not.toEqual(before);
   expect(allStarEligible(s)).toBe(false);
   for(let i=1;i<15;i++)s=simulateWeek(s,random);
   expect(allStarEligible(s)).toBe(true);const stars=allStarRosters(s);
   for(const team of [stars.atlantic,stars.continental]){
     expect(rosterPlayers(team)).toHaveLength(12);expect(new Set(rosterPlayers(team).map(a=>a.id)).size).toBe(12);
     expect(team.offense[0]!.position).toBe('QB');
   }
   const all=simulateAllStar(s,random);expect(all.allStar!.atlantic).not.toBe(all.allStar!.continental);
   expect(all.fixtures).toEqual(s.fixtures);expect(standings(all)).toEqual(standings(s));expect(simulateAllStar(all,random)).toBe(all);
 });
});
describe('v0.8 gameplay',()=>{
 it('lines the center up over the ball and releases them into a receiving route after the snap',()=>{
   const s=new Simulation(()=>.99);const c=s.offense[CENTER_ID]!;
   expect(c.y).toBe(14);expect(c.x).toBeCloseTo(s.spot-.15);
   expect(s.ball).toBe(c);s.snap();expect(s.snapInProgress).toBe(true);s.step(.25);
   expect(s.snapInProgress).toBe(false);expect(c.x).toBeGreaterThan(s.spot);expect(s.canPass).toBe(true);
   expect(s.pass(CENTER_ID)).toBe(true);
 });
 it('calls rare flag guarding on a juke near a defender',()=>{
   expect(runPenalty(.01)).toBeNull();expect(runPenalty(.01,true)).toBe('flag-guarding');
   const s=new Simulation(()=>.02,'play',{penalties:true});s.selectPlay(3);s.snap();
   const runner=s.offense[s.carrier]!;Object.assign(s.defense[0]!,runner,{id:0,team:'away'});s.juke();s.step(1/120);
   expect(s.result?.title).toContain('Flag guarding');expect(s.homePenalties).toBe(1);expect(s.down).toBe(2);
 });
 it('drains stamina during plays, improves it on the bench, and substitutes only between plays',()=>{
   const f=new Fatigue(),r=rosterFor('lake'),a=r.offense[0]!;
   for(let i=0;i<10;i++)f.complete([a.id],rosterPlayers(r).map(p=>p.id),8,a.id);
   expect(f.get(a.id)).toBeLessThan(60);expect(f.ratings(a).speed).toBeLessThan(a.speed);
   f.complete([],rosterPlayers(r).map(p=>p.id),0);expect(f.get(a.id)).toBeGreaterThan(30);
   const swapped=swapReserve(r,'offense',3)!;expect(swapped.offense[3]!.id).toBe(r.reserves![0]!.id);
   expect(new Set(rosterPlayers(swapped).map(p=>p.id)).size).toBe(12);
   const s=new Simulation(()=>.99);expect(s.substitute('offense',3)).toBe(true);expect(s.offense[3]!.athlete!.id).toBe(r.reserves![0]!.id);s.snap();expect(s.substitute('offense',2)).toBe(false);
 });
 it('powers the stadium home club for three plays, including when the user is the visiting team',()=>{
   const m=new CrowdMomentum();m.record(60);expect(m.powered).toBe(3);m.record(-8);m.record(6);m.record(2);expect(m.powered).toBe(0);expect(m.value).toBe(35);
   const s=new Simulation(()=>.99,'play',{home:'lake',away:'hawks',venue:'hawks'});
   expect(s.userIsHome).toBe(false);expect(s.stadiumHome.id).toBe('hawks');const normal=s.defense[0]!.athlete!.speed;
   s.crowd.value=99;s.crowd.record(1);s.lineUp();expect(s.defense[0]!.athlete!.speed).toBe(Math.min(99,normal+6));
 });
 it('keeps night games reproducible and records a bounded playback timeline',()=>{
   const values=Array.from({length:20},(_,i)=>fixtureNight('w1-'+i,1));expect(values).toContain(true);expect(values).toContain(false);expect(fixtureNight('w1-0',1)).toBe(values[0]);
   const buffer=new ReplayBuffer<number>(3);for(let i=0;i<5;i++)buffer.add(i);expect(buffer.length).toBe(3);expect(buffer.at(0)).toBe(2);expect(buffer.at(2)).toBe(4);
 });
});
