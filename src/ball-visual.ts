import { PASS_TYPES, CENTER_ID, type Flight, type Player, type Point, type Simulation } from './simulation';

/** Presentation only. Never change a play's timing, trajectory or possession. */
export const CARRIER_RADIUS_X=31;
export const CARRIER_RADIUS_Y=17;
export const MAX_CARRIER_SCALE=1.78;
export const PASS_RADIUS_X=19;
export const MAX_PASS_SCALE=2;
export const PASS_HAND_HEIGHT=25;
export const BALL_RENDER_MARGIN=52;

/** Use zoom normalized against the standard framebuffer, so a higher backing
 * resolution doesn't make gameplay cues shrink. Cap very wide views to avoid
 * the gold ring or football overwhelming adjacent players. */
export function carrierScale(zoom:number){return Math.min(MAX_CARRIER_SCALE,Math.max(1,1.2/Math.max(.001,zoom)));}
export function passScale(zoom:number){return Math.min(MAX_PASS_SCALE,Math.max(1,1.3/Math.max(.001,zoom)));}

export function visibleBallCarrier(sim:Simulation):Player|undefined {
  if(sim.returning)return sim.defense[sim.returning.id];
  if(sim.phase==='ready'||sim.phase==='strategy')return sim.offense[CENTER_ID];
  if(sim.phase==='live'&&!sim.snapInProgress&&!sim.flight)return sim.offense[sim.carrier];
  return undefined;
}

export type BallVisual={kind:'pass'|'snap'|'dead';ground:Point;center:Point;trail:Point[];angle:number};

function passPoint(f:Flight,t:number,project:(p:Point)=>Point):Point{
  const ground=project({x:f.from.x+(f.to.x-f.from.x)*t,y:f.from.y+(f.to.y-f.from.y)*t});
  return {x:ground.x,y:ground.y-PASS_HAND_HEIGHT-Math.sin(Math.PI*t)*52*PASS_TYPES[f.passType??'touch'].arc};
}

/** The trail samples the actual pass, not the target player's present location. */
export function airborneVisual(f:Flight,project:(p:Point)=>Point):BallVisual {
  const t=Math.max(0,Math.min(1,f.elapsed/f.duration));
  const ground=project({x:f.from.x+(f.to.x-f.from.x)*t,y:f.from.y+(f.to.y-f.from.y)*t});
  const center=passPoint(f,t,project);
  const near=passPoint(f,Math.max(0,t-.025),project),next=passPoint(f,Math.min(1,t+.025),project);
  const trail:Point[]=[];
  for(let i=3;i>=1;i--){
    const u=t-(i*.045)/f.duration;
    if(u>=0)trail.push(passPoint(f,u,project));
  }
  return {kind:'pass',ground,center,trail,angle:Math.atan2(next.y-near.y,next.x-near.x)};
}
export function ballVisual(sim:Simulation,project:(p:Point)=>Point):BallVisual|undefined{
  if(sim.flight)return airborneVisual(sim.flight,project);
  if(sim.snapInProgress||sim.deadBall){
    const ground=project(sim.ball);
    return {kind:sim.snapInProgress?'snap':'dead',ground,center:{x:ground.x,y:ground.y-(sim.snapInProgress?18:3)},trail:[],angle:-.3};
  }
  return undefined;
}
