import {describe,it,expect} from 'vitest';
import {ARCHETYPES,archetypeFor,withArchetype,archetypeFatigue,archetypePossessionFactor,archetypeInterception,clutchRatings,type ArchetypeId} from '../src/archetypes';
import {initialRosters,normalizeRosters,rosterFor,overall,type Athlete,type RosterBook} from '../src/rosters';
import {rookiePool} from '../src/draft';
import {freeAgentClass,replaceAthlete} from '../src/dynasty';
import {rollInjury,availableRoster,type Injury} from '../src/health';
import {Fatigue} from '../src/fatigue';
import {Simulation,distance,type MatchSettings} from '../src/simulation';
import {lineFor} from '../src/player-stats';
import {coverageChance} from '../src/coverage';
import {ratingFactor} from '../src/teams';
import {PASS_TYPES} from '../src/v12-gameplay';
import {starRatings,starFor} from '../src/star-players';
import {createSeason,readSeason} from '../src/season';

function setup(qb:ArchetypeId='clutch-performer',receiver:ArchetypeId='iron-man',defender:ArchetypeId='clutch-performer',settings:Partial<MatchSettings>={},random=()=>.999){
 const r=rosterFor('lake'),a=rosterFor('hawks');
 const rosters:RosterBook={lake:{...r,offense:r.offense.map((p,i)=>({...p,archetype:i===0?qb:i===1?receiver:'iron-man'})),defense:r.defense.map((p,i)=>({...p,archetype:i===1?defender:'clutch-performer'}))},hawks:{...a,defense:a.defense.map((p,i)=>({...p,archetype:i===1?defender:'clutch-performer'}))}};
 return new Simulation(random,'play',{rosters,...settings});
}
const keepAway=(g:Simulation)=>g.defense.forEach(d=>Object.assign(d,{x:g.field.length,y:g.field.width-1}));
describe('1.4 archetype identities and migration',()=>{
 it('assigns every trait across 40 teams with natural-role eligibility and stable ratings-independent identities',()=>{
  const all=Object.values(initialRosters(true)).flatMap(r=>[...r.offense,...r.defense,...r.reserves!]);
  expect(new Set(all.map(a=>archetypeFor(a).id)).size).toBe(ARCHETYPES.length);
  for(const a of all){const trait=archetypeFor(a);expect(trait.positions).toContain(a.position);const changed={...a,archetype:undefined,age:50,speed:55};expect(archetypeFor(changed).id).toBe(trait.id);}
 });
 it('migrates an old season deterministically without mutating player ratings and persists new traits',()=>{
   const s=createSeason('lake','pro',()=>.8,24);const a=s.rosters!.lake!.offense[0]!;
   const old=JSON.parse(JSON.stringify(s,(k,v)=>k==='archetype'?undefined:v));
   const migrated=readSeason(JSON.stringify(old))!,again=readSeason(JSON.stringify(migrated))!;
   expect(again).toEqual(migrated);expect(migrated.rosters!.lake!.offense[0]!.archetype).toBe(a.archetype);
   expect(overall(migrated.rosters!.lake!.offense[0]!)).toBe(overall(a));
   expect(normalizeRosters(old.rosters).lake!.offense[0]!.archetype).toBe(a.archetype);
 });
 it('preserves an athlete trait in manual or injury replacement slots, snapshots and stat lines',()=>{
  const r=rosterFor('lake'),reserve=r.reserves![0]!,old={...reserve,archetype:'playmaker' as const};
  const book={lake:{...r,reserves:[old,r.reserves![1]!]}};
  const qb=r.offense[0]!,injury:Injury={id:qb.id,name:qb.name,team:'lake',severity:'moderate',remaining:0,plays:999,label:'Out'};
  const emergency=availableRoster('lake',book,{[qb.id]:injury}).offense[0]!;
  expect(emergency.position).toBe('QB');expect(archetypeFor(emergency).id).toBe('playmaker');
  const g=new Simulation(()=>.999,'play',{rosters:book,multiplayer:true});
  expect(g.substitute('offense',0)).toBe(true);expect(g.offense[0]!.athlete!.id).toBe(old.id);
  expect(archetypeFor(g.offense[0]!.athlete!).id).toBe('playmaker');
  const replica=new Simulation(()=>.999,'play',{multiplayer:true});replica.applyOnlineSnapshot(JSON.parse(JSON.stringify(g.onlineSnapshot())));
  expect(replica.offense[0]!.athlete!.archetype).toBe('playmaker');expect(lineFor(replica.offense[0]!.athlete!,'lake').archetype).toBe('playmaker');
  g.snap();g.onlineBoost('home');expect(g.boost).toBe(.48); // a substituted Playmaker at QB can't get a carrier-only juke bonus
 });
 it('materializes rookies and free agents; same-role replacements keep explicit identity',()=>{
  const pool=[...rookiePool(2028),...freeAgentClass(2028)];
  for(const a of pool){expect(a.archetype).toBe(archetypeFor(a).id);expect(archetypeFor(a).positions).toContain(a.position);}
  const r=rosterFor('lake'),next=pool.find(a=>a.position==='QB')!;
  expect(replaceAthlete(r,r.offense[0]!,next).offense[0]!.archetype).toBe(next.archetype);
  expect(withArchetype({...next,archetype:'ball-hawk'}).archetype).not.toBe('ball-hawk');
 });
});
describe('1.4 distinct playmaking mechanics',()=>{
 it('Gunslinger throws travel faster, keeping pass type, target and bounds',()=>{
  const flight=(trait:ArchetypeId)=>{const g=setup(trait);g.snap();keepAway(g);g.step(.15);expect(g.pass(4,'touch')).toBe(true);return g.flight!};
  const quick=flight('gunslinger'),plain=flight('clutch-performer');expect(quick.duration).toBeLessThan(plain.duration);expect(quick.duration).toBeGreaterThanOrEqual(.2);expect(quick.passType).toBe(plain.passType);expect(quick.receiver).toBe(plain.receiver);
 });
 it('Field General increases the physical catch window without granting an automatic completion',()=>{
  function outcome(qb:ArchetypeId,gap:number){
   const g=setup(qb);g.snap();g.carrier=0;
   g.flight={kind:'pass',from:{x:2,y:4},to:{x:20,y:4},receiver:1,elapsed:1,duration:1,passType:'touch'};
   const receiver=g.offense[1]!;receiver.athlete!.catching=80;Object.assign(receiver,{x:20-gap,y:4});
   (g as unknown as {resolvePass():void}).resolvePass();
   return g.carrier===1;
  }
  expect(outcome('clutch-performer',1.9)).toBe(false);expect(outcome('field-general',1.9)).toBe(true);expect(outcome('field-general',3)).toBe(false);
 });
 it('Speed Demon changes carrier movement and Route Artist route speed only',()=>{
  const normal=setup('clutch-performer','iron-man'),demon=setup('clutch-performer','speed-demon'),artist=setup('clutch-performer','route-artist');
  expect(demon.routeSpeed(demon.offense[1]!)/normal.routeSpeed(normal.offense[1]!)).toBeCloseTo(1.06);
  expect(artist.routeSpeed(artist.offense[1]!)/normal.routeSpeed(normal.offense[1]!)).toBeCloseTo(1.07);
  const moved=(g:Simulation)=>{g.snap();keepAway(g);g.carrier=1;const p=g.offense[1]!,before={...p};g.step(.15,{x:1,y:0});return distance(before,p)};
  const base=moved(normal);expect(moved(demon)/base).toBeCloseTo(1.06);expect(moved(artist)/base).toBeCloseTo(1);
 });
 it('Clutch triggers only in close late formations or OT and stacks capped with stars',()=>{
  const g=setup('clutch-performer','clutch-performer','clutch-performer',{timed:true});const original=g.offense[0]!.athlete!.passing;
  g.quarter=3;g.gameClock=30;g.lineUp();expect(g.offense[0]!.athlete!.passing).toBe(original);
  g.quarter=4;g.gameClock=61;g.lineUp();expect(g.offense[0]!.athlete!.passing).toBe(original);
  g.gameClock=60;g.score=7;g.lineUp();expect(g.offense[0]!.athlete!.passing).toBe(Math.min(99,original+6));
  g.score=9;g.lineUp();expect(g.offense[0]!.athlete!.passing).toBe(original);
  g.quarter=5;g.lineUp();expect(g.offense[0]!.athlete!.passing).toBe(Math.min(99,original+6));
  const star=starFor('lake'),clutch={...star.athlete,archetype:'clutch-performer' as const};
  expect(clutchRatings(starRatings(clutch,star),true).speed).toBeLessThanOrEqual(99);
  expect(g.settings.rosters!.lake!.offense[0]!.passing).toBe(original);
 });
 it('Flag Snatcher extends selected defender reach and Ball Hawk raises only interception odds',()=>{
  const plain=setup('clutch-performer','iron-man','clutch-performer',{multiplayer:true}),snatcher=setup('clutch-performer','iron-man','flag-snatcher',{multiplayer:true});
  plain.switchDefender(1);snatcher.switchDefender(1);expect(snatcher.flagReach/plain.flagReach).toBeCloseTo(1.10);
  expect(archetypeInterception({...plain.defense[1]!.athlete!,archetype:'ball-hawk'})).toBe(1.20);
  expect(archetypeInterception(plain.defense[1]!.athlete)).toBe(1);
 });
 it('Ball Hawk flips a borderline breakup into an interception but an actual blitzing rusher cannot pick',()=>{
  const run=(trait:ArchetypeId,blitz:boolean)=>{
   let roll=.999;const g=setup('clutch-performer','iron-man',trait,{multiplayer:true},()=>roll);
   expect(g.selectDefense(blitz?2:0)).toBe(true);expect(g.isRusher(1)).toBe(blitz);
   const f={kind:'pass' as const,from:{x:3,y:4},to:{x:20,y:4},elapsed:1,duration:1,receiver:1,passType:'touch' as const};g.flight=f;g.phase='flight';
   keepAway(g);const d=g.defense[1]!,r=g.offense[1]!;Object.assign(d,{x:20.35,y:4});Object.assign(r,{x:21.9,y:4});
   const chance=coverageChance(f.from,f.to,f.to,d,r,1,PASS_TYPES.touch.arc),factor=ratingFactor(d.athlete!.coverage,.008)*g.defendStrategy.coverage;
   const baseline=Math.min(chance.breakup*factor,chance.interception*factor);roll=baseline*1.1;
   expect(roll).toBeGreaterThan(0);expect(roll).toBeLessThan(chance.breakup*factor);
   expect((g as unknown as {contestPass():boolean}).contestPass()).toBe(true);
   return g.result?.outcome;
  };
  expect(run('clutch-performer',false)).toBe('defended');
  expect(run('ball-hawk',false)).toBe('interception');
  expect(run('ball-hawk',true)).toBe('defended');
 });
 it('Playmaker extends the juke after receiving and can only activate it once; catch protection is bounded',()=>{
  const game=(trait:ArchetypeId)=>{const g=setup('clutch-performer',trait);g.snap();g.flight={kind:'pass',from:{x:2,y:4},to:{x:15,y:4},receiver:1,elapsed:1,duration:1};Object.assign(g.offense[1]!,{x:15,y:4});(g as unknown as {resolvePass():void}).resolvePass();g.juke();return g};
  const plain=game('iron-man'),maker=game('playmaker');expect(maker.catchGrace-plain.catchGrace).toBeCloseTo(.10);
  expect(plain.boost).toBe(.48);expect(maker.boost).toBe(.60);keepAway(maker);maker.step(.1);const remaining=maker.boost;maker.juke();expect(maker.boost).toBe(remaining);
 });
 it('Iron Man and Energizer preserve stamina and injury odds without stacking leaders repeatedly',()=>{
  const athletes=rosterFor('lake').offense.slice(1).map((a,i)=>({...a,archetype:(['iron-man','energizer','energizer','playmaker'] as const)[i]!}));
  const mods=archetypeFatigue(athletes);expect(mods[athletes[0]!.id]).toBeCloseTo(.75*.92);expect(mods[athletes[3]!.id]).toBe(.92);
  const solo=archetypeFatigue([athletes[1]!]);expect(solo[athletes[1]!.id]).toBe(1);
  const active=athletes.map(a=>a.id),fatigue=new Fatigue();fatigue.complete(active,active,10,undefined,mods);
  expect(fatigue.get(athletes[0]!.id)).toBeGreaterThan(fatigue.get(athletes[3]!.id));
  const iron={...athletes[0]!,age:25};expect(rollInjury(()=>.0025,[iron],()=> 'lake')).toBeUndefined();
  expect(rollInjury(()=>.0025,[{...iron,archetype:'playmaker'}],()=> 'lake')).toBeDefined();
  expect(rollInjury(()=>.0025,[{...iron,age:35}],()=> 'lake')).toBeDefined();
 });
 it('completed downs apply same-team fatigue modifiers to active athletes only',()=>{
   const g=setup('clutch-performer','energizer');
   const qb=g.offense[0]!.athlete!,leader=g.offense[1]!.athlete!,runner=g.offense[2]!.athlete!,defender=g.defense[0]!.athlete!;
   g.snap();keepAway(g);g.offense[0]!.y=-1;g.step(.01);
   expect(g.phase).toBe('result');
   const loss=(g:Simulation,a:Athlete)=>100-g.fatigue.get(a.id);
   // The carrier's two-point fatigue premium is still active: factor out that premium.
   expect(loss(g,runner)/loss(g,leader)).toBeCloseTo(.75*.92);
   expect(loss(g,defender)/loss(g,leader)).toBeCloseTo(1);
   expect(loss(g,qb)).toBeLessThan(4.01);
 });
 it('simulation-only matchup factors are bounded, action-specific and never mutate base ratings',()=>{
  const g=setup('gunslinger','route-artist','ball-hawk'),off=g.settings.rosters!.lake!,def=g.settings.rosters!.hawks!,before=JSON.stringify(g.settings.rosters);
  const factor=archetypePossessionFactor(off,def);
  const neutral=archetypePossessionFactor({...off,offense:off.offense.map((a:Athlete)=>({...a,archetype:'clutch-performer'}))},{...def,defense:def.defense.map(a=>({...a,archetype:'clutch-performer'}))});
  expect(neutral).toEqual({pass:1,run:1});expect(factor.pass).not.toBe(neutral.pass);expect(factor.run).toBe(neutral.run);expect(JSON.stringify(g.settings.rosters)).toBe(before);
  expect(factor.pass).toBeGreaterThan(.9);expect(factor.pass).toBeLessThan(1.1);
 });
});
