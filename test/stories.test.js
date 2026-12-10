import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import app from '../server.js';
import { replayHighSchool } from '../src/career/high-school.js';

const build = {
  firstName: 'Kai', lastName: 'Reed', city: 'Newark', state: 'NJ', position: 'PG', secondaryPosition: 'SG',
  height: 72, weight: 164, wingspan: 75, frame: 'Balanced', hand: 'Right', archetype: 'Floor general',
  secondaryArchetype: 'Scoring guard', circumstances: 'Local newcomer', difficulty: 'Balanced', custom: {},
};
const profile = { name: 'Kai Reed', schoolId: 'marion-thomas', position: 'PG', seed: 11, build,
  integrated: true, activeStory: true,
  life: { background: 'Supportive basketball family', personality: 'Steady', goal: 'Become a varsity starter', jersey: 11, romance: false } };
const jump = { type: 'advance-life', id: 'decision' };
const career = (id) => ({ type: 'decision', id });
const reply = (id) => ({ type: 'story-choice', id });
const first = [career('film'), jump];
const withScrimmage = [...first, reply('prepare-shoot'), jump];
const replay = (commands, player = profile) => replayHighSchool(player, commands);

function settlePractice(commands) {
  let state = replay(commands);
  while (state.moment) {
    const choice = state.moment.options.find(({ id }) => ['contain', 'pass'].includes(id)) ?? state.moment.options[0];
    commands.push({ type: 'moment', id: choice.id });
    state = replay(commands);
  }
  return state;
}

test('September presents a dated storyline, playable scrimmage and academic and personal decisions', (t) => {
  const opening = replay(first);
  assert.equal(opening.life.date, '2026-09-06');
  assert.equal(opening.life.decision.key, '0-rotation-open');
  assert.ok(opening.life.decision.characters.length >= 2);
  assert.throws(() => replay([...first, { type: 'bulk' }]), /Resolve today/);
  assert.throws(() => replay([...first, reply('teacher-plan')]), /available response/);
  const film = replay([...first, reply('prepare-film'), jump]);
  const shooting = replay(withScrimmage);
  assert.equal(shooting.life.decision.key, '0-scrimmage');
  assert.equal(shooting.life.date, '2026-09-15');
  assert.ok(shooting.life.progress.threePoint > (film.life.progress.threePoint ?? 0) ||
    shooting.player.attributes.threePoint > film.player.attributes.threePoint);
  const commands = [...withScrimmage, reply('practice-play')];
  const paused = replay(commands);
  assert.equal(paused.activeKind, 'practice');
  assert.ok(paused.moment.plays.length);
  assert.deepEqual(replay(JSON.parse(JSON.stringify(commands))).moment, paused.moment);
  const finish = settlePractice(commands);
  assert.equal(finish.games.length, 0);
  assert.equal(finish.seasonStats.seconds, 0);
  const practice = finish.life.story.practice;
  assert.ok(practice.line.seconds > 0);
  assert.ok(practice.rival.seconds > 0);
  const alternative = replay([...withScrimmage, reply('practice-observe')]);
  assert.equal(alternative.life.story.practice, null);
  assert.notEqual(alternative.life.energy, finish.life.energy);

  commands.push(jump);
  assert.equal(replay(commands).life.decision.key, '0-evaluation');
  commands.push(reply('coach-mentor'), jump);
  assert.equal(replay(commands).life.decision.key, '0-friend');
  commands.push(reply('friend-reschedule'), jump);
  assert.equal(replay(commands).life.decision.key, '0-locker-room');
  commands.push(reply('rival-train'), jump);
  const grades = replay(commands);
  assert.equal(grades.life.decision.key, '0-school-work');
  commands.push(reply('teacher-plan'), jump);
  const followup = replay(commands);
  assert.equal(followup.life.decision.key, '0-friend-followup');
  assert.ok(followup.status.academics > grades.status.academics);
  commands.push(reply('friend-go'));
  const september = replay(commands);
  assert.equal(september.life.date, '2026-09-29');
  assert.equal(september.life.decision, null);
  assert.ok(september.life.story.battle.sharedWork);
  assert.equal(september.life.story.practice.score.join('-'), practice.score.join('-'));
  assert.equal(new Set(Object.keys(september.life.story.seen)).size, 7);
  assert.ok(september.life.contacts.friend.bond > followup.life.contacts.friend.bond);
  assert.throws(() => replay([...commands, reply('friend-go')]), /available response/);
  t.diagnostic(`Practice ${practice.score.join('–')}. Player ${practice.line.points} PTS, ${practice.line.assists} AST. Incumbent ${practice.rival.points} PTS, ${practice.rival.assists} AST. Temporary rotation edge ${september.life.story.rotationEdge}.`);
});

test('bulk advancement stops for events and the freshman save advances into sophomore events', () => {
  const commands = [career('film'), { type: 'bulk' }];
  assert.equal(replay(commands).life.decision.key, '0-rotation-open');
  let state;
  for (let turn = 0; turn < 65; turn++) {
    state = replay(commands);
    if (state.year === 'Sophomore') break;
    const event = state.life.decision;
    if (event) {
      const preferred = ['prepare-shoot', 'practice-sim', 'coach-own', 'friend-go', 'rival-train', 'teacher-plan', 'exam-teacher'];
      const option = event.options.find(({ id, disabled }) => !disabled && preferred.includes(id)) ??
        event.options.find(({ disabled }) => !disabled);
      commands.push({ type: event.command ?? 'life-choice', id: option.id });
    } else if (state.decision) commands.push(career(state.decision.options[0].id));
    else commands.push({ type: 'bulk' });
  }
  assert.equal(state.year, 'Sophomore');
  assert.ok(state.archives[0].games >= 22);
  assert.equal(state.life.date, '2027-09-01');
  assert.equal(state.life.story.rotationEdge, 0);
  const sophomore = replay([...commands, career('film'), jump]);
  assert.equal(sophomore.life.decision.key, '1-rotation-open');
  assert.match(sophomore.life.decision.title, /summer/);
});

test('the save route preserves a pending event and allows existing v4 careers to opt in', async (t) => {
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const endpoint = `http://127.0.0.1:${server.address().port}/api/career/season`;
  const send = (data) => fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  const base = { version: 4, profile, commands: withScrimmage };
  const response = await send(base);
  assert.equal(response.status, 200);
  const saved = await response.json();
  assert.equal(saved.life.decision.key, '0-scrimmage');
  assert.deepEqual(saved.life.decision, (await (await send(base)).json()).life.decision);
  const legacy = { ...base, profile: { ...profile, activeStory: false }, commands: [career('film')] };
  assert.equal((await (await send(legacy)).json()).life.story, undefined);
  const enabled = await send({ ...legacy, commands: [...legacy.commands, { type: 'enable-story', id: 'on' }, jump] });
  assert.equal(enabled.status, 200);
  assert.equal((await enabled.json()).life.decision.key, '0-rotation-open');
});
