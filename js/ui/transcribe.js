// Transcribe page (tool extension): record from the mic or open an audio file → tab.

import { h, segmented, toast } from './dom.js';
import { Player } from './player.js';
import { micPanel } from './micpanel.js';
import { mic } from '../analysis/mic.js';
import { analyzeBuffer } from '../analysis/pitch.js';
import { transcribe, segmentNotes, estimateTempo } from '../analysis/transcribe.js';
import { engine } from '../audio/engine.js';
import { settings } from '../store/settings.js';
import { createLick } from '../core/lick.js';
import { INSTRUMENTS, instrumentOf } from '../core/theory.js';
import { lickHeader } from './lickview.js';
import { renderSuggestions } from './suggestions.js';
import { octave } from '../suggest/transforms.js';

export function initTranscribe(root) {
  const state = {
    bpm: 90, grid: 0.25, bars: 4, click: true,
    frames: [], segments: null, startTime: 0, source: 'microphone',
    recording: false, unsub: null, liveTimer: null, lick: null, title: null,
  };
  const player = new Player({ trainer: true, emptyText: 'Record something or open an audio file – the tab appears here.' });
  const mp = micPanel({ title: '🎤 Input' });
  const status = h('div', { class: 'rec-status muted' }, 'Ready. Choose a tempo, hit Record, play after the count-in.');
  const recBtn = h('button', { class: 'btn primary big', onclick: () => (state.recording ? stopRecording() : startRecording()) }, '● Record');
  const fileInput = h('input', { type: 'file', accept: 'audio/*', hidden: true, onchange: (e) => e.target.files[0] && openFile(e.target.files[0]) });
  const bpmInput = h('input', { type: 'number', min: 40, max: 220, value: state.bpm, style: { width: '5em' }, onchange: (e) => { state.bpm = Number(e.target.value) || 90; requantize(); } });
  const head = h('div');
  const edit = h('div', { class: 'card edit-bar', hidden: true });
  const below = h('div', { class: 'below' });

  const side = h('aside', { class: 'sidebar' },
    h('h3', { class: 'side-title' }, 'Transcribe'),
    h('p', { class: 'muted small' }, 'Play a line into the mic (or open a recording) and get it back as tab – with key detection and suggestions. Works best with one clean note at a time.'),
    h('div', { class: 'opt' }, h('label', {}, 'Tempo (BPM)'), h('div', { class: 'row' }, bpmInput, h('button', { class: 'btn small', onclick: autoTempo, title: 'Estimate tempo from the notes' }, 'Auto'))),
    h('div', { class: 'opt' }, h('label', {}, 'Grid'), segmented([{ value: 0.5, label: '8ths' }, { value: 0.25, label: '16ths' }], state.grid, (v) => { state.grid = Number(v); requantize(); })),
    h('div', { class: 'opt' }, h('label', {}, 'Record length'), segmented([{ value: 2, label: '2 bars' }, { value: 4, label: '4' }, { value: 8, label: '8' }, { value: 16, label: '16' }], state.bars, (v) => { state.bars = Number(v); })),
    h('div', { class: 'opt' }, h('label', {}, 'Metronome while recording'), segmented([{ value: true, label: 'On' }, { value: false, label: 'Off' }], true, (v) => { state.click = v === true || v === 'true'; })),
    recBtn,
    h('button', { class: 'btn', style: { width: '100%', marginTop: '0.5rem' }, onclick: () => fileInput.click() }, '📂 Open audio file…'),
    fileInput,
    status);

  root.append(h('div', { class: 'practice-layout' }, side, h('div', { class: 'main' }, head, player.el, edit, h('div', { class: 'check-row' }, h('div', { class: 'card' }, h('h3', {}, 'How to get a clean transcription'), h('ul', { class: 'small' },
    h('li', {}, 'Play a little louder than usual and mute the other strings.'),
    h('li', {}, 'Use headphones if the metronome is on, so the mic hears only your instrument.'),
    h('li', {}, 'Pick the grid that matches your line: 8ths for simple grooves, 16ths for busier ones.'),
    h('li', {}, 'Wrong rhythm? Adjust tempo/grid or nudge the timing with ◀ ▶ below the tab – no need to re-record.'))), mp.el), below)));

  function latency() {
    return (settings.latencyMs || 0) / 1000;
  }

  async function startRecording() {
    if (!mic.active && !(await mp.enable())) return;
    player.stop();
    state.prev = { lick: state.lick, frames: state.frames, segments: state.segments, startTime: state.startTime, source: state.source, title: state.title };
    state.frames = [];
    state.segments = null;
    state.title = null;
    state.source = 'microphone';
    state.recording = true;
    const dummy = createLick({ title: 'recording', key: { tonic: 0 }, bpm: state.bpm, bars: state.bars, notes: [] });
    engine.clickOn = state.click;
    engine.bassOn = false;
    engine.play(dummy, { bpm: state.bpm, loop: false, countIn: 4, owner: 'transcribe', onEnd: () => stopRecording() });
    state.startTime = engine.beatToTime(0);
    state.unsub = mic.onFrame((f) => { if (state.recording) state.frames.push({ ...f, time: f.time - latency() }); });
    recBtn.textContent = '■ Stop';
    recBtn.classList.add('rec');
    state.liveTimer = setInterval(() => {
      const beat = engine.currentBeat();
      if (beat == null) return;
      status.textContent = beat < 0 ? `Count-in… ${Math.floor(beat + 4) + 1}` : `● Recording – bar ${Math.min(state.bars, Math.floor(beat / 4) + 1)} of ${state.bars}`;
      if (beat > 0) build({ live: true });
    }, 400);
  }

  function stopRecording() {
    if (!state.recording) return;
    state.recording = false;
    clearInterval(state.liveTimer);
    state.unsub?.();
    if (engine.owner === 'transcribe') engine.stop();
    engine.clickOn = settings.clickOn;
    recBtn.textContent = '● Record';
    recBtn.classList.remove('rec');
    build();
    if (state.lick) {
      status.textContent = `Done: ${state.lick.notes.length} notes. Play it back to check!`;
    } else {
      status.textContent = 'No clear notes heard – check the input level and try again.';
      if (state.prev?.lick) {
        Object.assign(state, state.prev);
        show(state.prev.lick);
      }
    }
  }

  async function openFile(file) {
    try {
      status.textContent = `Decoding ${file.name}…`;
      const ctx = engine.ensure();
      const audio = await ctx.decodeAudioData(await file.arrayBuffer());
      const maxSec = 90;
      const n = Math.min(audio.length, Math.round(maxSec * audio.sampleRate));
      const mono = new Float32Array(n);
      for (let c = 0; c < audio.numberOfChannels; c++) {
        const ch = audio.getChannelData(c);
        for (let i = 0; i < n; i++) mono[i] += ch[i] / audio.numberOfChannels;
      }
      status.textContent = 'Analysing… (runs locally)';
      await new Promise((r) => setTimeout(r, 30));
      state.frames = analyzeBuffer(mono, audio.sampleRate, INSTRUMENTS[instrumentOf(settings.tuning)].pitch);
      state.segments = segmentNotes(state.frames);
      state.source = `file: ${file.name}`;
      state.title = file.name.replace(/\.[^.]+$/, '');
      if (!state.segments.length) { status.textContent = 'No clear notes found in that file.'; return; }
      state.startTime = state.segments[0].start;
      state.bpm = estimateTempo(state.segments);
      bpmInput.value = state.bpm;
      build();
      status.textContent = `${file.name}: ${state.lick?.notes.length || 0} notes${audio.length > n ? ` (first ${maxSec}s)` : ''}. Tempo estimated – adjust if needed.`;
    } catch (e) {
      status.textContent = 'Could not read that file: ' + e.message;
      toast('Could not read audio file', 'error');
    } finally {
      fileInput.value = '';
    }
  }

  function build({ live = false } = {}) {
    const segments = live || !state.segments ? segmentNotes(state.frames) : state.segments;
    if (!live) state.segments = segments;
    const { lick } = transcribe(state.frames, {
      segments, bpm: state.bpm, grid: state.grid, startTime: state.startTime, tuning: settings.tuning,
      maxBars: state.source === 'microphone' ? state.bars : 32, source: state.source, title: state.title || undefined,
    });
    if (live) {
      if (lick) player.setLick(lick, { keepTempo: false });
      return;
    }
    show(lick);
  }

  function show(lick) {
    state.lick = lick;
    if (!lick) {
      head.replaceChildren();
      edit.hidden = true;
      below.replaceChildren();
      player.setLick(null);
      return;
    }
    player.setLick(lick);
    head.replaceChildren(lickHeader(lick, { actions: ['save', 'png', 'text', 'practice', 'check'] }));
    edit.hidden = false;
    const spb = 60 / state.bpm;
    edit.replaceChildren(
      h('b', {}, 'Fix it up:'),
      h('button', { class: 'btn small', title: 'Shift timing earlier by one grid step', onclick: () => { state.startTime += state.grid * spb; requantize(); } }, '◀ Earlier'),
      h('button', { class: 'btn small', title: 'Shift timing later by one grid step', onclick: () => { state.startTime -= state.grid * spb; requantize(); } }, 'Later ▶'),
      h('button', { class: 'btn small', onclick: () => { const t = octave(state.lick, -1); if (t) show(t); else toast('Out of range'); } }, 'Octave ↓'),
      h('button', { class: 'btn small', onclick: () => { const t = octave(state.lick, 1); if (t) show(t); else toast('Out of range'); } }, 'Octave ↑'),
      h('input', { type: 'text', value: lick.title, title: 'Title', style: { flex: '1', minWidth: '180px' }, onchange: (e) => { state.title = e.target.value; lick.title = e.target.value; head.replaceChildren(lickHeader(lick, { actions: ['save', 'png', 'text', 'practice', 'check'] })); } }));
    below.replaceChildren(renderSuggestions(lick, { onPick: show }) || '');
  }

  function requantize() {
    if (state.frames.length && !state.recording) build();
  }

  function autoTempo() {
    const segs = state.segments || segmentNotes(state.frames);
    if (!segs.length) { toast('Record or open something first'); return; }
    state.bpm = estimateTempo(segs);
    state.startTime = segs[0].start;
    bpmInput.value = state.bpm;
    build();
    toast(`Tempo ≈ ${state.bpm} BPM`);
  }

  return {
    player,
    enter() { if (mic.active) mp.enable(); },
    leave() { if (state.recording) stopRecording(); },
    shortcut(k) { if (k === 'r') { state.recording ? stopRecording() : startRecording(); return true; } return false; },
  };
}
