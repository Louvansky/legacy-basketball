import { runGame, simulateGame } from '../simulation/game.js';
import { RULES } from '../simulation/rules.js';
import { clamp } from '../simulation/random.js';
import { createMoments } from './moments.js';
import { CareerError, matchTeam, playerId } from './season.js';
import { epoch, dateLabel, dailyPlan } from './life/calendar.js';

const level = 'highSchool';
const programs = [
  { id: 'local', club: 'Brick City Metro', tier: 'Local independent', cost: 0, bar: 49, prestige: 63 },
  { id: 'regional', club: 'Garden State Flight', tier: 'Regional independent', cost: 8, bar: 57, prestige: 72 },
  { id: 'uaa', club: 'Atlantic Select', tier: 'UAA-inspired circuit', cost: 20, bar: 66, prestige: 78, rank: 130 },
  { id: 'adidas', club: 'Eastline United', tier: '3SSB-inspired circuit', cost: 20, bar: 71, prestige: 82, rank: 90 },
  { id: 'nike', club: 'Metro Precision', tier: 'EYBL-inspired circuit', cost: 22, bar: 75, prestige: 88, rank: 55 },
];
const option = (id, label, preview, disabled = false) => ({ id, label, preview, disabled });
const seedFor = (career, offset) => (career.profile.seed + career.year * 10007 + 18001 + offset) >>> 0;

export function grassrootsEvent(career) {
  const { life, year, phase, grassroots } = career;
  if (!grassroots || phase !== 'summer' || career.active || life.day < (grassroots.due ?? epoch(year) + 239)) return null;
  const { stage, prospect } = grassroots;
  const display = (title, situation, options, previous) => ({
    key: `${year}-grassroots-${stage}-${grassroots.games?.length ?? 0}`, category: 'AAU', title, situation, options, previous,
    characters: [prospect?.name, grassroots.coach].filter(Boolean), date: dateLabel(life.day),
    support: `Fictional clubs and memberships · ${year === 0 ? '15U' : year === 1 ? '16U' : '17U'} modeled division.`,
    command: 'grassroots-choice',
  });
  const available = !life.injury && life.energy >= 25;
  if (stage === 'invite') {
    const offers = programs.filter((team) => (!team.rank || (grassroots.rank && grassroots.rank <= team.rank)) && team.cost <= life.cash);
    return display('A spring AAU opportunity', prospect ?
      `${prospect.name} from ${prospect.school} shared the open workouts. Where do you want to compete for a roster spot?` :
      'Local coaches have opened age-group workouts. Choose a program based on competition, role and travel budget.',
    [...offers.map((team) => option('try-' + team.id, team.club, `${team.tier} · $${team.cost} transport · ${team.bar >= 66 ? 'Deep roster' : 'Open rotation'}`)),
      option('aau-decline', 'Focus on school and recovery', 'Skip club basketball this summer.')]);
  }
  if (stage === 'tryout') return display('Win a spot at the tryout',
    `${grassroots.coach} is comparing you with the current ${career.player.primaryPosition} group. The live scrimmage weighs efficiency, playmaking, defense and turnovers.`, [
      option('aau-tryout-play', 'Play the tryout', 'Make decisions during the short evaluation game.', !available),
      option('aau-tryout-sim', 'Simulate the tryout', 'Let the engine evaluate your play against the same competition.', !available),
      option('aau-decline', 'Withdraw and recover', 'Pass on the workout without taking an injury risk.'),
    ]);
  if (stage === 'cut') return display('The roster decision is in', grassroots.evaluation, [
    option('aau-backup', 'Take the local reserve opportunity', 'Play the local bracket with a smaller role and free transportation.'),
    option('aau-decline', 'Walk away this summer', 'Keep the evaluation and use the time for development.'),
  ]);
  if (stage === 'practice') return display('Meet the club and set a role',
    `${grassroots.coach} offers a ${grassroots.role.toLowerCase()} role. ${prospect ? prospect.name + ' shared this workout with you.' : 'Your new teammates are learning the system.'}`, [
      option('aau-team-work', 'Work through the sets together', 'Improve club chemistry and build a relationship. Uses energy.'),
      option('aau-rest', 'Use a recovery day', 'Bring fresher legs into the first tournament weekend.'),
    ], grassroots.evaluation);
  if (stage === 'game') {
    const fixture = fixtureFor(grassroots);
    return display(fixture.label, `${grassroots.club} vs. ${fixture.opponent.name}. ${grassroots.games.length} club games completed.`, [
      option('aau-game-play', 'Play key possessions', 'Use the same engine and keep control at important moments.', Boolean(life.injury)),
      option('aau-game-sim', 'Simulate this game', 'Play the scheduled game automatically and keep the actual box score.'),
    ], grassroots.games.at(-1)?.summary);
  }
  if (stage === 'followup') return display('What comes after this summer?',
    `${prospect?.name ?? grassroots.coach} asks what you want to build on. The tournament is on your scouting record now.`, [
      option('aau-stay-close', 'Keep training together', 'Maintain the relationship and carry better familiarity into future club sessions.'),
      ...(prospect ? [option('aau-school-talk', 'Discuss playing at my school',
        'Invite the prospect to consider your school. They will weigh role, eligibility and travel independently.')] : []),
      option('aau-move-on', 'Focus on my own development', 'Keep the summer results without making a promise.'),
    ], grassroots.finish);
  return null;
}

function setProgram(career, program, role = 'Competing for a spot') {
  const { grassroots: aau, school, year } = career;
  Object.assign(aau, { program, club: program.club, circuit: program.tier, role, coach: 'Coach Jordan', chemistry: 57,
    games: [], stats: {}, standings: [], teams: [] });
  const sources = career.schools.filter(({ id }) => id !== school.id)
    .sort((a, b) => Math.abs(a.prestige - program.prestige) - Math.abs(b.prestige - program.prestige) || a.id.localeCompare(b.id));
  const prospectSchool = aau.prospect && career.schools.find(({ id }) => id === aau.prospect.schoolId);
  const base = prospectSchool ?? sources[0];
  aau.teams = [base, ...sources.filter(({ id }) => id !== base.id).slice(0, 3)].map((source, index) => ({
    ...source, id: `club-${program.id}-${index}`, name: [program.club, 'Ironbound Select', 'Hudson Union', 'Parkway Kings'][index],
    pace: 49 + index * 2, tactical: true, scheme: ['switch', 'press', 'zone', 'man'][index], season: year,
  }));
  aau.standings = aau.teams.map(({ id, name }) => ({ id, name, wins: 0, losses: 0, margin: 0 }));
}

function fixtureFor(aau) {
  const index = aau.games.length;
  const ordered = [...aau.standings].sort((a, b) => b.wins - a.wins || b.margin - a.margin || a.id.localeCompare(b.id));
  if (index < 3) return { opponent: aau.teams[index + 1], label: `AAU tournament · Pool game ${index + 1}` };
  const userIndex = ordered.findIndex(({ id }) => id === aau.teams[0].id);
  return { opponent: aau.teams.find(({ id }) => id === ordered[userIndex ^ 1].id),
    label: userIndex < 2 ? 'AAU tournament final' : 'AAU consolation final' };
}

function updateStandings(aau, game) {
  for (const [team, opponent] of [[game.home, game.away], [game.away, game.home]]) {
    const row = aau.standings.find(({ id }) => id === team.id);
    row[game.winnerId === team.id ? 'wins' : 'losses']++;
    row.margin += team.points - opponent.points;
  }
}

const aauRules = { ...RULES.highSchool, periods: 2, periodMinutes: 14, overtimeMinutes: 3 };
function eligibleTeam(career, tryout) {
  const aau = career.grassroots;
  const base = aau.teams[0];
  const promoted = tryout || aau.role === 'Starter';
  return matchTeam({ ...career, clubEvaluation: true, school: base,
    status: { ...career.status, academics: Math.max(50, career.status.academics), trust: promoted ? 91 : 49, chemistry: aau.chemistry } });
}

export function completeGrassroots(career, result) {
  const { grassroots: aau, life } = career;
  const line = result.home.players.find(({ id }) => id === playerId);
  const kind = career.activeKind;
  career.active = null;
  career.moment = null;
  career.activeKind = null;
  if (kind === 'aau-tryout') {
    const rating = result.home.players.find(({ id }) => id === playerId);
    const played = rating?.seconds ?? 0;
    const skill = Math.round((career.player.attributes.handling + career.player.attributes.perimeterDefense +
      career.player.attributes.finishing + career.player.attributes.threePoint) / 4);
    const read = (line?.assists ?? 0) * 3 + (line?.steals ?? 0) * 3 + (line?.points ?? 0) * .65 -
      (line?.turnovers ?? 0) * 3 + (aau.prospect ? 2 : 0) + (life.aauInquiry?.year === career.year && life.aauInquiry.recommended ? 2 : 0);
    aau.tryout = { line, score: [result.home.points, result.away.points] };
    const score = skill + read;
    aau.role = score >= aau.program.bar + 12 ? 'Starter' : 'Reserve';
    const accepted = score >= aau.program.bar && played > 0;
    aau.evaluation = `${line?.points ?? 0} points, ${line?.assists ?? 0} assists and ${line?.turnovers ?? 0} turnovers. ${accepted ?
      `${aau.coach} offered a ${aau.role.toLowerCase()} role.` : 'The staff filled its places with other prospects. A local reserve spot is available.'}`;
    aau.stage = accepted ? 'practice' : 'cut';
    aau.due = life.day + 4;
    life.latestActivity = { title: 'Tryout complete', detail: aau.evaluation, date: dateLabel(life.day) };
  } else {
    const fixture = fixtureFor(aau);
    if (aau.games.length < 3) {
      const others = aau.teams.filter(({ id }) => ![result.home.id, result.away.id].includes(id));
      updateStandings(aau, simulateGame(...others, { level, seed: seedFor(career, 100 + aau.games.length), rules: aauRules }));
    } else {
      const others = aau.teams.filter(({ id }) => ![result.home.id, result.away.id].includes(id));
      updateStandings(aau, simulateGame(...others, { level, seed: seedFor(career, 133), rules: aauRules }));
    }
    updateStandings(aau, result);
    aau.games.push({ opponent: result.away.name, score: result.home.points, allowed: result.away.points,
      line, date: dateLabel(life.day), summary: result.summary, stage: fixture.label,
      competition: aau.program.prestige });
    for (const [key, value] of Object.entries(line ?? {})) {
      if (typeof value === 'number') aau.stats[key] = (aau.stats[key] ?? 0) + value;
    }
    if (line?.seconds) {
      career.evidence.summerGames++;
      const efficiency = line.fieldGoalsAttempted ? line.fieldGoalsMade / line.fieldGoalsAttempted : 0;
      career.evidence.summerProduction += Math.max(0, line.points + 1.5 * line.assists + 1.6 * line.steals +
        line.blocks + .45 * (line.offensiveRebounds + line.defensiveRebounds) - 1.3 * line.turnovers +
        efficiency * 5 + (aau.program.prestige - 62) * .22);
      if (line.points + line.assists >= 11) career.status.exposure = Math.min(100, career.status.exposure + 2);
    }
    aau.due = life.day + (aau.games.length < 3 ? 3 : 5);
    if (aau.games.length === 4) {
      aau.stage = 'followup';
      const won = result.winnerId === result.home.id;
      aau.finish = fixture.label.includes('consolation') ? (won ? 'Won the consolation final' : 'Lost the consolation final') :
        won ? 'Won the tournament' : 'Tournament runner-up';
      const field = [...result.home.players, ...result.away.players];
      if (!fixture.label.includes('consolation')) {
        aau.finalMvp = field.reduce((a, b) => b.points + b.assists * 1.5 - b.turnovers >
          a.points + a.assists * 1.5 - a.turnovers ? b : a).name;
      }
    }
    life.latestActivity = { title: fixture.label, detail: result.summary, date: dateLabel(life.day) };
  }
  life.energy = clamp(life.energy - 16, 0, 100);
  life.soreness = clamp(life.soreness + 11, 0, 100);
}

export function respondGrassroots(career, id, memory) {
  const event = grassrootsEvent(career);
  const { grassroots: aau, life } = career;
  if (!event?.options.some((choice) => choice.id === id && !choice.disabled)) throw new CareerError('Choose an available AAU response.');
  if (id.startsWith('try-')) {
    const program = programs.find((row) => row.id === id.slice(4));
    setProgram(career, program);
    life.cash -= program.cost;
    if (program.cost) life.finance.push({ date: event.date, detail: 'AAU tryout transportation', amount: -program.cost });
    aau.stage = 'tryout';
    aau.due = life.day + 4;
  } else if (id === 'aau-decline') {
    aau.stage = 'done';
    career.aau.push({ year: career.year, circuit: aau.circuit ?? 'Skipped', result: 'Chose recovery', games: [] });
  } else if (id === 'aau-backup') {
    setProgram(career, programs[0], 'Reserve');
    aau.stage = 'practice';
    aau.due = life.day + 4;
  } else if (['aau-team-work', 'aau-rest'].includes(id)) {
    if (id === 'aau-team-work') {
      aau.chemistry += 7;
      life.energy = Math.max(0, life.energy - 9);
      if (aau.prospect) aau.prospect.bond += 8;
    } else life.energy = Math.min(100, life.energy + 11);
    aau.stage = 'game';
    aau.due = Math.max(life.day + 4, epoch(career.year) + 274);
  } else if (['aau-stay-close', 'aau-school-talk', 'aau-move-on'].includes(id)) {
    if (aau.prospect && id !== 'aau-move-on') {
      const contact = life.contacts['club-friend'];
      if (contact) memory(career, 'club-friend', id === 'aau-school-talk' ?
        'I’ll consider the school if the commute and the rotation make sense for me.' : 'Let’s keep working together after this summer.', 5);
      if (id === 'aau-school-talk') career.playerLead = { ...aau.prospect, destination: career.school.id, year: career.year };
    }
    aau.stage = 'done';
    career.aau.push({ year: career.year, circuit: aau.circuit, result: aau.finish, games: aau.games, stats: aau.stats,
      standings: aau.standings, finalMvp: aau.finalMvp });
  } else {
    const tryout = id.includes('tryout');
    const opponent = tryout ? aau.teams[1] : fixtureFor(aau).opponent;
    const home = eligibleTeam(career, tryout);
    const rules = tryout ? { ...aauRules, periodMinutes: 4 } : aauRules;
    const opts = { level, rules, seed: seedFor(career, tryout ? 1 : 10 + aau.games.length), trace: true };
    if (tryout) {
      home.pace = 18;
      home.rotation = home.rotation.map((row) => ({ ...row, minutes: row.minutes / 4 }));
    }
    const adjustedAway = tryout ? { ...opponent, pace: 18, rotation: opponent.rotation.map((row) => ({ ...row, minutes: row.minutes / 4 })) } : opponent;
    career.activeKind = tryout ? 'aau-tryout' : 'aau-game';
    career.lastMoment = null;
    if (id.endsWith('-sim')) completeGrassroots(career, simulateGame(home, adjustedAway, opts));
    else {
      career.active = runGame(home, adjustedAway, { ...opts, moments: createMoments(playerId, home.id, true) });
      const first = career.active.next();
      if (first.done) completeGrassroots(career, first.value);
      else career.moment = first.value;
    }
  }
  career.history.push({ title: event.title, detail: event.options.find((choice) => choice.id === id).label, changes: [event.date] });
}

export function publicGrassroots(aau) {
  if (!aau) return null;
  const { teams: _teams, ...view } = aau;
  return view;
}
