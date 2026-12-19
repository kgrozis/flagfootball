import { describe, expect, it } from 'vitest';
import { Simulation, FIELD, MAX_DRIVES, PLAYS, distance } from '../src/simulation';
import { project, unprojectVector } from '../src/projection';
import { opponentPossession } from '../src/opponent';
import { coverageChance, resolveCoverage } from '../src/coverage';
const newGame = () => new Simulation(() => .999);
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
  it('starts at the five-yard line, five players per side, and has three pass and three run plays',()=>{
    const g=newGame();expect(g.spot).toBe(FIELD.start);expect(g.offense).toHaveLength(5);expect(g.defense).toHaveLength(5);
    expect(PLAYS.filter(p=>p.kind==='pass')).toHaveLength(3);expect(PLAYS.filter(p=>p.kind==='run')).toHaveLength(3);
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
    const g=newGame();g.selectPlay(4);g.snap();expect(g.carrier).toBe(2);expect(g.rushes).toBe(1);expect(g.pass(1)).toBe(false);
    step(g,.8,{x:1,y:0});expect(g.offense[g.carrier]!.x).toBeGreaterThan(g.spot);
  });
  it('advances the down when a defender pulls the flag, and allows choosing a new play',()=>{
    const g=newGame();g.snap();Object.assign(g.defense[0]!,g.offense[0]!);g.step(1/120);
    expect(g.phase).toBe('result');expect(g.result?.outcome).toBe('flag');expect(g.down).toBe(2);
    expect(g.selectPlay(3)).toBe(false);g.nextPlay();expect(g.phase).toBe('ready');expect(g.selectPlay(3)).toBe(true);
  });
  it('earns exactly three offensive downs plus a mandatory punt down after midfield',()=>{
    const g=newGame();rushTo(g,31);expect(g.down).toBe(1);expect(g.target).toBe(FIELD.length);expect(g.spot).toBe(31);
    expect(g.maxOffensiveDowns).toBe(3);g.nextPlay();
    for(let down=1;down<=3;down++){g.snap();g.offense[g.carrier]!.y=-.1;g.step(1/120);g.nextPlay();}
    expect(g.down).toBe(4);expect(g.mustPunt).toBe(true);expect(g.snap()).toBe(false);expect(g.selectPlay(0)).toBe(false);
    g.action();expect(g.phase).toBe('punt');step(g,2);expect(g.result?.outcome).toBe('punt');expect(g.result?.driveEnded).toBe(true);
    expect(g.punts).toBe(1);g.nextPlay();expect(g.phase).toBe('opponent');g.nextDrive();expect(g.drive).toBe(2);expect(g.target).toBe(FIELD.midfield);
  });
  it('offers but does not require a punt on fourth down before midfield',()=>{
    const g=newGame();expect(g.punt()).toBe(false);
    for(let down=1;down<=3;down++){g.snap();g.offense[0]!.y=-.1;g.step(1/120);g.nextPlay();}
    expect(g.canPunt).toBe(true);expect(g.mustPunt).toBe(false);expect(g.selectPlay(3)).toBe(true);expect(g.punt()).toBe(true);
    step(g,2);expect(g.result?.outcome).toBe('punt');expect(g.puntYards).toBeGreaterThan(0);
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
    const g=newGame();rushTo(g,60);expect(g.result?.outcome).toBe('touchdown');expect(g.score).toBe(6);g.nextPlay();expect(g.phase).toBe('opponent');g.nextDrive();expect(g.drive).toBe(2);expect(g.spot).toBe(FIELD.start);
  });
  it('ends a drive after four unsuccessful first-half plays and ends the challenge after five drives',()=>{
    const g=newGame();
    for(let drive=1;drive<=MAX_DRIVES;drive++)for(let down=1;down<=4;down++){
      g.snap();g.offense[0]!.y=-.1;g.step(1/120);expect(g.result?.outcome).toBe('out');expect(g.result?.driveEnded).toBe(down===4);g.nextPlay();if(g.phase==='opponent')g.nextDrive();
    }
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
    Object.assign(g.defense[0]!,ball);Object.assign(g.offense[1]!,f.to,{waypoint:99});
    // Hold the receiver beyond the contest so the defender has the inside angle.
    step(g,.4);expect(g.result?.outcome).toBe('interception');expect(g.interceptions).toBe(1);expect(g.result?.driveEnded).toBe(true);
  });
});

describe('simulated opponent possessions',()=>{
  it('simulates the opponent after a touchdown and resets field position to own five',()=>{
    const g=newGame();rushTo(g,60);g.nextPlay();expect(g.phase).toBe('opponent');
    expect(g.lastOpponentDrive?.start).toBe(FIELD.start);expect(g.opponentDrives).toBe(1);
    expect(g.opponentScore).toBe(g.lastOpponentDrive?.points);
    g.nextPlay();expect(g.opponentDrives).toBe(1);g.nextDrive();expect(g.drive).toBe(2);
  });
  it('flips the field position after a punt',()=>{
    const g=newGame();g.down=4;expect(g.punt()).toBe(true);step(g,2);const landing=g.deadBall!.x;
    g.nextPlay();expect(g.lastOpponentDrive?.start).toBe(FIELD.length-landing);
  });
  it('uses the own five for a punt touchback',()=>{
    const g=newGame();g.spot=46;g.target=FIELD.length;g.down=4;g.lineUp();g.punt();step(g,2);g.nextPlay();
    expect(g.lastOpponentDrive?.start).toBe(FIELD.start);
  });
  it('honors pass-only zones and mandatory punts during simulated drives',()=>{
    const d=opponentPossession(56,FIELD,()=>.2);
    expect(d.plays).toHaveLength(4);expect(d.plays.slice(0,3).every(p=>p.kind==='pass')).toBe(true);
    expect(d.plays[3]?.kind).toBe('punt');expect(d.points).toBe(0);
  });
  it('can score six on a simulated opponent touchdown',()=>{
    const d=opponentPossession(55,FIELD,()=>.99);
    expect(d.result).toBe('touchdown');expect(d.points).toBe(6);expect(d.plays[0]?.kind).toBe('pass');
  });
  it('can lose possession on an opponent interception',()=>{
    const d=opponentPossession(27,FIELD,()=>0);expect(d.result).toBe('interception');expect(d.points).toBe(0);
  });
});
