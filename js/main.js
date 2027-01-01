// App bootstrap: pages, navigation, instrument switch, profiles, keyboard shortcuts, settings dialog.

import { $, $$, h, select, segmented, toast, download } from './ui/dom.js';
import { settings, saveSettings, onSettings } from './store/settings.js';
import { on, emit } from './ui/bus.js';
import { activePlayer, focusedPlayer } from './ui/player.js';
import { TUNINGS, INSTRUMENTS, instrumentOf, tuningsFor } from './core/theory.js';
import { initPractice } from './ui/practice.js';
import { PAGES } from './ui/pages.js';
import { engine } from './audio/engine.js';
import { mic } from './analysis/mic.js';
import { practiceSummary, onStats } from './store/stats.js';
import { getProgress } from './campaign/progress.js';
import {
  listProfiles, currentProfile, createProfile, updateProfile, switchProfile, deleteProfile, exportProfile, importProfile, AVATARS,
} from './store/profiles.js';

document.documentElement.dataset.theme = settings.theme;
engine.volume = settings.volume;
on('volume', (v) => engine.setVolume(v));

// the mic listens in the range of the current instrument
const syncInstrument = () => { mic.range = INSTRUMENTS[instrumentOf(settings.tuning)].pitch; };
syncInstrument();
onSettings((s, patch) => { if ('tuning' in patch) syncInstrument(); });

const pages = {
  practice: initPractice($('#page-practice')),
};
for (const [id, init] of Object.entries(PAGES)) pages[id] = init($('#page-' + id));

let current = null;
function show(page) {
  if (!pages[page]) page = 'practice';
  if (current === page) return;
  activePlayer()?.stop();
  focusedPlayer()?.setFocus(false);
  pages[current]?.leave?.();
  current = page;
  $$('.page').forEach((p) => p.classList.toggle('on', p.id === 'page-' + page));
  $$('#nav a').forEach((a) => a.classList.toggle('on', a.dataset.page === page));
  pages[page]?.enter?.();
  window.dispatchEvent(new Event('resize'));
}
window.addEventListener('hashchange', () => show(location.hash.slice(1)));
on('navigate', show);
// first visit (no campaign progress yet): start on the guided Learn path
show(location.hash.slice(1) || (getProgress().xp ? 'practice' : 'learn'));

// ---- instrument switch (bass / guitar); each remembers its last tuning
function switchInstrument(inst) {
  if (inst === instrumentOf(settings.tuning)) return;
  const from = instrumentOf(settings.tuning);
  saveSettings({ tuning: settings.tuningBy?.[inst] || INSTRUMENTS[inst].defaultTuning, tuningBy: { ...settings.tuningBy, [from]: settings.tuning } });
  toast(`${INSTRUMENTS[inst].name} mode`);
}
function renderInstrumentSwitch() {
  $('#instrument-switch').replaceChildren(segmented(Object.values(INSTRUMENTS).map((i) => ({ value: i.id, label: i.name })), instrumentOf(settings.tuning), switchInstrument));
}
renderInstrumentSwitch();
onSettings((s, patch) => { if ('tuning' in patch) renderInstrumentSwitch(); });

// ---- keyboard shortcuts
document.addEventListener('keydown', (e) => {
  if (e.target.closest?.('input, select, textarea, dialog') || e.ctrlKey || e.metaKey || e.altKey) return;
  const page = pages[current];
  const player = focusedPlayer() || page?.player;
  const k = e.key.toLowerCase();
  if (k === ' ' && player) { e.preventDefault(); if (e.shiftKey) player.stop(); else player.toggle(); }
  else if (k === 'arrowleft' && player) { e.preventDefault(); player.nudge(e.shiftKey ? -4 : -1); }
  else if (k === 'arrowright' && player) { e.preventDefault(); player.nudge(e.shiftKey ? 4 : 1); }
  else if (k === 'home' && player) { e.preventDefault(); player.seek(0); }
  else if (k === 'f' && player) player.setFocus(!player.focus);
  else if (k === 'escape' && focusedPlayer()) focusedPlayer().setFocus(false);
  else if ((k === '+' || k === '=') && player) player.setBpm(player.bpm + 5);
  else if ((k === '-' || k === '_') && player) player.setBpm(player.bpm - 5);
  else if (k === 'l' && player) { player.loop = !player.loop; player._syncToggles(); }
  else if (k === 'b') saveSettings({ bassOn: !settings.bassOn });
  else if (k === 'm') saveSettings({ clickOn: !settings.clickOn });
  else if (page?.shortcut?.(k)) e.preventDefault();
});

// ---- settings dialog
$('#settings-btn').addEventListener('click', () => {
  const inst = instrumentOf(settings.tuning);
  const dlg = h('dialog', { class: 'settings' },
    h('h2', {}, '⚙ Settings'),
    h('div', { class: 'opt' }, h('label', {}, 'Instrument'), segmented(Object.values(INSTRUMENTS).map((i) => ({ value: i.id, label: i.name })), inst, (v) => { switchInstrument(v); dlg.close(); })),
    h('div', { class: 'opt' }, h('label', {}, `${INSTRUMENTS[inst].name} tuning (new licks)`), select(tuningsFor(inst).map((t) => ({ value: t.id, label: t.name })), settings.tuning, (v) => saveSettings({ tuning: v, tuningBy: { ...settings.tuningBy, [inst]: v } }))),
    h('div', { class: 'opt' }, h('label', {}, 'Theme'), segmented([{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }], settings.theme, (v) => { saveSettings({ theme: v }); document.documentElement.dataset.theme = v; })),
    h('div', { class: 'opt' }, h('label', {}, 'Fretboard labels'), segmented([{ value: 'degree', label: 'Scale degrees' }, { value: 'name', label: 'Note names' }, { value: 'finger', label: 'Fingers' }], settings.labels, (v) => saveSettings({ labels: v }))),
    h('div', { class: 'opt' }, h('label', {}, 'Step-by-step guide for entry & beginner exercises'), segmented([{ value: true, label: 'Show' }, { value: false, label: 'Hide' }], settings.guide, (v) => saveSettings({ guide: v === true || v === 'true' }))),
    h('div', { class: 'opt' }, h('label', {}, 'Volume'), h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: settings.volume, oninput: (e) => { saveSettings({ volume: Number(e.target.value) }); emit('volume', Number(e.target.value)); } })),
    h('div', { class: 'opt' }, h('label', {}, 'Mic latency compensation (ms)'), h('input', { type: 'number', min: 0, max: 500, step: 10, value: settings.latencyMs, onchange: (e) => saveSettings({ latencyMs: Number(e.target.value) }) })),
    h('div', { class: 'opt' }, h('label', {}, 'Checking: accept other octaves'), segmented([{ value: true, label: 'Yes' }, { value: false, label: 'No (strict)' }], settings.octaveLenient, (v) => saveSettings({ octaveLenient: v === true || v === 'true' }))),
    h('p', { class: 'muted small' }, 'Shortcuts: Space play/pause · Shift+Space stop · ←/→ move cursor (Shift: a bar) · Home back to start · F focus mode · N new · S save · L loop · +/− tempo · B sound · M click.'),
    h('p', { class: 'muted small' }, 'Everything is stored locally in this browser, per profile. Nothing leaves your machine.'),
    h('form', { method: 'dialog' }, h('button', { class: 'btn primary' }, 'Done')));
  document.body.append(dlg);
  dlg.addEventListener('close', () => dlg.remove());
  dlg.showModal();
});

// ---- profiles ("accounts", stored locally)
function renderProfileBtn() {
  const p = currentProfile();
  $('#profile-btn').replaceChildren(h('span', { class: 'avatar' }, p.avatar), h('span', { class: 'profile-name' }, p.name));
}
renderProfileBtn();
$('#profile-btn').addEventListener('click', () => {
  const me = currentProfile();
  let avatar = AVATARS[Math.floor(Math.random() * AVATARS.length)];
  const nameIn = h('input', { type: 'text', placeholder: 'Name', maxlength: 24 });
  const avatarSeg = h('div', { class: 'avatars' });
  const renderAvatars = () => avatarSeg.replaceChildren(...AVATARS.map((a) => h('button', { class: 'avatar-pick' + (a === avatar ? ' on' : ''), type: 'button', onclick: () => { avatar = a; renderAvatars(); } }, a)));
  renderAvatars();
  const fileIn = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async (e) => {
    try { const p = importProfile(await e.target.files[0].text()); toast(`Imported "${p.name}"`); switchProfile(p.id); } catch (err) { toast(err.message, 'error'); }
  } });
  const dlg = h('dialog', { class: 'settings' },
    h('h2', {}, '👤 Profiles'),
    h('p', { class: 'muted small' }, 'Each profile has its own campaign progress, XP, streak, library and settings – handy when several people share this computer. Stored only in this browser.'),
    h('div', { class: 'profiles' }, listProfiles().map((p) => h('div', { class: 'profile-row' + (p.id === me.id ? ' on' : '') },
      h('span', { class: 'avatar big' }, p.avatar),
      h('b', {}, p.name),
      p.id === me.id ? h('span', { class: 'muted small' }, ' (you)') : h('button', { class: 'btn small', onclick: () => switchProfile(p.id) }, 'Switch'),
      h('button', { class: 'btn small', onclick: () => { const n = prompt('New name', p.name); if (n) { updateProfile(p.id, { name: n }); dlg.close(); renderProfileBtn(); } } }, 'Rename'),
      listProfiles().length > 1 ? h('button', { class: 'btn small danger', onclick: () => { if (confirm(`Delete "${p.name}" and all of its progress? This cannot be undone.`)) { const reload = deleteProfile(p.id); dlg.close(); if (reload) location.reload(); } } }, 'Delete') : null))),
    h('h3', {}, 'New profile'),
    h('div', { class: 'row' }, nameIn, h('button', { class: 'btn primary', onclick: () => { const p = createProfile(nameIn.value, avatar); switchProfile(p.id); } }, '＋ Create & switch')),
    avatarSeg,
    h('h3', {}, 'Backup'),
    h('div', { class: 'row' },
      h('button', { class: 'btn small', onclick: () => download(`low-end-lab-${me.name.toLowerCase().replace(/\W+/g, '-')}.json`, exportProfile(), 'application/json') }, '⬇ Export my progress'),
      h('button', { class: 'btn small', onclick: () => fileIn.click() }, '⬆ Import a profile'), fileIn),
    h('form', { method: 'dialog' }, h('button', { class: 'btn primary' }, 'Close')));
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
