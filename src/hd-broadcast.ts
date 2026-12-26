import type { Simulation, Phase } from './simulation';
import type { Side } from './timeouts';
import type { Athlete } from './rosters';
import { ATHLETE_SIZE, rasterAthlete, rasterAthletePortrait } from './hd-athletes';
import './hd-broadcast.css';

/** Broadcast timing is purely presentational. It never pauses the simulation or changes the controls. */
export type TurnoverKind='interception'|'downs'|'safety';
export type BroadcastCue =
  | { kind:'entrance'; until:number }
  | { kind:'touchdown'; until:number; side:Side; pickSix:boolean; scorer?:string; scorerId?:string; yards?:number }
  | { kind:'breakaway'; until:number; side:Side }
  | { kind:'turnover'; until:number; side:Side; turnover:TurnoverKind }
  | { kind:'halftime'; until:number }
  | { kind:'overtime'; until:number }
  | { kind:'championship'; until:number; side?:Side };

export interface BroadcastFrame {
  match:object; visible:boolean; blocked:boolean; replay:boolean; phase:Phase; plays:number;
  score:number; opponentScore:number; possession:Side; conversion:boolean;
  touchdown:boolean; pickSix:boolean; scorer?:string; scorerId?:string; yards?:number;
  breakaway?:boolean; returning?:boolean; turnover?:TurnoverKind;
  halftime?:boolean; overtime?:boolean; championship?:boolean;
}

export const ENTRANCE_DURATION = 3600;
export const TOUCHDOWN_DURATION = 3400;
export const EVENT_DURATION=2600;
export function actualPossession(possession:Side, returning:boolean):Side {
  return returning ? (possession==='home'?'away':'home') : possession;
}

/**
 * Local presentation-only tracker. Repeated online snapshots use the same
 * play/score or match transition key. Skip, timeout and replay cannot retrigger
 * a consumed event or affect the clock/score/controls.
 */
export class BroadcastTimeline {
  private match?:object;
  private entrancePending=true;
  private lastKeys:Partial<Record<BroadcastCue['kind'],string>>={};
  private downEpoch=0;private priorPhase?:Phase;
  private cue?:BroadcastCue;
  dismiss(){this.cue=undefined;this.entrancePending=false;}
  sync(frame:BroadcastFrame, now:number):BroadcastCue|undefined {
    if(this.match!==frame.match){
      this.match=frame.match;this.entrancePending=true;this.lastKeys={};this.cue=undefined;this.priorPhase=undefined;this.downEpoch=0;
    }
    const ready=frame.phase==='strategy'||frame.phase==='ready';
    const pregame=ready&&frame.plays===0&&!frame.halftime&&!frame.overtime;
    const live=frame.phase==='live';
    const result=frame.phase==='result'&&!frame.conversion;
    const scored=result&&(frame.touchdown||frame.pickSix);
    const turned=result&&!scored&&frame.turnover;
    const halftime=ready&&!!frame.halftime&&frame.plays>0;
    const overtime=ready&&!!frame.overtime;
    const championship=frame.phase==='finished'&&!!frame.championship;
    const breakout=live&&!!frame.breakaway;
    const newEvent=(kind:BroadcastCue['kind'],key:string,active:boolean)=>{
      if(!active||this.lastKeys[kind]===key)return false;
      this.lastKeys[kind]=key;return true;
    };
    // sim.plays counts the user's ordinary offensive downs; away possessions,
    // conversions and punts may share that value. Observe actual phase edges to
    // give each down its own presentation epoch. Result/repeated/replay updates
    // do not increment it, and the play counter also handles skipped snapshots.
    const playPhase=(p:Phase|undefined)=>p==='live'||p==='flight'||p==='result';
    if(playPhase(frame.phase)&&!playPhase(this.priorPhase))this.downEpoch++;
    this.priorPhase=frame.phase;
    const playKey=this.downEpoch+':'+frame.plays,scoreKey=playKey+':'+frame.score+':'+frame.opponentScore;
    // Consume events even on hidden, timeout or replay frames. A skipped
    // celebration should never flash when the overlay closes.
    const finishNew=newEvent('championship','final',championship);
    const scoreNew=newEvent('touchdown',scoreKey,scored);
    const turnoverNew=newEvent('turnover',playKey+':'+frame.turnover,!!turned);
    const breakawayNew=newEvent('breakaway',playKey,breakout);
    const halfNew=newEvent('halftime','half',halftime);
    const overtimeNew=newEvent('overtime','ot',overtime);
    if(!pregame)this.entrancePending=false;
    if(!frame.visible||frame.blocked||frame.replay){this.cue=undefined;return;}
    if(this.cue){
      const active=this.cue.kind==='entrance'?pregame:this.cue.kind==='touchdown'?scored:
        this.cue.kind==='turnover'?!!turned:this.cue.kind==='breakaway'?live:
        this.cue.kind==='halftime'?halftime:this.cue.kind==='overtime'?overtime:championship;
      if(now>=this.cue.until||!active)this.cue=undefined;
    }
    if(finishNew){
      const side=frame.score===frame.opponentScore?undefined:frame.score>frame.opponentScore?'home':'away';
      this.cue={kind:'championship',until:now+ENTRANCE_DURATION,...(side?{side}:{} as {side?:Side})};
    }else if(scoreNew){
      this.cue={kind:'touchdown',until:now+TOUCHDOWN_DURATION,side:actualPossession(frame.possession,frame.pickSix),pickSix:frame.pickSix,scorer:frame.scorer,scorerId:frame.scorerId,yards:frame.yards};
    }else if(turnoverNew&&frame.turnover){
      this.cue={kind:'turnover',until:now+EVENT_DURATION,side:actualPossession(frame.possession,true),turnover:frame.turnover};
    }else if(breakawayNew){
      this.cue={kind:'breakaway',until:now+EVENT_DURATION,side:actualPossession(frame.possession,!!frame.returning)};
    }else if(halfNew){this.cue={kind:'halftime',until:now+EVENT_DURATION};}
    else if(overtimeNew){this.cue={kind:'overtime',until:now+EVENT_DURATION};}
    else if(pregame&&this.entrancePending){
      this.entrancePending=false;this.cue={kind:'entrance',until:now+ENTRANCE_DURATION};
    }
    return this.cue;
  }
}

export interface HdBroadcastOptions {
  visible:boolean; replay:boolean; blocked:boolean;
  colors:{home:string;away:string}; venue:string;
  /** True only for the league championship match (not arbitrary playoffs). */
  championship?:boolean;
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
  private readonly entranceAtlases=new Map<string,string>();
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
      scorer:scorer?.name,scorerId:scorer?.id,yards:sim.returnTouchdown?sim.returnYards:sim.result?.yards,
      breakaway:/breaks free|open field|picked off!/i.test(sim.announcement),returning:!!sim.returning,
      turnover:sim.result?.outcome==='interception'?'interception':sim.result?.outcome==='safety'?'safety':/turnover on downs/i.test(sim.result?.title??'')?'downs':undefined,
      halftime:sim.halftime,overtime:sim.overtime,championship:options.championship},now);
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
  /** Four native pose frames form a tiny source strip; the roster artwork
   * walks out of the tunnel with its real visual identity. Offscreen only. */
  private entranceAtlas(a:Athlete,uniform:string,trim:string,side:Side):string|undefined{
    const key=JSON.stringify([a.id,a.number,uniform,trim,side]);
    let url=this.entranceAtlases.get(key);
    if(!url){
      const c=this.doc.createElement('canvas');c.width=ATHLETE_SIZE*4;c.height=ATHLETE_SIZE;
      const ctx=c.getContext('2d');if(!ctx)return undefined;
      const appearance={identity:a.id,number:a.number,color:color(uniform),trim:color(trim),flagColor:side==='home'?0xffdf51:0x9cf6ff};
      for(let i=0;i<4;i++){
        const pixels=ctx.createImageData(ATHLETE_SIZE,ATHLETE_SIZE);
        pixels.data.set(rasterAthlete(appearance,side==='home'?'SE':'SW','run',i*3));
        ctx.putImageData(pixels,i*ATHLETE_SIZE,0);
      }
      url=c.toDataURL('image/png');
      if(this.entranceAtlases.size>=24)this.entranceAtlases.delete(this.entranceAtlases.keys().next().value!);
    }else this.entranceAtlases.delete(key);
    this.entranceAtlases.set(key,url);return url;
  }
  private render(cue:BroadcastCue|undefined, sim:Simulation, options:HdBroadcastOptions){
    this.layer.hidden=!cue;this.layer.setAttribute('aria-hidden',String(cue?.kind!=='entrance'));this.card.replaceChildren();this.particles.replaceChildren();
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
          const figure=element(doc,'div','hd-enter-athlete hd-enter-raster');
          figure.style.setProperty('--delay',(i*90)+'ms');
          const sprite=element(doc,'div','hd-enter-sprite'),atlas=this.entranceAtlas(a,options.colors[side],team.trim,side);
          if(atlas)sprite.style.backgroundImage='url("'+atlas+'")';
          figure.append(sprite);players.append(figure);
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
      const skip=element(doc,'button','hd-entrance-skip','Skip');skip.type='button';skip.setAttribute('aria-label','Skip team entrance');
      skip.addEventListener('click',()=>{this.timeline.dismiss();this.cue=undefined;this.render(undefined,sim,options);});
      center.append(skip);this.card.append(teamCard('home'),center,teamCard('away'));
    }else if(cue.kind==='touchdown'){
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
    }else{
      const side='side' in cue?cue.side:undefined,team=side?(side==='home'?sim.homeTeam:sim.awayTeam):undefined;
      if(side&&team){this.card.style.setProperty('--event-club',color(options.colors[side]));this.card.style.setProperty('--event-trim',color(team.trim));}
      else {this.card.style.setProperty('--event-club','#2a4e65');this.card.style.setProperty('--event-trim','#e4cc8a');}
      const heading=cue.kind==='breakaway'?'BREAKAWAY':cue.kind==='turnover'?(cue.turnover==='interception'?'INTERCEPTION':cue.turnover==='safety'?'SAFETY · +2':'TURNOVER ON DOWNS'):
        cue.kind==='halftime'?'HALFTIME':cue.kind==='overtime'?'OVERTIME':team?'CHAMPION':'CHAMPIONSHIP FINAL';
      const detail=cue.kind==='halftime'||cue.kind==='championship'?sim.homeTeam.abbr+' '+sim.score+' · '+sim.opponentScore+' '+sim.awayTeam.abbr:
        cue.kind==='overtime'?'Extra possessions · '+sim.homeTeam.abbr+' '+sim.score+'–'+sim.opponentScore+' '+sim.awayTeam.abbr:team?.name??'';
      this.card.classList.add('hd-broadcast-event');
      const content=element(doc,'div','hd-event-copy');content.append(element(doc,'strong','hd-event-title',heading),element(doc,'small','hd-event-detail',cue.kind==='championship'&&team?team.name+' · '+detail:detail));
      this.card.append(content);
      if(cue.kind==='championship'&&team)this.card.classList.add('hd-championship-winner');
    }
  }
}
