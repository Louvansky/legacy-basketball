import { json, Router } from 'express';
import { CareerError, replayCareer, SCHOOLS } from '../career/season.js';
import { POSITIONS } from '../simulation/player.js';

const career = Router();

career.get('/schools', (_request, response) => {
  response.json({ schools: SCHOOLS.map(({ id, name, offense, defense, coaching }) =>
    ({ id, name, offense, defense, coaching })), positions: POSITIONS });
});

career.post('/season', json({ limit: '12kb' }), (request, response) => {
  if (!request.is('application/json')) return response.status(415).json({ error: 'Send career data as JSON.' });
  const { version, profile, commands } = request.body ?? {};
  if (version !== 1 || !profile || typeof profile !== 'object' || Array.isArray(profile)) {
    return response.status(400).json({ error: 'This career save format is unavailable.' });
  }
  const { name, schoolId, position, seed } = profile;
  if (typeof name !== 'string' || !/^[\p{L}\p{M}][\p{L}\p{M} .’'-]{1,39}$/u.test(name.trim()) ||
      !SCHOOLS.some(({ id }) => id === schoolId) || !POSITIONS.includes(position) ||
      !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
    return response.status(400).json({ error: 'Enter a 2–40 character player name and choose a valid school and position.' });
  }
  if (!Array.isArray(commands) || commands.length > 60 || !commands.every((command) =>
    command && typeof command === 'object' && (
      ['full', 'interactive', 'bulk'].includes(command.type) ||
      (['decision', 'moment'].includes(command.type) && typeof command.id === 'string' && /^[a-z-]{1,24}$/.test(command.id))
    ))) {
    return response.status(400).json({ error: 'The career action history is invalid.' });
  }
  try {
    response.json(replayCareer({ name: name.trim(), schoolId, position, seed }, commands));
  } catch (error) {
    if (!(error instanceof CareerError)) throw error;
    response.status(409).json({ error: error.message });
  }
});

export default career;
