# Retro Flag — game design

## Objective

Outscore the opponent across five offensive drives per team (with extra possession pairs for a tied user playoff game). The game should feel immediately playable while rewarding good route selection, timing and movement.

## Visual identity

An original pixel-style sports game with an oblique 2.5D football field. The classic navy and gold Lake City uniforms and coral Red Hawks are joined by 14 other fictional teams with distinctive uniforms and endzones. Small visible flags and shadows identify the athletes. The entire 60-yard field remains visible by the creators' choice.

## v0.5 rules and playbooks

- Playbook: choose between downs. Lake City retains Crossfire (crossing routes), Sideline Flood (width), Jet Stream (deep routes), Inside Handoff (middle), Left Sweep (upper sideline), Right Sweep (lower sideline). Pass cards use yellow route art; the rush runner has a green path. Handoff is automatic on snap. Every team has six custom offensive plays and three custom defensive formations, with team-specific routes and alignments.
- The QB can move behind and up to the line of scrimmage but never run beyond it. Non-QB ball carriers can advance the ball.
- Passes travel to predicted receiver locations. Coverage reacts after a delay. While a pass is low/descending, a defender within 1.65 yards of the ball may contest it. Breakup likelihood scales with ball proximity, receiver proximity and passing-lane alignment. Inside positioning between quarterback and receiver, combined with a better angle to the moving ball, increases interception chance. Each defender gets at most one roll per opportunity. A deflection is an incompletion; an interception ends the drive. Stats distinguish deflections and interceptions. Values are arcade tuning parameters.
- First half: four downs to reach midfield (the 30); the offense may punt or play on fourth down.
- After crossing midfield: three offensive downs to score, then a mandatory fourth-down punt. This series remains in effect even if a later loss backs the ball behind midfield.
- Pass-only zones: scrimmage yards 25–29 and 55–59. Handoffs are unavailable, and a pass must reach at least the line of scrimmage; yards after the catch are legal. Punts remain permitted when otherwise legal. Run selection resets to a pass when entering a no-run zone.
- Declared punts end the drive with no kick or return. The receiving team starts at its own five, for live or simulated games.
- One juke per play. Out of bounds or flag pull ends a play; touchdown is six points. The challenge consists of five drives each. The player can control defense during Red Hawks possessions (default), or choose Simulate while on offense to skip them. Following a score or punt the opponent starts at its own five; following a turnover it starts at the mirrored spot of the turnover. Punts are never kicked; interception returns are not yet playable. The possession recap displays the opponent’s start location, play-by-play, outcome, conversion and score. The player wins by outscoring the opponent.
- On defense: the field direction reverses; the user controls one of five defenders on the selected team at a time. Choose team-specific man, zone or blitz coverage before the snap. Switch with Tab, 1–5 or a click. Movement is screen-relative. The selected defender must manually pull the flag with Space near the carrier (short reach and timing window), or contest a low pass with Space/E; manual contesting improves the coverage roll. Four AI teammates automatically pursue and cover. Shift gives one brief sprint. The CPU selects its own legal run/pass/punt and targets open receivers.
- After any touchdown, there is one conversion play. **One point** from the opponent's five: pass only. **Two points** from the opponent's ten: pass or run. No punt or retry. QB restrictions still apply. A touchdown during the try adds only the selected conversion value, not another six points. CPU chooses its try automatically, playable or simulated according to the selected defensive mode.
- The scoreboard records points, drives, touchdowns, completions/attempts, rushing yards, opponent pass breakups/interceptions, punts, plays, conversions made/attempted, and player-team defensive flag pulls, pass breakups and interceptions.

## Season & difficulty (v0.4)

- 16 original teams with 5 ratings on an 80-neutral scale: passing affects throw flight and catch tolerance; rushing and speed affect ball-carrier and route movement; coverage affects contest probabilities; flag rating affects reach. In CPU simulations, offensive ratings are compared against opposing defensive ratings.
- Four difficulty profiles (Rookie, Pro, All-Star, Legend). Adjust the CPU's reaction delay, throw timing and target selection, CPU accuracy, coverage rolls, pursuit, flag reach, and the player's flag/contest input windows. All-Star/Legend adapt run/pass tendencies to the chosen defensive formation and yards to go. No changes to legal formations or field rules. Pro with the two original default teams closely matches v0.3.
- Ten rounds: 16 teams, 8 matchups per week, 80 total games. Eight permanent reciprocal rival pairs occupy Weeks 1 and 10, with designated home/away reversed in the finale. The eight intermediate rounds use a shuffled round-robin wheel with no repeated non-rival opponent. Rival games count normally and are identified on the match header and schedule. Previously saved seasons keep their original schedule. Player plays 1 match per week, and the other 7 are simulated with the same field/possession rules and conversions. CPU-vs-CPU games don't depend on the user's difficulty setting. Scores may tie during regular season.
- Standings sort by wins plus half a tie, then point differential, points scored, team ID. The top 12 qualify; 1–4 get Wild Card byes. Seed 5 plays 12, 6 plays 11, 7 plays 10, 8 plays 9. Highest seed plays lowest remaining seed in each subsequent round. Four Wild Card games + four quarterfinals + two semifinals + championship = 11 playoff games. Each of the ten preliminary playoff slots has an original bowl name; stable fixture IDs determine names even for previously saved seasons, and the final is the Retro Flag Championship. User games tied after five drives each get paired overtime possessions from own five until a winner. CPU-only ties use a simulated conversion shootout, with a bounded fallback.
- Local browser storage contains the versioned schedule, difficulty, scores, seeds, bracket and player statistics. Results save once at final score, not during the game. No account/cloud sync. A new season replaces the old one on confirmation; a corrupted/incompatible save is rejected with a message.
- Every player can pick any team and opponent for standalone exhibitions; season settings cannot change midseason. Teams use color-aware alternate jerseys for readability.
- Game architecture retains a pure simulation and new pure league model. Exhibition mode opens immediately on default settings; menu/dashboard screens pause gameplay, and season results are recorded once when the simulation reaches the final phase.

## v0.5 team identity, match days and officiating

- Every team has a stable 10-player fictional roster: QB, two WRs, RB, FLEX, rusher, two CBs, two safeties. Live attributes modify speed, throw time, rushing movement, catch tolerance, coverage and flag reach. The simplified league simulation uses aggregate team ratings. No player XP, fatigue or career statistics yet.
- Coaching choices before each match and at halftime (after two of five possessions apiece) change the physics and tactical tradeoffs. CPU coaching responds to score and strengths. Individual play calls are still selected between downs.
- The Gazette is a purely derived archive of completed regular-season weeks; historical issues use standings as of that week, never later scores. Dates follow a fictional 2027 Sunday schedule, starting September 5. Exhibition games use the local date. Fixture ID/round determines weather, which stays the same after reloading; exhibition weather is generated when starting a matchup. Weather changes movement, catch tolerance and throw trajectory, with procedural precipitation/wind effects.
- Penalties are inspired by NFL FLAG's [official playing rules](https://nflflag.com/coaches/flag-football-rules), section XVII, from the official PDF linked on that page. Rare automatic calls (1.5% presnap, 0.8% per eligible pass/flag event), including false start, motion, offside, illegal rush, illegal flag pull, both types of pass interference, and flag guarding. Apply loss of down or automatic first down, spot fouls as specified, and whole-yard half-distance near goals. Defensive penalties replay tries, offensive penalties end tries. Declared punts cannot be penalized. No decline options, safety, ejections, or full official contact/rush officiating; calls represent simulated infractions and aren't proof of visible player contact. This deliberately preserves the arcade rules.

## v0.6 dynasty, honors and stadiums

- Each regular-play outcome is attributed to the live QB, runner, receiver or defender, and simulated possession results are attributed to position-eligible athletes using a deterministic rating-weighted selection separate from score RNG. CPU games retain identical rule logic and scoring; roster changes modify aggregate team simulation ratings. No conversion stats in individual box scores. Fixture-level box scores allow accurate historical weekly cumulative rankings; v0.5 fixtures lack boxes and are never backfilled.
- Weekly Gazette covers player-of-the-week honors and regular-season award favorites. MVP rating combines yards, scoring plays, flag pulls, breakups and interceptions (with a deduction for QB picks); award-specific formulas compare relevant statistics. The dashboard lists top three for each award and leaders in eight statistical categories. Team awards use standings/points and final-game MVP uses the winning team's box. Regular-season awards end at Week 10, separate from playoffs.
- 168 fictional rookies, five rounds of 16 picks, one selection per club per round. Before the first game a player may opt into a preseason draft; afterward draft at the end of each completed season. Draft order reverses regular-season seed (inaugural draft uses stable team order). CPU clubs maximize positional rating improvement; the human selects from available rookies. A rookie replaces the lowest-rated veteran at their exact position; no rookie drafted in that class can be replaced by another pick. Roster size is permanently 5 offense + 5 defense. Draft state and selections persist at each user pick. After the offseason draft, reset schedule and season stats, advance fictional year, carry over all rosters and archive prior champion, record and award winners. No draft trades, free agency, reserve roster, injuries, salary cap or aging in v0.6.
- Sixteen original venue themes and stadium names with team-specific architecture, surfaces, crowd seating, tier count, marquees and background landmarks. The scheduled home club hosts, exhibitions use the user club's stadium. Rendering uses a 1650×855 canvas and a 1.5× camera transform of the original 1100×570 world, preserving yard-based physics and pointer coordinates. Stadium art is procedural original artwork; player art uses original pixel-cell sprites with colored shading, 4-step run animation, jersey numbers, flags and visible football. Painted block numerals, team marks and classic broadcast-style panels evoke early-1990s arcade sports without reproducing existing artwork or interfaces. The first Sunday of September starts each new fictional season, with weather stable by fixture and year.

## Architecture

Simulation (yard coordinates and time) -> projection (oblique screen coordinates) -> Phaser canvas (field and sprites). DOM controls feed input to the simulation; model state drives UI and canvas. The pure coverage model uses projections along/across the throw lane and a single conditional random roll at the closest approach. A deterministic injected random generator makes unit tests reproducible. Delta time is subdivided into short ticks.

## Playtesting questions for both creators

1. Does the defender react convincingly to the pass? Are contested throws appropriately difficult?
2. Are runs and passes both viable strategies? Does one play dominate?
3. Are the pass-only strips, disabled run plays, mandatory punt and optional punt obvious?
4. Is the diagonal field readable at phone size?
5. Is live defense fun and challenging? Can you switch and pull flags easily? Are the three formations meaningfully different? Is one point easier than two?
6. Does Rookie feel approachable? Does Legend reward smarter decisions rather than feel unfair? Are team ratings noticeable?
7. Does the 10-game season feel the right length and is the playoff bracket easy to follow?

## Next proposed releases (not committed features)

- v0.3 (implemented): playable defensive possessions, conversions, and three defensive formations.
- v0.4 (implemented): 16 teams, four difficulties, 10-game season, 12-team playoffs, browser save/resume.
- v0.5 (implemented): individual rosters, custom team playbooks, coaching, no-kick punts, weekly newspaper, match dates, weather, rare penalties.
- v0.6 (implemented): weekly award races, player box scores, five-round draft, multiple seasons, sixteen stadiums and higher-resolution rendering.
- Later releases: interception returns, player progression, original sound effects, local head-to-head multiplayer and a playbook editor.

Decisions belong to the project creators: playtest each release together and prioritize the next feature in GitHub Issues.
