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
