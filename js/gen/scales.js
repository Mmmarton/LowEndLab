// Scale runs: a scale shape played as a short melodic sequence that resolves with a hook,
// so it feels like a fill rather than a drill.

import { makeKey, TUNINGS, SCALES } from '../core/theory.js';
import { createLick } from '../core/lick.js';
import { registerGenerator, DIFFICULTY_OPTION, KEY_OPTION } from './registry.js';
import { choosePosition, lowestRootIndex } from './phrase.js';
import { pickTonic, pickBpm, baseInfo } from './common.js';

/** Index sequences over a box between lo and hi, always ending back on lo (the root). */
export const SEQUENCES = {
  straight: {
    name: 'Up & down',
    build(lo, hi) {
      const s = [];
      for (let i = lo; i <= hi; i++) s.push(i);
      for (let i = hi - 1; i >= lo; i--) s.push(i);
      return s;
    },
  },
  pedal: {
    name: 'Pedal root',
    build(lo, hi) {
      const s = [];
      for (let i = lo + 1; i <= hi; i++) s.push(lo, i);
      return s.concat(lo);
    },
  },
  threes: {
    name: 'Groups of 3',
    build(lo, hi) {
      const s = [];
      for (let i = lo; i <= hi - 2; i++) s.push(i, i + 1, i + 2);
      for (let i = hi; i >= lo + 2; i--) s.push(i, i - 1, i - 2);
      return s.concat(lo);
    },
  },
  thirds: {
    name: 'In thirds',
    build(lo, hi) {
      const s = [];
      for (let i = lo; i <= hi - 2; i++) s.push(i, i + 2);
      for (let i = hi; i >= lo + 2; i--) s.push(i, i - 2);
      return s.concat(lo);
    },
  },
  fours: {
    name: 'Groups of 4',
    build(lo, hi) {
      const s = [];
      for (let i = lo; i <= hi - 3; i++) s.push(i, i + 1, i + 2, i + 3);
      for (let i = hi; i >= lo + 3; i--) s.push(i, i - 1, i - 2, i - 3);
      return s.concat(lo);
    },
  },
  ladder: {
    name: 'Up 2, back 1',
    build(lo, hi) {
      const s = [lo];
      for (let i = lo; i + 2 <= hi; i++) s.push(i + 2, i + 1);
      s.push(hi);
      for (let i = hi; i - 2 >= lo; i--) s.push(i - 2, i - 1);
      return s.concat(lo);
    },
  },
  triads: {
    name: 'Triads (1-3-5)',
    build(lo, hi) {
      const s = [];
      for (let i = lo; i <= hi - 4; i++) s.push(i, i + 2, i + 4);
      for (let i = hi; i >= lo + 4; i--) s.push(i, i - 2, i - 4);
      return s.concat(lo);
    },
  },
  fourths: {
    name: 'In fourths',
    build(lo, hi) {
      const s = [];
      for (let i = lo; i <= hi - 3; i++) s.push(i, i + 3);
      for (let i = hi; i >= lo + 3; i--) s.push(i, i - 3);
      return s.concat(lo);
    },
  },
};

const PENTA = ['minorPentatonic', 'majorPentatonic'];
const LEVEL = {
  entry: { scales: PENTA, seqs: ['straight'], tonics: [4, 9, 2, 7], bpm: [56, 72], notesAbove: 0, step: 1 },
  beginner: { scales: [...PENTA, 'major', 'minor'], seqs: ['straight', 'pedal'], tonics: [4, 9, 2, 7, 0, 5], bpm: [60, 80], notesAbove: 0 },
  intermediate: { scales: [...PENTA, 'major', 'minor', 'dorian', 'mixolydian', 'blues', 'majorBlues'], seqs: ['straight', 'thirds', 'pedal', 'ladder', 'triads'], tonics: [4, 9, 2, 7, 0, 5, 10], bpm: [72, 96], notesAbove: 3 },
  advanced: { scales: Object.keys(SCALES), seqs: ['threes', 'fours', 'fourths', 'triads', 'thirds', 'ladder'], tonics: [4, 9, 2, 7, 0, 5, 10, 11, 3, 8], bpm: [80, 104], notesAbove: 99 },
};

export function generateScaleRun(opts, rng) {
  const difficulty = opts.difficulty;
  const lv = LEVEL[difficulty] || LEVEL.intermediate;
  const tuning = TUNINGS[opts.tuning] || TUNINGS.bass4;
  const scaleId = opts.scale && opts.scale !== 'random' ? opts.scale : rng.pick(lv.scales);
  const seqId = opts.pattern && opts.pattern !== 'random' ? opts.pattern : rng.pick(lv.seqs);
  const key = makeKey(pickTonic(rng, opts.key, lv.tonics), scaleId);
  const position = choosePosition(rng, tuning, key, difficulty);
  const box = position.box;
  const lo = lowestRootIndex(box, key);
  const octave = box.findIndex((n) => n.midi === box[lo].midi + 12);
  // beginners: one octave; intermediate: a few notes past it; advanced: up to two octaves
  const twoOct = box.findIndex((n) => n.midi >= box[lo].midi + 24);
  const top = twoOct > 0 ? twoOct : box.length - 1;
  const hi = octave > 0 ? Math.min(top, octave + lv.notesAbove) : top;
  const seq = SEQUENCES[seqId].build(lo, Math.max(hi, lo + 3 < box.length ? lo + 3 : box.length - 1));

  // 16ths only for intermediate dense patterns; otherwise 8ths.
  const step = lv.step || (difficulty === 'advanced' && ['threes', 'fours', 'triads', 'ladder'].includes(seqId) ? 0.25 : 0.5);
  const notes = [];
  seq.forEach((idx, i) => notes.push({ t: i * step, d: step, ...box[idx], tech: null }));
  // Hook ending: final root lands on the next beat and rings.
  const last = notes[notes.length - 1];
  last.t = Math.ceil(last.t - 1e-6);
  if (notes.length > 1) {
    const prev = notes[notes.length - 2];
    prev.d = last.t - prev.t;
  }
  let bars = Math.ceil((last.t + 1) / 4 - 1e-6);
  last.d = Math.min(2, bars * 4 - last.t);
  if (last.d < 1) { bars += 1; last.d = 1; }

  return createLick({
    title: `${key.tonicName} ${SCALES[scaleId].name.toLowerCase()} – ${SEQUENCES[seqId].name.toLowerCase()}`,
    topic: 'scales',
    style: null,
    difficulty,
    tuning: tuning.id,
    key,
    bpm: pickBpm(rng, lv.bpm) - (step === 0.25 ? 12 : 0),
    bars,
    notes,
    info: baseInfo({ key, position, difficulty, notes, extra: [
      { label: 'Pattern', value: SEQUENCES[seqId].name },
      { label: 'Fingering', value: `One finger per fret: index on fret ${Math.max(1, position.lo)}` },
    ] }),
    tips: [
      'Say the note names (or scale degrees) out loud as you play – it locks the shape into memory.',
      'Watch the fretboard: the bright dots are the whole shape, the root is highlighted.',
      step === 0.25 ? 'Start slower with the tempo slider, then let the speed trainer push you.' : 'Keep every note the same length and volume before speeding up.',
    ],
    meta: { box, showBox: true, position: { name: position.name, lo: position.lo, hi: position.hi } },
  });
}

registerGenerator({
  id: 'scale-runs',
  topic: 'scales',
  name: 'Scale runs',
  description: 'Learn a shape by playing it as a melodic sequence.',
  options: [
    { id: 'scale', label: 'Scale', choices: [{ value: 'random', label: '🎲 Random' }, ...Object.entries(SCALES).map(([id, s]) => ({ value: id, label: s.name }))], default: 'random' },
    { id: 'pattern', label: 'Pattern', choices: [{ value: 'random', label: '🎲 Random' }, ...Object.entries(SEQUENCES).map(([id, s]) => ({ value: id, label: s.name }))], default: 'random' },
    DIFFICULTY_OPTION,
    KEY_OPTION,
  ],
  generate: generateScaleRun,
});
