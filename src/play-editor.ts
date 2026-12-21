import {CUSTOM_PLAYS_KEY,loadCustomPlays,saveCustomPlays,validateCustomPlay,presetRoute,ROUTE_LANES,ROUTE_PRESETS,MAX_CUSTOM_PLAYS} from './custom-plays';
import type {Play,Point} from './simulation';
const get=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const svgNS='http://www.w3.org/2000/svg';
export function setupPlayEditor(onOpen:()=>void){
  const dialog=get<HTMLDialogElement>('play-editor'),name=get<HTMLInputElement>('custom-play-name'),kind=get<HTMLSelectElement>('custom-play-kind'),runner=get<HTMLSelectElement>('custom-play-runner'),receiver=get<HTMLSelectElement>('custom-route-receiver'),preset=get<HTMLSelectElement>('custom-route-preset');
  const diagram=document.getElementById('custom-route-diagram') as unknown as SVGSVGElement;
  let draft:Point[][]=ROUTE_LANES.map((_,i)=>presetRoute('Go',i)),edit=-1,plays=loadCustomPlays();
  for(const p of ROUTE_PRESETS)preset.append(new Option(p,p));
  const status=(text:string)=>{get('custom-play-status').textContent=text;};
  function field(){
    diagram.replaceChildren();
    const line=(x1:number,y1:number,x2:number,y2:number,color:string,dash=false)=>{const l=document.createElementNS(svgNS,'line');for(const [k,v] of Object.entries({x1,y1,x2,y2,stroke:color,'stroke-width':dash?.14:.23}))l.setAttribute(k,String(v));if(dash)l.setAttribute('stroke-dasharray','0.65 0.5');diagram.append(l);};
    for(let x=0;x<=25;x+=5)line(x,0,x,28,x===0?'#8be4ff':'#a9daaa',true);
    const colors=['#ffd36b','#68d9ff','#a8f097','#f5a3ca'];
    draft.forEach((route,i)=>{const selected=i===Number(receiver.value),start={x:0,y:ROUTE_LANES[i]!};const pts=[start,...route];const poly=document.createElementNS(svgNS,'polyline');poly.setAttribute('points',pts.map(q=>q.x+','+q.y).join(' '));poly.setAttribute('fill','none');poly.setAttribute('stroke',colors[i]!);poly.setAttribute('stroke-width',selected?'.5':'.26');poly.setAttribute('stroke-linejoin','round');diagram.append(poly);for(const p of pts){const c=document.createElementNS(svgNS,'circle');c.setAttribute('cx',String(p.x));c.setAttribute('cy',String(p.y));c.setAttribute('r',selected?'.6':'.35');c.setAttribute('fill',colors[i]!);diagram.append(c);}});
    get('custom-route-count').textContent=draft[Number(receiver.value)]!.length+' / 5 waypoints';
  }
  function list(){const el=get('custom-play-list');el.replaceChildren();for(const [i,p] of plays.entries()){
    const row=document.createElement('div');row.className='custom-play-row';const label=document.createElement('b');label.textContent=p.name+' · '+p.kind;const editBtn=document.createElement('button');editBtn.type='button';editBtn.className='outline';editBtn.textContent='Edit';editBtn.addEventListener('click',()=>fill(p,i));const del=document.createElement('button');del.type='button';del.className='outline';del.textContent='Delete';del.addEventListener('click',()=>{const next=plays.filter((_,n)=>n!==i);if(!saveCustomPlays(next)){status('Could not save.');return;}plays=next;fill();list();status('Play removed from future games.');});row.append(label,editBtn,del);el.append(row);
    }if(!plays.length)el.textContent='No custom plays yet.';get('custom-play-limit').textContent=plays.length+' / '+MAX_CUSTOM_PLAYS+' saved plays';}
  function fill(p?:Play,i=-1){edit=i;name.value=p?.name??'';kind.value=p?.kind??'pass';runner.value=String(p?.runner??2);receiver.value='0';preset.value='Go';draft=p?.routes.map(r=>r.map(q=>({...q})))??ROUTE_LANES.map((_,n)=>presetRoute('Go',n));get('custom-runner-label').hidden=kind.value!=='run';field();}
  function route(){return draft[Number(receiver.value)]!;}
  get('play-editor-nav').addEventListener('click',()=>{onOpen();plays=loadCustomPlays();fill();list();status('');dialog.showModal();});
  get('custom-play-close').addEventListener('click',()=>dialog.close());
  get('custom-play-new').addEventListener('click',()=>{fill();status('');});
  kind.addEventListener('change',()=>get('custom-runner-label').hidden=kind.value!=='run');receiver.addEventListener('change',field);
  get('custom-route-apply').addEventListener('click',()=>{draft[Number(receiver.value)]=presetRoute(preset.value as typeof ROUTE_PRESETS[number],Number(receiver.value));field();});
  get('custom-route-clear').addEventListener('click',()=>{draft[Number(receiver.value)]=[];field();});
  get('custom-route-undo').addEventListener('click',()=>{route().pop();field();});
  diagram.addEventListener('pointerdown',e=>{if(route().length>=5){status('Maximum five waypoints. Undo or clear the route first.');return;}const point=diagram.createSVGPoint();point.x=e.clientX;point.y=e.clientY;const ctm=diagram.getScreenCTM();if(!ctm)return;const target=point.matrixTransform(ctm.inverse());if(target.x<0||target.x>27||target.y<0||target.y>28)return;route().push({x:Math.round(Math.max(1,Math.min(26,target.x))),y:Math.round(Math.max(2,Math.min(26,target.y)))});field();});
  get('custom-play-save').addEventListener('click',()=>{const p=validateCustomPlay({name:name.value,kind:kind.value,runner:Number(runner.value),routes:draft});if(!p){status('Enter a play name and at least one waypoint for every receiver.');return;}if(edit<0&&plays.length>=MAX_CUSTOM_PLAYS){status('Delete a custom play before adding another.');return;}const next=[...plays];if(edit<0)next.push(p);else next[edit]=p;if(!saveCustomPlays(next)){status('Could not save this play in browser storage.');return;}plays=next;fill();list();status('Saved! Start a new solo game or Practice to call your custom play.');});
  // Storage is local to this browser; no untrusted strings go into HTML.
  dialog.dataset.storageKey=CUSTOM_PLAYS_KEY;
}
