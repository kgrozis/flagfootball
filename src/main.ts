import Phaser from 'phaser';
import { Simulation, PLAYS, FIELD, MAX_DRIVES, distance, type Player, type Point } from './simulation';
import { fieldPosition, type OpponentDrive } from './opponent';
import { project } from './projection';
import './style.css';

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
let sim = new Simulation();
const keys = new Set<string>();
const touch = new Set<string>();
const skin = [0xe2ad76, 0xa97149, 0xf1c797, 0x8f563d, 0xd8996d];
const order = ['1ST', '2ND', '3RD', '4TH'];
const movement = () => ({
  x: Number(keys.has('d') || keys.has('arrowright') || touch.has('right')) - Number(keys.has('a') || keys.has('arrowleft') || touch.has('left')),
  y: Number(keys.has('s') || keys.has('arrowdown') || touch.has('down')) - Number(keys.has('w') || keys.has('arrowup') || touch.has('up')),
});
function act() { sim = sim.action(); keys.delete(' '); sync(); }
function restart() { sim = new Simulation(); keys.clear(); touch.clear(); sync(); }
function punt() { sim.punt(); sync(); }
function pass(n: number) { sim.pass(n); sync(); }
function choose(n: number) { sim.selectPlay(n); sync(); }
get('action').addEventListener('click', act);
get('punt').addEventListener('click', punt);
get('restart').addEventListener('click', restart);
get('result-next').addEventListener('click', act);
window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (!['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright',' ','1','2','3','4','shift','p'].includes(k)) return;
  e.preventDefault(); keys.add(k);
  if (e.repeat) return;
  if (k === ' ') act();
  if (k === 'p') punt();
  if (k === 'shift') { sim.juke(); sync(); }
  if (/^[1-4]$/.test(k)) pass(Number(k));
});
window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => { keys.clear(); touch.clear(); });
document.querySelectorAll<HTMLButtonElement>('[data-move]').forEach(button => {
  const dir = button.dataset.move!;
  button.addEventListener('pointerdown', e => { e.preventDefault(); button.setPointerCapture(e.pointerId); touch.add(dir); button.classList.add('active'); });
  const release = () => { touch.delete(dir); button.classList.remove('active'); };
  button.addEventListener('pointerup', release); button.addEventListener('pointercancel', release); button.addEventListener('lostpointercapture', release);
});
function routeArt(index: number) {
  const play = PLAYS[index]!;
  const routeLines = play.routes.map((r,i) => {
    const coords = [{x:play.runner===i+1?-3.8:0,y:play.runner===i+1?play.runnerStartY!:[4,10,18,24][i]!},...r].map(p => [10 + p.x*2.4, 5+p.y*1.5]);
    return '<polyline points="'+coords.map(p=>p.join(',')).join(' ')+'" fill="none" stroke="'+(play.runner===i+1?'#b0f4a6':'#ffe383')+'" stroke-width="'+(play.runner===i+1?'2.7':'1.5')+'" stroke-linejoin="round"/><circle cx="'+coords[0]![0]+'" cy="'+coords[0]![1]+'" r="2" fill="#80bbff"/>';
  }).join('');
  return '<svg viewBox="0 0 76 52" aria-hidden="true"><path d="M10 0V52 M35 0V52 M60 0V52" stroke="#60826a" stroke-dasharray="3 3"/>'+routeLines+'</svg>';
}
const playbook = get('playbook');
PLAYS.forEach((p,i) => {
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'play-card '+p.kind;
  btn.innerHTML = routeArt(i)+'<span><span class="play-kind">'+p.kind.toUpperCase()+'</span><b>'+p.name+'</b><small>'+p.description+'</small></span>';
  btn.addEventListener('click', () => choose(i)); playbook.append(btn);
});
const passing = get('passing');
const passButtons = [1,2,3,4].map(n => {
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'pass-card';
  btn.innerHTML = '<b><kbd>'+n+'</kbd> Receiver '+n+'</b><small></small>';
  btn.addEventListener('click', () => pass(n)); passing.append(btn); return btn;
});
function setText(id: string, text: string) { const el = get(id); if (el.textContent !== text) el.textContent = text; }
function setButton(id: string, label: string) { const el = get(id); if (el.dataset.label !== label) { el.dataset.label = label; el.innerHTML = label; } }
let previousOpponent: OpponentDrive | null = null;
function syncOpponent() {
  const recap=sim.lastOpponentDrive;
  const visible=sim.phase==='opponent'&&!!recap;
  get('opponent-summary').hidden=!visible;
  if(!visible||recap===previousOpponent||!recap)return;
  previousOpponent=recap;
  const outcome={touchdown:'Touchdown',interception:'Interception',punt:'Punt',turnover:'Turnover on downs'}[recap.result];
  setText('opponent-result','RED HAWKS · POSSESSION '+sim.opponentDrives);
  setText('opponent-title',outcome+'!');
  setText('opponent-detail','Started at '+fieldPosition(recap.start,FIELD)+' · '+recap.plays.length+' plays');
  setText('opponent-points','+'+recap.points);
  const list=get('opponent-plays');list.replaceChildren();
  for(const play of recap.plays){
    const el=document.createElement('li'),down=document.createElement('span'),text=document.createElement('span');
    down.textContent=order[play.down-1]+' · '+fieldPosition(play.spot,FIELD);
    text.textContent=play.result==='incomplete'?'Incomplete pass':play.result==='interception'?'Pass intercepted':play.result==='punt'?play.yards+'-yard punt':(play.yards>=0?'+':'')+play.yards+' yd '+(play.kind==='pass'?'pass':'run')+(play.result==='touchdown'?' · TOUCHDOWN':'');
    el.append(down,text);list.append(el);
  }
}
function sync() {
  const ready = sim.phase === 'ready', finished = sim.phase === 'finished', result = sim.phase === 'result', opponent = sim.phase === 'opponent';
  const throwReady = sim.canPass;
  setText('score',String(sim.score).padStart(2,'0'));setText('opponent-score',String(sim.opponentScore).padStart(2,'0')); setText('drive','DRIVE '+sim.drive+' / '+MAX_DRIVES);
  setText('down', opponent ? 'CPU DRIVE' : result || finished ? (sim.result?.driveEnded ? 'DRIVE END' : 'PLAY END') : sim.mustPunt ? '4TH · PUNT' : order[sim.down-1]+' & '+(sim.target === FIELD.length ? 'GOAL' : Math.max(1,sim.target-sim.spot)));
  setText('spot',sim.spot === FIELD.midfield ? 'MIDFIELD' : sim.spot < FIELD.midfield ? 'OWN '+sim.spot+' YD' : 'OPP '+(FIELD.length-sim.spot)+' YD');
  setText('tds',String(sim.touchdowns)); setText('passing-stat',sim.completions+' / '+sim.attempts); setText('plays',String(sim.plays));
  setText('rush-yards',String(sim.rushingYards)); setText('defense-stat',sim.deflections+' / '+sim.interceptions);
  setText('punts',String(sim.punts));
  const rules = get('rules');
  rules.hidden = !(ready && (sim.noRunZone || sim.canPunt));
  rules.textContent = sim.mustPunt ? 'MANDATORY PUNT · Three offensive downs used in the second half.' : [sim.noRunZone?'PASS ONLY · Five-yard no-run zone.':'',sim.canPunt?'FOURTH DOWN · Go for it or punt with P.':''].filter(Boolean).join('  ');
  get('punt').hidden = !(sim.canPunt && !sim.mustPunt);
  setText('phase',({ready:'PRE-SNAP',live:'BALL LIVE',flight:'PASS IN AIR',punt:'PUNT IN AIR',result:'PLAY COMPLETE',opponent:'OPPONENT DRIVE',finished:'FINAL'})[sim.phase]);
  get('playbook').hidden = !ready || sim.mustPunt; passing.hidden = !(sim.play.kind==='pass' && (throwReady || sim.phase==='flight'));
  setText('panel-label', ready ? 'PLAYBOOK' : opponent ? 'POSSESSION REPORT' : 'ON THE FIELD');
  setText('panel-title', ready ? (sim.mustPunt?'Punt required':'Choose your play') : finished ? 'Game complete' : opponent ? 'Opponent drive summary' : result ? 'Review the play' : sim.phase === 'punt' ? 'Punt in the air' : sim.carrier === 0 ? 'Find an open receiver' : 'Run for the end zone!');
  Array.from(playbook.children).forEach((e,i)=>{e.classList.toggle('selected',i===sim.playIndex); e.setAttribute('aria-pressed',String(i===sim.playIndex)); (e as HTMLButtonElement).disabled = !sim.canSelectPlay(i);});
  passButtons.forEach((b,i)=>{
    const receiver = sim.offense[i+1]!;
    const open = Math.min(...sim.defense.map(d=>distance(d,receiver))) > 2.6;
    b.disabled = !throwReady; b.classList.toggle('open',open && throwReady);
    const text = !throwReady ? 'Unavailable' : open ? 'OPEN' : 'COVERED';
    if (b.lastElementChild!.textContent !== text) b.lastElementChild!.textContent = text;
  });
  setButton('action',ready ? (sim.mustPunt?'Punt ball <kbd>SPACE</kbd>':'Snap ball <kbd>SPACE</kbd>') : finished ? 'Play again' : opponent ? (sim.drive===MAX_DRIVES?'Final score <kbd>SPACE</kbd>':'Next drive <kbd>SPACE</kbd>') : result ? 'Continue <kbd>SPACE</kbd>' : sim.boostUsed ? 'Juke used' : 'Juke <kbd>SHIFT</kbd>');
  get<HTMLButtonElement>('action').disabled = (sim.phase === 'flight' || sim.phase === 'punt') || (sim.phase === 'live' && sim.boostUsed);
  setText('hint',ready ? (sim.mustPunt ? 'Press Space to punt. This ends your offensive drive.' : sim.play.kind==='run' ? 'Snap to hand off to the green route runner. Follow the lane or make your own cuts.' : 'Pick a pass or run play, then snap. Read the defense before throwing.'):finished?'Five drives each are in the books. Play again to improve your score.':opponent?'Review their possession, then press Space to return to your offense.':result?'Press Space or continue to the next play.':sim.phase==='punt'?'Punt traveling downfield. The next drive begins after the kick.':sim.phase==='flight'?'The ball is in the air. Get ready to run after the catch.':throwReady?'Pass with 1–4, click a receiver, or use the receiver buttons. The QB cannot cross the blue line; throw before the rush arrives.':'Move with WASD or arrows. Race downfield and use your one juke to escape!');
  syncOpponent();
  get('result').hidden = !(result || finished);
  if (result || finished) {
    setText('result-label',finished ? 'FINAL SCORE' : sim.result?.outcome === 'touchdown' ? 'SIX POINTS!' : 'PLAY COMPLETE');
    setText('result-title',finished ? (sim.score>sim.opponentScore?'YOU WIN!':sim.score<sim.opponentScore?'RED HAWKS WIN':'TIE GAME')+' '+sim.score+'–'+sim.opponentScore : sim.result?.title ?? '');
    setText('result-detail',finished ? sim.touchdowns+' touchdowns · '+sim.completions+'/'+sim.attempts+' passing · '+sim.rushingYards+' rush yards · '+sim.punts+' punts' : sim.result?.detail ?? '');
    setButton('result-next',finished?'Play again <kbd>SPACE</kbd>':sim.result?.driveEnded?'Opponent drive <kbd>SPACE</kbd>':'Next play <kbd>SPACE</kbd>');
  }
}

class FieldScene extends Phaser.Scene {
  private field!: Phaser.GameObjects.Graphics;
  private markers!: Phaser.GameObjects.Graphics;
  private actors!: Phaser.GameObjects.Graphics;
  private labels: Phaser.GameObjects.Text[] = [];
  private timer = 0;
  create() {
    this.field = this.add.graphics(); this.paintField();
    this.markers = this.add.graphics(); this.actors = this.add.graphics();
    for (let i=0;i<5;i++) this.labels.push(this.add.text(0,0,i ? String(i) : 'QB',{fontFamily:'monospace',fontSize:'12px',fontStyle:'bold',color:'#172631',backgroundColor:'#f2df96',padding:{x:4,y:2}}).setOrigin(.5,1).setDepth(4));
    this.input.on('pointerdown',(pointer: Phaser.Input.Pointer) => {
      if (sim.phase !== 'live') return;
      const targets = sim.offense.slice(1).map(p=>({p, d:Math.hypot(pointer.x-project(p).x,pointer.y-(project(p).y-15))})).sort((a,b)=>a.d-b.d);
      if (targets[0] && targets[0].d < 30) pass(targets[0].p.id);
    });
    sync();
  }
  private quad(g: Phaser.GameObjects.Graphics, x1:number,y1:number,x2:number,y2:number,color:number,alpha=1) {
    const points = [project({x:x1,y:y1}),project({x:x2,y:y1}),project({x:x2,y:y2}),project({x:x1,y:y2})];
    g.fillStyle(color,alpha); g.fillPoints(points,true);
  }
  private line(g: Phaser.GameObjects.Graphics,a:Point,b:Point,color:number,width=2,alpha=1) {
    const p=project(a),q=project(b); g.lineStyle(width,color,alpha);g.lineBetween(p.x,p.y,q.x,q.y);
  }
  private paintField() {
    const g=this.field;
    g.fillStyle(0x203d32);g.fillRect(0,0,1100,570);
    // Original procedural stadium: terraces, crowd pixels and a red running track.
    this.quad(g,-12,-6,72,34,0x253d35);
    this.quad(g,-10,-4,70,32,0x80483b); this.quad(g,-9,-3,69,31,0x9d5a48);
    this.quad(g,-8,-1.6,68,29.6,0x528646);
    for (let row=0;row<4;row++) for(let i=0;i<99;i++){
      const x=-11+i*.83, y=-6.6-row*1.65;
      const p=project({x,y});g.fillStyle((row%2) ? 0x39594c:0x304a42);g.fillRect(p.x-2,p.y,12,6);
      const pick=(i*31+row*7)%11;
      const color=[0x749d95,0xdcb978,0x789dd3,0xa8b7a0,0xb65d4e][pick%5]!;
      g.fillStyle(color);g.fillRect(p.x,p.y-4,4,4);g.fillStyle(0x9eaa94);g.fillRect(p.x+5,p.y-1,4,3);
    }
    for(let x=0;x<FIELD.length;x+=5) this.quad(g,x,0,x+5,FIELD.width,(x/5)%2?0x377d4b:0x438b52);
    // Grass texture in perspective with deterministic scattered pixels.
    for(let i=0;i<1400;i++){
      const x=(i*31.573)%60,y=(i*17.177)%28,p=project({x,y});
      g.fillStyle(i%2?0x75a45e:0x1c5536,.23);g.fillRect(p.x,p.y,3,1);
    }
    this.quad(g,-7,0,0,28,0x294a88);this.quad(g,60,0,67,28,0x973f38);
    for(let x=0;x<=60;x+=5){
      this.line(g,{x,y:0},{x,y:28},0xdcebd2,x%10===0?2:1,.72);
      if(x>0 && x<60 && x%10===0) for(const y of [2,26]){
        const p=project({x,y});
        this.add.text(p.x,p.y,String(x<=30?x:60-x),{fontFamily:'monospace',fontSize:'15px',fontStyle:'bold',color:'#d6ead0'}).setOrigin(.5).setRotation(-.23);
      }
    }
    for(let x=1;x<60;x++) for(const y of [11.5,16.5]) this.line(g,{x,y:y-.35},{x,y:y+.35},0xdfebcf,1,.7);
    this.line(g,{x:-7,y:0},{x:67,y:0},0xf0f3df,3);
    this.line(g,{x:-7,y:28},{x:67,y:28},0xf0f3df,3);
    for(const x of [-7,0,60,67]) this.line(g,{x,y:0},{x,y:28},0xf0f3df,3);
    for (const [x,name] of [[-3.5,'LAKE CITY'],[63.5,'RED HAWKS']] as const) {
      const p=project({x,y:14});
      this.add.text(p.x,p.y,name,{fontFamily:'monospace',fontSize:'24px',fontStyle:'bold',color:'#f0e3b9',stroke:'#213d35',strokeThickness:1}).setOrigin(.5).setRotation(.99);
    }
    // Center-field crest, drawn directly (not a licensed logo).
    const p=project({x:30,y:14});
    g.fillStyle(0xe7e1b5,.8);g.fillPoints([{x:p.x,y:p.y-17},{x:p.x+22,y:p.y-5},{x:p.x+12,y:p.y+15},{x:p.x-22,y:p.y+5}],true);
    g.fillStyle(0x315d52);g.fillPoints([{x:p.x,y:p.y-11},{x:p.x+15,y:p.y-3},{x:p.x+8,y:p.y+9},{x:p.x-15,y:p.y+3}],true);
    this.add.text(16,535,'RF  /  60 YARD FIELD',{fontFamily:'monospace',fontSize:'11px',color:'#9bb39e'}).setOrigin(0);
    // Paint the dynamic overlays and sprites above static yard numbers.
  }
  private drawRoutes(){
    const g=this.markers;
    g.clear();
    for(const x of [FIELD.midfield-5,FIELD.length-5]){
      this.quad(g,x,0,x+5,FIELD.width,0xf2a65a,sim.noRunZone && sim.spot>=x && sim.spot<x+5 ? .38 : .20);
      this.line(g,{x,y:0},{x,y:FIELD.width},0xf2a65a,1,.65);
    }
    this.line(g,{x:sim.spot,y:0},{x:sim.spot,y:28},0x65d4ff,3,.95);
    this.line(g,{x:sim.target,y:0},{x:sim.target,y:28},0xffdc6c,3,.95);
    if(sim.phase!=='ready'||sim.mustPunt)return;
    for(const player of sim.offense.slice(1)){
      let previous:Point=player;
      for(const end of player.route){
        const d=distance(previous,end), segments=Math.max(1,Math.ceil(d/1.2));
        for(let j=0;j<segments;j+=2){
          const start=j/segments, finish=Math.min(1,(j+1)/segments);
          this.line(g,{x:previous.x+(end.x-previous.x)*start,y:previous.y+(end.y-previous.y)*start},{x:previous.x+(end.x-previous.x)*finish,y:previous.y+(end.y-previous.y)*finish},sim.play.runner===player.id?0xb0f4a6:0xffef94,sim.play.runner===player.id?3:2,.85);
        }
        previous=end;
      }
      const p=project(previous);g.fillStyle(sim.play.runner===player.id?0xb0f4a6:0xffef94);g.fillCircle(p.x,p.y,3);
    }
  }
  private drawPlayer(player:Player,time:number){
    const g=this.actors,p=project(player),x=Math.round(p.x),y=Math.round(p.y);
    const home=player.team==='home';
    const c=home?0x4a86e8:0xe76853, shade=home?0x263e86:0x923a35;
    const active=home&&player.id===sim.carrier&&(sim.phase==='live'||sim.phase==='ready');
    const stride=player.running?Math.floor(time/90)%2:0;
    g.fillStyle(0x142c23,.5);g.fillEllipse(x,y+2,23,8);
    if(active){
      g.lineStyle(2,sim.boost>0?0xffe383:0xb6ff8e);g.strokeEllipse(x,y+1,30,12);
      if(sim.boost>0){g.fillStyle(0xffe383);g.fillRect(x-15,y-5,5,2);g.fillRect(x-20,y-1,5,2);}
    }
    const rect=(rx:number,ry:number,w:number,h:number,color:number)=>{g.fillStyle(color);g.fillRect(x+rx,y+ry,w,h);};
    // Pixel silhouettes: head, jersey, shorts, two feet and two contrasting flags.
    rect(-6,-29,12,8,0x17252c);rect(-4,-26,8,8,skin[(player.id+(home?0:2))%5]!);
    rect(-5,-28,10,3,0x242932);rect(-8,-19,16,13,0x172831);rect(-7,-18,14,11,c);
    rect(-9,-16,3,8,skin[player.id%5]!);rect(6,-16,3,8,skin[player.id%5]!);
    rect(-5,-16,10,3,0xf0e9d0);rect(-1,-13,2,5,shade);rect(-7,-8,14,5,shade);
    rect(-9,-8,3,7,0xffe383);rect(6,-8,3,7,0xffe383);
    rect(-5,-4,4,4+stride*2,0xe6e9cb);rect(2,-4,4,6-stride*2,0xe6e9cb);
    rect(-6,stride*2,6,2,0x19252a);rect(2,2-stride*2,6,2,0x19252a);
    if(active) {
      rect(8,-16,7,4,0x613d26);rect(9,-17,5,6,0xa56339);rect(11,-16,1,4,0xe8ddbb);
    }
  }
  update(time:number,delta:number){
    sim.step(delta/1000,movement()); this.drawRoutes(); this.actors.clear();
    const players=[...sim.offense,...sim.defense].sort((a,b)=>project(a).y-project(b).y);
    for(const p of players)this.drawPlayer(p,time);
    for(const p of sim.offense){
      const label=this.labels[p.id]!;const point=project(p);
      label.setPosition(point.x,point.y-31);
      label.setText(p.id===0?'QB':sim.play.runner===p.id?'RB':String(p.id));
      label.setVisible((sim.phase==='ready'&&!sim.mustPunt)||(sim.phase==='live'&&sim.carrier===0));
      label.setBackgroundColor(p.id===0||sim.play.runner===p.id?'#b7f4a3':'#f2df96');
    }
    if(sim.flight || sim.deadBall){
      const p=project(sim.ball),h=sim.flight?sim.ballHeight:3;
      this.actors.fillStyle(0x19352c,.4);this.actors.fillEllipse(p.x,p.y,9,4);
      this.actors.fillStyle(0x3d281b);this.actors.fillEllipse(p.x,p.y-h,12,8);
      this.actors.fillStyle(0xc58852);this.actors.fillEllipse(p.x,p.y-h,9,5);
      this.actors.lineStyle(1,0xf7e8ba);this.actors.lineBetween(p.x-1,p.y-h-2,p.x+1,p.y-h+2);
    }
    this.timer+=delta; if(this.timer>75){sync();this.timer=0;}
  }
}
new Phaser.Game({
  type: Phaser.CANVAS,
  width:1100,height:570,parent:'game',
  backgroundColor:'#203d32',pixelArt:true,antialias:false,
  scene:FieldScene,
  audio:{noAudio:true},
  scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH}
});
sync();
