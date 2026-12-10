export const POSITIONS = ['PG', 'SG', 'SF', 'PF', 'C'];
export const ATTRIBUTE_LABELS = {
  finishing: 'Finishing', midrange: 'Midrange', threePoint: 'Three-point', freeThrow: 'Free throws',
  handling: 'Ball handling', passing: 'Passing', perimeterDefense: 'Perimeter defense',
  interiorDefense: 'Interior defense', rebounding: 'Rebounding', speed: 'Speed', strength: 'Strength',
  vertical: 'Vertical', stamina: 'Stamina', iq: 'Basketball IQ',
};

const keys = Object.keys(ATTRIBUTE_LABELS);
const groups = {
  Guard: {
    'Floor general': ['passing', 'iq', 'handling'], 'Shot creator': ['midrange', 'handling', 'finishing'],
    Sharpshooter: ['threePoint', 'freeThrow', 'midrange'], 'Slashing playmaker': ['finishing', 'passing', 'speed'],
    'Two-way guard': ['perimeterDefense', 'handling', 'iq'], 'Combo guard': ['handling', 'threePoint', 'passing'],
    'Defensive specialist': ['perimeterDefense', 'speed', 'stamina'], 'Scoring guard': ['midrange', 'threePoint', 'finishing'],
    'Pass-first playmaker': ['passing', 'handling', 'stamina'],
  },
  Wing: {
    'Three-and-D wing': ['threePoint', 'perimeterDefense', 'iq'], 'Point forward': ['passing', 'handling', 'rebounding'],
    'Athletic slasher': ['finishing', 'vertical', 'speed'], 'Scoring wing': ['midrange', 'finishing', 'freeThrow'],
    'Defensive stopper': ['perimeterDefense', 'interiorDefense', 'strength'], 'Inside-out scorer': ['finishing', 'threePoint', 'strength'],
    'Versatile two-way wing': ['perimeterDefense', 'midrange', 'stamina'],
  },
  Big: {
    'Stretch four': ['threePoint', 'midrange', 'rebounding'], 'Stretch five': ['threePoint', 'interiorDefense', 'strength'],
    'Rim protector': ['interiorDefense', 'vertical', 'rebounding'], 'Post scorer': ['finishing', 'strength', 'freeThrow'],
    'Glass cleaner': ['rebounding', 'strength', 'stamina'], 'Playmaking big': ['passing', 'iq', 'interiorDefense'],
    'Athletic rim runner': ['vertical', 'finishing', 'speed'], 'Two-way big': ['interiorDefense', 'finishing', 'iq'],
  },
};

export const ARCHETYPES = Object.fromEntries(Object.entries(groups).flatMap(([group, entries]) =>
  Object.entries(entries).map(([name, focuses]) => [name, { group, focuses }])));
export const FRAMES = ['Lean', 'Balanced', 'Power'];
export const HANDS = ['Right', 'Left'];
export const DIFFICULTIES = ['Balanced', 'Challenging', 'Long shot'];
export const CIRCUMSTANCES = ['Local newcomer', 'Development program', 'Travel-ball veteran'];
export const ENTRY_PROFILES = {
  'Raw prospect': { change: -6, ceiling: 2, reputation: 18, exposure: 0 },
  'Average freshman': { change: 0, ceiling: 0, reputation: 28, exposure: 0 },
  'Talented local player': { change: 6, ceiling: 2, reputation: 45, exposure: 3 },
  'Middle-school standout': { change: 11, ceiling: 3, reputation: 60, exposure: 14 },
  'Elite incoming freshman': { change: 18, ceiling: 6, reputation: 74, exposure: 42 },
  'Physically gifted prospect': { change: 3, ceiling: 3, reputation: 43, exposure: 6,
    specialties: ['speed', 'vertical', 'strength', 'finishing'] },
  'Undersized skilled guard': { change: 3, ceiling: 3, reputation: 39, exposure: 4,
    specialties: ['handling', 'passing', 'threePoint', 'iq'] },
};
export const MAX_CUSTOM_POINTS = 12;
export const STATES = 'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' ');

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const ideal = [72, 75, 77, 79, 81];

export function positionOptions(position) {
  const index = POSITIONS.indexOf(position);
  return index < 0 ? [] : POSITIONS.filter((_, i) => i !== index && Math.abs(i - index) <= 1);
}

export function archetypesFor(position) {
  const tier = { PG: ['Guard'], SG: ['Guard', 'Wing'], SF: ['Wing'], PF: ['Wing', 'Big'], C: ['Big'] }[position] ?? [];
  return Object.keys(ARCHETYPES).filter((key) => tier.includes(ARCHETYPES[key].group));
}

export function weightLimits(height) {
  return [Math.max(115, 115 + (height - 66) * 4), Math.min(285, 168 + (height - 66) * 7)];
}

export function validateBuild(build) {
  if (!build || typeof build !== 'object' || Array.isArray(build)) return 'Create a player build first.';
  const { firstName, lastName, city, state, position, secondaryPosition, height, weight, wingspan, frame,
    hand, archetype, secondaryArchetype, difficulty, circumstances, custom } = build;
  const name = /^[\p{L}\p{M}][\p{L}\p{M} .'’-]{0,23}$/u;
  if (![firstName, lastName].every((value) => typeof value === 'string' && name.test(value.trim())) ||
      typeof city !== 'string' || !/^[\p{L}][\p{L}\p{M} .’'-]{1,33}$/u.test(city.trim()) || !STATES.includes(state)) {
    return 'Enter a first name, last name, hometown city and state.';
  }
  if (!positionOptions(position).includes(secondaryPosition)) return 'Choose an adjacent secondary position.';
  if (!Number.isInteger(height) || height < 66 || height > 84 || !Number.isInteger(weight) ||
      !Number.isInteger(wingspan) || wingspan < height - 2 || wingspan > height + 9 ||
      weight < weightLimits(height)[0] || weight > weightLimits(height)[1] ||
      !FRAMES.includes(frame) || !HANDS.includes(hand)) return 'Choose plausible measurements, frame and dominant hand.';
  if (!(archetype === 'Custom' || archetypesFor(position).includes(archetype)) ||
      (secondaryArchetype !== '' && (!archetypesFor(secondaryPosition).includes(secondaryArchetype) ||
        archetype === secondaryArchetype))) return 'Choose archetypes that fit both positions.';
  if (!DIFFICULTIES.includes(difficulty) || !(CIRCUMSTANCES.includes(circumstances) || Object.hasOwn(ENTRY_PROFILES, circumstances))) return 'Choose a starting background and difficulty.';
  if (circumstances === 'Undersized skilled guard' && (!['PG', 'SG'].includes(position) || height > 71)) {
    return 'Choose a guard position and a height of 5′11″ or shorter for the undersized skilled background.';
  }
  if (archetype === 'Custom') {
    if (!custom || typeof custom !== 'object' || Array.isArray(custom) ||
        Object.entries(custom).some(([key, points]) => !keys.includes(key) || !Number.isInteger(points) || points < 0 || points > 5) ||
        Object.values(custom).reduce((sum, value) => sum + value, 0) > MAX_CUSTOM_POINTS) {
      return 'Custom builds have 12 points with a maximum of 5 per attribute.';
    }
  }
  return null;
}

export function buildRatings(build) {
  const { height, weight, wingspan, frame, position, archetype, secondaryArchetype, circumstances, difficulty } = build;
  const entry = Object.hasOwn(ENTRY_PROFILES, circumstances) ? ENTRY_PROFILES[circumstances] : null;
  const size = height - 75;
  const reach = wingspan - height - 3;
  const mass = (weight - (151 + (height - 66) * 5.3)) / 10;
  const power = frame === 'Power' ? 1 : frame === 'Lean' ? -1 : 0;
  const primary = ARCHETYPES[archetype]?.focuses ?? [];
  const secondary = ARCHETYPES[secondaryArchetype]?.focuses ?? [];
  const custom = archetype === 'Custom' ? build.custom ?? {} : {};
  const bias = {
    finishing: size * .45 + mass * .48 + reach * .24, threePoint: -mass * .26 - reach * .21,
    midrange: size * .09 - reach * .24, freeThrow: -reach * .26, handling: -size * .63 - mass * .45 - power * .6,
    passing: -size * .14, perimeterDefense: reach * .65 - mass * .46 - Math.max(0, size - 3) * .55,
    interiorDefense: size * .84 + mass * .52 + reach * .58 + power * 1.3,
    rebounding: size * .73 + reach * .67 + power * .9, speed: -size * .75 - mass * .84 - power * 1.5,
    strength: size * .43 + mass * 1.38 + power * 2.7, vertical: -mass * .52 - power * .75,
    stamina: -mass * .72 - power * 1.25, iq: 0,
  };
  const buildTax = Object.values(custom).reduce((sum, points) => sum + points, 0) / keys.length;
  const start = {};
  const ceilings = {};
  for (const [index, key] of keys.entries()) {
    const p = primary.indexOf(key);
    const s = secondary.indexOf(key);
    const focus = (p < 0 ? -2.1 : [9.5, 7, 5][p]) * (archetype === 'Custom' ? 0 : 1) +
      (s < 0 ? 0 : [4, 3, 2][s]) - (secondary.length ? .65 : 0) + (custom[key] ?? 0) * 2.65 - buildTax * 2.65;
    const context = circumstances === 'Development program' && ['iq', 'stamina', 'passing'].includes(key) ? 2 :
      circumstances === 'Travel-ball veteran' && ['finishing', 'handling', 'perimeterDefense'].includes(key) ? 2 : 0;
    const hardship = entry ? 0 : difficulty === 'Long shot' ? 3 : difficulty === 'Challenging' ? 1 : 0;
    const opening = 60 + (index % 4 - 1.5) * .75 + bias[key] + focus + context - hardship + (entry?.change ?? 0) + (entry?.specialties?.includes(key) ? 9 : 0);
    ceilings[key] = clamp(Math.round(79 + bias[key] * 1.23 + focus * 1.25 + (entry?.ceiling ?? 0)), 49, entry ? 97 : 95);
    start[key] = clamp(Math.round(opening), 33, ceilings[key] - 7);
  }
  const order = [...keys].sort((a, b) => start[b] - start[a]);
  const mismatch = height - ideal[POSITIONS.indexOf(position)];
  const outlook = mismatch <= -4 ? 'Undersized for the listed position' :
    mismatch >= 4 ? 'Above-average size for the listed position' : 'Conventional size for the listed position';
  return { start, ceilings, strengths: order.slice(0, 3), weaknesses: order.slice(-3).reverse(), outlook };
}

export function formatHeight(inches) {
  return `${Math.floor(inches / 12)}′${inches % 12}″`;
}

export function schoolProjection(build, school) {
  const { start } = buildRatings(build);
  const skill = Object.values(start).reduce((sum, value) => sum + value, 0) / Object.values(start).length;
  const incumbent = school.depth * .50 + school.prestige * .36 + 8;
  const role = skill >= incumbent - 3 ? 'Compete for varsity minutes' : skill >= incumbent - 13 ?
    'Reserve rotation competition' : 'Developmental path';
  return { role, competition: Math.round(incumbent), development: school.development, exposure: school.exposure };
}
