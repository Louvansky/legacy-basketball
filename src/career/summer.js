import { archetypesFor, buildRatings, schoolProjection } from '../../public/js/player-build.js';
import { clamp, seededRandom } from '../simulation/random.js';
import { simulateGame } from '../simulation/game.js';
import { overallRating } from '../simulation/player.js';
import { payTravel, travelCost } from './life/index.js';
import { matchTeam, playerId, SCHOOLS } from './season.js';

export const summerStages = ['training', 'transfer', 'aau', 'camp', 'recruiting'];
const option = (id, label, preview, effect) => ({ id, label, preview, effect });

export function summerDecision(career, rank, recruiting) {
  const { school, status, player, summerIndex, year } = career;
  const stages = career.expanded ? ['training', 'position', ...summerStages.slice(1)] : summerStages;
  const stage = stages[summerIndex];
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
  if (stage === 'position') return {
    title: 'Review your position and archetype',
    situation: `After summer development you are ${player.height} inches tall. A shift changes your matchups and varsity role.`,
    options: [
      option('keep-role', `Keep your ${player.primaryPosition} role`, 'Retain your current archetype and varsity assignment.',
        () => 'Kept your primary position and archetype.'),
      ...archetypesFor(player.secondaryPosition).slice(0, 3).map((name, index) =>
        option(['change-role', 'change-role-b', 'change-role-c'][index], `Switch to ${player.secondaryPosition} · ${name}`,
          'Swap your positions and adjust ceilings for a new primary archetype. Existing skills are retained within their new ceilings.',
          () => {
            const before = player.primaryPosition;
            player.primaryPosition = player.secondaryPosition;
            player.secondaryPosition = before;
            player.secondaryArchetype = archetypesFor(before).includes(player.archetype) && player.archetype !== name ? player.archetype : '';
            player.archetype = name;
            Object.assign(player.build, { position: player.primaryPosition, secondaryPosition: before,
              archetype: name, secondaryArchetype: player.secondaryArchetype });
            player.ceilings = buildRatings(player.build).ceilings;
            return `Now listed as a ${player.primaryPosition} with a ${name} role.`;
          })),
    ],
  };
  if (stage === 'transfer') {
    const rating = overallRating(player.primaryPosition, player.attributes);
    const offers = career.schools.filter((team) => team.id !== school.id).map((team) => {
      const competitor = team.roster.find(({ id, primaryPosition }) =>
        team.startingLineup.includes(id) && primaryPosition === player.primaryPosition);
      const interest = rating + (player.potential - rating) * 0.23 + status.exposure * 0.12 +
        (team.state === school.state ? 5 : 0) - (team.prestige - 70) * 0.32 - (competitor.overall - 72) * 0.45;
      const evidence = career.evidence;
      const adjusted = career.expanded ? interest + rank.evaluation.tools * .055 + rank.evaluation.scoring * .21 +
        (team.county && school.county === team.county ? 5 : 0) + (status.academics < 50 ? -18 : 0) -
        (team.track === 'National prep' && school.track !== 'National prep' ? 13 : 0) +
        (evidence.showcases >= 2 ? 3 : 0) : interest;
      return { team, competitor, interest: adjusted };
    }).filter(({ interest }) => interest >= 55).sort((a, b) => b.interest - a.interest).slice(0, 3);
    const localTargets = career.expanded ? career.schools.filter((team) =>
      team.id !== school.id && team.state === school.state &&
      (team.county === school.county || team.region === school.region) &&
      !offers.some(({ team: target }) => target.id === team.id))
      .sort((a, b) => Math.abs(a.prestige - school.prestige - 8) - Math.abs(b.prestige - school.prestige - 8)).slice(0, 2) : [];
    const transfer = (team) => {
      career.relationships[school.id] = { trust: status.trust, chemistry: status.chemistry };
      career.school = team;
      player.teamId = team.id;
      const previous = career.relationships[team.id];
      status.trust = previous ? Math.round((previous.trust + 48) / 2) : 49;
      status.chemistry = previous ? Math.round((previous.chemistry + 50) / 2) : 53;
      status.morale -= 4;
      return `Enrolled at ${team.name}. Coach trust and team chemistry reflect the new roster.`;
    };
    const comparison = (team, competitor) => {
      if (!career.expanded) return `${team.city}, ${team.state} · ${team.state === school.state ? 'Same state' : 'Out of state'} · Coaching ${team.coaching} · Prestige ${team.prestige} · Exposure ${team.exposure} · Position incumbent ${competitor.overall} OVR · Projected reserve battle`;
      const projection = schoolProjection(player.build, team);
      const plan = matchTeam({ ...career, school: team, status: { ...status, trust: 49 } });
      const minutes = Math.round(plan.rotation.find(({ playerId: id }) => id === playerId)?.minutes ?? 0);
      const geography = team.city.toLowerCase() === player.build.city.toLowerCase() && team.state === player.build.state ?
        'Hometown' : team.state === player.build.state ? 'Same home state' : 'Out of home state';
      return `${team.city}, ${team.state} · ${geography} · ${projection.role}, ${minutes} target min · Incumbent ${competitor.overall} OVR · Coaching ${team.coaching} · Development ${team.development} · Schedule ${team.scheduleStrength} · National exposure ${team.exposure} · Prestige ${team.prestige}`;
    };
    return {
      title: 'Summer transfer window',
      situation: 'Compare programs before rosters reset. A move resets coach trust and teammate chemistry. The summer window uses simplified eligibility rules.',
      options: [
        option('stay', `Stay at ${school.name}`, 'Keep your role, school relationships and familiarity.', () => { status.trust += 3; return 'Coach trust improved at your current school.'; }),
        ...offers.map(({ team, competitor }) => option(team.id, `Transfer to ${team.name}`,
          comparison(team, competitor), () => transfer(team))),
        ...localTargets.map((team, index) => option(index ? 'pursue-second' : 'pursue-first', `Pursue ${team.name}`,
          `Request an evaluation at a nearby school. Coaching ${team.coaching} · exposure ${team.exposure}. An unsuccessful evaluation costs time.`,
          () => {
            const random = seededRandom(career.profile.seed ^ (year + 1) * 3719 ^ team.prestige);
            const accepted = status.academics >= 50 && rating + status.exposure * .2 + (random() - .5) * 17 >
              team.depth * .82 + 8;
            if (accepted) return transfer(team);
            status.fatigue += 5;
            status.morale -= 3;
            return `${team.name} did not offer a roster spot. You remain at ${school.name}.`;
          })),
      ],
    };
  }
  if (stage === 'aau' && career.profile.worldPlay && career.grassroots?.stage === 'done') {
    return { title: 'Close the club season', situation: career.aau.at(-1)?.result ?? 'Your spring and summer club window has ended.',
      options: [option('aau-review', 'Continue to camps', 'Keep the club record separate and look ahead to camp.', () => 'The club record has been saved.')] };
  }
  if (stage === 'aau') {
    const paths = [
      ...(career.expanded ? [['local-aau', 'Newark Metro independent', 54]] : []),
      ['regional', 'Regional independent', 60],
      ...((career.expanded ? rank.rank !== null && rank.rank <= 130 : rank.rank <= 45) ? [['uaa', 'Under Armour Association', 70]] : []),
      ...((career.expanded ? rank.rank !== null && rank.rank <= 88 : rank.rank <= 35) ? [['three-ssb', 'Adidas 3SSB', 74]] : []),
      ...((career.expanded ? rank.rank !== null && rank.rank <= 55 : rank.rank <= 25) ? [['eybl', 'Nike EYBL', 78]] : []),
    ];
    return {
      title: 'Summer basketball tryouts', situation: 'Fictional clubs compete in modeled circuits. A tryout can lead to two showcase games.',
      options: [
        option('skip-aau', 'Skip summer competition', 'Rest instead of trying out. You give up live-game exposure.',
          () => { status.fatigue -= 12; career.aau.push({ year, circuit: 'Skipped', games: [] }); return 'Recovery gained. No AAU appearances.'; }),
        ...paths.flatMap(([id, circuit, cutoff]) => {
          const cost = travelCost(career, cutoff <= 60 ? 8 : 20);
          if (cost > (career.life?.cash ?? 0)) return [];
          return [option(id, `Try out · ${circuit}`,
            `Tryouts depend on rating, readiness and roster competition. A qualifying player plays two showcase games.${cost ? ` Travel costs $${cost}.` : ''}`,
            () => {
              payTravel(career, 'AAU tryout transportation', cost);
              return playSummer(career, rank, circuit, cutoff, id);
            })];
        }),
      ],
    };
  }
  if (stage === 'camp') {
    const national = rank.rank != null && rank.rank <= (career.expanded ? 75 : 22) && status.exposure >= 25;
    const name = career.expanded ? national ? (year % 2 ? 'NBPA Top 100 Camp' : 'Nike Elite 100') :
      rank.evaluation.visibility >= 25 ? 'College elite camp' : 'Local exposure camp' :
      national ? 'National prospect camp' : 'Regional development camp';
    const cost = travelCost(career, national ? 22 : 8);
    const affordable = cost <= (career.life?.cash ?? 0);
    return {
      title: career.expanded ? `${name} invitation` : national ? 'National prospect camp invitation' : 'Regional development camp invitation',
      situation: national ? 'Your simulated ranking and exposure earned an invitation.' :
        'You have a development invitation from the regional coaching network.',
      options: [
        ...(affordable ? [option('attend-camp', 'Attend camp',
          `Gain visibility and skill feedback. Camp uses up energy.${cost ? ` Travel costs $${cost}.` : ''}`,
          () => {
            payTravel(career, 'Camp transportation', cost);
            status.fatigue += 14; status.exposure += national ? 10 : 4; improve(player, 'iq', 2);
            career.camps.push({ year, name, type: 'Development camp', attended: true });
            return 'Camp added basketball IQ and exposure, at the cost of fatigue.';
          })] : [option('local-clinic', 'Choose the local clinic', 'Use a free local session for development with less national exposure.', () => {
            improve(player, 'iq', 1); status.fatigue += 5;
            career.camps.push({ year, name: 'Local development clinic', type: 'Development camp', attended: true });
            return 'Worked on team reads at a free local clinic.';
          })]),
        option('skip-camp', 'Decline and recover', 'Save energy for preseason instead of taking the exposure opportunity.',
          () => { status.fatigue -= 10; career.camps.push({ year, name, type: 'Development camp', attended: false }); return 'Camp declined. Fatigue reduced.'; }),
      ],
    };
  }
  if (stage === 'recruiting') return {
    title: 'Recruiting and preseason',
    situation: career.expanded ? 'Choose one recruiting or preparation activity. Evaluations and offers use simulated roster needs and eligibility.' :
      'Choose one recruiting or preparation activity before the school year starts. College programs are fictional.',
    options: [
      option('preseason', 'Focus on preseason', 'Build team chemistry and finish the summer without a visit.',
        () => { status.chemistry += 5; return 'Preseason workouts improved teammate chemistry.'; }),
      ...recruiting.filter(({ status, selectable }) => status === 'Evaluating' || status === 'Scholarship offer' || selectable)
        .filter(({ relationship }) => !relationship).map((college) => option(college.id, `Visit ${college.name}`,
          'Build a relationship with the staff. The visit takes time away from recovery.',
          () => { career.visits.push(college.id); status.fatigue += 7; return `Visited ${college.name}. Recruiting relationship established.`; })),
    ],
  };
}

export function improve(player, attribute, value) {
  player.attributes[attribute] = clamp(player.attributes[attribute] + value, 25, player.ceilings?.[attribute] ?? 98);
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
  const opponents = career.expanded ? [...career.schools].filter(({ id }) => id !== career.school.id)
    .sort((a, b) => Math.abs(a.prestige - cutoff - 5) - Math.abs(b.prestige - cutoff - 5)).slice(0, 2)
    .map((school, index) => ({ ...school, name: ['East Select', 'Atlantic Flight'][index] })) : SCHOOLS.slice(0, 2);
  const games = opponents.map((opponent, index) => {
    const game = simulateGame(team, opponent, { level: 'highSchool', seed: (profile.seed + year * 961 + index * 37) >>> 0 });
    const line = game.home.players.find(({ id }) => id === playerId);
    return { score: game.home.points, opponent: opponent.name, allowed: game.away.points, line };
  });
  const points = games.reduce((sum, game) => sum + (game.line?.points ?? 0), 0);
  career.aau.push({ year, circuit, result: `Made ${team.name}`, games });
  if (career.expanded) for (const game of games) {
    if (!game.line?.seconds) continue;
    career.evidence.summerGames++;
    career.evidence.summerProduction += game.line.points + game.line.assists * 1.5 + game.line.steals;
    // Summer evidence receives its own score instead of inflating varsity season averages.
  }
  status.fatigue += 15;
  status.exposure += 4 + Math.floor(points / 6) + (id === 'regional' ? 0 : 4);
  improve(player, 'iq', 1);
  return `Made ${team.name} and scored ${points} points across two showcase games. Exposure and fatigue increased.`;
}
