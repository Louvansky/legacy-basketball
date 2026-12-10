import { clamp, seededRandom } from '../simulation/random.js';
import { playerNamer } from '../simulation/names.js';
import { generateTeam } from '../simulation/team.js';
import { NJ_PROGRAMS, SEC } from './new-jersey.js';
import { PROGRAM_CATALOG } from './schools.js';

const counties = {
  'sierra-canyon': 'Los Angeles', 'harvard-westlake': 'Los Angeles', 'mater-dei': 'Orange', 'st-john-bosco': 'Los Angeles',
  montverde: 'Lake', img: 'Manatee', 'oak-hill': 'Grayson', luhi: 'Nassau', link: 'Taney',
  sunrise: 'Sedgwick', wasatch: 'Sanpete', 'la-lumiere': 'LaPorte', benedicts: 'Essex', 'camden-catholic': 'Camden',
};
const prep = [
  ...PROGRAM_CATALOG.filter(({ group, id }) => group > 0 || ['benedicts', 'camden-catholic'].includes(id)),
  { id: 'brewster', name: 'Brewster Academy', city: 'Wolfeboro', state: 'NH', group: 2, prestige: 84, coaching: 84, depth: 84, exposure: 88 },
  { id: 'paul-vi', name: 'Paul VI High School', city: 'Haddonfield', state: 'NJ', group: 0, prestige: 77, coaching: 76, depth: 77, exposure: 49 },
  { id: 'eastside-camden', name: 'Eastside High School (Camden)', city: 'Camden', state: 'NJ', group: 0, prestige: 74, coaching: 74, depth: 75, exposure: 45 },
  { id: 'camden', name: 'Camden High School', city: 'Camden', state: 'NJ', group: 0, prestige: 82, coaching: 79, depth: 82, exposure: 55 },
].map((school) => ({
  ...school, county: counties[school.id] ?? (school.id === 'brewster' ? 'Carroll' : 'Camden'),
  type: school.group >= 2 || school.id === 'benedicts' ? 'Prep' : ['camden', 'eastside-camden'].includes(school.id) ? 'Public' : 'Private',
  track: school.group >= 2 || school.id === 'benedicts' ? 'National prep' : 'Traditional',
  network: school.group === 1 ? 'california' : school.state === 'NJ' && school.id !== 'benedicts' ? 'south-jersey' : 'national-prep',
  region: school.group === 1 ? 'Southern California' : school.state === 'NJ' && school.id !== 'benedicts' ? 'Camden' : 'National prep',
  conference: school.id === 'benedicts' ? SEC : school.state === 'NJ' ? 'Olympic Conference' : '',
  classification: ({ benedicts: 'Non-Public North A', 'camden-catholic': 'Non-Public South A', 'paul-vi': 'Non-Public South A', camden: 'South, Group III', 'eastside-camden': 'South, Group II' })[school.id] ?? 'Classification not recorded',
  facilities: school.coaching + 5, development: school.coaching, regionalExposure: Math.min(96, school.exposure + 8),
  scheduleStrength: school.prestige, aauConnections: school.exposure, recruitingConnections: school.exposure,
}));

export const ECOSYSTEM = [...NJ_PROGRAMS, ...prep];

export function ecosystemTeams(seed, year, legacy = {}, natural = false) {
  const nextName = playerNamer(seededRandom((seed + year * 17431) >>> 0));
  return ECOSYSTEM.map((program, index) => {
    const profile = legacy[program.id];
    const prestige = clamp(program.prestige + (profile?.growth ?? 0), 40, 96);
    const school = { ...program, prestige };
    return {
      ...generateTeam({
        ...school, talent: Math.round(natural ? 70 + (prestige - 74) * .52 + (school.depth - 73) * .10 : 48 + prestige * .28 + school.depth * .025),
        style: ['balanced', 'perimeter', 'inside', 'transition'][index % 4], pace: index % 7 - 3,
      }, 'highSchool', (seed + year * 911 + index * 389) >>> 0, nextName),
      ...school, group: school.network, ...(profile && { legacy: profile }),
    };
  });
}

function roundRobin(items, round, year) {
  const fixed = items[0];
  const carousel = items.slice(1);
  const move = round % carousel.length;
  const rotated = [fixed, ...carousel.slice(move), ...carousel.slice(0, move)];
  return rotated.slice(0, items.length / 2).map((a, i) => {
    const b = rotated[rotated.length - 1 - i];
    return (round + i + year + Math.floor(round / carousel.length)) % 2 ? [b, a] : [a, b];
  });
}

export function ecosystemSchedule(schools, year) {
  const groups = Map.groupBy(schools, ({ network }) => network);
  return Array.from({ length: 22 }, (_, week) => {
    const exchange = week === 8 || week === 16;
    const guests = new Set();
    const games = [];
    if (exchange) {
      const national = groups.get('national-prep').filter(({ id }) => id !== 'benedicts').slice(0, 4);
      const invitees = groups.get('nj-0').filter(({ prestige }) => prestige >= 72).slice(0, 2);
      const california = groups.get('california').slice(0, 2);
      const invited = [...invitees, ...california];
      invited.forEach((team, index) => {
        const opponent = national[(index + (week === 16 ? 1 : 0)) % national.length];
        guests.add(team.id);
        guests.add(opponent.id);
        games.push({ home: week === 8 ? team : opponent, away: week === 8 ? opponent : team, kind: 'National showcase' });
      });
    }
    for (const teams of groups.values()) {
      const available = teams.filter(({ id }) => !guests.has(id));
      for (const [home, away] of roundRobin(available, week + year * 3, year)) {
        let kind = 'Regional';
        if (home.track === 'National prep') kind = 'National prep circuit';
        else if (home.conference && home.conference === away.conference) kind = home.conference;
        else if (home.county === away.county) kind = `${home.county} County game`;
        games.push({ home, away, kind });
      }
    }
    return games;
  });
}
