# LEGACY Basketball project rules

## University requirements

- Solo university project due December 21, 2026.
- Use plain HTML, CSS and JavaScript in `public/`. Use Node.js and Express with a root-level `server.js`.
- Keep the GitHub repository public and the app deployable on Vercel Hobby. Use free dependencies and services.
- Validate input on the server and present meaningful, actionable frontend errors.
- Support desktop and mobile layouts with accessible navigation and controls.
- Persist game saves in localStorage. Present actual save state and clearly label unavailable features.
- Maintain README.md, AGENTS.md, TESTING.md and the development roadmap. Record only checks actually run and their results.
- Run relevant checks and commit and push completed milestones.

## Architecture

- Keep Express composition in `server.js` and endpoint handling and request validation in `src/routes/`.
- Keep simulation rules independent of Express, the DOM and localStorage. Add business modules as gameplay work introduces real callers.
- Share player and team generation, attributes, progression, game and season simulation, and historical statistics across modes. Build recruiting, drafting, contracts and trades as domain rules that operate on shared data.
- Use stable IDs and explicit state transitions so later modes can exchange players, teams and results within one universe. Pass a seeded random source into simulation logic and test the effect of decisions on outcomes.
- Keep browser storage access in the save module. Version persisted data and preserve existing saves when changing the format. Keep frontend rendering reusable and use textContent for save names and other untrusted text.
- Make decisions affect outcomes through basketball rules. Track consequences, progression and history so users can understand results and replay with different strategies.
- Follow ROADMAP.md and implement only the scope of the active milestone.

## MyCareer gameplay

- Create a Git recovery checkpoint before substantial career refactors.
- Surface required scenes through Home and preserve the active decision or possession during save replay.
- Resolve school games, practice scrimmages and grassroots games through the shared possession engine. Keep varsity and club statistics separate while feeding both into scouting.
- Identify fictional school ratings, rosters, club memberships, tournament formats and eligibility approximations in the interface or documentation.
- Resolve live half-court inputs on the server with the same fixed-step rules used by the preview. Persist input commands and derive the resulting box score through the shared engine.
