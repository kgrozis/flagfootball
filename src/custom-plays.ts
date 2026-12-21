import type {Play,Point} from './simulation';
export const CUSTOM_PLAYS_KEY='retro-flag-custom-plays-v1';
export const MAX_CUSTOM_PLAYS=6;
export const ROUTE_LANES=[4,10,14,24] as const;
export const ROUTE_PRESETS=['Go','Slant','Out','In','Curl','Post','Corner','Flat'] as const;
export function presetRoute(preset:typeof ROUTE_PRESETS[number],receiver:number):Point[]{
  const y=ROUTE_LANES[receiver]??14,inside=y<14?1:-1,out=-inside,clamp=(n:number)=>Math.min(26,Math.max(2,n));
  const patterns:Record<typeof ROUTE_PRESETS[number],Point[]>={Go:[{x:24,y}],Slant:[{x:5,y},{x:15,y:clamp(y+inside*8)}],Out:[{x:9,y},{x:10,y:clamp(y+out*8)}],In:[{x:9,y},{x:10,y:clamp(y+inside*9)}],Curl:[{x:13,y},{x:9,y}],Post:[{x:12,y},{x:25,y:14}],Corner:[{x:12,y},{x:23,y:clamp(y+out*9)}],Flat:[{x:3,y:clamp(y+out*4)},{x:7,y:clamp(y+out*8)}]};
  return patterns[preset];
}
export function validateCustomPlay(value:unknown):Play|undefined{
  if(!value||typeof value!=='object')return;
  const p=value as Partial<Play>;
  if(typeof p.name!=='string'||!p.name.trim()||p.name.trim().length>28||!['pass','run'].includes(p.kind??'')||!Array.isArray(p.routes)||p.routes.length!==4)return;
  if(p.routes.some(r=>!Array.isArray(r)||r.length<1||r.length>5||r.some(q=>!q||!Number.isFinite(q.x)||!Number.isFinite(q.y)||q.x<1||q.x>26||q.y<2||q.y>26)))return;
  if(p.kind==='run'&&(!Number.isInteger(p.runner)||p.runner!<1||p.runner!>4||p.runner===3))return;
  return {name:p.name.trim(),kind:p.kind!,description:'Custom '+p.kind+' concept',routes:p.routes.map(r=>r.map(({x,y})=>({x,y}))),...(p.kind==='run'?{runner:p.runner,runnerStartY:ROUTE_LANES[p.runner!-1]}:{})};
}
export function parseCustomPlays(raw:string|null):Play[]{
  if(!raw)return [];
  try{const list:unknown=JSON.parse(raw);if(!Array.isArray(list))return [];return list.slice(0,MAX_CUSTOM_PLAYS).map(validateCustomPlay).filter((p):p is Play=>!!p);}catch{return [];}
}
export function loadCustomPlays(){try{return parseCustomPlays(localStorage.getItem(CUSTOM_PLAYS_KEY));}catch{return [];}}
export function saveCustomPlays(plays:Play[]):boolean{try{if(plays.length>MAX_CUSTOM_PLAYS||plays.some(p=>!validateCustomPlay(p)))return false;localStorage.setItem(CUSTOM_PLAYS_KEY,JSON.stringify(plays));return true;}catch{return false;}}
