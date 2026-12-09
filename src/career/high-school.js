import { runGame, simulateGame } from '../simulation/game.js';
import { generatePlayer, overallRating } from '../simulation/player.js';
import { clamp, seededRandom } from '../simulation/random.js';
import { COUNTING_STATS, emptyStats } from '../simulation/stats.js';
import { applyChoice, publicDecision, seasonDecision } from './decisions.js';
import { createMoments } from './moments.js';
import { attachClass, developProspects, prospectPool, rankProspects, recruitingInterest } from './recruiting.js';
import { buildSchedule, programsForYear } from './schools.js';
import { CareerError, matchTeam, playerId, replayCareer, resolveCareerMoment } from './season.js';
import { improve, summerDecision, summerStages } from './summer.js';

const level = 'highSchool';
const years = ['Freshman', 'Sophomore', 'Junior', 'Senior'];
const academicMin = 50;
const checkpointAt = new Map([[0, 0], [5, 2], [12, 4], [18, 'development'], ['semifinal', 6]]);

function startYear(career, year, schoolId) {
  const schools = attachClass(programsForYear(career.profile.seed, year), career.pool, year);
  Object.assign(career, {
    year, schools, school: schools.find(({ id }) => id === schoolId),
    rounds: buildSchedule(schools, year), week: 0, phase: 'regular', games: [], seasonStats: emptyStats(),
    resolvedWeeks: new Set(), standings: schools.map(({ id, name, state, group, prestige }) =>
      ({ id, name, state, group, prestige, wins: 0, losses: 0, differential: 0, winsAgainst: [] })),
    nextFinal: null, summerIndex: 0,
  });
  career.player.age = 15 + year;
  career.player.teamId = schoolId;
}

function newCareer(profile) {
  const player = generatePlayer({
    id: playerId, teamId: profile.schoolId, level, position: profile.position,
    talent: 65, random: seededRandom(profile.seed ^ 0x2d30b3), nextName: () => profile.name,
  });
  const career = {
    profile, player, academicMin, history: [], news: [], archives: [], careerStats: emptyStats(),
    status: { academics: 69, trust: 57, chemistry: 62, reputation: 30, exposure: 10, morale: 72, fatigue: 5 },
    relationships: {}, visits: [], commitment: null, aau: [], camps: [],
  };
  startYear(career, 0, profile.schoolId);
  career.pool = prospectPool(career.schools, profile.seed);
  return career;
}

function recruiting(career) {
  const { player, school, status } = career;
  const prospects = rankProspects(career.pool, {
    id: playerId, name: player.name, school: school.name, schoolId: school.id, state: school.state,
    position: player.primaryPosition, archetype: player.archetype,
    overall: overallRating(player.primaryPosition, player.attributes), exposure: status.exposure,
  });
  const rank = prospects.find(({ id }) => id === playerId);
  return { prospects, rank, colleges: recruitingInterest(rank, career.year, career.visits, career.commitment) };
}

function standings(career) {
  const rating = (line) => {
    const games = line.wins + line.losses;
    const opponentStrength = line.winsAgainst.reduce((sum, id) =>
      sum + (career.schools.find((team) => team.id === id).prestige - 65), 0);
    return games ? (line.wins * 100 + opponentStrength * 0.6 + clamp(line.differential, -games * 18, games * 18) * 0.37) / games : line.prestige;
  };
  return [...career.standings].sort((a, b) => rating(b) - rating(a) || a.id.localeCompare(b.id));
}

function semiFixtures(career) {
  const ranked = standings(career);
  return [0, 1, 2, 3].flatMap((group) => {
    const teams = ranked.filter((row) => row.group === group).map(({ id }) => career.schools.find((team) => team.id === id));
    const kind = group < 2 ? 'Regional tournament semifinal' : 'Prep invitational semifinal';
    return [{ home: teams[0], away: teams[3], kind }, { home: teams[1], away: teams[2], kind }];
  });
}

function ownFixture(career) {
  const includes = ({ home, away }) => home.id === career.school.id || away.id === career.school.id;
  if (career.phase === 'regular') return career.rounds[career.week].find(includes);
  if (career.phase === 'semifinal') return semiFixtures(career).find(includes);
  return career.phase === 'final' ? career.nextFinal : null;
}

function getSeed(career, offset) {
  return (career.profile.seed + career.year * 100003 + career.week * 997 + offset) >>> 0;
}

function recordStanding(career, result) {
  for (const [team, other] of [[result.home, result.away], [result.away, result.home]]) {
    const row = career.standings.find(({ id }) => id === team.id);
    if (team.points > other.points) {
      row.wins++;
      row.winsAgainst.push(other.id);
    } else row.losses++;
    row.differential += team.points - other.points;
  }
}

function reportNews(career, result, event) {
  const winner = result.winnerId === result.home.id ? result.home : result.away;
  const loser = winner === result.home ? result.away : result.home;
  career.news.push({ title: `${winner.name} defeats ${loser.name}`,
    detail: `${winner.points}–${loser.points} · ${event} · ${years[career.year]} year` });
}

function seasonEnd(career, finish) {
  const { status, games, year, school, seasonStats } = career;
  career.archives.push({ year: years[year], school: school.name, games: games.length,
    wins: games.filter(({ won }) => won).length, appearances: games.filter(({ line }) => line).length,
    stats: { ...seasonStats }, result: finish });
  career.history.push({ title: `${years[year]} season complete`, detail: finish, changes: [] });
  developProspects(career.pool, career.profile.seed, year, career.standings);
  status.fatigue = Math.max(0, status.fatigue - 19);
  career.phase = year === 3 ? 'signing' : 'summer';
}

function playOtherGames(career, own, fixtures, result) {
  return fixtures.map((fixture, index) => ({
    fixture, result: fixture.home.id === own.home.id ? result :
      simulateGame(fixture.home, fixture.away, { level, seed: getSeed(career, index + 61) }),
  }));
}

function advanceBracket(career, fixture, result, won) {
  if (career.phase === 'regular') {
    const week = career.week;
    const batch = playOtherGames(career, fixture, career.rounds[week], result);
    for (const entry of batch) recordStanding(career, entry.result);
    const external = batch.filter((entry) => entry.result !== result);
    reportNews(career, external[week % external.length].result, external[week % external.length].fixture.kind);
    career.week++;
    if (career.week === career.rounds.length) career.phase = 'semifinal';
    return;
  }
  if (career.phase === 'semifinal') {
    const batch = playOtherGames(career, fixture, semiFixtures(career), result);
    for (const group of [0, 1, 2, 3]) {
      const winners = batch.filter(({ fixture }) => fixture.home.group === group)
        .map(({ result }) => career.schools.find(({ id }) => id === result.winnerId));
      const final = { home: winners[0], away: winners[1], kind: group >= 2 ? 'Prep invitational final' : 'Regional tournament final' };
      if (group === career.school.group && won) career.nextFinal = final;
      else reportNews(career, simulateGame(final.home, final.away, { level, seed: getSeed(career, 131 + group) }), final.kind);
    }
    if (won) {
      career.phase = 'final';
      career.week++;
    } else seasonEnd(career, 'Eliminated in the semifinal');
  } else {
    reportNews(career, result, fixture.kind);
    seasonEnd(career, won ? 'Tournament champion' : 'Tournament runner-up');
  }
}

function completeGame(career, result) {
  const { school, status, seasonStats, careerStats } = career;
  const fixture = ownFixture(career);
  const own = result.home.id === school.id ? result.home : result.away;
  const other = own === result.home ? result.away : result.home;
  const line = own.players.find(({ id }) => id === playerId);
  const played = line && !line.dnp;
  const won = result.winnerId === own.id;
  const plan = matchTeam(career);
  const expected = plan.rotation.find(({ playerId: id }) => id === playerId)?.minutes ?? 0;
  const reason = status.academics < academicMin ? 'Academic sit-out · GPA below 2.00' :
    !played ? 'Coach used other options in the varsity rotation' :
      line.fouls >= result.rules.foulLimit ? 'Fouled out' :
        line.fouls === result.rules.foulLimit - 1 ? 'Finished one foul short of disqualification' :
        line.seconds < 600 ? 'Limited varsity minutes in a contested rotation' :
          line.starter ? 'Varsity starter' : 'Varsity reserve';
  const entry = {
    label: fixture.kind, opponent: other.name, score: own.points, allowed: other.points, won, reason,
    expectedMinutes: Math.round(expected), ...(played ? { line } : {}),
  };
  career.games.push(entry);
  career.lastGame = result;
  career.active = null;
  career.moment = null;
  if (played) {
    for (const stat of COUNTING_STATS) {
      seasonStats[stat] += line[stat];
      careerStats[stat] += line[stat];
    }
    status.trust += line.assists + line.steals >= line.turnovers + 2 ? 1 : line.turnovers >= 4 ? -1 : 0;
    status.reputation += Math.floor((line.points + line.assists) / 11);
    status.exposure += line.points >= 14 ? (fixture.kind.includes('showcase') ? 4 : 2) : 0;
  }
  status.morale += won ? 1 : -2;
  status.fatigue += Math.round((line?.seconds ?? 0) / 125) - 10;
  if ((career.week + 1) % 4 === 0) status.academics -= 2;
  boundStatus(status);
  career.history.push({ title: fixture.kind,
    detail: `${won ? 'Won' : 'Lost'} ${own.points}–${other.points} vs. ${other.name}. ${played ? `${line.points} PTS in ${(line.seconds / 60).toFixed(1)} min. ` : 'DNP. '}${reason}.`,
    changes: [] });
  advanceBracket(career, fixture, result, won);
}

function startGame(career, interactive) {
  const fixture = ownFixture(career);
  const userTeam = matchTeam(career);
  const home = fixture.home.id === userTeam.id ? userTeam : fixture.home;
  const away = fixture.away.id === userTeam.id ? userTeam : fixture.away;
  const seed = getSeed(career, 1);
  if (!interactive || career.status.academics < academicMin) {
    completeGame(career, simulateGame(home, away, { level, seed }));
    return;
  }
  career.active = runGame(home, away, { level, seed, moments: createMoments(playerId, userTeam.id) });
  const result = career.active.next();
  if (result.done) completeGame(career, result.value);
  else career.moment = result.value;
}

function boundStatus(status) {
  for (const key of Object.keys(status)) status[key] = clamp(status[key], 0, 100);
}

function pending(career) {
  if (career.phase === 'summer' || career.phase === 'signing') {
    const { rank, colleges } = recruiting(career);
    if (career.phase === 'summer') return summerDecision(career, rank, colleges);
    return {
      title: 'Senior signing window', situation: 'Choose a scholarship offer or graduate without committing. The career ends at graduation.',
      options: [
        { id: 'graduate', label: 'Graduate without committing', preview: 'Finish high school and keep your options open.',
          effect: () => 'Graduated without committing.' },
        ...colleges.filter(({ status }) => status === 'Scholarship offer').map(({ id, name }) => ({
          id, label: `Commit to ${name}`, preview: 'Record your scholarship commitment at graduation.',
          effect: () => { career.commitment = id; return `Committed to ${name}.`; },
        })),
      ],
    };
  }
  if (career.phase === 'complete' || career.active || career.resolvedWeeks.has(career.week)) return;
  const key = checkpointAt.get(career.phase === 'semifinal' ? 'semifinal' : career.week);
  if (key === 'development') return {
    title: 'Earn a larger varsity role',
    situation: 'The coaches are evaluating late-season rotations. Choose varsity film or a development session.',
    options: [
      { id: 'varsity', label: 'Request a film review', preview: 'Earn staff trust and improve basketball IQ. Costs practice energy.',
        effect: () => { career.status.trust += 7; career.status.fatigue += 8; improve(career.player, 'iq', 2); return 'Coach trust and basketball IQ improved.'; } },
      { id: 'development', label: 'Play the development scrimmage', preview: 'Build finishing and passing against the development squad. Adds fatigue.',
        effect: () => { improve(career.player, 'finishing', 3); improve(career.player, 'passing', 2); career.status.fatigue += 11; return 'Finishing and passing improved after development reps.'; } },
      { id: 'tutoring', label: 'Attend tutoring', preview: 'Improve GPA before the tournament and give up extra court work.',
        effect: () => { career.status.academics += 13; return 'Academic standing improved.'; } },
    ],
  };
  if (key === undefined) return;
  const decision = seasonDecision(key, career);
  if (key === 2) decision.situation = `Your GPA is ${gpa(career.status)}. In this simulation, varsity players must maintain a 2.00 GPA.`;
  return decision;
}

const gpa = ({ academics }) => (academics / 25).toFixed(2);

function advance(career, command) {
  if (career.phase === 'complete') throw new CareerError('This high-school career has ended.');
  if (career.active) {
    if (command.type !== 'moment') throw new CareerError('Resolve the current possession before continuing.');
    resolveCareerMoment(career, command.id, completeGame);
    return;
  }
  const decision = pending(career);
  if (decision) {
    const choice = command.type === 'decision' && decision.options.find(({ id }) => id === command.id);
    if (!choice) throw new CareerError('Choose an option for the current career decision.');
    const changes = choice.effect ? [choice.effect()] : applyChoice(career, choice);
    boundStatus(career.status);
    career.history.push({ title: decision.title, detail: choice.label, changes });
    if (career.phase === 'signing') career.phase = 'complete';
    else if (career.phase === 'summer') {
      career.summerIndex++;
      if (career.summerIndex === summerStages.length) startYear(career, career.year + 1, career.school.id);
    } else career.resolvedWeeks.add(career.week);
    return;
  }
  career.lastMoment = null;
  if (command.type === 'bulk') {
    do { startGame(career, false); } while (!pending(career) && career.phase !== 'complete');
  } else if (['full', 'interactive'].includes(command.type)) startGame(career, command.type === 'interactive');
  else throw new CareerError('Choose a simulation option for the upcoming game.');
}

export function replayHighSchool(profile, commands, legacy) {
  const career = newCareer(profile);
  if (legacy) {
    const previous = replayCareer(legacy.profile, legacy.commands);
    if (!previous.finish || legacy.profile.name !== profile.name || legacy.profile.position !== profile.position ||
        legacy.profile.seed !== profile.seed) throw new CareerError('Finish the original freshman season before upgrading it.');
    career.player.attributes = { ...previous.player.attributes };
    career.careerStats = { ...previous.seasonStats };
    career.seasonStats = { ...previous.seasonStats };
    career.lastGame = previous.lastGame;
    career.history = [...previous.history, { title: 'High school career upgrade',
      detail: `Moved from ${previous.school} to ${career.school.name} after freshman year.`,
      changes: ['The new school starts with fresh coaching and team relationships.'] }];
    career.archives.push({ year: 'Freshman (original)', school: previous.school, games: previous.games.length,
      wins: previous.games.filter(({ won }) => won).length, appearances: previous.games.filter(({ line }) => line).length,
      stats: { ...previous.seasonStats }, result: previous.finish });
    career.status = { ...previous.status, trust: 49, chemistry: 53 };
    career.relationships[legacy.profile.schoolId] = { trust: previous.status.trust, chemistry: previous.status.chemistry };
    career.phase = 'summer';
  }
  for (const command of commands) advance(career, command);
  const { school, player, seasonStats, careerStats, status, games, history, phase, year } = career;
  const { rank, prospects, colleges } = recruiting(career);
  const fixture = ownFixture(career);
  const ordered = standings(career);
  const opponent = fixture && (fixture.home.id === school.id ? fixture.away : fixture.home);
  const upcoming = fixture && { label: fixture.kind, home: fixture.home.name, away: fixture.away.name,
    opponent: opponent.name, opponentRank: ordered.findIndex(({ id }) => id === opponent.id) + 1 };
  const plan = matchTeam(career);
  const roster = plan.roster.map(({ id, name, primaryPosition, overall, archetype, roleLabel, attributes }) => ({
    id, name, position: primaryPosition, overall, archetype, role: roleLabel, attributes,
    starter: plan.startingLineup.includes(id), minutes: Math.round(plan.rotation.find(({ playerId }) => playerId === id).minutes),
  }));
  const appearances = legacy && year === 0 ? career.archives[0].appearances : games.filter(({ line }) => line).length;
  const calendar = career.rounds.map((round, index) => {
    const { home, away, kind } = round.find(({ home, away }) => home.id === school.id || away.id === school.id);
    return { label: `Week ${index + 1}`, detail: `${kind} · ${away.name} at ${home.name}`, played: index < games.length,
      checkpoint: checkpointAt.has(index) };
  });
  calendar.push({ label: 'Postseason', detail: 'Regional tournament or prep invitational', played: ['summer', 'signing', 'complete'].includes(phase) },
    { label: 'Offseason', detail: 'Training, transfers, AAU, camp and recruiting', skipped: year === 3 });
  if (legacy && year === 0) calendar.splice(0, calendar.length - 1);
  const own = roster.find(({ id }) => id === playerId);
  return {
    school: school.name, schoolInfo: { state: school.state, city: school.city, track: school.track, prestige: school.prestige, coaching: school.coaching, exposure: school.exposure },
    player: { name: player.name, age: player.age, position: player.primaryPosition, archetype: player.archetype,
      overall: rank.overall, attributes: player.attributes },
    status, eligible: status.academics >= academicMin,
    academics: { gpa: gpa(status), warning: status.academics < 57, cutoff: '2.00' }, role: own?.role ?? 'Academically ineligible',
    averages: [seasonStats.points, seasonStats.assists, seasonStats.offensiveRebounds + seasonStats.defensiveRebounds]
      .map((value) => appearances ? (value / appearances).toFixed(1) : '—'),
    scouting: appearances ? `${appearances} varsity appearances · ${player.archetype} · ${rank.overall} OVR` : 'Scouting report updates after your first varsity minutes.',
    year: years[year], phase, games, roster, archives: career.archives, standings: ordered, seasonStats, careerStats,
    upcoming, calendar, lastGame: career.lastGame ?? null, moment: career.moment ?? null,
    lastMoment: career.lastMoment ?? null, decision: publicDecision(pending(career)), history,
    finish: phase === 'complete' ? 'High school career complete' : null, news: career.news,
    rank, prospects, colleges, aau: career.aau, camps: career.camps,
    seasonFinish: career.archives.at(-1)?.result ?? null,
    opponents: career.schools.filter(({ id }) => id !== school.id).map(({ id, name, state, offense, defense, prestige, roster }) => ({
      id, name, state, offense, defense, prestige,
      roster: roster.map(({ id, name, primaryPosition, overall, archetype }) => ({ id, name, position: primaryPosition, overall, archetype })),
    })),
  };
}
