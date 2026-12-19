import { WEATHER, formatGameDate, exhibitionDate, weatherFromRoll } from './match-day';
import { OFFENSE_STRATEGIES, DEFENSE_STRATEGIES, type OffenseStrategy, type DefenseStrategy } from './coaching';
import { renderRoster } from './roster-ui';
import Phaser from 'phaser';
import { Simulation, FIELD, MAX_DRIVES, distance, type Player, type Point, type DefenseMode, type MatchSettings } from './simulation';
import { fieldPosition, type OpponentDrive } from './opponent';
import { project } from './projection';
import { matchupColors } from './teams';
import { LeagueUI } from './league-ui';
import './style.css';

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
let sim = new Simulation(Math.random,'play',{coaching:true,date:exhibitionDate(),weather:weatherFromRoll(Math.random(),10),penalties:true});
let colors=matchupColors(sim.homeTeam,sim.awayTeam);
let phaserGame:Phaser.Game|undefined;
const league:LeagueUI=new LeagueUI(startMatch,():boolean=>{
  // Only unfinished season matches need explicit confirmation; exhibition results are disposable.
  return !league.seasonMatch||sim.phase==='finished'||sim.plays===0||window.confirm('Leave this match? Completed season games are saved; this unfinished match will restart.');
},()=>{keys.clear();touch.clear();phaserGame?.scale.refresh();sync();});
function startMatch(settings:MatchSettings){
  sim=new Simulation(Math.random,sim.defenseMode,{...settings,coaching:true,date:settings.date??exhibitionDate(),weather:settings.weather??weatherFromRoll(Math.random(),10),penalties:true});colors=matchupColors(sim.homeTeam,sim.awayTeam);
  keys.clear();touch.clear();sync();
}
const hex=(c:string)=>parseInt(c.slice(1),16);
const darken=(c:number,k:number)=>((Math.round((c>>16&255)*k)<<16)|(Math.round((c>>8&255)*k)<<8)|Math.round((c&255)*k));
const keys = new Set<string>();
const touch = new Set<string>();
const skin = [0xe2ad76, 0xa97149, 0xf1c797, 0x8f563d, 0xd8996d];
const order = ['1ST', '2ND', '3RD', '4TH'];
const screenX=(x:number)=>sim.onDefense?FIELD.length-x:x;
const projectLive=(p:Point)=>project({x:screenX(p.x),y:p.y});
const movement = () => ({
  x: (sim.onDefense?-1:1)*(Number(keys.has('d') || keys.has('arrowright') || touch.has('right')) - Number(keys.has('a') || keys.has('arrowleft') || touch.has('left'))),
  y: Number(keys.has('s') || keys.has('arrowdown') || touch.has('down')) - Number(keys.has('w') || keys.has('arrowup') || touch.has('up')),
});
function act() {
  if(!league.inGame)return;
  if(sim.phase==='finished'&&league.seasonMatch){league.recordIfFinished(sim);league.returnToSeason();return;}
  sim = sim.action(); keys.delete(' '); sync();
}
function restart() {
  if(sim.phase==='finished'&&league.seasonMatch){league.returnToSeason();return;}
  if(league.seasonMatch&&sim.plays>0&&!window.confirm('Restart this unfinished season game?'))return;
  startMatch(sim.settings);
}
function punt() { if(!sim.onDefense)sim.punt(); sync(); }
function pass(n:number){if(sim.phase==='conversion'&&(n===1||n===2))sim.chooseConversion(n);else if(sim.onDefense)sim.switchDefender(n-1);else sim.pass(n);sync();}
function selectDefense(n:number){sim.selectDefense(n);sync();}
function switchDefender(n?:number){sim.switchDefender(n);sync();}
function contest(){sim.contest();sync();}
function boost(){sim.juke();sync();}
function conversion(n:1|2){sim.chooseConversion(n);sync();}
function choose(n: number) { sim.selectPlay(n); sync(); }
get('action').addEventListener('click', act);
get('punt').addEventListener('click',punt);
get('switch-defender').addEventListener('click',()=>switchDefender());
get('contest-pass').addEventListener('click',contest);
get('sprint').addEventListener('click',boost);
get('try-one').addEventListener('click',()=>conversion(1));
get('try-two').addEventListener('click',()=>conversion(2));
get<HTMLSelectElement>('defense-mode').addEventListener('change',e=>{sim.setDefenseMode((e.target as HTMLSelectElement).value as DefenseMode);sync();});
get('restart').addEventListener('click', restart);
get('result-next').addEventListener('click', act);
window.addEventListener('keydown', e => {
  if(!league.inGame)return;
  const k = e.key.toLowerCase();
  if(k==='tab'){if(sim.defenseCanAct){e.preventDefault();if(!e.repeat)switchDefender();}return;}
  if(e.target instanceof HTMLSelectElement||((sim.phase==='strategy')&&e.target instanceof HTMLButtonElement&&e.target.classList.contains('strategy-card')))return;
  if (!['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright',' ','1','2','3','4','5','shift','p','e'].includes(k)) return;
  e.preventDefault(); keys.add(k);
  if (e.repeat) return;
  if (k === ' ') act();
  if (k === 'p'&&!sim.onDefense) punt();
  if(k==='e')contest();
  if (k === 'shift') { sim.juke(); sync(); }
  if (/^[1-5]$/.test(k)) pass(Number(k));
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
  const play = sim.offensivePlaybook[index]!;
  const routeLines = play.routes.map((r,i) => {
    const coords = [{x:play.runner===i+1?-3.8:0,y:play.runner===i+1?play.runnerStartY!:[4,10,18,24][i]!},...r].map(p => [10 + p.x*2.4, 5+p.y*1.5]);
    return '<polyline points="'+coords.map(p=>p.join(',')).join(' ')+'" fill="none" stroke="'+(play.runner===i+1?'#b0f4a6':'#ffe383')+'" stroke-width="'+(play.runner===i+1?'2.7':'1.5')+'" stroke-linejoin="round"/><circle cx="'+coords[0]![0]+'" cy="'+coords[0]![1]+'" r="2" fill="#80bbff"/>';
  }).join('');
  return '<svg viewBox="0 0 76 52" aria-hidden="true"><path d="M10 0V52 M35 0V52 M60 0V52" stroke="#60826a" stroke-dasharray="3 3"/>'+routeLines+'</svg>';
}
const playbook = get('playbook');
function renderPlaybooks(){
playbook.replaceChildren();
sim.offensivePlaybook.forEach((p,i) => {
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'play-card '+p.kind;
  btn.innerHTML = routeArt(i)+'<span><span class="play-kind">'+p.kind.toUpperCase()+'</span><b>'+p.name+'</b><small>'+p.description+'</small></span>';
  btn.addEventListener('click', () => choose(i)); playbook.append(btn);
});
}
const passing = get('passing');
const passButtons = [1,2,3,4].map(n => {
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'pass-card';
  btn.innerHTML = '<b><kbd>'+n+'</kbd> Receiver '+n+'</b><small></small>';
  btn.addEventListener('click', () => pass(n)); passing.append(btn); return btn;
});
const defenseBook=get('defense-playbook');
function renderDefenseBook(){
defenseBook.replaceChildren();
sim.defensivePlaybook.forEach((p,i)=>{
  const btn=document.createElement('button');btn.type='button';btn.className='coverage-card';
  const art=p.lanes.map((y,n)=>'<circle cx="'+(10+p.offsets[n]!*3.5)+'" cy="'+(5+y*1.5)+'" r="3" fill="'+(n===0?'#b7f4a3':'#87b8ff')+'"/>').join('');
  btn.innerHTML='<svg viewBox="0 0 76 52" aria-hidden="true"><path d="M10 0V52 M35 0V52 M60 0V52" stroke="#60826a" stroke-dasharray="3 3"/>'+art+'</svg><span><b>'+p.name+'</b><small>'+p.description+'</small></span>';
  btn.addEventListener('click',()=>selectDefense(i));defenseBook.append(btn);
});
}
const defenderButtons=Array.from({length:5},(_,i)=>{
  const btn=document.createElement('button');btn.type='button';btn.className='defender-btn';btn.textContent=String(i+1)+' · DB';
  btn.addEventListener('click',()=>switchDefender(i));get('defender-buttons').append(btn);return btn;
});
for(const [id,strategies] of [['offense-strategies',OFFENSE_STRATEGIES],['defense-strategies',DEFENSE_STRATEGIES]] as const){
  for(const [key,strategy] of Object.entries(strategies)){
    const b=document.createElement('button');b.className='strategy-card';b.dataset.strategy=key;
    b.append(Object.assign(document.createElement('b'),{textContent:strategy.label}),Object.assign(document.createElement('small'),{textContent:strategy.description}));
    b.addEventListener('click',()=>{sim.setStrategy(id==='offense-strategies'?key as OffenseStrategy:sim.offenseStrategy,id==='defense-strategies'?key as DefenseStrategy:sim.defenseStrategy);sync();});
    get(id).append(b);
  }
}
let matchKey='';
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
  setText('opponent-result',sim.awayTeam.name.toUpperCase()+' · POSSESSION '+sim.opponentDrives);
  setText('opponent-title',outcome+'!');
  setText('opponent-detail','Started at '+fieldPosition(recap.start,FIELD)+' · '+recap.plays.length+' plays'+(recap.conversion?' · '+recap.conversion.attempt+'-point try '+(recap.conversion.success?'good':'failed'):''));
  setText('opponent-points','+'+recap.points);
  const list=get('opponent-plays');list.replaceChildren();
  for(const play of recap.plays){
    const el=document.createElement('li'),down=document.createElement('span'),text=document.createElement('span');
    down.textContent=order[play.down-1]+' · '+fieldPosition(play.spot,FIELD);
    text.textContent=play.result==='penalty'?'⚑ '+play.penalty+' · '+(play.yards>=0?'+':'')+play.yards+' yd':play.result==='incomplete'?'Incomplete pass':play.result==='defended'?'Pass knocked down':play.result==='interception'?'Pass intercepted':play.result==='punt'?'Punt declared · receiving team own 5':(play.yards>=0?'+':'')+play.yards+' yd '+(play.kind==='pass'?'pass':'run')+(play.result==='touchdown'?' · TOUCHDOWN':'');
    el.append(down,text);list.append(el);
  }
}
function sync(){
  const ready=sim.phase==='ready',finished=sim.phase==='finished',result=sim.phase==='result',opponent=sim.phase==='opponent',conversion=sim.phase==='conversion';
  const defense=sim.onDefense, live=sim.phase==='live', flight=sim.phase==='flight', coaching=sim.phase==='strategy';
  const key=sim.homeTeam.id+'|'+sim.awayTeam.id;
  if(matchKey!==key){matchKey=key;renderPlaybooks();renderDefenseBook();renderRoster(get('home-roster'),sim.homeTeam.id);renderRoster(get('away-roster'),sim.awayTeam.id);setText('home-roster-title',sim.homeTeam.name);setText('away-roster-title',sim.awayTeam.name);}
  get('strategy-choices').hidden=!coaching;
  for(const [id,selected] of [['offense-strategies',sim.offenseStrategy],['defense-strategies',sim.defenseStrategy]])for(const b of Array.from(get(id!).querySelectorAll<HTMLButtonElement>('button'))){const active=b.dataset.strategy===selected;b.classList.toggle('selected',active);b.setAttribute('aria-pressed',String(active));}
  const tryPoints=sim.conversionPoints;
  league.recordIfFinished(sim);
  setText('home-name',sim.homeTeam.name.toUpperCase());setText('away-name',sim.awayTeam.name.toUpperCase());
  get('home-dot').style.background=colors.home;get('away-dot').style.background=colors.away;
  setText('game-date',formatGameDate(sim.date));setText('game-weather',sim.weather.label.toUpperCase());setText('game-format',league.gameFormat);setText('game-difficulty',sim.difficulty.label.toUpperCase());
  setText('restart',finished&&league.seasonMatch?'Season dashboard':league.seasonMatch?'↻ Restart match':'↻ New game');
  setText('score',String(sim.score).padStart(2,'0'));setText('opponent-score',String(sim.opponentScore).padStart(2,'0'));
  setText('drive',sim.overtime?'OT '+(sim.drive-MAX_DRIVES):'DRIVE '+sim.drive+' / '+MAX_DRIVES);
  setText('down',coaching?(sim.halftime?'HALFTIME':'PREGAME'):conversion?'EXTRA POINT':opponent?'DRIVE RECAP':finished?'FINAL':tryPoints!==null?tryPoints+'-POINT TRY':result?(sim.result?.driveEnded?'DRIVE END':'PLAY END'):sim.mustPunt||sim.opponentWillPunt?'4TH · PUNT':order[sim.down-1]+' & '+(sim.target===FIELD.length?'GOAL':Math.max(1,sim.target-sim.spot)));
  setText('spot',fieldPosition(sim.spot,FIELD).toUpperCase()+(sim.spot===FIELD.midfield?'':' YD'));
  setText('possession-label',sim.homeTeam.name.toUpperCase()+(defense?' · DEFENSE':' · OFFENSE'));
  setText('tds',String(sim.touchdowns));setText('passing-stat',sim.completions+' / '+sim.attempts);setText('plays',String(sim.plays));
  setText('rush-yards',String(sim.rushingYards));setText('defense-stat',sim.deflections+' / '+sim.interceptions);setText('punts',String(sim.punts));setText('penalties',sim.homePenalties+' / '+sim.awayPenalties);
  setText('conversion-stat',sim.conversionsMade+' / '+sim.conversionAttempts);
  setText('our-defense',sim.defensiveFlags+' / '+sim.defensiveBreakups+' / '+sim.defensivePicks);
  get('offense-keys').hidden=defense;get('defense-keys').hidden=!defense;
  const mode=get<HTMLSelectElement>('defense-mode');mode.value=sim.defenseMode;mode.disabled=defense||!ready;
  get('mode-label').hidden=defense||!ready||tryPoints!==null;
  const rules=get('rules');
  rules.hidden=!(ready&&(tryPoints!==null||sim.noRunZone||sim.canPunt));
  rules.textContent=tryPoints!==null?(tryPoints===1?'ONE-POINT TRY · 5 yards · Pass only.':'TWO-POINT TRY · 10 yards · Run or pass.'):sim.mustPunt||sim.opponentWillPunt?'PUNT · No kick. Receiving team starts at its own 5.':[sim.noRunZone?'PASS ONLY · Five-yard no-run zone.':'',sim.canManualPunt?'FOURTH DOWN · Go for it or punt with P.':''].filter(Boolean).join(' ');
  get('punt').hidden=!(sim.canManualPunt&&!sim.mustPunt);
  setText('phase',({strategy:'COACHING',ready:'PRE-SNAP',live:'BALL LIVE',flight:'PASS IN AIR',result:'PLAY COMPLETE',conversion:'CONVERSION CHOICE',opponent:'OPPONENT DRIVE',finished:'FINAL'})[sim.phase]);
  playbook.hidden=!(ready&&!defense&&!sim.mustPunt);passing.hidden=defense||!(sim.play.kind==='pass'&&(sim.canPass||flight));
  defenseBook.hidden=!(ready&&defense&&!sim.opponentWillPunt);get('defender-controls').hidden=!(defense&&(ready||live||flight)&&!sim.opponentWillPunt);
  get('conversion-choices').hidden=!conversion;
  setText('panel-label',coaching?(sim.halftime?'HALFTIME':'PREGAME'):conversion?'AFTER TOUCHDOWN':ready?(defense?'DEFENSIVE PLAYBOOK':'PLAYBOOK'):opponent?'POSSESSION REPORT':'ON THE FIELD');
  setText('panel-title',coaching?'Set your game plan':conversion?'Choose your extra point':ready?(sim.mustPunt||sim.opponentWillPunt?'Punt required':defense?'Choose your coverage':'Choose your play'):finished?'Game complete':opponent?'Opponent drive summary':result?'Review the play':defense?'Stop '+sim.awayTeam.name+'!':sim.carrier===0?'Find an open receiver':'Run for the end zone!');
  Array.from(playbook.children).forEach((e,i)=>{e.classList.toggle('selected',i===sim.playIndex);e.setAttribute('aria-pressed',String(i===sim.playIndex));(e as HTMLButtonElement).disabled=!sim.canSelectPlay(i);});
  Array.from(defenseBook.children).forEach((e,i)=>{e.classList.toggle('selected',i===sim.defensivePlayIndex);e.setAttribute('aria-pressed',String(i===sim.defensivePlayIndex));});
  defenderButtons.forEach((b,i)=>{const a=sim.defense[i]!.athlete!;const name=String(i+1)+' · #'+a.number+' '+a.name.split(' ').at(-1);if(b.textContent!==name)b.textContent=name;b.classList.toggle('selected',i===sim.selectedDefender);b.setAttribute('aria-pressed',String(i===sim.selectedDefender));});
  get<HTMLButtonElement>('contest-pass').disabled=!flight;
  get<HTMLButtonElement>('sprint').disabled=ready||sim.boostUsed;
  passButtons.forEach((b,i)=>{
    const receiver=sim.offense[i+1]!;
    const a=receiver.athlete!;const name=(i+1)+' · #'+a.number+' '+a.name.split(' ').at(-1);if(b.firstElementChild!.textContent!==name)b.firstElementChild!.textContent=name;
    const open=Math.min(...sim.defense.map(d=>distance(d,receiver)))>2.6;
    b.disabled=!sim.canPass;b.classList.toggle('open',open&&sim.canPass);
    const text=!sim.canPass?'Unavailable':open?'OPEN':'COVERED';
    if(b.lastElementChild!.textContent!==text)b.lastElementChild!.textContent=text;
  });
  setButton('action',coaching?(sim.halftime?'Start second half':'Start game'):ready?(sim.mustPunt||sim.opponentWillPunt?'Punt ball <kbd>SPACE</kbd>':defense?'Start defense <kbd>SPACE</kbd>':'Snap ball <kbd>SPACE</kbd>'):finished?(league.seasonMatch?'Season dashboard':'Play again'):opponent?(sim.drive>=MAX_DRIVES?(sim.settings.playoff&&sim.score===sim.opponentScore?'Overtime <kbd>SPACE</kbd>':'Final score <kbd>SPACE</kbd>'):'Next drive <kbd>SPACE</kbd>'):result?'Continue <kbd>SPACE</kbd>':defense?(flight?'Defend pass <kbd>SPACE</kbd>':'Pull flag <kbd>SPACE</kbd>'):sim.boostUsed?'Juke used':'Juke <kbd>SHIFT</kbd>');
  get('action').hidden=conversion;
  get<HTMLButtonElement>('action').disabled=(!defense&&(flight||(live&&sim.boostUsed)));
  setText('hint',coaching?'Choose one offensive and one defensive strategy. You can change both at halftime.':conversion?'Choose one attempt. A successful try adds 1 or 2 points.':ready?(sim.mustPunt||sim.opponentWillPunt?'Press Space to declare the punt. The receiving team starts at its own 5.':defense?'Pick coverage, select your defender, then start the play. Switch anytime with Tab or 1–5.':sim.play.kind==='run'?'Snap to hand off to the green route runner. Follow the lane or cut upfield.':'Pick a pass or run play, then snap. Read the defense before throwing.'):finished?(league.seasonMatch?'Result recorded. Return to your season dashboard.':'Five drives each are in the books. Play again to improve your score.'):opponent?'Review their possession, then press Space to return to offense.':result?'Press Space or continue.':defense?(flight?'Move into the passing lane and tap E or Space near the descending ball.':'Close on the ball carrier and press Space to pull the flag. Shift sprints once per play.') :flight?'The ball is in the air. Get ready to run after the catch.':sim.canPass?'Pass with 1–4 or click a receiver. The QB cannot cross the blue line.':'Move with WASD or arrows. Race downfield and juke to escape!');
  syncOpponent();get('result').hidden=!(result||finished);
  if(result||finished){
    const td=sim.result?.outcome==='touchdown'&&tryPoints===null&&!finished;
    get('result').classList.toggle('penalty-result',!finished&&sim.result?.outcome==='penalty');
    setText('result-label',finished?'FINAL SCORE':sim.result?.outcome==='penalty'?'PENALTY FLAG':tryPoints!==null?'CONVERSION':td?'SIX POINTS!':'PLAY COMPLETE');
    setText('result-title',finished?(sim.score>sim.opponentScore?'YOU WIN!':sim.score<sim.opponentScore?sim.awayTeam.name.toUpperCase()+' WIN':'TIE GAME')+' '+sim.score+'–'+sim.opponentScore:sim.result?.title??'');
    setText('result-detail',finished?sim.touchdowns+' touchdowns · '+sim.conversionsMade+' conversions · '+sim.defensiveFlags+' flags · '+sim.defensivePicks+' interceptions':sim.result?.detail??'');
    setButton('result-next',finished?(league.seasonMatch?'Season dashboard <kbd>SPACE</kbd>':'Play again <kbd>SPACE</kbd>'):td?'Extra point <kbd>SPACE</kbd>':sim.result?.driveEnded?(defense?'Drive recap <kbd>SPACE</kbd>':'Defense <kbd>SPACE</kbd>'):'Next play <kbd>SPACE</kbd>');
  }
}

class FieldScene extends Phaser.Scene {
  private field!: Phaser.GameObjects.Graphics;
  private markers!: Phaser.GameObjects.Graphics;
  private actors!: Phaser.GameObjects.Graphics;
  private labels: Phaser.GameObjects.Text[] = [];
  private weatherFx!:Phaser.GameObjects.Graphics;
  private timer = 0;
  private fieldTexts:Phaser.GameObjects.Text[]=[];
  private fieldKey='';
  private staticText(x:number,y:number,text:string,style:Phaser.Types.GameObjects.Text.TextStyle){
    const label=this.add.text(x,y,text,style).setDepth(-1);
    this.fieldTexts.push(label);return label;
  }
  create() {
    this.field = this.add.graphics().setDepth(-2); this.paintField();
    this.markers = this.add.graphics(); this.actors = this.add.graphics();this.weatherFx=this.add.graphics().setDepth(5);
    for (let i=0;i<5;i++) this.labels.push(this.add.text(0,0,i ? String(i) : 'QB',{fontFamily:'monospace',fontSize:'12px',fontStyle:'bold',color:'#172631',backgroundColor:'#f2df96',padding:{x:4,y:2}}).setOrigin(.5,1).setDepth(4));
    this.input.on('pointerdown',(pointer: Phaser.Input.Pointer) => {
      if(!league.inGame||(!sim.defenseCanAct&&!sim.canPass))return;
      const candidates=sim.onDefense?sim.defense:sim.offense.slice(1);
      const targets=candidates.map(p=>({p,d:Math.hypot(pointer.x-projectLive(p).x,pointer.y-(projectLive(p).y-15))})).sort((a,b)=>a.d-b.d);
      if(targets[0]&&targets[0].d<30){if(sim.onDefense)switchDefender(targets[0].p.id);else pass(targets[0].p.id);}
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
    const g=this.field;g.clear();this.fieldTexts.forEach(t=>t.destroy());this.fieldTexts=[];
    this.fieldKey=sim.homeTeam.id+'|'+sim.awayTeam.id;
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
    this.quad(g,-7,0,0,28,darken(hex(colors.home),.66));this.quad(g,60,0,67,28,darken(hex(colors.away),.66));
    for(let x=0;x<=60;x+=5){
      this.line(g,{x,y:0},{x,y:28},0xdcebd2,x%10===0?2:1,.72);
      if(x>0 && x<60 && x%10===0) for(const y of [2,26]){
        const p=project({x,y});
        this.staticText(p.x,p.y,String(x<=30?x:60-x),{fontFamily:'monospace',fontSize:'15px',fontStyle:'bold',color:'#d6ead0'}).setOrigin(.5).setRotation(-.23);
      }
    }
    for(let x=1;x<60;x++) for(const y of [11.5,16.5]) this.line(g,{x,y:y-.35},{x,y:y+.35},0xdfebcf,1,.7);
    this.line(g,{x:-7,y:0},{x:67,y:0},0xf0f3df,3);
    this.line(g,{x:-7,y:28},{x:67,y:28},0xf0f3df,3);
    for(const x of [-7,0,60,67]) this.line(g,{x,y:0},{x,y:28},0xf0f3df,3);
    for (const [x,name] of [[-3.5,sim.homeTeam.name.toUpperCase()],[63.5,sim.awayTeam.name.toUpperCase()]] as const) {
      const p=project({x,y:14});
      this.staticText(p.x,p.y,name,{fontFamily:'monospace',fontSize:Math.min(24,250/name.length)+'px',fontStyle:'bold',color:'#f0e3b9',stroke:'#213d35',strokeThickness:1}).setOrigin(.5).setRotation(.99);
    }
    // Center-field crest, drawn directly (not a licensed logo).
    const p=project({x:30,y:14});
    g.fillStyle(0xe7e1b5,.8);g.fillPoints([{x:p.x,y:p.y-17},{x:p.x+22,y:p.y-5},{x:p.x+12,y:p.y+15},{x:p.x-22,y:p.y+5}],true);
    g.fillStyle(0x315d52);g.fillPoints([{x:p.x,y:p.y-11},{x:p.x+15,y:p.y-3},{x:p.x+8,y:p.y+9},{x:p.x-15,y:p.y+3}],true);
    this.staticText(16,535,'RF  /  60 YARD FIELD',{fontFamily:'monospace',fontSize:'11px',color:'#9bb39e'}).setOrigin(0);
    // Paint the dynamic overlays and sprites above static yard numbers.
  }
  private drawRoutes(){
    const g=this.markers;
    g.clear();
    for(const x of [FIELD.midfield-5,FIELD.length-5]){
      this.quad(g,Math.min(screenX(x),screenX(x+5)),0,Math.max(screenX(x),screenX(x+5)),FIELD.width,0xf2a65a,sim.noRunZone && sim.spot>=x && sim.spot<x+5 ? .38 : .20);
      this.line(g,{x:screenX(x),y:0},{x:screenX(x),y:FIELD.width},0xf2a65a,1,.65);
    }
    this.line(g,{x:screenX(sim.spot),y:0},{x:screenX(sim.spot),y:28},0x65d4ff,3,.95);
    this.line(g,{x:screenX(sim.target),y:0},{x:screenX(sim.target),y:28},0xffdc6c,3,.95);
    if(sim.phase!=='ready'||sim.mustPunt||sim.onDefense)return;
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
    const g=this.actors,p=projectLive(player),x=Math.round(p.x),y=Math.round(p.y);
    const home=player.team==='home';
    const c=hex(home?colors.home:colors.away), shade=darken(c,.55),trim=hex(home?sim.homeTeam.trim:sim.awayTeam.trim);
    const active=player===sim.controlledPlayer&&(sim.phase==='live'||sim.phase==='ready'||(sim.onDefense&&sim.phase==='flight'));
    const holdsBall=player===sim.offense[sim.carrier]&&(sim.phase==='live'||sim.phase==='ready');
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
    rect(-5,-16,10,3,trim);rect(-1,-13,2,5,shade);rect(-7,-8,14,5,shade);
    rect(-9,-8,3,7,0xffe383);rect(6,-8,3,7,0xffe383);
    rect(-5,-4,4,4+stride*2,0xe6e9cb);rect(2,-4,4,6-stride*2,0xe6e9cb);
    rect(-6,stride*2,6,2,0x19252a);rect(2,2-stride*2,6,2,0x19252a);
    if(holdsBall) {
      rect(8,-16,7,4,0x613d26);rect(9,-17,5,6,0xa56339);rect(11,-16,1,4,0xe8ddbb);
    }
  }
  update(time:number,delta:number){
    if(!league.inGame)return;
    if(this.fieldKey!==sim.homeTeam.id+'|'+sim.awayTeam.id)this.paintField();
    sim.step(delta/1000,movement()); this.drawRoutes(); this.actors.clear();
    const players=[...sim.offense,...sim.defense].sort((a,b)=>projectLive(a).y-projectLive(b).y);
    for(const p of players)this.drawPlayer(p,time);
    for(const p of sim.onDefense?sim.defense:sim.offense){
      const label=this.labels[p.id]!;const point=projectLive(p);
      label.setPosition(point.x,point.y-31);
      label.setText(sim.onDefense?String(p.id+1):p.id===0?'QB':sim.play.runner===p.id?'RB':String(p.id));
      label.setVisible(sim.onDefense?sim.defenseCanAct&&!sim.opponentWillPunt:(sim.phase==='ready'&&!sim.mustPunt)||(sim.phase==='live'&&sim.carrier===0));
      label.setBackgroundColor(sim.onDefense?(p.id===sim.selectedDefender?'#b7f4a3':'#a2c8f5'):p.id===0||sim.play.runner===p.id?'#b7f4a3':'#f2df96');
    }
    if(sim.flight || sim.deadBall){
      const p=projectLive(sim.ball),h=sim.flight?sim.ballHeight:3;
      this.actors.fillStyle(0x19352c,.4);this.actors.fillEllipse(p.x,p.y,9,4);
      this.actors.fillStyle(0x3d281b);this.actors.fillEllipse(p.x,p.y-h,12,8);
      this.actors.fillStyle(0xc58852);this.actors.fillEllipse(p.x,p.y-h,9,5);
      this.actors.lineStyle(1,0xf7e8ba);this.actors.lineBetween(p.x-1,p.y-h-2,p.x+1,p.y-h+2);
    }
    this.weatherFx.clear();
    const weather=sim.settings.weather;
    if(weather==='rain'||weather==='snow'||weather==='windy'){
      const g=this.weatherFx;
      for(let i=0;i<(weather==='rain'?100:weather==='snow'?65:20);i++){
        const x=(i*93.7+time*(weather==='windy'?.15:weather==='rain'?.055:.022))%1100;
        const y=(i*37.1+time*(weather==='rain'?.24:weather==='snow'?.055:.018))%570;
        if(weather==='snow'){g.fillStyle(0xf1f6ff,.55);g.fillCircle(x,y,1.8);}
        else{g.lineStyle(1,weather==='rain'?0xb4dbfa:0xe1dba2,.3);g.lineBetween(x,y,x+(weather==='rain'?4:12),y+(weather==='rain'?11:2));}
      }
    }
    this.timer+=delta; if(this.timer>75){sync();this.timer=0;}
  }
}
phaserGame=new Phaser.Game({
  type: Phaser.CANVAS,
  width:1100,height:570,parent:'game',
  backgroundColor:'#203d32',pixelArt:true,antialias:false,
  scene:FieldScene,
  audio:{noAudio:true},
  scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH}
});
sync();
