import {describe,expect,it} from 'vitest';
import {Simulation, type Play} from '../src/simulation';
import {validCustomPlays} from '../src/v12-gameplay';

const step=(game:Simulation,seconds:number)=>{for(let i=0;i<Math.round(seconds*120);i++)game.step(1/120);};

// Independent tests avoid inspecting private fields: they drive the gameplay
// model to vulnerable end-of-period and return states and assert the outcome.
describe('1.2 release regression scenarios',()=>{
  it('does not simulate a full CPU drive in the final second of regulation',()=>{
    const game=new Simulation(()=>.999,'simulate',{timed:true});
    game.quarter=4;game.score=14;game.opponentScore=7;game.gameClock=1;
    game.down=4;expect(game.punt()).toBe(true);game.nextPlay();
    expect(game.phase).toBe('opponent');
    expect(game.gameClock).toBe(0);
    // Even the best possible random outcomes cannot advance 75 yards in a second.
    expect(game.lastOpponentDrive!.plays.length).toBeLessThanOrEqual(1);
    expect(game.opponentScore).toBe(7);
    game.nextDrive();expect(game.phase).toBe('finished');expect(game.quarter).toBe(4);
  });
  it('does not refresh a spent solo interception sprint with repeated action presses',()=>{
    const game=new Simulation(()=>.999,'play',{timed:true});
    game.possession='away';game.lineUp();game.phase='live';
    const returner=game.defense[2]!;
    Object.assign(returner,{x:35,y:15});
    for(const p of game.offense)Object.assign(p,{x:65,y:15});
    game.returning={id:2,start:35,elapsed:0};game.selectedDefender=2;
    game.action();expect(game.boostUsed).toBe(true);expect(game.boost).toBeGreaterThan(0);
    step(game,1);expect(game.returning).not.toBeNull();expect(game.boost).toBe(0);
    for(let i=0;i<8;i++)game.action();expect(game.boost).toBe(0);
  });
  it('applies halftime coaching only after the second-quarter down resolves, and exactly once',()=>{
    const game=new Simulation(()=>.999,'play',{timed:true,coaching:true});
    expect(game.halftime).toBe(false);
    expect(game.chooseHalftimePlan('offense')).toBe(false);
    expect(game.confirmCoaching()).toBe(true);
    game.quarter=2;game.gameClock=.005;
    expect(game.snap()).toBe(true);game.offense[0]!.y=-.5;step(game,.01);
    expect(game.phase).toBe('result');expect(game.gameClock).toBe(0);expect(game.quarter).toBe(2);
    game.nextPlay();expect(game.phase).toBe('strategy');expect(game.halftime).toBe(true);expect(game.quarter).toBe(3);
    expect(game.chooseHalftimePlan('defense')).toBe(true);expect(game.confirmCoaching()).toBe(true);
    expect(game.halftimePlays).toBe(4);expect(game.halftimePlan).toBe('defense');
    expect(game.chooseHalftimePlan('offense')).toBe(false);expect(game.confirmCoaching()).toBe(false);
    expect(game.halftimePlan).toBe('defense');expect(game.halftimePlays).toBe(4);
  });
  it('custom plays remain detached, satisfy all four routes, and cannot bypass no-run or online restrictions',()=>{
    const run:Play={name:'QA Custom Run',kind:'run',description:'Test handoff',runner:2,routes:Array.from({length:4},()=>[{x:15,y:14}])};
    const custom=validCustomPlays([run,{...run,routes:[[]]},{...run,runner:0},{...run,routes:Array.from({length:4},()=>[{x:NaN,y:14}])}]);
    expect(custom).toHaveLength(1);run.routes[0]![0]!.x=999;
    expect(custom[0]!.routes[0]![0]!.x).toBe(15);
    const solo=new Simulation(()=>.999,'play',{customPlays:custom});
    expect(solo.attackPlaybook).toHaveLength(13);solo.spot=solo.field.midfield-2;solo.lineUp();
    expect(solo.noRunZone).toBe(true);expect(solo.selectPlay(12)).toBe(false);
    const online=new Simulation(()=>.999,'play',{customPlays:custom,multiplayer:true});
    expect(online.attackPlaybook).toHaveLength(12);expect(online.selectPlay(12)).toBe(false);
  });
});
