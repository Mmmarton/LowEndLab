// Play & Check: play a lick into the mic, get per-note feedback and a score.

import { h, select, segmented, toast } from './dom.js';
import { Player } from './player.js';
import { micPanel } from './micpanel.js';
import { mic } from '../analysis/mic.js';
import { scoreTake, feedback, stars } from '../analysis/scoring.js';
import { engine } from '../audio/engine.js';
import { settings, saveSettings, onSettings } from '../store/settings.js';
import { listLibrary, recordScore, isSaved, addToLibrary } from '../store/library.js';
import { totalBeats, createLick } from '../core/lick.js';
import { lickHeader } from './lickview.js';
import { generate } from '../gen/index.js';
import { on } from './bus.js';
import { renderSuggestions } from './suggestions.js';

export function initCheck(root) {
  const state = { lick: null, frames: [], takes: [], unsub: null, loopsDone: new Set() };
  const player = new Player({
    trainer: false,
    pausable: false, // a scored take runs from the top
    seekable: false,
    onStart: startTake,
    onStop: stopTake,
    onTick: liveMarks,
    onLoop: (k) => finishLoop(k - 1),
  });
  player.loop = false;
  player.opts.forceSoundOff = true; // the guide sound would leak into the mic unless you wear headphones
  player._syncToggles();

  const mp = micPanel({ title: '🎤 Mic & tuner' });
  const head = h('div');
  const result = h('div', { class: 'card result' });
  const takesEl = h('div', { class: 'takes' });
  const below = h('div', { class: 'below' });
  const libSelect = h('div');
  const latencyInput = h('input', { type: 'number', min: 0, max: 600, step: 10, value: settings.latencyMs, style: { width: '5em' }, onchange: (e) => saveSettings({ latencyMs: Number(e.target.value) }) });

  const side = h('aside', { class: 'sidebar check-side' },
    h('h3', { class: 'side-title' }, 'Play & check'),
    h('p', { class: 'muted small' }, 'Pick a lick, enable the mic and hit Play. Each note turns green (on time), yellow (right note, off time) or red (missed). Headphones help when the guide sound is on.'),
    h('div', { class: 'opt' }, h('label', {}, 'Lick'), libSelect,
      h('div', { class: 'row' },
        h('button', { class: 'btn small', onclick: () => load(generate('groove-licks', { difficulty: 'beginner', tuning: settings.tuning })) }, '🎲 Random lick'),
        h('button', { class: 'btn small', onclick: () => load(generate('scale-runs', { difficulty: 'beginner', tuning: settings.tuning })) }, '🪜 Random scale'))),
    h('div', { class: 'opt' }, h('label', {}, 'Guide sound'), segmented([{ value: 'off', label: 'Off' }, { value: 'on', label: 'On (headphones!)' }], 'off', (v) => { player.opts.forceSoundOff = v === 'off'; })),
    h('div', { class: 'opt' }, h('label', {}, 'Takes'), segmented([{ value: 'once', label: 'Single take' }, { value: 'loop', label: 'Keep looping' }], 'once', (v) => { player.loop = v === 'loop'; player._syncToggles(); })),
    h('div', { class: 'opt' }, h('label', {}, 'Latency compensation (ms)'),
      h('div', { class: 'row' }, latencyInput, h('button', { class: 'btn small', onclick: calibrate, title: 'Play 8 clicks and pluck along' }, '⏱ Calibrate'))),
    h('div', { class: 'opt' }, h('label', {}, 'Octaves'), segmented([{ value: true, label: 'Any octave OK' }, { value: false, label: 'Exact octave' }], settings.octaveLenient, (v) => saveSettings({ octaveLenient: v === true || v === 'true' }))),
    takesEl);

  root.append(h('div', { class: 'practice-layout' }, side, h('div', { class: 'main' }, head, player.el, h('div', { class: 'check-row' }, result, mp.el), below)));

  function renderLibSelect() {
    const items = listLibrary();
    const choices = [{ value: '', label: items.length ? '— choose from library —' : '(library is empty)' }, ...items.map((i) => ({ value: i.id, label: `${i.lick.title}${i.best ? ` · best ${i.best.score}%` : ''}` }))];
    libSelect.replaceChildren(select(choices, '', (v) => { const it = items.find((i) => i.id === v); if (it) load(it.lick); }));
  }

  function load(lick) {
    state.lick = lick;
    state.takes = [];
    player.setLick(lick);
    head.replaceChildren(lickHeader(lick, { actions: ['save', 'png', 'practice'] }));
    below.replaceChildren(renderSuggestions(lick, { onPick: load }) || '');
    renderResult(null);
    renderTakes();
  }

  function latency() {
    return (settings.latencyMs || 0) / 1000;
  }

  async function startTake() {
    if (!mic.active) {
      const ok = await mp.enable();
      if (!ok) { player.stop(); return; }
    }
    state.frames = [];
    state.loopsDone = new Set();
    player.setMarks(null);
    state.unsub?.();
    state.unsub = mic.onFrame((f) => {
      if (!engine.playing) return;
      state.frames.push({ beat: engine.timeToBeat(f.time - latency()), midi: f.midi, clarity: f.clarity, rms: f.rms });
    });
  }

  function framesForLoop(k) {
    const len = totalBeats(state.lick);
    return state.frames.filter((f) => f.beat >= k * len - 1 && f.beat < (k + 1) * len + 1).map((f) => ({ ...f, beat: f.beat - k * len }));
  }

  function judge(k, upTo = Infinity) {
    return scoreTake(state.lick.notes, framesForLoop(k), { bpm: player.bpm, octaveLenient: settings.octaveLenient, upTo });
  }

  function liveMarks(beat) {
    if (beat == null || beat < 0 || !state.lick) return;
    const len = totalBeats(state.lick);
    const k = Math.floor(beat / len);
    const r = judge(k, beat - k * len - 0.25);
    player.marks = r.marks;
    player.markLoop = k;
  }

  function finishLoop(k) {
    if (k < 0 || state.loopsDone.has(k) || !state.lick) return;
    state.loopsDone.add(k);
    const r = judge(k);
    if (!r.judged) return;
    player.setMarks(r.marks, k);
    const take = { ...r, bpm: player.bpm, when: Date.now() };
    state.takes.unshift(take);
    renderResult(take);
    renderTakes();
    if (isSaved(state.lick.id) && recordScore(state.lick.id, r.score, player.bpm)) toast(`New best: ${r.score}% 🏆`);
  }

  function stopTake() {
    state.unsub?.();
    state.unsub = null;
    if (!state.lick || !state.frames.length) return;
    const len = totalBeats(state.lick);
    const lastBeat = state.frames[state.frames.length - 1].beat;
    const k = Math.floor(Math.max(0, lastBeat - 0.5) / len);
    if (lastBeat - k * len > len * 0.7) finishLoop(k);
    else if (k > 0) finishLoop(k - 1);
    if (state.takes[0]) player.setMarks(state.takes[0].marks, null);
  }

  function renderResult(take) {
    if (!take) {
      result.replaceChildren(h('h3', {}, '🎯 Result'), h('p', { class: 'muted' }, mic.active ? 'Hit ▶ Play and play along after the count-in.' : 'Enable the mic, then hit ▶ Play.'));
      return;
    }
    const s = stars(take.score);
    result.replaceChildren(
      h('h3', {}, '🎯 Result'),
      h('div', { class: 'score-row' },
        h('div', { class: 'score' }, `${take.score}%`),
        h('div', {}, h('div', { class: 'stars big' }, '★'.repeat(s) + '☆'.repeat(5 - s)), h('div', { class: 'muted small' }, `at ${take.bpm} BPM`))),
      h('div', { class: 'stat-row' },
        h('span', { class: 'stat good' }, `✔ ${take.hits} on time`),
        h('span', { class: 'stat warn' }, `◐ ${take.late} off-time`),
        h('span', { class: 'stat bad' }, `✖ ${take.missed} missed`),
        h('span', { class: 'stat' }, `timing ${take.avgOffsetMs >= 0 ? '+' : ''}${Math.round(take.avgOffsetMs)} ms`)),
      h('ul', {}, feedback(take).map((f) => h('li', {}, f))),
      !isSaved(state.lick.id) ? h('button', { class: 'btn small', onclick: () => { addToLibrary(state.lick); recordScore(state.lick.id, take.score, take.bpm); toast('Saved with score ★'); renderResult(take); } }, '☆ Save lick to keep your best score') : null);
  }

  function renderTakes() {
    takesEl.replaceChildren(...(state.takes.length ? [h('h3', { class: 'side-title' }, 'This session'), ...state.takes.slice(0, 8).map((t, i) => h('div', { class: 'take' }, h('b', {}, `${t.score}%`), h('span', { class: 'muted small' }, ` take ${state.takes.length - i} · ${t.bpm} BPM`)))] : []));
  }

  /** Play 8 clicks; the user plucks along; median onset offset becomes the latency. */
  async function calibrate() {
    if (!mic.active && !(await mp.enable())) return;
    player.stop();
    toast('Pluck a muted string on every click (8 clicks)…');
    const dummy = createLick({ title: 'calibration', key: state.lick?.key || { tonic: 0 }, bpm: 90, bars: 2, notes: [] });
    const onsets = [];
    let quietFor = 0;
    const unsub = mic.onFrame((f) => {
      if (f.recentRms < 0.02) quietFor++;
      else if (quietFor >= 3) { onsets.push(f.recentTime); quietFor = 0; }
    });
    const clickWas = engine.clickOn;
    engine.clickOn = true;
    engine.bassOn = false;
    engine.play(dummy, { bpm: 90, loop: false, countIn: 0, owner: 'calibration' });
    await new Promise((r) => setTimeout(r, (8 * 60 / 90) * 1000 + 600));
    unsub();
    const offsets = onsets.map((t) => {
      const beat = (t - engine.anchorTime) * 90 / 60 + engine.anchorBeat;
      return (t - engine.beatToTime(Math.round(beat))) * 1000;
    }).filter((ms) => ms > -150 && ms < 450);
    engine.stop();
    engine.clickOn = clickWas;
    if (offsets.length < 4) { toast('Not enough plucks detected – try again a bit louder.', 'error'); return; }
    offsets.sort((a, b) => a - b);
    const ms = Math.max(0, Math.round(offsets[Math.floor(offsets.length / 2)] / 10) * 10);
    saveSettings({ latencyMs: ms });
    latencyInput.value = ms;
    toast(`Latency set to ${ms} ms ✔`);
  }

  on('check-lick', (lick) => load(lick));
  onSettings((s, patch) => { if ('tuning' in patch && state.lick?.tuning !== s.tuning) load(generate('groove-licks', { difficulty: 'beginner', tuning: s.tuning, bars: '1' })); });

  load(generate('groove-licks', { difficulty: 'beginner', tuning: settings.tuning, bars: '1' }));
  return {
    player,
    enter() {
      renderLibSelect();
      if (mic.active) mp.enable();
      renderResult(state.takes[0] || null);
    },
  };
}
