import { json, Router } from 'express';
import { CareerError, replayCareer, SCHOOLS } from '../career/season.js';
import { PROGRAM_CATALOG } from '../career/schools.js';
import { replayHighSchool } from '../career/high-school.js';
import { POSITIONS } from '../simulation/player.js';

const career = Router();

career.get('/schools', (_request, response) => {
  response.json({ schools: PROGRAM_CATALOG, positions: POSITIONS });
});

function validProfile(profile, schools) {
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) return false;
  const { name, schoolId, position, seed } = profile;
  return typeof name === 'string' && /^[\p{L}\p{M}][\p{L}\p{M} .’'-]{1,39}$/u.test(name.trim()) &&
    schools.some(({ id }) => id === schoolId) && POSITIONS.includes(position) &&
    Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff;
}

function validCommands(commands, limit) {
  return Array.isArray(commands) && commands.length <= limit && commands.every((command) =>
    command && typeof command === 'object' && (
      ['full', 'interactive', 'bulk'].includes(command.type) ||
      (['decision', 'moment'].includes(command.type) && typeof command.id === 'string' && /^[a-z-]{1,24}$/.test(command.id))
    ));
}

career.post('/season', json({ limit: '36kb' }), (request, response) => {
  if (!request.is('application/json')) return response.status(415).json({ error: 'Send career data as JSON.' });
  const { version, profile, commands, legacy } = request.body ?? {};
  if (![1, 2].includes(version)) return response.status(400).json({ error: 'This career save format is unavailable.' });
  if (!validProfile(profile, version === 1 ? SCHOOLS : PROGRAM_CATALOG)) {
    return response.status(400).json({ error: 'Enter a 2–40 character player name and choose a valid school and position.' });
  }
  if (!validCommands(commands, version === 1 ? 60 : 600)) {
    return response.status(400).json({ error: 'The career action history is invalid.' });
  }
  if (legacy !== undefined && (version !== 2 || !validProfile(legacy?.profile, SCHOOLS) || !validCommands(legacy?.commands, 60))) {
    return response.status(400).json({ error: 'The original freshman save could not be imported.' });
  }
  try {
    const replay = version === 1 ? replayCareer : replayHighSchool;
    const cleanedLegacy = legacy && { ...legacy, profile: { ...legacy.profile, name: legacy.profile.name.trim() } };
    response.json(replay({ ...profile, name: profile.name.trim() }, commands, cleanedLegacy));
  } catch (error) {
    if (!(error instanceof CareerError)) throw error;
    response.status(409).json({ error: error.message });
  }
});

export default career;
