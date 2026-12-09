# LEGACY Basketball

LEGACY Basketball is a browser basketball simulation in development. MyCareer follows a player's career, College Dynasty puts you in charge of a college program, and MyGM puts you in charge of a professional franchise.

The app includes the homepage, browser save storage and a Simulation Lab powered by the shared possession engine. All three game modes are in development.

## Run locally

Use Node.js 22 and npm.

```sh
npm ci
npm start
```

Open http://localhost:3000. Use `npm run dev` to restart the server when JavaScript files change. Set `PORT` to use a different port.

`GET /api/health` returns HTTP 200 with `{"status":"ok"}`.

## Simulation Lab

Open [Simulation Lab](http://localhost:3000/simulation-lab.html) after starting the server. Select a level and two fictional teams. Enter a seed to replay a matchup on the same engine version, or leave it empty to generate a seed. Results include period scores, box scores, team totals and player of the game.

### Simulation API

- `GET /api/teams` returns the competition rules and team summaries grouped by level. It excludes internal player data such as potential.
- `POST /api/simulate` accepts a JSON object with distinct `homeTeamId` and `awayTeamId` from the team catalog, a `level` of `highSchool`, `college` or `pro`, and an optional unsigned 32-bit integer `seed`.

```sh
curl http://localhost:3000/api/simulate \
  -H 'Content-Type: application/json' \
  -d '{"homeTeamId":"harbor","awayTeamId":"summit","level":"college","seed":16}'
```

The response includes the actual seed, rules, duration in seconds, period scores, winner ID, home and away stats, player of the game and a summary. Shot percentages are 0–100, with `null` indicating zero attempts. Errors return an HTTP status and a JSON `error` message.

### Engine boundaries

`src/simulation/` contains seeded roster generation, position-based ratings, competition rules, possessions and box-score aggregation. Player heights are in inches and weights are in pounds. The game runner uses fresh runtime state for every game. It returns stats without writing standings, player history or saves. Hidden potential and development traits are data for future progression systems.

The rules are presets for balancing fictional teams. Clock time is allocated at the possession level, rotation minutes are targets, and an emergency lineup can retain a fouled-out player if a team drops below five eligible players. Detailed clock management, tactical substitutions and calibrated real-world distributions are future work.

## Deploy on Vercel Hobby

Import the GitHub repository into a Vercel Hobby account for this university project. Use the repository root and the automatically detected Express defaults. The root `server.js` exports the app and Vercel serves assets from `public/`. No build step, environment variables or paid services are required. After deploying, check the homepage, `/api/health`, and a seeded game in Simulation Lab on the deployment URL.

[Vercel Express documentation](https://vercel.com/docs/frameworks/backend/express)

## Project layout

- `server.js` composes Express, the API router and static serving.
- `src/routes/` contains the HTTP API.
- `src/simulation/` contains reusable basketball models, rules and simulation logic.
- `public/` contains the HTML, CSS, artwork and native JavaScript modules.
- `public/js/components/` contains reusable DOM rendering.
- `public/js/saves.js` owns the versioned localStorage format.
- `test/` verifies HTTP, saves, generation and simulation behavior.

Saves belong to the current browser and origin. A local development save and a Vercel save live in separate storage. The homepage can display existing valid saves. Creating a game and resuming play require a playable mode.

See [AGENTS.md](AGENTS.md) for project rules, [ROADMAP.md](ROADMAP.md) for milestone order and [TESTING.md](TESTING.md) for verification.

Hero artwork was generated with the built-in image tool and is stored locally in `public/assets/arena.jpg`.
