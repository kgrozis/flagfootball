import { opponentPossession, isNoRunZone, type OpponentDrive, type OpponentPlay } from './opponent';
import { coverageChance, resolveCoverage, type CoverageChance } from './coverage';
import { difficultyFor, getTeam, ratingFactor, type DifficultyId, type Team } from './teams';
import { possessionProfile } from './season';
/** All gameplay coordinates are in yards. Rendering and input are independent. */
export type Point = { x: number; y: number };
export type Phase = 'ready' | 'live' | 'flight' | 'punt' | 'result' | 'conversion' | 'opponent' | 'finished';
export type Outcome = 'flag' | 'out' | 'incomplete' | 'defended' | 'interception' | 'punt' | 'touchdown' | 'timeout';
export type Player = Point & { id: number; team: 'home' | 'away'; route: Point[]; waypoint: number; running: boolean };
export type Play = { name: string; description: string; routes: Point[][]; kind: 'pass' | 'run';
  runner?: number; runnerStartY?: number; };
export const FIELD = { length: 60, width: 28, endzone: 7, midfield: 30, start: 5 };
export const MAX_DRIVES = 5;
export const DEFENSIVE_PLAYS = [
  { name:'Man Coverage', description:'Match receivers; rush the quarterback', offsets:[6,8,11,8,11], lanes:[14,4,10,18,24] },
  { name:'Cover Two', description:'Two deep defenders protect the end zone', offsets:[6,6,14,14,6], lanes:[14,5,7,21,23] },
  { name:'Blitz', description:'Extra pressure with three in coverage', offsets:[5,5,10,10,10], lanes:[12,17,4,14,24] }
] as const;
export type DefenseMode = 'play'|'simulate';
export const PLAYS: Play[] = [
  { name: 'Crossfire', kind: 'pass', description: 'Quick crossing routes', routes: [
    [{ x: 8, y: 4 }, { x: 17, y: 19 }], [{ x: 6, y: 10 }, { x: 15, y: 4 }],
    [{ x: 8, y: 18 }, { x: 18, y: 24 }], [{ x: 5, y: 24 }, { x: 14, y: 12 }],
  ] },
  { name: 'Sideline Flood', kind: 'pass', description: 'Stretch the defense wide', routes: [
    [{ x: 10, y: 4 }, { x: 24, y: 4 }], [{ x: 5, y: 10 }, { x: 10, y: 3 }],
    [{ x: 13, y: 18 }, { x: 20, y: 10 }], [{ x: 5, y: 24 }, { x: 12, y: 25 }],
  ] },
  { name: 'Jet Stream', kind: 'pass', description: 'Attack deep and underneath', routes: [
    [{ x: 24, y: 4 }], [{ x: 18, y: 10 }, { x: 23, y: 14 }],
    [{ x: 5, y: 18 }, { x: 10, y: 22 }], [{ x: 23, y: 24 }],
  ] },
  { name: 'Inside Handoff', kind: 'run', runner: 2, runnerStartY: 11.8, description: 'Handoff up the middle', routes: [
    [{x:10,y:3},{x:18,y:5}], [{x:7,y:14},{x:18,y:14}],
    [{x:9,y:18},{x:16,y:24}], [{x:12,y:24}],
  ] },
  { name: 'Left Sweep', kind: 'run', runner: 2, runnerStartY: 8.5, description: 'Race around the upper edge', routes: [
    [{x:7,y:5},{x:17,y:10}], [{x:2,y:3},{x:16,y:3}],
    [{x:9,y:18},{x:16,y:20}], [{x:12,y:24}],
  ] },
  { name: 'Right Sweep', kind: 'run', runner: 3, runnerStartY: 19.5, description: 'Race around the lower edge', routes: [
    [{x:12,y:4}], [{x:8,y:10},{x:16,y:5}],
    [{x:2,y:25},{x:16,y:25}], [{x:7,y:23},{x:17,y:18}],
  ] },
];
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
export interface Flight { kind: 'pass' | 'punt'; from: Point; to: Point; receiver: number; elapsed: number; duration: number }
export interface PlayResult { title: string; detail: string; yards: number; outcome: Outcome; driveEnded: boolean }
export interface MatchSettings { home:string; away:string; difficulty:DifficultyId; playoff:boolean }
const DEFAULT_MATCH:MatchSettings={home:'lake',away:'hawks',difficulty:'pro',playoff:false};
export class Simulation {
  readonly settings:MatchSettings;
  readonly homeTeam:Team;
  readonly awayTeam:Team;
  readonly difficulty:ReturnType<typeof difficultyFor>;
  get overtime(){return this.drive>MAX_DRIVES;}
  get attackTeam(){return this.onDefense?this.awayTeam:this.homeTeam;}
  get defendingTeam(){return this.onDefense?this.homeTeam:this.awayTeam;}
  get routeSpeed(){return 8.8*ratingFactor(this.attackTeam.ratings.speed);}
  get flagReach(){return this.difficulty.flagReach*ratingFactor(this.homeTeam.ratings.flags,.005);}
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
  puntYards = 0;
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
    this.homeTeam=getTeam(this.settings.home);this.awayTeam=getTeam(this.settings.away);
    this.difficulty=difficultyFor(this.settings.difficulty);
    this.defenseMode=defenseMode; this.lineUp();
  }
  get onDefense(){return this.possession==='away';}
  get controlledPlayer(){return this.onDefense?this.defense[this.selectedDefender]!:this.offense[this.carrier]!;}
  get defensivePlay(){return DEFENSIVE_PLAYS[this.defensivePlayIndex]!;}
  get defenseCanAct(){return this.onDefense&&(this.phase==='ready'||this.phase==='live'||this.phase==='flight');}
  setDefenseMode(mode:DefenseMode){if(!this.onDefense&&this.phase==='ready')this.defenseMode=mode;}
  switchDefender(index?:number){
    if(!this.defenseCanAct)return false;
    const next=index??(this.selectedDefender+1)%this.defense.length;
    if(!this.defense[next])return false;
    if(next!==this.selectedDefender){this.selectedDefender=next;this.pullWindow=0;this.contestWindow=0;}
    return true;
  }
  selectDefense(index:number){
    if(!this.onDefense||this.phase!=='ready'||!DEFENSIVE_PLAYS[index]||this.cpuPunt)return false;
    this.defensivePlayIndex=index;this.lineUp();return true;
  }
  pullFlag(){
    if(!this.onDefense||this.phase!=='live')return false;
    this.pullWindow=this.flagTiming; return true;
  }
  contest(){
    if(!this.onDefense||this.phase!=='flight')return false;
    this.contestWindow=this.difficulty.contestWindow; return true;
  }
  get canManualPunt(){return this.canPunt&&!this.onDefense;}
  get opponentWillPunt(){return this.onDefense&&this.cpuPunt;}
  chooseConversion(points:1|2){
    if(this.phase!=='conversion'||(points!==1&&points!==2))return false;
    this.conversionPoints=points;
    this.spot=FIELD.length-(points===1?5:10);
    this.target=FIELD.length; this.down=1;this.playIndex=0;
    if(this.onDefense)this.chooseCpuPlay();
    this.result=null;this.phase='ready';this.lineUp();return true;
  }
  /** Run restrictions follow the ball spot at the snap, not the runner's location. */
  get noRunZone() { return this.conversionPoints===1 || isNoRunZone(this.spot,FIELD); }
  get maxOffensiveDowns() { return this.target === FIELD.length ? 3 : 4; }
  get canPunt() { return this.phase === 'ready' && this.conversionPoints===null && this.down === 4; }
  get mustPunt() { return this.canPunt && this.maxOffensiveDowns === 3; }
  private legalPlay(index:number){
    const play=PLAYS[index];
    return !!play&&!this.mustPunt&&!(this.noRunZone&&play.kind==='run');
  }
  canSelectPlay(index:number){return !this.onDefense&&this.phase==='ready'&&this.legalPlay(index);}
  get canPass() { return !this.onDefense&&this.canThrow; }
  private get canThrow() { return this.phase === 'live' && this.play.kind === 'pass' && this.carrier === 0 && !this.hasThrown && this.offense[0]!.x <= this.spot; }

  get play() { return PLAYS[this.playIndex]!; }
  get ball(): Point {
    if (!this.flight) return this.deadBall ?? this.offense[this.carrier]!;
    const { from, to, duration, elapsed } = this.flight;
    const t = clamp(elapsed / duration, 0, 1);
    return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
  }
  get ballHeight() { return this.flight ? Math.sin(Math.PI * clamp(this.flight.elapsed / this.flight.duration, 0, 1)) * (this.flight.kind === 'punt' ? 88 : 52) : 13; }
  selectPlay(index: number) {
    if (!this.canSelectPlay(index)) return false;
    this.playIndex = index; this.lineUp(); return true;
  }
  lineUp() {
    const make = (id: number, team: Player['team'], x: number, y: number, route: Point[] = []): Player =>
      ({ id, team, x, y, route, waypoint: 0, running: false });
    const attack=this.possession, defend=attack==='home'?'away':'home';
    this.offense = [make(0, attack, this.spot - 3.5, 14)];
    [4, 10, 18, 24].forEach((y, i) => this.offense.push(
      make(i + 1, attack, this.spot - 0.6, y, this.play.routes[i]!.map(p => ({
        x: Math.min(FIELD.length + 5, this.spot + p.x), y: p.y
      })))
    ));
    if (this.play.kind === 'run' && this.play.runner) {
      const rb = this.offense[this.play.runner]!;
      rb.x = this.spot - 3.8; rb.y = this.play.runnerStartY ?? 14;
    }
    const formation=this.onDefense?this.defensivePlay:DEFENSIVE_PLAYS[0]!;
    this.defense = formation.lanes.map((y,i)=>make(i,defend,Math.min(FIELD.length+3,this.spot+formation.offsets[i]!),y));
    // Keep the pre-snap defenders distinct if multiple deep positions are clipped by the end zone.
    this.pullWindow=0;this.contestWindow=0;
    this.carrier = 0; this.elapsed = 0; this.flight = null; this.catchGrace = 0;
    this.boost = 0; this.boostUsed = false; this.hasThrown = false; this.deadBall = null; this.contests.clear(); this.attemptedDefenders.clear();
  }
  snap() {
    if (this.phase !== 'ready') return false;
    if (this.mustPunt || this.opponentWillPunt || !this.legalPlay(this.playIndex)) return false;
    // On harder levels the opponent calls its play after reading your coverage.
    if(this.onDefense&&this.difficulty.strategic){this.chooseCpuPlay(true);this.lineUp();}
    this.phase='live';this.result=null;if(!this.onDefense&&this.conversionPoints===null)this.plays++;
    if(!this.onDefense&&this.conversionPoints!==null)this.conversionAttempts++;
    // The QB hands off immediately on the snap. Control switches to the runner.
    if (this.play.kind === 'run') {
      this.carrier=this.play.runner!;if(!this.onDefense&&this.conversionPoints===null)this.rushes++;this.catchGrace=.4;
    }
    return true;
  }
  action() {
    if (this.phase === 'ready') { if (this.mustPunt||this.opponentWillPunt) this.punt(); else this.snap(); }
    else if (this.phase === 'result') this.nextPlay();
    else if (this.phase === 'opponent') this.nextDrive();
    else if (this.phase === 'finished') return new Simulation(this.random,this.defenseMode,this.settings);
    else if (this.phase === 'conversion') return this;
    else if(this.onDefense){if(this.phase==='flight')this.contest();else this.pullFlag();}
    else this.juke();
    return this;
  }
  juke() {
    if ((this.phase === 'live'||(this.onDefense&&this.phase==='flight')) && !this.boostUsed) { this.boost = this.onDefense?.8:.48; this.boostUsed = true; }
  }
  punt() {
    if (!this.canPunt|| (this.onDefense&&!this.opponentWillPunt)) return false;
    const qb = this.offense[0]!;
    // Show and record the kick before simulating the opponent's possession.
    const landing = Math.min(FIELD.length + 2, this.spot + 35);
    this.flight = {kind:'punt',from:{x:qb.x,y:qb.y},to:{x:landing,y:14},receiver:0,elapsed:0,duration:1.65};
    this.phase='punt';if(!this.onDefense){this.plays++;this.punts++;}
    return true;
  }
  pass(receiver: number) {
    if(!this.canPass)return false;return this.throwPass(receiver);
  }
  private throwPass(receiver:number){
    const target = this.offense[receiver];
    const qb = this.offense[0]!;
    if (!this.canThrow || receiver < 1 || !target) return false;
    // Predict the target's position by walking the same route as the live receiver.
    const duration = clamp(distance(qb, target) / (24*ratingFactor(this.attackTeam.ratings.passing,.004)) + 0.24, 0.4, 1.35);
    const prediction: Player = { ...target };
    for (let t = 0; t < duration; t += 1 / 120) advanceRoute(prediction, Math.min(1 / 120, duration - t),this.routeSpeed);
    // A pass-only zone requires a forward pass that reaches the line of scrimmage.
    if (this.noRunZone && prediction.x < this.spot) return false;
    // Lower-rated CPU passers and Rookie QB behavior sometimes miss the intended lane.
    const accuracy=this.difficulty.cpuAccuracy*ratingFactor(this.attackTeam.ratings.passing,.009);
    if(this.onDefense&&accuracy<1&&this.random()>accuracy){
      prediction.y=clamp(prediction.y+(prediction.y<FIELD.width/2?2.7:-2.7),0,FIELD.width);
    }
    this.flight = { kind: 'pass', from: { x: qb.x, y: qb.y }, to: { x: prediction.x, y: prediction.y }, receiver, elapsed: 0, duration };
    this.phase='flight';this.hasThrown=true;if(!this.onDefense&&this.conversionPoints===null)this.attempts++;
    return true;
  }
  step(dt: number, movement: Point = { x: 0, y: 0 }) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    // Small substeps make physics consistent even on slower devices.
    for (let remaining = Math.min(dt, 0.25); remaining > 0.000001;) {
      const tick = Math.min(remaining, 1 / 120);
      this.tick(tick, movement);
      remaining -= tick;
    }
  }
  private tick(dt: number, movement: Point) {
    if (this.phase === 'punt') {
      const kick = this.flight!;
      kick.elapsed += dt;
      if (kick.elapsed >= kick.duration) {
        this.deadBall = {...kick.to}; if(!this.onDefense)this.puntYards += Math.max(0,Math.round(kick.to.x-this.spot));
        this.flight = null; this.end('punt', kick.to.x);
      }
      return;
    }
    if (this.phase !== 'live' && this.phase !== 'flight') return;
    this.elapsed += dt;
    this.catchGrace = Math.max(0, this.catchGrace - dt);
    this.boost = Math.max(0, this.boost - dt);
    this.pullWindow=Math.max(0,this.pullWindow-dt);
    this.contestWindow=Math.max(0,this.contestWindow-dt);
    const carrier = this.offense[this.carrier]!;
    for (const p of this.offense) {
      if (p.id === 0 || (this.phase === 'live' && p.id === this.carrier)) continue;
      advanceRoute(p, dt,this.routeSpeed);
    }
    if (this.phase === 'live') {
      const input=this.onDefense?this.cpuMovement():movement;
      const magnitude = Math.hypot(input.x,input.y);
      const baseSpeed = !this.onDefense&&this.boost>0 ? 12.8 : this.carrier===0 ? 7.7 : this.onDefense ? 8.7 : 9.8;
      const speed=baseSpeed*ratingFactor(this.attackTeam.ratings.speed)*(this.carrier!==0&&this.play.kind==='run'?ratingFactor(this.attackTeam.ratings.rushing,.004):1);
      if (magnitude > 0) {
        carrier.x = clamp(carrier.x + input.x / Math.max(1, magnitude) * speed * dt, -FIELD.endzone, this.carrier === 0 ? this.spot : FIELD.length + FIELD.endzone);
        carrier.y += input.y / Math.max(1, magnitude) * speed * dt;
        carrier.running = true;
      } else carrier.running = false;
    }
    // Enforce the QB rule even if an external controller supplies an invalid position.
    if (this.phase === 'live' && this.carrier === 0) carrier.x = Math.min(this.spot, carrier.x);
    for (const d of this.defense) {
      if(this.onDefense&&d.id===this.selectedDefender){
        const magnitude=Math.hypot(movement.x,movement.y);
        const speed=(this.boost>0?12.4:9.3)*ratingFactor(this.homeTeam.ratings.speed);
        if(magnitude>0){d.x=clamp(d.x+movement.x/Math.max(1,magnitude)*speed*dt,-FIELD.endzone,FIELD.length+FIELD.endzone);d.y=clamp(d.y+movement.y/Math.max(1,magnitude)*speed*dt,0,FIELD.width);d.running=true;}
        else d.running=false;
        continue;
      }
      let aim: Point;
      let speed: number;
      if (this.phase === 'flight') {
        const receiver = this.offense[this.flight!.receiver]!;
        // Defenders react to the throw rather than knowing its destination instantly.
        const coverage = this.offense[d.id] ?? receiver;
        if (this.flight!.elapsed < (this.onDefense?.22:this.difficulty.reaction)) {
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
        aim = { x: carrier.x + 0.35, y: carrier.y }; speed = this.play.kind === "run" ? 7.1 : 8.0;
      } else if (d.id === 0 || (this.onDefense&&this.defensivePlayIndex===2&&d.id===1)) {
        aim = this.elapsed < (this.onDefense?.7:.7+this.difficulty.reaction-.22) ? { x: this.spot + 6, y: 14 } : carrier;
        speed = 7.8;
      } else {
        const receiver = this.offense[d.id]!;
        if(this.onDefense&&this.defensivePlayIndex===1){
          const lane=this.defensivePlay.lanes[d.id]!,depth=this.defensivePlay.offsets[d.id]!;
          aim={x:Math.min(FIELD.length+4,Math.max(this.spot+depth,receiver.x+1.6)),y:clamp(receiver.y,lane-5,lane+5)};
        }else aim = { x: Math.min(FIELD.length + 5, receiver.x + 2.1), y: receiver.y };
        speed = 6.9;
      }
      toward(d, aim, speed*ratingFactor(this.defendingTeam.ratings.speed)*(this.onDefense?1:this.difficulty.pressure), dt);
    }
    if(this.onDefense&&this.phase==='live'&&this.canThrow&&this.elapsed>=this.cpuThrowTime){
      const choices=this.offense.slice(1).map(p=>{
        const forecast={...p};if(this.difficulty.strategic)advanceRoute(forecast,.28,this.routeSpeed);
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
    if(this.catchGrace===0&&(this.onDefense||this.boost===0)){
      const puller=this.defense.find(d=>this.onDefense&&d.id===this.selectedDefender ? this.pullWindow>0&&distance(d,carrier)<this.flagReach : distance(d,carrier)<(this.onDefense?1.05:this.difficulty.cpuFlagReach)*ratingFactor(this.defendingTeam.ratings.flags,.004));
      if(puller){if(this.onDefense)this.defensiveFlags++;this.end('flag',carrier.x);}
    }
  }
  private contestPass() {
    const f = this.flight!;
    const progress = Math.min(1, f.elapsed / f.duration);
    const ball = this.ball;
    const receiver = this.offense[f.receiver]!;
    const candidates: {id:number; chance:CoverageChance}[] = [];
    for (const defender of this.defense) {
      const manual=this.onDefense&&defender.id===this.selectedDefender;
      if(manual&&this.contestWindow<=0)continue;
      if (this.attemptedDefenders.has(defender.id)) continue;
      const current = coverageChance(f.from, f.to, ball, defender, receiver, progress);
      const factor=ratingFactor(this.defendingTeam.ratings.coverage,.008)*(this.onDefense?1:this.difficulty.coverage);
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
      this.deadBall = {...ball};
      this.flight = null;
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
    this.flight = null;

    if (distance(receiver, flight.to) > 1.8*ratingFactor(this.attackTeam.ratings.passing,.008)*(this.onDefense?Math.max(.85,this.difficulty.cpuAccuracy):1)) { this.deadBall = {...flight.to}; this.end('incomplete', this.spot); return; }
    this.carrier=receiver.id;if(!this.onDefense&&this.conversionPoints===null)this.completions++; this.phase = 'live'; this.catchGrace = 0.65;
    if (receiver.x >= FIELD.length) this.end('touchdown', FIELD.length);
  }
  private end(outcome: Outcome, x: number) {
    const yards = Math.round(x - this.spot);
    const newSpot = clamp(Math.round(x), 1, FIELD.length - 1);
    const failedPass = outcome === 'incomplete' || outcome === 'defended';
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
        result:outcome==='touchdown'?'touchdown':outcome==='interception'?'interception':outcome==='punt'?'punt':outcome==='defended'?'defended':outcome==='incomplete'?'incomplete':outcome==='flag'?'flag':outcome==='out'?'out':'timeout'});
    }
    let title: string = ({ flag: 'Flag pulled!', out: 'Out of bounds', incomplete: 'Incomplete pass', defended: 'Pass knocked down!', punt: 'Punt away!', interception: 'Intercepted!', touchdown: 'Touchdown!', timeout: 'Play over' })[outcome];
    let detail = yards >= 0 ? '+' + yards + ' yards' : yards + ' yards';
    let driveEnded = false;
    if (outcome === 'touchdown') {
      if(this.onDefense)this.opponentScore+=6;else{this.score+=6;this.touchdowns++;}driveEnded=true;detail='+6 points · Conversion attempt next';
    } else if (outcome === 'interception') {
      driveEnded = true; detail = 'Defender won the passing lane · Possession lost';
    } else if (outcome === 'punt') {
      driveEnded = true; detail = Math.max(0,yards)+'-yard punt'+(x>=FIELD.length?' · Touchback':'')+' · Possession ends';

    } else if (newSpot >= this.target && !failedPass) {
      this.spot = newSpot; this.target = FIELD.length; this.down = 1; title += ' — First down!'; detail += ' · Three downs to score';
    } else {
      if (!failedPass) this.spot = newSpot;
      else detail = outcome === 'defended' ? 'Defender broke up the throw · No gain' : 'No gain';
      this.down++;
      if (this.down > 4) { driveEnded = true; title += ' — Turnover on downs'; }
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
    if(!readCoverage)this.cpuPunt=this.conversionPoints===null&&this.down===4&&(this.target===FIELD.length||(this.target-this.spot>12&&this.random()<.55));
    const canRun=!this.noRunZone;
    let runChance=.4+(this.awayTeam.ratings.rushing-this.awayTeam.ratings.passing)*.007;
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
    if(result.outcome==='punt')return this.deadBall&&this.deadBall.x<FIELD.length?clamp(FIELD.length-this.deadBall.x,1,FIELD.length-1):FIELD.start;
    if(result.outcome==='interception')return clamp(FIELD.length-(this.deadBall?.x??this.spot),1,FIELD.length-1);
    return clamp(FIELD.length-this.spot,1,FIELD.length-1);
  }
  nextPlay(){
    if(this.phase!=='result'||!this.result)return;
    if(!this.result.driveEnded){this.preparePlay();return;}
    if(this.result.outcome==='touchdown'&&this.conversionPoints===null){
      this.phase='conversion';
      if(this.onDefense){const choice:1|2=this.opponentScore+1<this.score&&this.random()<.55?2:1;this.chooseConversion(choice);}
      return;
    }
    const start=this.turnoverStart(this.result);
    if(!this.onDefense){this.startOpponent(start);return;}
    const result=this.conversionPoints!==null?'touchdown':this.result.outcome==='interception'?'interception':this.result.outcome==='punt'?'punt':'turnover';
    const end=result==='touchdown'?FIELD.length:result==='punt'||result==='interception'?Math.round(this.deadBall?.x??this.spot):this.spot;
    this.lastOpponentDrive={start:this.opponentStart,end,points:this.opponentScore-this.opponentStartScore,result,plays:this.opponentPlays,conversion:this.opponentConversion};
    this.nextDriveStart=start;this.opponentDrives++;this.conversionPoints=null;this.phase='opponent';
  }
  private startOpponent(start:number){
    start=this.overtime?FIELD.start:clamp(Math.round(start),1,FIELD.length-1);
    this.conversionPoints=null;this.possession='away';this.opponentStart=start;this.opponentStartScore=this.opponentScore;
    this.opponentPlays=[];this.opponentConversion=undefined;
    this.spot=start;this.down=1;this.target=start>=FIELD.midfield?FIELD.length:FIELD.midfield;
    if(this.defenseMode==='simulate'){
      this.playIndex=0;this.lineUp();
      const profile=possessionProfile(this.awayTeam,this.homeTeam,this.difficulty.simulation);
      const recap=opponentPossession(start,FIELD,this.random,profile);
      if(recap.result==='touchdown'){
        const attempt:1|2=this.opponentScore+6+1<this.score&&this.random()<.55?2:1;
        const success=this.random()<Math.min(.9,(attempt===1?.55:.38)*(attempt===1?profile.pass:Math.max(profile.pass,profile.run)));
        recap.conversion={attempt,success};if(success)recap.points+=attempt;
      }
      this.lastOpponentDrive=recap;this.opponentScore+=recap.points;this.opponentDrives++;
      this.nextDriveStart=recap.result==='touchdown'||(recap.result==='punt'&&recap.end>=FIELD.length)?FIELD.start:clamp(FIELD.length-recap.end,1,FIELD.length-1);
      this.phase='opponent';return;
    }
    this.preparePlay();
  }
  nextDrive(){
    if(this.phase!=='opponent')return;
    if(this.drive>=MAX_DRIVES&&(!this.settings.playoff||this.score!==this.opponentScore)){this.phase='finished';return;}
    this.drive++;this.possession='home';this.conversionPoints=null;this.down=1;
    this.spot=this.overtime?FIELD.start:Math.round(this.nextDriveStart);this.target=this.spot>=FIELD.midfield?FIELD.length:FIELD.midfield;
    this.playIndex=0;this.preparePlay();
  }
  private preparePlay(){
    this.result=null;this.phase='ready';
    if(this.onDefense)this.chooseCpuPlay();
    else if(this.noRunZone&&this.play.kind==='run')this.playIndex=0;
    this.lineUp();
  }
}
