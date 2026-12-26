# Changelog

## 1.4.0 — Legends: Game Day

- Original native 96 × 96 player sprites with improved hair, jerseys, accessories, skin/body diversity, side flags, pass-style-specific releases, and jumping catches; logical field footprint and inputs unchanged.
- Skippable roster-matched animated team entrances; event-aware breakaway, turnover, touchdown, halftime, overtime and championship cards. Distinct venue canopy/seating patterns, event-aware video boards, animated perimeter ribbons, tinted lights, cloud/sun patches, wet turf, crowd banners and neutral spectator sections.
- Ten distinct, persistent, role-compatible archetypes: Gunslinger, Field General, Speed Demon, Route Artist, Clutch Performer, Ball Hawk, Flag Snatcher, Iron Man, Playmaker and Energizer. Bounded live effects, approximate possession simulation factors, and roster/draft metadata.
- Pregame coach speaks to available players and opponents using chosen strategy and ratings; winning coach awards up to four merit-based game balls with actual stats and defeats/ties receive evidence-based coaching feedback. Optional browser read-aloud.
- Receiver-safe quarterback-focused dynamic framing and replay pass animations.
- Cache static field and stadium artwork between venue/quality changes to avoid replaying thousands of Canvas drawing commands each frame; skip hidden stadium rendering in menus. Browser gameplay checks advance bounded simulated animation time rather than depending on runner frame rate.
- Preserves flag football rules, star abilities, prior save progression, and private online matches.

## 1.3.0 — League Legends: HD Edition

- Expanded original 64 × 64 athlete artwork, directional animations (6–12 unique pose frames), diving animation, and matching broadcast portraits.
- More detailed original venues, crests, crowd attire, turf and field architecture, event-aware stadium video boards and mascot behavior, weather-aware lighting and shadows, snow breath and footprints, rain splashes, diving particles and championship fireworks.
- Four persistent graphics quality presets, dynamic/full-field/broadcast live cameras, and selectable solo replay compositions; renderer uses the same field geometry at every backing-store resolution.
- Pre-snap hot routes and double moves, play-action fake handoffs, defensive disguise, authoritative online tactical validation and reconnect compatibility.
- Dynasty player chemistry, personalities, morale, weekly training, contract terms/extensions/expiry, coordinator and head-coach movement, and rivalry trophies/history.
- Standard-mapped gamepad match controls with analog deadzone, button-edge actions, and neutral reconnect/modal behavior. Menus remain keyboard/touch/mouse.
- Chief of staff reports conversational, factual milestones and blockers more proactively; reusable profile updated.
- No change to existing core football rules, original team identities or league formats. Native mobile packaging remains future work.

## 1.2.0 — Game Day Edition

- Bullet, touch and lob passes, pump fakes, diving flag pulls and more adaptive defense.
- Dedicated halftime coaching and pregame opponent scouting reports.
- Custom offensive play editor, Two-Minute Drill and Practice modes.
- Six unlockable coach skills in three XP-based branches; effective staff bonuses in played and simulated expanded dynasty games. Draft combine drills and limited scouting interviews reveal hidden rookie potential.
- Animated refs, sideline staff and reserves; real postgame highlight clips and announcer's Three Stars of the Game.
- Multiplayer reconnection and mobile-web/iOS preparation.
- Fix simulated CPU drives exceeding the quarter clock and repeated interception-return sprint refresh.
- Reusable chief-of-staff and subagent role profiles, linked from AGENTS.md.
- Preserves original HD-2D presentation, dynasty progression and existing core football rules.

## 1.1.0 — Next Generation Edition

- Original 64 × 64 athlete sprite art with eight facing directions, action poses, individual appearance, jersey numbers and animated flags.
- Stadium-specific architecture, enhanced turf and field markings, animated video boards and mascots.
- Thousands of animated spectators in cached sections, dynamic stadium lights and athlete shadows, enhanced weather effects and cosmetic haze.
- TV-inspired broadcast graphics, player introductions, touchdown celebrations and cinematic slow-motion replay.
- Retains the diagonal adaptive camera, readable possession and control cues, existing football rules, dynasty saves and online exhibitions.

## 1.0.0 — Commissioners Edition

- Flag League commissioners: Ryne and Kevin; original 32-bit-inspired player graphics, stadium/fan identity and crowd animation, and breakaway/score announcer.
- Twelve offensive plays and six defensive formations per team, QB/defensive audibles before snap (Q), and assigned rushers cannot intercept.
- Twenty yards per first down (goal-to-go inside 20); four downs before midfield, three after crossing, with existing punt/pass-only rules. Applied to live, online and simulated games.
- Elite difficulty increased, with faster reads, coverage, accuracy, pursuit and narrower user timing windows; Hall of Fame remains hardest.
- One rated star per team, positional ability bonuses, and corresponding simulation rating effects.
- Custom team/uniform/stadium/fan branding for existing franchise slots; configurable solo quarter length, 16/32-team playoffs, Comet Cup, penalty and injury settings; portable JSON dynasty backup/import.
- Existing saved dynasties and online exhibitions retained, standard online branding.

## 0.9.0 — Rivalry Edition

- Expanded league: 40 teams, two conferences of four five-team divisions, 20 games plus a bye, two named divisional rivals each, 32 championship qualifiers and eight-team Comet Cup. Division/conference trophies and neutral postseason venues.
- Four 3-minute quarters and 80×35-yard field, regulation interception returns and pick-sixes, six difficulty settings, weather-aware play selection, larger sprites, more spectators and celebration graphics.
- HC/OC/DC careers, owner goals, job security, firing and offseason offers; 25-player rosters, 15-round draft, $180M expanded cap, age-weighted eight-level injuries, and injury reports.
- The classic 24-team format remains playable; old saves expand in the offseason.

- Adaptive defensive formations, zone threat tracking and predictive runner pursuit; receiver scramble drill continues routes into open space until the QB throws.
- Original procedural chiptune music and gameplay sound cues, with independent saved mute controls.
- Animated timeout coach: two per team per half, random +5%, neutral or −5% ratings for three completed plays.
- Blue fatigue warning and exclamation point below 55% stamina, including replay sprites.
- Private two-player WebSocket exhibition rooms, server-authoritative physics and scoring, separate movement/controls, team timeouts and substitutions. Node host command and LAN/internet deployment guide.
- Model and two-browser regression tests; solo dynasty and rules retained.

## 0.8.1 — Visual Polish

- Gold possession ring under the actual ball carrier, including the CPU; separate from the green selected-player ring.
- Oversized, high-contrast laced football and short airborne motion trail, hand-height launch/catch, zoom-aware visuals and replay support.
- Balanced 45-degree diamond projection with unchanged yard-space controls, pointer targeting and adaptive framing.
- Camera bounds account for the larger ring, flight arc and trail; no changes to rules, ratings, or season saves.

## 0.8.0 — Dynasty Edition

- Atlantic and Continental conferences, three divisions each, 15 games per team / 180 regular-season games, 7–8 home dates, rival twice, all 24 playoff spots.
- $96M annual salary cap, position-matched trades, free-agent replacement signings, releases, transaction ledger and offseason free-agent pool.
- Simulate an entire week or playoff round with scores, individual statistics, injuries and news; weekly Elo-style power rankings and playable/simulatable conference All-Star Game.
- True home/away labels, home-club momentum meter and three-play rating power-up; day/night exhibition choice, scheduled night games and floodlights.
- Center snap-and-release from offensive slot 3; situational flag guarding; increased difficulty across every level.
- Stamina-based rating effects, manual pre-snap and halftime substitution, CPU fatigue substitutions, replay last completed play without simulation mutation.
- Rotated diagonal projection by another 15 degrees with adaptive camera, larger pixel sprites and contrasting exposed flag belts.
- Legacy 10-week schedules and older 16-team saves continue to their offseason; existing records and stats are retained.

## 0.7.1

- Adaptive passing camera keeps the quarterback, all receivers, defenders and airborne ball in frame; eases back in after the catch or handoff.
- Receiver labels and click targeting adapt to zoom, and the minimap and weather effects follow the actual viewport.
- Regression tests for all team pass routes, mirrored defense, long routes and clicking a receiver at wide zoom.

## 0.7.0

- 24 teams, 120 regular-season fixtures, all-team bracket with eight first-round byes, 22 bowls and championship; all 24 stadiums and playbooks.
- Five-round 120-pick draft, 280 prospects, aging, potential, retirement, career records and Hall of Fame.
- Two reserves, rare injuries (including 4–8 games, season-ending and exceptionally rare career-ending), recovery and Gazette reports.
- Hot streaks temporarily boost individual live ratings and render flame indicators.
- NCAA-inspired overtime for all games, mandatory two-point tries in OT2 and alternating two-point tries in OT3+, plus two-point safeties.
- Halftime broadcast with score, standout, stats, injury and league reports plus coaching adjustments.
- Steeper diagonal field and smoothly tracking 20–25-yard camera, minimap, screen-oriented keys and click targeting.
- Legacy 16-team schedules and brackets preserved until the next offseason.

## 0.6.0

- Individual live and simulated box scores; regular-season leaders, weekly players of the week and award favorites, season winners and championship MVP.
- Award coverage in the Gazette, including historic weeks; player stats in the season roster.
- Five-round rookie draft (optional preseason or after each championship), 168 prospects and 80 selections, actual roster replacement and persistent draft progress.
- Continue the franchise into successive calendar years with revised rosters and an archive of championships/record/awards.
- Sixteen named original stadiums with unique architectural motifs, colors, turf, tiers and marquees; scheduled home team hosts.
- 1650 × 855 canvas, sharper labels, improved stadium and sprite detail, broadcast scoreboard refresh. Original hand-authored 16-bit-style player sprites, jersey digits, field numerals, colored end-zone bands and team crests.
- v0.5 saves supported; no fabricated historical box scores.

## 0.5.0

- 160 fictional named athletes with position, jersey and meaningful attributes; roster views on setup, match and season dashboard.
- Six custom offensive plays and three defensive formations per team, with unique route geometry and alignments.
- Pregame and halftime offensive/defensive strategy selection, with actual movement, passing, flag and coverage effects; CPU coaching.
- Declared punts award the receiving team possession at its own five with no kick animation.
- Weekly Flag Football Gazette with grounded headlines, game reports, scores and archived issues.
- Fictional weekly game dates and simulated weather (movement, catch, passing effects and precipitation visuals).
- Rare NFL FLAG-inspired penalties with enforcement, yellow flag feedback, and live/simulated possession support.
- Existing season save format, schedule, rivalry and playoff behavior retained.

## 0.4.0

- Sixteen original selectable teams with uniforms, endzones and five gameplay ratings.
- Rookie, Pro, All-Star and Legend difficulty profiles; higher levels read formations and coverage more effectively.
- Standalone exhibition matchup selection and 10-game league season (80 scheduled games); eight permanent rivalries, with home/away rematches in Weeks 1 and 10 and eight other distinct opponents.
- Live standings, auto-simulated league fixtures, player schedule, season statistics and automatic browser save/resume.
- Twelve-team seeded playoff bracket with four first-round byes, reseeding and championship; paired overtime in tied live playoff games. Ten original bowl names for the preliminary playoff games.
- Preserve all v0.3 gameplay, defensive playbook, legal down/punt rules, no-run zones and conversions.
- Additional season, team, difficulty, browser workflow and mobile tests.

## 0.3.0

- Play both offense and defense; the Red Hawks choose and execute their own legal offensive plays.
- Three defensive formations, controllable defenders, manual timed flag pulls, pass contests/interceptions, and a sprint.
- One-point pass-only conversions from the five; two-point run/pass conversions from the ten. Opponent converts after touchdowns as well.
- Optional simulated defensive possessions, updated possession recap, mirrored field direction and turnover field position.
- Conversion and defensive statistics, touch controls and additional rules/browser tests.

## 0.2.0

- Six-play playbook, picking passes and handoff runs between downs.
- Position-aware defensive pass breakups and interceptions with probabilistic outcomes.
- Quarterback cannot advance past the line of scrimmage.
- Three downs to score after midfield, mandatory fourth-down punt; optional fourth-down punt before midfield.
- Five-yard pass-only zones before midfield and the goal line.
- Updated HUD, play types, route diagrams, orange field strips, punt animation, and rush/defensive/punt stats.
- Simulated opposing offensive possessions with field position after punts, scores and turnovers, a play-by-play recap, opponent scoreboard, and win/loss/tie at the end of five drives per side.
- Expanded unit and browser tests.

## 0.1.0

- Original diagonal pixel-style field and player art.
- Five-on-five offensive challenge with three plays and selectable receivers.
- Passing, receiver control, flag pulling, interceptions, sideline and touchdown logic.
- Five-drive challenge, down/yardage display, touchdown and passing statistics.
- Keyboard and touch controls.
- TypeScript / Phaser / Vite project, simulation unit tests, browser smoke checks, CI and optional manual Pages deployment.
