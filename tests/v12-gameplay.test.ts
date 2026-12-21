import {describe,it,expect} from 'vitest';
import {Simulation,type PassType} from '../src/simulation';
import {airborneVisual} from '../src/ball-visual';
import {defensiveRead,defensiveCall} from '../src/defense-ai';

const step=(g:Simulation,seconds:number)=>{for(let i=0;i<Math.round(seconds*120);i++)g.step(1/120);};
describe('1.2 playmaking controls',()=>{
  it('gives bullet, touch and lob throws distinct flight timing and visible arcs',()=>{
    const types:PassType[]=['bullet','touch','lob'];
    const flights=types.map(type=>{const g=new Simulation(()=>.999,'play');expect(g.setPassType(type)).toBe(true);expect(g.snap()).toBe(true);step(g,.30);expect(g.pass(4)).toBe(true);const f=g.flight!;expect(f.passType).toBe(type);const visual=airborneVisual({...f,elapsed:f.duration/2},p=>p);return {duration:f.duration,height:visual.ground.y-visual.center.y};});
    expect(flights[0]!.duration).toBeLessThan(flights[1]!.duration);expect(flights[1]!.duration).toBeLessThan(flights[2]!.duration);
    expect(flights[0]!.height).toBeLessThan(flights[1]!.height);expect(flights[1]!.height).toBeLessThan(flights[2]!.height);
  });
  it('permits one pump fake per down and briefly prevents throwing',()=>{
    const g=new Simulation(()=>.999,'play');expect(g.pumpFake()).toBe(false);g.snap();step(g,.15);expect(g.pumpFake()).toBe(true);expect(g.pumpFake()).toBe(false);expect(g.pass(1)).toBe(false);step(g,.30);expect(g.pass(1)).toBe(true);expect(g.pumpFake()).toBe(false);
  });
  it('allows a defensive dive only once and moves the defender toward the carrier',()=>{
    const g=new Simulation(()=>.999,'play',{scenario:'practice',practiceDefense:true});expect(g.divePull()).toBe(false);g.snap();const d=g.defense[g.selectedDefender]!,p=g.offense[g.carrier]!,before=Math.hypot(d.x-p.x,d.y-p.y);expect(g.divePull()).toBe(true);expect(Math.hypot(d.x-p.x,d.y-p.y)).toBeLessThan(before);expect(g.divePull()).toBe(false);expect(g.diveTime).toBeGreaterThan(0);
  });
  it('learns repeated actual targets and run calls only on non-rookie difficulty',()=>{
    const calls=Array.from({length:4},()=>({kind:'pass' as const,index:1,receiver:3,depth:18,lane:14}));
    expect(defensiveRead(calls,'elite').receiver).toBe(3);expect(defensiveRead(calls,'rookie').receiver).toBeNull();expect(defensiveCall(calls,0,15,'elite')).toBe(3);
    expect(defensiveCall(Array.from({length:4},()=>({kind:'run' as const,index:4})),0,5,'elite')).toBe(2);
  });
});
