import { readDefense } from './tactics.js';
import { clamp, weighted } from './random.js';

const twoPoint = (stats) => stats.fieldGoalsMade - stats.threesMade;

function creditPoints(attack, defense, shooter, points) {
  shooter.stats.points += points;
  attack.points += points;
  for (const entry of attack.lineup) entry.plusMinus += points;
  for (const entry of defense.lineup) entry.plusMinus -= points;
}

function freeThrows(attack, defense, shooter, count, random, oneAndOne = false) {
  const learned = shooter.player.signatures?.includes('clutch-line') ? .012 : 0;
  const accuracy = clamp(0.39 + shooter.player.attributes.freeThrow * 0.005 + learned, 0.45, 0.91);
  let lastMade;
  for (let attempt = 0; attempt < count; attempt++) {
    shooter.stats.freeThrowsAttempted++;
    lastMade = random() < accuracy;
    if (lastMade) {
      shooter.stats.freeThrowsMade++;
      creditPoints(attack, defense, shooter, 1);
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
  const player = weighted(random, (offensive ? attack : defense).lineup, (entry) =>
    Math.max(12, strength(entry) - 28) ** 2.2);
  player.stats[offensive ? 'offensiveRebounds' : 'defensiveRebounds']++;
  return offensive;
}

function shotType(attack, shooter, random) {
  const { attributes } = shooter.player;
  const { style } = attack.team;
  return weighted(random, [
    { type: 'finishing', weight: 47 + (attributes.finishing - 70) * 0.8 + (style === 'inside' || style === 'transition' ? 10 : 0) },
    { type: 'midrange', weight: 22 + (attributes.midrange - 70) * 0.4 },
    { type: 'threePoint', weight: (34 + (attributes.threePoint - 70) * 1.3) *
      shooter.player.responsibilities.spacing + (style === 'perimeter' ? 10 : 0) },
  ], ({ weight }) => Math.max(6, weight)).type;
}

function action(attack, defense, rules, period, random, choice, report) {
  const user = choice && attack.lineup.find(({ player }) => player.id === choice.playerId);
  const guarding = choice && defense.lineup.find(({ player }) => player.id === choice.playerId);
  const plan = choice?.action;
  const pass = user && ['pass', 'roll-pass', 'skip-pass'].includes(plan);
  const screen = user && plan === 'screen';
  const floater = user && plan === 'floater';
  const help = guarding && plan === 'help';
  const scheme = readDefense(attack, defense, user ?? attack.lineup.reduce((best, entry) => entry.stats.points > best.stats.points ? entry : best));
  const onBall = user && ['shoot', 'drive', 'draw-foul', 'screen', 'floater'].includes(plan);
  const drive = onBall && !['shoot', 'screen'].includes(plan);
  const forceContact = drive && choice.action === 'draw-foul';
  const aggressive = guarding && choice.action === 'pressure';
  const contain = guarding && choice.action === 'contain';
  if (drive) user.fatigue = clamp(user.fatigue + (forceContact ? 5 : 3), 0, 100);
  if (aggressive) guarding.fatigue = clamp(guarding.fatigue + 4, 0, 100);
  const shooter = onBall ? user : weighted(random, pass ? attack.lineup.filter((entry) => entry !== user) : attack.lineup, ({ player, fatigue }) => {
    const { handling, finishing, midrange, threePoint } = player.attributes;
    const creation = Math.max(finishing, midrange, threePoint) * 0.7 + handling * 0.3;
    return Math.max(8, creation - 35 - fatigue * 0.24) * player.responsibilities.usage;
  });
  const distributor = pass ? user : weighted(random, attack.lineup, ({ player, fatigue }) =>
    Math.max(12, player.attributes.passing - fatigue * 0.25) ** 3 * player.responsibilities.creation);
  const a = shooter.player.attributes;
  const type = choice?.court && plan === 'shoot' ? choice.court.shotType : floater ? 'midrange' : drive ? 'finishing' : onBall ?
    (a.threePoint >= a.midrange + 5 ? 'threePoint' : 'midrange') : shotType(attack, shooter, random);
  const three = type === 'threePoint';
  const atRim = type === 'finishing';
  const matchup = defense.lineup[attack.lineup.indexOf(shooter)];
  const defender = atRim && random() < (scheme === 'zone' ? .56 : 0.39) ? weighted(random, defense.lineup, ({ player }) =>
    Math.max(10, player.attributes.interiorDefense - 32) ** 2 * player.responsibilities.helpDefense) : matchup;
  const d = defender.player.attributes;
  const execution = (attack.team.coaching - defense.team.coaching) * 0.0009 +
    (attack.team.chemistry - defense.team.chemistry) * 0.0008 + (attack.home ? 0.012 : 0);

  const handler = onBall || pass ? user : random() < 0.63 ? distributor : shooter;
  const h = handler.player.attributes;
  const pressure = defense.lineup[attack.lineup.indexOf(handler)];
  const perimeterDefense = pressure.player.attributes.perimeterDefense -
    (pressure.player.integrated ? pressure.fatigue * .08 : 0);
  const turnover = clamp(0.142 + (perimeterDefense - (h.handling + h.passing + h.iq) / 3) * 0.0026 +
    handler.fatigue * 0.0012 - execution * 0.4 +
    (aggressive && pressure === guarding ? 0.055 : 0) +
    (forceContact ? 0.035 : drive ? 0.016 : 0) +
    (scheme === 'press' || scheme === 'trap' ? (pass ? .006 : .031) : 0) - (screen && scheme !== 'switch' ? .017 : 0), 0.06, 0.29);
  if (random() < turnover) {
    handler.stats.turnovers++;
    if (report) report.push({ kind: 'turnover', player: handler.player.id, label: `${handler.player.name} turns it over` });
    if (random() < clamp(0.59 + (perimeterDefense - 70) * 0.008, 0.32, 0.82)) pressure.stats.steals++;
    return false;
  }

  // A created look can be converted into an assist only if the shot is made.
  const passer = onBall || distributor === shooter ? null : distributor;
  const passQuality = passer ? passer.player.attributes.passing - passer.fatigue * 0.25 +
    (attack.team.integrated ? (attack.team.chemistry - 64) * .12 : 0) : 0;
  const assisted = Boolean(passer && random() < clamp(0.72 + (passQuality - 70) * 0.006 + (three ? 0.1 : 0), 0.38, 0.94));
  const shotDefense = (atRim ? d.interiorDefense : d.perimeterDefense) -
    (defender.player.integrated ? defender.fatigue * .055 : 0);
  const speedGap = a.speed - d.speed - (shooter.player.integrated ? shooter.fatigue * .12 : 0) +
    (defender.player.integrated ? defender.fatigue * .10 : 0);
  const physical = shooter.player.physicalModel || defender.player.physicalModel;
  const shootingReach = shooter.player.wingspan ?? shooter.player.height + 3;
  const defensiveReach = defender.player.wingspan ?? defender.player.height + 3;
  const reachGap = physical ? clamp(shootingReach - defensiveReach, -15, 15) : 0;
  const makeChance = clamp((three ? 0.352 : atRim ? 0.567 : 0.433) +
    (a[type] - 70) * (three ? 0.0048 : 0.0042) - (shotDefense - 70) * 0.0027 +
    (a.iq - 70) * 0.0009 + (shooter.player.confidence - 70) * 0.0006 +
    (shooter.player.chemistry - 70) * 0.0005 - shooter.fatigue * 0.0019 + defender.fatigue * 0.0012 +
    execution + attack.shootingForm + shooter.form + (rules.shotModifier ?? 0) + reachGap * (atRim ? 0.0026 : 0.0013) +
    (assisted ? 0.02 + (passQuality - 70) * 0.0013 + (pass ? 0.025 : 0) : -0.016) +
    (drive ? speedGap * 0.0017 : 0) - (contain && defender === guarding ? 0.038 : 0) -
    (forceContact ? 0.045 : 0) + (screen ? (scheme === 'switch' ? -.018 : .041) : 0) +
    (floater && d.interiorDefense > 70 ? .032 + (a.finishing - 65) * .001 : 0) -
    (scheme === 'zone' && atRim ? .042 : 0) - (scheme === 'trap' && !pass ? .049 : 0) -
    (help && atRim ? .037 : 0) + (help && three ? .035 : 0) +
    (pass && plan === 'skip-pass' && scheme === 'zone' ? .037 : 0) +
    (choice?.court ? choice.court.bonus * (guarding ? -1 : 1) : 0), 0.14, 0.81);

  const shootingFoul = random() < clamp((atRim ? 0.13 : three ? 0.021 : 0.06) +
    speedGap * 0.0007 + defender.fatigue * 0.0005 +
    (forceContact ? 0.11 + (a.strength - d.strength) * 0.0012 : 0) +
    (defender === guarding ? aggressive ? 0.065 : contain ? -0.045 : 0 : 0), contain ? 0.006 : 0.012, forceContact || aggressive ? 0.35 : 0.22);
  const commonFoul = !shootingFoul && random() < 0.065;
  if (shootingFoul || commonFoul) {
    defender.stats.fouls++;
    defense.periodFouls++;
  }

  if (commonFoul) {
    const threshold = period > rules.periods ? rules.overtimeBonusFouls ?? rules.bonusFouls : rules.bonusFouls;
    if (defense.periodFouls < threshold) return true;
    const oneAndOne = Boolean(rules.doubleBonusFouls && defense.periodFouls < rules.doubleBonusFouls);
    return !freeThrows(attack, defense, shooter, 2, random, oneAndOne) && rebound(attack, defense, random);
  }

  const blocked = !shootingFoul && random() < clamp((atRim ? 0.064 : three ? 0.01 : 0.031) +
    (shotDefense - 70) * 0.0016 + (d.vertical - a.vertical) * 0.0007 - reachGap * 0.0015, 0.004, 0.17);
  const made = !blocked && random() < makeChance;
  if (shootingFoul && !made) {
    return !freeThrows(attack, defense, shooter, three ? 3 : 2, random) && rebound(attack, defense, random);
  }

  if (report) report.push({ kind: 'shot', player: shooter.player.id, passer: assisted ? passer.player.id : null,
    type, made, x: atRim ? 50 : choice?.court && plan === 'shoot' ? choice.court.x : three ? 72 : 39,
    y: atRim ? 89 : choice?.court && plan === 'shoot' ? choice.court.y : three ? 62 : floater ? 78 : 72,
    label: `${shooter.player.name} ${made ? 'makes' : 'misses'} ${atRim ? 'at the rim' : three ? 'from three' : floater ? 'a floater' : 'a jumper'}` });
  shooter.stats.fieldGoalsAttempted++;
  if (three) shooter.stats.threesAttempted++;
  if (blocked) defender.stats.blocks++;
  if (!made) return rebound(attack, defense, random);

  shooter.stats.fieldGoalsMade++;
  if (three) shooter.stats.threesMade++;
  creditPoints(attack, defense, shooter, three ? 3 : 2);
  if (assisted) passer.stats.assists++;
  return shootingFoul && !freeThrows(attack, defense, shooter, 1, random) && rebound(attack, defense, random);
}

export function playPossession(attack, defense, rules, period, random, refreshLineups, choice, report) {
  while (action(attack, defense, rules, period, random, choice, report)) {
    choice = undefined;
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
