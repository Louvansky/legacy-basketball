import { element, tablePanel } from './game-results.js';

const ATTRIBUTES = {
  finishing: 'Finishing', midrange: 'Midrange', threePoint: 'Three-point', freeThrow: 'Free throws',
  handling: 'Ball handling', passing: 'Passing', perimeterDefense: 'Perimeter defense',
  interiorDefense: 'Interior defense', rebounding: 'Rebounding', speed: 'Speed', strength: 'Strength',
  vertical: 'Vertical', stamina: 'Stamina', iq: 'Basketball IQ',
};

function profilePicker(team, side, selected) {
  const select = element('select');
  for (const player of team.roster) select.add(new Option(player.name, player.id));
  if (team.roster.some(({ id }) => id === selected)) select.value = selected;
  const label = element('label', `${side} player`);
  label.append(select);
  const profile = element('div');
  const group = element('div');
  group.append(label, profile);

  function showProfile() {
    const player = team.roster.find(({ id }) => id === select.value);
    const height = `${Math.floor(player.height / 12)}′${player.height % 12}″`;
    const attributes = element('dl', undefined, 'profile-attributes');
    for (const [key, label] of Object.entries(ATTRIBUTES)) {
      const pair = element('div');
      pair.append(element('dt', label), element('dd', player.attributes[key]));
      attributes.append(pair);
    }
    profile.replaceChildren(
      element('h3', player.name),
      element('p', `${player.overall} OVR · ${player.primaryPosition}/${player.secondaryPosition} · ${player.archetype}`, 'profile-meta'),
      element('p', `${player.role} · ${player.starter ? 'Starter' : 'Bench'}`, 'profile-meta'),
      element('p', `Age ${player.age} · ${height} · ${player.weight} lb · ${player.hometown}`, 'profile-meta'),
      attributes,
    );
  }
  select.addEventListener('change', showProfile);
  showProfile();
  return group;
}

export function renderPregame(container, away, home) {
  const previous = [...container.querySelectorAll('select')].map(({ value }) => value);
  const open = container.querySelector('details')?.open ?? false;
  const teams = [away, home];
  const section = tablePanel('Pregame comparison', ['Team', 'Offense', 'Defense', 'Pace', 'Coaching', 'Chemistry', 'Style'],
    teams.map((team, index) => [
      `${team.name} (${index === 0 ? 'away' : 'home'})`,
      team.offense, team.defense, team.pace, team.coaching, team.chemistry, team.style,
    ]));
  const details = element('details');
  details.open = open;
  const profiles = element('div', undefined, 'profile-grid');
  profiles.append(profilePicker(away, 'Away', previous[0]), profilePicker(home, 'Home', previous[1]));
  details.append(element('summary', 'Inspect player profiles'), profiles);
  section.append(details);
  container.replaceChildren(section);
}
