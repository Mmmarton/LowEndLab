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
};

const LEVEL = {
  beginner: { scales: ['minorPentatonic', 'majorPentatonic', 'major', 'minor'], seqs: ['straight', 'pedal', 'thirds'], tonics: [4, 9, 2, 7, 0, 5], bpm: [64, 84] },
  intermediate: { scales: ['minorPentatonic', 'majorPentatonic', 'major', 'minor', 'dorian', 'mixolydian', 'blues'], seqs: ['straight', 'threes', 'thirds', 'fours', 'pedal'], tonics: [4, 9, 2, 7, 0, 5, 10, 11, 3], bpm: [76, 100] },
};

export function generateScaleRun(opts, rng) {
  const difficulty = opts.difficulty;
  const lv = LEVEL[difficulty];
  const tuning = TUNINGS[opts.tuning] || TUNINGS.bass4;
  const scaleId = opts.scale && opts.scale !== 'random' ? opts.scale : rng.pick(lv.scales);
  const seqId = opts.pattern && opts.pattern !== 'random' ? opts.pattern : rng.pick(lv.seqs);
  const key = makeKey(pickTonic(rng, opts.key, lv.tonics), scaleId);
  const position = choosePosition(rng, tuning, key, difficulty);
  const box = position.box;
  const lo = lowestRootIndex(box, key);
  const octave = box.findIndex((n) => n.midi === box[lo].midi + 12);
  const hi = difficulty === 'beginner' && octave > 0 ? octave : box.length - 1;
  const seq = SEQUENCES[seqId].build(lo, Math.max(hi, lo + 3 < box.length ? lo + 3 : box.length - 1));

  // 16ths only for intermediate dense patterns; otherwise 8ths.
  const step = difficulty === 'intermediate' && ['threes', 'fours'].includes(seqId) ? 0.25 : 0.5;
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
