import { opponentPossession, isNoRunZone, type OpponentDrive } from './opponent';
import { coverageChance, resolveCoverage, type CoverageChance } from './coverage';
/** All gameplay coordinates are in yards. Rendering and input are independent. */
export type Point = { x: number; y: number };
export type Phase = 'ready' | 'live' | 'flight' | 'punt' | 'result' | 'opponent' | 'finished';
export type Outcome = 'flag' | 'out' | 'incomplete' | 'defended' | 'interception' | 'punt' | 'touchdown' | 'timeout';
export type Player = Point & { id: number; team: 'home' | 'away'; route: Point[]; waypoint: number; running: boolean };
export type Play = { name: string; description: string; routes: Point[][]; kind: 'pass' | 'run';
  runner?: number; runnerStartY?: number; };
export const FIELD = { length: 60, width: 28, endzone: 7, midfield: 30, start: 5 };
export const MAX_DRIVES = 5;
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
function advanceRoute(p: Player, dt: number) {
  const next = p.route[p.waypoint];
  if (!next) { p.running = false; return; }
  toward(p, next, 8.8, dt);
  if (distance(p, next) < 0.06) p.waypoint++;
}
export interface Flight { kind: 'pass' | 'punt'; from: Point; to: Point; receiver: number; elapsed: number; duration: number }
export interface PlayResult { title: string; detail: string; yards: number; outcome: Outcome; driveEnded: boolean }
export class Simulation {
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

  constructor(private readonly random: () => number = Math.random) { this.lineUp(); }
  /** Run restrictions follow the ball spot at the snap, not the runner's location. */
  get noRunZone() { return isNoRunZone(this.spot,FIELD); }
  get maxOffensiveDowns() { return this.target === FIELD.length ? 3 : 4; }
  get canPunt() { return this.phase === 'ready' && this.down === 4; }
  get mustPunt() { return this.canPunt && this.maxOffensiveDowns === 3; }
  canSelectPlay(index: number) {
    const play = PLAYS[index];
    return this.phase === 'ready' && !!play && !this.mustPunt && !(this.noRunZone && play.kind === 'run');
  }
  get canPass() { return this.phase === 'live' && this.play.kind === 'pass' && this.carrier === 0 && !this.hasThrown && this.offense[0]!.x <= this.spot; }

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
    this.offense = [make(0, 'home', this.spot - 3.5, 14)];
    [4, 10, 18, 24].forEach((y, i) => this.offense.push(
      make(i + 1, 'home', this.spot - 0.6, y, this.play.routes[i]!.map(p => ({
        x: Math.min(FIELD.length + 5, this.spot + p.x), y: p.y
      })))
    ));
    if (this.play.kind === 'run' && this.play.runner) {
      const rb = this.offense[this.play.runner]!;
      rb.x = this.spot - 3.8; rb.y = this.play.runnerStartY ?? 14;
    }
    this.defense = [make(0, 'away', Math.min(FIELD.length + 2, this.spot + 6), 14),
      ...[4, 10, 18, 24].map((y, i) => make(i + 1, 'away', Math.min(FIELD.length + 3, this.spot + 8 + (i % 2) * 3), y))];
    this.carrier = 0; this.elapsed = 0; this.flight = null; this.catchGrace = 0;
    this.boost = 0; this.boostUsed = false; this.hasThrown = false; this.deadBall = null; this.contests.clear(); this.attemptedDefenders.clear();
  }
  snap() {
    if (this.phase !== 'ready') return false;
    if (this.mustPunt || !this.canSelectPlay(this.playIndex)) return false;
    this.phase = 'live'; this.result = null; this.plays++;
    // The QB hands off immediately on the snap. Control switches to the runner.
    if (this.play.kind === 'run') {
      this.carrier = this.play.runner!; this.rushes++; this.catchGrace = 0.4;
    }
    return true;
  }
  action() {
    if (this.phase === 'ready') { if (this.mustPunt) this.punt(); else this.snap(); }
    else if (this.phase === 'result') this.nextPlay();
    else if (this.phase === 'opponent') this.nextDrive();
    else if (this.phase === 'finished') return new Simulation(this.random);
    else this.juke();
    return this;
  }
  juke() {
    if (this.phase === 'live' && !this.boostUsed) { this.boost = 0.48; this.boostUsed = true; }
  }
  punt() {
    if (!this.canPunt) return false;
    const qb = this.offense[0]!;
    // Show and record the kick before simulating the opponent's possession.
    const landing = Math.min(FIELD.length + 2, this.spot + 35);
    this.flight = {kind:'punt',from:{x:qb.x,y:qb.y},to:{x:landing,y:14},receiver:0,elapsed:0,duration:1.65};
    this.phase = 'punt'; this.plays++; this.punts++;
    return true;
  }
  pass(receiver: number) {
    const target = this.offense[receiver];
    const qb = this.offense[0]!;
    if (!this.canPass || receiver < 1 || !target) return false;
    // Predict the target's position by walking the same route as the live receiver.
    const duration = clamp(distance(qb, target) / 24 + 0.24, 0.4, 1.35);
    const prediction: Player = { ...target };
    for (let t = 0; t < duration; t += 1 / 120) advanceRoute(prediction, Math.min(1 / 120, duration - t));
    // A pass-only zone requires a forward pass that reaches the line of scrimmage.
    if (this.noRunZone && prediction.x < this.spot) return false;
    this.flight = { kind: 'pass', from: { x: qb.x, y: qb.y }, to: { x: prediction.x, y: prediction.y }, receiver, elapsed: 0, duration };
    this.phase = 'flight'; this.hasThrown = true; this.attempts++;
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
        this.deadBall = {...kick.to}; this.puntYards += Math.max(0, Math.round(kick.to.x - this.spot));
        this.flight = null; this.end('punt', kick.to.x);
      }
      return;
    }
    if (this.phase !== 'live' && this.phase !== 'flight') return;
    this.elapsed += dt;
    this.catchGrace = Math.max(0, this.catchGrace - dt);
    this.boost = Math.max(0, this.boost - dt);
    const carrier = this.offense[this.carrier]!;
    for (const p of this.offense) {
      if (p.id === 0 || (this.phase === 'live' && p.id === this.carrier)) continue;
      advanceRoute(p, dt);
    }
    if (this.phase === 'live') {
      const magnitude = Math.hypot(movement.x, movement.y);
      const speed = this.boost > 0 ? 12.8 : this.carrier === 0 ? 7.7 : 9.8;
      if (magnitude > 0) {
        carrier.x = clamp(carrier.x + movement.x / Math.max(1, magnitude) * speed * dt, -FIELD.endzone, this.carrier === 0 ? this.spot : FIELD.length + FIELD.endzone);
        carrier.y += movement.y / Math.max(1, magnitude) * speed * dt;
        carrier.running = true;
      } else carrier.running = false;
    }
    // Enforce the QB rule even if an external controller supplies an invalid position.
    if (this.phase === 'live' && this.carrier === 0) carrier.x = Math.min(this.spot, carrier.x);
    for (const d of this.defense) {
      let aim: Point;
      let speed: number;
      if (this.phase === 'flight') {
        const receiver = this.offense[this.flight!.receiver]!;
        // Defenders react to the throw rather than knowing its destination instantly.
        const coverage = this.offense[d.id] ?? receiver;
        if (this.flight!.elapsed < 0.22) {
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
      } else if (d.id === 0) {
        aim = this.elapsed < 0.7 ? { x: this.spot + 6, y: 14 } : carrier;
        speed = 7.8;
      } else {
        const receiver = this.offense[d.id]!;
        aim = { x: Math.min(FIELD.length + 5, receiver.x + 2.1), y: receiver.y };
        speed = 6.9;
      }
      toward(d, aim, speed, dt);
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
    if (this.catchGrace === 0 && this.boost === 0 && this.defense.some(d => distance(d, carrier) < 1.05)) this.end('flag', carrier.x);
  }
  private contestPass() {
    const f = this.flight!;
    const progress = Math.min(1, f.elapsed / f.duration);
    const ball = this.ball;
    const receiver = this.offense[f.receiver]!;
    const candidates: {id:number; chance:CoverageChance}[] = [];
    for (const defender of this.defense) {
      if (this.attemptedDefenders.has(defender.id)) continue;
      const current = coverageChance(f.from, f.to, ball, defender, receiver, progress);
      const peak = this.contests.get(defender.id);
      if (current.breakup > (peak?.breakup ?? 0)) this.contests.set(defender.id, current);
      const best = this.contests.get(defender.id);
      // Wait for the closest approach or the catch. No per-frame dice rolls.
      if (best && (progress >= 1 || current.breakup < best.breakup - 0.07)) {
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
      if (outcome === 'interception') this.interceptions++;
      else this.deflections++;
      this.end(outcome,this.spot);
      return true;
    }
    return false;
  }
  private resolvePass() {
    const flight = this.flight!;
    const receiver = this.offense[flight.receiver]!;
    this.flight = null;

    if (distance(receiver, flight.to) > 1.8) { this.deadBall = {...flight.to}; this.end('incomplete', this.spot); return; }
    this.carrier = receiver.id; this.completions++; this.phase = 'live'; this.catchGrace = 0.65;
    if (receiver.x >= FIELD.length) this.end('touchdown', FIELD.length);
  }
  private end(outcome: Outcome, x: number) {
    const yards = Math.round(x - this.spot);
    const newSpot = clamp(Math.round(x), 1, FIELD.length - 1);
    const failedPass = outcome === 'incomplete' || outcome === 'defended';
    if (this.play.kind === 'run' && outcome !== 'punt') this.rushingYards += yards;
    let title: string = ({ flag: 'Flag pulled!', out: 'Out of bounds', incomplete: 'Incomplete pass', defended: 'Pass knocked down!', punt: 'Punt away!', interception: 'Intercepted!', touchdown: 'Touchdown!', timeout: 'Play over' })[outcome];
    let detail = yards >= 0 ? '+' + yards + ' yards' : yards + ' yards';
    let driveEnded = false;
    if (outcome === 'touchdown') {
      this.score += 6; this.touchdowns++; driveEnded = true; detail = '+6 points · Great drive!';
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
  nextPlay() {
    if (this.phase !== 'result') return;
    if (this.result?.driveEnded) {
      const result = this.result;
      // Flip the field from Lake City's perspective to the Red Hawks' perspective.
      // A score resets field position; a punt into the end zone is a touchback.
      let start = FIELD.start;
      if (result.outcome === 'punt') start = this.deadBall && this.deadBall.x < FIELD.length ? FIELD.length - this.deadBall.x : FIELD.start;
      else if (result.outcome === 'interception') start = FIELD.length - (this.deadBall?.x ?? this.spot);
      else if (result.outcome !== 'touchdown') start = FIELD.length - this.spot;
      this.lastOpponentDrive = opponentPossession(start, FIELD, this.random);
      this.opponentScore += this.lastOpponentDrive.points; this.opponentDrives++;
      this.phase = 'opponent'; return;
    }
    this.preparePlay();
  }
  nextDrive() {
    if (this.phase !== 'opponent') return;
    if (this.drive >= MAX_DRIVES) { this.phase = 'finished'; return; }
    this.drive++; this.down = 1; this.target = FIELD.midfield; this.spot = FIELD.start;
    this.preparePlay();
  }
  private preparePlay() {
    this.result = null; this.phase = 'ready';
    if (this.noRunZone && this.play.kind === 'run') this.playIndex = 0;
    this.lineUp();
  }
}
