import { describe,it,expect } from 'vitest';
import { TimeoutCoach } from '../src/timeouts';
import { Simulation,FIELD } from '../src/simulation';
import { defensiveCall,pursuitTarget,zoneThreat } from '../src/defense-ai';
import { scrambleTarget } from '../src/receiver-ai';
import { Fatigue } from '../src/fatigue';
import { applyOnlineCommand,movementFrom } from '../src/online-protocol';

describe('v0.9 coaching and fatigue',()=>{
  it('shuffles three distinct effects every call, spends two independently, expires after three plays and resets at halftime',()=>{
    const coach=new TimeoutCoach();
    const possible=new Set<string>();
    for(const r of [0,.2,.4,.6,.8,.99]){
      coach.halftime();expect(coach.call('home',()=>r)).toBe(true);
      possible.add(coach.pending!.effects.join(','));
      expect([...coach.pending!.effects].sort((a,b)=>a-b)).toEqual([-5,0,5]);
      expect(coach.choose('away',0)).toBe(false);
      const chosen=coach.pending!.effects[2]!;expect(coach.choose('home',2)).toBe(true);
      expect(coach.factor('home')).toBeCloseTo(1+chosen/100);
      expect(coach.teams.home.plays).toBe(3);
      coach.finishPlay();coach.finishPlay();expect(coach.teams.home.plays).toBe(1);
      coach.finishPlay();expect(coach.factor('home')).toBe(1);
      expect(coach.call('home',()=>r)).toBe(true);expect(coach.choose('home',0)).toBe(true);
      expect(coach.call('home',()=>r)).toBe(false);expect(coach.teams.away.remaining).toBe(2);
    }
    expect(possible.size).toBeGreaterThan(2);coach.halftime();expect(coach.teams.home.remaining).toBe(2);expect(coach.teams.home.plays).toBe(0);
  });
  it('blocks the snap until selection and applies a real rating change without modifying the roster',()=>{
    const s=new Simulation(()=>.99);
    const rate=s.offense[0]!.athlete!.speed;
    expect(s.callTimeout()).toBe(true);expect(s.snap()).toBe(false);
    expect(s.chooseTimeout(2)).toBe(true);expect(s.offense[0]!.athlete!.speed).toBeCloseTo(Math.min(99,rate*1.05));
    expect(s.rosterLineup.offense[0]!.speed).toBe(rate);expect(s.snap()).toBe(true);
    expect(s.callTimeout()).toBe(false);
    s.offense[0]!.y=-1;s.step(.02);expect(s.phase).toBe('result');expect(s.timeouts.teams.home.plays).toBe(2);
  });
  it('warns below 55% and restores energy through rest and halftime',()=>{
    const f=new Fatigue();
    for(let i=0;i<5;i++)f.complete(['a'],['a','b'],15,'a');
    expect(f.get('a')).toBe(45);expect(f.needsRest('a')).toBe(true);expect(f.needsRest('b')).toBe(false);
    f.halftime();expect(f.needsRest('a')).toBe(false);
    const copy=new Fatigue();copy.restore(f.snapshot());expect(copy.get('a')).toBe(f.get('a'));
  });
});
describe('v0.9 improved AI',()=>{
  it('adapts to repeated runs and passes but not on Rookie',()=>{
    const runs=Array.from({length:4},()=>({kind:'run' as const,index:3})),passes=Array.from({length:4},()=>({kind:'pass' as const,index:2}));
    expect(defensiveCall(runs,0,20,'pro')).toBe(2);expect(defensiveCall(passes,0,20,'legend')).toBe(1);expect(defensiveCall(passes,0,20,'rookie')).toBe(0);
    expect(pursuitTarget({x:10,y:10},{x:9,y:9},{x:4,y:6},.1,'legend',true).x).toBeGreaterThan(10.35);
    expect(zoneThreat([{x:12,y:2},{x:10,y:12}],12,10)).toEqual({x:10,y:12});
  });
  it('finds open field and keeps receivers moving at the end of the route while QB holds ball',()=>{
    const p={x:20,y:10},d={x:20,y:8};const target=scrambleTarget(p,[d],[],5);
    expect(Math.hypot(target.x-d.x,target.y-d.y)).toBeGreaterThan(4);
    expect(target.y).toBeGreaterThanOrEqual(1);expect(target.x).toBeLessThanOrEqual(64);
    const s=new Simulation(()=>.99,'play',{multiplayer:true});s.snap();const receiver=s.offense[1]!;
    receiver.route=[];receiver.waypoint=0;const before={x:receiver.x,y:receiver.y};
    s.step(.25);expect(receiver.route.length).toBe(1);expect(Math.hypot(receiver.x-before.x,receiver.y-before.y)).toBeGreaterThan(1);
    expect(s.pass(1)).toBe(true);const length=receiver.route.length;s.step(.2);expect(receiver.route.length).toBe(length);
  });
});
describe('v0.9 multiplayer commands',()=>{
  it('enforces roles, hides the coach shuffle, and moves both controlled players',()=>{
    const s=new Simulation(()=>.99,'play',{multiplayer:true});
    expect(applyOnlineCommand(s,'away',{kind:'snap',phase:'ready'})).toBe(false);
    expect(applyOnlineCommand(s,'away',{kind:'coverage',phase:'ready',index:1})).toBe(true);
    expect(applyOnlineCommand(s,'home',{kind:'coverage',phase:'ready',index:1})).toBe(false);
    expect(applyOnlineCommand(s,'home',{kind:'play',phase:'ready',index:NaN})).toBe(false);
    expect(applyOnlineCommand(s,'away',{kind:'timeout',phase:'ready'})).toBe(true);
    expect(s.onlineSnapshot().timeouts.pending?.effects).toEqual([]);
    expect(applyOnlineCommand(s,'home',{kind:'phrase',phase:'ready',index:0})).toBe(false);
    expect(applyOnlineCommand(s,'away',{kind:'phrase',phase:'ready',index:2})).toBe(true);
    expect(applyOnlineCommand(s,'home',{kind:'snap',phase:'ready'})).toBe(true);
    const qb=s.offense[0]!,def=s.defense[s.selectedDefender]!,qbY=qb.y,defX=def.x;
    s.step(.18,{x:0,y:1},{x:-1,y:0});
    expect(qb.y).toBeGreaterThan(qbY);expect(def.x).toBeLessThan(defX);
    expect(applyOnlineCommand(s,'away',{kind:'pass',phase:'live',index:1})).toBe(false);
    expect(applyOnlineCommand(s,'home',{kind:'pass',phase:'live',index:1})).toBe(true);
    expect(movementFrom({kind:'input',x:50,y:-50})).toEqual({x:1,y:-1});
  });
  it('changes control when the guest possesses, and snapshots reproduce the same score and actors',()=>{
    const s=new Simulation(()=>.99,'play',{multiplayer:true});
    s.down=4;expect(applyOnlineCommand(s,'home',{kind:'punt',phase:'ready'})).toBe(true);
    expect(applyOnlineCommand(s,'away',{kind:'continue',phase:'result'})).toBe(true);
    expect(s.possession).toBe('away');expect(s.spot).toBe(FIELD.start);
    expect(applyOnlineCommand(s,'home',{kind:'snap',phase:'ready'})).toBe(false);
    expect(applyOnlineCommand(s,'away',{kind:'snap',phase:'ready'})).toBe(true);
    expect(applyOnlineCommand(s,'away',{kind:'pass',phase:'live',index:1})).toBe(true);
    const replica=new Simulation(()=>.2,'play',{multiplayer:true});replica.applyOnlineSnapshot(JSON.parse(JSON.stringify(s.onlineSnapshot())));
    expect(replica.offense).toEqual(s.offense);expect(replica.phase).toBe('flight');expect(replica.possession).toBe('away');expect(replica.ball).toEqual(s.ball);
  });
});
