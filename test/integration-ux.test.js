import assert from 'node:assert/strict';
import test from 'node:test';
import { replayHighSchool } from '../src/career/high-school.js';
import { ecosystemTeams } from '../src/career/ecosystem.js';
import { useBuild } from '../src/career/physical.js';
import { matchTeam, playerId } from '../src/career/season.js';
import { generatePlayer } from '../src/simulation/player.js';
import { seededRandom } from '../src/simulation/random.js';
import { simulateGame } from '../src/simulation/game.js';
import { realRecruiting, discover, scoutingEvidence } from '../src/career/scouting.js';
import { summerDecision } from '../src/career/summer.js';

const build = {
  firstName: 'Jordan', lastName: 'Reed', city: 'Newark', state: 'NJ', position: 'PG', secondaryPosition: 'SG',
  height: 72, weight: 164, wingspan: 75, frame: 'Balanced', hand: 'Right', archetype: 'Floor general',
  secondaryArchetype: 'Scoring guard', circumstances: 'Local newcomer', difficulty: 'Balanced', custom: {},
};
const profile = { name: 'Jordan Reed', schoolId: 'marion-thomas', position: 'PG', seed: 11, build, integrated: true,
  life: { background: 'Supportive basketball family', personality: 'Steady',
    goal: 'Become a varsity starter', jersey: 11, romance: false } };
const decision = { type: 'decision', id: 'film' };
const toEvent = { type: 'advance-life', id: 'decision' };

test('automatic preparation respects the calendar, changes real attributes and is replayable', () => {
  const advancing = [decision, toEvent];
  const without = replayHighSchool(profile, advancing);
  const priority = { type: 'priority', id: 'catch-shoot' };
  const commands = [priority, ...advancing];
  const prepared = replayHighSchool(profile, commands);
  assert.ok(prepared.life.advancement.organized.includes('Open gym'));
  assert.ok(prepared.life.advancement.workouts > without.life.advancement.workouts);
  assert.ok(prepared.life.progress.threePoint > (without.life.progress.threePoint ?? 0) ||
    prepared.player.attributes.threePoint > without.player.attributes.threePoint);
  assert.ok(prepared.life.decision);
  assert.equal(prepared.games.length, 0);
  assert.deepEqual(prepared, replayHighSchool(profile, JSON.parse(JSON.stringify(commands))));
  const consistent = replayHighSchool(profile, [
    { type: 'habit', id: 'sleep', value: 0 }, { type: 'advance-life', id: 'week' },
  ]);
  const flexible = replayHighSchool(profile, [
    { type: 'habit', id: 'sleep', value: 1 }, { type: 'advance-life', id: 'week' },
  ]);
  assert.equal(consistent.life.date, flexible.life.date);
  assert.ok(consistent.life.sleepQuality > flexible.life.sleepQuality);
  const family = replayHighSchool(profile, [...advancing, { type: 'life-choice', id: 'family-talk' }]);
  const delayed = replayHighSchool(profile, [...advancing, { type: 'life-choice', id: 'family-later' }]);
  assert.ok(family.life.contacts.family.bond > delayed.life.contacts.family.bond);
  assert.ok(family.life.stress <= delayed.life.stress);
  assert.equal(family.life.remaining, delayed.life.remaining - 45);
  const initial = replayHighSchool(profile, []);
  const different = replayHighSchool(profile, [{ type: 'management', id: 'full' }]);
  assert.equal(initial.life.management, 'balanced');
  assert.equal(different.life.management, 'full');
  assert.deepEqual(different.player.attributes, initial.player.attributes);
  assert.deepEqual(different.rank, initial.rank);
  const old = { ...profile, integrated: false };
  const legacy = replayHighSchool(old, [decision, toEvent]);
  assert.equal(legacy.life.date, '2026-09-25');
  assert.equal(legacy.life.management, undefined);
  const upgraded = replayHighSchool(old, [decision, toEvent, { type: 'management', id: 'basketball' }]);
  assert.equal(upgraded.life.date, legacy.life.date);
  assert.equal(upgraded.life.management, 'basketball');
});

function fixture() {
  const schools = ecosystemTeams(11, 0);
  const school = schools.find(({ id }) => id === profile.schoolId);
  const opponent = schools.find(({ id }) => id === 'great-oaks');
  const player = useBuild(generatePlayer({ id: playerId, teamId: school.id, level: 'highSchool', position: 'PG',
    random: seededRandom(11) }), build);
  return {
    year: 0, player, school, opponent,
    status: { fatigue: 0, academics: 70, chemistry: 64, morale: 72, trust: 71 },
    life: { management: 'balanced', energy: 100, soreness: 0, stress: 25, traits: { confidence: 63 },
      signatures: [], contacts: { coach: { bond: 54 }, teammate: { bond: 54 } } },
  };
}

test('rotation, readiness, chemistry and GPA change match state and simulated outcomes', (t) => {
  const start = fixture();
  const boundary = [54, 56, 58, 60, 62, 64, 66, 68].find((trust) => {
    const trusted = structuredClone(start);
    trusted.status.trust = trust;
    trusted.life.contacts.coach.bond = 95;
    const reserve = structuredClone(start);
    reserve.status.trust = trust;
    reserve.life.contacts.coach.bond = 35;
    return matchTeam(trusted).startingLineup.includes(playerId) && !matchTeam(reserve).startingLineup.includes(playerId);
  });
  assert.ok(boundary);
  const fatigued = structuredClone(start);
  fatigued.life.energy = 23;
  fatigued.life.soreness = 78;
  fatigued.status.fatigue = 63;
  const chemistry = structuredClone(start);
  chemistry.status.chemistry = 95;
  chemistry.life.contacts.teammate.bond = 94;
  const ineligible = structuredClone(start);
  ineligible.status.academics = 49;
  assert.equal(matchTeam(ineligible), ineligible.school);
  const healthy = matchTeam(start);
  const tired = matchTeam(fatigued);
  const connected = matchTeam(chemistry);
  assert.ok(healthy.chemistry < connected.chemistry);
  assert.ok(tired.roster.find(({ id }) => id === playerId).fatigue > healthy.roster.find(({ id }) => id === playerId).fatigue);
  const sample = (team) => {
    const total = { made: 0, attempts: 0, points: 0, minutes: 0, assists: 0 };
    for (let seed = 0; seed < 100; seed++) {
      const game = simulateGame(team, start.opponent, { level: 'highSchool', seed, trace: seed === 0 });
      const user = game.home.players.find(({ id }) => id === playerId);
      total.made += user.fieldGoalsMade;
      total.attempts += user.fieldGoalsAttempted;
      total.minutes += user.seconds / 60;
      total.points += user.points;
      total.assists += game.home.assists;
      if (seed === 0) {
        assert.equal(game.plays.at(-1).home, game.home.points);
        assert.equal(game.plays.at(-1).away, game.away.points);
        assert.ok(game.plays.some(({ text }) => text.includes('scores')));
      }
    }
    return total;
  };
  const ready = sample(healthy);
  const worn = sample(tired);
  const together = sample(connected);
  assert.ok(ready.made / ready.attempts > worn.made / worn.attempts);
  assert.ok(ready.points > worn.points);
  assert.ok(together.assists > ready.assists);
  t.diagnostic(`Same 100 seeds. Fresh/tired FG% ${(100 * ready.made / ready.attempts).toFixed(1)}/${(100 * worn.made / worn.attempts).toFixed(1)}, PPG ${(ready.points / 100).toFixed(1)}/${(worn.points / 100).toFixed(1)}. Ordinary/high chemistry team assists ${(ready.assists / 100).toFixed(1)}/${(together.assists / 100).toFixed(1)}.`);
});

test('summer scouting evidence and eligibility change offer decisions, and travel funds affect opportunities', () => {
  const evidence = { ...scoutingEvidence(), appearances: 16, minutes: 390, points: 236,
    attempts: 172, made: 85, assists: 85, turnovers: 39, boards: 52, defense: 35, strength: 73 * 16,
    showcases: 3, highs: 6, lows: 2 };
  const candidate = { id: 'candidate', position: 'PG', state: 'NJ', height: 73, wingspan: 77, overall: 76,
    athleticism: 70, exposure: 58, academics: 73 };
  const before = discover([], { ...candidate, evidence }, 3)[0];
  const after = discover([], { ...candidate, evidence: { ...evidence, summerGames: 2, summerProduction: 49 } }, 3)[0];
  assert.ok(after.evaluation.score > before.evaluation.score);
  assert.ok(realRecruiting(after, 3, [], null, 73).filter(({ selectable }) => selectable).length > 0);
  assert.ok(realRecruiting(after, 3, [], null, 49).every(({ selectable }) => !selectable));
  const base = { ...fixture(), expanded: true, summerIndex: 4, year: 1, camps: [], status: { fatigue: 8, exposure: 80 } };
  const profile = { rank: 10, evaluation: { visibility: 72 } };
  base.life.cash = 5;
  assert.ok(summerDecision(base, profile, []).options.some(({ id }) => id === 'local-clinic'));
  base.life.cash = 40;
  const camp = summerDecision(base, profile, []).options.find(({ id }) => id === 'attend-camp');
  base.life.finance = [];
  base.life.day = 20480;
  camp.effect();
  assert.equal(base.life.cash, 18);
  assert.ok(base.status.exposure > 80);
});
