// Suggestions panel: variations (one click → new lick) + progressions/key moves to explore.

import { h } from './dom.js';
import { variationSuggestions, progressionSuggestions, keyMoveSuggestions, practiceHints, relatedKeys } from '../suggest/suggest.js';
import { emit, navigate } from './bus.js';
import { generate } from '../gen/index.js';

/** opts.onPick(lick) – called with the varied lick. */
export function renderSuggestions(lick, { onPick } = {}) {
  if (!lick) return null;
  const vars = variationSuggestions(lick);
  const progs = progressionSuggestions(lick);
  const moves = keyMoveSuggestions(lick);
  const goProg = (s) => { emit('progression-request', { gen: s.gen, opts: s.opts }); navigate('progressions'); };
  const fresh = lick.generator && lick.options && onPick
    ? h('button', { class: 'btn small', onclick: () => onPick(generate(lick.generator, { ...lick.options, seed: undefined })) }, '🎲 Same vibe, new lick')
    : null;
  return h('div', { class: 'card suggest' },
    h('div', { class: 'suggest-head' }, h('h3', {}, '🧭 Suggestions'), fresh),
    h('div', { class: 'sugg-group' }, h('h4', {}, 'Try a variation'),
      h('div', { class: 'sugg-list' }, vars.map((v) => h('button', { class: 'sugg', title: v.why, onclick: () => onPick?.(v.make()) }, h('b', {}, v.label), h('small', {}, v.why))))),
    h('div', { class: 'sugg-group' }, h('h4', {}, `Play it over a progression (${lick.key.name})`),
      h('div', { class: 'sugg-list' }, progs.map((p) => h('button', { class: 'sugg', onclick: () => goProg(p) }, h('b', {}, p.name), h('small', { class: 'chords' }, p.chords))))),
    h('div', { class: 'sugg-group' }, h('h4', {}, 'Explore a key change'),
      h('div', { class: 'sugg-list' }, moves.map((m) => h('button', { class: 'sugg', onclick: () => goProg(m) }, h('b', {}, m.name), h('small', {}, m.keys)))),
      h('p', { class: 'muted small' }, `Relative ${lick.key.family === 'minor' ? 'major' : 'minor'}: ${relatedKeys(lick.key).relative.name} – same notes, different home.`)),
    h('div', { class: 'sugg-group' }, h('h4', {}, 'Practice plan'), h('ul', {}, practiceHints(lick).map((t) => h('li', {}, t)))));
}
