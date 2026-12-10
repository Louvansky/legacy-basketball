import { courtState } from './tactics.js';
import { clamp, integer, seededRandom } from './random.js';
import { makeSide, tick, updateLineup } from './rotation.js';
import { RULES } from './rules.js';
import { playPossession, shootingPercentages } from './possession.js';
import { totalStats } from './stats.js';

function resultFor(side) {
  const players = side.players.map(({ player, stats, plusMinus, played, starter }) => ({
    id: player.id, name: player.name, position: player.primaryPosition, starter, role: player.roleLabel, dnp: !played, plusMinus,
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

export function* runGame(home, away, { level, seed, rules = RULES[level], moments, trace = false }) {
  const random = seededRandom(seed);
  const sides = [makeSide(home, true, random), makeSide(away, false, random)];
  const regulation = rules.periods * rules.periodMinutes * 60;
  const pace = (home.pace + away.pace) / 2;
  const periods = [];
  const plays = [];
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
      for (const [index, side] of sides.entries()) {
        updateLineup(side, elapsed, regulation, side.points - sides[1 - index].points, rules.foulLimit, trip === 0);
      }
      const attack = sides[possessionIndex % 2];
      const defense = sides[(possessionIndex + 1) % 2];
      const periodLabel = overtime ? `OT${number - rules.periods}` : `${rules.periods === 2 ? 'H' : 'Q'}${number}`;
      const tactical = home.tactical || away.tactical;
      const events = tactical && trace ? [] : null;
      const floor = tactical && trace ? courtState(attack, defense) : null;
      const snapshot = () => ({
        period: number, label: periodLabel,
        ...(trace && { plays: plays.slice(-6) }),
        ...(tactical && { onCourt: floor ?? courtState(attack, defense), possession: attack.team.name,
          records: { home: [home.wins, home.losses], away: [away.wins, away.losses] } }), remaining, elapsed, home: { id: home.id, name: home.name, points: sides[0].points },
        away: { id: away.id, name: away.name, points: sides[1].points }, periods: [...periods],
      });
      const moment = moments?.({ attack, defense, clock: elapsed, regulation, period: number, foulLimit: rules.foulLimit });
      const choice = moment ? yield { ...snapshot(), ...moment } : undefined;
      const prior = trace && attack.players.map(({ stats }) => [stats.points, stats.turnovers, stats.fieldGoalsAttempted]);
      // Floor time and fatigue are charged to the five players who began the trip.
      for (const side of sides) tick(side, seconds);
      elapsed += seconds;
      remaining -= seconds;
      attack.possessions++;
      playPossession(attack, defense, rules, number, random, () => {
        if (defense.lineup.some(({ stats }) => stats.fouls === rules.foulLimit)) {
          updateLineup(defense, elapsed, regulation, defense.points - attack.points, rules.foulLimit, true);
          tick(defense, 0);
        }
      }, choice && choice !== 'watch' ? { playerId: moment.playerId, ...(typeof choice === 'string' ? { action: choice } : choice) } : undefined, events);
      if (trace) {
        const details = attack.players.flatMap(({ player, stats }, index) => {
          const [points, turnovers, attempts] = prior[index];
          if (stats.points > points) return [`${player.name} scores ${stats.points - points}`];
          if (stats.turnovers > turnovers) return [`${player.name} turns it over`];
          return stats.fieldGoalsAttempted > attempts ? [`${player.name} misses`] : [];
        });
        plays.push({ period: periodLabel, remaining, home: sides[0].points, away: sides[1].points,
          ...(events && { actions: events, onCourt: floor }),
          text: details.join(' · ') || `${attack.team.name} comes away empty` });
      }
      if (moment) {
        const entry = [...attack.players, ...defense.players].find(({ player }) => player.id === moment.playerId);
        yield { kind: 'resolved', ...snapshot(), player: { ...entry.stats, fatigue: Math.round(entry.fatigue) } };
      }
      possessionIndex++;
    }
    const totals = sides.map(({ points }) => points);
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
    winnerId: winner.id, ...(trace && { plays }), playerOfGame: { ...mvp, teamId: winner.id },
    summary: `${winner.name} defeated ${loser.name} ${winner.points}–${loser.points}${finish}. ${mvp.name} led the winning side with ${mvp.points} points, ${mvp.offensiveRebounds + mvp.defensiveRebounds} rebounds and ${mvp.assists} assists.` +
      (emergency ? ' An emergency lineup was used after foul-outs left fewer than five eligible players.' : ''),
  };
}


// Existing callers use the same engine without pausing for user input.
export function simulateGame(home, away, options) {
  return runGame(home, away, { ...options, moments: undefined }).next().value;
}
