import { clamp, integer, seededRandom } from './random.js';
import { POSITIONS } from './player.js';
import { RULES } from './rules.js';
import { playPossession, shootingPercentages } from './possession.js';
import { emptyStats, totalStats } from './stats.js';

function makeSide(team, home, random) {
  const targets = new Map(team.rotation.map(({ playerId, minutes }) => [playerId, minutes * 60]));
  return {
    team, home, periodFouls: 0, possessions: 0,
    // A modest game-to-game shooting swing shared across a team's possessions.
    shootingForm: (random() + random() - 1) * 0.065,
    players: team.roster.map((player) => ({
      player, stats: emptyStats(), fatigue: player.fatigue, target: targets.get(player.id),
    })),
    lineup: [],
  };
}

function selectLineup(side, clock, regulation, rules) {
  const available = side.players.filter(({ stats }) => stats.fouls < rules.foulLimit);
  if (available.length < 5) {
    // Keep five on court in the exceptional case where the roster is exhausted.
    const fouledOut = side.players.filter(({ stats }) => stats.fouls >= rules.foulLimit);
    available.push(...fouledOut.sort((a, b) => a.stats.fouls - b.stats.fouls).slice(0, 5 - available.length));
    side.emergencyLineup = true;
  }
  const priority = (entry, position) => {
    const { player, stats, target, fatigue } = entry;
    const fit = player.primaryPosition === position ? 78 : player.secondaryPosition === position ? 43 : 0;
    if (clock === 0) return fit + (side.team.startingLineup.includes(player.id) ? 40 : 0);
    if (clock >= regulation) return fit + player.overall - fatigue * 0.9;
    const due = target * (clock / regulation) - stats.seconds;
    return fit + clamp(due / 4, -37, 37) + player.overall * 0.18 - fatigue * 0.65;
  };
  side.lineup = POSITIONS.map((position) => {
    const player = available.reduce((best, candidate) =>
      priority(candidate, position) > priority(best, position) ? candidate : best);
    available.splice(available.indexOf(player), 1);
    return player;
  });
}

function tick(side, seconds) {
  for (const entry of side.players) {
    if (side.lineup.includes(entry)) {
      entry.stats.seconds += seconds;
      entry.fatigue += seconds * (1.24 - entry.player.attributes.stamina / 125) / 31;
    } else {
      entry.fatigue -= seconds / 53;
    }
    entry.fatigue = clamp(entry.fatigue, 0, 100);
  }
}

function score(side) {
  return side.players.reduce((total, { stats }) => total + stats.points, 0);
}

function resultFor(side) {
  const players = side.players.map(({ player, stats }) => ({
    id: player.id, name: player.name, position: player.primaryPosition, starter: side.team.startingLineup.includes(player.id),
    ...stats, percentages: shootingPercentages(stats),
  }));
  const stats = totalStats(players);
  return {
    id: side.team.id, name: side.team.name, possessions: side.possessions,
    ...stats, percentages: shootingPercentages(stats), players,
  };
}

function impact({ points, assists, offensiveRebounds, defensiveRebounds, steals, blocks, turnovers, fieldGoalsAttempted, fieldGoalsMade }) {
  return points + 1.5 * assists + 1.1 * offensiveRebounds + 0.7 * defensiveRebounds +
    1.7 * (steals + blocks) - 1.6 * turnovers - 0.6 * (fieldGoalsAttempted - fieldGoalsMade);
}

export function simulateGame(home, away, { level, seed, rules = RULES[level] }) {
  const random = seededRandom(seed);
  const sides = [makeSide(home, true, random), makeSide(away, false, random)];
  const regulation = rules.periods * rules.periodMinutes * 60;
  const pace = (home.pace + away.pace) / 2;
  const periods = [];
  let elapsed = 0;
  let previous = [0, 0];
  let possessionIndex = random() < 0.5 ? 0 : 1;

  do {
    const number = periods.length + 1;
    const overtime = number > rules.periods;
    const duration = (overtime ? rules.overtimeMinutes : rules.periodMinutes) * 60;
    const trips = Math.max(2, Math.round(2 * pace * duration / regulation + integer(random, -4, 4)));
    let remaining = duration;
    for (const side of sides) {
      if (rules.resetBonusEachPeriod || !overtime || !rules.carryBonusIntoOvertime) side.periodFouls = 0;
      for (const player of side.players) {
        player.fatigue = Math.max(0, player.fatigue - (number === Math.floor(rules.periods / 2) + 1 ? 7 : 2));
      }
    }
    for (let trip = 0; trip < trips; trip++) {
      const left = trips - trip;
      const seconds = left === 1 ? remaining :
        clamp(Math.round(remaining / left * (0.69 + random() * 0.62)), 1, remaining - left + 1);
      const refresh = () => sides.forEach((side) => selectLineup(side, elapsed, regulation, rules));
      refresh();
      const attack = sides[possessionIndex % 2];
      const defense = sides[(possessionIndex + 1) % 2];
      // Floor time and fatigue are charged to the five players who began the trip.
      for (const side of sides) tick(side, seconds);
      elapsed += seconds;
      remaining -= seconds;
      attack.possessions++;
      playPossession(attack, defense, rules, number, random, () => {
        if (defense.lineup.some(({ stats }) => stats.fouls === rules.foulLimit)) {
          selectLineup(defense, elapsed, regulation, rules);
        }
      });
      possessionIndex++;
    }
    const totals = sides.map(score);
    periods.push({
      label: overtime ? `OT${number - rules.periods}` : `${rules.periods === 2 ? 'H' : 'Q'}${number}`,
      home: totals[0] - previous[0], away: totals[1] - previous[1],
    });
    previous = totals;
  } while (periods.length < rules.periods || previous[0] === previous[1]);

  const [homeResult, awayResult] = sides.map(resultFor);
  const winner = homeResult.points > awayResult.points ? homeResult : awayResult;
  const loser = winner === homeResult ? awayResult : homeResult;
  const mvp = winner.players.reduce((best, player) => impact(player) > impact(best) ? player : best);
  const overtimes = periods.length - rules.periods;
  const finish = overtimes ? ` in ${overtimes === 1 ? 'overtime' : `${overtimes} overtimes`}` : '';
  const emergency = sides.some((side) => side.emergencyLineup);
  return {
    seed, level, rules, periods, durationSeconds: elapsed, home: homeResult, away: awayResult,
    winnerId: winner.id, playerOfGame: { ...mvp, teamId: winner.id },
    summary: `${winner.name} defeated ${loser.name} ${winner.points}–${loser.points}${finish}. ${mvp.name} led the winning side with ${mvp.points} points, ${mvp.offensiveRebounds + mvp.defensiveRebounds} rebounds and ${mvp.assists} assists.` +
      (emergency ? ' An emergency lineup was used after foul-outs left fewer than five eligible players.' : ''),
  };
}
