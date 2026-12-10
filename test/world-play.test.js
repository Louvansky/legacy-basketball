import assert from 'node:assert/strict';
import test from 'node:test';
import { courtRead, startControl, stepControl } from '../public/js/components/possession-controls.js';
import { runGame } from '../src/simulation/game.js';
import { testTeams } from '../src/simulation/team.js';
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
  let courtBranches;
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
      if (!courtBranches && kind === 'school' && state.moment.control?.offense) {
        const initial = startControl(state.moment, state.moment.onCourt);
        const early = courtRead(initial, state.moment.control);
        const timedInputs = '0'.repeat(early.center);
        const moved = stepControl(initial, '1', state.moment.control);
        assert.ok(moved.player.x > initial.player.x);
        assert.ok(stepControl(initial, '1', { ...state.moment.control, speed: 95 }).player.x > moved.player.x);
        const release = (steps) => replayHighSchool(profile, [...commands, { type: 'court', id: 'shoot', steps }]);
        const timed = release(timedInputs);
        const rushed = release('');
        assert.deepEqual(release(timedInputs).lastMoment, timed.lastMoment);
        courtBranches = { timed: timed.lastMoment.detail, rushed: rushed.lastMoment.detail };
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
  assert.ok(courtBranches);
  t.diagnostic(JSON.stringify(courtBranches));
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

test('replayed contact plans reserve time and complete real activities', () => {
  const invitation = { type: 'message', id: 'friend', value: 'make-plans' };
  const pending = replayHighSchool(profile, [invitation]);
  assert.equal(pending.life.upcomingPlans.length, 1);
  assert.equal(pending.life.upcomingPlans[0].name, pending.life.contacts.friend.name);
  const advance = { type: 'advance-life', id: 'week' };
  const played = replayHighSchool(profile, [invitation, advance]);
  const skipped = replayHighSchool(profile, [advance]);
  assert.equal(played.life.upcomingPlans.length, 0);
  assert.ok(played.life.events.some(({ title }) => title === 'Plan completed'));
  assert.ok(played.life.contacts.friend.memory.some(({ text }) => text.includes('away from basketball')));
  assert.equal(skipped.life.contacts.friend.memory.length, 0);
  assert.ok(played.life.happiness > skipped.life.happiness);
});

test('server possession outcomes reward timing over identical matchups and seeds', (t) => {
  const [home, away] = testTeams('highSchool').map((team) => ({ ...team, tactical: true }));
  const firstShot = (seed, timed) => {
    let called = false;
    const match = runGame(home, away, { level: 'highSchool', seed, trace: true, moments: ({ attack }) => {
      if (called) return;
      called = true;
      return { playerId: attack.lineup[0].player.id };
    } });
    const moment = match.next().value;
    const control = { offense: true, speed: 65, handling: 65, opponentSpeed: 65, fatigue: 20, midrange: 70, threePoint: 70 };
    let state = startControl(moment, moment.onCourt);
    const center = courtRead(state, control).center;
    const count = timed ? center : 1;
    for (let step = 0; step < count; step++) state = stepControl(state, '0', control);
    const result = match.next({ action: 'shoot', court: courtRead(state, control) }).value;
    return Number(result.player.fieldGoalsMade > 0);
  };
  let timed = 0;
  let rushed = 0;
  for (let seed = 1; seed <= 120; seed++) {
    timed += firstShot(seed, true);
    rushed += firstShot(seed, false);
  }
  assert.ok(timed > rushed);
  t.diagnostic(`Timed field goals ${timed}/120. Rushed field goals ${rushed}/120.`);
});

test('higher catch-and-shoot drill scores carry into development', () => {
  const practice = (value) => replayHighSchool(profile, [{ type: 'drill', id: 'catch-shoot', venue: 'school', value }]);
  const low = practice(20);
  const high = practice(95);
  assert.equal(high.life.drillBests['catch-shoot'], 95);
  assert.ok(high.life.progress.threePoint > low.life.progress.threePoint);
});
