export const BACKGROUNDS = [
  'Supportive basketball family', 'Limited household budget', 'Former athlete parent', 'Academically focused household',
  'Independent prospect', 'Late basketball developer', 'Competitive athletic household',
];
export const PERSONALITIES = ['Reflective', 'Outgoing', 'Driven', 'Steady', 'Team-first'];
export const GOALS = ['Become a varsity starter', 'Graduate with a 3.00 GPA', 'Earn a college opportunity', 'Stay healthy and develop'];
export const ENVIRONMENTS = {
  school: { name: 'School gym', cost: 0, quality: 0 },
  outdoor: { name: 'Outdoor court', cost: 0, quality: -5 },
  rec: { name: 'Recreation center', cost: 4, quality: 6 },
  open: { name: 'Community open gym', cost: 0, quality: 4 },
  private: { name: 'Private trainer', cost: 28, quality: 17 },
  strength: { name: 'Strength facility', cost: 7, quality: 11 },
};
const training = [
  ['free-throws', 'Free throws', 'Shooting', 'freeThrow'],
  ['catch-shoot', 'Catch-and-shoot', 'Shooting', 'threePoint'],
  ['pull-up', 'Pull-up and off-dribble jumpers', 'Shooting', 'midrange'],
  ['contested', 'Contested jumpers', 'Shooting', 'midrange'],
  ['weak-hand', 'Weak-hand handles and security', 'Ball handling', 'handling'],
  ['separation', 'Change of pace and separation', 'Ball handling', 'handling'],
  ['contact', 'Contact and weak-hand finishing', 'Finishing', 'finishing'],
  ['floater', 'Floaters and finishing over length', 'Finishing', 'finishing'],
  ['post', 'Post moves', 'Finishing', 'finishing'],
  ['reads', 'Pick-and-roll reads', 'Playmaking', 'passing'],
  ['transition', 'Transition reads and passing', 'Playmaking', 'passing'],
  ['closeouts', 'Closeouts and screen navigation', 'Defense', 'perimeterDefense'],
  ['help', 'Help positioning and shot blocking', 'Defense', 'interiorDefense'],
  ['glass', 'Box-outs and rebounding', 'Defense', 'rebounding'],
  ['weights', 'Strength and balance', 'Athletic development', 'strength'],
  ['sprints', 'Acceleration and agility', 'Athletic development', 'speed'],
  ['leap', 'Vertical leap and mobility', 'Athletic development', 'vertical'],
  ['conditioning', 'Conditioning', 'Athletic development', 'stamina'],
  ['film', 'Film study and shot selection', 'Mental development', 'iq'],
];
export const ACTIVITIES = Object.fromEntries([
  ...training.map(([id, name, category, skill]) => [id, { name, category, skill, minutes: id === 'film' ? 45 : 65, energy: id === 'film' ? 5 : 13 }]),
  ['homework', { name: 'Homework', category: 'Academics', minutes: 45, energy: 5 }],
  ['tutoring', { name: 'Tutoring', category: 'Academics', minutes: 60, energy: 6 }],
  ['family', { name: 'Family time', category: 'Relationships', minutes: 60, energy: -2 }],
  ['friends', { name: 'Spend time with a friend', category: 'Relationships', minutes: 75, energy: 0 }],
  ['dance', { name: 'School social event', category: 'Relationships', minutes: 90, energy: 4 }],
  ['date', { name: 'Meet up at the café', category: 'Relationships', minutes: 75, energy: 0 }],
  ['pickup', { name: 'Pickup basketball', category: 'Relationships', minutes: 75, energy: 15, skill: 'handling' }],
  ['work', { name: 'Part-time shift', category: 'Finances', minutes: 120, energy: 13 }],
  ['rest', { name: 'Recovery', category: 'Health', minutes: 45, energy: -14 }],
  ['sleep', { name: 'Extra sleep', category: 'Health', minutes: 60, energy: -19 }],
  ['rehab', { name: 'Rehabilitation session', category: 'Health', minutes: 45, energy: -5 }],
]);
export const HABITS = {
  sleep: ['Consistent bedtime', 'Flexible bedtime'],
  meals: ['Regular meals', 'Irregular meals'],
  hydration: ['Carry water', 'Drink when convenient'],
};
export const EQUIPMENT = {
  issued: { name: 'Team-issued shoes', cost: 0 }, court: { name: 'Court Classics', cost: 45 },
  'high-top': { name: 'Goldline High Tops', cost: 68 },
};
export const FILM_QUESTIONS = [
  { prompt: 'A second defender traps you on the wing. Your teammate flashes into the middle. What is your first read?',
    answers: ['Split the trap immediately', 'Hit the open middle teammate', 'Shoot over both defenders'], correct: 1 },
  { prompt: 'The weak-side defender rotates early to stop your drive. Where is the opening?',
    answers: ['The weak-side shooter they left', 'The crowded dunker spot', 'The corner on your own side'], correct: 0 },
  { prompt: 'Your team has numbers in transition, but a defender takes away the rim. What is the best read?',
    answers: ['Force a layup through contact', 'Stop and wait for all defenders', 'Find the open trailer or lane runner'], correct: 2 },
];

export function validateLife(setup) {
  return Boolean(setup && BACKGROUNDS.includes(setup.background) && PERSONALITIES.includes(setup.personality) &&
    GOALS.includes(setup.goal) && typeof setup.romance === 'boolean' && Number.isInteger(setup.jersey) && setup.jersey >= 0 && setup.jersey <= 99);
}

export const MANAGEMENT = {
  basketball: 'Basketball focused',
  balanced: 'Balanced',
  full: 'Full life simulation',
};
