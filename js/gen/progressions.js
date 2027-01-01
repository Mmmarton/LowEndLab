// Chord progressions, key transitions and the bass lines played over them.
//
// A "plan" is a list of bars: { chord, key, roman, section }. A bass PATTERN turns
// each bar into notes using chord tones (R, 3, 5, 8, b7, 6) and approach notes
// (a half step into the next chord's root). Add progressions, transitions or
// patterns below and they appear in the UI.

import { makeKey, makeChord, diatonicChord, mod12, TUNINGS } from '../core/theory.js';
import { createLick, levelName, levelRank, isEasy } from '../core/lick.js';
import { fingerMidis } from '../core/fingering.js';
import { registerGenerator, DIFFICULTY_OPTION, KEY_OPTION } from './registry.js';
import { pickTonic, pickBpm } from './common.js';

// ---------------------------------------------------------------- progressions (one key)
// chords: [degree, quality?] or { semi, q, roman } for chromatic chords
export const PROGRESSIONS = {
  pop: { name: 'Pop anthem (I–V–vi–IV)', mode: 'major', chords: [[0], [4], [5], [3]] },
  fifties: { name: "50s doo-wop (I–vi–IV–V)", mode: 'major', chords: [[0], [5], [3], [4]] },
  rock: { name: 'Rock (I–IV–V–IV)', mode: 'major', chords: [[0], [3], [4], [3]] },
  soul: { name: 'Soul (I–iii–IV–V)', mode: 'major', chords: [[0], [2], [3], [4]] },
  minorPop: { name: 'Minor pop (i–♭VI–♭III–♭VII)', mode: 'minor', chords: [[0], [5], [2], [6]] },
  andalusian: { name: 'Andalusian (i–♭VII–♭VI–V)', mode: 'minor', chords: [[0], [6], [5], [4, 'maj']] },
  minorGroove: { name: 'Minor groove (i–iv–v–i)', mode: 'minor', chords: [[0], [3], [4], [0]] },
  jazz: { name: 'Jazz ii–V–I', mode: 'major', chords: [[1, 'min7'], [4, 'dom7'], [0, 'maj7'], [0, 'maj7']] },
  dorianVamp: { name: 'Dorian vamp (i7–IV7)', mode: 'minor', chords: [[0, 'min7'], [0, 'min7'], { semi: 5, q: 'dom7', roman: 'IV7' }, { semi: 5, q: 'dom7', roman: 'IV7' }] },
  mixoRock: { name: 'Mixolydian rock (I–♭VII–IV–I)', mode: 'major', chords: [[0], { semi: 10, q: 'maj', roman: '♭VII' }, [3], [0]] },
  circle: { name: 'Circle (vi–ii–V–I)', mode: 'major', chords: [[5, 'min7'], [1, 'min7'], [4, 'dom7'], [0, 'maj7']] },
  royalRoad: { name: 'Royal road (IV–V–iii–vi)', mode: 'major', chords: [[3, 'maj7'], [4, 'dom7'], [2, 'min7'], [5, 'min7']] },
  canon: { name: 'Canon (I–V–vi–iii–IV–I–IV–V)', mode: 'major', chords: [[0], [4], [5], [2], [3], [0], [3], [4]] },
  phrygianVamp: { name: 'Phrygian vamp (i–♭II)', mode: 'minor', chords: [[0], [0], { semi: 1, q: 'maj', roman: '♭II' }, [0]] },
  lydianVamp: { name: 'Lydian float (I–II)', mode: 'major', chords: [[0, 'maj7'], [0, 'maj7'], { semi: 2, q: 'dom7', roman: 'II7' }, { semi: 2, q: 'dom7', roman: 'II7' }] },
  minorJazz: { name: 'Minor ii–V–i', mode: 'minor', chords: [[1, 'hdim'], [4, 'dom7'], [0, 'min7'], [0, 'min7']] },
  minorBlues: {
    name: 'Minor 12-bar blues', mode: 'minor',
    chords: [[0, 'min7'], [0, 'min7'], [0, 'min7'], [0, 'min7'], [3, 'min7'], [3, 'min7'], [0, 'min7'], [0, 'min7'], [5, 'dom7'], [4, 'dom7'], [0, 'min7'], [4, 'dom7']],
  },
  blues: {
    name: '12-bar blues', mode: 'major',
    chords: [[0, 'dom7'], [0, 'dom7'], [0, 'dom7'], [0, 'dom7'], [3, 'dom7'], [3, 'dom7'], [0, 'dom7'], [0, 'dom7'], [4, 'dom7'], [3, 'dom7'], [0, 'dom7'], [4, 'dom7']],
  },
};

// ---------------------------------------------------------------- key transitions
// Each: from-mode, then sections [{ offset (semitones from start tonic), mode, chords }]
export const TRANSITIONS = {
  relativeMinor: {
    name: 'Major → relative minor',
    mode: 'major',
    sections: [
      { offset: 0, mode: 'major', chords: [[0], [5], [3], [4]] },
      { offset: 9, mode: 'minor', chords: [[0], [3], [4, 'dom7'], [0]] },
    ],
    explain: (k) => `${k[0].name} and ${k[1].name} share exactly the same notes. What moves the "home" is the ${k[1].tonicName}'s V7 chord – its raised leading tone pulls the ear to ${k[1].tonicName}.`,
  },
  relativeMajor: {
    name: 'Minor → relative major',
    mode: 'minor',
    sections: [
      { offset: 0, mode: 'minor', chords: [[0], [3], [6], [6]] },
      { offset: 3, mode: 'major', chords: [[0], [3], [4], [0]] },
    ],
    explain: (k) => `The ♭VII chord of ${k[0].name} is the V chord of ${k[1].name}, so it slides you straight into the brighter relative major.`,
  },
  upWhole: {
    name: 'Up a whole step ("truck driver")',
    mode: 'major',
    sections: [
      { offset: 0, mode: 'major', chords: [[0], [5], [3], { semi: 9, q: 'dom7', roman: 'V7→' }] },
      { offset: 2, mode: 'major', chords: [[0], [5], [4], [0]] },
    ],
    explain: (k) => `The classic final-chorus lift. The last chord of the first half is the V7 of ${k[1].tonicName}, which sets up the new key. Same shapes – just move your hand up two frets.`,
  },
  upHalf: {
    name: 'Up a half step',
    mode: 'major',
    sections: [
      { offset: 0, mode: 'major', chords: [[0], [5], [3], { semi: 8, q: 'dom7', roman: 'V7→' }] },
      { offset: 1, mode: 'major', chords: [[0], [3], [4], [0]] },
    ],
    explain: (k) => `A dramatic one-fret lift. The pivot is the V7 of ${k[1].tonicName}. Every pattern stays the same, one fret higher.`,
  },
  upFourth: {
    name: 'Up a fourth (I becomes V)',
    mode: 'major',
    sections: [
      { offset: 0, mode: 'major', chords: [[0], [3], [4], [0, 'dom7']] },
      { offset: 5, mode: 'major', chords: [[0], [3], [4], [0]] },
    ],
    explain: (k) => `Turning the home chord into a 7th (${k[0].tonicName}7) makes it the V7 of ${k[1].tonicName}. This is the most natural move in music – around the circle of fifths.`,
  },
  toDominant: {
    name: 'Pivot chord to the V key',
    mode: 'major',
    sections: [
      { offset: 0, mode: 'major', chords: [[0], [3], [5], { semi: 2, q: 'dom7', roman: 'V7/V' }] },
      { offset: 7, mode: 'major', chords: [[0], [3], [4, 'dom7'], [0]] },
    ],
    explain: (k) => `The vi chord of ${k[0].name} is also the ii chord of ${k[1].name} – a "pivot" that belongs to both keys. Then the V7 of ${k[1].tonicName} confirms the move.`,
  },
  parallelMinor: {
    name: 'Major → parallel minor',
    mode: 'major',
    sections: [
      { offset: 0, mode: 'major', chords: [[0], [3], [4], [0]] },
      { offset: 0, mode: 'minor', chords: [[0], [5], [6], [0]] },
    ],
    explain: (k) => `Same root, different mood. ${k[1].name} lowers the 3rd, 6th and 7th by a half step – watch how the root notes stay put while the colours darken.`,
  },
  iiVIChain: {
    name: 'ii–V–I chain (down a whole step)',
    mode: 'major',
    sections: [
      { offset: 0, mode: 'major', chords: [[1, 'min7'], [4, 'dom7'], [0, 'maj7'], [0, 'maj7']] },
      { offset: 10, mode: 'major', chords: [[1, 'min7'], [4, 'dom7'], [0, 'maj7'], [0, 'maj7']] },
    ],
    explain: (k) => `Jazz tunes chain ii–V–I's through keys. Hear how the ii chord of ${k[1].tonicName} arrives as a gentle surprise after ${k[0].tonicName}.`,
  },
};

// ---------------------------------------------------------------- bass patterns
// [t, d, tone] per bar; tones: R 3 5 6 b7 8 10 (3rd an octave up) app (chromatic approach to next root) and lo5 (fifth below)
export const PATTERNS = {
  roots: { name: 'Roots (quarters)', level: 'entry', notes: [[0, 1, 'R'], [1, 1, 'R'], [2, 1, 'R'], [3, 1, 'R']] },
  halves: { name: 'Root–fifth (halves)', level: 'entry', notes: [[0, 2, 'R'], [2, 2, '5']] },
  rootFifth: { name: 'Root–fifth', level: 'beginner', notes: [[0, 1, 'R'], [1, 1, '5'], [2, 1, 'R'], [3, 1, '5']] },
  boomChick: { name: 'Country boom-chick (1–5 below)', level: 'beginner', notes: [[0, 1, 'R'], [1, 1, 'lo5'], [2, 1, 'R'], [3, 1, 'lo5']] },
  drive: { name: 'Eighth-note drive', level: 'intermediate', notes: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((t) => [t, 0.5, 'R']) },
  rootFifthOctave: { name: 'Root–fifth–octave', level: 'intermediate', notes: [[0, 1, 'R'], [1, 1, '5'], [2, 1, '8'], [3, 1, '5']] },
  arpeggio: { name: 'Arpeggio (1–3–5–3)', level: 'intermediate', notes: [[0, 1, 'R'], [1, 1, '3'], [2, 1, '5'], [3, 1, '3']] },
  approach: { name: 'Root–fifth + approach', level: 'intermediate', notes: [[0, 1, 'R'], [1, 1, '5'], [2, 1, '8'], [3, 1, 'app']] },
  tumbao: { name: 'Latin tumbao', level: 'intermediate', notes: [[0, 1.5, 'R'], [1.5, 1.5, '5'], [3, 1, '8']] },
  octaves: { name: 'Disco octaves', level: 'intermediate', notes: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((t, i) => [t, 0.5, i % 2 ? '8' : 'R']) },
  arpEighths: { name: 'Arpeggio 8ths (1–3–5–8–10–8–5–3)', level: 'advanced', notes: ['R', '3', '5', '8', '10', '8', '5', '3'].map((tone, i) => [i * 0.5, 0.5, tone]) },
  walking: { name: 'Walking (1–3–5–approach)', level: 'advanced', notes: [[0, 1, 'R'], [1, 1, '3'], [2, 1, '5'], [3, 1, 'app']] },
  motown: { name: 'Motown bounce', level: 'advanced', notes: [[0, 1.5, 'R'], [1.5, 0.5, '5'], [2, 1, '8'], [3, 0.5, '5'], [3.5, 0.5, 'app']] },
  boogie: { name: 'Boogie (1–3–5–6–♭7–6–5–3)', level: 'advanced', notes: [[0, 0.5, 'R'], [0.5, 0.5, '3'], [1, 0.5, '5'], [1.5, 0.5, '6'], [2, 0.5, 'b7'], [2.5, 0.5, '6'], [3, 0.5, '5'], [3.5, 0.5, '3']] },
  funk16: { name: '16th funk (with ghost feel)', level: 'advanced', notes: [[0, 0.75, 'R'], [0.75, 0.25, 'R'], [1.5, 0.5, '8'], [2, 0.5, 'b7'], [2.5, 0.25, '5'], [3, 0.5, 'R'], [3.5, 0.5, 'app']] },
};

const isMinorQ = (q) => q === 'min' || q === 'min7' || q === 'dim' || q === 'hdim';

function toneInterval(tone, chord) {
  const q = chord.quality;
  switch (tone) {
    case 'R': return 0;
    case '3': return isMinorQ(q) ? 3 : 4;
    case '5': return q === 'dim' || q === 'hdim' ? 6 : 7;
    case '6': return 9;
    case 'b7': return q === 'maj7' ? 11 : q === 'dom7' || q === 'min7' || q === 'hdim' ? 10 : 12;
    case '8': return 12;
    case '10': return 12 + (isMinorQ(q) ? 3 : 4);
    case 'lo5': return -5;
    default: return 0;
  }
}

function chordFrom(spec, key, mode) {
  if (Array.isArray(spec)) return diatonicChord(key.tonic, mode, spec[0], spec[1] || null);
  const c = makeChord(key.tonic + spec.semi, spec.q, key.flats);
  c.roman = spec.roman || '';
  return c;
}

/** Build the bar plan for a single-key progression or a key transition. */
export function buildPlan({ progression, transition, tonic }) {
  const bars = [];
  const keys = [];
  if (transition) {
    const tr = TRANSITIONS[transition];
    tr.sections.forEach((sec, si) => {
      const key = makeKey(mod12(tonic + sec.offset), sec.mode === 'minor' ? 'minor' : 'major');
      keys.push(key);
      sec.chords.forEach((spec) => bars.push({ chord: chordFrom(spec, key, sec.mode), key, section: si }));
    });
    return { bars, keys, name: tr.name, explain: tr.explain(keys) };
  }
  const pr = PROGRESSIONS[progression];
  const key = makeKey(tonic, pr.mode === 'minor' ? 'minor' : 'major');
  keys.push(key);
  pr.chords.forEach((spec) => bars.push({ chord: chordFrom(spec, key, pr.mode), key, section: 0 }));
  return { bars, keys, name: pr.name, explain: null };
}

/** Turn a plan + pattern into notes with sensible root voice-leading and fingering. */
export function bassLine(plan, patternId, tuning, difficulty) {
  const pat = PATTERNS[patternId];
  const lowest = tuning.strings[0];
  // guitar lines sit a fourth higher (A-string roots), so chord tones above them sing
  const base = lowest + (tuning.instrument === 'guitar' ? 5 : 0);
  const rootMidis = [];
  let prev = base + 5; // around the 5th fret of the lowest string
  for (const bar of plan.bars) {
    let best = null;
    for (let m = base; m <= base + 16; m++) {
      if (mod12(m) !== bar.chord.root) continue;
      const cost = Math.abs(m - prev) + (m - base > 12 ? 3 : 0);
      if (best == null || cost < best.cost) best = { m, cost };
    }
    rootMidis.push(best.m);
    prev = best.m;
  }
  const events = [];
  plan.bars.forEach((bar, bi) => {
    const root = rootMidis[bi];
    const nextRoot = rootMidis[(bi + 1) % rootMidis.length];
    let last = root;
    for (const [t, d, tone] of pat.notes) {
      let midi;
      if (tone === 'app') midi = nextRoot === last ? nextRoot - 1 : last < nextRoot ? nextRoot - 1 : nextRoot + 1;
      else midi = root + toneInterval(tone, bar.chord);
      if (midi < lowest) midi += 12;
      events.push({ t: bi * 4 + t, d, midi, tone });
      last = midi;
    }
  });
  const home = rootMidis[0] - lowest;
  const frets = fingerMidis(events.map((e) => e.midi), tuning, { maxFret: { entry: 7, beginner: 9, intermediate: 12 }[difficulty] ?? 14, anchorFret: Math.max(1, Math.min(9, home)) });
  return events.map((e, i) => ({ t: e.t, d: e.d, ...frets[i], tech: null }));
}

const LEVEL = {
  entry: { tonics: [4, 9, 2, 7], bpm: [52, 66] },
  beginner: { tonics: [0, 7, 2, 9, 4, 5], bpm: [64, 84] },
  intermediate: { tonics: [0, 7, 2, 9, 4, 5, 10], bpm: [80, 104] },
  advanced: { tonics: [0, 7, 2, 9, 4, 5, 10, 3], bpm: [96, 124] },
};

/** Patterns up to the level; the exact level first. */
export function patternChoices(difficulty) {
  const r = levelRank(difficulty);
  return Object.entries(PATTERNS).filter(([, p]) => levelRank(p.level) <= r);
}

/** Shared lick builder for both generators. */
export function progressionLick(opts, rng, { transition = null, progression = null }) {
  const difficulty = opts.difficulty;
  const lv = LEVEL[difficulty] || LEVEL.intermediate;
  const tuning = TUNINGS[opts.tuning] || TUNINGS.bass4;
  let patternId = opts.pattern && opts.pattern !== 'random' && PATTERNS[opts.pattern] ? opts.pattern : null;
  if (!patternId) {
    const pool = patternChoices(difficulty).filter(([id]) => id !== 'boogie' || progression === 'blues')
      .map(([id, p]) => [id, p.level === difficulty ? 3 : 1]);
    patternId = progression === 'blues' && difficulty === 'advanced' && rng.chance(0.6) ? 'boogie' : rng.weighted(pool);
  }
  const tonic = pickTonic(rng, opts.key, lv.tonics);
  const plan = buildPlan({ progression, transition, tonic });
  const notes = bassLine(plan, patternId, tuning, difficulty);
  const chords = plan.bars.map((b, i) => ({ t: i * 4, d: 4, name: b.chord.name, roman: b.chord.roman, root: b.chord.root, quality: b.chord.quality }));
  const keyChanges = [];
  plan.bars.forEach((b, i) => {
    if (i === 0 || b.key !== plan.bars[i - 1].key) keyChanges.push({ t: i * 4, key: b.key });
  });
  const keyNames = plan.keys.map((k) => k.name);
  const info = [
    { label: transition ? 'Keys' : 'Key', value: keyNames.join(' → ') },
    { label: transition ? 'Transition' : 'Progression', value: plan.name },
    { label: 'Chords', value: plan.bars.map((b) => b.chord.name).join(' – ') },
    { label: 'Bass pattern', value: PATTERNS[patternId].name },
    { label: 'Level', value: levelName(difficulty) },
  ];
  const tips = [];
  if (plan.explain) tips.push(plan.explain);
  if (patternId === 'approach' || patternId === 'walking' || patternId === 'motown') tips.push('The last note of each bar is an approach note: a half step away from the next root. It makes the chord change feel inevitable.');
  tips.push('Read ahead: glance at the next chord name above the tab while you play the current bar.');
  if (isEasy(difficulty)) tips.push('Say the chord names out loud as they go by – you are learning the song form, not just notes.');
  return createLick({
    title: transition ? `${plan.keys[0].tonicName} → ${plan.keys[plan.keys.length - 1].tonicName}: ${plan.name.toLowerCase()}` : `${plan.name.split(' (')[0]} in ${plan.keys[0].name}`,
    topic: transition ? 'progressions' : 'grooves',
    difficulty,
    tuning: tuning.id,
    key: plan.keys[0],
    bpm: pickBpm(rng, lv.bpm),
    bars: plan.bars.length,
    notes,
    chords,
    keyChanges: transition ? keyChanges : [],
    info,
    tips,
    meta: { plan: { name: plan.name, keys: plan.keys, explain: plan.explain, transition, progression, pattern: patternId } },
  });
}

const patternOption = {
  id: 'pattern',
  label: 'Bass pattern',
  choices: [{ value: 'random', label: '🎲 Random (fits level)' }, ...Object.entries(PATTERNS).map(([value, p]) => ({ value, label: `${p.name}${' ★'.repeat(levelRank(p.level))}` }))],
  default: 'random',
};

registerGenerator({
  id: 'chord-grooves',
  topic: 'grooves',
  name: 'Chord grooves',
  description: 'Bass lines over classic chord progressions – learn to follow the changes.',
  options: [
    { id: 'progression', label: 'Progression', choices: [{ value: 'random', label: '🎲 Random' }, ...Object.entries(PROGRESSIONS).map(([value, p]) => ({ value, label: p.name }))], default: 'random' },
    patternOption,
    DIFFICULTY_OPTION,
    KEY_OPTION,
  ],
  generate(opts, rng) {
    const progression = opts.progression && opts.progression !== 'random' ? opts.progression : rng.pick(Object.keys(PROGRESSIONS).filter((p) => !/blues/i.test(p) || rng.chance(0.5)));
    return progressionLick(opts, rng, { progression });
  },
});

registerGenerator({
  id: 'key-changes',
  topic: 'progressions',
  name: 'Key transitions',
  description: 'Two short sections in different keys, joined by a pivot.',
  options: [
    { id: 'transition', label: 'Transition', choices: [{ value: 'random', label: '🎲 Random' }, ...Object.entries(TRANSITIONS).map(([value, t]) => ({ value, label: t.name }))], default: 'random' },
    patternOption,
    DIFFICULTY_OPTION,
    KEY_OPTION,
  ],
  generate(opts, rng) {
    const transition = opts.transition && opts.transition !== 'random' ? opts.transition : rng.pick(Object.keys(TRANSITIONS));
    return progressionLick(opts, rng, { transition });
  },
});
