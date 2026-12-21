import type Phaser from 'phaser';
import { project } from './projection';
import type { Outcome, Phase, Point } from './simulation';

export type SidelineScene = {
  length: number;
  width: number;
  homeColor: number;
  awayColor: number;
  /** Line of scrimmage and ball X in display-field yards (already mirrored). */
  spot: number;
  ballX: number;
  phase: Phase;
  outcome?: Outcome;
  returnTouchdown?: boolean;
  /** Actual team benefiting from the result, where known. */
  celebrating?: 'home'|'away';
  time: number;
  /** Crowd energy normalized to 0..1. */
  excited: number;
};
type Signal = 'observe' | 'run' | 'touchdown' | 'incomplete' | 'flag' | 'safety' | 'pause' | 'celebrate' | 'coach' | 'rest';
export type SidelineFigure = Point & {kind:'official'|'reserve'|'coach';signal:Signal;home:boolean;index:number;step:number};
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
const palette=[0xb97c56,0xe8ae7f,0x744834,0xc99161,0x9b694d];
const mix=(color:number,multiplier:number)=>[
  (color>>16)&255,(color>>8)&255,color&255
].reduce((value,c)=>(value<<8)+clamp(Math.round(c*multiplier),0,255),0);

function ruling(state:SidelineScene):Signal {
  if(state.phase==='result' || state.phase==='conversion'){
    if(state.returnTouchdown || state.outcome==='touchdown') return 'touchdown';
    if(state.outcome==='penalty')return 'flag';
    if(state.outcome==='incomplete'||state.outcome==='defended')return 'incomplete';
    if(state.outcome==='safety')return 'safety';
    return 'pause';
  }
  return state.phase==='live'||state.phase==='flight'?'run':'observe';
}

/** Deterministic cosmetic geometry only. Every figure stands outside the legal playing
 * surface: coaches and officials cannot interfere with passes, clicks or collisions. */
export function sidelineFigures(state:SidelineScene):SidelineFigure[] {
  const {length:L,width:W,time}=state;
  const figures:SidelineFigure[]=[];
  const signal=ruling(state);
  const active=signal==='run';
  const line=clamp(state.spot,0,L);
  const ball=clamp(state.ballX,0,L);
  const dead=signal!=='observe'&&signal!=='run';
  // One official follows the line of scrimmage, the other follows the live spot.
  figures.push({kind:'official',x:line,y:-1.05,signal,home:false,index:0,step:active?Math.sin(time*.012):0});
  figures.push({kind:'official',x:active||dead?ball:clamp(line+10,0,L),y:W+1.05,signal,home:true,index:1,step:active?Math.sin(time*.012+Math.PI):0});
  const lively=clamp(state.excited,0,1);
  for(const home of [true,false]){
    const start=L*(home?.31:.69);
    const rail=home?W+2.8:-2.8;
    const big=state.returnTouchdown||state.outcome==='touchdown'||state.outcome==='interception'||state.outcome==='safety';
    const cheer=dead&&(big?(state.celebrating===undefined||state.celebrating===(home?'home':'away')):lively>.78);
    for(let i=0;i<5;i++){
      const pulse=Math.sin(time*(.005+lively*.002)+i*.8+(home?0:1));
      figures.push({kind:'reserve',x:clamp(start+(i-2)*1.7,1,L-1),y:rail+(i%2===0?.1:-.1),
        signal:cheer?'celebrate':(i===4?'rest':'observe'),home,index:i+2,step:cheer?Math.max(0,pulse):pulse*.16});
    }
    // The coach paces near the team area, holding a clipboard or signaling instructions.
    figures.push({kind:'coach',x:clamp(start+6.3+Math.sin(time*.002+(home?0:1.5))*1.1,1,L-1),
      y:home?W+2:-2,signal:state.phase==='strategy'?'coach':cheer?'celebrate':'coach',home,index:7,step:Math.sin(time*.008)*.6});
  }
  return figures;
}

type G = Pick<Phaser.GameObjects.Graphics,'clear'|'fillStyle'|'fillRect'|'fillEllipse'|'fillPoints'|'lineStyle'|'lineBetween'>;
function yardStrip(g:G,x1:number,x2:number,y1:number,y2:number,color:number,alpha=1){
  g.fillStyle(color,alpha);g.fillPoints([project({x:x1,y:y1}),project({x:x2,y:y1}),project({x:x2,y:y2}),project({x:x1,y:y2})],true);
}
function bench(g:G,x:number,y:number){
  const p=project({x,y});
  yardStrip(g,x-4.8,x+4.3,y-.28,y+.28,0x182938,.8);
  yardStrip(g,x-4.8,x+4.3,y-.36,y+.22,0x929ea3);
  yardStrip(g,x-4.8,x+4.3,y-.36,y-.17,0xdde6e5,.9);
  g.fillStyle(0x31444b);g.fillRect(Math.round(p.x)-3,Math.round(p.y)-8,6,9);
}
function equipment(g:G,x:number,y:number,teamColor:number){
  const p=project({x,y}),a=Math.round(p.x),b=Math.round(p.y);
  g.fillStyle(0x192932,.6);g.fillEllipse(a,b,22,8);
  g.fillStyle(0xd9e9f4);g.fillRect(a-11,b-19,14,17);
  g.fillStyle(0x53a7dc);g.fillRect(a-10,b-15,12,6);g.fillStyle(0xf4f8e8);g.fillRect(a-12,b-20,16,5);
  g.fillStyle(teamColor);g.fillRect(a+7,b-12,12,10);
  g.fillStyle(0xf4d785);g.fillRect(a+10,b-14,6,3);
  g.fillStyle(0x1b2630);g.fillRect(a+10,b-2,3,2);g.fillRect(a+15,b-2,3,2);
}

function person(g:G,fig:SidelineFigure,c:number){
  const at=project(fig),x=Math.round(at.x),baseline=Math.round(at.y);
  const isOfficial=fig.kind==='official',isCoach=fig.kind==='coach';
  const cheering=fig.signal==='celebrate';
  const sitting=fig.signal==='rest';
  const jump=cheering?Math.round(Math.max(0,fig.step)*5):0;
  const y=baseline-jump+(sitting?5:0);
  const skin=palette[fig.index%palette.length]!;
  const outline=0x19252c;
  const shirt=isOfficial?0xe9eee8:isCoach?mix(c,.7):c;
  const shoes=isOfficial?0x1e2a34:0x25313b;
  const stride=fig.signal==='run'||isCoach?Math.round(fig.step*4):0;
  const rect=(color:number,dx:number,dy:number,w:number,h:number,alpha=1)=>{g.fillStyle(color,alpha);g.fillRect(x+dx,y+dy,w,h);};
  g.fillStyle(0x15242d,.48);g.fillEllipse(x,baseline+1,24,9);
  // Pixel-art side figures are intentionally smaller than the ten playable athletes.
  rect(outline,-7,-14,15,13);
  rect(shoes,-6,-10,5,9+stride);rect(shoes,2,-10,5,9-stride);
  rect(0xe7e8df,-7,-2+stride,7,3);rect(0xe7e8df,1,-2-stride,8,3);
  rect(outline,-10,-32,20,20);rect(shirt,-8,-30,16,15);rect(mix(shirt,1.2),-8,-30,4,13);
  if(isOfficial){
    for(let i=-8;i<8;i+=5)rect(0x28313b,i,-30,3,15);
    rect(0xf3f4e8,-7,-31,14,2);rect(0x20262d,-7,-16,14,2);
  }else{
    rect(0xf4f1d5,-3,-28,6,6);
    if(!isCoach){rect(0xffdb4f,-10,-14,3,8);rect(0xffdb4f,8,-14,3,8);}
  }
  // Gesture arms (ruling signals are readable even when the camera is zoomed out).
  let left={x:-14,y:-25,w:5,h:12},right={x:9,y:-25,w:5,h:12};
  if(fig.signal==='touchdown'||cheering){left={x:-12,y:-45,w:5,h:20};right={x:8,y:-45,w:5,h:20};}
  else if(fig.signal==='safety'){left={x:-9,y:-48,w:5,h:20};right={x:4,y:-48,w:5,h:20};rect(skin,-6,-48,12,5);}
  else if(fig.signal==='incomplete'){left={x:-22,y:-27,w:13,h:5};right={x:9,y:-27,w:13,h:5};}
  else if(fig.signal==='flag'){right={x:9,y:-43,w:5,h:18};}
  else if(fig.signal==='coach'){right={x:8,y:-30,w:12,h:5};}
  else if(fig.signal==='run'){left.y+=stride;right.y-=stride;}
  for(const a of [left,right]){
    rect(outline,a.x-1,a.y-1,a.w+2,a.h+2);rect(shirt,a.x,a.y,a.w,a.h);
    const vertical=a.h>a.w;const raised=a.y<-35;
    rect(skin,vertical?a.x:a.x<0?a.x:a.x+a.w-4,vertical?(raised?a.y:a.y+a.h-4):a.y,vertical?a.w:4,vertical?4:a.h);
  }
  if(fig.signal==='flag'){rect(0x45371d,13,-46,14,11);rect(0xffd943,14,-45,12,9);rect(0xffefac,15,-44,5,3);}
  if(isCoach){rect(0x62452d,-15,-23,9,12);rect(0xe8e5c7,-14,-22,7,9);rect(0x8f9d99,-13,-20,5,1);}
  // Head, face, caps.
  rect(outline,-7,-45,14,15);rect(skin,-5,-43,10,11);rect(mix(skin,1.15),-5,-43,3,8);
  rect(0x172127,-3,-39,2,2);rect(0x172127,2,-39,2,2);
  const cap=isOfficial?0x202a32:isCoach?0x26333f:0x433630;
  rect(cap,-7,-47,14,5);rect(cap,-8,-43,16,2);
  if(isOfficial)rect(0xe7ebe2,-1,-47,3,4);
}

/** Draw a bench area, water/kit, coaching staff, substitutes and two moving striped
 * officials. No graphics or scene state is retained; simply reuse one Graphics object. */
export function drawMatchSidelines(g:G,state:SidelineScene):void{
  g.clear();
  const {length:L,width:W}=state;
  for(const home of [true,false]){
    const start=L*(home?.31:.69),rail=home?W+3.2:-3.2,color=home?state.homeColor:state.awayColor;
    yardStrip(g,start-6,start+8.5,home?W+1.6:-3.5,home?W+3.5:-1.6,0x28443c,.8);
    yardStrip(g,start-6,start+8.5,home?W+1.5:-1.7,home?W+1.65:-1.55,color,.9);
    bench(g,start,rail);
    equipment(g,start-5.4,rail,color);
  }
  // Pitch-space Y is transformed by the same diamond projection as all field actors.
  for(const f of sidelineFigures(state).sort((a,b)=>project(a).y-project(b).y)){person(g,f,f.home?state.homeColor:state.awayColor);}
}
