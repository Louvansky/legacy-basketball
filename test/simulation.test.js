import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import app from '../server.js';
import { simulateGame } from '../src/simulation/game.js';
import { overallRating, POSITIONS } from '../src/simulation/player.js';
import { seededRandom } from '../src/simulation/random.js';
import { makeSide, updateLineup } from '../src/simulation/rotation.js';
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
    assert.equal(team.players.reduce((sum, player) => sum + player.plusMinus, 0), (team.points - opponent.points) * 5);
    assert.ok(team.assists <= team.fieldGoalsMade);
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
      if (line !== team) {
        assert.ok(line.seconds <= durationSeconds);
        if (line.dnp) assert.equal(COUNTING_STATS.reduce((sum, key) => sum + line[key], Math.abs(line.plusMinus)), 0);
        if (!game.summary.includes('emergency lineup')) assert.ok(line.fouls <= rules.foulLimit);
      }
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
    assert.equal(new Set(teams.flatMap(({ roster }) => roster.map(({ name }) => name))).size, 40);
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
    let starterSeconds = 0;
    let topStarterSeconds = 0;
    let sixthSeconds = 0;
    let lastReserveSeconds = 0;
    let dnps = 0;
    const scorerPoints = [];
    let scorerCold = 0;
    const archetypes = new Map();
    const roles = new Map();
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
          for (const result of [game.home, game.away]) {
            const [top, ...others] = result.players;
            topStarterSeconds += top.seconds;
            starterSeconds += others.slice(0, 4).reduce((sum, line) => sum + line.seconds, 0);
            sixthSeconds += result.players[5].seconds;
            lastReserveSeconds += result.players.at(-1).seconds;
            dnps += result.players.filter(({ dnp }) => dnp).length;
            const roster = (result.id === home.id ? home : away).roster;
            for (const [index, player] of result.players.entries()) {
              const { archetype, role } = roster[index];
              for (const [groups, key] of [[archetypes, archetype], [roles, role]]) {
                const totals = groups.get(key) ?? { seconds: 0, shots: 0, assists: 0, threes: 0, rebounds: 0, blocks: 0 };
                totals.seconds += player.seconds;
                totals.shots += player.fieldGoalsAttempted;
                totals.assists += player.assists;
                totals.threes += player.threesAttempted;
                totals.rebounds += player.offensiveRebounds + player.defensiveRebounds;
                totals.blocks += player.blocks;
                groups.set(key, totals);
              }
            }
            if (result.id === teams[0].id) {
              const scorer = result.players.find(({ role }) => role === 'Primary scorer') ?? top;
              scorerPoints.push(scorer.points);
              if (scorer.fieldGoalsAttempted >= 5 && scorer.percentages.fieldGoal < 35) scorerCold++;
            }
          }
        }
      }
    }
    points.sort((a, b) => a - b);
    const mean = points.reduce((sum, score) => sum + score, 0) / points.length;
    const [min, max] = targets[level];
    assert.ok(mean >= min && mean <= max, `${level} mean was ${mean}`);
    assert.ok(favoriteWins > 125 && favoriteWins < 200, `${level}: ${favoriteWins} favorite wins`);
    assert.ok(overtimes > 0);
    assert.ok(topStarterSeconds > starterSeconds / 4);
    assert.ok(sixthSeconds / 2400 / 60 >= 10);
    assert.ok(lastReserveSeconds / 2400 / 60 < 5);
    assert.ok(dnps >= 100);
    const per36 = (groups, key, stat) => {
      const totals = groups.get(key);
      return totals[stat] / totals.seconds * 2160;
    };
    const primaryShots = per36(roles, 'primary', 'shots');
    const specialistShots = per36(roles, 'defender', 'shots');
    const guardAssists = per36(archetypes, 'Floor general', 'assists');
    const scoringGuardAssists = per36(archetypes, 'Scoring guard', 'assists');
    assert.ok(primaryShots > specialistShots * 1.5);
    assert.ok(guardAssists > scoringGuardAssists * 1.5);
    assert.ok(per36(archetypes, 'Rim protector', 'rebounds') > per36(archetypes, 'Floor general', 'rebounds'));
    assert.ok(per36(archetypes, 'Rim protector', 'blocks') > per36(archetypes, 'Scoring guard', 'blocks'));
    assert.ok(per36(archetypes, 'Three-and-D wing', 'threes') > per36(archetypes, 'Rim protector', 'threes'));
    t.diagnostic(`${level}: primary scorer/defensive specialist FGA per 36 ${primaryShots.toFixed(1)}/${specialistShots.toFixed(1)}; floor general/scoring guard AST per 36 ${guardAssists.toFixed(1)}/${scoringGuardAssists.toFixed(1)}`);
    const scoringRange = Math.max(...scorerPoints) - Math.min(...scorerPoints);
    assert.ok(scoringRange >= 20 && scorerCold >= 10);
    assert.deepEqual(teams, testTeams(level));
    t.diagnostic(`${level}: top starter/other starters/sixth/last reserve minutes ${[topStarterSeconds, starterSeconds / 4, sixthSeconds, lastReserveSeconds].map((seconds) => (seconds / 144000).toFixed(1)).join('/')}; ${dnps} DNPs; Harbor focal scorer scored ${Math.min(...scorerPoints)}–${Math.max(...scorerPoints)} with ${scorerCold} cold games`);
    t.diagnostic(`${level}: mean ${mean.toFixed(1)}, p10/p90 ${points[240]}/${points[2160]}, range ${points[0]}–${points.at(-1)}, favorite ${favoriteWins}/200, OT ${overtimes}/1200 (multiple OT: ${doubleOvertimes})`);
  }
});

test('close games use trusted starters, blowouts use depth, and foul trouble changes selection', () => {
  for (const level of Object.keys(RULES)) {
    const [home] = testTeams(level);
    const rules = RULES[level];
    const regulation = rules.periods * rules.periodMinutes * 60;
    const side = makeSide(home, true, seededRandom(17));
    const top = side.players[0];
    const reserve = side.players.at(-1);
    updateLineup(side, regulation - 110, regulation, 4, rules.foulLimit);
    assert.ok(side.lineup.includes(top));
    assert.ok(!side.lineup.includes(reserve));
    updateLineup(side, regulation - 110, regulation, 30, rules.foulLimit);
    assert.ok(side.lineup.includes(reserve));
    assert.ok(!side.lineup.includes(top));
    top.stats.fouls = rules.foulLimit;
    updateLineup(side, regulation - 90, regulation, 3, rules.foulLimit);
    assert.ok(!side.lineup.includes(top));

    const baseline = makeSide(home, true, seededRandom(17));
    const trouble = makeSide(home, true, seededRandom(17));
    for (const entry of trouble.players.slice(0, 5)) entry.stats.fouls = rules.foulLimit - 2;
    for (const team of [baseline, trouble]) updateLineup(team, regulation / 3, regulation, 4, rules.foulLimit);
    const starters = ({ lineup }) => lineup.filter(({ starter }) => starter).length;
    assert.ok(starters(trouble) < starters(baseline));
  }
});

test('isolated shooting, passing, rebounding and defense changes influence repeated games', (t) => {
  for (const level of Object.keys(RULES)) {
    const [home, away] = testTeams(level);
    const sampleSize = 60;
    const perGame = (changes) => {
      const team = {
        ...home, roster: home.roster.map((player) => ({
          ...player, attributes: { ...player.attributes, ...changes },
        })),
      };
      const totals = { threesMade: 0, threesAttempted: 0, assists: 0, rebounds: 0, opponentPoints: 0 };
      for (let seed = 0; seed < sampleSize; seed++) {
        const game = simulateGame(team, away, { level, seed });
        totals.threesMade += game.home.threesMade;
        totals.threesAttempted += game.home.threesAttempted;
        totals.assists += game.home.assists;
        totals.rebounds += game.home.offensiveRebounds + game.home.defensiveRebounds;
        totals.opponentPoints += game.away.points;
      }
      return totals;
    };
    const shooting = [92, 52].map((threePoint) => perGame({ threePoint }));
    const accuracy = shooting.map(({ threesMade, threesAttempted }) => threesMade / threesAttempted * 100);
    const passing = [92, 52].map((passing) => perGame({ passing }).assists / sampleSize);
    const boards = [92, 52].map((rebounding) => perGame({ rebounding }).rebounds / sampleSize);
    const allowed = [92, 52].map((defense) =>
      perGame({ interiorDefense: defense, perimeterDefense: defense }).opponentPoints / sampleSize);
    assert.ok(shooting[0].threesAttempted > shooting[1].threesAttempted);
    assert.ok(accuracy[0] > accuracy[1] + 10);
    assert.ok(passing[0] > passing[1]);
    assert.ok(boards[0] > boards[1]);
    assert.ok(allowed[0] < allowed[1]);
    t.diagnostic(`${level}: upgraded/downgraded ratings, isolated tests: ${[accuracy, passing, boards, allowed].map((pair) => pair.map((value) => value.toFixed(1)).join('/')).join(', ')} for 3P%, assists, rebounds and opponent points respectively`);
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
  assert.deepEqual(catalog.batchSizes, [10, 100, 1000]);
  for (const { roster } of catalog.teams.pro) {
    assert.equal(roster.length, 10);
    assert.ok(roster.every(({ attributes, role }) => Object.keys(attributes).length === 14 && role));
  }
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

test('batch API validates sizes and seeds, shares the engine and returns reproducible aggregates', async (t) => {
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;
  const payload = { level: 'pro', homeTeamId: 'harbor', awayTeamId: 'summit', seed: 4294967294 };
  const request = (count, options = {}) => fetch(origin + '/api/simulate/batch', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...payload, count, ...options }),
  });

  for (const invalid of [undefined, 1, '10', 1001]) assert.equal((await request(invalid)).status, 400);
  assert.equal((await request(10, { seed: -1 })).status, 400);
  const [home, away] = testTeams('pro');
  const sample = Array.from({ length: 10 }, (_, index) => simulateGame(home, away, {
    level: payload.level, seed: (payload.seed + index) >>> 0,
  }));
  const response = await request(10);
  assert.equal(response.status, 200);
  const batch = await response.json();
  assert.equal(batch.home.wins, sample.filter(({ winnerId }) => winnerId === home.id).length);
  assert.equal(batch.home.pointsPerGame, sample.reduce((sum, game) => sum + game.home.points, 0) / 10);
  assert.equal(batch.home.players[0].gamesPlayed, sample.filter((game) => !game.home.players[0].dnp).length);
  assert.deepEqual(batch, await (await request(10)).json());

  const started = performance.now();
  const responses = await Promise.all([request(1000), request(1000)]);
  assert.deepEqual(responses.map(({ status }) => status).sort(), [200, 429]);
  const full = await responses.find(({ status }) => status === 200).json();
  assert.equal(full.count, 1000);
  assert.equal(full.home.wins + full.away.wins, 1000);
  assert.equal(full.home.winPercentage + full.away.winPercentage, 100);
  t.diagnostic(`1,000-game API batch and concurrency check completed in ${Math.round(performance.now() - started)} ms`);
  const shorter = await request(100);
  assert.equal(shorter.status, 200);
  assert.equal((await shorter.json()).count, 100);
});
