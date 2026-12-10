import { POSITIONS } from './player.js';
import { clamp } from './random.js';
import { emptyStats } from './stats.js';

export function makeSide(team, home, random) {
  const targets = new Map(team.rotation.map(({ playerId, minutes }) => [playerId, minutes * 60]));
  const starters = new Set(team.startingLineup);
  return {
    team, home, periodFouls: 0, points: 0, possessions: 0, nextChange: 0, context: '',
    shootingForm: (random() + random() - 1) * 0.065,
    players: team.roster.map((player) => ({
      player, stats: emptyStats(), fatigue: player.fatigue, target: targets.get(player.id),
      starter: starters.has(player.id), plusMinus: 0, played: false,
      form: (random() + random() - 1) * (0.09 + (100 - player.consistency) * 0.0012),
    })),
    lineup: [],
  };
}

function contextAt(clock, regulation, margin) {
  const timeLeft = regulation - clock;
  if (timeLeft <= 0) return 'closing';
  if (timeLeft < regulation * 0.17 && Math.abs(margin) >= (timeLeft < regulation * 0.07 ? 15 : 22)) return 'garbage';
  return timeLeft < regulation * 0.13 && Math.abs(margin) <= 10 ? 'closing' : 'normal';
}

export function updateLineup(side, clock, regulation, margin, foulLimit, force = false) {
  const context = contextAt(clock, regulation, margin);
  const eligible = side.players.filter(({ stats }) => stats.fouls < foulLimit);
  const canReplace = side.lineup.some(({ stats }) => stats.fouls >= foulLimit) && eligible.length >= 5;
  if (!force && !canReplace && context === side.context && clock < side.nextChange) return;

  if (eligible.length < 5) {
    const fouledOut = side.players.filter(({ stats }) => stats.fouls >= foulLimit);
    eligible.push(...fouledOut.sort((a, b) => a.stats.fouls - b.stats.fouls).slice(0, 5 - eligible.length));
    side.emergencyLineup = true;
  }

  function value(entry) {
    const { player, stats, target, fatigue, starter } = entry;
    if (clock === 0) return starter ? 60 : 0;
    const remaining = regulation - clock;
    const performance = clamp((stats.points * 0.55 + stats.assists * 0.65 +
      stats.offensiveRebounds + stats.steals + stats.blocks - 1.6 * stats.turnovers -
      0.6 * stats.fieldGoalsAttempted) / Math.max(3, stats.seconds / 90), -2, 4);
    const foulTrouble = stats.fouls >= foulLimit - (clock < regulation / 2 ? 2 : 1) && remaining > 150;
    const base = player.overall - fatigue * 0.58 + performance * 1.8 - (foulTrouble ? 14 : 0);
    if (context === 'closing') return base + (starter ? 7 : 0) + (player.attributes.iq - 65) * 0.14;
    if (context === 'garbage') return base * 0.25 + (starter ? -22 : 8) +
      (['development', 'reserve'].includes(player.role) ? 20 : 0);
    const hasMinutes = target > regulation * 0.035;
    const due = target * Math.min(1, (clock + 70) / regulation) - stats.seconds;
    return base * 0.55 + clamp(due / 7, -24, 30) + (hasMinutes ? 0 : -34);
  }

  const priorities = new Map(eligible.map((entry) => [entry, value(entry)]));
  const fit = ({ player }, position) => {
    if (player.primaryPosition === position) return 0;
    if (player.secondaryPosition === position) return -7;
    return -17 - 9 * Math.abs(POSITIONS.indexOf(player.primaryPosition) - POSITIONS.indexOf(position));
  };
  // Fill scarce positions first, so a flexible reserve does not strand the frontcourt.
  const order = [...POSITIONS].sort((a, b) => {
    const fits = (position) => eligible.filter((entry) => fit(entry, position) >= -7).length;
    return fits(a) - fits(b);
  });
  const chosen = new Map();
  for (const position of order) {
    const priority = (entry) => priorities.get(entry) + fit(entry, position) * (clock === 0 ? 10 : 1);
    const entry = eligible.reduce((best, candidate) => priority(candidate) > priority(best) ? candidate : best);
    chosen.set(position, entry);
    eligible.splice(eligible.indexOf(entry), 1);
  }
  side.lineup = POSITIONS.map((position) => chosen.get(position));
  side.context = context;
  side.nextChange = clock + (context === 'closing' ? 45 : 102 - side.team.depthPreference);
}

export function tick(side, seconds) {
  for (const entry of side.players) {
    if (side.lineup.includes(entry)) {
      entry.played = true;
      entry.stats.seconds += seconds;
      const durability = entry.player.physicalModel ? 1 + (70 - entry.player.durability) * .002 : 1;
      entry.fatigue += seconds * (1.24 - entry.player.attributes.stamina / 125) / 31 * durability;
    } else {
      entry.fatigue -= seconds / 53;
    }
    entry.fatigue = clamp(entry.fatigue, 0, 100);
  }
}
