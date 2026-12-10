import {
  ARCHETYPES, ATTRIBUTE_LABELS, ENTRY_PROFILES, FRAMES, HANDS, MAX_CUSTOM_POINTS,
  POSITIONS, STATES, archetypesFor, buildRatings, formatHeight, positionOptions, schoolProjection,
  validateBuild, weightLimits,
} from './player-build.js';
import { BACKGROUNDS, GOALS, PERSONALITIES } from './life-options.js';
import { readSaves, writeSaves } from './saves.js';
import { element } from './components/game-results.js';

const form = document.querySelector('#build-form');
const fields = form.elements;
const steps = [...document.querySelectorAll('[data-step]')];
const panels = [...document.querySelectorAll('[data-panel]')];
const next = document.querySelector('.builder-next');
const back = document.querySelector('.builder-back');
const message = document.querySelector('#builder-message');
const query = document.querySelector('#school-search');
const customFields = document.querySelector('#custom-fields');
const schoolDetail = document.querySelector('#school-detail');
const filters = Object.fromEntries(['state', 'county', 'type', 'conference', 'prestige', 'track', 'role']
  .map((key) => [key, document.querySelector(`#${key}-filter`)]));
const backgrounds = {
  'Raw prospect': 'Less polished today, with room to develop.',
  'Average freshman': 'A typical starting skill base. Your school determines what that earns.',
  'Talented local player': 'Game-ready skills and a local reputation.',
  'Middle-school standout': 'More developed skills and recognition beyond your school.',
  'Elite incoming freshman': 'Advanced skills, higher ceilings and an established scouting profile.',
  'Physically gifted prospect': 'Speed, length-independent athleticism and stronger finishing tools.',
  'Undersized skilled guard': 'Advanced guard skills with a smaller frame. Choose PG or SG and a height of 5′11″ or shorter.',
};
let schools = [];
let step = 0;
let highestStep = 0;
let pending = false;

function setOptions(select, options, fallback = '') {
  const previous = select.value;
  select.replaceChildren(...options.map((entry) =>
    Array.isArray(entry) ? new Option(entry[1], entry[0]) : new Option(entry, entry)));
  if (options.some((entry) => (Array.isArray(entry) ? entry[0] : entry) === previous)) select.value = previous;
  else if (fallback) select.value = fallback;
}

function snapshot() {
  const get = (key) => fields.namedItem(key).value;
  return {
    firstName: get('firstName').trim(), lastName: get('lastName').trim(), city: get('city').trim(), state: get('state'),
    position: get('position'), secondaryPosition: get('secondaryPosition'),
    height: Number(get('height')), weight: Number(get('weight')), wingspan: Number(get('wingspan')),
    frame: get('frame'), hand: get('hand'), archetype: get('archetype'), secondaryArchetype: get('secondaryArchetype'),
    circumstances: get('circumstances'), difficulty: 'Balanced',
    custom: Object.fromEntries([...customFields.querySelectorAll('input')].map((input) => [input.dataset.attribute, Number(input.value)])),
  };
}

function refreshConstraints() {
  const { position, height } = snapshot();
  setOptions(fields.secondaryPosition, positionOptions(position));
  setOptions(fields.archetype, [...archetypesFor(position), 'Custom']);
  setOptions(fields.secondaryArchetype, [['', 'None'],
    ...archetypesFor(fields.secondaryPosition.value).filter((name) => name !== fields.archetype.value)]);
  const [min, max] = weightLimits(height);
  fields.weight.min = min;
  fields.weight.max = max;
  fields.wingspan.min = height - 2;
  fields.wingspan.max = height + 9;
}

function renderPreview() {
  const build = snapshot();
  const values = buildRatings(build);
  const used = Object.values(build.custom).reduce((sum, value) => sum + value, 0);
  document.querySelector('#custom-build').hidden = build.archetype !== 'Custom';
  document.querySelector('#points-remaining').textContent = `${MAX_CUSTOM_POINTS - used} of ${MAX_CUSTOM_POINTS} points remaining`;
  for (const control of customFields.querySelectorAll('input')) {
    control.max = Math.min(5, Number(control.value) + MAX_CUSTOM_POINTS - used);
  }
  for (const [key, value] of Object.entries({
    height: formatHeight(build.height), weight: `${build.weight} lb`, wingspan: formatHeight(build.wingspan),
  })) document.querySelector(`#${key}-value`).textContent = value;
  const model = document.querySelector('.silhouette');
  model.style.setProperty('--figure-height', (build.height / 75).toFixed(3));
  model.style.setProperty('--figure-width', (0.9 + (build.weight - 115) / 350).toFixed(3));
  document.querySelector('#preview-measures').replaceChildren(
    element('strong', `${formatHeight(build.height)} · ${build.weight} lb`),
    element('span', `${formatHeight(build.wingspan)} wingspan`),
    element('span', `${build.position}/${build.secondaryPosition} · ${build.frame}`),
  );
  document.querySelector('#scout-preview').replaceChildren(
    element('p', values.outlook, 'status'),
    element('p', `Strengths: ${values.strengths.map((key) => ATTRIBUTE_LABELS[key]).join(', ')}`),
    element('p', `Areas to develop: ${values.weaknesses.map((key) => ATTRIBUTE_LABELS[key]).join(', ')}`),
  );
  document.querySelector('#rating-bars').replaceChildren(...Object.entries(values.start).map(([key, starting]) => {
    const row = element('div', undefined, 'rating-row');
    const track = element('span', undefined, 'rating-track');
    const fill = element('i');
    track.setAttribute('aria-hidden', 'true');
    fill.style.width = `${starting}%`;
    track.style.setProperty('--ceiling', `${values.ceilings[key]}%`);
    track.append(fill);
    row.append(element('span', ATTRIBUTE_LABELS[key]), track,
      element('span', `${starting} → ${values.ceilings[key]}`, 'rating-value'));
    return row;
  }));
  document.querySelector('#background-note').textContent = `${backgrounds[build.circumstances] ?? ''}`;
  const primary = ARCHETYPES[build.archetype]?.focuses;
  const secondary = ARCHETYPES[build.secondaryArchetype]?.focuses;
  document.querySelector('#style-note').textContent = [
    primary ? `Primary focus: ${primary.map((key) => ATTRIBUTE_LABELS[key]).join(', ')}.` : 'Allocate up to 12 points across the build. Specialization lowers the relative strength of other skills.',
    secondary ? `Secondary focus: ${secondary.map((key) => ATTRIBUTE_LABELS[key]).join(', ')}.` : '',
  ].filter(Boolean).join(' ');
}

function renderSchool() {
  const school = schools.find(({ id }) => id === fields.schoolId.value);
  if (!school) {
    schoolDetail.replaceChildren(element('p', 'No schools match these filters.'));
    return;
  }
  const projected = schoolProjection(snapshot(), school);
  schoolDetail.replaceChildren(
    element('h3', school.name),
    element('p', `${school.city}, ${school.state} · ${school.county} County · ${school.type}`),
    element('p', `${school.conference || 'Conference not recorded'} · ${school.classification}`),
    element('p', 'Gameplay projection', 'status'),
    element('p', `${projected.role} · Position competition ${projected.competition}/100`),
    element('p', `Prestige ${school.prestige} · Coaching ${school.coaching} · Development ${school.development} · Facilities ${school.facilities}`),
    element('p', `Regional exposure ${school.regionalExposure} · National exposure ${school.exposure} · Schedule strength ${school.scheduleStrength}`),
    element('p', `AAU connections ${school.aauConnections} · Recruiting connections ${school.recruitingConnections}`),
  );
}

function filterSchools() {
  const build = snapshot();
  const search = query.value.trim().toLowerCase();
  const list = schools.filter((school) => {
    const matches = `${school.name} ${school.city} ${school.conference} ${school.county}`.toLowerCase().includes(search);
    const { prestige } = filters;
    return matches && ['state', 'county', 'type', 'conference', 'track'].every((key) =>
      !filters[key].value || school[key] === filters[key].value) &&
      (!prestige.value || school.prestige >= Number(prestige.value)) &&
      (!filters.role.value || schoolProjection(build, school).role === filters.role.value);
  });
  const selected = fields.schoolId.value;
  setOptions(fields.schoolId, list.map(({ id, name, state }) => [id, `${name} · ${state}`]),
    list.find(({ id }) => id === 'marion-thomas')?.id ?? list[0]?.id);
  if (list.some(({ id }) => id === selected)) fields.schoolId.value = selected;
  renderSchool();
}

function showStep(index) {
  step = index;
  highestStep = Math.max(highestStep, index);
  for (const [i, panel] of panels.entries()) panel.hidden = i !== step;
  for (const [i, button] of steps.entries()) {
    button.disabled = i > highestStep;
    if (i === step) button.setAttribute('aria-current', 'step');
    else button.removeAttribute('aria-current');
  }
  back.disabled = step === 0;
  next.disabled = pending || (step === 3 && !schools.length);
  next.textContent = step === 3 ? 'Start freshman year' : 'Continue →';
  message.textContent = '';
}

async function createCareer() {
  const build = snapshot();
  const problem = validateBuild(build);
  if (problem) throw new Error(problem);
  const schoolId = fields.schoolId.value;
  if (!schoolId) throw new Error('Choose a high school before starting.');
  const name = `${build.firstName} ${build.lastName}`;
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  const life = { background: fields.lifeBackground.value, personality: fields.lifePersonality.value,
    goal: fields.lifeGoal.value, jersey: Number(fields.jersey.value), romance: fields.romance.checked };
  const state = { version: 4, profile: { name, schoolId, position: build.position, seed, build, life, integrated: true, activeStory: true, worldPlay: true, naturalPlay: true }, commands: [] };
  const response = await fetch('/api/career/season', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(state),
  });
  if (!response.ok) throw new Error((await response.json()).error ?? 'The career could not be created.');
  const storage = window.localStorage;
  const id = `career-${seed}-${Date.now().toString(36)}`;
  writeSaves(storage, [...readSaves(storage), { id, mode: 'mycareer', name, state, updatedAt: new Date().toISOString() }]);
  location.assign(`/mycareer.html?save=${encodeURIComponent(id)}`);
}

function setup() {
  form.noValidate = true;
  for (const [key, values] of Object.entries({
    lifeBackground: BACKGROUNDS, lifePersonality: PERSONALITIES, lifeGoal: GOALS,
    state: STATES, position: POSITIONS, frame: FRAMES, hand: HANDS, circumstances: Object.keys(ENTRY_PROFILES),
  })) setOptions(fields.namedItem(key), values, ({ state: 'NJ', frame: 'Balanced', circumstances: 'Average freshman' })[key]);
  for (const [key, title] of Object.entries(ATTRIBUTE_LABELS)) {
    const label = element('label', title);
    const input = element('input');
    input.type = 'number'; input.min = 0; input.max = 5; input.step = 1; input.value = 0;
    input.dataset.attribute = key;
    label.append(input);
    customFields.append(label);
  }
  document.querySelector('#random-background').addEventListener('click', () => {
    const bag = ['Raw prospect', 'Average freshman', 'Average freshman', 'Average freshman',
      'Average freshman', 'Talented local player', 'Talented local player', 'Middle-school standout',
      'Physically gifted prospect', 'Elite incoming freshman'];
    if (['PG', 'SG'].includes(fields.position.value) && Number(fields.height.value) <= 71) bag.push('Undersized skilled guard');
    fields.circumstances.value = bag[Math.floor(Math.random() * bag.length)];
    renderPreview();
  });
  refreshConstraints();
  renderPreview();
  showStep(0);

  form.addEventListener('input', (event) => {
    if (event.target.dataset.attribute) {
      const field = event.target;
      field.value = Math.min(Number(field.max), Math.max(0, Math.trunc(Number(field.value)) || 0));
    }
    refreshConstraints();
    renderPreview();
    if (event.target !== fields.schoolId) filterSchools();
    else renderSchool();
  });
  for (const button of steps) button.addEventListener('click', () => showStep(Number(button.dataset.step)));
  back.addEventListener('click', () => showStep(step - 1));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    for (const control of panels[step].querySelectorAll('input, select')) {
      if (!control.reportValidity()) return;
    }
    if (step < 3) {
      showStep(step + 1);
      const heading = panels[step].querySelector('h2');
      heading.tabIndex = -1;
      heading.focus();
      return;
    }
    if (pending) return;
    pending = true;
    next.disabled = true;
    message.textContent = 'Creating your career…';
    try {
      await createCareer();
    } catch (error) {
      message.textContent = error.message || 'Could not create a career or save it to this browser.';
      pending = false;
      next.disabled = false;
    }
  });
}

async function loadSchools() {
  try {
    const response = await fetch('/api/career/builder');
    if (!response.ok) throw new Error();
    ({ schools } = await response.json());
    for (const [key, select] of Object.entries(filters)) {
      const values = key === 'prestige' ? [['80', '80 and up'], ['70', '70 and up'], ['60', '60 and up']] :
        key === 'role' ? ['Compete for varsity minutes', 'Reserve rotation competition', 'Developmental path'] :
          [...new Set(schools.map((school) => school[key]).filter(Boolean))].sort();
      setOptions(select, [['', 'All'], ...values]);
    }
    filterSchools();
    if (step === 3) next.disabled = false;
  } catch {
    message.textContent = 'Could not load the school catalog. Reload this page to try again.';
  }
}

setup();
loadSchools();
