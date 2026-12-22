import { describe,it,expect } from 'vitest';
import { HdReplayDirector,interpolateReplayFrame,replayFrameAt,replaySubjects,replayCamera,REPLAY_RATES,REPLAY_HOLD_MS,REPLAY_CAMERA_MODES,type ReplayVisualFrame } from '../src/hd-replay';
import { ReplayBuffer } from '../src/replay';
import { GAME_VIEWPORT, projectMatch, relativeCameraZoom } from '../src/camera';
import { FIELD,BIG_FIELD,type Player } from '../src/simulation';
import type { BallVisual } from '../src/ball-visual';

const player=(id:number,x:number,y:number,team:Player['team']='home'):Player=>({id,team,x,y,route:[],waypoint:0,running:true});
const actor=(p:Player,holdsBall=false)=>({player:p,active:holdsBall,holdsBall,tired:false,pose:holdsBall?'carry':'run'});
const pass=(x:number,angle:number,trail=1):BallVisual=>({kind:'pass',center:{x,y:30},ground:{x,y:70},angle,trail:Array.from({length:trail},(_,i)=>({x:x-10*(trail-i),y:50}))});
const frame=(time:number,actors:ReturnType<typeof actor>[],ball?:BallVisual,onDefense=false)=>({time,actors,ball,onDefense,cam:{x:400,y:300,zoom:1.2}});
function recorder<T extends ReplayVisualFrame>(...frames:T[]){const b=new ReplayBuffer<T>();frames.forEach(f=>b.add(f));return b;}

describe('HD cinematic replay',()=>{
  it('interpolates actual capture timestamps instead of fixed 75ms steps',()=>{
    const a=frame(1000,[actor(player(1,3,9))]),b=frame(1150,[actor(player(1,15,21))]),c=frame(1400,[actor(player(1,35,21))]);
    const buffer=recorder(a,b,c);
    expect(replayFrameAt(buffer,75)?.actors[0]?.player).toMatchObject({x:9,y:15});
    expect(replayFrameAt(buffer,275)?.actors[0]?.player).toMatchObject({x:25,y:21});
    expect(replayFrameAt(buffer,275)?.time).toBe(1275);
    expect(replayFrameAt(buffer,900)).toBe(c);
    expect(replayFrameAt(new ReplayBuffer<ReplayVisualFrame>(),1)).toBeUndefined();
  });
  it('matches actors by team+id, preserves metadata and authoritative possession in unmodified snapshots',()=>{
    const a=frame(0,[actor(player(1,0,0),true),actor(player(1,50,2,'away'))]);
    const b=frame(80,[actor(player(1,42,8,'away'),true),actor(player(1,8,6))]);
    const original=JSON.stringify([a,b]);
    const q=interpolateReplayFrame(a,b,.25),r=interpolateReplayFrame(a,b,.75);
    expect(q.actors.find(a=>a.holdsBall)?.player).toMatchObject({team:'home',x:2,y:1.5});
    expect(q.actors[0]?.pose).toBe('carry');
    expect(r.actors.find(a=>a.holdsBall)?.player).toMatchObject({team:'away',x:44,y:6.5});
    expect(r.actors.filter(a=>a.holdsBall)).toHaveLength(1);
    expect(JSON.stringify([a,b])).toBe(original);
  });
  it('smooths the airborne ball, shortest angle, and trail without inventing possession',()=>{
    const a=frame(0,[actor(player(0,0,0))],pass(20,Math.PI-.1,2));
    const b=frame(100,[actor(player(0,0,0))],pass(60,-Math.PI+.1,3));
    const shot=interpolateReplayFrame(a,b,.5);
    expect(shot.ball?.center.x).toBe(40);
    expect(shot.ball?.trail.at(-1)?.x).toBe(30);
    expect(Math.abs(shot.ball?.angle??0)).toBeCloseTo(Math.PI);
    const catchFrame=frame(150,[actor(player(1,10,0),true)]);
    const catchShot=interpolateReplayFrame(b,catchFrame,.6);
    expect(catchShot.ball).toBeUndefined();
    expect(catchShot.actors[0]?.holdsBall).toBe(true);
  });
  it('composes every spread receiver, fatigue/possession margin and entire pass trail in both attack directions and screen sizes',()=>{
    for(const field of [FIELD,BIG_FIELD])for(const mirror of [false,true])for(const viewport of [GAME_VIEWPORT,{width:360,height:280}]){
      const a=frame(0,[actor(player(0,0,0),true),actor(player(1,field.length+5,field.width)),actor(player(2,38,5,'away'))],{
        kind:'pass',center:{x:800,y:-500},ground:{x:800,y:-390},angle:.2,trail:[{x:-200,y:200},{x:300,y:-120}]
      },mirror);
      const {bounds}=replaySubjects(a,field);
      const camera=replayCamera(a,field,viewport,{...a.cam,zoom:1.5},16);
      expect(camera.zoom).toBeLessThan(.7);
      expect(camera.zoom).toBeGreaterThan(0);
      const {x,y,zoom}=camera;
      expect((bounds.left-x)*zoom).toBeGreaterThanOrEqual(-viewport.width*.87/2-.001);
      expect((bounds.right-x)*zoom).toBeLessThanOrEqual(viewport.width*.87/2+.001);
      expect((bounds.top-y)*zoom).toBeGreaterThanOrEqual(-viewport.height*.73/2-.001);
      expect((bounds.bottom-y)*zoom).toBeLessThanOrEqual(viewport.height*.73/2+.001);
      // Ensure all actors' actual projected positions are inside the composition.
      for(const p of a.actors.map(a=>projectMatch(a.player,mirror,field))){
        expect(Math.abs(p.x-x)*zoom).toBeLessThan(viewport.width/2);
        expect(Math.abs(p.y-y)*zoom).toBeLessThan(viewport.height/2);
      }
    }
  });
  it('slows passes and finishes, holds the final shot, ends on time, and resets for another viewing',()=>{
    const a=frame(0,[actor(player(0,0,0),true)]);
    const b=frame(250,[actor(player(0,0,0))],pass(20,.2));
    const c=frame(750,[actor(player(1,20,10),true)]);
    const buffer=recorder(a,b,c),director=new HdReplayDirector<ReturnType<typeof frame>>();
    let shot=director.step(buffer,16,FIELD,GAME_VIEWPORT)!;
    expect(shot.rate).toBe(REPLAY_RATES.normal);
    const speeds=new Set<number>();
    let elapsed=16,hold=0;
    while(!shot.ended&&elapsed<4000){
      shot=director.step(buffer,16,FIELD,GAME_VIEWPORT)!;
      speeds.add(shot.rate);elapsed+=16;if(shot.rate===0)hold+=16;
    }
    expect(speeds.has(REPLAY_RATES.pass)).toBe(true);
    expect(speeds.has(REPLAY_RATES.finish)).toBe(true);
    expect(shot.progress).toBe(1);
    expect(shot.ended).toBe(true);
    expect(hold).toBeGreaterThanOrEqual(REPLAY_HOLD_MS);
    expect(elapsed).toBeLessThan(3000);
    director.reset();
    expect(director.step(buffer,16,FIELD,GAME_VIEWPORT)).toMatchObject({progress:0,ended:false});
  });
});


describe('v1.3 replay camera presets',()=>{
  it('automatically composes opening, pursuit and final shots, or honors a selected preset',()=>{
    const a=frame(0,[actor(player(0,15,12),true)]);
    const b=frame(200,[actor(player(0,15,12))],pass(25,.2));
    const c=frame(900,[actor(player(1,24,14),true)]);
    const buffer=recorder(a,b,c);
    for(const mode of REPLAY_CAMERA_MODES){
      const director=new HdReplayDirector<ReturnType<typeof frame>>(),angles=new Set<string>();
      let shot=director.step(buffer,16,FIELD,GAME_VIEWPORT,mode)!;
      for(let elapsed=16;elapsed<4000&&!shot.ended;elapsed+=16){
        angles.add(shot.angle);shot=director.step(buffer,16,FIELD,GAME_VIEWPORT,mode)!;
      }
      expect(shot.ended).toBe(true);
      expect(angles).toEqual(new Set(mode==='auto'?['wide','pursuit','close']:[mode]));
    }
  });
  it('every camera preset keeps all players and ball in view at each graphics quality',()=>{
    const a=frame(10,[actor(player(0,15,12),true),actor(player(1,19,14))]);
    const angles=['wide','pursuit','close'] as const;
    for(const angle of angles){
      const standard=replayCamera(a,FIELD,GAME_VIEWPORT,undefined,16,angle);
      for(const viewport of [{width:1100,height:570},{width:2200,height:1140},{width:3840,height:1990}]){
        const camera=replayCamera(a,FIELD,viewport,undefined,16,angle),{bounds}=replaySubjects(a,FIELD,angle);
        expect(relativeCameraZoom(camera.zoom,viewport)).toBeCloseTo(standard.zoom,3);
        expect((bounds.left-camera.x)*camera.zoom).toBeGreaterThanOrEqual(-viewport.width*.87/2-.001);
        expect((bounds.right-camera.x)*camera.zoom).toBeLessThanOrEqual(viewport.width*.87/2+.001);
        expect((bounds.top-camera.y)*camera.zoom).toBeGreaterThanOrEqual(-viewport.height*.73/2-.001);
        expect((bounds.bottom-camera.y)*camera.zoom).toBeLessThanOrEqual(viewport.height*.73/2+.001);
      }
    }
    expect(replayCamera(a,FIELD,GAME_VIEWPORT,undefined,16,'wide').zoom).toBeLessThan(replayCamera(a,FIELD,GAME_VIEWPORT,undefined,16,'close').zoom);
  });
});
