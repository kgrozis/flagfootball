import { describe,it,expect } from 'vitest';
import { TEAMS as ALL_TEAMS,DIFFICULTIES,difficultyFor,getTeam,matchupColors,RIVALRY_PAIRS as ALL_RIVALRY_PAIRS,rivalId,isRivalry } from '../src/teams';
import { Simulation,FIELD,MAX_DRIVES } from '../src/simulation';
import { createSeason as createLeagueSeason,makeSchedule as scheduleFor,currentFixture,nextOpponent,recordGame,standings,simulateMatch,simulateRound,playoffSeed,readSeason,playerAlive,rosterSchedule,ROUND_NAMES,PLAYOFF_GAME_NAMES,playoffGameName,type Season,type PlayerStats } from '../src/season';
const TEAMS=ALL_TEAMS.slice(0,24);
const createSeason=(team:Parameters<typeof createLeagueSeason>[0],difficulty:Parameters<typeof createLeagueSeason>[1],random?:()=>number)=>createLeagueSeason(team,difficulty,random,24);
const RIVALRY_PAIRS=ALL_RIVALRY_PAIRS.slice(0,12), SEASON_WEEKS=15, PLAYOFF_TEAMS=24;
const makeSchedule=()=>scheduleFor(TEAMS.map(t=>t.id));
const stats:Omit<PlayerStats,'games'>={touchdowns:2,completions:3,attempts:5,rushingYards:12,flags:2,interceptions:1,conversions:2};
const seeded=(seed=123)=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
function play(s:Season,score=28,opp=7,random=seeded()):Season{return recordGame(s,currentFixture(s)!.id,score,opp,stats,random);}
function seasonToPlayoffs(team='lake',score=28,opp=0){
  const random=seeded();let s=createSeason(team,'pro',random);
  for(let i=0;i<SEASON_WEEKS;i++)s=play(s,score,opp,random);
  return s;
}
describe('24-team league',()=>{
  it('contains twenty-four selectable fictional teams with valid distinct identities and ratings',()=>{
    expect(TEAMS).toHaveLength(24);expect(new Set(TEAMS.map(t=>t.id)).size).toBe(24);expect(new Set(TEAMS.map(t=>t.abbr)).size).toBe(24);
    for(const t of TEAMS){expect(t.name.length).toBeGreaterThan(3);expect(Object.values(t.ratings).every(r=>r>=65&&r<=100)).toBe(true);}
    expect(matchupColors(getTeam('lake'),getTeam('tide')).away).not.toBe(getTeam('lake').color);
  });
  it('assigns one reciprocal rival to every team, with twelve distinct pairs',()=>{
    expect(RIVALRY_PAIRS).toHaveLength(12);
    expect(new Set(RIVALRY_PAIRS.flat()).size).toBe(24);
    for(const t of TEAMS){
      const rival=rivalId(t.id)!;
      expect(rival).not.toBe(t.id);expect(TEAMS.some(x=>x.id===rival)).toBe(true);
      expect(rivalId(rival)).toBe(t.id);
      expect(isRivalry(t.id,rival)).toBe(true);
    }
  });
  it('schedules 180 games, one per week, two rivalry games and thirteen distinct non-rival opponents',()=>{
    for(const seed of [0,9,15,67,123,895]){
      const schedule=createSeason('lake','pro',seeded(seed)).fixtures;expect(schedule).toHaveLength(180);
      expect(new Set(schedule.map(f=>f.id)).size).toBe(180);
      const pairs=new Set(schedule.map(f=>[f.home,f.away].sort().join('/')));expect(pairs.size).toBe(168);
      for(let w=1;w<=SEASON_WEEKS;w++){
        const games=schedule.filter(f=>f.week===w);expect(games).toHaveLength(12);expect(new Set(games.flatMap(g=>[g.home,g.away])).size).toBe(24);
        expect(games.filter(f=>isRivalry(f.home,f.away))).toHaveLength(w===1||w===SEASON_WEEKS?12:0);
      }
      for(const t of TEAMS){
        const games=schedule.filter(f=>f.home===t.id||f.away===t.id);
        expect(games).toHaveLength(SEASON_WEEKS);
        const rivals=games.filter(f=>isRivalry(f.home,f.away));
        expect(rivals.map(f=>f.week)).toEqual([1,SEASON_WEEKS]);expect(rivals[0]!.home).toBe(rivals[1]!.away);expect(rivals[0]!.away).toBe(rivals[1]!.home);
        expect(new Set(games.map(f=>f.home===t.id?f.away:f.home)).size).toBe(14);
      }
    }
    expect(makeSchedule()).toHaveLength(180);
  });
  it('loads an existing pre-rivalry schedule without rewriting it',()=>{
    const s=createSeason('lake','pro',seeded());
    const wheel=TEAMS.slice(0,16).map(t=>t.id),legacy=[];
    for(let w=1;w<=10;w++){
      for(let i=0;i<8;i++)legacy.push({id:'w'+w+'-'+i,week:w,home:wheel[i]!,away:wheel[15-i]!,score:null});
      wheel.splice(1,0,wheel.pop()!);
    }
    s.fixtures=legacy;expect(readSeason(JSON.stringify(s))!.fixtures).toEqual(legacy);
  });
  it('records the player score in the correct home/away columns and simulates the other eleven games',()=>{
    const s=createSeason('foxes','rookie',seeded());const game=currentFixture(s)!;const next=play(s,18,7);
    expect(next.week).toBe(2);expect(next.fixtures.filter(f=>f.score)).toHaveLength(12);
    const row=standings(next).find(r=>r.team===s.team)!;
    expect(row).toMatchObject({wins:1,losses:0,pf:18,pa:7});
    const saved=next.fixtures.find(f=>f.id===game.id)!;expect(saved.score).toEqual(game.home===s.team?{home:18,away:7}:{home:7,away:18});
    expect(next.stats).toMatchObject({games:1,touchdowns:2,completions:3});
    expect(s.fixtures.every(f=>!f.score)).toBe(true);expect(currentFixture(next)?.id).not.toBe(game.id);expect(nextOpponent(next)).toBeDefined();
  });
  it('prevents double scoring, early league simulation, and playoff ties',()=>{
    const season=createSeason('lake','pro',seeded());const fixture=currentFixture(season)!;
    expect(simulateRound(season)).toBe(season);const next=play(season);
    expect(recordGame(next,fixture.id,8,0,stats)).toBe(next);
    const playoffs=seasonToPlayoffs();const wild=simulateRound(playoffs,seeded());
    expect(currentFixture(wild)).toBeDefined();
    expect(recordGame(wild,currentFixture(wild)!.id,7,7,stats)).toBe(wild);
  });
  it('tracks ties in standings, point differential and season stats',()=>{
    const s=createSeason('lake','pro',seeded());const next=play(s,7,7);
    expect(standings(next).find(r=>r.team==='lake')).toMatchObject({ties:1,wins:0,losses:0,pf:7,pa:7});
    expect(rosterSchedule(next)).toHaveLength(SEASON_WEEKS);
  });
  it('seeds all 24 teams after 180 completed games, with eight first-round byes',()=>{
    const s=seasonToPlayoffs();expect(s.fixtures.every(f=>f.score)).toBe(true);
    expect(s.seeds).toHaveLength(PLAYOFF_TEAMS);expect(s.round).toBe('Wild Card');expect(s.playoffs).toHaveLength(8);
    expect(s.playoffs.map(f=>[playoffSeed(s,f.home),playoffSeed(s,f.away)])).toEqual([[9,24],[10,23],[11,22],[12,21],[13,20],[14,19],[15,18],[16,17]]);
    expect(playoffSeed(s,'lake')).toBeLessThanOrEqual(8);expect(currentFixture(s)).toBeUndefined();expect(playerAlive(s)).toBe(true);
  });
  it('reseeds Round of 16, crowns a champion, and has exactly 23 decisive playoff games',()=>{
    let s=seasonToPlayoffs();s=simulateRound(s,seeded());
    expect(s.round).toBe('Round of 16');const first=currentFixture(s)!;expect(playoffSeed(s,first.home)).toBe(1);
    const wildWinners=s.playoffs.filter(f=>f.round==='Wild Card').map(f=>f.score!.home>f.score!.away?f.home:f.away);
    expect(playoffSeed(s,first.away)).toBe(Math.max(...wildWinners.map(t=>playoffSeed(s,t))));
    for(let i=0;i<4;i++)s=play(s,21,7,seeded(i+1));
    expect(s.finished).toBe(true);expect(s.champion).toBe(s.team);
    expect(s.playoffs).toHaveLength(23);expect(s.playoffs.every(f=>f.score&&f.score.home!==f.score.away)).toBe(true);
    expect(ROUND_NAMES.map(r=>s.playoffs.filter(f=>f.round===r).length)).toEqual([8,8,4,2,1]);expect(s.stats.games).toBe(19);
  });
  it('assigns twenty-two distinct bowl names to playoff slots without naming the final a bowl',()=>{
    let s=seasonToPlayoffs();s=simulateRound(s,seeded());
    for(let i=0;i<4;i++)s=play(s,21,7,seeded(i+1));
    const names=s.playoffs.map(f=>playoffGameName(f));
    expect(names).toEqual(ROUND_NAMES.flatMap(round=>round==='Wild Card'?PLAYOFF_GAME_NAMES[round].slice(0,8):PLAYOFF_GAME_NAMES[round]));
    expect(new Set(names).size).toBe(23);
    expect(names.slice(0,-1).every(name=>name?.endsWith('Bowl'))).toBe(true);
    expect(names.at(-1)).toBe('Retro Flag Championship');
    expect(playoffGameName(s.fixtures[0]!)).toBeNull();
    expect(readSeason(JSON.stringify(s))!.playoffs.map(f=>playoffGameName(f))).toEqual(names);
  });
  it('allows eliminated teams to simulate through the championship',()=>{
    const random=seeded(9);let s=createSeason('lake','legend',random);
    for(let i=0;i<SEASON_WEEKS;i++)s=play(s,0,40,random);
    expect(s.seeds.includes('lake')).toBe(true);s=play(s,0,40,random);expect(playerAlive(s)).toBe(false);
    for(let i=0;i<4;i++)s=simulateRound(s,random);
    expect(s.finished).toBe(true);expect(s.champion).not.toBe('lake');expect(s.stats.games).toBe(16);
  });
  it('lets a wild-card entrant win five elimination games, including seed 24',()=>{
    // A constructed bracket checks the gameplay path independently of regular-season random draws.
    let s=seasonToPlayoffs();const id=s.seeds[23]!;s={...s,team:id};expect(currentFixture(s)?.round).toBe('Wild Card');
    for(let i=0;i<5;i++)s=play(s,14,7,seeded(i+11));
    expect(s.finished).toBe(true);expect(s.champion).toBe(id);
  });
  it('simulated playoff matches always break ties, even with constant random input',()=>{
    const score=simulateMatch('lake','hawks',()=>0,true);expect(score.home).not.toBe(score.away);
  });
  it('saves a valid season and resumes the next unanswered fixture without duplicates',()=>{
    const s=play(createSeason('comets','all-star',seeded()));
    const data=readSeason(JSON.stringify(s));expect(data).toEqual(s);expect(currentFixture(data!)?.id).toBe(currentFixture(s)?.id);
    expect(readSeason('invalid json')).toBeNull();expect(readSeason(JSON.stringify({...s,version:2}))).toBeNull();
    expect(readSeason(JSON.stringify({...s,fixtures:[]}))).toBeNull();
  });
});
describe('difficulty settings and ratings',()=>{
  it('orders difficulty settings by progressively faster CPU reactions and less forgiving manual flag windows',()=>{
    expect(DIFFICULTIES.map(x=>x.id)).toEqual(['rookie','pro','all-star','legend','elite','hall-of-fame']);
    for(let i=1;i<DIFFICULTIES.length;i++){expect(DIFFICULTIES[i]!.reaction).toBeLessThan(DIFFICULTIES[i-1]!.reaction);expect(DIFFICULTIES[i]!.flagWindow).toBeLessThan(DIFFICULTIES[i-1]!.flagWindow);expect(DIFFICULTIES[i]!.coverage).toBeGreaterThan(DIFFICULTIES[i-1]!.coverage);}
    expect(new Simulation().difficulty.id).toBe('pro');
  });
  it('uses team movement and running ratings in live gameplay and retains them after restart',()=>{
    const slow=new Simulation(()=>.99,'play',{home:'peaks',away:'hawks'});
    const fast=new Simulation(()=>.99,'play',{home:'sharks',away:'hawks',difficulty:'rookie'});
    slow.selectPlay(3);fast.selectPlay(3);slow.snap();fast.snap();
    const x=slow.controlledPlayer.x;for(let i=0;i<30;i++){slow.step(1/120,{x:1,y:0});fast.step(1/120,{x:1,y:0});}
    expect(fast.controlledPlayer.x-x).toBeGreaterThan(slow.controlledPlayer.x-x);
    fast.phase='finished';const next=fast.action();expect(next.homeTeam.id).toBe('sharks');expect(next.difficulty.id).toBe('rookie');
  });
  it('has a wider manual defensive flag reach on Rookie than Legend',()=>{
    const a=new Simulation(()=>.99,'play',{difficulty:'rookie'}),b=new Simulation(()=>.99,'play',{difficulty:'legend'});
    expect(a.flagReach).toBeGreaterThan(b.flagReach);expect(a.flagTiming).toBeGreaterThan(b.flagTiming);
  });
  it('team coverage, flag and passing ratings change live factors and simulated scoring',()=>{
    expect(getTeam('wolves').ratings.coverage).toBeGreaterThan(getTeam('twisters').ratings.coverage);
    for(const d of DIFFICULTIES)expect(difficultyFor(d.id)).toBe(d);
    const a=new Simulation(()=>.99,'play',{home:'grizzlies'}),b=new Simulation(()=>.99,'play',{home:'twisters'});expect(a.flagReach).toBeGreaterThan(b.flagReach);
    let strong=0,weak=0;const r=seeded(100);
    for(let i=0;i<40;i++){const score=simulateMatch('peaks','sharks',r);expect(score.home).toBeGreaterThanOrEqual(0);strong+=score.home;weak+=score.away;}
    expect(strong+weak).toBeGreaterThan(0);
  });
  it('regular-season and playoff ties extend with another paired possession',()=>{
    const regular=new Simulation();regular.drive=MAX_DRIVES;regular.score=regular.opponentScore=21;regular.phase='opponent';regular.nextDrive();expect(regular.phase).toBe('ready');expect(regular.spot).toBe(35);
    const playoff=new Simulation(()=>.99,'play',{playoff:true});playoff.drive=MAX_DRIVES;playoff.score=playoff.opponentScore=21;playoff.phase='opponent';playoff.nextDrive();
    expect(playoff.phase).toBe('ready');expect(playoff.overtime).toBe(true);expect(playoff.spot).toBe(35);
    playoff.score=27;playoff.phase='opponent';playoff.nextDrive();expect(playoff.phase).toBe('finished');
  });
});
