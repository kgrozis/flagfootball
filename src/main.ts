import { loadDesigns,clubDesign,stockStadium,stockTeam,fanExcitement } from './customization';
import { athleteSprite, digitPixels } from './pixel-art';
import { stadiumFor } from './stadiums';
import { WEATHER, formatGameDate, exhibitionDate, weatherFromRoll } from './match-day';
import { OFFENSE_STRATEGIES, DEFENSE_STRATEGIES, type OffenseStrategy, type DefenseStrategy } from './coaching';
import { renderRoster } from './roster-ui';
import Phaser from 'phaser';
import { Simulation, FIELD, MAX_DRIVES, CENTER_ID, distance, type Player, type Point, type DefenseMode, type MatchSettings } from './simulation';
import { fieldPosition, type OpponentDrive } from './opponent';
import { project, cameraCenter, SIDELINE_ANGLE } from './projection';
import { cameraSubjects, fitCamera, cameraWindow, CLOSE_ZOOM, type CameraFrame } from './camera';
import { matchupColors } from './teams';
import { ReplayBuffer } from './replay';
import { ballVisual, carrierScale, passScale, visibleBallCarrier, CARRIER_RADIUS_X, CARRIER_RADIUS_Y, PASS_RADIUS_X, type BallVisual } from './ball-visual';
import { ArcadeAudio } from './arcade-audio';
import { OnlineClient } from './online-client';
import type { OnlineCommand, ServerMessage } from './online-protocol';
import { PHRASES, type Side } from './timeouts';
import { TEAMS } from './teams';
import { playbookFor } from './playbooks';
import { LeagueUI } from './league-ui';
import './style.css';

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
loadDesigns();
const classicLaunch=new URLSearchParams(location.search).get('classic')==='1';
let sim = new Simulation(Math.random,'play',{timed:!classicLaunch,stars:true,coaching:true,date:exhibitionDate(),weather:weatherFromRoll(Math.random(),10),penalties:true,injuries:true});
let colors=matchupColors(sim.homeTeam,sim.awayTeam);
let replayActive=false;
let replayAvailable=false;
const audio=new ArcadeAudio();
const online=new OnlineClient(receiveOnline);
let timeoutResultOpen=false,timeoutLastKey='';
const localSide=():Side=>sim.multiplayer?online.side:'home';
const localDefending=()=>sim.possession!==localSide();
const localClub=()=>localSide()==='home'?sim.homeTeam:sim.awayTeam;
const opposingClub=()=>localSide()==='home'?sim.awayTeam:sim.homeTeam;
const localControl=()=>localDefending()?sim.defense[sim.selectedDefender]:sim.offense[sim.carrier];
const localBook=()=>playbookFor(localClub().id);
const localBoostUsed=()=>sim.multiplayer&&localDefending()?sim.defenseBoostUsed:sim.boostUsed;
function send(kind:OnlineCommand['kind'],index?:number,unit?:'offense'|'defense'){online.send({kind,index,unit,phase:sim.phase} as OnlineCommand);}

function matchColors(){if(sim.userIsHome)return matchupColors(sim.homeTeam,sim.awayTeam);const c=matchupColors(sim.awayTeam,sim.homeTeam);return {home:c.away,away:c.home};}
const matchStadium=()=>sim.multiplayer?stockStadium(sim.settings.venue??sim.homeTeam.id):stadiumFor(sim.settings.venue??sim.homeTeam.id);
let phaserGame:Phaser.Game|undefined;
const league:LeagueUI=new LeagueUI(startMatch,():boolean=>{
  if(sim.multiplayer&&online.playing){if(!window.confirm('Leave the online match?'))return false;online.close();}
  // Only unfinished season matches need explicit confirmation; exhibition results are disposable.
  return !league.seasonMatch||sim.phase==='finished'||sim.plays===0||window.confirm('Leave this match? Completed season games are saved; this unfinished match will restart.');
},()=>{keys.clear();touch.clear();phaserGame?.scale.refresh();sync();});
function startMatch(settings:MatchSettings){
  sim=new Simulation(Math.random,settings.multiplayer?'play':sim.defenseMode,{...settings,timed:settings.timed??!classicLaunch,coaching:!settings.multiplayer,date:settings.date??exhibitionDate(),weather:settings.weather??weatherFromRoll(Math.random(),10),stars:true,penalties:settings.penalties??true,injuries:settings.injuries??true});colors=matchColors();replayActive=false;replayAvailable=false;
  keys.clear();touch.clear();timeoutResultOpen=false;timeoutLastKey='';sync();
}
const hex=(c:string)=>parseInt(c.slice(1),16);
const lighten=(c:number,k:number)=>((Math.round((c>>16&255)+(255-(c>>16&255))*k)<<16)|(Math.round((c>>8&255)+(255-(c>>8&255))*k)<<8)|Math.round((c&255)+(255-(c&255))*k));
const darken=(c:number,k:number)=>((Math.round((c>>16&255)*k)<<16)|(Math.round((c>>8&255)*k)<<8)|Math.round((c&255)*k));
const keys = new Set<string>();
const touch = new Set<string>();
const skin = [0xe2ad76, 0xa97149, 0xf1c797, 0x8f563d, 0xd8996d];
const order = ['1ST', '2ND', '3RD', '4TH'];
const screenX=(x:number)=>sim.onDefense?sim.field.length-x:x;
const projectLive=(p:Point)=>project({x:screenX(p.x),y:p.y});
const movement = () => {
  const screen={x:Number(keys.has('d')||keys.has('arrowright')||touch.has('right'))-Number(keys.has('a')||keys.has('arrowleft')||touch.has('left')),y:Number(keys.has('s')||keys.has('arrowdown')||touch.has('down'))-Number(keys.has('w')||keys.has('arrowup')||touch.has('up'))};
  // Up/down travel along the field, left/right across its width, regardless of the diamond projection.
  return {x:(sim.onDefense?1:-1)*screen.y,y:screen.x};
};
function act() {
  if(!league.inGame||sim.timeouts.pending||timeoutResultOpen)return;
  if(replayActive){replayActive=false;sync();return;}
  if(sim.multiplayer){
    if(sim.returning){if(localDefending())send('boost');else send('pull');return;}
    if(sim.phase==='ready'&&!localDefending())send(sim.mustPunt?'punt':'snap');
    else if(sim.phase==='live')send(localDefending()?'pull':'boost');
    else if(sim.phase==='flight'&&localDefending())send('contest');
    else if(sim.phase==='result'||sim.phase==='opponent')send('continue');
    else if(sim.phase==='finished'){online.close();openLobby();}
    return;
  }
  if(sim.phase==='finished'&&league.seasonMatch){league.recordIfFinished(sim);league.returnToSeason();return;}
  if(sim.returning&&!localDefending())sim.returnPull();else sim = sim.action(); keys.delete(' '); sync();
}
function restart() {
  if(sim.multiplayer){if(online.playing&&!window.confirm('Leave this online match?'))return;online.close();openLobby();return;}
  replayActive=false;replayAvailable=false;
  if(sim.phase==='finished'&&league.seasonMatch){league.returnToSeason();return;}
  if(league.seasonMatch&&sim.plays>0&&!window.confirm('Restart this unfinished season game?'))return;
  startMatch(sim.settings);
}
function punt() { if(sim.multiplayer){if(!localDefending())send('punt');}else if(!sim.onDefense)sim.punt(); sync(); }
function pass(n:number){if(sim.multiplayer){if(sim.phase==='conversion'){if(!localDefending())send('convert',n);}else send(localDefending()?'switch':'pass',localDefending()?n-1:n);return;}if(sim.phase==='conversion'&&(n===1||n===2))sim.chooseConversion(n);else if(sim.onDefense)sim.switchDefender(n-1);else sim.pass(n);sync();}
function audible(){if(sim.multiplayer)send('audible');else sim.audible(localSide());sync();}
function selectDefense(n:number){if(sim.multiplayer)send('coverage',n);else sim.selectDefense(n);sync();}
function switchDefender(n?:number){if(sim.multiplayer)send('switch',n??-1);else sim.switchDefender(n);sync();}
function contest(){if(sim.multiplayer)send('contest');else sim.contest();sync();}
function boost(){if(sim.multiplayer)send('boost');else sim.juke();sync();}
function conversion(n:1|2){if(sim.multiplayer)send('convert',n);else sim.chooseConversion(n);sync();}
function choose(n: number) { if(sim.multiplayer)send('play',n);else sim.selectPlay(n); sync(); }
get('action').addEventListener('click', act);get('audible').addEventListener('click',audible);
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
  if(!league.inGame||(get<HTMLDialogElement>('online-lobby').open||get<HTMLDialogElement>('customize-dialog').open)||sim.timeouts.pending||timeoutResultOpen)return;if(replayActive){if(e.key==='Escape'||e.key===' '){e.preventDefault();replayActive=false;sync();}return;}
  const k = e.key.toLowerCase();
  if(k==='tab'){if(localDefending()&&sim.defenseCanAct){e.preventDefault();if(!e.repeat)switchDefender();}return;}
  if(e.target instanceof HTMLSelectElement||((sim.phase==='strategy')&&e.target instanceof HTMLButtonElement&&e.target.classList.contains('strategy-card')))return;
  if (!['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright',' ','1','2','3','4','5','shift','p','e','q'].includes(k)) return;
  e.preventDefault(); keys.add(k);
  if (e.repeat) return;
  if (k === ' ') act();
  if (k === 'p'&&!localDefending()) punt();
  if(k==='e')contest();if(k==='q')audible();
  if (k === 'shift') boost();
  if (/^[1-5]$/.test(k)) pass(Number(k));
});
window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => { keys.clear(); touch.clear();online.stop(); });
document.querySelectorAll<HTMLButtonElement>('[data-move]').forEach(button => {
  const dir = button.dataset.move!;
  button.addEventListener('pointerdown', e => { e.preventDefault(); button.setPointerCapture(e.pointerId); touch.add(dir); button.classList.add('active'); });
  const release = () => { touch.delete(dir); button.classList.remove('active'); };
  button.addEventListener('pointerup', release); button.addEventListener('pointercancel', release); button.addEventListener('lostpointercapture', release);
});
function routeArt(index: number) {
  const play = localBook().offense[index]!;
  const routeLines = play.routes.map((r,i) => {
    const coords = [{x:play.runner===i+1?-3.8:0,y:play.runner===i+1?play.runnerStartY!:i+1===CENTER_ID?14:[4,10,18,24][i]!},...r].map(p => [10 + p.x*2.4, 5+p.y*1.5]);
    return '<polyline points="'+coords.map(p=>p.join(',')).join(' ')+'" fill="none" stroke="'+(play.runner===i+1?'#b0f4a6':'#ffe383')+'" stroke-width="'+(play.runner===i+1?'2.7':'1.5')+'" stroke-linejoin="round"/><circle cx="'+coords[0]![0]+'" cy="'+coords[0]![1]+'" r="2" fill="#80bbff"/>';
  }).join('');
  return '<svg viewBox="0 0 76 52" aria-hidden="true"><path d="M10 0V52 M35 0V52 M60 0V52" stroke="#60826a" stroke-dasharray="3 3"/>'+routeLines+'</svg>';
}
const playbook = get('playbook');
function renderPlaybooks(){
playbook.replaceChildren();
localBook().offense.forEach((p,i) => {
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
localBook().defense.forEach((p,i)=>{
  const btn=document.createElement('button');btn.type='button';btn.className='coverage-card';
  const art=p.lanes.map((y,n)=>'<circle cx="'+(10+p.offsets[n]!*3.5)+'" cy="'+(5+y*1.5)+'" r="3" fill="'+((p.rushers??[0]).includes(n)?'#b7f4a3':'#87b8ff')+'"/>').join('');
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
  const outcome={touchdown:'Touchdown',interception:'Interception',punt:'Punt',turnover:'Turnover on downs',safety:'Safety',try:'Overtime two-point try'}[recap.result];
  setText('opponent-result',sim.awayTeam.name.toUpperCase()+' · POSSESSION '+sim.opponentDrives);
  setText('opponent-title',outcome+'!');
  setText('opponent-detail','Started at '+fieldPosition(recap.start,sim.field)+' · '+recap.plays.length+' plays'+(recap.conversion?' · '+recap.conversion.attempt+'-point try '+(recap.conversion.success?'good':'failed'):''));
  setText('opponent-points','+'+recap.points);
  const list=get('opponent-plays');list.replaceChildren();
  for(const play of recap.plays){
    const el=document.createElement('li'),down=document.createElement('span'),text=document.createElement('span');
    down.textContent=order[play.down-1]+' · '+fieldPosition(play.spot,sim.field);
    text.textContent=play.result==='penalty'?'⚑ '+play.penalty+' · '+(play.yards>=0?'+':'')+play.yards+' yd':play.result==='incomplete'?'Incomplete pass':play.result==='defended'?'Pass knocked down':play.result==='interception'?'Pass intercepted':play.result==='punt'?'Punt declared · receiving team own 5':(play.yards>=0?'+':'')+play.yards+' yd '+(play.kind==='pass'?'pass':'run')+(play.result==='touchdown'?' · TOUCHDOWN':'');
    el.append(down,text);list.append(el);
  }
}
let subKey='';
function syncSubstitutions(visible:boolean){
  const panel=get('substitution-panel');panel.hidden=!visible;if(!visible)return;
  const roster=sim.rosterLineupFor(localSide()),energy=(id:string)=>Math.round(sim.fatigue.get(id));
  const key=JSON.stringify([roster.offense,roster.defense,roster.reserves,sim.injuries].map(r=>r))+[...roster.offense,...roster.defense,...(roster.reserves??[])].map(a=>energy(a.id)).join(',');
  if(key===subKey)return;subKey=key;
  const rows=get('substitution-rows');rows.replaceChildren();
  for(const [unit,index] of [['offense',0],['defense',1]] as const){
    const reserve=roster.reserves?.[index],group=document.createElement('div');group.className='sub-group';
    const title=document.createElement('h4');title.textContent=(unit==='offense'?'Offense':'Defense')+(roster.reserves&&roster.reserves.length>2?' · Best rested reserve per position':' · Reserve '+(reserve?reserve.name+' ('+energy(reserve.id)+'% stamina)':'unavailable'));group.append(title);
    roster[unit].forEach((a,i)=>{
      const row=document.createElement('button');row.type='button';row.className='sub-row';const choice=roster.reserves?.[sim.recommendedReserve(unit,i,localSide())];
      row.classList.toggle('needs-rest',sim.fatigue.needsRest(a.id));
      row.textContent=(sim.fatigue.needsRest(a.id)?'! TIRED · ':'')+(unit==='offense'&&i===CENTER_ID?'C / FLEX':a.position)+' · '+a.name+' · '+energy(a.id)+'%'+(sim.injuries[a.id]?' · Injured':' · Swap');
      if(choice&&roster.reserves!.length>2)row.textContent+=' → '+choice.name+' ('+energy(choice.id)+'%)';
      row.disabled=!choice||!!sim.injuries[choice.id]||!!sim.injuries[a.id];
      row.addEventListener('click',()=>{const ok=sim.multiplayer?(send('sub',i,unit),true):sim.substitute(unit,i);setText('substitution-feedback',sim.multiplayer?'Substitution requested.':ok?'Substitution made. The resting player recovers stamina.':'Substitution unavailable.');sync();});group.append(row);
    });rows.append(group);
  }
}
function sync(){
  const ready=sim.phase==='ready',finished=sim.phase==='finished',result=sim.phase==='result',opponent=sim.phase==='opponent',conversion=sim.phase==='conversion';
  const defense=localDefending(), live=sim.phase==='live', flight=sim.phase==='flight', coaching=sim.phase==='strategy';
  const stadiumHome=sim.stadiumHome,club=clubDesign(stadiumHome.id,sim.multiplayer);
  get('audible').hidden=!ready||sim.mustPunt||sim.opponentWillPunt||!!sim.timeouts.pending;
  setButton('audible',(defense?'Defensive audible':'QB audible')+' <kbd>Q</kbd>');
  get('audible-banner').hidden=!ready||!sim.audibleMessage;setText('audible-banner',sim.audibleMessage);
  const hs=sim.starOf(sim.homeTeam.id),as=sim.starOf(sim.awayTeam.id);
  setText('home-star','★ '+hs.athlete.name+' · '+hs.ability);setText('away-star','★ '+as.athlete.name+' · '+as.ability);
  syncAnnouncer();
  setText('user-location', (localSide()==='home'?'YOUR TEAM':'OPPONENT')+(sim.neutral?' · NEUTRAL':sim.userIsHome?' · HOME':' · AWAY'));
  setText('opponent-location',(localSide()==='away'?'YOUR TEAM':'OPPONENT')+(sim.neutral?' · NEUTRAL':sim.userIsHome?' · AWAY':' · HOME'));
  setText('game-kickoff',sim.settings.night?'NIGHT GAME':'DAY GAME');
  setText('crowd-label',sim.neutral?'Neutral crowd · no home boost':stadiumHome.name+' · '+club.fanName+' · '+club.fans+' · momentum');
  get('crowd-fill').style.width=sim.crowd.value+'%';
  get('crowd-momentum').classList.toggle('powered',sim.crowd.powered>0);
  get('crowd-momentum').querySelector('[role=meter]')!.setAttribute('aria-valuenow',String(sim.crowd.value));
  setText('crowd-value',sim.crowd.powered?'POWER UP · '+sim.crowd.powered+' plays':sim.crowd.value+' / 100');
  syncSubstitutions(ready||coaching);syncTimeout();syncAudio();
  get('online-match-status').hidden=!sim.multiplayer;get('online-stats-label').hidden=!sim.multiplayer;
  if(sim.multiplayer)setText('online-match-status','ONLINE · Room '+online.code+' · '+localClub().name+' · '+(defense?'DEFENSE':'OFFENSE')+(online.playing?'':' · DISCONNECTED'));
  get('replay-banner').hidden=!replayActive;
  const key=localSide()+'|'+sim.homeTeam.id+'|'+sim.awayTeam.id+'|'+(sim.settings.rosters?JSON.stringify([sim.settings.rosters[sim.homeTeam.id],sim.settings.rosters[sim.awayTeam.id]]):'original');
  if(matchKey!==key){matchKey=key;renderPlaybooks();renderDefenseBook();renderRoster(get('home-roster'),sim.homeTeam.id,sim.settings.rosters);renderRoster(get('away-roster'),sim.awayTeam.id,sim.settings.rosters);setText('home-roster-title',sim.homeTeam.name);setText('away-roster-title',sim.awayTeam.name);}
  get('strategy-choices').hidden=!coaching;
  const halftime=coaching&&sim.halftime;
  get('halftime-show').hidden=!halftime;
  if(halftime){
    const top=Object.values(sim.box).sort((a,b)=>(b.passYards+b.rushYards+b.recYards+b.flags*10+b.picks*40)-(a.passYards+a.rushYards+a.recYards+a.flags*10+a.picks*40))[0];
    setText('halftime-score',sim.homeTeam.name+' '+sim.halftimeScore.home+' — '+sim.halftimeScore.away+' '+sim.awayTeam.name);
    setText('halftime-analysis',sim.score>sim.opponentScore?'Your offense has the edge. Protect the lead and keep the clockwork defense disciplined.':sim.score<sim.opponentScore?'Time to adjust. More aggressive route calls and tighter coverage could turn this game around.':'Neither team has pulled away. The next big play may decide it.');
    setText('halftime-player',top?'First-half standout: '+top.name+' · '+(top.passYards+top.recYards+top.rushYards)+' total yards · '+top.flags+' flags · '+top.picks+' INT':'No individual standout yet.');
    setText('halftime-stats',sim.completions+'/'+sim.attempts+' passing · '+sim.rushingYards+' rush yd · '+sim.defensiveFlags+' flag pulls');
    setText('halftime-league',league.halftimeLeague);
    setText('halftime-injuries',sim.injuryEvents.length?sim.injuryEvents.map(i=>i.name+' — '+i.label).join(' · '):'No injuries reported.');
  }
  get('play-notices').hidden=!sim.playNotices.length;
  setText('play-notices',sim.playNotices.join('  •  '));
  const hot=sim.isHot.map(id=>sim.box[id]?.name).filter(Boolean);
  get('hot-status').hidden=!hot.length;setText('hot-status',hot.length?'ON FIRE · '+hot.join(', '):'');
  setText('safety-stat',sim.safeties+' / '+sim.opponentSafeties);
  get<HTMLButtonElement>('try-one').disabled=sim.mandatoryTwo;
  for(const [id,selected] of [['offense-strategies',sim.offenseStrategy],['defense-strategies',sim.defenseStrategy]])for(const b of Array.from(get(id!).querySelectorAll<HTMLButtonElement>('button'))){const active=b.dataset.strategy===selected;b.classList.toggle('selected',active);b.setAttribute('aria-pressed',String(active));}
  const tryPoints=sim.conversionPoints;
  league.recordIfFinished(sim);
  setText('home-name',sim.homeTeam.name.toUpperCase());setText('away-name',sim.awayTeam.name.toUpperCase());
  get('home-dot').style.background=colors.home;get('away-dot').style.background=colors.away;get('home-dot').parentElement!.style.setProperty('--club',colors.home);get('away-dot').parentElement!.style.setProperty('--club',colors.away);
  setText('game-venue',matchStadium().name);setText('game-date',formatGameDate(sim.date));setText('game-weather',sim.weather.label.toUpperCase());setText('game-format',sim.multiplayer?'ONLINE MATCH':league.gameFormat);setText('game-difficulty',sim.difficulty.label.toUpperCase());
  setText('restart',sim.multiplayer?'Leave online match':finished&&league.seasonMatch?'Season dashboard':league.seasonMatch?'↻ Restart match':'↻ New game');
  setText('score',String(sim.score).padStart(2,'0'));setText('opponent-score',String(sim.opponentScore).padStart(2,'0'));
  setText('drive',sim.overtime?'OT '+sim.overtimeRound:sim.timed?'Q'+sim.quarter+' · '+sim.clockLabel:'DRIVE '+sim.drive+' / '+MAX_DRIVES);
  setText('down',coaching?(sim.halftime?'HALFTIME':'PREGAME'):conversion?'EXTRA POINT':opponent?'DRIVE RECAP':finished?'FINAL':tryPoints!==null?tryPoints+'-POINT TRY':result?(sim.result?.driveEnded?'DRIVE END':'PLAY END'):sim.mustPunt||sim.opponentWillPunt?'4TH · PUNT':order[sim.down-1]+' & '+(sim.target===sim.field.length?'GOAL':Math.max(1,sim.target-sim.spot)));
  setText('spot',fieldPosition(sim.spot,sim.field).toUpperCase()+(sim.spot===sim.field.midfield?'':' YD'));
  setText('possession-label',localClub().name.toUpperCase()+(sim.returning?(defense?' · INT RETURN':' · CHASE RETURNER'):defense?' · DEFENSE':' · OFFENSE'));
  setText('tds',String(sim.touchdowns));setText('passing-stat',sim.completions+' / '+sim.attempts);setText('plays',String(sim.plays));
  setText('rush-yards',String(sim.rushingYards));setText('defense-stat',sim.deflections+' / '+sim.interceptions);setText('punts',String(sim.punts));setText('penalties',sim.homePenalties+' / '+sim.awayPenalties);
  setText('conversion-stat',sim.conversionsMade+' / '+sim.conversionAttempts);
  setText('our-defense',sim.defensiveFlags+' / '+sim.defensiveBreakups+' / '+sim.defensivePicks);
  get('offense-keys').hidden=defense;get('defense-keys').hidden=!defense;
  const mode=get<HTMLSelectElement>('defense-mode');mode.value=sim.defenseMode;mode.disabled=defense||!ready;
  get('mode-label').hidden=sim.multiplayer||defense||!ready||tryPoints!==null;
  const rules=get('rules');
  rules.hidden=!(ready&&(tryPoints!==null||sim.noRunZone||sim.canPunt));
  rules.textContent=tryPoints!==null?(tryPoints===1?'ONE-POINT TRY · 5 yards · Pass only.':'TWO-POINT TRY · 10 yards · Run or pass.'):sim.mustPunt||sim.opponentWillPunt?'PUNT · No kick. Receiving team starts at its own 5.':[sim.noRunZone?'PASS ONLY · Five-yard no-run zone.':'',sim.canManualPunt?'FOURTH DOWN · Go for it or punt with P.':''].filter(Boolean).join(' ');
  get('punt').hidden=defense||!(sim.canManualPunt&&!sim.mustPunt);
  setText('phase',sim.returning?'INT RETURN':({strategy:'COACHING',ready:'PRE-SNAP',live:'BALL LIVE',flight:'PASS IN AIR',result:'PLAY COMPLETE',conversion:'CONVERSION CHOICE',opponent:'OPPONENT DRIVE',finished:'FINAL'})[sim.phase]);
  playbook.hidden=!(ready&&!defense&&!sim.mustPunt);passing.hidden=defense||!(sim.play.kind==='pass'&&(sim.canPass||flight));
  defenseBook.hidden=!(ready&&defense&&!sim.opponentWillPunt);get('defender-controls').hidden=!(defense&&(ready||live||flight)&&!sim.opponentWillPunt);
  get('conversion-choices').hidden=!conversion||defense;
  setText('panel-label',coaching?(sim.halftime?'HALFTIME':'PREGAME'):conversion?'AFTER TOUCHDOWN':ready?(defense?'DEFENSIVE PLAYBOOK':'PLAYBOOK'):opponent?'POSSESSION REPORT':'ON THE FIELD');
  setText('panel-title',sim.returning?(defense?'Return the interception!':'Chase the interceptor!'):coaching?'Set your game plan':conversion?'Choose your extra point':ready?(sim.mustPunt||sim.opponentWillPunt?'Punt required':defense?'Choose your coverage':'Choose your play'):finished?'Game complete':opponent?(sim.multiplayer?'Away drive summary':'Opponent drive summary'):result?'Review the play':defense?'Stop '+opposingClub().name+'!':sim.carrier===0?'Find an open receiver':'Run for the end zone!');
  Array.from(playbook.children).forEach((e,i)=>{e.classList.toggle('selected',i===sim.playIndex);e.setAttribute('aria-pressed',String(i===sim.playIndex));(e as HTMLButtonElement).disabled=!sim.canSelectPlay(i);});
  Array.from(defenseBook.children).forEach((e,i)=>{e.classList.toggle('selected',i===sim.defensivePlayIndex);e.setAttribute('aria-pressed',String(i===sim.defensivePlayIndex));});
  defenderButtons.forEach((b,i)=>{const a=sim.defense[i]!.athlete!;const name=String(i+1)+' · #'+a.number+' '+a.name.split(' ').at(-1)+(sim.isRusher(i)?' · RUSH':i===3?' · CAP':'');if(b.textContent!==name)b.textContent=name;b.classList.toggle('selected',i===sim.selectedDefender);b.setAttribute('aria-pressed',String(i===sim.selectedDefender));});
  get<HTMLButtonElement>('contest-pass').disabled=!flight;
  get<HTMLButtonElement>('sprint').disabled=ready||localBoostUsed();
  passButtons.forEach((b,i)=>{
    const receiver=sim.offense[i+1]!;
    const a=receiver.athlete!;const name=(i+1)+(i+1===CENTER_ID?' · C':'')+' · #'+a.number+' '+a.name.split(' ').at(-1);if(b.firstElementChild!.textContent!==name)b.firstElementChild!.textContent=name;
    const open=Math.min(...sim.defense.map(d=>distance(d,receiver)))>2.6;
    b.disabled=defense||!sim.canPass;b.classList.toggle('open',open&&sim.canPass);
    const text=!sim.canPass?'Unavailable':open?'OPEN':'COVERED';
    if(b.lastElementChild!.textContent!==text)b.lastElementChild!.textContent=text;
  });
  setButton('action',sim.returning?(defense?'Sprint <kbd>SPACE</kbd>':'Pull flag <kbd>SPACE</kbd>'):coaching?(sim.halftime?'Start second half':'Start game'):ready?(sim.mustPunt||sim.opponentWillPunt?'Punt ball <kbd>SPACE</kbd>':defense?(sim.multiplayer?'Waiting for snap':'Start defense <kbd>SPACE</kbd>'):'Snap ball <kbd>SPACE</kbd>'):finished?(league.seasonMatch?'Season dashboard':'Play again'):opponent?((!sim.timed||sim.overtime)&&sim.drive>=MAX_DRIVES?(sim.score===sim.opponentScore?'Overtime <kbd>SPACE</kbd>':'Final score <kbd>SPACE</kbd>'):'Next drive <kbd>SPACE</kbd>'):result?'Continue <kbd>SPACE</kbd>':defense?(flight?'Defend pass <kbd>SPACE</kbd>':'Pull flag <kbd>SPACE</kbd>'):localBoostUsed()?'Juke used':'Juke <kbd>SHIFT</kbd>');
  get('action').hidden=conversion;
  get<HTMLButtonElement>('action').disabled=!!sim.timeouts.pending||timeoutResultOpen||(!sim.returning&&!defense&&(flight||(live&&localBoostUsed())))||(sim.multiplayer&&(!online.playing||(ready&&defense)));
  setText('hint',sim.returning?(defense?'Run toward your opponent’s goal line!':'Chase the returner and pull their flag with Space.'):coaching?'Choose one offensive and one defensive strategy. You can change both at halftime.':conversion?(defense?'Waiting for the offense to choose a conversion.':'Choose one attempt. A successful try adds 1 or 2 points.'):ready?(sim.mustPunt||sim.opponentWillPunt?'Press Space to declare the punt. The receiving team starts at its own 5.':defense?(sim.multiplayer?'Choose coverage and a defender. The offense snaps when ready.':'Pick coverage, select your defender, then start the play. Switch anytime with Tab or 1–5.'):sim.play.kind==='run'?'Snap to hand off to the green route runner. Follow the lane or cut upfield.':'Pick a pass or run play, then snap. Read the defense before throwing.'):finished?(league.seasonMatch?'Result recorded. Return to your season dashboard.':(sim.timed?'Four quarters are in the books.':'Five drives each are in the books.')+' Play again to improve your score.'):opponent?'Review their possession, then press Space to return to offense.':result?'Press Space or continue.':defense?(flight?'Move into the passing lane and tap E or Space near the descending ball.':'Close on the ball carrier and press Space to pull the flag. Shift sprints once per play.') :flight?'The ball is in the air. Get ready to run after the catch.':sim.canPass?'Pass with 1–4 or click a receiver. The QB cannot cross the blue line.':'Move with WASD or arrows. Race downfield and juke to escape!');
  syncOpponent();get('result').hidden=!(result||finished)||replayActive;get('replay-start').hidden=sim.multiplayer||!result||!replayAvailable;
  if(result||finished){
    const td=(sim.result?.outcome==='touchdown'||sim.returnTouchdown)&&tryPoints===null&&!finished;
    get('result').classList.toggle('penalty-result',!finished&&sim.result?.outcome==='penalty');
    setText('result-label',finished?'FINAL SCORE':sim.result?.outcome==='penalty'?'PENALTY FLAG':tryPoints!==null?'CONVERSION':td?'SIX POINTS!':'PLAY COMPLETE');
    setText('result-title',finished?(sim.score===sim.opponentScore?'TIE GAME':(sim.score>sim.opponentScore)===(localSide()==='home')?'YOU WIN!':opposingClub().name.toUpperCase()+' WIN')+' '+sim.score+'–'+sim.opponentScore:sim.result?.title??'');
    setText('result-detail',finished?sim.touchdowns+' touchdowns · '+sim.conversionsMade+' conversions · '+sim.defensiveFlags+' flags · '+sim.defensivePicks+' interceptions':sim.result?.detail??'');
    setButton('result-next',finished?(league.seasonMatch?'Season dashboard <kbd>SPACE</kbd>':'Play again <kbd>SPACE</kbd>'):td?'Extra point <kbd>SPACE</kbd>':sim.result?.driveEnded?(defense?'Drive recap <kbd>SPACE</kbd>':'Defense <kbd>SPACE</kbd>'):'Next play <kbd>SPACE</kbd>');
  }
}

type ReplayActor={player:Player;active:boolean;holdsBall:boolean;tired:boolean};
type ReplayFrame={actors:ReplayActor[];ball:BallVisual|undefined;onDefense:boolean;cam:CameraFrame;time:number};
class FieldScene extends Phaser.Scene {
  private field!: Phaser.GameObjects.Graphics;
  private markers!: Phaser.GameObjects.Graphics;
  private actors!: Phaser.GameObjects.Graphics;
  private possessionFx!: Phaser.GameObjects.Graphics;
  private ballFx!: Phaser.GameObjects.Graphics;
  private crowdFx!:Phaser.GameObjects.Graphics;
  private lastFanFrame=-Infinity;
  private labels: Phaser.GameObjects.Text[] = [];
  private weatherFx!:Phaser.GameObjects.Graphics;
  private timer = 0;
  private fieldTexts:Phaser.GameObjects.Text[]=[];
  private fieldKey='';
  private lastSim:Simulation|undefined;
  private frame:CameraFrame={...cameraCenter(10),zoom:CLOSE_ZOOM};
  private recorder=new ReplayBuffer<ReplayFrame>();
  private recordTime=0;private replayTime=0;private wasReplay=false;private priorPhase='';
  private fieldSignature(){return [sim.homeTeam.id,sim.awayTeam.id,sim.homeTeam.name,sim.awayTeam.name,sim.settings.venue,!!sim.settings.night,sim.field.length,sim.field.width,JSON.stringify(matchStadium())].join('|');}
  private staticText(x:number,y:number,text:string,style:Phaser.Types.GameObjects.Text.TextStyle){
    const label=this.add.text(x,y,text,style).setDepth(-1);
    this.fieldTexts.push(label);return label;
  }
  create() {
    this.cameras.main.setZoom(this.frame.zoom).centerOn(this.frame.x,this.frame.y);
    this.field = this.add.graphics().setDepth(-2); this.paintField();
    this.crowdFx=this.add.graphics().setDepth(-1.5);this.markers = this.add.graphics(); this.possessionFx=this.add.graphics();this.actors = this.add.graphics();this.weatherFx=this.add.graphics().setDepth(5);this.ballFx=this.add.graphics().setDepth(6);
    for (let i=0;i<5;i++) this.labels.push(this.add.text(0,0,i ? String(i) : 'QB',{fontFamily:'Arial Black, Arial, sans-serif',fontSize:'12px',fontStyle:'bold',color:'#172631',backgroundColor:'#f2df96',padding:{x:5,y:2}}).setOrigin(.5,1).setDepth(4));
    this.input.on('pointerdown',(pointer: Phaser.Input.Pointer) => {
      if(replayActive||!league.inGame||(localDefending()?!sim.defenseCanAct:!sim.canPass))return;
      const candidates=localDefending()?sim.defense:sim.offense.slice(1);
      const targets=candidates.map(p=>({p,d:Math.hypot(pointer.worldX-projectLive(p).x,pointer.worldY-(projectLive(p).y-23))})).sort((a,b)=>a.d-b.d);
      if(targets[0]&&targets[0].d<Math.max(30,38/this.frame.zoom)){if(localDefending())switchDefender(targets[0].p.id);else pass(targets[0].p.id);}
    });
    get('replay-start').addEventListener('click',()=>{if(sim.phase==='result'&&this.recorder.length>1){this.replayTime=0;replayActive=true;keys.clear();touch.clear();sync();}});
    get('replay-close').addEventListener('click',()=>{replayActive=false;sync();});
    sync();
  }
  private quad(g: Phaser.GameObjects.Graphics, x1:number,y1:number,x2:number,y2:number,color:number,alpha=1) {
    const points = [project({x:x1,y:y1}),project({x:x2,y:y1}),project({x:x2,y:y2}),project({x:x1,y:y2})];
    g.fillStyle(color,alpha); g.fillPoints(points,true);
  }
  private line(g: Phaser.GameObjects.Graphics,a:Point,b:Point,color:number,width=2,alpha=1) {
    const p=project(a),q=project(b); g.lineStyle(width,color,alpha);g.lineBetween(p.x,p.y,q.x,q.y);
  }
  private drawVenueSkyline(g:Phaser.GameObjects.Graphics,style:string,roof:number,wall:number){
    style=({empire:'skyline',foundry:'brick',pacific:'coastal',dome:'space',ridge:'harbor',longleaf:'ranch',winter:'northern',lantern:'music'} as Record<string,string>)[style]??style;
    const block=(x:number,y:number,w:number,h:number,c=wall)=>{g.fillStyle(c);g.fillRect(x,y,w,h);};
    const triangle=(x:number,y:number,w:number,h:number,c=roof)=>{g.fillStyle(c);g.fillTriangle(x,y+h,x+w/2,y,x+w,y+h);};
    const line=(ax:number,ay:number,bx:number,by:number,c=roof,w=2)=>{g.lineStyle(w,c,.85);g.lineBetween(ax,ay,bx,by);};
    // All motifs are drawn in the stadium's open upper background, then the field is drawn over them.
    if(style==='mountain'||style==='northern'){
      for(let i=0;i<8;i++){const x=240+i*115,y=15+(i*37)%63;triangle(x,y,170,120,darken(wall,.82));triangle(x+52,y,67,42,roof);}
      if(style==='northern')for(let i=0;i<4;i++){g.lineStyle(5,0x82d4b9,.36);g.beginPath();g.moveTo(300,18+i*13);g.lineTo(600,52+i*9);g.lineTo(1040,12+i*7);g.strokePath();}
    }else if(style==='coastal'||style==='lakefront'||style==='marina'||style==='harbor'){
      for(let i=0;i<14;i++){line(280+i*56,34+(i*9)%40,330+i*56,34+(i*9)%40,roof,1);}
      if(style==='coastal')for(let i=0;i<9;i++){const x=320+i*82,y=70+(i%2)*18;line(x,y+45,x,y,0xae8b58,5);for(let j=-2;j<=2;j++)line(x,y,x+j*12,y-12+Math.abs(j)*6,0x386b43,5);}
      else if(style==='marina')for(let i=0;i<6;i++){const x=340+i*112;block(x,95,48,7,roof);triangle(x+12,44,25,51,0xf0eed6);}
      else if(style==='harbor'){block(850,20,38,85,roof);triangle(840,5,58,23,wall);block(863,26,12,12,0xf9dc8b);}
      else{for(let i=0;i<5;i++){const x=420+i*130;triangle(x,48,70,54,roof);block(x+31,55,7,63,wall);}}
    }else if(style==='evergreen'||style==='timber'){
      for(let i=0;i<18;i++){const x=260+i*48,y=18+(i*17)%62;triangle(x,y,58,110,darken(wall,.67));triangle(x+4,y+20,50,60,wall);}
      if(style==='timber')for(let i=0;i<7;i++){const x=320+i*100;block(x,80,66,38,0x9e7852);triangle(x-5,51,76,34,roof);}
    }else if(style==='prairie'||style==='ranch'||style==='desert'){
      for(let i=0;i<8;i++){const x=282+i*105;triangle(x,35+(i%3)*16,160,80,darken(wall,.72));}
      if(style==='prairie')for(let i=0;i<4;i++){const x=410+i*158;line(x,92,x,25,roof,3);line(x-15,15,x+16,38,roof,3);line(x-15,38,x+16,15,roof,3);}
      if(style==='ranch')for(let i=0;i<10;i++){block(330+i*74,84,5,30,roof);line(330+i*74,93,400+i*74,93,roof,3);}
      if(style==='desert'){g.fillStyle(0xfac35c,.9);g.fillCircle(940,49,38);for(let i=0;i<6;i++){const x=350+i*120;line(x,105,x,67,0x517d4a,7);line(x-10,80,x-10,68,0x517d4a,5);line(x-10,80,x,80,0x517d4a,5);}}
    }else if(style==='space'){
      for(let i=0;i<35;i++){g.fillStyle(roof,.7);g.fillRect(280+(i*83)%810,8+(i*29)%110,2,2);}
      g.lineStyle(4,roof,.8);g.strokeEllipse(750,62,340,110);g.strokeEllipse(750,62,290,76);g.fillStyle(wall);g.fillEllipse(750,62,210,90);g.lineStyle(2,roof,.8);g.strokeEllipse(750,62,210,90);
    }else if(style==='castle'){
      for(let i=0;i<9;i++){const x=280+i*88,h=45+(i%3)*18;block(x,110-h,78,h);for(let j=0;j<4;j++)block(x+j*20,100-h,10,12,roof);block(x+33,86,12,24,0x232b37);}
    }else if(style==='music'){
      for(let i=0;i<11;i++){const x=315+i*69,y=25+((i*31)%65);block(x,y,44,108-y);block(x+4,y+5,36,6,roof);g.fillStyle(roof,.85);g.fillCircle(x+13,y+22,4);line(x+17,y+22,x+17,y+7,roof,2);}
    }else{
      for(let i=0;i<13;i++){const x=270+i*63,h=35+(i*29)%82;block(x,120-h,54,h,darken(wall,.77));for(let j=0;j<4;j++)for(let k=0;k<Math.floor(h/15);k++)block(x+5+j*12,126-h+k*13,6,4,roof);}
      if(style==='brick')for(let i=0;i<7;i++){const x=350+i*98;block(x,65,85,50,wall);triangle(x-4,43,93,25,roof);}
    }
  }
  private paintField() {
    const L=sim.field.length,W=sim.field.width,M=sim.field.midfield;const g=this.field;g.clear();this.fieldTexts.forEach(t=>t.destroy());this.fieldTexts=[];
    this.fieldKey=this.fieldSignature();
    const raw=matchStadium(),night=!!sim.settings.night;
    const v=night?{...raw,ground:0x101c2e,wall:darken(raw.wall,.60),track:darken(raw.track,.70),seats:darken(raw.seats,.75),grass:raw.grass.map(c=>darken(c,.83)) as [number,number]}:raw;
    g.fillStyle(v.ground);g.fillRect(-1500,-1500,4000,4000);
    const design=clubDesign(sim.stadiumHome.id,sim.multiplayer);
    // Original architectural silhouettes: each venue has a distinctive skyline behind its stands.
    // Stadium motifs occupy the outside of the tracking view.
    this.drawVenueSkyline(g,v.style,v.roof,v.wall);
    this.quad(g,-12,-6,L+12,W+6,0x1d2934);
    this.quad(g,-11,-5,L+11,W+5,v.wall);
    this.quad(g,-10,-4,L+10,W+4,v.track);
    this.quad(g,-9,-3,L+9,W+3,darken(v.track,.88));
    this.quad(g,-8,-1.6,L+8,W+1.6,0x4f7752);
    // Tiered grandstands, aisles, crowd, seat backs and a bright fascia.
    for(let row=0;row<v.tiers;row++){
      const y=-5.5-row*1.5;
      this.quad(g,-9,y-1,L+9,y+.4,row%2?darken(v.seats,.70):darken(v.seats,.52));
      this.line(g,{x:-9,y:y+.4},{x:L+9,y:y+.4},v.roof,1.1,.8);
      for(let i=0;i<Math.ceil((L+16)/.81);i++){
        const x=-8+i*.81,p=project({x,y});
        if(i%19===0||i%19===1){g.fillStyle(0xced4d2,.6);g.fillRect(p.x-2,p.y-2,8,4);continue;}
        const pick=(i*31+row*7+v.tiers*13)%13,c=[v.seats,v.roof,0xf2d9bd,0xdcdfe2,0x293944,0x86b3c0][pick%6]!;
        g.fillStyle(0x14252c,.65);g.fillRect(p.x-1,p.y,7,4);
        g.fillStyle(c,.94);g.fillRect(p.x,p.y-3,4,4);
        g.fillStyle(0xf1c797,.85);g.fillRect(p.x+1,p.y-5,2,2);
      }
    }
    this.line(g,{x:-9,y:-4.6},{x:L+9,y:-4.6},v.roof,4,.95);
    // Personality-specific grandstand fascia and luminous scoreboards.
    for(let x=6;x<L;x+=16){
      const q=project({x,y:-6-v.tiers*1.4});g.fillStyle(darken(v.wall,.48));g.fillRoundedRect(q.x-38,q.y-24,76,24,3);g.lineStyle(1.5,v.roof,.9);g.strokeRoundedRect(q.x-38,q.y-24,76,24,3);
      for(let i=0;i<12;i++){g.fillStyle(i%3?hex(design.trim):hex(design.color),.9);g.fillRect(q.x-34+i*6,q.y-20,3,3);}
      this.staticText(q.x,q.y-10,design.abbr+' '+(design.fans==='drums'?'BEAT':design.fans==='flags'?'WAVE':design.fans==='intense'?'ROAR':design.fans==='wave'?'WAVE':'CHANT'),{fontFamily:'Arial Black, Arial',fontSize:'8px',color:'#f4f2d9'}).setOrigin(.5);
    }
    for(let x=0;x<sim.field.length;x+=5) this.quad(g,x,0,x+5,sim.field.width,lighten(v.grass[(x/5)%2 as 0|1],.055));
    // Grass texture in perspective with deterministic scattered pixels.
    for(let i=0;i<1400;i++){
      const x=(i*31.573)%L,y=(i*17.177)%W,p=project({x,y});
      g.fillStyle(i%2?0x75a45e:0x1c5536,.23);g.fillRect(p.x,p.y,3,1);
    }
    this.quad(g,-7,0,0,W,darken(hex(colors.home),.79));this.quad(g,L,0,L+7,W,darken(hex(colors.away),.79));
    // Contrasting end-zone bands and a unique center mark, rather than licensed logos.
    for(const [x,color,trim] of [[-7,hex(colors.home),hex(sim.homeTeam.trim)],[L+6,hex(colors.away),hex(sim.awayTeam.trim)]] as const){
      this.quad(g,x,0,x+1,W,darken(color,.48));
      for(let y=0;y<W;y+=2)this.quad(g,x,y,x+1,y+1,trim,.92);
    }
    // Sideline bench and two rows of spectator pixels on the near-side terrace.
    for(let i=0;i<Math.ceil((L+6)/.82);i++){
      const x=-4+i*.82,y=W+2.8+(i%3)*.35,p=project({x,y});
      g.fillStyle(0x14242a,.75);g.fillRect(p.x-2,p.y,7,4);g.fillStyle(i%4===0?v.roof:i%4===1?v.seats:0xcdd6cf);g.fillRect(p.x-1,p.y-3,4,4);g.fillStyle(0xe3b58e);g.fillRect(p.x,p.y-5,2,2);
    }
    if(sim.timed){
      for(let row=0;row<3;row++){const y=W+4.5+row*1.3;this.quad(g,-7,y-.65,L+7,y+.65,darken(v.seats,.48+row*.08));this.line(g,{x:-7,y:y+.5},{x:L+7,y:y+.5},v.roof,1.4,.8);
        for(let i=0;i<Math.ceil((L+12)/.86);i++){const q=project({x:-6+i*.86,y});if(i%20===0)continue;g.fillStyle(i%3?hex(sim.stadiumHome.color):v.roof,.9);g.fillRect(q.x-2,q.y-4,5,5);g.fillStyle(0xe8bf99);g.fillRect(q.x-1,q.y-7,3,3);}
      }
      for(let x=2;x<L;x+=12){const q=project({x,y:-4.7});g.fillStyle(v.roof);g.fillRect(q.x-2,q.y-14,20,9);g.fillStyle(darken(hex(sim.stadiumHome.color),.78));g.fillRect(q.x,q.y-12,16,5);}
    }
    for(let x=0;x<=L;x+=5){
      this.line(g,{x,y:0},{x,y:W},0xe7f3d7,x%10===0?2.5:1.25,.88);
      if(x>0 && x<L && x%10===0) for(const y of [2,W-2]){
        const number=String(x<=M?x:L-x),cells=digitPixels(number);
        const w=(number.length*4-1)*.29;
        for(const cell of cells){
          const cx=x+.75-cell.y*.30,cy=y-w/2+cell.x*.29;
          this.quad(g,cx+.05,cy+.07,cx+.34,cy+.37,0x1d4f34,.78);
          this.quad(g,cx,cy,cx+.26,cy+.27,0xf5f5d9,.92);
        }
      }
    }
    for(let x=1;x<L;x++) for(const y of [W/2-2.5,W/2+2.5]) this.line(g,{x,y:y-.35},{x,y:y+.35},0xdfebcf,1,.7);
    this.line(g,{x:-7,y:0},{x:L+7,y:0},0xf0f3df,3);
    this.line(g,{x:-7,y:W},{x:L+7,y:W},0xf0f3df,3);
    for(const x of [-7,0,L,L+7]) this.line(g,{x,y:0},{x,y:W},0xf0f3df,3);
    for (const [x,name] of [[-3.5,sim.homeTeam.name.toUpperCase()],[L+3.5,sim.awayTeam.name.toUpperCase()]] as const) {
      const p=project({x,y:W/2});
      this.staticText(p.x,p.y,name,{fontFamily:'Arial Black, Arial, sans-serif',fontSize:Math.min(26,265/name.length)+'px',fontStyle:'bold',color:'#fff0c1',stroke:'#152c33',strokeThickness:2}).setOrigin(.5).setRotation(SIDELINE_ANGLE);
    }
    // Custom 16-bit-style midfield club crest.
    const p=project({x:M,y:W/2});
    const centerTeam=sim.settings.venue===sim.awayTeam.id?sim.awayTeam:sim.homeTeam,crest=hex(centerTeam.color),accent=hex(centerTeam.trim);
    const shield=(size:number,color:number)=>{g.fillStyle(color);g.fillPoints([{x:p.x-size,y:p.y-size*.47},{x:p.x-size*.22,y:p.y-size*.72},{x:p.x+size,y:p.y-size*.47},{x:p.x+size*.76,y:p.y+size*.42},{x:p.x,y:p.y+size*.74},{x:p.x-size*.76,y:p.y+size*.42}],true);};
    shield(30,0x15332d);shield(27,accent);shield(23,darken(crest,.68));
    this.staticText(p.x,p.y,v.mark,{fontFamily:'Arial Black, Arial, sans-serif',fontSize:'14px',fontStyle:'bold',color:'#fff4d9',stroke:'#10282a',strokeThickness:1}).setOrigin(.5).setRotation(-.15);
    
    if(night){
      // Original floodlight towers and a soft halo over the terraces; leave athletes high contrast.
      for(const x of [3,L/3,2*L/3,L])for(const y of [-4.8,W+4]){
        const q=project({x,y});
        for(let r=72;r>=12;r-=12){g.fillStyle(0xc7d9ff,.025);g.fillCircle(q.x,q.y-42,r);}
        g.lineStyle(5,0x667b99);g.lineBetween(q.x,q.y,q.x,q.y-81);
        g.fillStyle(0x17263f);g.fillRect(q.x-22,q.y-91,44,17);
        for(let i=0;i<4;i++){g.fillStyle(0xd5e8ff,.25);g.fillCircle(q.x-15+i*10,q.y-83,11);g.fillStyle(0xf9f5d5);g.fillRect(q.x-18+i*10,q.y-88,7,9);}
        g.lineStyle(1,0x8da4c1,.35);g.lineBetween(q.x,q.y-75,q.x+(y<0?90:-90),q.y+27);
      }
    }
    // Paint the dynamic overlays and sprites above static yard numbers.
  }
  private drawRoutes(){
    const g=this.markers;
    g.clear();
    for(const x of [sim.field.midfield-5,sim.field.length-5]){
      this.quad(g,Math.min(screenX(x),screenX(x+5)),0,Math.max(screenX(x),screenX(x+5)),sim.field.width,0xf2a65a,sim.noRunZone && sim.spot>=x && sim.spot<x+5 ? .38 : .20);
      this.line(g,{x:screenX(x),y:0},{x:screenX(x),y:sim.field.width},0xf2a65a,1,.65);
    }
    this.line(g,{x:screenX(sim.spot),y:0},{x:screenX(sim.spot),y:sim.field.width},0x65d4ff,3,.95);
    this.line(g,{x:screenX(sim.target),y:0},{x:screenX(sim.target),y:sim.field.width},0xffdc6c,3,.95);
    if(sim.phase!=='ready'||sim.mustPunt||localDefending())return;
    for(const player of sim.offense.slice(1)){
      let previous:Point=player;
      for(const end of player.route){
        const d=distance(previous,end), segments=Math.max(1,Math.ceil(d/1.2));
        for(let j=0;j<segments;j+=2){
          const start=j/segments, finish=Math.min(1,(j+1)/segments);
          this.line(g,{x:screenX(previous.x+(end.x-previous.x)*start),y:previous.y+(end.y-previous.y)*start},{x:screenX(previous.x+(end.x-previous.x)*finish),y:previous.y+(end.y-previous.y)*finish},sim.play.runner===player.id?0xb0f4a6:0xffef94,sim.play.runner===player.id?3:2,.85);
        }
        previous=end;
      }
      const p=projectLive(previous);g.fillStyle(sim.play.runner===player.id?0xb0f4a6:0xffef94);g.fillCircle(p.x,p.y,3);
    }
  }
  private drawPlayer(player:Player,time:number,replay?:{active:boolean;holdsBall:boolean;tired:boolean;onDefense:boolean;zoom:number}){
    const g=this.actors,p=replay?project({x:replay.onDefense?sim.field.length-player.x:player.x,y:player.y}):projectLive(player),x=Math.round(p.x),y=Math.round(p.y);
    const home=player.team==='home';
    const c=hex(home?colors.home:colors.away), shade=darken(c,.55),trim=hex(home?sim.homeTeam.trim:sim.awayTeam.trim);
    const active=replay?.active??(player===localControl()&&(sim.phase==='live'||sim.phase==='ready'||(localDefending()&&sim.phase==='flight')));
    const holdsBall=replay?.holdsBall??(player===visibleBallCarrier(sim));
    if(holdsBall)this.drawPossessionRing(x,y,replay?.zoom??this.frame.zoom);
    const tired=replay?.tired??sim.fatigue.needsRest(player.athlete?.id);
    if(tired){
      const pulse=.15+.09*Math.sin(time/170);
      this.possessionFx.fillStyle(0x37a8ff,pulse);this.possessionFx.fillEllipse(x,y-14,58,64);
      this.possessionFx.lineStyle(3,0x69d9ff,.88);this.possessionFx.strokeEllipse(x,y-14,47,58);
      g.fillStyle(0x083a70);g.fillRoundedRect(x+10,y-67,16,23,4);
      g.lineStyle(2,0x9deaff);g.strokeRoundedRect(x+10,y-67,16,23,4);
      g.fillStyle(0xdaf8ff);g.fillRect(x+17,y-64,3,10);g.fillRect(x+17,y-51,3,3);
    }
    const frame=player.running?Math.floor(time/82)%4:0;
    const shadeSkin=skin[(player.id+(home?0:2))%5]!;
    const palette:Record<string,number>={O:0x17262c,H:[0x2f2423,0x553827,0x8f633b,0x1b252b,0x49353c][(player.id+(home?0:1))%5]!,S:shadeSkin,L:lighten(shadeSkin,.34),J:lighten(c,.28),C:c,D:shade,T:trim,F:0xffdf54,Q:0x8d9c99,P:0xe5e6d4,W:0xf7f2dd};
    const cell=sim.timed?2.65:2.4,rows=athleteSprite(player.running,frame),flip=player.team==='away';
    g.fillStyle(0x0b2c25,.26);g.fillEllipse(x+3,y+5,40,14);g.fillStyle(0x10291f,.55);g.fillEllipse(x,y+2,32,10);
    if(sim.momentum.isHot(player.athlete?.id)){
      g.lineStyle(3,0xffae49,.95);g.strokeEllipse(x,y+2,47,18);
      for(let i=0;i<5;i++){const dx=(i-2)*7,dy=(Math.floor(time/100)+i*3)%8;g.fillStyle(i%2?0xffdd71:0xff783d,.9);g.fillRect(x+dx-2,y-8-dy,4,7);}
    }
    if(active&&!holdsBall){
      g.lineStyle(2.6,0xb6ff8e);g.strokeEllipse(x,y+1,41,15);
      g.fillStyle(0xb6ff8e);g.fillTriangle(x-4,y+9,x+4,y+9,x,y+5);
      if(sim.boost>0){g.fillRect(x-18,y-5,7,2);g.fillRect(x-23,y-1,7,2);}
    }
    const left=x-7.5*cell,top=y-(rows.length-1)*cell;
    for(const [ry,row] of rows.entries())for(let rx=0;rx<row.length;rx++){
      const color=palette[row[rx]!];if(color===undefined)continue;
      const px=left+(flip?14-rx:rx)*cell,py=top+ry*cell;
      g.fillStyle(color);g.fillRect(px,py,cell+.14,cell+.14);
      const material=row[rx]!;
      if('SLCJDTQPW'.includes(material)){
        // Fine half-cell light and shadow create the 32-bit-era impression without enlarging hitboxes.
        const edge=row[rx-1]!==material||rows[ry-1]?.[rx]!==material;
        g.fillStyle(edge?lighten(color,.22):darken(color,.86),.72);g.fillRect(px+(flip?cell*.48:0),py,cell*.52,cell*.48);
        if((rx+ry)%4===0){g.fillStyle(darken(color,.74),.7);g.fillRect(px+cell*.5,py+cell*.55,cell*.5,cell*.45);}
      }
    }
    // Faces, stitched sleeve bands and boot highlights at the finer pixel scale.
    g.fillStyle(0x302922,.95);g.fillRect(x+(flip?-5:4),top+cell*3.1,cell*.7,cell*.65);
    g.fillStyle(lighten(trim,.35));g.fillRect(x-10,y-31,6,1.5);g.fillRect(x+5,y-31,6,1.5);
    if(sim.settings.stars&&sim.isStar(player)){g.fillStyle(0x362b1b);g.fillCircle(x-21,y-47,7);g.fillStyle(0xffdc65);g.fillTriangle(x-21,y-53,x-26,y-42,x-16,y-42);g.fillTriangle(x-27,y-49,x-15,y-49,x-21,y-40);}
    // Bright detachable flag belts, drawn outside the body for unmistakable side visibility.
    for(const side of [-1,1]){
      const fx=x+side*15,fy=y-19,flutter=player.running?(frame===1?3:frame===3?-2:0):0;
      g.fillStyle(0x1b2830);g.fillRect(x-17,y-23,34,3);
      g.fillStyle(0x1b2830);g.fillRect(fx-4,fy-2,9,15);
      g.fillStyle(home?0xffdf51:0x9cf6ff);g.fillRect(fx-3,fy,7,12);
      g.fillStyle(0xfff9de);g.fillRect(fx-2,fy+1,5,3);
      if(flutter){g.fillStyle(home?0xffdf51:0x9cf6ff);g.fillRect(fx-2+flutter,fy+9,5,5);}
    }
    // Miniature two-digit jersey identifier, kept upright even when the sprite faces left.
    const jersey=String(player.athlete?.number??player.id+1).padStart(2,'0');
    g.fillStyle(0xfff9db);for(const d of digitPixels(jersey))g.fillRect(x-4.6+d.x*1.25,y-28+d.y*1.25,1.35,1.35);
    if(holdsBall){
      const bx=x+(flip?-16:16);g.fillStyle(0x41291c);g.fillRect(bx-4,y-27,10,8);
      g.fillStyle(0xb6763b);g.fillRect(bx-3,y-26,8,6);g.fillStyle(0xe7bd85);g.fillRect(bx-2,y-25,3,1);
      g.fillStyle(0xffebce);g.fillRect(bx,y-26,1,5);
    }
  }
  private drawPossessionRing(x:number,y:number,zoom:number){
    // An outlined gold disc below the player's feet; separate from the green control ring.
    const g=this.possessionFx,k=carrierScale(zoom),w=2*CARRIER_RADIUS_X*k,h=2*CARRIER_RADIUS_Y*k;
    g.fillStyle(0xffd84c,.21);g.fillEllipse(x,y+2,w,h);
    g.lineStyle(8*k,0x20261c,.98);g.strokeEllipse(x,y+2,w,h);
    g.lineStyle(4.5*k,0xffc52f);g.strokeEllipse(x,y+2,w,h);
    g.lineStyle(1.3*k,0xfff8c6);g.strokeEllipse(x,y+2,w-1.5*k,h-1.5*k);
  }
  private drawBall(ball:BallVisual,zoom:number){
    const g=this.ballFx,{ground,center,kind,trail,angle}=ball,airborne=kind==='pass';
    const scale=airborne?passScale(zoom):1;
    const radius=airborne?PASS_RADIUS_X*scale:9,halfHeight=radius*.56;
    g.fillStyle(0x10251f,.55);g.fillEllipse(ground.x,ground.y,airborne?24*scale:12,airborne?9*scale:5);
    if(airborne){
      // Bright, fading motion beads along the actual arc, including in replays.
      trail.forEach((p,i)=>{
        const f=(i+1)/(trail.length+1);
        g.fillStyle(0xffdc6b,.14+f*.31);g.fillCircle(p.x,p.y,(2+f*3)*scale);
      });
      g.fillStyle(0xffe88b,.24);g.fillCircle(center.x,center.y,radius+5*scale);
    }
    // Rotate a pointed, laced leather football along the throw rather than a tiny brown dot.
    const cos=Math.cos(angle),sin=Math.sin(angle);
    const at=(x:number,y:number)=>({x:center.x+x*cos-y*sin,y:center.y+x*sin+y*cos});
    const points=[at(-radius,0),at(-radius*.58,-halfHeight*.77),at(0,-halfHeight),at(radius*.58,-halfHeight*.77),at(radius,0),at(radius*.58,halfHeight*.77),at(0,halfHeight),at(-radius*.58,halfHeight*.77)];
    g.fillStyle(0x91481e);g.fillPoints(points,true);
    g.fillStyle(0xca8440);g.fillPoints([at(-radius*.83,0),at(-radius*.58,-halfHeight*.77),at(0,-halfHeight),at(radius*.58,-halfHeight*.77),at(radius*.83,0),at(0,halfHeight*.3)],true);
    g.lineStyle(airborne?3.5*scale:2,0x392218);g.strokePoints(points,true,true);
    g.lineStyle(airborne?1.7*scale:1,0xffefc5);g.strokePoints(points,true,true);
    const seam=(x1:number,y1:number,x2:number,y2:number,width:number)=>{const a=at(x1,y1),b=at(x2,y2);g.lineStyle(width,0xfff6de);g.lineBetween(a.x,a.y,b.x,b.y);};
    seam(-radius*.36,-halfHeight*.1,radius*.36,-halfHeight*.1,airborne?2*scale:1);
    for(const f of [-.24,0,.24])seam(radius*f,-halfHeight*.39,radius*f,halfHeight*.2,airborne?1.5*scale:1);
  }
  private snapshot(time:number){
    const holder=visibleBallCarrier(sim);
    const actors=[...sim.offense,...sim.defense].map(p=>({player:{...p,athlete:p.athlete?{...p.athlete}:undefined},active:p===localControl()&&(sim.phase==='live'||sim.phase==='ready'||(localDefending()&&sim.phase==='flight')),holdsBall:p===holder,tired:sim.fatigue.needsRest(p.athlete?.id)}));
    this.recorder.add({actors,ball:ballVisual(sim,projectLive),onDefense:sim.onDefense,cam:{...this.frame},time});
  }
  private renderReplay(delta:number){
    const frame=this.recorder.at(this.replayTime/75);if(!frame){replayActive=false;return;}
    const cam=this.cameras.main;cam.setZoom(frame.cam.zoom).centerOn(frame.cam.x,frame.cam.y);
    this.markers.clear();this.actors.clear();this.possessionFx.clear();this.ballFx.clear();this.weatherFx.clear();this.labels.forEach(l=>l.setVisible(false));
    const at=(p:Point)=>project({x:frame.onDefense?sim.field.length-p.x:p.x,y:p.y});
    const actors=[...frame.actors].sort((a,b)=>at(a.player).y-at(b.player).y);
    for(const actor of actors)this.drawPlayer(actor.player,frame.time,{...actor,onDefense:frame.onDefense,zoom:frame.cam.zoom});
    if(frame.ball)this.drawBall(frame.ball,frame.cam.zoom);
    this.reportBallVisual(frame.actors.find(a=>a.holdsBall)?.player,frame.ball,frame.cam.zoom);
    this.replayTime+=delta*.8;
    if(this.replayTime/75>=this.recorder.length+6){replayActive=false;sync();}
  }
  private reportBallVisual(holder:Player|undefined,ball:BallVisual|undefined,zoom:number){
    const data=get('game').dataset;
    data.ballCarrier=holder?holder.team+':'+holder.id:'';
    data.ballVisual=ball?.kind??(holder?'held':'none');
    data.ballDiameter=ball?.kind==='pass'?String(2*PASS_RADIUS_X*passScale(zoom)):'0';
  }
  private animateFans(time:number){
    if(this.lastSim===sim&&time-this.lastFanFrame<80)return;this.lastFanFrame=time;
    const g=this.crowdFx;g.clear();const v=matchStadium(),d=clubDesign(sim.stadiumHome.id,sim.multiplayer),lead=sim.userIsHome?sim.score-sim.opponentScore:sim.opponentScore-sim.score;
    const hype=fanExcitement(sim.crowd.value,sim.neutral?0:lead,sim.settings.crowdSupport??.5);
    for(let i=0;i<Math.floor(25+hype*95);i++){
      const side=i%2===0?-1:1,x=-3+(i*7.71)%(sim.field.length+6),y=side===-1?-5.5-(i%v.tiers)*1.5:sim.field.width+4.5+(i%3)*1.3;
      const p=project({x,y}),wave=d.fans==='wave'?Math.sin(time*.004-x*.16):Math.sin(time*(d.fans==='drums'?.012:.006)+i*1.9),jump=wave>1-hype*2?Math.round(hype*6):0;
      g.fillStyle(i%4?hex(d.color):hex(d.trim),.95);g.fillRect(p.x-2,p.y-4-jump,5,5);g.fillStyle(0xe6bd91);g.fillRect(p.x-1,p.y-7-jump,3,3);
      if(d.fans==='flags'||d.fans==='intense'&&i%3===0){g.lineStyle(1,0xe9e4d0,.8);g.lineBetween(p.x+2,p.y-2-jump,p.x+2,p.y-12-jump);g.fillStyle(hex(d.trim),.9);g.fillTriangle(p.x+2,p.y-12-jump,p.x+9,p.y-10-jump,p.x+2,p.y-7-jump);}
      else if(d.fans==='drums'&&i%5===0){g.fillStyle(hex(d.trim));g.fillCircle(p.x+4,p.y-1-jump,3);}
      else if(jump){g.fillStyle(0xe6bd91,.9);g.fillRect(p.x-4,p.y-6-jump,2,5);g.fillRect(p.x+4,p.y-6-jump,2,5);}
    }
  }
  update(time:number,delta:number){
    if(!league.inGame||((lobby.open||get<HTMLDialogElement>('customize-dialog').open)&&!sim.multiplayer))return;
    if(this.fieldKey!==this.fieldSignature())this.paintField();
    if(this.lastSim!==sim){this.recorder.clear();replayActive=false;replayAvailable=false;}
    if(replayActive){this.wasReplay=true;this.renderReplay(delta);return;}
    if(this.wasReplay){this.wasReplay=false;sync();}
    if((sim.phase==='ready'||sim.phase==='strategy')&&this.priorPhase!==sim.phase){this.recorder.clear();replayAvailable=false;this.recordTime=0;}
    if(sim.multiplayer){const input=movement();online.move(input.x,input.y);}else sim.step(delta/1000,movement());
    const cam=this.cameras.main;
    const pre=sim.phase==='ready'||sim.phase==='strategy'||sim.phase==='conversion';
    const viewport={width:cam.width,height:cam.height};
    const subjects=cameraSubjects(sim);
    this.frame=fitCamera(subjects.bounds,subjects.preferred,this.frame,delta,viewport,pre||this.lastSim!==sim);
    cam.setZoom(this.frame.zoom).centerOn(this.frame.x,this.frame.y);
    this.lastSim=sim;
    if(sim.phase==='live'||sim.phase==='flight'){
      if(!this.recorder.length||this.recordTime>=75){this.snapshot(time);this.recordTime=0;}this.recordTime+=delta;
    }else if(sim.phase==='result'&&this.priorPhase!==sim.phase&&this.recorder.length){this.snapshot(time);replayAvailable=this.recorder.length>1;}
    this.priorPhase=sim.phase;
    const mini=get('mini-field');mini.style.setProperty('--ball',Math.max(0,Math.min(100,screenX(sim.ball.x)/sim.field.length*100))+'%');
    const window=cameraWindow(this.frame,viewport,sim.field);
    mini.style.setProperty('--view',window.start+'%');
    mini.style.setProperty('--view-width',window.width+'%');
    const game=get('game');
    game.dataset.cameraX=String(this.frame.x);game.dataset.cameraY=String(this.frame.y);game.dataset.cameraZoom=String(this.frame.zoom);
    game.dataset.fatigued=JSON.stringify([...sim.offense,...sim.defense].filter(p=>sim.fatigue.needsRest(p.athlete?.id)).map(p=>p.team+':'+p.id));
    game.dataset.receivers=JSON.stringify(sim.offense.slice(1).map(p=>({id:p.id,...projectLive(p)})));
    const visual=ballVisual(sim,projectLive);
    this.reportBallVisual(visibleBallCarrier(sim),visual,this.frame.zoom);
    this.animateFans(time);
    this.drawRoutes(); this.actors.clear();this.possessionFx.clear();this.ballFx.clear();
    const players=[...sim.offense,...sim.defense].sort((a,b)=>projectLive(a).y-projectLive(b).y);
    for(const p of players)this.drawPlayer(p,time);
    for(const p of localDefending()?sim.defense:sim.offense){
      const label=this.labels[p.id]!;const point=projectLive(p);
      label.setPosition(point.x,point.y-(sim.fatigue.needsRest(p.athlete?.id)?73:50)).setScale(Math.min(1.65,CLOSE_ZOOM/this.frame.zoom));
      label.setText(localDefending()?String(p.id+1):p.id===0?'QB':sim.phase==='ready'&&p.id===CENTER_ID?'C':sim.play.runner===p.id?'RB':String(p.id));
      label.setVisible(localDefending()?sim.defenseCanAct&&!sim.opponentWillPunt:(sim.phase==='ready'&&!sim.mustPunt)||(sim.phase==='live'&&sim.carrier===0));
      label.setBackgroundColor(localDefending()?(p.id===sim.selectedDefender?'#b7f4a3':'#a2c8f5'):p.id===0||sim.play.runner===p.id?'#b7f4a3':'#f2df96');
    }
    if(visual)this.drawBall(visual,this.frame.zoom);
    if(sim.phase==='result'&&(sim.result?.outcome==='touchdown'||sim.result?.title.includes('PICK SIX'))){const g=this.ballFx;for(let i=0;i<24;i++){const p=projectLive(sim.ball),a=i*2.399+time*.001,r=24+(time*.05+i*13)%90;g.fillStyle([0xffd46e,0x78d6ff,0xf4f0d1,0xe76e65][i%4]!, .85);g.fillRect(p.x+Math.cos(a)*r,p.y-55+Math.sin(a)*r*.65,4,7);}}
    this.weatherFx.clear();
    const weather=sim.settings.weather;
    if(weather==='rain'||weather==='snow'||weather==='windy'){
      const g=this.weatherFx;
      for(let i=0;i<(weather==='rain'?100:weather==='snow'?65:20);i++){
        const w=cam.width/this.frame.zoom,h=cam.height/this.frame.zoom;
        const x=this.frame.x-w/2+(i*93.7+time*(weather==='windy'?.15:weather==='rain'?.055:.022))%w;
        const y=this.frame.y-h/2+(i*37.1+time*(weather==='rain'?.24:weather==='snow'?.055:.018))%h;
        if(weather==='snow'){g.fillStyle(0xf1f6ff,.55);g.fillCircle(x,y,1.8);}
        else{g.lineStyle(1,weather==='rain'?0xb4dbfa:0xe1dba2,.3);g.lineBetween(x,y,x+(weather==='rain'?4:12),y+(weather==='rain'?11:2));}
      }
    }
    this.timer+=delta; if(this.timer>75){sync();this.timer=0;}
  }
}
// Timeout coaching, procedural audio and private online match controls.
const coachCanvas=document.createElement('canvas');coachCanvas.width=32;coachCanvas.height=40;const coachCtx=coachCanvas.getContext('2d')!;
const coachPixels=[
  '...........HHHHHHHHHH...........',
  '.........HHHHHHHHHHHHHH.........',
  '........HHHHHHHHHHHHHHHH........',
  '........HHSSSSSSSSSSSSHH........',
  '.......HHSSSSSSSSSSSSSSHH.......',
  '.......HHSSBBSSSSBBSSSSHH.......',
  '.......HHSSWWSSSSWWSSSSHH.......',
  '.......HHSSSSSSSSSSSSSSHH.......',
  '........HSSSSBBBBSSSSSSH........',
  '.........HSSSSSSSSSSSSH.........',
  '..........HSSSSSSSSSSH..........',
  '...........HHHHHHHHHH...........',
  '.........CCCCSSSSCCCCCC.........',
  '.......CCCCCCCCCCCCCCCCCC.......',
  '......CCCCCCCCCCCCCCCCCCCC......',
  '.....CCCCCCCCCCCCCCCCCCCCCC.....',
  '.....CCCTTTCCCCCCCTTTCCCCC.....',
  '....SSCCCCCCCCCCCCCCCCCCCSS....',
  '....SSCCCCCCCCCCCCCCCCCCCSS....',
  '....SSCCCCCCCCCCCCCCCCCCCSS....',
  '....SSCCCCCCCCCCCCCCCCCCCSS....',
  '....SSCCCCCCCCCCCCCCCCCCCSS....',
  '....SSCCCCCCCCCCCCCCCCCCCSS....',
  '....SSCCCCCCCCCCCCCCCCCCCSS....',
  '.....SCCCCCCCCCCCCCCCCCCCS.....',
  '......CCCCCCCCCCCCCCCCCCC......',
  '.......BBBBBBBBBBBBBBBBB.......',
  '.......PPPPPPPPPPPPPPPPP.......',
  '.......PPPPPPP..PPPPPPPP.......',
  '.......PPPPPPP..PPPPPPPP.......',
  '.......PPPPPPP..PPPPPPPP.......',
  '.......PPPPPPP..PPPPPPPP.......',
  '.......PPPPPPP..PPPPPPPP.......',
  '.......PPPPPPP..PPPPPPPP.......',
  '.......PPPPPPP..PPPPPPPP.......',
  '......BBBBBBBB..BBBBBBBBB......',
  '......BBBBBBBB..BBBBBBBBB......',
];
const coachColors:Record<string,string>={H:'#354458',S:'#e6b67d',B:'#182534',W:'#fff6dc',C:'#357fa7',T:'#ffdd6c',P:'#a9adb7'};
coachPixels.forEach((row,y)=>[...row].forEach((p,x)=>{if(coachColors[p]){coachCtx.fillStyle=coachColors[p]!;coachCtx.fillRect(x,y+2,1,1);}}));
get<HTMLImageElement>('coach-art').src=coachCanvas.toDataURL();
PHRASES.forEach((phrase,i)=>{
  const b=document.createElement('button');b.type='button';b.textContent=phrase;b.addEventListener('click',()=>{
    if(sim.multiplayer)send('phrase',i);
    else if(sim.chooseTimeout(i)){timeoutResultOpen=true;audio.cue('select');}
    sync();
  });get('coach-phrases').append(b);
});
get('timeout-call').addEventListener('click',()=>{if(sim.multiplayer)send('timeout');else if(sim.callTimeout()){keys.clear();touch.clear();}sync();});
get('coach-dismiss').addEventListener('click',()=>{timeoutResultOpen=false;sync();});
function syncTimeout(){
  const t=sim.timeouts.teams[localSide()],pending=sim.timeouts.pending,last=sim.timeouts.last;
  setText('timeout-count',t.remaining+' timeout'+(t.remaining===1?'':'s')+' remaining');
  get<HTMLButtonElement>('timeout-call').disabled=!sim.canTimeout(localSide())||timeoutResultOpen||(sim.multiplayer&&!online.playing);
  const effect=t.effect>0?'+5%':t.effect<0?'−5%':'0%';
  setText('timeout-effect',t.plays?'COACH EFFECT '+effect+' · '+t.plays+' plays':last?.side===localSide()?'Coach effect ended':'');
  get('timeout-overlay').hidden=!pending&&!timeoutResultOpen;
  get('coach-phrases').hidden=!pending||pending.side!==localSide();
  get('coach-dismiss').hidden=!timeoutResultOpen;
  setText('coach-prompt',pending&&pending.side!==localSide()?opposingClub().name+' is choosing a motivational message.':timeoutResultOpen?'The coach has spoken.':'Choose a motivational phrase. Its effect is a surprise!');
  if(timeoutResultOpen&&last)setText('coach-outcome',last.effect>0?'TEAM INSPIRED! +5% skill for 3 plays.':last.effect<0?'TEAM UNSETTLED! −5% skill for 3 plays.':'TEAM STEADY · No skill change for 3 plays.');
  else setText('coach-outcome','');
  const k=pending?pending.side+':'+sim.drive+':'+sim.timeouts.teams[pending.side].remaining:'';
  if(k&&k!==timeoutLastKey){keys.clear();touch.clear();online.stop();audio.cue('timeout');}
  timeoutLastKey=k;
}
let announcerSim:Simulation|undefined,lastAnnouncement='',announcementUntil=0;
function syncAnnouncer(){
  if(announcerSim!==sim){announcerSim=sim;lastAnnouncement='';announcementUntil=0;}
  if(sim.announcement!==lastAnnouncement){lastAnnouncement=sim.announcement;
    if(lastAnnouncement){announcementUntil=performance.now()+4200;setText('announcer-line',lastAnnouncement);
      if(audio.effects&&typeof speechSynthesis!=='undefined'&&typeof SpeechSynthesisUtterance!=='undefined')try{speechSynthesis.cancel();const utterance=new SpeechSynthesisUtterance(lastAnnouncement);utterance.rate=1.13;utterance.pitch=1.04;utterance.volume=.55;speechSynthesis.speak(utterance);}catch{}}
    else announcementUntil=0;
  }
  get('announcer').hidden=performance.now()>announcementUntil||replayActive;
}
const portraitCanvas=document.createElement('canvas');portraitCanvas.width=32;portraitCanvas.height=36;const portrait=portraitCanvas.getContext('2d');
if(portrait){const rect=(c:string,x:number,y:number,w:number,h:number)=>{portrait.fillStyle=c;portrait.fillRect(x,y,w,h);};
 rect('#142c41',0,0,32,36);rect('#385673',0,23,32,13);rect('#273542',5,25,22,11);rect('#eac49a',11,5,12,19);rect('#b7845c',11,19,12,5);rect('#58413d',9,3,15,6);rect('#363539',7,9,3,12);rect('#363539',24,9,3,12);rect('#8eabbf',8,8,18,2);rect('#f5d5b2',13,10,8,8);rect('#24313e',14,12,2,2);rect('#24313e',20,12,2,2);rect('#653c2f',15,20,6,1);rect('#202a36',24,19,2,6);rect('#202a36',22,24,4,2);rect('#f1e6d6',14,26,7,4);rect('#d8aa4c',16,27,3,9);get<HTMLImageElement>('announcer-face').src=portraitCanvas.toDataURL();}
let audioPhase='',audioSim:Simulation|undefined,audioCarrier=0;
function syncAudio(){
  if(audioSim!==sim){audioSim=sim;audioPhase=sim.phase;audioCarrier=sim.carrier;return;}
  if(audioPhase!==sim.phase){
    if(sim.phase==='live')audio.cue(audioPhase==='flight'?'catch':'snap');
    else if(sim.phase==='flight')audio.cue('pass');
    else if(sim.phase==='result'){const o=sim.result?.outcome;audio.cue(o==='touchdown'||sim.returnTouchdown?'score':o==='interception'||o==='defended'?'turnover':'flag');}
    else if(sim.phase==='finished')audio.cue('final');
    audioPhase=sim.phase;
  }audioCarrier=sim.carrier;
}
const audioLabels=()=>{setText('music-toggle','Music '+(audio.music?'on':'off'));setText('sound-toggle','Sound '+(audio.effects?'on':'off'));get('music-toggle').setAttribute('aria-pressed',String(audio.music));get('sound-toggle').setAttribute('aria-pressed',String(audio.effects));};
get('music-toggle').addEventListener('click',()=>{audio.toggle('music');audioLabels();});
get('sound-toggle').addEventListener('click',()=>{audio.toggle('effects');if(!audio.effects&&typeof speechSynthesis!=='undefined')speechSynthesis.cancel();audioLabels();});
document.addEventListener('pointerdown',()=>audio.unlock(),{passive:true});document.addEventListener('keydown',()=>audio.unlock());audioLabels();
const lobby=get<HTMLDialogElement>('online-lobby');
for(const team of TEAMS){get<HTMLSelectElement>('online-home').append(new Option(stockTeam(team.id).name,team.id));get<HTMLSelectElement>('online-away').append(new Option(stockTeam(team.id).name,team.id));}
get<HTMLSelectElement>('online-home').value='lake';get<HTMLSelectElement>('online-away').value='hawks';
function openLobby(){
  if(!lobby.open)lobby.showModal();
  get('online-share').hidden=true;setText('online-status','Choose teams to host, or enter a friend’s code.');
  keys.clear();touch.clear();online.stop();
}
get('online-nav').addEventListener('click',()=>{
  if(sim.multiplayer&&online.playing){if(!window.confirm('Leave the current online match?'))return;online.close();}
  else if(league.seasonMatch&&sim.plays>0&&sim.phase!=='finished'&&!window.confirm('Leave this unfinished season match?'))return;
  openLobby();
});
get('online-close').addEventListener('click',()=>{if(!online.playing)online.close();lobby.close();});
lobby.addEventListener('cancel',()=>{if(!online.playing)online.close();});
get('online-create').addEventListener('click',()=>{
  const home=get<HTMLSelectElement>('online-home').value,away=get<HTMLSelectElement>('online-away').value;
  if(home===away){setText('online-status','Choose two different teams.');return;}
  get('online-share').hidden=true;setText('online-status','Creating room…');online.connect({type:'create',home,away,night:get<HTMLSelectElement>('online-night').value==='night'});
});
get('online-join-form').addEventListener('submit',e=>{e.preventDefault();get('online-share').hidden=true;setText('online-status','Joining room…');online.connect({type:'join',code:get<HTMLInputElement>('online-code').value.trim()});});
get('online-copy').addEventListener('click',async()=>{const input=get<HTMLInputElement>('online-invite');input.select();try{await navigator.clipboard.writeText(input.value);setText('online-status','Invite link copied. Waiting for your opponent…');}catch{setText('online-status','Copy the selected invite link. Waiting for your opponent…');}});
function receiveOnline(m:ServerMessage){
  if(m.type==='room'){setText('online-status','Room '+m.code+' · '+(m.side==='home'?'Waiting for your opponent…':'Joining match…'));if(m.side==='home'){get('online-share').hidden=false;const u=new URL(location.href);u.searchParams.set('room',m.code);get<HTMLInputElement>('online-invite').value=u.href;}}
  else if(m.type==='start'){lobby.close();league.openOnlineMatch(m.settings);}
  else if(m.type==='state'&&sim.multiplayer){sim.applyOnlineSnapshot(m.state);sync();}
  else if(m.type==='closed'||m.type==='error'){if(m.type==='closed'&&!lobby.open)openLobby();setText('online-status',m.message);}
}
const inviteCode=new URLSearchParams(location.search).get('room');if(inviteCode){get<HTMLInputElement>('online-code').value=inviteCode;openLobby();}
phaserGame=new Phaser.Game({
  type: Phaser.CANVAS,
  width:1650,height:855,parent:'game',
  backgroundColor:'#203d32',pixelArt:false,antialias:true,
  scene:FieldScene,
  audio:{noAudio:true},
  scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH}
});
sync();
