// Speed bursts: compact repeating patterns that sound like real riffs.
// Pair them with the speed trainer (auto tempo ramp) in the player.

import { makeKey, TUNINGS, mod12, fretForPc, fretMidi } from '../core/theory.js';
import { createLick } from '../core/lick.js';
import { registerGenerator, DIFFICULTY_OPTION, KEY_OPTION } from './registry.js';
import { choosePosition, lowestRootIndex } from './phrase.js';
import { pickTonic, pickBpm, baseInfo } from './common.js';

// Chord-root movements (semitones from tonic) that make bursts sound like songs.
const MOVES = {
  minor: [[0, 0, 10, 10], [0, 8, 10, 0], [0, 5, 7, 0], [0, 10, 8, 10]],
  major: [[0, 5, 7, 0], [0, 7, 9, 5], [0, 0, 5, 7], [0, 9, 5, 7]],
};

/** Place a chord root on the lowest two strings, as close as possible to `home`. */
function rootSpot(tuning, pc, home) {
  let best = null;
  for (const s of [0, 1]) {
    for (const f of [fretForPc(tuning, s, pc, 0), fretForPc(tuning, s, pc, 0) + 12]) {
      const cost = Math.abs(f - home) + (f > 12 ? 4 : 0);
      if (!best || cost < best.cost) best = { string: s, fret: f, cost };
    }
  }
  return best;
}

const at = (tuning, string, fret) => ({ string, fret, midi: fretMidi(tuning, string, fret) });
/** Spot `interval` semitones above a root, `strings` strings higher (works for any tuning). */
const above = (tuning, sp, strings, interval) =>
  at(tuning, sp.string + strings, sp.fret + tuning.strings[sp.string] + interval - tuning.strings[sp.string + strings]);

export const SPEED_PATTERNS = {
  sequence: {
    name: 'Scale sequence',
    blurb: 'Four-note groups climbing the box, then tumbling home.',
    build({ rng, tuning, key, difficulty, step }) {
      const position = choosePosition(rng, tuning, key, difficulty);
      const box = position.box;
      const r = lowestRootIndex(box, key);
      const slots = 8 / step - 1 / step; // two bars minus the final beat
      const top = box.length - 1;
      const seq = [];
      for (let k = 0; seq.length < slots / 2; k++) {
        const s = Math.min(r + k, top - 3);
        seq.push(s, s + 1, s + 2, s + 3);
      }
      const peak = seq[seq.length - 1];
      for (let k = 0; seq.length < slots; k++) {
        const s = Math.max(peak - k, 3);
        seq.push(s, s - 1, s - 2, s - 3);
      }
      const notes = seq.slice(0, slots).map((i, n) => ({ t: n * step, d: step, ...box[i] }));
      notes.push({ t: 7, d: 1, ...box[r] });
      return { notes, position };
    },
  },
  octaves: {
    name: 'Octave pump',
    blurb: 'Root–octave bounces following the chords.',
    build({ rng, tuning, key, step }) {
      const move = rng.pick(MOVES[key.family === 'major' ? 'major' : 'minor']);
      const home = rootSpot(tuning, key.tonic, 5).fret;
      const notes = [];
      move.forEach((semi, bar2) => {
        const sp = rootSpot(tuning, mod12(key.tonic + semi), home);
        for (let t = 0; t < 2; t += step) {
          const up = Math.round(t / step) % 2 === 1;
          notes.push({ t: bar2 * 2 + t, d: step, ...(up ? above(tuning, sp, 2, 12) : at(tuning, sp.string, sp.fret)) });
        }
      });
      return { notes };
    },
  },
  arpeggio: {
    name: 'Root–fifth–octave',
    blurb: 'String-crossing 1-5-8-5 shapes – the bass player\'s bread and butter.',
    build({ rng, tuning, key, step }) {
      const move = rng.pick(MOVES[key.family === 'major' ? 'major' : 'minor']);
      const home = rootSpot(tuning, key.tonic, 5).fret;
      const notes = [];
      const shape = [[0, 0], [1, 7], [2, 12], [1, 7]]; // [string offset, interval]
      move.forEach((semi, bar2) => {
        const sp = rootSpot(tuning, mod12(key.tonic + semi), home);
        let n = 0;
        for (let t = 0; t < 2; t += step, n++) {
          const [ds, iv] = shape[n % 4];
          notes.push({ t: bar2 * 2 + t, d: step, ...above(tuning, sp, ds, iv) });
        }
      });
      return { notes };
    },
  },
  gallop: {
    name: 'Gallop',
    blurb: 'Rock gallop rhythm (8th + two 16ths) driving through the changes.',
    build({ rng, tuning, key, difficulty }) {
      const move = rng.pick(MOVES[key.family === 'major' ? 'major' : 'minor']);
      const home = rootSpot(tuning, key.tonic, 5).fret;
      const cell = difficulty !== 'advanced' ? [[0, 0.5], [0.5, 0.5]] : [[0, 0.5], [0.5, 0.25], [0.75, 0.25]];
      const notes = [];
      move.forEach((semi, bar2) => {
        const sp = rootSpot(tuning, mod12(key.tonic + semi), home);
        for (let beat = 0; beat < 2; beat++) {
          for (const [o, d] of cell) notes.push({ t: bar2 * 2 + beat + o, d, ...at(tuning, sp.string, sp.fret) });
        }
      });
      return { notes };
    },
  },
};

const LEVEL = {
  entry: { step: 0.5, tonics: [4, 9, 2, 7], bpm: [44, 54] },
  beginner: { step: 0.5, tonics: [4, 9, 2, 7], bpm: [60, 78] },
  intermediate: { step: 0.5, tonics: [4, 9, 2, 7, 0, 5], bpm: [96, 126] },
  advanced: { step: 0.25, tonics: [4, 9, 2, 7, 0, 5, 11], bpm: [76, 104] },
};

export function generateSpeedBurst(opts, rng) {
  const difficulty = opts.difficulty;
  const lv = LEVEL[difficulty] || LEVEL.intermediate;
  const tuning = TUNINGS[opts.tuning] || TUNINGS.bass4;
  const patId = opts.pattern && opts.pattern !== 'random' ? opts.pattern : rng.pick(Object.keys(SPEED_PATTERNS));
  const pat = SPEED_PATTERNS[patId];
  const scaleId = rng.pick(['minorPentatonic', 'minor', 'majorPentatonic', 'dorian']);
  const key = makeKey(pickTonic(rng, opts.key, lv.tonics), scaleId);
  const { notes, position } = pat.build({ rng, tuning, key, difficulty, step: lv.step });
  const bpm = pickBpm(rng, lv.bpm);
  const nps = (bpm / 60 / (patId === 'gallop' && difficulty === 'advanced' ? 1 / 3 : lv.step)).toFixed(1);
  return createLick({
    title: `${pat.name} in ${key.tonicName}`,
    topic: 'speed',
    difficulty,
    tuning: tuning.id,
    key,
    bpm,
    bars: 2,
    notes: notes.map((n) => ({ ...n, tech: null })),
    info: baseInfo({ key, position, difficulty, notes, extra: [
      { label: 'Pattern', value: pat.name },
      { label: 'Speed', value: `≈${nps} notes/sec at ${bpm} BPM` },
    ] }),
    tips: [
      pat.blurb,
      'Turn on the speed trainer: start ~20 BPM lower and let it climb as you nail each loop.',
      tuning.instrument === 'guitar' ? 'Strict alternate picking (down, up, down…). Small motions from the wrist; stay relaxed.' : 'Strictly alternate plucking fingers (index, middle, index…). Stay relaxed – tension kills speed.',
    ],
    meta: position ? { box: position.box, position: { name: position.name, lo: position.lo, hi: position.hi } } : {},
  });
}

registerGenerator({
  id: 'speed-bursts',
  topic: 'speed',
  name: 'Speed bursts',
  description: 'Short repeating riffs to build clean speed.',
  options: [
    { id: 'pattern', label: 'Pattern', choices: [{ value: 'random', label: '🎲 Random' }, ...Object.entries(SPEED_PATTERNS).map(([id, p]) => ({ value: id, label: p.name }))], default: 'random' },
    DIFFICULTY_OPTION,
    KEY_OPTION,
  ],
  generate: generateSpeedBurst,
});
