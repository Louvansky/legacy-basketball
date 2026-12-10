// Fixed steps keep the local preview and the server replay in agreement.
export const MAX_STEPS = 44;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const rim = { x: 50, y: 94 };
export const MOVES = { shoot: 'Jumper', drive: 'Finish', pass: 'Pass', screen: 'Screen', contain: 'Contest' };

export function startControl(moment, lineup) {
  const player = lineup.find(({ id }) => id === moment.playerId);
  const opponents = lineup.filter(({ offense }) => offense !== player.offense);
  const opponent = opponents.reduce((nearest, row) =>
    distance(player, row) < distance(player, nearest) ? row : nearest);
  return { player: { ...player }, opponent: { ...opponent }, step: 0 };
}

export function stepControl(state, input, control) {
  const direction = Number(input);
  const x = direction === 0 ? 0 : Math.round(Math.cos((direction - 1) * Math.PI / 4));
  const y = direction === 0 ? 0 : Math.round(Math.sin((direction - 1) * Math.PI / 4));
  const speed = (1.1 + control.speed * .017 + (control.offense ? (control.handling - 60) * .008 : 0)) * (1 - control.fatigue * .005);
  const length = Math.hypot(x, y) || 1;
  const player = { ...state.player,
    x: clamp(state.player.x + x * speed / length, 7, 93),
    y: clamp(state.player.y + y * speed / length, 17, 93) };
  const opponent = { ...state.opponent };
  const target = control.offense ? { x: player.x, y: player.y + 3 } : rim;
  const gap = distance(target, opponent) || 1;
  const stride = Math.min(gap, control.offense ? 1.05 + control.opponentSpeed * .012 : .85);
  opponent.x += (target.x - opponent.x) * stride / gap;
  opponent.y += (target.y - opponent.y) * stride / gap;
  return { player, opponent, step: state.step + 1 };
}

export function courtRead(state, control, action = 'shoot') {
  const range = distance(state.player, rim);
  const separation = distance(state.player, state.opponent);
  const shotType = range > 41 ? 'threePoint' : 'midrange';
  const center = 15 + Math.round(separation * .15);
  const tolerance = 2 + control[shotType] / 28 - control.fatigue / 48;
  const release = clamp(1 - Math.abs(state.step - center) / (tolerance * 2), 0, 1);
  const bonus = action === 'contain' ? clamp(.05 - separation * .006, -.055, .05) :
    action === 'drive' ? clamp(.085 - range * .004, -.09, .075) :
      action === 'shoot' ? (release - .48) * .22 + clamp((separation - 7) * .005, -.045, .04) :
        clamp((separation - 7) * .004, -.035, .035);
  return { shotType, center, tolerance, bonus, range, release, x: state.player.x, y: state.player.y };
}
