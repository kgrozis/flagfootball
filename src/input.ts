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
