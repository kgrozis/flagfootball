/** Original HD-2D match atmosphere. All coordinates remain presentation-only. */
import type Phaser from 'phaser';
import type { FanPersonality } from './customization';
import type { WeatherId } from './match-day';
import type { CameraFrame, Viewport } from './camera';
import { project } from './projection';

type Graphics = Phaser.GameObjects.Graphics;
type FieldDimensions = {length:number;width:number};
export type CrowdVenue = FieldDimensions & {
  tiers:number; night:boolean; color:number; trim:number; seed:string; personality:FanPersonality;
};
export type Spectator = {
  x:number; y:number; shirt:number; skin:number; hair:number; variation:number; rhythm:number;
  accessory:boolean;
};
export type CrowdSection = {
  x:number; y:number; width:number; height:number; seats:Spectator[];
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
  const palette=[venue.color,venue.color,venue.color,venue.trim,venue.trim,0xe2e7d8,0x9eb6c3,0x334250,0xb08a60];
  const sections:CrowdSection[]=[];
  for(const side of [-1,1]){
    const start=side<0?-8:-6,end=venue.length+(side<0?8:6);
    const rows=side<0?venue.tiers*2:6;
    // Spacing matches the projected diagonal and leaves a walkway every 23 seats.
    const columns=Math.floor((end-start)/.39)+1;
    for(let chunk=0;chunk<columns;chunk+=24){
      const seats:Spectator[]=[];
      for(let row=0;row<rows;row++){
        const subrow=row%2===0?-.34:.34;
        const y=side<0?-5.5-Math.floor(row/2)*1.5+subrow:venue.width+4.5+Math.floor(row/2)*1.3+subrow;
        for(let col=chunk;col<Math.min(chunk+24,columns);col++){
          if(col%23===0||col%23===1)continue;
          const p=project({x:start+col*.39,y});
          seats.push({
            x:Math.round(p.x),y:Math.round(p.y),
            shirt:palette[Math.floor(random()*palette.length)]!,
            skin:skins[Math.floor(random()*skins.length)]!,
            hair:hair[Math.floor(random()*hair.length)]!,
            variation:random(),rhythm:random()*Math.PI*2,accessory:random()<.22
          });
        }
      }
      if(!seats.length)continue;
      seats.sort((a,b)=>a.y-b.y||a.x-b.x);
      const left=Math.min(...seats.map(p=>p.x))-10,top=Math.min(...seats.map(p=>p.y))-23;
      sections.push({x:left,y:top,width:Math.max(...seats.map(p=>p.x))-left+13,height:Math.max(...seats.map(p=>p.y))-top+8,seats});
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
    const tick=Math.floor(time/125);
    const energy=Math.round(clamp(hype)*12)/12;
    const stamp=tick+'|'+energy;
    const cam=this.scene.cameras.main;
    const view=cam.worldView;
    const buffer=220;
    for(const tile of this.tiles){
      const s=tile.section;
      if(s.x+s.width<view.left-buffer||s.x>view.right+buffer||s.y+s.height<view.top-buffer||s.y>view.bottom+buffer)continue;
      if(tile.stamp===stamp)continue;
      this.paint(tile,tick*125,energy);
      tile.stamp=stamp;
    }
  }
  private paint(tile:CrowdTile,time:number,hype:number) {
    const venue=this.venue!;
    const {section:s,texture}=tile;
    const ctx=texture.getContext();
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
      if(pose.arm){
        ctx.fillStyle=tint(seat.skin);
        ctx.fillRect(x-3,head+4-pose.arm,2,pose.arm+2);
        ctx.fillRect(x+4,head+4-pose.arm,2,pose.arm+2);
      }
      if(pose.flag){
        const flick=Math.sin(time*.012+seat.rhythm)>0?1:0;
        ctx.fillStyle='#e5e6d8';ctx.fillRect(x+5,head-5,1,10);
        ctx.fillStyle=tint(venue.trim);ctx.fillRect(x+6,head-5+flick,6,4);
        ctx.fillStyle=tint(venue.color);ctx.fillRect(x+6,head-3+flick,6,1);
      }else if(pose.drum){
        ctx.fillStyle='#283140';ctx.fillRect(x+2,head+5,5,4);
        ctx.fillStyle=tint(venue.trim);ctx.fillRect(x+3,head+5,3,2);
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
export type FloodlightOptions = FieldDimensions & {night:boolean;time:number;hype?:number};
/** Low-opacity layered light cones and pools. Render underneath gameplay art. */
export function drawHdFloodlights(g:Graphics,options:FloodlightOptions){
  g.clear();
  if(!options.night)return;
  for(const [i,{lamp:l,target:t}] of floodlightFixtures(options).entries()){
    const pulse=.88+.08*Math.sin(options.time*.0018+i*1.2)+clamp(options.hype??.4)*.12;
    const dx=t.x-l.x,dy=t.y-l.y,d=Math.max(1,Math.hypot(dx,dy));
    const tx=-dy/d,ty=dx/d;
    // The outer diffusion has a softer edge; the inner cone lights up turf.
    for(let band=0;band<3;band++){
      const w=124-band*30;
      g.fillStyle(0xbfd7ff,(.009+band*.004)*pulse);
      g.fillPoints([{x:l.x-17,y:l.y},{x:l.x+17,y:l.y},{x:t.x+tx*w,y:t.y+ty*w},{x:t.x-tx*w,y:t.y-ty*w}],true);
    }
    for(let r=5;r>0;r--){
      g.fillStyle(0xcbdffc,.013*pulse);
      g.fillEllipse(t.x,t.y,95+r*45,40+r*23);
      g.fillStyle(0xcfe4ff,.022*pulse);
      g.fillCircle(l.x,l.y,14+r*11);
    }
    g.fillStyle(0xfefdeb,.28*pulse);g.fillRoundedRect(l.x-21,l.y-7,42,17,4);
    // Small lens glints are deliberately around the tower, never around the ball.
    g.lineStyle(1,0xf0fbff,.2*pulse);
    g.lineBetween(l.x-33,l.y,l.x+33,l.y);
  }
}

export interface WeatherOptions {
  weather?:WeatherId;night:boolean;time:number;frame:CameraFrame;viewport:Viewport;
}
type WeatherParticle = {
  x:number;y:number;size:number;alpha:number;dx:number;dy:number;
};
/** Camera-space precipitation, projected into the existing world Graphics layer. */
export function weatherParticles(options:WeatherOptions):WeatherParticle[]{
  const {weather,time,frame,viewport}=options;
  const count=weather==='rain'?180:weather==='snow'?120:weather==='windy'?34:0;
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
    for(let i=0;i<6;i++){
      const px=frame.x-w*.72+phase(i*311+time*(.016+i*.0015),w*1.45)*w*1.45;
      const py=frame.y+h*((i%2===0?-1:1)*(.31+i*.019));
      for(let band=0;band<4;band++){
        g.fillStyle(night?0xb0c4e4:0xe0e6e7,weather==='cloudy'?.012:.007);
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
      if(i%5===0){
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
  x:number;y:number;night:boolean;time:number;weather?:WeatherId;running?:boolean;
}
export function playerShadowProfile(options:Pick<PlayerShadowOptions,'night'|'weather'|'running'|'time'>) {
  const soft=options.weather==='cloudy'||options.weather==='rain'||options.weather==='snow';
  const stretch=options.running?Math.sin(options.time*.012)*2:0;
  return {soft,dx:options.night?12:20+stretch,dy:options.night?8:10,
    width:options.night?36:39,depth:soft?15:12,opacity:soft?.11:.19};
}
/** Multiple contacts and a cast shadow respond to daylight/weather/stadium lamps. */
export function drawHdPlayerShadow(g:Graphics,options:PlayerShadowOptions){
  const {x,y,night}=options,p=playerShadowProfile(options);
  g.fillStyle(0x0b252b,p.opacity*.57);g.fillEllipse(x+p.dx,y+p.dy,p.width,p.depth+4);
  g.fillStyle(0x0b252b,p.opacity*.75);g.fillEllipse(x+p.dx*.66,y+p.dy*.66,p.width-5,p.depth);
  if(night){
    g.fillStyle(0x10233b,p.opacity*.62);g.fillEllipse(x-14,y+7,p.width-5,p.depth+3);
  }
  g.fillStyle(0x0d261f,p.soft?.30:.44);g.fillEllipse(x,y+2,31,10);
  g.fillStyle(0x11291d,p.soft?.20:.32);g.fillEllipse(x,y+2,22,6);
}
