import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import app from '../server.js';
import { replayHighSchool } from '../src/career/high-school.js';
import { checkInjury, epoch, finishDay } from '../src/career/life/calendar.js';

const build = {
  firstName: 'Kai', lastName: 'Reed', city: 'Newark', state: 'NJ', position: 'PG', secondaryPosition: 'SG',
  height: 72, weight: 162, wingspan: 75, frame: 'Lean', hand: 'Left', archetype: 'Floor general',
  secondaryArchetype: 'Sharpshooter', circumstances: 'Local newcomer', difficulty: 'Balanced', custom: {},
};
const profile = {
  name: 'Kai Reed', schoolId: 'marion-thomas', position: 'PG', seed: 11, build,
  life: { background: 'Independent prospect', personality: 'Steady', goal: 'Become a varsity starter', jersey: 11, romance: false },
};
const play = (...commands) => replayHighSchool(profile, commands);
const act = (id, venue = 'school') => ({ type: 'activity', id, venue });
const careerDecision = { type: 'decision', id: 'film' };
const bulk = { type: 'bulk' };
const nextDay = { type: 'advance-life', id: 'day' };
const personal = (id) => ({ type: 'life-choice', id });

test('daily activities share a time budget and advance respects school, routines and real decision dates', () => {
  const start = play();
  assert.equal(start.life.date, '2026-09-01');
  assert.equal(start.life.age, 15);
  assert.ok(start.life.obligations.some(({ label }) => label === 'School'));
  const day = play(act('work'), act('homework'));
  assert.equal(day.life.remaining, start.life.remaining - 165);
  assert.equal(day.life.cash, start.life.cash + 18);
  assert.throws(() => play(act('work'), act('work')), /already worked/);
  assert.throws(() => play(act('work'), act('friends'), act('rest')), /does not fit/);
  const routine = play({ type: 'routine', id: 'tutoring', value: 2 }, nextDay);
  assert.equal(routine.life.attendance, 1);
  assert.equal(routine.life.date, '2026-09-02');
  assert.equal(routine.life.events[0].title, 'Tutoring');
  const interrupted = play(careerDecision, bulk);
  assert.equal(interrupted.life.date, '2026-09-25');
  assert.equal(interrupted.games.length, 0);
  assert.match(interrupted.life.decision.title, /Exam/);
  const studied = play(careerDecision, bulk, personal('exam-study'));
  assert.ok(studied.status.academics > interrupted.status.academics);
  assert.equal(studied.life.remaining, interrupted.life.remaining - 75);
  const after = [
    careerDecision, bulk, personal('exam-study'), bulk, personal('family-talk'), bulk,
    personal('exam-teacher'), bulk,
  ];
  const firstGames = play(...after);
  assert.equal(firstGames.games.length, 5);
  assert.equal(firstGames.games[0].date, '2026-11-27');
  assert.match(firstGames.decision.title, /Academic/);
  assert.deepEqual(firstGames, play(...JSON.parse(JSON.stringify(after))));
});

test('development is gradual and film drill performance, costs, health and relationships are persisted', () => {
  const start = play();
  const workout = play(act('free-throws', 'rec'));
  assert.equal(workout.life.cash, start.life.cash - 4);
  assert.ok(workout.life.progress.freeThrow > 0);
  assert.equal(workout.player.attributes.freeThrow, start.player.attributes.freeThrow);
  const good = play({ type: 'drill', id: 'free-throws', venue: 'school', value: 95 });
  const poor = play({ type: 'drill', id: 'free-throws', venue: 'school', value: 10 });
  assert.ok(good.life.progress.freeThrow > poor.life.progress.freeThrow);
  const film = [0, 1, 2].map((value) => play({ type: 'drill', id: 'film', venue: 'school', value }).life.progress.iq);
  assert.ok(Math.max(...film) > Math.min(...film));
  const state = play(act('family'), { type: 'message', id: 'coach', value: 'feedback' },
    { type: 'finance', id: 'save', value: 5 }, { type: 'post', id: 'team-post' });
  assert.ok(state.life.contacts.family.bond > start.life.contacts.family.bond);
  assert.ok(state.life.messages.some(({ text }) => text.includes('Your trust')));
  assert.equal(state.life.savings, 5);
  assert.equal(state.life.posts.length, 1);
  assert.throws(() => play({ type: 'relationship', id: 'ask' }), /switched off/);
  const social = replayHighSchool({ ...profile, life: { ...profile.life, romance: true } },
    [act('friends'), act('friends'), nextDay, act('friends'), { type: 'relationship', id: 'ask' }]);
  assert.equal(social.life.connection, 'Dating');
});

test('injuries occur only in the simulated high-load condition and clear after bounded recovery', () => {
  const create = (seed, high) => ({
    profile: { seed }, phase: 'regular', year: 0, week: 0, status: { fatigue: 12, trust: 60 },
    life: { day: epoch(0), year: 0, actions: 1, energy: high ? 22 : 88, soreness: high ? 93 : 6, sleepQuality: high ? 31 : 83,
      messages: [], contacts: {}, injury: null, entries: [], attendance: 0, backlog: 0, stress: 20, traits: { discipline: 50 },
      habits: { sleep: 0, meals: 0, hydration: 0 }, allowance: 0, cash: 0 },
  });
  const normal = Array.from({ length: 200 }, (_, seed) => create(seed, false));
  normal.forEach(checkInjury);
  assert.ok(normal.every(({ life }) => !life.injury));
  const overloaded = Array.from({ length: 300 }, (_, seed) => create(seed, true));
  overloaded.forEach(checkInjury);
  const injured = overloaded.find(({ life }) => life.injury);
  assert.ok(injured);
  const days = injured.life.injury.remaining;
  for (let day = 0; day < days; day++) finishDay(injured);
  assert.equal(injured.life.injury, null);
  assert.match(injured.life.messages.at(-1).text, /cleared/);
});

test('version 4 API validates life options and commands and version 3 can still replay', async (t) => {
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (body) => fetch(base + '/api/career/season', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const payload = { version: 4, profile, commands: [act('homework'), nextDay] };
  const ready = await post(payload);
  assert.equal(ready.status, 200);
  assert.equal((await ready.json()).life.date, '2026-09-02');
  assert.equal((await post({ ...payload, commands: [{ type: 'drill', id: 'free-throws', venue: 'school', value: 140 }] })).status, 400);
  assert.equal((await post({ ...payload, profile: { ...profile, life: { ...profile.life, jersey: -1 } } })).status, 400);
  assert.equal((await post({ ...payload, commands: [personal('exam-study')] })).status, 409);
  const old = await post({ ...payload, version: 3, commands: [] });
  assert.equal(old.status, 200);
  assert.ok(!(await old.json()).life);
});
