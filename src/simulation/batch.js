import { setImmediate } from 'node:timers/promises';
import { simulateGame } from './game.js';
import { shootingPercentages } from './possession.js';
import { COUNTING_STATS, emptyStats } from './stats.js';

export const BATCH_SIZES = Object.freeze([10, 100, 1000]);

function accumulate(total, line) {
  for (const key of COUNTING_STATS) total[key] += line[key];
}

function teamSummary({ stats, wins, possessions, players, team }, games) {
  const average = (value, sample = games) => sample ? Math.round(value / sample * 100) / 100 : 0;
  const percentages = shootingPercentages(stats);
  return {
    id: team.id, name: team.name, wins, winPercentage: average(wins * 100),
    pointsPerGame: average(stats.points), possessionsPerGame: average(possessions),
    pointsPer100: average(stats.points * 100, possessions),
    reboundsPerGame: average(stats.offensiveRebounds + stats.defensiveRebounds),
    assistsPerGame: average(stats.assists), turnoversPerGame: average(stats.turnovers),
    percentages,
    players: team.roster.map((player) => {
      const line = players.get(player.id);
      return {
        id: player.id, name: player.name, role: player.roleLabel, gamesPlayed: line.appearances,
        minutesPerAppearance: average(line.seconds / 60, line.appearances),
        pointsPerAppearance: average(line.points, line.appearances),
        attemptsPerAppearance: average(line.fieldGoalsAttempted, line.appearances),
        assistsPerAppearance: average(line.assists, line.appearances),
        reboundsPerAppearance: average(line.offensiveRebounds + line.defensiveRebounds, line.appearances),
        percentages: shootingPercentages(line),
      };
    }),
  };
}

export async function simulateBatch(home, away, { level, seed, count, signal }) {
  if (!BATCH_SIZES.includes(count)) throw new RangeError('Unsupported batch size.');
  const totals = [home, away].map((team) => ({
    team, stats: emptyStats(), wins: 0, possessions: 0,
    players: new Map(team.roster.map(({ id }) => [id, { ...emptyStats(), appearances: 0 }])),
  }));
  let overtimeGames = 0;
  let closeGames = 0;
  let blowouts = 0;

  for (let index = 0; index < count; index++) {
    if (index % 20 === 0) {
      // Let HTTP requests and the batch deadline run between bounded chunks.
      await setImmediate();
      signal?.throwIfAborted();
    }
    const game = simulateGame(home, away, { level, seed: (seed + index) >>> 0 });
    const margin = Math.abs(game.home.points - game.away.points);
    if (margin <= 5) closeGames++;
    if (margin >= 20) blowouts++;
    if (game.periods.length > game.rules.periods) overtimeGames++;
    for (const [sideIndex, result] of [game.home, game.away].entries()) {
      const total = totals[sideIndex];
      if (game.winnerId === result.id) total.wins++;
      total.possessions += result.possessions;
      accumulate(total.stats, result);
      for (const player of result.players) {
        const stats = total.players.get(player.id);
        if (!player.dnp) stats.appearances++;
        accumulate(stats, player);
      }
    }
  }
  const [homeResult, awayResult] = totals.map((total) => teamSummary(total, count));
  return { seed, count, level, home: homeResult, away: awayResult, overtimeGames, closeGames, blowouts };
}
