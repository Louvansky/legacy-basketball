import { element } from './game-results.js';

export function liveCourt(moment) {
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
  for (const row of moment.onCourt) {
    const marker = marks(row, row.offense ? 'court-player on-ball' : 'court-player defending', row.position);
    marker.title = `${row.name} · ${row.points} PTS · ${row.fouls} PF`;
    court.append(marker);
  }
  if (recent) {
    const shot = marks(recent, recent.made ? 'court-shot made' : 'court-shot missed', recent.made ? '✓' : '×');
    shot.title = recent.label;
    court.append(shot);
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
  return view;
}
