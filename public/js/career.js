import { element, renderGame, tablePanel } from './components/game-results.js';
import { actionButton, shortDate } from './components/career-home.js';
import { liveCourt } from './components/live-court.js';
import { showTabs } from './components/career-dashboard.js';
import { readSaves, writeSaves } from './saves.js';

const setup = document.querySelector('#career-setup');
const status = document.querySelector('#career-status');
const profile = document.querySelector('#career-profile');
const action = document.querySelector('#career-action');
const report = document.querySelector('#career-report');
const box = document.querySelector('#career-box');
const metrics = {
  academics: 'Academics', trust: 'Coach trust', chemistry: 'Team chemistry',
  morale: 'Morale', fatigue: 'Fatigue', reputation: 'Local reputation', exposure: 'National exposure',
};
let save;
let busy = false;
let catalog;

async function get(path, body) {
  const response = await fetch(`/api/career/${path}`, body && {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'Could not load the career.');
  return result;
}

function persist(current, previous) {
  const storage = window.localStorage;
  const saves = readSaves(storage);
  const stored = saves.find(({ id }) => id === current.id);
  if (stored && previous && JSON.stringify(stored.state) !== JSON.stringify(previous.state)) {
    throw new Error('This save changed in another tab. Reload that save before continuing there.');
  }
  writeSaves(storage, [...saves.filter(({ id }) => id !== current.id), current]);
}

function choices(options, type) {
  const grid = element('div', undefined, 'career-choices');
  for (const option of options) {
    const card = element('div', undefined, 'career-choice');
    const button = element('button', option.label, 'button');
    button.type = 'button';
    button.disabled = Boolean(option.disabled);
    button.addEventListener('click', () => submit(type ? { type, id: option.id } : { type: option.id }));
    card.append(button, element('p', option.preview));
    grid.append(card);
  }
  return grid;
}

function clockText(seconds) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function fastOptions(career, beforeGame) {
  const options = element('details');
  options.append(element('summary', 'Advance faster'));
  if (beforeGame) options.append(actionButton('Advance one week', () => submit({ type: 'advance-life', id: 'week' })));
  if (career.phase === 'regular') options.append(actionButton('Simulate to tournament', () => submit({ type: 'to-tournament' })));
  if (career.year !== 'Senior') options.append(actionButton('Simulate to AAU season', () => submit({ type: 'to-aau' })));
  return options;
}

function renderAction(career) {
  action.replaceChildren();
  const panel = element('div', undefined, 'lab-panel');
  const { moment, lastMoment, finish, upcoming } = career;
  const personal = career.life?.decision;
  const decision = personal ?? career.decision;
  if (career.life) panel.append(element('p', `${career.life.date} · ${career.life.remaining} min available today`, 'status'));
  if (career.life?.nextBasketballEvent && !personal && !moment) {
    panel.append(element('p', `Next basketball event: ${career.life.nextBasketballEvent}`, 'game-meta'));
  }
  if (career.phase === 'summer') panel.append(element('p', 'Offseason opportunity', 'status'));
  if (lastMoment) panel.append(element('p', `Last choice: ${lastMoment.title}. ${lastMoment.detail}`, 'game-meta'));
  if (moment) {
    if (career.activeKind?.startsWith('aau-')) {
      panel.classList.add('situation', 'situation-aau');
      panel.append(element('p', career.activeKind === 'aau-tryout' ?
        'AAU tryout · Evaluation game' : 'AAU tournament · Club statistics', 'status'));
    }
    if (career.activeKind === 'practice') {
      panel.classList.add('situation', 'situation-basketball');
      panel.append(element('p', 'Preseason scrimmage · Separate from varsity statistics', 'status'));
    }
    panel.append(element('h2', moment.title),
      element('p', `${moment.label} · ${clockText(moment.remaining)} remaining · ${moment.side}`),
      element('h3', `${moment.away.name} ${moment.away.points} – ${moment.home.points} ${moment.home.name}`),
      element('p', `Matchup: ${moment.matchup.name} · ${moment.matchup.overall} OVR · ${moment.matchup.position} · ${moment.matchup.perimeterDefense} perimeter defense · ${moment.matchup.finishing} finishing`),
      element('p', `${moment.player.points} PTS · ${moment.player.fieldGoalsMade}/${moment.player.fieldGoalsAttempted} FG · ${moment.player.fouls} fouls · ${moment.player.fatigue} fatigue`),
      ...(moment.onCourt ? [liveCourt(moment, submit)] : []), choices(moment.options, 'moment'));
    if (career.worldPlay) panel.append(actionButton('Simulate remaining game',
      () => submit({ type: 'finish-live' })));
    if (moment.plays?.length) {
      const detail = element('details');
      const feed = element('ol', undefined, 'play-feed');
      for (const play of moment.plays) feed.append(element('li',
        `${play.period} ${clockText(play.remaining)} · ${play.text} · ${play.away}–${play.home}`));
      detail.append(element('summary', 'Recent possessions'), feed);
      panel.append(detail);
    }
  } else if (decision && !personal && career.worldPlay && ['summer', 'signing', 'senior-showcase'].includes(career.phase) &&
      career.life.date < career.life.nextBasketballEvent) {
    panel.append(element('p', 'On the calendar', 'status'), element('h2', decision.title),
      element('p', `Scheduled ${shortDate(career.life.nextBasketballEvent)}. Important situations along the way will pause the calendar.`),
      actionButton('Continue to next situation', () => submit({ type: 'advance-life', id: 'decision' }), 'button'));
  } else if (decision) {
    const category = decision.category ?? (career.phase === 'signing' ? 'Milestone' :
      career.phase === 'summer' && /recruit/i.test(decision.title) ? 'Recruiting' :
        /academ|schoolwork|graduation/i.test(decision.title) ? 'Academics' : 'Basketball');
    panel.classList.add('situation', 'situation-' + category.toLowerCase().replaceAll(' ', '-'));
    panel.append(element('p', category, 'situation-kind'), element('h2', decision.title), element('p', decision.situation));
    if (decision.characters?.length) panel.append(element('p', decision.characters.join(' · '), 'situation-cast'));
    if (decision.previous || decision.support) {
      const context = element('details');
      context.append(element('summary', 'Review the context'));
      if (decision.previous) context.append(element('p', decision.previous));
      if (decision.support) context.append(element('p', decision.support));
      panel.append(context);
    }
    panel.append(choices(decision.options, personal ? (personal.command ?? 'life-choice') : 'decision'));
  } else if (finish) {
    panel.append(element('h2', career.year ? 'High school career complete' : 'Freshman season complete'), element('p', finish));
    if (!career.year) {
      const label = element('label', 'Select a real school for the expanded career');
      const select = element('select');
      select.replaceChildren(...catalog.schools.map(({ id, name, state }) => new Option(`${name} · ${state}`, id)));
      label.append(select);
      const button = element('button', 'Continue into offseason', 'button');
      button.type = 'button';
      button.addEventListener('click', async () => {
        button.disabled = true;
        const original = save;
        try {
          await show({
            ...original, id: `${original.id}-expanded`, updatedAt: new Date().toISOString(),
            state: { version: 2, profile: { ...original.state.profile, schoolId: select.value },
              commands: [], legacy: { profile: original.state.profile, commands: original.state.commands } },
          });
        } catch (error) {
          status.textContent = error.message;
        } finally {
          button.disabled = false;
        }
      });
      panel.append(element('p', 'Carry over your player, stats and timeline into a new save. Your original save stays available.'),
        label, button);
    }
  } else if (career.life?.management && career.life.date < career.life.nextGame) {
    const { life } = career;
    const activity = life.preseason?.activity;
    const eligible = !career.naturalPlay && activity && !life.trainingAvailability[activity] &&
      !life.events.some((event) => event.id === activity && event.date === life.date);
    const next = [
      ...(!career.naturalPlay && life.nextPreseason ? [{ date: life.nextPreseason.date, label: life.nextPreseason.name }] : []),
      ...(!career.naturalPlay && life.nextExam ? [{ date: life.nextExam, label: 'Academic checkpoint' }] : []),
      { date: life.nextGame, label: upcoming.label },
    ].sort((a, b) => a.date.localeCompare(b.date))[0];
    panel.append(element('p', 'On the calendar', 'status'),
      element('h2', eligible ? life.preseason.name : next.label),
      element('p', eligible ? 'Join today’s preseason development session.' :
        `${shortDate(next.date)} · ${next.label === upcoming.label ? `${upcoming.away} at ${upcoming.home}` : 'Your routine continues until a decision is needed.'}`));
    const controls = element('div', undefined, 'life-buttons');
    if (life.story && !eligible) controls.append(actionButton('Continue to next situation',
      () => submit({ type: 'advance-life', id: 'decision' }), 'button'));
    if (eligible) controls.append(actionButton('Join session', () => submit({ type: 'activity', id: activity, venue: 'school' }), 'button'));
    if (!life.story || career.naturalPlay) controls.append(actionButton('Go to game day', () => submit({ type: 'advance-life', id: 'game' })));
    const fastForward = actionButton(life.story ? 'Bulk simulate to next decision' : 'Simulate to next decision', () => submit({ type: 'bulk' }));
    if (life.story) {
      const options = element('details');
      options.append(element('summary', 'Advancement options'), fastForward);
      if (career.naturalPlay) {
        const faster = fastOptions(career, true);
        faster.append(fastForward);
        panel.append(controls, faster);
      } else panel.append(controls, options);
    } else {
      controls.append(fastForward);
      panel.append(controls);
    }
  } else {
    panel.append(element('h2', upcoming.label), element('p', `${upcoming.away} at ${upcoming.home}`));
    if (upcoming.opponentRecord) panel.append(element('p', `${upcoming.opponent} · ${upcoming.opponentRecord.join('–')}`, 'game-meta'));
    if (upcoming.meetings?.length) {
      const last = upcoming.meetings.at(-1);
      panel.classList.add('situation', 'situation-basketball');
      panel.append(element('p', `Last meeting · ${last.won ? 'Won' : 'Lost'} ${last.score}–${last.allowed} · ${shortDate(last.date)}`, 'game-meta'));
    }
    if (upcoming.opponentRank) panel.append(element('p', `Opponent: #${upcoming.opponentRank} ${upcoming.opponent} in the simulated team rankings.`, 'game-meta'));
    if (!career.eligible) panel.append(element('p', 'Academic ineligibility: your player will sit out under the simulated school rules.'));
    if (career.life?.injury) panel.append(element('p', `Medical sit-out: ${career.life.injury.name} · ${career.life.injury.remaining} days until simulated clearance.`));
    panel.append(choices([
      ...(career.worldPlay ? [{ id: 'watch', label: 'Watch live', disabled: !career.eligible || Boolean(career.life?.injury),
        preview: 'Follow the floor and recorded possessions while the team makes its decisions.' }] : []),
      { id: 'full', label: 'Simulate game', preview: 'Play the entire matchup using the team’s decisions.' },
      { id: 'interactive', label: 'Play key moments', disabled: !career.eligible || Boolean(career.life?.injury),
        preview: 'Take control when your player is on the floor for key possessions.' },
      { id: 'bulk', label: 'Bulk simulate', preview: 'Advance to the next career decision or the end of the season.' },
    ]));
    if (career.naturalPlay && (career.phase === 'regular' || career.year !== 'Senior')) panel.append(fastOptions(career, false));
  }
  action.append(panel);
}

function renderReport(career) {
  const log = element('details');
  const entries = element('ol', undefined, 'career-history');
  for (const entry of [...career.history].reverse()) {
    const row = element('li');
    row.append(element('strong', entry.title), element('p', entry.detail));
    if (entry.changes.length) row.append(element('p', entry.changes.join(' · ')));
    entries.append(row);
  }
  log.append(element('summary', 'Career timeline'), entries);
  const panel = tablePanel('Season calendar', ['Week', 'Event', 'Status'], career.calendar.map((event) => [
    event.label, event.detail, event.played ? 'Played' : event.skipped ? 'Did not qualify' : event.checkpoint ? 'Career decision before game' : 'Scheduled',
  ]));
  const rows = [...career.standings].sort((a, b) => b.wins - a.wins || b.differential - a.differential);
  report.replaceChildren(panel, tablePanel('Regular-season standings', ['School', 'W', 'L', 'Point differential'],
    rows.map(({ name, wins, losses, differential }) => [name, wins, losses, differential])), log);
  box.hidden = !career.lastGame;
  if (career.lastGame) renderGame(box.querySelector('div'), career.lastGame);
}

function render(career) {
  setup.hidden = true;
  document.querySelector('main.career').classList.add('career-active');
  const panel = element('div', undefined, 'lab-panel');
  const grid = element('dl', undefined, 'career-status-grid');
  for (const [key, label] of Object.entries(metrics)) {
    const item = element('div');
    item.append(element('dt', label), element('dd', career.status[key]));
    grid.append(item);
  }
  panel.append(element('h2', career.player.name),
    element('p', `${career.school} · ${career.player.position} · ${career.player.archetype} · ${career.player.overall} OVR`),
    element('p', career.scouting, 'game-meta'), grid);
  if (career.year) {
    const identity = element('div', undefined, 'career-identity');
    const info = element('div');
    info.append(element('p', 'LEGACY / MYCAREER', 'status'), element('h2', career.player.name),
      element('p', `${career.year} · ${career.player.position} · ${career.school}`));
    if (career.naturalPlay) {
      info.append(element('p', career.role, 'game-meta'));
      if (career.recognition) info.append(element('p', career.recognition, 'game-meta'));
    }
    const overall = element('div', undefined, 'career-overall');
    overall.append(element('strong', career.player.overall), element('span', 'OVR'));
    identity.append(info, overall);
    const tiles = element('dl', undefined, 'career-kpis');
    for (const [index, label] of ['PPG', 'APG', 'RPG', 'National recruit rank'].entries()) {
      const item = element('div');
      item.append(element('dd', index < 3 ? career.averages[index] : career.rank.rank == null ? 'NR' : `#${career.rank.rank}`), element('dt', label));
      tiles.append(item);
    }
    panel.replaceChildren(identity, tiles);
    profile.replaceChildren(panel);
    renderAction(career);
    showTabs(career, report, box, submit);
  } else {
    profile.replaceChildren(panel);
    renderAction(career);
    renderReport(career);
  }
}

async function show(current, resume = false) {
  const previous = save;
  const career = await get('season', current.state);
  save = current;
  render(career);
  try {
    if (!resume) persist(current, previous);
    history.replaceState(null, '', `?save=${encodeURIComponent(current.id)}`);
    status.textContent = 'Career saved in this browser.';
  } catch (error) {
    status.textContent = error.message?.startsWith('This save changed') ? error.message :
      'Progress is available in this tab. Browser storage could not save it.';
  }
}

async function submit(command) {
  if (busy) return;
  busy = true;
  const controls = document.querySelectorAll('#career-workspace button:not(:disabled), #phone-content button:not(:disabled)');
  for (const control of controls) control.disabled = true;
  status.textContent = 'Advancing career…';
  try {
    await show({ ...save, updatedAt: new Date().toISOString(), state: {
      ...save.state, commands: [...save.state.commands, command],
    } });
    const dialog = document.querySelector('#career-phone');
    const anchor = dialog.open ? dialog.querySelector('button') : ['full', 'interactive', 'watch', 'bulk', 'to-tournament', 'to-aau', 'moment', 'court', 'decision', 'advance-life', 'life-choice', 'story-choice', 'grassroots-choice', 'finish-live'].includes(command.type) && !action.hidden ?
      action.querySelector('h2') : report.querySelector('h2');
    anchor?.setAttribute('tabindex', '-1');
    anchor?.focus();
  } catch (error) {
    status.textContent = error.message || 'Could not advance. Try again.';
  } finally {
    for (const control of controls) control.disabled = false;
    busy = false;
  }
}

async function load() {
  status.textContent = 'Loading MyCareer…';
  try {
    catalog = await get('schools');
    const requested = new URLSearchParams(location.search).get('save');
    if (!requested) {
      status.textContent = '';
      return;
    }
    const existing = readSaves(window.localStorage).find(({ id, mode }) => id === requested && mode === 'mycareer');
    if (!existing) throw new Error('This career save was not found in this browser.');
    await show(existing, true);
  } catch (error) {
    status.textContent = error.message || 'Could not load MyCareer.';
  }
}

load();
