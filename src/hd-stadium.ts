import type Phaser from 'phaser';
import type { ClubDesign } from './customization';
import { project } from './projection';
import type { Stadium, StadiumStyle } from './stadiums';

type Graphics = Phaser.GameObjects.Graphics;
export interface HdStadiumOptions {
  length: number;
  width: number;
  /** Use the current venue palette, including the night-adjusted colors. */
  stadium: Stadium;
  design: ClubDesign;
  night: boolean;
}
export interface HdStadiumState {
  time: number;
  homeScore: number;
  awayScore: number;
  clock: string;
  quarter: number | string;
  excited: number;
  homeAbbr?: string;
  awayAbbr?: string;
  /** The mascot stays outside the boundary, near the visible part of the field. */
  focusYard?: number;
}

const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n));
const tint=(c:number,k:number)=>[16,8,0].reduce((out,s)=>out|(clamp(Math.round((c>>s&255)+(k>=0?(255-(c>>s&255))*k:(c>>s&255)*k)),0,255)<<s),0);
const hex=(v:string)=>parseInt(v.slice(1),16);
export function venueSeed(name:string) {
  let h=2166136261;
  for(const c of name){h=Math.imul(h^c.charCodeAt(0),16777619);}
  return h>>>0;
}
function random(seed:number) {
  return ()=>{seed=(seed+0x6d2b79f5)|0;let n=Math.imul(seed^seed>>>15,1|seed);n=n+Math.imul(n^n>>>7,61|n)^n;return ((n^n>>>14)>>>0)/4294967296;};
}
function quad(g:Graphics,x0:number,y0:number,x1:number,y1:number,color:number,alpha=1) {
  g.fillStyle(color,alpha);g.fillPoints([{x:x0,y:y0},{x:x1,y:y0},{x:x1,y:y1},{x:x0,y:y1}].map(project),true);
}
function line(g:Graphics,x0:number,y0:number,x1:number,y1:number,color:number,width=1,alpha=1) {
  const a=project({x:x0,y:y0}),b=project({x:x1,y:y1});g.lineStyle(width,color,alpha);g.lineBetween(a.x,a.y,b.x,b.y);
}
function screenLine(g:Graphics,x0:number,y0:number,x1:number,y1:number,color:number,width=1,alpha=1){
  g.lineStyle(width,color,alpha);g.lineBetween(x0,y0,x1,y1);
}
function rect(g:Graphics,x:number,y:number,w:number,h:number,color:number,a=1){
  g.fillStyle(color,a);g.fillRect(Math.round(x),Math.round(y),Math.max(1,Math.round(w)),Math.max(1,Math.round(h)));
}
function ellipse(g:Graphics,x:number,y:number,w:number,h:number,color:number,a=1){
  g.fillStyle(color,a);g.fillEllipse(x,y,w,h);
}
function triangle(g:Graphics,x0:number,y0:number,x1:number,y1:number,x2:number,y2:number,color:number,a=1){
  g.fillStyle(color,a);g.fillTriangle(x0,y0,x1,y1,x2,y2);
}

export type VenueFamily='glass'|'masonry'|'alpine'|'shore'|'forest'|'prairie'|'orbital'|'citadel'|'festival';
const families:Record<StadiumStyle,VenueFamily>={
  lakefront:'shore',brick:'masonry',skyline:'glass',prairie:'prairie',mountain:'alpine',
  coastal:'shore',ranch:'prairie',evergreen:'forest',space:'orbital',harbor:'shore',desert:'prairie',
  marina:'shore',timber:'forest',castle:'citadel',music:'festival',northern:'alpine',
  empire:'glass',foundry:'masonry',pacific:'shore',dome:'orbital',ridge:'alpine',longleaf:'forest',
  winter:'alpine',lantern:'festival'
};
export function venueIdentity(stadium:Stadium) {
  return {family:families[stadium.style],seed:venueSeed(stadium.name+'|'+stadium.mark+'|'+stadium.style)};
}
export interface TurfStripe {x:number;end:number;color:number}
/** Five-yard mowing bands preserve boundaries for any supported field size. */
export function turfStripes(length:number,colors:readonly [number,number]):TurfStripe[] {
  const stripes:TurfStripe[]=[];
  for(let x=0;x<length;x+=5)stripes.push({x,end:Math.min(length,x+5),color:colors[(x/5)%2 as 0|1]});
  return stripes;
}
/** Static layered, yard-projected mowing patterns with deterministic blades. */
export function drawHdTurf(g:Graphics,{length:L,width:W,stadium,night}:HdStadiumOptions) {
  const seed=venueIdentity(stadium).seed,rng=random(seed);
  for(const band of turfStripes(L,stadium.grass)){
    quad(g,band.x,0,band.end,W,band.color);
    // Small changes in mower angle create a believable woven turf texture.
    for(let y=0;y<W;y+=4.5)quad(g,band.x,y,band.end,Math.min(y+4.5,W),tint(band.color,(Math.floor(y/4.5)+band.x/5)%2?.045:-.025));
    quad(g,band.x,0,Math.min(band.end,band.x+.24),W,tint(band.color,-.08),.5);
    quad(g,Math.max(band.x,band.end-.20),0,band.end,W,tint(band.color,.14),.35);
  }
  // Edge wear, turf seam and a gentle highlight along each painted sideline.
  for(const y of [0,W-1]){
    quad(g,0,y,L,y+1,tint(stadium.grass[0],-.15),.45);
    line(g,0,y+.5,L,y+.5,tint(stadium.grass[1],.15),1,.55);
  }
  // Thousands of tiny, irregular tufts are generated once, not on the game loop.
  const count=Math.min(8000,Math.round(L*W*1.7));
  const blades=[tint(stadium.grass[0],-.42),tint(stadium.grass[1],.32),tint(stadium.grass[1],.14),tint(stadium.grass[0],-.19)];
  for(let i=0;i<count;i++){
    const x=.08+rng()*Math.max(0,L-.16),y=.08+rng()*Math.max(0,W-.16),p=project({x,y});
    const c=blades[i%blades.length]!;
    g.fillStyle(c,night?.32:.42);g.fillRect(Math.round(p.x),Math.round(p.y),1+Math.floor(rng()*3),1+(i%11===0?1:0));
  }
  // Subtle sideline directional marks; intentionally no extra gameplay lines.
  for(let x=2.5;x<L;x+=5){
    for(const y of [.68,W-.68]){
      const p=project({x,y}),a=project({x:x-.28,y:y-.25}),b=project({x:x-.28,y:y+.25});
      triangle(g,p.x,p.y,a.x,a.y,b.x,b.y,0xf4f7d9,.45);
    }
  }
}

/** Architecture sits outside the grandstands; spectator rows are drawn separately. */
export function drawHdVenue(g:Graphics,o:HdStadiumOptions) {
  const {length:L,width:W,stadium:s,design,night}=o,{family,seed}=venueIdentity(s),rng=random(seed);
  const wall=tint(s.wall,-.20),shade=tint(s.wall,-.50),roof=s.roof,trim=hex(design.trim),lamp=night?0xf7db8f:tint(roof,.25);
  const rear=-6-s.tiers*1.5;
  // Projected plazas, perimeter walkways, retaining walls and service doors.
  quad(g,-12,rear-4,L+12,rear+1,tint(s.track,-.38));
  quad(g,-10,rear-1.5,L+10,rear+.5,tint(s.wall,-.20));
  line(g,-10,rear-1.5,L+10,rear-1.5,roof,3,.95);
  line(g,-10,rear+.5,L+10,rear+.5,shade,3,.9);
  quad(g,-10,W+9.2,L+10,W+12,tint(s.track,-.42));
  line(g,-10,W+9.3,L+10,W+9.3,roof,2,.8);
  for(let x=-8;x<L+10;x+=7){
    const p=project({x,y:rear-2.8}),q=project({x:x+5.6,y:rear-2.8});
    // Individual balcony modules reflect the architecture, colors and club identity.
    const h=42+Math.floor(rng()*45)+(s.tiers-3)*5,bw=66+Math.floor(rng()*16);
    const bx=p.x-bw/2,base=p.y;
    if(family==='alpine'||family==='prairie'){
      // Layered mountain geometry, windmills and camp-style pavilions.
      if(family==='alpine'){
        triangle(g,bx-30,base+7,bx+bw/2,base-h-31,bx+bw+30,base+7,tint(wall,-.12));
        triangle(g,bx+bw/2-18,base-h+1,bx+bw/2,base-h-31,bx+bw/2+19,base-h+2,tint(roof,.2));
      }else{
        triangle(g,bx-20,base,bx+bw/2,base-h*.7,bx+bw+22,base,tint(s.track,-.20));
        if(s.style==='desert'){ellipse(g,bx+bw/2,base-h-6,32,32,0xebae72,.76);}
        if(s.style==='prairie'){
          const cx=bx+bw/2;screenLine(g,cx,base-h*.25,cx,base-h-16,roof,3);
          for(let i=0;i<3;i++){const a=(i/3)*Math.PI*2;rays(g,cx,base-h-15,a,17,tint(roof,.1));}
        }
      }
      rect(g,bx+9,base-24,bw-18,24,wall);triangle(g,bx,base-24,bx+bw/2,base-42,bx+bw,base-24,roof);
      for(let j=0;j<4;j++)rect(g,bx+15+j*(bw-25)/4,base-18,7,7,lamp,.8);
      if(s.style==='winter'||s.style==='northern')rect(g,bx+7,base-25,bw-14,3,0xe0ebea,.9);
    }else if(family==='forest'){
      for(let j=0;j<3;j++){
        const cx=bx+12+j*bw/3,th=h*.85+rng()*25;
        rect(g,cx-2,base-18,4,18,0x79583e);triangle(g,cx-16,base-11,cx,base-th,cx+16,base-11,tint(s.grass[0],-.5));
        triangle(g,cx-12,base-25,cx,base-th+2,cx+14,base-25,tint(s.grass[1],-.2));
      }
      rect(g,bx,base-16,bw,16,wall);rect(g,bx-2,base-19,bw+4,4,roof);
    }else if(family==='shore'){
      // Harbors: original masts, lighthouse, striped awnings and pier rails.
      rect(g,bx,base-26,bw,26,wall);rect(g,bx,base-29,bw,4,roof);
      if(s.style==='harbor'&&Math.floor((x+8)/7)%3===0){
        rect(g,bx+bw*.38,base-h-5,17,h+5,tint(roof,-.25));rect(g,bx+bw*.32,base-h-7,27,5,shade);rect(g,bx+bw*.40,base-h-18,15,11,lamp);
        triangle(g,bx+bw*.28,base-h-18,bx+bw*.50,base-h-30,bx+bw*.72,base-h-18,roof);
      }else if(s.style==='coastal'||s.style==='pacific'){
        const cx=bx+bw/2;screenLine(g,cx-6,base-27,cx,base-h,0xb49a74,5);
        for(let j=0;j<5;j++){
          const angle=Math.PI+(j/4)*Math.PI;
          const ex=cx+Math.cos(angle)*28,ey=base-h+Math.sin(angle)*12+6;
          screenLine(g,cx,base-h,ex,ey,tint(s.grass[1],-.15),5);
        }
      }else {
        screenLine(g,bx+bw/2,base-25,bx+bw/2,base-h-8,roof,2);
        triangle(g,bx+bw/2+2,base-29,bx+bw/2+2,base-h-4,bx+bw-6,base-29,tint(roof,.25),.95);
        triangle(g,bx+bw/2-3,base-29,bx+bw/2-3,base-h+10,bx+6,base-29,trim,.80);
      }
      for(let j=0;j<5;j++)rect(g,bx+6+j*(bw-12)/5,base-22,8,3,lamp,.75);
    }else if(family==='orbital'){
      // Futuristic capsule with ring trusses and bright windows.
      ellipse(g,bx+bw/2,base-h*.45,bw+18,h,shade);ellipse(g,bx+bw/2,base-h*.5,bw,h*.83,wall);
      ellipse(g,bx+bw/2,base-h*.68,bw*.72,h*.37,tint(roof,-.42));
      g.lineStyle(2,roof,.9);g.strokeEllipse(bx+bw/2,base-h*.48,bw+16,h*.41);
      for(let j=0;j<6;j++)rect(g,bx+7+j*(bw-13)/6,base-h*.43,5,3,j%2?trim:lamp,.96);
      rect(g,bx+6,base-8,bw-12,8,roof);
    }else if(family==='citadel'){
      // Stone towers have contrasting crenellations and dramatic arched windows.
      rect(g,bx,base-h,bw,h,wall);rect(g,bx+bw*.36,base-h-12,bw*.28,h+12,tint(wall,.1));
      for(let j=0;j<5;j++)rect(g,bx+j*bw/5,base-h-8,bw/10,8,roof);
      for(let j=0;j<3;j++){const x0=bx+11+j*bw*.29;ellipse(g,x0+4,base-31,8,14,shade);rect(g,x0,base-30,8,23,shade);}
    }else{
      // Glass towers, factory sheds and music pavilions with individually seeded windows.
      const bw2=bw*(.72+.24*rng()),h2=h*(.73+.35*rng());
      rect(g,bx+7,base-h2,bw2,h2,shade);
      rect(g,bx+3,base-h,bw2*.89,h,wall);
      rect(g,bx+3,base-h,bw2*.89,4,roof);
      rect(g,bx+3+bw2*.89-8,base-h+4,8,h-4,tint(wall,-.25));
      if(family==='masonry'){
        for(let j=0;j<5;j++)screenLine(g,bx+3,base-h+8+j*9,bx+3+bw2*.89,base-h+8+j*9,tint(roof,-.44),1,.4);
        if(s.style==='foundry'){rect(g,bx+bw*.62,base-h-18,12,h*.65,shade);rect(g,bx+bw*.59,base-h-21,18,4,roof);}
        else triangle(g,bx,base-h+1,bx+bw2*.45,base-h-15,bx+bw2*.96,base-h+1,roof);
      }
      for(let row=0;row<Math.floor(h/12)-1;row++)for(let col=0;col<Math.floor(bw2/15);col++){
        const active=rng()>(night?.44:.1);
        rect(g,bx+8+col*13,base-h+9+row*12,7,5,active?lamp:tint(wall,-.38),active?.83:.9);
      }
      if(family==='festival'){
        // Equalizer/light tower and pendant lanterns.
        for(let j=0;j<5;j++)rect(g,bx+bw2*.25+j*6,base-16-(5+j*3)%13,3,(5+j*3)%13+5,j%2?lamp:trim);
        ellipse(g,bx+bw2*.64,base-h+8,8,8,trim);
      }
      if(s.style==='empire'){screenLine(g,bx+bw2*.4,base-h,bx+bw2*.4,base-h-20,roof,2);ellipse(g,bx+bw2*.4,base-h-20,5,5,lamp);}
    }
    // Terrace beams and a little club-colored pennant on each module.
    screenLine(g,p.x-bw*.48,base+1,p.x+bw*.48,base+1,roof,3);
    screenLine(g,q.x,q.y-7,q.x,q.y+16,shade,3);
    const flagX=p.x+bw*.37,flagY=base-h*.44;
    screenLine(g,flagX,flagY,flagX,flagY+16,tint(roof,.12),1);
    triangle(g,flagX,flagY,flagX+11,flagY+4,flagX,flagY+8,trim,.9);
  }
  // Near-side entrance gates and concession bays, behind the spectators.
  for(let x=-3;x<L;x+=12){
    const p=project({x,y:W+11});
    rect(g,p.x-23,p.y-20,46,20,wall);rect(g,p.x-26,p.y-23,52,5,roof);
    for(let j=0;j<4;j++)rect(g,p.x-17+j*10,p.y-14,6,6,j%2===0?lamp:shade,.9);
  }
}
function rays(g:Graphics,x:number,y:number,angle:number,length:number,color:number){
  screenLine(g,x,y,x+Math.cos(angle)*length,y+Math.sin(angle)*length,color,3,.9);
}

export type MascotKind='bird'|'bear'|'canine'|'shark'|'horse'|'hero'|'robot'|'element'|'bison';
/** Use recognizable original costume silhouettes; custom names select nearby mascot styles. */
export function mascotKind(name:string,style:StadiumStyle):MascotKind{
  const n=name.toLowerCase();
  if(/hawk|falcon|bird|glider|roadrunner/.test(n))return 'bird';
  if(/grizzly|grizzlies|bear/.test(n))return 'bear';
  if(/wolf|wolves|fox/.test(n))return 'canine';
  if(/shark|tide|trident|harpoon/.test(n))return 'shark';
  if(/stallion|outlaw/.test(n))return 'horse';
  if(/bison|bighorn|buffalo/.test(n))return 'bison';
  if(/forge|motor|robot|railer/.test(n))return 'robot';
  if(/storm|twister|cyclone|bolt|comet|orbit|meteor|frost|blizzard|cinder|gold|peak|summit|beacon/.test(n))return 'element';
  if(families[style]==='orbital')return 'robot';
  if(families[style]==='forest')return 'bear';
  return 'hero';
}
export interface BoardPosition {x:number;y:number}
export function boardPositions(length:number,tiers:number):BoardPosition[]{
  const count=Math.max(2,Math.ceil(length/23));
  return Array.from({length:count},(_,i)=>{
    const p=project({x:5+(length-10)*(i/(count-1)),y:-6-tiers*1.5});
    return {x:p.x,y:p.y-46};
  });
}
export function boardView(state:HdStadiumState){
  const abbr=(v:string|undefined,fallback:string)=>(v||fallback).slice(0,4).toUpperCase();
  const score=(v:number)=>String(Math.max(0,Math.floor(v))).padStart(2,'0');
  const q=state.quarter===5||state.quarter==='OT'?'OT':typeof state.quarter==='number'?'Q'+state.quarter:state.quarter;
  return {score:abbr(state.homeAbbr,'HOME')+' '+score(state.homeScore)+'  ·  '+score(state.awayScore)+' '+abbr(state.awayAbbr,'AWAY'),clock:q+'   '+state.clock,excited:clamp(state.excited,0,1)};
}
function drawBoard(g:Graphics,p:BoardPosition,o:HdStadiumOptions,st:HdStadiumState,index:number){
  const {x,y}=p,v=o.stadium,accent=hex(o.design.trim),color=hex(o.design.color),hype=clamp(st.excited,0,1),pulse=Math.floor(st.time/180);
  // Layered frame, truss, recess, lens and LED matrix with scrolling LED border.
  rect(g,x-44,y+18,7,30,tint(v.wall,-.38));rect(g,x+37,y+18,7,30,tint(v.wall,-.38));
  screenLine(g,x-40,y+44,x+40,y+20,v.roof,2,.68);screenLine(g,x+40,y+44,x-40,y+20,v.roof,2,.68);
  rect(g,x-93,y-35,186,61,0x0e1b29,.94);rect(g,x-90,y-32,180,55,v.roof);rect(g,x-87,y-29,174,49,tint(v.wall,-.40));
  rect(g,x-84,y-26,168,43,0x102737);rect(g,x-82,y-24,164,12,tint(color,-.40),.88);
  for(let i=0;i<27;i++){
    const c=(i+pulse+index*3)%8<3?accent:tint(accent,-.65);
    rect(g,x-78+i*6,y-31,3,2,c,.9);rect(g,x-78+i*6,y+18,3,2,c,.9);
  }
  // Ribbon cheering meters illuminate more segments as the home crowd warms up.
  for(let i=0;i<13;i++){
    const active=i/13<hype;
    rect(g,x-75+i*12,y+9,9,3,active?(i<8?0x69d8b1:accent):0x253f4d,active?.95:.7);
  }
  if(o.night)rect(g,x-91,y-34,182,1,0xe8f5ff,.75);
}
function drawMascot(g:Graphics,o:HdStadiumOptions,st:HdStadiumState,x:number,y:number){
  const t=st.time/1000,h=clamp(st.excited,0,1),kind=mascotKind(o.design.name,o.stadium.style),color=hex(o.design.color),trim=hex(o.design.trim);
  const dark=0x172831,skin=kind==='bird'?tint(trim,-.2):kind==='canine'?0xc87e42:kind==='bear'?0x9a6849:kind==='horse'?0xa16c48:kind==='bison'?0x886648:kind==='shark'?0x6fabb5:kind==='robot'?0xadb6bb:kind==='element'?trim:0xebc799;
  const bounce=Math.round((.5+.5*Math.sin(t*(3+h*6)))*(3+8*h));
  const px=x,py=y-bounce;
  ellipse(g,px,y+1,37,11,0x0b1f26,.46);
  // Shoes, suit legs, tailored jersey and costume head.
  const step=Math.sin(t*7)*3;
  rect(g,px-12,py-12,9,10,dark);rect(g,px+3,py-12,9,10,dark);
  rect(g,px-14+step,py-5,13,5,trim);rect(g,px+2-step,py-5,13,5,trim);
  ellipse(g,px,py-24,29,27,dark);ellipse(g,px,py-24,25,24,color);rect(g,px-10,py-15,20,4,tint(color,-.5));
  rect(g,px-3,py-30,6,9,trim);
  const arm=Math.sin(t*(4+h*4)),armEnd=py-18-h*28,spread=18+4*arm;
  screenLine(g,px-9,py-28,px-spread,armEnd-5*arm,dark,8);
  screenLine(g,px+9,py-28,px+spread,armEnd+5*arm,dark,8);
  ellipse(g,px-spread,armEnd-5*arm,8,9,skin);ellipse(g,px+spread,armEnd+5*arm,8,9,skin);
  const hy=py-46;
  ellipse(g,px,hy,33,30,dark);ellipse(g,px,hy,29,26,skin);
  if(kind==='bird'){
    triangle(g,px-12,hy-8,px-17,hy-25,px+3,hy-13,trim);
    triangle(g,px+1,hy-9,px+12,hy-24,px+16,hy-5,tint(skin,-.27));
    triangle(g,px-7,hy+1,px+11,hy+1,px+2,hy+12,0xf2b64c);
  }else if(kind==='bear'||kind==='canine'||kind==='horse'||kind==='bison'){
    if(kind==='canine'||kind==='horse'){
      triangle(g,px-14,hy-7,px-13,hy-25,px-3,hy-9,dark);triangle(g,px+14,hy-7,px+13,hy-25,px+3,hy-9,dark);
      triangle(g,px-12,hy-9,px-11,hy-21,px-5,hy-10,skin);triangle(g,px+12,hy-9,px+11,hy-21,px+5,hy-10,skin);
    }else{
      ellipse(g,px-12,hy-11,10,11,dark);ellipse(g,px+12,hy-11,10,11,dark);ellipse(g,px-12,hy-12,6,7,skin);ellipse(g,px+12,hy-12,6,7,skin);
      if(kind==='bison'){triangle(g,px-8,hy-12,px-22,hy-20,px-14,hy-7,0xe5d7b9);triangle(g,px+8,hy-12,px+22,hy-20,px+14,hy-7,0xe5d7b9);}
    }
    ellipse(g,px,hy+6,16,12,tint(skin,.35));ellipse(g,px,hy+3,6,4,dark);
  }else if(kind==='shark'){
    triangle(g,px-6,hy-10,px-1,hy-29,px+13,hy-9,dark);triangle(g,px-4,hy-10,px,hy-25,px+9,hy-10,skin);
    ellipse(g,px,hy+4,26,13,0xdde8d9);rect(g,px-9,hy+5,18,4,dark);for(let i=0;i<5;i++)triangle(g,px-8+i*4,hy+5,px-6+i*4,hy+9,px-4+i*4,hy+5,0xffffff);
  }else if(kind==='robot'){
    rect(g,px-16,hy-11,32,24,dark);rect(g,px-13,hy-9,26,19,skin);rect(g,px-11,hy-4,22,10,0x203b4b);
    screenLine(g,px,hy-11,px,hy-20,skin,3);ellipse(g,px,hy-20,6,6,trim);
  }else if(kind==='element'){
    // Shared lightning/star theme with team-specific palette.
    for(let j=0;j<7;j++){
      const a=(j/7)*Math.PI*2;triangle(g,px+Math.cos(a-.28)*11,hy+Math.sin(a-.28)*11,px+Math.cos(a)*23,hy+Math.sin(a)*23,px+Math.cos(a+.28)*11,hy+Math.sin(a+.28)*11,trim);
    }
  }else{
    rect(g,px-15,hy-11,30,7,color);rect(g,px-8,hy-15,16,5,trim);rect(g,px-12,hy+1,24,4,color,.85);
  }
  // Friendly eyes and grin; animated pom-pom or club pennant above one arm.
  rect(g,px-9,hy-5,6,5,kind==='robot'?0x90edcf:0xebf2da);rect(g,px+3,hy-5,6,5,kind==='robot'?0x90edcf:0xebf2da);
  rect(g,px-6,hy-4,2,3,dark);rect(g,px+5,hy-4,2,3,dark);
  if(kind!=='shark')rect(g,px-5,hy+7,10,2,dark);
  if(h>.22){
    const fx=px+spread+2,fy=armEnd+5*arm;
    screenLine(g,fx,fy,fx,fy-17,dark,2);
    triangle(g,fx,fy-17,fx+16,fy-13+arm*2,fx,fy-7,color);
    triangle(g,fx+2,fy-15,fx+9,fy-12+arm,fx+2,fy-10,trim);
  }
}

/** One cached graphics layer + text labels, rebuilt only when stadium changes. */
export class HdStadiumLive {
  private g:Graphics;
  private labels:{score:Phaser.GameObjects.Text;clock:Phaser.GameObjects.Text}[]=[];
  private positions:BoardPosition[]=[];
  private signature='';
  private lastTime=-Infinity;
  private mascotX:number|undefined;
  constructor(private scene:Phaser.Scene){
    this.g=scene.add.graphics().setDepth(-1.35);
  }
  draw(o:HdStadiumOptions,state:HdStadiumState) {
    const sig=JSON.stringify([o.length,o.width,o.stadium.name,o.stadium.style,o.stadium.tiers,o.design.color,o.design.trim,o.night,o.design.name]);
    const changed=sig!==this.signature;
    if(changed){
      this.signature=sig;this.labels.forEach(t=>{t.score.destroy();t.clock.destroy();});
      this.positions=boardPositions(o.length,o.stadium.tiers);
      this.labels=this.positions.map(({x,y})=>{
        const style={fontFamily:'monospace',fontStyle:'bold',color:'#ecf9dc'};
        return {
          score:this.scene.add.text(x,y-11,'',{...style,fontSize:'13px'}).setOrigin(.5).setDepth(-1.30),
          clock:this.scene.add.text(x,y+2,'',{...style,fontSize:'10px',color:'#c7e5f0'}).setOrigin(.5).setDepth(-1.30)
        };
      });
      this.mascotX=undefined;
    }
    if(!changed&&state.time-this.lastTime<85&&state.time>=this.lastTime)return;
    const view=boardView(state);
    const elapsed=clamp(state.time-this.lastTime,0,500);
    this.lastTime=state.time;this.g.clear();
    this.positions.forEach((p,i)=>{
      drawBoard(this.g,p,o,state,i);
      const label=this.labels[i]!;
      label.score.setText(view.score);label.clock.setText(view.clock);
    });
    const target=clamp((state.focusYard??o.length/2)+10,0,o.length-1)+Math.sin(state.time/1300)*1.1;
    this.mascotX=this.mascotX===undefined?target:this.mascotX+(target-this.mascotX)*(1-Math.exp(-elapsed/450));
    const p=project({x:this.mascotX,y:o.width+2.8});
    drawMascot(this.g,o,state,p.x,p.y);
  }
  clear(){
    this.g.clear();
    this.labels.forEach(t=>{t.score.setVisible(false);t.clock.setVisible(false);});
    this.signature='';this.lastTime=-Infinity;
  }
  dispose(){this.g.destroy();this.labels.forEach(t=>{t.score.destroy();t.clock.destroy();});this.labels=[];}
}
