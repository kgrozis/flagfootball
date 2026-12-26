import { describe, it, expect } from 'vitest';
import { Simulation } from '../src/simulation';
import { cameraSubjects, fitCamera, cameraWindow, projectMatch, CLOSE_ZOOM, GAME_VIEWPORT, BROADCAST_ZOOM, CAMERA_MODES, viewportScale, relativeCameraZoom, type CameraFrame } from '../src/camera';
import { cameraCenter } from '../src/projection';
import { TEAMS } from '../src/teams';

const initial = ():CameraFrame => ({...cameraCenter(10),zoom:CLOSE_ZOOM});
function frame(sim:Simulation, prior=initial(), snap=false) {
  const {bounds,preferred}=cameraSubjects(sim);
  const view=fitCamera(bounds,preferred,prior,1000/60,GAME_VIEWPORT,snap);
  const safeW=GAME_VIEWPORT.width*.87/2, safeH=GAME_VIEWPORT.height*.73/2;
  expect((bounds.left-view.x)*view.zoom).toBeGreaterThanOrEqual(-safeW-.001);
  expect((bounds.right-view.x)*view.zoom).toBeLessThanOrEqual(safeW+.001);
  expect((bounds.top-view.y)*view.zoom).toBeGreaterThanOrEqual(-safeH-.001);
  expect((bounds.bottom-view.y)*view.zoom).toBeLessThanOrEqual(safeH+.001);
  return view;
}
describe('adaptive passing camera',()=>{
  it('fits all receivers during every team’s developing pass routes, even near either end zone',()=>{
    for(const team of TEAMS) for(const spot of [5,27,56]) for(const play of [0,1,2]){
      const sim=new Simulation(()=>.99,'play',{home:team.id,away:team.id==='hawks'?'lake':'hawks',difficulty:'rookie',penalties:false});
      sim.spot=spot;sim.selectPlay(play);
      let view=frame(sim,initial(),true);
      sim.snap();sim.catchGrace=60;
      for(let i=0;i<40;i++){
        // Sample real route movement while preventing a flag before the routes develop.
        sim.step(.075,{x:0,y:0});
        view=frame(sim,view);
        for(const p of sim.offense){
          const q=projectMatch(p,false);
          expect(Math.abs(q.x-view.x)*view.zoom).toBeLessThan(GAME_VIEWPORT.width/2);
          expect(Math.abs(q.y-view.y)*view.zoom).toBeLessThan(GAME_VIEWPORT.height/2);
        }
      }
    }
  },20000);
  it('widens for deep routes and follows both the ball and its intended target until the catch',()=>{
    const sim=new Simulation(()=>.99,'play',{difficulty:'rookie',penalties:false});
    sim.selectPlay(2);
    const pre=frame(sim,initial(),true);
    sim.snap();sim.catchGrace=60;
    let view=pre;
    for(let i=0;i<40;i++){sim.step(.075,{x:0,y:0});view=frame(sim,view);}
    expect(view.zoom).toBeLessThan(pre.zoom);
    expect(cameraWindow(view).width).toBeGreaterThan(cameraWindow(pre).width);
    expect(sim.pass(1)).toBeTruthy();
    while(sim.phase==='flight'){sim.step(.05,{x:0,y:0});view=frame(sim,view);}
    // Explicitly exercise the post-catch view even if the simulated pass was defended.
    sim.phase='live';sim.flight=null;sim.carrier=1;sim.deadBall=null;
    const wide=view.zoom;
    for(let i=0;i<100;i++)view=frame(sim,view);
    expect(view.zoom).toBeGreaterThan(wide);
    expect(view.zoom).toBeCloseTo(CLOSE_ZOOM,1);
  });
  it('fits a field-length spread instead of imposing a minimum zoom, including mirrored defense',()=>{
    const sim=new Simulation(()=>.99);
    sim.possession='away';sim.lineUp();sim.phase='live';
    Object.assign(sim.offense[0]!,{x:-6,y:1});
    Object.assign(sim.offense[1]!,{x:64,y:27});
    const view=frame(sim);
    expect(view.zoom).toBeLessThan(.5);
    const mini=cameraWindow(view);
    expect(mini.start).toBeGreaterThanOrEqual(0);
    expect(mini.start+mini.width).toBeLessThanOrEqual(100.001);
  });
});


describe('v1.3 selectable camera and render quality',()=>{
  it('keeps view geometry consistent at all four render-buffer resolutions in each camera mode',()=>{
    const sim=new Simulation(()=>.99,'play',{timed:true,penalties:false,difficulty:'rookie'});
    sim.spot=25;sim.selectPlay(2);sim.snap();sim.catchGrace=30;
    for(let i=0;i<22;i++)sim.step(.075,{x:0,y:0});
    for(const mode of CAMERA_MODES){
      const {bounds,preferred}=cameraSubjects(sim,mode);
      const baseline=fitCamera(bounds,preferred,initial(),16,GAME_VIEWPORT,true,mode);
      for(const viewport of [{width:1100,height:570},GAME_VIEWPORT,{width:2200,height:1140},{width:3840,height:1990}]){
        const view=fitCamera(bounds,preferred,{...initial(),zoom:CLOSE_ZOOM*viewportScale(viewport)},16,viewport,true,mode);
        expect(relativeCameraZoom(view.zoom,viewport)).toBeCloseTo(baseline.zoom,3);
        expect(view.x).toBeCloseTo(baseline.x,0);expect(view.y).toBeCloseTo(baseline.y,0);
        expect((bounds.left-view.x)*view.zoom).toBeGreaterThanOrEqual(-viewport.width*.87/2-.001);
        expect((bounds.right-view.x)*view.zoom).toBeLessThanOrEqual(viewport.width*.87/2+.001);
        expect((bounds.top-view.y)*view.zoom).toBeGreaterThanOrEqual(-viewport.height*.73/2-.001);
        expect((bounds.bottom-view.y)*view.zoom).toBeLessThanOrEqual(viewport.height*.73/2+.001);
      }
    }
  });
  it('fixed mode shows both end zones without tracking individual players',()=>{
    for(const timed of [false,true]){
      const sim=new Simulation(()=>.99,'play',{timed,penalties:false,difficulty:'rookie'});
      const render=()=>{
        const {bounds,preferred}=cameraSubjects(sim,'fixed');
        return fitCamera(bounds,preferred,initial(),16,GAME_VIEWPORT,true,'fixed');
      };
      const first=render();
      for(const side of ['home','away'] as const){
        sim.possession=side;sim.spot=sim.field.length-3;sim.lineUp();
        const second=render();expect(second).toEqual(first);
        expect(cameraWindow(second,GAME_VIEWPORT,sim.field).width).toBeCloseTo(100,4);
        for(const x of [-sim.field.endzone,sim.field.length+sim.field.endzone])for(const y of [0,sim.field.width]){
          const p=projectMatch({x,y},side==='away',sim.field);
          expect(Math.abs(p.x-second.x)*second.zoom).toBeLessThan(GAME_VIEWPORT.width/2);
          expect(Math.abs(p.y-second.y)*second.zoom).toBeLessThan(GAME_VIEWPORT.height/2);
        }
      }
    }
  });
  it('broadcast pursuit is roomier than dynamic close framing',()=>{
    const sim=new Simulation(()=>.99,'play',{penalties:false,difficulty:'rookie'});
    sim.phase='live';sim.carrier=1;sim.hasThrown=true;sim.snapElapsed=1;
    const a=cameraSubjects(sim,'broadcast'),b=cameraSubjects(sim,'dynamic');
    const broad=fitCamera(a.bounds,a.preferred,initial(),16,GAME_VIEWPORT,true,'broadcast');
    const tight=fitCamera(b.bounds,b.preferred,initial(),16,GAME_VIEWPORT,true,'dynamic');
    expect(broad.zoom).toBeLessThanOrEqual(BROADCAST_ZOOM);
    expect(broad.zoom).toBeLessThan(tight.zoom);
  });
});

describe('v1.4 pocket-aware framing',()=>{
  it('leans toward the quarterback without excluding the receivers or changing fixed/broadcast behavior',()=>{
    const sim=new Simulation(()=>.99,'play',{penalties:false,difficulty:'rookie'});
    sim.selectPlay(2);sim.snap();sim.catchGrace=60;
    for(let i=0;i<30;i++)sim.step(.075,{x:0,y:0});
    const dynamic=cameraSubjects(sim,'dynamic'),wide=cameraSubjects(sim,'broadcast');
    const qb=projectMatch(sim.offense[0]!,false);
    const distance=(p:{x:number;y:number})=>Math.hypot(p.x-qb.x,p.y-(qb.y-28));
    expect(dynamic.bounds).toEqual(wide.bounds);
    expect(distance(dynamic.preferred)).toBeLessThan(distance(wide.preferred));
    for(const viewport of [{width:1100,height:570},GAME_VIEWPORT,{width:2200,height:1140},{width:3840,height:1990}]){
      const view=fitCamera(dynamic.bounds,dynamic.preferred,initial(),16,viewport,true,'dynamic');
      for(const p of sim.offense){
        const q=projectMatch(p,false);
        expect(Math.abs(q.x-view.x)*view.zoom).toBeLessThan(viewport.width/2);
        expect(Math.abs(q.y-view.y)*view.zoom).toBeLessThan(viewport.height/2);
      }
    }
  });
});
