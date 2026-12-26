// Generator registry – the extension point for new exercise types.
//
// A generator is:
// {
//   id: 'groove-licks', topic: 'licks', name, description,
//   options: [{ id, label, choices: [{ value, label }], default }],
//   generate(opts, rng) → lick   (see core/lick.js)
// }
// Register it (see gen/index.js) and it shows up in the UI automatically.

import { createRng, newSeed } from '../core/rng.js';

const generators = new Map();

/** Topics shown in the Practice sidebar, in order. */
export const TOPICS = [
  { id: 'licks', name: 'Licks', icon: '🎸', blurb: 'Short, catchy riffs in different styles. The fun way to build vocabulary.' },
  { id: 'scales', name: 'Scales', icon: '🪜', blurb: 'Scale shapes turned into little runs that end with a hook.' },
  { id: 'speed', name: 'Speed', icon: '⚡', blurb: 'Repeating bursts for clean, fast fingers. Use the speed trainer!' },
  { id: 'grooves', name: 'Chord grooves', icon: '🔁', blurb: 'Bass lines over chord changes, from roots to walking.' },
];

export function registerGenerator(gen) {
  if (!gen.id || !gen.topic || typeof gen.generate !== 'function') throw new Error('Invalid generator');
  generators.set(gen.id, gen);
  return gen;
}

export const getGenerator = (id) => generators.get(id);
export const listGenerators = (topic) => [...generators.values()].filter((g) => !topic || g.topic === topic);

export function defaultOptions(gen) {
  const o = {};
  for (const opt of gen.options || []) o[opt.id] = opt.default ?? opt.choices[0].value;
  return o;
}

/** Run a generator with a (new or given) seed. Same seed + options → same lick. */
export function generate(id, opts = {}) {
  const gen = generators.get(id);
  if (!gen) throw new Error(`Unknown generator ${id}`);
  const seed = opts.seed ?? newSeed();
  const options = { ...defaultOptions(gen), ...opts, seed };
  const lick = gen.generate(options, createRng(seed));
  lick.seed = seed;
  lick.generator = id;
  lick.options = options;
  return lick;
}

// ---- shared option definitions

export const DIFFICULTY_OPTION = {
  id: 'difficulty',
  label: 'Level',
  choices: [
    { value: 'beginner', label: 'Beginner' },
    { value: 'intermediate', label: 'Intermediate' },
  ],
  default: 'beginner',
};

const KEY_LABELS = ['C', 'C♯/D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
export const KEY_OPTION = {
  id: 'key',
  label: 'Key',
  choices: [{ value: 'random', label: '🎲 Random' }, ...KEY_LABELS.map((l, i) => ({ value: String(i), label: l }))],
  default: 'random',
};

export const BARS_OPTION = {
  id: 'bars',
  label: 'Length',
  choices: [
    { value: '1', label: '1 bar' },
    { value: '2', label: '2 bars' },
    { value: '4', label: '4 bars' },
  ],
  default: '2',
};
