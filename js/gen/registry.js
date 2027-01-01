// Generator registry – the extension point for new exercise types.
//
// A generator is:
// {
//   id: 'groove-licks', topic: 'licks', name, description,
//   options: [{ id, label, choices: [{ value, label }], default }],
//   instruments: ['guitar'] (optional – default: every instrument),
//   generate(opts, rng) → lick   (see core/lick.js)
// }
// generate() keeps rolling until the lick's difficulty rating fits the requested
// level, so levels mean the same thing for every generator.
// Register it (see gen/index.js) and it shows up in the UI automatically.

import { createRng, newSeed } from '../core/rng.js';
import { rateLick, bandDistance } from '../core/difficulty.js';
import { LEVELS, levelName } from '../core/lick.js';
import { instrumentOf } from '../core/theory.js';

const generators = new Map();

/** Topics shown in the Practice sidebar, in order. */
export const TOPICS = [
  { id: 'licks', name: 'Licks', icon: '🎸', blurb: 'Short, catchy riffs in different styles. The fun way to build vocabulary.' },
  { id: 'scales', name: 'Scales', icon: '🪜', blurb: 'Scale shapes turned into little runs that end with a hook.' },
  { id: 'speed', name: 'Speed', icon: '⚡', blurb: 'Repeating bursts for clean, fast fingers. Use the speed trainer!' },
  { id: 'grooves', name: 'Chord grooves', icon: '🔁', blurb: 'Lines over chord changes, from roots to walking.' },
  { id: 'chords', name: 'Chords & strumming', icon: '🎶', blurb: 'Chord shapes and strum patterns over real progressions.' },
];

export function registerGenerator(gen) {
  if (!gen.id || !gen.topic || typeof gen.generate !== 'function') throw new Error('Invalid generator');
  generators.set(gen.id, gen);
  return gen;
}

export const getGenerator = (id) => generators.get(id);
const fitsInstrument = (g, instrument) => !instrument || !g.instruments || g.instruments.includes(instrument);
export const listGenerators = (topic, instrument = null) => [...generators.values()].filter((g) => (!topic || g.topic === topic) && fitsInstrument(g, instrument));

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
  const rng = createRng(seed);
  const level = LEVELS.includes(options.difficulty) ? options.difficulty : null;
  let best = null;
  for (let attempt = 0; attempt < (level && gen.rated !== false ? 30 : 1); attempt++) {
    const l = gen.generate(options, rng);
    const rating = rateLick(l);
    const dist = level ? bandDistance(rating, level) : 0;
    if (!best || dist < best.dist) best = { lick: l, rating, dist };
    if (dist === 0) break;
  }
  const lick = best.lick;
  lick.rating = best.rating;
  const levelInfo = lick.info.find((i) => i.label === 'Level');
  if (levelInfo) levelInfo.value = `${levelName(lick.difficulty)} · ${lick.rating.toFixed(1)}/10`;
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
    { value: 'entry', label: 'Entry' },
    { value: 'beginner', label: 'Beginner' },
    { value: 'intermediate', label: 'Intermediate' },
    { value: 'advanced', label: 'Advanced' },
  ],
  default: 'beginner',
};

const KEY_LABELS = ['C', 'C♯/D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
/** Instrument a generator is asked to write for. */
export const instrumentFor = (opts) => instrumentOf(opts.tuning || 'bass4');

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
