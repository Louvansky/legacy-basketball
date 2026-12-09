# LEGACY Basketball

LEGACY Basketball is a browser basketball simulation in development. MyCareer follows a player's career, College Dynasty puts you in charge of a college program, and MyGM puts you in charge of a professional franchise.

The foundation includes the homepage, health API and browser save storage. All three game modes are in development.

## Run locally

Use Node.js 22 and npm.

```sh
npm ci
npm start
```

Open http://localhost:3000. Use `npm run dev` to restart the server when JavaScript files change. Set `PORT` to use a different port.

`GET /api/health` returns HTTP 200 with `{"status":"ok"}`.

## Deploy on Vercel Hobby

Import the GitHub repository into a Vercel Hobby account for this university project. Use the repository root and the automatically detected Express defaults. The root `server.js` exports the app and Vercel serves assets from `public/`. No build step, environment variables or paid services are required. After deploying, check the homepage and `/api/health` on the deployment URL.

[Vercel Express documentation](https://vercel.com/docs/frameworks/backend/express)

## Project layout

- `server.js` composes Express, the API router and static serving.
- `src/routes/` contains the HTTP API.
- `public/` contains the HTML, CSS, artwork and native JavaScript modules.
- `public/js/components/` contains reusable DOM rendering.
- `public/js/saves.js` owns the versioned localStorage format.
- `test/` verifies HTTP and save behavior.

Saves belong to the current browser and origin. A local development save and a Vercel save live in separate storage. The homepage can display existing valid saves. Creating a game and resuming play require a playable mode.

See [AGENTS.md](AGENTS.md) for project rules, [ROADMAP.md](ROADMAP.md) for milestone order and [TESTING.md](TESTING.md) for verification.

Hero artwork was generated with the built-in image tool and is stored locally in `public/assets/arena.jpg`.
