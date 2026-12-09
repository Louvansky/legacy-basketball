export const SAVE_KEY = 'legacy-basketball:saves';
export const MODE_NAMES = Object.freeze({
  mycareer: 'MyCareer',
  dynasty: 'College Dynasty',
  mygm: 'MyGM',
});

function isSave(save) {
  return save && typeof save.id === 'string' && save.id.trim() &&
    typeof save.name === 'string' && save.name.trim() &&
    Object.hasOwn(MODE_NAMES, save.mode) &&
    typeof save.updatedAt === 'string' && Number.isFinite(Date.parse(save.updatedAt)) &&
    save.state !== null && typeof save.state === 'object' && !Array.isArray(save.state);
}

function validateSaves(saves) {
  if (!Array.isArray(saves) || !saves.every(isSave) ||
      new Set(saves.map(({ id }) => id)).size !== saves.length) {
    throw new Error('Invalid save collection.');
  }
}

// Pass storage explicitly so callers can handle blocked browser storage access.
export function readSaves(storage) {
  const raw = storage.getItem(SAVE_KEY);
  if (raw === null) return [];
  const envelope = JSON.parse(raw);
  if (envelope?.version !== 1) throw new Error('Unsupported save format.');
  validateSaves(envelope.saves);
  return envelope.saves.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

export function writeSaves(storage, saves) {
  validateSaves(saves);
  storage.setItem(SAVE_KEY, JSON.stringify({ version: 1, saves }));
}
