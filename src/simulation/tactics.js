export function readDefense(attack, defense, target) {
  if (!attack.team.tactical && !defense.team.tactical) return 'base';
  const plan = defense.team.scheme;
  if (target && target.stats.points >= 10 && target.stats.fieldGoalsMade >= 4) return 'trap';
  if (target?.player.leadOption && target.player.responsibilities.usage >= 1.55 &&
      target.stats.fieldGoalsAttempted >= 3 &&
      attack.lineup.filter((entry) => entry !== target).every(({ player }) => player.attributes.threePoint < 75)) return 'trap';
  if (plan === 'press') return 'press';
  if (plan === 'zone') return 'zone';
  if (plan === 'switch') return 'switch';
  return 'man';
}

export function courtState(attack, defense) {
  const spots = [[50, 48], [78, 65], [22, 65], [31, 80], [64, 84]];
  return [attack, defense].flatMap((side, index) => side.lineup.map(({ player, stats, fatigue }, slot) => ({
    id: player.id, name: player.name, position: player.primaryPosition, offense: index === 0,
    x: spots[slot][0] + (index ? 4 : 0), y: spots[slot][1] + (index ? 7 : 0),
    points: stats.points, fouls: stats.fouls, fatigue: Math.round(fatigue),
  })));
}
