import type { Simulation, Phase } from './simulation';
import type { Side } from './timeouts';
import type { Athlete } from './rosters';
import { ATHLETE_SIZE, athleteTraits, rasterAthletePortrait } from './hd-athletes';
import './hd-broadcast.css';

/** Broadcast timing is purely presentational. It never pauses the simulation or changes the controls. */
export type BroadcastCue =
  | { kind:'entrance'; until:number }
  | { kind:'touchdown'; until:number; side:Side; pickSix:boolean; scorer?:string; scorerId?:string; yards?:number };

export interface BroadcastFrame {
  match:object; visible:boolean; blocked:boolean; replay:boolean; phase:Phase; plays:number;
  score:number; opponentScore:number; possession:Side; conversion:boolean;
  touchdown:boolean; pickSix:boolean; scorer?:string; scorerId?:string; yards?:number;
}

export const ENTRANCE_DURATION = 3600;
export const TOUCHDOWN_DURATION = 3400;
export function actualPossession(possession:Side, returning:boolean):Side {
  return returning ? (possession==='home'?'away':'home') : possession;
}

/**
 * A local presentation-only event tracker. Repeated server snapshots have the same
 * score/plays, so a touchdown starts once and cannot replay again after a skip.
 */
export class BroadcastTimeline {
  private match?:object;
  private entrancePending=true;
  private touchdownKey='';
  private cue?:BroadcastCue;
  sync(frame:BroadcastFrame, now:number):BroadcastCue|undefined {
    if(this.match!==frame.match){
      this.match=frame.match;this.entrancePending=true;this.touchdownKey='';this.cue=undefined;
    }
    const pregame=(frame.phase==='strategy'||frame.phase==='ready')&&frame.plays===0;
    const scored=frame.phase==='result'&&!frame.conversion&&(frame.touchdown||frame.pickSix);
    const key=scored?`${frame.plays}:${frame.score}:${frame.opponentScore}`:'';
    const newScore=!!key&&key!==this.touchdownKey;
    if(newScore)this.touchdownKey=key;
    if(!pregame)this.entrancePending=false;
    if(!frame.visible||frame.blocked||frame.replay){
      // A skipped celebration is consumed instead of flashing when replay/timeout closes.
      this.cue=undefined;return;
    }
    if(this.cue&&(now>=this.cue.until||(this.cue.kind==='entrance'?!pregame:!scored)))this.cue=undefined;
    if(newScore){
      this.cue={kind:'touchdown',until:now+TOUCHDOWN_DURATION,side:actualPossession(frame.possession,frame.pickSix),pickSix:frame.pickSix,scorer:frame.scorer,scorerId:frame.scorerId,yards:frame.yards};
    }else if(pregame&&this.entrancePending){
      this.entrancePending=false;this.cue={kind:'entrance',until:now+ENTRANCE_DURATION};
    }
    return this.cue;
  }
}

export interface HdBroadcastOptions {
  visible:boolean; replay:boolean; blocked:boolean;
  colors:{home:string;away:string}; venue:string;
}

function color(value:string):string {return /^#[\da-f]{6}$/i.test(value)?value:'#6896ba';}
function element<K extends keyof HTMLElementTagNameMap>(doc:Document, tag:K, cls='', contents?:string):HTMLElementTagNameMap[K] {
  const el=doc.createElement(tag);if(cls)el.className=cls;if(contents!==undefined)el.textContent=contents;return el;
}

/**
 * Original 64x72 broadcast portrait, painted once to an offscreen bitmap.
 * No network art or additional game canvas is needed.
 */
function hdAnnouncerPortrait(doc:Document):string|undefined {
  const c=doc.createElement('canvas');c.width=64;c.height=72;
  const g=c.getContext('2d');if(!g)return;
  const square=(fill:string,x:number,y:number,w:number,h:number)=>{g.fillStyle=fill;g.fillRect(x,y,w,h);};
  const polygon=(fill:string,pts:number[][])=>{
    g.fillStyle=fill;g.beginPath();for(let i=0;i<pts.length;i++){const [x,y]=pts[i]!;if(i===0)g.moveTo(x!,y!);else g.lineTo(x!,y!);}g.closePath();g.fill();
  };
  // Stadium booth, distant glass and light strips behind the presenter.
  square('#15253c',0,0,64,72);square('#29445e',3,4,58,40);
  square('#3b6581',5,6,54,3);square('#19324a',6,10,52,18);
  square('#68899f',7,13,5,2);square('#68899f',51,13,6,2);
  for(let i=0;i<6;i++)square(i%2?'#4d7188':'#3d5873',4+i*10,37,7,2);
  square('#11202e',0,47,64,25);
  // Jacket, collar and tie.
  polygon('#121f32',[[6,72],[8,57],[16,50],[25,47],[41,47],[52,51],[58,58],[61,72]]);
  polygon('#344b67',[[10,72],[12,58],[26,50],[26,72]]);
  polygon('#20364f',[[38,51],[50,53],[55,59],[59,72],[38,72]]);
  polygon('#4a6680',[[13,58],[24,53],[22,65],[14,61]]);
  polygon('#33485f',[[44,54],[51,58],[50,63],[41,65]]);
  polygon('#e8e3d8',[[24,50],[32,54],[40,50],[38,72],[27,72]]);
  polygon('#c0cbd1',[[24,51],[31,55],[29,62],[24,59]]);
  polygon('#c09248',[[30,57],[35,57],[37,69],[33,72],[29,69]]);
  // Neck, ears, face shadow, highlights.
  polygon('#976749',[[25,39],[40,39],[40,49],[34,54],[26,49]]);
  square('#c78e62',29,42,10,8);
  polygon('#624833',[[18,13],[46,13],[48,32],[44,46],[38,50],[25,50],[18,43],[15,30]]);
  polygon('#c18a60',[[21,16],[44,16],[46,28],[43,43],[36,48],[26,47],[20,41],[18,28]]);
  polygon('#e6b687',[[22,16],[39,16],[41,28],[38,37],[36,42],[27,44],[22,40],[20,28]]);
  square('#f5cda0',23,19,14,5);square('#eec297',22,27,7,7);
  square('#b78154',20,34,4,6);square('#a56e4e',38,36,5,7);
  square('#d49d70',15,26,5,9);square('#a97555',45,25,4,9);
  // Distinct hair, temples, expressive eyebrows, eyes.
  polygon('#382d2c',[[16,22],[16,12],[22,7],[36,6],[45,11],[47,23],[42,22],[40,15],[31,17],[23,15],[20,26]]);
  polygon('#655048',[[20,12],[24,9],[37,9],[43,13],[32,13],[28,15],[22,14]]);
  square('#b9a28b',17,20,3,6);square('#a99580',44,18,3,7);
  square('#715043',24,25,7,2);square('#715043',36,25,6,2);
  square('#f7e1c6',24,28,7,4);square('#f7e1c6',35,28,7,4);
  square('#20333d',27,28,3,3);square('#20333d',36,28,3,3);
  square('#fff8ed',28,28,1,1);square('#fff8ed',37,28,1,1);
  polygon('#dca373',[[32,29],[30,36],[35,36],[36,34]]);
  square('#ac6f51',31,36,5,1);
  square('#8a5149',26,39,13,4);square('#4f2b2d',28,40,9,3);square('#fff1dc',28,40,9,1);
  square('#ecc093',29,45,7,2);
  // Broadcast headset with a padded band, earcups and boom mic.
  polygon('#101c2a',[[12,28],[12,13],[17,7],[26,3],[38,3],[48,7],[52,13],[52,29],[48,29],[48,14],[43,9],[26,7],[19,10],[16,15],[16,28]]);
  square('#5c819b',18,8,7,2);square('#87a9b8',27,4,11,2);square('#5c819b',40,7,8,2);
  for(const x of [12,48]){square('#0d1725',x,24,7,14);square('#3b556b',x+1,25,5,10);square('#6c8799',x+1,26,2,7);}
  square('#13202c',48,36,3,7);square('#13202c',39,42,11,3);square('#5d7380',41,42,6,1);
  square('#0d1524',37,41,7,5);square('#a69d89',38,41,4,1);
  square('#e5be69',10,63,7,3);square('#f5de99',11,63,5,1);
  return c.toDataURL('image/png');
}

export class HdBroadcast {
  private readonly timeline = new BroadcastTimeline();
  private readonly layer:HTMLDivElement;
  private readonly card:HTMLDivElement;
  private readonly particles:HTMLDivElement;
  private readonly homeScore?:HTMLElement;
  private readonly awayScore?:HTMLElement;
  private portrait?:string;
  private cue?:BroadcastCue;
  private match?:Simulation;
  private returner?:Athlete;
  private readonly playerPortraits=new Map<string,string>();
  constructor(private readonly doc:Document) {
    this.layer=element(doc,'div','hd-broadcast-layer');this.layer.hidden=true;this.layer.setAttribute('aria-hidden','true');
    this.particles=element(doc,'div','hd-broadcast-particles');this.card=element(doc,'div','hd-broadcast-card');
    this.layer.append(this.particles,this.card);doc.querySelector('.arena')?.append(this.layer);
    const scoreboard=doc.querySelector<HTMLElement>('.scoreboard');
    scoreboard?.classList.add('hd-scoreboard');
    this.homeScore=doc.getElementById('home-score')??doc.getElementById('score')?.parentElement??undefined;
    this.awayScore=doc.getElementById('opponent-score')?.parentElement??undefined;
    const status=scoreboard?.querySelector('.game-status');
    if(status){
      const network=element(doc,'span','hd-network','RF SPORTS');
      network.setAttribute('aria-hidden','true');status.prepend(network);
    }
  }
  sync(sim:Simulation, options:HdBroadcastOptions, now=performance.now()):void {
    if(this.match!==sim){this.match=sim;this.returner=undefined;}
    const side=actualPossession(sim.possession,!!sim.returning||sim.phase==='result'&&sim.returnTouchdown);
    const showBall=!['strategy','finished','opponent'].includes(sim.phase);
    this.homeScore?.setAttribute('data-hd-possession',String(showBall&&side==='home'));
    this.awayScore?.setAttribute('data-hd-possession',String(showBall&&side==='away'));
    if(sim.returning)this.returner=sim.defense[sim.returning.id]?.athlete;
    if(sim.phase==='ready'||sim.phase==='strategy')this.returner=undefined;
    const scorer=sim.returnTouchdown?this.returner:sim.offense[sim.carrier]?.athlete;
    const cue=this.timeline.sync({match:sim,visible:options.visible,replay:options.replay,blocked:options.blocked,
      phase:sim.phase,plays:sim.plays,score:sim.score,opponentScore:sim.opponentScore,possession:sim.possession,
      touchdown:sim.result?.outcome==='touchdown',pickSix:sim.returnTouchdown,conversion:sim.conversionPoints!==null,
      scorer:scorer?.name,scorerId:scorer?.id,yards:sim.returnTouchdown?sim.returnYards:sim.result?.yards},now);
    // Existing original announcer timing & speech remain in the game; upgrade only the portrait.
    if(options.visible){
      this.portrait??=hdAnnouncerPortrait(this.doc);
      const face=this.doc.getElementById('announcer-face') as HTMLImageElement|null;
      if(this.portrait&&face&&face.getAttribute('src')!==this.portrait)face.src=this.portrait;
    }
    if(cue!==this.cue){this.cue=cue;this.render(cue,sim,options);}
  }
  /** The same identity/palette/raster as the athlete on the field, not a stock face.
   * Cache a bounded number of offscreen images across long dynasty sessions. */
  private portraitFor(athlete:Athlete,uniform:string,trim:string,side:Side):HTMLImageElement|undefined{
    const key=JSON.stringify([athlete.id,athlete.number,uniform,trim,side]);
    let url=this.playerPortraits.get(key);
    if(!url){
      const canvas=this.doc.createElement('canvas');canvas.width=canvas.height=ATHLETE_SIZE;
      const ctx=canvas.getContext('2d');if(!ctx)return undefined;
      const pixels=ctx.createImageData(ATHLETE_SIZE,ATHLETE_SIZE);
      pixels.data.set(rasterAthletePortrait({identity:athlete.id,number:athlete.number,color:color(uniform),trim:color(trim),flagColor:side==='home'?0xffdf51:0x9cf6ff}));
      ctx.putImageData(pixels,0,0);url=canvas.toDataURL('image/png');
      if(this.playerPortraits.size>=80)this.playerPortraits.delete(this.playerPortraits.keys().next().value!);
    }else this.playerPortraits.delete(key);
    this.playerPortraits.set(key,url);
    const img=element(this.doc,'img','hd-athlete-portrait');img.src=url;img.alt='';img.width=ATHLETE_SIZE;img.height=ATHLETE_SIZE;img.decoding='async';
    return img;
  }
  private render(cue:BroadcastCue|undefined, sim:Simulation, options:HdBroadcastOptions){
    this.layer.hidden=!cue;this.card.replaceChildren();this.particles.replaceChildren();
    if(!cue)return;
    this.layer.dataset.cue=cue.kind;
    this.card.className='hd-broadcast-card hd-broadcast-'+cue.kind;
    const doc=this.doc;
    if(cue.kind==='entrance'){
      const teamCard=(side:Side)=>{
        const team=side==='home'?sim.homeTeam:sim.awayTeam;
        const card=element(doc,'div','hd-enter-team hd-enter-'+side);
        card.style.setProperty('--uniform',color(options.colors[side]));card.style.setProperty('--uniform-trim',color(team.trim));
        const players=element(doc,'div','hd-enter-formation');
        for(const [i,a] of sim.rosterLineupFor(side).offense.entries()){
          const figure=element(doc,'div','hd-enter-athlete');
          figure.style.setProperty('--delay',(i*65)+'ms');
          const trait=athleteTraits(a.id);
          figure.style.setProperty('--skin','#'+trait.skin.toString(16).padStart(6,'0'));
          figure.style.setProperty('--hair','#'+trait.hair.toString(16).padStart(6,'0'));
          const jersey=element(doc,'div','hd-enter-jersey');jersey.append(element(doc,'span','hd-enter-number',String(a.number)));
          figure.append(element(doc,'i','hd-enter-head'),jersey,element(doc,'i','hd-enter-legs'));
          players.append(figure);
        }
        card.append(players,element(doc,'strong','hd-enter-name',team.name));
        const star=sim.starOf(team.id);
        const featured=element(doc,'div','hd-enter-star');
        const portrait=this.portraitFor(star.athlete,options.colors[side],team.trim,side);
        if(portrait)featured.append(portrait);
        const starText=element(doc,'div','hd-enter-star-text');
        starText.append(element(doc,'strong','hd-star-name','★ '+star.athlete.name),element(doc,'small','hd-star-ability','#'+star.athlete.number+' · '+star.ability));
        featured.append(starText);card.append(featured);return card;
      };
      const center=element(doc,'div','hd-enter-center');
      center.append(element(doc,'small','hd-enter-kicker','MATCHDAY'),element(doc,'strong','hd-enter-versus','VS'),element(doc,'small','hd-enter-venue',options.venue));
      this.card.append(teamCard('home'),center,teamCard('away'));
    }else{
      const team=cue.side==='home'?sim.homeTeam:sim.awayTeam;
      this.card.style.setProperty('--celebrate',color(options.colors[cue.side]));
      this.card.style.setProperty('--celebrate-trim',color(team.trim));
      const points=element(doc,'span','hd-score-six','+6');
      const copy=element(doc,'div','hd-touchdown-copy');
      const meta=[team.name,cue.scorer,cue.yards!==undefined&&cue.yards>0?`${cue.yards} YDS`:undefined].filter(Boolean).join(' · ');
      copy.append(element(doc,'strong','hd-touchdown-title',cue.pickSix?'PICK SIX!':'TOUCHDOWN!'),element(doc,'small','hd-touchdown-team',meta));
      const scoringAthlete=[...sim.offense,...sim.defense].find(p=>p.athlete?.id===cue.scorerId&&p.athlete!==undefined)?.athlete;
      const portrait=scoringAthlete&&this.portraitFor(scoringAthlete,options.colors[cue.side],team.trim,cue.side);
      this.card.append(points);if(portrait)this.card.append(portrait);this.card.append(copy);
      // Confetti lives in an isolated, input-transparent layer behind the existing result panel.
      for(let i=0;i<36;i++){
        const p=element(doc,'i','hd-confetti');const left=(i*43+13)%97+1;
        p.style.setProperty('--left',left+'%');p.style.setProperty('--delay',((i*41)%490)+'ms');
        p.style.setProperty('--drift',((i*37)%90-45)+'px');p.style.setProperty('--angle',((i*53)%410-205)+'deg');
        p.style.setProperty('--particle',i%3===0?color(team.trim):i%3===1?color(options.colors[cue.side]):'#f4e7b2');
        this.particles.append(p);
      }
    }
  }
}
