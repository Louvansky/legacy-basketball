import { MODE_NAMES } from '../saves.js';

export function renderSaveSummary(container, { saves = [], error } = {}) {
  const message = document.createElement('p');
  if (error || !saves.length) {
    message.textContent = error ?? 'No saved games found in this browser.';
    container.replaceChildren(message);
    return;
  }

  message.textContent = 'Saved games on this browser. Resuming will be available when the game modes launch.';
  const list = document.createElement('ul');
  list.className = 'save-list';
  for (const save of saves) {
    const item = document.createElement('li');
    item.textContent = `${save.name} · ${MODE_NAMES[save.mode]}`;
    list.append(item);
  }
  container.replaceChildren(message, list);
}
