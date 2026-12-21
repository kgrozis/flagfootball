import { FIELD, type Point, type Simulation } from './simulation';
import { cameraCenter, project } from './projection';
import { ballVisual, BALL_RENDER_MARGIN, CARRIER_RADIUS_X, CARRIER_RADIUS_Y, MAX_CARRIER_SCALE, visibleBallCarrier } from './ball-visual';

export type CameraFrame = Point & { zoom: number };
export type Viewport = { width: number; height: number };
export type Bounds = { left: number; right: number; top: number; bottom: number };
export const CLOSE_ZOOM = 1.5;
export const GAME_VIEWPORT: Viewport = { width: 1650, height: 855 };
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

// Include the entire pixel sprite (feet, flag, active ring) and space for receiver badges.
const playerBounds = (p: Point): Bounds => ({ left: p.x-38, right: p.x+38, top: p.y-100, bottom: p.y+15 });
const ballBounds = (p: Point, height = 0): Bounds => ({ left: p.x-8, right: p.x+8, top: p.y-height-8, bottom: p.y+8 });
function union(bounds: Bounds[]): Bounds {
  return {
    left: Math.min(...bounds.map(b => b.left)), right: Math.max(...bounds.map(b => b.right)),
    top: Math.min(...bounds.map(b => b.top)), bottom: Math.max(...bounds.map(b => b.bottom))
  };
}
export const projectMatch = (p: Point, onDefense: boolean,field=FIELD): Point =>
  project({ x: onDefense ? field.length-p.x : p.x, y: p.y });

export function cameraSubjects(sim: Simulation): { bounds: Bounds; preferred: Point } {
  const at = (p: Point) => projectMatch(p, sim.onDefense, sim.field);
  const pre = sim.phase==='ready'||sim.phase==='strategy'||sim.phase==='conversion';
  const wide = pre || !!sim.flight || (sim.phase==='live' && sim.play.kind==='pass' && sim.carrier===0);
  const subjects = (wide ? [...sim.offense, ...sim.defense] : [sim.multiplayer?sim.defense[sim.selectedDefender]!:sim.controlledPlayer, sim.returning?sim.defense[sim.returning.id]!:sim.offense[sim.carrier]!])
    .map(p => playerBounds(at(p)));
  const holder=visibleBallCarrier(sim);
  if(holder){
    const p=at(holder),rx=CARRIER_RADIUS_X*MAX_CARRIER_SCALE+5,ry=CARRIER_RADIUS_Y*MAX_CARRIER_SCALE+5;
    subjects.push({left:p.x-rx,right:p.x+rx,top:p.y-100,bottom:p.y+ry});
  }
  const ball=ballVisual(sim,at);
  if(ball){
    subjects.push(ballBounds(ball.ground));
    for(const p of [ball.center,...ball.trail])subjects.push({left:p.x-BALL_RENDER_MARGIN,right:p.x+BALL_RENDER_MARGIN,top:p.y-BALL_RENDER_MARGIN,bottom:p.y+BALL_RENDER_MARGIN});
  }else subjects.push(ballBounds(at(sim.ball)));
  if (sim.flight) subjects.push(ballBounds(at(sim.flight.to)));
  const bounds = union(subjects);
  // Keep the passing pocket and receivers together. After a catch or handoff,
  // return to the close, field-centered view around the ball / selected defender.
  const focus = sim.onDefense&&!sim.multiplayer ? sim.controlledPlayer.x : sim.ball.x;
  const preferred = wide
    ? { x: (bounds.left+bounds.right)/2, y: (bounds.top+bounds.bottom)/2 }
    : cameraCenter(sim.onDefense ? sim.field.length-focus : focus,sim.field);
  return { bounds, preferred };
}

// Zoom out as soon as needed to avoid clipping. Ease the zoom back in and pan
// smoothly, but constrain the center so required subjects never leave the safe area.
export function fitCamera(bounds: Bounds, preferred: Point, previous: CameraFrame, dt: number,
  viewport = GAME_VIEWPORT, snap = false): CameraFrame {
  const usableWidth = viewport.width * .87;
  const usableHeight = viewport.height * .73;
  const targetZoom = Math.min(CLOSE_ZOOM, usableWidth/Math.max(1, bounds.right-bounds.left),
    usableHeight/Math.max(1, bounds.bottom-bounds.top));
  const zoom = snap || targetZoom <= previous.zoom ? targetZoom
    : previous.zoom+(targetZoom-previous.zoom)*(1-Math.exp(-dt/400));
  const smooth = snap ? 1 : 1-Math.exp(-dt/140);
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
