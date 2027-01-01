// Chords & strumming (guitar): chord shapes strummed in rhythm over real progressions.
// A strum is several notes starting together (one per string); down-strums hit
// all strings of the shape, up-strums only the top ones, 'x' strums are muted chucks.
//
// Levels: entry = power chords, whole/half notes · beginner = open chords, quarters ·
// intermediate = open + 7th chords, 8th-note strum patterns · advanced = barre chords
// anywhere, 16th funk strums with chucks and two chords per bar.

import { makeKey, mod12, pcName, TUNINGS, CHORD_QUALITIES, isGuitar } from '../core/theory.js';
import { createLick, levelName } from '../core/lick.js';
import { registerGenerator, DIFFICULTY_OPTION, KEY_OPTION } from './registry.js';
import { PROGRESSIONS, buildPlan } from './progressions.js';
import { pickBpm, byLevel } from './common.js';

const X = -1; // muted string
// Open shapes for standard tuning, low E → high e. Keyed by chord name.
export const OPEN_SHAPES = {
  E5: [0, 2, 2, X, X, X], A5: [X, 0, 2, 2, X, X], D5: [X, X, 0, 2, 3, X], G5: [3, 5, 5, X, X, X],
  Em: [0, 2, 2, 0, 0, 0], Am: [X, 0, 2, 2, 1, 0], Dm: [X, X, 0, 2, 3, 1],
  E: [0, 2, 2, 1, 0, 0], A: [X, 0, 2, 2, 2, 0], D: [X, X, 0, 2, 3, 2], G: [3, 2, 0, 0, 0, 3], C: [X, 3, 2, 0, 1, 0],
  E7: [0, 2, 0, 1, 0, 0], A7: [X, 0, 2, 0, 2, 0], D7: [X, X, 0, 2, 1, 2], G7: [3, 2, 0, 0, 0, 1], B7: [X, 2, 1, 2, 0, 2], C7: [X, 3, 2, 3, 1, 0],
  Am7: [X, 0, 2, 0, 1, 0], Em7: [0, 2, 0, 0, 0, 0], Dm7: [X, X, 0, 2, 1, 1],
  Cmaj7: [X, 3, 2, 0, 0, 0], Fmaj7: [X, X, 3, 2, 1, 0], Amaj7: [X, 0, 2, 1, 2, 0], Dmaj7: [X, X, 0, 2, 2, 2], Gmaj7: [3, 2, 0, 0, 0, 2],
};
// Movable barre shapes: offsets from the barre fret; root on the E string (E-form) or A string (A-form).
const BARRE = {
  maj: [{ root: 0, frets: [0, 2, 2, 1, 0, 0] }, { root: 1, frets: [X, 0, 2, 2, 2, 0] }],
  min: [{ root: 0, frets: [0, 2, 2, 0, 0, 0] }, { root: 1, frets: [X, 0, 2, 2, 1, 0] }],
  dom7: [{ root: 0, frets: [0, 2, 0, 1, 0, 0] }, { root: 1, frets: [X, 0, 2, 0, 2, 0] }],
  min7: [{ root: 0, frets: [0, 2, 0, 0, 0, 0] }, { root: 1, frets: [X, 0, 2, 0, 1, 0] }],
  maj7: [{ root: 1, frets: [X, 0, 2, 1, 2, 0] }, { root: 0, frets: [0, X, 1, 1, 0, X] }],
  hdim: [{ root: 1, frets: [X, 0, 1, 0, 1, X] }, { root: 0, frets: [0, X, 0, 0, X, X] }],
  pow: [{ root: 0, frets: [0, 2, 2, X, X, X] }, { root: 1, frets: [X, 0, 2, 2, X, X] }],
  dim: [{ root: 1, frets: [X, 0, 1, 2, 1, X] }],
};
const STD = TUNINGS.guitar6.strings;

/** Pattern steps are 16ths: D down, U up, x muted chuck, - hold, . rest */
export const STRUMS = {
  entry: { 'D---------------': 2, 'D-------D-------': 3 },
  beginner: { 'D---D---D---D---': 4, 'D-------D---D---': 2, 'D---D---D-------': 1 },
  intermediate: { 'D---D-U---U-D-U-': 4, 'D-D-U---U-D-U---': 2, 'D-U-D-U-D-U-D-U-': 2, 'D---D-U-D---D-U-': 2 },
  advanced: { 'D.xUD.UxD.xUD.Ux': 3, 'D-xUD-UxD-xUDUxU': 2, 'D--UD-UD-UDU-DU-': 2, 'D.UxD.UxD.UxD.Ux': 2 },
};

/** Fret a standard-tuning shape on any guitar tuning: keep pitches, mute what no longer fits. */
function placeShape(frets, tuning) {
  const extra = tuning.strings.length - 6; // 7-string: an extra low string, unused
  const shift = tuning.strings[extra] - STD[0];
  const uniform = STD.every((p, i) => tuning.strings[i + extra] - p === shift);
  const out = [];
  frets.forEach((f, i) => {
    if (f === X) return;
    const string = i + extra;
    // uniformly shifted tunings (e.g. half step down) keep the shape; others keep the pitch
    const fret = uniform ? f : STD[i] + f - tuning.strings[string];
    if (fret >= 0 && fret <= 17) out.push({ string, fret, midi: tuning.strings[string] + fret });
  });
  return { notes: out, transpose: uniform ? shift : 0 };
}

/** Voicing for a chord: an open shape when allowed and known, otherwise the lowest barre that fits. */
export function voiceChord(chord, tuning, { open = true, barre = true, near = 3 } = {}) {
  const extra = tuning.strings.length - 6;
  const shift = tuning.strings[extra] - STD[0];
  const uniform = STD.every((p, i) => tuning.strings[i + extra] - p === shift);
  // on a shifted tuning the open "E" shape sounds E♭: look the shape up by its written name
  const written = pcName(chord.root - (uniform ? shift : 0)) + CHORD_QUALITIES[chord.quality].suffix;
  if (open && OPEN_SHAPES[written]) {
    const p = placeShape(OPEN_SHAPES[written], tuning);
    if (p.notes.length >= 2) return { notes: p.notes, barre: false, shape: `${written} (open)` };
  }
  if (!barre) return null;
  const forms = BARRE[chord.quality] || BARRE.maj;
  let best = null;
  for (const form of forms) {
    const rootOpen = (uniform ? STD[form.root] + shift : tuning.strings[form.root + extra]);
    let fret = mod12(chord.root - rootOpen);
    if (fret === 0) fret = 12;
    for (const f of [fret, fret + 12]) {
      if (f > 14) continue;
      const frets = form.frets.map((o) => (o === X ? X : o + f));
      const p = placeShape(frets, tuning);
      const cost = Math.abs(f - near);
      if (!best || cost < best.cost) best = { notes: p.notes, barre: true, shape: `${form.root === 0 ? 'E' : 'A'}-shape barre, fret ${f}`, cost };
    }
  }
  return best;
}

const LEVEL = {
  entry: { progs: ['powerTwo'], bpm: [56, 70], open: true, barre: false, power: true },
  beginner: { progs: ['pop', 'fifties', 'rock', 'minorPop', 'minorGroove', 'andalusian'], bpm: [64, 84], open: true, barre: false },
  intermediate: { progs: ['pop', 'fifties', 'rock', 'soul', 'blues', 'jazz', 'circle', 'mixoRock', 'canon', 'minorPop'], bpm: [72, 96], open: true, barre: false, sevenths: true },
  advanced: { progs: Object.keys(PROGRESSIONS), bpm: [76, 96], open: false, barre: true, sevenths: true },
};
// Keys that fit open chords well (pitch classes): G C D A E (and their relative minors).
const OPEN_KEYS = { major: [7, 0, 2, 9, 4], minor: [4, 9, 2] };

/** Semitones a uniformly shifted tuning sits from standard (half step down → -1), else 0. */
function tuningShift(tuning) {
  const extra = tuning.strings.length - 6;
  const shift = tuning.strings[extra] - STD[0];
  return STD.every((p, i) => tuning.strings[i + extra] - p === shift) ? shift : 0;
}

function powerPlan(rng, tonicOpt, shift = 0) {
  const pairs = [[4, 9], [9, 2], [4, 7], [2, 9], [9, 4]];
  let pair = tonicOpt != null && tonicOpt !== 'random' ? pairs.find((p) => p[0] === Number(tonicOpt)) || rng.pick(pairs) : rng.pick(pairs);
  pair = pair.map((r) => mod12(r + shift));
  const key = makeKey(pair[0], 'minorPentatonic');
  const seq = [pair[0], pair[0], pair[1], pair[0]];
  return { key, chords: seq.map((r) => ({ root: r, quality: 'pow', name: pcName(r) + '5' })), name: 'Power-chord riff' };
}

export function generateChordStrums(opts, rng) {
  const difficulty = opts.difficulty;
  const lv = LEVEL[difficulty] || LEVEL.intermediate;
  const tuning = isGuitar(opts.tuning) ? TUNINGS[opts.tuning] : TUNINGS.guitar6;
  let plan;
  const shift = tuningShift(tuning);
  if (lv.power) plan = powerPlan(rng, opts.key, shift);
  else {
    // pick a progression + key whose chords all have a voicing at this level
    for (let attempt = 0; attempt < 40 && !plan; attempt++) {
      const progression = opts.progression && opts.progression !== 'random' && PROGRESSIONS[opts.progression] ? opts.progression : rng.pick(lv.progs);
      const mode = PROGRESSIONS[progression].mode;
      const tonic = opts.key && opts.key !== 'random' ? Number(opts.key) : mod12(rng.pick(lv.barre ? [0, 2, 4, 5, 7, 9, 10, 11, 3] : OPEN_KEYS[mode === 'minor' ? 'minor' : 'major']) + shift);
      const p = buildPlan({ progression, tonic });
      let chords = p.bars.map((b) => b.chord);
      if (!lv.sevenths) chords = chords.map((c) => ({ ...c, quality: c.quality === 'min7' || c.quality === 'hdim' ? 'min' : c.quality === 'min' ? 'min' : 'maj' }))
        .map((c) => ({ ...c, name: pcName(c.root, p.keys[0].flats) + CHORD_QUALITIES[c.quality].suffix }));
      const ok = chords.every((c) => voiceChord(c, tuning, { open: true, barre: lv.barre }));
      if (ok || attempt === 39) plan = { key: p.keys[0], chords, name: p.name };
    }
  }
  const strumPool = byLevel(difficulty, STRUMS);
  const pattern = rng.weighted(Object.entries(strumPool));
  const twoPerBar = difficulty === 'advanced' && plan.chords.length <= 4 && rng.chance(0.4);
  const notes = [];
  const chords = [];
  const strums = [];
  let barreCount = 0;
  let prevFret = 3;
  plan.chords.forEach((chord, ci) => {
    const voice = voiceChord(chord, tuning, { open: lv.open, barre: true, near: prevFret });
    if (voice.barre) barreCount++;
    prevFret = Math.max(1, Math.min(...voice.notes.map((n) => n.fret).filter((f) => f > 0).concat([3])));
    const span = twoPerBar ? 2 : 4;
    const t0 = twoPerBar ? ci * 2 : ci * 4;
    chords.push({ t: t0, d: span, name: chord.name, roman: chord.roman || '', root: chord.root, quality: chord.quality, shape: voice.shape });
    const steps = pattern.slice(0, span * 4);
    const events = [];
    for (let i = 0; i < steps.length; i++) if ('DUx'.includes(steps[i])) events.push({ i, kind: steps[i] });
    events.forEach((ev, k) => {
      let end = (events[k + 1]?.i ?? steps.length);
      for (let j = ev.i + 1; j < end; j++) if (steps[j] === '.') { end = j; break; }
      const t = t0 + ev.i * 0.25;
      const d = ev.kind === 'x' ? 0.25 : Math.max(0.25, (end - ev.i) * 0.25);
      let strings = voice.notes;
      if (ev.kind === 'U') strings = voice.notes.slice(-Math.min(voice.notes.length, voice.notes.length > 3 ? 3 : 2));
      const order = ev.kind === 'U' ? strings.slice().reverse() : strings;
      order.forEach((n, roll) => notes.push({ t, d, string: n.string, fret: n.fret, midi: n.midi, tech: ev.kind === 'x' ? 'x' : null, roll }));
      strums.push({ t, dir: ev.kind === 'U' ? 'U' : 'D', mute: ev.kind === 'x' });
    });
  });
  const bars = twoPerBar ? Math.ceil(plan.chords.length / 2) : plan.chords.length;
  const shapes = [...new Set(chords.map((c) => c.shape))];
  const key = plan.key;
  return createLick({
    title: `${plan.name.split(' (')[0]} strum in ${key.name}`,
    topic: 'chords',
    difficulty,
    tuning: tuning.id,
    key,
    bpm: pickBpm(rng, lv.bpm),
    bars,
    notes,
    chords,
    info: [
      { label: 'Key', value: key.name },
      { label: 'Chords', value: [...new Set(chords.map((c) => c.name))].join(' – ') },
      { label: 'Strum', value: pattern.replace(/-/g, '·') },
      { label: 'Shapes', value: shapes.join(', ') },
      { label: 'Level', value: levelName(difficulty) },
    ],
    tips: [
      'Keep your strumming hand moving down-up all the time, like a pendulum. Hit the strings only where the arrows say.',
      'Change chords early: lift your fingers on the last "&" of the bar so the new chord is ready on beat 1.',
      ...(barreCount ? ['Barre chords: roll your index finger slightly onto its bony side and keep your elbow close to your body.'] : []),
      ...(difficulty === 'entry' ? ['Power chords: two or three strings only. Mute the others by resting your fretting fingers lightly on them.'] : []),
      'Checking strums with the mic scores your rhythm (when you strum), not every note of the chord.',
    ],
    meta: { strums, barre: barreCount / plan.chords.length, chordShapes: chords.map((c) => ({ name: c.name, shape: c.shape })) },
  });
}

registerGenerator({
  id: 'chord-strums',
  topic: 'chords',
  name: 'Strumming',
  description: 'Strum chord shapes in rhythm over real progressions.',
  instruments: ['guitar'],
  options: [
    { id: 'progression', label: 'Progression', choices: [{ value: 'random', label: '🎲 Random (fits level)' }, ...Object.entries(PROGRESSIONS).map(([value, p]) => ({ value, label: p.name }))], default: 'random' },
    DIFFICULTY_OPTION,
    KEY_OPTION,
  ],
  generate: generateChordStrums,
});
