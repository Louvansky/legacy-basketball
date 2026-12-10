import { simulateGame } from '../simulation/game.js';

// Replaying a career keeps offscreen results deterministic. Cache only the small score and box
// fields needed by standings, news and prospect evaluation, with a process-wide size bound.
const results = new Map();
const limit = 5500;

export function simulateOffscreen(home, away, seed, namespace) {
  const key = `${namespace}/${seed}/${home.id}/${away.id}`;
  if (results.has(key)) {
    const result = results.get(key);
    results.delete(key);
    results.set(key, result);
    return result;
  }
  const game = simulateGame(home, away, { level: 'highSchool', seed });
  const summary = ({ id, name, points, players }) => ({
    id, name, points, players: players.filter(({ seconds }) => seconds > 0).map((line) => ({
      id: line.id, seconds: line.seconds, points: line.points, fieldGoalsMade: line.fieldGoalsMade,
      fieldGoalsAttempted: line.fieldGoalsAttempted, percentages: { fieldGoal: line.percentages.fieldGoal },
      assists: line.assists, turnovers: line.turnovers, steals: line.steals, blocks: line.blocks,
      offensiveRebounds: line.offensiveRebounds, defensiveRebounds: line.defensiveRebounds,
    })),
  });
  const result = { winnerId: game.winnerId, home: summary(game.home), away: summary(game.away) };
  if (results.size >= limit) results.delete(results.keys().next().value);
  results.set(key, result);
  return result;
}
