import { clamp, seededRandom } from '../simulation/random.js';
import { simulateGame } from '../simulation/game.js';
import { overallRating } from '../simulation/player.js';
import { matchTeam, playerId, SCHOOLS } from './season.js';

export const summerStages = ['training', 'transfer', 'aau', 'camp', 'recruiting'];
const option = (id, label, preview, effect) => ({ id, label, preview, effect });

export function summerDecision(career, rank, recruiting) {
  const { school, status, player, summerIndex, year } = career;
  const stage = summerStages[summerIndex];
  if (stage === 'training') return {
    title: 'Summer development block', situation: 'Choose how to use your first offseason block.',
    options: [
      option('summer-skill', 'Train your jumper', 'Improve midrange and three-point shooting. Adds 10 fatigue.',
        () => { improve(player, 'midrange', 3); improve(player, 'threePoint', 2); status.fatigue += 10; return 'Midrange +3 and three-point +2 before caps. Fatigue increased.'; }),
      option('summer-rest', 'Recover and reset', 'Reduce fatigue and restore morale through a lighter summer block.',
        () => { status.fatigue -= 25; status.morale += 8; return 'Recovery and morale improved.'; }),
      option('summer-study', 'Take summer classes', 'Improve GPA and raise basketball IQ through film study.',
        () => { status.academics += 15; status.fatigue -= 8; improve(player, 'iq', 2); return 'Academic standing and basketball IQ improved.'; }),
    ],
  };
  if (stage === 'transfer') {
    const rating = overallRating(player.primaryPosition, player.attributes);
    const offers = career.schools.filter((team) => team.id !== school.id).map((team) => {
      const competitor = team.roster.find(({ id, primaryPosition }) =>
        team.startingLineup.includes(id) && primaryPosition === player.primaryPosition);
      const interest = rating + (player.potential - rating) * 0.23 + status.exposure * 0.12 +
        (team.state === school.state ? 5 : 0) - (team.prestige - 70) * 0.32 - (competitor.overall - 72) * 0.45;
      return { team, competitor, interest };
    }).filter(({ interest }) => interest >= 55).sort((a, b) => b.interest - a.interest).slice(0, 3);
    return {
      title: 'Summer transfer window',
      situation: 'Compare programs before rosters reset. A move resets coach trust and teammate chemistry. The summer window uses simplified eligibility rules.',
      options: [
        option('stay', `Stay at ${school.name}`, 'Keep your role, school relationships and familiarity.', () => { status.trust += 3; return 'Coach trust improved at your current school.'; }),
        ...offers.map(({ team, competitor }) => option(team.id, `Transfer to ${team.name}`,
          `${team.city}, ${team.state} · ${team.state === school.state ? 'Same state' : 'Out of state'} · Coaching ${team.coaching} · Prestige ${team.prestige} · Exposure ${team.exposure} · Position incumbent ${competitor.overall} OVR · Projected reserve battle`,
          () => {
            career.relationships[school.id] = { trust: status.trust, chemistry: status.chemistry };
            career.school = team;
            player.teamId = team.id;
            const previous = career.relationships[team.id];
            status.trust = previous ? Math.round((previous.trust + 48) / 2) : 49;
            status.chemistry = previous ? Math.round((previous.chemistry + 50) / 2) : 53;
            status.morale -= 4;
            return `Enrolled at ${team.name}. Coach trust and team chemistry reflect the new roster.`;
          })),
      ],
    };
  }
  if (stage === 'aau') {
    const paths = [
      ['regional', 'Regional independent', 60],
      ...(rank.rank <= 45 ? [['uaa', 'Under Armour Association', 70]] : []),
      ...(rank.rank <= 35 ? [['three-ssb', 'Adidas 3SSB', 74]] : []),
      ...(rank.rank <= 25 ? [['eybl', 'Nike EYBL', 78]] : []),
    ];
    return {
      title: 'Summer basketball tryouts', situation: 'Fictional clubs compete in modeled circuits. A tryout can lead to two showcase games.',
      options: [
        option('skip-aau', 'Skip summer competition', 'Rest instead of trying out. You give up live-game exposure.',
          () => { status.fatigue -= 12; career.aau.push({ year, circuit: 'Skipped', games: [] }); return 'Recovery gained. No AAU appearances.'; }),
        ...paths.map(([id, circuit, cutoff]) => option(id, `Try out · ${circuit}`,
          'Tryouts depend on rating, stamina and roster competition. A qualifying player plays two showcase games.',
          () => playSummer(career, rank, circuit, cutoff, id))),
      ],
    };
  }
  if (stage === 'camp') {
    const national = rank.rank <= 22 && status.exposure >= 25;
    return {
      title: national ? 'National prospect camp invitation' : 'Regional development camp invitation',
      situation: national ? 'Your simulated ranking and exposure earned an invitation.' :
        'You have a development invitation from the regional coaching network.',
      options: [
        option('attend-camp', 'Attend camp', 'Gain visibility and skill feedback. Camp uses up energy.',
          () => {
            status.fatigue += 14; status.exposure += national ? 10 : 4; improve(player, 'iq', 2);
            career.camps.push({ year, name: national ? 'National prospect camp' : 'Regional development camp', attended: true });
            return 'Camp added basketball IQ and exposure, at the cost of fatigue.';
          }),
        option('skip-camp', 'Decline and recover', 'Save energy for preseason instead of taking the exposure opportunity.',
          () => { status.fatigue -= 10; career.camps.push({ year, name: national ? 'National prospect camp' : 'Regional development camp', attended: false }); return 'Camp declined. Fatigue reduced.'; }),
      ],
    };
  }
  if (stage === 'recruiting') return {
    title: 'Recruiting and preseason',
    situation: 'Choose one recruiting or preparation activity before the school year starts. College programs are fictional.',
    options: [
      option('preseason', 'Focus on preseason', 'Build team chemistry and finish the summer without a visit.',
        () => { status.chemistry += 5; return 'Preseason workouts improved teammate chemistry.'; }),
      ...recruiting.filter(({ status }) => status === 'Evaluating' || status === 'Scholarship offer')
        .filter(({ relationship }) => !relationship).map((college) => option(college.id, `Visit ${college.name}`,
          'Build a relationship with the staff. The visit takes time away from recovery.',
          () => { career.visits.push(college.id); status.fatigue += 7; return `Visited ${college.name}. Recruiting relationship established.`; })),
    ],
  };
}

export function improve(player, attribute, value) {
  player.attributes[attribute] = clamp(player.attributes[attribute] + value, 25, 98);
}

function playSummer(career, rank, circuit, cutoff, id) {
  const { player, status, year, profile } = career;
  const random = seededRandom((profile.seed + year * 677 + cutoff) >>> 0);
  const score = rank.overall + player.attributes.stamina * 0.10 + (random() - 0.5) * 18 - status.fatigue * 0.14;
  status.fatigue += 6;
  if (score < cutoff) {
    career.aau.push({ year, circuit, result: 'Missed the roster cutoff', games: [] });
    return `Did not make the ${circuit} roster. Tryouts used energy.`;
  }
  const team = { ...matchTeam({ ...career, status: { ...status, academics: 100 } }),
    name: id === 'regional' ? 'Regional Flight' : 'Summit Select' };
  const games = SCHOOLS.slice(0, 2).map((opponent, index) => {
    const game = simulateGame(team, opponent, { level: 'highSchool', seed: (profile.seed + year * 961 + index * 37) >>> 0 });
    const line = game.home.players.find(({ id }) => id === playerId);
    return { score: game.home.points, opponent: opponent.name, allowed: game.away.points, line };
  });
  const points = games.reduce((sum, game) => sum + (game.line?.points ?? 0), 0);
  career.aau.push({ year, circuit, result: `Made ${team.name}`, games });
  status.fatigue += 15;
  status.exposure += 4 + Math.floor(points / 6) + (id === 'regional' ? 0 : 4);
  improve(player, 'iq', 1);
  return `Made ${team.name} and scored ${points} points across two showcase games. Exposure and fatigue increased.`;
}
