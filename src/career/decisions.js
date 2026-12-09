import { clamp } from '../simulation/random.js';

const option = (id, label, preview, effects, attributes) => ({ id, label, preview, effects, attributes });

export function seasonDecision(week, career) {
  const { status, games } = career;
  switch (week) {
    case 0:
      return {
        title: 'Set your practice priorities',
        situation: 'Coach has asked how you want to prepare for your first varsity week.',
        options: [
          option('shooting', 'Stay for shooting reps', 'Improve your jumper. Extra work costs energy.', { fatigue: 12 }, { midrange: 2, threePoint: 2 }),
          option('film', 'Break down film with coach', 'Improve decision-making and earn coach trust. You give up court reps.', { trust: 8, fatigue: 3 }, { iq: 2 }),
          option('teammates', 'Run with the second unit', 'Build teammate chemistry and passing. The extra scrimmage is tiring.', { chemistry: 9, fatigue: 9 }, { passing: 2 }),
        ],
      };
    case 2:
      return {
        title: 'Academic checkpoint',
        situation: `Your academic standing is ${status.academics}/100. The simulated school requires 55 to dress for games.`,
        options: [
          option('study', 'Attend supervised study hall', 'Raise grades and coach trust. A long day costs energy.', { academics: 14, trust: 4, fatigue: 7 }),
          option('family', 'Study at home with family', 'Make modest academic progress and boost morale.', { academics: 7, morale: 9, fatigue: -4 }),
          option('workout', 'Keep the scheduled workout', 'Improve your handle, but lose academic ground and trust.', { academics: -8, trust: -4, fatigue: 9 }, { handling: 3 }),
        ],
      };
    case 4: {
      const last = games.at(-1);
      const scored = last?.line?.points ?? 0;
      return {
        title: 'Local media availability',
        situation: scored >= 15 ? `A reporter asks about your ${scored}-point game.` :
          'A local reporter asks what your class brings to the team.',
        options: [
          option('team-first', 'Credit your teammates', 'Build chemistry and local reputation with a team-focused answer.', { chemistry: 8, reputation: 4 }),
          option('goals', 'Talk about your own goals', 'Gain more local attention and exposure. Coach may see it as self-promotion.', { reputation: 9, exposure: 6, trust: -5 }),
          option('decline', 'Decline and recover', 'Keep a low profile and save energy. You miss the interview’s exposure.', { morale: 4, fatigue: -10 }),
        ],
      };
    }
    case 6:
      return {
        title: 'Postseason preparation',
        situation: status.fatigue >= 25 ? 'The regular-season workload is catching up with you.' :
          'You have a short window to prepare for the tournament.',
        options: [
          option('recover', 'Take a recovery block', 'Reduce fatigue and lift morale. You skip extra skill work.', { fatigue: -24, morale: 5 }),
          option('defense', 'Work on your assignments', 'Improve perimeter defense and earn trust. The session adds fatigue.', { fatigue: 11, trust: 6 }, { perimeterDefense: 3 }),
          option('study-post', 'Prioritize schoolwork', 'Improve standing and eligibility. Use the remaining time to rest.', { academics: 10, fatigue: -9 }),
        ],
      };
  }
}

const LABELS = {
  academics: 'Academics', trust: 'Coach trust', chemistry: 'Team chemistry', reputation: 'Local reputation',
  exposure: 'National exposure', morale: 'Morale', fatigue: 'Fatigue', threePoint: 'Three-point shooting',
  midrange: 'Midrange', iq: 'Basketball IQ', passing: 'Passing', handling: 'Ball handling',
  perimeterDefense: 'Perimeter defense',
};

export function applyChoice(career, choice) {
  const changes = [];
  for (const [target, effects] of [[career.status, choice.effects], [career.player.attributes, choice.attributes ?? {}]]) {
    for (const [key, amount] of Object.entries(effects)) {
      const before = target[key];
      target[key] = clamp(before + amount, 0, target === career.status ? 100 : 98);
      if (before !== target[key]) changes.push(`${LABELS[key]} ${before} → ${target[key]}`);
    }
  }
  return changes;
}

export function publicDecision(decision) {
  if (!decision) return null;
  return {
    title: decision.title, situation: decision.situation,
    options: decision.options.map(({ id, label, preview }) => ({ id, label, preview })),
  };
}
