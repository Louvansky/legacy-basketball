import { POSITIONS, overallRating } from '../simulation/player.js';
import { assignRoles } from '../simulation/roles.js';
import { clamp, integer, seededRandom } from '../simulation/random.js';
import { maturation } from './physical.js';

function buildRoster(school, players) {
  const sorted = POSITIONS.map((position) => players.filter((player) => player.primaryPosition === position)
    .sort((a, b) => b.overall - a.overall || a.id.localeCompare(b.id)));
  const startingLineup = sorted.map(([player]) => player.id);
  const roster = assignRoles(sorted.flat(), startingLineup, 'highSchool');
  const weights = [28, 26, 24, 23, 21, 15, 10, 7, 4, 2];
  const total = weights.reduce((a, b) => a + b);
  const rotation = roster.map(({ id, primaryPosition }, index) => ({
    playerId: id, position: primaryPosition, minutes: 160 * weights[index] / total,
  }));
  return { ...school, roster, rotation, startingLineup };
}

export function firstRosters(schools) {
  return schools.map((school) => ({
    ...school, roster: school.roster.map((player, index) => ({
      ...player, grade: (index + 1) % 4, age: 15 + (index + 1) % 4, wingspan: player.height + 3, physicalModel: true,
      academics: 54 + player.workEthic % 34, trust: 48 + player.chemistry % 26, satisfaction: 65,
      ambition: ['Development', 'Exposure', 'Playing time'][index % 3], friendships: [],
    })),
  }));
}

function identifierHash(id) {
  return [...id].reduce((hash, char) => (hash * 33 + char.charCodeAt(0)) >>> 0, 13);
}

export function nextRosters(career, generated, year) {
  const previous = career.schools;
  const aged = new Map();
  const alumni = [];
  const moves = [];
  const selected = career.playerLead;
  for (const school of previous) {
    const survivors = [];
    for (const player of school.roster) {
      const played = career.seasonScoring.get(player.id) ?? 0;
      if (player.grade >= 3) {
        const member = career.poolIndex.get(player.id);
        if (played >= 60 || member?.commitment) alumni.push({ id: player.id, name: player.name, schoolId: school.id,
          points: played, commitment: member?.commitment ?? null, year });
        continue;
      }
      const random = seededRandom((career.profile.seed ^ identifierHash(player.id) ^ (year * 317)) >>> 0);
      const started = school.startingLineup.includes(player.id);
      const physical = maturation(player, career.profile.seed ^ identifierHash(player.id), player.grade);
      const attributes = Object.fromEntries(Object.entries(player.attributes).map(([key, value]) => [
        key, clamp(value + integer(random, -2, started ? 4 : 3) + (key === 'strength' && physical.weight > player.weight ? 1 : 0), 25, 98),
      ]));
      survivors.push({ ...player, ...physical, attributes, grade: player.grade + 1, age: player.age + 1,
        overall: overallRating(player.primaryPosition, attributes), academics: clamp(player.academics + integer(random, -5, 6), 42, 96),
        trust: clamp(player.trust + integer(random, started ? 0 : -5, 5), 25, 100),
        satisfaction: clamp(player.satisfaction + (started ? 11 : played > 55 ? 1 : -18), 10, 100),
      });
    }
    aged.set(school.id, survivors);
  }

  for (const source of previous) {
    for (const player of [...aged.get(source.id)]) {
      const pitched = selected?.id === player.id && selected.year === year - 1 && selected.destination !== source.id;
      if ((!pitched && player.satisfaction >= 49) || player.academics < 52) continue;
      const random = seededRandom((career.profile.seed + identifierHash(player.id) + year * 101) >>> 0);
      if (!pitched && random() > .22) continue;
      const candidate = (pitched ? generated.filter(({ id }) => id === selected.destination) :
        generated.filter((school) => school.county === source.county && school.id !== source.id))
        .find((school) => school.state === source.state && school.county === source.county &&
          aged.get(school.id).filter((row) => row.primaryPosition === player.primaryPosition).length < 2);
      if (!candidate) continue;
      const target = aged.get(candidate.id).filter((row) => row.primaryPosition === player.primaryPosition);
      const opportunity = !target.length || target[0].overall <= player.overall + 3 ? 12 : -8;
      const preference = player.ambition === 'Exposure' ? (candidate.exposure - source.exposure) * .65 :
        player.ambition === 'Development' ? (candidate.development - source.development) * .65 : opportunity * .55;
      const relationship = pitched ? clamp((selected.bond - 40) * .45, 0, 16) : 0;
      const consideration = relationship + opportunity + preference + (player.academics - 58) * .15 + (random() - .5) * 19;
      if (consideration < (pitched ? 15 : 19)) continue;
      aged.set(source.id, aged.get(source.id).filter(({ id }) => id !== player.id));
      aged.get(candidate.id).push({ ...player, teamId: candidate.id, trust: 49, satisfaction: 62,
        friendships: pitched ? [...player.friendships, 'career-player'] : player.friendships });
      moves.push({ id: player.id, player: player.name, from: source.name, to: candidate.name, schoolId: candidate.id, influenced: pitched });
    }
  }

  const schools = generated.map((school) => {
    const players = aged.get(school.id);
    for (const position of POSITIONS) {
      const capacity = 2 - players.filter(({ primaryPosition }) => primaryPosition === position).length;
      for (const athlete of school.roster.filter(({ primaryPosition }) => primaryPosition === position).slice(0, capacity)) {
        const adjustment = -3 + Math.min(2, Math.floor(Math.max(0, school.legacy?.growth ?? 0) / 4));
        const attributes = Object.fromEntries(Object.entries(athlete.attributes).map(([key, value]) =>
          [key, clamp(value + adjustment, 25, 98)]));
        players.push({ ...athlete, id: `${athlete.id}-class-${year}`, grade: 0, age: 15, attributes,
          overall: overallRating(position, attributes), wingspan: athlete.height + 3, physicalModel: true,
          academics: 56 + athlete.workEthic % 30, trust: 53, satisfaction: 60, ambition: 'Development', friendships: [] });
      }
    }
    return buildRoster(school, players);
  });
  return { schools, alumni, moves };
}
