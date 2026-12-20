import { describe, it, expect } from 'vitest';
import { Simulation } from '../src/simulation';
import { cameraSubjects, fitCamera, cameraWindow, projectMatch, CLOSE_ZOOM, GAME_VIEWPORT, type CameraFrame } from '../src/camera';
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
  });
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
