import { overallRating } from '../simulation/player.js';
import { clamp, integer, seededRandom } from '../simulation/random.js';

export function prospectPool(schools, seed, sameClass = false) {
  const random = seededRandom(seed ^ 0xa1a300);
  return schools.flatMap((school) => (sameClass ? school.roster.filter(({ grade }) => grade === 0) : school.roster.slice(0, 5)).map((player) => ({
    id: player.id, name: player.name, schoolId: school.id, school: school.name, state: school.state,
    position: player.primaryPosition, archetype: player.archetype, overall: player.overall - integer(random, 3, 12),
    template: player, ceiling: Math.max(player.overall, player.potential), exposure: integer(random, 15, 60),
  })));
}

export function developProspects(pool, seed, year, standings) {
  const random = seededRandom((seed + 47123 + year * 373) >>> 0);
  for (const player of pool) {
    const school = standings.find(({ id }) => id === player.schoolId);
    player.overall = clamp(player.overall + integer(random, -1, 5), 43, player.ceiling);
    player.exposure = clamp(player.exposure + integer(random, -5, 7) + Math.floor(school.wins / 7), 0, 100);
  }
}

export function rankProspects(pool, user) {
  const ranked = [...pool, user].sort((a, b) =>
    b.overall * 0.86 + b.exposure * 0.14 - a.overall * 0.86 - a.exposure * 0.14 ||
    a.id.localeCompare(b.id));
  const byState = new Map();
  const byPosition = new Map();
  return ranked.map(({ ceiling: _ceiling, template: _template, ...player }, index) => {
    const rank = index + 1;
    const stateRank = (byState.get(player.state) ?? 0) + 1;
    const positionRank = (byPosition.get(player.position) ?? 0) + 1;
    byState.set(player.state, stateRank);
    byPosition.set(player.position, positionRank);
    const stars = rank <= 4 ? 5 : rank <= 16 ? 4 : rank <= 45 ? 3 : rank <= 65 ? 2 : 1;
    return { ...player, rank, stateRank, positionRank, stars };
  });
}

const COLLEGES = [
  { id: 'atlantic', name: 'Atlantic State', need: ['PG', 'SG'], exposure: 75 },
  { id: 'pacific', name: 'Pacific Metro', need: ['SF', 'PF'], exposure: 65 },
  { id: 'central', name: 'Central Valley University', need: ['PF', 'C'], exposure: 52 },
  { id: 'north', name: 'North Coast College', need: ['PG', 'C'], exposure: 44 },
];

export function recruitingInterest(user, year, visits, commitment) {
  return COLLEGES.map(({ id, name, need, exposure }) => {
    const fit = need.includes(user.position);
    const relationship = visits.includes(id);
    const score = user.overall * 0.62 + user.exposure * 0.21 + (fit ? 7 : 0) +
      (relationship ? 10 : 0) + user.stars * 2;
    return {
      id, name, fit, relationship,
      status: commitment === id ? 'Committed' : year >= 2 && score >= 52 + exposure * 0.21 ? 'Scholarship offer' :
        year >= 1 && score >= 43 + exposure * 0.18 ? 'Evaluating' : 'Monitoring',
    };
  });
}

// Keep the same graduating class on varsity rosters while other roster slots turn over.
export function attachClass(schools, pool, year) {
  if (!pool) return schools;
  const members = new Map(pool.map((prospect) => [prospect.id, prospect]));
  return schools.map((school) => ({
    ...school,
    roster: school.roster.map((player) => {
      const prospect = members.get(player.id);
      if (!prospect) return player;
      const template = prospect.template;
      const adjustment = prospect.overall - template.overall;
      const attributes = Object.fromEntries(Object.entries(template.attributes)
        .map(([key, value]) => [key, clamp(value + adjustment, 25, 98)]));
      return {
        ...player, name: prospect.name, archetype: template.archetype, age: year + 15,
        ...(prospect.height && { height: prospect.height, weight: prospect.weight, wingspan: prospect.wingspan, physicalModel: true }),
        secondaryPosition: template.secondaryPosition, attributes,
        overall: overallRating(player.primaryPosition, attributes),
      };
    }),
  }));
}
