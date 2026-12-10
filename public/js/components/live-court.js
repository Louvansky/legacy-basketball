import { element } from './game-results.js';

import { MAX_STEPS, MOVES, courtRead, startControl, stepControl } from './possession-controls.js';

export function liveCourt(moment, submit) {
  const view = element('section', undefined, 'live-game');
  const court = element('div', undefined, 'live-court');
  court.setAttribute('aria-label', 'Half-court lineup and last simulated shot');
  const recent = moment.plays?.flatMap(({ actions }) => actions ?? []).filter(({ kind }) => kind === 'shot').at(-1);
  const marks = (row, name, label) => {
    const marker = element('span', label, name);
    marker.style.setProperty('--x', row.x + '%');
    marker.style.setProperty('--y', row.y + '%');
    return marker;
  };
  const markers = new Map();
  for (const row of moment.onCourt) {
    const marker = marks(row, row.offense ? 'court-player on-ball' : 'court-player defending', row.position);
    marker.title = `${row.name} · ${row.points} PTS · ${row.fouls} PF`;
    markers.set(row.id, marker);
    court.append(marker);
  }
  if (recent) {
    const shot = marks(recent, recent.made ? 'court-shot made' : 'court-shot missed', recent.made ? '✓' : '×');
    shot.title = recent.label;
    court.append(shot, shotTrail(recent));
  }
  const notes = element('div', undefined, 'court-notes');
  notes.append(element('p', `Possession · ${moment.possession}`, 'status'));
  if (moment.instructions) notes.append(element('p', moment.instructions));
  if (recent) notes.append(element('p', `Last recorded shot: ${recent.label}`, 'game-meta'));
  const lineups = element('details');
  lineups.append(element('summary', 'Lineups and condition'));
  const names = element('ul');
  for (const row of moment.onCourt) names.append(element('li',
    `${row.name} · ${row.position} · ${row.points} PTS · ${row.fouls} PF · ${row.fatigue} fatigue`));
  lineups.append(names);
  notes.append(lineups);
  view.append(court, notes);
  if (moment.control) view.append(playPossession(court, markers, moment, submit));
  return view;
}

function playPossession(court, markers, moment, submit) {
  const controls = element('div', undefined, 'court-controls');
  const start = element('button', 'Take control', 'button');
  controls.append(start);
  start.addEventListener('click', () => {
    const control = moment.control;
    const enabled = moment.options.filter(({ id }) => Object.hasOwn(MOVES, id));
    let state = startControl(moment, moment.onCourt);
    let steps = '';
    let direction = '0';
    let finishing = false;
    controls.replaceChildren();
    const info = element('p', control.offense ?
      'Move with arrows or touch. Press Space near the gold mark to shoot.' :
      'Stay with the ball handler. Press Space or Contest to challenge the shot.');
    const meter = element('progress', undefined, 'release-meter');
    const mark = element('span', undefined, 'release-mark');
    const wrap = element('div', undefined, 'release-track');
    meter.max = MAX_STEPS;
    meter.setAttribute('aria-label', 'Release timing');
    wrap.append(meter, mark);
    controls.append(info, wrap);
    const ball = element('span', undefined, 'court-ball');
    court.append(ball);
    markers.get(state.player.id).classList.add('controlled-player');
    const layout = element('div', undefined, 'court-inputs');
    const pad = element('div', undefined, 'court-pad');
    for (const [label, input] of [['↑', '7'], ['←', '5'], ['↓', '3'], ['→', '1']]) {
      const button = element('button', label, 'button');
      button.setAttribute('aria-label', 'Move ' + ({ '↑': 'up', '←': 'left', '↓': 'down', '→': 'right' })[label]);
      button.addEventListener('pointerdown', (event) => {
        controls.focus();
        direction = input;
        button.setPointerCapture(event.pointerId);
        tick(input);
      });
      for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        button.addEventListener(name, () => { direction = '0'; });
      }
      button.addEventListener('click', (event) => { if (!event.detail) tick(input); });
      pad.append(button);
    }
    const actions = element('div', undefined, 'court-actions');
    const resolve = (id) => {
      if (finishing) return;
      finishing = true;
      clearInterval(timer);
      for (const button of controls.querySelectorAll('button')) button.disabled = true;
      submit({ type: 'court', id, steps });
    };
    for (const { id } of enabled) {
      const button = element('button', MOVES[id], 'button');
      button.addEventListener('click', () => resolve(id));
      actions.append(button);
    }
    layout.append(pad, actions);
    controls.append(layout);
    const keys = { ArrowRight: '1', ArrowDown: '3', ArrowLeft: '5', ArrowUp: '7' };
    controls.tabIndex = 0;
    controls.focus();
    controls.addEventListener('keydown', (event) => {
      if (keys[event.key]) {
        event.preventDefault();
        direction = keys[event.key];
      } else if (event.code === 'Space' && event.target === controls) {
        event.preventDefault();
        resolve(control.offense ? 'shoot' : 'contain');
      }
    });
    controls.addEventListener('keyup', (event) => { if (keys[event.key]) direction = '0'; });
    function render() {
      for (const row of [state.player, state.opponent]) {
        markers.get(row.id).style.setProperty('--x', row.x + '%');
        markers.get(row.id).style.setProperty('--y', row.y + '%');
      }
      const carrier = control.offense ? state.player : state.opponent;
      ball.style.setProperty('--x', carrier.x + 2 + '%');
      ball.style.setProperty('--y', carrier.y - 2 + '%');
      meter.value = state.step;
      mark.style.left = courtRead(state, control).center / MAX_STEPS * 100 + '%';
    }
    function tick(input) {
      if (finishing) return;
      state = stepControl(state, input, control);
      steps += input;
      render();
      if (state.step >= MAX_STEPS) resolve(control.offense ? 'shoot' : 'contain');
    }
    const timer = setInterval(() => {
      if (!controls.isConnected) clearInterval(timer);
      else if (controls.contains(document.activeElement)) tick(direction);
      else direction = '0';
    }, 100);
    render();
  });
  return controls;
}

function shotTrail(shot) {
  const namespace = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(namespace, 'svg');
  svg.setAttribute('class', 'shot-trail');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(namespace, 'path');
  path.setAttribute('d', `M ${shot.x} ${shot.y} Q ${(shot.x + 50) / 2} ${shot.y - 18} ${shot.made ? 50 : 55} 94`);
  svg.append(path);
  return svg;
}
