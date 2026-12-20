# Retro Flag 🏈

**v0.7.1 — Legacy Edition**

An original 5-on-5 arcade flag football game with a diagonal elevated field, pixel-style players, selectable offensive plays and defensive formations, 24 original teams, a full league season, and four difficulty levels. Built as a father-son project.

## Play locally

Requirements: Node.js 22.12+ (or Node 24) and npm.

```sh
git clone https://github.com/kgrozis/flagfootball.git
cd flagfootball
# Optional: to play the v0.7.1 feature branch before it merges:
# git switch --track origin/feature/retro-flag-v0.7.1
npm ci
npm run dev
```

Open the URL printed by Vite (usually http://localhost:5173). Leave the server running while playing.

## Exhibition, difficulty and teams

The game opens in a familiar Lake City vs. Red Hawks exhibition on Pro. Select **Exhibition** in the header to choose either side from all 24 fictional teams and pick a difficulty. Teams have unique colors, passing, rushing, speed, coverage, and flag-pull ratings. An alternate jersey helps distinguish similar-colored opponents.

| Difficulty | What changes |
| --- | --- |
| Rookie | Slower CPU reactions/reads, more forgiving flag-pull reach and timing, less accurate opposing QB |
| Pro | Familiar v0.3 baseline with team rating differences |
| All-Star | Tighter coverage, smarter CPU reads and play selection, tighter flag-pulling |
| Legend | Fast CPU reads, aggressive coverage, precise manual defense |

Ratings and difficulty affect live play and simulated opponent possessions. Changes to CPU movement speed are modest; timing, positioning and decisions matter.

## Rivalries

| Team | Permanent rival |
| --- | --- |
| Lake City | Red Hawks |
| Chicago Grizzlies | Iowa Twisters |
| Denver Peaks | Phoenix Bolts |
| Miami Sharks | Orlando Comets |
| Seattle Wolves | Portland Pioneers |
| Atlanta Knights | Nashville Foxes |
| Texas Outlaws | Bay City Tide |
| Boston Guardians | Minneapolis Voyagers |
| New York Monarchs | Pittsburgh Forge |
| San Diego Gliders | Las Vegas Orbiters |
| Virginia Captains | Carolina Stallions |
| Wisconsin Frost | St. Louis Beacons |

Each pairing is reciprocal. Rival games count as ordinary regular-season games (no extra scoring or boosts), with a rivalry rematch possible in the playoffs.

## Season mode

1. Click **Season**, select your team and difficulty, then **Start season**. Difficulty is fixed for that season.
2. Play ten regular-season games: your permanent rival in Weeks 1 and 10, plus eight distinct non-rival opponents. The two rivalry games reverse designated home and away, and are highlighted on your schedule. Existing saved seasons retain their original schedules; start a new one to use this format. Every new 24-team season has twelve games per week, and the other eleven are simulated automatically when your result is recorded.
3. Follow the standings, schedule, cumulative statistics and scores. All new games resolve ties with overtime. Teams are ranked by wins plus half a win per tie, then point differential, points scored and stable team ID.
4. All 24 teams qualify. Seeds 1–8 have a first-round bye. Seeds 9–24 play eight Wild Card bowls; the winners join the top eight for the Round of 16. Eight Round of 16 bowls, four quarterfinals, two semifinals, and the Retro Flag Championship follow. Highest remaining seed plays lowest each round.
5. Exhibition, regular-season and playoff ties enter paired overtime. In OT1 and OT2 each offense starts at the opponent's 25; three downs, no punts, and the normal pass-only zones apply. OT2 requires a two-point try after a TD. OT3 onward uses one two-point attempt each from the opponent's ten until one team wins. CPU games use the same phases (bounded two-point fallback for extreme RNG). Eliminated teams can simulate the remaining rounds.
6. Completed games and the league schedule are saved automatically in your browser. Click Season after returning to the game to resume. Unfinished games restart at their opening snap; saves are not synced across browsers/computers. New Season replaces the current season after confirmation.

## New in v0.7 — Legacy Edition

- **Scrolling camera:** a steep diagonal projection shows roughly 20–25 yards in the close running view. In v0.7.1 the camera automatically zooms out to keep the QB, all four receivers and defenders in view during pass routes and tracks the airborne ball and destination. After a catch or handoff it eases back into the close tracking view; receiver labels remain readable and the mini-map shows the changing view. Up/W advances toward the top, Down/S toward the bottom, A/D or left/right move across the field; on defense the attacking direction reverses. Pass by clicking or pressing receiver numbers. Player sprites, original venue art and local weather remain.
- **24 clubs:** eight additional stadiums, playbooks, uniforms, 10 starters and two reserves per team. Ten regular games, reciprocal rivalries, 23 playoff games and 22 distinctive bowl titles. New five-round classes contain 280 prospects and 120 picks. Older 16-team seasons finish with their original 12-team bracket; the next offseason expands (an existing in-progress legacy draft finishes in its original format).
- **Halftime Live:** first-half score, standout, offensive/defensive stats, injury news, latest completed league scores, and revised coaching strategies.
- **On fire:** exceptional plays accumulate momentum (four completions, two catches, touchdown, interception, etc.). A hot athlete receives +8 to attributes (max 99) for the next three plays. Both sides can heat up; displayed flame ring and play notice. Does not permanently change base ratings.
- **Injuries:** one 0.3% chance per completed eligible play (not per frame or player). Severity distribution: 45% minor (1–3 plays), 30% game-only, 18% 1–3 games, 5% 4–8 games, 1.9% season-ending, 0.1% career-ending. Older players can take longer within the same duration band. Recovering multi-game players have a one-game −3 rating adjustment. One offensive and one defensive reserve substitute automatically; if unavailable, a replacement-level emergency player fills the slot. CPU fixtures generate injury reports and adjust subsequent lineups. Injury and roster states save with completed games.
- **Legacy:** career, single-game, and full-season (including playoffs) statistical records; all-time franchise wins, losses, titles and streaks; aging at each offseason, improvement through 29 limited by potential, decline at 30+, retirement at a staggered 33–38 or after career-ending injury. Hall of Fame uses tracked career performance and awards for retired/released players. Replacements keep rosters playable and the draft continues to replace starters. No contract/trade/financial systems yet.
- **Safety:** flag pull, out of bounds or play timeout while holding the ball at or behind one's own goal line awards two to the defense; scoring team starts on its own five in regulation. Overtime preserves paired opportunities. Failed passes/tries are not safeties.
- **Compatibility:** pre-v0.7 scores and tracked stats remain; untracked past seasons and v0.5 box scores are not invented. Older completed franchise histories lack detailed historical box scores. The new all-time archive begins with available games.

## v0.6 features (historical)

- **Player stats and awards:** real pass attempts/completions, passing/rushing/receiving yards and touchdowns, catches, flags, breakups and interceptions from live plays and rules-aware CPU possession logs. Conversion attempts do not count toward individual regular-play stats. The Gazette now highlights weekly offensive/defensive standouts and award favorites. The season dashboard shows cumulative statistical leaders and the top three candidates for MVP, offensive/defensive player, QB, receiver, runner and rookie awards. Coach, best offense and best defense use team standings/scoring; championship MVP is chosen from the winning team's final-game box score. Regular-season awards are final after Week 10. Historical weeks never include later results. Ratings/award points are custom arcade formulas, not NFL voting.
- **Five-round draft:** an optional inaugural preseason draft before Week 1, and an offseason draft after the championship. The 16 teams draft 80 distinct players from a shared pool of 168 fictional prospects. Pick one player per round; CPU teams choose based on positional rating improvement. Offseason order is reverse regular-season standings. A rookie replaces the lowest-rated undrafted veteran at the same position, inherits the jersey number, and becomes an actual starter with individual ratings. Draft progress autosaves. Once all rounds are complete, begin the next season with your updated roster, advancing the calendar year and archiving the previous champion/record/awards. No trades, contracts, reserve players or player aging yet.
- **Sixteen stadiums:** every team has a named custom venue with its own architectural silhouette, crowd/seating colors, turf, track and scoreboard. The scheduled home team hosts each season match (including bowls); in exhibitions your team hosts. A 1650 × 855 canvas replaces the old 1100 × 570 canvas while maintaining the same original diagonal geometry, responsive scaling, keyboard and click controls. Sharper antialiased text alongside original hand-authored 16-bit-style sprites with jersey digits and running frames, chunky painted yard numerals, club crests, colorful end-zone bands and a classic broadcast-inspired score display.
- **Save compatibility:** the existing version-1 saves load with the original roster and 2027 calendar if these are missing. Historical v0.5 scores remain intact; individual player stats were not recorded before v0.6, so awards show how many games have box-score data rather than retroactively inventing player performances. Start a new season for complete award races.

## New in v0.5

- Ten fictional athletes per team (five offensive and five defensive players), with jersey numbers, position-specific ratings and names in the live controls. Open **Team rosters** in a match or the roster on the team/season screen. Individual speed, passing, running, catching, coverage and flag-pull ratings affect play; team ratings still drive league simulation.
- Six offensive plays and three defensive formations for every team. The original Lake City plays remain; each other team has its own names, route geometry and coverage alignments.
- Before kickoff and after two completed possessions per team, select an offensive and defensive strategy. Air Attack improves throw/route speed at a running cost; Ground Control boosts handoff movement at a passing cost. Pressure improves rush speed, Contain improves flag pulls, Ball Hawk improves pass coverage, with tradeoffs. Balanced is neutral. The CPU adjusts its coaching based on team strengths and score. There are still five possessions per team.
- The **Flag Football Gazette** reports on completed weeks, including all eight scores, headlines, your team's result, and standings. Select an older issue to read the archive; it is derived from the saved game results.
- The fictional league begins on September 5, 2027; games are a week apart (including playoffs). Exhibitions show the local date. Weather is simulated (clear, overcast, wind, rain, snow), stable per scheduled fixture; rain and snow affect traction and catching, wind affects throws. No live weather service.
- Declared punts immediately end the drive; after the recap, the receiving team starts on its own five. No kick or return.
- Rare penalties on both teams with visible yellow-flag feedback. Based on [NFL FLAG official playing rules, section XVII](https://nflflag.com/coaches/flag-football-rules): false start, illegal motion, offside, illegal rush, illegal flag pull, offensive/defensive pass interference and flag guarding. About 1.5% per snap and up to 0.8% at eligible pass/flag events. Offensive fouls consume a down; defensive fouls grant a first down (replay a conversion); spot fouls and half-distance enforcement where applicable. The arcade automatically accepts calls, uses whole-yard spots, and omits disqualification/decline rules (safeties added in v0.7).

## Offense

1. Choose a play between downs: three passes or three runs, unique to your team (Lake City retains its original playbook).
2. Press **Space** or **Snap ball**. A run hands off immediately to the running back.
3. Move with **WASD / arrow keys**; right advances downfield along the diagonal. On pass plays, press **1–4**, click a receiver, or use the receiver buttons to throw. The QB cannot cross the line of scrimmage.
4. Move the receiver after a catch. Press **Shift** or **Juke** for one short boost per play. Avoid defenders and stay in bounds.
5. You have four downs to cross midfield, with an optional fourth-down punt. After reaching midfield, you have three downs to score, and must punt on fourth down. Press **P** or the punt button.
6. The orange five-yard strips (yards 25–29 and 55–59) are pass-only zones. Handoffs are disabled; yards after a legal catch are allowed. Legal punts are still permitted.

## Defense

After your drive, the opponent takes possession and attacks toward the left. Choose your team's man, zone, or blitz formation before each snap, then press **Space** or **Start defense**. The computer picks and executes its own offensive plays, following the same rules as Lake City.

| Input | Action |
| --- | --- |
| WASD / arrows | Move your selected blue defender (screen-relative field directions). |
| Tab / 1–5 | Cycle or select a defender; you can also click one of your defenders or a defender button. |
| Space | Pull the flag when near the runner, or contest a pass when the ball is airborne. |
| E | Contest an airborne pass. Get into the passing lane near the descending ball. |
| Shift | Sprint once per play. |

A green ring identifies your selected defender. Your four teammates move and defend automatically. Flag pulling and pass contests by your selected defender require a timed input. Good positioning in front of the receiver increases interception odds; nearby defenders can knock down passes. A breakup consumes a down with no gain; an interception ends the possession.

If you'd rather only play offense, select **Defense: Simulate** before a snap on offense. The opponent's drive then resolves automatically with a recap. The default is **Play**.

## Touchdowns and conversions

Touchdowns are worth six points, followed by one conversion attempt:

| Choose | Ball spot | Legal plays |
| --- | --- | --- |
| 1 point (press 1) | Opponent's 5-yard line | Pass only |
| 2 points (press 2) | Opponent's 10-yard line | Run or pass |

Choose the attempt, choose a legal play, and snap. A successful try adds the chosen points; a failed try earns none. No retries or punts. Your opponent also attempts conversions: the computer chooses the value and you defend the attempt (or it is simulated in Simulate mode).

## Game flow

Each team gets five drives. Field position carries over after turnovers on downs and interceptions; following a score or declared punt, the next team starts at its own five. Review the opponent's possession recap before returning to offense. Win by outscoring the opponent. Touch controls are available on narrow/touch screens.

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
| `src/simulation.ts` | Game rules, live possessions, conversions, ratings/difficulty, overtime, player movement and CPU AI |
| `src/player-stats.ts`, `src/awards.ts`, `src/draft.ts` | Live/simulated box scores, award scoring, draft and franchise history |
| `src/stadiums.ts` | Original team venues and visual themes |
| `src/rosters.ts`, `src/playbooks.ts`, `src/coaching.ts` | Individual players, team playbooks, coaching strategies |
| `src/match-day.ts`, `src/penalties.ts`, `src/news.ts` | Fictional match conditions/dates, penalty enforcement, weekly reports |
| `src/teams.ts` | Sixteen fictional teams, ratings, difficulty profiles and jersey contrast |
| `src/season.ts` | Schedule, league simulation, standings, playoff seeding and versioned saves |
| `src/league-ui.ts` | Match setup, season dashboard, results and browser save/resume |
| `src/opponent.ts` | Rules-aware simulated opponent possessions |
| `src/coverage.ts` | Pass breakup and interception probability |
| `src/projection.ts` | World-to-screen diagonal camera transform |
| `src/main.ts` | Phaser rendering, controls, scoreboard |
| `src/style.css` | Responsive interface |
| `tests/` | Deterministic game-rule and coverage tests |
| `e2e/` | Browser tests |
| `docs/GAME_DESIGN.md` | Design and playtesting roadmap |

## Earlier v0.6 scope (historical)

Simplified arcade rules on a 60-yard field. Punts are declared, not kicked; interceptions end the possession without a return. Coverage and CPU play-calling are tunable arcade mechanics, not real-world statistics. One saved franchise per browser; no in-progress match saves, individual career totals, player aging or skill progression, multiplayer, franchise management, controller mapping, real player/team licensing, sound or cloud sync yet. Difficulty and team ratings are first-pass arcade tuning parameters, not final competitive balance. All graphics are drawn procedurally; all teams and plays are original.

Contributions should be made on feature branches and reviewed in pull requests. See [AGENTS.md](AGENTS.md).
