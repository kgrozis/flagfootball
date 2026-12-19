/** All gameplay coordinates are in yards. Rendering and input are independent. */
export type Point = { x: number; y: number };
export type Phase = 'ready' | 'live' | 'flight' | 'result' | 'finished';
export type Outcome = 'flag' | 'out' | 'incomplete' | 'interception' | 'touchdown' | 'timeout';
export type Player = Point & { id: number; team: 'home' | 'away'; route: Point[]; waypoint: number; running: boolean };
export type Play = { name: string; description: string; routes: Point[][] };
export const FIELD = { length: 60, width: 28, endzone: 7, midfield: 30, start: 5 };
export const MAX_DRIVES = 5;
export const PLAYS: Play[] = [
  { name: 'Crossfire', description: 'Quick crossing routes', routes: [
    [{ x: 8, y: 4 }, { x: 17, y: 19 }], [{ x: 6, y: 10 }, { x: 15, y: 4 }],
    [{ x: 8, y: 18 }, { x: 18, y: 24 }], [{ x: 5, y: 24 }, { x: 14, y: 12 }],
  ] },
  { name: 'Sideline Flood', description: 'Stretch the defense wide', routes: [
    [{ x: 10, y: 4 }, { x: 24, y: 4 }], [{ x: 5, y: 10 }, { x: 10, y: 3 }],
    [{ x: 13, y: 18 }, { x: 20, y: 10 }], [{ x: 5, y: 24 }, { x: 12, y: 25 }],
  ] },
  { name: 'Jet Stream', description: 'Attack deep and underneath', routes: [
    [{ x: 24, y: 4 }], [{ x: 18, y: 10 }, { x: 23, y: 14 }],
    [{ x: 5, y: 18 }, { x: 10, y: 22 }], [{ x: 23, y: 24 }],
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
export interface Flight { from: Point; to: Point; receiver: number; elapsed: number; duration: number }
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
  touchdowns = 0;
  plays = 0;
  completions = 0;
  attempts = 0;
  carrier = 0;
  elapsed = 0;
  flight: Flight | null = null;
  result: PlayResult | null = null;
  catchGrace = 0;
  boost = 0;
  boostUsed = false;
  hasThrown = false;

  constructor() { this.lineUp(); }
  get play() { return PLAYS[this.playIndex]!; }
  get ball(): Point {
    if (!this.flight) return this.offense[this.carrier]!;
    const { from, to, duration, elapsed } = this.flight;
    const t = clamp(elapsed / duration, 0, 1);
    return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
  }
  get ballHeight() { return this.flight ? Math.sin(Math.PI * clamp(this.flight.elapsed / this.flight.duration, 0, 1)) * 52 : 13; }
  selectPlay(index: number) {
    if (this.phase !== 'ready' || !PLAYS[index]) return false;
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
    this.defense = [make(0, 'away', Math.min(FIELD.length + 2, this.spot + 6), 14),
      ...[4, 10, 18, 24].map((y, i) => make(i + 1, 'away', Math.min(FIELD.length + 3, this.spot + 8 + (i % 2) * 3), y))];
    this.carrier = 0; this.elapsed = 0; this.flight = null; this.catchGrace = 0;
    this.boost = 0; this.boostUsed = false; this.hasThrown = false;
  }
  snap() {
    if (this.phase !== 'ready') return false;
    this.phase = 'live'; this.result = null; this.plays++; return true;
  }
  action() {
    if (this.phase === 'ready') this.snap();
    else if (this.phase === 'result') this.nextPlay();
    else if (this.phase === 'finished') return new Simulation();
    else this.juke();
    return this;
  }
  juke() {
    if (this.phase === 'live' && !this.boostUsed) { this.boost = 0.48; this.boostUsed = true; }
  }
  pass(receiver: number) {
    const target = this.offense[receiver];
    const qb = this.offense[0]!;
    if (this.phase !== 'live' || this.carrier !== 0 || this.hasThrown || receiver < 1 ||
        !target || qb.x > this.spot) return false;
    // Predict the target's position by walking the same route as the live receiver.
    const duration = clamp(distance(qb, target) / 24 + 0.24, 0.4, 1.35);
    const prediction: Player = { ...target };
    for (let t = 0; t < duration; t += 1 / 120) advanceRoute(prediction, Math.min(1 / 120, duration - t));
    this.flight = { from: { x: qb.x, y: qb.y }, to: { x: prediction.x, y: prediction.y }, receiver, elapsed: 0, duration };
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
        carrier.x = clamp(carrier.x + movement.x / Math.max(1, magnitude) * speed * dt, -FIELD.endzone, FIELD.length + FIELD.endzone);
        carrier.y += movement.y / Math.max(1, magnitude) * speed * dt;
        carrier.running = true;
      } else carrier.running = false;
    }
    for (const d of this.defense) {
      let aim: Point;
      let speed: number;
      if (this.phase === 'flight') {
        const receiver = this.offense[this.flight!.receiver]!;
        // Defenders react to the throw rather than knowing its destination instantly.
        const coverage = this.offense[d.id] ?? receiver;
        if (this.flight!.elapsed < 0.22 || d.id === receiver.id) {
          aim = { x: coverage.x + 1.6, y: coverage.y }; speed = 6.3;
        } else {
          aim = this.flight!.to; speed = 4.5;
        }
      } else if (this.carrier !== 0 || carrier.x >= this.spot) {
        aim = { x: carrier.x + 0.35, y: carrier.y }; speed = 8.0;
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
      if (flight.elapsed >= flight.duration) this.resolvePass();
      return;
    }
    if (carrier.y < 0 || carrier.y > FIELD.width) { carrier.y = clamp(carrier.y, 0, FIELD.width); this.end('out', carrier.x); return; }
    if (carrier.x >= FIELD.length) { this.end('touchdown', FIELD.length); return; }
    if (this.elapsed >= 15) { this.end('timeout', carrier.x); return; }
    if (this.catchGrace === 0 && this.boost === 0 && this.defense.some(d => distance(d, carrier) < 1.05)) this.end('flag', carrier.x);
  }
  private resolvePass() {
    const flight = this.flight!;
    const receiver = this.offense[flight.receiver]!;
    this.flight = null;
    if (this.defense.some(d => distance(d, flight.to) < 0.48)) {
      this.end('interception', this.spot); return;
    }
    if (distance(receiver, flight.to) > 1.8) { this.end('incomplete', this.spot); return; }
    this.carrier = receiver.id; this.completions++; this.phase = 'live'; this.catchGrace = 0.65;
    if (receiver.x >= FIELD.length) this.end('touchdown', FIELD.length);
  }
  private end(outcome: Outcome, x: number) {
    const yards = Math.round(x - this.spot);
    const newSpot = clamp(Math.round(x), 1, FIELD.length - 1);
    let title: string = ({ flag: 'Flag pulled!', out: 'Out of bounds', incomplete: 'Incomplete pass', interception: 'Intercepted!', touchdown: 'Touchdown!', timeout: 'Play over' })[outcome];
    let detail = yards >= 0 ? '+' + yards + ' yards' : yards + ' yards';
    let driveEnded = false;
    if (outcome === 'touchdown') {
      this.score += 6; this.touchdowns++; driveEnded = true; detail = '+6 points · Great drive!';
    } else if (outcome === 'interception') {
      driveEnded = true; detail = 'Possession lost';
    } else if (newSpot >= this.target && outcome !== 'incomplete') {
      this.spot = newSpot; this.target = FIELD.length; this.down = 1; title += ' — First down!'; detail += ' · Four fresh downs';
    } else {
      if (outcome !== 'incomplete') this.spot = newSpot;
      else detail = 'No gain';
      this.down++;
      if (this.down > 4) { driveEnded = true; title += ' — Turnover on downs'; }
    }
    this.result = { title, detail, yards, outcome, driveEnded };
    this.phase = 'result';
    this.offense.forEach(p => p.running = false); this.defense.forEach(p => p.running = false);
  }
  nextPlay() {
    if (this.phase !== 'result') return;
    if (this.result?.driveEnded) {
      if (this.drive >= MAX_DRIVES) { this.phase = 'finished'; return; }
      this.drive++; this.down = 1; this.target = FIELD.midfield; this.spot = FIELD.start;
    }
    this.result = null; this.phase = 'ready'; this.lineUp();
  }
}
