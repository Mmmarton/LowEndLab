// Mic panel: enable button, input level meter, detected note + tuner needle.

import { h, toast } from './dom.js';
import { mic } from '../analysis/mic.js';
import { noteName, TUNINGS } from '../core/theory.js';
import { settings } from '../store/settings.js';

export function micPanel({ title = '🎤 Microphone', onFrame = null } = {}) {
  const btn = h('button', { class: 'btn primary' }, '🎤 Enable microphone');
  const status = h('span', { class: 'muted small' }, 'Off – nothing is recorded or sent anywhere.');
  const meterFill = h('div', { class: 'meter-fill' });
  const meter = h('div', { class: 'meter', title: 'Input level – aim for the green zone' }, meterFill);
  const noteEl = h('div', { class: 'tuner-note' }, '–');
  const centsEl = h('div', { class: 'tuner-cents muted' }, '');
  const needle = h('div', { class: 'needle' });
  const scale = h('div', { class: 'tuner-scale' }, h('span', { class: 'mid' }), needle);
  const where = h('div', { class: 'muted small tuner-where' }, '');
  const strings = h('div', { class: 'strings' });
  const el = h('div', { class: 'card mic-panel' },
    h('h3', {}, title),
    h('div', { class: 'row' }, btn, status),
    meter,
    h('div', { class: 'tuner' }, noteEl, h('div', { class: 'tuner-right' }, scale, centsEl, where)),
    strings);

  const recent = [];
  let unsub = null;
  let count = 0;

  function renderStrings(activeMidi) {
    const t = TUNINGS[settings.tuning] || TUNINGS.bass4;
    strings.replaceChildren(...t.strings.map((m, i) => h('span', { class: 'string-chip' + (activeMidi != null && Math.abs(activeMidi - m) < 0.5 ? ' on' : '') }, t.labels[i])));
  }
  renderStrings(null);

  function update(frame) {
    onFrame?.(frame);
    if (++count % 2) return; // ~25 UI updates/sec is plenty
    const db = 20 * Math.log10(Math.max(1e-5, frame.rms));
    const pct = Math.max(0, Math.min(100, ((db + 60) / 60) * 100));
    meterFill.style.width = pct + '%';
    meterFill.className = 'meter-fill' + (pct > 92 ? ' hot' : pct > 35 ? ' good' : '');
    if (frame.midi == null) {
      recent.length = 0;
      return;
    }
    recent.push(frame.midi);
    if (recent.length > 5) recent.shift();
    const m = recent.slice().sort((a, b) => a - b)[Math.floor(recent.length / 2)];
    const nearest = Math.round(m);
    const cents = Math.round((m - nearest) * 100);
    noteEl.textContent = noteName(nearest);
    centsEl.textContent = `${cents > 0 ? '+' : ''}${cents}¢`;
    needle.style.left = `${50 + cents}%`;
    needle.className = 'needle' + (Math.abs(cents) <= 5 ? ' ok' : '');
    const t = TUNINGS[settings.tuning] || TUNINGS.bass4;
    const spots = t.strings.map((open, i) => [t.labels[i], nearest - open]).filter(([, f]) => f >= 0 && f <= 17);
    where.textContent = spots.map(([s, f]) => `${s} string fret ${f}`).join(' · ');
    renderStrings(m);
  }

  async function enable() {
    try {
      await mic.start();
      unsub?.();
      unsub = mic.onFrame(update);
      btn.textContent = '🎤 Mic on';
      btn.classList.remove('primary');
      btn.disabled = true;
      status.textContent = 'Listening (locally). Pluck a string!';
      return true;
    } catch (e) {
      toast('Microphone: ' + e.message, 'error');
      status.textContent = 'Could not open the mic: ' + e.message;
      return false;
    }
  }
  btn.addEventListener('click', enable);
  if (mic.active) enable();
  return { el, enable, destroy: () => unsub?.(), get enabled() { return mic.active; } };
}
