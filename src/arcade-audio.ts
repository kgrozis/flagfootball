/** Original procedural arcade audio. No external music or samples. */
type Cue='snap'|'pass'|'catch'|'flag'|'turnover'|'score'|'timeout'|'select'|'final';
const tunes:Record<Cue,number[]>={snap:[220,330],pass:[330,440,660],catch:[523,659],flag:[700,330],turnover:[392,293,196],score:[392,523,659,784,1047],timeout:[440,330,440],select:[523,659,784],final:[523,659,784,1047]};
export class ArcadeAudio{
  private ctx:AudioContext|null=null;
  private timer:ReturnType<typeof setInterval>|null=null;
  private beat=0;
  music=true;effects=true;
  constructor(){try{this.music=localStorage.getItem('retroflag-music')!=='off';this.effects=localStorage.getItem('retroflag-sfx')!=='off';}catch{}}
  unlock(){
    if(!this.music&&!this.effects)return;
    try{this.ctx??=new AudioContext();if(this.ctx.state==='suspended')void this.ctx.resume().catch(()=>{});if(this.music&&!this.timer)this.timer=setInterval(()=>this.musicTick(),180);}catch{}
  }
  toggle(which:'music'|'effects'){
    this[which]=!this[which];try{localStorage.setItem(which==='music'?'retroflag-music':'retroflag-sfx',this[which]?'on':'off');}catch{}
    if(which==='music'&&!this.music&&this.timer){clearInterval(this.timer);this.timer=null;}
    this.unlock();
  }
  private note(f:number,start:number,duration:number,volume:number,type:OscillatorType='square'){
    const c=this.ctx;if(!c||c.state!=='running')return;
    const osc=c.createOscillator(),gain=c.createGain();osc.type=type;osc.frequency.value=f;gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(volume,start+.012);gain.gain.exponentialRampToValueAtTime(.0001,start+duration);osc.connect(gain);gain.connect(c.destination);osc.start(start);osc.stop(start+duration+.02);osc.onended=()=>{osc.disconnect();gain.disconnect();};
  }
  private musicTick(){
    if(!this.music||!this.ctx||document.hidden)return;
    // 32-step original motif in D minor, with triangle bass; quiet below the effects.
    const melody=[293.66,0,349.23,440,392,349.23,293.66,0,261.63,0,329.63,392,349.23,329.63,261.63,0,293.66,349.23,440,523.25,440,392,349.23,0,220,261.63,293.66,349.23,329.63,261.63,220,0];
    const i=this.beat++%melody.length,f=melody[i]!,now=this.ctx.currentTime;
    if(f)this.note(f,now,.115,.018,'square');
    if(i%4===0)this.note([146.83,130.81,146.83,110][Math.floor(i/8)]!,now,.24,.025,'triangle');
  }
  cue(cue:Cue){
    if(!this.effects||!this.ctx||document.hidden)return;const now=this.ctx.currentTime;
    tunes[cue].forEach((f,i)=>this.note(f,now+i*.075,.12,cue==='score'?.085:.045,cue==='flag'?'triangle':'square'));
  }
}
