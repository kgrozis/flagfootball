import { CrowdMomentum } from './team-momentum';
import { Fatigue, swapReserve, FATIGUE_WARNING } from './fatigue';
import { Momentum } from './momentum';
import { availableRoster, recoverPlay, rollInjury, type Injury, type InjuryBook } from './health';
import { credit, attributeDrive, type BoxScore } from './player-stats';
import { WEATHER, exhibitionDate, type WeatherId } from './match-day';
import { PENALTIES, presnapPenalty, passPenalty, runPenalty, enforcePenalty, type PenaltyId } from './penalties';
import { playbookFor } from './playbooks';
import { rosterFor, rosterTeam, type RosterBook, type Roster, type Athlete } from './rosters';
import { OFFENSE_STRATEGIES, DEFENSE_STRATEGIES, type OffenseStrategy, type DefenseStrategy } from './coaching';
import { opponentPossession, isNoRunZone, type OpponentDrive, type OpponentPlay } from './opponent';
import { coverageChance, resolveCoverage, type CoverageChance } from './coverage';
import { difficultyFor, getTeam, ratingFactor, type DifficultyId, type Team } from './teams';
import { possessionProfile } from './season';
import { TimeoutCoach, type Side } from './timeouts';
import { defensiveCall, pursuitTarget, zoneThreat, type PlayRead } from './defense-ai';
import { scrambleTarget } from './receiver-ai';
/** All gameplay coordinates are in yards. Rendering and input are independent. */
export type Point = { x: number; y: number };
export type Phase = 'strategy' | 'ready' | 'live' | 'flight' | 'result' | 'conversion' | 'opponent' | 'finished';
export type Outcome = 'flag' | 'out' | 'incomplete' | 'defended' | 'interception' | 'punt' | 'touchdown' | 'timeout' | 'penalty' | 'safety';
export type Player = Point & { id: number; team: 'home' | 'away'; route: Point[]; waypoint: number; running: boolean; athlete?: Athlete };
export type Play = { name: string; description: string; routes: Point[][]; kind: 'pass' | 'run';
  runner?: number; runnerStartY?: number; };
export const FIELD = { length: 60, width: 28, endzone: 7, midfield: 30, start: 5 };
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
export interface Flight { kind: 'pass'; from: Point; to: Point; receiver: number; elapsed: number; duration: number }
export interface PlayResult { title: string; detail: string; yards: number; outcome: Outcome; driveEnded: boolean }
export interface MatchSettings { home:string; away:string; difficulty:DifficultyId; playoff:boolean; coaching?:boolean; date?:string; weather?:WeatherId; penalties?:boolean; rosters?:RosterBook; venue?:string; injuries?:boolean; injuryBook?:InjuryBook; night?:boolean; homeLabel?:string; awayLabel?:string; multiplayer?:boolean }
const DEFAULT_MATCH:MatchSettings={home:'lake',away:'hawks',difficulty:'pro',playoff:false};
export class Simulation {
  readonly settings:MatchSettings;
  readonly box:BoxScore={};
  readonly homeTeam:Team;
  readonly awayTeam:Team;
  readonly difficulty:ReturnType<typeof difficultyFor>;
  get weather(){return WEATHER[this.settings.weather??'clear'];}
  get date(){return this.settings.date??exhibitionDate();}
  get overtime(){return this.drive>MAX_DRIVES;}
  get overtimeRound(){return Math.max(0,this.drive-MAX_DRIVES);}
  get mandatoryTwo(){return this.overtimeRound>=2;}
  readonly momentum=new Momentum();
  readonly crowd=new CrowdMomentum();
  readonly fatigue=new Fatigue();
  readonly timeouts=new TimeoutCoach();
  private playHistory:PlayRead[]=[];
  private adaptiveDefense=0;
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
  substitute(unit:'offense'|'defense',slot:number,side:Side='home'){
    if(!['ready','strategy'].includes(this.phase)||this.timeouts.pending)return false;
    const roster=this.rosterLineupFor(side),reserve=roster.reserves?.[unit==='offense'?0:1];
    if(!reserve||this.injuries[reserve.id]||this.injuries[roster[unit][slot]?.id??''])return false;
    const next=swapReserve(roster,unit,slot);if(!next)return false;
    this.lineups[side==='home'?this.homeTeam.id:this.awayTeam.id]=next;this.lineUp();return true;
  }
  private power(a:Athlete,team:string){
    const tired=this.timeouts.ratings(this.fatigue.ratings(a),team===this.homeTeam.id?'home':'away');
    if(team!==this.stadiumHome.id||!this.crowd.powered)return tired;
    const hot={...tired};for(const key of ['speed','passing','rushing','catching','coverage','flags'] as const)hot[key]=Math.min(99,hot[key]+6);return hot;
  }
  private crowdPlay(outcome:Outcome,yards:number,first=false){
    const delta=this.conversionPoints!==null?(outcome==='touchdown'?10:-6):outcome==='touchdown'?26:outcome==='interception'||outcome==='safety'?-24:outcome==='penalty'?-9:outcome==='incomplete'||outcome==='defended'?-6:outcome==='punt'?-5:first?16:yards>=12?13:yards>=5?8:yards>0?3:-8;
    this.crowd.record(this.attackTeam.id===this.stadiumHome.id?delta:-delta);
  }
  private fatiguePlay(){
    const active=[...this.offense,...this.defense].flatMap(p=>p.athlete?[p.athlete.id]:[]);
    const book=[this.homeTeam.id,this.awayTeam.id].flatMap(id=>{const r=this.lineups[id]??rosterFor(id,this.settings.rosters);return [...r.offense,...r.defense,...(r.reserves??[])].map(a=>a.id);});
    this.fatigue.complete(active,book,this.elapsed,this.offense[this.carrier]?.athlete?.id);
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
  get offensivePlaybook(){return playbookFor(this.homeTeam.id).offense;}
  get defensivePlaybook(){return playbookFor(this.homeTeam.id).defense;}
  get attackPlaybook(){return playbookFor(this.attackTeam.id).offense;}
  offenseStrategy:OffenseStrategy='balanced';
  defenseStrategy:DefenseStrategy='balanced';
  cpuOffenseStrategy:OffenseStrategy='balanced';
  cpuDefenseStrategy:DefenseStrategy='balanced';
  get attackStrategy(){return OFFENSE_STRATEGIES[this.onDefense?this.cpuOffenseStrategy:this.offenseStrategy];}
  get defendStrategy(){return DEFENSE_STRATEGIES[this.onDefense?this.defenseStrategy:this.cpuDefenseStrategy];}
  get halftime(){return this.drive===3;}
  routeSpeed(p:Player){return 8.8*this.weather.speed*ratingFactor(p.athlete?.speed??this.attackTeam.ratings.speed)* (this.play.kind==='pass'?this.attackStrategy.pass:1);}
  setStrategy(offense:OffenseStrategy,defense:DefenseStrategy){
    if(this.phase!=='strategy'||!OFFENSE_STRATEGIES[offense]||!DEFENSE_STRATEGIES[defense])return false;
    this.offenseStrategy=offense;this.defenseStrategy=defense;return true;
  }
  confirmCoaching(){
    if(this.phase!=='strategy')return false;
    const r=this.awayTeam.ratings;
    this.cpuOffenseStrategy=this.halftime&&this.opponentScore<this.score?'air':r.passing-r.rushing>8?'air':r.rushing-r.passing>8?'ground':'balanced';
    this.cpuDefenseStrategy=this.halftime&&this.opponentScore<this.score?'pressure':r.coverage>87?'ballhawk':r.flags>88?'contain':'balanced';
    this.phase='ready';this.lineUp();return true;
  }
  get flagReach(){const flags=this.manualDefense?this.defense[this.selectedDefender]?.athlete?.flags??this.defendingTeam.ratings.flags:this.activeRoster(this.homeTeam.id).defense[this.selectedDefender]?.flags??this.homeTeam.ratings.flags;return this.difficulty.flagReach*ratingFactor(flags,.005)*(this.manualDefense?this.defendStrategy.flags:DEFENSE_STRATEGIES[this.defenseStrategy].flags);}
  get flagTiming(){return this.difficulty.flagWindow;}

  phase: Phase = 'ready';
  offense: Player[] = [];
  defense: Player[] = [];
  playIndex = 0;
  spot = FIELD.start;
  down = 1;
  target = FIELD.midfield;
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
  private opponentStart = FIELD.start;
  private opponentStartScore = 0;
  private opponentPlays: OpponentPlay[] = [];
  private opponentConversion?: OpponentDrive['conversion'];
  private nextDriveStart = FIELD.start;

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

  constructor(private readonly random: () => number = Math.random, defenseMode: DefenseMode = 'play', settings:Partial<MatchSettings>={}) {
    this.settings={...DEFAULT_MATCH,...settings};
    this.injuries=JSON.parse(JSON.stringify(this.settings.injuryBook??{}));
    this.homeTeam=rosterTeam(this.settings.home,this.settings.rosters);this.awayTeam=rosterTeam(this.settings.away,this.settings.rosters);if(this.settings.homeLabel)this.homeTeam={...this.homeTeam,name:this.settings.homeLabel};if(this.settings.awayLabel)this.awayTeam={...this.awayTeam,name:this.settings.awayLabel};
    this.difficulty=difficultyFor(this.settings.difficulty);
    this.defenseMode=defenseMode; this.lineUp();if(this.settings.coaching)this.phase='strategy';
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
    if(!this.defenseCanAct)return false;
    const next=index??(this.selectedDefender+1)%this.defense.length;
    if(!this.defense[next])return false;
    if(next!==this.selectedDefender){this.selectedDefender=next;this.pullWindow=0;this.contestWindow=0;}
    return true;
  }
  selectDefense(index:number){
    if(!this.manualDefense||this.phase!=='ready'||!playbookFor(this.defendingTeam.id).defense[index]||this.cpuPunt||this.timeouts.pending)return false;
    this.defensivePlayIndex=index;this.lineUp();return true;
  }
  pullFlag(){
    if(!this.manualDefense||this.phase!=='live')return false;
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
    this.conversionPoints=points;
    this.spot=FIELD.length-(points===1?5:10);
    this.target=FIELD.length; this.down=1;this.playIndex=0;
    if(!this.manualOffense)this.chooseCpuPlay();
    this.result=null;this.phase='ready';this.lineUp();return true;
  }
  /** Run restrictions follow the ball spot at the snap, not the runner's location. */
  get noRunZone() { return this.conversionPoints===1 || isNoRunZone(this.spot,FIELD); }
  get maxOffensiveDowns() { return this.target === FIELD.length ? 3 : 4; }
  get canPunt() { return this.phase === 'ready' && !this.overtime && this.conversionPoints===null && this.down === 4; }
  get mustPunt() { return this.canPunt && this.maxOffensiveDowns === 3; }
  private legalPlay(index:number){
    const play=this.attackPlaybook[index];
    return !!play&&!this.mustPunt&&!(this.noRunZone&&play.kind==='run');
  }
  canSelectPlay(index:number){return this.manualOffense&&this.phase==='ready'&&!this.timeouts.pending&&this.legalPlay(index);}
  get canPass() { return this.manualOffense&&this.canThrow; }
  private get canThrow() { return this.phase === 'live' && this.play.kind === 'pass' && this.carrier === 0 && !this.hasThrown && this.offense[0]!.x <= this.spot; }

  get play() { return this.attackPlaybook[this.playIndex]!; }
  get ball(): Point {
    if(!this.flight){
      if(this.phase==='ready'||this.phase==='strategy')return this.offense[CENTER_ID]??this.offense[0]!;
      if(this.snapInProgress){
        const t=this.snapElapsed/.18,qb=this.offense[0]!,runner=this.offense[this.carrier]!;
        if(this.carrier!==0&&t>.65){const u=(t-.65)/.35;return {x:qb.x+(runner.x-qb.x)*u,y:qb.y+(runner.y-qb.y)*u};}
        const u=this.carrier===0?t:t/.65;
        return {x:(this.spot-.15)*(1-u)+qb.x*u,y:14*(1-u)+qb.y*u};
      }
      return this.deadBall ?? this.offense[this.carrier]!;
    }
    const { from, to, duration, elapsed } = this.flight;
    const t = clamp(elapsed / duration, 0, 1);
    return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
  }
  get ballHeight() { return this.flight ? Math.sin(Math.PI * clamp(this.flight.elapsed / this.flight.duration, 0, 1)) * 52 : 13; }
  selectPlay(index: number) {
    if (!this.canSelectPlay(index)) return false;
    this.playIndex = index; this.lineUp(); return true;
  }
  lineUp() {
    this.adaptiveDefense=defensiveCall(this.playHistory,this.cpuDefenseIndex,this.target-this.spot,this.difficulty.id);
    const cpu=this.lineups[this.awayTeam.id]??rosterFor(this.awayTeam.id,this.settings.rosters);
    let rested=cpu;if(!this.multiplayer)for(const [unit,i] of [['offense',0],['defense',1]] as const){
      const reserve=rested.reserves?.[i];if(!reserve||this.injuries[reserve.id])continue;
      const slot=rested[unit].map((a,k)=>({a,k,energy:this.fatigue.get(a.id)})).filter(x=>!this.injuries[x.a.id]&&x.energy<FATIGUE_WARNING&&this.fatigue.get(reserve.id)-x.energy>22).sort((a,b)=>a.energy-b.energy)[0];
      if(slot)rested=swapReserve(rested,unit,slot.k)??rested;
    }if(rested!==cpu)this.lineups[this.awayTeam.id]=rested;
    const make = (id: number, team: Player['team'], x: number, y: number, route: Point[] = []): Player =>
      ({ id, team, x, y, route, waypoint: 0, running: false, athlete:this.momentum.boost((team===this.possession?this.activeRoster(this.attackTeam.id).offense:this.activeRoster(this.defendingTeam.id).defense)[id]) });
    const attack=this.possession, defend=attack==='home'?'away':'home';
    this.offense = [make(0, attack, this.spot - 3.5, 14)];
    [4, 10, 18, 24].forEach((y, i) => this.offense.push(
      make(i + 1, attack, this.spot - (i+1===CENTER_ID?.15:.6), i+1===CENTER_ID?14:y, this.play.routes[i]!.map(p => ({
        x: Math.min(FIELD.length + 5, this.spot + p.x), y: p.y
      })))
    ));
    if (this.play.kind === 'run' && this.play.runner) {
      const rb = this.offense[this.play.runner]!;
      rb.x = this.spot - 3.8; rb.y = this.play.runnerStartY ?? 14;
    }
    const formation=this.activeDefensePlay;
    this.defense = formation.lanes.map((y,i)=>make(i,defend,Math.min(FIELD.length+3,this.spot+formation.offsets[i]!),y));
    // Keep the pre-snap defenders distinct if multiple deep positions are clipped by the end zone.
    this.pullWindow=0;this.contestWindow=0;
    this.carrier = 0; this.elapsed = 0; this.snapElapsed=0; this.flight = null; this.catchGrace = 0;
    this.boost = 0; this.boostUsed = false;this.defenseBoost=0;this.defenseBoostUsed=false; this.guardChecked=false; this.hasThrown = false; this.deadBall = null; this.contests.clear(); this.attemptedDefenders.clear();
  }
  snap() {
    if (this.phase !== 'ready'||this.timeouts.pending) return false;
    if (this.mustPunt || this.opponentWillPunt || !this.legalPlay(this.playIndex)) return false;
    // On harder levels the opponent calls its play after reading your coverage.
    if(!this.manualOffense&&this.difficulty.strategic){this.chooseCpuPlay(true);this.lineUp();}
    if(this.settings.penalties){const penalty=presnapPenalty(this.random());if(penalty){this.callPenalty(penalty);return true;}}
    if(!this.manualDefense){this.playHistory.push({kind:this.play.kind,index:this.playIndex});if(this.playHistory.length>6)this.playHistory.shift();}
    this.phase='live';this.result=null;if(!this.onDefense&&this.conversionPoints===null)this.plays++;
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
    else if(this.onDefense){if(this.phase==='flight')this.contest();else this.pullFlag();}
    else this.juke();
    return this;
  }
  onlineBoost(side:Side){
    if(!this.multiplayer)return;
    if(side===this.possession){if(this.phase==='live'&&!this.boostUsed){this.boost=.48;this.boostUsed=true;}}
    else if((this.phase==='live'||this.phase==='flight')&&!this.defenseBoostUsed){this.defenseBoost=.8;this.defenseBoostUsed=true;}
  }
  juke() {
    if ((this.phase === 'live'||(this.onDefense&&this.phase==='flight')) && !this.boostUsed) { this.boost = this.onDefense?.8:.48; this.boostUsed = true; }
  }
  punt() {
    if (!this.canPunt||this.timeouts.pending|| (!this.manualOffense&&!this.opponentWillPunt)) return false;
    // A flag-football punt is a declared change of possession, not a kick.
    if(!this.onDefense){this.plays++;this.punts++;}
    this.end('punt',this.spot);
    return true;
  }
  pass(receiver: number) {
    if(!this.canPass)return false;return this.throwPass(receiver);
  }
  private extendReceiverRoute(p:Player){
    if(p.id===0||p.waypoint<p.route.length)return;
    const target=scrambleTarget(p,this.defense,this.offense.filter(a=>a!==p&&a.id!==0),this.spot);
    p.route=[...p.route,target];p.waypoint=p.route.length-1;
  }
  private throwPass(receiver:number){
    const target = this.offense[receiver];
    const qb = this.offense[0]!;
    if (!this.canThrow || receiver < 1 || !target) return false;
    if(this.phase==='live'&&this.carrier===0)this.extendReceiverRoute(target);
    // Predict the target's position by walking the same route as the live receiver.
    const duration = clamp(distance(qb, target) / (24*this.weather.pass*ratingFactor(qb.athlete?.passing??this.attackTeam.ratings.passing,.004)*this.attackStrategy.pass) + 0.24, 0.4, 1.35);
    const prediction: Player = { ...target };
    for (let t = 0; t < duration; t += 1 / 120) advanceRoute(prediction, Math.min(1 / 120, duration - t),this.routeSpeed(prediction));
    // A pass-only zone requires a forward pass that reaches the line of scrimmage.
    if (this.noRunZone && prediction.x < this.spot) return false;
    // Lower-rated CPU passers and Rookie QB behavior sometimes miss the intended lane.
    const accuracy=this.difficulty.cpuAccuracy*ratingFactor(qb.athlete?.passing??this.attackTeam.ratings.passing,.009)*this.attackStrategy.pass;
    if(!this.manualOffense&&accuracy<1&&this.random()>accuracy){
      prediction.y=clamp(prediction.y+(prediction.y<FIELD.width/2?2.7:-2.7),0,FIELD.width);
    }
    if(this.weather.wind)prediction.y=clamp(prediction.y+this.weather.wind*duration,0,FIELD.width);
    this.flight = { kind: 'pass', from: { x: qb.x, y: qb.y }, to: { x: prediction.x, y: prediction.y }, receiver, elapsed: 0, duration };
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
    this.elapsed += dt;this.snapElapsed+=dt;
    this.catchGrace = Math.max(0, this.catchGrace - dt);
    this.boost = Math.max(0, this.boost - dt);this.defenseBoost=Math.max(0,this.defenseBoost-dt);
    this.pullWindow=Math.max(0,this.pullWindow-dt);
    this.contestWindow=Math.max(0,this.contestWindow-dt);
    const carrier = this.offense[this.carrier]!;const previousCarrier={x:carrier.x,y:carrier.y};
    for (const p of this.offense) {
      if (p.id === 0 || (this.phase === 'live' && p.id === this.carrier)) continue;
      if(this.phase==='live'&&this.play.kind==='pass'&&this.carrier===0)this.extendReceiverRoute(p);
      advanceRoute(p, dt,this.routeSpeed(p));
    }
    if (this.phase === 'live') {
      const input=this.manualOffense?movement:this.cpuMovement();
      const magnitude = Math.hypot(input.x,input.y);
      const baseSpeed = this.manualOffense&&this.boost>0 ? 12.8 : this.carrier===0 ? 7.7 : !this.manualOffense ? 8.7 : 9.8;
      const speed=baseSpeed*this.weather.speed*ratingFactor(carrier.athlete?.speed??this.attackTeam.ratings.speed)*(this.carrier!==0&&this.play.kind==='run'?ratingFactor(carrier.athlete?.rushing??this.attackTeam.ratings.rushing,.004)*this.attackStrategy.run:1);
      if (magnitude > 0) {
        carrier.x = clamp(carrier.x + input.x / Math.max(1, magnitude) * speed * dt, -FIELD.endzone, this.carrier === 0 ? this.spot : FIELD.length + FIELD.endzone);
        carrier.y += input.y / Math.max(1, magnitude) * speed * dt;
        carrier.running = true;
      } else carrier.running = false;
    }
    // Enforce the QB rule even if an external controller supplies an invalid position.
    if (this.phase === 'live' && this.carrier === 0) carrier.x = Math.min(this.spot, carrier.x);
    for (const d of this.defense) {
      if(this.manualDefense&&d.id===this.selectedDefender){
        const input=this.multiplayer?defensiveMovement:movement,magnitude=Math.hypot(input.x,input.y);
        const speed=((this.multiplayer?this.defenseBoost:this.boost)>0?12.4:9.3)*this.weather.speed*ratingFactor(d.athlete?.speed??this.defendingTeam.ratings.speed)*(d.id===0&&this.carrier===0&&this.phase==='live'?this.defendStrategy.rush:1);
        if(magnitude>0){d.x=clamp(d.x+input.x/Math.max(1,magnitude)*speed*dt,-FIELD.endzone,FIELD.length+FIELD.endzone);d.y=clamp(d.y+input.y/Math.max(1,magnitude)*speed*dt,0,FIELD.width);d.running=true;}
        else d.running=false;
        continue;
      }
      let aim: Point;
      let speed: number;
      if (this.phase === 'flight') {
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
        aim = pursuitTarget(carrier,previousCarrier,d,dt,this.difficulty.id,this.carrier!==0); speed = this.play.kind === "run" ? 7.1 : 8.0;
      } else if (d.id === 0 || (this.activeDefenseIndex===2&&d.id===1)) {
        aim = this.elapsed < (this.manualDefense?.7:.7+this.difficulty.reaction-.22) ? { x: this.spot + 6, y: 14 } : carrier;
        speed = 7.8;
      } else {
        const receiver = this.offense[d.id]!;
        if(this.activeDefenseIndex===1){
          const lane=this.activeDefensePlay.lanes[d.id]!,depth=this.activeDefensePlay.offsets[d.id]!;
          const threat=zoneThreat(this.offense.slice(1),lane,this.spot+depth)??receiver;
          aim={x:Math.min(FIELD.length+4,Math.max(this.spot+depth,threat.x+1.6)),y:clamp(threat.y,lane-5,lane+5)};
        }else aim = { x: Math.min(FIELD.length + 5, receiver.x + 2.1), y: receiver.y };
        speed = 6.9;
      }
      toward(d, aim, speed*this.weather.speed*ratingFactor(d.athlete?.speed??this.defendingTeam.ratings.speed)*(this.carrier===0&&d.id===0&&this.phase==='live'?this.defendStrategy.rush:1)*(this.manualDefense?1:this.difficulty.pressure), dt);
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
    if (carrier.y < 0 || carrier.y > FIELD.width) { carrier.y = clamp(carrier.y, 0, FIELD.width); this.end('out', carrier.x); return; }
    if (carrier.x >= FIELD.length) { this.end('touchdown', FIELD.length); return; }
    if (this.elapsed >= 15) { this.end('timeout', carrier.x); return; }
    if(this.settings.penalties&&this.manualOffense&&this.carrier!==0&&this.boost>0&&!this.guardChecked&&this.defense.some(d=>distance(d,carrier)<2.2)){
      this.guardChecked=true;if(runPenalty(this.random(),true)){this.callPenalty('flag-guarding',carrier.x);return;}
    }
    if(this.catchGrace===0&&(!this.manualOffense||this.boost===0)){
      const puller=this.defense.find(d=>this.manualDefense&&d.id===this.selectedDefender ? this.pullWindow>0&&distance(d,carrier)<this.flagReach : distance(d,carrier)<(this.manualDefense?1.05:this.difficulty.cpuFlagReach)*ratingFactor(d.athlete?.flags??this.defendingTeam.ratings.flags,.004)*this.defendStrategy.flags);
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
      const current = coverageChance(f.from, f.to, ball, defender, receiver, progress);
      const factor=ratingFactor(defender.athlete?.coverage??this.defendingTeam.ratings.coverage,.008)*this.defendStrategy.coverage*(this.manualDefense?1:this.difficulty.coverage);
      current.breakup=Math.min(.87,current.breakup*factor);
      current.interception=Math.min(current.breakup,current.interception*factor);
      if(manual){current.breakup=Math.min(.92,current.breakup*1.55);current.interception=Math.min(current.breakup,current.interception*1.55);}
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
      const outcome = resolveCoverage(candidate.chance,this.random());
      if (!outcome) continue;
      if(this.settings.penalties){const penalty=passPenalty(this.random());if(penalty){this.callPenalty(penalty,ball.x);return true;}}
      this.deadBall = {...ball};
      this.flight = null;
      if(this.conversionPoints===null)credit(this.box,this.defense[candidate.id]?.athlete,this.defendingTeam.id,outcome==='interception'?{picks:1}:{breakups:1});
      if(this.onDefense){if(outcome==='interception')this.defensivePicks++;else this.defensiveBreakups++;}
      else if(outcome==='interception')this.interceptions++;else this.deflections++;
      this.end(outcome,this.spot);
      return true;
    }
    return false;
  }
  private resolvePass() {
    const flight = this.flight!;
    const receiver = this.offense[flight.receiver]!;
    if(this.settings.penalties&&this.defense.some(d=>distance(d,receiver)<2.6)){const penalty=passPenalty(this.random());if(penalty){this.callPenalty(penalty,receiver.x);return;}}
    this.flight = null;

    if (distance(receiver, flight.to) > 1.8*this.weather.catching*ratingFactor(receiver.athlete?.catching??this.attackTeam.ratings.passing,.008)*(!this.manualOffense?Math.max(.85,this.difficulty.cpuAccuracy):1)) { this.deadBall = {...flight.to}; this.end('incomplete', this.spot); return; }
    this.carrier=receiver.id;if(!this.onDefense&&this.conversionPoints===null)this.completions++; this.phase = 'live'; this.catchGrace = 0.65*ratingFactor(receiver.athlete?.catching??this.attackTeam.ratings.passing,.009);
    if (receiver.x >= FIELD.length) this.end('touchdown', FIELD.length);
  }
  private callPenalty(id:PenaltyId,foulSpot=this.spot){
    const p=PENALTIES[id],old=this.spot,down=this.down;
    const offense=p.side==='offense',home=offense?!this.onDefense:this.onDefense;
    if(home)this.homePenalties++;else this.awayPenalties++;
    const enforced=enforcePenalty(id,old,down,this.target,FIELD.length,FIELD.midfield,foulSpot);
    if(this.flight&&!this.onDefense&&this.conversionPoints===null)this.attempts=Math.max(0,this.attempts-1);
    this.flight=null;this.deadBall=null;
    this.spot=enforced.spot;this.down=enforced.down;this.target=enforced.target;
    const conversion=this.conversionPoints!==null;
    if(conversion&&offense&&!this.onDefense&&this.phase==='ready')this.conversionAttempts++;
    if(conversion&&offense&&this.onDefense)this.opponentConversion={attempt:this.conversionPoints!,success:false};
    const driveEnded=conversion?offense:enforced.driveEnded||(this.overtime&&enforced.down>this.maxOffensiveDowns);
    if(conversion&&!offense){this.down=1;if(!this.onDefense&&this.phase!=='ready')this.conversionAttempts=Math.max(0,this.conversionAttempts-1);}
    const team=home?this.homeTeam:this.awayTeam;
    const yards=enforced.yards;
    const detail=team.name+' · '+(yards>=0?'+':'')+yards+' yd · '+(conversion?(offense?'Try unsuccessful':'Replay the try'):offense?(driveEnded?'Loss of down · Turnover':'Loss of down'):'Automatic first down');
    if(this.onDefense&&!conversion)this.opponentPlays.push({down,spot:old,kind:this.play.kind,yards,result:'penalty',penalty:p.label+' · '+(offense?'Offense':'Defense')});
    this.crowd.record((home===this.userIsHome)?-12:12);if(this.phase!=='ready'){this.fatiguePlay();this.timeouts.finishPlay();}
    this.result={title:'FLAG · '+p.label,detail,yards,outcome:'penalty',driveEnded};
    this.phase='result';this.offense.forEach(a=>a.running=false);this.defense.forEach(a=>a.running=false);
  }
  private end(outcome: Exclude<Outcome,'penalty'>, x: number) {
    if(this.conversionPoints===null&&x<=0&&['flag','out','timeout'].includes(outcome))outcome='safety';
    const yards = Math.round(x - this.spot);
    const newSpot = clamp(Math.round(x), 1, FIELD.length - 1);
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
    if(outcome!=='punt'){this.fatiguePlay();this.finishHealth();this.timeouts.finishPlay();}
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
      if(this.onDefense)this.opponentScore+=6;else{this.score+=6;this.touchdowns++;}driveEnded=true;detail='+6 points · Conversion attempt next';
    } else if(outcome==='safety'){
      if(this.onDefense){this.score+=2;this.safeties++;}else{this.opponentScore+=2;this.opponentSafeties++;}driveEnded=true;detail='+2 points to '+this.defendingTeam.name+' · New possession at own 5';
    } else if (outcome === 'interception') {
      driveEnded = true; detail = 'Defender won the passing lane · Possession lost';
    } else if (outcome === 'punt') {
      driveEnded = true; detail = 'No kick · Receiving team starts at its own 5-yard line';

    } else if (newSpot >= this.target && !failedPass) {
      this.spot = newSpot; this.target = FIELD.length; this.down = 1; title += ' — First down!'; detail += ' · Three downs to score';
    } else {
      if (!failedPass) this.spot = newSpot;
      else detail = outcome === 'defended' ? 'Defender broke up the throw · No gain' : 'No gain';
      this.down++;
      if (this.down > (this.overtime?this.maxOffensiveDowns:4)) { driveEnded = true; title += ' — Turnover on downs'; }
      else if (this.down === 4 && this.maxOffensiveDowns === 3) detail += ' · Punt required on 4th down';
    }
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
    return {x:1,y:carrier.y<2?.6:carrier.y>FIELD.width-2?-.6:lane*this.difficulty.cpuAvoidance};
  }
  private chooseCpuPlay(readCoverage=false){
    if(!readCoverage)this.cpuPunt=!this.overtime&&this.conversionPoints===null&&this.down===4&&(this.target===FIELD.length||(this.target-this.spot>12&&this.random()<.55));
    const canRun=!this.noRunZone;
    let runChance=.4+(this.cpuOffenseStrategy==='ground'?.18:this.cpuOffenseStrategy==='air'?-.18:0)+(this.awayTeam.ratings.rushing-this.awayTeam.ratings.passing)*.007;
    if(readCoverage){
      if(this.defensivePlayIndex===1)runChance+=.18;
      if(this.defensivePlayIndex===2)runChance-=.1;
      if(this.target-this.spot>12)runChance-=.15;
    }
    const useRun=canRun&&this.random()<clamp(runChance,.15,.7);
    this.playIndex=(useRun?3:0)+Math.min(2,Math.floor(this.random()*3));
    this.cpuThrowTime=this.difficulty.cpuThrowMin+this.random()*this.difficulty.cpuThrowRange;
  }
  private turnoverStart(result:PlayResult){
    if(this.conversionPoints!==null||result.outcome==='touchdown')return FIELD.start;
    if(result.outcome==='punt'||result.outcome==='safety')return FIELD.start;
    if(result.outcome==='interception')return clamp(FIELD.length-(this.deadBall?.x??this.spot),1,FIELD.length-1);
    return clamp(FIELD.length-this.spot,1,FIELD.length-1);
  }
  nextPlay(){
    if(this.phase!=='result'||!this.result)return;
    if(!this.result.driveEnded){this.preparePlay();return;}
    if(this.result.outcome==='touchdown'&&this.conversionPoints===null){
      this.phase='conversion';
      if(!this.manualOffense){const choice:1|2=this.mandatoryTwo||this.opponentScore+1<this.score&&this.random()<.55?2:1;this.chooseConversion(choice);}
      return;
    }
    const start=this.turnoverStart(this.result);
    if(!this.onDefense){this.startOpponent(start);return;}
    const result=this.conversionPoints!==null?(this.overtimeRound>=3?'try':'touchdown'):this.result.outcome==='safety'?'safety':this.result.outcome==='interception'?'interception':this.result.outcome==='punt'?'punt':'turnover';
    const end=result==='touchdown'?FIELD.length:result==='punt'||result==='interception'?Math.round(this.deadBall?.x??this.spot):this.spot;
    this.lastOpponentDrive={start:this.opponentStart,end,points:this.opponentScore-this.opponentStartScore,result,plays:this.opponentPlays,conversion:this.opponentConversion};
    this.nextDriveStart=start;this.opponentDrives++;this.conversionPoints=null;this.phase='opponent';
  }
  private startOpponent(start:number){
    start=this.overtime?(this.overtimeRound>=3?FIELD.length-10:FIELD.length-25):clamp(Math.round(start),1,FIELD.length-1);
    this.conversionPoints=null;this.possession='away';this.opponentStart=start;this.opponentStartScore=this.opponentScore;
    this.opponentPlays=[];this.opponentConversion=undefined;
    if(this.multiplayer){this.playIndex=0;this.defensivePlayIndex=0;}this.spot=start;this.down=1;this.target=start>=FIELD.midfield?FIELD.length:FIELD.midfield;if(this.overtimeRound>=3)this.conversionPoints=2;
    if(!this.multiplayer&&this.defenseMode==='simulate'){
      this.playIndex=0;this.lineUp();
      const profile=possessionProfile(this.awayTeam,this.homeTeam,this.difficulty.simulation);
      profile.pass*=this.attackStrategy.pass/this.defendStrategy.coverage*this.weather.catching;profile.run*=this.attackStrategy.run/this.defendStrategy.flags*this.weather.speed;profile.penalties=this.settings.penalties;profile.noPunt=this.overtime;
      if(this.crowd.powered){const boost=this.awayTeam.id===this.stadiumHome.id?1.06:1/1.06;profile.pass*=boost;profile.run*=boost;}
      const motivation=(i:number)=>{const a=this.timeouts.teams.away,h=this.timeouts.teams.home;return (1+(i<a.plays?a.effect:0)/100)/(1+(i<h.plays?h.effect:0)/100);};
      profile.playModifier=motivation;
      profile.runPreference=clamp(profile.runPreference+(this.cpuOffenseStrategy==='ground'?.15:this.cpuOffenseStrategy==='air'?-.15:0),.15,.75);
      const recap:OpponentDrive=this.overtimeRound>=3?{start,end:start,points:0,result:'try',plays:[],conversion:{attempt:2,success:this.random()<Math.min(.9,.38*Math.max(profile.pass,profile.run)*motivation(0))}}:opponentPossession(start,FIELD,this.random,profile);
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
      for(const p of recap.plays){const out=p.result;const delta=out==='touchdown'?26:out==='interception'||out==='safety'?-24:out==='incomplete'||out==='defended'?-6:out==='penalty'?(p.penalty?.endsWith('defense')?8:-8):out==='punt'?-5:p.yards>=12?13:p.yards>=5?8:p.yards>0?3:-8;this.crowd.record(this.awayTeam.id===this.stadiumHome.id?delta:-delta);this.fatiguePlay();if(out!=='punt')this.timeouts.finishPlay();}
      if(recap.conversion)this.timeouts.finishPlay();
      if(this.settings.injuries)for(const play of recap.plays){if(play.result==='punt'||play.result==='penalty')continue;this.injuries=recoverPlay(this.injuries);const players=[...this.activeRoster(this.awayTeam.id).offense,...this.activeRoster(this.homeTeam.id).defense].filter(a=>!a.id.startsWith('emergency-')&&!this.injuries[a.id]);const event=rollInjury(this.random,players,a=>this.activeRoster(this.awayTeam.id).offense.some(p=>p.id===a.id)?this.awayTeam.id:this.homeTeam.id);if(event){this.injuries[event.id]=event;this.injuryEvents.push(event);this.playNotices.push(event.name+' injured · '+event.label);}}
      this.lastOpponentDrive=recap;this.opponentScore+=recap.points;this.opponentDrives++;
      this.nextDriveStart=recap.result==='touchdown'||recap.result==='punt'||recap.result==='safety'?FIELD.start:clamp(FIELD.length-recap.end,1,FIELD.length-1);
      this.phase='opponent';return;
    }
    this.preparePlay();
  }
  nextDrive(){
    if(this.phase!=='opponent')return;
    if(this.drive>=MAX_DRIVES&&this.score!==this.opponentScore){this.phase='finished';return;}
    this.drive++;this.possession='home';this.conversionPoints=null;this.down=1;
    this.spot=this.overtime?(this.overtimeRound>=3?FIELD.length-10:FIELD.length-25):Math.round(this.nextDriveStart);if(this.overtimeRound>=3)this.conversionPoints=2;this.target=this.spot>=FIELD.midfield?FIELD.length:FIELD.midfield;
    this.playIndex=0;this.preparePlay();if(this.drive===3){this.timeouts.halftime();this.fatigue.halftime();this.lineUp();this.halftimeScore={home:this.score,away:this.opponentScore};if(this.settings.coaching)this.phase='strategy';}
  }
  /** A server-owned presentation snapshot; never includes hidden timeout outcomes. */
  onlineSnapshot(){
    const fields={offense:this.offense,defense:this.defense,phase:this.phase,playIndex:this.playIndex,spot:this.spot,down:this.down,target:this.target,drive:this.drive,score:this.score,opponentScore:this.opponentScore,possession:this.possession,defensivePlayIndex:this.defensivePlayIndex,selectedDefender:this.selectedDefender,defensiveFlags:this.defensiveFlags,defensivePicks:this.defensivePicks,defensiveBreakups:this.defensiveBreakups,conversionsMade:this.conversionsMade,conversionAttempts:this.conversionAttempts,conversionPoints:this.conversionPoints,opponentDrives:this.opponentDrives,lastOpponentDrive:this.lastOpponentDrive,touchdowns:this.touchdowns,plays:this.plays,completions:this.completions,attempts:this.attempts,deflections:this.deflections,interceptions:this.interceptions,rushes:this.rushes,rushingYards:this.rushingYards,punts:this.punts,homePenalties:this.homePenalties,awayPenalties:this.awayPenalties,safeties:this.safeties,opponentSafeties:this.opponentSafeties,deadBall:this.deadBall,carrier:this.carrier,elapsed:this.elapsed,snapElapsed:this.snapElapsed,flight:this.flight,result:this.result,catchGrace:this.catchGrace,boost:this.boost,boostUsed:this.boostUsed,defenseBoost:this.defenseBoost,defenseBoostUsed:this.defenseBoostUsed,hasThrown:this.hasThrown,injuries:this.injuries,injuryEvents:this.injuryEvents,playNotices:this.playNotices,halftimeScore:this.halftimeScore,lineups:this.lineups,offenseStrategy:this.offenseStrategy,defenseStrategy:this.defenseStrategy,cpuOffenseStrategy:this.cpuOffenseStrategy,cpuDefenseStrategy:this.cpuDefenseStrategy};
    return {fields,box:this.box,fatigue:this.fatigue.snapshot(),hot:this.momentum.snapshot(),crowd:{value:this.crowd.value,powered:this.crowd.powered},timeouts:{teams:this.timeouts.teams,pending:this.timeouts.pending?{side:this.timeouts.pending.side,effects:[] as import('./timeouts').Effect[]}:null,last:this.timeouts.last}};
  }
  applyOnlineSnapshot(s:ReturnType<Simulation['onlineSnapshot']>){
    Object.assign(this,s.fields);for(const id of Object.keys(this.box))delete this.box[id];Object.assign(this.box,s.box);
    this.fatigue.restore(s.fatigue);this.momentum.restore(s.hot);Object.assign(this.crowd,s.crowd);Object.assign(this.timeouts,s.timeouts);
  }
  private preparePlay(){
    this.result=null;this.phase='ready';
    if(!this.manualOffense)this.chooseCpuPlay();
    else if(this.noRunZone&&this.play.kind==='run')this.playIndex=0;
    this.lineUp();
  }
}
