// Shared lick header: title, facts ("chips") and actions (save, image, text, check).

import { h, toast, download, slug } from './dom.js';
import { addToLibrary, isSaved } from '../store/library.js';
import { lickToPngBlob } from '../render/exportImage.js';
import { asciiTab } from '../render/ascii.js';
import { emit, navigate } from './bus.js';
import { guideFor } from '../core/guide.js';
import { levelRank } from '../core/lick.js';
import { settings } from '../store/settings.js';

export async function savePng(lick) {
  const blob = await lickToPngBlob(lick);
  download(`${slug(lick.title)}.png`, blob);
  toast('Image saved 🖼');
}

export async function copyText(lick) {
  const text = asciiTab(lick);
  try {
    await navigator.clipboard.writeText(text);
    toast('Tab copied as text 📋');
  } catch {
    download(`${slug(lick.title)}.txt`, text, 'text/plain');
  }
}

export function sendToCheck(lick) {
  emit('check-lick', lick);
  navigate('check');
}

export function sendToPractice(lick) {
  emit('practice-lick', lick);
  navigate('practice');
}

/**
 * Header element for a lick. opts.actions: subset of ['save','png','text','check','practice'].
 * opts.extra: additional buttons.
 */
export function lickHeader(lick, { actions = ['save', 'png', 'text', 'check'], extra = [] } = {}) {
  if (!lick) return h('div', { class: 'lick-head empty' });
  const saveBtn = h('button', {
    class: 'btn' + (isSaved(lick.id) ? ' saved' : ''),
    title: 'Save to library (S)',
    onclick: () => {
      addToLibrary(lick);
      saveBtn.classList.add('saved');
      saveBtn.textContent = '★ Saved';
      toast('Saved to your library ★');
    },
  }, isSaved(lick.id) ? '★ Saved' : '☆ Save');
  const buttons = {
    save: saveBtn,
    png: h('button', { class: 'btn', title: 'Save the tab as a PNG image', onclick: () => savePng(lick) }, '🖼 Image'),
    text: h('button', { class: 'btn', title: 'Copy as plain-text tab', onclick: () => copyText(lick) }, '📋 Text'),
    check: h('button', { class: 'btn', title: 'Play it into the mic and get a score', onclick: () => sendToCheck(lick) }, '🎯 Play & check'),
    practice: h('button', { class: 'btn', title: 'Open in the Practice player', onclick: () => sendToPractice(lick) }, '▶ Practice'),
  };
  const chips = (lick.info || []).map((i) => h('span', { class: 'chip-info', title: i.label }, h('b', {}, i.label), ' ', i.value));
  return h('div', { class: 'lick-head' },
    h('div', { class: 'lick-title' },
      h('h2', {}, lick.title),
      h('div', { class: 'actions' }, actions.map((a) => buttons[a]), extra)),
    h('div', { class: 'chips' }, chips));
}

export function tipsCard(lick) {
  if (!lick?.tips?.length) return null;
  return h('div', { class: 'card tips' }, h('h3', {}, '💡 Tips'), h('ul', {}, lick.tips.map((t) => h('li', {}, t))));
}

/**
 * Step-by-step "how to play this" for newcomers. Opens by itself for entry and
 * beginner exercises (when guidance is on in Settings); otherwise collapsed.
 */
export function guideCard(lick) {
  if (!lick?.notes?.length) return null;
  const g = guideFor(lick);
  const open = settings.guide && levelRank(lick.difficulty) <= 1;
  return h('details', { class: 'card guide', open },
    h('summary', {}, h('b', {}, '👣 Step by step'), h('span', { class: 'muted small' }, ' – how to play this, note by note')),
    h('h4', {}, 'Get ready'), h('ul', {}, g.setup.map((t) => h('li', {}, t))),
    h('h4', {}, 'The notes'), h('ol', {}, g.notes.map((t) => h('li', {}, t))),
    h('h4', {}, 'How to practise it'), h('ul', {}, g.practice.map((t) => h('li', {}, t))));
}
