import { playerNamer } from './names.js';
import { assignRoles } from './roles.js';
import { generatePlayer, POSITIONS } from './player.js';
import { integer, seededRandom } from './random.js';
import { RULES } from './rules.js';
import { emptyStats } from './stats.js';

const CLUBS = [
  { id: 'harbor', name: 'Harbor City Tide', talent: 75, style: 'perimeter', pace: 3 },
  { id: 'summit', name: 'Summit Ridge Owls', talent: 72, style: 'balanced', pace: -2 },
  { id: 'ironwood', name: 'Ironwood Forge', talent: 69, style: 'inside', pace: -4 },
  { id: 'mesa', name: 'Mesa Valley Suns', talent: 65, style: 'transition', pace: 4 },
];

export function generateTeam(club, level, seed, nextName = playerNamer(seededRandom(seed ^ 0x1cda5))) {
  const random = seededRandom(seed);
  const depthChart = POSITIONS.flatMap((position) => [0, 1].map((depth) => generatePlayer({
    id: `${level}-${club.id}-${position}-${depth}`, teamId: club.id, level, position,
    talent: club.talent - depth * 5, random, nextName,
  })).sort((a, b) => b.overall - a.overall));
  const startingLineup = depthChart.filter((_, index) => index % 2 === 0).map(({ id }) => id);
  const roster = assignRoles(depthChart, startingLineup, level);
  const minutes = RULES[level].periods * RULES[level].periodMinutes;
  const coaching = integer(random, 66, 84);
  const chemistry = integer(random, 65, 84);
  const depthPreference = integer(random, -8, 8);
  const shares = [0.86, 0.78, 0.73, 0.68, 0.65, 0.5, 0.38, 0.28, 0.13, 0.01];
  const weights = roster.map((player, index) => shares[index] *
    (1 + (index < 5 ? -1 : 2) * depthPreference / 100 +
      (player.role === 'superstar' ? 0.08 : player.role === 'allStar' ? 0.04 : 0)));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const rotation = roster.map(({ id, primaryPosition }, index) => ({
    playerId: id, position: primaryPosition, minutes: 5 * minutes * weights[index] / total,
  }));
  const rating = (keys) => Math.round(roster.reduce((sum, { attributes }) =>
    sum + keys.reduce((total, key) => total + attributes[key], 0), 0) / (roster.length * keys.length));

  return {
    id: club.id, name: club.name, level, roster, startingLineup, rotation,
    offense: rating(['finishing', 'midrange', 'threePoint', 'handling', 'passing']),
    defense: rating(['interiorDefense', 'perimeterDefense', 'rebounding', 'iq']),
    chemistry, coaching, depthPreference,
    pace: RULES[level].expectedPace + club.pace, style: club.style,
    wins: 0, losses: 0, stats: emptyStats(),
  };
}

export function testTeams(level) {
  const offset = Object.keys(RULES).indexOf(level) * 100;
  const nextName = playerNamer(seededRandom(11235 + offset));
  return CLUBS.map((club, index) => generateTeam(club, level, 1257 + index * 23 + offset, nextName));
}
