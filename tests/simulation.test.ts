import { describe, expect, it } from 'vitest';
import { Simulation, FIELD, MAX_DRIVES, distance } from '../src/simulation';
import { project, unprojectVector } from '../src/projection';
const step = (g: Simulation, seconds: number, move = {x:0,y:0}) => {
  for(let i=0;i<Math.round(seconds*120);i++)g.step(1/120,move);
};
describe('Retro Flag game rules',()=>{
  it('starts at the five-yard line, five players per side, and has three selectable formations',()=>{
    const g=new Simulation();expect(g.spot).toBe(FIELD.start);expect(g.offense).toHaveLength(5);expect(g.defense).toHaveLength(5);expect(g.selectPlay(2)).toBe(true);expect(g.play.name).toBe('Jet Stream');expect(g.phase).toBe('ready');
  });
  it('does not move before the snap and refuses passes before play',()=>{
    const g=new Simulation();const x=g.offense[0]!.x;step(g,1,{x:1,y:0});expect(g.offense[0]!.x).toBe(x);expect(g.pass(1)).toBe(false);
  });
  it('snaps, runs routes, and catches a pass, transferring control to the receiver',()=>{
    const g=new Simulation();g.snap();step(g,.3);expect(g.offense[1]!.x).toBeGreaterThan(g.spot);expect(g.pass(2)).toBe(true);expect(g.phase).toBe('flight');step(g,.9);expect(g.completions).toBe(1);expect(g.carrier).toBe(2);expect(g.attempts).toBe(1);expect(g.pass(2)).toBe(false);
  });
  it('intercepts a throw when a defender occupies the landing point',()=>{
    const g=new Simulation();g.snap();g.pass(1);const f=g.flight!;
    f.elapsed=f.duration-1/120; Object.assign(g.defense[1]!,f.to); g.step(1/120);
    expect(g.result?.outcome).toBe('interception');expect(g.result?.driveEnded).toBe(true);
  });
  it('does not allow a forward pass after the quarterback crosses the line',()=>{
    const g=new Simulation();g.snap();g.offense[0]!.x=g.spot+.1;expect(g.pass(2)).toBe(false);
  });
  it('advances the down when a defender pulls the flag',()=>{
    const g=new Simulation();g.snap();Object.assign(g.defense[0]!,g.offense[0]!);g.step(1/120);expect(g.phase).toBe('result');expect(g.result?.outcome).toBe('flag');expect(g.down).toBe(2);g.nextPlay();expect(g.phase).toBe('ready');
  });
  it('earns four fresh downs at midfield',()=>{
    const g=new Simulation();g.snap();g.offense[0]!.x=31;g.defense[0]!.x=31;g.defense[0]!.y=g.offense[0]!.y;g.step(1/120);expect(g.down).toBe(1);expect(g.target).toBe(FIELD.length);expect(g.spot).toBe(31);
  });
  it('scores six for crossing the goal line, and starts a new drive',()=>{
    const g=new Simulation();g.snap();g.offense[0]!.x=60;g.step(1/120);expect(g.result?.outcome).toBe('touchdown');expect(g.score).toBe(6);g.nextPlay();expect(g.drive).toBe(2);expect(g.spot).toBe(FIELD.start);
  });
  it('ends a drive after four unsuccessful plays and ends the challenge after five drives',()=>{
    const g=new Simulation();
    for(let drive=1;drive<=MAX_DRIVES;drive++)for(let down=1;down<=4;down++){
      g.snap();g.offense[0]!.y=-.1;g.step(1/120);expect(g.result?.outcome).toBe('out');expect(g.result?.driveEnded).toBe(down===4);g.nextPlay();
    }
    expect(g.phase).toBe('finished');expect(g.action().phase).toBe('ready');
  });
  it('juke is limited to one activation per play',()=>{
    const g=new Simulation();g.snap();g.juke();expect(g.boostUsed).toBe(true);step(g,.6);g.juke();expect(g.boost).toBe(0);
  });
  it('call with invalid frame delta leaves the simulation unchanged',()=>{const g=new Simulation();g.snap();g.step(NaN);expect(g.elapsed).toBe(0);});
  it('projection has a diagonal downfield axis and invertible direction transform',()=>{
    const p=project({x:12,y:7}),q=project({x:17,y:9});expect(q.x).toBeGreaterThan(p.x);const v=unprojectVector({x:q.x-p.x,y:q.y-p.y});expect(distance(v,{x:5,y:2})).toBeLessThan(.00001);
  });
});
