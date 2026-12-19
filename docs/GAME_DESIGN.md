# Retro Flag — game design

## Objective

Outscore the Red Hawks across five offensive drives per team. The game should feel immediately playable while rewarding good route selection, timing and movement.

## Visual identity

An original pixel-style sports game with an oblique 2.5D football field. Navy and gold Lake City uniforms versus coral Red Hawks. Small visible flags and shadows identify the athletes. The entire 60-yard field remains visible by the creators' choice.

## v0.2 rules and playbook

- Playbook: choose between downs. Crossfire (crossing routes), Sideline Flood (width), Jet Stream (deep routes), Inside Handoff (middle), Left Sweep (upper sideline), Right Sweep (lower sideline). Pass cards use yellow route art; the rush runner has a green path. Handoff is automatic on snap.
- The QB can move behind and up to the line of scrimmage but never run beyond it. Non-QB ball carriers can advance the ball.
- Passes travel to predicted receiver locations. Coverage reacts after a delay. While a pass is low/descending, a defender within 1.65 yards of the ball may contest it. Breakup likelihood scales with ball proximity, receiver proximity and passing-lane alignment. Inside positioning between quarterback and receiver, combined with a better angle to the moving ball, increases interception chance. Each defender gets at most one roll per opportunity. A deflection is an incompletion; an interception ends the drive. Stats distinguish deflections and interceptions. Values are arcade tuning parameters.
- First half: four downs to reach midfield (the 30); the offense may punt or play on fourth down.
- After crossing midfield: three offensive downs to score, then a mandatory fourth-down punt. This series remains in effect even if a later loss backs the ball behind midfield.
- Pass-only zones: scrimmage yards 25–29 and 55–59. Handoffs are unavailable, and a pass must reach at least the line of scrimmage; yards after the catch are legal. Punts remain permitted when otherwise legal. Run selection resets to a pass when entering a no-run zone.
- Punts travel visibly downfield up to 35 yards, with a touchback if the kick reaches the end zone; the challenge records the punt and transfers possession to Red Hawks at the resulting field position (own five on a touchback).
- One juke per play. Out of bounds or flag pull ends a play; touchdown is six points. The challenge consists of five drives each, starting each Lake City drive at the five. After each Lake City drive ends, a rules-aware simulation runs an opponent drive and displays its start location, play-by-play, outcome, and score. Following a Lake City score the opponent starts at its own five; following a turnover it starts at the mirrored spot of the turnover. The player wins by outscoring the opponent.
- The scoreboard records points, drives, touchdowns, completions/attempts, rushing yards, pass breakups/interceptions, punts, and plays.

## Architecture

Simulation (yard coordinates and time) -> projection (oblique screen coordinates) -> Phaser canvas (field and sprites). DOM controls feed input to the simulation; model state drives UI and canvas. The pure coverage model uses projections along/across the throw lane and a single conditional random roll at the closest approach. A deterministic injected random generator makes unit tests reproducible. Delta time is subdivided into short ticks.

## Playtesting questions for both creators

1. Does the defender react convincingly to the pass? Are contested throws appropriately difficult?
2. Are runs and passes both viable strategies? Does one play dominate?
3. Are the pass-only strips, disabled run plays, mandatory punt and optional punt obvious?
4. Is the diagonal field readable at phone size?
5. Is the simulated opposing offense fair? What should live punt returns and playable defense look like?

## Next proposed releases (not committed features)

- v0.3: playable defensive possessions and punt returns; difficulty and further playbook improvements.
- v0.4: customized fictional teams/player names, original sound effects, animations, and a season mode.
- v0.5: local head-to-head multiplayer and a playbook editor.

Decisions belong to the project creators: playtest each release together and prioritize the next feature in GitHub Issues.
