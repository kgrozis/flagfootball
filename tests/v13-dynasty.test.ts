import { describe, expect, it } from 'vitest';
import { createSeason, currentFixture, recordGame, readSeason, simulateWeek } from '../src/season';
import { cultureOf, condition, matchCondition, personality, trainWeek, canTrain, teamCondition, normalizeDevelopment, recordRivalry } from '../src/development';
import { rosterFor, type Athlete } from '../src/rosters';
import { rosterPlayers, annualSalary, contractYears, askingSalary, negotiateContract, capFor, payroll, advanceContracts, offseasonDynasty, tradePlayer, releasePlayer, signFreeAgent } from '../src/dynasty';
import { coachingMarket, recruitCoordinator, opponentStaff, carouselRatings, newCareer } from '../src/career';
import { rivalryName } from '../src/conferences';
import type { Season } from '../src/season';

const rng=(seed=42)=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
const stats={touchdowns:3,completions:8,attempts:10,rushingYards:20,flags:5,interceptions:0,conversions:3};
const make=()=>createSeason('lake','pro',rng());
const players=(s:Season,team=s.team)=>rosterPlayers(rosterFor(team,s.rosters));
const find=(s:Season,id:string)=>players(s).find(a=>a.id===id)!;
const replace=(s:Season,a:Athlete)=>{const r=rosterFor(s.team,s.rosters),f=(p:Athlete)=>p.id===a.id?a:p;s.rosters![s.team]={offense:r.offense.map(f),defense:r.defense.map(f),reserves:r.reserves?.map(f)};};

describe('v1.3 player culture and development',()=>{
 it('preserves stat ceilings, excludes injured athletes, and persists one practice per week',()=>{
   let s=make();
   const qb=players(s).find(a=>a.position==='QB')!;
   const low={...qb,passing:60,potential:61,age:23};replace(s,low);
   const other=players(s).find(a=>a.position==='QB'&&a.id!==qb.id)!;
   replace(s,{...other,passing:55,potential:80,age:23});
   s.injuries![other.id]={id:other.id,name:other.name,team:s.team,severity:'major',remaining:3,plays:999,label:'3 games'};
   s=trainWeek(s,'passing');
   expect(find(s,qb.id).passing).toBe(61);
   expect(find(s,other.id).passing).toBe(55);
   expect(canTrain(s)).toBe(false);expect(trainWeek(s,'bonding')).toBe(s);
   const restored=readSeason(JSON.stringify(s))!;
   expect(restored.development).toEqual(s.development);
   s=simulateWeek(restored,rng());
   expect(canTrain(s)).toBe(true);
   expect(trainWeek(s,'passing').rosters![s.team]!.offense[0]!.passing).toBe(61);
 });
 it('responds to actual score with differing personalities and bounded live/sim factors',()=>{
   const original=make(),f=currentFixture(original)!;
   const p=players(original).find(a=>personality(a)==='Competitor')!;
   const steady=players(original).find(a=>personality(a)==='Steady')!;
   const before=cultureOf(original,original.team,p);
   const won=recordGame(original,f.id,20,7,stats,rng()),lost=recordGame(original,f.id,7,20,stats,rng());
   const up=cultureOf(won,won.team,p),down=cultureOf(lost,lost.team,p);
   expect(up.morale-before.morale).toBe(6);expect(down.morale-before.morale).toBe(-6);
   expect(cultureOf(won,won.team,steady).morale).toBe(67);
   expect(up.chemistry).toBeGreaterThan(before.chemistry);
   expect(matchCondition(won,[won.team])[p.id]).toBeGreaterThan(matchCondition(lost,[lost.team])[p.id]!);
   expect(teamCondition(won,won.team).attack).toBeGreaterThan(teamCondition(lost,lost.team).attack);
   expect(condition({team:'lake',morale:100,chemistry:100})).toBeLessThanOrEqual(1.06);
   expect(condition({team:'lake',morale:0,chemistry:0})).toBeGreaterThanOrEqual(.96);
   expect(recordGame(won,f.id,20,7,stats,rng())).toBe(won);
 });
 it('resets familiarity when traded; released players do not leave stale active culture records',()=>{
   const s=make(),ours=players(s).find(a=>a.position==='QB')!,theirs=players(s,'hawks').find(a=>a.position==='QB')!;
   const result=tradePlayer(s,ours.id,'hawks',theirs.id);
   expect(result.ok).toBe(true);
   expect(cultureOf(result.season,s.team,theirs).chemistry).toBe(38);
   expect(cultureOf(result.season,'hawks',ours).chemistry).toBe(38);
   const released=releasePlayer(result.season,theirs.id);
   expect(released.ok).toBe(true);
   expect(released.season.development!.players[theirs.id]).toBeUndefined();
 });
});
describe('v1.3 contract terms and agent negotiation',()=>{
 it('migrates legacy salaries unchanged and rejects bad terms, lowballing, cap and redundant deals',()=>{
   let s=make(),a=players(s).find(a=>contractYears(a)===2)!;
   const saved=JSON.parse(JSON.stringify(s));delete saved.development;delete saved.career.carousel;
   for(const r of Object.values(saved.rosters) as ReturnType<typeof rosterFor>[])for(const p of rosterPlayers(r))delete p.contractYears;
   const migrated=readSeason(JSON.stringify(saved))!;
   expect(migrated.fixtures).toEqual(s.fixtures);
   expect(payroll(rosterFor(migrated.team,migrated.rosters))).toBe(payroll(rosterFor(s.team,s.rosters)));
   expect(contractYears(find(migrated,a.id))).toBe(2);
   expect(negotiateContract(s,a.id,{years:0,salary:10}).ok).toBe(false);
   expect(negotiateContract(s,a.id,{years:4,salary:1}).ok).toBe(false);
   expect(negotiateContract(s,a.id,{years:2,salary:annualSalary(a)}).ok).toBe(false);
   const offer={years:4,salary:askingSalary(s,a,4)};
   const accepted=negotiateContract(s,a.id,offer);
   expect(accepted.ok).toBe(true);
   s=accepted.season;expect(find(s,a.id)).toMatchObject({salary:offer.salary,contractYears:4});
   expect(readSeason(JSON.stringify(s))).toEqual(s);
   let capped=make();
   const ps=players(capped),cap=capFor(capped),current=payroll(rosterFor(capped.team,capped.rosters));
   let room=cap-current;
   for(const p of ps){const n=Math.min(room,30-annualSalary(p));replace(capped,{...p,salary:annualSalary(p)+n});room-=n;if(!room)break;}
   a=players(capped).find(p=>annualSalary(p)<30)!;
   expect(negotiateContract(capped,a.id,{years:4,salary:annualSalary(a)+1}).ok).toBe(false);
 });
 it('uses negotiated free-agent terms and counts down contracts at offseason with safe positional replacements',()=>{
   let s=make(),a=players(s).find(p=>p.position==='QB')!;
   const agent=s.dynasty!.freeAgents.find(p=>p.position==='QB')!;
   expect(signFreeAgent(s,a.id,agent.id,{years:1,salary:1}).ok).toBe(false);
   const salary=askingSalary(s,agent,1,true),signed=signFreeAgent(s,a.id,agent.id,{years:1,salary});
   expect(signed.ok).toBe(true);s=signed.season;
   expect(find(s,agent.id)).toMatchObject({contractYears:1,salary});
   const book=advanceContracts(s.rosters!,2028),next=rosterFor(s.team,book);
   expect(rosterPlayers(next)).toHaveLength(players(s).length);
   expect(rosterPlayers(next).find(p=>p.id===agent.id)).toBeUndefined();
   const replacement=rosterPlayers(next).find(p=>p.id==='replacement-2028-contract-'+agent.id)!;
   expect(replacement).toMatchObject({position:agent.position,salary:1,contractYears:1});
   expect(payroll(next)).toBeLessThanOrEqual(capFor(s));
   const pool=offseasonDynasty(s,book,2028,new Set());
   expect(pool.freeAgents.some(p=>p.id===agent.id)).toBe(true);
   expect(pool.freeAgents.some(p=>rosterPlayers(next).some(x=>x.id===p.id))).toBe(false);
 });
});
describe('v1.3 league carousel and rivalry archives',()=>{
 it('recruits a real rival coordinator, promotes their replacement, limits poaching, and saves history',()=>{
   let s=make();
   const move=coachingMarket(s,'OC').find(m=>m.coach.name!==s.career!.staff.OC.name)!;
   const prior=opponentStaff(s,move.source),expected=move.coach;
   s=recruitCoordinator(s,'OC',move.source);
   expect(s.career!.staff.OC).toEqual(expected);
   expect(s.career!.carousel!.clubs[move.source]!.OC.name).not.toEqual(expected.name);
   expect(s.career!.carousel!.moves[0]).toMatchObject({from:move.source,to:s.team,role:'OC'});
   expect(opponentStaff(s,move.source).oc).toBe(s.career!.carousel!.clubs[move.source]!.OC.rating);
   if(opponentStaff(s,move.source).oc!==prior.oc)expect(carouselRatings(s,move.source).attack).not.toBe(1);
   expect(recruitCoordinator(s,'OC',coachingMarket(s,'OC')[1]!.source)).toBe(s);
   expect(recruitCoordinator(s,'OC','invalid')).toBe(s);
   expect(readSeason(JSON.stringify(s))).toEqual(s);
   expect(newCareer(s.team,2028,s.career).carousel).toEqual(s.career!.carousel);
 });
 it('backfills actual rivalry fixtures from 1.2 saves and awards one series trophy with tie-breaks',()=>{
   const s=make(),rival=s.fixtures.find(f=>(f.home===s.team||f.away===s.team)&&rivalryName(f.home,f.away))!;
   const id=rival.home===s.team?rival.away:rival.home;
   const games=s.fixtures.filter(f=>(f.home===s.team&&f.away===id)||(f.away===s.team&&f.home===id));
   expect(games).toHaveLength(2);
   const scoreFor=(f:typeof rival,w:number,l:number)=>f.home===s.team?{home:w,away:l}:{home:l,away:w};
   games[0]!.score=scoreFor(games[0]!,28,7);games[1]!.score=scoreFor(games[1]!,7,14);
   delete s.development;
   const restored=readSeason(JSON.stringify(s))!;
   expect(restored.development!.rivalryGames).toHaveLength(2);
   expect(restored.development!.rivalryTrophies).toHaveLength(1);
   expect(restored.development!.rivalryTrophies[0]!.winner).toBe(s.team);
   recordRivalry(restored,games[0]!);recordRivalry(restored,games[1]!);
   expect(restored.development!.rivalryTrophies).toHaveLength(1);
   expect(restored.development!.rivalryGames).toHaveLength(2);
   const archive=normalizeDevelopment(restored.development,restored.rosters);
   expect(archive.rivalryTrophies).toEqual(restored.development!.rivalryTrophies);
 });
});
