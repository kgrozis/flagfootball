import { describe,it,expect } from 'vitest';
import { Simulation, FIELD } from '../src/simulation';
import { TEAMS as ALL_TEAMS } from '../src/teams';
import { rosterFor } from '../src/rosters';
import { playbookFor } from '../src/playbooks';
import { createSeason as createLeagueSeason,currentFixture,recordGame } from '../src/season';
import { completedWeeks,weeklyIssue } from '../src/news';

describe('v0.5 team identity',()=>{
  it('gives all twenty-four teams ten unique, stable, rated athletes',()=>{
    const athletes=TEAMS.flatMap(t=>[...rosterFor(t.id).offense,...rosterFor(t.id).defense]);
    expect(athletes).toHaveLength(240);expect(new Set(athletes.map(a=>a.id)).size).toBe(240);
    expect(new Set(athletes.map(a=>a.name)).size).toBe(240);
    for(const t of TEAMS){const r=rosterFor(t.id);expect(r.offense[0]!.position).toBe('QB');expect(new Set([...r.offense,...r.defense].map(a=>a.number)).size).toBe(10);}
    const g=new Simulation(()=>.99,'play',{home:'grizzlies',away:'twisters'});expect(g.offense[0]!.athlete).toBe(rosterFor('grizzlies').offense[0]);expect(g.defense[0]!.athlete).toBe(rosterFor('twisters').defense[0]);
    g.down=4;g.punt();g.nextPlay();expect(g.offense[0]!.athlete).toBe(rosterFor('twisters').offense[0]);expect(g.defense[0]!.athlete).toBe(rosterFor('grizzlies').defense[0]);
  });
  it('uses original team-specific offensive routes and defensive formations',()=>{
    const books=TEAMS.map(t=>playbookFor(t.id));
    expect(new Set(books.map(b=>JSON.stringify(b.offense.map(p=>p.routes)))).size).toBe(24);
    expect(new Set(books.map(b=>JSON.stringify(b.defense.map(p=>[p.offsets,p.lanes])))).size).toBe(24);
    for(const b of books){expect(b.offense.map(p=>p.kind)).toEqual(['pass','pass','pass','run','run','run','pass','pass','pass','run','run','run']);expect(b.defense).toHaveLength(6);}
    const g=new Simulation(()=>.99,'play',{home:'grizzlies',away:'twisters'});
    expect(g.play.name).toBe('Bear Claw');g.spot=26;g.lineUp();expect(g.selectPlay(3)).toBe(false);
    g.down=4;g.punt();g.nextPlay();expect(g.attackPlaybook).toBe(playbookFor('twisters').offense);expect(g.selectDefense(1)).toBe(true);expect(g.defensivePlay.name).toBe('Den Cover');
  });
  it('coaches before the opening snap and once at halftime; strategy changes real mechanics',()=>{
    const g=new Simulation(()=>.99,'simulate',{coaching:true});
    expect(g.phase).toBe('strategy');expect(g.snap()).toBe(false);
    expect(g.setStrategy('air','ballhawk')).toBe(true);
    const speed=g.routeSpeed(g.offense[1]!);expect(g.confirmCoaching()).toBe(true);expect(g.setStrategy('ground','contain')).toBe(false);
    for(let i=0;i<2;i++){g.down=4;g.punt();g.nextPlay();expect(g.lastOpponentDrive?.start).toBe(FIELD.start);g.nextDrive();}
    expect(g.phase).toBe('strategy');expect(g.halftime).toBe(true);expect(g.opponentDrives).toBe(2);
    expect(g.setStrategy('ground','contain')).toBe(true);expect(g.routeSpeed(g.offense[1]!)).toBeLessThan(speed);
    expect(g.confirmCoaching()).toBe(true);expect(g.phase).toBe('ready');
  });
  it('publishes only completed weeks and keeps historical stories grounded in past results',()=>{
    let s=createSeason('lake','pro',()=>.95);
    expect(weeklyIssue(s,1)).toBeNull();
    const stats={touchdowns:2,completions:3,attempts:4,rushingYards:25,flags:4,interceptions:0,conversions:2};
    s=recordGame(s,currentFixture(s)!.id,14,7,stats,()=>.95);
    const issue=weeklyIssue(s,1)!;expect(issue.games).toHaveLength(12);expect(issue.local).toContain('14–7');expect(completedWeeks(s)).toEqual([1]);
    s=recordGame(s,currentFixture(s)!.id,0,20,stats,()=>.95);
    expect(weeklyIssue(s,1)).toEqual(issue);expect(completedWeeks(s)).toEqual([1,2]);expect(weeklyIssue(s,2)!.local).toContain('20–0');
  });
});

import { enforcePenalty, presnapPenalty, passPenalty, runPenalty } from '../src/penalties';
import { leagueDate,fixtureWeather,formatGameDate,weatherFromRoll,WEATHER } from '../src/match-day';
import { opponentPossession } from '../src/opponent';
const TEAMS=ALL_TEAMS.slice(0,24);
const createSeason=(team:Parameters<typeof createLeagueSeason>[0],difficulty:Parameters<typeof createLeagueSeason>[1],random?:()=>number)=>createLeagueSeason(team,difficulty,random,24);
describe('NFL FLAG-inspired rare penalties',()=>{
  it('calls specified fouls below two percent per snap and below one percent per applicable live event',()=>{
    const rolls=Array.from({length:10000},(_,i)=>i/10000);
    expect(rolls.filter(r=>presnapPenalty(r)).length).toBe(150);
    expect(rolls.filter(r=>passPenalty(r)).length).toBe(80);
    expect(rolls.filter(r=>runPenalty(r)).length).toBe(80);
  });
  it('enforces loss of down, defensive first down, half distance and spot fouls',()=>{
    expect(enforcePenalty('false-start',20,2,30,60,30)).toMatchObject({spot:15,down:3,target:30,yards:-5,driveEnded:false});
    expect(enforcePenalty('offside',28,3,30,60,30)).toMatchObject({spot:33,down:1,target:53,yards:5});
    expect(enforcePenalty('illegal-rush',56,2,60,60,30)).toMatchObject({spot:58,down:1,target:60});
    expect(enforcePenalty('flag-guarding',20,4,30,60,30,28)).toMatchObject({spot:23,down:5,driveEnded:true});
    expect(enforcePenalty('defensive-interference',20,3,30,60,30,36)).toMatchObject({spot:36,down:1,target:56});
  });
  it('shows and enforces a penalty before gameplay while keeping QB and no-run rules',()=>{
    const g=new Simulation(()=>.001,'play',{penalties:true});g.spot=20;g.lineUp();expect(g.snap()).toBe(true);
    expect(g.phase).toBe('result');expect(g.result?.title).toContain('False start');expect(g.homePenalties).toBe(1);
    expect(g.spot).toBe(15);expect(g.down).toBe(2);expect(g.flight).toBeNull();g.nextPlay();expect(g.phase).toBe('ready');
    const d=new Simulation(()=>.010,'play',{penalties:true});d.spot=25;d.down=3;d.lineUp();d.snap();
    expect(d.awayPenalties).toBe(1);expect(d.spot).toBe(30);expect(d.down).toBe(1);expect(d.target).toBe(50);
  });
  it('replays a conversion after a defensive penalty; offensive loss of down ends the try',()=>{
    let roll=.99;const g=new Simulation(()=>roll,'simulate',{penalties:true});
    g.selectPlay(3);g.snap();g.offense[g.carrier]!.x=60;g.step(1/120);g.nextPlay();g.chooseConversion(1);
    roll=.010;g.snap();expect(g.result?.driveEnded).toBe(false);expect(g.spot).toBe(57);g.nextPlay();expect(g.noRunZone).toBe(true);
    roll=.001;g.snap();expect(g.result?.driveEnded).toBe(true);expect(g.score).toBe(6);expect(g.conversionAttempts).toBe(1);
  });
  it('simulates foul yardage and downs in CPU possessions',()=>{
    const d=opponentPossession(20,FIELD,()=>.001,{pass:1,run:1,runPreference:.35,penalties:true});
    expect(d.result).toBe('punt');expect(d.plays).toHaveLength(4);expect(d.plays.slice(0,3).every(p=>p.result==='penalty')).toBe(true);expect(d.plays[3]?.yards).toBe(0);
    expect(d.plays[0]).toMatchObject({down:1,spot:20,yards:-5,penalty:'False start · offense'});
  });
});
describe('match dates and weather',()=>{
  it('provides stable fictional weekly dates and fixture-specific weather',()=>{
    expect(leagueDate(1)).toBe('2027-09-05');expect(leagueDate(10)).toBe('2027-11-07');expect(leagueDate(14)).toBe('2027-12-05');
    expect(formatGameDate(leagueDate(1))).toBe('Sep 5, 2027');
    expect(fixtureWeather('w1-0',1)).toBe(fixtureWeather('w1-0',1));expect(weatherFromRoll(.99,14)).toBe('snow');expect(weatherFromRoll(.99,1)).toBe('rain');
  });
  it('has measurable weather effects on route speed and throw timing',()=>{
    const clear=new Simulation(()=>.99,'play',{weather:'clear'}),rain=new Simulation(()=>.99,'play',{weather:'rain'});
    expect(rain.routeSpeed(rain.offense[1]!)).toBeLessThan(clear.routeSpeed(clear.offense[1]!));
    clear.snap();rain.snap();clear.pass(1);rain.pass(1);
    expect(rain.flight!.duration).toBeGreaterThan(clear.flight!.duration);
    expect(WEATHER.rain.catching).toBeLessThan(WEATHER.clear.catching);
  });
});
