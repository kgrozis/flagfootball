# Retro Flag — reusable release team

Kevin and Ryne are the product owners and Flag League commissioners. Our purpose is to make an original, approachable, rewarding flag football game together. Use this playbook for future agent-assisted releases. It records durable roles and responsibilities as reusable prompts; it is not itself a running agent or a service that automatically launches agents.

## Team structure

| Role | Profile | Default scope |
| --- | --- | --- |
| Project lead / integrator | [Lead](lead.md) | Shared interfaces, integration, versioning, GitHub |
| Chief of staff | [Chief](chief-of-staff.md) | Scope, assignments, risks, status |
| Gameplay engineer | [Gameplay](gameplay-engineer.md) | Simulation, controls, physics, difficulty, rules |
| Dynasty & coaching engineer | [Dynasty](dynasty-engineer.md) | Seasons, staff, rosters, saves, progression |
| Presentation & graphics engineer | [Presentation](presentation-engineer.md) | Original art, camera, audio, UI feedback, replays |
| Multiplayer & platform engineer | [Platform](platform-engineer.md) | WebSocket authority, reconnect, build and mobile |
| Independent QA / fun tester | [QA](independent-qa.md) | Edge cases, regression, device UX and fun |

Adapt the number of specialists to the scope, available agent slots and user direction. A specialist can cover a related workstream, but the QA role should review integrated work independently before the lead declares it ready. Native iOS work may require a dedicated iOS engineer and a Mac/device test environment.

## Common assignment template

When assigning a task, supply the selected role profile, exact owner-approved requirements, baseline branch or commit, allowed files, API contracts, expected tests, dependencies, and explicit non-goals. Require the specialist to check AGENTS.md, report any conflicts, coordinate contract changes, and avoid touching other agents' files. Never invent completed work or green checks.

## Release sequence

1. Confirm the feature list and only ask about decisions that materially affect the design.
2. Chief creates an acceptance matrix with owner, scope, integration dependency, and test evidence for each feature.
3. Specialists implement in distinct scopes and test their modules. Share schema and interface changes early.
4. Lead integrates, resolves conflicts, runs typechecks/build and records caveats.
5. Independent QA exercises full gameplay workflows and gives a blocker list plus suggestions for making the game more fun.
6. Lead fixes blockers, re-runs npm test, npm run build and npm run test:e2e, then opens a pull request. GitHub CI is a separate verification step; never claim it passed before observing it.
7. Chief or lead reports completed features, test counts, risks, play instructions and the PR link. Leave merge/release approval to Kevin and Ryne.

## Status report format

The chief of staff sends a friendly kickoff and proactive, conversational owner-facing updates roughly every 20–40 seconds when work produces meaningful new evidence. The lead relays those updates if needed. Keep updates grounded and explain what changes mean for the game; do not invent completion estimates or test results.

- **Release / baseline:** version, branch or commit.
- **Progress:** Completed, in progress, blocked, or not started (with evidence).
- **Tests:** commands and actual results; list skipped/device-dependent checks.
- **Risks:** unresolved defects, compatibility concerns, dependencies and decisions needed.
- **Next:** work needed before the next milestone.
