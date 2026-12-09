import { clamp, weighted } from './random.js';

const twoPoint = (stats) => stats.fieldGoalsMade - stats.threesMade;

function freeThrows(shooter, count, random, oneAndOne = false) {
  const accuracy = clamp(0.39 + shooter.player.attributes.freeThrow * 0.005, 0.45, 0.91);
  let lastMade;
  for (let attempt = 0; attempt < count; attempt++) {
    shooter.stats.freeThrowsAttempted++;
    lastMade = random() < accuracy;
    if (lastMade) {
      shooter.stats.freeThrowsMade++;
      shooter.stats.points++;
    } else if (oneAndOne && attempt === 0) {
      return false;
    }
  }
  return lastMade;
}

function rebound(attack, defense, random) {
  const strength = ({ player: { attributes }, fatigue }) =>
    attributes.rebounding * 0.7 + attributes.strength * 0.15 + attributes.vertical * 0.15 - fatigue * 0.25;
  const average = (side) => side.lineup.reduce((sum, player) => sum + strength(player), 0) / side.lineup.length;
  const offensive = random() < clamp(0.25 + (average(attack) - average(defense)) * 0.009, 0.12, 0.42);
  const player = weighted(random, (offensive ? attack : defense).lineup, strength);
  player.stats[offensive ? 'offensiveRebounds' : 'defensiveRebounds']++;
  return offensive;
}

function shotType(attack, shooter, random) {
  const { attributes } = shooter.player;
  const { style } = attack.team;
  return weighted(random, [
    { type: 'finishing', weight: 47 + (attributes.finishing - 70) * 0.8 + (style === 'inside' || style === 'transition' ? 10 : 0) },
    { type: 'midrange', weight: 22 + (attributes.midrange - 70) * 0.4 },
    { type: 'threePoint', weight: 38 + (attributes.threePoint - 70) * 0.95 + (style === 'perimeter' ? 13 : 0) },
  ], ({ weight }) => Math.max(6, weight)).type;
}

function action(attack, defense, rules, period, random) {
  const shooter = weighted(random, attack.lineup, ({ player, fatigue }) =>
    Math.max(10, (player.overall - 43) ** 2 / 15 + player.attributes.handling * 0.4 - fatigue * 0.5));
  const defender = defense.lineup[attack.lineup.indexOf(shooter)];
  const a = shooter.player.attributes;
  const d = defender.player.attributes;
  const execution = (attack.team.coaching - defense.team.coaching) * 0.0009 +
    (attack.team.chemistry - defense.team.chemistry) * 0.0008 + (attack.home ? 0.012 : 0);
  const turnover = clamp(0.138 + (d.perimeterDefense - (a.handling + a.passing + a.iq) / 3) * 0.0023 +
    shooter.fatigue * 0.0012 - execution * 0.4, 0.06, 0.29);
  if (random() < turnover) {
    shooter.stats.turnovers++;
    if (random() < 0.59) defender.stats.steals++;
    return false;
  }

  const type = shotType(attack, shooter, random);
  const three = type === 'threePoint';
  const atRim = type === 'finishing';
  const shotDefense = atRim ? d.interiorDefense : d.perimeterDefense;
  const consistency = (100 - shooter.player.consistency) * 0.0018;
  const makeChance = clamp((three ? 0.355 : atRim ? 0.568 : 0.436) +
    (a[type] - 70) * (three ? 0.0040 : 0.0038) - (shotDefense - 70) * 0.0021 +
    (a.iq - 70) * 0.0009 + (shooter.player.confidence - 70) * 0.0006 +
    (shooter.player.chemistry - 70) * 0.0005 - shooter.fatigue * 0.0019 + defender.fatigue * 0.0012 +
    execution + attack.shootingForm + (rules.shotModifier ?? 0) + (random() - 0.5) * consistency, 0.17, 0.77);

  const shootingFoul = random() < clamp((atRim ? 0.13 : three ? 0.021 : 0.06) +
    (a.speed - d.speed) * 0.0007 + defender.fatigue * 0.0005, 0.012, 0.22);
  const commonFoul = !shootingFoul && random() < 0.065;
  if (shootingFoul || commonFoul) {
    defender.stats.fouls++;
    defense.periodFouls++;
  }

  if (commonFoul) {
    const threshold = period > rules.periods ? rules.overtimeBonusFouls ?? rules.bonusFouls : rules.bonusFouls;
    if (defense.periodFouls < threshold) return true;
    const oneAndOne = Boolean(rules.doubleBonusFouls && defense.periodFouls < rules.doubleBonusFouls);
    return !freeThrows(shooter, 2, random, oneAndOne) && rebound(attack, defense, random);
  }

  const blocked = !shootingFoul && random() < clamp((atRim ? 0.064 : three ? 0.01 : 0.031) +
    (shotDefense - 70) * 0.0016 + (d.vertical - a.vertical) * 0.0007, 0.004, 0.17);
  const made = !blocked && random() < makeChance;
  if (shootingFoul && !made) {
    return !freeThrows(shooter, three ? 3 : 2, random) && rebound(attack, defense, random);
  }

  shooter.stats.fieldGoalsAttempted++;
  if (three) shooter.stats.threesAttempted++;
  if (blocked) defender.stats.blocks++;
  if (!made) return rebound(attack, defense, random);

  shooter.stats.fieldGoalsMade++;
  if (three) shooter.stats.threesMade++;
  shooter.stats.points += three ? 3 : 2;
  const teammates = attack.lineup.filter((player) => player !== shooter);
  const passer = weighted(random, teammates, ({ player }) => player.attributes.passing ** 3);
  const assistChance = clamp((three ? 0.67 : 0.51) + (passer.player.attributes.passing - 70) * 0.005, 0.25, 0.85);
  if (random() < assistChance) passer.stats.assists++;
  return shootingFoul && !freeThrows(shooter, 1, random) && rebound(attack, defense, random);
}

export function playPossession(attack, defense, rules, period, random, refreshLineups) {
  while (action(attack, defense, rules, period, random)) {
    // Rebound and inbound continuations keep possession, but a foul-out takes effect immediately.
    refreshLineups();
  }
}

export function shootingPercentages(stats) {
  const percent = (made, attempts) => attempts ? Math.round(1000 * made / attempts) / 10 : null;
  return {
    fieldGoal: percent(stats.fieldGoalsMade, stats.fieldGoalsAttempted),
    twoPoint: percent(twoPoint(stats), stats.fieldGoalsAttempted - stats.threesAttempted),
    threePoint: percent(stats.threesMade, stats.threesAttempted),
    freeThrow: percent(stats.freeThrowsMade, stats.freeThrowsAttempted),
  };
}
