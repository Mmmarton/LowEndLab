// Library page: your saved licks with previews, scores, ratings, import/export.

import { h, select, toast, download, fitCanvas } from './dom.js';
import { listLibrary, removeFromLibrary, updateItem, onLibrary, exportLibrary, importLibrary } from '../store/library.js';
import { sendToPractice, sendToCheck, savePng, copyText } from './lickview.js';
import { drawTab, pageLayout } from '../render/tab.js';
import { currentTheme } from './player.js';
import { TOPICS } from '../gen/registry.js';

const SORTS = {
  newest: (a, b) => b.savedAt - a.savedAt,
  rating: (a, b) => (b.rating || 0) - (a.rating || 0) || b.savedAt - a.savedAt,
  score: (a, b) => (b.best?.score ?? -1) - (a.best?.score ?? -1),
  title: (a, b) => a.lick.title.localeCompare(b.lick.title),
};
const TOPIC_NAMES = { ...Object.fromEntries(TOPICS.map((t) => [t.id, t.name])), progressions: 'Progressions', transcribed: 'Transcribed' };

export function initLibrary(root) {
  const state = { q: '', topic: 'all', sort: 'newest' };
  const list = h('div', { class: 'lib-list' });
  const fileInput = h('input', {
    type: 'file', accept: '.json,application/json', hidden: true,
    onchange: async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const { added, skipped } = importLibrary(await f.text());
        toast(`Imported ${added} lick${added === 1 ? '' : 's'}${skipped ? ` (${skipped} skipped)` : ''}`);
      } catch (err) {
        toast('Could not read that file: ' + err.message, 'error');
      }
      e.target.value = '';
    },
  });

  const topicChoices = [{ value: 'all', label: 'All topics' }, ...Object.entries(TOPIC_NAMES).map(([value, label]) => ({ value, label }))];
  root.append(
    h('div', { class: 'lib-bar card' },
      h('h2', {}, '★ Library'),
      h('input', { type: 'search', placeholder: 'Search title, key, style…', oninput: (e) => { state.q = e.target.value.toLowerCase(); render(); } }),
      select(topicChoices, state.topic, (v) => { state.topic = v; render(); }),
      select([{ value: 'newest', label: 'Newest first' }, { value: 'rating', label: 'Top rated' }, { value: 'score', label: 'Best score' }, { value: 'title', label: 'A–Z' }], state.sort, (v) => { state.sort = v; render(); }),
      h('span', { class: 'spacer' }),
      h('button', { class: 'btn', onclick: () => download(`low-end-lab-library-${new Date().toISOString().slice(0, 10)}.json`, exportLibrary(), 'application/json') }, '⬇ Export'),
      h('button', { class: 'btn', onclick: () => fileInput.click() }, '⬆ Import'),
      fileInput),
    list,
  );

  function matches(item) {
    const l = item.lick;
    if (state.topic !== 'all' && l.topic !== state.topic) return false;
    if (!state.q) return true;
    const hay = [l.title, l.key?.name, l.key?.scaleName, l.style, item.note, ...(l.info || []).map((i) => i.value)].join(' ').toLowerCase();
    return hay.includes(state.q);
  }

  function preview(lick) {
    const c = h('canvas', { class: 'lib-preview' });
    requestAnimationFrame(() => {
      const w = c.parentElement?.clientWidth || 360;
      const one = { ...lick, bars: Math.min(lick.bars, 2), notes: lick.notes.filter((n) => n.t < Math.min(lick.bars, 2) * 4), chords: (lick.chords || []).filter((x) => x.t < 8) };
      const hgt = pageLayout(one, w, 0.8).height;
      const ctx = fitCanvas(c, w, hgt);
      c.style.width = w + 'px';
      drawTab(ctx, one, w, hgt, { mode: 'page', zoom: 0.8, beat: null, theme: currentTheme() });
    });
    return c;
  }

  function stars(item) {
    return h('span', { class: 'stars', title: 'Rate this lick' }, [1, 2, 3, 4, 5].map((n) => h('button', {
      class: n <= (item.rating || 0) ? 'on' : '',
      onclick: () => updateItem(item.id, { rating: item.rating === n ? 0 : n }),
    }, '★')));
  }

  function card(item) {
    const l = item.lick;
    const date = new Date(item.savedAt).toLocaleDateString();
    const best = item.best ? h('span', { class: 'best' }, `🎯 best ${item.best.score}% @ ${item.best.bpm} BPM`) : h('span', { class: 'muted small' }, 'not scored yet');
    return h('div', { class: 'lib-card card' },
      h('div', { class: 'lib-top' },
        h('div', {}, h('h3', {}, l.title), h('div', { class: 'muted small' }, `${l.key.name} · ${TOPIC_NAMES[l.topic] || l.topic}${l.style ? ' · ' + l.style : ''} · ${l.bpm} BPM · ${l.bars} bar${l.bars > 1 ? 's' : ''} · saved ${date}`)),
        stars(item)),
      h('div', { class: 'lib-prev-wrap' }, preview(l)),
      h('div', { class: 'row' }, best),
      h('input', { type: 'text', class: 'note', placeholder: 'Notes (e.g. "watch the slide in bar 2")', value: item.note || '', onchange: (e) => updateItem(item.id, { note: e.target.value }) }),
      h('div', { class: 'row' },
        h('button', { class: 'btn primary small', onclick: () => sendToPractice(l) }, '▶ Practice'),
        h('button', { class: 'btn small', onclick: () => sendToCheck(l) }, '🎯 Check'),
        h('button', { class: 'btn small', onclick: () => savePng(l) }, '🖼 Image'),
        h('button', { class: 'btn small', onclick: () => copyText(l) }, '📋 Text'),
        h('button', { class: 'btn small', onclick: () => {
          const name = prompt('Rename lick', l.title);
          if (name) updateItem(item.id, { lick: { ...l, title: name.trim() } });
        } }, '✎ Rename'),
        h('button', { class: 'btn small danger', onclick: () => { if (confirm(`Delete "${l.title}"?`)) removeFromLibrary(item.id); } }, '🗑')));
  }

  function render() {
    const items = listLibrary().filter(matches).sort(SORTS[state.sort]);
    if (!listLibrary().length) {
      list.replaceChildren(h('div', { class: 'card empty' }, h('h3', {}, 'Your library is empty'), h('p', { class: 'muted' }, 'Hit ☆ Save (or press S) on any lick you like and it lands here – with its tab, tempo and your best score.')));
      return;
    }
    list.replaceChildren(...(items.length ? items.map(card) : [h('p', { class: 'muted' }, 'No licks match.')]));
  }

  onLibrary(() => render());
  return { enter: render };
}
