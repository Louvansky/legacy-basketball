import { clamp, integer } from './random.js';
import { emptyStats } from './stats.js';

export const POSITIONS = Object.freeze(['PG', 'SG', 'SF', 'PF', 'C']);

const ATTRIBUTES = [
  'finishing', 'midrange', 'threePoint', 'freeThrow', 'handling', 'passing', 'perimeterDefense',
  'interiorDefense', 'rebounding', 'speed', 'strength', 'vertical', 'stamina', 'iq',
];

const WEIGHTS = {
  PG: [6, 5, 10, 3, 16, 16, 10, 1, 1, 9, 2, 2, 4, 15],
  SG: [9, 12, 15, 5, 10, 7, 12, 1, 2, 9, 2, 4, 4, 8],
  SF: [12, 8, 11, 3, 7, 6, 13, 5, 6, 8, 5, 5, 4, 7],
  PF: [12, 7, 6, 3, 4, 5, 5, 14, 13, 4, 10, 8, 4, 5],
  C:  [15, 4, 3, 3, 2, 4, 2, 19, 17, 2, 12, 8, 4, 5],
};

const PROFILES = {
  'Floor general': { handling: 12, passing: 16, iq: 10, strength: -10, interiorDefense: -17 },
  'Scoring guard': { midrange: 12, threePoint: 10, handling: 9, passing: -6, interiorDefense: -15 },
  'Three-and-D wing': { threePoint: 13, perimeterDefense: 12, handling: -8, passing: -8 },
  'Athletic slasher': { finishing: 13, speed: 12, vertical: 13, threePoint: -11, freeThrow: -6 },
  'Stretch big': { threePoint: 12, midrange: 10, freeThrow: 8, speed: -8, interiorDefense: -5 },
  'Rim protector': { interiorDefense: 16, rebounding: 12, vertical: 9, threePoint: -18, handling: -14 },
  'Traditional center': { finishing: 11, strength: 14, rebounding: 12, threePoint: -24, speed: -14, handling: -15 },
};

const OPTIONS = {
  PG: ['Floor general', 'Scoring guard'], SG: ['Scoring guard', 'Three-and-D wing', 'Athletic slasher'],
  SF: ['Three-and-D wing', 'Athletic slasher'], PF: ['Stretch big', 'Athletic slasher', 'Rim protector'],
  C: ['Rim protector', 'Stretch big', 'Traditional center'],
};

const SIZE = { PG: [72, 76, 178], SG: [75, 79, 196], SF: [77, 82, 210], PF: [79, 84, 229], C: [81, 87, 245] };
const AGES = { highSchool: [15, 18], college: [18, 23], pro: [19, 35] };
const FIRST = ['Amari', 'Eli', 'Isaiah', 'Mateo', 'Jalen', 'Devin', 'Miles', 'Darius', 'Micah', 'Julian', 'Andre', 'Nico'];
const LAST = ['Hayes', 'Reed', 'Navarro', 'Walker', 'Kim', 'Bennett', 'Cole', 'Lawson', 'Brooks', 'Ellis', 'Price', 'Mercer'];
const HOMETOWNS = ['Newark, NJ', 'Baltimore, MD', 'Detroit, MI', 'Austin, TX', 'Oakland, CA', 'Memphis, TN', 'Raleigh, NC'];

export function overallRating(position, attributes) {
  const weights = WEIGHTS[position];
  return Math.round(ATTRIBUTES.reduce((total, key, index) => total + attributes[key] * weights[index], 0) /
    weights.reduce((sum, weight) => sum + weight, 0));
}

export function generatePlayer({ id, teamId, level, position, talent = 67, random }) {
  const index = POSITIONS.indexOf(position);
  const pick = (items) => items[integer(random, 0, items.length - 1)];
  const archetype = pick(OPTIONS[position]);
  const [minHeight, maxHeight, medianWeight] = SIZE[position];
  const age = integer(random, ...AGES[level]);
  const youth = level === 'highSchool' ? 2 : 0;
  const height = integer(random, minHeight - youth, maxHeight - youth);
  const weight = medianWeight + (height - Math.round((minHeight + maxHeight) / 2)) * 5 + integer(random, -12, 12);
  const breakout = random() < 0.025 ? integer(random, 8, 14) : 0;
  const base = talent + integer(random, -6, 6) + breakout;
  const frame = {
    speed: 6 - index * 3, handling: 6 - index * 4, passing: 4 - index * 2,
    strength: index * 4 - 6, interiorDefense: index * 5 - 10, rebounding: index * 4 - 8,
  };
  const attributes = Object.fromEntries(ATTRIBUTES.map((key) => [
    key, clamp(base + (frame[key] ?? 0) + (PROFILES[archetype][key] ?? 0) +
      integer(random, -7, 7) + integer(random, -4, 4), 25, 98),
  ]));
  const overall = overallRating(position, attributes);
  const upside = random() < 0.045 ? integer(random, 13, 22) : integer(random, 0, age < 23 ? 10 : 5);

  return {
    id, name: `${pick(FIRST)} ${pick(LAST)}`, age, height, weight, hometown: pick(HOMETOWNS),
    primaryPosition: position, secondaryPosition: POSITIONS[index === 0 ? 1 : index === 4 ? 3 : index + (random() < 0.5 ? -1 : 1)],
    archetype, overall, potential: clamp(overall + upside, overall, 99), attributes,
    workEthic: integer(random, 45, 94), consistency: integer(random, 45, 90), durability: integer(random, 55, 96),
    personality: pick(['Reserved', 'Competitive', 'Team-first', 'Outgoing']),
    fatigue: 0, morale: integer(random, 63, 85), confidence: integer(random, 58, 83),
    chemistry: integer(random, 55, 85), teamId, level, careerHistory: [],
    seasonStats: emptyStats(), careerStats: emptyStats(),
  };
}
