# Retro Flag 🏈

**v0.1.0 — Five-Drive Challenge**

An original 5-on-5 arcade flag football game with a diagonal, elevated field, bright pixel-style players, selectable route combinations and quick games. Built as a father-son project.

## Play locally

Requirements: Node.js 22.12+ (or Node 24) and npm.

```sh
git clone https://github.com/kgrozis/flagfootball.git
cd flagfootball
# Until the initial pull request is merged:
git switch feature/retro-flag-v0.1
npm ci
npm run dev
```

Open the local URL printed by Vite (usually http://localhost:5173).

## How to play

1. Pick one of three plays. The yellow dashed paths show receivers' routes.
2. Press **Space** or **Snap ball** to start.
3. Move with **WASD / arrow keys**; right moves downfield along the diagonal. Press **1–4**, click a receiver, or use the receiver buttons to throw. Pass before crossing the blue line.
4. After a catch you control that receiver. Press **Shift** or **Juke** for a single short speed boost per play. Avoid the defenders and stay in bounds.
5. Cross midfield for four fresh downs, then score in the far end zone. Each touchdown is six points. Five drives are available; try to beat your personal best of 30 points.

A touch D-pad and receiver buttons appear for narrow/touch screens.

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
| `src/projection.ts` | World-to-screen diagonal camera transform |
| `src/main.ts` | Phaser rendering, controls, scoreboard |
| `src/style.css` | Responsive interface |
| `tests/` | Deterministic game-rule tests |
| `e2e/` | Browser tests |
| `docs/GAME_DESIGN.md` | Design and playtesting roadmap |

## v0.1 scope

Offense-only challenge against computer-controlled defenders. The rules are simplified arcade rules (60-yard field, four downs to midfield and four to score, no conversion plays). QB scrambles and a one-use juke are permitted. No multiplayer, franchise mode, controller mapping, real player/team licensing, sound, or saved progress yet. All graphics are drawn procedurally; all teams and plays are original.

Contributions should be made on feature branches and reviewed in pull requests. See [AGENTS.md](AGENTS.md).
