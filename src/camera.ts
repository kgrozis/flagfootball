import { FIELD, type Point, type Simulation } from './simulation';
import { cameraCenter, project } from './projection';
import { ballVisual, BALL_RENDER_MARGIN, CARRIER_RADIUS_X, CARRIER_RADIUS_Y, MAX_CARRIER_SCALE, visibleBallCarrier } from './ball-visual';

export type CameraFrame = Point & { zoom: number };
export type Viewport = { width: number; height: number };
export type Bounds = { left: number; right: number; top: number; bottom: number };
export type CameraMode = 'dynamic'|'fixed'|'broadcast';
export const CAMERA_MODES: readonly CameraMode[] = ['dynamic','fixed','broadcast'];
export const CLOSE_ZOOM = 1.5;
export const BROADCAST_ZOOM = 1.30;
export const GAME_VIEWPORT: Viewport = { width: 1650, height: 855 };
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
/** Graphics-quality changes must not affect field framing or player controls.
 * Scale physical camera zoom by backing-buffer size; gameplay art uses relative zoom. */
export function viewportScale(viewport:Viewport=GAME_VIEWPORT):number{
  return Math.max(.001, Math.min(viewport.width/GAME_VIEWPORT.width,viewport.height/GAME_VIEWPORT.height));
}
export function relativeCameraZoom(physicalZoom:number,viewport:Viewport=GAME_VIEWPORT):number{
  return physicalZoom/viewportScale(viewport);
}

// Include the entire pixel sprite (feet, flag, active ring) and space for receiver badges.
const playerBounds = (p: Point): Bounds => ({ left: p.x-46, right: p.x+46, top: p.y-112, bottom: p.y+22 });
const ballBounds = (p: Point, height = 0): Bounds => ({ left: p.x-8, right: p.x+8, top: p.y-height-8, bottom: p.y+8 });
function union(bounds: Bounds[]): Bounds {
  return {
    left: Math.min(...bounds.map(b => b.left)), right: Math.max(...bounds.map(b => b.right)),
    top: Math.min(...bounds.map(b => b.top)), bottom: Math.max(...bounds.map(b => b.bottom))
  };
}
export const projectMatch = (p: Point, onDefense: boolean,field=FIELD): Point =>
  project({ x: onDefense ? field.length-p.x : p.x, y: p.y });

const centerOf=(b:Bounds):Point=>({x:(b.left+b.right)/2,y:(b.top+b.bottom)/2});
const mixed=(a:Point,b:Point,t:number):Point=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
function wholeFieldBounds(field:Simulation['field']):Bounds{
  // Include end zones, label height and pass arcs even during end-zone plays.
  // The field stays in the same position between plays and during reversals.
  const points=[project({x:-field.endzone,y:0}),project({x:-field.endzone,y:field.width}),
    project({x:field.length+field.endzone,y:0}),project({x:field.length+field.endzone,y:field.width})];
  return union(points.map(p=>({left:p.x-56,right:p.x+56,top:p.y-145,bottom:p.y+46})));
}
export function cameraSubjects(sim: Simulation,mode:CameraMode='dynamic'): { bounds: Bounds; preferred: Point } {
  const at = (p: Point) => projectMatch(p, sim.onDefense, sim.field);
  const pre = sim.phase==='ready'||sim.phase==='strategy'||sim.phase==='conversion';
  const wide = pre || !!sim.flight || (sim.phase==='live' && sim.play.kind==='pass' && sim.carrier===0);
  const holder=visibleBallCarrier(sim);
  const carrier=sim.returning?sim.defense[sim.returning.id]!:sim.offense[sim.carrier]!;
  const controlled=sim.multiplayer?sim.defense[sim.selectedDefender]!:sim.controlledPlayer;
  const nearby=(sim.returning?sim.offense:sim.defense).filter(d=>Math.hypot(d.x-carrier.x,d.y-carrier.y)<(mode==='broadcast'?14:8))
    .sort((a,b)=>Math.hypot(a.x-carrier.x,a.y-carrier.y)-Math.hypot(b.x-carrier.x,b.y-carrier.y))
    .slice(0,mode==='broadcast'?3:1);
  const focusPlayers=wide||mode==='fixed'?[...sim.offense,...sim.defense]:[controlled,carrier,...nearby];
  const subjects = focusPlayers.map(p => playerBounds(at(p)));
  if(holder){
    const p=at(holder),rx=CARRIER_RADIUS_X*MAX_CARRIER_SCALE+5,ry=CARRIER_RADIUS_Y*MAX_CARRIER_SCALE+5;
    subjects.push({left:p.x-rx,right:p.x+rx,top:p.y-112,bottom:p.y+ry});
  }
  const ball=ballVisual(sim,at);
  if(ball){
    subjects.push(ballBounds(ball.ground));
    for(const p of [ball.center,...ball.trail])subjects.push({left:p.x-BALL_RENDER_MARGIN,right:p.x+BALL_RENDER_MARGIN,top:p.y-BALL_RENDER_MARGIN,bottom:p.y+BALL_RENDER_MARGIN});
  }else subjects.push(ballBounds(at(sim.ball)));
  if (sim.flight) subjects.push(ballBounds(at(sim.flight.to)));
  if(mode==='fixed'){
    const field=wholeFieldBounds(sim.field);
    return {bounds:union([field,...subjects]),preferred:centerOf(field)};
  }
  const bounds=union(subjects),center=centerOf(bounds);
  // Keep the entire passing pocket visible. In pursuit bias toward the runner
  // and leave open space ahead for reading cuts and closing defenders.
  // Lean toward the quarterback and the pocket in Dynamic mode without cropping
  // a single route runner; fitCamera clamps this preferred framing against every
  // required bound. Broadcast keeps its neutral wide composition. Once the ball
  // leaves the quarterback, trace the real flight and hold all targets in view.
  if(wide){
    if(mode==='dynamic'&&!sim.flight&&!sim.onDefense&&sim.carrier===0&&sim.play.kind==='pass'){
      const qb=at(sim.offense[0]!);
      const pocket={x:qb.x,y:qb.y-28};
      return {bounds,preferred:mixed(center,pocket,pre?.22:.34)};
    }
    return {bounds,preferred:center};
  }
  const focus=sim.onDefense&&!sim.multiplayer?sim.controlledPlayer:sim.ball;
  const fieldCenter=cameraCenter(sim.onDefense?sim.field.length-focus.x:focus.x,sim.field);
  const heading=sim.returning?-1:1;
  const ahead=at({x:Math.min(sim.field.length+sim.field.endzone,Math.max(-sim.field.endzone,focus.x+heading*(mode==='broadcast'?7:4))),y:focus.y});
  return {bounds,preferred:mixed(center,mixed(fieldCenter,ahead,.52),mode==='broadcast'?.60:.76)};
}

// Zoom out as soon as needed to avoid clipping. Ease the zoom back in and pan
// smoothly, but constrain the center so required subjects never leave the safe area.
export function fitCamera(bounds: Bounds, preferred: Point, previous: CameraFrame, dt: number,
  viewport = GAME_VIEWPORT, snap = false, mode:CameraMode='dynamic'): CameraFrame {
  const usableWidth = viewport.width * .87;
  const usableHeight = viewport.height * .73;
  const targetZoom = Math.min((mode==='broadcast'?BROADCAST_ZOOM:CLOSE_ZOOM)*viewportScale(viewport), usableWidth/Math.max(1, bounds.right-bounds.left),
    usableHeight/Math.max(1, bounds.bottom-bounds.top));
  const immediate=snap||mode==='fixed';
  const zoom = immediate || targetZoom <= previous.zoom ? targetZoom
    : previous.zoom+(targetZoom-previous.zoom)*(1-Math.exp(-dt/400));
  const smooth = immediate ? 1 : 1-Math.exp(-Math.max(0,dt)/140);
  const hw = usableWidth/(2*zoom), hh = usableHeight/(2*zoom);
  return {
    x: clamp(previous.x+(preferred.x-previous.x)*smooth, bounds.right-hw, bounds.left+hw),
    y: clamp(previous.y+(preferred.y-previous.y)*smooth, bounds.bottom-hh, bounds.top+hh),
    zoom
  };
}

/** Visible portion of the 60-yard field centerline, in screen order. */
export function cameraWindow(frame: CameraFrame, viewport = GAME_VIEWPORT,field=FIELD): { start: number; width: number } {
  const start = project({ x: 0, y: field.width/2 });
  const finish = project({ x: field.length, y: field.width/2 });
  const yd = (start.y-finish.y)/field.length;
  const center = (start.y-frame.y)/yd;
  const half = viewport.height/(2*frame.zoom*yd);
  const xd=(finish.x-start.x)/field.length;
  const left=(frame.x-viewport.width/(2*frame.zoom)-start.x)/xd,right=(frame.x+viewport.width/(2*frame.zoom)-start.x)/xd;
  const low=clamp(Math.max(center-half,Math.min(left,right)),0,field.length),high=clamp(Math.min(center+half,Math.max(left,right)),low,field.length);
  return { start: low/field.length*100, width: (high-low)/field.length*100 };
}
