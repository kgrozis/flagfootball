/** Original HD-2D match atmosphere. All coordinates remain presentation-only. */
import type Phaser from 'phaser';
import type { FanPersonality } from './customization';
import type { WeatherId } from './match-day';
import type { CameraFrame, Viewport } from './camera';
import { project } from './projection';

type Graphics = Phaser.GameObjects.Graphics;
type FieldDimensions = {length:number;width:number};
export type AtmosphereQuality='low'|'balanced'|'high';
/** Quality budgets affect rendering only: every quality retains all seats, gameplay cues and weather. */
export const atmosphereBudget=(quality:AtmosphereQuality='high')=>({
  crowdInterval:quality==='low'?250:quality==='balanced'?167:125,
  crowdDetail:quality!=='low',
  lightInterval:quality==='low'?125:quality==='balanced'?67:42,
  beamLayers:quality==='low'?1:quality==='balanced'?2:3,
  glowLayers:quality==='low'?2:quality==='balanced'?3:5,
  weatherScale:quality==='low'?.45:quality==='balanced'?.75:1,
  shadowLayers:quality==='low'?1:quality==='balanced'?2:3
});
export const CROWD_SEAT_STEP=.39,CROWD_AISLE_STEP=23;
export function crowdAisles(length:number,side:-1|1){
  const start=side<0?-8:-6,end=length+(side<0?8:6);
  return Array.from({length:Math.floor((end-start)/(CROWD_AISLE_STEP*CROWD_SEAT_STEP))+1},(_,i)=>start+i*CROWD_AISLE_STEP*CROWD_SEAT_STEP+CROWD_SEAT_STEP*.5);
}
export type CrowdVenue = FieldDimensions & {
  tiers:number; night:boolean; color:number; trim:number; seed:string; personality:FanPersonality; quality?:AtmosphereQuality;
  neutral?:boolean;rivalColor?:number;rivalTrim?:number;
};
export type Spectator = {
  x:number; y:number; shirt:number; skin:number; hair:number; variation:number; rhythm:number;
  accessory:boolean; style:'cap'|'scarf'|'jacket'|'tee';
};
export type CrowdSection = {
  x:number; y:number; width:number; height:number; seats:Spectator[]; color:number;trim:number;bannerAnchor:{x:number;y:number};
};
const clamp = (value:number,min=0,max=1)=>Math.max(min,Math.min(max,value));
const mix = (a:number,b:number,amount:number) => {
  const c=(shift:number)=>Math.round((a>>shift&255)*(1-amount)+(b>>shift&255)*amount);
  return (c(16)<<16)|(c(8)<<8)|c(0);
};
const css = (n:number)=>'#'+n.toString(16).padStart(6,'0');
const phase = (time:number,period:number) => ((time%period)+period)%period/period;
const rand = (seed:number) => {
  let a=seed>>>0;
  return () => {
    a=(a+0x6D2B79F5)|0;
    let t=Math.imul(a^a>>>15,1|a);
    t^=t+Math.imul(t^t>>>7,61|t);
    return ((t^t>>>14)>>>0)/4294967296;
  };
};
function hash(s:string) {
  let h=2166136261;
  for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);
  return h>>>0;
}

/** One section is a small, independently refreshed texture, rather than a game
 * object per seat. Fans stay deterministic across frames and replay. */
export function createCrowdSections(venue:CrowdVenue):CrowdSection[] {
  const random=rand(hash(venue.seed));
  const skins=[0xf3c5a4,0xd7a477,0xaa754d,0x85513e,0x553423];
  const hair=[0x29232a,0x714730,0xbe9253,0x372f36,0xb4b6b8];

  const sections:CrowdSection[]=[];
  for(const side of [-1,1]){
    const start=side<0?-8:-6,end=venue.length+(side<0?8:6);
    const rows=side<0?venue.tiers*2:6;
    // Spacing matches the projected diagonal and leaves a walkway every 23 seats.
    const columns=Math.floor((end-start)/CROWD_SEAT_STEP)+1;
    for(let chunk=0;chunk<columns;chunk+=24){
      // Neutral championship venues visually seat both actual clubs, rather
      // than making one side look like it has home support.
      const rival=venue.neutral&&((chunk/24+(side<0?0:1))%2===0)&&venue.rivalColor!==undefined;
      const color=rival?venue.rivalColor!:venue.color,trim=rival?(venue.rivalTrim??venue.trim):venue.trim;
      const palette=[color,color,color,trim,trim,0xe2e7d8,0x9eb6c3,0x334250,0xb08a60];
      const seats:Spectator[]=[];
      for(let row=0;row<rows;row++){
        const subrow=row%2===0?-.34:.34;
        const y=side<0?-5.5-Math.floor(row/2)*1.5+subrow:venue.width+4.5+Math.floor(row/2)*1.3+subrow;
        for(let col=chunk;col<Math.min(chunk+24,columns);col++){
          if(col%CROWD_AISLE_STEP===0||col%CROWD_AISLE_STEP===1)continue;
          const p=project({x:start+col*CROWD_SEAT_STEP,y});
          seats.push({
            x:Math.round(p.x),y:Math.round(p.y),
            shirt:palette[Math.floor(random()*palette.length)]!,
            skin:skins[Math.floor(random()*skins.length)]!,
            hair:hair[Math.floor(random()*hair.length)]!,
            variation:random(),rhythm:random()*Math.PI*2,accessory:random()<.22,
            style:(['cap','scarf','jacket','tee'] as const)[Math.floor(random()*4)]!
          });
        }
      }
      if(!seats.length)continue;
      seats.sort((a,b)=>a.y-b.y||a.x-b.x);
      const left=Math.min(...seats.map(p=>p.x))-12,top=Math.min(...seats.map(p=>p.y))-29;
      const width=Math.max(...seats.map(p=>p.x))-left+18,height=Math.max(...seats.map(p=>p.y))-top+8;
      const anchor=seats[Math.floor(seats.length*.58)]!;
      sections.push({x:left,y:top,width,height,seats,color,trim,
        bannerAnchor:{x:clamp(anchor.x-left,20,width-20),y:clamp(anchor.y-top-12,12,height-10)}});
    }
  }
  return sections;
}

export type FanPose = {jump:number;arm:number;flag:boolean;drum:boolean};
/** Distinct cheer rhythms; winning/momentum boosts activity and jump height. */
export function spectatorPose(seat:Spectator, personality:FanPersonality,time:number,hype:number):FanPose {
  const energy=clamp(hype);
  let rhythm:number;
  if(personality==='wave')rhythm=Math.sin(time*.004-seat.x*.009);
  else if(personality==='drums')rhythm=Math.sin(time*.012+seat.rhythm*.35);
  else if(personality==='intense')rhythm=Math.sin(time*.009+seat.rhythm);
  else rhythm=Math.sin(time*.006+seat.rhythm);
  const engaged=seat.variation<.15+energy*.85;
  const up=engaged&&rhythm>.63-energy*.86;
  const jump=up?Math.round(1+energy*4):0;
  return {
    jump,
    arm:up?2+Math.round(energy*2):engaged?Math.round(Math.abs(rhythm)):0,
    flag:seat.accessory&&engaged&&(personality==='flags'||(personality==='intense'&&seat.variation<.3)),
    drum:seat.accessory&&engaged&&personality==='drums'
  };
}

export function crowdBannerPose(personality:FanPersonality,time:number,hype:number,seed:string){
  const h=clamp(hype),t=time*.004+(hash(seed)%21)*.29;
  const wave=Math.sin(t),active=h>(personality==='intense'?.12:personality==='flags'?.20:.36);
  return {active,kind:personality==='flags'?'pennant':personality==='drums'?'beat':personality==='wave'?'wave':personality==='intense'?'banner':'scarf',
    sway:Math.round(wave*3),height:Math.round(4+h*5),phase:((Math.floor(time/160)+(hash(seed)%4))%4+4)%4};
}
interface CrowdTile {
  section:CrowdSection; texture:Phaser.Textures.CanvasTexture; image:Phaser.GameObjects.Image;
  key:string; stamp:string;
}
let nextCrowdId=0;
export class HdCrowdRenderer {
  private readonly id=++nextCrowdId;
  private tiles:CrowdTile[]=[];
  private venue:CrowdVenue|undefined;
  private signature='';
  constructor(private readonly scene:Phaser.Scene) {}
  get count(){return this.tiles.reduce((sum,t)=>sum+t.section.seats.length,0);}
  configure(venue:CrowdVenue) {
    const signature=JSON.stringify(venue);
    if(signature===this.signature)return;
    this.dispose();
    this.signature=signature;
    this.venue={...venue};
    for(const [i,section] of createCrowdSections(venue).entries()){
      const key='hd-crowd-'+this.id+'-'+i;
      const texture=this.scene.textures.createCanvas(key,section.width,section.height);
      if(!texture)continue;
      const image=this.scene.add.image(section.x,section.y,key).setOrigin(0).setDepth(-1.5);
      const tile={section,texture,image,key,stamp:''};
      this.tiles.push(tile);
      this.paint(tile,0,.15);
    }
  }
  /** Repaint visible tiles at ~8 fps. Each is a single batched image and remains
   * cached on the GPU until its next animation step; no per-seat Phaser objects. */
  draw(time:number,hype:number) {
    if(!this.venue)return;
    const interval=atmosphereBudget(this.venue.quality).crowdInterval;
    const tick=Math.floor(time/interval);
    const energy=Math.round(clamp(hype)*12)/12;
    const stamp=tick+'|'+energy;
    const cam=this.scene.cameras.main;
    const view=cam.worldView;
    const buffer=220;
    for(const tile of this.tiles){
      const s=tile.section;
      if(s.x+s.width<view.left-buffer||s.x>view.right+buffer||s.y+s.height<view.top-buffer||s.y>view.bottom+buffer)continue;
      if(tile.stamp===stamp)continue;
      this.paint(tile,tick*interval,energy);
      tile.stamp=stamp;
    }
  }
  private paint(tile:CrowdTile,time:number,hype:number) {
    const venue=this.venue!;
    const {section:s,texture}=tile;
    const ctx=texture.getContext(),detail=atmosphereBudget(venue.quality).crowdDetail;
    ctx.clearRect(0,0,s.width,s.height);
    // Night light cools the seat palette but leaves skin and trim distinguishable.
    const tint=(n:number)=>css(venue.night?mix(n,0x7387aa,.21):n);
    for(const seat of s.seats){
      const x=seat.x-s.x,y=seat.y-s.y;
      const pose=spectatorPose(seat,venue.personality,time,hype);
      const head=y-7-pose.jump;
      ctx.fillStyle=venue.night?'#15233b':'#253335';
      ctx.fillRect(x-2,y,6,2); // short contact shadow
      ctx.fillStyle=tint(mix(seat.shirt,0x152533,.65));
      ctx.fillRect(x-2,head+3,6,5);
      ctx.fillStyle=tint(seat.shirt);
      ctx.fillRect(x-1,head+3,4,4);
      ctx.fillStyle=tint(mix(seat.shirt,0xffffff,.28));
      ctx.fillRect(x-1,head+3,3,1);
      ctx.fillStyle=tint(seat.skin);
      ctx.fillRect(x,head+1,3,3);
      ctx.fillStyle=tint(seat.hair);
      ctx.fillRect(x,head,3,1);
      if(detail){
        if(seat.style==='cap'){
          ctx.fillStyle=tint(s.trim);ctx.fillRect(x-1,head-1,5,2);
          ctx.fillRect(x+3,head+1,2,1);
        }else if(seat.style==='scarf'){
          ctx.fillStyle=tint(s.trim);ctx.fillRect(x-1,head+4,4,1);ctx.fillRect(x+2,head+5,1,3);
        }else if(seat.style==='jacket'){
          ctx.fillStyle=tint(mix(seat.shirt,0xffffff,.45));ctx.fillRect(x,head+5,1,3);
        }
      }
      if(pose.arm){
        ctx.fillStyle=tint(seat.skin);
        ctx.fillRect(x-3,head+4-pose.arm,2,pose.arm+2);
        ctx.fillRect(x+4,head+4-pose.arm,2,pose.arm+2);
      }
      if(detail&&pose.flag){
        const flick=Math.sin(time*.012+seat.rhythm)>0?1:0;
        ctx.fillStyle='#e5e6d8';ctx.fillRect(x+5,head-5,1,10);
        ctx.fillStyle=tint(s.trim);ctx.fillRect(x+6,head-5+flick,6,4);
        ctx.fillStyle=tint(s.color);ctx.fillRect(x+6,head-3+flick,6,1);
        if(hype>.7&&seat.style==='scarf'){
          ctx.fillStyle=tint(s.trim);ctx.fillRect(x-9,head-9,15,4);
          ctx.fillStyle=tint(s.color);ctx.fillRect(x-6,head-8,9,2);
        }
      }else if(detail&&pose.drum){
        ctx.fillStyle='#283140';ctx.fillRect(x+2,head+5,5,4);
        ctx.fillStyle=tint(s.trim);ctx.fillRect(x+3,head+5,3,2);
      }
    }
    if(detail){
      const banner=crowdBannerPose(venue.personality,time,hype,venue.seed+'|'+s.x),{x,y}=s.bannerAnchor;
      if(banner.active){
        const lift=banner.height,yy=y-lift,xx=x+banner.sway;
        ctx.fillStyle='#1b2936';ctx.fillRect(x-13,yy-1,27,8);
        ctx.fillStyle=tint(s.color);ctx.fillRect(x-12,yy,25,6);
        ctx.fillStyle=tint(s.trim);
        if(banner.kind==='pennant'){
          ctx.beginPath();ctx.moveTo(xx-12,yy-2);ctx.lineTo(xx+14,yy+2);ctx.lineTo(xx-12,yy+6);ctx.closePath();ctx.fill();
          ctx.fillStyle='#e5e6d8';ctx.fillRect(xx-13,yy-3,1,14);
        }else if(banner.kind==='beat'){
          for(let i=0;i<6;i++){ctx.fillStyle=tint(i===banner.phase?s.trim:mix(s.trim,s.color,.48));ctx.fillRect(x-10+i*4,yy+2-((i+banner.phase)%3),2,3+((i+banner.phase)%3));}
        }else if(banner.kind==='wave'){
          for(let i=0;i<7;i++)ctx.fillRect(x-11+i*3.5,yy+2+Math.sin((i+banner.phase)*.8)*1.5,3,2);
        }else if(banner.kind==='banner'){
          ctx.fillRect(x-10,yy+1,21,1);ctx.fillRect(x-10,yy+4,21,1);
          ctx.fillStyle='#e7edda';ctx.fillRect(x-2,yy+1,5,4);
        }else{
          for(let i=0;i<5;i++)ctx.fillRect(x-11+i*5,yy+1,3,4);
          ctx.fillRect(x-13,yy+5,2,3);ctx.fillRect(x+12,yy+5,2,3);
        }
      }
    }
    texture.refresh();
  }
  dispose(){
    for(const tile of this.tiles){
      tile.image.destroy();
      this.scene.textures.remove(tile.key);
    }
    this.tiles=[];this.venue=undefined;this.signature='';
  }
}

export function floodlightFixtures(field:FieldDimensions) {
  return [3,field.length/3,field.length*2/3,field.length-3].flatMap(x=>[-4.45,field.width+3.2].map(y=>{
    const base=project({x,y}),lamp={x:base.x,y:base.y-105};
    const target=project({x,y:y<0?field.width*.32:field.width*.68});
    return {base,lamp,target};
  }));
}
/** Steel pylons with bracing, banks of individual lenses and concrete footings. */
export function drawHdLightTowers(g:Graphics,field:FieldDimensions) {
  for(const {base:b,lamp:l} of floodlightFixtures(field)){
    g.fillStyle(0x101e2a,.66);g.fillEllipse(b.x+6,b.y+2,24,9);
    g.fillStyle(0x5f7380);g.fillPoints([{x:b.x-10,y:b.y-2},{x:b.x+1,y:b.y-8},{x:b.x+12,y:b.y-1},{x:b.x+1,y:b.y+5}],true);
    g.lineStyle(4,0x1c3348);g.lineBetween(b.x-4,b.y,b.x-3,l.y+7);g.lineBetween(b.x+4,b.y,b.x+3,l.y+7);
    g.lineStyle(2,0x90a8ba);g.lineBetween(b.x-5,b.y,b.x-4,l.y+10);
    for(let y=b.y-12;y>l.y+14;y-=16){
      g.lineStyle(1.5,0x708b9e);g.lineBetween(b.x-3,y,b.x+3,y-11);g.lineBetween(b.x+3,y,b.x-3,y-11);
    }
    g.fillStyle(0x172a3c);g.fillRoundedRect(l.x-24,l.y-9,48,22,3);
    g.lineStyle(1.5,0x688298);g.strokeRoundedRect(l.x-24,l.y-9,48,22,3);
    for(let row=0;row<2;row++)for(let col=0;col<6;col++){
      const x=l.x-20+col*7,y=l.y-6+row*9;
      g.fillStyle(0x7894bc);g.fillRect(x,y,6,7);
      g.fillStyle(0xfef9dd);g.fillRect(x+1,y+1,4,5);
      g.fillStyle(0xffffff);g.fillRect(x+2,y+1,2,2);
    }
  }
}
export type FloodlightOptions = FieldDimensions & {night:boolean;time:number;hype?:number;weather?:WeatherId;quality?:AtmosphereQuality;accent?:number};
export interface FieldLightEffect {kind:'cloud'|'sun'|'wet';x:number;y:number;rx:number;ry:number;alpha:number;}
/** World-yard patches clipped to the playable turf; stable and never compete
 * with the saturated route/possession layer. Quality scales work, not physics. */
export function fieldLightEffects(o:FloodlightOptions):FieldLightEffect[]{
  const low=o.quality==='low',mid=o.quality==='balanced',result:FieldLightEffect[]=[];
  if(!o.night){
    const overcast=o.weather==='cloudy'||o.weather==='rain'||o.weather==='snow'||o.weather==='windy';
    const count=low?2:mid?3:4;
    for(let i=0;i<count;i++){
      const rx=Math.min(o.length/3,8+((i*3)%5)),ry=Math.min(o.width/3,4+(i%3));
      const x=rx+(o.length-2*rx)*phase(o.time*(overcast?.003:.0013)+i*17,o.length+10),
        y=ry+(o.width-2*ry)*(.5+.4*Math.sin(i*2.3+o.time*.00012));
      result.push({kind:overcast?'cloud':'sun',x,y,rx,ry,alpha:overcast?.055:.023});
    }
  }
  if(o.weather==='rain'){
    for(let i=0;i<(low?4:mid?8:12);i++){
      const f=phase(o.time+i*197,1450),x=1+((i*37.719)%(o.length-2)),y=1+((i*13.29)%(o.width-2));
      result.push({kind:'wet',x,y,rx:.12+f*.55,ry:.08+f*.24,alpha:.18*(1-f)});
    }
  }
  return result;
}
function drawFieldLightEffects(g:Graphics,o:FloodlightOptions){
  for(const patch of fieldLightEffects(o)){
    if(patch.kind==='wet'){
      const p=project({x:patch.x,y:patch.y});g.lineStyle(1,0xbddbea,patch.alpha);g.strokeEllipse(p.x,p.y,patch.rx*30,patch.ry*17);continue;
    }
    const count=o.quality==='low'?2:3;
    for(let i=0;i<count;i++){
      const scale=1-i*.17,pts=Array.from({length:16},(_,j)=>{
        const a=j/16*Math.PI*2;
        return project({x:clamp(patch.x+Math.cos(a)*patch.rx*scale,0,o.length),y:clamp(patch.y+Math.sin(a)*patch.ry*scale,0,o.width)});
      });
      g.fillStyle(patch.kind==='cloud'?0x152e38:0xffe7a8,patch.alpha/count);
      g.fillPoints(pts,true);
    }
  }
}
const lastLightFrame=new WeakMap<Graphics,string>();
/** Low-opacity layered light cones and pools. Render underneath gameplay art. */
export function drawHdFloodlights(g:Graphics,options:FloodlightOptions){
  const budget=atmosphereBudget(options.quality),tick=Math.floor(options.time/budget.lightInterval),key=[options.night,options.length,options.width,options.quality,options.weather,options.accent,Math.round((options.hype??.4)*12),tick].join('|');
  if(lastLightFrame.get(g)===key)return;
  lastLightFrame.set(g,key);
  g.clear();
  drawFieldLightEffects(g,options);
  if(!options.night)return;
  // Neutral cool-white lighting with a small venue trim hue, preserving grass
  // and jersey readability. No colored full-screen wash or rapid flashes.
  const accent=options.accent??0xbfd7ff,beamColor=mix(0xbfd7ff,accent,.11),glowColor=mix(0xcbdffc,accent,.09);
  const mist=options.weather==='rain'||options.weather==='snow'||options.weather==='cloudy';
  for(const [i,{lamp:l,target:t}] of floodlightFixtures(options).entries()){
    const pulse=.87+.06*Math.sin(options.time*.0018+i*1.2)+clamp(options.hype??.4)*.12;
    const dx=t.x-l.x,dy=t.y-l.y,d=Math.max(1,Math.hypot(dx,dy));
    const tx=-dy/d,ty=dx/d;
    // The outer diffusion has a softer edge; the inner cone lights up turf.
    for(let band=0;band<budget.beamLayers;band++){
      const w=132-band*30;
      g.fillStyle(beamColor,(mist?.014:.007)+band*.004*pulse);
      g.fillPoints([{x:l.x-17,y:l.y},{x:l.x+17,y:l.y},{x:t.x+tx*w,y:t.y+ty*w},{x:t.x-tx*w,y:t.y-ty*w}],true);
    }
    for(let r=budget.glowLayers;r>0;r--){
      const f=r/budget.glowLayers;
      // Soft overlapping pools on the turf plus a small bloom around actual lenses.
      g.fillStyle(glowColor,(mist?.008:.016)*pulse);
      g.fillEllipse(t.x,t.y,115+f*190,50+f*92);
      g.fillStyle(0xcfe4ff,(mist?.032:.024)*pulse);
      g.fillCircle(l.x,l.y,13+f*48);
    }
    g.fillStyle(0xfefdeb,.28*pulse);g.fillRoundedRect(l.x-21,l.y-7,42,17,4);
    // Small lens glints are deliberately around the tower, never around the ball.
    g.lineStyle(1,0xf0fbff,.2*pulse);
    g.lineBetween(l.x-33,l.y,l.x+33,l.y);
  }
}

export interface WeatherOptions {
  weather?:WeatherId;night:boolean;time:number;frame:CameraFrame;viewport:Viewport;quality?:AtmosphereQuality;
}
type WeatherParticle = {
  x:number;y:number;size:number;alpha:number;dx:number;dy:number;
};
/** Camera-space precipitation, projected into the existing world Graphics layer. */
export function weatherParticles(options:WeatherOptions):WeatherParticle[]{
  const {weather,time,frame,viewport}=options;
  const count=Math.round((weather==='rain'?180:weather==='snow'?120:weather==='windy'?34:0)*atmosphereBudget(options.quality).weatherScale);
  const width=viewport.width/Math.max(.1,frame.zoom),height=viewport.height/Math.max(.1,frame.zoom);
  const result:WeatherParticle[]=[];
  for(let i=0;i<count;i++){
    const layer=(i%3+1)/3;
    const xphase=phase(i*131.3+time*(weather==='rain'?.08+.035*layer:weather==='snow'?.018: .12),width+48);
    const yphase=phase(i*81.7+time*(weather==='rain'?.37+.22*layer:weather==='snow'?.035+.026*layer:.026),height+48);
    const drift=weather==='snow'?Math.sin(time*.0017+i*4.47)*(8+10*layer):0;
    const x=frame.x-width/2-24+xphase*(width+48)+drift;
    const y=frame.y-height/2-24+yphase*(height+48);
    const size=weather==='snow'?1.1+layer*2.2:weather==='rain'?1:2;
    const alpha=weather==='rain'?.11+layer*.21:weather==='snow'?.34+layer*.32:.24;
    result.push({x,y,size,alpha,dx:weather==='rain'?3+layer*5:11,dy:weather==='rain'?9+layer*16:2});
  }
  return result;
}
export function drawHdWeather(g:Graphics,options:WeatherOptions){
  g.clear();
  const {weather,night,frame,viewport,time}=options;
  const w=viewport.width/Math.max(.1,frame.zoom),h=viewport.height/Math.max(.1,frame.zoom);
  if(weather==='cloudy'||night){
    // Subtle low, drifting mist at the edges and thin bands across the lit air.
    // This is visual only, with no modification to weather or player physics.
    for(let i=0;i<(options.quality==='low'?3:6);i++){
      const px=frame.x-w*.72+phase(i*311+time*(.016+i*.0015),w*1.45)*w*1.45;
      const py=frame.y+h*((i%2===0?-1:1)*(.31+i*.019));
      for(let band=0;band<(options.quality==='low'?2:4);band++){
        g.fillStyle(night?0xb0c4e4:0xe0e6e7,weather==='cloudy'?.014:.009);
        g.fillEllipse(px,py,w*(.44-band*.05),h*(.24-band*.035));
      }
    }
  }
  for(const [i,p] of weatherParticles(options).entries()){
    if(weather==='snow'){
      g.fillStyle(0xe3f0fc,p.alpha*.25);g.fillCircle(p.x,p.y,p.size+1.5);
      g.fillStyle(0xf4f9ff,p.alpha);g.fillCircle(p.x,p.y,p.size);
    }else if(weather==='rain'){
      g.lineStyle(1.25,night?0xcce6ff:0xbedcf3,p.alpha);
      g.lineBetween(p.x,p.y,p.x+p.dx,p.y+p.dy);
      if(i%5===0&&options.quality!=='low'){
        const ripple=phase(time+i*83,430);
        g.lineStyle(1,0xc4dff1,.13*(1-ripple));
        g.strokeEllipse(p.x+p.dx,p.y+p.dy,2+9*ripple,1+3*ripple);
      }
    }else{
      g.lineStyle(1,0xe4dfb8,p.alpha);
      g.lineBetween(p.x,p.y,p.x+p.dx,p.y+p.dy);
      if(i%3===0){g.fillStyle(0xd8bd88,.27);g.fillRect(p.x+3,p.y+1,3,2);}
    }
  }
}

export interface PlayerShadowOptions {
  x:number;y:number;night:boolean;time:number;weather?:WeatherId;running?:boolean;length?:number;width?:number;quality?:AtmosphereQuality;
}
export function playerShadowProfile(options:Pick<PlayerShadowOptions,'night'|'weather'|'running'|'time'>) {
  const soft=options.weather==='cloudy'||options.weather==='rain'||options.weather==='snow';
  const stretch=options.running?Math.sin(options.time*.012)*2:0;
  return {soft,dx:options.night?12:20+stretch,dy:options.night?8:10,
    width:options.night?36:39,depth:soft?15:12,opacity:soft?.11:.19};
}
export type CastShadow={dx:number;dy:number;strength:number};
const fixtureCache=new Map<string,ReturnType<typeof floodlightFixtures>>();
/** Two nearest lamps cast in genuinely different world directions. Values are
 * bounded so a shadow never hides a distant possession cue. */
export function castShadowVectors(options:PlayerShadowOptions):CastShadow[]{
  const p=playerShadowProfile(options);
  if(!options.night)return [{dx:p.dx,dy:p.dy,strength:p.opacity}];
  const field={length:options.length??80,width:options.width??35};
  const key=field.length+'|'+field.width;
  let fixtures=fixtureCache.get(key);
  if(!fixtures){fixtures=floodlightFixtures(field);if(fixtureCache.size>6)fixtureCache.clear();fixtureCache.set(key,fixtures);}
  const ranked=fixtures.map(f=>({dx:options.x-f.base.x,dy:options.y-f.base.y,dist:Math.hypot(options.x-f.base.x,options.y-f.base.y)})).sort((a,b)=>a.dist-b.dist);
  const primary=ranked[0]!,secondary=ranked[1]!;
  return (options.quality==='low'?[primary]:[primary,secondary]).map((f,i)=>{
    const d=Math.max(1,f.dist),length=12+Math.min(10,d/48);
    return {dx:f.dx/d*length,dy:f.dy/d*length,strength:p.opacity*(i===0?.9:.52)};
  });
}
function angledShadow(g:Graphics,x:number,y:number,cast:CastShadow,width:number,depth:number,opacity:number){
  const a=Math.atan2(cast.dy,cast.dx),cos=Math.cos(a),sin=Math.sin(a),points=[];
  for(let i=0;i<12;i++){
    const theta=i*Math.PI/6,dx=Math.cos(theta)*width/2,dy=Math.sin(theta)*depth/2;
    points.push({x:x+dx*cos-dy*sin,y:y+dx*sin+dy*cos});
  }
  g.fillStyle(0x10272b,opacity);g.fillPoints(points,true);
}
/** Cast shadows point away from the nearest stadium lights at night and add a
 * compact contact shadow even on overcast days. Low detail retains one cast. */
export function drawHdPlayerShadow(g:Graphics,options:PlayerShadowOptions){
  const {x,y}=options,p=playerShadowProfile(options),detail=atmosphereBudget(options.quality).shadowLayers;
  for(const cast of castShadowVectors(options)){
    for(let i=detail;i>0;i--){
      const f=i/detail;
      angledShadow(g,x+cast.dx*.68,y+cast.dy*.68,cast,24+f*20,8+f*10,cast.strength/detail*.9);
    }
  }
  g.fillStyle(0x0d261f,p.soft?.30:.44);g.fillEllipse(x,y+2,31,10);
  g.fillStyle(0x11291d,p.soft?.20:.32);g.fillEllipse(x,y+2,22,6);
}

import type { AthletePose, AthleteFacing } from './hd-athletes';
export interface PlayerEffectsOptions {
  x:number;y:number;time:number;pose:AthletePose;facing:AthleteFacing;
  poseProgress?:number;weather?:WeatherId;quality?:AtmosphereQuality;scale?:number;identity?:string;
}
export type PlayerEffectParticle={kind:'breath'|'splash'|'footprint'|'turf';x:number;y:number;w:number;h:number;alpha:number;color:number};
const heading:Readonly<Record<AthleteFacing,readonly[number,number]>>={
  N:[0,-1],NE:[.707,-.707],E:[1,0],SE:[.707,.707],S:[0,1],SW:[-.707,.707],W:[-1,0],NW:[-.707,-.707]
};
/** Bounded, deterministic and replay-safe. Foot marks are a short stylized
 * trailing pair, not permanent decals or a second physics simulation. */
export function playerEffectParticles(o:PlayerEffectsOptions):PlayerEffectParticle[]{
  const [dx,dy]=heading[o.facing],scale=clamp(o.scale??1,.7,1.5),seed=hash(o.identity??'player'),p:PlayerEffectParticle[]=[];
  const add=(kind:PlayerEffectParticle['kind'],x:number,y:number,w:number,h:number,alpha:number,color:number)=>{
    if(alpha<=0)return;
    p.push({kind,x:o.x+x*scale,y:o.y+y*scale,w:w*scale,h:h*scale,alpha:clamp(alpha,0,.64),color});
  };
  const low=o.quality==='low',mid=o.quality==='balanced';
  if(o.weather==='snow'&&o.pose!=='dive'&&o.pose!=='snap'){
    const cycle=phase(o.time+(seed%1500),o.pose==='run'?1050:1700);
    if(cycle<.52){
      const f=cycle/.52;
      for(let i=0;i<(low?1:mid?2:3);i++){
        const drift=7+f*10+i*4;
        add('breath',dx*drift,-43+dy*drift*.26-f*7,5+f*10+i*2,3+f*6,.27*(1-f)*(1-i*.1),0xf0f6f8);
      }
    }
    if(o.pose==='run'){
      const step=phase(o.time+(seed%300),265);
      for(let i=0;i<(low?1:2);i++){
        const d=8+step*6+i*10,side=i%2?1:-1;
        add('footprint',-dx*d-dy*side*5,-dy*d*.75+dx*side*5,4,6,.24*(1-step)*(1-i*.43),0xc7dde0);
      }
    }
  }
  if(o.weather==='rain'&&o.pose==='run'){
    const f=phase(o.time+(seed%300),260);
    for(let i=0;i<(low?2:mid?3:5);i++){
      const a=i*2.399+seed*.007,spread=4+f*11;
      add('splash',-dx*(3+f*8)+Math.cos(a)*spread,-dy*(3+f*8)+Math.sin(a)*spread*.6-f*5*(1-f),2.5,1.5,.55*(1-f),0xc9e7f5);
    }
  }
  if(o.pose==='dive'){
    const f=clamp(o.poseProgress??phase(o.time,640));
    for(let i=0;i<(low?3:mid?5:8);i++){
      const a=i*2.399+seed*.002,spread=7+f*18;
      add('turf',-dx*(5+f*14)+Math.cos(a)*spread,-dy*(5+f*14)+Math.sin(a)*spread*.55-16*Math.sin(f*Math.PI),2+i%2,2,.63*(1-f),o.weather==='snow'?(i%2?0xe5f1f2:0xa5b9af):(i%2?0xc4a064:0x96ba6b));
    }
  }
  return p;
}
export function drawHdPlayerEffects(ground:Graphics,air:Graphics,o:PlayerEffectsOptions){
  for(const p of playerEffectParticles(o)){
    // Contact and slide trails sit beneath rings/sprites; cold breath is above
    // the body but behind the airborne football layer.
    const g=p.kind==='breath'?air:ground;
    g.fillStyle(p.color,p.alpha);
    if(p.kind==='breath'||p.kind==='footprint')g.fillEllipse(p.x,p.y,p.w,p.h);
    else g.fillRect(p.x,p.y,p.w,p.h);
  }
}
