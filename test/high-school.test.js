import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import app from '../server.js';
import { replayHighSchool } from '../src/career/high-school.js';
import { buildSchedule, PROGRAM_CATALOG, programsForYear } from '../src/career/schools.js';
import { replayCareer } from '../src/career/season.js';
import { COUNTING_STATS } from '../src/simulation/stats.js';

const profile = { name: 'Jordan Mercer', schoolId: 'benedicts', position: 'PG', seed: 11 };
const decision = (id) => ({ type: 'decision', id });
const bulk = { type: 'bulk' };

test('program tracks have balanced real-school schedules and separate competition paths', () => {
  const teams = programsForYear(7, 0);
  const rounds = buildSchedule(teams, 0);
  assert.equal(rounds.length, 22);
  assert.equal(new Set(PROGRAM_CATALOG.map(({ state }) => state)).size, 9);
  assert.equal(buildSchedule(teams, 1, { regionalRounds: 14, showcaseRounds: 10 }).length, 24);
  for (const round of rounds) {
    assert.equal(new Set(round.flatMap(({ home, away }) => [home.id, away.id])).size, teams.length);
  }
  for (const team of teams) {
    const games = rounds.flat().filter(({ home, away }) => home === team || away === team);
    assert.equal(games.length, 22);
    const local = games.filter(({ kind }) => kind !== 'Interregional showcase');
    assert.equal(local.filter(({ home }) => home === team).length, 6);
    assert.ok(local.every(({ kind }) => team.track === 'National prep' ? kind === 'Prep circuit' : kind !== 'Prep circuit'));
    assert.ok(new Set(games.map(({ home, away }) => home === team ? away.id : home.id)).size > 5);
  }
});

test('all four years progress through playoffs, transfers, summer events, and recruiting with persistent stats', (t) => {
  const commands = [];
  const observed = new Set();
  const initial = replayHighSchool(profile, []);
  const prospect = initial.prospects.find(({ id }) => id !== 'career-player');
  let career = initial;
  let accountForTransfer = false;
  for (let step = 0; step < 80 && !career.finish; step++) {
    if (career.decision) {
      const { title, options } = career.decision;
      observed.add(title);
      const id = title === 'Summer transfer window' && !accountForTransfer && options.length > 1 ? options[1].id :
        title === 'Summer basketball tryouts' ? 'regional' :
          title === 'Recruiting and preseason' && options.length > 1 ? options[1].id : options[0].id;
      if (title === 'Summer transfer window' && id !== 'stay') accountForTransfer = true;
      commands.push(decision(id));
    } else commands.push(bulk);
    career = replayHighSchool(profile, commands);
  }
  assert.ok(career.finish);
  assert.equal(career.year, 'Senior');
  assert.equal(career.player.age, 18);
  assert.ok(accountForTransfer);
  assert.notEqual(career.archives[1].school, initial.school);
  assert.equal(career.archives.length, 4);
  assert.ok(career.archives.every(({ games }) => games >= 23 && games <= 24));
  assert.equal(career.aau.length, 3);
  assert.equal(career.camps.length, 3);
  assert.ok(career.aau.some(({ games }) => games.length > 0));
  assert.ok(observed.has('Senior signing window'));
  assert.ok(observed.has('Earn a larger varsity role'));
  assert.equal(career.prospects.length, 81);
  assert.notDeepEqual(career.prospects.find(({ id }) => id === prospect.id), prospect);
  assert.ok(career.news.length > 85);
  assert.ok(career.news.some(({ title }) => !title.includes(career.school)));
  for (const stat of COUNTING_STATS) assert.equal(career.careerStats[stat],
    career.archives.reduce((sum, { stats }) => sum + stats[stat], 0));
  assert.deepEqual(replayHighSchool(profile, JSON.parse(JSON.stringify(commands))), career);
  t.diagnostic(`Completed four seasons with ${career.archives.reduce((sum, row) => sum + row.games, 0)} varsity team games and ${career.news.length} simulated news results.`);
});

test('version 2 keeps interactive saves and can import a completed version 1 freshman year', async (t) => {
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const play = (body) => fetch(base + '/api/career/season', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const commands = [decision('film'), { type: 'interactive' }];
  const paused = replayHighSchool(profile, commands);
  assert.ok(paused.moment);
  const snapshot = await (await play({ version: 2, profile, commands })).json();
  assert.deepEqual(snapshot.moment, paused.moment);
  const continued = replayHighSchool(profile, [...commands, { type: 'moment', id: paused.moment.options[0].id }]);
  assert.ok(continued.lastMoment);
  const original = { ...profile, schoolId: 'summit' };
  const legacy = { profile: original, commands: [
    decision('film'), bulk, decision('study'), bulk, decision('team-first'), bulk, decision('recover'), bulk,
  ] };
  const existing = replayCareer(original, legacy.commands);
  const importResult = await play({ version: 2, profile, commands: [], legacy });
  assert.equal(importResult.status, 200);
  const imported = await importResult.json();
  assert.equal(imported.phase, 'summer');
  assert.deepEqual(imported.careerStats, existing.seasonStats);
  assert.deepEqual(imported.player.attributes, existing.player.attributes);
  assert.deepEqual(imported.history.slice(0, -1), existing.history);
  assert.equal(imported.archives[0].school, existing.school);
  assert.equal((await play({ version: 2, profile, commands: [], legacy: { ...legacy, commands: [] } })).status, 409);
});
