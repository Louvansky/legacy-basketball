import { randomBytes } from 'node:crypto';
import { json, Router } from 'express';
import { BATCH_SIZES, simulateBatch } from '../simulation/batch.js';
import { simulateGame } from '../simulation/game.js';
import { RULES } from '../simulation/rules.js';
import career from './career.js';
import { testTeams } from '../simulation/team.js';

const api = Router();

api.route('/health')
  .get((request, response) => {
    response.set('Cache-Control', 'no-store');
    if (Object.keys(request.query).length) {
      return response.status(400).json({ error: 'The health endpoint does not accept query parameters.' });
    }
    response.json({ status: 'ok' });
  })
  .all((_request, response) => {
    response.set('Allow', 'GET, HEAD').status(405).json({ error: 'Use GET to check service health.' });
  });

const batchTimeoutMs = 10000;
let batchRunning = false;
const catalog = new Map(Object.keys(RULES).map((level) => [level, testTeams(level)]));

api.get('/teams', (_request, response) => {
  response.json({
    levels: Object.entries(RULES).map(([id, rules]) => ({ id, ...rules })),
    batchSizes: BATCH_SIZES,
    teams: Object.fromEntries([...catalog].map(([level, teams]) => [
      level, teams.map(({ id, name, offense, defense, pace, style, roster, startingLineup, coaching, chemistry }) => ({
        id, name, offense, defense, pace, style, coaching, chemistry,
        roster: roster.map(({ id, name, age, height, weight, hometown, primaryPosition, secondaryPosition,
          archetype, overall, roleLabel, attributes }) => ({
          id, name, age, height, weight, hometown, primaryPosition, secondaryPosition, archetype,
          overall, role: roleLabel, attributes, starter: startingLineup.includes(id),
        })),
      })),
    ])),
  });
});

const parseSimulation = json({ limit: '4kb' });

function validateMatchup(request, response, next) {
  if (!request.is('application/json')) {
    return response.status(415).json({ error: 'Send the simulation request as application/json.' });
  }
  const body = request.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return response.status(400).json({ error: 'Send a JSON object with homeTeamId, awayTeamId and level.' });
  }
  const { level, homeTeamId, awayTeamId, seed } = body;
  const teams = catalog.get(level);
  if (!teams) {
    return response.status(400).json({ error: 'Choose a supported competition level: highSchool, college or pro.' });
  }
  const home = teams.find(({ id }) => id === homeTeamId);
  const away = teams.find(({ id }) => id === awayTeamId);
  if (!home || !away) {
    return response.status(400).json({ error: 'Choose valid home and away teams from the team list.' });
  }
  if (home === away) {
    return response.status(400).json({ error: 'Choose two different teams.' });
  }
  if (seed !== undefined && (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)) {
    return response.status(400).json({ error: 'The seed must be a whole number between 0 and 4294967295.' });
  }
  response.locals.matchup = { home, away, level, seed: seed ?? randomBytes(4).readUInt32LE() };
  next();
}

api.post('/simulate', parseSimulation, validateMatchup, (_request, response) => {
  const { home, away, level, seed } = response.locals.matchup;
  response.json(simulateGame(home, away, { level, seed }));
});

api.post('/simulate/batch', parseSimulation, validateMatchup, async (request, response) => {
  const { count } = request.body;
  if (!BATCH_SIZES.includes(count)) {
    return response.status(400).json({ error: 'Choose a batch of 10, 100 or 1,000 games.' });
  }
  if (batchRunning) {
    return response.set('Retry-After', '2').status(429).json({ error: 'A batch is already running. Try again shortly.' });
  }

  const controller = new AbortController();
  const deadline = AbortSignal.timeout(batchTimeoutMs);
  const signal = AbortSignal.any([controller.signal, deadline]);
  const disconnect = () => controller.abort();
  response.once('close', disconnect);
  batchRunning = true;
  try {
    const { home, away, level, seed } = response.locals.matchup;
    const batch = await simulateBatch(home, away, { level, seed, count, signal });
    if (!signal.aborted) response.json(batch);
  } catch (error) {
    if (!signal.aborted) throw error;
  } finally {
    batchRunning = false;
    response.off('close', disconnect);
  }
  if (deadline.aborted && !response.destroyed && !response.headersSent) {
    response.status(503).json({ error: 'The batch reached the time limit. Try a smaller batch.' });
  }
});

api.use('/career', career);

api.use((error, _request, response, next) => {
  const failures = {
    'entity.parse.failed': [400, 'The request body must contain valid JSON.'],
    'entity.too.large': [413, 'The request is too large.'],
    'charset.unsupported': [415, 'Use UTF-8 for the simulation request.'],
    'encoding.unsupported': [415, 'The request uses an unsupported content encoding.'],
  };
  if (!Object.hasOwn(failures, error.type)) return next(error);
  const [status, message] = failures[error.type];
  response.status(status).json({ error: message });
});

api.use((_request, response) => {
  response.status(404).json({ error: 'API endpoint not found.' });
});

export default api;
