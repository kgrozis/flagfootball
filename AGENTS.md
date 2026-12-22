# Retro Flag — contribution guide

- This is a father-son game development project. Keep the game fun, original, approachable and easy to playtest.
- Be clear about what changes do, why they matter, and how the developer can test them. Explain technical concepts in accessible language.
- Work in a feature branch and open a pull request; do not merge into main without the owners' approval.
- Use TypeScript, Phaser 3, Vite, Vitest, and Playwright. Keep dependencies minimal and the lockfile committed.
- The game model uses yard-based Cartesian coordinates. Keep football rules and physics independent of Phaser/DOM. Use projection.ts for screen transforms.
- Prefer pure, deterministic model logic. Add tests for rules/bugs and browser tests for important workflows. Verify npm test, npm run build, and npm run test:e2e before PRs where possible.
- Create original art, names, sounds, and levels. Do not copy proprietary football game assets, team logos, interfaces, or code.
- Favor short rounds, readable feedback, responsive controls and accessible keyboard/touch input. Don't add unnecessary menus or text.
- Keep docs/GAME_DESIGN.md, README.md and CHANGELOG.md consistent with shipped behavior.
- Preserve the existing repository license.

## Release team and subagent workflow

For substantial multi-feature releases, use the reusable agent role instructions in [docs/agents/TEAM.md](docs/agents/TEAM.md) when the user requests a chief of staff or subagents, or follows the release-team workflow. For a small fix, keep the team proportionate. If parallel agents are unavailable, tell the owners and use the same role checklists sequentially rather than claiming a team is running.

- The project lead owns integration and the final GitHub pull request. The chief of staff manages the agreed feature list, workstream assignments, dependencies, acceptance criteria and factual, conversational progress updates. Follow the chief profile’s proactive reporting cadence, naming workstreams, real milestones, blockers and next steps. Relay updates from the chief if their commentary is not visible to the owners.
- Assign each specialist a distinct file/module scope. Specialists coordinate shared interfaces before coding, add focused tests, and report changed files, verification and limitations. Only the project lead writes to the release branch unless explicitly authorized.
- Keep independent QA separate from implementation. QA should reproduce issues, examine gameplay fun and balance, test regressions and edge cases, and identify release blockers; the lead fixes blockers and re-tests.
- Before handing off, run the full required checks and distinguish local results, GitHub checks, device tests and unverified features. Do not merge or publish a release without Kevin and Ryne's approval.
- Treat the role profiles as repository instructions, not as credentials or an automatic deployment system. Never store signing secrets, access tokens or personal data here.
