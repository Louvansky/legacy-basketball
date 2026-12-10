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

Open [Player Builder](http://localhost:3000/player-builder.html) to create a player and start at one of 112 schools, including 99 in New Jersey. The four-step builder previews the actual starting ratings and projected ceilings used in the career. It supports 24 archetypes, compatible secondary styles, custom allocation, physical measurements, starting background and difficulty.

New Jersey is split into regional scheduling pools. Each program gets a 22-game schedule, with local games, a limited showcase slate, and modeled county, prep and sectional postseason opportunities. The school search filters geography, school type, conference, prestige, track and projected role. School names, locations and available affiliations come from published sources. Program ratings, generated rosters, results, postseason formats and scouting evaluations are simulation data.

New careers use a 561-player generated graduating class. Recruiting distinguishes measured ability, production, scouting visibility and long-term upside. Playing time, opponent strength, efficiency, two-way production and summer performance can move the player between discovery stages. College identities are real, while offers, roster needs, eligibility and aid outcomes follow simplified game rules. The mode ends after senior signing or graduation.

Offseasons include age-dependent growth, a position and archetype review, transfers, training, recovery, AAU tryouts and games, and camp invitations. The amateur events use fictional rosters and schedules. Recognizable event names represent simulated opportunities.

School and event references:

- [NJSIAA boys basketball classifications](https://www.njsiaa.org/sites/default/files/documents/2024-12/b-basketball-2024-2026.pdf) contains the 2026–27 and 2027–28 tables under an older URL. [NJSIAA conference membership directory](https://www.njsiaa.org/sites/default/files/documents/2025-10/lc-schools-list-for-web.pdf) uses its September 2025 snapshot.
- [Super Essex Conference](https://secconferencenj.com/) and the [Newark Board of Education school directory](https://www.nps.k12.nj.us/schools/) supplement the Essex school list. [Marion P. Thomas athletics](https://www.mptcs.org/community/athletics), [BRICK Gateway Academy](https://www.gatewayacademy.org/) and the [Newark Vocational varsity schedule](https://www.nps.k12.nj.us/nwv/wp-content/uploads/sites/133/2025/11/NVO-Schedule-25-26-Plain-Text.pdf) document additional program identities. [Newark Data Science athletics](https://www.nps.k12.nj.us/data-science/student-life/teams-athletes/26-27-athletic-program/) verifies its boys basketball program. An empty conference field means a membership was not recorded. Classification entries do not establish a current year’s official varsity schedule.
- Out-of-state programs were carried forward from the [CIF Southern Section](https://cifss.org/allcifss/2025-26-boys-basketball/), [Metro Classic](https://metroclassicbasketball.com/teams.html) and [Montverde Athletics](https://mvasports.com/sports/mens-basketball/schedule/2026-27?grid=true).
- [NCAA New Jersey Athletic Conference directory](https://web3.ncaa.org/directory/orgDetail?id=891), [Essex County College Athletics](https://catalog.essex.edu/student-life-activities/athletics/) and the [NBPA Top 100 Camp](https://top100camp.com/about/) describe representative recruiting and event pathways.

Continue Game on the homepage opens localStorage saves. Versions 1 and 2 still replay their original schedules. A completed version 1 career can still continue its offseason in a separate version 2 save. Version 3 saves continue in the expanded league. The builder creates version 4 saves with the daily life simulation.

`GET /api/career/schools` serves the legacy school selection. `GET /api/career/builder` serves the expanded program catalog. `POST /api/career/season` validates and replays the versioned save. Version 3 adds the player builder fields to `profile.build`. The browser previews the build with the same rules the server uses.

## MyCareer daily life

New careers start on September 1, 2026. The builder adds a household background, personality, goal, jersey number and an optional dating setting. The **Home** briefing surfaces decisions and the next game. **Basketball**, **My Life**, and **Career** organize the rest of the experience. The phone is available from the header. My Life handles today’s time, academics, health and routines. Basketball’s Development view handles the weekly skill priority, workouts and progress. Calendar jumps and bulk games stop at required personal events. The main career panel shows the next scheduled basketball event.

**Continue to next situation** leads from one meaningful event to the next. The preseason introduces a position battle with a training plan, an eight-minute scrimmage, a coach evaluation, and a teammate follow-up. You can play key possessions, simulate the same scrimmage, or observe. The actual practice line can move the projected rotation and remains separate from varsity statistics. Academic and personal situations can appear between those stages, including delayed follow-ups. Unresolved situations stay available after navigation or a reload.

The **Development** view supports gradual skill progression, training venues, a free-throw timing drill, decision-based film study and simulated workouts. Fatigue, skill limits, program resources and work habits affect progress. Rest and rehabilitation change readiness, and an injury keeps the player out until simulated clearance. Sustained practice plus varsity production can unlock a signature ability.

The **Phone** holds fictional contacts, conversations, a social feed and a simulated wallet. Work, venue costs, savings and cosmetic shoes use in-game money. Activity choices and messages affect relationships, academics or readiness. Course records and graduation credits appear in **Academics**. Prior save versions preserve their existing replay rules. New life careers start with Balanced management. Older version 4 careers can enable story events and the updated routines from **My Life → Routines & settings** without rewriting earlier actions. Basketball focused and Balanced take care of routine preparation and recovery. Full life simulation leaves more days and minor checkpoints under manual control. The setting does not grant ratings or recruiting advantages.

See [MECHANICS.md](MECHANICS.md) for the integration audit and remaining limits.

The current module has one fully staged position-battle storyline, a compact cast, three signature skills, two development drills, a playable scrimmage, cosmetic shoes and modeled health and school rules. Deeper recruiting conversations and teammate storylines, real NIL rule modeling, and additional style options remain future work.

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

### Play the integrated varsity and AAU path

Start a new career in Player Builder and select Marion P. Thomas Charter in Newark. Use **Home** to progress through preseason conversations, preparation, the position battle, a varsity game and a conversation with an opposing prospect. Advance through the season to reach spring club tryouts and a summer tournament. An unsuccessful tryout can lead to a local reserve offer. Tryout scoring, club minutes, standings, scouting evidence and future school discussions all use the resulting state.

In games, **Watch live** advances between live checkpoints, **Play key moments** pauses for tactical decisions, and **Simulate remaining game** completes a game already in progress. The half-court display shows the current lineup and recorded shots. It uses a simplified layout. Live decisions and their consequences survive a reload. New builds enable this path by default. Existing saves keep their original progression rules.

Incoming freshmen, graduating seniors, independent player development and transfer evaluations change fictional school rosters between seasons. New Jersey public sectional and group rounds, nonpublic draws and independent prep paths use simplified gameplay eligibility and brackets. Program histories reflect simulated results. Club names, rosters and circuit memberships are fictional, and the modeled summer tournament uses pool play and finals. [NJSIAA boys and girls basketball](https://www.njsiaa.org/sports/basketball-boys-girls) · [Nike EYBL](https://nikeeyb.com/)

### Take control on the half court

From a key moment in a new MyCareer save, choose **Take control**. Use the arrow keys or the on-screen direction pad. Shoot with Space or the Jumper button and aim to release at the gold mark. Drive closer before choosing Finish, or use Pass or Screen when the defender cuts off the lane. On defense use Contest while staying near the ball handler. Movement, separation and timing change the odds of the next possession. The server resolves the outcome and updates the real box score.

Use the phone to make plans with a friend or ask a teammate to train. They can suggest a different day or turn down a request. Accepted plans appear on Home and use actual career time. Timed free throws and catch-and-shoot drills keep personal bests and feed skill development. Varsity milestones and previous matchup results come from played games.

### Starting roles and career pace

New MyCareer saves compare the prospect's basketball skills, physical fit and positional competition with their school's generated roster. A clear starter can open the season in the lineup. A prospect far behind the rotation can have zero projected varsity minutes and still receive spot minutes when game circumstances allow. Schools use the same comparison rules and field different fictional rosters. The original rotation rules remain active in existing saves.

Player Builder offers seven starting basketball backgrounds. Choose one or use the weighted random option. An exceptional incoming player can make the preseason watch list, while varsity rankings and scholarship decisions still need scouting evidence. Primary scorers get more usage and may draw traps if teammates offer limited spacing.

Home can advance to the next situation or game. Faster options can advance the calendar a week or simulate toward a tournament or AAU while preserving unresolved choices. Routine preparation uses existing routines. Use free time through the existing activities and phone, including asking your coach about a spring AAU recommendation.
