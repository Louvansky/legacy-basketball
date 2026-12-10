import { MODE_NAMES } from '../saves.js';

export function renderSaveSummary(container, { saves = [], error } = {}) {
  const message = document.createElement('p');
  if (error || !saves.length) {
    message.textContent = error ?? 'No saved games found in this browser.';
    container.replaceChildren(message);
    return;
  }

  message.textContent = 'Saved games on this browser.';
  const list = document.createElement('ul');
  list.className = 'save-list';
  for (const save of saves) {
    const item = document.createElement('li');
    const label = `${save.name} · ${MODE_NAMES[save.mode]}`;
    if (save.mode === 'mycareer' && [1, 2, 3, 4].includes(save.state.version) && save.state.profile) {
      const link = document.createElement('a');
      link.href = `/mycareer.html?save=${encodeURIComponent(save.id)}`;
      link.textContent = label;
      item.append(link);
    } else {
      item.textContent = `${label} · Resume unavailable`;
    }
    list.append(item);
  }
  container.replaceChildren(message, list);
}
