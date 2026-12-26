// The Lick model – the single data structure every part of the app speaks.
//
// lick = {
//   id, title, topic ('licks'|'scales'|'speed'|'progressions'|'transcribed'|…),
//   style, difficulty ('beginner'|'intermediate'), seed,
//   key: makeKey(...)            primary key
//   tuning: 'bass4'              id into TUNINGS
//   bpm, timeSig: [4, 4], swing: 0..1 (0 = straight, 1 = full triplet swing)
//   bars,                        total length in bars
//   notes: [{ t, d, string, fret, midi, tech }]
//        t/d in beats; string 0 = lowest; tech: null | 'h' | 'p' | '/' | '\\' | 'x' (ghost)
//   chords: [{ t, d, name, roman?, key? }]   optional harmony shown above the tab
//   keyChanges: [{ t, key }]                  optional (progressions)
//   info: [{ label, value }]                  facts displayed with the exercise
//   tips: [string]                            practice hints
//   meta: {}                                  generator specific extras (e.g. shape notes)
// }

import { TUNINGS } from './theory.js';

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function beatsPerBar(lick) {
  return lick.timeSig ? lick.timeSig[0] : 4;
}

export function totalBeats(lick) {
  return lick.bars * beatsPerBar(lick);
}

export function tuningOf(lick) {
  return TUNINGS[lick.tuning] || TUNINGS.bass4;
}

export function createLick(fields) {
  const lick = {
    id: uid(),
    title: 'Untitled lick',
    topic: 'licks',
    style: null,
    difficulty: 'beginner',
    seed: null,
    tuning: 'bass4',
    bpm: 90,
    timeSig: [4, 4],
    swing: 0,
    bars: 1,
    notes: [],
    chords: [],
    keyChanges: [],
    info: [],
    tips: [],
    meta: {},
    ...fields,
  };
  lick.notes = lick.notes
    .map((n) => ({ tech: null, ...n }))
    .sort((a, b) => a.t - b.t || a.string - b.string);
  return lick;
}

export function cloneLick(lick, overrides = {}) {
  const copy = JSON.parse(JSON.stringify(lick));
  return { ...copy, id: uid(), ...overrides };
}

/** Sanity check used by tests and when importing library files. Returns list of problems. */
export function validateLick(lick) {
  const problems = [];
  const tuning = tuningOf(lick);
  const end = totalBeats(lick) + 1e-6;
  if (!lick.key || typeof lick.key.tonic !== 'number') problems.push('missing key');
  if (!(lick.bpm > 0)) problems.push('bad bpm');
  lick.notes.forEach((n, i) => {
    if (!(n.d > 0)) problems.push(`note ${i}: non-positive duration`);
    if (n.t < -1e-6 || n.t + n.d > end) problems.push(`note ${i}: outside lick (${n.t}+${n.d} > ${end})`);
    if (n.string < 0 || n.string >= tuning.strings.length) problems.push(`note ${i}: bad string ${n.string}`);
    if (n.fret < 0 || n.fret > 24) problems.push(`note ${i}: bad fret ${n.fret}`);
    if (tuning.strings[n.string] + n.fret !== n.midi) problems.push(`note ${i}: midi mismatch`);
  });
  for (let i = 1; i < lick.notes.length; i++) {
    const a = lick.notes[i - 1], b = lick.notes[i];
    if (a.t + a.d > b.t + 1e-6) problems.push(`note ${i - 1} overlaps note ${i}`);
  }
  return problems;
}
