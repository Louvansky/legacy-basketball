import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import app from '../server.js';
import { replayCareer } from '../src/career/season.js';
import { COUNTING_STATS } from '../src/simulation/stats.js';

const profile = { name: 'Jordan Mercer', schoolId: 'summit', position: 'PG', seed: 11 };
const decision = (id) => ({ type: 'decision', id });
const simulate = (type) => ({ type });
const initial = [decision('film')];

function reconcile(game) {
  for (const key of ['home', 'away']) {
    const team = game[key];
    assert.equal(team.seconds, game.durationSeconds * 5);
    assert.equal(game.periods.reduce((total, period) => total + period[key], 0), team.points);
    assert.ok(team.possessions > 0);
    for (const stat of COUNTING_STATS) {
      assert.equal(team[stat], team.players.reduce((total, player) => total + player[stat], 0));
    }
    assert.equal(team.points, 2 * team.fieldGoalsMade + team.threesMade + team.freeThrowsMade);
  }
  assert.notEqual(game.home.points, game.away.points);
}

test('freshman decisions have distinct effects and bulk stops before each mandatory choice', () => {
  const first = replayCareer(profile, []);
  assert.match(first.decision.title, /practice/);
  assert.throws(() => replayCareer(profile, [simulate('bulk')]), /career decision/);
  const film = replayCareer(profile, initial);
  const shooting = replayCareer(profile, [decision('shooting')]);
  assert.equal(film.status.trust, first.status.trust + 8);
  assert.equal(shooting.player.attributes.threePoint, first.player.attributes.threePoint + 2);
  assert.ok(shooting.status.fatigue > film.status.fatigue);
  const commands = [...initial, simulate('bulk')];
  const checkpoint = replayCareer(profile, commands);
  assert.equal(checkpoint.games.length, 2);
  assert.match(checkpoint.decision.title, /Academic/);
  assert.equal(checkpoint.standings.reduce((sum, team) => sum + team.wins, 0), 4);
  assert.ok(replayCareer(profile, [...commands, decision('workout'), simulate('full')]).games[2].ineligible);
  for (const [id, expectedGames] of [['study', 4], ['team-first', 6], ['recover', 7]]) {
    commands.push(decision(id), simulate('bulk'));
    const career = replayCareer(profile, commands);
    assert.ok(career.games.length >= expectedGames);
    reconcile(career.lastGame);
    if (expectedGames < 7) assert.equal(career.games.length, expectedGames);
  }
  const finished = replayCareer(profile, commands);
  assert.match(finished.finish, /champion|runner-up|Eliminated/);
  assert.deepEqual(finished, replayCareer(profile, JSON.parse(JSON.stringify(commands))));
  for (const key of COUNTING_STATS) assert.equal(finished.seasonStats[key],
    finished.games.reduce((sum, game) => sum + (game.line?.[key] ?? 0), 0));
  assert.throws(() => replayCareer(profile, [...commands, simulate('full')]), /ended/);
});

test('interactive choices resolve real possessions and preserve the box score and game clock after replay', () => {
  const minutes = [...initial, simulate('interactive')];
  const first = replayCareer(profile, minutes);
  assert.ok(first.moment.remaining > 0);
  assert.deepEqual(first, replayCareer(profile, JSON.parse(JSON.stringify(minutes))));
  assert.throws(() => replayCareer(profile, [...minutes, simulate('bulk')]), /current possession/);
  assert.throws(() => replayCareer(profile, [...minutes, { type: 'moment', id: 'bad' }]), /current game moment/);
  let snapshot = first;
  let choices = 0;
  while (snapshot.moment) {
    const moment = snapshot.moment;
    const previousScore = moment.home.points + moment.away.points;
    const action = moment.options[0].id;
    if (moment.side === 'Offense') {
      const alternative = replayCareer(profile, [...minutes, { type: 'moment', id: 'pass' }]);
      assert.notDeepEqual(alternative.lastMoment, replayCareer(profile, [...minutes, { type: 'moment', id: 'drive' }]).lastMoment);
    }
    minutes.push({ type: 'moment', id: action });
    snapshot = replayCareer(profile, minutes);
    assert.ok(snapshot.lastMoment.title.includes(moment.title));
    if (snapshot.moment) {
      assert.ok(snapshot.moment.elapsed > moment.elapsed);
      assert.ok(snapshot.moment.home.points + snapshot.moment.away.points >= previousScore);
    }
    choices++;
    assert.ok(choices <= 4);
  }
  assert.ok(choices >= 2);
  assert.equal(snapshot.games.length, 1);
  reconcile(snapshot.lastGame);
  assert.deepEqual(snapshot, replayCareer(profile, minutes));
});

test('career HTTP routes validate requests and return authoritative gameplay state', async (t) => {
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const ready = { version: 1, profile, commands: [] };
  const send = (body) => fetch(base + '/api/career/season', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  assert.equal((await fetch(base + '/mycareer.html')).status, 200);
  const response = await fetch(base + '/api/career/schools');
  assert.equal(response.status, 200);
  assert.equal((await response.json()).schools.length, 16);
  const result = await send(ready);
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), replayCareer(profile, []));
  assert.equal((await send({ ...ready, profile: { ...profile, seed: -1 } })).status, 400);
  assert.equal((await send({ ...ready, profile: { ...profile, name: '<script>' } })).status, 400);
  assert.equal((await send({ ...ready, commands: Array(61).fill(simulate('full')) })).status, 400);
  assert.equal((await send({ ...ready, commands: [simulate('full')] })).status, 409);
});
