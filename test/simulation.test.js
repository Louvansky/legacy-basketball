import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import app from '../server.js';
import { simulateGame } from '../src/simulation/game.js';
import { overallRating, POSITIONS } from '../src/simulation/player.js';
import { RULES } from '../src/simulation/rules.js';
import { COUNTING_STATS } from '../src/simulation/stats.js';
import { testTeams } from '../src/simulation/team.js';

function checkBoxScore(game) {
  const { home, away, durationSeconds, periods, rules } = game;
  assert.notEqual(home.points, away.points);
  assert.equal(game.winnerId, home.points > away.points ? home.id : away.id);
  assert.equal(game.playerOfGame.teamId, game.winnerId);
  assert.ok(Math.abs(home.possessions - away.possessions) <= 1);
  const overtime = periods.length - rules.periods;
  assert.equal(durationSeconds, 60 * (rules.periodMinutes * rules.periods + overtime * rules.overtimeMinutes));
  for (const [key, team, opponent] of [['home', home, away], ['away', away, home]]) {
    assert.equal(team.points, periods.reduce((sum, period) => sum + period[key], 0));
    assert.equal(team.seconds, durationSeconds * 5);
    assert.ok(team.steals <= opponent.turnovers);
    assert.ok(team.blocks <= opponent.fieldGoalsAttempted - opponent.fieldGoalsMade);
    for (const stat of COUNTING_STATS) {
      assert.equal(team[stat], team.players.reduce((sum, line) => sum + line[stat], 0));
    }
    for (const line of [team, ...team.players]) {
      for (const stat of COUNTING_STATS) assert.ok(Number.isInteger(line[stat]) && line[stat] >= 0);
      assert.equal(line.points, 2 * line.fieldGoalsMade + line.threesMade + line.freeThrowsMade);
      assert.ok(line.fieldGoalsMade <= line.fieldGoalsAttempted);
      assert.ok(line.threesMade <= line.threesAttempted);
      assert.ok(line.threesMade <= line.fieldGoalsMade);
      assert.ok(line.fieldGoalsMade - line.threesMade <= line.fieldGoalsAttempted - line.threesAttempted);
      assert.ok(line.freeThrowsMade <= line.freeThrowsAttempted);
      if (line !== team) assert.ok(line.seconds <= durationSeconds);
    }
  }
  if (overtime) {
    let margin = 0;
    for (let index = 0; index < periods.length - 1; index++) {
      margin += periods[index].home - periods[index].away;
      if (index >= rules.periods - 1) assert.equal(margin, 0);
    }
  }
}

test('fictional rosters are seeded, balanced by position and have attribute-derived ratings', () => {
  for (const level of Object.keys(RULES)) {
    const teams = testTeams(level);
    assert.deepEqual(teams, testTeams(level));
    const ids = new Set(teams.flatMap(({ roster }) => roster.map(({ id }) => id)));
    assert.equal(ids.size, 40);
    for (const team of teams) {
      assert.equal(team.rotation.length, 10);
      assert.equal(team.startingLineup.length, 5);
      assert.ok(Math.abs(team.rotation.reduce((sum, slot) => sum + slot.minutes, 0) -
        RULES[level].periodMinutes * RULES[level].periods * 5) < 0.001);
      for (const position of POSITIONS) assert.equal(team.roster.filter((p) => p.primaryPosition === position).length, 2);
      for (const player of team.roster) {
        assert.equal(player.overall, overallRating(player.primaryPosition, player.attributes));
        assert.ok(player.potential >= player.overall && player.potential <= 99);
      }
    }
  }
});

test('3,600 seeded games reconcile across every matchup, produce upsets, and resolve overtime', (t) => {
  const targets = { highSchool: [53, 71], college: [63, 81], pro: [101, 122] };
  for (const level of Object.keys(RULES)) {
    const teams = testTeams(level);
    const points = [];
    let favoriteWins = 0;
    let overtimes = 0;
    let doubleOvertimes = 0;
    for (let seed = 0; seed < 200; seed++) {
      for (const [index, first] of teams.entries()) {
        for (const second of teams.slice(index + 1)) {
          const [home, away] = seed % 2 ? [second, first] : [first, second];
          const options = { level, seed };
          const game = simulateGame(home, away, options);
          checkBoxScore(game);
          if (seed === 42) assert.deepEqual(game, simulateGame(home, away, options));
          if (first === teams[0] && second === teams.at(-1) && game.winnerId === first.id) favoriteWins++;
          if (game.periods.length > RULES[level].periods) overtimes++;
          if (game.periods.length > RULES[level].periods + 1) doubleOvertimes++;
          points.push(game.home.points, game.away.points);
        }
      }
    }
    points.sort((a, b) => a - b);
    const mean = points.reduce((sum, score) => sum + score, 0) / points.length;
    const [min, max] = targets[level];
    assert.ok(mean >= min && mean <= max, `${level} mean was ${mean}`);
    assert.ok(favoriteWins > 125 && favoriteWins < 200, `${level}: ${favoriteWins} favorite wins`);
    assert.ok(overtimes > 0);
    assert.deepEqual(teams, testTeams(level));
    t.diagnostic(`${level}: mean ${mean.toFixed(1)}, p10/p90 ${points[240]}/${points[2160]}, range ${points[0]}–${points.at(-1)}, favorite ${favoriteWins}/200, OT ${overtimes}/1200 (multiple OT: ${doubleOvertimes})`);
  }
});

test('simulation API lists fictional teams, handles seeds, and rejects invalid requests', async (t) => {
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;
  const request = (body, type = 'application/json') => fetch(origin + '/api/simulate', {
    method: 'POST', headers: { 'Content-Type': type }, body,
  });

  const listing = await fetch(origin + '/api/teams');
  assert.equal(listing.status, 200);
  const catalog = await listing.json();
  assert.equal(catalog.levels.length, 3);
  assert.equal(catalog.teams.pro.length, 4);
  assert.ok(!JSON.stringify(catalog).includes('potential'));
  const lab = await fetch(origin + '/simulation-lab.html');
  assert.equal(lab.status, 200);
  const valid = { level: 'pro', homeTeamId: 'harbor', awayTeamId: 'summit', seed: 13 };
  const result = await request(JSON.stringify(valid));
  assert.equal(result.status, 200);
  const game = await result.json();
  assert.equal(game.seed, 13);
  checkBoxScore(game);
  assert.deepEqual(game, await (await request(JSON.stringify(valid))).json());
  const generated = await request(JSON.stringify({ ...valid, seed: undefined }));
  assert.equal(generated.status, 200);
  assert.ok(Number.isInteger((await generated.json()).seed));

  for (const [body, code, type] of [
    ['{', 400], ['[]', 400], ['null', 400],
    [JSON.stringify({ ...valid, level: '__proto__' }), 400],
    [JSON.stringify({ ...valid, homeTeamId: 'missing' }), 400],
    [JSON.stringify({ ...valid, awayTeamId: valid.homeTeamId }), 400],
    ...[null, -1, 1.5, '42', 4294967296].map((seed) => [JSON.stringify({ ...valid, seed }), 400]),
    [JSON.stringify(valid), 415, 'text/plain'],
    [JSON.stringify({ ...valid, extra: 'x'.repeat(5000) }), 413],
  ]) {
    const response = await request(body, type);
    assert.equal(response.status, code, body.slice(0, 100));
    assert.match((await response.json()).error, /\S/);
  }
});
