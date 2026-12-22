import type {Point} from './simulation';
import type {DifficultyId} from './teams';

export const HOT_ROUTES={
  original:{label:'Original',description:'Keep the playbook route.'},
  go:{label:'Go',description:'Race straight downfield.'},
  slant:{label:'Slant',description:'Cut quickly inside.'},
  out:{label:'Out',description:'Break toward the sideline.'},
  in:{label:'In',description:'Break toward the middle.'},
  curl:{label:'Curl',description:'Turn back toward the quarterback.'},
  post:{label:'Post',description:'Break deep toward midfield.'},
  corner:{label:'Corner',description:'Break deep toward the corner.'},
  flat:{label:'Flat',description:'Short break toward the sideline.'},
  sluggo:{label:'Slant-and-go',description:'Sell a slant, then accelerate deep.'},
  'out-and-up':{label:'Out-and-up',description:'Sell an out route, then turn upfield.'}
} as const;
export type HotRouteId=keyof typeof HOT_ROUTES;
export type ReceiverRoutes=Partial<Record<number,HotRouteId>>;
export const isHotRoute=(v:unknown):v is HotRouteId=>typeof v==='string'&&Object.hasOwn(HOT_ROUTES,v);
export const isDoubleMove=(route:HotRouteId|undefined)=>route==='sluggo'||route==='out-and-up';
const clamp=(x:number,min:number,max:number)=>Math.min(max,Math.max(min,x));
/** Geometry in LOS-relative yards and the canonical 28-yard width. */
export function hotRouteGeometry(receiver:number,id:HotRouteId):Point[]|undefined{
  if(!Number.isInteger(receiver)||receiver<1||receiver>4||!isHotRoute(id)||id==='original')return undefined;
  const y=[4,10,14,24][receiver-1]!,inside=y<=14?1:-1,out=-inside,c=(n:number)=>clamp(n,2,26);
  const patterns:Record<Exclude<HotRouteId,'original'>,Point[]>={
    go:[{x:24,y}],slant:[{x:4,y},{x:14,y:c(y+inside*8)}],
    out:[{x:8,y},{x:10,y:c(y+out*7)}],in:[{x:8,y},{x:10,y:c(y+inside*8)}],
    curl:[{x:13,y},{x:9,y}],post:[{x:12,y},{x:25,y:14}],
    corner:[{x:12,y},{x:23,y:c(y+out*9)}],flat:[{x:2,y:c(y+out*3)},{x:6,y:c(y+out*7)}],
    sluggo:[{x:4,y},{x:8,y:c(y+inside*6)},{x:24,y:c(y+inside*6)}],
    'out-and-up':[{x:7,y},{x:9,y:c(y+out*6)},{x:25,y:c(y+out*6)}]
  };
  return patterns[id];
}

export const DEFENSE_DISGUISES={
  none:{label:'No disguise',description:'Show your actual coverage.',index:null},
  'show-man':{label:'Show man',description:'Line up in man coverage, then reveal your selected call.',index:0},
  'show-zone':{label:'Show zone',description:'Show a two-deep shell, then reveal your selected call.',index:1},
  'show-blitz':{label:'Show blitz',description:'Show pressure, then reveal your selected call.',index:2}
} as const;
export type DefenseDisguiseId=keyof typeof DEFENSE_DISGUISES;
export const isDefenseDisguise=(v:unknown):v is DefenseDisguiseId=>typeof v==='string'&&Object.hasOwn(DEFENSE_DISGUISES,v);

/** Fake handoff costs QB time, and does not change actual ball possession. */
export const PLAY_ACTION_DURATION=.70;
export const PLAY_ACTION_RELEASE=.18;
export const PLAY_ACTION_BACK=2;
export function playActionBiteDuration(level:DifficultyId){
  return level==='rookie'?.48:level==='pro'?.42:level==='all-star'?.37:level==='legend'?.32:level==='elite'?.28:.25;
}
export function doubleMoveBiteDuration(level:DifficultyId){
  return level==='rookie'?.40:level==='pro'?.37:level==='all-star'?.34:level==='legend'?.30:level==='elite'?.27:.24;
}
