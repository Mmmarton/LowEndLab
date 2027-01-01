// Music theory primitives: notes, scales, keys, chords, tunings, fretboard maths.
// Everything here is pure and DOM-free so it can be unit-tested in Node.

export const SHARP_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const FLAT_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
// Major keys (by pitch class) conventionally written with flats: F B♭ E♭ A♭ D♭
const FLAT_MAJOR_KEYS = new Set([5, 10, 3, 8, 1]);

export const mod12 = (n) => ((n % 12) + 12) % 12;

/**
 * Scale catalogue. `relOffset` = semitones from tonic up to the relative major tonic
 * (used for spelling). `family` decides "major"/"minor" flavour. `chordTones` are the
 * intervals of the tonic chord – the "safe" landing notes.
 * Add a scale here and every generator can use it.
 */
export const SCALES = {
  minorPentatonic: { name: 'Minor pentatonic', steps: [0, 3, 5, 7, 10], family: 'minor', word: 'minor', relOffset: 3, chordTones: [0, 3, 7, 10] },
  majorPentatonic: { name: 'Major pentatonic', steps: [0, 2, 4, 7, 9], family: 'major', word: 'major', relOffset: 0, chordTones: [0, 4, 7] },
  blues: { name: 'Blues scale', steps: [0, 3, 5, 6, 7, 10], family: 'minor', word: 'minor', relOffset: 3, chordTones: [0, 3, 7, 10] },
  majorBlues: { name: 'Major blues', steps: [0, 2, 3, 4, 7, 9], family: 'major', word: 'major', relOffset: 0, chordTones: [0, 4, 7] },
  major: { name: 'Major (Ionian)', steps: [0, 2, 4, 5, 7, 9, 11], family: 'major', word: 'major', relOffset: 0, chordTones: [0, 4, 7] },
  minor: { name: 'Natural minor (Aeolian)', steps: [0, 2, 3, 5, 7, 8, 10], family: 'minor', word: 'minor', relOffset: 3, chordTones: [0, 3, 7] },
  dorian: { name: 'Dorian', steps: [0, 2, 3, 5, 7, 9, 10], family: 'minor', word: 'dorian', relOffset: 10, chordTones: [0, 3, 7, 10] },
  phrygian: { name: 'Phrygian', steps: [0, 1, 3, 5, 7, 8, 10], family: 'minor', word: 'phrygian', relOffset: 8, chordTones: [0, 3, 7] },
  lydian: { name: 'Lydian', steps: [0, 2, 4, 6, 7, 9, 11], family: 'major', word: 'lydian', relOffset: 7, chordTones: [0, 4, 7, 11] },
  mixolydian: { name: 'Mixolydian', steps: [0, 2, 4, 5, 7, 9, 10], family: 'major', word: 'mixolydian', relOffset: 5, chordTones: [0, 4, 7, 10] },
  locrian: { name: 'Locrian', steps: [0, 1, 3, 5, 6, 8, 10], family: 'minor', word: 'locrian', relOffset: 1, chordTones: [0, 3, 6] },
  harmonicMinor: { name: 'Harmonic minor', steps: [0, 2, 3, 5, 7, 8, 11], family: 'minor', word: 'harmonic minor', relOffset: 3, chordTones: [0, 3, 7] },
  melodicMinor: { name: 'Melodic minor', steps: [0, 2, 3, 5, 7, 9, 11], family: 'minor', word: 'melodic minor', relOffset: 3, chordTones: [0, 3, 7] },
  phrygianDominant: { name: 'Phrygian dominant', steps: [0, 1, 4, 5, 7, 8, 10], family: 'major', word: 'phrygian dominant', relOffset: 8, chordTones: [0, 4, 7] },
};

export function relativeMajorPc(tonicPc, scaleId) {
  return mod12(tonicPc + SCALES[scaleId].relOffset);
}

export function prefersFlats(tonicPc, scaleId) {
  return FLAT_MAJOR_KEYS.has(relativeMajorPc(tonicPc, scaleId));
}

export function pcName(pc, flats = false) {
  return (flats ? FLAT_NAMES : SHARP_NAMES)[mod12(pc)];
}

export function noteName(midi, flats = false, withOctave = true) {
  const n = pcName(midi, flats);
  return withOctave ? n + (Math.floor(midi / 12) - 1) : n;
}

export const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);
export const freqToMidi = (f) => 69 + 12 * Math.log2(f / 440);

/** Build a key descriptor used everywhere a lick needs to know "where it lives". */
export function makeKey(tonicPc, scaleId) {
  const scale = SCALES[scaleId];
  if (!scale) throw new Error(`Unknown scale ${scaleId}`);
  const flats = prefersFlats(tonicPc, scaleId);
  const tonicName = pcName(tonicPc, flats);
  const modeWord = scale.word || scale.family;
  return {
    tonic: mod12(tonicPc),
    scale: scaleId,
    family: scale.family,
    flats,
    tonicName,
    name: `${tonicName} ${modeWord}`,
    scaleName: scale.name,
    pcs: scale.steps.map((s) => mod12(tonicPc + s)),
    chordPcs: scale.chordTones.map((s) => mod12(tonicPc + s)),
  };
}

export function keyLabel(key) {
  return key.name;
}

/** Scale degree label of a pitch class relative to the key tonic ("1", "♭3", "5" …). */
const DEGREE_LABELS = ['1', '♭2', '2', '♭3', '3', '4', '♭5', '5', '♭6', '6', '♭7', '7'];
export function degreeLabel(pc, tonicPc) {
  return DEGREE_LABELS[mod12(pc - tonicPc)];
}

// ---------------------------------------------------------------- chords

export const CHORD_QUALITIES = {
  maj: { suffix: '', tones: [0, 4, 7] },
  min: { suffix: 'm', tones: [0, 3, 7] },
  dim: { suffix: '°', tones: [0, 3, 6] },
  dom7: { suffix: '7', tones: [0, 4, 7, 10] },
  min7: { suffix: 'm7', tones: [0, 3, 7, 10] },
  maj7: { suffix: 'maj7', tones: [0, 4, 7, 11] },
  hdim: { suffix: 'm7♭5', tones: [0, 3, 6, 10] },
  pow: { suffix: '5', tones: [0, 7] },
};

export function makeChord(rootPc, quality, flats = false) {
  const q = CHORD_QUALITIES[quality];
  if (!q) throw new Error(`Unknown chord quality ${quality}`);
  return {
    root: mod12(rootPc),
    quality,
    name: pcName(rootPc, flats) + q.suffix,
    tones: q.tones.map((t) => mod12(rootPc + t)),
    intervals: q.tones.slice(),
  };
}

const MAJOR_STEPS = SCALES.major.steps;
const MINOR_STEPS = SCALES.minor.steps;
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

/**
 * Diatonic chord on `degree` (0-based) of a major or natural-minor key.
 * `quality` overrides the natural quality (e.g. 'dom7' for a minor-key V7).
 */
export function diatonicChord(tonicPc, mode, degree, quality = null) {
  const steps = mode === 'minor' ? MINOR_STEPS : MAJOR_STEPS;
  const d = ((degree % 7) + 7) % 7;
  const at = (i) => steps[i % 7] + (i >= 7 ? 12 : 0);
  const third = at(d + 2) - at(d);
  const fifth = at(d + 4) - at(d);
  let natural = third === 4 ? 'maj' : fifth === 6 ? 'dim' : 'min';
  const q = quality || natural;
  const rootPc = mod12(tonicPc + steps[d]);
  const flats = prefersFlats(tonicPc, mode === 'minor' ? 'minor' : 'major');
  const chord = makeChord(rootPc, q, flats);
  // Roman numeral: accidental relative to the major scale, case by quality.
  const accidental = steps[d] < MAJOR_STEPS[d] ? '♭' : '';
  let numeral = ROMAN[d];
  if (q === 'min' || q === 'min7' || q === 'dim' || q === 'hdim') numeral = numeral.toLowerCase();
  const suffix = q === 'hdim' ? 'ø7' : q === 'dim' ? '°' : q === 'dom7' ? '7' : q === 'min7' ? '7' : q === 'maj7' ? 'maj7' : '';
  chord.roman = accidental + numeral + suffix;
  chord.degree = d;
  return chord;
}

// ---------------------------------------------------------------- tunings & fretboard

export const INSTRUMENTS = {
  bass: { id: 'bass', name: 'Bass', icon: '🎸', defaultTuning: 'bass4', pitch: { minFreq: 32, maxFreq: 420 } },
  guitar: { id: 'guitar', name: 'Guitar', icon: '🎸', defaultTuning: 'guitar6', pitch: { minFreq: 70, maxFreq: 1400 } },
};

export const TUNINGS = {
  bass4: { id: 'bass4', instrument: 'bass', name: '4-string (E A D G)', strings: [28, 33, 38, 43], labels: ['E', 'A', 'D', 'G'] },
  bass5: { id: 'bass5', instrument: 'bass', name: '5-string (B E A D G)', strings: [23, 28, 33, 38, 43], labels: ['B', 'E', 'A', 'D', 'G'] },
  dropD: { id: 'dropD', instrument: 'bass', name: 'Drop D (D A D G)', strings: [26, 33, 38, 43], labels: ['D', 'A', 'D', 'G'] },
  guitar6: { id: 'guitar6', instrument: 'guitar', name: 'Standard (E A D G B E)', strings: [40, 45, 50, 55, 59, 64], labels: ['E', 'A', 'D', 'G', 'B', 'e'] },
  guitarDropD: { id: 'guitarDropD', instrument: 'guitar', name: 'Drop D (D A D G B E)', strings: [38, 45, 50, 55, 59, 64], labels: ['D', 'A', 'D', 'G', 'B', 'e'] },
  guitarHalfDown: { id: 'guitarHalfDown', instrument: 'guitar', name: 'Half step down (E♭ A♭ D♭ G♭ B♭ E♭)', strings: [39, 44, 49, 54, 58, 63], labels: ['E♭', 'A♭', 'D♭', 'G♭', 'B♭', 'e♭'] },
  guitar7: { id: 'guitar7', instrument: 'guitar', name: '7-string (B E A D G B E)', strings: [35, 40, 45, 50, 55, 59, 64], labels: ['B', 'E', 'A', 'D', 'G', 'B', 'e'] },
};

export const instrumentOf = (tuningId) => (TUNINGS[tuningId] || TUNINGS.bass4).instrument;
export const isGuitar = (tuning) => (typeof tuning === 'string' ? instrumentOf(tuning) : tuning?.instrument) === 'guitar';
export const tuningsFor = (instrument) => Object.values(TUNINGS).filter((t) => t.instrument === instrument);
export const MAX_FRET = 20;

export const fretMidi = (tuning, string, fret) => tuning.strings[string] + fret;

/** All (string, fret) spots that produce `midi`, within [0, maxFret]. */
export function findFrets(tuning, midi, maxFret = MAX_FRET) {
  const out = [];
  tuning.strings.forEach((open, string) => {
    const fret = midi - open;
    if (fret >= 0 && fret <= maxFret) out.push({ string, fret });
  });
  return out;
}

/**
 * Notes of the given pitch classes inside a fret window [lo, hi] (open strings
 * allowed when lo <= 1). Sorted low→high; duplicates (same pitch on two strings)
 * resolved toward the window centre so the result is a playable "box".
 */
export function positionNotes(tuning, pcs, lo, hi, { includeOpen = true } = {}) {
  const set = new Set([...pcs].map(mod12));
  const byMidi = new Map();
  const centre = (lo + hi) / 2;
  tuning.strings.forEach((open, string) => {
    const frets = [];
    for (let f = Math.max(0, lo); f <= hi; f++) frets.push(f);
    if (includeOpen && lo <= 1 && lo > 0) frets.unshift(0);
    for (const fret of frets) {
      const midi = open + fret;
      if (!set.has(mod12(midi))) continue;
      const prev = byMidi.get(midi);
      const score = fret === 0 ? 0.5 : Math.abs(fret - centre);
      if (!prev || score < prev.score) byMidi.set(midi, { string, fret, midi, score });
    }
  });
  return [...byMidi.values()]
    .sort((a, b) => a.midi - b.midi)
    .map(({ string, fret, midi }) => ({ string, fret, midi }));
}

/** Lowest fret (>= minFret) on `string` that plays pitch class `pc`. */
export function fretForPc(tuning, string, pc, minFret = 0) {
  let f = mod12(pc - tuning.strings[string]);
  while (f < minFret) f += 12;
  return f;
}

// ---------------------------------------------------------------- key detection

// Krumhansl–Kessler key profiles.
const KK_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KK_MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function correlate(a, b) {
  const n = a.length;
  const ma = a.reduce((s, x) => s + x, 0) / n;
  const mb = b.reduce((s, x) => s + x, 0) / n;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return da && db ? num / Math.sqrt(da * db) : 0;
}

/**
 * Guess a key from notes [{midi, d}] (d = duration weight). The first and last
 * notes get extra weight – bass lines love to start and end on the root.
 * Returns ranked candidates [{tonic, mode, score}].
 */
export function detectKey(notes) {
  const hist = new Array(12).fill(0);
  notes.forEach((n, i) => {
    let w = n.d || 1;
    if (i === 0 || i === notes.length - 1) w *= 1.6;
    hist[mod12(n.midi)] += w;
  });
  const results = [];
  for (let t = 0; t < 12; t++) {
    const rot = (p) => p.map((_, i) => p[mod12(i - t)]);
    results.push({ tonic: t, mode: 'major', score: correlate(hist, rot(KK_MAJOR)) });
    results.push({ tonic: t, mode: 'minor', score: correlate(hist, rot(KK_MINOR)) });
  }
  return results.sort((a, b) => b.score - a.score);
}
