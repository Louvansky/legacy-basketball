import { renderBatch } from './components/batch-results.js';
import { renderPregame } from './components/pregame.js';
import { renderGame } from './components/game-results.js';

const form = document.querySelector('#game-form');
const level = document.querySelector('#level');
const home = document.querySelector('#home-team');
const away = document.querySelector('#away-team');
const seed = document.querySelector('#seed');
const status = document.querySelector('#lab-status');
const submit = form.querySelector('button');
const results = document.querySelector('#game-results');
const pregame = document.querySelector('#pregame');
const gameCount = document.querySelector('#game-count');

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
    const compare = () => {
      const teams = catalog.teams[level.value];
      renderPregame(pregame, teams.find(({ id }) => id === away.value), teams.find(({ id }) => id === home.value));
    };
    for (const count of catalog.batchSizes) gameCount.add(new Option(`${count.toLocaleString()} games`, count));
    gameCount.addEventListener('change', () => {
      submit.textContent = gameCount.value === '1' ? 'Simulate game' : 'Run batch';
    });
    updateTeamOptions(catalog);
    compare();
    level.addEventListener('change', () => {
      updateTeamOptions(catalog);
      compare();
    });
    home.addEventListener('change', compare);
    away.addEventListener('change', compare);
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
  for (const control of form.elements) control.disabled = true;
  results.setAttribute('aria-busy', 'true');
  const count = Number(gameCount.value);
  const isBatch = count > 1;
  status.textContent = isBatch ? `Simulating ${count.toLocaleString()} games…` : 'Simulating game…';
  results.replaceChildren();
  try {
    const payload = { level: level.value, homeTeamId: home.value, awayTeamId: away.value };
    if (seed.value !== '') payload.seed = seed.valueAsNumber;
    if (isBatch) payload.count = count;
    const result = await request(isBatch ? '/api/simulate/batch' : '/api/simulate', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    if (isBatch) {
      renderBatch(results, result);
      status.textContent = `Batch complete. ${result.count.toLocaleString()} games simulated.`;
    } else {
      renderGame(results, result);
      status.textContent = `Game complete. ${result.summary}`;
    }
  } catch (error) {
    status.textContent = error instanceof SyntaxError || error instanceof TypeError
      ? 'Could not reach the simulation service. Try again in a moment.'
      : error.message;
  } finally {
    results.removeAttribute('aria-busy');
    for (const control of form.elements) control.disabled = false;
  }
});

load();
