export const COUNTING_STATS = Object.freeze([
  'seconds', 'points', 'fieldGoalsMade', 'fieldGoalsAttempted', 'threesMade', 'threesAttempted',
  'freeThrowsMade', 'freeThrowsAttempted', 'offensiveRebounds', 'defensiveRebounds',
  'assists', 'steals', 'blocks', 'turnovers', 'fouls',
]);

export function emptyStats() {
  return Object.fromEntries(COUNTING_STATS.map((key) => [key, 0]));
}

export function totalStats(lines) {
  return lines.reduce((total, line) => {
    for (const key of COUNTING_STATS) total[key] += line[key];
    return total;
  }, emptyStats());
}
