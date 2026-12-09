const LABELS = {
  superstar: ['Program superstar', 'National star', 'Superstar'],
  allStar: ['All-state caliber', 'All-conference caliber', 'All-star caliber'],
  primary: ['Primary scorer'], secondary: ['Secondary scorer'], defender: ['Defensive specialist'],
  playmaker: ['Playmaker'], sixth: ['Sixth man'], rotation: ['Rotation player'],
  development: ['Developmental prospect'], reserve: ['End-of-bench player'],
};

const USAGE = { superstar: 1.65, allStar: 1.43, primary: 1.55, secondary: 1.24, defender: 0.8,
  playmaker: 0.77, sixth: 1.15, rotation: 0.91, development: 0.78, reserve: 0.69 };

export function assignRoles(roster, startingLineup, level) {
  const levelIndex = ['highSchool', 'college', 'pro'].indexOf(level);
  const starters = roster.filter(({ id }) => startingLineup.includes(id)).sort((a, b) => b.overall - a.overall);
  const bench = roster.filter(({ id }) => !startingLineup.includes(id)).sort((a, b) => b.overall - a.overall);
  const scoring = ({ attributes: a }) => Math.max(a.finishing, a.midrange, a.threePoint) + a.handling * 0.35;
  const scorers = [...starters].sort((a, b) => scoring(b) - scoring(a));
  const defending = ({ attributes: a }) => Math.max(a.interiorDefense, a.perimeterDefense);
  const distributor = starters.reduce((best, player) =>
    player.attributes.passing > best.attributes.passing ? player : best);
  const defender = [...starters].sort((a, b) => defending(b) - defending(a))
    .find((player) => player !== distributor && !scorers.slice(0, 2).includes(player));

  return [...starters, ...bench].map((player, index) => {
    const { attributes: a, overall } = player;
    let role = 'rotation';
    if (index < 5) {
      if (overall >= 85) role = 'superstar';
      else if (overall >= 80) role = 'allStar';
      else if (player === scorers[0]) role = 'primary';
      else if (player === distributor) role = 'playmaker';
      else if (player === scorers[1]) role = 'secondary';
      else if (player === defender) role = 'defender';
    } else if (index === 5) role = 'sixth';
    else if (index === 9) role = 'reserve';
    else if (index === 8 && (level !== 'pro' || player.age <= 25)) role = 'development';

    const floorGeneral = player.archetype === 'Floor general' || role === 'playmaker';
    const spacer = ['Three-and-D wing', 'Stretch big'].includes(player.archetype) || a.threePoint >= 82;
    const rimProtector = player.archetype === 'Rim protector';
    const responsibilities = {
      usage: USAGE[role] * (floorGeneral && !['primary', 'superstar', 'allStar'].includes(role) ? 0.82 : 1),
      creation: (floorGeneral ? 1.65 : 1) * (player.primaryPosition === 'PG' ? 1.25 : 1),
      spacing: spacer ? 1.4 : 1,
      helpDefense: rimProtector ? 1.45 : 1,
    };
    return { ...player, role, roleLabel: LABELS[role][levelIndex] ?? LABELS[role][0], responsibilities };
  });
}
