// Transcription: pitch frames → note segments → quantised notes → tab (a normal lick).
// Pure and DOM-free; used for live mic recordings and imported audio files.

import { detectKey, makeKey, TUNINGS, noteName } from '../core/theory.js';
import { fingerMidis } from '../core/fingering.js';
import { createLick } from '../core/lick.js';
import { rateLick, levelFor } from '../core/difficulty.js';

const median = (a) => {
  const s = a.slice().sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)];
};

/**
 * Group frames ({ time, midi|null, clarity, rms }) into notes.
 * A note ends on silence, on a stable pitch change, or on a re-attack (level dip then rise).
 * @returns [{ start, end, midi }]  (seconds)
 */
export function segmentNotes(frames, { minDur = 0.07, tol = 0.6, minClarity = 0.5 } = {}) {
  const segs = [];
  let cur = null;
  let pending = 0; // consecutive frames that disagree with the current note
  let quiet = 0;
  const close = (endTime) => {
    if (cur && endTime - cur.start >= minDur && cur.midis.length >= 2) segs.push({ start: cur.start, end: endTime, midi: Math.round(median(cur.midis)) });
    cur = null;
    pending = 0;
  };
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    const voiced = f.midi != null && f.clarity >= minClarity;
    if (!voiced) {
      quiet++;
      if (cur && quiet >= 2) close(frames[i - 1].time);
      continue;
    }
    quiet = 0;
    const level = f.env ?? f.rms;
    if (!cur) {
      cur = { start: f.time, midis: [f.midi], peak: level, dipped: false };
      continue;
    }
    const ref = median(cur.midis.slice(-6));
    const diff = Math.abs(f.midi - ref);
    // octave jumps for a single frame are detector glitches – ignore them
    const glitch = Math.abs(diff - 12) < tol && pending === 0;
    if (diff > tol && !glitch) {
      pending++;
      if (pending >= 2) {
        const startNew = frames[i - 1].time;
        close(startNew);
        cur = { start: startNew, midis: [frames[i - 1].midi, f.midi], peak: level, dipped: false };
      }
      continue;
    }
    pending = 0;
    // re-attack of the same pitch: level falls well below its peak, then jumps back up
    if (level < cur.peak * 0.45) { cur.dipped = true; cur.low = Math.min(cur.low ?? level, level); }
    else if (cur.dipped && level > Math.max(cur.peak * 0.6, (cur.low ?? 0) * 2.5)) {
      close(f.time);
      cur = { start: f.time, midis: [f.midi], peak: level, dipped: false };
      continue;
    }
    cur.peak = Math.max(cur.peak, level);
    if (!glitch) cur.midis.push(f.midi);
  }
  if (cur) close(frames[frames.length - 1].time);
  return segs;
}

/** Guess a tempo (BPM) from note onsets: the tempo whose 8th-note grid fits best. */
export function estimateTempo(segs, { min = 60, max = 160 } = {}) {
  if (segs.length < 3) return 90;
  const onsets = segs.map((s) => s.start);
  let best = 90, bestScore = -Infinity;
  for (let bpm = min; bpm <= max; bpm += 1) {
    const step = 60 / bpm / 2;
    let score = 0;
    for (let i = 1; i < onsets.length; i++) {
      const r = (onsets[i] - onsets[0]) / step;
      const err = r - Math.round(r);
      score += Math.exp(-(err * err) / 0.02);
    }
    score -= Math.abs(bpm - 100) * 0.004 * onsets.length; // gentle preference for common tempos
    if (score > bestScore) { bestScore = score; best = bpm; }
  }
  return best;
}

/** Snap segments to a beat grid. startTime = time of beat 0. */
export function quantize(segs, { bpm, startTime, grid = 0.25, maxBeats = 64 } = {}) {
  const spb = 60 / bpm;
  const snap = (sec) => Math.round(((sec - startTime) / spb) / grid) * grid;
  let notes = segs.map((s) => ({ t: snap(s.start), end: snap(s.end), midi: s.midi, len: s.end - s.start }))
    .filter((n) => n.t >= 0 && n.t < maxBeats)
    .map((n) => ({ t: n.t, d: Math.max(grid, n.end - n.t), midi: n.midi, len: n.len }));
  // two notes in one slot: keep the longer one
  notes.sort((a, b) => a.t - b.t || b.len - a.len);
  notes = notes.filter((n, i) => i === 0 || n.t !== notes[i - 1].t);
  notes.forEach((n, i) => {
    const next = notes[i + 1];
    if (next && n.t + n.d > next.t) n.d = next.t - n.t;
  });
  return notes.map(({ t, d, midi }) => ({ t, d, midi }));
}

/**
 * Full pipeline. opts: { bpm ('auto' or number), grid, startTime ('first' or seconds), tuning, source }
 * Returns { lick, segments, bpm, keyCandidates } or { lick: null } if nothing was heard.
 */
export function transcribe(frames, opts = {}) {
  const segments = opts.segments || segmentNotes(frames);
  if (!segments.length) return { lick: null, segments, bpm: null, keyCandidates: [] };
  const bpm = opts.bpm === 'auto' || !opts.bpm ? estimateTempo(segments) : Number(opts.bpm);
  const startTime = opts.startTime === 'first' || opts.startTime == null ? segments[0].start : opts.startTime;
  const grid = opts.grid || 0.25;
  const q = quantize(segments, { bpm, startTime, grid, maxBeats: (opts.maxBars || 16) * 4 });
  if (!q.length) return { lick: null, segments, bpm, keyCandidates: [] };
  const tuning = TUNINGS[opts.tuning] || TUNINGS.bass4;
  const placed = fingerMidis(q.map((n) => n.midi), tuning, { maxFret: 15 });
  const notes = q.map((n, i) => ({ t: n.t, d: n.d, ...placed[i], tech: null }));
  const keyCandidates = detectKey(notes.map((n) => ({ midi: n.midi, d: n.d })));
  const best = keyCandidates[0];
  const key = makeKey(best.tonic, best.mode === 'minor' ? 'minor' : 'major');
  const alt = keyCandidates.slice(1, 3).map((k) => makeKey(k.tonic, k.mode === 'minor' ? 'minor' : 'major').name);
  const bars = Math.max(1, Math.ceil((notes[notes.length - 1].t + notes[notes.length - 1].d) / 4 - 1e-6));
  const range = `${noteName(Math.min(...notes.map((n) => n.midi)), key.flats)}–${noteName(Math.max(...notes.map((n) => n.midi)), key.flats)}`;
  const stamp = new Date().toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const lick = createLick({
    title: opts.title || `Transcription ${stamp}`,
    topic: 'transcribed',
    tuning: tuning.id,
    key,
    bpm,
    bars,
    notes,
    info: [
      { label: 'Key (detected)', value: key.name },
      { label: 'Could also be', value: alt.join(', ') },
      { label: 'Tempo', value: `${bpm} BPM${opts.bpm === 'auto' ? ' (estimated)' : ''}` },
      { label: 'Grid', value: grid === 0.25 ? '16th notes' : grid === 0.5 ? '8th notes' : `${grid} beat` },
      { label: 'Notes', value: `${notes.length} (${range})` },
      { label: 'Source', value: opts.source || 'microphone' },
    ],
    tips: [
      'Play it back and compare with what you played – fix the grid or tempo if the rhythm looks off.',
      `Key guess: ${key.name}. If it sounds wrong, it might be ${alt[0]}.`,
    ],
    meta: {},
  });
  lick.rating = rateLick(lick);
  lick.difficulty = levelFor(lick.rating);
  return { lick, segments, bpm, keyCandidates };
}
