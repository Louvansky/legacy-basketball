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

export function generateTeam(club, level, seed) {
  const random = seededRandom(seed);
  const roster = POSITIONS.flatMap((position) => [0, 1].map((depth) => generatePlayer({
    id: `${level}-${club.id}-${position}-${depth}`, teamId: club.id, level, position,
    talent: club.talent - depth * 5, random,
  })).sort((a, b) => b.overall - a.overall));
  const startingLineup = roster.filter((_, index) => index % 2 === 0).map(({ id }) => id);
  const minutes = RULES[level].periods * RULES[level].periodMinutes;
  const rotation = roster.map(({ id }, index) => ({
    playerId: id, position: POSITIONS[Math.floor(index / 2)], minutes: minutes * (index % 2 === 0 ? 0.68 : 0.32),
  }));
  const rating = (keys) => Math.round(roster.reduce((sum, { attributes }) =>
    sum + keys.reduce((total, key) => total + attributes[key], 0), 0) / (roster.length * keys.length));

  return {
    id: club.id, name: club.name, level, roster, startingLineup, rotation,
    offense: rating(['finishing', 'midrange', 'threePoint', 'handling', 'passing']),
    defense: rating(['interiorDefense', 'perimeterDefense', 'rebounding', 'iq']),
    chemistry: integer(random, 65, 84), coaching: integer(random, 66, 84),
    pace: RULES[level].expectedPace + club.pace, style: club.style,
    wins: 0, losses: 0, stats: emptyStats(),
  };
}

export function testTeams(level) {
  const offset = Object.keys(RULES).indexOf(level) * 100;
  return CLUBS.map((club, index) => generateTeam(club, level, 1257 + index * 23 + offset));
}
