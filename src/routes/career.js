import { json, Router } from 'express';
import { CareerError, replayCareer, SCHOOLS } from '../career/season.js';
import { validateBuild } from '../../public/js/player-build.js';
import { ECOSYSTEM } from '../career/ecosystem.js';
import { PROGRAM_CATALOG } from '../career/schools.js';
import { replayHighSchool } from '../career/high-school.js';
import { POSITIONS } from '../simulation/player.js';

const career = Router();

career.get('/schools', (_request, response) => {
  response.json({ schools: PROGRAM_CATALOG, positions: POSITIONS });
});

career.get('/builder', (_request, response) => {
  response.json({ schools: ECOSYSTEM });
});

function validProfile(profile, schools) {
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) return false;
  const { name, schoolId, position, seed } = profile;
  return typeof name === 'string' && /^[\p{L}\p{M}][\p{L}\p{M} .’'-]{1,49}$/u.test(name.trim()) &&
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
  if (![1, 2, 3].includes(version)) return response.status(400).json({ error: 'This career save format is unavailable.' });
  if (!validProfile(profile, version === 1 ? SCHOOLS : version === 2 ? PROGRAM_CATALOG : ECOSYSTEM)) {
    return response.status(400).json({ error: 'Enter a 2–40 character player name and choose a valid school and position.' });
  }
  if (version === 3) {
    const problem = validateBuild(profile.build);
    if (problem) return response.status(400).json({ error: problem });
    if (profile.position !== profile.build.position ||
        profile.name.trim() !== `${profile.build.firstName.trim()} ${profile.build.lastName.trim()}`) {
      return response.status(400).json({ error: 'Player identity and position must match the builder.' });
    }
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
    response.json(replay({ name: profile.name.trim(), schoolId: profile.schoolId, position: profile.position, seed: profile.seed, ...(version === 3 && { build: profile.build }) }, commands, cleanedLegacy));
  } catch (error) {
    if (!(error instanceof CareerError)) throw error;
    response.status(409).json({ error: error.message });
  }
});

export default career;
