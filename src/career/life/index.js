import { ACTIVITIES, ENVIRONMENTS, EQUIPMENT, FILM_QUESTIONS, HABITS } from '../../../public/js/life-options.js';
import { ARCHETYPES } from '../../../public/js/player-build.js';
import { clamp, seededRandom } from '../../simulation/random.js';
import { grassrootsEvent, respondGrassroots } from '../grassroots.js';
import { beginStories, resolveStory, storyEvent } from './stories.js';
import { CareerError } from '../season.js';
import { basketballDate, checkInjury, dailyPlan, dateLabel, dayGate, epoch, finishDay, fixtureDay, nextPreseason, preseasonSession, risk, schoolYear, weekday } from './calendar.js';

const traits = ['ambition', 'confidence', 'discipline', 'workEthic', 'leadership', 'competitiveness', 'loyalty'];
const clamp100 = (value) => clamp(value, 0, 100);
const courseNames = ['English', 'Math', 'Science', 'History'];
const socialPosts = ['team-post', 'training-post', 'highlight-post'];
const contactActions = {
  family: ['ask-advice', 'share-news'],
  friend: ['make-plans', 'check-in'],
  coach: ['feedback', 'role-talk'],
  teammate: ['practice-plan', 'team-check'],
  teacher: ['study-plan', 'check-grades'],
  recruiter: ['scouting-feedback'],
};

export function createLife(profile, player, school) {
  const { background, personality, goal, romance, jersey } = profile.life;
  const random = seededRandom(profile.seed ^ 0x6ce0c);
  const abilities = Object.fromEntries(traits.map((key) => [key, 49 + Math.floor(random() * 12)]));
  const leaning = { Reflective: 'discipline', Outgoing: 'leadership', Driven: 'ambition', Steady: 'workEthic', 'Team-first': 'loyalty' };
  abilities[leaning[personality]] += 11;
  abilities.competitiveness += background === 'Competitive athletic household' ? 9 : 0;
  abilities.discipline += background === 'Academically focused household' ? 7 : 0;
  abilities.confidence += background === 'Former athlete parent' ? 5 : 0;
  abilities.workEthic += background === 'Independent prospect' ? 7 : 0;
  const contact = (name, role, priority, bond = 54) => ({ name, role, priority, bond, trust: bond, memory: [], last: null });
  const family = ['Alex', 'Robin', 'Cameron', 'Taylor'][Math.floor(random() * 4)];
  const friend = ['Jules Reed', 'Ari Bennett', 'Casey Rivera', 'Jamie Park'][Math.floor(random() * 4)];
  const birthMonth = 1 + Math.floor(random() * 8);
  const birthDate = 1 + Math.floor(random() * 27);
  const birth = `2011-${String(birthMonth).padStart(2, '0')}-${String(birthDate).padStart(2, '0')}`;
  const life = {
    ...(profile.integrated && { management: 'balanced', priority: 'none', advancement: null, latestActivity: null }),
    ...(profile.naturalPlay && { naturalPlay: true }),
    birth, background, personality, goal, romance, jersey, day: epoch(0), year: 0, used: 0, actions: 0, playedToday: false,
    traits: abilities, happiness: 68, stress: background === 'Competitive athletic household' ? 31 : 22,
    energy: 83, soreness: 9, sleepQuality: 74, conditioning: player.attributes.stamina,
    cash: background === 'Limited household budget' ? 16 : background === 'Supportive basketball family' ? 40 : 26,
    savings: 0, allowance: background === 'Limited household budget' ? 3 : 7, gear: 'issued', owned: ['issued'],
    habits: { sleep: 0, meals: 0, hydration: 0 }, routine: { 0: 'rest', 2: 'homework' }, progress: {}, sessions: {}, signatures: [],
    entries: [], finance: [], schoolId: school.id, relationships: {}, injury: null, resolved: [], academicCredits: 0,
    attendance: 0, backlog: 0, courses: Object.fromEntries(courseNames.map((name, i) => [name, 68 + i * 3])),
    rivals: {}, followers: 8 + Math.floor(school.exposure / 8), posts: [], messages: [],
    contacts: {
      family: contact(`${family} ${profile.build.lastName}`, 'Guardian', background === 'Academically focused household' ? 'Academic balance' : 'Long-term wellbeing', 67),
      friend: contact(friend, 'Classmate', 'Time together and keeping commitments', 61),
      coach: contact('Coach Ellis', 'Varsity coach', school.coaching > 80 ? 'Game awareness and efficiency' : 'Practice effort and defense'),
      teammate: contact(school.roster[0].name, 'Teammate', 'Teamwork and competition for minutes'),
      teacher: contact('Ms. Molina', 'Teacher', 'Regular preparation and completed assignments'),
    },
    ...(romance && { connection: 'Friends' }),
  };
  if (profile.worldPlay) {
    const teammate = school.roster[0];
    life.contacts.teammate.playerId = teammate.id;
    life.contacts.teammate.priority = `${teammate.archetype} · Wants a bigger role, prefers extra reps to talking about the depth chart`;
  }
  if (profile.activeStory) beginStories(life);
  return life;
}

function memory(career, id, text, bond = 0) {
  const { life } = career;
  const contact = life.contacts[id];
  if (!contact) return;
  contact.bond = clamp100(contact.bond + bond);
  contact.trust = clamp100(contact.trust + Math.max(-2, Math.min(2, bond)));
  contact.last = life.day;
  contact.memory.push({ date: dateLabel(life.day), text });
  life.messages.push({ date: dateLabel(life.day), sender: contact.name, text });
  if (contact.memory.length > 10) contact.memory.shift();
}

function log(career, id, detail, detailType = 'Activity') {
  const { life } = career;
  life.entries.push({ day: life.day, date: dateLabel(life.day), id, title: detailType, detail });
  if (life.management) life.latestActivity = { title: detailType, detail, date: dateLabel(life.day) };
  if (life.entries.length > 140) life.entries.shift();
}

function finance(life, detail, amount) {
  life.cash += amount;
  life.finance.push({ date: dateLabel(life.day), detail, amount });
}

export function travelCost(career, regular) {
  if (!career.life?.management) return 0;
  const { cash, background } = career.life;
  // Modeled assistance keeps a low-cost route open for local evaluation.
  return regular <= 8 && (background === 'Limited household budget' || cash < regular) ? 0 : regular;
}

export function payTravel(career, name, amount) {
  if (amount > 0) {
    if (career.life.cash < amount) throw new CareerError('This trip is outside the current travel budget.');
    finance(career.life, name, -amount);
  }
}

function study(career, amount) {
  const { life, status } = career;
  const course = courseNames[(life.day + life.actions) % courseNames.length];
  life.courses[course] = clamp100(life.courses[course] + amount);
  life.backlog = Math.max(0, life.backlog - amount);
  status.academics = clamp100(status.academics + Math.max(1, Math.floor(amount / 2)));
  life.traits.discipline = clamp100(life.traits.discipline + 1);
}

function activityError(career, id, venue) {
  const { life } = career;
  const activity = ACTIVITIES[id];
  const plan = dailyPlan(career);
  if (!activity) return 'Choose a known activity.';
  if (id === 'work' && life.entries.some((entry) => entry.day === life.day && entry.id === id)) return 'You already worked a shift today.';
  if (life.actions >= 3 || activity.minutes > plan.remaining) return 'This activity does not fit around today’s commitments.';
  if (life.energy < activity.energy + 9 && activity.energy > 0) return 'Your energy is too low. Schedule recovery first.';
  if (activity.skill && id !== 'film' && life.injury) return 'The athletic trainer has restricted physical workouts until clearance.';
  if (id === 'rehab' && !life.injury) return 'Rehabilitation becomes available when an injury is active.';
  if (id === 'date' && (!life.romance || life.connection !== 'Dating')) return 'A date requires an active, opted-in relationship.';
  if (activity.skill && (!ENVIRONMENTS[venue] || life.cash < ENVIRONMENTS[venue].cost)) return 'Choose a training location within your budget.';
  return null;
}

function workout(career, id, venue, score) {
  const { player, life, school } = career;
  const activity = ACTIVITIES[id];
  const skill = activity.skill;
  const current = player.attributes[skill];
  const ceiling = player.ceilings[skill];
  const visits = (life.sessions[id] ?? 0) + 1;
  const weight = player.weight;
  const focus = ARCHETYPES[player.archetype]?.focuses.includes(skill) ?? false;
  const gain = current >= ceiling ? 0 : clamp(Math.round(
    13 + (school.coaching + school.facilities - 145) * .09 + ENVIRONMENTS[venue].quality * .2 +
    (life.traits.workEthic - 52) * .13 + (player.consistency - 65) * .055 +
    (player.potential - current) * .11 + (life.energy - 66) * .18 - life.soreness * .09 -
    career.year * .43 - Math.max(0, current - 66) * .29 +
    (player.height - 74) * (skill === 'finishing' || skill === 'rebounding' ? .1 : 0) -
    (skill === 'speed' ? Math.max(0, weight - 205) * .05 : 0) +
    Math.min(3, visits * .13) + (focus ? 3 : 0) + (score - 50) * .085), 2, 32);
  life.sessions[id] = visits;
  if (ENVIRONMENTS[venue].cost) finance(life, ENVIRONMENTS[venue].name, -ENVIRONMENTS[venue].cost);
  const total = (life.progress[skill] ?? 0) + gain;
  if (total >= 100 && current < ceiling) {
    player.attributes[skill]++;
    life.progress[skill] = total - 100;
  } else life.progress[skill] = total;
  if (skill === 'stamina') life.conditioning = player.attributes.stamina;
  return gain === 0 ? 'At the current attribute ceiling.' :
    `${gain} development points · ${life.progress[skill]} / 100 toward the next rating${player.attributes[skill] > current ? ' · Rating increased by 1' : ''}.`;
}

function executeActivity(career, id, venue = 'school', score = 50) {
  const error = activityError(career, id, venue);
  if (error) return error;
  const { life, status } = career;
  const item = ACTIVITIES[id];
  life.used += item.minutes;
  life.actions++;
  life.energy = clamp100(life.energy - item.energy);
  let detail = `${item.minutes} min.`;
  if (item.skill) {
    if (id !== 'film') life.soreness = clamp100(life.soreness + 12);
    const before = career.player.attributes[item.skill];
    detail = workout(career, id, venue, score);
    if (life.management) {
      const skill = ACTIVITIES[id].name.toLowerCase();
      const observed = career.player.attributes[item.skill] > before ?
        `Work on ${skill} carried over to your game rating.` :
        career.player.attributes[item.skill] >= career.player.ceilings[item.skill] ?
          'This skill has reached its current ceiling. A different focus will give you more room to improve.' :
          `Your ${skill} session built progress toward a lasting skill gain.`;
      detail = `${observed} ${detail}`;
    }
    life.traits.workEthic = clamp100(life.traits.workEthic + 1);
    checkInjury(career);
  }
  if (['homework', 'tutoring'].includes(id)) {
    study(career, id === 'tutoring' ? 5 : 3);
    if (id === 'tutoring') memory(career, 'teacher', 'You came prepared and asked good questions. We can build on that.', 2);
    detail = 'Reduced your assignment backlog and improved course performance.';
  }
  if (id === 'work') {
    finance(life, 'Part-time shift', 18);
    life.stress = clamp100(life.stress + 3);
    detail = 'Earned $18 in simulated wages.';
  }
  if (['friends', 'family', 'date', 'dance'].includes(id)) {
    const who = id === 'family' ? 'family' : 'friend';
    life.happiness = clamp100(life.happiness + 4);
    life.stress = clamp100(life.stress - 5);
    if (!career.profile.naturalPlay) status.morale = clamp100(status.morale + 2);
    memory(career, who, id === 'date' ? 'I enjoyed our café date. Let’s do this again when you have an open day.' :
      'I’m glad we made time to catch up.', 4);
    life.traits.loyalty = clamp100(life.traits.loyalty + 1);
    detail = 'Improved your relationship and lowered stress.';
  }
  if (['rest', 'sleep', 'rehab'].includes(id)) {
    life.soreness = clamp100(life.soreness - (id === 'rehab' ? 17 : 12));
    status.fatigue = clamp100(status.fatigue - 5);
    if (id === 'sleep') life.sleepQuality = clamp100(life.sleepQuality + 4);
    if (id === 'rehab') life.injury.remaining = Math.max(1, life.injury.remaining - 1);
    detail = id === 'rehab' ? 'Improved recovery. The clearance window still applies.' : 'Restored readiness and reduced soreness.';
  }
  log(career, id, detail, item.name);
  return null;
}

export function lifeDecision(career) {
  const { life } = career;
  const situation = grassrootsEvent(career) ?? storyEvent(career);
  if (situation) return { ...situation, command: situation.command ?? 'story-choice' };
  const gate = dayGate(life);
  if (gate === 'rotation') return {
    title: 'Varsity rotation evaluation',
    situation: 'The staff is setting its opening rotation. Show how you can contribute before the first game.',
    options: [
      { id: 'rotation-workout', label: 'Take the competitive reps', preview: 'Train against the rotation. Your preparation and readiness affect how the staff responds.' },
      { id: 'rotation-film', label: 'Walk through your assignment', preview: 'Review team reads and defensive responsibilities. A lower-load chance to build trust.' },
      { id: 'rotation-rest', label: 'Protect your readiness', preview: 'Use a recovery block and let your prior work speak for you.' },
    ],
  };
  if (gate === 'exam') return {
    ...(life.story && { category: 'Academics', characters: [life.contacts.teacher.name], date: dateLabel(life.day),
      previous: life.contacts.teacher.memory.at(-1)?.text }),
    title: 'Exam and assignment checkpoint',
    situation: `You have ${life.backlog} outstanding workload points. Unfinished work can affect GPA and eligibility.`,
    options: [
      { id: 'exam-study', label: 'Use your study block', preview: 'Spend 75 minutes on coursework and exam preparation.' },
      { id: 'exam-teacher', label: 'Ask for a study plan', preview: 'Spend 45 minutes with your teacher. Reduce backlog and improve trust.' },
      { id: 'exam-schedule', label: 'Keep your schedule', preview: 'Keep the time. Your grades will reflect your existing preparation.' },
    ],
  };
  if (gate) return {
    title: 'Family check-in', situation: 'Your guardian wants to talk about the way school, basketball, and rest fit together.',
    options: [
      { id: 'family-talk', label: 'Make time to talk', preview: 'Spend 45 minutes together to reduce stress and strengthen trust.' },
      { id: 'family-later', label: 'Keep the day open', preview: 'Save your discretionary time. The conversation will remain in your messages.' },
    ],
  };
  return null;
}

function resolveGate(career, id) {
  const { life, status } = career;
  const gate = lifeDecision(career);
  if (!gate?.options.some((choice) => choice.id === id)) throw new CareerError('Choose an option from today’s event.');
  if (id.startsWith('rotation-')) {
    const activity = { 'rotation-workout': 'pickup', 'rotation-film': 'film', 'rotation-rest': 'rest' }[id];
    const readiness = life.energy - life.soreness * .42;
    const issue = executeActivity(career, activity);
    if (issue && id !== 'rotation-rest') throw new CareerError(issue);
    if (!issue && id !== 'rotation-rest') {
      const earned = id === 'rotation-workout' && readiness >= 65 &&
        ((life.sessions.pickup ?? 0) + (life.sessions.conditioning ?? 0)) >= 2 ? 5 : id === 'rotation-film' ? 3 : 1;
      status.trust = clamp100(status.trust + earned);
      memory(career, 'coach', earned >= 5 ?
        'You handled the competitive reps well. I’ll consider you for a bigger rotation role.' :
        'You made your assignment clear. Keep building consistency before the opener.', earned);
    }
    life.resolved.push(life.day);
    career.history.push({ title: gate.title, detail: gate.options.find((row) => row.id === id).label,
      changes: [dateLabel(life.day)] });
    return;
  }
  const minutes = id === 'exam-study' ? 75 : ['exam-teacher', 'family-talk'].includes(id) ? 45 : 0;
  if (dailyPlan(career).remaining < minutes) throw new CareerError('There is no room for that option today.');
  life.used += minutes;
  let result = 'Kept your current plans.';
  if (id === 'exam-study') {
    study(career, 8);
    life.stress = clamp100(life.stress + 1);
    result = 'Improved course performance and reduced homework backlog.';
  } else if (id === 'exam-teacher') {
    study(career, 5);
    memory(career, 'teacher', 'Follow the plan we made and check in at the next exam.', 7);
    result = 'Set a study plan, improved grades, and strengthened your teacher relationship.';
  } else if (id === 'exam-schedule') {
    const change = life.backlog >= 9 ? -4 : life.backlog < 4 ? 2 : 0;
    status.academics = clamp100(status.academics + change);
    result = change < 0 ? 'Missing work pulled academic standing down.' :
      change > 0 ? 'Your preparation held up and academic standing improved.' : 'Academic standing held steady.';
  } else if (id === 'family-talk') {
    memory(career, 'family', 'I’m glad you told me how things are going. We can plan around the next busy week.', 6);
    const previousStress = life.stress;
    life.stress = clamp100(previousStress - 9);
    result = previousStress > life.stress ? 'Your family relationship improved and stress dropped.' :
      'Making time for the conversation strengthened trust with your family.';
  } else memory(career, 'family', 'Let me know when you have a quieter day. I would like to hear how things are going.');
  life.resolved.push(life.day);
  if (life.management) life.latestActivity = { title: gate.title, detail: result, date: dateLabel(life.day) };
  career.history.push({ title: gate.title, detail: result, changes: [dateLabel(life.day)] });
}

function advanceDays(career, target) {
  const { life } = career;
  const event = basketballDate(career);
  const stop = Math.min(target, epoch(life.year + 1) - 1, event ?? Infinity);
  const before = life.day;
  const summary = { days: 0, workouts: 0, academics: 0, recovery: 0, organized: [], skipped: 0 };
  while (life.day < stop && !dayGate(life) && !storyEvent(career) && !grassrootsEvent(career) && !dailyPlan(career).game) {
    const planned = life.routine[weekday(life.day)];
    const session = preseasonSession(life);
    const jobs = [];
    if (session?.activity && life.management !== 'full' && !life.entries.some((entry) => entry.day === life.day && entry.id === session.activity)) jobs.push({ id: session.activity, organized: session.name });
    if (planned) jobs.push({ id: planned });
    if (life.management && life.priority !== 'none' && [3, 6].includes(weekday(life.day)) && !planned && !session) {
      jobs.push({ id: life.priority });
    }
    if (life.story && life.management !== 'full' && dailyPlan(career).school && life.backlog >= 6 &&
        !jobs.some(({ id }) => ['homework', 'tutoring'].includes(id))) jobs.unshift({ id: 'homework' });
    if (life.management && life.management !== 'full') {
      if ([24, 70, 210].includes(schoolYear(life)) && !dayGate(life)) jobs.push({ id: 'homework' });
      else if (life.energy < 40 || life.soreness > 60) jobs.unshift({ id: 'rest' });
    }
    if (life.plans?.length) {
      for (const plan of life.plans.filter(({ day }) => day <= life.day)) {
        const error = executeActivity(career, plan.activity, 'school');
        const text = error ? `We couldn't make today work. ${error}` : plan.activity === 'friends'
          ? 'I’m glad we made time to catch up away from basketball.'
          : 'Good session. Next time let’s trade who leads the workout.';
        memory(career, plan.contact, text, error ? 0 : 2);
        log(career, plan.activity, text, error ? 'Plan fell through' : 'Plan completed');
      }
      life.plans = life.plans.filter(({ day }) => day > life.day);
    }
    for (const { id, organized } of jobs) {
      if (executeActivity(career, id, 'school')) {
        summary.skipped++;
        continue;
      }
      if (ACTIVITIES[id].skill) summary.workouts++;
      else if (['homework', 'tutoring'].includes(id)) summary.academics++;
      else if (['rest', 'sleep', 'rehab'].includes(id)) summary.recovery++;
      if (organized) summary.organized.push(organized);
    }
    finishDay(career);
  }
  if (life.management && life.day > before) {
    summary.days = life.day - before;
    summary.from = dateLabel(before);
    summary.to = dateLabel(life.day);
    const previous = life.advancement;
    if (previous?.to === summary.from && life.collectAdvances) {
      summary.from = previous.from;
      for (const key of ['days', 'workouts', 'academics', 'recovery', 'skipped']) summary[key] += previous[key];
      summary.organized = [...previous.organized, ...summary.organized];
    }
    life.advancement = summary;
  }
  return !dayGate(life) && !storyEvent(career) && !grassrootsEvent(career);
}

export function reachGameDay(career) {
  const target = fixtureDay(career);
  return target == null || advanceDays(career, target);
}

export function reachBasketballEvent(career) {
  return advanceDays(career, basketballDate(career) ?? career.life.day);
}

export function changeLifeYear(career, year) {
  const { life, school } = career;
  if (life.schoolId !== school.id) {
    life.relationships[life.schoolId] = { coach: life.contacts.coach, teammate: life.contacts.teammate };
    life.contacts.coach = life.relationships[school.id]?.coach ?? {
      name: school.coaching >= 80 ? 'Coach Rivera' : 'Coach Bennett', role: 'Varsity coach',
      priority: school.coaching >= 80 ? 'Film preparation and execution' : 'Practice attendance and energy',
      bond: 45, trust: 45, memory: [], last: life.day,
    };
    life.contacts.teammate = life.relationships[school.id]?.teammate ?? {
      name: school.roster[0].name, role: 'Teammate', priority: 'Earn a place in the varsity rotation',
      bond: 42, trust: 42, memory: [], last: life.day,
    };
    if (career.profile.worldPlay) life.contacts.teammate.playerId ??= school.roster[0].id;
    life.schoolId = school.id;
    life.stress = clamp100(life.stress + 7);
    memory(career, 'friend', 'The new school changes our routine. We can still make time to keep in touch.', -3);
  }
  if (life.story) {
    life.story.rotationEdge = 0;
    life.story.practice = null;
    life.story.gameNews = null;
    life.story.firstStart = null;
    life.story.recruitContact = null;
  }
  life.year = year;
  life.day = epoch(year);
  life.used = 0;
  life.actions = 0;
  life.playedToday = false;
  life.injury = null;
  life.energy = clamp100(life.energy + 12);
  life.soreness = clamp100(life.soreness - 20);
}

export function recordLifeGame(career, entry) {
  const { life, status } = career;
  life.playedToday = true;
  if (entry.line?.seconds) {
    life.energy = clamp100(life.energy - Math.round(entry.line.seconds / 145));
    life.soreness = clamp100(life.soreness + Math.round(entry.line.seconds / 135));
    life.traits.confidence = clamp100(life.traits.confidence + (entry.won ? 2 : -1));
    if (entry.line.assists >= 4) life.traits.leadership = clamp100(life.traits.leadership + 1);
    if (entry.line.points >= 14) memory(career, 'family', `I saw you scored ${entry.line.points} against ${entry.opponent}. How do you feel about the game?`, 1);
    if (entry.line.points >= 16) life.followers += Math.max(1, Math.floor((entry.line.points + status.exposure) / 10));
    const candidates = [
      ['clutch-line', 'Reliable at the line', 'free-throws', 'freeThrow', entry.line.freeThrowsMade >= 4],
      ['floor-reader', 'Pick-and-roll reader', 'reads', 'passing', entry.line.assists >= 5 && entry.line.turnovers <= 2],
      ['deep-threat', 'Deep-range threat', 'catch-shoot', 'threePoint', entry.line.threesMade >= 3],
    ];
    for (const [key, name, drill, attribute, performance] of candidates) {
      if ((life.sessions[drill] ?? 0) >= 10 && career.player.attributes[attribute] >= 68 && performance &&
          !life.signatures.some((signature) => signature.id === key)) {
        life.signatures.push({ id: key, name, date: dateLabel(life.day) });
        career.history.push({ title: 'Signature skill developed', detail: name, changes: [dateLabel(life.day)] });
      }
    }
  }
  if (life.management) {
    const line = entry.line;
    const prep = life.preGame;
    const text = !line ? entry.reason :
      line.assists >= 3 && line.assists > line.turnovers ?
        `You created ${line.assists} assists with ${line.turnovers} turnovers. Keep making those reads as we review the rotation.` :
        line.fieldGoalsAttempted >= 5 && line.percentages.fieldGoal < 35 ?
          `You shot ${line.fieldGoalsMade}-for-${line.fieldGoalsAttempted}. Let’s review the looks you took and your readiness before the next game.` :
          `You logged ${(line.seconds / 60).toFixed(1)} minutes in the ${entry.won ? 'win' : 'loss'}. ${line.starter ? 'Keep backing up your starting role.' : 'Your next opportunity is still earned in practice and games.'}`;
    life.gameReview = { text, prep, exposure: status.exposure, opponent: entry.opponent };
    if (line && (line.assists >= 3 || line.fieldGoalsAttempted >= 5 || career.week === 0)) {
      memory(career, 'coach', text, line.assists >= 3 && line.assists > line.turnovers ? 2 : 0);
    }
  }
  if (Math.abs(entry.score - entry.allowed) <= 6) {
    life.rivals[entry.opponent] = (life.rivals[entry.opponent] ?? 0) + 1;
  }
  checkInjury(career);
}

function sendMessage(career, command) {
  const { life, status } = career;
  const { id, value } = command;
  const contact = life.contacts[id];
  if (!contact || !(contactActions[id]?.includes(value) || career.profile.naturalPlay && id === 'coach' && value === 'ask-aau')) throw new CareerError('That conversation is not available.');
  if (contact.last === life.day && contact.memory.at(-1)?.outgoing) throw new CareerError('You already contacted this person today.');
  if (career.profile.naturalPlay && id === 'coach' && value === 'ask-aau') {
    if (life.aauInquiry?.year === career.year) throw new CareerError('Coach already checked the club calendar for you this year.');
    const recommended = contact.trust >= 52 && career.player.attributes.iq >= 61;
    life.aauInquiry = { year: career.year, recommended };
    memory(career, id, recommended ? 'I sent a recommendation to the local club staff. Their spring tryout will still decide your spot.' :
      'Start with the public regional workouts. I don’t know enough about your game to recommend you yet.');
    contact.memory.at(-1).outgoing = true;
    return;
  }
  if (career.profile.worldPlay && ['make-plans', 'practice-plan'].includes(value)) {
    life.plans ??= [];
    if (life.plans.some(({ contact: other }) => other === id)) throw new CareerError('You already have plans with this person.');
    const tomorrow = life.day + 1;
    const alternate = weekday(tomorrow) !== 6 && (contact.bond < 55 || basketballDate(career) === tomorrow);
    const day = tomorrow + Number(alternate);
    const accepted = contact.bond >= 38 && day < epoch(life.year + 1) && life.plans.every((plan) => plan.day !== day);
    if (accepted) life.plans.push({ contact: id, day, activity: value === 'make-plans' ? 'friends' : 'catch-shoot' });
    const reply = accepted
      ? `${alternate ? 'Tomorrow is tight. How about' : 'I’m free'} ${dateLabel(day)}? I’ve saved the time.`
      : 'I can’t make time right now. Ask me again after my schedule clears.';
    memory(career, id, reply);
    contact.memory.at(-1).outgoing = true;
    return;
  }
  const replies = {
    'ask-advice': 'Protect some time for school, rest, and the people you care about. We can talk again when you need it.',
    'share-news': 'Thanks for telling me how you are doing. I want to hear about the work as much as the results.',
    'make-plans': 'I have time after school. Put a visit in your calendar when it fits.',
    'check-in': 'Thanks for checking on me. It means a lot when basketball gets busy.',
    feedback: `Your trust is ${status.trust}/100. Prepared practices, efficient decisions, and defensive effort earn bigger opportunities.`,
    'role-talk': 'I review the lineup based on matchups, role competition, and recent performances.',
    'practice-plan': 'Let’s rotate who leads the workout. Good reads matter more than getting every shot.',
    'team-check': 'The best locker rooms make space for everyone. Let’s keep talking after games.',
    'study-plan': `You have ${life.backlog} workload points outstanding. Tutoring or homework will help before the next deadline.`,
    'check-grades': `Your current simulation GPA is ${(status.academics / 25).toFixed(2)}. Check the next exam before taking on more commitments.`,
    'scouting-feedback': `Our current evaluation: ${contact.priority}. Keep us updated as your season progresses.`,
  };
  memory(career, id, replies[value], value === 'feedback' ? 0 : 1);
  contact.memory.at(-1).outgoing = true;
  if (value === 'practice-plan') status.chemistry = clamp100(status.chemistry + 1);
  if (value === 'ask-advice') life.stress = clamp100(life.stress - 2);
}

export function lifeCommand(career, command, recruiting) {
  const { life, status } = career;
  const { type, id, value, venue } = command;
  if (type === 'enable-story') {
    beginStories(life);
    life.management ??= 'balanced';
    life.priority ??= 'none';
    return;
  }
  if (type === 'grassroots-choice') return respondGrassroots(career, id, memory);
  if (type === 'story-choice') {
    return resolveStory(career, id, {
      memory,
      activity: (career, task) => {
        const issue = executeActivity(career, task);
        if (issue) throw new CareerError(issue);
      },
    });
  }
  if ((storyEvent(career) || grassrootsEvent(career)) && (type === 'life-choice' || type === 'advance-life' || !career.profile.naturalPlay && ['activity', 'drill'].includes(type))) {
    throw new CareerError('Respond to the current situation on Home before continuing.');
  }
  if (type === 'management') {
    life.management = id;
    life.priority ??= 'none';
    life.advancement ??= null;
    return;
  }
  if (type === 'priority') {
    if (!life.management) life.management = 'balanced';
    life.priority = id;
    return;
  }
  if (type === 'life-choice') return resolveGate(career, id);
  if (dayGate(life) && (type === 'advance-life' || !career.profile.naturalPlay && ['activity', 'drill'].includes(type))) throw new CareerError('Resolve today’s important event first.');
  if (type === 'advance-life') {
    const target = id === 'day' ? life.day + 1 : id === 'week' ? life.day + 7 : fixtureDay(career) ?? life.day + 7;
    if (basketballDate(career) === life.day) throw new CareerError('Resolve today’s scheduled basketball event first.');
    advanceDays(career, id === 'decision' ? life.day + 100 : target);
    return;
  }
  if (type === 'activity' || type === 'drill') {
    const question = FILM_QUESTIONS[life.day % FILM_QUESTIONS.length];
    const score = type === 'activity' ? 50 : id === 'film' ? (value === question.correct ? 100 : 15) : value;
    const error = executeActivity(career, id, venue, score);
    if (error) throw new CareerError(error);
    if (type === 'drill' && career.profile.worldPlay) {
      life.drillBests ??= {};
      if (score > (life.drillBests[id] ?? -1)) {
        life.drillBests[id] = score;
        log(career, id, `${ACTIVITIES[id].name} · ${score}/100`, 'New training best');
      }
    }
    return;
  }
  if (type === 'routine') {
    life.routine[value] = id === 'none' ? null : id;
    return;
  }
  if (type === 'habit') {
    life.habits[id] = value;
    return;
  }
  if (type === 'message') {
    const outreach = recruiting?.find(({ status }) => status === 'Evaluating' || status === 'Scholarship offer' || status === 'Recruiting opportunity');
    if (id === 'recruiter' && outreach) {
      life.contacts.recruiter ??= { name: `${outreach.name} recruiting staff`, role: 'Recruiter', priority: outreach.reason, bond: 40, trust: 40, memory: [], last: null };
    }
    sendMessage(career, command);
    return;
  }
  if (type === 'relationship') {
    const contact = life.contacts.friend;
    if (id === 'disable') {
      life.romance = false;
      delete life.connection;
      return;
    }
    if (!life.romance) throw new CareerError('Romance is switched off.');
    if (id === 'ask' && life.connection === 'Friends' && contact.bond >= 70) {
      life.connection = 'Dating';
      memory(career, 'friend', 'I’d like that. Let’s keep it simple and make a plan for a free afternoon.', 4);
      return;
    }
    if (id === 'end' && life.connection === 'Dating') {
      life.connection = 'Friends';
      memory(career, 'friend', 'I understand. I need a little space, but thank you for being honest.', -8);
      return;
    }
    throw new CareerError('This relationship choice is not currently available.');
  }
  if (type === 'finance') {
    const amount = value;
    if (id === 'save' && life.cash >= amount) {
      finance(life, 'Moved to savings', -amount);
      life.savings += amount;
      return;
    }
    if (id === 'withdraw' && life.savings >= amount) {
      finance(life, 'Moved from savings', amount);
      life.savings -= amount;
      return;
    }
    throw new CareerError('There is not enough money available for that transfer.');
  }
  if (type === 'gear') {
    const equipment = EQUIPMENT[id];
    if (!life.owned.includes(id)) {
      if (life.cash < equipment.cost) throw new CareerError('This cosmetic item is outside your budget.');
      finance(life, equipment.name, -equipment.cost);
      life.owned.push(id);
    }
    life.gear = id;
    return;
  }
  if (type === 'post') {
    if (!socialPosts.includes(id) || life.posts.at(-1)?.date === dateLabel(life.day)) throw new CareerError('Choose one update per day.');
    const last = career.games.at(-1);
    if (id === 'highlight-post' && !last?.line?.points) throw new CareerError('Play and score in a game before sharing a highlight.');
    if (id === 'training-post' && !life.entries.some((entry) => entry.day === life.day && ACTIVITIES[entry.id]?.skill)) {
      throw new CareerError('Complete a workout today before sharing training.');
    }
    const gain = id === 'highlight-post' ? Math.max(1, Math.floor((last.line.points + status.exposure) / 7)) : 1;
    life.followers += gain;
    status.reputation = clamp100(status.reputation + (id === 'highlight-post' ? 2 : 1));
    if (id === 'team-post') status.chemistry = clamp100(status.chemistry + 1);
    const text = id === 'highlight-post' ? `${last.line.points} points against ${last.opponent}.` :
      id === 'team-post' ? 'Gave teammates credit for their work.' : 'Shared a verified training session.';
    life.posts.push({ date: dateLabel(life.day), text, reactions: gain });
  }
}

export function lifeView(career, colleges) {
  const { life } = career;
  const { remaining, obligations } = dailyPlan(career);
  const now = dateLabel(life.day);
  const age = Number(now.slice(0, 4)) - Number(life.birth.slice(0, 4)) - (now.slice(5) < life.birth.slice(5) ? 1 : 0);
  const next = fixtureDay(career);
  const goalMet = {
    'Become a varsity starter': career.games.some(({ line }) => line?.starter) ||
      career.archives.some(({ lifeGoal }) => lifeGoal === 'Varsity starter'),
    'Graduate with a 3.00 GPA': life.academicCredits >= 24 && career.status.academics >= 75,
    'Earn a college opportunity': colleges.some(({ selectable }) => selectable),
    'Stay healthy and develop': life.signatures.length > 0 && !life.injury,
  }[life.goal];
  const exam = [24, 70, 144, 210].map((offset) => epoch(life.year) + offset)
    .find((day) => day >= life.day && !life.resolved.includes(day));
  const question = FILM_QUESTIONS[life.day % FILM_QUESTIONS.length];
  return {
    ...life, date: now, age, goalMet, remaining, injuryRisk: risk(life),
    upcomingPlans: (life.plans ?? []).map(({ contact, day, activity }) => ({ name: life.contacts[contact].name, date: dateLabel(day), activity })),
    calendarBlocked: basketballDate(career) === life.day,
    preseason: preseasonSession(life), nextPreseason: nextPreseason(life),
    nextBasketballEvent: basketballDate(career) == null ? null : dateLabel(basketballDate(career)),
    stressNote: life.stress >= 70 ? (life.backlog >= 7 ? 'Unfinished assignments are adding pressure.' :
      life.soreness >= 45 ? 'Recent workload is carrying over.' : 'A crowded schedule has added pressure. A support or recovery choice can help.') : null,
    nextGame: next == null ? null : dateLabel(next), nextExam: exam == null ? null : dateLabel(exam), obligations,
    decision: lifeDecision(career), events: life.entries.slice(-20).reverse(), messages: life.messages.slice(-25).reverse(),
    finance: life.finance.slice(-15).reverse(),
    clinic: { prompt: question.prompt, answers: question.answers },
    recruiterAvailable: colleges.some(({ status }) => ['Evaluating', 'Scholarship offer', 'Recruiting opportunity'].includes(status)),
    trainingAvailability: Object.fromEntries(Object.keys(ACTIVITIES).map((id) => [id, activityError(career, id, 'school')])),
  };
}
