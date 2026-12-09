import { renderSaveSummary } from './components/save-summary.js';
import { readSaves, SAVE_KEY } from './saves.js';

const summary = document.querySelector('#save-summary');

function refreshSaves() {
  let saves;
  try {
    saves = readSaves(window.localStorage);
  } catch {
    renderSaveSummary(summary, {
      error: 'Could not read saved games. Check that browser storage is enabled and that the save data is compatible with this version.',
    });
    return;
  }
  renderSaveSummary(summary, { saves });
}

refreshSaves();
window.addEventListener('pageshow', refreshSaves);
window.addEventListener('storage', (event) => {
  if (event.key === SAVE_KEY || event.key === null) refreshSaves();
});
