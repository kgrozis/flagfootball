# Retro Flag — game design

## Objective

Score as many points as possible across five offensive drives. The game should feel immediately playable while rewarding good route selection, timing and movement.

## Visual identity

An original pixel-style sports game with an oblique 2.5D football field. Navy and gold Lake City uniforms versus coral Red Hawks. Small visible flags and shadows identify the athletes. The entire 60-yard playing field is visible in v0.1. We may add scrolling/zoom later.

## v0.1 game loop

- Pick Crossfire (crossing routes), Sideline Flood (width), or Jet Stream (deep routes).
- Snap, move the QB, and choose a receiver. Four receivers follow waypoint routes.
- The pass uses receiver-position prediction with an airborne travel time. The ball can be intercepted by a defender near its landing point.
- After a catch, control transfers immediately to the receiver. Defenders pursue the ballcarrier and stop the play by pulling a flag.
- One short juke speed boost is available per play. Step outside the sideline and the play ends; no contact tackling.
- Four downs to get to midfield; four more to get to the end zone. Scores are six points; after a score, interception or turnover on downs, a new drive starts at the five-yard line.
- The scoreboard records points, drives, touchdowns, completions/attempts, and plays.

## Architecture

Simulation (yard coordinates and time) -> projection (oblique screen coordinates) -> Phaser canvas (field and sprites). DOM controls feed input to the simulation; model state drives UI and canvas. Logic is testable without a browser. Delta time is subdivided into short ticks to avoid tunneling through players.

## Playtesting questions for both creators

1. Can a new player learn the controls within one drive?
2. Which of the three plays is most fun? Does one dominate?
3. Are passes readable in flight? Can you tell whom you control?
4. Is it too easy or too difficult to score?
5. Is the diagonal field readable at phone size?

## Next proposed releases (not committed features)

- v0.2: full defensive possessions, more accurate flag football rules, play selection on defense, difficulty and improved AI.
- v0.3: customized fictional teams/player names, original sound effects, animations, new field themes.
- v0.4: season mode, standings and statistics.
- v0.5: local head-to-head multiplayer and a playbook editor.

Decisions belong to the project creators: playtest each release together and prioritize the next feature in GitHub Issues.
