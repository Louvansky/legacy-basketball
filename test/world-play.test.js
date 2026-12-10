import assert from 'node:assert/strict';
import test from 'node:test';
import { replayHighSchool } from '../src/career/high-school.js';

const build = {
  firstName: 'Kai', lastName: 'Reed', city: 'Newark', state: 'NJ',
  position: 'PG', secondaryPosition: 'SG', height: 72, weight: 164, wingspan: 75,
  frame: 'Balanced', hand: 'Right', archetype: 'Floor general', secondaryArchetype: 'Scoring guard',
  circumstances: 'Local newcomer', difficulty: 'Balanced', custom: {},
};
const profile = {
  name: 'Kai Reed', schoolId: 'marion-thomas', position: 'PG', seed: 11, build,
  integrated: true, activeStory: true, worldPlay: true,
  life: {
    background: 'Supportive basketball family', personality: 'Steady',
    goal: 'Become a varsity starter', jersey: 11, romance: false,
  },
};
const choices = new Set([
  'film', 'prepare-shoot', 'practice-play', 'coach-mentor', 'rival-train',
  'friend-reschedule', 'friend-go', 'teacher-plan', 'exam-study', 'prospect-connect',
  'try-local', 'aau-tryout-play', 'aau-backup', 'aau-team-work', 'aau-game-play',
  'aau-school-talk', 'stay', 'preseason',
]);

test('Marion P. Thomas career connects varsity, relationships and playable AAU', (t) => {
  const commands = [];
  const moments = {};
  let state;
  let startedVarsityGame = false;
  let beforeContact;
  let contactChoice;
  for (let turn = 0; turn < 125; turn++) {
    state = replayHighSchool(profile, commands);
    if (state.year === 'Sophomore') break;
    const event = state.life.decision ?? state.decision;
    if (state.moment) {
      const kind = state.activeKind ?? 'school';
      if (!moments[kind]) {
        const restored = replayHighSchool(profile, JSON.parse(JSON.stringify(commands)));
        assert.deepEqual(restored.moment, state.moment);
      }
      moments[kind] = (moments[kind] ?? 0) + 1;
      const action = state.moment.options.find(({ id }) => ['screen', 'contain'].includes(id)) ?? state.moment.options[0];
      commands.push({ type: 'moment', id: action.id });
    } else if (event) {
      const enabled = event.options.filter(({ disabled }) => !disabled);
      const choice = event.key?.includes('grassroots-game') && state.grassroots.games.length
        ? enabled.find(({ id }) => id === 'aau-game-sim')
        : enabled.find(({ id }) => choices.has(id)) ?? enabled[0];
      const type = event.command ?? (state.life.decision ? 'life-choice' : 'decision');
      if (choice.id === 'prospect-connect') {
        beforeContact = commands.slice();
        contactChoice = { type, id: enabled.find(({ id }) => id !== choice.id).id };
      }
      commands.push({ type, id: choice.id });
    } else if (!startedVarsityGame && state.life.date === state.life.nextGame) {
      commands.push({ type: 'interactive' });
      startedVarsityGame = true;
    } else {
      commands.push(startedVarsityGame ? { type: 'bulk' } : { type: 'advance-life', id: 'game' });
    }
  }

  assert.equal(state.year, 'Sophomore');
  assert.equal(state.archives[0].games, 22);
  assert.equal(state.aau[0].games.length, 4);
  for (const context of ['practice', 'school', 'aau-tryout', 'aau-game']) assert.ok(moments[context], context);
  assert.ok(state.aau[0].standings.every(({ wins, losses }) => wins + losses === 4));
  assert.ok(state.life.basketballContact);
  assert.ok(state.history.some(({ title }) => /school decision|familiar face/.test(title)));
  const declined = replayHighSchool(profile, [...beforeContact, contactChoice]);
  assert.equal(declined.life.basketballContact, undefined);
  t.diagnostic(JSON.stringify({
    varsityGames: state.archives[0].games, aauScores: state.aau[0].games.map(({ score, allowed }) => [score, allowed]),
    result: state.aau[0].result, recruiting: state.rank.stage, moments,
    contact: state.life.basketballContact.name,
  }));
});
