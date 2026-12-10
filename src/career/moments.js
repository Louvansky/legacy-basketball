import { readDefense } from '../simulation/tactics.js';

const OFFENSE = [
  ['shoot', 'Take the jumper', 'Use your better jump shot. Expect a contested, unassisted look.'],
  ['pass', 'Set up a teammate', 'Create a look for a teammate. Your passing and the receiver’s finishing still matter.'],
  ['drive', 'Drive to the rim', 'Attack the matchup with speed and finishing. This costs energy and risks a turnover.'],
  ['draw-foul', 'Seek contact', 'Lean into your strength to reach the line. Contact can disrupt the finish or cost the ball.'],
];
const DEFENSE = [
  ['pressure', 'Pressure the ball', 'Force the issue with perimeter defense. Higher steal pressure also raises fatigue and foul risk.'],
  ['contain', 'Stay disciplined', 'Contest under control to protect against fouls. You give up some turnover pressure.'],
  ['team-plan', 'Follow the team plan', 'Use your normal assignment and conserve energy for the next trip.'],
];
const REGULATION_MOMENTS = 4;

export function createMoments(playerId, teamId, extended = false) {
  const seen = new Set();
  const margins = [];
  let previousClock = -Infinity;
  return ({ attack, defense, clock, regulation, foulLimit }) => {
    const onOffense = attack.team.id === teamId;
    const side = onOffense ? attack : defense;
    const other = onOffense ? defense : attack;
    const margin = side.points - other.points;
    margins.push(margin);
    if (margins.length > 9) margins.shift();
    const swing = margin - margins[0];
    const index = side.lineup.findIndex(({ player }) => player.id === playerId);
    if (index < 0 || seen.size >= REGULATION_MOMENTS || clock - previousClock < 45) return;
    const user = side.lineup[index];
    const { stats } = user;
    const progress = clock / regulation;
    const foulRisk = !onOffense && stats.fouls >= foulLimit - 2;
    const cold = onOffense && stats.fieldGoalsAttempted >= 4 &&
      stats.fieldGoalsMade / stats.fieldGoalsAttempted <= 0.33;
    const matchup = other.lineup[index].player;
    const candidates = [
      ['clutch', 'Clutch possession', progress >= 0.90 && Math.abs(margin) <= 7],
      ['foul-trouble', 'Foul trouble', foulRisk && progress >= 0.26],
      ['cold', 'Shooting slump', cold && progress >= 0.33],
      ['swing', swing < 0 ? 'Stop the run' : 'Build on the run', progress >= 0.32 && Math.abs(swing) >= 8],
      ['opening', 'First-half assignment', progress >= 0.13 && !onOffense],
      ['adjustment', 'Second-half adjustment', progress >= 0.55 && onOffense],
      ['response', 'Protect or cut the lead', progress >= 0.77 && Math.abs(margin) >= 10],
    ];
    const defensivePlan = readDefense(attack, defense, user);
    if (extended && onOffense && defensivePlan === 'trap') candidates.unshift(['trap', 'They’re sending a second defender', progress >= .3]);
    if (extended) candidates.push(['early-read', onOffense ? 'Set the offense' : 'Guard the first action', progress >= .05]);
    const options = onOffense ? [...OFFENSE] : [...DEFENSE];
    if (extended && onOffense) {
      options.push(['screen', 'Call for a screen', 'Create space for a jumper. Switching defenses can take away the advantage.']);
      if (defensivePlan === 'zone') options.push(['skip-pass', 'Find the weak-side shooter', 'Move the ball across the zone.']);
      if (matchup.height > user.player.height + 3) options.push(['floater', 'Use a floater', 'Pull up before meeting the taller defender at the rim.']);
    } else if (extended) options.push(['help', 'Help at the rim', 'Protect the paint and risk leaving space for an outside shot.']);
    const current = candidates.find(([id, , active]) => active && !seen.has(id));
    if (!current || (progress < 0.88 && seen.size >= REGULATION_MOMENTS - 1)) return;
    seen.add(current[0]);
    previousClock = clock;
    return {
      kind: 'moment', playerId, title: current[1], side: onOffense ? 'Offense' : 'Defense',
      matchup: { name: matchup.name, position: matchup.primaryPosition, overall: matchup.overall,
        perimeterDefense: matchup.attributes.perimeterDefense, finishing: matchup.attributes.finishing },
      player: { ...stats, fatigue: Math.round(user.fatigue) },
      ...(extended && { control: {
        offense: onOffense, handling: user.player.attributes.handling, speed: user.player.attributes.speed, fatigue: user.fatigue,
        opponentSpeed: matchup.attributes.speed, midrange: user.player.attributes.midrange,
        threePoint: user.player.attributes.threePoint,
      }, defense: defensivePlan, instructions: defensivePlan === 'trap' ? 'Move the ball before the trap closes.' :
        defensivePlan === 'zone' ? 'Shift the zone before attacking the paint.' :
          defensivePlan === 'press' ? 'Use an early passing outlet against pressure.' : 'Read the matchup before committing.' }),
      options: options.map(([id, label, preview]) => ({ id, label, preview })),
    };
  };
}

export function watchMoments(playerId, teamId) {
  let next = 0;
  return ({ attack, defense, clock }) => {
    if (clock < next) return;
    next = clock + 110;
    const side = attack.team.id === teamId ? attack : defense;
    const user = side.players.find(({ player }) => player.id === playerId);
    const spot = side.lineup.indexOf(user);
    const opponent = (side === attack ? defense : attack).lineup[Math.max(spot, 0)].player;
    return {
      kind: 'moment', playerId, title: 'Watch live', side: side === attack ? 'Offense' : 'Defense',
      matchup: { name: opponent.name, position: opponent.primaryPosition, overall: opponent.overall,
        perimeterDefense: opponent.attributes.perimeterDefense, finishing: opponent.attributes.finishing },
      player: { ...user.stats, fatigue: Math.round(user.fatigue) },
      instructions: spot < 0 ? 'You are on the bench for this possession.' : 'The lineup is on the floor.',
      options: [{ id: 'watch', label: 'Watch the next sequence', preview: 'Continue live play without changing the team’s decisions.' }],
    };
  };
}
