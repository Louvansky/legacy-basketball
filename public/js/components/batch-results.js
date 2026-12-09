import { element, percent, tablePanel } from './game-results.js';

export function renderBatch(container, batch) {
  const teams = [batch.away, batch.home];
  const summary = element('section', undefined, 'scoreboard');
  summary.append(element('h2', 'Batch results'),
    element('p', `${batch.count.toLocaleString()} games · Starting seed ${batch.seed}`),
    element('p', `${batch.closeGames} decided by 5 points or fewer · ${batch.blowouts} decided by 20 or more · ${batch.overtimeGames} went to overtime`, 'game-meta'));

  container.replaceChildren(summary, tablePanel('Team averages',
    ['Team', 'Wins', 'Win%', 'PTS', 'Possessions', 'PTS/100', 'REB', 'AST', 'TO', 'FG%', '2P%', '3P%', 'FT%'],
    teams.map((team) => [
      team.name, team.wins, percent(team.winPercentage), team.pointsPerGame,
      team.possessionsPerGame, team.pointsPer100, team.reboundsPerGame, team.assistsPerGame, team.turnoversPerGame,
      percent(team.percentages.fieldGoal), percent(team.percentages.twoPoint),
      percent(team.percentages.threePoint), percent(team.percentages.freeThrow),
    ])),
  ...teams.map((team) => tablePanel(`${team.name} player averages per appearance`,
    ['Player', 'Role', 'GP', 'DNP', 'MIN', 'PTS', 'FGA', 'AST', 'REB', 'FG%', '3P%'],
    team.players.map((player) => [
      player.name, player.role, player.gamesPlayed, batch.count - player.gamesPlayed,
      player.minutesPerAppearance, player.pointsPerAppearance, player.attemptsPerAppearance,
      player.assistsPerAppearance, player.reboundsPerAppearance,
      percent(player.percentages.fieldGoal), percent(player.percentages.threePoint),
    ]))));
}
