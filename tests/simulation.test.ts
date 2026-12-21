import { describe, expect, it } from 'vitest';
import { Simulation, FIELD, MAX_DRIVES, PLAYS, distance } from '../src/simulation';
import { project, unprojectVector } from '../src/projection';
import { lineToGain } from '../src/field-rules';
import { opponentPossession } from '../src/opponent';
import { coverageChance, resolveCoverage } from '../src/coverage';
const newGame = () => new Simulation(() => .999,'simulate');
const step = (g: Simulation, seconds: number, move = {x:0,y:0}) => {
  for(let i=0;i<Math.round(seconds*120);i++)g.step(1/120,move);
};
function rushTo(g: Simulation,x:number,y=14) {
  expect(g.selectPlay(3)).toBe(true); g.snap();
  Object.assign(g.offense[g.carrier]!,{x,y});
  Object.assign(g.defense[0]!,{x,y});
  g.catchGrace=0;g.step(1/120);
}
describe('Retro Flag v0.2 game rules',()=>{
  it('starts at the five-yard line, five players per side, and has six pass and six run plays',()=>{
    const g=newGame();expect(g.spot).toBe(FIELD.start);expect(g.offense).toHaveLength(5);expect(g.defense).toHaveLength(5);
    expect(PLAYS.filter(p=>p.kind==='pass')).toHaveLength(6);expect(PLAYS.filter(p=>p.kind==='run')).toHaveLength(6);
    expect(g.selectPlay(2)).toBe(true);expect(g.play.name).toBe('Jet Stream');expect(g.phase).toBe('ready');
  });
  it('does not move before the snap and refuses passes before play',()=>{
    const g=newGame();const x=g.offense[0]!.x;step(g,1,{x:1,y:0});expect(g.offense[0]!.x).toBe(x);expect(g.pass(1)).toBe(false);
  });
  it('snaps, runs routes, and catches a pass, transferring control to the receiver',()=>{
    const g=newGame();g.snap();step(g,.3);expect(g.offense[1]!.x).toBeGreaterThan(g.spot);expect(g.pass(2)).toBe(true);expect(g.phase).toBe('flight');step(g,.9);
    expect(g.completions).toBe(1);expect(g.carrier).toBe(2);expect(g.attempts).toBe(1);expect(g.pass(2)).toBe(false);
  });
  it('physically prevents the quarterback from crossing the line of scrimmage',()=>{
    const g=newGame();g.snap();step(g,.65,{x:1,y:0});expect(g.offense[0]!.x).toBeCloseTo(g.spot);expect(g.offense[0]!.x).toBeLessThanOrEqual(g.spot);
    // Even a manually positioned QB cannot throw from beyond the line.
    g.offense[0]!.x=g.spot+.1;expect(g.pass(2)).toBe(false);
  });
  it('hands off to a different player on a selected run play and disables passing',()=>{
    const g=newGame();g.selectPlay(4);g.snap();for(const d of g.defense)Object.assign(d,{x:55,y:25});expect(g.carrier).toBe(2);expect(g.rushes).toBe(1);expect(g.pass(1)).toBe(false);
    step(g,.8,{x:1,y:0});expect(g.offense[g.carrier]!.x).toBeGreaterThan(g.spot);
  });
  it('advances the down when a defender pulls the flag, and allows choosing a new play',()=>{
    const g=newGame();g.snap();Object.assign(g.defense[0]!,g.offense[0]!);g.step(1/120);
    expect(g.phase).toBe('result');expect(g.result?.outcome).toBe('flag');expect(g.down).toBe(2);
    expect(g.selectPlay(3)).toBe(false);g.nextPlay();expect(g.phase).toBe('ready');expect(g.selectPlay(3)).toBe(true);
  });
  it('earns exactly three offensive downs plus a mandatory punt down after midfield',()=>{
    const g=newGame();rushTo(g,31);expect(g.down).toBe(1);expect(g.target).toBe(51);expect(g.spot).toBe(31);
    expect(g.maxOffensiveDowns).toBe(3);g.nextPlay();
    for(let down=1;down<=3;down++){g.snap();g.offense[g.carrier]!.y=-.1;g.step(1/120);g.nextPlay();}
    expect(g.down).toBe(4);expect(g.mustPunt).toBe(true);expect(g.snap()).toBe(false);expect(g.selectPlay(0)).toBe(false);
    g.action();expect(g.phase).toBe('result');step(g,2);expect(g.result?.outcome).toBe('punt');expect(g.result?.driveEnded).toBe(true);
    expect(g.punts).toBe(1);g.nextPlay();expect(g.phase).toBe('opponent');g.nextDrive();expect(g.drive).toBe(2);expect(g.target).toBe(lineToGain(g.spot,FIELD.length));
  });
  it('offers but does not require a punt on fourth down before midfield',()=>{
    const g=newGame();expect(g.punt()).toBe(false);
    for(let down=1;down<=3;down++){g.snap();g.offense[0]!.x=g.spot;g.offense[0]!.y=-.1;g.step(1/120);g.nextPlay();}
    expect(g.canPunt).toBe(true);expect(g.mustPunt).toBe(false);expect(g.selectPlay(3)).toBe(true);expect(g.punt()).toBe(true);
    step(g,2);expect(g.result?.outcome).toBe('punt');expect(g.puntYards).toBe(0);expect(g.flight).toBeNull();
    g.nextPlay();expect(g.phase).toBe('opponent');g.nextDrive();expect(g.drive).toBe(2);
  });
  it.each([25,26,29,55,58,59])('requires passing at yard %i',spot=>{
    const g=newGame();g.spot=spot;g.target=spot>=FIELD.midfield?FIELD.length:FIELD.midfield;g.lineUp();
    expect(g.noRunZone).toBe(true);expect(g.selectPlay(3)).toBe(false);expect(g.selectPlay(0)).toBe(true);
    expect(g.snap()).toBe(true);expect(g.pass(1)).toBe(true);
  });
  it.each([5,24,30,54])('allows a handoff at yard %i',spot=>{
    const g=newGame();g.spot=spot;g.target=spot>=FIELD.midfield?FIELD.length:FIELD.midfield;g.lineUp();
    expect(g.noRunZone).toBe(false);expect(g.selectPlay(3)).toBe(true);
  });
  it('automatically resets the selected run to a pass upon entering a no-run zone',()=>{
    const g=newGame();rushTo(g,26);expect(g.play.kind).toBe('run');g.nextPlay();expect(g.noRunZone).toBe(true);expect(g.play.kind).toBe('pass');
  });
  it('scores six for a legal runner crossing the goal line, and starts a new drive',()=>{
    const g=newGame();rushTo(g,60);expect(g.result?.outcome).toBe('touchdown');expect(g.score).toBe(6);g.nextPlay();expect(g.phase).toBe('conversion');g.chooseConversion(2);g.snap();g.offense[0]!.x=g.spot;g.offense[0]!.y=-.1;g.step(1/120);g.nextPlay();expect(g.phase).toBe('opponent');g.nextDrive();expect(g.drive).toBe(2);expect(g.spot).toBeGreaterThanOrEqual(1);
  });
  it('ends a drive after four unsuccessful first-half plays and ends the challenge after five drives',()=>{
    const g=newGame();
    for(let drive=1;drive<=MAX_DRIVES;drive++){g.spot=FIELD.start;g.target=FIELD.midfield;g.lineUp();for(let down=1;down<=4;down++){
      g.snap();g.offense[0]!.x=g.spot;g.offense[0]!.y=-.1;g.step(1/120);expect(g.result?.outcome).toBe('out');expect(g.result?.driveEnded).toBe(down===4);g.nextPlay();if(g.phase==='opponent'){if(drive===MAX_DRIVES&&g.score===g.opponentScore)g.opponentScore+=6;g.nextDrive();}
    }}
    expect(g.phase).toBe('finished');expect(g.opponentDrives).toBe(5);expect(g.action().phase).toBe('ready');
  });
  it('juke is limited to one activation per play',()=>{
    const g=newGame();g.snap();g.juke();expect(g.boostUsed).toBe(true);step(g,.6);g.juke();expect(g.boost).toBe(0);
  });
  it('call with invalid frame delta leaves the simulation unchanged',()=>{const g=newGame();g.snap();g.step(NaN);expect(g.elapsed).toBe(0);});
  it('projection has a diagonal downfield axis and invertible direction transform',()=>{
    const p=project({x:12,y:7}),q=project({x:17,y:9});expect(q.x).toBeGreaterThan(p.x);const v=unprojectVector({x:q.x-p.x,y:q.y-p.y});expect(distance(v,{x:5,y:2})).toBeLessThan(.00001);
  });
});
describe('pass defense geometry',()=>{
  const from={x:0,y:0},to={x:10,y:0},ball={x:9,y:0},receiver={x:10.6,y:0};
  it('awards a much better interception chance to a defender in front of the receiver and on the passing lane',()=>{
    const inside=coverageChance(from,to,ball,{x:9,y:0},receiver,.9);
    const behind=coverageChance(from,to,ball,{x:10.5,y:0},receiver,.9);
    const off=coverageChance(from,to,ball,{x:9,y:1.4},receiver,.9);
    expect(inside.interception).toBeGreaterThan(.3);
    expect(inside.interception).toBeGreaterThan(behind.interception);
    expect(inside.interception).toBeGreaterThan(off.interception);
    expect(inside.breakup).toBeGreaterThan(off.breakup);
  });
  it('prevents contesting high or distant passes',()=>{
    expect(coverageChance(from,to,{x:5,y:0},{x:5,y:0},receiver,.5).breakup).toBe(0);
    expect(coverageChance(from,to,ball,{x:9,y:2},receiver,.9).breakup).toBe(0);
  });
  it('allows a close defender without inside position to knock the ball down without an interception bonus',()=>{
    const c=coverageChance(from,to,{x:10,y:0},{x:10.5,y:0},{x:10,y:0},1);
    expect(c.interception).toBe(0);expect(c.breakup).toBeGreaterThan(.2);
    expect(resolveCoverage(c,.1)).toBe('defended');expect(resolveCoverage(c,.99)).toBeNull();
  });
  it('resolves a well-positioned defender as an interception with a low random roll',()=>{
    const c=coverageChance(from,to,ball,{x:9,y:0},receiver,.9);
    expect(resolveCoverage(c,.1)).toBe('interception');
  });
  it('resolves a pass breakup as an incompletion without losing possession',()=>{
    const g=new Simulation(()=> .2);g.snap();g.pass(2);const f=g.flight!;
    f.elapsed=f.duration-1/120;
    Object.assign(g.offense[2]!,f.to,{waypoint:99});
    Object.assign(g.defense[2]!,{x:f.to.x+.2,y:f.to.y});
    g.step(1/120);expect(g.result?.outcome).toBe('defended');expect(g.deflections).toBe(1);
    expect(g.down).toBe(2);expect(g.result?.driveEnded).toBe(false);expect(g.spot).toBe(FIELD.start);
  });
  it('intercepts a low throw in the passing lane before it reaches the target',()=>{
    const g=new Simulation(()=>0);g.snap();g.pass(1);
    const f=g.flight!;f.elapsed=f.duration*.90;const ball=g.ball;
    for(const d of g.defense)Object.assign(d,{x:0,y:0});Object.assign(g.defense[2]!,ball);Object.assign(g.offense[1]!,f.to,{waypoint:99});
    // Hold the receiver beyond the contest so the defender has the inside angle.
    step(g,.4);expect(g.result?.outcome).toBe('interception');expect(g.interceptions).toBe(1);expect(g.result?.driveEnded).toBe(true);
  });
});

describe('simulated opponent possessions',()=>{
  it('simulates the opponent after a touchdown and resets field position to own five',()=>{
    const g=newGame();rushTo(g,60);g.nextPlay();g.chooseConversion(1);g.snap();g.offense[0]!.x=g.spot;g.offense[0]!.y=-.1;g.step(1/120);g.nextPlay();expect(g.phase).toBe('opponent');
    expect(g.lastOpponentDrive?.start).toBe(FIELD.start);expect(g.opponentDrives).toBe(1);
    expect(g.opponentScore).toBe(g.lastOpponentDrive?.points);
    g.nextPlay();expect(g.opponentDrives).toBe(1);g.nextDrive();expect(g.drive).toBe(2);
  });
  it('uses the receiving team own five after a declared punt',()=>{
    const g=newGame();g.down=4;expect(g.punt()).toBe(true);expect(g.flight).toBeNull();expect(g.result?.yards).toBe(0);
    g.nextPlay();expect(g.lastOpponentDrive?.start).toBe(FIELD.start);
  });
  it('uses the own five for a punt from the second half',()=>{
    const g=newGame();g.spot=46;g.target=FIELD.length;g.down=4;g.lineUp();g.punt();step(g,2);g.nextPlay();
    expect(g.lastOpponentDrive?.start).toBe(FIELD.start);
  });
  it('honors pass-only zones and mandatory punts during simulated drives',()=>{
    const d=opponentPossession(56,FIELD,()=>.2);
    expect(d.plays).toHaveLength(4);expect(d.plays.slice(0,3).every(p=>p.kind==='pass')).toBe(true);
    expect(d.plays[3]?.kind).toBe('punt');expect(d.plays[3]?.yards).toBe(0);expect(d.end).toBe(56);expect(d.points).toBe(0);
  });
  it('can score six on a simulated opponent touchdown',()=>{
    const d=opponentPossession(55,FIELD,()=>.99);
    expect(d.result).toBe('touchdown');expect(d.points).toBe(6);expect(d.plays[0]?.kind).toBe('pass');
  });
  it('can lose possession on an opponent interception',()=>{
    const d=opponentPossession(27,FIELD,()=>0);expect(d.result).toBe('interception');expect(d.points).toBe(0);
  });
});

function startLiveDefense(random:()=>number=()=>.999){
  const g=new Simulation(random);
  g.down=4;g.punt();step(g,2);g.nextPlay();
  expect(g.onDefense).toBe(true);expect(g.phase).toBe('ready');return g;
}
function scoreHome(){
  const g=new Simulation(()=>.999);rushTo(g,60);g.nextPlay();expect(g.phase).toBe('conversion');return g;
}
describe('v0.3 conversion attempts',()=>{
  it('allows one pass-only attempt from the five, prevents punt and another normal down',()=>{
    const g=scoreHome();expect(g.score).toBe(6);expect(g.chooseConversion(1)).toBe(true);expect(g.spot).toBe(55);expect(g.noRunZone).toBe(true);
    expect(g.selectPlay(3)).toBe(false);expect(g.punt()).toBe(false);expect(g.selectPlay(0)).toBe(true);g.snap();expect(g.pass(2)).toBe(true);
    const f=g.flight!;f.to={x:60.5,y:10};f.elapsed=f.duration-1/120;
    Object.assign(g.offense[2]!,f.to,{waypoint:99});g.step(1/120);
    expect(g.score).toBe(7);expect(g.touchdowns).toBe(1);expect(g.conversionsMade).toBe(1);expect(g.conversionAttempts).toBe(1);
    g.nextPlay();expect(g.onDefense).toBe(true);expect(g.spot).toBe(FIELD.start);expect(g.conversionPoints).toBeNull();
  });
  it('allows a two-point run from the ten and awards exactly two',()=>{
    const g=scoreHome();g.chooseConversion(2);expect(g.spot).toBe(50);expect(g.noRunZone).toBe(false);
    rushTo(g,60);expect(g.score).toBe(8);expect(g.touchdowns).toBe(1);expect(g.result?.driveEnded).toBe(true);
  });
  it('allows a two-point pass from the ten',()=>{
    const g=scoreHome();g.chooseConversion(2);expect(g.selectPlay(1)).toBe(true);g.snap();expect(g.pass(3)).toBe(true);
  });
  it('ends a failed try without awarding points or retrying',()=>{
    const g=scoreHome();g.chooseConversion(1);g.snap();g.offense[0]!.x=g.spot;g.offense[0]!.y=-.1;g.step(1/120);
    expect(g.result?.title).toContain('stopped');expect(g.score).toBe(6);expect(g.conversionAttempts).toBe(1);expect(g.conversionsMade).toBe(0);
    g.nextPlay();expect(g.onDefense).toBe(true);expect(g.chooseConversion(1)).toBe(false);
  });
});
describe('v0.3 playable defense',()=>{
  it('starts live opposing offense at the own five after a punt, and flips the teams',()=>{
    const g=startLiveDefense();expect(g.offense.every(p=>p.team==='away')).toBe(true);expect(g.defense.every(p=>p.team==='home')).toBe(true);
    expect(g.spot).toBe(FIELD.start);expect(g.selectDefense(1)).toBe(true);expect(g.defensivePlay.name).toBe('Cover Two');expect(g.selectPlay(0)).toBe(false);
  });
  it('switches and controls a single defender while the opponent runs automatically',()=>{
    const g=startLiveDefense();expect(g.switchDefender(2)).toBe(true);expect(g.controlledPlayer).toBe(g.defense[2]);expect(g.snap()).toBe(true);
    const x=g.controlledPlayer.x,y=g.controlledPlayer.y;step(g,.25,{x:-1,y:0});expect(g.controlledPlayer.x).toBeLessThan(x);expect(g.controlledPlayer.y).toBeCloseTo(y);
    expect(g.switchDefender()).toBe(true);expect(g.selectedDefender).toBe(3);expect(g.pass(1)).toBe(false);
    g.juke();expect(g.boostUsed).toBe(true);expect(g.boost).toBeGreaterThan(0);
  });
  it('requires a nearby defender to pull a flag, records stop and increments the down',()=>{
    const g=startLiveDefense();g.snap();expect(g.pullFlag()).toBe(true);
    g.step(1/120);expect(g.phase).toBe('live');
    Object.assign(g.controlledPlayer,g.offense[g.carrier]!,{id:g.selectedDefender,team:'home'});
    g.catchGrace=0;g.pullFlag();g.step(1/120);expect(g.result?.outcome).toBe('flag');expect(g.defensiveFlags).toBe(1);expect(g.down).toBe(2);
  });
  it('completes a CPU defensive down in bounded simulated time, without dismissing its result',()=>{
    // Independent of browser frame cadence. Exercise different CPU calls,
    // catches and contests using fixed random streams and normal physics.
    for(const seed of [1,17,42,12345,98765]){
      let state=seed;
      const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return .02+.979*state/4294967296;};
      const g=startLiveDefense(random);
      expect(g.selectDefense(1)).toBe(true);
      expect(g.snap()).toBe(true);
      if(g.phase==='live'){
        expect(g.switchDefender(2)).toBe(true);
        g.juke();g.pullFlag();
        step(g,.5,{x:0,y:-1});
      }
      // 30 seconds covers the regular live limit, a late flight and a return.
      step(g,30);
      expect(g.phase).toBe('result');
      expect(g.result).not.toBeNull();
      const result=g.result;
      step(g,1);
      expect(g.phase).toBe('result');expect(g.result).toBe(result);
    }
  });
  it('rewards a timed user contest in the passing lane with an interception',()=>{
    let roll=.999;
    const g=startLiveDefense(()=>roll);g.snap();
    for(let i=0;i<240&&g.phase==='live';i++)g.step(1/120);
    expect(g.phase).toBe('flight');
    const f=g.flight!;f.elapsed=f.duration*.9;
    g.switchDefender(2);Object.assign(g.controlledPlayer,g.ball);
    Object.assign(g.offense[f.receiver]!,f.to,{waypoint:99});
    for(const d of g.defense)if(d.id!==2)Object.assign(d,{x:0,y:0});
    roll=0;expect(g.contest()).toBe(true);step(g,.4);
    expect(g.result?.outcome).toBe('interception');expect(g.defensivePicks).toBe(1);
    g.nextPlay();expect(g.phase).toBe('opponent');expect(g.lastOpponentDrive?.result).toBe('interception');
  });
  it('CPU chooses and launches a legal pass without player passing input',()=>{
    const g=startLiveDefense();g.snap();step(g,1.6);expect(g.hasThrown||g.phase==='result').toBe(true);
  });
  it('has a playable conversion following an opponent touchdown and records recap only after the try',()=>{
    const g=startLiveDefense();g.snap();g.carrier=1;Object.assign(g.offense[1]!,{x:60,y:14});g.step(1/120);expect(g.opponentScore).toBe(6);
    expect(g.result?.outcome).toBe('touchdown');g.nextPlay();expect(g.phase).toBe('ready');expect(g.conversionPoints).toBe(1);expect(g.spot).toBe(55);expect(g.noRunZone).toBe(true);
    g.snap();g.offense[0]!.x=g.spot;g.offense[0]!.y=-.1;g.step(1/120);g.nextPlay();expect(g.phase).toBe('opponent');expect(g.lastOpponentDrive?.conversion).toEqual({attempt:1,success:false});expect(g.lastOpponentDrive?.points).toBe(6);
    g.nextDrive();expect(g.possession).toBe('home');expect(g.drive).toBe(2);expect(g.spot).toBe(FIELD.start);
  });
  it('uses the same mandatory punt rule, records opponent punt and flips the next field position',()=>{
    const g=startLiveDefense();g.spot=32;g.target=FIELD.length;g.down=3;g.lineUp();g.snap();g.offense[0]!.x=g.spot;g.offense[0]!.y=-.1;g.step(1/120);g.nextPlay();
    expect(g.mustPunt).toBe(true);expect(g.opponentWillPunt).toBe(true);g.action();expect(g.phase).toBe('result');
    step(g,2);g.nextPlay();expect(g.phase).toBe('opponent');expect(g.lastOpponentDrive?.result).toBe('punt');g.nextDrive();expect(g.spot).toBe(FIELD.start);
  });
});
