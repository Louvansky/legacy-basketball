import { MAX_STEPS, MOVES } from '../../public/js/components/possession-controls.js';
import { json, Router } from 'express';
import { CareerError, replayCareer, SCHOOLS } from '../career/season.js';
import { validateBuild } from '../../public/js/player-build.js';
import { ACTIVITIES, ENVIRONMENTS, EQUIPMENT, HABITS, MANAGEMENT, validateLife } from '../../public/js/life-options.js';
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

function validLifeCommand({ type, id, value, venue }) {
  if (typeof id !== 'string') return false;
  const listed = (object, key) => typeof key === 'string' && Object.hasOwn(object, key);
  if (type === 'enable-story') return id === 'on';
  if (type === 'story-choice' || type === 'grassroots-choice') return /^[a-z-]{1,24}$/.test(id);
  if (type === 'management') return listed(MANAGEMENT, id);
  if (type === 'priority') return id === 'none' || (listed(ACTIVITIES, id) && Boolean(ACTIVITIES[id].skill));
  if (type === 'life-choice') return ['exam-study', 'exam-teacher', 'exam-schedule', 'family-talk', 'family-later', 'rotation-workout', 'rotation-film', 'rotation-rest'].includes(id);
  if (type === 'advance-life') return ['day', 'week', 'game', 'decision'].includes(id);
  if (type === 'activity') return listed(ACTIVITIES, id) && listed(ENVIRONMENTS, venue);
  if (type === 'drill') return listed(ENVIRONMENTS, venue) && Number.isInteger(value) && (
    ['free-throws', 'catch-shoot'].includes(id) && value >= 0 && value <= 100 || id === 'film' && value >= 0 && value <= 2
  );
  if (type === 'routine') return Number.isInteger(value) && value >= 0 && value <= 6 && (id === 'none' || listed(ACTIVITIES, id));
  if (type === 'habit') return listed(HABITS, id) && [0, 1].includes(value);
  if (type === 'message') return ['family', 'friend', 'coach', 'teammate', 'teacher', 'recruiter'].includes(id) &&
    typeof value === 'string' && /^[a-z-]{1,24}$/.test(value);
  if (type === 'relationship') return ['ask', 'end', 'disable'].includes(id);
  if (type === 'finance') return ['save', 'withdraw'].includes(id) && [5, 20, 50].includes(value);
  if (type === 'gear') return listed(EQUIPMENT, id);
  return type === 'post' && ['team-post', 'training-post', 'highlight-post'].includes(id);
}

function validCommands(commands, limit, life = false) {
  return Array.isArray(commands) && commands.length <= limit && commands.every((command) =>
    command && typeof command === 'object' && (
      ['full', 'interactive', 'bulk'].includes(command.type) || (life && ['finish-live', 'watch', 'to-tournament', 'to-aau'].includes(command.type)) ||
      (['decision', 'moment'].includes(command.type) && typeof command.id === 'string' && /^[a-z-]{1,24}$/.test(command.id)) ||
      (life && command.type === 'court' && Object.hasOwn(MOVES, command.id) &&
        typeof command.steps === 'string' && command.steps.length <= MAX_STEPS && /^[0-8]*$/.test(command.steps)) ||
      (life && validLifeCommand(command))
    ));
}

career.post('/season', json({ limit: '160kb' }), (request, response) => {
  if (!request.is('application/json')) return response.status(415).json({ error: 'Send career data as JSON.' });
  const { version, profile, commands, legacy } = request.body ?? {};
  if (![1, 2, 3, 4].includes(version)) return response.status(400).json({ error: 'This career save format is unavailable.' });
  if (!validProfile(profile, version === 1 ? SCHOOLS : version === 2 ? PROGRAM_CATALOG : ECOSYSTEM)) {
    return response.status(400).json({ error: 'Enter a 2–40 character player name and choose a valid school and position.' });
  }
  if (version >= 3) {
    const problem = validateBuild(profile.build);
    if (problem) return response.status(400).json({ error: problem });
    if (profile.position !== profile.build.position ||
        profile.name.trim() !== `${profile.build.firstName.trim()} ${profile.build.lastName.trim()}`) {
      return response.status(400).json({ error: 'Player identity and position must match the builder.' });
    }
  }
  if (version === 4 && !validateLife(profile.life)) {
    return response.status(400).json({ error: 'Choose a valid household, personality, goal and jersey number.' });
  }
  if (!validCommands(commands, version === 1 ? 60 : version === 4 ? 1500 : 600, version === 4)) {
    return response.status(400).json({ error: 'The career action history is invalid.' });
  }
  if (legacy !== undefined && (version !== 2 || !validProfile(legacy?.profile, SCHOOLS) || !validCommands(legacy?.commands, 60))) {
    return response.status(400).json({ error: 'The original freshman save could not be imported.' });
  }
  try {
    const replay = version === 1 ? replayCareer : replayHighSchool;
    const cleanedLegacy = legacy && { ...legacy, profile: { ...legacy.profile, name: legacy.profile.name.trim() } };
    response.json(replay({ name: profile.name.trim(), schoolId: profile.schoolId, position: profile.position, seed: profile.seed, ...(version >= 3 && { build: profile.build }), ...(version === 4 && { life: profile.life, integrated: profile.integrated === true, activeStory: profile.activeStory === true, worldPlay: profile.worldPlay === true && profile.activeStory === true, naturalPlay: profile.naturalPlay === true && profile.worldPlay === true && profile.activeStory === true && profile.integrated === true }) }, commands, cleanedLegacy));
  } catch (error) {
    if (!(error instanceof CareerError)) throw error;
    response.status(409).json({ error: error.message });
  }
});

export default career;
