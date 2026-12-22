import type {Point} from './simulation';
/** Input adapter: keyboard and pointer controls supply the same normalized, field-relative vector. */
export function directionalInput(keys:ReadonlySet<string>,touch:ReadonlySet<string>,onDefense:boolean):Point{
  const x=Number(keys.has('d')||keys.has('arrowright')||touch.has('right'))-Number(keys.has('a')||keys.has('arrowleft')||touch.has('left'));
  const y=Number(keys.has('s')||keys.has('arrowdown')||touch.has('down'))-Number(keys.has('w')||keys.has('arrowup')||touch.has('up'));
  return {x:(onDefense?1:-1)*y,y:x};
}
export function editableTarget(target:EventTarget|null):boolean{
  return target instanceof HTMLElement&&(target.isContentEditable||['INPUT','SELECT','TEXTAREA'].includes(target.tagName));
}

/** Standard browser Gamepad layout (Xbox / PlayStation equivalent positions).
 * Input is local-only; online movement still goes through the authoritative server. */
export type GamepadSample={axes:readonly number[];buttons:readonly {pressed:boolean;value?:number}[]};
export type GamepadFrame={movement:Point;held:Set<number>;pressed:Set<number>};
export const GAMEPAD_DEADZONE=.19;
export const PAD={south:0,east:1,west:2,north:3,leftBumper:4,rightBumper:5,leftTrigger:6,rightTrigger:7,back:8,start:9,up:12,down:13,left:14,right:15} as const;
const axis=(v:number|undefined)=>Number.isFinite(v)?Math.max(-1,Math.min(1,v!)):0;
export function readGamepad(pad:GamepadSample|undefined,prior:ReadonlySet<number>,onDefense:boolean):GamepadFrame {
  const held=new Set<number>(),pressed=new Set<number>();
  if(!pad)return {movement:{x:0,y:0},held,pressed};
  pad.buttons.forEach((b,i)=>{if(b&&(b.pressed||(b.value??0)>.65)){held.add(i);if(!prior.has(i))pressed.add(i);}});
  let horizontal=axis(pad.axes[0]),vertical=axis(pad.axes[1]);
  const dpadX=Number(held.has(PAD.right))-Number(held.has(PAD.left));
  const dpadY=Number(held.has(PAD.down))-Number(held.has(PAD.up));
  if(dpadX||dpadY){horizontal=dpadX;vertical=dpadY;}else{
    const magnitude=Math.hypot(horizontal,vertical);
    if(magnitude<=GAMEPAD_DEADZONE){horizontal=0;vertical=0;}
    else {const strength=(Math.min(1,magnitude)-GAMEPAD_DEADZONE)/(1-GAMEPAD_DEADZONE)/magnitude;horizontal*=strength;vertical*=strength;}
  }
  const length=Math.max(1,Math.hypot(horizontal,vertical));
  return {movement:{x:(onDefense?vertical:-vertical)/length||0,y:horizontal/length||0},held,pressed};
}
