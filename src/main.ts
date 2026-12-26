import { loadDesigns,clubDesign,stockStadium,stockTeam,fanExcitement } from './customization';
import { digitPixels } from './pixel-art';
import { HdAthleteRenderer, ATHLETE_SIZE, athleteScale, type AthletePose, type AthleteFacing } from './hd-athletes';
import { HdCrowdRenderer, drawHdLightTowers, drawHdFloodlights, drawHdWeather, drawHdPlayerShadow, drawHdPlayerEffects } from './hd-atmosphere';
import { drawHdVenue, drawHdTurf,drawHdGrandstands,drawHdEndzone,drawHdClubCrest,HdStadiumLive,type HdStadiumState,type StadiumEvent } from './hd-stadium';
import { HdReplayDirector } from './hd-replay';
import { HdBroadcast } from './hd-broadcast';
import { stadiumFor } from './stadiums';
import { WEATHER, formatGameDate, exhibitionDate, weatherFromRoll } from './match-day';
import { OFFENSE_STRATEGIES, DEFENSE_STRATEGIES, type OffenseStrategy, type DefenseStrategy } from './coaching';
import { renderRoster } from './roster-ui';
import Phaser from 'phaser';
import { Simulation, FIELD, MAX_DRIVES, CENTER_ID, distance, type Player, type Point, type DefenseMode, type MatchSettings } from './simulation';
import { fieldPosition, type OpponentDrive } from './opponent';
import { project, cameraCenter, SIDELINE_ANGLE } from './projection';
import { cameraSubjects, fitCamera, cameraWindow, CLOSE_ZOOM,relativeCameraZoom,viewportScale, type CameraFrame } from './camera';
import { matchupColors } from './teams';
import { ReplayBuffer } from './replay';
import { ballVisual, carrierScale, passScale, visibleBallCarrier, CARRIER_RADIUS_X, CARRIER_RADIUS_Y, PASS_RADIUS_X, type BallVisual } from './ball-visual';
import { ArcadeAudio } from './arcade-audio';
import { OnlineClient } from './online-client';
import type { OnlineCommand, ServerMessage } from './online-protocol';
import { PHRASES, type Side } from './timeouts';
import { TEAMS } from './teams';
import { PASS_TYPES,HALFTIME_PLANS,HOT_ROUTES,DEFENSE_DISGUISES,type PassType,type HalftimePlan,type HotRouteId,type DefenseDisguiseId } from './simulation';
import { loadCustomPlays } from './custom-plays';
import { setupPlayEditor } from './play-editor';
import { directionalInput,editableTarget,readGamepad,PAD } from './input';
import {GRAPHICS_QUALITY,GRAPHICS_STORAGE,CAMERA_STORAGE,parseGraphicsQuality,parseCameraPreference,type GraphicsQuality} from './graphics-settings';
import { MatchHighlights } from './highlight-reel';
import { drawMatchSidelines } from './match-presentation';
import { threeStars,threeStarAnnouncement } from './three-stars';
import { pregameSpeech,postgameSpeech,speechText,type CoachSpeech } from './coach-speech';
import { availableRoster } from './health';
import { archetypeFor } from './archetypes';
import { LeagueUI } from './league-ui';
import './style.css';
import './v13-interface.css';
import './v14-interface.css';

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
loadDesigns();
const classicLaunch=new URLSearchParams(location.search).get('classic')==='1';
let sim = new Simulation(Math.random,'play',{timed:!classicLaunch,stars:true,coaching:true,date:exhibitionDate(),weather:weatherFromRoll(Math.random(),10),penalties:true,injuries:true,customPlays:loadCustomPlays()});
let colors=matchupColors(sim.homeTeam,sim.awayTeam);
let replayActive=false;
let replayAvailable=false;
const audio=new ArcadeAudio();
const broadcast=new HdBroadcast(document);
const online=new OnlineClient(receiveOnline);
let timeoutResultOpen=false,timeoutLastKey='';
const localSide=():Side=>sim.multiplayer?online.side:'home';
const localDefending=()=>sim.possession!==localSide();
const localClub=()=>localSide()==='home'?sim.homeTeam:sim.awayTeam;
const opposingClub=()=>localSide()==='home'?sim.awayTeam:sim.homeTeam;
const localControl=()=>localDefending()?sim.defense[sim.selectedDefender]:sim.offense[sim.carrier];
const localBook=()=>sim.playbookForSide(localSide());
const localBoostUsed=()=>sim.multiplayer&&localDefending()?sim.defenseBoostUsed:sim.boostUsed;
function send(kind:OnlineCommand['kind'],index?:number,unit?:'offense'|'defense'){online.send({kind,index,unit,phase:sim.phase} as OnlineCommand);}

function matchColors(){if(sim.userIsHome)return matchupColors(sim.homeTeam,sim.awayTeam);const c=matchupColors(sim.awayTeam,sim.homeTeam);return {home:c.away,away:c.home};}
const matchStadium=()=>sim.multiplayer?stockStadium(sim.settings.venue??sim.homeTeam.id):stadiumFor(sim.settings.venue??sim.homeTeam.id);
let phaserGame:Phaser.Game|undefined;
const getPreference=(key:string)=>{try{return localStorage.getItem(key);}catch{return null;}};
const savePreference=(key:string,value:string)=>{try{localStorage.setItem(key,value);}catch{}};
let graphicsQuality=parseGraphicsQuality(getPreference(GRAPHICS_STORAGE)),cameraMode=parseCameraPreference(getPreference(CAMERA_STORAGE));
let replayAngle:'auto'|'wide'|'pursuit'|'close'='auto';
get<HTMLSelectElement>('graphics-quality').value=graphicsQuality;
get<HTMLSelectElement>('camera-mode').value=cameraMode;
get('graphics-quality').addEventListener('change',()=>{
  graphicsQuality=parseGraphicsQuality(get<HTMLSelectElement>('graphics-quality').value);
  savePreference(GRAPHICS_STORAGE,graphicsQuality);
  const q=GRAPHICS_QUALITY[graphicsQuality];phaserGame?.scale.setGameSize(q.width,q.height);
});
get('camera-mode').addEventListener('change',()=>{cameraMode=parseCameraPreference(get<HTMLSelectElement>('camera-mode').value);savePreference(CAMERA_STORAGE,cameraMode);});
get('replay-angle').addEventListener('change',()=>{const v=get<HTMLSelectElement>('replay-angle').value;replayAngle=v==='wide'||v==='pursuit'||v==='close'?v:'auto';});

const league:LeagueUI=new LeagueUI(startMatch,():boolean=>{
  if(sim.multiplayer&&online.playing){if(!window.confirm('Leave the online match?'))return false;online.close();}
  // Only unfinished season matches need explicit confirmation; exhibition results are disposable.
  return !league.seasonMatch||sim.phase==='finished'||sim.plays===0||window.confirm('Leave this match? Completed season games are saved; this unfinished match will restart.');
},()=>{keys.clear();touch.clear();phaserGame?.scale.refresh();sync();});
function startMatch(settings:MatchSettings){
  sim=new Simulation(Math.random,settings.multiplayer?'play':sim.defenseMode,{...settings,timed:settings.timed??!classicLaunch,coaching:!settings.multiplayer&&!settings.scenario,customPlays:settings.multiplayer?undefined:loadCustomPlays(),date:settings.date??exhibitionDate(),weather:settings.weather??weatherFromRoll(Math.random(),10),stars:true,penalties:settings.penalties??true,injuries:settings.injuries??true});colors=matchColors();replayActive=false;replayAvailable=false;
  releaseInputs();timeoutResultOpen=false;timeoutLastKey='';sync();
}
const hex=(c:string)=>parseInt(c.slice(1),16);
const darken=(c:number,k:number)=>((Math.round((c>>16&255)*k)<<16)|(Math.round((c>>8&255)*k)<<8)|Math.round((c&255)*k));
const keys = new Set<string>();
const touch = new Set<string>();
let padMovement:Point={x:0,y:0},padHeld=new Set<number>(),padIndex:number|undefined,padNeedsNeutral=true;

const order = ['1ST', '2ND', '3RD', '4TH'];
const screenX=(x:number)=>sim.onDefense?sim.field.length-x:x;
const projectLive=(p:Point)=>project({x:screenX(p.x),y:p.y});
const movement = () => {
  const keyboard=directionalInput(keys,touch,sim.onDefense);return keyboard.x||keyboard.y?keyboard:padMovement;
};
function act() {
  if(!league.inGame||sim.timeouts.pending||timeoutResultOpen||(sim.multiplayer&&online.paused))return;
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
function pumpFake(){if(sim.multiplayer)send('pump');else sim.pumpFake();sync();}
function divePull(){if(sim.multiplayer)send('dive');else sim.divePull();sync();}
function setPassType(type:PassType){if(sim.multiplayer)online.send({kind:'pass-type',passType:type,phase:sim.phase});else sim.setPassType(type);sync();}
get<HTMLSelectElement>('pass-type').addEventListener('change',e=>setPassType((e.target as HTMLSelectElement).value as PassType));
get('pump-fake').addEventListener('click',pumpFake);get('dive-pull').addEventListener('click',divePull);
const hotReceiver=get<HTMLSelectElement>('hot-route-receiver'),hotRoute=get<HTMLSelectElement>('hot-route');
const disguise=get<HTMLSelectElement>('defense-disguise'),playAction=get<HTMLButtonElement>('play-action');
for(const [id,v] of Object.entries(HOT_ROUTES))hotRoute.add(new Option(v.label,id));
for(const [id,v] of Object.entries(DEFENSE_DISGUISES))disguise.add(new Option(v.label,id));
hotReceiver.addEventListener('change',()=>sync());
hotRoute.addEventListener('change',()=>{
  const index=Number(hotReceiver.value),route=hotRoute.value as HotRouteId;
  if(sim.multiplayer)online.send({kind:'hot-route',index,route,phase:sim.phase});else sim.setHotRoute(index,route);sync();
});
playAction.addEventListener('click',()=>{
  const enabled=!sim.playActionEnabled;
  if(sim.multiplayer)online.send({kind:'play-action',enabled,phase:sim.phase});else sim.setPlayAction(enabled);sync();
});
disguise.addEventListener('change',()=>{
  const value=disguise.value as DefenseDisguiseId;
  if(sim.multiplayer)online.send({kind:'disguise',disguise:value,phase:sim.phase});else sim.setDefenseDisguise(value);sync();
});
function syncTactics(ready:boolean,defending:boolean,paused:boolean){
  const showOffense=ready&&!defending&&sim.play.kind==='pass'&&!sim.mustPunt;
  const showDefense=ready&&defending&&!sim.opponentWillPunt&&!sim.mustPunt;
  get('offense-tactics').hidden=!showOffense;
  get('defense-tactics').hidden=!showDefense;
  if(showOffense){
    hotRoute.value=sim.hotRoutes[Number(hotReceiver.value)]??'original';
    const allowed=!paused&&!sim.timeouts.pending&&sim.canSelectPlay(sim.playIndex);
    hotReceiver.disabled=hotRoute.disabled=!allowed;
    playAction.disabled=!allowed||!sim.canPlayAction;
    playAction.setAttribute('aria-pressed',String(sim.playActionEnabled));setText('play-action',sim.playActionEnabled?'Play action on':'Play action off');
    const changes=Object.entries(sim.hotRoutes).map(([n,r])=>'R'+n+' '+HOT_ROUTES[r!].label).join(' · ');
    setText('tactical-detail',sim.noRunZone?'Play action unavailable in pass-only zones. '+changes:
      (sim.playActionEnabled?'Fake handoff; wait for the quarterback to set. ':'')+(changes||HOT_ROUTES[hotRoute.value as HotRouteId].description));
  }
  if(showDefense){
    disguise.value=sim.defenseDisguise;disguise.disabled=paused||!!sim.timeouts.pending;
    setText('disguise-detail',DEFENSE_DISGUISES[sim.defenseDisguise].description+(sim.defenseDisguise!=='none'?' Actual call: '+sim.activeDefensePlay.name+'.':''));
  }
}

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
  if(!league.inGame||document.querySelector('dialog[open]')||sim.timeouts.pending||timeoutResultOpen||(sim.multiplayer&&online.paused))return;if(replayActive){if(e.key==='Escape'||e.key===' '){e.preventDefault();replayActive=false;sync();}return;}
  const k = e.key.toLowerCase();
  if(k==='tab'){if(localDefending()&&sim.defenseCanAct){e.preventDefault();if(!e.repeat)switchDefender();}return;}
  if(editableTarget(e.target)||(e.target instanceof HTMLButtonElement&&(e.target.classList.contains('coach-listen')||e.target.classList.contains('hd-entrance-skip')||sim.phase==='strategy'&&e.target.classList.contains('strategy-card'))))return;
  if (!['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright',' ','1','2','3','4','5','shift','p','e','q','f','g'].includes(k)) return;
  e.preventDefault(); keys.add(k);
  if (e.repeat) return;
  if (k === ' ') act();
  if (k === 'p'&&!localDefending()) punt();
  if(k==='e')contest();if(k==='q')audible();if(k==='f'&&!localDefending())pumpFake();if(k==='g'&&localDefending())divePull();
  if (k === 'shift') boost();
  if (/^[1-5]$/.test(k)) pass(Number(k));
});
window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
function releaseInputs(){keys.clear();touch.clear();padMovement={x:0,y:0};padNeedsNeutral=true;document.querySelectorAll('[data-move].active').forEach(b=>b.classList.remove('active'));online.stop();}
window.addEventListener('gamepaddisconnected',()=>{padMovement={x:0,y:0};padHeld.clear();padIndex=undefined;padNeedsNeutral=true;online.stop();});
window.addEventListener('blur',releaseInputs);window.addEventListener('pagehide',releaseInputs);
document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseInputs();});
setupPlayEditor(releaseInputs);
get('training-nav').addEventListener('click',()=>{releaseInputs();get<HTMLDialogElement>('training-dialog').showModal();});
get('training-close').addEventListener('click',()=>get<HTMLDialogElement>('training-dialog').close());
function training(scenario:'practice'|'two-minute',practiceDefense=false){
  const settings:MatchSettings={home:sim.settings.home,away:sim.settings.away,difficulty:sim.settings.difficulty,playoff:false,scenario,practiceDefense,timed:scenario==='two-minute'||!!sim.settings.timed,quarterSeconds:180,venue:sim.settings.home,night:sim.settings.night,rosters:sim.settings.rosters,injuries:false,penalties:scenario==='two-minute',weather:'clear'};
  if(league.openTraining(settings)){get<HTMLDialogElement>('training-dialog').close();releaseInputs();}
}
get('practice-start').addEventListener('click',()=>training('practice'));
get('practice-defense-start').addEventListener('click',()=>training('practice',true));
get('two-minute-start').addEventListener('click',()=>training('two-minute'));

document.querySelectorAll<HTMLButtonElement>('[data-move]').forEach(button => {
  const dir = button.dataset.move!;
  button.addEventListener('pointerdown', e => { e.preventDefault(); button.setPointerCapture(e.pointerId); touch.add(dir); button.classList.add('active'); });
  const release = () => { touch.delete(dir); button.classList.remove('active'); };
  button.addEventListener('pointerup', release); button.addEventListener('pointercancel', release); button.addEventListener('lostpointercapture', release);
});
function cycleConcept(direction:number){
  if(sim.phase!=='ready')return;
  if(localDefending()){
    if(sim.opponentWillPunt)return;
    const n=localBook().defense.length;selectDefense((sim.defensivePlayIndex+direction+n)%n);
  }else{
    const n=localBook().offense.length;
    for(let i=1;i<=n;i++){const next=(sim.playIndex+direction*i+n*2)%n;if(sim.canSelectPlay(next)){choose(next);break;}}
  }
}
/** Poll a single standard-mapping controller. Button edges never repeat on a held snap,
 * reconnects/modal closes require neutral input, and dialogs remain keyboard/touch controlled. */
function pollController(){
  let pad:Gamepad|undefined;
  try{pad=Array.from(navigator.getGamepads?.()??[]).find((p):p is Gamepad=>!!p&&p.connected&&p.mapping==='standard');}catch{}
  const status=get('gamepad-status');
  status.dataset.connected=String(!!pad);
  setText('gamepad-status',pad?'Controller connected · standard mapping':'Controller · connect a standard gamepad');
  if(pad?.index!==padIndex){padIndex=pad?.index;padHeld.clear();padNeedsNeutral=true;if(!pad)online.stop();}
  const frame=readGamepad(pad,padHeld,sim.onDefense);padHeld=frame.held;
  const blocked=!league.inGame||!!document.querySelector('dialog[open]')||document.hidden||!document.hasFocus()||!!sim.timeouts.pending||timeoutResultOpen||(sim.multiplayer&&online.paused);
  if(blocked){padNeedsNeutral=true;padMovement={x:0,y:0};return;}
  if(padNeedsNeutral){
    padMovement={x:0,y:0};
    if(!frame.held.size&&!frame.movement.x&&!frame.movement.y)padNeedsNeutral=false;
    return;
  }
  padMovement=replayActive?{x:0,y:0}:frame.movement;
  const has=(i:number)=>frame.pressed.has(i);
  if(replayActive){if(has(PAD.south)||has(PAD.back)){replayActive=false;sync();}return;}
  if(has(PAD.start)){const b=get<HTMLButtonElement>('timeout-call');if(!b.disabled)b.click();padMovement={x:0,y:0};padNeedsNeutral=true;return;}
  if(sim.phase==='conversion'){
    if(!localDefending()){if(has(PAD.south)&&!sim.mandatoryTwo)conversion(1);else if(has(PAD.east))conversion(2);}
    return;
  }
  if(sim.phase==='ready'){
    if(has(PAD.leftTrigger))cycleConcept(-1);else if(has(PAD.rightTrigger))cycleConcept(1);
    else if(has(PAD.leftBumper))audible();
    else if(has(PAD.back)&&!localDefending()&&sim.canPunt)punt();
    else if(has(PAD.north)&&localDefending())switchDefender();
    else if(has(PAD.south))act();
    return;
  }
  if(sim.phase==='live'||sim.phase==='flight'){
    if(has(PAD.rightBumper)){boost();return;}
    if(sim.returning){if(has(PAD.south))act();return;}
    if(localDefending()){
      if(has(PAD.north))switchDefender();else if(has(PAD.west))contest();else if(has(PAD.east))divePull();else if(has(PAD.south))act();
    }else if(sim.play.kind==='pass'&&sim.carrier===0&&!sim.hasThrown){
      if(has(PAD.leftBumper))pumpFake();
      else if(sim.canPass){const faces=[PAD.south,PAD.east,PAD.west,PAD.north];const i=faces.findIndex(has);if(i>=0)pass(i+1);}
    }else if(has(PAD.south)&&sim.phase==='live')act();
    return;
  }
  if(has(PAD.south))act();
}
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
  btn.innerHTML = routeArt(i)+'<span><span class="play-kind"></span><b></b><small></small></span>';
  btn.querySelector('.play-kind')!.textContent=p.kind.toUpperCase();btn.querySelector('b')!.textContent=p.name;btn.querySelector('small')!.textContent=p.description;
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
for(const [id,plan] of Object.entries(HALFTIME_PLANS)){
  const b=document.createElement('button');b.type='button';b.className='strategy-card';b.dataset.halftimePlan=id;
  b.append(Object.assign(document.createElement('b'),{textContent:plan.label}),Object.assign(document.createElement('small'),{textContent:plan.description}));
  b.addEventListener('click',()=>{sim.chooseHalftimePlan(id as HalftimePlan);sync();});get('halftime-plans').append(b);
}
// Locker-room narration is independent of the simulation RNG and never blocks the next snap.
type CoachMoment='pregame'|'postgame';
let speechMatch:Simulation|undefined,preSpeechKey='',postSpeechSide:Side|undefined;
const coachSpeeches:Partial<Record<CoachMoment,CoachSpeech>>={};
let activeCoachVoice:CoachMoment|undefined;
function stopCoachVoice(){
  if(activeCoachVoice===undefined)return;
  activeCoachVoice=undefined;
  if(typeof speechSynthesis!=='undefined')speechSynthesis.cancel();
  for(const m of ['pregame','postgame'] as const)setText(m+'-coach-listen','Listen');
}
function renderCoachSpeech(moment:CoachMoment,speech:CoachSpeech){
  coachSpeeches[moment]=speech;
  const panel=get(moment+'-coach');
  setText(moment+'-coach-title',speech.title);
  panel.querySelector('.coach-opening')!.textContent=speech.opening;
  panel.querySelector('.coach-closing')!.textContent=speech.closing;
  const list=panel.querySelector('.coach-lines')!;list.replaceChildren();
  for(const line of speech.lines){const li=document.createElement('li');li.textContent=line;list.append(li);}
  const awards=panel.querySelector<HTMLUListElement>('.game-ball-list');
  if(awards){awards.hidden=!speech.gameBalls.length;awards.replaceChildren();
    for(const award of speech.gameBalls){const li=document.createElement('li'),name=document.createElement('b'),reason=document.createElement('small');
      li.dataset.playerId=award.id;name.textContent='Game ball · '+award.name;reason.textContent=award.reason;li.append(name,reason);awards.append(li);}
  }
}
for(const moment of ['pregame','postgame'] as const){
  const button=get<HTMLButtonElement>(moment+'-coach-listen');
  button.hidden=typeof speechSynthesis==='undefined'||typeof SpeechSynthesisUtterance==='undefined';
  button.addEventListener('click',()=>{
    const speech=coachSpeeches[moment];if(!speech)return;
    if(activeCoachVoice===moment){stopCoachVoice();return;}
    stopCoachVoice();try{
      speechSynthesis.cancel();const voice=new SpeechSynthesisUtterance(speechText(speech));voice.rate=.98;voice.pitch=.85;voice.volume=.65;
      activeCoachVoice=moment;button.textContent='Stop audio';
      voice.onend=voice.onerror=()=>{if(activeCoachVoice===moment){activeCoachVoice=undefined;button.textContent='Listen';}};
      speechSynthesis.speak(voice);
    }catch{stopCoachVoice();}
  });
}
function syncCoachSpeeches(){
  if(speechMatch!==sim){stopCoachVoice();speechMatch=sim;preSpeechKey='';postSpeechSide=undefined;delete coachSpeeches.pregame;delete coachSpeeches.postgame;}
  const side=localSide(),other:Side=side==='home'?'away':'home';
  const pre=league.inGame&&!sim.settings.scenario&&((sim.phase==='strategy'&&!sim.halftime)||(sim.multiplayer&&sim.phase==='ready'&&sim.plays===0));
  const post=league.inGame&&sim.phase==='finished'&&!sim.settings.scenario;
  get('pregame-coach').hidden=!pre;get('postgame-coach').hidden=!post;
  if(activeCoachVoice==='pregame'&&!pre||activeCoachVoice==='postgame'&&!post)stopCoachVoice();
  if(pre){
    const mine=localClub(),opponent=opposingClub(),offense=side==='home'?sim.offenseStrategy:sim.cpuOffenseStrategy,defense=side==='home'?sim.defenseStrategy:sim.cpuDefenseStrategy;
    const mineRoster=sim.rosterLineupFor(side),oppRoster=sim.rosterLineupFor(other);
    const lineupKey=(r:ReturnType<Simulation['rosterLineupFor']>)=>[...r.offense,...r.defense,...(r.reserves??[])].map(a=>a.id).join(',');
    // The pregame panel is synchronized every frame, but its personnel and
    // tactics change only on edits. Avoid serializing entire rosters repeatedly.
    const key=[side,lineupKey(mineRoster),lineupKey(oppRoster),Object.keys(sim.injuries).sort().join(','),offense,defense,sim.weather.label].join('|');
    if(preSpeechKey!==key){
      preSpeechKey=key;if(activeCoachVoice==='pregame')stopCoachVoice();
      const own=availableRoster(mine.id,{[mine.id]:mineRoster},sim.injuries),theirs=availableRoster(opponent.id,{[opponent.id]:oppRoster},sim.injuries);
      renderCoachSpeech('pregame',pregameSpeech({ownName:mine.name,opponentName:opponent.name,own,opponent:theirs,offense,defense,weather:sim.weather.label,difficultCatches:sim.weather.catching<1}));
    }
  }
  if(post&&postSpeechSide!==side){
    postSpeechSide=side;const own=localClub();
    const random=()=>{try{return crypto.getRandomValues(new Uint32Array(1))[0]!/4294967296;}catch{return Math.random();}};
    renderCoachSpeech('postgame',postgameSpeech({ownId:own.id,ownName:own.name,opponentName:opposingClub().name,ownScore:side==='home'?sim.score:sim.opponentScore,opponentScore:side==='home'?sim.opponentScore:sim.score,ownPenalties:side==='home'?sim.homePenalties:sim.awayPenalties,box:sim.box},random));
  }
}
let starsMatch:Simulation|undefined;
function syncGameStars(finished:boolean){
  get('three-stars').hidden=!finished;
  if(!finished||starsMatch===sim)return;
  starsMatch=sim;const stars=threeStars(sim.box);const list=document.createElement('ol');
  for(const star of stars){const li=document.createElement('li'),name=document.createElement('b'),stats=document.createElement('small');name.textContent=star.player.name+' · '+star.player.position+' · '+(TEAMS.find(t=>t.id===star.player.team)?.abbr??star.player.team);stats.textContent=star.detail;li.append(name,stats);list.append(li);}
  get('three-stars-list').replaceChildren(stars.length?list:document.createTextNode('No recorded positive player contributions.'));
  const announcement=threeStarAnnouncement(stars);
  setText('announcer-line',announcement);announcementUntil=performance.now()+12000;get('announcer').hidden=false;
  if(audio.effects&&typeof speechSynthesis!=='undefined'&&typeof SpeechSynthesisUtterance!=='undefined')try{speechSynthesis.cancel();const speech=new SpeechSynthesisUtterance(announcement);speech.rate=1.04;speech.volume=.55;speechSynthesis.speak(speech);}catch{}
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
  const outcome={touchdown:'Touchdown',interception:'Interception',punt:'Punt',turnover:'Turnover on downs',safety:'Safety',try:'Overtime two-point try',period:'End of quarter'}[recap.result];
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
      row.textContent=(sim.fatigue.needsRest(a.id)?'! TIRED · ':'')+(unit==='offense'&&i===CENTER_ID?'C / FLEX':a.position)+' · '+a.name+' · '+archetypeFor(a).label+' · '+energy(a.id)+'%'+(sim.injuries[a.id]?' · Injured':' · Swap');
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
  if(sim.multiplayer)setText('online-match-status','ONLINE · Room '+online.code+' · '+localClub().name+' · '+(defense?'DEFENSE':'OFFENSE')+(online.statusMessage?' · '+online.statusMessage:online.playing?'':' · DISCONNECTED'));
  get('replay-banner').hidden=!replayActive;
  const key=localSide()+'|'+sim.homeTeam.id+'|'+sim.awayTeam.id+'|'+(sim.settings.rosters?JSON.stringify([sim.settings.rosters[sim.homeTeam.id],sim.settings.rosters[sim.awayTeam.id]]):'original')+'|'+JSON.stringify(sim.settings.customPlays??[]);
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
    for(const b of Array.from(get('halftime-plans').querySelectorAll<HTMLButtonElement>('button'))){const chosen=b.dataset.halftimePlan===sim.halftimePlan;b.classList.toggle('selected',chosen);b.setAttribute('aria-pressed',String(chosen));}
    setText('halftime-effect',HALFTIME_PLANS[sim.halftimePlan].description);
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
  setText('game-venue',matchStadium().name);setText('game-date',formatGameDate(sim.date));setText('game-weather',sim.weather.label.toUpperCase());setText('game-format',sim.multiplayer?'ONLINE MATCH':sim.settings.scenario==='two-minute'?'TWO-MINUTE DRILL':sim.practice?'PRACTICE':league.gameFormat);setText('game-difficulty',sim.difficulty.label.toUpperCase());
  setText('restart',sim.multiplayer?'Leave online match':finished&&league.seasonMatch?'Season dashboard':league.seasonMatch?'↻ Restart match':'↻ New game');
  setText('score',String(sim.score).padStart(2,'0'));setText('opponent-score',String(sim.opponentScore).padStart(2,'0'));
  setText('drive',sim.practice?'PRACTICE · UNTIMED':sim.overtime?'OT '+sim.overtimeRound:sim.timed?'Q'+sim.quarter+' · '+sim.clockLabel:'DRIVE '+sim.drive+' / '+MAX_DRIVES);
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
  const paused=sim.multiplayer&&online.paused;
  syncTactics(ready,defense,paused);
  get('pass-tools').hidden=defense||sim.play.kind!=='pass'||!(ready||live||flight)||sim.mustPunt;
  get<HTMLSelectElement>('pass-type').value=sim.passType;get<HTMLSelectElement>('pass-type').disabled=paused||!(ready||sim.canPass);
  setText('pass-type-detail',PASS_TYPES[sim.passType].description);
  get<HTMLButtonElement>('pump-fake').disabled=paused||!sim.canPass||sim.pumpFakeUsed||sim.playActionEnabled;
  get<HTMLButtonElement>('dive-pull').disabled=paused||!live||!!sim.returning||sim.diveUsed;
  get('conversion-choices').hidden=!conversion||defense;
  setText('panel-label',coaching?(sim.halftime?'HALFTIME':'PREGAME'):conversion?'AFTER TOUCHDOWN':ready?(defense?'DEFENSIVE PLAYBOOK':'PLAYBOOK'):opponent?'POSSESSION REPORT':'ON THE FIELD');
  setText('panel-title',sim.returning?(defense?'Return the interception!':'Chase the interceptor!'):coaching?(sim.halftime?'Coach up your team':'Set your game plan'):conversion?'Choose your extra point':ready?(sim.mustPunt||sim.opponentWillPunt?'Punt required':defense?'Choose your coverage':'Choose your play'):finished?'Game complete':opponent?(sim.multiplayer?'Away drive summary':'Opponent drive summary'):result?'Review the play':defense?'Stop '+opposingClub().name+'!':sim.carrier===0?'Find an open receiver':'Run for the end zone!');
  Array.from(playbook.children).forEach((e,i)=>{e.classList.toggle('selected',i===sim.playIndex);e.setAttribute('aria-pressed',String(i===sim.playIndex));(e as HTMLButtonElement).disabled=paused||!sim.canSelectPlay(i);});
  Array.from(defenseBook.children).forEach((e,i)=>{e.classList.toggle('selected',i===sim.defensivePlayIndex);e.setAttribute('aria-pressed',String(i===sim.defensivePlayIndex));});
  defenderButtons.forEach((b,i)=>{const a=sim.defense[i]!.athlete!;const name=String(i+1)+' · #'+a.number+' '+a.name.split(' ').at(-1)+(sim.isRusher(i)?' · RUSH':i===3?' · CAP':'');if(b.textContent!==name)b.textContent=name;const trait=archetypeFor(a);b.title=trait.label+' — '+trait.description;b.classList.toggle('selected',i===sim.selectedDefender);b.setAttribute('aria-pressed',String(i===sim.selectedDefender));});
  get<HTMLButtonElement>('contest-pass').disabled=!flight;
  get<HTMLButtonElement>('sprint').disabled=ready||localBoostUsed();
  passButtons.forEach((b,i)=>{
    const receiver=sim.offense[i+1]!;
    const a=receiver.athlete!;const name=(i+1)+(i+1===CENTER_ID?' · C':'')+' · #'+a.number+' '+a.name.split(' ').at(-1);if(b.firstElementChild!.textContent!==name)b.firstElementChild!.textContent=name;const trait=archetypeFor(a);b.title=trait.label+' — '+trait.description;
    const open=Math.min(...sim.defense.map(d=>distance(d,receiver)))>2.6;
    b.disabled=paused||defense||!sim.canPass;b.classList.toggle('open',open&&sim.canPass);
    const text=!sim.canPass?'Unavailable':open?'OPEN':'COVERED';
    if(b.lastElementChild!.textContent!==text)b.lastElementChild!.textContent=text;
  });
  setButton('action',sim.returning?(defense?'Sprint <kbd>SPACE</kbd>':'Pull flag <kbd>SPACE</kbd>'):coaching?(sim.halftime?'Start second half':'Start game'):ready?(sim.mustPunt||sim.opponentWillPunt?'Punt ball <kbd>SPACE</kbd>':defense?(sim.multiplayer?'Waiting for snap':'Start defense <kbd>SPACE</kbd>'):'Snap ball <kbd>SPACE</kbd>'):finished?(league.seasonMatch?'Season dashboard':'Play again'):opponent?((!sim.timed||sim.overtime)&&sim.drive>=MAX_DRIVES?(sim.score===sim.opponentScore?'Overtime <kbd>SPACE</kbd>':'Final score <kbd>SPACE</kbd>'):'Next drive <kbd>SPACE</kbd>'):result?'Continue <kbd>SPACE</kbd>':defense?(flight?'Defend pass <kbd>SPACE</kbd>':'Pull flag <kbd>SPACE</kbd>'):localBoostUsed()?'Juke used':'Juke <kbd>SHIFT</kbd>');
  get('action').hidden=conversion;
  get<HTMLButtonElement>('action').disabled=!!sim.timeouts.pending||timeoutResultOpen||(!sim.returning&&!defense&&(flight||(live&&localBoostUsed())))||(sim.multiplayer&&(!online.playing||online.paused||(ready&&defense)));
  setText('hint',sim.multiplayer&&online.paused?'Match paused while a player reconnects.':sim.returning?(defense?'Run toward your opponent’s goal line!':'Chase the returner and pull their flag with Space.'):coaching?(sim.halftime?'Choose a locker-room talk and adjust both strategies before the second half.':'Choose one offensive and one defensive strategy. You can change both at halftime.'):conversion?(defense?'Waiting for the offense to choose a conversion.':'Choose one attempt. A successful try adds 1 or 2 points.'):ready?(sim.mustPunt||sim.opponentWillPunt?'Press Space to declare the punt. The receiving team starts at its own 5.':defense?(sim.multiplayer?'Choose coverage and a defender. The offense snaps when ready.':'Pick coverage, select your defender, then start the play. Switch anytime with Tab or 1–5.'):sim.play.kind==='run'?'Snap to hand off to the green route runner. Follow the lane or cut upfield.':'Pick a pass or run play, then snap. Read the defense before throwing.'):finished?(league.seasonMatch?'Result recorded. Return to your season dashboard.':(sim.timed?'Four quarters are in the books.':'Five drives each are in the books.')+' Play again to improve your score.'):opponent?'Review their possession, then press Space to return to offense.':result?'Press Space or continue.':defense?(flight?'Move into the passing lane and tap E or Space near the descending ball.':'Close on the ball carrier and press Space to pull the flag. Shift sprints once per play.') :flight?'The ball is in the air. Get ready to run after the catch.':sim.playActionActive?'Play action · sell the handoff, then throw.':sim.canPass?'Pass with 1–4 or click a receiver. '+(sim.adaptiveDefenseMessage?sim.adaptiveDefenseMessage+' ':'')+(sim.playActionEnabled?'Fake handoff complete.':'F pump fakes once per play.'):'Move with WASD or arrows. Race downfield and juke to escape!');
  syncOpponent();get('result').hidden=!(result||finished)||replayActive;get('replay-start').hidden=sim.multiplayer||!result||!replayAvailable;
  if(result||finished){
    const td=!sim.practice&&(sim.result?.outcome==='touchdown'||sim.returnTouchdown)&&tryPoints===null&&!finished;
    get('result').classList.toggle('penalty-result',!finished&&sim.result?.outcome==='penalty');
    setText('result-label',finished?'FINAL SCORE':sim.result?.outcome==='penalty'?'PENALTY FLAG':tryPoints!==null?'CONVERSION':td?'SIX POINTS!':'PLAY COMPLETE');
    setText('result-title',finished?(sim.score===sim.opponentScore?'TIE GAME':(sim.score>sim.opponentScore)===(localSide()==='home')?'YOU WIN!':opposingClub().name.toUpperCase()+' WIN')+' '+sim.score+'–'+sim.opponentScore:sim.result?.title??'');
    setText('result-detail',finished?sim.touchdowns+' touchdowns · '+sim.conversionsMade+' conversions · '+sim.defensiveFlags+' flags · '+sim.defensivePicks+' interceptions':sim.result?.detail??'');
    setButton('result-next',sim.practice?'Repeat play <kbd>SPACE</kbd>':finished?(league.seasonMatch?'Season dashboard <kbd>SPACE</kbd>':'Play again <kbd>SPACE</kbd>'):td?'Extra point <kbd>SPACE</kbd>':sim.result?.driveEnded?(defense?'Drive recap <kbd>SPACE</kbd>':'Defense <kbd>SPACE</kbd>'):'Next play <kbd>SPACE</kbd>');
  }
  syncCoachSpeeches();
  syncGameStars(finished&&!sim.practice);
  broadcast.sync(sim,{visible:league.inGame,replay:replayActive,blocked:!!sim.timeouts.pending||timeoutResultOpen,colors,venue:matchStadium().name,championship:league.seasonMatch&&/Championship$/i.test(league.gameFormat)});
}

type ReplayActor={player:Player;active:boolean;holdsBall:boolean;tired:boolean;hot:boolean;star:boolean;boost:boolean;facing:AthleteFacing;pose:AthletePose;poseProgress?:number;throwStyle?:PassType};
type ReplayFrame={actors:ReplayActor[];ball:BallVisual|undefined;onDefense:boolean;cam:CameraFrame;time:number;stadiumState:Omit<HdStadiumState,'time'>};
class FieldScene extends Phaser.Scene {
  private field!: Phaser.GameObjects.Graphics;
  private fieldImage?:Phaser.GameObjects.Image;
  private readonly fieldTextureKey='retro-flag-static-stadium';
  private markers!: Phaser.GameObjects.Graphics;
  private sidelines!:Phaser.GameObjects.Graphics;
  private actors!: Phaser.GameObjects.Graphics;
  private possessionFx!: Phaser.GameObjects.Graphics;
  private ballFx!: Phaser.GameObjects.Graphics;
  private crowd!:HdCrowdRenderer;
  private athletes!:HdAthleteRenderer;
  private stadiumLive!:HdStadiumLive;
  private lighting!:Phaser.GameObjects.Graphics;
  private shadows!:Phaser.GameObjects.Graphics;
  private actorMotion=new Map<string,{x:number;y:number;facing:AthleteFacing}>();
  private motionSide:boolean|undefined;
  private director=new HdReplayDirector<ReplayFrame>();
  private labels: Phaser.GameObjects.Text[] = [];
  private weatherFx!:Phaser.GameObjects.Graphics;
  private timer = 0;
  private fieldTexts:Phaser.GameObjects.Text[]=[];
  private fieldKey='';
  private lastSim:Simulation|undefined;
  private frame:CameraFrame={...cameraCenter(10),zoom:CLOSE_ZOOM*viewportScale(GRAPHICS_QUALITY[graphicsQuality])};
  private renderQuality:GraphicsQuality=graphicsQuality;private lastCameraMode=cameraMode;
  private recorder=new ReplayBuffer<ReplayFrame>();
  private highlights=new MatchHighlights<ReplayFrame>();
  private selectedReplay:ReplayBuffer<ReplayFrame>|undefined;
  private highlightKey='';
  private recordTime=0;private wasReplay=false;private priorPhase='';
  private fieldSignature(){return [sim.homeTeam.id,sim.awayTeam.id,sim.homeTeam.name,sim.awayTeam.name,sim.settings.venue,sim.neutral,!!sim.settings.night,sim.field.length,sim.field.width,JSON.stringify(matchStadium()),JSON.stringify(clubDesign(sim.stadiumHome.id,sim.multiplayer)),graphicsQuality,sim.settings.weather].join('|');}
  private staticText(x:number,y:number,text:string,style:Phaser.Types.GameObjects.Text.TextStyle){
    const label=this.add.text(x,y,text,style).setDepth(-1);
    this.fieldTexts.push(label);return label;
  }
  create() {
    this.cameras.main.setZoom(this.frame.zoom).centerOn(this.frame.x,this.frame.y);
    this.field=this.add.graphics().setDepth(-2);
    this.crowd=new HdCrowdRenderer(this);this.athletes=new HdAthleteRenderer(this);this.stadiumLive=new HdStadiumLive(this);
    this.lighting=this.add.graphics().setDepth(-1.7);this.shadows=this.add.graphics().setDepth(.05);
    this.markers=this.add.graphics().setDepth(0);this.sidelines=this.add.graphics().setDepth(1.1);this.possessionFx=this.add.graphics().setDepth(.2);this.actors=this.add.graphics().setDepth(2.5);
    this.weatherFx=this.add.graphics().setDepth(5);this.ballFx=this.add.graphics().setDepth(6);
    // Menus do not need to render a stadium behind their hidden canvas.
    this.sys.setVisible(league.inGame);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN,()=>{
      this.fieldImage?.destroy();this.fieldImage=undefined;
      if(this.textures.exists(this.fieldTextureKey))this.textures.remove(this.fieldTextureKey);
    });
    for (let i=0;i<5;i++) this.labels.push(this.add.text(0,0,i ? String(i) : 'QB',{fontFamily:'Arial Black, Arial, sans-serif',fontSize:'12px',fontStyle:'bold',color:'#172631',backgroundColor:'#f2df96',padding:{x:5,y:2}}).setOrigin(.5,1).setDepth(4));
    this.input.on('pointerdown',(pointer: Phaser.Input.Pointer) => {
      if(replayActive||!league.inGame||(localDefending()?!sim.defenseCanAct:!sim.canPass))return;
      const candidates=localDefending()?sim.defense:sim.offense.slice(1);
      const targets=candidates.map(p=>({p,d:Math.hypot(pointer.worldX-projectLive(p).x,pointer.worldY-(projectLive(p).y-23))})).sort((a,b)=>a.d-b.d);
      if(targets[0]&&targets[0].d<Math.max(30,38/relativeCameraZoom(this.frame.zoom,{width:this.cameras.main.width,height:this.cameras.main.height}))){if(localDefending())switchDefender(targets[0].p.id);else pass(targets[0].p.id);}
    });
    get('replay-start').addEventListener('click',()=>{if(sim.phase==='result'&&this.recorder.length>1){this.selectedReplay=undefined;this.director.reset();replayActive=true;keys.clear();touch.clear();sync();}});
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
  private paintField() {
    const L=sim.field.length,W=sim.field.width,M=sim.field.midfield;const g=this.field;g.clear();this.fieldTexts.forEach(t=>t.destroy());this.fieldTexts=[];
    this.fieldKey=this.fieldSignature();
    const raw=matchStadium(),night=!!sim.settings.night;
    const v=night?{...raw,ground:0x101c2e,wall:darken(raw.wall,.60),track:darken(raw.track,.70),seats:darken(raw.seats,.75),grass:raw.grass.map(c=>darken(c,.83)) as [number,number]}:raw;
    // Canvas Graphics replays every drawing command on every frame, even for
    // unchanged turf blades and stadium geometry. Bake the static world once
    // per signature, retaining the live graphics/text/actor layers separately.
    // Bounds include the largest terraces, plaza, canopies and tower heights.
    const corners=[-14,L+14].flatMap(x=>[-12-v.tiers*1.5,W+14].map(y=>project({x,y})));
    const left=Math.floor(Math.min(...corners.map(p=>p.x))-200),top=Math.floor(Math.min(...corners.map(p=>p.y))-200);
    const right=Math.ceil(Math.max(...corners.map(p=>p.x))+200),bottom=Math.ceil(Math.max(...corners.map(p=>p.y))+200);
    this.cameras.main.setBackgroundColor(v.ground);
    this.fieldImage?.destroy();this.fieldImage=undefined;
    if(this.textures.exists(this.fieldTextureKey))this.textures.remove(this.fieldTextureKey);
    g.setPosition(0,0).setVisible(true).save().translateCanvas(-left,-top);
    g.fillStyle(v.ground);g.fillRect(left,top,right-left,bottom-top);
    const design=clubDesign(sim.stadiumHome.id,sim.multiplayer);
    this.quad(g,-12,-6,L+12,W+6,0x1d2934);
    this.quad(g,-11,-5,L+11,W+5,v.wall);
    this.quad(g,-10,-4,L+10,W+4,v.track);
    this.quad(g,-9,-3,L+9,W+3,darken(v.track,.88));
    this.quad(g,-8,-1.6,L+8,W+1.6,0x4f7752);
    const quality=GRAPHICS_QUALITY[graphicsQuality].detail;const opts={length:L,width:W,stadium:v,design,night,quality,neutral:sim.neutral,weather:sim.settings.weather};
    drawHdVenue(g,opts);
    drawHdGrandstands(g,opts);
    drawHdTurf(g,opts);
    const rival=sim.stadiumHome.id===sim.homeTeam.id?sim.awayTeam:sim.homeTeam;
    this.crowd.configure({length:L,width:W,tiers:v.tiers,night,color:hex(design.color),trim:hex(design.trim),seed:design.abbr,personality:design.fans,quality,neutral:sim.neutral,rivalColor:hex(rival.color),rivalTrim:hex(rival.trim)});
    drawHdEndzone(g,{x0:-7,x1:0,width:W,color:hex(colors.home),trim:hex(sim.homeTeam.trim),night,quality});
    drawHdEndzone(g,{x0:L,x1:L+7,width:W,color:hex(colors.away),trim:hex(sim.awayTeam.trim),night,quality});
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
    drawHdClubCrest(g,{x:p.x,y:p.y,stadium:v,design});
    this.staticText(p.x,p.y,v.mark,{fontFamily:'Arial Black, Arial, sans-serif',fontSize:'14px',fontStyle:'bold',color:'#fff4d9',stroke:'#10282a',strokeThickness:1}).setOrigin(.5).setRotation(-.15);
    
    if(night)drawHdLightTowers(g,{length:L,width:W});
    g.restore();
    // A single bounded bitmap uses less CPU than thousands of draw commands.
    // If a browser cannot allocate the texture, retain the original graphics.
    try{
      g.generateTexture(this.fieldTextureKey,right-left,bottom-top);
      if(!this.textures.exists(this.fieldTextureKey))throw new Error('Stadium texture unavailable');
      this.fieldImage=this.add.image(left,top,this.fieldTextureKey).setOrigin(0).setDepth(-2);
      g.clear().setVisible(false);
      get('game').dataset.stadiumCache=`${right-left}x${bottom-top}`;
    }catch{
      this.fieldImage?.destroy();this.fieldImage=undefined;
      if(this.textures.exists(this.fieldTextureKey))this.textures.remove(this.fieldTextureKey);
      g.setPosition(left,top).setVisible(true);
      get('game').dataset.stadiumCache='vector';
    }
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
  private visualActors():ReplayActor[]{
    if(this.motionSide!==sim.onDefense||this.lastSim!==sim){this.actorMotion.clear();this.motionSide=sim.onDefense;}
    const holder=visibleBallCarrier(sim),offense=new Set(sim.offense);
    const directions:AthleteFacing[]=['E','SE','S','SW','W','NW','N','NE'];
    const scoringSide=sim.returnTouchdown?sim.defendingSide:sim.possession;
    const flagger=sim.result?.outcome==='flag'?[...sim.defense].sort((a,b)=>distance(a,sim.ball)-distance(b,sim.ball))[0]:undefined;
    return [...sim.offense,...sim.defense].map(player=>{
      const key=this.actorKey(player),p=projectLive(player),old=this.actorMotion.get(key),attack=offense.has(player);
      const dx=old?p.x-old.x:0,dy=old?p.y-old.y:0;
      const reset=(sim.phase==='ready'||sim.phase==='strategy'||sim.phase==='conversion');
      const fallback:AthleteFacing=(attack!==sim.onDefense)?'NE':'SW';
      const facing=reset?fallback:old&&Math.hypot(dx,dy)>.16?directions[(Math.round(Math.atan2(dy,dx)/(Math.PI/4))+8)%8]!:old?.facing??fallback;
      this.actorMotion.set(key,{...p,facing});
      const active=player===localControl()&&(sim.phase==='live'||sim.phase==='ready'||(localDefending()&&sim.phase==='flight'));
      const tired=sim.fatigue.needsRest(player.athlete?.id);
      let pose:AthletePose='idle',poseProgress:number|undefined;
      if(sim.phase==='result'){
        if((sim.result?.outcome==='touchdown'||sim.returnTouchdown)&&player.team===scoringSide)pose='celebrate';
        else if(player===flagger&&distance(player,sim.ball)<3)pose='pull';
        else if(tired)pose='tired';
      }else if(!attack&&player.id===sim.selectedDefender&&sim.diveTime>0){pose='dive';poseProgress=1-sim.diveTime/.70;}
      else if(attack&&player.id===CENTER_ID&&(reset||sim.snapInProgress)){pose='snap';poseProgress=reset?0:sim.snapElapsed/.18;}
      else if(attack&&player.id===0&&sim.flight&&sim.flight.elapsed<.27){pose='throw';poseProgress=sim.flight.elapsed/.27;}
      else if(attack&&sim.flight?.receiver===player.id&&sim.flight.duration-sim.flight.elapsed<.20){pose='catch';poseProgress=(sim.flight.elapsed-(sim.flight.duration-.20))/.20;}
      else if(attack&&holder===player&&sim.hasThrown&&sim.catchGrace>.42){pose='catch';poseProgress=.95;}
      else if(sim.returning&&holder===player&&sim.returning.elapsed<.20){pose='catch';poseProgress=.6+sim.returning.elapsed*2;}
      else if(player.running&&!reset)pose='run';
      else if(tired)pose='tired';
      return {player,active,holdsBall:player===holder,tired,hot:sim.momentum.isHot(player.athlete?.id),star:!!sim.settings.stars&&sim.isStar(player),boost:active&&(sim.multiplayer&&localDefending()?sim.defenseBoost:sim.boost)>0,facing,pose,poseProgress,throwStyle:pose==='throw'?(sim.flight?.passType??sim.passType):undefined};
    });
  }
  private actorKey(p:Player){return p.team+':'+p.id+':'+(p.athlete?.id??'');}
  private drawPlayer(actor:ReplayActor,time:number,onDefense:boolean,zoom:number,replay=false){
    const {player,active,holdsBall,tired,hot,star,boost,facing,pose,poseProgress}=actor;
    const p=project({x:onDefense?sim.field.length-player.x:player.x,y:player.y}),x=Math.round(p.x),y=Math.round(p.y),g=this.actors;
    const home=player.team==='home',c=hex(home?colors.home:colors.away),trim=hex(home?sim.homeTeam.trim:sim.awayTeam.trim);
    drawHdPlayerShadow(this.shadows,{x,y,night:!!sim.settings.night,time,weather:sim.settings.weather??'clear',running:pose==='run',length:sim.field.length,width:sim.field.width,quality:GRAPHICS_QUALITY[graphicsQuality].detail});
    drawHdPlayerEffects(this.shadows,this.actors,{x,y,time,pose,facing,poseProgress,weather:sim.settings.weather,quality:GRAPHICS_QUALITY[graphicsQuality].detail,scale:athleteScale(zoom),identity:this.actorKey(player)});
    if(holdsBall)this.drawPossessionRing(x,y,zoom);
    if(tired){
      const pulse=.15+.09*Math.sin(time/170);
      this.possessionFx.fillStyle(0x37a8ff,pulse);this.possessionFx.fillEllipse(x,y-14,58,64);
      this.possessionFx.lineStyle(3,0x69d9ff,.88);this.possessionFx.strokeEllipse(x,y-14,47,58);
      g.fillStyle(0x083a70);g.fillRoundedRect(x+10,y-67,16,23,4);
      g.lineStyle(2,0x9deaff);g.strokeRoundedRect(x+10,y-67,16,23,4);
      g.fillStyle(0xdaf8ff);g.fillRect(x+17,y-64,3,10);g.fillRect(x+17,y-51,3,3);
    }
    if(hot){
      this.possessionFx.lineStyle(3,0xffae49,.95);this.possessionFx.strokeEllipse(x,y+2,47,18);
      for(let i=0;i<5;i++){const dx=(i-2)*7,dy=(Math.floor(time/100)+i*3)%8;g.fillStyle(i%2?0xffdd71:0xff783d,.9);g.fillRect(x+dx-2,y-8-dy,4,7);}
    }
    if(active&&!holdsBall){
      const ring=this.possessionFx;ring.lineStyle(2.6,0xb6ff8e);ring.strokeEllipse(x,y+1,41,15);
      ring.fillStyle(0xb6ff8e);ring.fillTriangle(x-4,y+9,x+4,y+9,x,y+5);
      if(boost){g.fillStyle(0xb6ff8e);g.fillRect(x-18,y-5,7,2);g.fillRect(x-23,y-1,7,2);}
    }
    this.athletes.draw({key:this.actorKey(player),x,y,identity:player.athlete?.id??this.actorKey(player),number:player.athlete?.number??player.id+1,color:c,trim,flagColor:home?0xffdf51:0x9cf6ff,pose,poseProgress,throwStyle:actor.throwStyle,time,facing,replay,scale:athleteScale(zoom)});
    if(star){g.fillStyle(0x362b1b);g.fillCircle(x-26,y-47,7);g.fillStyle(0xffdc65);g.fillTriangle(x-26,y-53,x-31,y-42,x-21,y-42);g.fillTriangle(x-32,y-49,x-20,y-49,x-26,y-40);}
    if(holdsBall){
      const bx=x+(['W','NW','SW'].includes(facing)?-19:19);g.fillStyle(0x41291c);g.fillRoundedRect(bx-5,y-29,12,9,3);
      g.fillStyle(0xb6763b);g.fillRoundedRect(bx-4,y-28,10,7,3);g.fillStyle(0xe7bd85);g.fillRect(bx-3,y-27,4,1);
      g.fillStyle(0xffebce);g.fillRect(bx,y-28,1,6);
    }
  }
  private drawActors(actors:ReplayActor[],time:number,onDefense:boolean,zoom:number,replay=false){
    this.actors.clear();this.shadows.clear();this.possessionFx.clear();this.ballFx.clear();this.athletes.beginFrame();
    const at=(p:Point)=>project({x:onDefense?sim.field.length-p.x:p.x,y:p.y});
    for(const a of [...actors].sort((a,b)=>at(a.player).y-at(b.player).y))this.drawPlayer(a,time,onDefense,zoom,replay);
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
  private snapshot(time:number,actors:ReplayActor[]){
    const recorded=actors.map(a=>({...a,player:{...a.player,athlete:a.player.athlete?{...a.player.athlete}:undefined}}));
    this.recorder.add({actors:recorded,ball:ballVisual(sim,projectLive),onDefense:sim.onDefense,cam:{...this.frame},time,stadiumState:this.stadiumState()});
  }
  private renderHighlights(){
    const panel=get('postgame-highlights'),clips=this.highlights.clips,show=sim.phase==='finished'&&!sim.multiplayer&&!sim.practice&&clips.length>0;
    panel.hidden=!show;if(!show)return;
    const key=clips.map(c=>c.id).join(',');if(key===this.highlightKey)return;this.highlightKey=key;
    const list=get('highlight-list');list.replaceChildren();
    for(const c of clips){const button=document.createElement('button');button.className='outline';button.type='button';button.textContent=c.context.quarter+' · '+c.context.team+' · '+c.title;button.addEventListener('click',()=>{if(sim.phase!=='finished')return;this.selectedReplay=c.frames;this.director.reset();replayActive=true;releaseInputs();sync();});list.append(button);}
  }
  private renderReplay(delta:number){
    const cam=this.cameras.main,viewport={width:cam.width,height:cam.height},shot=this.director.step(this.selectedReplay??this.recorder,delta,sim.field,viewport,replayAngle);
    if(!shot||shot.ended){replayActive=false;sync();return;}
    const frame=shot.frame;
    cam.setZoom(frame.cam.zoom).centerOn(frame.cam.x,frame.cam.y);const relZoom=relativeCameraZoom(frame.cam.zoom,viewport);
    this.markers.clear();this.sidelines.clear();this.labels.forEach(l=>l.setVisible(false));
    this.drawActors(frame.actors,frame.time,frame.onDefense,relZoom,true);
    if(frame.ball)this.drawBall(frame.ball,relZoom);
    this.reportBallVisual(frame.actors.find(a=>a.holdsBall)?.player,frame.ball,relZoom);
    this.drawAtmosphere(frame.time,frame.cam,frame.stadiumState);
    const banner=get('replay-banner');banner.dataset.speed=String(shot.rate);banner.dataset.progress=String(shot.progress);banner.dataset.angle=shot.angle;banner.style.setProperty('--replay-progress',(shot.progress*100)+'%');
    const data=get('game').dataset;data.cameraX=String(frame.cam.x);data.cameraY=String(frame.cam.y);data.cameraZoom=String(frame.cam.zoom);
    data.receivers=JSON.stringify(frame.actors.filter(a=>a.player.team===sim.possession&&a.player.id!==0).map(a=>({id:a.player.id,...project({x:frame.onDefense?sim.field.length-a.player.x:a.player.x,y:a.player.y})})));
    const view=cameraWindow(frame.cam,{width:cam.width,height:cam.height},sim.field),mini=get('mini-field');
    mini.style.setProperty('--view',view.start+'%');mini.style.setProperty('--view-width',view.width+'%');
    if(frame.ball||frame.actors.some(a=>a.holdsBall)){
      const holder=frame.actors.find(a=>a.holdsBall)?.player;
      const ground=frame.ball?.ground??project({x:frame.onDefense?sim.field.length-holder!.x:holder!.x,y:holder!.y});
      const start=project({x:0,y:0}),x=((ground.x-start.x)-(ground.y-start.y))/34;
      mini.style.setProperty('--ball',Math.max(0,Math.min(100,x/sim.field.length*100))+'%');
    }
  }
  private reportBallVisual(holder:Player|undefined,ball:BallVisual|undefined,zoom:number){
    const data=get('game').dataset;
    data.ballCarrier=holder?holder.team+':'+holder.id:'';
    data.ballVisual=ball?.kind??(holder?'held':'none');
    data.ballDiameter=ball?.kind==='pass'?String(2*PASS_RADIUS_X*passScale(zoom)):'0';
  }
  private stadiumState():Omit<HdStadiumState,'time'>{
    const lead=sim.userIsHome?sim.score-sim.opponentScore:sim.opponentScore-sim.score;
    const event:StadiumEvent|undefined=sim.phase==='finished'?'final':sim.phase==='strategy'&&sim.halftime?'halftime':
      sim.phase==='result'?(sim.returnTouchdown||sim.result?.outcome==='touchdown'?'touchdown':sim.result?.outcome==='interception'?'interception':sim.result?.outcome==='safety'?'safety':/turnover on downs/i.test(sim.result?.title??'')?'turnover':undefined):
      sim.phase==='live'&&/breaks free|open field|picked off!/i.test(sim.announcement)?'breakaway':
      sim.overtime&&sim.phase==='ready'?'overtime':undefined;
    const celebrateSide=sim.returnTouchdown||sim.returning||event==='interception'||event==='safety'||event==='turnover'?sim.defendingSide:sim.possession;
    const celebratingAbbr=event&&['touchdown','safety','interception','turnover','breakaway'].includes(event)?(celebrateSide==='home'?sim.homeTeam.abbr:sim.awayTeam.abbr):undefined;
    return {event,celebratingAbbr,championship:league.seasonMatch&&/Championship$/i.test(league.gameFormat),homeScore:sim.userIsHome?sim.score:sim.opponentScore,awayScore:sim.userIsHome?sim.opponentScore:sim.score,
      clock:sim.timed?sim.clockLabel:'DRIVE '+sim.drive,quarter:sim.timed?sim.quarter:'CLASSIC',
      excited:fanExcitement(sim.crowd.value,sim.neutral?0:lead,sim.settings.crowdSupport??.5)};
  }
  private drawAtmosphere(time:number,frame:CameraFrame,state=this.stadiumState()){
    const raw=matchStadium(),d=clubDesign(sim.stadiumHome.id,sim.multiplayer),night=!!sim.settings.night;
    const v=night?{...raw,wall:darken(raw.wall,.60),roof:raw.roof}:raw;
    const length=sim.field.length,width=sim.field.width,origin=project({x:0,y:0});
    const quality=GRAPHICS_QUALITY[graphicsQuality].detail,weather=sim.settings.weather??'clear';
    this.crowd.draw(time,state.excited);
    this.stadiumLive.draw({length,width,stadium:v,design:d,night,weather,quality,neutral:sim.neutral},{...state,time,
      homeAbbr:sim.userIsHome?sim.homeTeam.abbr:sim.awayTeam.abbr,awayAbbr:sim.userIsHome?sim.awayTeam.abbr:sim.homeTeam.abbr,
      focusYard:((frame.x-origin.x)-(frame.y-origin.y))/34});
    drawHdFloodlights(this.lighting,{length,width,night,time,hype:state.excited,weather,quality,accent:hex(d.color)});
    drawHdWeather(this.weatherFx,{weather:sim.settings.weather??'clear',night,time,frame,quality,viewport:{width:this.cameras.main.width,height:this.cameras.main.height}});
  }
  update(time:number,delta:number){
    pollController();
    this.sys.setVisible(league.inGame&&!document.hidden);
    if(!league.inGame||((document.querySelector('dialog[open]')||document.hidden)&&!sim.multiplayer))return;
    if(this.fieldKey!==this.fieldSignature())this.paintField();
    if(this.lastSim!==sim){this.recorder.clear();this.highlights.clear();this.selectedReplay=undefined;this.highlightKey='';get('postgame-highlights').hidden=true;this.actorMotion.clear();this.athletes.clear();replayActive=false;replayAvailable=false;this.priorPhase='';}
    if(replayActive){this.wasReplay=true;this.renderReplay(delta);return;}
    if(this.wasReplay){this.wasReplay=false;this.actorMotion.clear();sync();}
    if((sim.phase==='ready'||sim.phase==='strategy')&&this.priorPhase!==sim.phase){this.recorder.clear();replayAvailable=false;this.recordTime=0;}
    if(sim.multiplayer){const input=movement();online.move(input.x,input.y);}else sim.step(delta/1000,movement());
    const cam=this.cameras.main;
    const pre=sim.phase==='ready'||sim.phase==='strategy'||sim.phase==='conversion';
    const viewport={width:cam.width,height:cam.height};
    const subjects=cameraSubjects(sim,cameraMode);
    const displayChanged=this.renderQuality!==graphicsQuality||this.lastCameraMode!==cameraMode;
    this.renderQuality=graphicsQuality;this.lastCameraMode=cameraMode;
    this.frame=fitCamera(subjects.bounds,subjects.preferred,this.frame,delta,viewport,pre||this.lastSim!==sim||displayChanged,cameraMode);
    const relZoom=relativeCameraZoom(this.frame.zoom,viewport);
    cam.setZoom(this.frame.zoom).centerOn(this.frame.x,this.frame.y);
    const actors=this.visualActors();
    this.lastSim=sim;
    if(sim.phase==='live'||sim.phase==='flight'){
      if(!this.recorder.length||this.recordTime>=75){this.snapshot(time,actors);this.recordTime=0;}this.recordTime+=delta;
    }else if(sim.phase==='result'&&this.priorPhase!==sim.phase&&this.recorder.length){this.snapshot(time,actors);replayAvailable=this.recorder.length>1;
      if(!sim.multiplayer&&!sim.practice)this.highlights.capture(this.recorder,sim.result,{quarter:sim.timed?'Q'+sim.quarter:'Drive '+sim.drive,offense:sim.possession,team:(sim.possession==='home'?sim.homeTeam:sim.awayTeam).abbr,conversion:sim.conversionPoints!==null,returnTouchdown:sim.returnTouchdown});}
    this.priorPhase=sim.phase;this.renderHighlights();
    const mini=get('mini-field');mini.style.setProperty('--ball',Math.max(0,Math.min(100,screenX(sim.ball.x)/sim.field.length*100))+'%');
    const window=cameraWindow(this.frame,viewport,sim.field);
    mini.style.setProperty('--view',window.start+'%');
    mini.style.setProperty('--view-width',window.width+'%');
    const game=get('game');
    game.dataset.graphics='hd-2d';game.dataset.athleteSource=String(ATHLETE_SIZE);game.dataset.quality=graphicsQuality;game.dataset.cameraMode=cameraMode;game.dataset.athleteCount=String(actors.length);game.dataset.crowdCount=String(this.crowd.count);
    game.dataset.cameraX=String(this.frame.x);game.dataset.cameraY=String(this.frame.y);game.dataset.cameraZoom=String(this.frame.zoom);
    game.dataset.fatigued=JSON.stringify([...sim.offense,...sim.defense].filter(p=>sim.fatigue.needsRest(p.athlete?.id)).map(p=>p.team+':'+p.id));
    game.dataset.receivers=JSON.stringify(sim.offense.slice(1).map(p=>({id:p.id,...projectLive(p)})));
    const visual=ballVisual(sim,projectLive);
    this.reportBallVisual(visibleBallCarrier(sim),visual,relZoom);
    this.drawAtmosphere(time,this.frame);
    drawMatchSidelines(this.sidelines,{length:sim.field.length,width:sim.field.width,homeColor:hex(colors.home),awayColor:hex(colors.away),spot:screenX(sim.spot),ballX:screenX(sim.ball.x),phase:sim.phase,outcome:sim.result?.outcome,returnTouchdown:sim.returnTouchdown,celebrating:sim.returnTouchdown||sim.result?.outcome==='interception'||sim.result?.outcome==='safety'?(sim.possession==='home'?'away':'home'):sim.possession,time,excited:this.stadiumState().excited});
    this.drawRoutes();this.drawActors(actors,time,sim.onDefense,relZoom);
    for(const p of localDefending()?sim.defense:sim.offense){
      const label=this.labels[p.id]!;const point=projectLive(p);
      label.setPosition(point.x,point.y-(sim.fatigue.needsRest(p.athlete?.id)?77:65)).setScale(Math.min(1.65,CLOSE_ZOOM/relZoom));
      label.setText(localDefending()?String(p.id+1):p.id===0?'QB':sim.phase==='ready'&&p.id===CENTER_ID?'C':sim.play.runner===p.id?'RB':String(p.id));
      label.setVisible(localDefending()?sim.defenseCanAct&&!sim.opponentWillPunt:(sim.phase==='ready'&&!sim.mustPunt)||(sim.phase==='live'&&sim.carrier===0));
      label.setBackgroundColor(localDefending()?(p.id===sim.selectedDefender?'#b7f4a3':'#a2c8f5'):p.id===0||sim.play.runner===p.id?'#b7f4a3':'#f2df96');
    }
    if(visual)this.drawBall(visual,relZoom);
    if(sim.phase==='result'&&(sim.result?.outcome==='touchdown'||sim.result?.title.includes('PICK SIX'))){const g=this.ballFx;for(let i=0;i<24;i++){const p=projectLive(sim.ball),a=i*2.399+time*.001,r=24+(time*.05+i*13)%90;g.fillStyle([0xffd46e,0x78d6ff,0xf4f0d1,0xe76e65][i%4]!, .85);g.fillRect(p.x+Math.cos(a)*r,p.y-55+Math.sin(a)*r*.65,4,7);}}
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
for(const id of ['coach-art','halftime-coach-art','pregame-coach-art','postgame-coach-art'])get<HTMLImageElement>(id).src=coachCanvas.toDataURL();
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
get('sound-toggle').addEventListener('click',()=>{audio.toggle('effects');if(!audio.effects){stopCoachVoice();if(typeof speechSynthesis!=='undefined')speechSynthesis.cancel();}audioLabels();});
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
  else if(m.type==='start'){lobby.close();if(!m.resumed||!sim.multiplayer)league.openOnlineMatch(m.settings);}
  else if(m.type==='state'&&sim.multiplayer){sim.applyOnlineSnapshot(m.state);sync();}
  else if(m.type==='connection'){if(online.paused)releaseInputs();setText('online-status',m.message);sync();}
  else if(m.type==='closed'||m.type==='error'){if(m.type==='closed'&&!lobby.open)openLobby();setText('online-status',m.message);}
}
const inviteCode=new URLSearchParams(location.search).get('room');if(inviteCode){get<HTMLInputElement>('online-code').value=inviteCode;openLobby();}
if(online.resumeSaved()&&!online.playing&&!lobby.open){openLobby();setText('online-status',online.statusMessage);}
phaserGame=new Phaser.Game({
  type: Phaser.CANVAS,
  width:GRAPHICS_QUALITY[graphicsQuality].width,height:GRAPHICS_QUALITY[graphicsQuality].height,parent:'game',
  backgroundColor:'#203d32',pixelArt:false,antialias:true,
  scene:FieldScene,
  audio:{noAudio:true},
  scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH}
});
sync();
