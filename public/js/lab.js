import { renderGame } from './components/game-results.js';

const form = document.querySelector('#game-form');
const level = document.querySelector('#level');
const home = document.querySelector('#home-team');
const away = document.querySelector('#away-team');
const seed = document.querySelector('#seed');
const status = document.querySelector('#lab-status');
const submit = form.querySelector('button');
const results = document.querySelector('#game-results');

async function request(path, options) {
  const response = await fetch(path, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? 'The server could not complete the request.');
  return data;
}

function updateTeamOptions(catalog) {
  const teams = catalog.teams[level.value];
  for (const [index, select] of [away, home].entries()) {
    const previous = select.value;
    select.replaceChildren(...teams.map(({ id, name }) => new Option(name, id)));
    select.value = teams.some(({ id }) => id === previous) ? previous : teams[index].id;
  }
}

async function load() {
  status.textContent = 'Loading teams…';
  try {
    const catalog = await request('/api/teams');
    level.replaceChildren(...catalog.levels.map(({ id, label }) => new Option(label, id)));
    level.value = 'pro';
    updateTeamOptions(catalog);
    level.addEventListener('change', () => updateTeamOptions(catalog));
    submit.disabled = false;
    status.textContent = '';
  } catch {
    status.textContent = 'Could not load test teams. Reload this page to try again.';
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (home.value === away.value) {
    status.textContent = 'Choose two different teams before simulating.';
    return;
  }
  submit.disabled = true;
  status.textContent = 'Simulating game…';
  results.replaceChildren();
  try {
    const payload = { level: level.value, homeTeamId: home.value, awayTeamId: away.value };
    if (seed.value !== '') payload.seed = seed.valueAsNumber;
    const game = await request('/api/simulate', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    renderGame(results, game);
    status.textContent = `Game complete. ${game.summary}`;
  } catch (error) {
    status.textContent = error instanceof SyntaxError || error instanceof TypeError
      ? 'Could not reach the simulation service. Try again in a moment.'
      : error.message;
  } finally {
    submit.disabled = false;
  }
});

load();
