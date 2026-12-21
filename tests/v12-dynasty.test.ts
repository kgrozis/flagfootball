import { describe, expect, it } from 'vitest';
import { createSeason, currentFixture, readSeason, recordGame, simulateWeek } from '../src/season';
import { newCareer, staffRatings } from '../src/career';
import { coachTrainingFactors, normalizeTraining, unlockCoachSkill } from '../src/coach-skills';
import { beginDraft, draftChoices, rookiePool, scoutProspect, selectProspect } from '../src/draft';
import { combineReport, scoutingBudget } from '../src/draft-combine';
import { scoutingReport } from '../src/scouting';
import { advanceAthlete } from '../src/legacy';
import { rosterFor, overall } from '../src/rosters';
import { Simulation } from '../src/simulation';
import type { Athlete } from '../src/rosters';
import type { InjuryBook } from '../src/health';

const rng=(seed=23)=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
const stats={touchdowns:3,completions:8,attempts:10,rushingYards:20,flags:5,interceptions:0,conversions:3};

describe('v1.2 coaching skill trees',()=>{
  it('earns XP exactly once per valid fixture; simulated games earn XP too',()=>{
    let s=createSeason('lake','pro',rng()),f=currentFixture(s)!;
    expect(s.career!.training).toEqual({XP:0,unlocked:[]});
    s=recordGame(s,f.id,21,7,stats,rng());
    expect(s.career!.training!.XP).toBe(3);
    expect(recordGame(s,f.id,21,7,stats,rng())).toBe(s);
    expect(s.career!.training!.XP).toBe(3);
    s=simulateWeek(s,rng());
    expect([5,6]).toContain(s.career!.training!.XP);
    expect(readSeason(JSON.stringify(s))).toEqual(s);
  });
  it('enforces costs and prerequisites, affects live athlete power and simulation factors, persists across seasons',()=>{
    let s=createSeason('lake','pro',rng());
    s.career!.training!.XP=15;
    const baseline=staffRatings(s.career,s.team,s.year!);
    expect(unlockCoachSkill(s,'leader')).toBe(s);
    expect(unlockCoachSkill(s,'unknown')).toBe(s);
    s=unlockCoachSkill(s,'planner');
    expect(s.career!.training).toEqual({XP:12,unlocked:['planner']});
    expect(unlockCoachSkill(s,'planner')).toBe(s);
    s=unlockCoachSkill(s,'leader');
    s=unlockCoachSkill(s,'teacher');
    const trained=staffRatings(s.career,s.team,s.year!);
    expect(trained.hc).toBe(baseline.hc+14);expect(trained.oc).toBe(baseline.oc+6);
    expect(coachTrainingFactors(s.career).attack).toBeGreaterThan(1);
    expect(coachTrainingFactors(s.career).defend).toBeGreaterThan(1);
    expect(coachTrainingFactors(s.career).attack).toBeLessThan(1.08);
    const player=rosterFor('lake').offense[0]!;
    const power=(staff:typeof baseline)=>(new Simulation(()=>.99,'play',{staff}) as unknown as {power(a:Athlete,t:string):Athlete}).power(player,'lake');
    expect(power(trained).passing).toBeGreaterThan(power(baseline).passing);
    const next=newCareer('hawks',2028,s.career);expect(next.training).toEqual(s.career!.training);
    expect(readSeason(JSON.stringify(s))).toEqual(s);
  });
  it('migrates legacy and malformed optional training fields without resetting saved progress',()=>{
    const s=createSeason('lake','pro',rng());
    delete s.career!.training;
    const legacy=readSeason(JSON.stringify(s))!;
    expect(legacy.career!.training).toEqual({XP:0,unlocked:[]});
    expect(legacy.fixtures).toEqual(s.fixtures);
    expect(normalizeTraining({XP:-1,unlocked:['leader','planner','planner','unknown','defense']})).toEqual({XP:0,unlocked:['planner','leader']});
  });
});

describe('v1.2 scouting and draft combine',()=>{
  it('reports matchup and known weather without inventing results or using injured starters',()=>{
    const s=createSeason('lake','pro',rng());
    const f=currentFixture(s)!;
    const opponent=f.home===s.team?f.away:f.home;
    const before=scoutingReport(s.team,opponent,s.rosters,{},'rain',s);
    expect(before.form).toContain('No completed');
    expect(before.weatherNote).toContain('Rain');
    expect(scoutingReport('lake','hawks').weatherNote).toContain('revealed at kickoff');
    expect(scoutingReport('lake','outlaws').defensePlan).toBe('contain');
    expect(scoutingReport('lake','peaks').defensePlan).toBe('ballhawk');
    const threat=before.threats[0]!;
    const p=rosterFor(opponent,s.rosters).offense.find(a=>a.name===threat.name)!;
    const injuries:InjuryBook={[p.id]:{id:p.id,name:p.name,team:opponent,severity:'major',remaining:3,plays:999,label:'3 games'}};
    expect(scoutingReport(s.team,opponent,s.rosters,injuries,'rain',s).threats.map(t=>t.name)).not.toContain(threat.name);
    f.score=f.home===opponent?{home:31,away:14}:{away:31,home:14};
    expect(scoutingReport(s.team,opponent,s.rosters,injuries,'rain',s).form).toBe('W 31–14');
  });
  it('has deterministic public combine marks and hidden differing potential with real advancement consequences',()=>{
    const pool=rookiePool(2027,true);
    const a=pool[0]!;
    expect(combineReport(a)).toEqual(combineReport(rookiePool(2027,true)[0]!));
    expect(combineReport(a)).not.toHaveProperty('potential');
    expect(combineReport(a,true).potential).toBe(a.potential);
    expect(new Set(pool.filter(x=>overall(x)===overall(a)).map(x=>x.potential)).size).toBeGreaterThan(2);
    const sample={...a,age:22,speed:80};
    expect(advanceAthlete({...sample,potential:80}).speed).toBe(80);
    expect(advanceAthlete({...sample,potential:95}).speed).toBeGreaterThan(80);
  });
  it('spends finite scouting interviews, persists reveal state and preserves potential when drafting',()=>{
    let s=beginDraft(createSeason('lake','pro',rng(),24)),d=s.draft!;
    expect(scoutingBudget(d)).toBe(8);
    expect(scoutProspect(s,'missing')).toBe(s);
    const candidates=draftChoices(d,s.team);
    expect(candidates.length).toBeGreaterThan(8);
    for(const p of candidates.slice(0,8))s=scoutProspect(s,p.id);
    expect(s.draft!.scouted).toHaveLength(8);
    expect(scoutProspect(s,candidates[0]!.id)).toBe(s);
    expect(scoutProspect(s,candidates[8]!.id)).toBe(s);
    s=readSeason(JSON.stringify(s))!;
    expect(s.draft!.scouted).toEqual(candidates.slice(0,8).map(p=>p.id));
    s=selectProspect(s,candidates[0]!.id);
    expect(s.draft!.picks.find(p=>p.team===s.team)!.athlete.potential).toBe(candidates[0]!.potential);
    expect(s.draft!.scouted).toHaveLength(8);
    expect(readSeason(JSON.stringify(s))).toEqual(s);
  });
});
