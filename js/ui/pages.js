// Page registry (besides Practice). Each entry: init(rootElement) → { player?, enter?, leave?, shortcut? }
// Add a page: create the module, register it here and add a <section id="page-…"> + nav link.
import { h } from './dom.js';
import { initLibrary } from './library.js';
import { initProgressions } from './progressions.js';
import { initCheck } from './check.js';
import { initTranscribe } from './transcribe.js';
import { initLearn } from './learn.js';

const soon = (name) => (root) => { root.append(h('div', { class: 'card' }, h('h2', {}, name), h('p', {}, 'Coming up…'))); return {}; };

export const PAGES = {
  learn: initLearn,
  progressions: initProgressions,
  check: initCheck,
  transcribe: initTranscribe,
  library: initLibrary,
};
