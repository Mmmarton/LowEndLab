// Practice page: pick a topic, tweak options, roll a lick, play along.

import { h, select, segmented, toast } from './dom.js';
import { Player } from './player.js';
import { TOPICS, listGenerators, generate, defaultOptions, getGenerator } from '../gen/index.js';
import { settings, onSettings } from '../store/settings.js';
import { instrumentOf, INSTRUMENTS } from '../core/theory.js';
import { navigate } from './bus.js';
import { lickHeader, tipsCard, guideCard } from './lickview.js';
import { on } from './bus.js';
import { addToLibrary } from '../store/library.js';
import { renderSuggestions } from './suggestions.js';

export function initPractice(root) {
  const state = {
    topic: 'licks',
    genId: null,
    opts: {},
    lick: null,
    history: [],
  };
  const player = new Player({ trainer: true });
  const sidebar = h('aside', { class: 'sidebar' });
  const head = h('div');
  const below = h('div', { class: 'below' });
  const main = h('div', { class: 'main' }, head, player.el, below);
  root.append(h('div', { class: 'practice-layout' }, sidebar, main));

  function gensFor(topic) {
    return listGenerators(topic, instrumentOf(settings.tuning));
  }

  function renderSidebar() {
    const topics = TOPICS.filter((t) => gensFor(t.id).length);
    const gens = gensFor(state.topic);
    if (!gens.find((g) => g.id === state.genId)) {
      state.genId = gens[0]?.id;
      state.opts = state.genId ? defaultOptions(getGenerator(state.genId)) : {};
    }
    const gen = getGenerator(state.genId);
    if (!topics.find((t) => t.id === state.topic)) state.topic = topics[0].id;
    sidebar.replaceChildren(...[
      // the main action sits on top, so it never needs scrolling to
      h('button', { class: 'btn primary big top', onclick: roll, title: 'New lick (N)' }, '🎲 New lick'),
      h('div', { class: 'row' },
        h('button', { class: 'btn small', onclick: back, title: 'Previous lick', disabled: state.history.length < 2 }, '← Previous'),
        h('button', { class: 'btn small', onclick: () => state.lick && show(generate(state.lick.generator, { ...state.lick.options, seed: state.lick.seed })), title: 'Reset this lick to its original form' }, '↺ Reset')),
      h('div', { class: 'newbie' }, h('b', {}, '👋 New to the ' + INSTRUMENTS[instrumentOf(settings.tuning)].name.toLowerCase() + '?'), ' The ', h('a', { href: '#learn', onclick: (e) => { e.preventDefault(); navigate('learn'); } }, 'Learn path'), ' guides you from your first note. Or pick ', h('b', {}, 'Entry'), ' level here.'),
      h('h3', { class: 'side-title' }, 'What do you want to work on?'),
      h('div', { class: 'topics' }, topics.map((t) => h('button', {
        class: 'topic' + (t.id === state.topic ? ' on' : ''),
        onclick: () => { state.topic = t.id; renderSidebar(); roll(); },
      }, h('span', { class: 'ticon' }, t.icon), h('span', {}, h('b', {}, t.name), h('small', {}, t.blurb))))),
      gens.length > 1 ? h('div', { class: 'opt' }, h('label', {}, 'Exercise'), select(gens.map((g) => ({ value: g.id, label: g.name })), state.genId, (v) => {
        state.genId = v;
        state.opts = defaultOptions(getGenerator(v));
        renderSidebar();
      })) : null,
      gen ? h('p', { class: 'muted small' }, gen.description) : null,
      gen ? h('div', { class: 'opts' }, gen.options.map((o) => h('div', { class: 'opt' },
        h('label', {}, o.label),
        o.choices.length <= 4
          ? segmented(o.choices, state.opts[o.id], (v) => { state.opts[o.id] = v; })
          : select(o.choices, state.opts[o.id], (v) => { state.opts[o.id] = v; })))) : null,
      h('p', { class: 'muted small keys' }, 'Keys: Space play · N new · S save · L loop · +/− tempo'),
    ].filter(Boolean));
  }

  function roll() {
    if (!state.genId) return;
    const lick = generate(state.genId, { ...state.opts, tuning: settings.tuning });
    show(lick, { remember: true });
  }

  function back() {
    if (state.history.length < 2) return;
    state.history.pop();
    show(state.history[state.history.length - 1]);
  }

  function show(lick, { remember = false } = {}) {
    state.lick = lick;
    if (remember) {
      state.history.push(lick);
      if (state.history.length > 30) state.history.shift();
    }
    player.setLick(lick);
    head.replaceChildren(lickHeader(lick));
    below.replaceChildren(...[guideCard(lick), tipsCard(lick), renderSuggestions(lick, { onPick: (l) => show(l, { remember: true }) })].filter(Boolean));
    renderSidebar();
  }

  on('practice-lick', (lick) => {
    if (lick.topic && TOPICS.find((t) => t.id === lick.topic)) state.topic = lick.topic;
    show(lick, { remember: true });
  });

  // switching instrument: new topics (chords for guitar) and a fresh lick for it
  onSettings((s, patch) => {
    if (!('tuning' in patch)) return;
    if (!gensFor(state.topic).length) state.topic = 'licks';
    renderSidebar();
    roll();
  });

  renderSidebar();
  roll();

  return {
    player,
    shortcut(key) {
      if (key === 'n') roll();
      else if (key === 's' && state.lick) { addToLibrary(state.lick); head.replaceChildren(lickHeader(state.lick)); toast('Saved to your library ★'); }
      else return false;
      return true;
    },
  };
}
