import { ACTIVITIES, ENVIRONMENTS, EQUIPMENT, HABITS, MANAGEMENT } from '../life-options.js';
import { ATTRIBUTE_LABELS } from '../player-build.js';
import { element, tablePanel } from './game-results.js';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const pretty = (key) => key.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase());
const cash = (value) => `$${value}`;
const readableDate = (date) => new Intl.DateTimeFormat('en-US', {
  weekday: 'long', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
}).format(new Date(date));

function section(name, text) {
  const panel = element('section', undefined, 'lab-panel');
  panel.append(element('h2', name));
  if (text) panel.append(element('p', text, 'game-meta'));
  return panel;
}

function button(label, fn, disabled = false) {
  const control = element('button', label, 'button');
  control.type = 'button';
  control.disabled = disabled;
  control.addEventListener('click', fn);
  return control;
}

function buttons(items, submit) {
  const row = element('div', undefined, 'life-buttons');
  for (const [label, command, disabled] of items) row.append(button(label, () => submit(command), disabled));
  return row;
}

function picker(label, choices, current) {
  const field = element('label', label, 'life-field');
  const select = element('select');
  select.setAttribute('aria-label', label);
  select.replaceChildren(...choices.map(([value, label]) => new Option(label, value)));
  if (current !== undefined) select.value = current;
  field.append(select);
  return { field, select };
}

function cards(values) {
  const list = element('dl', undefined, 'career-status-grid');
  for (const [label, value] of values) {
    const card = element('div');
    card.append(element('dt', label), element('dd', value));
    list.append(card);
  }
  return list;
}

function daily(career, submit, mode) {
  const { life } = career;
  const view = section('Daily calendar', `${readableDate(life.date)} · ${life.remaining} discretionary minutes`);
  const wellness = element('details');
  wellness.append(element('summary', 'Readiness details'), cards([
    ['Energy', Math.round(life.energy)], ['Soreness', Math.round(life.soreness)], ['Stress', life.stress],
    ['Sleep quality', life.sleepQuality], ['Happiness', life.happiness], ['Injury risk index', life.injuryRisk],
  ]));
  view.append(wellness);
  if (life.stressNote) view.append(element('p', life.stressNote, 'game-meta'));
  for (const event of life.obligations) view.append(element('p', `${event.time} · ${event.label}`));
  if (!life.obligations.length) view.append(element('p', 'No fixed commitments today.'));
  if (life.nextGame || life.nextExam) view.append(element('p',
    [life.nextGame && `Next game ${life.nextGame}`, life.nextExam && `Next academic checkpoint ${life.nextExam}`].filter(Boolean).join(' · '), 'game-meta'));
  if (life.injury) view.append(element('p', `${life.injury.name} · ${life.injury.remaining} days remaining before simulated clearance.`));
  view.append(buttons([
    ['Advance day', { type: 'advance-life', id: 'day' }, life.calendarBlocked], ['Advance week', { type: 'advance-life', id: 'week' }, life.calendarBlocked],
    ['Next game', { type: 'advance-life', id: 'game' }, !life.nextGame || life.calendarBlocked],
    ['Next important date', { type: 'advance-life', id: 'decision' }, life.calendarBlocked],
  ], submit));
  const activities = element('details', undefined, 'lab-panel manual-activities');
  activities.append(element('summary', 'Optional manual activities'),
    element('p', 'Activities use remaining time today. Ordinary commitments can run through routines.', 'game-meta'));
  const options = Object.entries(ACTIVITIES).filter(([id, item]) => (!item.skill || id === 'pickup') && (id !== 'date' || life.connection === 'Dating'))
    .map(([id, item]) => [id, `${item.name} · ${item.minutes} min`]);
  const pick = picker('Activity', options);
  const explanation = element('p', '', 'game-meta');
  const add = button('Do activity', () => submit({ type: 'activity', id: pick.select.value, venue: 'school' }));
  const sync = () => {
    const reason = life.trainingAvailability[pick.select.value];
    explanation.textContent = reason ?? '';
    add.disabled = Boolean(reason);
  };
  pick.select.addEventListener('change', sync);
  sync();
  activities.append(pick.field, explanation, add);
  const routines = section('Weekly routine', 'Schedule one automatic activity for each day. Free venues are used for recurring workouts.');
  for (const [index, day] of DAY_NAMES.entries()) {
    const choice = picker(day, [['none', 'No automatic activity'], ...Object.entries(ACTIVITIES)
      .filter(([id]) => !['date', 'rehab'].includes(id)).map(([id, item]) => [id, item.name])], life.routine[index] ?? 'none');
    choice.select.addEventListener('change', () => submit({ type: 'routine', value: index, id: choice.select.value }));
    routines.append(choice.field);
  }
  const health = section('Lifestyle habits', 'Habits continue automatically and affect recovery each night.');
  for (const [id, values] of Object.entries(HABITS)) {
    const choice = picker(pretty(id), values.map((value, index) => [index, value]), life.habits[id]);
    choice.select.addEventListener('change', () => submit({ type: 'habit', id, value: Number(choice.select.value) }));
    health.append(choice.field);
  }
  const identity = section('Personal profile', `Age ${life.age} · Birthday ${life.birth} · ${life.background} · ${life.personality} · Jersey #${life.jersey}`);
  identity.append(element('p', `Goal: ${life.goal}${life.goalMet ? ' · Achieved' : ''}`), cards(Object.entries(life.traits).map(([label, value]) => [pretty(label), value])));
  const preferences = section('Management style', 'Choose how much day-to-day planning you see. Your attributes, competition, and recruiting rules stay the same.');
  const style = picker('Management style', Object.entries(MANAGEMENT), life.management ?? 'balanced');
  const apply = button(life.management ? 'Apply preference' : 'Enable updated routines', () =>
    submit({ type: 'management', id: style.select.value }));
  preferences.append(style.field, apply);
  if (!life.story) preferences.append(button('Enable story events', () => submit({ type: 'enable-story', id: 'on' })));
  if (mode === 'daily') return [view, activities, ...(life.management === 'full' ? [routines] : [])];
  if (mode === 'wellness') return [health, identity];
  return [preferences, routines];
}

function timingDrill(career, submit, parent, venue, id) {
  const { life } = career;
  const group = element('div', undefined, 'life-drill');
  const three = id === 'catch-shoot';
  const info = element('p', `Release three ${three ? 'catch-and-shoot jumpers' : 'free throws'} inside the gold window.`);
  const track = element('div', undefined, 'timing-track');
  const target = element('i');
  const marker = element('b');
  track.setAttribute('aria-hidden', 'true');
  track.append(target, marker);
  const width = Math.max(5, Math.min(21, 10 + (career.player.attributes[three ? 'threePoint' : 'freeThrow'] - 55) * .16 + (life.energy - 55) * .08));
  target.style.width = `${width}%`;
  let start = 0;
  let position = 0;
  let attempts = 0;
  let total = 0;
  let live = false;
  const interval = three ? 1300 : 1750;
  const animate = (time) => {
    if (!live || !group.isConnected) return;
    const cycle = ((time - start) % interval) / interval;
    position = cycle <= .5 ? cycle * 200 : (1 - cycle) * 200;
    marker.style.left = `${position}%`;
    requestAnimationFrame(animate);
  };
  const release = button(three ? 'Begin shooting drill' : 'Begin free throws', () => {
    if (!live) {
      live = true;
      start = performance.now();
      release.textContent = 'Release shot';
      requestAnimationFrame(animate);
      return;
    }
    const error = Math.abs(60 - position);
    const rating = Math.max(0, Math.round(100 - error * (45 / width)));
    total += rating;
    attempts++;
    info.textContent = `Shot ${attempts} of 3 · ${error <= width / 2 ? 'In the window' : 'Outside the window'}`;
    if (attempts === 3) {
      live = false;
      release.disabled = true;
      submit({ type: 'drill', id, venue, value: Math.round(total / 3) });
    }
  });
  group.append(info, track, release);
  parent.replaceChildren(group);
  release.focus();
}

function development(career, submit) {
  const { life } = career;
  const main = section('Development center', 'Workouts earn gradual attribute progress. Skill ceilings, facilities, fatigue, and effort affect each session.');
  const options = Object.entries(ACTIVITIES).filter(([, item]) => item.skill)
    .map(([id, item]) => [id, `${item.category} · ${item.name}`]);
  const action = picker('Workout', options);
  const venue = picker('Training environment', Object.entries(ENVIRONMENTS).map(([id, option]) =>
    [id, `${option.name} · ${option.cost ? cash(option.cost) : 'Free'}`]));
  const hint = element('p', '', 'game-meta');
  const drills = element('div');
  const simulate = button('Simulate workout', () => submit({ type: 'activity', id: action.select.value, venue: venue.select.value }));
  const interactive = button('Play interactive drill', () => {
    if (action.select.value !== 'film') timingDrill(career, submit, drills, venue.select.value, action.select.value);
    else drills.replaceChildren(element('p', life.clinic.prompt),
      buttons(life.clinic.answers.map((answer, index) => [answer, { type: 'drill', id: 'film', value: index, venue: venue.select.value }]), submit));
  });
  function sync() {
    const selected = action.select.value;
    const workout = ACTIVITIES[selected];
    const setting = ENVIRONMENTS[venue.select.value];
    const reason = life.trainingAvailability[selected] ?? (life.cash < setting.cost ? 'This venue is outside your budget.' : null);
    hint.textContent = reason ?? `${workout.minutes} min · ${workout.energy} energy · ${ATTRIBUTE_LABELS[workout.skill]}`;
    simulate.disabled = Boolean(reason);
    interactive.hidden = !['free-throws', 'catch-shoot', 'film'].includes(selected);
    interactive.disabled = Boolean(reason);
    drills.replaceChildren();
  }
  for (const field of [action, venue]) field.select.addEventListener('change', sync);
  sync();
  const focus = picker('Weekly skill priority', [['none', 'No automatic workouts'], ...options], life.priority ?? 'none');
  const selectFocus = button('Save training priority', () => submit({ type: 'priority', id: focus.select.value }));
  main.append(focus.field, selectFocus, element('p', 'The priority runs on open Wednesdays and Saturdays. A specific daily routine takes precedence.', 'game-meta'),
    action.field, venue.field, hint, simulate, interactive, drills);
  return [
    main,
    ...(life.drillBests ? [tablePanel('Personal bests', ['Drill', 'Score'], Object.entries(life.drillBests)
      .map(([id, score]) => [ACTIVITIES[id].name, `${score}/100`]))] : []),
    tablePanel('Development progress', ['Attribute', 'Rating', 'Ceiling', 'Progress'], Object.entries(career.player.attributes)
      .map(([key, value]) => [ATTRIBUTE_LABELS[key], value, career.player.ceilings[key], `${life.progress[key] ?? 0}/100`])),
    section('Signature skills', life.signatures.length ? life.signatures.map(({ name }) => name).join(' · ') :
      'Signature skills require repeated practice and qualifying varsity performances.'),
    tablePanel('Recent activities', ['Date', 'Activity', 'Result'], life.events.map(({ date, title, detail }) => [date, title, detail])),
  ];
}

const contactChoices = {
  family: [['ask-advice', 'Ask for advice'], ['share-news', 'Share an update']],
  friend: [['make-plans', 'Make plans'], ['check-in', 'Check in']],
  coach: [['feedback', 'Request coach feedback'], ['role-talk', 'Discuss playing time']],
  teammate: [['practice-plan', 'Ask to train together'], ['team-check', 'Talk about the locker room']],
  teacher: [['study-plan', 'Ask for a study plan'], ['check-grades', 'Check grades']],
  recruiter: [['scouting-feedback', 'Ask about scouting interest']],
};

export function phone(career, submit, category) {
  const { life } = career;
  const list = section('Contacts and conversations', 'Follow up with people who know your career. Messages can affect trust and relationships.');
  for (const [id, contact] of Object.entries(life.contacts)) {
    const row = element('details');
    row.append(element('summary', `${contact.name} · ${contact.role} · Bond ${contact.bond}`),
      element('p', contact.priority, 'game-meta'),
      buttons((contactChoices[id] ?? []).map(([value, label]) => [label, { type: 'message', id, value }]), submit));
    if (career.naturalPlay && id === 'coach' && life.aauInquiry?.year !== life.year) {
      row.append(button('Ask about AAU tryouts', () => submit({ type: 'message', id, value: 'ask-aau' })));
    }
    for (const event of contact.memory.slice(-2)) row.append(element('p', event.text));
    list.append(row);
  }
  if (life.recruiterAvailable && !life.contacts.recruiter) list.append(button('Contact an interested recruiter', () =>
    submit({ type: 'message', id: 'recruiter', value: 'scouting-feedback' })));
  if (life.romance) list.append(element('p', `Optional relationship · ${life.connection}`), buttons([
    ['Ask them out', { type: 'relationship', id: 'ask' }, life.connection !== 'Friends' || life.contacts.friend.bond < 70],
    ['End relationship', { type: 'relationship', id: 'end' }, life.connection !== 'Dating'],
    ['Turn off dating storylines', { type: 'relationship', id: 'disable' }],
  ], submit));
  const social = section('Courtside feed', `${life.followers} followers · Public reputation ${career.status.reputation}/100`);
  social.append(buttons([
    ['Credit teammates', { type: 'post', id: 'team-post' }],
    ['Share today’s training', { type: 'post', id: 'training-post' }],
    ['Post a recent highlight', { type: 'post', id: 'highlight-post' }],
  ], submit));
  for (const post of life.posts.slice(-5).reverse()) social.append(element('p', `${post.date} · ${post.text} · ${post.reactions} reactions`));
  const money = section('Simulated finances', `${cash(life.cash)} available · ${cash(life.savings)} saved · Weekly allowance ${cash(life.allowance)}`);
  money.append(buttons([
    ['Save $5', { type: 'finance', id: 'save', value: 5 }, life.cash < 5],
    ['Withdraw $5', { type: 'finance', id: 'withdraw', value: 5 }, life.savings < 5],
    ...Object.entries(EQUIPMENT).map(([id, item]) => [
      `${life.owned.includes(id) ? 'Equip' : `Get for ${cash(item.cost)}`} · ${item.name}`,
      { type: 'gear', id }, life.gear === id || (!life.owned.includes(id) && life.cash < item.cost),
    ]),
  ], submit));
  money.append(element('p', `Equipped: ${EQUIPMENT[life.gear].name} · Cosmetic only`, 'game-meta'));
  if (category === 'relationships') return [list];
  if (category === 'finances') return [money, tablePanel('Recent transactions', ['Date', 'Transaction', 'Amount'],
    life.finance.map(({ date, detail, amount }) => [date, detail, `${amount >= 0 ? '+' : '−'}${cash(Math.abs(amount))}`]))];
  return [
    list, tablePanel('Inbox', ['Date', 'From', 'Message'], life.messages.map(({ date, sender, text }) => [date, sender, text])),
    social, money, tablePanel('Recent transactions', ['Date', 'Transaction', 'Amount'], life.finance.map(({ date, detail, amount }) =>
      [date, detail, `${amount >= 0 ? '+' : '−'}${cash(Math.abs(amount))}`])),
    ...(Object.values(life.rivals).some((count) => count >= 2) ? [tablePanel('Rivalry watch', ['Opponent', 'Close meetings'],
      Object.entries(life.rivals).filter(([, count]) => count >= 2))] : []),
  ];
}

export function lifePanels(current, career, submit) {
  if (['daily', 'wellness', 'preferences'].includes(current)) return daily(career, submit, current);
  if (['relationships', 'finances'].includes(current)) return phone(career, submit, current);
  if (current === 'development') return development(career, submit);
  if (current === 'phone') return phone(career, submit);
  return null;
}
