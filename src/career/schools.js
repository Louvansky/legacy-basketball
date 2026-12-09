import { generateTeam } from '../simulation/team.js';
import { playerNamer } from '../simulation/names.js';
import { seededRandom } from '../simulation/random.js';

// School identities are real. Groups, ratings, rosters, and results are game data.
const PROGRAMS = [
  ['benedicts', "St. Benedict’s Prep", 'Newark', 'NJ', 0, 78, 80, 74, 75],
  ['bergen', 'Bergen Catholic', 'Oradell', 'NJ', 0, 77, 78, 75, 70],
  ['don-bosco', 'Don Bosco Prep', 'Ramsey', 'NJ', 0, 74, 76, 69, 68],
  ['camden-catholic', 'Camden Catholic', 'Cherry Hill', 'NJ', 0, 68, 73, 57, 62],
  ['sierra-canyon', 'Sierra Canyon', 'Chatsworth', 'CA', 1, 82, 80, 81, 81],
  ['harvard-westlake', 'Harvard-Westlake', 'Studio City', 'CA', 1, 80, 83, 78, 77],
  ['mater-dei', 'Mater Dei', 'Santa Ana', 'CA', 1, 76, 78, 72, 72],
  ['st-john-bosco', 'St. John Bosco', 'Bellflower', 'CA', 1, 73, 75, 67, 73],
  ['montverde', 'Montverde Academy', 'Montverde', 'FL', 2, 89, 87, 92, 88],
  ['img', 'IMG Academy', 'Bradenton', 'FL', 2, 86, 85, 90, 84],
  ['oak-hill', 'Oak Hill Academy', 'Mouth of Wilson', 'VA', 2, 83, 82, 85, 81],
  ['luhi', 'Long Island Lutheran', 'Brookville', 'NY', 2, 81, 83, 86, 80],
  ['link', 'Link Academy', 'Branson', 'MO', 3, 87, 87, 90, 87],
  ['sunrise', 'Sunrise Christian Academy', 'Bel Aire', 'KS', 3, 84, 84, 83, 82],
  ['wasatch', 'Wasatch Academy', 'Mount Pleasant', 'UT', 3, 79, 81, 79, 77],
  ['la-lumiere', 'La Lumiere School', 'La Porte', 'IN', 3, 82, 84, 82, 79],
];

export const PROGRAM_CATALOG = PROGRAMS.map(([id, name, city, state, group, prestige, coaching, exposure, depth]) => ({
  id, name, city, state, group, prestige, coaching, exposure, depth,
  track: group < 2 ? 'Traditional' : 'National prep',
}));

export function programsForYear(seed, year) {
  const nextName = playerNamer(seededRandom(seed ^ (year + 1) * 8791));
  return PROGRAM_CATALOG.map((school, index) => ({
    ...generateTeam({
      ...school, talent: Math.round(53 + school.prestige * 0.23 + school.depth * 0.025),
      style: ['balanced', 'perimeter', 'inside', 'transition'][index % 4], pace: index % 7 - 3,
    }, 'highSchool', (seed + year * 991 + index * 109) >>> 0, nextName),
    ...school,
  }));
}

export const SCHEDULE = Object.freeze({ regionalRounds: 12, showcaseRounds: 10 });

export function buildSchedule(schools, year, { regionalRounds, showcaseRounds } = SCHEDULE) {
  const groups = [0, 1, 2, 3].map((id) => schools.filter(({ group }) => group === id));
  const pairings = [[[0, 3], [1, 2]], [[0, 2], [3, 1]], [[0, 1], [2, 3]]];
  const rounds = [];
  let local = 0;
  let showcase = 0;
  const numberOfRounds = regionalRounds + showcaseRounds;
  for (let week = 0; week < numberOfRounds; week++) {
    const cross = Math.floor((week + 1) * showcaseRounds / numberOfRounds) > Math.floor(week * showcaseRounds / numberOfRounds);
    const games = [];
    const add = (a, b, reverse, kind) => {
      const [home, away] = reverse ? [b, a] : [a, b];
      games.push({ home, away, kind });
    };
    if (cross) {
      const matching = pairings[(showcase + 1) % 3];
      for (const [left, right] of matching) {
        groups[left].forEach((school, index) => {
          const other = groups[right][(index + Math.floor(showcase / 3) + year) % 4];
          add(school, other, (showcase + index + year) % 2, 'Interregional showcase');
        });
      }
      showcase++;
    } else {
      for (const group of groups) {
        for (const [index, [a, b]] of pairings[local % 3].entries()) {
          const kind = group[a].group >= 2 ? 'Prep circuit' : local % 3 === 2 ? 'Rivalry' : 'Regional';
          add(group[a], group[b], (Math.floor(local / 3) + local % 3 + index + year) % 2, kind);
        }
      }
      local++;
    }
    rounds.push(games);
  }
  return rounds;
}
