import { actionButton, homeBriefing } from './career-home.js';
import { lifePanels, phone } from './life-dashboard.js';
import { ATTRIBUTE_LABELS, formatHeight } from '../player-build.js';
import { element, renderGame, tablePanel } from './game-results.js';

const navigation = document.querySelector('#career-nav');
const subnav = document.querySelector('#career-subnav');
const workout = ['development', 'Development'];
const GROUPS = [
  ['home', 'Home', []],
  ['basketball', 'Basketball', [['games', 'Game day'], ['schedule', 'Schedule'], ['roster', 'Roster'],
    ['statistics', 'Stats'], workout, ['summer', 'Summer basketball']]],
  ['life', 'My Life', [['daily', 'Today'], ['academics', 'Academics'], ['wellness', 'Health'], ['relationships', 'Relationships'],
    ['finances', 'Finances'], ['preferences', 'Routines & settings']]],
  ['career', 'Career', [['recruiting', 'Recruiting'], ['rankings', 'Rankings'], ['transfers', 'Transfers'],
    ['profile', 'Player profile'], ['history', 'History'], ['news', 'News']]],
];
let current = 'home';
let group = 'home';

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

function dashboard(career, tab = current) {
  const { status, schoolInfo, news } = career;
  const rankLabel = (rank) => rank == null ? 'Unranked' : `#${rank}`;
  switch (tab) {
    case 'profile': return [
      panel('Program overview', `${schoolInfo.city}, ${schoolInfo.state} · ${schoolInfo.track} · Prestige ${schoolInfo.prestige} · Coaching ${schoolInfo.coaching} · Program exposure ${schoolInfo.exposure}`),
      ...(career.schoolFacts ? [panel('School profile', [career.schoolFacts.type, career.schoolFacts.county + ' County', career.schoolFacts.conference,
        career.schoolFacts.classification].filter(Boolean).join(' · ')),
        ...(career.schoolHistory ? [panel('Simulated school legacy', `${career.schoolHistory.championships} tournament titles · ${career.schoolHistory.schoolScoring} season scoring record · ${career.schoolHistory.divisionOne} tracked Division I commitment`)] : [])] : []),
      ...(career.life ? [panel('Life today', `${career.life.date} · Energy ${Math.round(career.life.energy)}/100 · Stress ${career.life.stress}/100 · ${career.life.remaining} discretionary minutes`)] : []),
      panel('Current role', `${career.role} · Coach trust ${status.trust}/100 · Team chemistry ${status.chemistry}/100 · Morale ${status.morale}/100`),
      panel('Player profile', `${career.player.name} · ${career.player.position} · ${career.player.archetype} · ${career.player.overall} OVR`),
      ...(!career.life ? dashboard(career, 'training') : []),
    ];
    case 'schedule': return [
      tablePanel('Season schedule', ['Round', 'Matchup', 'Status'], career.calendar.map((row) =>
        [row.label, row.detail, row.played ? 'Completed' : row.skipped ? '—' : row.checkpoint ? 'Decision before game' : 'Scheduled'])),
      tablePanel('Simulated team rankings', ['Team', 'W', 'L', 'Point differential'],
        career.standings.map((team, index) => [`#${index + 1} ${team.name}`, team.wins, team.losses, team.differential])),
    ];
    case 'training': return [
      panel('Training and readiness', `${status.fatigue}/100 fatigue. Practice and summer choices change skills and readiness. Development sessions and recovery appear on the overview when available.`),
      ...(career.ecosystem ? [panel('Physical profile', `${formatHeight(career.player.height)} · ${career.player.weight} lb · ${formatHeight(career.player.wingspan)} reach · ${career.player.frame} frame · ${career.player.hand}-handed · ${career.player.hometown}`)] : []),
      tablePanel('Player attributes', ['Attribute', 'Rating', ...(career.ecosystem ? ['Ceiling'] : [])], Object.entries(career.player.attributes)
        .map(([key, value]) => [ATTRIBUTE_LABELS[key], value, ...(career.ecosystem ? [career.player.ceilings[key]] : [])])),
    ];
    case 'recruiting': return [
      panel('Scouting report', `${career.scouting}. Local reputation ${status.reputation}/100 · National exposure ${status.exposure}/100.`),
      ...(career.ecosystem ? [
        panel('Scouting evaluation', `${career.rank.stage} · ${career.rank.evaluation.scoring} PPG at ${career.rank.evaluation.efficiency}% FG · Opponent strength ${career.rank.evaluation.strength}/100 · Physical tools ${career.rank.evaluation.tools}/100 · College readiness ${career.rank.evaluation.readiness}/100 · College upside ${career.rank.evaluation.collegeUpside}/100. ${career.rank.evaluation.projection}.`),
        panel('Skill profile', (() => {
          const ordered = Object.entries(career.player.attributes).sort((a, b) => b[1] - a[1]);
          return `Strengths: ${ordered.slice(0, 3).map(([key]) => ATTRIBUTE_LABELS[key]).join(', ')}. Development priorities: ${ordered.slice(-3).map(([key]) => ATTRIBUTE_LABELS[key]).join(', ')}.`;
        })()),
      ] : []),
      tablePanel(career.ecosystem ? 'Simulated college recruiting' : 'Fictional college interest',
        ['Program', 'Evaluation', ...(career.ecosystem ? ['Pathway', 'Aid', 'Scouting note'] : []), 'Positional need', 'Visited'],
        career.colleges.map((college) => [college.name, college.status,
          ...(career.ecosystem ? [college.tier, college.aid, college.reason] : []),
          college.fit ? 'Yes' : 'No', college.relationship ? 'Yes' : 'No'])),
    ];
    case 'rankings': {
      const group = panel('Inspect a prospect', 'Rankings cover the simulated graduating class.');
      picker(group, 'Prospect', career.prospects.map((player) => ({ ...player, name: `${rankLabel(player.rank)} ${player.name}`, realName: player.name })),
        (player) => [
          element('h3', player.realName), element('p', `${player.school} · ${player.position} · ${player.archetype} · ${player.overall} OVR`),
          element('p', `${player.stars ? player.stars + ' stars' : 'No star grade'} · ${rankLabel(player.rank)} national · ${rankLabel(player.stateRank)} in ${player.state} · ${rankLabel(player.positionRank)} at ${player.position}`),
          ...(player.evaluation ? [
            element('p', `${player.stage} · ${formatHeight(player.height)} · ${player.weight} lb · ${player.evaluation.scoring} PPG · ${player.evaluation.efficiency}% FG`),
            ...(player.offers?.length ? [element('p', `Simulated offers: ${player.offers.join(', ')}`)] : []),
            ...(player.commitment ? [element('p', `Committed to ${player.commitment}`)] : []),
            ...(player.rankingHistory?.length ? [element('p', player.rankingHistory.map(({ year, rank }) => `${year} ${rankLabel(rank)}`).join(' · '))] : []),
          ] : []),
        ]);
      return [
        panel('Your class ranking', `${rankLabel(career.rank.rank)} national · ${rankLabel(career.rank.stateRank)} in ${career.rank.state} · ${rankLabel(career.rank.positionRank)} at ${career.rank.position}`),
        ...(career.rankingHistory?.length ? [tablePanel('Ranking history', ['Season', 'Rank', 'Stars', 'Discovery'], career.rankingHistory.map((row) =>
          [row.year, rankLabel(row.rank), row.stars ?? '—', row.stage]))] : []),
        group, tablePanel('National prospect rankings', ['Prospect', 'School', 'POS', 'Stars', 'State rank', 'Position rank'],
          career.prospects.filter(({ rank }) => rank != null).slice(0, 100).map((player) => [
            `${rankLabel(player.rank)} ${player.name}`, player.school, player.position, player.stars, player.stateRank, player.positionRank])),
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
      ...(career.life ? [tablePanel('Course performance', ['Course', 'Standing'], Object.entries(career.life.courses)),
        panel('Graduation progress', `${career.life.academicCredits} of 24 modeled credits · ${career.life.attendance} school days attended · ${career.life.backlog} outstanding workload points`)] : []),
      panel(career.academics.warning ? 'Academic warning' : 'Academic options',
        career.academics.warning ? 'Your GPA is near or below the eligibility threshold. Choose study hall, tutoring or summer classes when offered to regain standing.' :
          'Academic choices and coursework affect eligibility. The schedule flags upcoming decision rounds.'),
    ];
    case 'transfers': return [
      panel('Transfer window', 'Transfer interest is evaluated after each of the first three seasons. Compare school, program ratings, position competition, geography and your relationship reset in the offseason decision.'),
      feed('Transfer history', career.history.filter(({ title }) => title === 'Summer transfer window').reverse(), 'No transfer decisions yet.'),
    ];
    case 'summer': return [...dashboard(career, 'aau'), ...dashboard(career, 'camps')];
    case 'aau': return [
      ...(career.grassroots?.standings?.length ? [
        tablePanel('Club tournament standings', ['Club', 'W', 'L', 'Margin'], career.grassroots.standings
          .map(({ name, wins, losses, margin }) => [name, wins, losses, margin])),
        panel('Club performance', `${career.grassroots.club} · ${career.grassroots.role} · ${career.grassroots.stats?.points ?? 0} PTS · ${career.grassroots.stats?.assists ?? 0} AST${career.grassroots.finalMvp ? ' · Final MVP: ' + career.grassroots.finalMvp : ''}`),
      ] : []),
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

export function showTabs(career, report, box, submit) {
  const workspace = document.querySelector('#career-workspace');
  const action = document.querySelector('#career-action');
  const trigger = document.querySelector('#phone-trigger');
  const interruption = document.querySelector('#career-interruption');
  const dialog = document.querySelector('#career-phone');
  const phoneContent = document.querySelector('#phone-content');
  navigation.hidden = false;
  trigger.hidden = !career.life;
  if (career.life) {
    trigger.onclick = () => {
      phoneContent.replaceChildren(...phone(career, submit));
      dialog.showModal();
    };
    if (dialog.open) phoneContent.replaceChildren(...phone(career, submit));
  }
  const groups = GROUPS.map(([id, label, tabs]) =>
    [id, label, tabs.filter(([tab]) => career.life || !['daily', 'wellness', 'relationships', 'finances', 'preferences', 'development'].includes(tab))]);
  function update() {
    const briefing = current === 'home';
    action.hidden = !(briefing || current === 'games');
    const pending = career.moment ?? career.life?.decision ?? career.decision;
    interruption.hidden = !action.hidden || !pending;
    interruption.replaceChildren(...(interruption.hidden ? [] : [
      element('p', `Response needed · ${pending.title}`),
      actionButton('Return to situation', () => navigate('home')),
    ]));
    workspace.classList.toggle('has-briefing', briefing);
    const cards = briefing ? homeBriefing(career, navigate) : current === 'games' ?
      [panel('Matchup', career.upcoming ? `${career.upcoming.away} at ${career.upcoming.home}` : 'Focus on your next career decision.')] :
        (career.life && lifePanels(current, career, submit)) || dashboard(career);
    report.replaceChildren(...(cards ?? []));
    box.hidden = !(['games', 'statistics'].includes(current) && career.lastGame);
    if (!box.hidden) renderGame(box.querySelector('div'), career.lastGame);
    for (const control of navigation.children) control.setAttribute('aria-pressed', String(control.dataset.section === group));
    const secondary = groups.find(([id]) => id === group)[2];
    subnav.hidden = !secondary.length;
    subnav.replaceChildren(...secondary.map(([id, label]) => {
      const control = actionButton(label, () => navigate(group, id));
      control.setAttribute('aria-pressed', String(current === id));
      return control;
    }));
  }
  function navigate(section, destination) {
    group = section;
    current = destination ?? groups.find(([id]) => id === section)[2][0]?.[0] ?? 'home';
    update();
  }
  navigation.replaceChildren(...groups.map(([id, label]) => {
    const control = actionButton(label, () => navigate(id));
    control.dataset.section = id;
    return control;
  }));
  if (!career.life && group === 'life') navigate('life', 'academics');
  else update();
}
