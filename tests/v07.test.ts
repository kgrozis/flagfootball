import { describe,it,expect } from 'vitest';
import { Simulation,FIELD,MAX_DRIVES } from '../src/simulation';
import { Momentum } from '../src/momentum';
import { rosterFor, initialRosters, type Athlete } from '../src/rosters';
import { rollInjury, availableRoster, recoverGame, recoverPlay, type Injury, type InjuryBook } from '../src/health';
import { advanceAthlete, leagueLegacy, ageRosters, emptyLegacy } from '../src/legacy';
import { credit, type BoxScore } from '../src/player-stats';
import { createSeason as createLeagueSeason, currentFixture, recordGame, readSeason, makeSchedule, simulateRound, leagueSize, type Season } from '../src/season';
import { beginDraft, draftChoices, selectProspect, finishDraft } from '../src/draft';
import { TEAMS as ALL_TEAMS } from '../src/teams';
import { cameraCenter, project, unprojectVector } from '../src/projection';
const TEAMS=ALL_TEAMS.slice(0,24);
const createSeason=(team:Parameters<typeof createLeagueSeason>[0],difficulty:Parameters<typeof createLeagueSeason>[1],random?:()=>number)=>createLeagueSeason(team,difficulty,random,24);
const stats={touchdowns:1,completions:2,attempts:3,rushingYards:10,flags:3,interceptions:0,conversions:1};
const seeded=()=>{let n=19;return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};};
const rolls=(...n:number[])=>()=>n.shift()??.99;
describe('v0.7 health and momentum',()=>{
 it('has a per-play 0.3% injury threshold and all eight duration levels',()=>{
   const a={...rosterFor('lake').offense[0]!,age:21},make=(r:number)=>rollInjury(rolls(0,0,r,0),[a],()=> 'lake')!;
   expect(rollInjury(()=>.003,[a],()=> 'lake')).toBeUndefined();
   expect(make(.1)).toMatchObject({severity:'minor',plays:1,remaining:0});
   expect(make(.4)).toMatchObject({severity:'quarter',remaining:0});
   expect(make(.98)).toMatchObject({severity:'severe',remaining:6});
   expect(make(.6)).toMatchObject({severity:'moderate',remaining:0,plays:999});
   expect(make(.9)).toMatchObject({severity:'significant',remaining:1});
   expect(make(.96)).toMatchObject({severity:'major',remaining:3});
   expect(make(.99)).toMatchObject({severity:'season',remaining:999});
   expect(make(.9995)).toMatchObject({severity:'career',remaining:999});
 });
 it('substitutes reserves without duplicating players and recovers game injuries',()=>{
   const r=rosterFor('lake'),a=r.offense[0]!,b=r.offense[1]!,injury=rollInjury(rolls(0,0,.96,0),[a],()=> 'lake')!;
   let book:InjuryBook={[a.id]:injury,[b.id]:{...injury,id:b.id,name:b.name}};
   const active=availableRoster('lake',undefined,book);
   expect(active.offense[0]!.id).toBe(r.reserves![0]!.id);expect(active.offense[0]!.position).toBe('QB');expect(active.offense[1]!.id).toContain('emergency');
   expect(new Set(active.offense.map(p=>p.id)).size).toBe(5);
   for(let i=0;i<injury.remaining;i++)book=recoverGame(book,['lake','hawks'],[]);
   expect(book[a.id]).toMatchObject({remaining:0,plays:0});expect(availableRoster('lake',undefined,book).offense[0]!.speed).toBe(a.speed-3);
   expect(recoverGame(book,['lake','hawks'],[])[a.id]).toBeUndefined();
   expect(recoverPlay({[a.id]:{...injury,remaining:0,plays:1,severity:'minor'}})[a.id]).toBeUndefined();
 });
 it('boosts a QB after four completions for exactly the next three plays without changing the roster',()=>{
   const m=new Momentum(),a=rosterFor('lake').offense[0]!,box:BoxScore={};
   for(let i=0;i<4;i++){credit(box,a,'lake',{attempts:1,completions:1,passYards:8});m.finishPlay(box);}
   expect(m.isHot(a.id)).toBe(true);expect(m.boost(a)!.passing).toBe(Math.min(99,a.passing+8));expect(rosterFor('lake').offense[0]).toEqual(a);
   m.finishPlay(box);m.finishPlay(box);expect(m.isHot(a.id)).toBe(true);m.finishPlay(box);expect(m.isHot(a.id)).toBe(false);
 });
 it('applies a live injury to the next formation',()=>{
   const g=new Simulation(rolls(0,0,.96,0,.99,.99),'play',{injuries:true});
   g.snap();g.offense[0]!.x=g.spot;g.offense[0]!.y=-1;g.step(.01);
   expect(g.injuryEvents[0]?.severity).toBe('major');g.nextPlay();expect(g.offense[0]!.athlete!.id).toBe(rosterFor('lake').reserves![0]!.id);
 });
});
describe('v0.7 safety and overtime',()=>{
 it('awards a two point safety to the defense and transfers possession to own five',()=>{
   const g=new Simulation(()=>.99);g.snap();g.offense[0]!.x=-1;g.offense[0]!.y=-1;g.step(.01);
   expect(g.result?.outcome).toBe('safety');expect(g.opponentScore).toBe(2);g.nextPlay();expect(g.onDefense).toBe(true);expect(g.spot).toBe(5);
   g.snap();g.offense[g.carrier]!.x=-1;g.offense[g.carrier]!.y=-1;g.step(.01);expect(g.result?.outcome).toBe('safety');expect(g.score).toBe(2);
 });
 it('opens from opponent 25, mandates two in OT2, and enters ten-yard shootout in OT3',()=>{
   const g=new Simulation(()=>.99,'play');g.drive=MAX_DRIVES;g.phase='opponent';g.nextDrive();
   expect(g.spot).toBe(35);expect(g.overtimeRound).toBe(1);expect(g.canPunt).toBe(false);
   g.phase='opponent';g.nextDrive();expect(g.overtimeRound).toBe(2);g.phase='conversion';expect(g.chooseConversion(1)).toBe(false);expect(g.chooseConversion(2)).toBe(true);
   g.phase='opponent';g.nextDrive();expect(g.overtimeRound).toBe(3);expect(g.spot).toBe(50);expect(g.conversionPoints).toBe(2);
   g.selectPlay(3);g.snap();g.offense[g.carrier]!.x=60;g.step(.01);expect(g.score).toBe(2);g.nextPlay();expect(g.onDefense).toBe(true);expect(g.conversionPoints).toBe(2);expect(g.spot).toBe(50);
   g.snap();g.offense[g.carrier]!.x=g.spot;g.offense[g.carrier]!.y=-1;g.step(.01);g.nextPlay();expect(g.phase).toBe('opponent');g.nextDrive();expect(g.phase).toBe('finished');
 });
});
describe('v0.7 legacy and expansion',()=>{
 it('develops young players and ages veterans',()=>{
   const a=rosterFor('lake').offense[0]!;
   expect(advanceAthlete({...a,age:22,potential:99}).speed).toBe(Math.min(99,a.speed+2));
   expect(advanceAthlete({...a,age:34}).speed).toBe(a.speed-3);
 });
 it('retires an eligible career-ending player and adds a replacement',()=>{
   const a=rosterFor('lake').offense[0]!,l=emptyLegacy();credit(l.career,a,'lake',{passTD:100});const i=rollInjury(rolls(0,0,.9999),[a],()=> 'lake')!;
   const book=ageRosters(initialRosters(),2028,l,{[a.id]:i});expect(l.retired.find(x=>x.id===a.id)).toMatchObject({hallOfFame:true,reason:'Career-ending injury'});expect(book.lake!.offense[0]!.id).not.toBe(a.id);
 });
 it('records current and archived career highs without counting a game twice',()=>{
   let s=createSeason('lake','pro',seeded()),box:BoxScore={};const a=rosterFor('lake').offense[0]!;credit(box,a,'lake',{passYards:222,passTD:4});
   s=recordGame(s,currentFixture(s)!.id,28,7,stats,seeded(),box);
   const l=leagueLegacy(s);expect(l.career[a.id]!.passYards).toBe(222);expect(leagueLegacy(s)).toEqual(l);expect(l.records.some(r=>r.title==='Game · Passing yards'&&r.value>=222)).toBe(true);
 });
 it('loads 16-team saves, uses their 12-team playoffs, and expands at offseason',()=>{
   let s=createSeason('lake','pro',seeded());s={...s,leagueSize:16,fixtures:makeSchedule(TEAMS.slice(0,16).map(t=>t.id))};
   s=readSeason(JSON.stringify(s))!;expect(leagueSize(s)).toBe(16);
   while(!s.finished){const f=currentFixture(s);s=f?recordGame(s,f.id,35,0,stats,seeded()):simulateRound(s,seeded());}
   expect(s.seeds).toHaveLength(12);expect(s.playoffs).toHaveLength(11);
   s=beginDraft(s);expect(s.draft!.order).toHaveLength(40);
   for(let i=0;i<15;i++)s=selectProspect(s,draftChoices(s.draft!,s.team)[0]!.id);
   s=finishDraft(s,seeded());expect(s.fixtures).toHaveLength(400);expect(s.legacy?.teams.lake?.titles).toBe(1);expect(readSeason(JSON.stringify(s))).not.toBeNull();
 });
 it('camera tracks the balanced diagonal view without modifying yard coordinates',()=>{
    const a=cameraCenter(5),b=cameraCenter(25);expect(a.y-b.y).toBeCloseTo(340,8);
    expect(b.x-a.x).toBeCloseTo(340,8);const delta={x:project({x:6,y:10}).x-project({x:5,y:10}).x,y:project({x:6,y:10}).y-project({x:5,y:10}).y};expect(unprojectVector(delta).x).toBeCloseTo(1,10);expect(unprojectVector(delta).y).toBeCloseTo(0,10);
 });
});
