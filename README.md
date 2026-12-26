# Retro Flag 🏈

**v1.4 — Legends: Game Day**

An original 5-on-5 arcade flag football game with a diagonal elevated field, pixel-style players, selectable offensive plays and defensive formations, 40 original teams, a full league season, and six difficulty levels. Built as a father-son project.

## What's new in 1.4

- **Next-generation retro presentation:** original 96 × 96 source athlete art (2.25× the source pixels of v1.3) keeps the same on-field footprint. More detailed faces, body builds, accessories, flowing flags, distinct bullet/touch/lob throws and jumping catches. The team entrance shows the actual roster's original artwork; **Skip** or start the game at any time. Broadcast cues celebrate breakaways, turnovers, touchdowns, halftime, overtime and the championship. Replays retain original throw style. Stadiums have distinct canopy/seat patterns, animated video-board graphics, club-specific lighting, weather-sensitive turf, crowd banners and split-supporter neutral sections.
- **Player archetypes:** every player has a stable, position-appropriate archetype, separate from the one-per-team star ability. Traits affect real actions in play and are displayed in team rosters, draft and roster management. Simulated possessions approximate attack/defense traits; live play uses individual mechanics. Existing rosters and saves retain player identities and migrate missing traits.
- **Coach's locker room:** pregame briefing names available players, a plan based on selected strategies, opponent threats, and rating-based matchups to target. A win awards a random 1–4 game balls to eligible recorded positive contributors (fewer if necessary); a loss or tie praises actual standouts and provides specific improvement advice. You can read every speech or select **Listen** where browser text-to-speech is supported. Departing the speech never changes score or clock; Three Stars and halftime coaching remain in place.
- **Safe dynamic camera:** the passing view favors the quarterback when space permits, while the visible area still fits the entire receiver group and the ball. Use Full field or Broadcast if you prefer a wider view.

### How to play 1.4

- On the pregame screen, read the coach's lineup and matchup advice. Change offense or defense strategy to see an updated speech. Select **Start game** when ready.
- Open **Team rosters** to see each player's archetype and its perk; during live play the pass/defender buttons have trait descriptions. Make substitutions to fit your game plan.
- After the final score, read the coach's game balls or locker-room pep talk alongside the announcer's Three Stars and solo highlights. The game balls are based only on the selected team's actual match statistics, not permanent ratings.
- Continue using the Low/Medium/High/Ultra quality options; the larger source art uses a capped cache. Static stadium geometry is baked once per match/venue/quality signature, while players, weather, and other live effects stay dynamic. 1.4 remains HD-2D, not a rewritten 3D engine. Physical-device performance has not been certified.

See [the 1.4 acceptance plan](docs/v1.4-plan.md) for scope, test evidence and deferred work.

## What's new in 1.3

- **HD-2D, upgraded:** original, more detailed 64 × 64 player sprites in eight directions, with 6–12 pose frames, varied faces/builds/numbers, prominent flags and a dedicated dive animation. Enhanced team venues, weather-sensitive turf, grandstands, moving shadows, crowds, video boards and athlete portraits. Cosmetic snow breath and footprints, rain splashes, diving turf particles and championship fireworks add atmosphere. No change to the yard-based rules engine or the original diagonal projection.
- **Graphics presets and cameras:** select Low (1100 × 570), Medium (1650 × 855, the default), High (2200 × 1140), or Ultra (3840 × 1990, an experimental 4K-wide backing store) from the match toolbar. Dynamic follows the ball while fitting the passing pocket and receivers; Full field stays wide; Broadcast gives a roomier pursuit view. Preferences are local and persist. Solo replay offers Auto, Wide, Pursuit and Close framing with slow motion. These are not different 3D viewpoints.
- **New on-field tactics:** pre-snap receiver hot routes, including slant-and-go and out-and-up double moves; play action with a fake handoff that keeps the ball with the QB and briefly delays throwing; show man, zone or blitz on defense before executing the selected coverage. Play action cannot be used in pass-only zones or stacked with a pump fake. Hot routes, play action and disguise reset with the down. Online tactics use the server's role/phase checks; disguise is visual deception, not concealed data against a modified client.
- **Dynasty depth:** player chemistry, personalities and morale, bounded effects on play and simulation, one weekly training session (including byes and eligible playoff rounds), player development toward potential, contract years/negotiation and expiring contracts, coordinator recruitment with staff movement history, and rivalry series trophies based on actual scores. Existing season saves migrate; old seasons retain their schedule.
- **Gamepad support:** standard-mapped gamepads control gameplay in compatible browsers alongside keyboard/touch. Menus still use mouse, keyboard or touch; physical controller support and device frame rates are not certified.

### How to play 1.3

- Before snapping a pass, select a receiver in **Hot route receiver**, then choose a route; the field diagram changes immediately. **Play action** enables a fake handoff on eligible downs. Wait until the passing controls activate, then throw. On defense, pick the actual call, then use **Show coverage** to disguise the pre-snap alignment.
- On a standard Xbox-style / PlayStation-style controller: left stick or D-pad moves. A / Cross snaps, pulls a flag or continues; in the QB pocket A/B/X/Y (Cross/Circle/Square/Triangle) target receivers 1–4. Left bumper audibles before the snap or pump fakes; right bumper jukes/sprints. Triggers cycle plays/coverages before the snap. On defense B/Circle dives, X/Square contests a pass and Y/Triangle switches defender. A/B choose the extra point. Start calls timeout; Back/Share declares a legal punt. Neutralize the stick/buttons after reconnecting.
- In **Season**, open Player development, Contract negotiations, League coaching carousel and Rivalry trophies & history to manage your club. Training is a once-per-week decision; standalone Training practice remains separate from dynasty. Pick boosts based on actual player needs.
- Start on Medium or Low for older/mobile devices; High/Ultra use more resources. No guaranteed 60 FPS or physical iOS performance claims.

See [the 1.3 acceptance plan](docs/v1.3-plan.md) for scope, evidence and deferred work.

## What's new in 1.2

Game Day Edition keeps the HD-2D look of 1.1 and adds more choices on the field, in the locker room and throughout a dynasty.

- **Advanced playmaking:** choose a fast, flat bullet, a balanced touch pass (the original default), or a high-arcing lob. Create openings with pump fakes and attempt a diving flag pull on defense. The defense adapts to observed play tendencies, not hidden future play choices.
- **Coach your team:** dedicated halftime coaching complements the original offense/defense strategy selection. Pick a focused adjustment to give the team a temporary second-half boost. Before exhibition or season games, open the **Pregame scouting report** for opponent strengths, threats and matchup-based tactical advice.
- **Coaching skill trees:** expanded 40-team dynasty coaches earn 2 XP for each completed game and 1 extra for a win, including simulations. Unlock two skills per branch (Leadership, Offense, Defense), costing 3 XP and then 6 XP with a prerequisite. These raise effective staff ratings and count in played and simulated games. Training survives season changes and job moves.
- **Draft combine:** every available prospect shows a fictional 40-yard time, shuttle time and position drill. Potential is normally hidden; spend a limited scouting interview to reveal it. The expanded draft provides 24 interviews, the classic draft 8. Drafted players' underlying potential shapes offseason development.
- **Create-a-Play and drills:** make and save custom offensive plays, or practice with standalone training and a Two-Minute Drill challenge without affecting a saved dynasty.
- **Game-day broadcast:** animated sideline officials, coaches and reserves; a postgame reel of up to three real recorded solo plays; and the announcer's Three Stars of the Game, based on the actual individual box score of both teams (fewer than three if not enough players have positive contributions).
- **Online continuity:** reconnect to the same private exhibition during a short reconnect window without restarting the score or game clock. Custom plays and postgame highlight replay are local solo features.
- **Mobile web:** device-neutral directional input, touch-size controls, safe-area viewport support, and clearing held movement on app/tab background prepare for iPhone/iPad play. This is not a native iOS app; physical-device testing and packaging remain future work.

### How to play 1.2
- Pick **Bullet**, **Touch** or **Lob** before throwing. Press **F** (or Pump fake) once per down; wait briefly before passing. On defense, **G** (or Dive pull) lunges toward the runner once per down with a recovery risk.
- Open **Create a Play** to draw or preset each of four receiver routes; name and save up to six local offensive concepts. Start a new solo match to see them. Runs still obey pass-only zones.
- **Training** opens offensive/defensive practice (repeat each play at the same spot) or a timed 7–0 comeback in Q4. These modes never update a dynasty.
- At halftime, pick a locker-room talk for a four-play boost: rally (+4 all skill ratings), offense (+8 passing/catching/rushing), defense (+8 coverage/flags), or recovery (+18 stamina and +4 speed). Adjust offense and defense strategy, then start the second half.
- After a final score, the announcer reveals the top three recorded contributors; choose a saved highlight to watch an actual solo play again.

See [the 1.2 acceptance plan](docs/v1.2-plan.md) for feature scope and verification.

## What's new in 1.1

Retro Flag keeps its diagonal 2D arcade view and existing football rules, but upgrades the entire visual presentation.

- **HD-2D athletes:** original 64 × 64 pixel-art textures, eight-direction movement, distinct faces, hair and body shapes, animated uniform flags, and action-specific poses. The gold possession ring, green control cue, blue fatigue warning and receiver labels remain easy to identify.
- **Game-day atmosphere:** richer field textures and markings, distinctive venue architecture, animated stadium video boards, cheering team mascots and thousands of spectators that react to the match. Dynamic stadium lighting, athlete shadows and improved precipitation and atmospheric haze set the scene for day, night and changing weather conditions.
- **Broadcast presentation:** TV-inspired match graphics, player introductions, touchdown celebrations and a cinematic instant replay of the last recorded solo play. Open **Instant replay** after a completed play; the replay slows down passes and the final action, smoothly tracks the players and ball, and can be closed without changing the result.
- **Compatibility:** this is a presentation upgrade, not a new physics engine. Existing rosters, dynasties, rules, controls and private online exhibitions remain in place. Online matches still do not record local instant replays.

## What's new in 1.0

- **Commissioners Ryne and Kevin:** league masthead, expanded original playbooks, and pre-snap QB/defensive audibles.
- **Star players:** each franchise's highest-rated starting athlete earns a positional ability. The primary skill gets +8 and a secondary skill +3 (cap 99) during play; printed roster ratings remain unchanged. Fast simulations use adjusted aggregate ratings.
- **Game presentation:** original 32-bit-inspired sprites with finer fabric, face and flag detail; star badges, unique stadium branding, fan clubs and five crowd personalities. Winning seasons, current score and momentum influence crowd activity. A commentator appears for breakaways and scores, with speech when browser voice is available and sound is enabled.
- **League creator:** open **Customize** to replace the branding of any existing franchise slot (the schedule, rivals, roster and playbook identity stay intact). Choose team name, abbreviation, uniform colors, stadium name, architecture, turf, grandstand tiers and fan club. Designs apply to new solo games; online rooms use standard teams so both peers see the same branding.
- **League settings:** select 1–5 minute quarters, 16- or 32-team championship playoffs, optional bottom-eight Comet Cup, penalties and injuries. The classic format retains its five-drive structure and playoff size. Changes are saved with new seasons. Use **Export save** and **Import save** in Customize to move a dynasty and its designs between computers; only completed season progress is saved, not a live match.
- **Rules & challenge:** 20 yards per first down in both field formats; stronger Elite CPU with more precise throws, closer coverage, quicker pursuit and tighter user input windows. Hall of Fame remains the hardest setting.

The new art is original and procedural, rather than 3D or imported game artwork. Teams, customized designs and neutral venues use the same underlying presentation system. Spectators are rendered in animated sections to keep the game practical in a browser; cloud- and night-time haze is a visual effect, not a new weather rule.

## Play locally

Requirements: Node.js 22.12+ (or Node 24) and npm.

```sh
git clone https://github.com/kgrozis/flagfootball.git
cd flagfootball
# Optional: to play the v1.4 feature branch before it merges:
# git switch --track origin/feature/retro-flag-v1.4
npm ci
npm run dev
```

Open the URL printed by Vite (usually http://localhost:5173). Leave the server running while playing.

## Exhibition, difficulty and teams

The game opens in a familiar Lake City vs. Red Hawks exhibition on Pro. Select **Exhibition** in the header to choose either side from all 40 fictional teams and pick a difficulty. Teams have unique colors, passing, rushing, speed, coverage, and flag-pull ratings. An alternate jersey helps distinguish similar-colored opponents.

| Difficulty | What changes |
| --- | --- |
| Rookie | Slower CPU reactions/reads, more forgiving flag-pull reach and timing, less accurate opposing QB |
| Pro | Faster pressure and stronger coverage than v0.7 |
| All-Star | Tighter coverage, smarter CPU reads and play selection, tighter flag-pulling |
| Legend | Fast CPU reads, aggressive coverage, precise manual defense |
| Elite | Faster reads, stronger coverage, tougher flag/contest timing and improved CPU accuracy |
| Hall of Fame | Most challenging CPU reactions and accuracy |

Ratings and difficulty affect live play and simulated opponent possessions. Changes to CPU movement speed are modest; timing, positioning and decisions matter.

## Classic league rivalries (legacy format)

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

## Season mode — expanded v0.9

- **40 teams** in Atlantic and Continental conferences, four divisions of five in each. Each club plays 20 regular-season games over 21 weeks (10 home, 10 away), with one bye and two permanent divisional rivals played home and away. Rivalries have original names.
- By default, 32 championship qualifiers (16 per conference), five single-elimination rounds, conference champions and a neutral-site Retro Flag Championship. The bottom eight compete for the separate Comet Cup, a three-round tournament. In 1.0, select 16 or 32 qualifiers and optionally disable the Comet Cup at season creation. Division titles follow regular-season standings. All postseason games after the opening round are at neutral sites.
- New season defaults to the expanded league. Existing 16- and 24-team seasons continue until their offseason, which expands to 40. The classic 24-team format is also available for a new season.
- Staff: HC career rating, hireable OC/DC, season win goal, changing job security, chance of firing, offseason offers and trophy collection. Accept a new job after completing the season, before the draft. Coordinator ratings affect live offense and defense.
- 25-player roster (10 starters plus 15 reserves), $180M fictional annual salary cap, 15-round draft with 600 picks and 1,050 prospects, injury reports, age-dependent injury risk and eight levels (minor, quarter, game, 1–2 games, 3–5, 6–10, season-ending, career-ending). First 80 eligible prospects displayed per draft position filter.
- Simulate a week, including your bye, or play the next game. Weekly rankings, newspaper, awards, the All-Star exhibition, and existing dynasty features remain.

## Timed football

New exhibitions, expanded seasons, and online games use an 80 × 35-yard field (midfield 40) and four quarters (3 minutes by default; 1–5 minutes configurable in solo games). Live play runs the clock; eligible inbounds plays also use a 10-second runoff. Paused play selection, timeouts and conversions do not consume clock. Finish the current play and any conversion before a quarter ends. Half two begins with away-side possession, halftime coaching and refreshed timeouts. A tie enters the existing paired-possession overtime. Classic matches retain the original 60-yard, five-drive format.

Interceptions may be returned in regulation: the intercepting side controls the runner; move toward the opposite end zone, with flag pulls available to the former offense. A pick-six earns six points and a conversion try. Returns are not available during overtime or conversions. Weather affects passing, running and CPU play calls. Larger sprites, additional spectator terraces and touchdown celebration graphics improve the field presentation.


## New in v0.9 — Rivalry Edition

- **Smarter defense:** Pro, All-Star and Legend adapt coverage to your recent snaps, defend repeated runs or deep passes, lead moving ball carriers and track threats in their zones. Rookie remains more forgiving. Defenders still react to throws rather than seeing a future pass in advance.
- **Receiver scramble drill:** once a receiver reaches the end of a designed pass route, they look for open field, avoid nearby defenders and other receivers, and keep moving until the QB releases the ball. On a thrown pass they follow the current route so the QB can lead them accurately.
- **Coach timeouts:** call a timeout before a snap on offense or defense. Each team has two per half; the coach rises from the bottom and gives three phrases. Each call privately shuffles exactly one +5%, one neutral and one −5% rating effect. Choose a phrase to reveal the effect for the next three completed live plays, including conversion attempts. It applies to all six player ratings (bounded to 1–99); a new timeout replaces instead of stacking with the previous one. Declared punts and pre-snap fouls do not use up live-play effects. Halftime refreshes timeouts and clears the old effect; no additional overtime timeouts. Simulated opponent plays approximate the effect on pass/run success.
- **Fatigue warning:** players below 55% stamina glow blue with a blue-bordered exclamation point above their head; the substitution list identifies tired starters too. Swap them with reserves before the next snap or at halftime.
- **Audio:** original synthesized chiptune music and in-game cues for snaps, passes, catches, flags, turnovers, touchdowns, timeouts and the final score. Music and sound have separate on/off controls, remembered per browser. Audio starts after a user clicks or presses a key.
- **Online play:** private two-player real-time exhibition rooms with all 40 teams, shared scores, human offense and defense, timeouts, fatigue, substitutions, penalties, conversions and overtime. Existing dynasty saves remain local and unchanged.

### Playing online with two computers

**On the same home network:**

1. On one computer, run `npm ci` and `npm run dev` from the repository. Leave it running. The Vite server listens on the local network.
2. Open the **Network** URL printed by Vite on both computers (for example, `http://192.168.1.10:5173`). If the network URL isn't shown, find the host's LAN IP in macOS System Settings → Network → Wi-Fi → Details. Do not use `localhost` on the second computer.
3. Click **Online play** on the host, choose home and away teams and day/night, then **Create room**. Send the displayed invite link or eight-character code to the other player. They click **Online play**, enter the code, and **Join room** (the invite link pre-fills it).
4. The host begins on offense and guest begins on defense. Both control their player simultaneously using the usual WASD/arrows, pass/switch keys, space and shift. The offense selects the play and snaps; the defense selects coverage, switches players with 1–5/Tab and pulls flags or contests passes. Control switches naturally when possession changes. Either player may advance a completed play/possession.
5. Either team may call a timeout before a snap. Only that team chooses its coach message. Both clients wait while that choice is pending. The clock/ratings/score are shared by the server.

**Across the internet:** run the Node app on a hosting service that supports WebSockets using:

```sh
npm ci
npm run build
npm run start:online
```

The server serves the built client and its same-origin WebSocket endpoint on port 4173 by default (or the hosting service's `PORT` environment variable). Configure HTTPS and WebSocket upgrades at the host, preserving the original Host header; both players use the same public HTTPS URL. GitHub Pages is static and supports only solo play. Online rooms require a live Node server; this release doesn't provision one on the public internet. Rooms are temporary and restricted to two players. An unexpected disconnect pauses the match for up to 60 seconds; automatic reconnection or reloading the same tab restores the original seat. Explicitly leaving, exceeding the grace window, or restarting the server ends the room. There is no login, matchmaking, remote dynasty, persistent online save or online replay. The match uses fixed Pro tuning and balanced strategies for both seats.

## New in v0.8.1 — Visual polish

- **Gold possession ring:** a large bright gold ellipse beneath the player holding the football, on either side. It starts at the center before the snap, follows the quarterback, runner or receiver with possession, and disappears while the ball is in flight. The smaller green ring still identifies your selected player when they do not have the ball.
- **Airborne football:** a larger laced football (36 world pixels wide versus 14 previously, scaling up further when zoomed out), with a contrasting outline, raised arc and a short motion trail. This is visual only: timing, aiming, catching, flag pulls and other football rules are unchanged. Snaps and handoffs remain quick and visible.
- **Diamond field:** the longitudinal and cross-field axes each sit at 45° to the horizontal and vertical axes. Upright players, the adaptive camera, receiver clicks, field mini-map and instant replay work with the new projection. Movement remains W/S along the field and A/D across it (offensive direction reverses when defending).
- Saves and the full v0.8 dynasty features are unchanged.

## v0.8 — Dynasty Edition

- **Conferences and scheduling:** Atlantic and Continental conferences, three four-team divisions each, 180 regular-season games. Every team plays 15 games, all teams qualify for the existing postseason, and the first eight overall seeds still receive byes. Existing 10-game seasons and legacy 16-team brackets are preserved through their offseason.
- **Front office:** a fictional $96M annual hard cap across all 12 rostered players. Annual salaries are based on ratings; rookies are cheaper. In the Dynasty front office select a player, a move and a target. Trades are same-position, one-for-one; the CPU rejects unusually lopsided offers and both teams must remain under the cap. Sign free agents in place of a same-position player, or release a player and fill the spot with a $1M replacement. Injured players cannot be moved; trades/signings close during the draft and playoffs. Released veterans return to the persistent free-agent pool, not the Hall of Fame. These are annual salary figures, not multi-year guaranteed contracts, and the CPU responds to trade proposals rather than initiating them.
- **Simulate week / round:** resolve a whole week without playing, including your team's score and real simulated box score, injury events, standings, weekly news and award races. For playoff byes and elimination use the existing simulate-round action.
- **Power rankings:** a weekly Elo-style rating responds to results, opponent strength, margin and venue; preseason starts with a small team-rating prior. Division standings and league-wide playoff seeds are visible separately.
- **All-Star Game:** after the regular season, play or simulate an Atlantic vs. Continental exhibition using the best healthy available players by position, ranked from regular-season stats and overall rating. The outcome saves separately; it does not change league standings, career stats or playoff seeding.
- **Center:** the FLEX in offensive slot 3 now aligns over the ball, snaps it to the QB, then releases as receiver 3. Run plays show a quick exchange from center to quarterback to runner, and the right sweep uses receiver 4.
- **Fatigue and substitutions:** use **Manage substitutions & stamina** before a snap or at halftime. Swap any available starter with the unit's reserve; low stamina reduces all six attributes. Active players tire as plays develop; inactive players recover, and halftime restores 22 stamina. CPU clubs automatically rotate tired starters. Stamina resets after the match (injuries retain their existing recovery rules).
- **Crowd momentum:** the actual stadium home team starts at 40/100. Positive plays raise the meter, negative plays lower it, and the defense benefits when the offense struggles. Reaching 100 boosts the home team's ratings by +6 (max 99) for three plays, then resets the meter to 35. It works for the CPU if you are away, alongside the individual on-fire system.
- **Field and broadcast:** the yard projection rotates 15° further toward a diagonal while preserving adaptive zoom, larger crisp player sprites, contrasting hip flags and upright player labels. All four difficulty levels have been increased while retaining their progression. Flag guarding now has an additional situational chance during a juke near a defender; ordinary flag-guarding calls remain rare.
- **Day/night and road games:** choose Home/Away and Day/Night in exhibition setup. Season schedules show home/away status, host venue and scheduled day/night kickoff. Night games have darker stadium grounds and original floodlight towers. The visiting club uses an alternate jersey when needed.
- **Instant replay:** click Instant replay on a completed live play to watch the recorded players, ball and camera in slow motion. Close replay to return to the result; only the last live play is retained and no stats or game events are re-executed. Short or pre-snap penalty plays may have no replay.

## v0.7 — Legacy Edition (historical)


- **Scrolling camera:** a steep diagonal projection shows roughly 20–25 yards in the close running view. In v0.7.1 the camera automatically zooms out to keep the QB, all four receivers and defenders in view during pass routes and tracks the airborne ball and destination. After a catch or handoff it eases back into the close tracking view; receiver labels remain readable and the mini-map shows the changing view. Up/W advances toward the top, Down/S toward the bottom, A/D or left/right move across the field; on defense the attacking direction reverses. Pass by clicking or pressing receiver numbers. Player sprites, original venue art and local weather remain.
- **24 clubs:** eight additional stadiums, playbooks, uniforms, 10 starters and two reserves per team. Ten regular games, reciprocal rivalries, 23 playoff games and 22 distinctive bowl titles. New five-round classes contain 280 prospects and 120 picks. Older 16-team seasons finish with their original 12-team bracket; the next offseason expands (an existing in-progress legacy draft finishes in its original format).
- **Halftime Live:** first-half score, standout, offensive/defensive stats, injury news, latest completed league scores, and revised coaching strategies.
- **On fire:** exceptional plays accumulate momentum (four completions, two catches, touchdown, interception, etc.). A hot athlete receives +8 to attributes (max 99) for the next three plays. Both sides can heat up; displayed flame ring and play notice. Does not permanently change base ratings.
- **Injuries:** one 0.3% chance per completed eligible play (not per frame or player). Severity distribution: 45% minor (1–3 plays), 30% game-only, 18% 1–3 games, 5% 4–8 games, 1.9% season-ending, 0.1% career-ending. Older players can take longer within the same duration band. Recovering multi-game players have a one-game −3 rating adjustment. One offensive and one defensive reserve substitute automatically; if unavailable, a replacement-level emergency player fills the slot. CPU fixtures generate injury reports and adjust subsequent lineups. Injury and roster states save with completed games.
- **Legacy:** career, single-game, and full-season (including playoffs) statistical records; all-time franchise wins, losses, titles and streaks; aging at each offseason, improvement through 29 limited by potential, decline at 30+, retirement at a staggered 33–38 or after career-ending injury. Hall of Fame uses tracked career performance and awards for retired/released players. Replacements keep rosters playable and the draft continues to replace starters. No contract/trade/financial systems yet.
- **Safety:** flag pull, out of bounds or play timeout while holding the ball at or behind one's own goal line awards two to the defense; scoring team starts on its own five in regulation. Overtime preserves paired opportunities. Failed passes/tries are not safeties.
- **Compatibility:** pre-v0.7 scores and tracked stats remain; untracked past seasons and v0.5 box scores are not invented. Older completed franchise histories lack detailed historical box scores. The new all-time archive begins with available games.

## v0.6 features (historical)

- **Player stats and awards:** real pass attempts/completions, passing/rushing/receiving yards and touchdowns, catches, flags, breakups and interceptions from live plays and rules-aware CPU possession logs. Conversion attempts do not count toward individual regular-play stats. The Gazette now highlights weekly offensive/defensive standouts and award favorites. The season dashboard shows cumulative statistical leaders and the top three candidates for MVP, offensive/defensive player, QB, receiver, runner and rookie awards. Coach, best offense and best defense use team standings/scoring; championship MVP is chosen from the winning team's final-game box score. Regular-season awards are final after the final scheduled week (Week 15 in v0.8). Historical weeks never include later results. Ratings/award points are custom arcade formulas, not NFL voting.
- **Five-round draft:** an optional inaugural preseason draft before Week 1, and an offseason draft after the championship. The 16 teams draft 80 distinct players from a shared pool of 168 fictional prospects. Pick one player per round; CPU teams choose based on positional rating improvement. Offseason order is reverse regular-season standings. A rookie replaces the lowest-rated undrafted veteran at the same position, inherits the jersey number, and becomes an actual starter with individual ratings. Draft progress autosaves. Once all rounds are complete, begin the next season with your updated roster, advancing the calendar year and archiving the previous champion/record/awards. No trades, contracts, reserve players or player aging yet.
- **Sixteen stadiums:** every team has a named custom venue with its own architectural silhouette, crowd/seating colors, turf, track and scoreboard. The scheduled home team hosts each season match (including bowls); in exhibitions your team hosts. A 1650 × 855 canvas replaces the old 1100 × 570 canvas while maintaining the same original diagonal geometry, responsive scaling, keyboard and click controls. Sharper antialiased text alongside original hand-authored 16-bit-style sprites with jersey digits and running frames, chunky painted yard numerals, club crests, colorful end-zone bands and a classic broadcast-inspired score display.
- **Save compatibility:** the existing version-1 saves load with the original roster and 2027 calendar if these are missing. Historical v0.5 scores remain intact; individual player stats were not recorded before v0.6, so awards show how many games have box-score data rather than retroactively inventing player performances. Start a new season for complete award races.

## New in v0.5

- Ten fictional athletes per team (five offensive and five defensive players), with jersey numbers, position-specific ratings and names in the live controls. Open **Team rosters** in a match or the roster on the team/season screen. Individual speed, passing, running, catching, coverage and flag-pull ratings affect play; team ratings still drive league simulation.
- Twelve offensive plays and six defensive formations for every team in v1.0. The original Lake City plays remain; each other team has its own names, route geometry and coverage alignments.
- Before kickoff and after two completed possessions per team, select an offensive and defensive strategy. Air Attack improves throw/route speed at a running cost; Ground Control boosts handoff movement at a passing cost. Pressure improves rush speed, Contain improves flag pulls, Ball Hawk improves pass coverage, with tradeoffs. Balanced is neutral. The CPU adjusts its coaching based on team strengths and score. There are still five possessions per team.
- The **Flag Football Gazette** reports on completed weeks, including all eight scores, headlines, your team's result, and standings. Select an older issue to read the archive; it is derived from the saved game results.
- The fictional league begins on September 5, 2027; games are a week apart (including playoffs). Exhibitions show the local date. Weather is simulated (clear, overcast, wind, rain, snow), stable per scheduled fixture; rain and snow affect traction and catching, wind affects throws. No live weather service.
- Declared punts immediately end the drive; after the recap, the receiving team starts on its own five. No kick or return.
- Rare penalties on both teams with visible yellow-flag feedback. Based on [NFL FLAG official playing rules, section XVII](https://nflflag.com/coaches/flag-football-rules): false start, illegal motion, offside, illegal rush, illegal flag pull, offensive/defensive pass interference and flag guarding. About 1.5% per snap and up to 0.8% at eligible pass/flag events. Offensive fouls consume a down; defensive fouls grant a first down (replay a conversion); spot fouls and half-distance enforcement where applicable. The arcade automatically accepts calls, uses whole-yard spots, and omits disqualification/decline rules (safeties added in v0.7).

## Offense

1. Choose a play between downs: six passes or six runs, unique to your team. Press **Q** or **QB audible** before snapping to cycle to another legal play.
2. Press **Space** or **Snap ball**. A run hands off immediately to the running back.
3. Move with **WASD / arrow keys**; W/up advances downfield along the diagonal, S/down retreats and A/D move across the field. On pass plays, press **1–4**, click a receiver, or use the receiver buttons to throw. The QB cannot cross the line of scrimmage.
4. Move the receiver after a catch. Press **Shift** or **Juke** for one short boost per play. Avoid defenders and stay in bounds.
5. Gain 20 yards to earn a new first down (or reach the goal line if closer). Before midfield you have four downs with an optional fourth-down punt. Once you cross midfield on a drive, you have three downs per series and must punt on fourth down. Press **P** or the punt button.
6. The orange five-yard strips (the five yards before midfield and the goal line) are pass-only zones. Handoffs are disabled; yards after a legal catch are allowed. Legal punts are still permitted.

## Defense

After your drive, the opponent takes possession and attacks toward the left. Choose one of your team's six man, zone, or blitz formations before each snap (or use **Q** to audible), then press **Space** or **Start defense**. The computer picks and executes its own offensive plays, following the same rules as Lake City.

| Input | Action |
| --- | --- |
| WASD / arrows | Move your selected blue defender (screen-relative field directions). |
| Tab / 1–5 | Cycle or select a defender; you can also click one of your defenders or a defender button. |
| Space | Pull the flag when near the runner, or contest a pass when the ball is airborne. |
| E | Contest an airborne pass. Get into the passing lane near the descending ball. |
| Shift | Sprint once per play. |

A green ring identifies your selected defender. Your four teammates move and defend automatically. Flag pulling and pass contests by your selected defender require a timed input. Good positioning in front of the receiver increases interception odds; nearby defenders can knock down passes. Assigned rushers may bat the pass down but cannot intercept. A breakup consumes a down with no gain; an interception changes possession after any return.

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

Future agent-assisted releases use the [reusable development team](docs/agents/TEAM.md) and [repository contribution guide](AGENTS.md).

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
| `src/teams.ts` | Forty fictional teams, ratings, difficulty profiles and jersey contrast |
| `src/season.ts` | Schedule, league simulation, standings, playoff seeding and versioned saves |
| `src/dynasty.ts` | Hard cap, free agents, trades, releases, transaction history |
| `src/conferences.ts`, `src/allstar.ts` | Conference schedule, power rankings, all-star showcase |
| `src/fatigue.ts`, `src/team-momentum.ts`, `src/replay.ts` | Match stamina, crowd power-ups and replay buffer |
| `src/league-ui.ts` | Match setup, season dashboard, results and browser save/resume |
| `src/opponent.ts` | Rules-aware simulated opponent possessions |
| `src/coverage.ts` | Pass breakup and interception probability |
| `src/projection.ts` | World-to-screen diagonal camera transform |
| `src/main.ts` | Phaser rendering, controls, scoreboard |
| `src/hd-athletes.ts` | Original HD-2D athlete textures and animation |
| `src/hd-stadium.ts`, `src/hd-atmosphere.ts` | Stadium art, field texture, mascots, crowd and weather/lighting |
| `src/hd-broadcast.ts`, `src/hd-replay.ts` | Broadcast presentation and cinematic replay |
| `src/v12-gameplay.ts` | Pass styles, halftime adjustments and custom play validation |
| `src/scouting.ts`, `src/coach-skills.ts`, `src/draft-combine.ts` | Opponent scouting, coach training and prospect combine |
| `src/match-presentation.ts`, `src/highlight-reel.ts`, `src/three-stars.ts` | Animated sideline, real postgame highlights and game-star selection |
| `src/style.css` | Responsive interface |
| `tests/` | Deterministic game-rule and coverage tests |
| `e2e/` | Browser tests |
| `docs/GAME_DESIGN.md` | Design and playtesting roadmap |

## Earlier v0.6 scope (historical)

Original arcade rules; declared punts are not kicked. Classic games use 60 yards and possession-ending interceptions, whereas expanded games use 80 yards and regulation returns. Coverage, injuries, weather, coaching and CPU play calling use custom arcade formulas, not real-world statistics. One locally saved franchise per browser; no in-progress match saves, cloud sync, controller mapping, or multiplayer dynasty yet. Online exhibition requires a reachable Node host. All graphics, teams, music and plays are original. Difficulty and timing deserve continued playtesting.

Contributions should be made on feature branches and reviewed in pull requests. See [AGENTS.md](AGENTS.md).
