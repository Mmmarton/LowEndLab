// Progressions page: key transitions and chord grooves with a roadmap and circle of fifths.

import { h, select, segmented } from './dom.js';
import { Player } from './player.js';
import { generate, getGenerator, defaultOptions } from '../gen/index.js';
import { settings, onSettings } from '../store/settings.js';
import { lickHeader } from './lickview.js';
import { renderSuggestions } from './suggestions.js';
import { pcName, mod12 } from '../core/theory.js';
import { on } from './bus.js';

const MODES = [
  { value: 'key-changes', label: 'Key changes' },
  { value: 'chord-grooves', label: 'One key' },
];

export function initProgressions(root) {
  const state = { gen: 'key-changes', opts: defaultOptions(getGenerator('key-changes')), lick: null };
  const player = new Player({ trainer: true });
  const sidebar = h('aside', { class: 'sidebar' });
  const head = h('div');
  const roadmap = h('div');
  const below = h('div', { class: 'below' });
  root.append(h('div', { class: 'practice-layout' }, sidebar, h('div', { class: 'main' }, head, player.el, roadmap, below)));

  function renderSidebar() {
    const gen = getGenerator(state.gen);
    sidebar.replaceChildren(
      h('button', { class: 'btn primary big top', onclick: roll, title: 'New progression (N)' }, '🎲 New progression'),
      h('h3', { class: 'side-title' }, 'Progressions & key changes'),
      h('p', { class: 'muted small' }, 'Real songs move between chords – and sometimes between keys. Practise following the changes with lines from simple roots up to walking lines.'),
      h('div', { class: 'opt' }, h('label', {}, 'Mode'), segmented(MODES, state.gen, (v) => { state.gen = v; state.opts = defaultOptions(getGenerator(v)); renderSidebar(); roll(); })),
      h('div', { class: 'opts' }, gen.options.map((o) => h('div', { class: 'opt' }, h('label', {}, o.label),
        o.choices.length <= 4 ? segmented(o.choices, state.opts[o.id], (v) => { state.opts[o.id] = v; }) : select(o.choices, state.opts[o.id], (v) => { state.opts[o.id] = v; })))),
      h('p', { class: 'muted small keys' }, '★ = intermediate pattern, ★★ = advanced. Chord names and key changes are shown above the tab.'),
    );
  }

  function roll() {
    show(generate(state.gen, { ...state.opts, tuning: settings.tuning }));
  }

  function show(lick) {
    state.lick = lick;
    player.setLick(lick);
    head.replaceChildren(lickHeader(lick));
    roadmap.replaceChildren(roadmapCard(lick));
    below.replaceChildren(...[tipsList(lick), renderSuggestions(lick, { onPick: show })].filter(Boolean));
  }

  on('progression-request', ({ gen, opts }) => {
    state.gen = gen;
    state.opts = { ...defaultOptions(getGenerator(gen)), ...opts };
    renderSidebar();
    roll();
  });

  onSettings((s, patch) => { if ('tuning' in patch) roll(); });
  renderSidebar();
  roll();
  return { player, shortcut: (k) => (k === 'n' ? (roll(), true) : false) };
}

function tipsList(lick) {
  const tips = lick.tips.filter((t) => t !== lick.meta?.plan?.explain);
  return h('div', { class: 'card tips' }, h('h3', {}, '💡 Tips'), h('ul', {}, tips.map((t) => h('li', {}, t))));
}

/** Sections with their key and chord chips + a circle of fifths showing the journey. */
export function roadmapCard(lick) {
  const plan = lick.meta?.plan;
  if (!plan) return h('div');
  const sections = [];
  lick.chords.forEach((c, i) => {
    const kc = (lick.keyChanges || []).filter((k) => k.t <= c.t).pop();
    const keyName = kc ? kc.key.name : lick.key.name;
    let sec = sections[sections.length - 1];
    if (!sec || sec.key !== keyName) sections.push((sec = { key: keyName, chords: [] }));
    sec.chords.push({ ...c, bar: i + 1 });
  });
  return h('div', { class: 'card roadmap' },
    h('div', { class: 'roadmap-flow' },
      h('h3', {}, '🗺 Roadmap'),
      h('div', { class: 'sections' }, sections.map((s, i) => [
        i ? h('div', { class: 'arrow' }, '→') : null,
        h('div', { class: 'section' }, h('div', { class: 'sec-key' }, s.key),
          h('div', { class: 'sec-chords' }, s.chords.map((c) => h('span', { class: 'chord-chip', title: `bar ${c.bar}` }, h('b', {}, c.name), h('small', {}, c.roman || '')))))])),
      plan.explain ? h('p', { class: 'muted' }, plan.explain) : null),
    circleOfFifths(plan.keys));
}

const CIRCLE = [0, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10, 5];

export function circleOfFifths(keys) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 220 220');
  svg.setAttribute('class', 'cof');
  const el = (tag, attrs, text) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    if (text != null) e.textContent = text;
    svg.append(e);
    return e;
  };
  el('circle', { cx: 110, cy: 110, r: 100, class: 'cof-ring' });
  el('circle', { cx: 110, cy: 110, r: 64, class: 'cof-ring' });
  const pos = (i, r) => [110 + r * Math.sin((i / 12) * Math.PI * 2), 110 - r * Math.cos((i / 12) * Math.PI * 2)];
  const marks = keys.map((k) => ({ i: CIRCLE.indexOf(k.family === 'minor' ? mod12(k.tonic + 3) : k.tonic), minor: k.family === 'minor' }));
  CIRCLE.forEach((pc, i) => {
    const [x, y] = pos(i, 84);
    const [mx, my] = pos(i, 48);
    const hitMaj = marks.findIndex((m) => m.i === i && !m.minor);
    const hitMin = marks.findIndex((m) => m.i === i && m.minor);
    if (hitMaj >= 0) el('circle', { cx: x, cy: y, r: 15, class: hitMaj === 0 ? 'cof-from' : 'cof-to' });
    if (hitMin >= 0) el('circle', { cx: mx, cy: my, r: 14, class: hitMin === 0 ? 'cof-from' : 'cof-to' });
    el('text', { x, y: y + 4, class: 'cof-maj' + (hitMaj >= 0 ? ' hit' : '') }, pcName(pc, [5, 10, 3, 8, 1].includes(pc)));
    el('text', { x: mx, y: my + 4, class: 'cof-min' + (hitMin >= 0 ? ' hit' : '') }, pcName(pc + 9, [5, 10, 3, 8, 1].includes(pc)).toLowerCase());
  });
  if (marks.length > 1) {
    const [a, b] = marks;
    const [x1, y1] = pos(a.i, a.minor ? 48 : 84);
    const [x2, y2] = pos(b.i, b.minor ? 48 : 84);
    if (a.i !== b.i || a.minor !== b.minor) el('line', { x1, y1, x2, y2, class: 'cof-arrow' });
  }
  el('text', { x: 110, y: 114, class: 'cof-center' }, 'circle of 5ths');
  return svg;
}
