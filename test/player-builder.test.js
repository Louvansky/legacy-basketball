import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import app from '../server.js';
import { ARCHETYPES, buildRatings, schoolProjection, validateBuild } from '../public/js/player-build.js';
import { ECOSYSTEM, ecosystemSchedule, ecosystemTeams } from '../src/career/ecosystem.js';
import { replayHighSchool } from '../src/career/high-school.js';
import { maturation, maturePlayer, useBuild } from '../src/career/physical.js';
import { discover, evaluate, realRecruiting, scoutingEvidence } from '../src/career/scouting.js';
import { generatePlayer } from '../src/simulation/player.js';
import { seededRandom } from '../src/simulation/random.js';

const build = {
  firstName: 'Jordan', lastName: 'Mercer', city: 'Newark', state: 'NJ', position: 'PG', secondaryPosition: 'SG',
  height: 66, weight: 146, wingspan: 68, frame: 'Lean', hand: 'Left', archetype: 'Floor general',
  secondaryArchetype: 'Sharpshooter', circumstances: 'Local newcomer', difficulty: 'Balanced', custom: {},
};
const profile = { name: 'Jordan Mercer', position: 'PG', schoolId: 'marion-thomas', seed: 11, build };
const choice = (id) => ({ type: 'decision', id });

test('builder enforces physical fit and a finite budget while creating distinct playing profiles', () => {
  assert.equal(validateBuild(build), null);
  assert.equal(Object.keys(ARCHETYPES).length, 24);
  const big = { ...build, height: 84, weight: 245, wingspan: 92, position: 'C', secondaryPosition: 'PF',
    archetype: 'Rim protector', secondaryArchetype: 'Glass cleaner', frame: 'Power' };
  assert.equal(validateBuild(big), null);
  const guard = buildRatings(build);
  const center = buildRatings(big);
  assert.ok(guard.start.handling > center.start.handling);
  assert.ok(guard.start.speed > center.start.speed);
  assert.ok(center.start.rebounding > guard.start.rebounding);
  assert.ok(center.start.interiorDefense > guard.start.interiorDefense);
  assert.ok(guard.ceilings.threePoint > center.ceilings.threePoint);
  assert.ok(validateBuild({ ...build, weight: 250 }));
  assert.ok(validateBuild({ ...build, wingspan: 88 }));
  assert.ok(validateBuild({ ...build, secondaryPosition: 'C' }));
  assert.ok(validateBuild({ ...build, archetype: 'Rim protector' }));
  assert.ok(validateBuild({ ...build, archetype: 'Custom', custom: { handling: 5, finishing: 5, passing: 3 } }));
  const custom = { ...build, archetype: 'Custom', custom: { threePoint: 5, passing: 5, speed: 2 } };
  assert.equal(validateBuild(custom), null);
  assert.ok(buildRatings(custom).start.threePoint > buildRatings({ ...custom, custom: {} }).start.threePoint);
  for (const preview of [guard, center, buildRatings(custom)]) {
    assert.ok(Object.keys(preview.start).every((key) => preview.start[key] < preview.ceilings[key]));
  }
});

test('growth is seeded, bounded and varies between prospects and years', () => {
  const base = useBuild(generatePlayer({ id: 'test', teamId: 'test', level: 'highSchool', position: 'PG',
    random: seededRandom(42) }), build);
  const trials = Array.from({ length: 120 }, (_, seed) => maturation(base, seed, 0));
  assert.ok(trials.some(({ height }) => height === build.height));
  assert.ok(trials.some(({ height }) => height > build.height));
  assert.deepEqual(maturation(base, 19, 0), maturation(base, 19, 0));
  for (let year = 0; year < 3; year++) maturePlayer(base, 17, year);
  assert.ok(base.height >= build.height && base.height <= 87);
  assert.ok(base.weight > build.weight);
  assert.ok(Object.keys(base.attributes).every((key) => base.attributes[key] <= base.ceilings[key]));
});

test('verified school catalog produces regional schedules without double-booking', () => {
  assert.equal(new Set(ECOSYSTEM.map(({ id }) => id)).size, ECOSYSTEM.length);
  assert.equal(ECOSYSTEM.length, 112);
  const teams = ecosystemTeams(2, 0);
  const rounds = ecosystemSchedule(teams, 0);
  assert.equal(rounds.length, 22);
  for (const round of rounds) {
    assert.equal(round.length, 56);
    assert.equal(new Set(round.flatMap(({ home, away }) => [home.id, away.id])).size, teams.length);
  }
  const charter = ECOSYSTEM.find(({ id }) => id === 'marion-thomas');
  const prep = ECOSYSTEM.find(({ id }) => id === 'montverde');
  assert.ok(prep.exposure > charter.exposure);
  assert.notEqual(schoolProjection(build, prep).role, schoolProjection(build, charter).role);
  const charterGames = rounds.flat().filter(({ home, away }) => [home.id, away.id].includes(charter.id));
  assert.ok(charterGames.every(({ home, away }) => home.city === 'Newark' && away.city === 'Newark'));
  assert.ok(rounds.some((games) => games.some(({ kind }) => kind === 'National showcase')));
});

test('visibility gates ranking and recruiting while leaving lower-tier paths open', () => {
  const player = { id: 'user', position: 'PG', state: 'NJ', height: 66, wingspan: 69, athleticism: 73,
    overall: 77, academics: 68, exposure: 2, evidence: scoutingEvidence() };
  assert.equal(discover([], player, 2)[0].rank, null);
  const games = { appearances: 20, minutes: 580, points: 410, attempts: 310, made: 150, assists: 110, turnovers: 62,
    strength: 55 * 20, highs: 11, lows: 6 };
  const local = { ...player, exposure: 41, evidence: { ...player.evidence, ...games } };
  const tested = { ...local, height: 76, wingspan: 80,
    exposure: 83, evidence: { ...local.evidence, strength: 81 * 20, showcases: 5, summerGames: 2, summerProduction: 24 } };
  assert.ok(evaluate(tested, 3).score > evaluate(local, 3).score);
  const localRank = discover([], local, 3)[0];
  const evaluated = discover([], tested, 3)[0];
  assert.ok(evaluated.rank != null);
  assert.ok(realRecruiting(evaluated, 3, [], null, 74).filter(({ selectable }) => selectable).length >
    realRecruiting(localRank, 3, [], null, 74).filter(({ selectable }) => selectable).length);
  assert.equal(realRecruiting(evaluated, 3, [], null, 45).some(({ selectable }) => selectable), false);
  const d3 = realRecruiting(evaluated, 3, [], null, 74).find(({ tier }) => tier === 'Division III');
  assert.match(d3.aid, /no athletic scholarship/);
});

test('version 3 persists a physical build, regional results and actual new scouting evidence', async (t) => {
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const send = (state) => fetch(base + '/api/career/season', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(state),
  });
  assert.equal((await fetch(base + '/player-builder.html')).status, 200);
  const response = await fetch(base + '/api/career/builder');
  assert.equal((await response.json()).schools.length, 112);
  const state = { version: 3, profile, commands: [] };
  const start = await (await send(state)).json();
  assert.equal(start.player.height, build.height);
  assert.equal(start.rank.rank, null);
  assert.equal(start.prospects.length, 561);
  assert.equal((await send({ ...state, profile: { ...profile, build: { ...build, wingspan: 90 } } })).status, 400);
  const commands = [choice('film'), { type: 'bulk' }];
  const first = replayHighSchool(profile, commands);
  assert.equal(first.games.length, 5);
  assert.ok(first.prospects.some(({ id, evidence }) => id !== 'career-player' && evidence.appearances > 0));
  assert.ok(first.news.length >= 5);
  assert.deepEqual((await (await send({ ...state, commands })).json()).games, first.games);
});
