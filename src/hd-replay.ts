import type { BallVisual } from './ball-visual';
import { BALL_RENDER_MARGIN, CARRIER_RADIUS_X, CARRIER_RADIUS_Y, MAX_CARRIER_SCALE } from './ball-visual';
import { fitCamera, projectMatch, viewportScale, type Bounds, type CameraFrame, type Viewport } from './camera';
import type { ReplayBuffer } from './replay';
import type { Player, Point } from './simulation';

export type ReplayActorSnapshot={player:Player;active:boolean;holdsBall:boolean;tired:boolean};
/** Rendering snapshots only; the director never accesses or advances a Simulation. */
export type ReplayVisualFrame={
  actors:ReplayActorSnapshot[];ball:BallVisual|undefined;onDefense:boolean;cam:CameraFrame;time:number
};
export type ReplayAngle='wide'|'pursuit'|'close';
export type ReplayCameraMode='auto'|ReplayAngle;
export const REPLAY_CAMERA_MODES: readonly ReplayCameraMode[] = ['auto','wide','pursuit','close'];
export type ReplayShot<F extends ReplayVisualFrame>={frame:F;progress:number;rate:number;angle:ReplayAngle;ended:boolean};

export const REPLAY_RATES={normal:.88,pass:.48,finish:.56} as const;
export const REPLAY_HOLD_MS=450;
const FINISH_RAMP_MS=280;
type MatchField=NonNullable<Parameters<typeof projectMatch>[2]>;
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
const cross=(a:Point,b:Point,t:number):Point=>({x:lerp(a.x,b.x,t),y:lerp(a.y,b.y,t)});
const key=(player:Player)=>player.team+':'+player.id;

function ballBetween(a:BallVisual,b:BallVisual,t:number):BallVisual{
  // Trail beads are aligned by their distance from the newest ball position.
  const n=(t<.5?a:b).trail.length;
  const trail:Point[]=[];
  for(let i=n;i>0;i--){
    const p=a.trail[a.trail.length-i],q=b.trail[b.trail.length-i];
    if(p&&q)trail.push(cross(p,q,t));
    else if(p||q)trail.push({...((p??q)!)});
  }
  const angle= a.angle + Math.atan2(Math.sin(b.angle-a.angle),Math.cos(b.angle-a.angle))*t;
  return {kind:a.kind,ground:cross(a.ground,b.ground,t),center:cross(a.center,b.center,t),trail,angle};
}

/** Hermetic interpolation: spatial values blend; possession, player poses and any
 * renderer-specific actor metadata switch together at the nearest actual sample. */
export function interpolateReplayFrame<F extends ReplayVisualFrame>(a:F,b:F,fraction:number):F{
  const t=clamp(fraction,0,1),base=t<.5?a:b;
  if(a.onDefense!==b.onDefense)return base;
  const start=new Map(a.actors.map(actor=>[key(actor.player),actor.player]));
  const end=new Map(b.actors.map(actor=>[key(actor.player),actor.player]));
  const actors=base.actors.map(actor=>{
    const p=start.get(key(actor.player)),q=end.get(key(actor.player));
    return p&&q?{...actor,player:{...actor.player,...cross(p,q,t)}}:{...actor,player:{...actor.player}};
  });
  const ball=a.ball&&b.ball&&a.ball.kind===b.ball.kind?ballBetween(a.ball,b.ball,t):base.ball;
  return {...base,actors,ball,time:lerp(a.time,b.time,t),cam:{...cross(a.cam,b.cam,t),zoom:lerp(a.cam.zoom,b.cam.zoom,t)}};
}

/** Locate real capture timestamps, not nominal 75 ms frame steps. */
export function replayFrameAt<F extends ReplayVisualFrame>(frames:ReplayBuffer<F>,elapsed:number):F|undefined{
  if(!frames.length)return undefined;
  const first=frames.at(0)!,last=frames.at(frames.length-1)!;
  const time=first.time+Math.max(0,elapsed);
  if(time>=last.time)return last;
  if(time<=first.time)return first;
  // Binary search the nearest snapshots surrounding time, including dropped frames.
  let low=0,high=frames.length-1;
  while(high-low>1){
    const mid=Math.floor((high+low)/2);
    if(frames.at(mid)!.time<=time)low=mid;else high=mid;
  }
  const a=frames.at(low)!,b=frames.at(high)!;
  return interpolateReplayFrame(a,b,(time-a.time)/Math.max(1,b.time-a.time));
}

/** Reserve room for every actor (including receiver labels, flags and fatigue
 * badges), the scaled gold possession disc, and the complete airborne trail. */
export function replaySubjects(frame:ReplayVisualFrame,field:MatchField,angle:ReplayAngle='pursuit'):{bounds:Bounds;preferred:Point}{
  const at=(p:Point)=>projectMatch(p,frame.onDefense,field);
  const bounds:Bounds={left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity};
  let focus:Point|undefined;
  const include=(p:Point,rx:number,top:number,bottom:number)=>{
    bounds.left=Math.min(bounds.left,p.x-rx);
    bounds.right=Math.max(bounds.right,p.x+rx);
    bounds.top=Math.min(bounds.top,p.y-top);
    bounds.bottom=Math.max(bounds.bottom,p.y+bottom);
  };
  for(const actor of frame.actors){
    const p=at(actor.player);
    include(p,46,112,22);
    if(actor.holdsBall){
      include(p,CARRIER_RADIUS_X*MAX_CARRIER_SCALE+6,112,CARRIER_RADIUS_Y*MAX_CARRIER_SCALE+6);
      focus={x:p.x,y:p.y-20};
    }
  }
  if(frame.ball){
    const {center,ground,trail}=frame.ball;
    for(const p of [center,ground,...trail])include(p,BALL_RENDER_MARGIN+4,BALL_RENDER_MARGIN+4,BALL_RENDER_MARGIN+4);
    focus=center;
  }
  if(!Number.isFinite(bounds.left))include(frame.cam,1,1,1);
  const center={x:(bounds.left+bounds.right)/2,y:(bounds.top+bounds.bottom)/2};
  const preferred=focus&&angle!=='wide'?cross(center,focus,angle==='close'?.82:.58):center;
  return {bounds,preferred};
}

/** Eased pursuit with a slightly roomier broadcast composition than live play.
 * fitCamera guarantees a safety margin even if a receiver runs the other way. */
export function replayCamera(frame:ReplayVisualFrame,field:MatchField,viewport:Viewport,previous?:CameraFrame,dt=16.67,angle:ReplayAngle='pursuit'):CameraFrame{
  const {bounds,preferred}=replaySubjects(frame,field,angle);
  const composed=fitCamera(bounds,preferred,previous??frame.cam,Math.max(0,dt),viewport,!previous);
  // Never zoom in so much that animated broadcast overlays crowd the actors.
  const limit=(angle==='wide'?1.05:angle==='close'?1.48:1.35)*viewportScale(viewport);
  return {...composed,zoom:Math.min(limit,composed.zoom)};
}

/** Solo instant replay only. Time dilation is presentation-local and advances
 * over immutable frames, without mutating the game clock or network state. */
export class HdReplayDirector<F extends ReplayVisualFrame>{
  private elapsed=0;
  private held=0;
  private camera:CameraFrame|undefined;
  reset(){this.elapsed=0;this.held=0;this.camera=undefined;}
  step(frames:ReplayBuffer<F>,delta:number,field:MatchField,viewport:Viewport,mode:ReplayCameraMode='auto'):ReplayShot<F>|undefined{
    const first=frames.at(0),last=frames.at(frames.length-1);
    if(!first||!last||!frames.length)return undefined;
    const duration=Math.max(0,last.time-first.time),dt=Math.max(0,delta);
    const rendered=replayFrameAt(frames,this.elapsed)!;
    const finished=this.elapsed>=duration;
    // Quick wide opening; dramatic slow motion on the ball in flight and at
    // the finish. The final pose holds briefly before returning to the result.
    const rate=finished?0:rendered.ball?.kind==='pass'?REPLAY_RATES.pass:
      duration-this.elapsed<FINISH_RAMP_MS?REPLAY_RATES.finish:REPLAY_RATES.normal;
    const progress=duration?clamp(this.elapsed/duration,0,1):1;
    const angle:ReplayAngle=mode==='auto'?(finished||progress>.84?'close':progress<.16?'wide':'pursuit'):mode;
    this.camera=replayCamera(rendered,field,viewport,this.camera,dt,angle);
    const shot={frame:{...rendered,cam:{...this.camera}},progress,rate,angle,ended:finished&&this.held>=REPLAY_HOLD_MS};
    if(finished)this.held+=dt;
    else this.elapsed=Math.min(duration,this.elapsed+dt*rate);
    return shot;
  }
}
