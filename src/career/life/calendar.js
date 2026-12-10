import { clamp, seededRandom } from '../../simulation/random.js';

const dayMs = 86400000;
export const epoch = (year) => Date.UTC(2026 + year, 8, 1) / dayMs;
export const dateLabel = (day) => new Date(day * dayMs).toISOString().slice(0, 10);
export const weekday = (day) => new Date(day * dayMs).getUTCDay();
export const schoolYear = (life) => life.day - epoch(life.year);

export function fixtureDay(career) {
  if (career.phase === 'regular') return epoch(career.year) + 87 + career.week * 4;
  if (career.phase === 'semifinal') return epoch(career.year) + 181;
  if (career.phase === 'final') return epoch(career.year) + 185;
  if (career.phase === 'sectional') return epoch(career.year) + 189;
  if (career.phase === 'group-final') return epoch(career.year) + 193;
  return null;
}

export function basketballDate(career) {
  if (career.phase === 'summer') return epoch(career.year) + [270, 282, 296, 309, 322, 340][career.summerIndex];
  if (career.phase === 'senior-showcase') return epoch(career.year) + 212;
  if (career.phase === 'signing') return epoch(career.year) + 235;
  return fixtureDay(career);
}

const preseason = {
  8: { name: 'Open gym', activity: 'pickup' },
  36: { name: 'Team conditioning', activity: 'conditioning' },
  63: { name: 'Preseason film session', activity: 'film' },
  79: { name: 'Varsity rotation evaluation', decision: true },
};

export function preseasonSession(life, day = life.day) {
  return life.management ? preseason[day - epoch(life.year)] : null;
}

export function nextPreseason(life) {
  if (!life.management) return null;
  const next = Object.keys(preseason).map(Number).find((offset) => {
    const day = epoch(life.year) + offset;
    const activity = preseason[offset].activity;
    if (life.story && preseason[offset].decision) return false;

    return day >= life.day && !life.resolved.includes(day) &&
      !life.entries.some((entry) => entry.day === day && entry.id === activity);
  });
  return next === undefined ? null : { ...preseason[next], date: dateLabel(epoch(life.year) + next) };
}

export function dailyPlan(career) {
  const { life } = career;
  const day = weekday(life.day);
  const school = day >= 1 && day <= 5 && schoolYear(life) < 285;
  const game = fixtureDay(career) === life.day && !life.playedToday;
  const session = preseasonSession(life);
  const practice = !session && !game && school && [1, 3, 4].includes(day) && ['regular', 'semifinal', 'final', 'sectional'].includes(career.phase);
  const free = (school ? 210 : 330) - (game || life.playedToday ? 105 : practice ? 75 : 0);
  const obligations = [
    ...(school ? [{ time: '08:00–15:00', label: 'School' }] : []),
    ...(game || life.playedToday ? [{ time: '16:00–17:45', label: life.playedToday ? 'Game played' : 'Varsity game' }] :
      practice ? [{ time: '15:30–16:45', label: 'Team practice' }] : []),
  ];
  return { free, remaining: Math.max(0, free - life.used), obligations, school, practice, game };
}

const academicCheckpoint = (life) => [24, 70, 144, 210].includes(schoolYear(life));

export function dayGate(life) {
  const offset = schoolYear(life);
  if (life.resolved.includes(life.day)) return null;
  if (!life.story && preseasonSession(life)?.decision) return 'rotation';
  if (academicCheckpoint(life)) {
    if (life.naturalPlay ? life.backlog >= 9 : !life.management || offset === 144 || life.backlog >= 9 || life.management === 'full') return 'exam';
  }
  if (!life.story && offset === 42) return life.contacts.family.bond >= 52 ? 'family' : 'check-in';
  return null;
}

export function finishDay(career) {
  const { life } = career;
  const plan = dailyPlan(career);
  if (life.naturalPlay && academicCheckpoint(life) && !life.resolved.includes(life.day) && !dayGate(life)) {
    const change = life.backlog < 4 ? 2 : 0;
    career.status.academics = clamp(career.status.academics + change, 0, 100);
    life.resolved.push(life.day);
  }
  if (plan.school) {
    life.attendance++;
    if (!life.entries.some((entry) => entry.day === life.day && ['homework', 'tutoring'].includes(entry.id))) {
      life.backlog = clamp(life.backlog + 1, 0, 18);
    }
  }
  if (plan.practice && !life.injury) {
    life.energy -= 5;
    life.soreness += 3;
    if (life.attendance % 7 === 0 && life.traits.discipline >= 60) career.status.trust = clamp(career.status.trust + 1, 0, 100);
  }
  const habits = life.habits;
  life.sleepQuality = clamp(life.sleepQuality + (habits.sleep === 0 ? 1 : -2), 25, 95);
  life.energy = clamp(life.energy + 12 + life.sleepQuality / 10 + (habits.meals === 0 ? 5 : -2), 0, 100);
  life.soreness = clamp(life.soreness - (habits.hydration === 0 ? 9 : 5), 0, 100);
  const academicStress = life.story ? (plan.school && life.backlog >= 10 ? 2 : life.backlog >= 7 ? 0 : -2) :
    life.backlog >= 10 ? 2 : -1;
  life.stress = clamp(life.stress + academicStress + (life.story && life.soreness > 55 ? 2 : 0), 0, 100);
  career.status.fatigue = clamp(career.status.fatigue - (habits.sleep === 0 ? 6 : 3), 0, 100);
  if (life.injury) {
    life.injury.remaining--;
    if (life.injury.remaining <= 0) {
      life.injury = null;
      life.messages.push({ sender: 'Athletic trainer', text: 'Your simulated rehabilitation window has ended. You are cleared to resume team activity.', date: dateLabel(life.day + 1) });
    }
  }
  if (weekday(life.day + 1) === 6) {
    life.cash += life.allowance;
  }
  if (schoolYear(life) % 13 === 0) {
    for (const contact of Object.values(life.contacts)) {
      if (contact.last && life.day - contact.last > 30) contact.bond = Math.max(20, contact.bond - 2);
    }
  }
  if (life.management) {
    if (life.happiness < 45 && life.stress >= 60 && weekday(life.day) === 0) {
      career.status.morale = clamp(career.status.morale - 2, 0, 100);
    }
    if (life.happiness >= 65 && life.contacts.family.bond >= 65 && weekday(life.day) === 0) {
      life.stress = clamp(life.stress - 3, 0, 100);
    }
  }
  life.day++;
  life.used = 0;
  life.actions = 0;
  life.playedToday = false;
}

export function risk(life) {
  return clamp(Math.round(life.soreness * .72 + (55 - life.energy) * .64 + (60 - life.sleepQuality) * .2), 0, 100);
}

export function checkInjury(career) {
  const { life, profile } = career;
  if (life.injury || risk(life) < 63) return;
  const random = seededRandom((profile.seed ^ life.day * 83 ^ life.actions * 3167) >>> 0);
  if (random() >= .012 + (risk(life) - 63) * .0015) return;
  const extended = random() < .24;
  life.injury = { name: extended ? 'Ankle sprain' : 'Muscle strain', remaining: extended ? 11 : 5 };
  life.messages.push({ sender: 'Athletic trainer', date: dateLabel(life.day),
    text: `${life.injury.name}. Athletic activity is restricted for ${life.injury.remaining} simulated days.` });
}
