export function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function tablePanel(title, headings, rows) {
  const section = element('section', undefined, 'lab-panel');
  const scroll = element('div', undefined, 'table-scroll');
  scroll.tabIndex = 0;
  scroll.setAttribute('role', 'region');
  scroll.setAttribute('aria-label', title);
  const table = element('table');
  table.setAttribute('aria-label', title);
  const head = table.createTHead().insertRow();
  for (const label of headings) {
    const cell = element('th', label);
    cell.scope = 'col';
    head.append(cell);
  }
  const body = table.createTBody();
  for (const [name, ...values] of rows) {
    const row = body.insertRow();
    const key = element('th', name);
    key.scope = 'row';
    row.append(key);
    for (const value of values) row.insertCell().textContent = value;
  }
  scroll.append(table);
  section.append(element('h2', title), scroll);
  return section;
}

export const percent = (value) => value === null ? '—' : `${value.toFixed(1)}%`;
const minutes = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
const statHeaders = ['PTS', 'FG', 'FG%', '2P%', '3P', '3P%', 'FT', 'FT%', 'OREB', 'DREB', 'REB', 'AST', 'STL', 'BLK', 'TO', 'PF'];

function statColumns(line) {
  return [
    line.points, `${line.fieldGoalsMade}-${line.fieldGoalsAttempted}`, percent(line.percentages.fieldGoal),
    percent(line.percentages.twoPoint), `${line.threesMade}-${line.threesAttempted}`, percent(line.percentages.threePoint),
    `${line.freeThrowsMade}-${line.freeThrowsAttempted}`, percent(line.percentages.freeThrow),
    line.offensiveRebounds, line.defensiveRebounds, line.offensiveRebounds + line.defensiveRebounds,
    line.assists, line.steals, line.blocks, line.turnovers, line.fouls,
  ];
}

export function renderGame(container, game) {
  const teams = [game.away, game.home];
  const scoreboard = element('section', undefined, 'scoreboard');
  const scores = element('div', undefined, 'score-teams');
  for (const [index, team] of teams.entries()) {
    const winner = team.id === game.winnerId;
    const block = element('div', undefined, winner ? 'score-team winner' : 'score-team');
    block.append(element('p', `${index === 0 ? 'Away' : 'Home'}${winner ? ' · Winner' : ''}`),
      element('h3', team.name), element('strong', team.points));
    scores.append(block);
  }
  scoreboard.append(element('h2', 'Final score'), scores, element('p', game.summary, 'game-summary'),
    element('p', `Player of the game · ${game.playerOfGame.name}`, 'game-meta'),
    element('p', `${game.rules.label} · Seed ${game.seed}`, 'game-meta'));

  const log = game.plays?.length ? document.createElement('details') : null;
  if (log) {
    const feed = element('ol', undefined, 'play-feed');
    for (const row of game.plays) feed.append(element('li',
      `${row.period} ${minutes(row.remaining)} · ${row.text} · ${row.away}–${row.home}`));
    log.append(element('summary', 'Play-by-play'), feed);
  }
  container.replaceChildren(scoreboard, ...(log ? [log] : []),
    tablePanel('Period scoring', ['Team', ...game.periods.map(({ label }) => label), 'Final'], [
      [game.away.name, ...game.periods.map(({ away }) => away), game.away.points],
      [game.home.name, ...game.periods.map(({ home }) => home), game.home.points],
    ]),
    tablePanel('Team statistics', ['Team', 'POSSESSIONS', ...statHeaders],
      teams.map((team) => [team.name, team.possessions, ...statColumns(team)])),
    ...teams.map((team) => tablePanel(`${team.name} box score`, ['Player', 'POS', 'MIN', '+/−', ...statHeaders],
      team.players.map((player) => [
        player.name, player.position, player.dnp ? 'DNP' : minutes(player.seconds),
        player.dnp ? '—' : (player.plusMinus > 0 ? `+${player.plusMinus}` : player.plusMinus),
        ...statColumns(player),
      ]))),
  );
}
