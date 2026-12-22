import { describe, expect, it } from 'vitest';
import { Simulation, distance, type HotRouteId, type DefenseDisguiseId } from '../src/simulation';
import { hotRouteGeometry } from '../src/tactics';
import { chooseDefenseDisguise } from '../src/defense-ai';
import { rosterFor } from '../src/rosters';
import {applyOnlineCommand,type OnlineCommand} from '../src/online-protocol';
const step=(g:Simulation,seconds:number,move={x:0,y:0})=>{for(let i=0;i<Math.round(seconds*120);i++)g.step(1/120,move);};
const moveDefenseAway=(g:Simulation)=>g.defense.forEach(d=>Object.assign(d,{x:g.field.length-1,y:g.field.width-1}));
const live=(g=new Simulation(()=>.999))=>{expect(g.snap()).toBe(true);return g;};
describe('v1.3 pre-snap hot routes',()=>{
  it('changes only an eligible receiver, uses fresh relative geometry and restores the original concept',()=>{
    const g=new Simulation(()=>.999);
    const original=JSON.stringify(g.play);
    const other=JSON.stringify(g.offense[2]!.route);
    expect(g.setHotRoute(1,'sluggo')).toBe(true);
    expect(g.hotRoutes[1]).toBe('sluggo');
    expect(g.effectivePlay.routes[0]).toEqual(hotRouteGeometry(1,'sluggo'));
    expect(g.offense[1]!.route[1]!.x).toBe(g.spot+8);
    expect(JSON.stringify(g.offense[2]!.route)).toBe(other);
    expect(JSON.stringify(g.play)).toBe(original);
    expect(g.setHotRoute(1,'original')).toBe(true);
    expect(g.hotRoutes[1]).toBeUndefined();
    expect(JSON.stringify(g.effectivePlay)).toBe(original);
  });
  it('rejects invalid ids/receivers, run plays, live edits and edits during a timeout',()=>{
    const g=new Simulation(()=>.999);
    for(const n of [0,5,-1,1.5,NaN])expect(g.setHotRoute(n,'go')).toBe(false);
    expect(g.setHotRoute(1,'__proto__' as HotRouteId)).toBe(false);
    expect(g.selectPlay(3)).toBe(true);expect(g.setHotRoute(2,'go')).toBe(false);
    expect(g.selectPlay(0)).toBe(true);expect(g.callTimeout()).toBe(true);
    expect(g.setHotRoute(4,'flat')).toBe(false);
    expect(g.chooseTimeout(0)).toBe(true);live(g);
    expect(g.setHotRoute(3,'out-and-up')).toBe(false);
  });
  it('retains pass-only legal concepts, and clears overrides after changing concepts and downs',()=>{
    const g=new Simulation(()=>.999);
    g.spot=g.field.midfield-2;g.lineUp();
    expect(g.noRunZone).toBe(true);
    expect(g.setHotRoute(4,'flat')).toBe(true);
    expect(g.selectPlay(1)).toBe(true);expect(g.hotRoutes).toEqual({});
    expect(g.setHotRoute(2,'curl')).toBe(true);live(g);moveDefenseAway(g);
    expect(g.pass(2)).toBe(true);
    step(g,2.5);if(g.phase==='live'){g.offense[g.carrier]!.y=-1;step(g,.01);}
    expect(g.phase).toBe('result');g.nextPlay();expect(g.hotRoutes).toEqual({});
  });
  it('sells a physical double move and briefly slows a covering AI defender after the second cut',()=>{
    const g=new Simulation(()=>.999,'play',{difficulty:'pro'}),baseline=new Simulation(()=>.999,'play',{difficulty:'pro'});
    expect(g.setHotRoute(1,'sluggo')).toBe(true);
    live(g);live(baseline);
    moveDefenseAway(g);moveDefenseAway(baseline);
    // Both receivers follow the exact same geometry; only the observed double-cut recovery differs.
    for(const game of [g,baseline]){
      const r=game.offense[1]!,geometry=g.offense[1]!.route.map(p=>({...p}));
      r.route=geometry;r.waypoint=1;Object.assign(r,geometry[1]!);
      Object.assign(game.defense[1]!,{x:r.x+2.8,y:r.y-2});
    }
    const a={...g.defense[1]!},b={...baseline.defense[1]!};
    step(g,.18);step(baseline,.18);
    expect(g.offense[1]!.waypoint).toBe(2);
    expect(g.onlineSnapshot().fields.doubleMoveTimes[1]).toBeGreaterThan(0);
    expect(distance(a,g.defense[1]!)).toBeLessThan(distance(b,baseline.defense[1]!));
    step(g,.5);expect(g.onlineSnapshot().fields.doubleMoveTimes[1]).toBeUndefined();
  });
});
describe('v1.3 play action',()=>{
  it('sells a fake handoff without possession transfer and delays the legal pass; does not stack pump fake',()=>{
    const g=new Simulation(()=>.999);
    expect(g.setPlayAction(true)).toBe(true);
    expect(g.offense[2]!.x).toBeLessThan(g.spot-3);
    expect(g.offense[2]!.route[0]!.x).toBeLessThan(g.spot);
    live(g);moveDefenseAway(g);
    expect(g.carrier).toBe(0);expect(g.playActionActive).toBe(true);expect(g.rushes).toBe(0);
    expect(g.pass(1)).toBe(false);expect(g.pumpFake()).toBe(false);expect(g.setPlayAction(false)).toBe(false);
    step(g,.30,{x:1,y:0});expect(g.carrier).toBe(0);expect(g.canPass).toBe(false);expect(g.ball.x).toBe(g.offense[0]!.x);
    step(g,.28,{x:1,y:0});expect(g.canPass).toBe(true);expect(g.offense[0]!.x).toBeLessThanOrEqual(g.spot);
    expect(g.pumpFake()).toBe(false);expect(g.pass(1)).toBe(true);
  });
  it('causes shallow defensive AI to bite rather than follow the original route',()=>{
    const plain=new Simulation(()=>.999),fake=new Simulation(()=>.999);
    fake.setPlayAction(true);live(fake);live(plain);
    step(fake,.23);step(plain,.23);
    expect(fake.defense[1]!.y).toBeGreaterThan(plain.defense[1]!.y+.35);
    expect(distance(fake.defense[1]!,fake.offense[1]!)).toBeGreaterThan(distance(plain.defense[1]!,plain.offense[1]!));
  });
  it('cannot be enabled in a pass-only area, run play, pending timeout or non-boolean input',()=>{
    const g=new Simulation(()=>.999);
    expect(g.setPlayAction('yes' as unknown as boolean)).toBe(false);
    g.spot=g.field.midfield-2;g.lineUp();expect(g.canPlayAction).toBe(false);expect(g.setPlayAction(true)).toBe(false);
    g.spot=10;g.lineUp();expect(g.selectPlay(3)).toBe(true);expect(g.setPlayAction(true)).toBe(false);
    expect(g.selectPlay(0)).toBe(true);expect(g.callTimeout()).toBe(true);expect(g.setPlayAction(true)).toBe(false);
  });
  it('clears a play-action call when changing concepts or on the next down',()=>{
    const g=new Simulation(()=>.999);
    g.setPlayAction(true);g.selectPlay(1);expect(g.playActionEnabled).toBe(false);
    g.setPlayAction(true);live(g);g.offense[0]!.y=-1;step(g,.01);g.nextPlay();
    expect(g.playActionEnabled).toBe(false);expect(g.playActionTime).toBe(0);
  });
});
describe('v1.3 defensive disguises',()=>{
  it('starts in the shown look, reveals actual assignments on snap with no teleport and resets next down',()=>{
    const g=new Simulation(()=>.999,'play',{scenario:'practice',practiceDefense:true,difficulty:'pro'});
    expect(g.selectDefense(1)).toBe(true);expect(g.activeDefensePlay.scheme).toBe('zone');
    expect(g.setDefenseDisguise('show-blitz')).toBe(true);expect(g.shownDefensePlay.scheme).toBe('blitz');
    expect(g.defenseRevealed).toBe(false);
    const positions=g.defense.map(p=>({x:p.x,y:p.y}));
    expect(positions[1]!.x).toBe(g.spot+g.shownDefensePlay.offsets[1]!);
    live(g);expect(g.defenseRevealed).toBe(true);expect(g.shownDefensePlay.scheme).toBe('zone');
    expect(g.defense.map(p=>({x:p.x,y:p.y}))).toEqual(positions);expect(g.isRusher(1)).toBe(false);
    expect(g.setDefenseDisguise('none')).toBe(false);
    g.offense[g.carrier]!.y=-1;step(g,.01);expect(g.phase).toBe('result');g.nextPlay();expect(g.defenseDisguise).toBe('none');
  });
  it('rejects wrong-role, invalid id, and timeout changes and deterministically disguises based on past calls',()=>{
    const g=new Simulation(()=>.999);expect(g.setDefenseDisguise('show-zone')).toBe(false);
    const d=new Simulation(()=>.999,'play',{scenario:'practice',practiceDefense:true});
    expect(d.setDefenseDisguise('constructor' as DefenseDisguiseId)).toBe(false);
    expect(d.callTimeout()).toBe(true);expect(d.setDefenseDisguise('show-man')).toBe(false);
    const history=[{kind:'pass' as const,index:0},{kind:'pass' as const,index:0}];
    expect(chooseDefenseDisguise(history,'man','elite')).toBe('show-zone');
    expect(chooseDefenseDisguise(history,'man','rookie')).toBe('none');
    expect(chooseDefenseDisguise([],'zone','elite')).toBe('none');
  });
  it('preserves all three current tactical choices and real assignment on server snapshots',()=>{
    const s=new Simulation(()=>.999,'play',{multiplayer:true,timed:true}),client=new Simulation(()=>.999,'play',{multiplayer:true,timed:true});
    expect(s.setHotRoute(3,'out-and-up')).toBe(true);expect(s.setPlayAction(true)).toBe(true);
    expect(s.selectDefense(2)).toBe(true);expect(s.setDefenseDisguise('show-zone')).toBe(true);
    const copy=()=>client.applyOnlineSnapshot(JSON.parse(JSON.stringify(s.onlineSnapshot())));
    copy();expect(client.hotRoutes[3]).toBe('out-and-up');expect(client.playActionEnabled).toBe(true);
    expect(client.activeDefensePlay.scheme).toBe('blitz');expect(client.shownDefensePlay.scheme).toBe('zone');
    expect(client.offense[3]!.route).toEqual(s.offense[3]!.route);
    live(s);copy();
    expect(client.playActionActive).toBe(true);expect(client.canPass).toBe(false);expect(client.defenseRevealed).toBe(true);expect(client.shownDefensePlay.scheme).toBe('blitz');
  });
});
describe('v1.3 athlete condition',()=>{
  it('boosts effective ratings with clamped finite values and preserves stock roster',()=>{
    const stock=rosterFor('lake').offense[0]!;
    const base=new Simulation(()=>.999);
    const g=new Simulation(()=>.999,'play',{playerCondition:{[stock.id]:9,[rosterFor('lake').offense[1]!.id]:NaN}});
    expect(g.offense[0]!.athlete!.passing).toBeCloseTo(Math.min(99,base.offense[0]!.athlete!.passing*1.06));
    expect(g.offense[1]!.athlete!.passing).toBe(base.offense[1]!.athlete!.passing);
    expect(rosterFor('lake').offense[0]!.passing).toBe(stock.passing);
  });
  it('accounts for actual lineup conditioning when the opposing drive is simulated',()=>{
    const cpu=rosterFor('hawks').offense,user=rosterFor('lake').defense;
    const game=(attack:number,defend:number)=>{
      const playerCondition=Object.fromEntries([...cpu.map(a=>[a.id,attack]),...user.map(a=>[a.id,defend])]);
      const g=new Simulation(()=>.999,'simulate',{timed:true,playerCondition});
      g.quarter=4;g.gameClock=1;g.down=4;expect(g.punt()).toBe(true);g.nextPlay();
      expect(g.phase).toBe('opponent');
      return g.lastOpponentDrive!.plays[0]!.yards;
    };
    expect(game(1.06,.96)).toBeGreaterThan(game(.96,1.06));
  });
});

describe('v1.3 network authority',()=>{
  it('authorizes tactics for the correct controlling team only and rejects stale/invalid commands',()=>{
    const s=new Simulation(()=>.999,'play',{multiplayer:true,timed:true});
    const hot:OnlineCommand={kind:'hot-route',index:2,route:'go',phase:'ready'},action:OnlineCommand={kind:'play-action',enabled:true,phase:'ready'},disguise:OnlineCommand={kind:'disguise',disguise:'show-zone',phase:'ready'};
    expect(applyOnlineCommand(s,'away',hot)).toBe(false);
    expect(applyOnlineCommand(s,'away',action)).toBe(false);
    expect(applyOnlineCommand(s,'home',disguise)).toBe(false);
    expect(applyOnlineCommand(s,'home',{...hot,index:4.5})).toBe(false);
    expect(applyOnlineCommand(s,'home',{...hot,route:'__proto__' as HotRouteId})).toBe(false);
    expect(applyOnlineCommand(s,'home',{...action,enabled:1 as unknown as boolean})).toBe(false);
    expect(applyOnlineCommand(s,'away',{...disguise,disguise:'constructor' as DefenseDisguiseId})).toBe(false);
    expect(applyOnlineCommand(s,'home',hot)).toBe(true);
    expect(applyOnlineCommand(s,'home',action)).toBe(true);
    expect(applyOnlineCommand(s,'away',disguise)).toBe(true);
    expect(applyOnlineCommand(s,'home',{kind:'snap',phase:'ready'})).toBe(true);
    for(const [side,command] of [['home',hot],['home',action],['away',disguise]] as const){
      expect(applyOnlineCommand(s,side,command)).toBe(false);
      expect(applyOnlineCommand(s,side,{...command,phase:'live'})).toBe(false);
    }
    expect(s.hotRoutes[2]).toBe('go');expect(s.playActionActive).toBe(true);
  });
});
