import {describe,it,expect} from 'vitest';
import {Simulation,CENTER_ID,type Flight} from '../src/simulation';
import {project,unprojectVector} from '../src/projection';
import {projectMatch,cameraSubjects,fitCamera,GAME_VIEWPORT,CLOSE_ZOOM} from '../src/camera';
import {visibleBallCarrier,airborneVisual,ballVisual,passScale,carrierScale,PASS_HAND_HEIGHT,PASS_RADIUS_X,BALL_RENDER_MARGIN} from '../src/ball-visual';

describe('v0.8.1 visual polish',()=>{
  it('projects both yard axes at exactly 45 degrees with equal scale and a reversible transform',()=>{
    const p=project({x:8,y:11}),a=project({x:9,y:11}),b=project({x:8,y:12});
    expect(a.x-p.x).toBe(17);expect(a.y-p.y).toBe(-17);
    expect(b.x-p.x).toBe(17);expect(b.y-p.y).toBe(17);
    expect(unprojectVector({x:a.x-p.x,y:a.y-p.y})).toEqual({x:1,y:0});
    expect(unprojectVector({x:b.x-p.x,y:b.y-p.y})).toEqual({x:0,y:1});
  });
  it('moves gold possession from center to QB, hides it during flight, and transfers it after a catch',()=>{
    const s=new Simulation(()=>.99,'play',{penalties:false,weather:'clear',difficulty:'rookie'});
    expect(visibleBallCarrier(s)?.id).toBe(CENTER_ID);
    s.snap();expect(visibleBallCarrier(s)).toBeUndefined();expect(ballVisual(s,project)?.kind).toBe('snap');
    s.step(.24);expect(visibleBallCarrier(s)?.id).toBe(0);
    expect(s.pass(1)).toBe(true);expect(visibleBallCarrier(s)).toBeUndefined();
    expect(ballVisual(s,project)?.kind).toBe('pass');
    while(s.phase==='flight')s.step(.025);
    expect(s.completions).toBe(1);expect(visibleBallCarrier(s)?.id).toBe(1);
    expect(ballVisual(s,project)).toBeUndefined();
  });
  it('follows a handoff and highlights the CPU carrier, not the selected defender',()=>{
    const s=new Simulation(()=>.99,'play',{penalties:false,weather:'clear',difficulty:'rookie'});
    s.selectPlay(4);s.snap();expect(visibleBallCarrier(s)).toBeUndefined();s.step(.22);
    expect(visibleBallCarrier(s)?.id).toBe(s.play.runner);
    s.possession='away';s.phase='ready';s.lineUp();
    expect(visibleBallCarrier(s)?.team).toBe('away');
    s.phase='live';s.snapElapsed=.5;
    expect(visibleBallCarrier(s)).toBe(s.offense[0]);expect(visibleBallCarrier(s)).not.toBe(s.controlledPlayer);
    s.phase='result';expect(visibleBallCarrier(s)).toBeUndefined();
  });
  it('raises the football from hand height and traces the real pass in either direction',()=>{
    const f:Flight={kind:'pass',from:{x:5,y:14},to:{x:25,y:6},duration:1,elapsed:0,receiver:1};
    for(const defense of [false,true]){
      const at=(p:{x:number;y:number})=>projectMatch(p,defense);
      let v=airborneVisual(f,at);
      expect(v.center).toEqual({x:at(f.from).x,y:at(f.from).y-PASS_HAND_HEIGHT});expect(v.trail).toEqual([]);
      v=airborneVisual({...f,elapsed:.5},at);
      expect(v.ground).toEqual(at({x:15,y:10}));expect(v.center.y).toBe(v.ground.y-PASS_HAND_HEIGHT-52);
      expect(v.trail).toHaveLength(3);expect(v.trail.every(p=>p.x!==v.center.x)).toBe(true);
      const end=airborneVisual({...f,elapsed:1},at);
      expect(end.center.x).toBe(at(f.to).x);expect(end.center.y).toBeCloseTo(at(f.to).y-PASS_HAND_HEIGHT,8);
    }
    expect(PASS_RADIUS_X*2).toBeGreaterThan(14*2);
    expect(passScale(.6)).toBeGreaterThan(passScale(1.5));expect(carrierScale(.6)).toBeGreaterThan(carrierScale(1.5));
  });
  it('fits the enhanced airborne ball and previous trail points at maximum visual scale',()=>{
    const s=new Simulation(()=>.99);s.snap();s.step(.22);s.pass(1);
    s.flight!.elapsed=s.flight!.duration*.6;
    const v=ballVisual(s,project)!;
    const {bounds,preferred}=cameraSubjects(s),view=fitCamera(bounds,preferred,{...preferred,zoom:CLOSE_ZOOM},16,GAME_VIEWPORT);
    for(const p of [v.center,...v.trail]){
      expect((Math.abs(p.x-view.x)+BALL_RENDER_MARGIN)*view.zoom).toBeLessThan(GAME_VIEWPORT.width/2);
      expect((Math.abs(p.y-view.y)+BALL_RENDER_MARGIN)*view.zoom).toBeLessThan(GAME_VIEWPORT.height/2);
    }
  });
});
