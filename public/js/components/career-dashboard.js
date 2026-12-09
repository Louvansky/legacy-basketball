import { element, renderGame, tablePanel } from './game-results.js';

const navigation = document.querySelector('#career-nav');
const TABS = [
  ['overview', 'Career overview', '⌂'], ['schedule', 'Schedule', '▦'], ['training', 'Training', '◇'],
  ['recruiting', 'Recruiting', '◎'], ['rankings', 'Rankings', '☆'], ['roster', 'Team roster', '♟'],
  ['statistics', 'Statistics', '▥'], ['academics', 'Academics', '▤'], ['transfers', 'Transfers', '⇆'],
  ['aau', 'AAU', '○'], ['camps', 'Camps and showcases', '✦'], ['news', 'News', '▣'], ['history', 'Career history', '↺'],
];
let current = 'overview';

function panel(title, description) {
  const group = element('section', undefined, 'lab-panel');
  group.append(element('h2', title));
  if (description) group.append(element('p', description, 'game-meta'));
  return group;
}

function feed(title, entries, empty) {
  const group = panel(title);
  if (!entries.length) group.append(element('p', empty));
  else {
    const list = element('ul', undefined, 'career-history');
    for (const entry of entries) {
      const item = element('li');
      item.append(element('strong', entry.title), element('p', entry.detail));
      if (entry.changes?.length) item.append(element('p', entry.changes.join(' · ')));
      list.append(item);
    }
    group.append(list);
  }
  return group;
}

function picker(group, label, items, render) {
  const select = element('select');
  select.setAttribute('aria-label', label);
  select.replaceChildren(...items.map((item) => new Option(item.name, item.id)));
  const slot = element('div');
  const update = () => slot.replaceChildren(...render(items.find(({ id }) => id === select.value)));
  select.addEventListener('change', update);
  group.append(select, slot);
  update();
}

function archive(career) {
  return tablePanel('Season history', ['Year', 'School', 'W', 'GP', 'PTS', 'Result'],
    career.archives.map((row) => [row.year, row.school, row.wins, row.appearances, row.stats.points, row.result]));
}

function dashboard(career) {
  const { status, schoolInfo, news } = career;
  switch (current) {
    case 'overview': return [
      panel('Program overview', `${schoolInfo.city}, ${schoolInfo.state} · ${schoolInfo.track} · Prestige ${schoolInfo.prestige} · Coaching ${schoolInfo.coaching} · Program exposure ${schoolInfo.exposure}`),
      panel('Current role', `${career.role} · Coach trust ${status.trust}/100 · Team chemistry ${status.chemistry}/100 · Morale ${status.morale}/100`),
      feed('Around the nation', news.slice(-4).reverse(), 'Results appear after the first round of games.'),
    ];
    case 'schedule': return [
      tablePanel('Season schedule', ['Round', 'Matchup', 'Status'], career.calendar.map((row) =>
        [row.label, row.detail, row.played ? 'Completed' : row.skipped ? '—' : row.checkpoint ? 'Decision before game' : 'Scheduled'])),
      tablePanel('Simulated team rankings', ['Team', 'W', 'L', 'Point differential'],
        career.standings.map((team, index) => [`#${index + 1} ${team.name}`, team.wins, team.losses, team.differential])),
    ];
    case 'training': return [
      panel('Training and readiness', `${status.fatigue}/100 fatigue. Practice and summer choices change skills and readiness. Development sessions and recovery appear on the overview when available.`),
      tablePanel('Player attributes', ['Attribute', 'Rating'], Object.entries(career.player.attributes)
        .map(([key, value]) => [key.replace(/([A-Z])/g, ' $1').replace(/^./, (char) => char.toUpperCase()), value])),
    ];
    case 'recruiting': return [
      panel('Scouting report', `${career.scouting}. Local reputation ${status.reputation}/100 · National exposure ${status.exposure}/100.`),
      tablePanel('Fictional college interest', ['Program', 'Evaluation', 'Positional need', 'Visited'], career.colleges.map((college) =>
        [college.name, college.status, college.fit ? 'Yes' : 'No', college.relationship ? 'Yes' : 'No'])),
    ];
    case 'rankings': {
      const group = panel('Inspect a prospect', 'Rankings cover the simulated graduating class.');
      picker(group, 'Prospect', career.prospects.map((player) => ({ ...player, name: `#${player.rank} ${player.name}`, realName: player.name })),
        (player) => [
          element('h3', player.realName), element('p', `${player.school} · ${player.position} · ${player.archetype} · ${player.overall} OVR`),
          element('p', `${player.stars} stars · #${player.rank} national · #${player.stateRank} in ${player.state} · #${player.positionRank} at ${player.position}`),
        ]);
      return [
        panel('Your class ranking', `#${career.rank.rank} national · #${career.rank.stateRank} in ${career.rank.state} · #${career.rank.positionRank} at ${career.rank.position}`),
        group, tablePanel('National prospect rankings', ['Prospect', 'School', 'POS', 'Stars', 'State rank', 'Position rank'],
          career.prospects.map((player) => [`#${player.rank} ${player.name}`, player.school, player.position,
            player.stars, player.stateRank, player.positionRank])),
      ];
    }
    case 'roster': {
      const group = panel('Inspect an opponent');
      picker(group, 'Opponent', career.opponents, (team) => [
        element('p', `Offense ${team.offense} · Defense ${team.defense} · Prestige ${team.prestige}`, 'game-meta'),
        tablePanel(team.name, ['Player', 'POS', 'OVR', 'Archetype'], team.roster.map((player) =>
          [player.name, player.position, player.overall, player.archetype])),
      ]);
      return [
        tablePanel('Varsity rotation', ['Player', 'POS', 'OVR', 'Role', 'Target min'], career.roster.map((player) =>
          [player.name, player.position, player.overall, player.role, player.minutes])), group,
      ];
    }
    case 'statistics': return [
      tablePanel('Production', ['Period', 'PTS', 'AST', 'REB', 'STL', 'BLK', 'MIN'],
        [['Current season', career.seasonStats], ['High school career', career.careerStats]]
          .map(([label, stats]) => [label, stats.points, stats.assists, stats.offensiveRebounds + stats.defensiveRebounds,
            stats.steals, stats.blocks, (stats.seconds / 60).toFixed(1)])),
      tablePanel('Game log', ['Opponent', 'Score', 'PTS', 'Minutes', 'Playing time notes'], career.games.map((game) => [
        game.opponent, `${game.won ? 'W' : 'L'} ${game.score}–${game.allowed}`, game.line?.points ?? '—',
        game.line ? (game.line.seconds / 60).toFixed(1) : 'DNP', game.reason,
      ])),
    ];
    case 'academics': return [
      panel('Academic standing', `${career.academics.gpa} GPA · ${career.eligible ? 'Eligible' : 'Ineligible'} · Simulated minimum ${career.academics.cutoff}.`),
      panel(career.academics.warning ? 'Academic warning' : 'Academic options',
        career.academics.warning ? 'Your GPA is near or below the eligibility threshold. Choose study hall, tutoring or summer classes when offered to regain standing.' :
          'Academic choices and coursework affect eligibility. The schedule flags upcoming decision rounds.'),
    ];
    case 'transfers': return [
      panel('Transfer window', 'Transfer interest is evaluated after each of the first three seasons. Compare school, program ratings, position competition, geography and your relationship reset in the offseason decision.'),
      feed('Transfer history', career.history.filter(({ title }) => title === 'Summer transfer window').reverse(), 'No transfer decisions yet.'),
    ];
    case 'aau': return [
      panel('Summer circuits', 'Club rosters, outcomes and schedules are fictional, including those modeled on recognizable circuits.'),
      feed('AAU history', career.aau.map((entry) => ({
        title: `${entry.circuit} · Year ${entry.year + 1}`,
        detail: [entry.result, ...entry.games.map((game) => `${game.score}–${game.allowed} vs. ${game.opponent}, ${game.line?.points ?? 0} PTS`)]
          .filter(Boolean).join(' · ') || 'Chose recovery instead.',
      })).reverse(), 'Tryouts open in the offseason.'),
    ];
    case 'camps': return [
      panel('Camps and showcases', 'Selection uses simplified gameplay thresholds. Camps trade energy for development and recruiting visibility.'),
      feed('Camp history', career.camps.map((entry) => ({ title: entry.name,
        detail: `Year ${entry.year + 1} · ${entry.attended ? 'Attended' : 'Declined'}` })).reverse(), 'No camp decisions yet.'),
    ];
    case 'news': return [feed('Around the nation', [...news].reverse(), 'Results appear after the first round of games.')];
    case 'history': return [archive(career), feed('Career timeline', [...career.history].reverse(), 'Your choices and results will appear here.')];
  }
}

export function showTabs(career, report, box) {
  navigation.hidden = false;
  function update() {
    report.replaceChildren(...dashboard(career));
    box.hidden = !(current === 'statistics' && career.lastGame);
    if (!box.hidden) renderGame(box.querySelector('div'), career.lastGame);
    [...navigation.children].forEach((button, index) => button.setAttribute('aria-pressed', String(TABS[index][0] === current)));
  }
  navigation.replaceChildren(...TABS.map(([id, label, symbol]) => {
    const button = element('button');
    button.type = 'button';
    const icon = element('span', symbol);
    icon.setAttribute('aria-hidden', 'true');
    button.append(icon, element('span', label));
    button.addEventListener('click', () => { current = id; update(); });
    return button;
  }));
  update();
}
