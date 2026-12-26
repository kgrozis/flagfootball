import { archetypeFor, archetypeMovement, archetypeRoute, archetypeThrow, archetypeCatch, archetypeFlag, archetypeInterception, archetypeJuke, archetypeCatchGrace, archetypeFatigue, clutchRatings, clutchSituation, archetypePossessionFactor } from './archetypes';
import { lineToGain } from './field-rules';
import { stockTeam } from './customization';
import { starFor,starRatings,starTeam,type Star } from './star-players';
import { CrowdMomentum } from './team-momentum';
import { Fatigue, swapReserve, FATIGUE_WARNING } from './fatigue';
import { Momentum } from './momentum';
import { availableRoster, recoverPlay, recoverQuarter, rollInjury, type Injury, type InjuryBook } from './health';
import { credit, attributeDrive, type BoxScore } from './player-stats';
import { WEATHER, exhibitionDate, type WeatherId } from './match-day';
import { PENALTIES, presnapPenalty, passPenalty, runPenalty, enforcePenalty, type PenaltyId } from './penalties';
import { playbookFor } from './playbooks';
import { expandRoster, rosterFor, rosterTeam, type RosterBook, type Roster, type Athlete } from './rosters';
import { OFFENSE_STRATEGIES, DEFENSE_STRATEGIES, type OffenseStrategy, type DefenseStrategy } from './coaching';
import { opponentPossession, opponentPlaySeconds, isNoRunZone, type OpponentDrive, type OpponentPlay } from './opponent';
import { coverageChance, resolveCoverage, type CoverageChance } from './coverage';
import { difficultyFor, getTeam, ratingFactor, type DifficultyId, type Team } from './teams';
import { possessionProfile } from './season';
import { TimeoutCoach, type Side } from './timeouts';
import { defensiveCall, defensiveRead, chooseDefenseDisguise, pursuitTarget, zoneThreat, type PlayRead } from './defense-ai';
import { scrambleTarget } from './receiver-ai';
import { PASS_TYPES, HALFTIME_PLANS, HALFTIME_BOOST_PLAYS, halftimeAttributes, isPassType, isHalftimePlan, validCustomPlays, type PassType, type HalftimePlan } from './v12-gameplay';
export { PASS_TYPES, HALFTIME_PLANS, HALFTIME_BOOST_PLAYS, type PassType, type HalftimePlan } from './v12-gameplay';
import { HOT_ROUTES, DEFENSE_DISGUISES, hotRouteGeometry, isHotRoute, isDoubleMove, isDefenseDisguise, PLAY_ACTION_DURATION, PLAY_ACTION_RELEASE, PLAY_ACTION_BACK, playActionBiteDuration, doubleMoveBiteDuration, type HotRouteId, type DefenseDisguiseId, type ReceiverRoutes } from './tactics';
export {HOT_ROUTES,DEFENSE_DISGUISES,type HotRouteId,type DefenseDisguiseId} from './tactics';
/** All gameplay coordinates are in yards. Rendering and input are independent. */
export type Point = { x: number; y: number };
export type Phase = 'strategy' | 'ready' | 'live' | 'flight' | 'result' | 'conversion' | 'opponent' | 'finished';
export type Outcome = 'flag' | 'out' | 'incomplete' | 'defended' | 'interception' | 'punt' | 'touchdown' | 'timeout' | 'penalty' | 'safety';
export type Player = Point & { id: number; team: 'home' | 'away'; route: Point[]; waypoint: number; running: boolean; athlete?: Athlete };
export type Play = { name: string; description: string; routes: Point[][]; kind: 'pass' | 'run';
  runner?: number; runnerStartY?: number; };
export const FIELD = { length: 60, width: 28, endzone: 7, midfield: 30, start: 5 };
export const BIG_FIELD={length:80,width:35,endzone:7,midfield:40,start:5};
export const QUARTER_SECONDS=180;
export const MAX_DRIVES = 5;
export const CENTER_ID=3;
export type DefenseMode = 'play'|'simulate';
export { PLAYS, DEFENSIVE_PLAYS } from './playbooks';
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
function toward(p: Player, target: Point, speed: number, dt: number) {
  const d = distance(p, target);
  p.running = d > 0.05;
  if (d > 0) {
    const f = Math.min(1, speed * dt / d);
    p.x += (target.x - p.x) * f;
    p.y += (target.y - p.y) * f;
  }
}
function advanceRoute(p: Player, dt: number,speed=8.8) {
  const next = p.route[p.waypoint];
  if (!next) { p.running = false; return; }
  toward(p, next, speed, dt);
  if (distance(p, next) < 0.06) p.waypoint++;
}
export interface Flight { kind: 'pass'; from: Point; to: Point; receiver: number; elapsed: number; duration: number; passType?:PassType }
export interface PlayResult { title: string; detail: string; yards: number; outcome: Outcome; driveEnded: boolean }
export interface MatchSettings { home:string; away:string; difficulty:DifficultyId; playoff:boolean; coaching?:boolean; date?:string; weather?:WeatherId; penalties?:boolean; rosters?:RosterBook; venue?:string; injuries?:boolean; injuryBook?:InjuryBook; night?:boolean; homeLabel?:string; awayLabel?:string; multiplayer?:boolean; timed?:boolean; quarterSeconds?:number; stars?:boolean; crowdSupport?:number; staff?:{hc:number;oc:number;dc:number}; cpuStaff?:{hc:number;oc:number;dc:number}; customPlays?:Play[]; scenario?:'practice'|'two-minute'; practiceDefense?:boolean; playerCondition?:Record<string,number> }
const DEFAULT_MATCH:MatchSettings={home:'lake',away:'hawks',difficulty:'pro',playoff:false};
export class Simulation {
  readonly settings:MatchSettings;
  get timed(){return !!this.settings.timed;}
  get practice(){return this.settings.scenario==='practice';}
  get field(){return this.settings?.timed?BIG_FIELD:FIELD;}
  quarter=1;gameClock=QUARTER_SECONDS;
  get quarterLength(){return this.settings.quarterSeconds??QUARTER_SECONDS;}
  audibleMessage='';announcement='';private breakawayCalled=false;
  readonly stars:Record<string,Star>={};
  starOf(id:string){return this.stars[id]??starFor(id,this.settings.rosters);}
  isStar(player:Player){const id=player.team==='home'?this.homeTeam.id:this.awayTeam.id;return this.starOf(id).athlete.id===player.athlete?.id;}
  isRusher(id:number){return (this.activeDefensePlay.rushers??[0]).includes(id);}
  audible(side:Side=this.possession){
    if(this.phase!=='ready'||this.timeouts.pending)return false;
    if(side===this.possession){if(!this.manualOffense)return false;const n=this.attackPlaybook.length;for(let i=1;i<n;i++){const index=(this.playIndex+i)%n;if(this.selectPlay(index)){this.audibleMessage='QB AUDIBLE · '+this.play.name;return true;}}}
    else {if(!this.manualDefense)return false;const n=playbookFor(this.defendingTeam.id).defense.length;if(this.selectDefense((this.defensivePlayIndex+1)%n)){this.audibleMessage='DEFENSIVE AUDIBLE · '+this.activeDefensePlay.name;return true;}}
    return false;
  }
  private breakaway(carrier:Player,yards:number,defenders:Player[],returning=false){
    if(this.breakawayCalled||this.snapInProgress||yards<12)return;
    const ahead=defenders.filter(d=>returning?d.x<=carrier.x+2:d.x>=carrier.x-2);
    if(ahead.some(d=>distance(d,carrier)<6))return;
    this.breakawayCalled=true;this.announcement=returning?'Picked off! He could go all the way!':yards>=25?'He’s in the open field — he could go all the way!':'He breaks free! Look at him go!';
  }
  returning:{id:number;start:number;elapsed:number}|null=null;
  returnTouchdown=false;returnYards=0;
  get clockLabel(){const seconds=Math.ceil(this.gameClock);return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');}
  get neutral(){return this.settings.venue==='neutral'||this.settings.venue==='consolation';}
  private runClock(seconds:number){if(!this.practice&&this.timed&&!this.overtime&&this.conversionPoints===null)this.gameClock=Math.max(0,this.gameClock-seconds);}
  /** A period ends after the current live down and any conversion, never in the middle of a play. */
  private advancePeriod(){
    if(this.practice||!this.timed||this.overtime||this.gameClock>0)return false;
    if(this.quarter===4){
      if(this.score!==this.opponentScore||this.settings.scenario==='two-minute'){this.phase='finished';return true;}
      this.quarter=5;this.drive=MAX_DRIVES+1;this.possession='home';this.spot=this.field.length-25;this.target=lineToGain(this.spot,this.field.length);this.secondSeries=true;this.down=1;this.playIndex=0;this.conversionPoints=null;this.preparePlay();return true;
    }
    this.quarter++;this.gameClock=this.quarterLength;this.injuries=recoverQuarter(this.injuries);
    if(this.quarter!==3)return false;
    this.timeouts.halftime();this.fatigue.halftime();this.halftimeScore={home:this.score,away:this.opponentScore};
    this.possession='away';this.spot=this.field.start;this.target=lineToGain(this.spot,this.field.length);this.secondSeries=false;this.down=1;this.conversionPoints=null;
    this.opponentStart=this.spot;this.opponentStartScore=this.opponentScore;this.opponentPlays=[];this.opponentConversion=undefined;this.playIndex=0;
    this.preparePlay();if(this.settings.coaching)this.phase='strategy';else if(!this.multiplayer&&this.defenseMode==='simulate')this.startOpponent(this.field.start);
    return true;
  }
  readonly box:BoxScore={};
  readonly homeTeam:Team;
  readonly awayTeam:Team;
  readonly difficulty:ReturnType<typeof difficultyFor>;
  get weather(){return WEATHER[this.settings.weather??'clear'];}
  get date(){return this.settings.date??exhibitionDate();}
  get overtime(){return this.timed?this.quarter===5:this.drive>MAX_DRIVES;}
  get overtimeRound(){return this.overtime?Math.max(1,this.drive-MAX_DRIVES):0;}
  get mandatoryTwo(){return this.overtimeRound>=2;}
  readonly momentum=new Momentum();
  readonly crowd=new CrowdMomentum();
  readonly fatigue=new Fatigue();
  readonly timeouts=new TimeoutCoach();
  private playHistory:PlayRead[]=[];
  private adaptiveDefense=0;
  private defenseRead=defensiveRead([],'rookie');
  get adaptiveDefenseMessage(){return this.defenseRead.message;}
  defenseBoost=0;defenseBoostUsed=false;
  get multiplayer(){return !!this.settings.multiplayer;}
  get manualDefense(){return this.multiplayer||this.onDefense;}
  get manualOffense(){return this.multiplayer||!this.onDefense;}
  get defendingSide():Side{return this.possession==='home'?'away':'home';}
  canTimeout(side:Side='home'){return this.phase==='ready'&&!this.timeouts.pending&&this.timeouts.teams[side].remaining>0&&!this.overtime;}
  callTimeout(side:Side='home'){return this.canTimeout(side)&&this.timeouts.call(side,this.random);}
  chooseTimeout(index:number,side:Side='home'){if(!this.timeouts.choose(side,index))return false;this.lineUp();return true;}

  private lineups:Record<string,Roster>={};
  snapElapsed=0;
  get stadiumHome(){return this.settings.venue===this.awayTeam.id?this.awayTeam:this.homeTeam;}
  get userIsHome(){return this.stadiumHome.id===this.homeTeam.id;}
  get snapInProgress(){return this.phase==='live'&&!this.hasThrown&&this.snapElapsed<.18;}
  get rosterLineup(){return this.rosterLineupFor('home');}
  rosterLineupFor(side:Side){const id=side==='home'?this.homeTeam.id:this.awayTeam.id;return this.lineups[id]??rosterFor(id,this.settings.rosters);}
  recommendedReserve(unit:'offense'|'defense',slot:number,side:Side='home'){
    const r=this.rosterLineupFor(side),a=r[unit][slot],reserves=r.reserves??[];
    if(!a)return -1;if(reserves.length<=2)return unit==='offense'?0:1;
    const valid=reserves.map((p,i)=>({p,i})).filter(({p})=>!this.injuries[p.id]&&(unit==='offense'?['QB','WR','RB','FLEX'].includes(p.position):['RUSH','CB','S'].includes(p.position)));
    return valid.sort((x,y)=>Number(y.p.position===a.position)*30-Number(x.p.position===a.position)*30+this.fatigue.get(y.p.id)-this.fatigue.get(x.p.id))[0]?.i??-1;
  }
  substitute(unit:'offense'|'defense',slot:number,side:Side='home'){
    if(!['ready','strategy'].includes(this.phase)||this.timeouts.pending)return false;
    const roster=this.rosterLineupFor(side),reserveIndex=this.recommendedReserve(unit,slot,side),reserve=roster.reserves?.[reserveIndex];
    if(!reserve||this.injuries[reserve.id]||this.injuries[roster[unit][slot]?.id??''])return false;
    const next=swapReserve(roster,unit,slot,reserveIndex);if(!next)return false;
    this.lineups[side==='home'?this.homeTeam.id:this.awayTeam.id]=next;this.lineUp();return true;
  }
  private conditionFactor(id:string|undefined){
    const factor=id?this.settings.playerCondition?.[id]:undefined;
    return typeof factor==='number'&&Number.isFinite(factor)?clamp(factor,.96,1.06):1;
  }
  get clutchActive(){return clutchSituation(this.score,this.opponentScore,this.timed?this.quarter===4&&this.gameClock<=60:this.drive>=MAX_DRIVES,this.overtime);}
  private power(a:Athlete,team:string){
    const trait=archetypeFor(a).id;if(a.archetype!==trait)a={...a,archetype:trait};
    let tired=this.timeouts.ratings(this.fatigue.ratings(this.settings.stars?starRatings(a,this.starOf(team)):a),team===this.homeTeam.id?'home':'away');
    const factor=this.conditionFactor(a.id);
    if(factor!==1){
      const effective={...tired};
      for(const key of ['speed','passing','rushing','catching','coverage','flags'] as const)effective[key]=clamp(tired[key]*factor,1,99);
      tired=effective;
    }
    const staff=team===this.homeTeam.id?this.settings.staff:this.settings.cpuStaff;
    if(staff){const offense=['QB','WR','RB','FLEX'].includes(a.position);for(const key of ['speed','passing','rushing','catching','coverage','flags'] as const)tired={...tired,[key]:Math.min(99,Math.max(1,tired[key]+(staff.hc-75)*.035+((offense?staff.oc:staff.dc)-75)*.07))};}
    if(team===this.homeTeam.id&&this.halftimePlays>0){
      const next={...tired};for(const key of halftimeAttributes(this.halftimePlan))next[key]=Math.min(99,next[key]+HALFTIME_PLANS[this.halftimePlan].boost);tired=next;
    }
    tired=clutchRatings(tired,this.clutchActive);
    if(this.neutral||team!==this.stadiumHome.id||!this.crowd.powered)return tired;
    const hot={...tired};for(const key of ['speed','passing','rushing','catching','coverage','flags'] as const)hot[key]=Math.min(99,hot[key]+6);return hot;
  }
  private crowdPlay(outcome:Outcome,yards:number,first=false){
    if(this.neutral)return;
    const delta=this.conversionPoints!==null?(outcome==='touchdown'?10:-6):outcome==='touchdown'?26:outcome==='interception'||outcome==='safety'?-24:outcome==='penalty'?-9:outcome==='incomplete'||outcome==='defended'?-6:outcome==='punt'?-5:first?16:yards>=12?13:yards>=5?8:yards>0?3:-8;
    this.crowd.record(this.attackTeam.id===this.stadiumHome.id?delta:-delta);
  }
  private fatiguePlay(){
    const active=[...this.offense,...this.defense].flatMap(p=>p.athlete?[p.athlete.id]:[]);
    const book=[this.homeTeam.id,this.awayTeam.id].flatMap(id=>{const r=this.lineups[id]??rosterFor(id,this.settings.rosters);return [...r.offense,...r.defense,...(r.reserves??[])].map(a=>a.id);});
    const drainage={...archetypeFatigue(this.offense.flatMap(p=>p.athlete?[p.athlete]:[])),...archetypeFatigue(this.defense.flatMap(p=>p.athlete?[p.athlete]:[]))};
    this.fatigue.complete(active,book,this.elapsed,this.offense[this.carrier]?.athlete?.id,drainage);
  }
  injuries:InjuryBook={};
  injuryEvents:Injury[]=[];
  playNotices:string[]=[];
  safeties=0;
  opponentSafeties=0;
  halftimeScore={home:0,away:0};
  get isHot(){return this.momentum.hotIds;}
  private activeRoster(team:string){
    const original=rosterFor(team,this.settings.rosters),lineup=this.lineups[team]??original;
    const ready=availableRoster(team,{[team]:lineup},this.injuries);
    const slot=(a:Athlete,i:number,unit:'offense'|'defense')=>{const effective=this.power(a,team),position=original[unit][i]!.position;return effective.position===position?effective:{...effective,position};};
    return {offense:ready.offense.map((a,i)=>slot(a,i,'offense')),defense:ready.defense.map((a,i)=>slot(a,i,'defense')),reserves:ready.reserves};
  }
  private finishHealth(){
    this.playNotices=[];this.momentum.finishPlay(this.box);
    for(const id of this.momentum.activated)this.playNotices.push((this.box[id]?.name??'Player')+' is ON FIRE! +8 ratings for three plays.');
    this.injuries=recoverPlay(this.injuries);
    if(!this.settings.injuries)return;
    const players=[...this.offense,...this.defense].filter(p=>p.athlete&&!p.athlete.id.startsWith('emergency-')&&!this.injuries[p.athlete.id]);
    const event=rollInjury(this.random,players.map(p=>p.athlete!),a=>players.find(p=>p.athlete?.id===a.id)?.team==='home'?this.homeTeam.id:this.awayTeam.id);
    if(event){this.injuries[event.id]=event;this.injuryEvents.push(event);this.playNotices.push(event.name+' injured · '+event.label);}
  }
  get attackTeam(){return this.onDefense?this.awayTeam:this.homeTeam;}
  get defendingTeam(){return this.onDefense?this.homeTeam:this.awayTeam;}
  playbookForSide(side:Side){
    const book=playbookFor(side==='home'?this.homeTeam.id:this.awayTeam.id);
    return side==='home'&&!this.multiplayer&&this.settings.customPlays?.length?{...book,offense:[...book.offense,...this.settings.customPlays]}:book;
  }
  get offensivePlaybook(){return this.playbookForSide('home').offense;}
  get defensivePlaybook(){return this.playbookForSide('home').defense;}
  get attackPlaybook(){return this.playbookForSide(this.possession).offense;}
  offenseStrategy:OffenseStrategy='balanced';
  defenseStrategy:DefenseStrategy='balanced';
  cpuOffenseStrategy:OffenseStrategy='balanced';
  cpuDefenseStrategy:DefenseStrategy='balanced';
  get attackStrategy(){return OFFENSE_STRATEGIES[this.onDefense?this.cpuOffenseStrategy:this.offenseStrategy];}
  get defendStrategy(){return DEFENSE_STRATEGIES[this.onDefense?this.defenseStrategy:this.cpuDefenseStrategy];}
  get halftime(){return this.timed?this.quarter===3:this.drive===3;}
  halftimePlan:HalftimePlan='balanced';halftimePlays=0;private halftimeCoachApplied=false;
  chooseHalftimePlan(id:HalftimePlan){
    if(this.phase!=='strategy'||!this.halftime||this.halftimeCoachApplied||!isHalftimePlan(id))return false;
    this.halftimePlan=id;return true;
  }
  private finishHalftimePlay(){if(this.halftimePlays>0)this.halftimePlays--;}
  private applyHalftimePlan(){
    if(!this.halftime||this.halftimeCoachApplied)return;
    this.halftimeCoachApplied=true;this.halftimePlays=HALFTIME_BOOST_PLAYS;
    if(this.halftimePlan==='recovery'){
      const energy=this.fatigue.snapshot(),roster=this.rosterLineupFor('home');
      for(const a of [...roster.offense,...roster.defense,...(roster.reserves??[])])energy[a.id]=Math.min(100,this.fatigue.get(a.id)+18);
      this.fatigue.restore(energy);
    }
  }
  routeSpeed(p:Player){return 8.8*archetypeRoute(p.athlete)*this.weather.speed*ratingFactor(p.athlete?.speed??this.attackTeam.ratings.speed)* (this.play.kind==='pass'?this.attackStrategy.pass:1);}
  setStrategy(offense:OffenseStrategy,defense:DefenseStrategy){
    if(this.phase!=='strategy'||!OFFENSE_STRATEGIES[offense]||!DEFENSE_STRATEGIES[defense])return false;
    this.offenseStrategy=offense;this.defenseStrategy=defense;return true;
  }
  confirmCoaching(){
    if(this.phase!=='strategy')return false;
    this.applyHalftimePlan();
    const r=this.awayTeam.ratings;
    this.cpuOffenseStrategy=this.halftime&&this.opponentScore<this.score?'air':r.passing-r.rushing>8?'air':r.rushing-r.passing>8?'ground':'balanced';
    this.cpuDefenseStrategy=this.halftime&&this.opponentScore<this.score?'pressure':r.coverage>87?'ballhawk':r.flags>88?'contain':'balanced';
    this.phase='ready';this.lineUp();if(this.timed&&this.onDefense&&this.defenseMode==='simulate'&&!this.multiplayer)this.startOpponent(this.spot);return true;
  }
  get flagReach(){const a=this.manualDefense?this.defense[this.selectedDefender]?.athlete:this.activeRoster(this.homeTeam.id).defense[this.selectedDefender];const flags=a?.flags??(this.manualDefense?this.defendingTeam.ratings.flags:this.homeTeam.ratings.flags);return this.difficulty.flagReach*archetypeFlag(a)*ratingFactor(flags,.005)*(this.manualDefense?this.defendStrategy.flags:DEFENSE_STRATEGIES[this.defenseStrategy].flags);}
  get flagTiming(){return this.difficulty.flagWindow;}

  phase: Phase = 'ready';
  offense: Player[] = [];
  defense: Player[] = [];
  playIndex = 0;
  spot = this.field.start;
  down = 1;
  target = lineToGain(this.field.start,this.field.length);
  secondSeries=false;
  drive = 1;
  score = 0;
  opponentScore = 0;
  possession: Player['team'] = 'home';
  defenseMode: DefenseMode = 'play';
  defensivePlayIndex = 0;
  selectedDefender = 0;
  defensiveFlags = 0;
  defensivePicks = 0;
  defensiveBreakups = 0;
  conversionsMade = 0;
  conversionAttempts = 0;
  conversionPoints: 1|2|null = null;
  private pullWindow = 0;
  private contestWindow = 0;
  private cpuThrowTime = 1;
  private cpuPunt = false;
  private opponentStart = this.field.start;
  private opponentStartScore = 0;
  private opponentPlays: OpponentPlay[] = [];
  private opponentConversion?: OpponentDrive['conversion'];
  private nextDriveStart = this.field.start;

  opponentDrives = 0;
  lastOpponentDrive: OpponentDrive | null = null;
  touchdowns = 0;
  plays = 0;
  completions = 0;
  attempts = 0;
  deflections = 0;
  interceptions = 0;
  rushes = 0;
  rushingYards = 0;
  punts = 0;
  homePenalties=0;
  awayPenalties=0;
  puntYards = 0;
  private guardChecked=false;
  private contests = new Map<number, CoverageChance>();
  private attemptedDefenders = new Set<number>();
  deadBall: Point | null = null;
  carrier = 0;
  elapsed = 0;
  flight: Flight | null = null;
  result: PlayResult | null = null;
  catchGrace = 0;
  boost = 0;
  boostUsed = false;
  hasThrown = false;
  passType:PassType='touch';
  pumpFakeUsed=false;pumpFakeTime=0;
  diveUsed=false;diveTime=0;
  hotRoutes:ReceiverRoutes={};
  /** Only this down's receiver adjustments; never edits a stock or imported play. */
  get effectivePlay():Play{
    const play=this.play;
    return !Object.keys(this.hotRoutes).length?play:{...play,routes:play.routes.map((route,i)=>hotRouteGeometry(i+1,this.hotRoutes[i+1]??'original')??route)};
  }
  setHotRoute(receiver:number,id:HotRouteId){
    if(!this.canSelectPlay(this.playIndex)||this.play.kind!=='pass'||!Number.isInteger(receiver)||receiver<1||receiver>4||!isHotRoute(id))return false;
    if(id==='original')delete this.hotRoutes[receiver];else this.hotRoutes[receiver]=id;
    this.lineUp();this.audibleMessage='HOT ROUTE · Receiver '+receiver+' · '+HOT_ROUTES[id].label;return true;
  }
  playActionEnabled=false;playActionTime=0;
  get canPlayAction(){return this.canSelectPlay(this.playIndex)&&this.play.kind==='pass'&&!this.noRunZone;}
  get playActionActive(){return this.phase==='live'&&!this.returning&&this.carrier===0&&this.playActionTime>0;}
  setPlayAction(enabled:boolean){
    if(typeof enabled!=='boolean'||!this.canPlayAction)return false;
    this.playActionEnabled=enabled;this.lineUp();this.audibleMessage=enabled?'PLAY ACTION · Fake handoff':'PLAY ACTION OFF';return true;
  }
  private doubleMoveTimes:Record<number,number>={};
  defenseDisguise:DefenseDisguiseId='none';
  get defenseRevealed(){return this.defenseDisguise!=='none'&&this.phase!=='ready'&&this.phase!=='strategy';}
  get shownDefensePlay(){
    const index=DEFENSE_DISGUISES[this.defenseDisguise].index;
    return index===null||this.defenseRevealed?this.activeDefensePlay:playbookFor(this.defendingTeam.id).defense[index]!;
  }
  setDefenseDisguise(id:DefenseDisguiseId){
    if(!this.manualDefense||this.phase!=='ready'||this.timeouts.pending||this.cpuPunt||this.mustPunt||!isDefenseDisguise(id))return false;
    this.defenseDisguise=id;this.lineUp();this.audibleMessage='DEFENSIVE LOOK · '+DEFENSE_DISGUISES[id].label;return true;
  }
  private resetTactics(){this.hotRoutes={};this.playActionEnabled=false;this.playActionTime=0;this.doubleMoveTimes={};this.defenseDisguise='none';}

  setPassType(type:PassType){
    if(!isPassType(type)||!this.manualOffense||!['ready','live'].includes(this.phase)||this.timeouts.pending||this.hasThrown||this.returning)return false;
    this.passType=type;return true;
  }
  pumpFake(){
    if(!this.canPass||this.pumpFakeUsed||this.playActionEnabled)return false;
    this.pumpFakeUsed=true;this.pumpFakeTime=.40;return true;
  }
  divePull(){
    if(!this.manualDefense||this.phase!=='live'||this.returning||this.diveUsed)return false;
    this.diveUsed=true;this.diveTime=.70;this.pullWindow=Math.min(.24,this.flagTiming+.08);
    const defender=this.defense[this.selectedDefender]!,carrier=this.offense[this.carrier]!;
    toward(defender,carrier,1.15,1);defender.y=clamp(defender.y,0,this.field.width);return true;
  }

  constructor(private readonly random: () => number = Math.random, defenseMode: DefenseMode = 'play', settings:Partial<MatchSettings>={}) {
    this.settings={...DEFAULT_MATCH,...settings};
    if(this.settings.multiplayer){delete this.settings.scenario;delete this.settings.customPlays;}else this.settings.customPlays=validCustomPlays(this.settings.customPlays);
    if(this.settings.scenario==='two-minute')this.settings.timed=true;
    if(this.practice)this.settings.coaching=false;
    this.gameClock=this.quarterLength;this.target=lineToGain(this.field.start,this.field.length);if(this.settings.timed&&!this.settings.rosters){this.settings.rosters=Object.fromEntries([this.settings.home,this.settings.away].map(id=>[id,expandRoster(rosterFor(id),id)]));}
    this.injuries=JSON.parse(JSON.stringify(this.settings.injuryBook??{}));
    this.homeTeam=rosterTeam(this.settings.home,this.settings.rosters);this.awayTeam=rosterTeam(this.settings.away,this.settings.rosters);if(this.settings.multiplayer){this.homeTeam={...this.homeTeam,...stockTeam(this.settings.home),ratings:this.homeTeam.ratings};this.awayTeam={...this.awayTeam,...stockTeam(this.settings.away),ratings:this.awayTeam.ratings};}if(this.settings.homeLabel)this.homeTeam={...this.homeTeam,name:this.settings.homeLabel};if(this.settings.awayLabel)this.awayTeam={...this.awayTeam,name:this.settings.awayLabel};
    this.difficulty=difficultyFor(this.settings.difficulty);
    this.stars[this.homeTeam.id]=starFor(this.homeTeam.id,this.settings.rosters);this.stars[this.awayTeam.id]=starFor(this.awayTeam.id,this.settings.rosters);
    if(!this.neutral&&this.settings.crowdSupport!==undefined)this.crowd.value=Math.max(15,Math.min(85,Math.round(25+this.settings.crowdSupport*50)));
    this.defenseMode=defenseMode;
    if(this.settings.scenario==='two-minute'){this.quarter=4;this.gameClock=120;this.opponentScore=7;this.spot=20;this.target=lineToGain(this.spot,this.field.length);}
    if(this.practice){this.spot=20;this.target=lineToGain(this.spot,this.field.length);this.defenseMode='play';if(this.settings.practiceDefense){this.possession='away';this.chooseCpuPlay();}}
    this.lineUp();if(this.settings.coaching)this.phase='strategy';
  }
  get onDefense(){return this.possession==='away';}
  get controlledPlayer(){return this.onDefense?this.defense[this.selectedDefender]!:this.offense[this.carrier]!;}
  get defensivePlay(){return this.defensivePlaybook[this.defensivePlayIndex]!;}
  get cpuDefenseIndex(){return this.cpuDefenseStrategy==='pressure'?2:this.cpuDefenseStrategy==='ballhawk'?1:0;}
  get activeDefenseIndex(){return this.manualDefense?this.defensivePlayIndex:this.adaptiveDefense;}
  get activeDefensePlay(){return playbookFor(this.defendingTeam.id).defense[this.activeDefenseIndex]!;}
  get defenseCanAct(){return this.manualDefense&&(this.phase==='ready'||this.phase==='live'||this.phase==='flight');}
  setDefenseMode(mode:DefenseMode){if(!this.multiplayer&&!this.onDefense&&this.phase==='ready')this.defenseMode=mode;}
  switchDefender(index?:number){
    if(!this.defenseCanAct||this.returning||this.diveTime>0)return false;
    const next=index??(this.selectedDefender+1)%this.defense.length;
    if(!this.defense[next])return false;
    if(next!==this.selectedDefender){this.selectedDefender=next;this.pullWindow=0;this.contestWindow=0;}
    return true;
  }
  selectDefense(index:number){
    if(!this.manualDefense||this.phase!=='ready'||!playbookFor(this.defendingTeam.id).defense[index]||this.cpuPunt||this.timeouts.pending)return false;
    const changed=this.defensivePlayIndex!==index;this.defensivePlayIndex=index;this.lineUp();if(changed)this.audibleMessage='DEFENSIVE AUDIBLE · '+this.activeDefensePlay.name;return true;
  }
  pullFlag(){
    if(!this.manualDefense||this.phase!=='live'||this.returning||this.diveTime>0)return false;
    this.pullWindow=this.flagTiming; return true;
  }
  contest(){
    if(!this.manualDefense||this.phase!=='flight')return false;
    this.contestWindow=this.difficulty.contestWindow; return true;
  }
  get canManualPunt(){return this.canPunt&&this.manualOffense;}
  get opponentWillPunt(){return !this.multiplayer&&this.onDefense&&this.cpuPunt;}
  chooseConversion(points:1|2){
    if(this.phase!=='conversion'||(points!==1&&points!==2)||(points===1&&this.mandatoryTwo))return false;
    this.resetTactics();this.conversionPoints=points;
    this.spot=this.field.length-(points===1?5:10);
    this.target=this.field.length; this.secondSeries=true; this.down=1;this.playIndex=0;
    if(!this.manualOffense)this.chooseCpuPlay();
    this.result=null;this.phase='ready';this.lineUp();return true;
  }
  /** Run restrictions follow the ball spot at the snap, not the runner's location. */
  get noRunZone() { return this.conversionPoints===1 || isNoRunZone(this.spot,this.field); }
  get maxOffensiveDowns() { return this.secondSeries||this.spot>=this.field.midfield ? 3 : 4; }
  get canPunt() { return this.phase === 'ready' && !this.overtime && this.conversionPoints===null && this.down === 4; }
  get mustPunt() { return this.canPunt && this.maxOffensiveDowns === 3; }
  private legalPlay(index:number){
    const play=this.attackPlaybook[index];
    return !!play&&!this.mustPunt&&!(this.noRunZone&&play.kind==='run');
  }
  canSelectPlay(index:number){return this.manualOffense&&this.phase==='ready'&&!this.timeouts.pending&&this.legalPlay(index);}
  get canPass() { return this.manualOffense&&this.canThrow&&this.pumpFakeTime<=.13; }
  private get canThrow() { return this.phase === 'live' && !this.returning && this.play.kind === 'pass' && this.carrier === 0 && !this.hasThrown && this.playActionTime<=PLAY_ACTION_RELEASE && this.offense[0]!.x <= this.spot; }

  get play() { return this.attackPlaybook[this.playIndex]!; }
  get ball(): Point {
    if(this.returning)return this.defense[this.returning.id]!;
    if(!this.flight){
      if(this.phase==='ready'||this.phase==='strategy')return this.offense[CENTER_ID]??this.offense[0]!;
      if(this.snapInProgress){
        const t=this.snapElapsed/.18,qb=this.offense[0]!,runner=this.offense[this.carrier]!;
        if(this.carrier!==0&&t>.65){const u=(t-.65)/.35;return {x:qb.x+(runner.x-qb.x)*u,y:qb.y+(runner.y-qb.y)*u};}
        const u=this.carrier===0?t:t/.65;
        return {x:(this.spot-.15)*(1-u)+qb.x*u,y:(this.field.width/2)*(1-u)+qb.y*u};
      }
      return this.deadBall ?? this.offense[this.carrier]!;
    }
    const { from, to, duration, elapsed } = this.flight;
    const t = clamp(elapsed / duration, 0, 1);
    return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
  }
  get ballHeight() { return this.flight ? Math.sin(Math.PI * clamp(this.flight.elapsed / this.flight.duration, 0, 1)) * 52 * PASS_TYPES[this.flight.passType??'touch'].arc : 13; }
  selectPlay(index: number) {
    if (!this.canSelectPlay(index)) return false;
    const changed=this.playIndex!==index;if(changed){this.hotRoutes={};this.playActionEnabled=false;}this.playIndex = index; this.lineUp();if(changed)this.audibleMessage='QB AUDIBLE · '+this.play.name;return true;
  }
  lineUp() {
    this.defenseRead=defensiveRead(this.playHistory,this.difficulty.id);
    this.adaptiveDefense=defensiveCall(this.playHistory,this.cpuDefenseIndex,this.target-this.spot,this.difficulty.id);
    if(this.defenseRead.receiver===null&&this.settings.stars&&this.difficulty.strategic&&this.playHistory.length%2===1)this.adaptiveDefense=[4,3,5][this.adaptiveDefense]??this.adaptiveDefense;
    if(!this.manualDefense)this.defenseDisguise=chooseDefenseDisguise(this.playHistory,this.activeDefensePlay.scheme,this.difficulty.id);
    if(this.play.kind!=='pass')this.hotRoutes={};
    if(this.play.kind!=='pass'||this.noRunZone)this.playActionEnabled=false;
    const cpu=this.lineups[this.awayTeam.id]??rosterFor(this.awayTeam.id,this.settings.rosters);
    let rested=cpu;if(!this.multiplayer)for(const [unit,i] of [['offense',0],['defense',1]] as const){
      const slot=rested[unit].map((a,k)=>({a,k,energy:this.fatigue.get(a.id)})).filter(x=>!this.injuries[x.a.id]&&x.energy<FATIGUE_WARNING).sort((a,b)=>a.energy-b.energy)[0];
      if(!slot)continue;const ri=this.recommendedReserve(unit,slot.k,'away'),reserve=rested.reserves?.[ri];
      if(reserve&&!this.injuries[reserve.id]&&this.fatigue.get(reserve.id)-slot.energy>22)rested=swapReserve(rested,unit,slot.k,ri)??rested;
    }if(rested!==cpu)this.lineups[this.awayTeam.id]=rested;
    const activeOffense=this.activeRoster(this.attackTeam.id).offense,activeDefense=this.activeRoster(this.defendingTeam.id).defense;
    const make = (id: number, team: Player['team'], x: number, y: number, route: Point[] = []): Player =>
      ({ id, team, x, y, route, waypoint: 0, running: false, athlete:this.momentum.boost((team===this.possession?activeOffense:activeDefense)[id]) });
    const scale=this.field.width/28;
    const attack=this.possession, defend=attack==='home'?'away':'home';
    this.offense = [make(0, attack, this.spot - 3.5, 14*scale)];
    const routes=this.effectivePlay.routes;
    [4, 10, 18, 24].forEach((y, i) => this.offense.push(
      make(i + 1, attack, this.spot - (i+1===CENTER_ID?.15:.6), i+1===CENTER_ID?14*scale:y*scale, routes[i]!.map(p => ({
        x: Math.min(this.field.length + 5, this.spot + p.x), y: p.y*scale
      })))
    ));
    if (this.play.kind === 'run' && this.play.runner) {
      const rb = this.offense[this.play.runner]!;
      rb.x = this.spot - 3.8; rb.y = (this.play.runnerStartY ?? 14)*scale;
    }
    if(this.playActionEnabled){
      const back=this.offense[PLAY_ACTION_BACK]!;
      back.x=this.spot-3.8;back.y=11.8*scale;
      // Sell the handoff behind the LOS, then release into the called route.
      back.route=[{x:this.spot-2.9,y:13.3*scale},...back.route];
    }
    const formation=this.shownDefensePlay;
    this.defense = formation.lanes.map((y,i)=>make(i,defend,Math.min(this.field.length+3,this.spot+formation.offsets[i]!),y*scale));
    // Keep the pre-snap defenders distinct if multiple deep positions are clipped by the end zone.
    this.pullWindow=0;this.contestWindow=0;
    this.audibleMessage='';this.announcement='';this.breakawayCalled=false;this.returning=null;this.carrier = 0; this.elapsed = 0; this.snapElapsed=0; this.flight = null; this.catchGrace = 0;
    this.boost = 0; this.boostUsed = false;this.pumpFakeUsed=false;this.pumpFakeTime=0;this.playActionTime=0;this.doubleMoveTimes={};this.diveUsed=false;this.diveTime=0;this.defenseBoost=0;this.defenseBoostUsed=false; this.guardChecked=false; this.hasThrown = false; this.deadBall = null; this.contests.clear(); this.attemptedDefenders.clear();
  }
  snap() {
    if (this.phase !== 'ready'||this.timeouts.pending) return false;
    if (this.mustPunt || this.opponentWillPunt || !this.legalPlay(this.playIndex)) return false;
    // On harder levels the opponent calls its play after reading your coverage.
    if(!this.manualOffense&&this.difficulty.strategic){this.chooseCpuPlay(true);this.lineUp();}
    if(this.settings.penalties){const penalty=presnapPenalty(this.random());if(penalty){this.callPenalty(penalty);return true;}}
    if(!this.manualDefense){this.playHistory.push({kind:this.play.kind,index:this.playIndex});if(this.playHistory.length>8)this.playHistory.shift();}
    this.phase='live';this.result=null;if(this.playActionEnabled&&!this.noRunZone&&this.play.kind==='pass')this.playActionTime=PLAY_ACTION_DURATION;
    if(!this.onDefense&&this.conversionPoints===null)this.plays++;
    if(!this.onDefense&&this.conversionPoints!==null)this.conversionAttempts++;
    // The QB hands off immediately on the snap. Control switches to the runner.
    if (this.play.kind === 'run') {
      this.carrier=this.play.runner!;if(!this.onDefense&&this.conversionPoints===null)this.rushes++;this.catchGrace=.4;
    }
    return true;
  }
  action() {
    if(this.phase==='strategy')this.confirmCoaching();
    else if (this.phase === 'ready') { if (this.mustPunt||this.opponentWillPunt) this.punt(); else this.snap(); }
    else if (this.phase === 'result') this.nextPlay();
    else if (this.phase === 'opponent') this.nextDrive();
    else if (this.phase === 'finished') return new Simulation(this.random,this.defenseMode,this.settings);
    else if (this.phase === 'conversion') return this;
    else if(this.returning){if(this.onDefense)this.juke();else this.returnPull();}
    else if(this.onDefense){if(this.phase==='flight')this.contest();else this.pullFlag();}
    else this.juke();
    return this;
  }
  onlineBoost(side:Side){
    if(!this.multiplayer)return;
    if(side===this.possession){if(this.phase==='live'&&!this.boostUsed){this.boost=this.carrier!==0?archetypeJuke(this.offense[this.carrier]?.athlete):.48;this.boostUsed=true;}}
    else if((this.phase==='live'||this.phase==='flight')&&!this.defenseBoostUsed&&this.diveTime===0){this.defenseBoost=.8;this.defenseBoostUsed=true;}
  }
  juke() {
    if ((this.phase === 'live'||(this.onDefense&&this.phase==='flight')) && !this.boostUsed&&this.diveTime===0) { this.boost = this.onDefense?.8:this.carrier!==0?archetypeJuke(this.offense[this.carrier]?.athlete):.48; this.boostUsed = true; }
  }
  punt() {
    if (!this.canPunt||this.timeouts.pending|| (!this.manualOffense&&!this.opponentWillPunt)) return false;
    // A flag-football punt is a declared change of possession, not a kick.
    if(!this.onDefense){this.plays++;this.punts++;}
    this.end('punt',this.spot);
    return true;
  }
  pass(receiver: number,type:PassType=this.passType) {
    if(!this.canPass||!isPassType(type)||this.pumpFakeTime>.13)return false;this.passType=type;return this.throwPass(receiver,type);
  }
  private extendReceiverRoute(p:Player){
    if(p.id===0||p.waypoint<p.route.length)return;
    const target=scrambleTarget(p,this.defense,this.offense.filter(a=>a!==p&&a.id!==0),this.spot,this.field);
    p.route=[...p.route,target];p.waypoint=p.route.length-1;
  }
  private throwPass(receiver:number,type:PassType='touch'){
    const target = this.offense[receiver];
    const qb = this.offense[0]!;
    if (!this.canThrow || receiver < 1 || !target) return false;
    if(this.phase==='live'&&this.carrier===0)this.extendReceiverRoute(target);
    // Predict the target's position by walking the same route as the live receiver.
    const tuning=PASS_TYPES[type];
    const duration = clamp(distance(qb, target) / (tuning.speed*archetypeThrow(qb.athlete)*this.weather.pass*ratingFactor(qb.athlete?.passing??this.attackTeam.ratings.passing,.004)*this.attackStrategy.pass) + tuning.delay, tuning.min, tuning.max);
    const prediction: Player = { ...target };
    for (let t = 0; t < duration; t += 1 / 120) advanceRoute(prediction, Math.min(1 / 120, duration - t),this.routeSpeed(prediction));
    // A pass-only zone requires a forward pass that reaches the line of scrimmage.
    if (this.noRunZone && prediction.x < this.spot) return false;
    // Lower-rated CPU passers and Rookie QB behavior sometimes miss the intended lane.
    const accuracy=this.difficulty.cpuAccuracy*ratingFactor(qb.athlete?.passing??this.attackTeam.ratings.passing,.009)*this.attackStrategy.pass;
    if(!this.manualOffense&&accuracy<1&&this.random()>accuracy){
      prediction.y=clamp(prediction.y+(prediction.y<this.field.width/2?2.7:-2.7),0,this.field.width);
    }
    if(this.weather.wind)prediction.y=clamp(prediction.y+this.weather.wind*duration,0,this.field.width);
    this.flight = { kind: 'pass', from: { x: qb.x, y: qb.y }, to: { x: prediction.x, y: prediction.y }, receiver, elapsed: 0, duration,passType:type };
    if(!this.manualDefense&&this.playHistory.length){const read=this.playHistory.at(-1)!;read.receiver=receiver;read.depth=prediction.x-this.spot;read.lane=prediction.y*28/this.field.width;}
    this.phase='flight';this.hasThrown=true;if(!this.onDefense&&this.conversionPoints===null)this.attempts++;
    return true;
  }
  step(dt: number, movement: Point = { x: 0, y: 0 }, defensiveMovement:Point={x:0,y:0}) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    // Small substeps make physics consistent even on slower devices.
    for (let remaining = Math.min(dt, 0.25); remaining > 0.000001;) {
      const tick = Math.min(remaining, 1 / 120);
      this.tick(tick, movement,defensiveMovement);
      remaining -= tick;
    }
  }
  private tick(dt: number, movement: Point,defensiveMovement:Point) {
    if (this.phase !== 'live' && this.phase !== 'flight') return;
    this.elapsed += dt;this.snapElapsed+=dt;this.runClock(dt);
    if(this.returning){this.tickReturn(dt,movement,defensiveMovement);return;}
    this.catchGrace = Math.max(0, this.catchGrace - dt);
    this.boost = Math.max(0, this.boost - dt);this.defenseBoost=Math.max(0,this.defenseBoost-dt);
    this.pullWindow=Math.max(0,this.pullWindow-dt);this.pumpFakeTime=Math.max(0,this.pumpFakeTime-dt);this.diveTime=Math.max(0,this.diveTime-dt);this.playActionTime=Math.max(0,this.playActionTime-dt);
    for(const id of Object.keys(this.doubleMoveTimes).map(Number)){const remaining=(this.doubleMoveTimes[id]??0)-dt;if(remaining<=0)delete this.doubleMoveTimes[id];else this.doubleMoveTimes[id]=remaining;}
    this.contestWindow=Math.max(0,this.contestWindow-dt);
    const carrier = this.offense[this.carrier]!;const previousCarrier={x:carrier.x,y:carrier.y};
    for (const p of this.offense) {
      if (p.id === 0 || (this.phase === 'live' && p.id === this.carrier)) continue;
      if(this.phase==='live'&&this.play.kind==='pass'&&this.carrier===0)this.extendReceiverRoute(p);
      const former=p.waypoint;
      advanceRoute(p, dt,this.routeSpeed(p));
      // A double move creates a brief, observable recovery step at the second cut.
      const breakWaypoint=this.playActionEnabled&&p.id===PLAY_ACTION_BACK?3:2;
      if(this.phase==='live'&&this.carrier===0&&isDoubleMove(this.hotRoutes[p.id])&&former<breakWaypoint&&p.waypoint===breakWaypoint)
        this.doubleMoveTimes[p.id]=doubleMoveBiteDuration(this.difficulty.id);
    }
    if (this.phase === 'live') {
      const input=this.manualOffense?movement:this.cpuMovement();
      const magnitude = Math.hypot(input.x,input.y);
      const baseSpeed = this.manualOffense&&this.boost>0 ? 12.8 : this.carrier===0 ? 7.7 : !this.manualOffense ? 8.7 : 9.8;
      const speed=baseSpeed*archetypeMovement(carrier.athlete)*(this.playActionActive?.78:1)*this.weather.speed*ratingFactor(carrier.athlete?.speed??this.attackTeam.ratings.speed)*(this.carrier!==0&&this.play.kind==='run'?ratingFactor(carrier.athlete?.rushing??this.attackTeam.ratings.rushing,.004)*this.attackStrategy.run:1);
      if (magnitude > 0) {
        carrier.x = clamp(carrier.x + input.x / Math.max(1, magnitude) * speed * dt, -this.field.endzone, this.carrier === 0 ? this.spot : this.field.length + this.field.endzone);
        carrier.y += input.y / Math.max(1, magnitude) * speed * dt;
        carrier.running = true;
      } else carrier.running = false;
    }
    // Enforce the QB rule even if an external controller supplies an invalid position.
    if (this.phase === 'live' && this.carrier === 0) carrier.x = Math.min(this.spot, carrier.x);
    for (const d of this.defense) {
      if(this.manualDefense&&d.id===this.selectedDefender){
        const input=this.multiplayer?defensiveMovement:movement,magnitude=Math.hypot(input.x,input.y);
        const speed=((this.multiplayer?this.defenseBoost:this.boost)>0?12.4:9.3)*archetypeMovement(d.athlete)*this.weather.speed*ratingFactor(d.athlete?.speed??this.defendingTeam.ratings.speed)*(d.id===0&&this.carrier===0&&this.phase==='live'?this.defendStrategy.rush:1)*(this.diveTime>0?.46:1);
        if(magnitude>0){d.x=clamp(d.x+input.x/Math.max(1,magnitude)*speed*dt,-this.field.endzone,this.field.length+this.field.endzone);d.y=clamp(d.y+input.y/Math.max(1,magnitude)*speed*dt,0,this.field.width);d.running=true;}
        else d.running=false;
        continue;
      }
      let aim: Point;
      let speed: number;
      if(this.playActionActive&&!this.isRusher(d.id)&&PLAY_ACTION_DURATION-this.playActionTime<playActionBiteDuration(this.difficulty.id)&&this.activeDefensePlay.offsets[d.id]!<=11){
        const back=this.offense[PLAY_ACTION_BACK]!;
        aim={x:Math.max(this.spot+.5,back.x+3),y:back.y};speed=4.8;
      }else if(this.phase==='live'&&this.carrier===0&&this.pumpFakeTime>0&&!this.isRusher(d.id)){
        // The brief fake hesitation buys space only against AI coverage.
        aim={x:d.x+.18,y:d.y};speed=1.4;
      }else if (this.phase === 'flight') {
        const receiver = this.offense[this.flight!.receiver]!;
        // Defenders react to the throw rather than knowing its destination instantly.
        const coverage = this.offense[d.id] ?? receiver;
        if (this.flight!.elapsed < (this.manualDefense?.22:this.difficulty.reaction)) {
          aim = { x: coverage.x + 1.6, y: coverage.y }; speed = 6.3;
        } else if (d.id === receiver.id) {
          // The cover defender tries to get just inside the receiver's catch lane.
          const f = this.flight!;
          const len = Math.max(0.01, distance(f.from, f.to));
          aim = { x: f.to.x - (f.to.x-f.from.x)/len*0.9, y: f.to.y - (f.to.y-f.from.y)/len*0.9 };
          speed = 5.8;
        } else {
          // Other defenders react more slowly and may only cut off nearby throws.
          aim = distance(d, this.flight!.to) < 6 ? this.flight!.to : {x:coverage.x + 1.6,y:coverage.y};
          speed = 4.3;
        }
      } else if (this.carrier !== 0 || carrier.x >= this.spot) {
        aim = pursuitTarget(carrier,previousCarrier,d,dt,this.difficulty.id,this.carrier!==0,this.field.width); speed = this.play.kind === "run" ? 7.1 : 8.0;
      } else if (this.isRusher(d.id)) {
        aim = this.elapsed < (this.manualDefense?.7:.7+this.difficulty.reaction-.22) ? { x: this.spot + 6, y: this.field.width/2 } : carrier;
        speed = 7.8;
      } else {
        const receiver = this.offense[d.id]!;let covered=receiver;
        if(this.activeDefensePlay.scheme==='zone'){
          const lane=this.activeDefensePlay.lanes[d.id]!*this.field.width/28,depth=this.activeDefensePlay.offsets[d.id]!;
          const threat=zoneThreat(this.offense.slice(1),lane,this.spot+depth)??receiver;covered=threat;
          aim={x:Math.min(this.field.length+4,Math.max(this.spot+depth,threat.x+1.6)),y:clamp(threat.y,lane-5,lane+5)};
        }else aim = { x: Math.min(this.field.length + 5, receiver.x + 2.1), y: receiver.y };
        speed = 6.9;
        // A defender assigned to a repeatedly targeted receiver shades that lane.
        // This is based on previous throws only, never knowledge of the current call.
        if(!this.manualDefense&&d.id===this.defenseRead.receiver){aim={x:Math.min(this.field.length+4,receiver.x+.85),y:receiver.y};speed*=1.07;covered=receiver;}
        if((this.doubleMoveTimes[covered.id]??0)>0)speed*=this.activeDefensePlay.scheme==='zone'?.72:.52;
      }
      toward(d, aim, speed*archetypeMovement(d.athlete)*this.weather.speed*ratingFactor(d.athlete?.speed??this.defendingTeam.ratings.speed)*(this.carrier===0&&d.id===0&&this.phase==='live'?this.defendStrategy.rush:1)*(this.manualDefense?1:this.difficulty.pressure), dt);
    }
    if(!this.manualOffense&&this.phase==='live'&&this.canThrow&&this.elapsed>=this.cpuThrowTime){
      const choices=this.offense.slice(1).map(p=>{
        const forecast={...p};if(this.difficulty.strategic)advanceRoute(forecast,.28,this.routeSpeed(forecast));
        const separation=Math.min(...this.defense.map(d=>distance(forecast,d)));
        return {id:p.id,open:separation*this.difficulty.targeting+.13*(p.x-this.spot)};
      }).sort((a,b)=>b.open-a.open);
      if(choices[0])this.throwPass(choices[0].id);
      if(this.phase!=='live')return;
    }
    if (this.phase === 'flight') {
      const flight = this.flight!;
      flight.elapsed += dt;
      if (this.contestPass()) return;
      if (flight.elapsed >= flight.duration) this.resolvePass();
      return;
    }
    if (carrier.y < 0 || carrier.y > this.field.width) { carrier.y = clamp(carrier.y, 0, this.field.width); this.end('out', carrier.x); return; }
    if(this.carrier!==0)this.breakaway(carrier,carrier.x-this.spot,this.defense);
    if (carrier.x >= this.field.length) { this.end('touchdown', this.field.length); return; }
    if (this.elapsed >= 15) { this.end('timeout', carrier.x); return; }
    if(this.settings.penalties&&this.manualOffense&&this.carrier!==0&&this.boost>0&&!this.guardChecked&&this.defense.some(d=>distance(d,carrier)<2.2)){
      this.guardChecked=true;if(runPenalty(this.random(),true)){this.callPenalty('flag-guarding',carrier.x);return;}
    }
    if(this.catchGrace===0&&(!this.manualOffense||this.boost===0)){
      const puller=this.defense.find(d=>this.manualDefense&&d.id===this.selectedDefender ? this.pullWindow>0&&distance(d,carrier)<this.flagReach*(this.diveTime>.44?1.5:1) : distance(d,carrier)<(this.manualDefense?1.05:this.difficulty.cpuFlagReach)*archetypeFlag(d.athlete)*ratingFactor(d.athlete?.flags??this.defendingTeam.ratings.flags,.004)*this.defendStrategy.flags);
      if(puller){if(this.settings.penalties&&this.carrier!==0){const penalty=runPenalty(this.random());if(penalty){this.callPenalty(penalty,carrier.x);return;}}if(this.onDefense)this.defensiveFlags++;if(this.conversionPoints===null)credit(this.box,puller.athlete,this.defendingTeam.id,{flags:1});this.end('flag',carrier.x);}
    }
  }
  private contestPass() {
    const f = this.flight!;
    const progress = Math.min(1, f.elapsed / f.duration);
    const ball = this.ball;
    const receiver = this.offense[f.receiver]!;
    const candidates: {id:number; chance:CoverageChance}[] = [];
    for (const defender of this.defense) {
      const manual=this.manualDefense&&defender.id===this.selectedDefender;
      if(manual&&this.contestWindow<=0)continue;
      if (this.attemptedDefenders.has(defender.id)) continue;
      const current = coverageChance(f.from, f.to, ball, defender, receiver, progress,PASS_TYPES[f.passType??'touch'].arc);
      const factor=ratingFactor(defender.athlete?.coverage??this.defendingTeam.ratings.coverage,.008)*this.defendStrategy.coverage*(this.manualDefense?1:this.difficulty.coverage);
      current.breakup=Math.min(.87,current.breakup*factor);
      current.interception=Math.min(current.breakup,current.interception*factor);
      if(manual){current.breakup=Math.min(.92,current.breakup*1.55);current.interception=Math.min(current.breakup,current.interception*1.55);}
      current.interception=this.isRusher(defender.id)?0:Math.min(current.breakup,current.interception*archetypeInterception(defender.athlete));
      const peak = this.contests.get(defender.id);
      if (current.breakup > (peak?.breakup ?? 0)) this.contests.set(defender.id, current);
      const best = this.contests.get(defender.id);
      // Wait for the closest approach or the catch. No per-frame dice rolls.
      if (best && (progress >= 1 || current.breakup < best.breakup - 0.07 || (manual&&current.breakup>.28))) {
        candidates.push({id:defender.id,chance:best});
      }
    }
    candidates.sort((a,b)=>b.chance.breakup-a.chance.breakup);
    for (const candidate of candidates) {
      this.attemptedDefenders.add(candidate.id);
      // Rushers may bat a pass down, but cannot intercept it. Applies to blitz assignments too.
      const outcome = resolveCoverage(this.isRusher(candidate.id)?{...candidate.chance,interception:0}:candidate.chance,this.random());
      if (!outcome) continue;
      if(this.settings.penalties){const penalty=passPenalty(this.random());if(penalty){this.callPenalty(penalty,ball.x);return true;}}
      this.deadBall = {...ball};
      this.flight = null;
      if(this.conversionPoints===null)credit(this.box,this.defense[candidate.id]?.athlete,this.defendingTeam.id,outcome==='interception'?{picks:1}:{breakups:1});
      if(this.onDefense){if(outcome==='interception')this.defensivePicks++;else this.defensiveBreakups++;}
      else if(outcome==='interception')this.interceptions++;else this.deflections++;
      if(outcome==='interception'&&this.timed&&!this.overtime&&this.conversionPoints===null){this.beginReturn(candidate.id);return true;}
      this.end(outcome,this.spot);
      return true;
    }
    return false;
  }
  private beginReturn(id:number){
    const r=this.defense[id]!;this.returning={id,start:r.x,elapsed:0};this.selectedDefender=id;this.phase='live';this.deadBall=null;this.catchGrace=0.7;
    this.pullWindow=0;this.pumpFakeTime=0;this.diveTime=0;this.boost=this.defenseBoost=0;this.boostUsed=this.defenseBoostUsed=false;
  }
  returnPull(){if(!this.returning)return false;this.pullWindow=this.flagTiming;return true;}
  private tickReturn(dt:number,movement:Point,defensiveMovement:Point){
    const ret=this.returning!,r=this.defense[ret.id]!;ret.elapsed+=dt;
    this.catchGrace=Math.max(0,this.catchGrace-dt);this.pullWindow=Math.max(0,this.pullWindow-dt);
    this.defenseBoost=Math.max(0,this.defenseBoost-dt);this.boost=Math.max(0,this.boost-dt);
    const human=this.manualDefense, input=human?(this.multiplayer?defensiveMovement:movement):{x:-1,y:r.y<3?.5:r.y>this.field.width-3?-.5:0};
    const mag=Math.max(1,Math.hypot(input.x,input.y)),speed=(this.multiplayer?this.defenseBoost:this.boost)>0?12:9.5;
    const movementSpeed=speed*archetypeMovement(r.athlete)*this.weather.speed*ratingFactor(r.athlete?.speed??80);
    r.x+=input.x/mag*movementSpeed*dt;r.y+=input.y/mag*movementSpeed*dt;r.running=Math.hypot(input.x,input.y)>0;
    for(const p of this.offense){
      if(this.manualOffense&&p.id===this.carrier){const m=Math.max(1,Math.hypot(movement.x,movement.y));p.x+=movement.x/m*10*archetypeMovement(p.athlete)*dt;p.y=clamp(p.y+movement.y/m*10*archetypeMovement(p.athlete)*dt,0,this.field.width);}
      else toward(p,r,8.1*archetypeMovement(p.athlete)*this.weather.speed*ratingFactor(p.athlete?.speed??80),dt);
    }
    this.breakaway(r,ret.start-r.x,this.offense,true);const td=r.x<=0;const pulled=this.catchGrace<=0&&this.offense.some(p=>distance(p,r)<(this.manualOffense&&p.id===this.carrier?(this.pullWindow>0?1.8:0):1.12)*archetypeFlag(p.athlete));
    if(td||pulled||r.y<=0||r.y>=this.field.width||ret.elapsed>=12){
      this.returnYards=Math.max(0,Math.round(ret.start-r.x));this.deadBall={x:clamp(r.x,0,this.field.length),y:clamp(r.y,0,this.field.width)};this.returning=null;this.returnTouchdown=td;
      this.end('interception',this.spot);
      if(td){if(this.onDefense){this.score+=6;this.touchdowns++;}else this.opponentScore+=6;this.announcement='Pick six! He took it all the way!';this.result!.title='PICK SIX!';this.result!.detail=this.returnYards+'-yard interception return · +6 points';}
      else {this.result!.title='Interception returned!';this.result!.detail=this.returnYards+' return yards · Possession changes at the flag spot';}
    }
  }
  private resolvePass() {
    const flight = this.flight!;
    const receiver = this.offense[flight.receiver]!;
    if(this.settings.penalties&&this.defense.some(d=>distance(d,receiver)<2.6)){const penalty=passPenalty(this.random());if(penalty){this.callPenalty(penalty,receiver.x);return;}}
    this.flight = null;

    if (distance(receiver, flight.to) > 1.8*archetypeCatch(this.offense[0]?.athlete)*PASS_TYPES[flight.passType??'touch'].catch*this.weather.catching*ratingFactor(receiver.athlete?.catching??this.attackTeam.ratings.passing,.008)*(!this.manualOffense?Math.max(.85,this.difficulty.cpuAccuracy):1)) { this.deadBall = {...flight.to}; this.end('incomplete', this.spot); return; }
    this.carrier=receiver.id;if(!this.onDefense&&this.conversionPoints===null)this.completions++; this.phase = 'live'; this.catchGrace = 0.65*ratingFactor(receiver.athlete?.catching??this.attackTeam.ratings.passing,.009)+archetypeCatchGrace(receiver.athlete);
    if (receiver.x >= this.field.length) this.end('touchdown', this.field.length);
  }
  private callPenalty(id:PenaltyId,foulSpot=this.spot){
    const p=PENALTIES[id],old=this.spot,down=this.down;
    const offense=p.side==='offense',home=offense?!this.onDefense:this.onDefense;
    if(home)this.homePenalties++;else this.awayPenalties++;
    const enforced=enforcePenalty(id,old,down,this.target,this.field.length,this.field.midfield,foulSpot);
    if(this.flight&&!this.onDefense&&this.conversionPoints===null)this.attempts=Math.max(0,this.attempts-1);
    this.flight=null;this.deadBall=null;
    this.spot=enforced.spot;this.down=enforced.down;this.target=this.conversionPoints!==null?this.field.length:enforced.target;this.secondSeries=this.secondSeries||old>=this.field.midfield||this.spot>=this.field.midfield;
    const conversion=this.conversionPoints!==null;
    if(conversion&&offense&&!this.onDefense&&this.phase==='ready')this.conversionAttempts++;
    if(conversion&&offense&&this.onDefense)this.opponentConversion={attempt:this.conversionPoints!,success:false};
    const driveEnded=conversion?offense:enforced.driveEnded||(this.overtime&&enforced.down>this.maxOffensiveDowns);
    if(conversion&&!offense){this.down=1;if(!this.onDefense&&this.phase!=='ready')this.conversionAttempts=Math.max(0,this.conversionAttempts-1);}
    const team=home?this.homeTeam:this.awayTeam;
    const yards=enforced.yards;
    const detail=team.name+' · '+(yards>=0?'+':'')+yards+' yd · '+(conversion?(offense?'Try unsuccessful':'Replay the try'):offense?(driveEnded?'Loss of down · Turnover':'Loss of down'):'Automatic first down');
    if(this.onDefense&&!conversion)this.opponentPlays.push({down,spot:old,kind:this.play.kind,yards,result:'penalty',penalty:p.label+' · '+(offense?'Offense':'Defense')});
    if(!this.neutral)this.crowd.record((home===this.userIsHome)?-12:12);if(this.phase!=='ready'){this.fatiguePlay();this.timeouts.finishPlay();this.finishHalftimePlay();}
    this.result={title:'FLAG · '+p.label,detail,yards,outcome:'penalty',driveEnded};
    this.phase='result';this.offense.forEach(a=>a.running=false);this.defense.forEach(a=>a.running=false);
  }
  private end(outcome: Exclude<Outcome,'penalty'>, x: number) {
    if(this.conversionPoints===null&&x<=0&&['flag','out','timeout'].includes(outcome))outcome='safety';
    const yards = Math.round(x - this.spot);
    const newSpot = clamp(Math.round(x), 1, this.field.length - 1);
    const failedPass = outcome === 'incomplete' || outcome === 'defended';
    if(this.conversionPoints===null&&outcome!=='punt'){
      const qb=this.offense[0]!.athlete,carrier=this.offense[this.carrier]!.athlete,team=this.attackTeam.id,td=Number(outcome==='touchdown');
      if(this.hasThrown){
        const caught=this.carrier!==0&&!failedPass&&outcome!=='interception';
        credit(this.box,qb,team,{attempts:1,completions:Number(caught),passYards:caught?yards:0,passTD:caught?td:0,thrownPicks:Number(outcome==='interception')});
        if(caught)credit(this.box,carrier,team,{catches:1,recYards:yards,recTD:td});
      }else if(this.play.kind==='run'&&this.carrier!==0)credit(this.box,carrier,team,{rushes:1,rushYards:yards,rushTD:td});
    }
    this.crowdPlay(outcome,yards,newSpot>=this.target&&!failedPass&&outcome!=='interception');
    if(outcome!=='punt'){this.fatiguePlay();this.finishHealth();this.timeouts.finishPlay();this.finishHalftimePlay();}
    if(this.conversionPoints!==null){
      const n=this.conversionPoints, success=outcome==='touchdown';
      if(success){if(this.onDefense)this.opponentScore+=n;else{this.score+=n;this.conversionsMade++;}}
      if(this.onDefense)this.opponentConversion={attempt:n,success};
      this.result={title:success?n+'-point conversion good!':n+'-point conversion stopped!',detail:success?'+'+n+' points':outcome==='interception'?'Intercepted · No extra points':'No extra points',yards,outcome,driveEnded:true};
      this.phase='result';this.offense.forEach(p=>p.running=false);this.defense.forEach(p=>p.running=false);return;
    }
    if(!this.onDefense&&this.play.kind==='run'&&outcome!=='punt')this.rushingYards+=yards;
    if(this.onDefense){
      this.opponentPlays.push({down:this.down,spot:this.spot,kind:outcome==='punt'?'punt':this.play.kind,yards,
        result:outcome==='touchdown'?'touchdown':outcome==='interception'?'interception':outcome==='punt'?'punt':outcome==='defended'?'defended':outcome==='incomplete'?'incomplete':outcome==='safety'?'safety':outcome==='flag'?'flag':outcome==='out'?'out':'timeout'});
    }
    let title: string = ({ flag: 'Flag pulled!', out: 'Out of bounds', incomplete: 'Incomplete pass', defended: 'Pass knocked down!', punt: 'Punt declared!', interception: 'Intercepted!', touchdown: 'Touchdown!', timeout: 'Play over', safety:'Safety!' })[outcome];
    let detail = yards >= 0 ? '+' + yards + ' yards' : yards + ' yards';
    let driveEnded = false;
    if (outcome === 'touchdown') {
      this.announcement='Touchdown! What a play!';
      if(this.onDefense)this.opponentScore+=6;else{this.score+=6;this.touchdowns++;}driveEnded=true;detail='+6 points · Conversion attempt next';
    } else if(outcome==='safety'){
      if(this.onDefense){this.score+=2;this.safeties++;}else{this.opponentScore+=2;this.opponentSafeties++;}driveEnded=true;detail='+2 points to '+this.defendingTeam.name+' · New possession at own 5';
    } else if (outcome === 'interception') {
      driveEnded = true; detail = 'Defender won the passing lane · Possession lost';
    } else if (outcome === 'punt') {
      driveEnded = true; detail = 'No kick · Receiving team starts at its own 5-yard line';

    } else if (newSpot >= this.target && !failedPass) {
      this.secondSeries=this.secondSeries||this.spot>=this.field.midfield||newSpot>=this.field.midfield;this.spot = newSpot; this.target = lineToGain(newSpot,this.field.length); this.down = 1; title += ' — First down!'; detail += ' · '+this.maxOffensiveDowns+' downs to gain ' +(this.target===this.field.length?'the goal line':'20 yards');
    } else {
      if (!failedPass) {this.secondSeries=this.secondSeries||this.spot>=this.field.midfield||newSpot>=this.field.midfield;this.spot = newSpot;}
      else detail = outcome === 'defended' ? 'Defender broke up the throw · No gain' : 'No gain';
      this.down++;
      if (this.down > (this.overtime?this.maxOffensiveDowns:4)) { driveEnded = true; title += ' — Turnover on downs'; }
      else if (this.down === 4 && this.maxOffensiveDowns === 3) detail += ' · Punt required on 4th down';
    }
    if(outcome==='flag'&&!driveEnded)this.runClock(10);
    this.result = { title, detail, yards, outcome, driveEnded };
    this.phase = 'result';
    this.offense.forEach(p => p.running = false); this.defense.forEach(p => p.running = false);
  }
  private cpuMovement():Point{
    const carrier=this.offense[this.carrier]!;
    const nearest=[...this.defense].sort((a,b)=>distance(a,carrier)-distance(b,carrier))[0]!;
    if(this.carrier===0){
      // Slide away from pressure while the QB looks for an open receiver.
      return {x:0,y:distance(nearest,carrier)<5?(carrier.y>=nearest.y?1:-1):0};
    }
    // Advance while steering around the nearest defender ahead of the runner.
    const threat=this.defense.filter(d=>d.x>carrier.x-.5&&d.x<carrier.x+6).sort((a,b)=>distance(a,carrier)-distance(b,carrier))[0];
    const lane=threat&&Math.abs(threat.y-carrier.y)<3 ? (carrier.y>=threat.y?1:-1):0;
    return {x:1,y:carrier.y<2?.6:carrier.y>this.field.width-2?-.6:lane*this.difficulty.cpuAvoidance};
  }
  private chooseCpuPlay(readCoverage=false){
    if(!readCoverage)this.cpuPunt=!this.overtime&&this.conversionPoints===null&&this.down===4&&(this.maxOffensiveDowns===3||(this.target-this.spot>12&&this.random()<.55));
    const canRun=!this.noRunZone;
    let runChance=.4+(this.settings.weather==='rain'||this.settings.weather==='snow'?.12:this.settings.weather==='windy'?.08:0)+(this.cpuOffenseStrategy==='ground'?.18:this.cpuOffenseStrategy==='air'?-.18:0)+(this.awayTeam.ratings.rushing-this.awayTeam.ratings.passing)*.007;
    if(readCoverage){
      if(this.shownDefensePlay.scheme==='zone')runChance+=.18;
      if(this.shownDefensePlay.scheme==='blitz')runChance-=.1;
      if(this.target-this.spot>12)runChance-=.15;
    }
    const useRun=canRun&&this.random()<clamp(runChance,.15,.7);
    const calls=this.attackPlaybook.map((p,i)=>({p,i})).filter(({p})=>p.kind===(useRun?'run':'pass'));this.playIndex=calls[Math.min(calls.length-1,Math.floor(this.random()*calls.length))]!.i;
    this.cpuThrowTime=this.difficulty.cpuThrowMin+this.random()*this.difficulty.cpuThrowRange;
  }
  private turnoverStart(result:PlayResult){
    if(this.conversionPoints!==null||result.outcome==='touchdown')return this.field.start;
    if(result.outcome==='punt'||result.outcome==='safety')return this.field.start;
    if(result.outcome==='interception')return clamp(this.field.length-(this.deadBall?.x??this.spot),1,this.field.length-1);
    return clamp(this.field.length-this.spot,1,this.field.length-1);
  }
  nextPlay(){
    if(this.phase!=='result'||!this.result)return;
    if(this.practice){
      this.resetTactics();this.score=this.opponentScore=0;this.down=1;this.spot=20;this.target=lineToGain(this.spot,this.field.length);this.secondSeries=false;this.conversionPoints=null;
      this.returnTouchdown=false;this.returnYards=0;this.fatigue.restore({});this.injuries={};this.injuryEvents=[];this.phase='ready';this.result=null;this.lineUp();return;
    }
    if(this.returnTouchdown){
      this.returnTouchdown=false;this.possession=this.defendingSide;this.playIndex=0;this.down=1;this.target=this.field.length;this.conversionPoints=null;
      if(this.onDefense){this.opponentStart=this.field.length-5;this.opponentStartScore=this.opponentScore-6;this.opponentPlays=[];this.opponentConversion=undefined;}
      this.result={...this.result,outcome:'touchdown'};this.phase='conversion';
      if(!this.manualOffense)this.chooseConversion(this.mandatoryTwo?2:1);return;
    }
    if(!(this.result.outcome==='touchdown'&&this.conversionPoints===null)&&this.advancePeriod())return;
    if(!this.result.driveEnded){this.preparePlay();return;}
    if(this.result.outcome==='touchdown'&&this.conversionPoints===null){
      this.phase='conversion';
      if(!this.manualOffense){const choice:1|2=this.mandatoryTwo||this.opponentScore+1<this.score&&this.random()<.55?2:1;this.chooseConversion(choice);}
      return;
    }
    const start=this.turnoverStart(this.result);
    if(!this.onDefense){this.startOpponent(start);return;}
    const result=this.conversionPoints!==null?(this.overtimeRound>=3?'try':'touchdown'):this.result.outcome==='safety'?'safety':this.result.outcome==='interception'?'interception':this.result.outcome==='punt'?'punt':'turnover';
    const end=result==='touchdown'?this.field.length:result==='punt'||result==='interception'?Math.round(this.deadBall?.x??this.spot):this.spot;
    this.lastOpponentDrive={start:this.opponentStart,end,points:this.opponentScore-this.opponentStartScore,result,plays:this.opponentPlays,conversion:this.opponentConversion};
    this.nextDriveStart=start;this.opponentDrives++;this.conversionPoints=null;this.phase='opponent';
  }
  private startOpponent(start:number,resume?:OpponentDrive['continuation']){
    start=this.overtime?(this.overtimeRound>=3?this.field.length-10:this.field.length-25):clamp(Math.round(start),1,this.field.length-1);
    this.resetTactics();this.conversionPoints=null;this.possession='away';this.opponentStart=start;this.opponentStartScore=this.opponentScore;
    this.opponentPlays=[];this.opponentConversion=undefined;
    if(this.multiplayer){this.playIndex=0;this.defensivePlayIndex=0;}this.spot=start;this.down=resume?.down??1;this.target=resume?.target??lineToGain(start,this.field.length);this.secondSeries=resume?.secondSeries??start>=this.field.midfield;if(this.overtimeRound>=3){this.conversionPoints=2;this.target=this.field.length;}
    if(!this.multiplayer&&this.defenseMode==='simulate'){
      this.playIndex=0;this.lineUp();
      const profile=possessionProfile(this.settings.stars?starTeam(this.awayTeam.id,this.settings.rosters,this.starOf(this.awayTeam.id)):this.awayTeam,this.settings.stars?starTeam(this.homeTeam.id,this.settings.rosters,this.starOf(this.homeTeam.id)):this.homeTeam,this.difficulty.simulation);
      const traits=archetypePossessionFactor(this.activeRoster(this.awayTeam.id),this.activeRoster(this.homeTeam.id),this.clutchActive);profile.pass*=traits.pass;profile.run*=traits.run;
      profile.pass*=this.attackStrategy.pass/this.defendStrategy.coverage*this.weather.catching;profile.run*=this.attackStrategy.run/this.defendStrategy.flags*this.weather.speed;profile.penalties=this.settings.penalties;profile.noPunt=this.overtime;
      // Conditioning should matter for choosing to simulate defense as well as on-field play.
      if(this.settings.playerCondition){
        const mean=(players:readonly Player[])=>players.reduce((sum,p)=>sum+this.conditionFactor(p.athlete?.id),0)/Math.max(1,players.length);
        const edge=mean(this.offense)/Math.max(.96,mean(this.defense));profile.pass*=edge;profile.run*=edge;
      }
      if(!this.neutral&&this.crowd.powered){const boost=this.awayTeam.id===this.stadiumHome.id?1.06:1/1.06;profile.pass*=boost;profile.run*=boost;}
      const motivation=(i:number)=>{const a=this.timeouts.teams.away,h=this.timeouts.teams.home;const coached=i<this.halftimePlays&&this.halftimePlan!=='offense'?HALFTIME_PLANS[this.halftimePlan].boost:0;return (1+(i<a.plays?a.effect:0)/100)/(1+(i<h.plays?h.effect:0)/100+coached/100);};
      if(this.timed&&!this.overtime)profile.timeBudget=this.gameClock;
      if(resume)profile.continuation=resume;
      profile.playModifier=motivation;
      profile.runPreference=clamp(profile.runPreference+(this.settings.weather==='rain'||this.settings.weather==='snow'?.13:this.settings.weather==='windy'?.10:0)+(this.cpuOffenseStrategy==='ground'?.15:this.cpuOffenseStrategy==='air'?-.15:0),.15,.75);
      const recap:OpponentDrive=this.overtimeRound>=3?{start,end:start,points:0,result:'try',plays:[],conversion:{attempt:2,success:this.random()<Math.min(.9,.38*Math.max(profile.pass,profile.run)*motivation(0))}}:opponentPossession(start,this.field,this.random,profile);
      if(recap.result==='try'&&recap.conversion?.success)recap.points=2;
      if(recap.result==='safety'){this.score+=2;this.safeties++;}
      if(recap.result==='touchdown'){
        const attempt:1|2=this.mandatoryTwo||this.opponentScore+6+1<this.score&&this.random()<.55?2:1;
        const success=this.random()<Math.min(.9,(attempt===1?.55:.38)*(attempt===1?profile.pass:Math.max(profile.pass,profile.run))*motivation(recap.plays.length));
        recap.conversion={attempt,success};if(success)recap.points+=attempt;
      }
      for(const p of recap.plays)if(p.result==='penalty'){if(p.penalty?.endsWith('defense'))this.homePenalties++;else this.awayPenalties++;}
      attributeDrive(this.box,recap,this.activeRoster(this.awayTeam.id),this.activeRoster(this.homeTeam.id),this.awayTeam.id,this.homeTeam.id,this.drive*71+recap.start);
      this.momentum.finishPlay(this.box);
      for(const p of recap.plays){const out=p.result;const delta=out==='touchdown'?26:out==='interception'||out==='safety'?-24:out==='incomplete'||out==='defended'?-6:out==='penalty'?(p.penalty?.endsWith('defense')?8:-8):out==='punt'?-5:p.yards>=12?13:p.yards>=5?8:p.yards>0?3:-8;if(!this.neutral)this.crowd.record(this.awayTeam.id===this.stadiumHome.id?delta:-delta);this.fatiguePlay();if(out!=='punt'){this.timeouts.finishPlay();this.finishHalftimePlay();}}
      if(recap.conversion){this.timeouts.finishPlay();this.finishHalftimePlay();}
      if(this.settings.injuries)for(const play of recap.plays){if(play.result==='punt'||play.result==='penalty')continue;this.injuries=recoverPlay(this.injuries);const players=[...this.activeRoster(this.awayTeam.id).offense,...this.activeRoster(this.homeTeam.id).defense].filter(a=>!a.id.startsWith('emergency-')&&!this.injuries[a.id]);const event=rollInjury(this.random,players,a=>this.activeRoster(this.awayTeam.id).offense.some(p=>p.id===a.id)?this.awayTeam.id:this.homeTeam.id);if(event){this.injuries[event.id]=event;this.injuryEvents.push(event);this.playNotices.push(event.name+' injured · '+event.label);}}
      this.runClock(recap.plays.reduce((n,p)=>n+opponentPlaySeconds(p),0));
      this.lastOpponentDrive=recap;this.opponentScore+=recap.points;if(recap.result!=='period')this.opponentDrives++;
      this.nextDriveStart=recap.result==='touchdown'||recap.result==='punt'||recap.result==='safety'?this.field.start:clamp(this.field.length-recap.end,1,this.field.length-1);
      this.phase='opponent';return;
    }
    this.preparePlay();
  }
  nextDrive(){
    if(this.phase!=='opponent')return;
    if(this.advancePeriod())return;
    if(this.lastOpponentDrive?.result==='period'&&this.lastOpponentDrive.continuation){this.startOpponent(this.lastOpponentDrive.end,this.lastOpponentDrive.continuation);return;}
    if((!this.timed||this.overtime)&&this.drive>=MAX_DRIVES&&this.score!==this.opponentScore){this.phase='finished';return;}
    this.drive++;this.possession='home';this.conversionPoints=null;this.down=1;
    this.spot=this.overtime?(this.overtimeRound>=3?this.field.length-10:this.field.length-25):Math.round(this.nextDriveStart);if(this.overtimeRound>=3){this.conversionPoints=2;this.target=this.field.length;}this.target=lineToGain(this.spot,this.field.length);this.secondSeries=this.spot>=this.field.midfield;
    this.playIndex=0;this.preparePlay();if(!this.timed&&this.drive===3){this.timeouts.halftime();this.fatigue.halftime();this.lineUp();this.halftimeScore={home:this.score,away:this.opponentScore};if(this.settings.coaching)this.phase='strategy';}
  }
  /** A server-owned presentation snapshot; never includes hidden timeout outcomes. */
  onlineSnapshot(){
    const fields={hotRoutes:this.hotRoutes,playActionEnabled:this.playActionEnabled,playActionTime:this.playActionTime,defenseDisguise:this.defenseDisguise,doubleMoveTimes:this.doubleMoveTimes,passType:this.passType,pumpFakeUsed:this.pumpFakeUsed,pumpFakeTime:this.pumpFakeTime,diveUsed:this.diveUsed,diveTime:this.diveTime,halftimePlan:this.halftimePlan,halftimePlays:this.halftimePlays,defenseRead:this.defenseRead,audibleMessage:this.audibleMessage,announcement:this.announcement,quarter:this.quarter,gameClock:this.gameClock,returning:this.returning,returnYards:this.returnYards,returnTouchdown:this.returnTouchdown,offense:this.offense,defense:this.defense,phase:this.phase,playIndex:this.playIndex,spot:this.spot,down:this.down,target:this.target,secondSeries:this.secondSeries,drive:this.drive,score:this.score,opponentScore:this.opponentScore,possession:this.possession,defensivePlayIndex:this.defensivePlayIndex,selectedDefender:this.selectedDefender,defensiveFlags:this.defensiveFlags,defensivePicks:this.defensivePicks,defensiveBreakups:this.defensiveBreakups,conversionsMade:this.conversionsMade,conversionAttempts:this.conversionAttempts,conversionPoints:this.conversionPoints,opponentDrives:this.opponentDrives,lastOpponentDrive:this.lastOpponentDrive,touchdowns:this.touchdowns,plays:this.plays,completions:this.completions,attempts:this.attempts,deflections:this.deflections,interceptions:this.interceptions,rushes:this.rushes,rushingYards:this.rushingYards,punts:this.punts,homePenalties:this.homePenalties,awayPenalties:this.awayPenalties,safeties:this.safeties,opponentSafeties:this.opponentSafeties,deadBall:this.deadBall,carrier:this.carrier,elapsed:this.elapsed,snapElapsed:this.snapElapsed,flight:this.flight,result:this.result,catchGrace:this.catchGrace,boost:this.boost,boostUsed:this.boostUsed,defenseBoost:this.defenseBoost,defenseBoostUsed:this.defenseBoostUsed,hasThrown:this.hasThrown,injuries:this.injuries,injuryEvents:this.injuryEvents,playNotices:this.playNotices,halftimeScore:this.halftimeScore,lineups:this.lineups,offenseStrategy:this.offenseStrategy,defenseStrategy:this.defenseStrategy,cpuOffenseStrategy:this.cpuOffenseStrategy,cpuDefenseStrategy:this.cpuDefenseStrategy};
    return {fields,box:this.box,fatigue:this.fatigue.snapshot(),hot:this.momentum.snapshot(),crowd:{value:this.crowd.value,powered:this.crowd.powered},timeouts:{teams:this.timeouts.teams,pending:this.timeouts.pending?{side:this.timeouts.pending.side,effects:[] as import('./timeouts').Effect[]}:null,last:this.timeouts.last}};
  }
  applyOnlineSnapshot(s:ReturnType<Simulation['onlineSnapshot']>){
    Object.assign(this,s.fields);for(const id of Object.keys(this.box))delete this.box[id];Object.assign(this.box,s.box);
    this.fatigue.restore(s.fatigue);this.momentum.restore(s.hot);Object.assign(this.crowd,s.crowd);Object.assign(this.timeouts,s.timeouts);
  }
  private preparePlay(){
    this.resetTactics();this.result=null;this.phase='ready';
    if(!this.manualOffense)this.chooseCpuPlay();
    else if(this.noRunZone&&this.play.kind==='run')this.playIndex=0;
    this.lineUp();
  }
}
