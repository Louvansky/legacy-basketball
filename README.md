# LEGACY Basketball

LEGACY Basketball is a browser basketball simulation in development. MyCareer follows a player's career, College Dynasty puts you in charge of a college program, and MyGM puts you in charge of a professional franchise.

The app includes the homepage, browser save storage and a Simulation Lab powered by the shared possession engine. MyCareer has a playable four-year high-school career. College Dynasty and MyGM are in development.

## Run locally

Use Node.js 22 and npm.

```sh
npm ci
npm start
```

Open http://localhost:3000. Use `npm run dev` to restart the server when JavaScript files change. Set `PORT` to use a different port.

`GET /api/health` returns HTTP 200 with `{"status":"ok"}`.

## MyCareer High School

Open [MyCareer](http://localhost:3000/mycareer.html) to play freshman through senior year at one of 16 real schools across nine states. The regional and national-prep tracks use a configurable 22-game regular season with a tournament. Rosters, ratings, affiliations within the simulated league, schedules, eligibility and game results are fictional or simplified gameplay rules.

Choose full simulation, interactive key moments or bulk simulation up to the next required decision. The career includes GPA and eligibility, off-court choices, rotation reports, offseason training and recovery, school transfer offers, AAU tryouts and games, camp invitations, recruiting visits and senior signing. The national prospect ranking covers an 81-player fictional graduating class. Other teams play offscreen each round and the dashboard reports actual simulated results. Recruiting, transfer rules, camps, and summer circuits are modeled at a smaller scale than real basketball.

The public catalog uses real school identities drawn from these references:

- New Jersey school identities. [NJSIAA boys basketball classifications](https://www.njsiaa.org/sites/default/files/documents/2024-12/b-basketball-2024-2026.pdf) · [St. Benedict’s Prep varsity basketball](https://www.sbp.org/gray-bee-athletics/teams/boys-varsity-basketball)
- Southern California school identities. [CIF Southern Section boys basketball](https://cifss.org/allcifss/2025-26-boys-basketball/)
- National program identities. [Metro Classic teams](https://metroclassicbasketball.com/teams.html) · [Montverde Athletics](https://mvasports.com/sports/mens-basketball/schedule/2026-27?grid=true) · [National prep league background](https://www.axios.com/2021/05/25/high-school-basketball-league-teens-nba)

Continue Game on the homepage links to localStorage saves. Version 1 careers remain playable. Complete the original freshman season and select **Continue into offseason** to copy player attributes, statistics and history into a separate version 2 save. The selected real school begins with new team relationships.

The Express API validates and replays the versioned history to reconstruct the career, including any paused possession. `GET /api/career/schools` supplies the real schools and valid positions. `POST /api/career/season` accepts `{ version, profile: { name, schoolId, position, seed }, commands }` and an optional legacy import for version 2. Versioned replay rules should be maintained across changes to schedules, engine rules or choice effects.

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
