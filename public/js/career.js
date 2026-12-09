import { element, renderGame, tablePanel } from './components/game-results.js';
import { showTabs } from './components/career-dashboard.js';
import { readSaves, writeSaves } from './saves.js';

const setup = document.querySelector('#career-setup');
const school = document.querySelector('#school');
const position = document.querySelector('#position');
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

function renderAction(career) {
  action.replaceChildren();
  const panel = element('div', undefined, 'lab-panel');
  const { moment, decision, lastMoment, finish, upcoming } = career;
  if (career.phase === 'summer') panel.append(element('p', 'Offseason opportunity', 'status'));
  if (lastMoment) panel.append(element('p', `Last choice: ${lastMoment.title}. ${lastMoment.detail}`, 'game-meta'));
  if (moment) {
    panel.append(element('h2', moment.title),
      element('p', `${moment.label} · ${clockText(moment.remaining)} remaining · ${moment.side}`),
      element('h3', `${moment.away.name} ${moment.away.points} – ${moment.home.points} ${moment.home.name}`),
      element('p', `Matchup: ${moment.matchup.name} · ${moment.matchup.overall} OVR · ${moment.matchup.position} · ${moment.matchup.perimeterDefense} perimeter defense · ${moment.matchup.finishing} finishing`),
      element('p', `${moment.player.points} PTS · ${moment.player.fieldGoalsMade}/${moment.player.fieldGoalsAttempted} FG · ${moment.player.fouls} fouls · ${moment.player.fatigue} fatigue`),
      choices(moment.options, 'moment'));
  } else if (decision) {
    panel.append(element('h2', decision.title), element('p', decision.situation), choices(decision.options, 'decision'));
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
  } else {
    panel.append(element('h2', upcoming.label), element('p', `${upcoming.away} at ${upcoming.home}`));
    if (upcoming.opponentRank) panel.append(element('p', `Opponent: #${upcoming.opponentRank} ${upcoming.opponent} in the simulated team rankings.`, 'game-meta'));
    if (!career.eligible) panel.append(element('p', 'Academic ineligibility: your player will sit out under the simulated school rules.'));
    panel.append(choices([
      { id: 'full', label: 'Simulate game', preview: 'Play the entire matchup using the team’s decisions.' },
      { id: 'interactive', label: 'Play key moments', disabled: !career.eligible,
        preview: 'Take control when your player is on the floor for key possessions.' },
      { id: 'bulk', label: 'Bulk simulate', preview: 'Advance to the next career decision or the end of the season.' },
    ]));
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
    const overall = element('div', undefined, 'career-overall');
    overall.append(element('strong', career.player.overall), element('span', 'OVR'));
    identity.append(info, overall);
    const tiles = element('dl', undefined, 'career-kpis');
    for (const [index, label] of ['PPG', 'APG', 'RPG', 'National recruit rank'].entries()) {
      const item = element('div');
      item.append(element('dd', index < 3 ? career.averages[index] : `#${career.rank.rank}`), element('dt', label));
      tiles.append(item);
    }
    panel.replaceChildren(identity, tiles);
    profile.replaceChildren(panel);
    renderAction(career);
    showTabs(career, report, box);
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
  const controls = action.querySelectorAll('button:not(:disabled)');
  for (const control of controls) control.disabled = true;
  status.textContent = 'Advancing career…';
  try {
    await show({ ...save, updatedAt: new Date().toISOString(), state: {
      ...save.state, commands: [...save.state.commands, command],
    } });
    action.querySelector('h2')?.setAttribute('tabindex', '-1');
    action.querySelector('h2')?.focus();
  } catch (error) {
    status.textContent = error.message || 'Could not advance. Try again.';
  } finally {
    for (const control of controls) control.disabled = false;
    busy = false;
  }
}

setup.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = setup.querySelector('button');
  button.disabled = true;
  const name = document.querySelector('#player-name').value.trim();
  const bytes = crypto.getRandomValues(new Uint32Array(3));
  try {
    await show({
      id: `career-${[...bytes].join('-')}`, name, mode: 'mycareer', updatedAt: new Date().toISOString(),
      state: { version: 2, commands: [], profile: { name, schoolId: school.value, position: position.value, seed: bytes[0] } },
    });
  } catch (error) {
    status.textContent = error.message || 'Could not create the career.';
  } finally {
    button.disabled = false;
  }
});

async function load() {
  status.textContent = 'Loading MyCareer…';
  try {
    catalog = await get('schools');
    school.replaceChildren(...catalog.schools.map(({ id, name, state, track }) => new Option(`${name} · ${state} · ${track}`, id)));
    position.replaceChildren(...catalog.positions.map((id) => new Option(id, id)));
    setup.querySelector('button').disabled = false;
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
