import { describe,it,expect } from 'vitest';
import { Simulation, BIG_FIELD, FIELD } from '../src/simulation';
import { TEAMS,difficultyFor } from '../src/teams';
import { playbookFor } from '../src/playbooks';
import { starFor,starRatings,starTeam } from '../src/star-players';
import { rosterFor } from '../src/rosters';
import { clubDesign,defaultDesign,installDesigns,validateDesigns,parseRules,fanExcitement,DEFAULT_RULES } from '../src/customization';
import { stadiumFor } from '../src/stadiums';
import { lineToGain } from '../src/field-rules';
import { applyOnlineCommand } from '../src/online-protocol';
import { attributeDrive,type BoxScore } from '../src/player-stats';
import { opponentPossession } from '../src/opponent';
import { createSeason,currentFixture,recordGame,simulateRound,readSeason,playoffCount } from '../src/season';
const stats={touchdowns:1,completions:1,attempts:1,rushingYards:0,flags:0,interceptions:0,conversions:0};
function runTo(g:Simulation,x:number){expect(g.selectPlay(3)).toBe(true);expect(g.snap()).toBe(true);Object.assign(g.offense[g.carrier]!,{x,y:-.5});g.step(1/120);expect(g.phase).toBe('result');}
describe('Retro Flag 1.0',()=>{
 it('has 12 offensive and six defensive calls, with different routes and formations for each of 40 teams',()=>{
   const books=TEAMS.map(t=>playbookFor(t.id));expect(books).toHaveLength(40);
   for(const b of books){expect(b.offense.filter(p=>p.kind==='pass')).toHaveLength(6);expect(b.offense.filter(p=>p.kind==='run')).toHaveLength(6);expect(b.defense).toHaveLength(6);expect(new Set(b.offense.map(p=>p.name)).size).toBe(12);}
   expect(new Set(books.map(b=>JSON.stringify(b.offense.map(p=>p.routes)))).size).toBe(40);
   expect(new Set(books.map(b=>JSON.stringify(b.defense.map(p=>[p.offsets,p.lanes])))).size).toBe(40);
 });
 it('allows both leaders to audible before snap, skips runs in pass-only zones and rejects live changes',()=>{
   const g=new Simulation(()=>.99,'play',{timed:true,multiplayer:true});
   expect(applyOnlineCommand(g,'home',{kind:'audible',phase:'ready'})).toBe(true);expect(g.playIndex).toBe(1);
   expect(applyOnlineCommand(g,'away',{kind:'audible',phase:'ready'})).toBe(true);expect(g.defensivePlayIndex).toBe(1);
   expect(g.audibleMessage).toMatch(/DEFENSIVE AUDIBLE/);g.spot=36;g.playIndex=2;g.lineUp();expect(g.audible('home')).toBe(true);expect(g.playIndex).toBe(6);
   g.snap();expect(g.audible('home')).toBe(false);expect(g.audible('away')).toBe(false);
 });
 it.each([0,1])('an assigned blitzer %i can deflect but never intercept a low pass',id=>{
   const g=new Simulation(()=>0,'play',{multiplayer:true});g.selectDefense(2);expect(g.isRusher(id)).toBe(true);
   g.snap();g.pass(1);const f=g.flight!;f.elapsed=f.duration*.90;const ball=g.ball;
   for(const d of g.defense)Object.assign(d,{x:0,y:0});g.switchDefender(id);Object.assign(g.defense[id]!,ball);Object.assign(g.offense[1]!,f.to,{waypoint:99});g.contest();
   for(let i=0;i<48&&g.phase==='flight';i++)g.step(1/120);
   expect(g.result?.outcome).toBe('defended');expect(g.interceptions).toBe(0);
 });
 it('never credits the standard rusher with an interception in simulated games',()=>{
   const box:BoxScore={};const off=rosterFor('lake'),def=rosterFor('hawks');
   for(let i=0;i<100;i++)attributeDrive(box,opponentPossession(5,FIELD,()=>0),off,def,'lake','hawks',i);
   expect(box[def.defense[0]!.id]?.picks??0).toBe(0);expect(Object.values(box).reduce((sum,a)=>sum+a.picks,0)).toBe(100);
 });
 it('identifies stars and gives their actual player an ability without changing the saved roster',()=>{
   const stars=TEAMS.map(t=>starFor(t.id));expect(new Set(stars.map(s=>s.athlete.id)).size).toBe(40);
   for(const t of TEAMS){const st=starFor(t.id),base={...st.athlete};expect(starRatings(st.athlete,st)).not.toEqual(base);expect(st.athlete).toEqual(base);expect(starTeam(t.id).id).toBe(t.id);}
   const g=new Simulation(()=>.99,'play',{stars:true}),st=g.starOf(g.homeTeam.id);
   if(!g.offense.some(p=>g.isStar(p))){g.down=4;g.punt();g.nextPlay();}
   const player=[...g.offense,...g.defense].find(p=>g.isStar(p)&&p.team==='home')!;expect(player.athlete).toMatchObject(starRatings(st.athlete,st));
   expect(rosterFor(g.homeTeam.id)[st.athlete.position==='QB'?'offense':'defense']).toBeDefined();
 });
 it('announces a breakaway, but only once until the next snap',()=>{
   const g=new Simulation(()=>.999,'play',{timed:true});g.selectPlay(3);g.snap();g.step(.2);
   const carrier=g.offense[g.carrier]!;Object.assign(carrier,{x:30,y:14});for(const d of g.defense)Object.assign(d,{x:5,y:0});
   g.step(1/120);expect(g.announcement).toMatch(/breaks free|all the way/);const first=g.announcement;g.step(1/120);expect(g.announcement).toBe(first);
 });
 it('uses 20-yard first-down markers and keeps the three-down second-half rule',()=>{
   const g=new Simulation(()=>.999,'play',{timed:true});expect(g.target).toBe(25);runTo(g,24);expect(g.down).toBe(2);expect(g.target).toBe(25);g.nextPlay();runTo(g,26);expect(g.down).toBe(1);expect(g.target).toBe(46);g.nextPlay();runTo(g,43);expect(g.target).toBe(46);expect(g.down).toBe(2);expect(g.maxOffensiveDowns).toBe(3);g.nextPlay();runTo(g,47);expect(g.down).toBe(1);expect(g.target).toBe(67);g.nextPlay();runTo(g,33);expect(g.maxOffensiveDowns).toBe(3);expect(lineToGain(71,BIG_FIELD.length)).toBe(80);
   expect(new Simulation().target).toBe(25);const d=opponentPossession(5,FIELD,()=>.999,{pass:1,run:1,runPreference:0});expect(d.result).toBe('touchdown');expect(d.plays.slice(0,2).map(p=>p.down)).toEqual([1,1]);
 });
 it('raises Elite difficulty while keeping it below Hall of Fame',()=>{
   const l=difficultyFor('legend'),e=difficultyFor('elite'),h=difficultyFor('hall-of-fame');
   expect(e.coverage).toBeGreaterThan(1.63);expect(e.coverage).toBeLessThan(h.coverage);expect(e.cpuAccuracy).toBeGreaterThan(1.22);expect(e.cpuThrowMin).toBeLessThan(.38);expect(e.flagWindow).toBeLessThan(l.flagWindow);expect(e.flagWindow).toBeGreaterThan(h.flagWindow);expect(e.simulation).toBeGreaterThan(1.44);
 });
 it('stores custom club identities without modifying the original online club, rejects invalid or duplicate identities',()=>{
   const d={...defaultDesign('lake'),name:'Ryne Rockets',abbr:'RYNE',stadium:'Kevin Field',color:'#4567bb',fans:'drums' as const};
   try{expect(installDesigns({lake:d})).toBe(true);expect(clubDesign('lake')).toEqual(d);expect(stadiumFor('lake').name).toBe('Kevin Field');expect(new Simulation().homeTeam.name).toBe(d.name);expect(new Simulation(()=>.9,'play',{multiplayer:true}).homeTeam.name).toBe(defaultDesign('lake').name);expect(validateDesigns({lake:{...d,abbr:defaultDesign('hawks').abbr}})).toBeNull();expect(validateDesigns({lake:{...d,color:'evil'}})).toBeNull();}
   finally{installDesigns({});}
   expect(fanExcitement(70,20,.8)).toBeGreaterThan(fanExcitement(30,-20,.2));
 });
 it.each([false,true])('supports sixteen-team playoffs with consolation %s and persists rules',consolation=>{
   const rules={...DEFAULT_RULES,quarterMinutes:1 as const,playoffTeams:16 as const,consolation,penalties:false,injuries:false};
   let s=createSeason('lake','pro',()=>.95,40,rules);expect(playoffCount(s)).toBe(16);expect(readSeason(JSON.stringify(s))?.rules).toEqual(rules);
   expect(parseRules({...rules,quarterMinutes:7})).toBeNull();expect(new Simulation(()=>.999,'play',{timed:true,quarterSeconds:60}).clockLabel).toBe('1:00');
   while(!s.finished){const f=currentFixture(s);s=f?recordGame(s,f.id,21,0,stats,()=>.95):simulateRound(s,()=>.95);}
   expect(s.champion).toBeTruthy();expect(s.seeds).toHaveLength(16);expect(s.consolationSeeds).toHaveLength(consolation?8:0);expect(!!s.consolationChampion).toBe(consolation);expect(readSeason(JSON.stringify(s))?.champion).toBe(s.champion);
 });
});
