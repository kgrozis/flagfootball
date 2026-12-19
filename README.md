# Retro Flag 🏈

**v0.2.0 — Playbook & Pass Defense**

An original 5-on-5 arcade flag football game with a diagonal elevated field, pixel-style players, selectable running/passing plays and quick games. Built as a father-son project.

## Play locally

Requirements: Node.js 22.12+ (or Node 24) and npm.

```sh
git clone https://github.com/kgrozis/flagfootball.git
cd flagfootball
# To play the v0.2 feature branch before it merges:
git switch feature/retro-flag-v0.2
npm ci
npm run dev
```

Open the URL printed by Vite (usually http://localhost:5173). Leave the server running while playing.

## How to play

1. Choose one of six plays between downs: three pass plays (Crossfire, Sideline Flood, Jet Stream) or three runs (Inside Handoff, Left Sweep, Right Sweep).
2. Press **Space** or **Snap ball** to start. Run plays hand off automatically to the running back; control transfers on the snap.
3. Move with **WASD / arrow keys**; right moves downfield along the diagonal. On a pass play, press **1–4**, click a receiver, or use the receiver buttons to throw. The QB cannot cross the line of scrimmage.
4. After a catch, control transfers to that receiver. Press **Shift** or **Juke** for a single short speed boost per play. Avoid defenders and stay in bounds.
5. On the first half of the field, you have four downs to cross midfield and may punt on the fourth down. After reaching midfield, you receive three downs to score and must punt on fourth down. Press **P**/**Punt ball** to kick.
6. The two orange five-yard strips are pass-only zones: the ball must be passed from scrimmage on offensive plays starting at yards 25–29 or 55–59. Handoffs are disabled there; a receiver can still run after a legal catch. Fourth-down punts are permitted.
7. Each touchdown is six points. After every completed Lake City drive, the Red Hawks get a simulated possession at the appropriate field position. Review their play-by-play recap and score, then continue. Each team gets five drives; outscore the Red Hawks to win.

A touch D-pad and receiver buttons appear on narrow/touch screens.

## Defensive passing mechanics

Defensive players react to a throw after a short delay. A defender close enough to reach a low part of the airborne ball can knock it down. A defender who is on the quarterback-facing side of the receiver, aligned with the pass trajectory and closer to the ball has a greater chance of intercepting. A pass breakup is an incompletion (one down used, no yards), and an interception ends the drive. Open throws are less likely to be contested. These chances are tunable arcade parameters, not real-life statistics.

## Development

```sh
npm test                         # unit and simulation tests
npm run build                    # TypeScript check and production build
npx playwright install chromium  # first-time browser test setup
npm run test:e2e                 # browser smoke and mobile layout checks
npm run preview                  # serve dist/ locally
```

GitHub Actions builds and tests every push and pull request. After enabling GitHub Pages with source **GitHub Actions**, run the optional **Deploy Retro Flag** workflow from main to host the game.

| Path | Purpose |
| --- | --- |
| `src/simulation.ts` | Game rules, possession, receiver routes, defensive AI |
| `src/opponent.ts` | Rules-aware simulated opponent possessions |
| `src/coverage.ts` | Pass breakup and interception probability |
| `src/projection.ts` | World-to-screen diagonal camera transform |
| `src/main.ts` | Phaser rendering, controls, scoreboard |
| `src/style.css` | Responsive interface |
| `tests/` | Deterministic game-rule and coverage tests |
| `e2e/` | Browser tests |
| `docs/GAME_DESIGN.md` | Design and playtesting roadmap |

## v0.2 scope

Offense-only challenge against computer-controlled defenders. Simplified arcade rules on a 60-yard field. Punts are animated and recorded; the opponent takes over at the resulting field position or at its own five after a touchback. Red Hawks possessions are simulated play by play and summarized, rather than directly controlled on defense. No live punt returns yet. No multiplayer, franchise mode, controller mapping, real player/team licensing, sound, or saved progress yet. All graphics are drawn procedurally; all teams and plays are original.

Contributions should be made on feature branches and reviewed in pull requests. See [AGENTS.md](AGENTS.md).
