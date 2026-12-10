import { courtRead, startControl, stepControl } from '../../public/js/components/possession-controls.js';
import { runGame, simulateGame } from '../simulation/game.js';
import { generatePlayer, overallRating } from '../simulation/player.js';
import { clamp, seededRandom } from '../simulation/random.js';
import { COUNTING_STATS, emptyStats } from '../simulation/stats.js';
import { testTeams } from '../simulation/team.js';
import { applyChoice, publicDecision, seasonDecision } from './decisions.js';
import { createMoments } from './moments.js';

export const SCHOOLS = testTeams('highSchool');
export const ACADEMIC_MIN = 55;
const regularGames = 6;
const level = 'highSchool';
export const playerId = 'career-player';

export class CareerError extends Error {}

function createCareer(profile) {
  const { schoolId, seed, position, name } = profile;
  const school = SCHOOLS.find(({ id }) => id === schoolId);
  const player = generatePlayer({
    id: playerId, teamId: schoolId, level, position,
    talent: 65, random: seededRandom(seed ^ 0x2d30b3), nextName: () => name,
  });
  player.age = 15;
  return {
    profile, player, school, games: [], standings: SCHOOLS.map(({ id, name }) => ({ id, name, wins: 0, losses: 0, differential: 0 })),
    status: { academics: 65, trust: 57, chemistry: 62, reputation: 30, exposure: 10, morale: 72, fatigue: 5 },
    resolvedWeeks: new Set(), history: [], seasonStats: emptyStats(), lastGame: null,
    active: null, moment: null, lastMoment: null, finish: null, finalFixture: null,
  };
}

function fixtureAt(career, week) {
  if (week < regularGames) {
    const others = SCHOOLS.filter(({ id }) => id !== career.school.id);
    const opponent = others[week % others.length];
    const [home, away] = week < 3 ? [career.school, opponent] : [opponent, career.school];
    return { home, away, label: `Regular season · Game ${week + 1}`, stage: 'regular' };
  }
  if (week === regularGames) {
    const seeds = [...career.standings].sort((a, b) => b.wins - a.wins || b.differential - a.differential ||
      a.id.localeCompare(b.id)).map(({ id }) => SCHOOLS.find((school) => school.id === id));
    const pairs = [[seeds[0], seeds[3]], [seeds[1], seeds[2]]];
    const mine = pairs.find((pair) => pair.includes(career.school));
    return { home: mine[0], away: mine[1], otherPair: pairs.find((pair) => pair !== mine),
      label: 'District semifinal', stage: 'semifinal' };
  }
  return career.finalFixture;
}

export function matchTeam(career) {
  const { school, player, status } = career;
  if (status.academics < (career.academicMin ?? ACADEMIC_MIN) || career.life?.injury) return school;
  const starterId = school.startingLineup.find((id) =>
    school.roster.find((entry) => entry.id === id).primaryPosition === player.primaryPosition);
  const backup = school.roster.find((entry) => entry.primaryPosition === player.primaryPosition && entry.id !== starterId);
  const threshold = school.depth === undefined ? 55 :
    clamp(54 + Math.round((school.depth - 65) * 0.34) +
      Math.round((school.roster.find(({ id }) => id === starterId).overall - overallRating(player.primaryPosition, player.attributes)) * 0.7), 48, 80);
  const relationship = career.life?.management ? (career.life.contacts.coach.bond - 54) * .17 : 0;
  const trust = clamp(status.trust + relationship + (career.life?.story?.rotationEdge ?? 0), 0, 100);
  const natural = career.profile?.naturalPlay && !career.clubEvaluation;
  const overall = overallRating(player.primaryPosition, player.attributes);
  const starter = school.roster.find(({ id }) => id === starterId);
  const physicalFit = (athlete) => {
    const idealHeight = { PG: 72, SG: 75, SF: 77, PF: 79, C: 81 }[player.primaryPosition];
    const reach = (athlete.wingspan ?? athlete.height + 3) - (idealHeight + 3);
    return clamp(reach * (['PF', 'C'].includes(player.primaryPosition) ? .45 : .23), -4, 4);
  };
  const score = (athlete, rating = athlete.overall) => rating + physicalFit(athlete);
  const varsityEdge = score(player, overall) - score(starter) + (trust - 57) * .09;
  const alternate = natural && school.roster.find((athlete) =>
    athlete.primaryPosition === player.secondaryPosition && !school.startingLineup.includes(athlete.id));
  const primaryEdge = score(player, overall) - score(backup);
  const alternateEdge = alternate ? overallRating(player.secondaryPosition, player.attributes) - alternate.overall - 5 : -Infinity;
  const backupEdge = Math.max(primaryEdge, alternateEdge);
  const start = natural ? varsityEdge >= 0 : trust >= threshold;
  const projected = start ? clamp(22 + varsityEdge * .6, 21, 31) :
    backupEdge < -10 ? 0 : clamp(10 + backupEdge * .65, 2, 19);
  const scoring = ({ attributes: a }) => Math.max(a.finishing, a.midrange, a.threePoint) * .78 + a.handling * .22;
  const established = (career.games?.length ?? 0) >= 4 && (career.seasonStats?.points ?? 0) / career.games.length >= 18;
  const lead = natural && start && (established || scoring(player) > Math.max(...school.roster
    .filter(({ id }) => id !== starterId && school.startingLineup.includes(id)).map(scoring)));
  const role = start ? (lead ? 'Primary scorer' : 'Varsity starter') : projected === 0 ? 'Developmental reserve' : 'Varsity reserve';
  const replaced = start ? starterId : backup.id;
  const careerAthlete = {
    ...player, overall,
    fatigue: clamp(status.fatigue + (career.life ?
      Math.max(0, 75 - career.life.energy) * .4 + career.life.soreness * .14 : 0), 0, 100),
    confidence: clamp(53 + status.morale * 0.28 + (career.life ?
      (career.life.traits.confidence - 55) * .10 - career.life.stress * .06 : 0), 40, 85),
    ...(career.life?.management && { integrated: true }),
    ...(career.life && { signatures: career.life.signatures.map(({ id }) => id) }),
    chemistry: status.chemistry, roleLabel: career.year === undefined ? (start ? 'Freshman starter' : 'Freshman reserve') : (natural ? role : start ? 'Varsity starter' : 'Varsity reserve'),
    ...(natural && { role: projected === 0 ? 'development' : start ? 'starter' : 'reserve', leadOption: lead }),
    responsibilities: player.build ? {
      usage: clamp(1 + (player.attributes.finishing + player.attributes.midrange + player.attributes.threePoint - 183) * .009 -
        (player.attributes.passing - 63) * .007 + (lead ? .30 : 0), .65, lead ? 1.95 : 1.65),
      creation: clamp(1 + (player.attributes.passing - 57) * .041 +
        (career.life?.signatures.some(({ id }) => id === 'floor-reader') ? .08 : 0), .65, 2.1),
      spacing: clamp(1 + (player.attributes.threePoint - 57) * .045 +
        (career.life?.signatures.some(({ id }) => id === 'deep-threat') ? .08 : 0), .55, 1.9),
      helpDefense: clamp(1 + (player.attributes.interiorDefense - 57) * .033, .65, 1.75),
    } : {
      usage: start ? 1.03 : 0.88, creation: player.archetype === 'Floor general' ? 1.8 : 1,
      spacing: ['Stretch big', 'Three-and-D wing'].includes(player.archetype) ? 1.35 : 1,
      helpDefense: player.archetype === 'Rim protector' ? 1.45 : 1,
    },
  };
  const athletes = natural ? [...school.roster, careerAthlete] :
    school.roster.map((entry) => entry.id === replaced ? careerAthlete : entry);
  const partnerId = start ? backup.id : starterId;
  const target = school.rotation.find(({ playerId: id }) => id === replaced).minutes;
  const partner = school.rotation.find(({ playerId: id }) => id === partnerId).minutes;
  const shift = clamp((trust - 57) * 0.12, -target * 0.5, Math.min(partner * 0.5, 29 - target));
  const donors = new Set(natural && !start && alternateEdge > primaryEdge
    ? [starterId, backup.id, alternate.id] : [starterId, backup.id]);
  const donorMinutes = school.rotation.reduce((sum, slot) => sum + (donors.has(slot.playerId) ? slot.minutes : 0), 0);
  const playerMinutes = Math.min(projected, donorMinutes);
  return {
    ...school, ...(career.life?.management && { integrated: true }), roster: athletes, chemistry: Math.round(clamp((school.chemistry + status.chemistry) / 2 +
      (career.life?.management ? (career.life.contacts.teammate.bond - 54) * .15 : 0), 0, 100)),
    startingLineup: school.startingLineup.map((id) => id === replaced ? playerId : id),
    rotation: natural ? [...school.rotation.map((slot) => donors.has(slot.playerId)
      ? { ...slot, minutes: slot.minutes * (1 - playerMinutes / Math.max(1, donorMinutes)) }
      : slot), { playerId, minutes: playerMinutes }] : school.rotation.map((slot) => {
      if (slot.playerId === replaced) return { ...slot, playerId, minutes: target + shift };
      if (slot.playerId === partnerId) return { ...slot, minutes: partner - shift };
      return slot;
    }),
  };
}

function gameSeed(career, week, offset = 0) {
  return (career.profile.seed + (week + 1) * 1009 + offset) >>> 0;
}

function standingsResult(career, result) {
  for (const [team, opponent] of [[result.home, result.away], [result.away, result.home]]) {
    const standing = career.standings.find(({ id }) => id === team.id);
    standing[team.points > opponent.points ? 'wins' : 'losses']++;
    standing.differential += team.points - opponent.points;
  }
}

function finishGame(career, game) {
  const week = career.games.length;
  const fixture = fixtureAt(career, week);
  const own = game.home.id === career.school.id ? game.home : game.away;
  const other = own === game.home ? game.away : game.home;
  const line = own.players.find(({ id }) => id === playerId);
  const won = game.winnerId === own.id;
  const ineligible = career.status.academics < ACADEMIC_MIN;
  career.games.push({ label: fixture.label, opponent: other.name, score: own.points, allowed: other.points,
    won, ineligible, ...(line && !line.dnp ? { line } : {}) });
  career.lastGame = game;
  const prior = { ...career.status };
  if (line && !line.dnp) {
    for (const key of COUNTING_STATS) career.seasonStats[key] += line[key];
    career.status.reputation = clamp(prior.reputation + Math.floor((line.points + line.assists) / 8), 0, 100);
    career.status.exposure = clamp(prior.exposure + (line.points >= 15 ? 3 : 0), 0, 100);
    career.status.trust = clamp(prior.trust + (line.assists + line.steals > line.turnovers ? 2 : -1), 0, 100);
  }
  career.status.academics = clamp(prior.academics - 2, 0, 100);
  career.status.morale = clamp(prior.morale + (won ? 3 : -4), 0, 100);
  career.status.fatigue = clamp(prior.fatigue + Math.round((line?.seconds ?? 0) / 95) - 13, 0, 100);
  const report = ineligible ? 'Sat out at the academic checkpoint.' : !line || line.dnp ? 'Did not play.' :
    `${line.points} PTS, ${line.assists} AST, ${line.offensiveRebounds + line.defensiveRebounds} REB.`;
  const shifts = ['academics', 'fatigue', 'morale', 'trust', 'reputation', 'exposure'].flatMap((key) =>
    prior[key] === career.status[key] ? [] : [`${key} ${prior[key]} → ${career.status[key]}`]);
  career.history.push({ title: fixture.label, detail: `${won ? 'Won' : 'Lost'} ${own.points}–${other.points} vs. ${other.name}. ${report}`,
    changes: shifts });
  if (fixture.stage === 'regular') {
    standingsResult(career, game);
    const pair = SCHOOLS.filter(({ id }) => id !== own.id && id !== other.id);
    if (week >= 3) pair.reverse();
    standingsResult(career, simulateGame(...pair, { level, seed: gameSeed(career, week, 103) }));
  } else if (fixture.stage === 'semifinal' && won) {
    const parallel = simulateGame(...fixture.otherPair, { level, seed: gameSeed(career, week, 103) });
    career.finalFixture = { home: career.school, away: SCHOOLS.find(({ id }) => id === parallel.winnerId),
      label: 'District final', stage: 'final' };
  } else {
    career.finish = won ? 'District champion' : fixture.stage === 'semifinal' ? 'Eliminated in the semifinal' : 'District runner-up';
  }
  career.active = null;
  career.moment = null;
}

function pendingDecision(career) {
  const week = career.games.length;
  if (!career.resolvedWeeks.has(week) && !career.finish && !career.active) return seasonDecision(week, career);
}

function startGame(career, interactive) {
  const week = career.games.length;
  const fixture = fixtureAt(career, week);
  const controlled = matchTeam(career);
  const home = fixture.home.id === controlled.id ? controlled : fixture.home;
  const away = fixture.away.id === controlled.id ? controlled : fixture.away;
  const seed = gameSeed(career, week);
  if (!interactive || career.status.academics < ACADEMIC_MIN) {
    finishGame(career, simulateGame(home, away, { level, seed }));
    return;
  }
  career.active = runGame(home, away, { level, seed, moments: createMoments(playerId, controlled.id) });
  const result = career.active.next();
  if (result.done) finishGame(career, result.value);
  else career.moment = result.value;
}

export function resolveCareerMoment(career, id, complete = finishGame, steps) {
  const before = career.moment;
  const choice = before?.options.find((option) => option.id === id);
  if (!choice) throw new CareerError('Choose an action from the current game moment.');
  let input = id;
  if (steps !== undefined) {
    if (!before.control || !before.onCourt) throw new CareerError('Live court controls are unavailable for this possession.');
    const initial = startControl(before, before.onCourt);
    const court = [...steps].reduce((state, direction) => stepControl(state, direction, before.control), initial);
    input = { action: id, court: courtRead(court, before.control, id) };
  }
  const outcome = career.active.next(input).value;
  const changes = [
    ['PTS', 'points'], ['FGA', 'fieldGoalsAttempted'], ['FTA', 'freeThrowsAttempted'],
    ['AST', 'assists'], ['TO', 'turnovers'], ['PF', 'fouls'], ['STL', 'steals'], ['BLK', 'blocks'],
  ].flatMap(([label, key]) => {
    const delta = outcome.player[key] - before.player[key];
    return delta ? [`+${delta} ${label}`] : [];
  });
  career.lastMoment = {
    title: `${before.title} · ${choice.label}`,
    detail: `${outcome.away.name} ${outcome.away.points} – ${outcome.home.points} ${outcome.home.name}. ${changes.length ? changes.join(', ') : 'No individual box-score change.'}`,
    changes: outcome.player.fatigue === before.player.fatigue ? [] : [`Fatigue ${before.player.fatigue} → ${outcome.player.fatigue}`],
  };
  career.history.push(career.lastMoment);
  const result = career.active.next();
  if (result.done) complete(career, result.value);
  else career.moment = result.value;
}

function advance(career, command) {
  if (career.finish) throw new CareerError('This freshman season has ended.');
  if (career.active) {
    if (command.type !== 'moment') throw new CareerError('Resolve the current possession before continuing.');
    resolveCareerMoment(career, command.id);
    return;
  }
  const decision = pendingDecision(career);
  if (decision) {
    const option = command.type === 'decision' && decision.options.find(({ id }) => id === command.id);
    if (!option) throw new CareerError('Resolve the current career decision before playing.');
    career.resolvedWeeks.add(career.games.length);
    career.history.push({ title: decision.title, detail: option.label, changes: applyChoice(career, option) });
    return;
  }
  if (command.type === 'full' || command.type === 'interactive') {
    career.lastMoment = null;
    startGame(career, command.type === 'interactive');
  } else if (command.type === 'bulk') {
    career.lastMoment = null;
    do {
      startGame(career, false);
    } while (!career.finish && !pendingDecision(career));
  } else {
    throw new CareerError('Choose a simulation option for the upcoming game.');
  }
}

export function replayCareer(profile, commands) {
  const career = createCareer(profile);
  for (const command of commands) advance(career, command);
  const { school, player, status, games, standings, seasonStats, lastGame, moment, lastMoment, finish, history } = career;
  const fixture = finish ? null : fixtureAt(career, games.length);
  const upcoming = fixture && {
    label: fixture.label, home: fixture.home.name, away: fixture.away.name,
    opponent: (fixture.home.id === school.id ? fixture.away : fixture.home).name,
  };
  const appearances = games.filter(({ line }) => line).length;
  const scouting = appearances ?
    `${appearances} appearances · ${(seasonStats.points / appearances).toFixed(1)} PPG · ${(seasonStats.assists / appearances).toFixed(1)} APG · ${((seasonStats.offensiveRebounds + seasonStats.defensiveRebounds) / appearances).toFixed(1)} RPG` :
    'Scouting averages will appear after your first minutes on court.';
  const calendar = Array.from({ length: regularGames }, (_, week) => ({
    label: `Week ${week + 1}`, detail: fixtureAt(career, week).label + ` vs. ${(fixtureAt(career, week).home.id === school.id ? fixtureAt(career, week).away : fixtureAt(career, week).home).name}`,
    checkpoint: [0, 2, 4].includes(week), played: week < games.length,
  }));
  calendar.push({ label: 'Week 7', detail: 'District semifinal', checkpoint: true, played: games.length > 6 },
    { label: 'Week 8', detail: 'District final if qualified', checkpoint: false, played: games.length > 7, skipped: Boolean(finish && games.length === 7) });
  return {
    school: school.name,
    player: { name: player.name, position: player.primaryPosition, archetype: player.archetype,
      overall: overallRating(player.primaryPosition, player.attributes), attributes: player.attributes },
    status, eligible: status.academics >= ACADEMIC_MIN, games, standings, seasonStats, scouting, calendar,
    lastGame, moment, lastMoment, finish, history, upcoming, decision: publicDecision(pendingDecision(career)),
  };
}
