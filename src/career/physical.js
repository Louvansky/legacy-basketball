import { buildRatings } from '../../public/js/player-build.js';
import { clamp, integer, seededRandom } from '../simulation/random.js';

export function useBuild(player, build) {
  const { start, ceilings } = buildRatings(build);
  const { attributes: _attributes, ...base } = player;
  return {
    ...base, height: build.height, weight: build.weight, wingspan: build.wingspan, frame: build.frame,
    hand: build.hand, hometown: `${build.city.trim()}, ${build.state}`, primaryPosition: build.position,
    secondaryPosition: build.secondaryPosition, archetype: build.archetype, secondaryArchetype: build.secondaryArchetype,
    build: { ...build }, attributes: { ...start }, ceilings, physicalModel: true,
    durability: clamp(player.durability + (build.frame === 'Power' ? 6 : build.frame === 'Lean' ? -4 : 0) -
      Math.max(0, build.weight - 220) * 0.18, 40, 98),
  };
}

export function maturation(player, seed, year) {
  const random = seededRandom((seed ^ (year + 1) * 67321) >>> 0);
  const before = { height: player.height, weight: player.weight, wingspan: player.wingspan ?? player.height + 3 };
  const growChance = [0.78, 0.55, 0.28][Math.min(2, year)];
  const growth = random() < growChance ? (random() < 0.15 && year === 0 ? 4 : integer(random, 1, year === 0 ? 3 : 2)) : 0;
  const height = Math.min(87, before.height + growth);
  const weight = Math.min(296, before.weight + integer(random, 1, 8) + (height - before.height) * 3);
  const wingspan = Math.min(height + 9, before.wingspan + height - before.height + integer(random, 0, 1));
  return { height, weight, wingspan };
}

export function maturePlayer(player, seed, year) {
  const physical = maturation(player, seed, year);
  const previous = buildRatings(player.build);
  Object.assign(player, physical);
  Object.assign(player.build, physical);
  const current = buildRatings(player.build);
  for (const key of Object.keys(player.attributes)) {
    const delta = Math.round((current.start[key] - previous.start[key]) * 0.65);
    player.attributes[key] = clamp(player.attributes[key] + delta + (key === 'strength' ? 1 : 0), 25, current.ceilings[key]);
  }
  player.ceilings = current.ceilings;
  return physical;
}

export function applyBuildCeilings(player) {
  if (!player.ceilings) return;
  for (const key of Object.keys(player.ceilings)) player.attributes[key] = Math.min(player.attributes[key], player.ceilings[key]);
}
