import { ENTRY_PROFILES } from '../../public/js/player-build.js';
import { runGame, simulateGame } from '../simulation/game.js';
import { generatePlayer, overallRating } from '../simulation/player.js';
import { clamp, seededRandom } from '../simulation/random.js';
import { COUNTING_STATS, emptyStats } from '../simulation/stats.js';
import { applyChoice, publicDecision, seasonDecision } from './decisions.js';
import { ecosystemSchedule, ecosystemTeams } from './ecosystem.js';
import { simulateOffscreen } from './offscreen.js';
import { ARCHETYPES } from '../../public/js/player-build.js';
import { applyBuildCeilings, maturation, maturePlayer, useBuild } from './physical.js';
import { discover, observe, realRecruiting, scoutingEvidence } from './scouting.js';
import { createMoments, watchMoments } from './moments.js';
import { attachClass, developProspects, prospectPool, rankProspects, recruitingInterest } from './recruiting.js';
import { buildSchedule, programsForYear } from './schools.js';
import { CareerError, matchTeam, playerId, replayCareer, resolveCareerMoment } from './season.js';
import { changeLifeYear, createLife, lifeCommand, lifeDecision, lifeView, reachBasketballEvent, reachGameDay, recordLifeGame } from './life/index.js';
import { firstRosters, nextRosters } from './universe-rosters.js';
import { completeGrassroots, publicGrassroots } from './grassroots.js';
import { completePractice } from './life/stories.js';
import { dateLabel, epoch } from './life/calendar.js';
import { improve, summerDecision, summerStages } from './summer.js';

const level = 'highSchool';
const years = ['Freshman', 'Sophomore', 'Junior', 'Senior'];
const academicMin = 50;
const checkpointAt = new Map([[0, 0], [5, 2], [12, 4], [18, 'development'], ['semifinal', 6]]);

function startYear(career, year, schoolId) {
  const generated = career.expanded ?
    ecosystemTeams(career.profile.seed, year, career.programHistory, career.profile.naturalPlay) : programsForYear(career.profile.seed, year);
  let schools = career.profile.worldPlay ? firstRosters(generated) : attachClass(generated, career.pool, year);
  if (career.profile.worldPlay && year > 0) {
    const rollover = nextRosters(career, generated, year);
    schools = rollover.schools;
    for (const alum of rollover.alumni) {
      const program = career.programHistory[alum.schoolId];
      if (program) (program.alumni ??= []).push(alum);
    }
    for (const move of rollover.moves) {
      const prospect = career.poolIndex.get(move.id);
      if (prospect) Object.assign(prospect, { schoolId: move.schoolId, school: move.to });
      career.news.push({ title: `${move.player} transfers to ${move.to}`,
        detail: `Fictional offseason move from ${move.from}. Enrollment, role and academic checks applied.` });
      if (move.influenced) career.history.push({ title: 'A familiar face joins the program',
        detail: `${move.player} independently chose ${move.to} after your discussion.`, changes: [] });
    }
    if (career.playerLead?.year === year - 1 && !rollover.moves.some(({ id }) => id === career.playerLead.id)) {
      career.history.push({ title: 'The school decision is in',
        detail: `${career.playerLead.name} did not enroll at your school. Fit, travel, eligibility and roster space remain part of their decision.`, changes: [] });
    }
  }
  Object.assign(career, {
    year, schools, school: schools.find(({ id }) => id === schoolId),
    rounds: career.expanded ? ecosystemSchedule(schools, year) : buildSchedule(schools, year), week: 0, phase: 'regular', games: [], seasonStats: emptyStats(),
    resolvedWeeks: new Set(), standings: schools.map(({ id, name, state, group, prestige }) =>
      ({ id, name, state, group, prestige, wins: 0, losses: 0, differential: 0, winsAgainst: [] })),
    nextFinal: null, summerIndex: 0, yearChampions: [], seasonScoring: new Map(),
    offscreenNamespace: career.expanded ? `${career.profile.seed}:${year}:${schools.map(({ prestige, roster }) => prestige + (career.profile.worldPlay ? ':' +
      roster.reduce((sum, player) => (sum * 31 + hashId(player.id) + player.overall) >>> 0, 1).toString(36) : '')).join('')}` : null,
  });
  career.player.age = 15 + year;
  career.player.teamId = schoolId;
  if (career.life) changeLifeYear(career, year);
  if (career.profile.worldPlay) career.grassroots = null;
}

function newCareer(profile) {
  const player = generatePlayer({
    id: playerId, teamId: profile.schoolId, level, position: profile.position,
    talent: 65, random: seededRandom(profile.seed ^ 0x2d30b3), nextName: () => profile.name,
  });
  const career = {
    profile, player: profile.build ? useBuild(player, profile.build) : player, expanded: Boolean(profile.build),
    programHistory: {}, rankingHistory: [], evidence: scoutingEvidence(), academicMin, history: [], news: [], archives: [], careerStats: emptyStats(),
    status: { academics: 69, trust: 57, chemistry: 62, reputation: 30, exposure: 10, morale: 72, fatigue: 5 },
    relationships: {}, visits: [], commitment: null, aau: [], camps: [],
  };
  startYear(career, 0, profile.schoolId);
  if (profile.life) career.life = createLife(profile, career.player, career.school);
  career.pool = prospectPool(career.schools, profile.seed, Boolean(profile.worldPlay));
  if (career.expanded) {
    const { build } = profile;
    const school = career.school;
    career.status.exposure = clamp(Math.round(school.exposure * .31) + (build.circumstances === 'Travel-ball veteran' ? 13 : 0), 0, 75);
    career.status.trust = build.difficulty === 'Long shot' ? 44 : build.difficulty === 'Challenging' ? 51 : 57;
    career.status.fatigue = build.circumstances === 'Travel-ball veteran' ? 12 : 5;
    if (profile.naturalPlay) {
      const entry = Object.hasOwn(ENTRY_PROFILES, build.circumstances) ? ENTRY_PROFILES[build.circumstances] : null;
      career.status.trust = 57;
      career.status.reputation = entry?.reputation ?? 30;
      career.status.exposure = clamp(Math.round(school.exposure * .24) + (entry?.exposure ?? 0), 0, 85);
      career.player.potential = Math.max(career.player.potential,
        overallRating(career.player.primaryPosition, career.player.ceilings));
      const plan = matchTeam(career);
      const openingRole = plan.roster.find(({ id }) => id === playerId);
      const details = `${openingRole.roleLabel} · ${Math.round(plan.rotation.find(({ playerId: id }) => id === playerId).minutes)} projected minutes. The staff compared current skills and positional competition.`;
      career.life.messages.push({ sender: career.life.contacts.coach.name, text: details, date: dateLabel(career.life.day) });
      if (entry?.exposure >= 42 && openingRole.overall >= 75) {
        career.preseasonRecognition = 'National preseason watch list';
        career.history.push({ title: career.preseasonRecognition, detail: 'Scouts know your incoming profile. Varsity production will determine your recruiting rank.', changes: [] });
      }
      career.history.push({ title: 'Opening rotation', detail: details, changes: [] });
    }
    career.status.academics += build.circumstances === 'Development program' ? 5 : 0;
    for (const prospect of career.pool) {
      const team = career.schools.find(({ id }) => id === prospect.schoolId);
      prospect.evidence = scoutingEvidence();
      prospect.height = prospect.template.height;
      prospect.weight = prospect.template.weight;
      prospect.wingspan = prospect.height + 3;
      prospect.athleticism = (prospect.template.attributes.speed + prospect.template.attributes.vertical) / 2;
      prospect.upside = prospect.ceiling - prospect.overall;
      prospect.exposure = Math.round(prospect.exposure * .45 + team.exposure * .44);
    }
    career.poolIndex = new Map(career.pool.map((entry) => [entry.id, entry]));
  }
  return career;
}

function recruiting(career) {
  const { player, school, status } = career;
  const user = {
    id: playerId, name: player.name, school: school.name, schoolId: school.id, state: school.state,
    position: player.primaryPosition, archetype: player.archetype,
    overall: overallRating(player.primaryPosition, player.attributes), exposure: status.exposure,
  };
  if (career.expanded) Object.assign(user, {
    height: player.height, weight: player.weight, wingspan: player.wingspan,
    athleticism: (player.attributes.speed + player.attributes.vertical) / 2, academics: status.academics,
    upside: Math.max(0, player.potential - user.overall), evidence: career.evidence,
  });
  const prospects = career.expanded ? discover(career.pool, user, career.year) : rankProspects(career.pool, user);
  const rank = prospects.find(({ id }) => id === playerId);
  return { prospects, rank, colleges: career.expanded ? realRecruiting(rank, career.year, career.visits, career.commitment, status.academics) :
    recruitingInterest(rank, career.year, career.visits, career.commitment) };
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
  const groups = career.expanded ? [...new Set(ranked.map(({ group }) => group))] : [0, 1, 2, 3];
  return groups.flatMap((group) => {
    const teams = ranked.filter((row) => row.group === group).slice(0, 4).map(({ id }) => career.schools.find((team) => team.id === id));
    const kind = career.expanded ? (teams[0].track === 'National prep' ? 'Prep invitational semifinal' : `${teams[0].region} county cup semifinal`) : group < 2 ? 'Regional tournament semifinal' : 'Prep invitational semifinal';
    return [{ home: teams[0], away: teams[3], kind }, { home: teams[1], away: teams[2], kind }];
  });
}

function ownFixture(career) {
  const includes = ({ home, away }) => home.id === career.school.id || away.id === career.school.id;
  if (career.phase === 'regular') return career.rounds[career.week].find(includes);
  if (career.phase === 'semifinal') return semiFixtures(career).find(includes);
  return ['final', 'sectional', 'group-final'].includes(career.phase) ? career.nextFinal : null;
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
  if (career.life) career.life.academicCredits += status.academics >= academicMin ? 6 : 4;
  career.archives.push({ year: years[year], school: school.name, games: games.length,
    wins: games.filter(({ won }) => won).length, appearances: games.filter(({ line }) => line).length,
    stats: { ...seasonStats }, result: finish,
    ...(career.life && games.some(({ line }) => line?.starter) && { lifeGoal: 'Varsity starter' }) });
  career.history.push({ title: `${years[year]} season complete`, detail: finish, changes: [] });
  developProspects(career.pool, career.profile.seed, year, career.standings);
  if (career.expanded) {
    for (const prospect of career.pool) Object.assign(prospect, maturation(prospect, career.profile.seed ^ hashId(prospect.id), year));
    const { rank, prospects } = recruiting(career);
    for (const row of prospects) {
      const member = career.poolIndex.get(row.id);
      if (!member) continue;
      member.rankingHistory ??= [];
      member.rankingHistory.push({ year: years[year], rank: row.rank, stars: row.stars });
      if (year >= 2 && row.rank != null) {
        const offers = realRecruiting(row, year, [], null, 72).filter(({ selectable }) => selectable);
        member.offers = offers.map(({ name }) => name);
        if (year === 3 && offers.length) member.commitment = offers[hashId(member.id) % offers.length].name;
      }
    }
    for (const standing of career.standings) {
      const program = career.programHistory[standing.id] ?? { growth: 0, records: [], championships: 0, schoolScoring: 0, ranked: 0, divisionOne: 0 };
      const champion = career.yearChampions.includes(standing.id);
      const prospectMax = Math.max(0, ...career.pool.filter(({ schoolId }) => schoolId === standing.id)
        .map(({ id }) => career.seasonScoring.get(id) ?? 0));
      const userPoints = standing.id === school.id ? career.seasonStats.points : 0;
      if (career.profile.worldPlay) {
        const candidates = career.schools.find(({ id }) => id === standing.id).roster
          .map(({ id, name }) => ({ name, points: career.seasonScoring.get(id) ?? 0 }));
        if (userPoints) candidates.push({ name: career.player.name, points: userPoints });
        const best = candidates.sort((a, b) => b.points - a.points)[0];
        if (best.points > program.schoolScoring) {
          program.recordHolder = best.name;
          if (best.name === career.player.name) career.history.push({ title: 'A simulated school scoring record',
            detail: `${best.name} scored ${best.points} points for ${school.name} this season.`, changes: [] });
        }
        program.schoolScoring = Math.max(program.schoolScoring, best.points);
        const loyalSuccess = standing.id === school.id && userPoints >= 220 && standing.wins >= 12;
        program.community = clamp((program.community ?? 40) + (champion ? 6 : 0) + (loyalSuccess ? 4 : 0), 20, 95);
        if (loyalSuccess) program.growth = Math.min(11, program.growth + 1);
      } else program.schoolScoring = Math.max(program.schoolScoring, userPoints, prospectMax);
      program.records.push({ year: years[year], wins: standing.wins, losses: standing.losses, champion });
      if (champion) program.championships++;
      program.growth = clamp(program.growth + (champion ? 3 : standing.wins >= 15 ? 1 : standing.wins < 8 ? -1 : 0), -9, 12);
      if (standing.id === school.id && rank.rank != null) program.ranked = 1;
      career.programHistory[standing.id] = program;
    }
    career.rankingHistory.push({ year: years[year], rank: rank.rank, stars: rank.stars, stage: rank.stage });
    if (year < 3) {
      const before = career.player.height;
      maturePlayer(career.player, career.profile.seed, year);
      career.history.push({ title: 'Physical development', detail: career.player.height === before ?
        'Height held steady this offseason. Strength and body composition continued to develop.' :
        `Grew ${career.player.height - before} inches since last season.`,
        changes: [`${career.player.weight} lb · ${career.player.wingspan} in wingspan`] });
    }
  }
  if (career.profile.worldPlay && year < 3) {
    const prospect = career.life?.basketballContact;
    career.grassroots = { stage: 'invite', prospect, rank: recruiting(career).rank.rank };
  }
  status.fatigue = Math.max(0, status.fatigue - 19);
  career.phase = year === 3 ? 'signing' : 'summer';
  if (career.expanded && year === 3) {
    const { rank } = recruiting(career);
    if (rank.rank != null && rank.rank <= 35 && rank.evaluation.visibility >= 59 && status.academics >= academicMin) {
      career.seniorEvent = rank.rank <= 8 && rank.evaluation.tools >= 72 ? 'Nike Hoop Summit' :
        rank.rank <= 14 ? 'McDonald’s All-American Game' : rank.rank <= 23 ? 'Jordan Brand Classic' : 'USA Basketball evaluation';
      career.phase = 'senior-showcase';
    }
  }
}

function hashId(id) {
  return [...id].reduce((hash, character) => (hash * 31 + character.charCodeAt(0)) >>> 0, 13);
}

function offscreen(career, home, away, offset) {
  const seed = getSeed(career, offset);
  return career.expanded ? simulateOffscreen(home, away, seed, career.offscreenNamespace) :
    simulateGame(home, away, { level, seed });
}

function evaluateGame(career, fixture, result) {
  if (!career.expanded) return;
  const showcase = fixture.kind.toLowerCase().includes('showcase');
  for (const [team, opposition] of [[result.home, fixture.away], [result.away, fixture.home]]) {
    for (const line of team.players) {
      const prospect = career.poolIndex.get(line.id);
      if (career.profile.worldPlay && line.id !== playerId) {
        career.seasonScoring.set(line.id, (career.seasonScoring.get(line.id) ?? 0) + line.points);
      }
      if (!prospect) continue;
      observe(prospect.evidence, line, opposition.prestige, showcase);
      if (!career.profile.worldPlay) career.seasonScoring.set(prospect.id, (career.seasonScoring.get(prospect.id) ?? 0) + line.points);
      if (line.points >= 18 && line.fieldGoalsAttempted >= 5) prospect.exposure = clamp(prospect.exposure + (showcase ? 4 : 1), 0, 100);
    }
  }
}

function playOtherGames(career, own, fixtures, result) {
  return fixtures.map((fixture, index) => ({
    fixture, result: fixture.home.id === own.home.id ? result :
      offscreen(career, fixture.home, fixture.away, index + 61),
  }));
}

function advanceBracket(career, fixture, result, won) {
  if (career.phase === 'regular') {
    const week = career.week;
    const batch = playOtherGames(career, fixture, career.rounds[week], result);
    for (const entry of batch) {
      recordStanding(career, entry.result);
      evaluateGame(career, entry.fixture, entry.result);
    }
    const external = batch.filter((entry) => entry.result !== result);
    reportNews(career, external[week % external.length].result, external[week % external.length].fixture.kind);
    career.week++;
    if (career.week === career.rounds.length) {
      career.phase = 'semifinal';
      if (career.expanded && !ownFixture(career)) {
        advanceBracket(career, null, null, false);
      }
    }
    return;
  }
  if (career.phase === 'semifinal') {
    const fixtures = semiFixtures(career);
    const batch = fixture ? playOtherGames(career, fixture, fixtures, result) :
      fixtures.map((fixture, index) => ({ fixture, result: offscreen(career, fixture.home, fixture.away, 61 + index) }));
    const groups = [...new Set(career.schools.map(({ group }) => group))];
    for (const [index, group] of groups.entries()) {
      const winners = batch.filter(({ fixture }) => fixture.home.group === group)
        .map(({ result }) => career.schools.find(({ id }) => id === result.winnerId));
      const final = { home: winners[0], away: winners[1], kind: career.expanded ?
        (winners[0].track === 'National prep' ? 'Prep invitational final' : `${winners[0].region} county cup final`) :
        group >= 2 ? 'Prep invitational final' : 'Regional tournament final' };
      if (group === career.school.group && won) career.nextFinal = final;
      else {
        const outcome = offscreen(career, final.home, final.away, 131 + index);
        career.yearChampions.push(outcome.winnerId);
        reportNews(career, outcome, final.kind);
      }
    }
    if (won) {
      career.phase = 'final';
      career.week++;
    } else seasonEnd(career, fixture ? 'Eliminated in the semifinal' : 'Missed the county or prep tournament cut');
  } else {
    reportNews(career, result, fixture.kind);
    if (career.phase === 'final') career.yearChampions.push(result.winnerId);
    if (career.profile.worldPlay && won && ['sectional', 'group-final'].includes(career.phase)) {
      const program = career.programHistory[career.school.id] ??= { growth: 0, records: [], championships: 0, schoolScoring: 0, ranked: 0, divisionOne: 0 };
      const honors = program.postseason ??= [];
      honors.push({ year: years[career.year], title: fixture.kind, opponent: result.away.id === career.school.id ? result.home.name : result.away.name });
      career.history.push({ title: fixture.kind, detail: 'Won on the court and entered the simulated school record.', changes: [] });
    }
    if (career.expanded && career.phase === 'final' && won && career.school.state === 'NJ' &&
        (!career.profile.worldPlay || (career.school.track === 'Traditional' && !career.school.classification.includes('not recorded')))) {
      const localPrivate = career.school.classification.startsWith('Non-Public');
      const challengers = standings(career).filter(({ id, state }) =>
        state === 'NJ' && id !== career.school.id).map(({ id }) => career.schools.find((team) => team.id === id));
      const classOf = (team) => localPrivate ? team.classification.slice(-1) : team.classification.split(', ')[1];
      const compatible = career.profile.worldPlay ? challengers.filter((team) => team.track === 'Traditional' &&
        team.classification.startsWith('Non-Public') === localPrivate && classOf(team) === classOf(career.school) &&
        (localPrivate ? team.classification === career.school.classification :
          team.classification.split(', ')[0] === career.school.classification.split(', ')[0])) : challengers;
      const challenger = compatible.find((team) => career.yearChampions.includes(team.id) &&
        team.classification.startsWith('Non-Public') === localPrivate) ?? compatible[0];
      if (challenger) {
        career.nextFinal = { home: career.school, away: challenger,
          kind: localPrivate ? 'Simulated non-public championship' : 'Simulated sectional championship' };
        career.phase = 'sectional';
        career.week++;
        return;
      }
    }
    if (career.profile.worldPlay && career.phase === 'sectional' && won && !career.school.classification.startsWith('Non-Public')) {
      const eligible = standings(career).map(({ id }) => career.schools.find((team) => team.id === id))
        .find((team) => team.state === 'NJ' && team.track === 'Traditional' &&
          !team.classification.startsWith('Non-Public') && team.classification.split(', ')[1] === career.school.classification.split(', ')[1] &&
          team.classification.split(', ')[0] !== career.school.classification.split(', ')[0]);
      if (eligible) {
        career.nextFinal = { home: career.school, away: eligible, kind: 'Simulated group championship' };
        career.phase = 'group-final';
        career.week++;
        return;
      }
    }
    const title = career.phase === 'group-final' ? (won ? 'Won the simulated group championship' : 'Sectional champion · group runner-up') :
      career.phase === 'sectional' ?
      (won ? 'Won the simulated championship' : 'County champion · sectional runner-up') :
      won ? 'Tournament champion' : 'Tournament runner-up';
    seasonEnd(career, title);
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
    career.life?.injury ? `Medical sit-out · ${career.life.injury.name}` :
    !played ? 'Coach used other options in the varsity rotation' :
      line.fouls >= result.rules.foulLimit ? 'Fouled out' :
        line.fouls === result.rules.foulLimit - 1 ? 'Finished one foul short of disqualification' :
        line.seconds < 600 ? 'Limited varsity minutes in a contested rotation' :
          line.starter ? 'Varsity starter' : 'Varsity reserve';
  const entry = {
    label: fixture.kind, opponent: other.name, score: own.points, allowed: other.points, won, reason,
    ...(career.life && { date: dateLabel(career.life.day) }), expectedMinutes: Math.round(expected), ...(played ? { line } : {}),
  };
  career.games.push(entry);
  career.lastGame = result;
  career.active = null;
  career.moment = null;
  if (played) {
    if (career.expanded) observe(career.evidence, line,
      (fixture.home.id === school.id ? fixture.away : fixture.home).prestige, fixture.kind.toLowerCase().includes('showcase'));
    for (const stat of COUNTING_STATS) {
      seasonStats[stat] += line[stat];
      careerStats[stat] += line[stat];
    }
    status.trust += line.assists + line.steals >= line.turnovers + 2 ? 1 : line.turnovers >= 4 ? -1 : 0;
    status.reputation += Math.floor((line.points + line.assists) / 11);
    status.exposure += line.points >= 14 ? (fixture.kind.includes('showcase') ? 4 :
      career.expanded ? Math.max(0, Math.floor(((own === result.home ? fixture.away : fixture.home).prestige - 55) / 12)) : 2) : 0;
  }
  status.morale += won ? 1 : -2;
  status.fatigue += Math.round((line?.seconds ?? 0) / 125) - 10;
  if (!career.profile.naturalPlay && (career.week + 1) % 4 === 0) status.academics -= 2;
  boundStatus(status);
  career.history.push({ title: fixture.kind,
    detail: `${won ? 'Won' : 'Lost'} ${own.points}–${other.points} vs. ${other.name}. ${played ? `${line.points} PTS in ${(line.seconds / 60).toFixed(1)} min. ` : 'DNP. '}${reason}.`,
    changes: [] });
  if (career.life) recordLifeGame(career, entry);
  if (career.profile.worldPlay && career.life) {
    const life = career.life;
    const opponentId = (fixture.home.id === school.id ? fixture.away : fixture.home).id;
    const teammate = life.contacts.teammate;
    const teammateLine = own.players.find(({ id, dnp }) => id === teammate.playerId && !dnp);
    if (played && teammateLine && (career.games.length === 1 || (entry.label.includes('rival') && Math.abs(entry.score - entry.allowed) <= 7))) {
      const text = won
        ? `Remember ${entry.opponent}? We both played. I'm saving that ${entry.score}–${entry.allowed} score.`
        : `I'm still thinking about the ${entry.allowed}–${entry.score} loss to ${entry.opponent}. Want to get some reps in before the next one?`;
      teammate.memory.push({ date: entry.date, text });
      life.messages.push({ sender: teammate.name, date: entry.date, text });
    }
    life.matchupHistory ??= {};
    const meetings = life.matchupHistory[opponentId] ??= [];
    meetings.push({ date: entry.date, score: entry.score, allowed: entry.allowed, won });
    life.milestones ??= [];
    const rebounds = played ? line.offensiveRebounds + line.defensiveRebounds : 0;
    const doubleDouble = played && [line.points, rebounds, line.assists, line.steals, line.blocks].filter((total) => total >= 10).length >= 2;
    for (const [name, earned] of [['First varsity basket', played && line.fieldGoalsMade > 0],
      ['First varsity start', played && line.starter], ['First varsity double-double', doubleDouble]]) {
      if (earned && !life.milestones.some(({ title }) => title === name)) {
        const milestone = { title: name, detail: `${entry.opponent} · ${line.points} PTS · ${rebounds} REB · ${line.assists} AST`, date: entry.date };
        life.milestones.push(milestone);
        career.history.push({ ...milestone, changes: [] });
      }
    }
  }
  if (career.profile.worldPlay && !career.life.basketballContact && !career.life.prospectMeeting && career.games.length === 1) {
    const opposingSchool = fixture.home.id === school.id ? fixture.away : fixture.home;
    const grades = new Map(opposingSchool.roster.map(({ id, grade }) => [id, grade]));
    const actualOpponent = other.players.filter(({ id, dnp }) => !dnp && (grades.get(id) ?? 3) <= 2)
      .sort((a, b) => Number(b.position === career.player.primaryPosition) - Number(a.position === career.player.primaryPosition) || b.seconds - a.seconds)[0];
    if (actualOpponent) career.life.prospectMeeting = { id: actualOpponent.id, name: actualOpponent.name,
      school: opposingSchool.name, schoolId: opposingSchool.id, due: career.life.day + 1, bond: 50 };
  }
  if (career.life?.story) {
    const { life } = career;
    const story = life.story;
    if (entry.line?.starter && !story.firstStart && !career.games.slice(0, -1).some(({ line }) => line?.starter) &&
        !career.archives.some(({ lifeGoal }) => lifeGoal === 'Varsity starter')) {
      story.firstStart = { day: life.day, opponent: entry.opponent };
    }
    const rival = (life.rivals[entry.opponent] ?? 0) >= 2;
    const poor = entry.line?.fieldGoalsAttempted >= 5 && entry.line.percentages.fieldGoal < 35;
    if (rival || poor) {
      const kind = rival ? 'rival-review' : 'performance-review';
      if (!story.seen[`${career.year}-${kind}`]) story.gameNews = { kind, opponent: entry.opponent, due: life.day + 1,
        detail: rival ? `You’ve played ${life.rivals[entry.opponent]} close games against ${entry.opponent}. The staff wants to review the matchup before the next meeting.` :
          `You shot ${entry.line.fieldGoalsMade}-for-${entry.line.fieldGoalsAttempted} against ${entry.opponent}. The staff offers to review your shot selection.` };
    }
    if (entry.line && Math.abs(story.rotationEdge) > 0) {
      story.rotationEdge += story.rotationEdge > 0 ? -1 : 1;
    }
    if (career.year >= 1 && !story.recruitContact && !story.seen[`${career.year}-staff-check`]) {
      const staff = recruiting(career).colleges.find(({ status }) => ['Evaluating', 'Scholarship offer', 'Recruiting opportunity'].includes(status));
      if (staff) {
        story.recruitContact = { program: staff.name, reason: staff.reason, due: life.day + 1 };
        if (career.profile.naturalPlay) life.messages.push({ sender: `${staff.name} staff`,
          text: staff.reason, date: entry.date });
      }
    }
  }
  advanceBracket(career, fixture, result, won);
}

function startGame(career, interactive, watch = false) {
  if (career.life && !reachGameDay(career)) return;
  const fixture = ownFixture(career);
  const userTeam = matchTeam(career);
  const identity = (team) => {
    if (!career.profile.worldPlay) return team;
    const record = career.standings.find(({ id }) => id === team.id);
    return { ...team, tactical: true, scheme: { transition: 'press', inside: 'zone', perimeter: 'switch' }[team.style] ?? 'man',
      wins: record?.wins ?? 0, losses: record?.losses ?? 0 };
  };
  const home = identity(fixture.home.id === userTeam.id ? userTeam : fixture.home);
  const away = identity(fixture.away.id === userTeam.id ? userTeam : fixture.away);
  const seed = getSeed(career, 1);
  const trace = Boolean(career.life?.management) && (interactive || !career.life.collectAdvances);
  if (career.life?.management) {
    const user = userTeam.roster.find(({ id }) => id === playerId);
    career.life.preGame = { fatigue: Math.round(user?.fatigue ?? 0), energy: Math.round(career.life.energy),
      trust: career.status.trust, role: user?.roleLabel ?? 'Unavailable' };
  }
  if (!interactive || career.status.academics < academicMin || career.life?.injury) {
    completeGame(career, simulateGame(home, away, { level, seed, trace }));
    return;
  }
  career.active = runGame(home, away, { level, seed, trace, moments: watch ? watchMoments(playerId, userTeam.id) : createMoments(playerId, userTeam.id, Boolean(career.profile.worldPlay)) });
  const result = career.active.next();
  if (result.done) completeGame(career, result.value);
  else career.moment = result.value;
}

function boundStatus(status) {
  for (const key of Object.keys(status)) status[key] = clamp(status[key], 0, 100);
}

function pending(career) {
  if (career.phase === 'senior-showcase') return {
    title: `${career.seniorEvent} invitation`,
    situation: 'This invitation uses simulated senior eligibility, scouting evidence and class rankings.',
    options: [
      { id: 'attend-showcase', label: 'Accept invitation', preview: 'Compete in an additional evaluated game. Adds fatigue and can increase visibility.',
        effect: () => {
          const team = matchTeam(career);
          const opposition = career.schools.filter(({ id, track }) => id !== team.id && track === 'National prep')[0];
          const game = simulateGame({ ...team, name: 'Showcase East' }, { ...opposition, name: 'Showcase West' },
            { level, seed: getSeed(career, 431) });
          const line = game.home.players.find(({ id }) => id === playerId);
          observe(career.evidence, line, opposition.prestige, true);
          career.status.fatigue += 14;
          career.status.exposure += 5;
          career.camps.push({ year: career.year, name: career.seniorEvent, type: 'Invitational showcase', attended: true });
          return `Showcase East ${game.home.points}–${game.away.points} Showcase West. ${line?.points ?? 0} PTS, ${line?.assists ?? 0} AST.`;
        } },
      { id: 'decline-showcase', label: 'Decline and recover', preview: 'Keep your existing evaluation and recover.',
        effect: () => {
          career.camps.push({ year: career.year, name: career.seniorEvent, type: 'Invitational showcase', attended: false });
          career.status.fatigue -= 10;
          return 'Declined the showcase and reduced fatigue.';
        } },
    ],
  };
  if (career.phase === 'summer' || career.phase === 'signing') {
    const { rank, colleges } = recruiting(career);
    if (career.phase === 'summer') return summerDecision(career, rank, colleges);
    if (career.life && (career.life.academicCredits < 24 || career.status.academics < 50)) return {
      title: 'Resolve graduation requirements',
      situation: `You have ${career.life.academicCredits} of 24 modeled credits and a ${gpa(career.status)} GPA.`,
      options: [
        { id: 'finish-schoolwork', label: 'Complete a catch-up block', preview: 'Earn two modeled credits and improve academic standing before revisiting signing.',
          effect: () => {
            career.life.academicCredits = Math.min(24, career.life.academicCredits + 2);
            career.status.academics = clamp(career.status.academics + 6, 0, 100);
            return 'Completed a schoolwork block and improved graduation standing.';
          } },
        { id: 'leave-school', label: 'Close the career with graduation pending', preview: 'Finish the simulation with the remaining coursework noted.',
          effect: () => { career.life.graduationPending = true; return 'Closed the high school career without completing the modeled graduation requirements.'; } },
      ],
    };
    return {
      title: 'Senior signing window', situation: 'Consider available scholarship, roster and prep opportunities, or graduate without committing.',
      options: [
        { id: 'graduate', label: 'Graduate without committing', preview: 'Finish high school and keep your options open.',
          effect: () => 'Graduated without committing.' },
        ...colleges.filter(({ status, selectable }) => selectable || status === 'Scholarship offer').map(({ id, name }) => ({
          id, label: `Commit to ${name}`, preview: 'Record your recruiting decision at graduation.',
          effect: () => { career.commitment = id;
            if (career.expanded && ['rutgers', 'seton-hall', 'monmouth', 'njit'].includes(id)) career.programHistory[career.school.id].divisionOne = 1;
            return `Committed to ${name}.`; },
        })),
      ],
    };
  }
  if (career.phase === 'complete' || career.active || career.resolvedWeeks.has(career.week)) return;
  const key = checkpointAt.get(career.phase === 'semifinal' ? 'semifinal' : career.week);
  if (career.profile.naturalPlay) return;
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
    const complete = career.activeKind?.startsWith('aau-') ? completeGrassroots :
      career.activeKind === 'practice' ? completePractice : completeGame;
    if (command.type === 'finish-live' && career.profile.worldPlay) {
      let result = career.active.next();
      while (!result.done) result = career.active.next();
      complete(career, result.value);
      return;
    }
    if (command.type !== 'moment' && !(career.profile.worldPlay && command.type === 'court')) throw new CareerError('Resolve the current possession before continuing.');
    resolveCareerMoment(career, command.id, complete, command.type === 'court' ? command.steps : undefined);
    return;
  }
  if (career.life && ['life-choice', 'story-choice', 'grassroots-choice', 'enable-story', 'activity', 'drill', 'routine', 'habit', 'message', 'relationship', 'finance', 'gear', 'post', 'advance-life', 'management', 'priority'].includes(command.type)) {
    lifeCommand(career, command, command.type === 'message' && command.id === 'recruiter' ? recruiting(career).colleges : null);
    return;
  }
  if (career.life && lifeDecision(career)) throw new CareerError('Resolve today’s personal event before continuing.');
  const decision = pending(career);
  if (decision && career.profile.naturalPlay && command.type === 'to-aau' &&
      career.phase === 'summer' && career.life.day < epoch(career.year) + 239) {
    reachBasketballEvent(career);
    return;
  }
  if (decision) {
    const choice = command.type === 'decision' && decision.options.find(({ id }) => id === command.id);
    if (!choice) throw new CareerError('Choose an option for the current career decision.');
    if (career.life && ['summer', 'signing', 'senior-showcase'].includes(career.phase) && !reachBasketballEvent(career)) return;
    const changes = choice.effect ? [choice.effect()] : applyChoice(career, choice);
    boundStatus(career.status);
    if (career.expanded) {
      const focus = ARCHETYPES[career.player.archetype]?.focuses ?? [];
      const practice = {
        shooting: ['midrange', 'threePoint'], 'summer-skill': ['midrange', 'threePoint'],
        film: ['iq'], teammates: ['passing'], defense: ['perimeterDefense'],
      }[choice.id];
      const supported = practice?.find((key) => focus.includes(key));
      if (supported && career.school.development >= 73 && career.player.attributes[supported] < career.player.ceilings[supported]) {
        improve(career.player, supported, 1);
        changes.push('The program’s development rating added a bonus to a skill that fits your archetype.');
      }
      applyBuildCeilings(career.player);
    }
    career.history.push({ title: decision.title, detail: choice.label, changes });
    if (career.life?.management) {
      const outcomes = {
        shooting: 'You spent the session on jump-shot mechanics and carried some fatigue into the rest of the day.',
        film: 'Coach saw you work through your assignments. That preparation helps build trust for future rotation decisions.',
        teammates: 'Your reps with the second unit helped build passing familiarity and chemistry.',
        study: 'Your schoolwork strengthened your eligibility buffer.',
        family: 'Studying at home helped both your grades and morale.',
        workout: 'Extra court work helped your handle and left less room for schoolwork.',
        recover: 'A lighter workload gives you a better chance to enter the next game fresh.',
      };
      career.life.latestActivity = { title: decision.title,
        detail: outcomes[choice.id] ?? changes[0] ?? choice.label, date: dateLabel(career.life.day) };
    }
    if (career.phase === 'signing') {
      if (choice.id !== 'finish-schoolwork') career.phase = 'complete';
    }
    else if (career.phase === 'senior-showcase') career.phase = 'signing';
    else if (career.phase === 'summer') {
      career.summerIndex++;
      if (career.summerIndex === summerStages.length + (career.expanded ? 1 : 0)) startYear(career, career.year + 1, career.school.id);
    } else career.resolvedWeeks.add(career.week);
    return;
  }
  career.lastMoment = null;
  const fast = career.profile.naturalPlay && ['to-tournament', 'to-aau'].includes(command.type);
  if (command.type === 'bulk' || fast) {
    const destination = command.type === 'to-tournament' ? (career.phase === 'regular' ? 'regular' : null) : null;
    if (command.type === 'to-tournament' && destination === null) {
      throw new CareerError('You have already reached this part of the calendar.');
    }
    const life = career.life;
    if (life?.management) {
      life.collectAdvances = true;
      life.advancement = null;
    }
    if (!pending(career)) {
      do { startGame(career, false); } while (!pending(career) && career.phase !== 'complete' &&
        (!destination || career.phase === destination) && !(life && lifeDecision(career)));
    }
    if (command.type === 'to-aau' && career.phase === 'summer' && !lifeDecision(career)) reachBasketballEvent(career);
    if (life?.management) life.collectAdvances = false;
  } else if (command.type === 'watch' && career.profile.worldPlay) startGame(career, true, true);
  else if (['full', 'interactive'].includes(command.type)) startGame(career, command.type === 'interactive');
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
  const opponentStanding = opponent && ordered.find(({ id }) => id === opponent.id);
  const upcoming = fixture && { label: fixture.kind, home: fixture.home.name, away: fixture.away.name,
    opponent: opponent.name,
    ...(career.profile.worldPlay && {
      meetings: career.life?.matchupHistory?.[opponent.id]?.slice(-3) ?? [],
      opponentRecord: [opponentStanding?.wins ?? 0, opponentStanding?.losses ?? 0],
    }), opponentRank: ordered.findIndex(({ id }) => id === opponent.id) + 1 };
  const plan = matchTeam(career);
  const roster = plan.roster.map(({ id, name, primaryPosition, overall, archetype, roleLabel, attributes }) => ({
    id, name, position: primaryPosition, overall, archetype, role: roleLabel, attributes,
    starter: plan.startingLineup.includes(id), minutes: Math.round(plan.rotation.find(({ playerId }) => playerId === id).minutes),
  }));
  const appearances = legacy && year === 0 ? career.archives[0].appearances : games.filter(({ line }) => line).length;
  const calendar = career.rounds.map((round, index) => {
    const { home, away, kind } = round.find(({ home, away }) => home.id === school.id || away.id === school.id);
    return { label: career.life ? dateLabel(epoch(year) + 87 + index * 4) : `Week ${index + 1}`, detail: `${kind} · ${away.name} at ${home.name}`, played: index < games.length,
      checkpoint: !career.profile.naturalPlay && checkpointAt.has(index) };
  });
  calendar.push({ label: 'Postseason', detail: 'Regional tournament or prep invitational', played: ['summer', 'senior-showcase', 'signing', 'complete'].includes(phase) },
    { label: 'Offseason', detail: 'Training, transfers, AAU, camp and recruiting', skipped: year === 3 });
  if (legacy && year === 0) calendar.splice(0, calendar.length - 1);
  const own = roster.find(({ id }) => id === playerId);
  return {
    ...(career.life && { life: lifeView(career, colleges) }),
    objective: status.academics < 55 ? { title: 'Protect your eligibility', detail: 'Build an academic buffer with homework or tutoring before the next checkpoint.' } :
      career.phase === 'summer' ? { title: 'Use the offseason to develop', detail: 'Choose training, rest or competition around what your scouting profile needs.' } :
      career.phase === 'complete' ? null : own?.role === 'Primary scorer' ?
        { title: 'Lead the varsity offense', detail: 'Create efficient looks against defenses that can key on you. Use your minutes to help the program win.' } :
      own?.starter ? (rank.rank == null ?
        { title: 'Earn an evaluation', detail: 'Build a sample of efficient play and seek stronger competition through showcases or summer basketball.' } :
        { title: 'Sustain your varsity role', detail: 'Keep contributing while protecting your readiness for the next matchup.' }) :
        { title: 'Earn regular rotation minutes', detail: 'Use preseason reps, film and efficient decisions to build a case with your coach.' },
    school: school.name, schoolInfo: { state: school.state, city: school.city, track: school.track, prestige: school.prestige, coaching: school.coaching, exposure: school.exposure },
    player: { name: player.name, age: player.age, position: player.primaryPosition, archetype: player.archetype,
      overall: rank.overall, attributes: player.attributes, ...(career.expanded && {
        height: player.height, weight: player.weight, wingspan: player.wingspan, frame: player.frame, hand: player.hand,
        hometown: player.hometown, secondaryPosition: player.secondaryPosition,
        secondaryArchetype: player.secondaryArchetype, ceilings: player.ceilings,
      }) },
    status, eligible: status.academics >= academicMin,
    ...(career.profile.naturalPlay && { recognition: career.preseasonRecognition ?? null }),
    academics: { gpa: gpa(status), warning: status.academics < 57, cutoff: '2.00' }, role: own?.role ?? 'Academically ineligible',
    averages: [seasonStats.points, seasonStats.assists, seasonStats.offensiveRebounds + seasonStats.defensiveRebounds]
      .map((value) => appearances ? (value / appearances).toFixed(1) : '—'),
    scouting: !appearances && career.preseasonRecognition ? `${career.preseasonRecognition} · No varsity games yet` : appearances ? `${appearances} varsity appearances · ${player.archetype} · ${rank.overall} OVR` : 'Scouting report updates after your first varsity minutes.',
    year: years[year], phase, games, roster, archives: career.archives, standings: ordered, seasonStats, careerStats,
    ...(career.activeKind && { activeKind: career.activeKind }),
    ...(career.profile.worldPlay && { worldPlay: true, grassroots: publicGrassroots(career.grassroots) }),
    naturalPlay: Boolean(career.profile.naturalPlay), upcoming, calendar, lastGame: career.lastGame ?? null, moment: career.moment ?? null,
    lastMoment: career.lastMoment ?? null, decision: publicDecision(pending(career)), history,
    finish: phase === 'complete' ? (career.life?.graduationPending ? 'Career complete · graduation pending' : 'High school career complete') : null, news: career.news,
    ...(career.expanded && { ecosystem: true, rankingHistory: career.rankingHistory, schoolHistory: career.programHistory[school.id],
      schoolRatings: { facilities: school.facilities, development: school.development, regionalExposure: school.regionalExposure,
        scheduleStrength: school.scheduleStrength, aauConnections: school.aauConnections, recruitingConnections: school.recruitingConnections },
      schoolFacts: { county: school.county, type: school.type, conference: school.conference, classification: school.classification },
    }),
    rank, prospects, colleges, aau: career.aau, camps: career.camps,
    seasonFinish: career.archives.at(-1)?.result ?? null,
    opponents: career.schools.filter(({ id }) => id !== school.id).map(({ id, name, state, offense, defense, prestige, roster }) => ({
      id, name, state, offense, defense, prestige,
      roster: roster.map(({ id, name, primaryPosition, overall, archetype }) => ({ id, name, position: primaryPosition, overall, archetype })),
    })),
  };
}
