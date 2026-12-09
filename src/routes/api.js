import { randomBytes } from 'node:crypto';
import { json, Router } from 'express';
import { simulateGame } from '../simulation/game.js';
import { RULES } from '../simulation/rules.js';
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

const catalog = new Map(Object.keys(RULES).map((level) => [level, testTeams(level)]));

api.get('/teams', (_request, response) => {
  response.json({
    levels: Object.entries(RULES).map(([id, rules]) => ({ id, ...rules })),
    teams: Object.fromEntries([...catalog].map(([level, teams]) => [
      level, teams.map(({ id, name, offense, defense, pace, style }) => ({ id, name, offense, defense, pace, style })),
    ])),
  });
});

api.post('/simulate', json({ limit: '4kb' }), (request, response) => {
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
  response.json(simulateGame(home, away, { level, seed: seed ?? randomBytes(4).readUInt32LE() }));
});

api.use((error, _request, response, next) => {
  const failures = {
    'entity.parse.failed': [400, 'The request body must contain valid JSON.'],
    'entity.too.large': [413, 'The simulation request is too large.'],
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
