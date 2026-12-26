/**
 * Retro Flag's original 96×96 pixel athletes. Native sub-cell geometry keeps
 * the proven 64-world-unit body footprint as source detail increases.
 * Sprites are rasterized once into indexed-color-like pixel buffers and cached
 * as nearest-filtered Phaser textures, not re-painted by Graphics each frame.
 */
import type Phaser from 'phaser';
import { jerseyDigitPixels } from './pixel-art';

export const ATHLETE_SIZE = 96;
export const ATHLETE_WORLD_SIZE=64;
const PIXELS_PER_UNIT=ATHLETE_SIZE/ATHLETE_WORLD_SIZE;
export const ATHLETE_ORIGIN = { x: .5, y: 59 / ATHLETE_WORLD_SIZE } as const;
// A larger source bitmap is not a larger receiver hitbox, camera subject or flag belt.
export const athleteRenderScale=(worldScale:number)=>worldScale*ATHLETE_WORLD_SIZE/ATHLETE_SIZE;
export const ATHLETE_TEXTURE_LIMIT=512;
export const ATHLETE_DIRECTIONS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;
export type AthleteFacing = typeof ATHLETE_DIRECTIONS[number];
export type AthleteThrowStyle='bullet'|'touch'|'lob';
export type AthletePose = 'idle' | 'run' | 'snap' | 'throw' | 'catch' | 'pull' | 'dive' | 'tired' | 'celebrate';
type Color = number | string;
type XY = {x:number; y:number};
type Pair = [number,number];
export interface AthleteAppearance {
  /** Stable roster identity, for persistent facial features and build. */
  identity: string;
  number: number | string;
  color: Color;
  trim: Color;
  flagColor: Color;
}
export interface AthleteDraw extends AthleteAppearance {
  /** Unique on-field slot, including team; reused across frames. */
  key: string;
  /** Projected turf foot location (same as gameplay ring location). */
  x: number;
  y: number;
  time: number;
  pose: AthletePose;
  throwStyle?:AthleteThrowStyle;
  /** Local visual action progress. When supplied, gestures play once instead of looping. */
  poseProgress?: number;
  /** Projected screen delta; otherwise inferred from prior foot coordinates. */
  motion?: XY;
  facing?: AthleteFacing;
  /** Backward or discontinuous replay timestamps will not be used for heading. */
  replay?: boolean;
  scale?: number;
  depth?: number;
}

const outline = 0x1b2028;
const rgb = (color:Color):number => typeof color==='number' ? color & 0xffffff :
  (Number.parseInt(color.replace(/^#/,'').replace(/^0x/i,''),16)||0)&0xffffff;
const shade=(c:number,f:number)=>[16,8,0].reduce((n,s)=>n|(Math.round(Math.max(0,Math.min(255,((c>>s)&255)*f)))<<s),0);
const tint=(c:number,f:number)=>[16,8,0].reduce((n,s)=>n|(Math.round(((c>>s)&255)+(255-((c>>s)&255))*f)<<s),0);
const hash=(s:string)=>{let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return h>>>0;};
export function athleteFacing(x:number,y:number,fallback:AthleteFacing='SE'):AthleteFacing{
  if(!Number.isFinite(x)||!Number.isFinite(y)||Math.hypot(x,y)<.15)return fallback;
  return ATHLETE_DIRECTIONS[(Math.round(Math.atan2(x,-y)*4/Math.PI)+8)%8]!;
}
const velocities:Record<AthleteFacing,Pair>={N:[0,-1],NE:[.72,-.72],E:[1,0],SE:[.72,.72],S:[0,1],SW:[-.72,.72],W:[-1,0],NW:[-.72,-.72]};
const skinColors=[0x73442e,0xa66642,0xe0a36e,0xf2c496,0xbc865e,0x8d573a,0xedb685];
const hairColors=[0x37282a,0x5e3e2b,0x83512e,0x392a24,0xb18a4e,0x24272b,0xb86b3e];
const cloth=0x40515d;
const cleats=0xf3e8cb;
export const ATHLETE_POSE_FRAMES:Readonly<Record<AthletePose,{count:number;period:number}>>={
  idle:{count:6,period:180},run:{count:12,period:54},snap:{count:8,period:70},throw:{count:8,period:45},
  catch:{count:8,period:60},pull:{count:8,period:62},dive:{count:8,period:80},tired:{count:6,period:145},celebrate:{count:10,period:82}
};
export const MAX_ATHLETE_SCALE=1.28;
/** Relative camera zoom, not physical framebuffer resolution. Keep athletes
 * modestly larger in deep-route/wide shots without crowding the field. */
export const athleteScale=(zoom:number)=>Math.max(1.08,Math.min(MAX_ATHLETE_SCALE,1.08+(.95-zoom)*.42));
export function athleteFrame(pose:AthletePose,time:number,progress?:number){
  const {count,period}=ATHLETE_POSE_FRAMES[pose];
  if(progress!==undefined&&Number.isFinite(progress)&&['snap','throw','catch','pull','dive'].includes(pose)){
    return Math.min(count-1,Math.max(0,Math.floor(progress*count)));
  }
  return ((Math.floor(time/period)%count)+count)%count;
}
export const athletePoseFrame=athleteFrame;
/** Stable identity traits used by game sprites and the broadcast portrait. */
export function athleteTraits(identity:string){
  const h=hash(identity);
  return {hash:h,skin:skinColors[(h>>>4)%skinColors.length]!,hair:hairColors[(h>>>15)%hairColors.length]!,haircut:h%7,
    build:(h>>>22)%4,height:(h>>>12)%3,facialHair:(h>>>28)%3===0,
    sleeve:(['none','left','right','both'] as const)[(h>>>6)%4]!,
    wristTape:(h>>>21)%3!==0,eyeBlack:(h>>>24)%5===0,sportGlasses:(h>>>3)%9===0,
    tallSocks:(h>>>11)%3===0,cleatStyle:(h>>>19)%3,
    kneeTape:(h>>>7)%5===0};
}

class Raster {
  readonly data = new Uint8ClampedArray(ATHLETE_SIZE*ATHLETE_SIZE*4);
  /** Directly address source pixels, rather than scaling an existing 64px image. */
  private native(x:number,y:number,c:number){
    if(x<0||x>=ATHLETE_SIZE||y<0||y>=ATHLETE_SIZE)return;
    const i=(y*ATHLETE_SIZE+x)*4;
    this.data[i]=c>>16;this.data[i+1]=(c>>8)&255;this.data[i+2]=c&255;this.data[i+3]=255;
  }
  fine(x:number,y:number,c:number){this.native(Math.round(x*PIXELS_PER_UNIT),Math.round(y*PIXELS_PER_UNIT),c);}
  // Logical pixels keep jersey digits crisp. Fractional geometry is rasterized
  // independently at 96px, giving diagonals/shading contours real extra detail.
  px(x:number,y:number,c:number){this.rect(Math.round(x),Math.round(y),1,1,c);}
  rect(x:number,y:number,w:number,h:number,c:number){
    for(let j=Math.round(y*PIXELS_PER_UNIT);j<Math.round((y+h)*PIXELS_PER_UNIT);j++)
      for(let i=Math.round(x*PIXELS_PER_UNIT);i<Math.round((x+w)*PIXELS_PER_UNIT);i++)this.native(i,j,c);
  }
  ellipse(x:number,y:number,rx:number,ry:number,c:number){
    x*=PIXELS_PER_UNIT;y*=PIXELS_PER_UNIT;rx*=PIXELS_PER_UNIT;ry*=PIXELS_PER_UNIT;
    if(rx<=0||ry<=0)return;
    for(let j=Math.max(0,Math.floor(y-ry));j<=Math.min(ATHLETE_SIZE-1,Math.ceil(y+ry));j++)
      for(let i=Math.max(0,Math.floor(x-rx));i<=Math.min(ATHLETE_SIZE-1,Math.ceil(x+rx));i++)
        if(((i-x)/rx)**2+((j-y)/ry)**2<=1)this.native(i,j,c);
  }
  poly(p:Pair[],c:number){
    p=p.map(([x,y])=>[x*PIXELS_PER_UNIT,y*PIXELS_PER_UNIT]);
    const ymin=Math.max(0,Math.floor(Math.min(...p.map(v=>v[1]))));
    const ymax=Math.min(ATHLETE_SIZE-1,Math.ceil(Math.max(...p.map(v=>v[1]))));
    for(let y=ymin;y<=ymax;y++){
      const ints:number[]=[];
      for(let a=0,b=p.length-1;a<p.length;b=a++){
        const [ax,ay]=p[a]!,[bx,by]=p[b]!;
        if((ay>y)!==(by>y))ints.push(ax+(y-ay)*(bx-ax)/(by-ay));
      }
      ints.sort((a,b)=>a-b);
      for(let i=0;i+1<ints.length;i+=2)for(let x=Math.max(0,Math.ceil(ints[i]!));x<=Math.min(ATHLETE_SIZE-1,Math.floor(ints[i+1]!));x++)this.native(x,y,c);
    }
  }
  line(a:Pair,b:Pair,w:number,c:number){
    const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy);
    if(d<.01){this.ellipse(a[0],a[1],w/2,w/2,c);return;}
    const nx=dy/d*w/2,ny=-dx/d*w/2;
    this.poly([[a[0]+nx,a[1]+ny],[b[0]+nx,b[1]+ny],[b[0]-nx,b[1]-ny],[a[0]-nx,a[1]-ny]],c);
    this.ellipse(a[0],a[1],w/2,w/2,c);this.ellipse(b[0],b[1],w/2,w/2,c);
  }
}
/** Return the complete RGBA raster; deterministic, no DOM or Phaser needed. */
export function rasterAthlete(a:AthleteAppearance,facing:AthleteFacing,pose:AthletePose,frame:number,throwStyle:AthleteThrowStyle='touch'):Uint8ClampedArray {
  const count=ATHLETE_POSE_FRAMES[pose].count;
  frame=((Math.trunc(frame)%count)+count)%count;
  const r=new Raster(), traits=athleteTraits(a.identity),h=traits.hash,skin=traits.skin,hair=traits.hair;
  const skinShade=shade(skin,.70), skinHi=tint(skin,.23), skinHalf=shade(skin,.89);
  const jersey=rgb(a.color),jShade=shade(jersey,.66),jDeep=shade(jersey,.37),jHi=tint(jersey,.23),jGlint=tint(jersey,.46);
  const trim=rgb(a.trim),flag=rgb(a.flagColor);
  const [vx,vy]=velocities[facing],back=vy<-.1,profile=Math.abs(vx)>.9,diag=Math.abs(vx)>.1&&!profile;
  const run=pose==='run', snap=pose==='snap', throwPose=pose==='throw', catchPose=pose==='catch', dives=pose==='dive',pulls=pose==='pull'||dives, cheer=pose==='celebrate', tired=pose==='tired';
  const u=frame/Math.max(1,count-1),phase=frame/count*Math.PI*2;
  const reach=Math.sin(Math.PI*u);
  const stride=Math.sin(phase),cycle=Math.round(stride*3);
  const breathing=[0,1,1,0,-1,-1][frame%6]!;
  const leap=catchPose?Math.round(reach*5):0;
  const bob=run?Math.round(Math.sin(phase*2)*1.2):pose==='idle'?breathing:tired?3+breathing:snap?5+Math.round(reach*2):cheer?-Math.round(Math.sin(phase)**2*3):throwPose?(throwStyle==='bullet'?Math.round(reach*1.5):throwStyle==='lob'?-Math.round(reach*2):-Math.round(reach)):catchPose?-Math.round(reach*4):dives?3+Math.round(reach*8):Math.round(reach);
  const build=traits.build; // slim receiver / medium / muscular / stocky
  const chestW=(profile?7:diag?9:10)+build,waistW=chestW-(build===3?1:3);
  const heightOffset=(traits.height-1)*2;
  const hipY=39+bob+(snap?3:0)-(dives?Math.round(reach*4):0), shoulderY=24+bob-heightOffset;
  const center=32+(run?Math.round(vx*(2+Math.abs(stride))):snap?Math.round(vx*3):dives?Math.round(vx*(3+reach*7)):0);
  const faceX=center+Math.round(vx*(profile?2:3)), faceY=Math.max(12,15+bob-heightOffset+(tired?2:0));
  const farSide=vx<0?1:-1, nearSide=-farSide;
  const points=(...pairs:Pair[])=>pairs;
  const width=(profile?4:6)+(build===3?1:build===0?-.5:0);
  const pants=tint(cloth,(build%2)*.11),pantsShadow=shade(pants,.57),pantsHi=tint(pants,.29);

  // Legs in staggered perspective; shoes establish a stable field footprint.
  const leg=(s:number)=>{
    // Opposite leg cycles with a lifting recovery arc and a planted stance.
    const gait=phase+(s===farSide?Math.PI:0);
    const swing=run?Math.cos(gait)*3:0;
    const lift=run?Math.max(0,Math.round(Math.sin(gait)*6)):0;
    const plantedStep=throwPose&&s===nearSide?Math.round((throwStyle==='bullet'?4:throwStyle==='lob'?1:2)*reach):0;
    const footX=32+s*width+Math.round(vx*swing*3)+Math.round(vx*plantedStep)+(snap?s*4:0)+(cheer?s*(frame%3):0)-(dives?Math.round(vx*reach*8):0);
    const footY=58-lift-leap+(run?Math.min(0,-Math.round(vy*swing*2)):0)-(s===farSide&&diag?2:0)+(cheer?bob:0);
    const hip:Pair=[center+s*(waistW*.50),hipY-1];
    const knee:Pair=[32+s*(width+.5)+Math.round(vx*swing*2)+(snap?s*3:0),49-leap-(snap?4:0)-Math.abs(swing)-Math.round(lift/2)+(cheer?bob:0)];
    const ankle:Pair=[footX,footY-4];
    const thighWidth=build===0?6.5:build===3?8.5:7.5;
    r.line(hip,knee,thighWidth+2,outline);r.line(knee,ankle,7,outline);
    r.line(hip,knee,thighWidth,s===farSide?pantsShadow:pants);
    r.line([hip[0]-1,hip[1]+1],[knee[0]-1,knee[1]-1],2,s===farSide?pants:pantsHi);
    r.line([hip[0]+s*2,hip[1]+1],[knee[0]+s*2,knee[1]-1],1,shade(trim,s===farSide?.65:.9));
    r.line(knee,ankle,5,s===farSide?pantsShadow:pants);
    r.line([knee[0],knee[1]+1],[ankle[0],ankle[1]+1],3,s===farSide?shade(skin,.56):skinShade);
    if(traits.tallSocks){
      r.line([knee[0],knee[1]+2],[ankle[0],ankle[1]+1],4,s===farSide?shade(trim,.69):trim);
      r.line([knee[0],knee[1]+3],[knee[0],knee[1]+4],4,tint(trim,.52));
    }
    if(traits.kneeTape&&s===nearSide)r.line([knee[0]-2,knee[1]],[knee[0]+2,knee[1]+1],1.3,0xf4e9d4);
    r.line([ankle[0],ankle[1]-1],[ankle[0],ankle[1]+1],5,trim);
    const toe=footX+Math.round(vx*3);
    r.poly(points([footX-4,footY-5],[footX+3,footY-5],[toe+5,footY-2],[toe+5,footY+1],[toe-5,footY+1],[footX-5,footY-3]),outline);
    const boot=traits.cleatStyle===0?cleats:traits.cleatStyle===1?trim:tint(jersey,.22);
    r.poly(points([footX-3,footY-4],[footX+2,footY-4],[toe+4,footY-2],[toe+4,footY],[toe-4,footY],[footX-4,footY-2]),boot);
    r.rect(toe-3,footY-1,7,1,shade(boot,.66));r.rect(footX-2,footY-4,4,1,tint(boot,.75));
    for(let j=0;j<3;j++){r.fine(footX-1+j*.85,footY-2.7,0xfff8e6);r.fine(toe-2.5+j*2.4,footY+.75,outline);}
    r.px(toe-2,footY+1,outline);r.px(toe+2,footY+1,outline);
  };
  leg(farSide);leg(nearSide);

  const arm=(s:number)=>{
    const root:Pair=[center+s*(chestW-1),shoulderY+3];
    let elbow:Pair=[root[0]+s*3,root[1]+9], hand:Pair=[root[0]+s*2,root[1]+17];
    if(run){
      const armStride=-Math.cos(phase+(s===farSide?Math.PI:0))*3;
      elbow=[root[0]+s*3+Math.round(vx*armStride*2),root[1]+8-Math.max(0,armStride)];
      hand=[elbow[0]+Math.round(vx*armStride*2)-s*2,elbow[1]+(armStride>0?-4:5)+Math.round(Math.sin(phase)*2)];
    }else if(snap){
      elbow=[root[0]+s*(2+Math.round(reach*2)),root[1]+10];
      hand=[center+s*4+Math.round(vx*(5-u*5)),hipY+5-Math.round(u*7)];
    }else if(throwPose){
      // Wind-up → overhand release → follow-through, in the viewing direction.
      if(s===nearSide){
        // Bullet: planted quick shoulder-level release. Lob: higher arm and
        // pronounced upward arc. Touch stays a balanced overhand delivery.
        const sideReach=throwStyle==='bullet'?9:throwStyle==='lob'?4:7;
        const armLift=throwStyle==='bullet'?8:throwStyle==='lob'?16:13;
        const wristLift=throwStyle==='bullet'?5:throwStyle==='lob'?15:12;
        elbow=[root[0]+s*(3+Math.round(sideReach*reach))+Math.round(vx*4*u),root[1]+4-Math.round(reach*armLift)];
        hand=[elbow[0]+Math.round(vx*(u*(throwStyle==='bullet'?13:9)-2))+s*(2+Math.round(reach*2)),Math.max(4,elbow[1]+3-Math.round(reach*wristLift)+Math.round(u*5))];
      }else{elbow=[root[0]+Math.round(vx*(3+4*u)),root[1]+5+Math.round(u*2)];hand=[center+Math.round(vx*9),root[1]+5+Math.round(u*4)];}
    }else if(catchPose||pulls){
      const extension=Math.round(reach*(dives?10:6)),lift=catchPose?Math.round(reach*14):Math.round(reach*2);
      elbow=[root[0]+s*(3+extension/2),root[1]+5-lift];
      hand=[center+s*(5+extension)+Math.round(vx*(pulls?(dives?4:8)+extension:6+extension)),root[1]+3-lift-Math.round(u*3)];
    }else if(cheer){
      const wave=Math.round(Math.sin(phase+s)*4);
      elbow=[root[0]+s*(6+Math.round(reach*2)),root[1]-6+wave];
      hand=[root[0]+s*(5+Math.round(reach*3)),root[1]-17+wave];
    }else if(tired){
      elbow=[root[0]+s*(4+frame%2),root[1]+9+Math.round(reach*2)];
      hand=[center+s*(waistW+2),hipY+3+Math.round(reach*2)];
    }else{
      elbow=[root[0]+s*(3+frame%2),root[1]+9+Math.round(reach*2)];
      hand=[root[0]+s*2,root[1]+16+Math.round(reach*2)];
    }
    r.line(root,elbow,8,outline);r.line(elbow,hand,7,outline);
    const sleeved=traits.sleeve==='both'||(traits.sleeve==='left'&&s===-1)||(traits.sleeve==='right'&&s===1);
    const armShade=sleeved?(s===farSide?shade(jDeep,.80):jDeep):(s===farSide?skinShade:skin);
    r.line(root,elbow,6,armShade);
    r.line(elbow,hand,5,armShade);
    r.line([root[0]-1,root[1]],[elbow[0]-1,elbow[1]],1.7,sleeved?jHi:s===farSide?skin:skinHi);
    if(sleeved)r.line([elbow[0]-1,elbow[1]],[hand[0]-1,hand[1]-1],.65,shade(trim,.8));
    r.line([root[0],root[1]],[root[0]+(elbow[0]-root[0])*.43,root[1]+(elbow[1]-root[1])*.43],9,outline);
    r.line([root[0],root[1]],[root[0]+(elbow[0]-root[0])*.43,root[1]+(elbow[1]-root[1])*.43],7,s===farSide?jShade:jersey);
    const band:Pair=[root[0]+(elbow[0]-root[0])*.48,root[1]+(elbow[1]-root[1])*.48];
    r.ellipse(band[0],band[1],3.5,2,trim);r.px(band[0]-1,band[1]-1,tint(trim,.45));
    if(traits.wristTape){r.line([hand[0]-.5,hand[1]-3],hand,5,0xf2e9d9);r.rect(hand[0]-2,hand[1]-2,3,2,0xffffef);}
    else r.ellipse(hand[0],hand[1],2.5,2.3,s===farSide?skinShade:skin);
    r.fine(hand[0]+.8,hand[1]+1.7,shade(traits.wristTape?cleats:skin,.66));
  };
  arm(farSide);
  // Sculpted cloth silhouette, stitched panels and bright shoulder piping.
  r.poly(points([center-5,shoulderY-4],[center-chestW,shoulderY-1],[center-chestW-2,shoulderY+5],[center-waistW-1,hipY+2],[center+waistW+1,hipY+2],[center+chestW+2,shoulderY+5],[center+chestW,shoulderY-1],[center+5,shoulderY-4]),outline);
  r.poly(points([center-5,shoulderY-3],[center-chestW+1,shoulderY],[center-chestW-1,shoulderY+5],[center-waistW,hipY+1],[center+waistW,hipY+1],[center+chestW+1,shoulderY+5],[center+chestW-1,shoulderY],[center+5,shoulderY-3]),jersey);
  r.poly(points([center+Math.floor(chestW*.43),shoulderY],[center+chestW,shoulderY+3],[center+waistW,hipY+1],[center+1,hipY+1],[center+4,shoulderY+7]),jShade);
  r.poly(points([center-chestW,shoulderY+2],[center-5,shoulderY-2],[center-4,shoulderY+8],[center-waistW+2,hipY-3],[center-waistW,hipY-1]),jHi);
  r.line([center-chestW+2,shoulderY+2],[center-5,shoulderY],2,trim);
  r.line([center+5,shoulderY],[center+chestW-2,shoulderY+2],2,trim);
  r.line([center-chestW+2,shoulderY+1],[center-6,shoulderY],1,tint(trim,.50));
  r.line([center+waistW-1,shoulderY+9],[center+waistW-2,hipY-2],1,jDeep);
  r.line([center-waistW+1,shoulderY+9],[center-waistW+2,hipY-2],1,jGlint);
  r.rect(center-waistW+2,hipY-2,2*waistW-4,2,jShade);
  // Fabric perforations, seam stitches and one tiny original crest patch. These
  // are native source pixels, not upscaled logical dots.
  for(let row=0;row<4;row++){
    const sy=shoulderY+7+row*2.1;
    r.fine(center-waistW+2.6+(row%2)*.4,sy,jGlint);
    r.fine(center+waistW-2.3,sy,jDeep);
  }
  r.poly(points([center-8,shoulderY+2],[center-5.3,shoulderY+2],[center-5.8,shoulderY+5],[center-7,shoulderY+6],[center-8.7,shoulderY+5]),trim);
  r.fine(center-7,shoulderY+3.6,0xf8f3d4);
  const jerseyNum=String(a.number).replace(/\D/g,'').slice(-2).padStart(2,'0');
  const numX=center-5+Math.round(vx*2),numY=shoulderY+5;
  const numeral=jerseyDigitPixels(jerseyNum);
  for(const d of numeral)r.px(numX+d.x+1,numY+d.y+1,jDeep);
  const bright=((jersey>>16&255)*.2126+(jersey>>8&255)*.7152+(jersey&255)*.0722)>178?0x293340:0xfff8de;
  for(const d of numeral)r.px(numX+d.x,numY+d.y,bright);
  // Fine cloth stitching and collar highlights visible as resolution permits.
  r.line([center-waistW+1,hipY-4],[center-waistW+2,hipY-1],1,tint(jersey,.45));
  r.line([center+waistW-1,hipY-4],[center+waistW-2,hipY-1],1,jDeep);
  r.ellipse(center+Math.round(vx),shoulderY-3,5,3,jDeep);
  r.ellipse(center+Math.round(vx),shoulderY-4,4,2,trim);
  r.rect(center-3+Math.round(vx),shoulderY-6,6,3,skinShade);
  arm(nearSide);

  // High-contrast, articulated pull-flags swing outside the hips rather than disappearing into shorts.
  r.rect(center-waistW-1,hipY-1,waistW*2+3,4,outline);
  r.rect(center-waistW,hipY,waistW*2+1,1,0x99918b);
  r.rect(center-2,hipY,4,2,0xd9c9a2);r.rect(center-1,hipY,2,1,0xfff0d2);
  for(const s of [farSide,nearSide]){
    const fx=center+s*(waistW+2),fy=hipY+1;
    const flap=run?Math.round(-vx*cycle*s*1.5)+s*2+Math.round(Math.sin(phase+s)*2):s*(1+Math.round(reach*2));
    const long=run?11+Math.abs(cycle)+Math.round(Math.sin(phase+s)):13-(snap?1:0);
    const tip=fx+flap+s*(run?2:1);
    // Two articulated fabric segments bend at the midpoint. Reflected edge
    // stitching and a small woven patch stay bright at every animation frame.
    const hinge=fx+(tip-fx)*.47+Math.sin(phase*2+s)*1.5,midY=fy+long*.52;
    r.poly(points([fx-3,fy-1],[fx+3,fy-1],[hinge+3.7,midY],[tip+4,fy+long-1],[tip+3,fy+long+1],[tip-4,fy+long+1],[tip-4,fy+long-2],[hinge-3.7,midY]),outline);
    r.poly(points([fx-2,fy],[fx+2,fy],[hinge+2.7,midY],[tip+3,fy+long-1],[tip+2,fy+long],[tip-3,fy+long],[hinge-2.7,midY]),flag);
    r.line([fx-1.6,fy+1],[hinge-1.9,midY],.9,tint(flag,.69));
    r.line([hinge-1.9,midY],[tip-2,fy+long-1],.9,tint(flag,.69));
    r.line([fx+1.8,fy+1],[hinge+2.1,midY],.8,shade(flag,.67));
    r.line([hinge+2.1,midY],[tip+2,fy+long-1],.8,shade(flag,.67));
    r.line([hinge-1.3,midY+.3],[hinge+1.35,midY+.65],.65,tint(flag,.50));
    r.fine(tip-.5,fy+long-1.3,0xfff2d8);
    r.rect(fx-2,fy,5,2,0xfff8dc);
  }

  // Face formed with multiple skin tones, rim highlights, distinct profiles and haircuts.
  const headW=(profile?6:7)+(build===3?1:0),headH=8+(traits.height===2?1:0);
  r.ellipse(faceX,faceY,headW+1,headH+1,outline);
  r.ellipse(faceX,faceY,headW,headH,skin);
  r.ellipse(faceX-2,faceY-2,Math.max(2,headW-3),headH-3,skinHi);
  r.ellipse(faceX+3,faceY+2,3,5,skinHalf);
  if(back){
    r.ellipse(faceX,faceY-2,headW,headH-1,hair);
    r.ellipse(faceX-2,faceY-4,headW-2,headH-3,tint(hair,.19));
    r.rect(faceX-4,faceY+6,8,1,skinShade);
    if(diag){r.ellipse(faceX-vx*6,faceY+1,2,3,skinShade);r.px(faceX-vx*6,faceY,skinHi);}
  }else{
    // Ears and nose silhouette establish the direction of the face without rotating the raster.
    const side=vx<0?-1:1;
    r.ellipse(faceX-(diag||profile?side:1)*(headW-1),faceY+1,2,3,skinShade);
    r.px(faceX-(diag||profile?side:1)*(headW-1),faceY,skinHi);
    if(profile||diag){
      r.poly(points([faceX+side*(headW-1),faceY-2],[faceX+side*(headW+2),faceY+2],[faceX+side*(headW-1),faceY+4]),outline);
      r.poly(points([faceX+side*(headW-2),faceY-2],[faceX+side*(headW+1),faceY+2],[faceX+side*(headW-1),faceY+3]),skin);
      const eyeX=faceX+side*(profile?3:2);
      r.rect(eyeX-1,faceY-2,3,1,shade(hair,.7));r.px(eyeX,faceY-1,0xffefd6);r.px(eyeX+side,faceY-1,outline);
      if(!profile){r.px(faceX-side*3,faceY-1,outline);}
      r.rect(faceX+side*2,faceY+5,2,1,skinShade);
    }else{
      for(const s of [-1,1]){r.rect(faceX+s*3-1,faceY-2,3,1,shade(hair,.70));r.px(faceX+s*3-1,faceY-1,0xfff2d9);r.px(faceX+s*3,faceY-1,outline);}
      r.rect(faceX,faceY+1,1,2,skinShade);r.rect(faceX-2,faceY+5,4,1,shade(skin,.53));r.px(faceX+1,faceY+6,skinHi);
    }
    if(traits.facialHair){r.line([faceX-4,faceY+5],[faceX+3,faceY+5],1.6,hair);r.fine(faceX+1,faceY+4.6,tint(hair,.28));}
    if(traits.eyeBlack){
      r.rect(faceX-4.5,faceY+.3,2.6,.8,shade(hair,.5));
      r.rect(faceX+2,faceY+.3,2.6,.8,shade(hair,.5));
    }
    if(traits.sportGlasses){
      const gX=faceX+Math.round(vx*1.5);
      r.line([gX-4.6,faceY-1.6],[gX+4.6,faceY-1.6],1.6,0x1d3542);
      r.rect(gX-4.1,faceY-1.9,2.7,1.1,0x70c4d6);r.rect(gX+1.8,faceY-1.9,2.7,1.1,0x70c4d6);
      r.fine(gX-3.6,faceY-2,0xe2ffff);r.fine(gX+2.2,faceY-2,0xe2ffff);
    }
  }
  const haircut=traits.haircut;
  if(haircut===0){ // close cut
    r.ellipse(faceX,faceY-5,headW,4,hair);r.line([faceX-4,faceY-7],[faceX+3,faceY-7],1,tint(hair,.38));
  }else if(haircut===1){ // curls
    r.ellipse(faceX,faceY-6,headW,4,outline);
    for(let i=-headW+2;i<=headW-2;i+=3){const off=((h>>>Math.abs(i))&1);r.ellipse(faceX+i,faceY-7+off,3,3,hair);r.px(faceX+i-1,faceY-8+off,tint(hair,.32));}
  }else if(haircut===2){ // center sweep
    r.poly(points([faceX-headW,faceY-4],[faceX-headW+1,faceY-8],[faceX-2,faceY-10],[faceX+headW-2,faceY-8],[faceX+headW,faceY-4],[faceX+1,faceY-5],[faceX-3,faceY-2]),hair);
    r.line([faceX-5,faceY-6],[faceX+1,faceY-8],1,tint(hair,.34));r.px(faceX+3,faceY-7,tint(hair,.24));
  }else if(haircut===3){ // short locs
    r.ellipse(faceX,faceY-5,headW,5,hair);
    for(let i=-headW+1;i<=headW;i+=3){r.line([faceX+i,faceY-9],[faceX+i-1,faceY-5+(i%2)],2,tint(hair,.24));}
    r.rect(faceX-headW,faceY-4,2,4,hair);
  }else if(haircut===4){ // bandana over cropped hair
    r.ellipse(faceX,faceY-6,headW,4,hair);r.rect(faceX-headW+1,faceY-5,2*headW-1,2,trim);
    r.rect(faceX-headW+2,faceY-5,2*headW-4,1,tint(trim,.50));r.px(faceX+headW,faceY-4,trim);
  }else if(haircut===5){ // coiled top-knot with native highlight strands
    r.ellipse(faceX,faceY-5,headW,4,hair);
    r.ellipse(faceX+(back?1:-2),Math.max(3.2,faceY-10),3.4,3.1,outline);
    r.ellipse(faceX+(back?1:-2),Math.max(3.2,faceY-10),2.7,2.25,hair);
    r.fine(faceX-2.1,Math.max(1.3,faceY-11.6),tint(hair,.47));
  }else{ // parted braids
    r.ellipse(faceX,faceY-6,headW,4.5,hair);
    for(let j=-2;j<=2;j++){
      const ax=faceX+j*2.6;
      r.line([ax,faceY-8.4],[ax+Math.sin(j)*.8,faceY-4.2],1.2,tint(hair,.28));
      r.fine(ax+.2,faceY-6.3,shade(hair,.8));
    }
    if(back||diag)r.line([faceX-headW+.5,faceY-3],[faceX-headW-.7,faceY+4],1.4,hair);
  }
  return r.data;
}

/** Original identity-matched portrait: crop the head/upper jersey of the same
 * canonical front-facing sprite, scale with nearest-neighbor sampling and
 * leave the background transparent for team-color broadcast cards. */
export function rasterAthletePortrait(a:AthleteAppearance):Uint8ClampedArray{
  const source=rasterAthlete(a,'S','idle',0);
  const portrait=new Uint8ClampedArray(ATHLETE_SIZE*ATHLETE_SIZE*4);
  const left=Math.round(13*PIXELS_PER_UNIT),top=Math.round(1*PIXELS_PER_UNIT),width=Math.round(38*PIXELS_PER_UNIT),height=Math.round(39*PIXELS_PER_UNIT);
  for(let y=0;y<ATHLETE_SIZE;y++)for(let x=0;x<ATHLETE_SIZE;x++){
    const sx=left+Math.min(width-1,Math.floor(x/ATHLETE_SIZE*width)),sy=top+Math.min(height-1,Math.floor(y/ATHLETE_SIZE*height));
    const src=(sy*ATHLETE_SIZE+sx)*4,dst=(y*ATHLETE_SIZE+x)*4;
    portrait[dst]=source[src]!;portrait[dst+1]=source[src+1]!;portrait[dst+2]=source[src+2]!;portrait[dst+3]=source[src+3]!;
  }
  return portrait;
}

let rendererSerial=0;
interface CachedFrame {key:string;used:number}
interface Heading {x:number;y:number;time:number;facing:AthleteFacing;replay:boolean}
/** Pool Phaser images and nearest-neighbor raster textures for live play and replays. */
export class HdAthleteRenderer {
  private readonly prefix='rf-hd-athlete-'+rendererSerial+++'-';
  private readonly images=new Map<string,Phaser.GameObjects.Image>();
  private readonly headings=new Map<string,Heading>();
  private readonly lastDrawn=new Map<string,number>();
  private readonly frames=new Map<string,CachedFrame>();
  private order=0;
  private generation=0;
  private serial=0;
  constructor(private readonly scene:Phaser.Scene){}
  beginFrame(){
    this.generation++;
    this.order=0;
    this.images.forEach((image,key)=>{
      image.setVisible(false);
      // Season changes/substitutions may retire an identity permanently.
      if(this.generation-(this.lastDrawn.get(key)??0)>120){
        image.destroy();this.images.delete(key);this.headings.delete(key);this.lastDrawn.delete(key);
      }
    });
    // Evict old *inactive* textures first. Images can still reference their last
    // texture, so retain all references until the next draw changes them.
    if(this.frames.size>ATHLETE_TEXTURE_LIMIT){
      const referenced=new Set([...this.images.values()].map(i=>i.texture.key));
      const old=[...this.frames.entries()].sort((a,b)=>a[1].used-b[1].used);
      for(const [id,entry] of old){
        if(this.frames.size<=ATHLETE_TEXTURE_LIMIT-64)break;
        if(referenced.has(entry.key))continue;
        this.scene.textures.remove(entry.key);this.frames.delete(id);
      }
    }
  }
  private texture(a:AthleteAppearance,facing:AthleteFacing,pose:AthletePose,frame:number,throwStyle:AthleteThrowStyle='touch'){
    const id=JSON.stringify([a.identity,a.number,rgb(a.color),rgb(a.trim),rgb(a.flagColor),facing,pose,frame,pose==='throw'?throwStyle:undefined]);
    let entry=this.frames.get(id);
    if(!entry){
      const key=this.prefix+this.serial++,tex=this.scene.textures.createCanvas(key,ATHLETE_SIZE,ATHLETE_SIZE);
      if(!tex)throw new Error('Could not create athlete texture');
      const ctx=tex.context;
      const data=ctx.createImageData(ATHLETE_SIZE,ATHLETE_SIZE);
      data.data.set(rasterAthlete(a,facing,pose,frame,throwStyle));
      ctx.putImageData(data,0,0);
      // Phaser.FilterMode.NEAREST = 1. No runtime Phaser import, enabling pure tests.
      tex.setFilter(1);tex.refresh();
      entry={key,used:this.generation};this.frames.set(id,entry);
    }
    entry.used=this.generation;
    return entry.key;
  }
  draw(a:AthleteDraw):Phaser.GameObjects.Image {
    this.lastDrawn.set(a.key,this.generation);
    const previous=this.headings.get(a.key);
    let facing=a.facing??previous?.facing??'SE';
    if(!a.facing){
      if(a.motion)facing=athleteFacing(a.motion.x,a.motion.y,facing);
      else if(previous&&previous.replay===Boolean(a.replay)&&a.time>=previous.time&&a.time-previous.time<1500){
        const dx=a.x-previous.x,dy=a.y-previous.y;
        // Don't treat substitutions, huddles, or replay jumps as motion.
        if(Math.hypot(dx,dy)<160)facing=athleteFacing(dx,dy,facing);
      }
    }
    this.headings.set(a.key,{x:a.x,y:a.y,time:a.time,facing,replay:Boolean(a.replay)});
    const texture=this.texture(a,facing,a.pose,athleteFrame(a.pose,a.time,a.poseProgress),a.throwStyle);
    let image=this.images.get(a.key);
    if(!image){
      image=this.scene.add.image(a.x,a.y,texture).setOrigin(ATHLETE_ORIGIN.x,ATHLETE_ORIGIN.y);
      this.images.set(a.key,image);
    }else if(image.texture.key!==texture)image.setTexture(texture);
    image.setPosition(a.x,a.y).setScale(athleteRenderScale(a.scale??1.08)).setDepth(a.depth??(1+this.order*.01)).setVisible(true);
    this.order++;
    return image;
  }
  clear(){
    this.images.forEach(image=>image.destroy());this.images.clear();this.headings.clear();this.lastDrawn.clear();
    this.frames.forEach(entry=>this.scene.textures.remove(entry.key));this.frames.clear();
  }
  dispose(){this.clear();}
}
