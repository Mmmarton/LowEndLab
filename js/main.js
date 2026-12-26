// App bootstrap: pages, navigation, keyboard shortcuts, settings dialog.

import { $, $$, h, select, segmented } from './ui/dom.js';
import { settings, saveSettings } from './store/settings.js';
import { on, emit } from './ui/bus.js';
import { activePlayer } from './ui/player.js';
import { TUNINGS } from './core/theory.js';
import { initPractice } from './ui/practice.js';
import { PAGES } from './ui/pages.js';
import { engine } from './audio/engine.js';
import { practiceSummary, onStats } from './store/stats.js';

document.documentElement.dataset.theme = settings.theme;
engine.volume = settings.volume;
on('volume', (v) => engine.setVolume(v));

const pages = {
  practice: initPractice($('#page-practice')),
};
for (const [id, init] of Object.entries(PAGES)) pages[id] = init($('#page-' + id));

let current = null;
function show(page) {
  if (!pages[page]) page = 'practice';
  if (current === page) return;
  activePlayer()?.stop();
  pages[current]?.leave?.();
  current = page;
  $$('.page').forEach((p) => p.classList.toggle('on', p.id === 'page-' + page));
  $$('#nav a').forEach((a) => a.classList.toggle('on', a.dataset.page === page));
  pages[page]?.enter?.();
  window.dispatchEvent(new Event('resize'));
}
window.addEventListener('hashchange', () => show(location.hash.slice(1)));
on('navigate', show);
show(location.hash.slice(1) || 'practice');

// ---- keyboard shortcuts
document.addEventListener('keydown', (e) => {
  if (e.target.closest('input, select, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
  const page = pages[current];
  const player = page?.player;
  const k = e.key.toLowerCase();
  if (k === ' ' && player) { e.preventDefault(); player.toggle(); }
  else if ((k === '+' || k === '=') && player) player.setBpm(player.bpm + 5);
  else if ((k === '-' || k === '_') && player) player.setBpm(player.bpm - 5);
  else if (k === 'l' && player) { player.loop = !player.loop; player._syncToggles(); }
  else if (k === 'b') saveSettings({ bassOn: !settings.bassOn });
  else if (k === 'm') saveSettings({ clickOn: !settings.clickOn });
  else if (page?.shortcut?.(k)) e.preventDefault();
});

// ---- settings dialog
$('#settings-btn').addEventListener('click', () => {
  const dlg = h('dialog', { class: 'settings' },
    h('h2', {}, '⚙ Settings'),
    h('div', { class: 'opt' }, h('label', {}, 'Tuning (new licks)'), select(Object.values(TUNINGS).map((t) => ({ value: t.id, label: t.name })), settings.tuning, (v) => saveSettings({ tuning: v }))),
    h('div', { class: 'opt' }, h('label', {}, 'Theme'), segmented([{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }], settings.theme, (v) => { saveSettings({ theme: v }); document.documentElement.dataset.theme = v; })),
    h('div', { class: 'opt' }, h('label', {}, 'Fretboard labels'), segmented([{ value: 'degree', label: 'Scale degrees' }, { value: 'name', label: 'Note names' }], settings.labels, (v) => saveSettings({ labels: v }))),
    h('div', { class: 'opt' }, h('label', {}, 'Volume'), h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: settings.volume, oninput: (e) => { saveSettings({ volume: Number(e.target.value) }); emit('volume', Number(e.target.value)); } })),
    h('div', { class: 'opt' }, h('label', {}, 'Mic latency compensation (ms)'), h('input', { type: 'number', min: 0, max: 500, step: 10, value: settings.latencyMs, onchange: (e) => saveSettings({ latencyMs: Number(e.target.value) }) })),
    h('div', { class: 'opt' }, h('label', {}, 'Checking: accept other octaves'), segmented([{ value: true, label: 'Yes' }, { value: false, label: 'No (strict)' }], settings.octaveLenient, (v) => saveSettings({ octaveLenient: v === true || v === 'true' }))),
    h('p', { class: 'muted small' }, 'Everything is stored locally in this browser. Nothing leaves your machine.'),
    h('form', { method: 'dialog' }, h('button', { class: 'btn primary' }, 'Done')));
  document.body.append(dlg);
  dlg.addEventListener('close', () => dlg.remove());
  dlg.showModal();
});

// ---- practice stats in the top bar
function renderStats() {
  const { todayMin, streak } = practiceSummary();
  $('#stats').textContent = `${streak > 1 ? `🔥 ${streak}-day streak · ` : ''}⏱ ${todayMin} min today`;
}
onStats(renderStats);
renderStats();
