# LEGACY Basketball

LEGACY Basketball is a browser basketball simulation in development. MyCareer follows a player's career, College Dynasty puts you in charge of a college program, and MyGM puts you in charge of a professional franchise.

The app includes the homepage, browser save storage and a Simulation Lab powered by the shared possession engine. MyCareer has a playable freshman season. College Dynasty and MyGM are in development.

## Run locally

Use Node.js 22 and npm.

```sh
npm ci
npm start
```

Open http://localhost:3000. Use `npm run dev` to restart the server when JavaScript files change. Set `PORT` to use a different port.

`GET /api/health` returns HTTP 200 with `{"status":"ok"}`.

## MyCareer High School

Open [MyCareer](http://localhost:3000/mycareer.html) to create a freshman at one of four fictional schools. The shortened district season has six regular-season games and one or two postseason games. Choose full simulation, interactive key moments, or bulk simulation up to the next required decision. Academic eligibility in this mode is a simplified game rule.

The timeline shows the effects of training, academic and family commitments, coach and teammate choices, media availability and recovery. The season includes standings, scouting averages and the latest box score. Continue Game on the homepage links to careers saved in this browser.

Career saves contain a versioned profile, seed and action history in localStorage. The Express API validates and replays the history to reconstruct the career, including any paused possession. `GET /api/career/schools` supplies the fictional schools and valid positions. `POST /api/career/season` accepts `{ version: 1, profile: { name, schoolId, position, seed }, commands }`. Older histories may need versioned replay rules if a future milestone changes the engine or calendar.

Transfer windows, AAU, camps, recruiting, NIL, injury management and multi-year careers are future milestones. This repository currently has no real high school program dataset.

## Simulation Lab

Open [Simulation Lab](http://localhost:3000/simulation-lab.html) after starting the server. Select a level and two fictional teams. Enter a seed to replay a matchup on the same engine version, or leave it empty to generate a seed. Compare the teams' offense, defense, pace, coaching and chemistry before tip-off. Open player profiles to see an archetype, role, overall rating and attributes. Single-game results include period scores, player plus/minus, DNPs, team totals and player of the game. Select 10, 100 or 1,000 games to compare win rates, pooled shooting percentages, team averages and player averages per appearance.

### Simulation API

- `GET /api/teams` returns competition rules, supported batch sizes, and team summaries with public player profiles grouped by level. Hidden potential remains server-side.
- `POST /api/simulate` accepts a JSON object with distinct `homeTeamId` and `awayTeamId` from the team catalog, a `level` of `highSchool`, `college` or `pro`, and an optional unsigned 32-bit integer `seed`.
- `POST /api/simulate/batch` accepts the same matchup plus a numeric `count` of 10, 100 or 1000. Each successive game increments the starting seed with 32-bit wraparound. The selected home team stays home. The endpoint returns aggregate results, accepts one active batch per server instance and applies a 10-second processing deadline.

```sh
curl http://localhost:3000/api/simulate \
  -H 'Content-Type: application/json' \
  -d '{"homeTeamId":"harbor","awayTeamId":"summit","level":"college","seed":16}'
```

The response includes the actual seed, rules, duration in seconds, period scores, winner ID, home and away stats, player of the game and a summary. Shot percentages are 0–100, with `null` indicating zero attempts. Errors return an HTTP status and a JSON `error` message.

### Engine boundaries

`src/simulation/` contains seeded roster generation, position-based ratings, competition rules, possessions and box-score aggregation. Player heights are in inches and weights are in pounds. The game runner uses fresh runtime state for every game. It returns stats without writing standings, player history or saves. Hidden potential and development traits are data for future progression systems.

The rules are presets for balancing fictional teams. Clock time is allocated at the possession level, rotation minutes are targets and substitutions are evaluated at possession boundaries and after foul-outs. Role, positional fit, stamina, form, foul trouble and score context shape lineup selection. Plus/minus credits the five players on court for each scoring event. An emergency lineup can retain a fouled-out player if a team drops below five eligible players. Detailed clock management, scheme-specific matchups and calibrated real-world distributions are future work.

## Deploy on Vercel Hobby

Import the GitHub repository into a Vercel Hobby account for this university project. Use the repository root and the automatically detected Express defaults. The root `server.js` exports the app and Vercel serves assets from `public/`. No build step, environment variables or paid services are required. After deploying, check the homepage, `/api/health`, and a seeded game in Simulation Lab on the deployment URL.

[Vercel Express documentation](https://vercel.com/docs/frameworks/backend/express)

## Project layout

- `server.js` composes Express, the API router and static serving.
- `src/routes/` contains the HTTP API.
- `src/simulation/` contains reusable basketball models, rules and simulation logic.
- `src/career/` contains the freshman calendar, career decision rules and game moment prompts.
- `public/` contains the HTML, CSS, artwork and native JavaScript modules.
- `public/js/components/` contains reusable DOM rendering.
- `public/js/saves.js` owns the versioned localStorage format.
- `test/` verifies HTTP, saves, generation and simulation behavior.

Saves belong to the current browser and origin. A local development save and a Vercel save live in separate storage. The homepage can display existing valid saves. Creating a game and resuming play require a playable mode.

See [AGENTS.md](AGENTS.md) for project rules, [ROADMAP.md](ROADMAP.md) for milestone order and [TESTING.md](TESTING.md) for verification.

Hero artwork was generated with the built-in image tool and is stored locally in `public/assets/arena.jpg`.
