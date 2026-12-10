import { clamp } from '../../simulation/random.js';
import { runGame, simulateGame } from '../../simulation/game.js';
import { RULES } from '../../simulation/rules.js';
import { CareerError, matchTeam, playerId } from '../season.js';
import { createMoments } from '../moments.js';
import { dailyPlan, dateLabel, schoolYear } from './calendar.js';

const choice = (id, label, preview, disabled = false) => ({ id, label, preview, disabled });
const positionBattle = [
  'The varsity rotation has an opening',
  'Coach wants to see what changed over summer',
  'Set a role before the evaluation season',
  'The final preseason starts with a leadership test',
];

export function beginStories(life) {
  life.story ??= { seen: {}, battle: null, rotationEdge: 0, latest: null, gameNews: null, practice: null };
}

function incumbent(career) {
  return career.school.roster.find((player) => player.primaryPosition === career.player.primaryPosition &&
    career.school.startingLineup.includes(player.id));
}

export function storyEvent(career) {
  const { life, phase, year } = career;
  const story = life.story;
  if (!story || career.active || phase === 'complete') return null;
  const offset = schoolYear(life);
  const natural = career.profile.naturalPlay;
  const open = ['regular', 'semifinal', 'final', 'sectional'].includes(phase);
  const { coach, friend, family, teacher } = life.contacts;
  const space = dailyPlan(career).remaining;
  const canPractice = space >= 65 && life.energy >= 28 && !life.injury && career.status.academics >= 50;
  const battle = story.battle?.year === year ? story.battle : null;
  const event = (key, category, title, situation, characters, options, previous, support) =>
    ({ key: `${year}-${key}`, category, title, situation, characters, options, previous, support, date: dateLabel(life.day) });
  const unseen = (key) => !story.seen[`${year}-${key}`];

  if (!natural && open && !battle && offset >= 5 && offset <= 67 && unseen('rotation-open')) {
    const rival = incumbent(career);
    return event('rotation-open', 'Basketball', positionBattle[year],
      `${coach.name} is testing both you and ${rival.name} at ${career.player.primaryPosition}. Choose a focus before the staff watches you against the first unit.`,
      [coach.name, rival.name], [
        choice('prepare-shoot', 'Prepare as a scorer', 'Add a catch-and-shoot priority to the weekly plan until the evaluation.'),
        choice('prepare-film', 'Learn the offense', 'Use film study to prepare for a playmaking role.'),
        choice('prepare-defense', 'Build a defensive case', 'Prioritize closeouts and screen navigation.'),
      ], null, `Position incumbent: ${rival.overall} OVR · Current coach trust: ${career.status.trust}/100`);
  }
  if (open && battle?.stage === 'prepare' && life.day >= battle.due) {
    return event('scrimmage', 'Basketball', 'The gym is open. The staff is watching.',
      `${coach.name} divides the floor into two units. You and ${battle.rival} will run opposite sides in an eight-minute scrimmage.`,
      [coach.name, battle.rival], [
        choice('practice-play', 'Play the scrimmage', 'Make decisions in actual possessions. Uses 65 minutes and energy.', !canPractice),
        choice('practice-sim', 'Simulate the scrimmage', 'Use the same engine and readiness, with the team making your decisions.', !canPractice),
        choice('practice-observe', 'Watch from the sideline', 'Keep your readiness and study the rotation. The coach evaluates you with less live evidence.'),
      ], battle.preparation, !canPractice ? 'Live participation needs 65 free minutes, adequate energy, academic eligibility and medical clearance.' :
        `Energy ${Math.round(life.energy)}/100 · ${space} minutes free · Practice stats stay separate from varsity stats.`);
  }
  if (open && battle?.stage === 'coach' && life.day >= battle.due) {
    return event('evaluation', 'Basketball', 'Coach posts the opening rotation',
      battle.report, [coach.name, battle.rival], [
        choice('coach-mentor', 'Ask for a follow-up workout', 'Make film your current priority and establish a follow-up with the staff.'),
        choice('coach-own', 'Keep your own plan', 'Use the feedback without changing your current training priority.'),
      ], battle.practice, 'Scrimmage production is one input. Skill, role competition, coach trust and varsity play still matter.');
  }
  if (open && battle?.stage === 'teammate' && life.day >= battle.due) {
    return event('locker-room', 'Personal life', `${battle.rival} stops by after practice`,
      battle.edge > 0 ? 'They saw the updated rotation board and ask if the two of you can get reps together before the opener.' :
        'They offer to run a few sets together, even though both of you are competing for the same spot.',
      [battle.rival, career.player.name], [
        choice('rival-train', 'Share the workout', 'Build familiarity with your teammate and fit in another team-focused session.', space < 60),
        choice('rival-space', 'Keep the afternoon for yourself', 'Hold on to your time and keep the relationship professional.'),
      ], battle.report);
  }
  if (open && offset >= 20 && offset <= 42 && unseen('friend')) {
    return event('friend', 'Personal life', year >= 2 ? 'A night away from basketball' : 'A birthday invitation',
      year >= 2 ? `${friend.name} asks you to get together before the season gets crowded.` :
        `${friend.name} is having a small birthday get-together and wants you there. They’d like to see you before the season gets busy.`,
      [friend.name], [
        choice('friend-go', 'Go to the get-together', 'Use 75 minutes for the invitation. Make a memory and take a break from basketball.', space < 75),
        choice('friend-reschedule', 'Suggest a quieter afternoon', 'Keep your day open and make a plan to follow up later.'),
      ], friend.memory.at(-1)?.text);
  }
  if (open && unseen('friend-followup') && story.friendFollowup?.year === year && life.day >= story.friendFollowup.due) {
    return event('friend-followup', 'Personal life', 'A second chance to catch up',
      `${friend.name} remembers your plan to catch up and has a quieter afternoon free.`, [friend.name], [
        choice('friend-go', 'Make time today', 'Use 75 minutes together. Strengthen the relationship and take a break.', space < 75),
        choice('friend-pass', 'Send your best and pass', 'Let them know you are unavailable without committing to another date.'),
      ], 'You suggested meeting another day.');
  }
  if (open && (!natural || life.backlog >= 9 || career.status.academics < 56) && unseen('school-work') && offset >= 24 &&
      ((year === 0 && offset <= 29) || life.backlog >= 7 || career.status.academics < 56)) {
    return event('school-work', 'Academics', life.backlog >= 7 ? `${teacher.name} flags an assignment backlog` : 'Your first progress report',
      life.backlog >= 7 ? `${life.backlog} workload points remain outstanding. An after-school plan is available before grades become an eligibility issue.` :
        `${teacher.name} has posted your first marks. There is still time to plan around the varsity schedule and build an academic buffer.`,
      [teacher.name], [
        choice('teacher-plan', 'Take the tutoring slot', 'Use 60 minutes to complete work and improve your relationship with your teacher.', space < 60),
        choice('teacher-homework', 'Finish the assignments yourself', 'Use 45 minutes and clear some work without a tutoring commitment.', space < 45),
        choice('teacher-later', 'Keep your existing plans', 'Preserve your time. Missing work still counts at the next checkpoint.'),
      ], teacher.memory.at(-1)?.text, `Current GPA: ${(career.status.academics / 25).toFixed(2)}. Varsity cutoff: 2.00.`);
  }
  if (!natural && life.injury && unseen('medical-check')) {
    return event('medical-check', 'Personal life', 'The trainer sets a recovery plan',
      `The simulated trainer ruled you out with a ${life.injury.name.toLowerCase()}. Your clearance window still applies even if you feel ready.`,
      ['Athletic trainer'], [
        choice('injury-rehab', 'Use an available rehab slot', 'Spend 45 minutes on recovery under the simulated plan.', space < 45),
        choice('injury-wait', 'Rest and follow the clearance date', 'Keep today open and let ordinary recovery run. You will still sit out until cleared.'),
      ], null, `${life.injury.remaining} modeled recovery days remain.`);
  }
  if (life.stress >= 70 && (!story.supportDay || life.day >= story.supportDay + 28)) {
    const reason = life.backlog >= 10 ? 'unfinished assignments have been piling up' :
      life.soreness > 45 ? 'practices and recent workloads have left you stretched' : 'your calendar has felt crowded lately';
    return event(`support-${life.day}`, 'Personal life', `${family.name} notices a busy stretch`,
      `You mention that ${reason}. Your guardian offers to sit down and adjust the next few days together.`,
      [family.name], [
        choice('support-talk', 'Talk it through', 'Spend 45 minutes, reduce pressure and keep control of your training plan.', space < 45),
        choice('support-light', 'Lighten the training plan', 'Temporarily remove the optional weekly skill focus and prioritize recovery.'),
        choice('support-decline', 'Keep the plan for now', 'Stay with your current schedule. The existing workload still matters.'),
      ], family.memory.at(-1)?.text);
  }
  if (open && life.romance && life.connection === 'Dating' && life.contacts.friend.last &&
      life.day - life.contacts.friend.last >= 13 && career.games.length >= 2 && unseen('partner')) {
    return event('partner', 'Personal life', 'Making room for each other',
      `${friend.name} has noticed your schedules have not lined up lately. They ask if you can make a plan that works for both of you.`,
      [friend.name], [
        choice('partner-time', 'Plan an afternoon together', 'Set aside 75 minutes today, even if it means moving a workout.', space < 75),
        choice('partner-honest', 'Talk honestly about your schedule', 'Keep your time today and set expectations about the busy part of the season.'),
      ], friend.memory.at(-1)?.text);
  }
  if (phase === 'summer' && career.summerIndex === 4 && life.cash < 20 && unseen('camp-budget')) {
    return event('camp-budget', 'Personal life', 'The camp travel budget is tight',
      `${family.name} asks how you want to handle transportation before you decide about camp. A local clinic can still build skills if a trip is out of reach.`,
      [family.name], [
        choice('camp-shift', 'Take a local work shift', 'Use two hours to earn simulated travel money, at the cost of energy.', space < 120 || life.energy < 22),
        choice('camp-local', 'Keep the local route open', 'Save your time and review the free option at the camp decision.'),
      ], null, `Available cash: $${life.cash}. Camp invitations are still evaluated separately.`);
  }
  if (!natural && open && story.firstStart && life.day > story.firstStart.day && unseen('first-start')) {
    return event('first-start', 'Milestone', 'Your first varsity start',
      `${family.name} saw you start against ${story.firstStart.opponent}. They want to mark the moment before the next game.`, [family.name], [
        choice('first-start-talk', 'Celebrate at home', 'Use an hour to spend time together and mark the milestone.', space < 60),
        choice('first-start-focus', 'Keep the normal routine', 'Stay with your current plan. The start still counts in your career.'),
      ], null);
  }
  if (open && life.prospectMeeting && unseen('prospect-contact') && life.day >= life.prospectMeeting.due) {
    const player = life.prospectMeeting;
    return event('prospect-contact', 'Personal life', 'An opponent wants to stay in touch',
      `${player.name} from ${player.school} remembers the varsity matchup and asks if you would be up for an open run after the season.`,
      [player.name], [
        choice('prospect-connect', 'Exchange contact information', 'Keep a real basketball connection for spring and summer opportunities.'),
        choice('prospect-pass', 'Keep it on the court', 'Leave the relationship as a competitive matchup for now.'),
      ]);
  }
  if (!natural && open && story.gameNews && unseen(story.gameNews.kind) && life.day >= story.gameNews.due) {
    const { kind, opponent, detail } = story.gameNews;
    return event(kind, 'Basketball', kind === 'rival-review' ? 'A close matchup is turning into a rivalry' : 'A film session after a tough night',
      detail, [coach.name, opponent], [
        choice('game-film', 'Review the possessions', 'Spend 45 minutes on actual film-study development and a follow-up with coach.', space < 45),
        choice('game-move', 'Keep preparing for the next game', 'Protect your time and let your existing routine run.'),
      ]);
  }
  if (!natural && open && unseen('staff-check') && story.recruitContact && life.day >= story.recruitContact.due) {
    const contact = story.recruitContact;
    return event('staff-check', 'Recruiting', `${contact.program} asks for another look`, contact.reason,
      [`${contact.program} staff`], [
        choice('scout-respond', 'Stay in touch', 'Establish a staff contact. The evaluator still needs game evidence before any offer.'),
        choice('scout-wait', 'Focus on the season', 'Keep your current relationships and let future performances speak.'),
      ], null, 'This is an evaluation, not a scholarship offer.');
  }
  return null;
}

export function completePractice(career, result) {
  const battle = career.life.story.battle;
  const line = result.home.players.find(({ id }) => id === playerId);
  const rival = result.away.players.find(({ id }) => id === battle.rivalId);
  const impact = (p) => p.points + p.assists * 1.7 + p.steals * 1.6 + p.blocks - p.turnovers * 1.7 -
    (p.fieldGoalsAttempted - p.fieldGoalsMade) * .5;
  const difference = impact(line) - impact(rival);
  battle.edge = clamp(Math.round(difference / 2), -5, 7);
  battle.practice = `Your unit ${result.home.points}–${result.away.points} ${battle.rival}’s unit. You recorded ${line.points} points, ${line.assists} assists and ${line.turnovers} turnovers. ${battle.rival} had ${rival.points} points and ${rival.assists} assists.`;
  battle.report = `${battle.practice} ${difference > 2 ? 'Coach saw enough to give your case more weight.' : difference < -2 ?
    'Coach is leaning toward the incumbent and wants to see steadier execution.' : 'Coach is keeping the competition open after a close evaluation.'}`;
  career.life.story.practice = { score: [result.home.points, result.away.points], line, rival, recap: battle.practice, plays: result.plays.slice(-5) };
  battle.stage = 'coach';
  battle.due = career.life.day + 2;
  career.life.energy = clamp(career.life.energy - 17, 0, 100);
  career.life.soreness = clamp(career.life.soreness + 13, 0, 100);
  career.active = null;
  career.moment = null;
  career.activeKind = null;
  career.life.latestActivity = { title: 'Scrimmage complete', detail: battle.practice, date: dateLabel(career.life.day) };
}


function runPractice(career, competitive) {
  const battle = career.life.story.battle;
  const home = { ...matchTeam({ ...career, status: { ...career.status, trust: 100 } }), name: 'Your unit', pace: 18 };
  const source = career.schools.find(({ id }) => id !== career.school.id);
  const slot = source.roster.find((player) => player.primaryPosition === career.player.primaryPosition && source.startingLineup.includes(player.id));
  const opponent = incumbent(career);
  battle.rivalId = opponent.id;
  // Stable fictional practice squads use the same rotations and possession model, on a short clock.
  const away = { ...source, name: `${battle.rival}’s unit`, pace: 18,
    roster: source.roster.map((p) => p.id === slot.id ? opponent : p),
    startingLineup: source.startingLineup.map((id) => id === slot.id ? opponent.id : id),
    rotation: source.rotation.map((row) => row.playerId === slot.id ? { ...row, playerId: opponent.id } : row),
  };
  for (const team of [home, away]) team.rotation = team.rotation.map((row) => ({ ...row, minutes: row.minutes / 4 }));
  const options = { level: 'highSchool', seed: (career.profile.seed + career.life.day * 107) >>> 0,
    rules: { ...RULES.highSchool, periods: 2, periodMinutes: 4, overtimeMinutes: 2 }, trace: true };
  if (!competitive) return completePractice(career, simulateGame(home, away, options));
  career.lastMoment = null;
  career.activeKind = 'practice';
  career.active = runGame(home, away, { ...options, moments: createMoments(playerId, home.id) });
  const first = career.active.next();
  if (first.done) completePractice(career, first.value);
  else career.moment = first.value;
}

export function resolveStory(career, id, tools) {
  const { life, status } = career;
  const { story } = life;
  const event = storyEvent(career);
  const selected = event?.options.find((option) => option.id === id);
  if (!selected || selected.disabled) throw new CareerError('Choose an available response to the current situation.');
  const battle = story.battle;
  let result;
  switch (id) {
    case 'prepare-shoot':
    case 'prepare-film':
    case 'prepare-defense': {
      const rival = incumbent(career);
      const priority = { 'prepare-shoot': 'catch-shoot', 'prepare-film': 'film', 'prepare-defense': 'closeouts' }[id];
      life.priority = priority;
      story.battle = { year: career.year, stage: 'prepare', due: life.day + 9, rival: rival.name, rivalId: rival.id,
        preparation: selected.label, edge: 0 };
      result = `${selected.label}. Your plan holds until you revise it. The evaluation is on ${dateLabel(story.battle.due)}.`;
      break;
    }
    case 'practice-play':
    case 'practice-sim':
      life.used += 65;
      runPractice(career, id === 'practice-play');
      result = career.active ? 'The evaluation is underway.' : story.battle.practice;
      break;
    case 'practice-observe':
      battle.practice = 'You observed the scrimmage from the sideline.';
      battle.report = 'Coach kept the current order while waiting for live evidence. What you show in regular games can still change the rotation.';
      battle.stage = 'coach';
      battle.due = life.day + 2;
      result = battle.practice;
      break;
    case 'coach-mentor':
    case 'coach-own': {
      const wasStarting = matchTeam(career).startingLineup.includes(playerId);
      story.rotationEdge = battle.edge;
      const starting = matchTeam(career).startingLineup.includes(playerId);
      result = starting === wasStarting ? (starting ? 'You remain in the projected starting five.' : 'You remain with the reserve unit.') :
        starting ? 'The staff moved you into the projected starting five.' : 'The staff moved you to the reserve unit for now.';
      if (id === 'coach-mentor') {
        life.priority = 'film';
        tools.memory(career, 'coach', 'Bring one possession to our next film session. We’ll review your first read.', 3);
        result += ' A recurring film focus is set.';
      }
      battle.stage = 'teammate';
      battle.due = life.day + 5;
      break;
    }
    case 'rival-train':
      life.used += 60;
      status.chemistry = clamp(status.chemistry + 4, 0, 100);
      life.energy = clamp(life.energy - 8, 0, 100);
      story.battle.sharedWork = true;
      result = `You and ${battle.rival} worked through the same actions together. Team chemistry improved.`;
      battle.stage = 'open';
      break;
    case 'rival-space':
      battle.stage = 'open';
      result = 'You kept the afternoon free. The rotation remains competitive.';
      break;
    case 'friend-go':
      tools.activity(career, 'friends');
      story.friendFollowup = null;
      result = `You made time for ${life.contacts.friend.name}. Your friendship grew stronger.`;
      break;
    case 'friend-reschedule':
      story.friendFollowup = { year: career.year, due: life.day + 8 };
      tools.memory(career, 'friend', 'Let’s make it a quieter afternoon next week.');
      result = 'You kept the evening open and arranged a follow-up.';
      break;
    case 'friend-pass':
      story.friendFollowup = null;
      result = 'You told your friend you could not make it and kept your existing plans.';
      break;
    case 'teacher-plan':
    case 'teacher-homework':
      tools.activity(career, id === 'teacher-plan' ? 'tutoring' : 'homework');
      result = 'You turned in work before the next checkpoint and improved your academic standing.';
      break;
    case 'teacher-later':
      result = 'You kept your plans. Outstanding work remains on the academic calendar.';
      break;
    case 'injury-rehab':
      tools.activity(career, 'rehab');
      result = 'You completed a monitored session. The trainer’s clearance rule remains in place.';
      break;
    case 'injury-wait':
      result = 'You kept the recovery window and planned around the restriction.';
      break;
    case 'support-talk':
    case 'support-light':
    case 'support-decline':
      story.supportDay = life.day;
      if (id === 'support-talk') {
        life.used += 45;
        life.stress = clamp(life.stress - 17, 0, 100);
        tools.memory(career, 'family', 'We made a plan for the next busy stretch. You can ask for help again.', 5);
        result = 'The conversation lowered your stress and gave you a plan for the next busy stretch.';
      } else if (id === 'support-light') {
        life.priority = 'none';
        life.stress = clamp(life.stress - 9, 0, 100);
        result = 'The extra skill priority is paused. Basic recovery and your explicit routines remain.';
      } else result = 'You kept the existing schedule. The option for support can return after a new stretch.';
      break;
    case 'partner-time':
      tools.activity(career, 'date');
      result = `You made time for ${life.contacts.friend.name} during the season.`;
      break;
    case 'partner-honest':
      tools.memory(career, 'friend', 'Thanks for explaining what this week is like. Let’s look at both of our schedules.', 2);
      result = 'You kept your commitments and agreed to communicate about the busy stretch.';
      break;
    case 'camp-shift':
      tools.activity(career, 'work');
      result = 'You put $18 in the wallet for camp transportation. The choice still comes next.';
      break;
    case 'camp-local':
      result = 'You protected your time and left room for a local development option.';
      break;
    case 'prospect-connect': {
      const peer = life.prospectMeeting;
      life.basketballContact = { ...peer };
      life.contacts['club-friend'] = { name: peer.name, role: 'Basketball connection', priority: 'Competition and a path to minutes',
        bond: peer.bond, trust: peer.bond, memory: [], last: life.day };
      tools.memory(career, 'club-friend', 'I’ll send you the spring workout details when the clubs set their dates.', 4);
      result = `${peer.name} is in your phone and can introduce you to the spring workout.`;
      break;
    }
    case 'prospect-pass':
      result = 'You left the relationship on the court. Public tryouts will still be available.';
      break;
    case 'first-start-talk':
      tools.activity(career, 'family');
      result = 'You celebrated your first start with your family.';
      break;
    case 'first-start-focus':
      result = 'You recorded the milestone and kept your regular schedule.';
      break;
    case 'game-film':
      tools.activity(career, 'film');
      tools.memory(career, 'coach', 'Good. Bring that read to the next matchup.', 2);
      result = 'You added a film session without adding physical load.';
      story.gameNews = null;
      break;
    case 'game-move':
      story.gameNews = null;
      result = 'You kept the preparation already on your calendar.';
      break;
    case 'scout-respond':
      life.contacts.recruiter = { name: `${story.recruitContact.program} recruiting staff`, role: 'Recruiter',
        priority: story.recruitContact.reason, bond: 43, trust: 43, memory: [], last: null };
      tools.memory(career, 'recruiter', 'Thanks for staying in touch. We’ll follow your next evaluated games.', 2);
      result = 'A recruiting contact is now in your phone. No offer was made.';
      break;
    case 'scout-wait':
      result = 'You chose to let your season provide the next evidence.';
      break;
    default: throw new CareerError('This situation has no valid response.');
  }
  story.seen[event.key] = true;
  story.latest = { title: event.title, detail: result, date: event.date };
  life.latestActivity = story.latest;
  career.history.push({ title: event.title, detail: result, changes: [event.date] });
}
