// Quiz generators for the campaign: fretboard notes, tab reading, rhythm, intervals,
// chords and scales. Each returns { q, choices: [string], answer: index, explain, tab? }.
// They take the player's tuning so questions match their instrument.

import { pcName, noteName, mod12, makeKey, makeChord, SCALES } from '../core/theory.js';

const NAT = [0, 2, 4, 5, 7, 9, 11]; // natural notes keep beginner questions friendly

function shuffleIn(rng, correct, wrong) {
  const opts = [correct, ...wrong.filter((w, i, a) => w !== correct && a.indexOf(w) === i)].slice(0, 4);
  const shuffled = rng.shuffle(opts);
  return { choices: shuffled, answer: shuffled.indexOf(correct) };
}

const stringName = (tuning, s) => {
  const n = tuning.strings.length;
  const label = tuning.labels[s];
  if (s === 0) return `${label} string (the thickest)`;
  if (s === n - 1) return `${label} string (the thinnest)`;
  return `${label} string`;
};

export const QUIZZES = {
  /** "Which string is the thickest?" style basics about the instrument. */
  strings(rng, tuning) {
    const s = rng.pick([0, tuning.strings.length - 1]);
    const thick = s === 0;
    const correct = tuning.labels[s];
    return {
      q: `Which string is the ${thick ? 'thickest (lowest sounding)' : 'thinnest (highest sounding)'} one?`,
      ...shuffleIn(rng, correct, rng.shuffle([...new Set(tuning.labels)]).filter((l) => l !== correct)),
      explain: `Strings are named after the note they play open. The ${thick ? 'thickest' : 'thinnest'} is the ${correct} string. In tab it is the ${thick ? 'bottom' : 'top'} line.`,
    };
  },

  /** Read a tiny tab: which string and fret? */
  readTab(rng, tuning) {
    const n = tuning.strings.length;
    const s = rng.int(0, n - 1);
    const f = rng.int(0, 5);
    const lines = tuning.strings.map((_, i) => `${tuning.labels[i].padEnd(2)}|---${i === s ? String(f).padEnd(2, '-') : '--'}---|`).reverse();
    const correct = `${tuning.labels[s]} string, ${f === 0 ? 'open (no finger)' : `fret ${f}`}`;
    const wrong = [];
    for (let k = 0; k < 8; k++) {
      const ws = rng.int(0, n - 1), wf = rng.int(0, 5);
      wrong.push(`${tuning.labels[ws]} string, ${wf === 0 ? 'open (no finger)' : `fret ${wf}`}`);
    }
    wrong.push(`${tuning.labels[n - 1 - s]} string, ${f === 0 ? 'open (no finger)' : `fret ${f}`}`);
    return {
      q: 'What does this tab tell you to play?',
      tab: lines.join('\n'),
      ...shuffleIn(rng, correct, wrong.reverse()),
      explain: `Each line is a string – the top line is the highest string, just like looking down at your ${tuning.instrument} on your lap. The number is the fret; 0 means play the string open.`,
    };
  },

  /** Note name of an open string or a low fret. */
  noteOnFret(rng, tuning) {
    const s = rng.int(0, tuning.strings.length - 1);
    let f;
    do { f = rng.int(0, 7); } while (!NAT.includes(mod12(tuning.strings[s] + f)));
    const midi = tuning.strings[s] + f;
    const correct = pcName(midi);
    return {
      q: `Which note do you hear on the ${stringName(tuning, s)}, ${f === 0 ? 'played open' : `fret ${f}`}?`,
      ...shuffleIn(rng, correct, rng.shuffle(NAT.map((pc) => pcName(pc)))),
      explain: `Count up from the open string (${tuning.labels[s]}): every fret is one half step. Natural notes are a whole step apart except E–F and B–C.`,
    };
  },

  /** Where is a note on a given string? */
  fretForNote(rng, tuning) {
    const s = rng.int(0, Math.min(2, tuning.strings.length - 1));
    let f;
    do { f = rng.int(1, 9); } while (!NAT.includes(mod12(tuning.strings[s] + f)));
    const name = pcName(tuning.strings[s] + f);
    return {
      q: `Where is ${name} on the ${stringName(tuning, s)}?`,
      ...shuffleIn(rng, `fret ${f}`, [f - 2, f + 2, f - 1, f + 1, f + 3].filter((x) => x >= 0).map((x) => `fret ${x}`)),
      explain: `${tuning.labels[s]} is fret 0. Walk up one fret per half step until you reach ${name}. Fret 12 is the same note an octave higher.`,
    };
  },

  /** Note values and counting. */
  rhythm(rng) {
    const qs = [
      ['How many beats does a quarter note last (in 4/4)?', '1', ['2', '½', '4'], 'A quarter note is one beat: "1, 2, 3, 4" – one note per number.'],
      ['How many beats does a half note last?', '2', ['1', '4', '½'], 'Half notes ring for two beats: play on 1, let it ring through 2.'],
      ['How many 8th notes fit into one beat?', '2', ['1', '4', '3'], 'Two 8ths per beat, counted "1 &, 2 &".'],
      ['How do you count 16th notes?', '1 e & a', ['1 & 2 &', '1 2 3 4', '1 trip let'], 'Four 16ths per beat: "1 e & a, 2 e & a".'],
      ['In tab, the "&" under a note means…', 'it falls exactly between two beats', ['it is the loudest note', 'play it twice', 'it is a chord'], '"&" is the off-beat, halfway between the numbers.'],
      ['What is a count-in?', 'One bar of clicks before you start playing', ['A tuning check', 'The last bar of a song', 'A drum solo'], 'The count-in ("1, 2, 3, 4") gives you the tempo before the first note.'],
    ];
    const [q, correct, wrong, explain] = rng.pick(qs);
    return { q, ...shuffleIn(rng, correct, wrong), explain };
  },

  /** Tab symbols and techniques. */
  techniques(rng, tuning) {
    const qs = [
      ['What does "h" between two notes mean?', 'Hammer-on: pluck once, then hammer the next note with a fretting finger', ['Hold the note', 'Harmonic', 'Play it harder']],
      ['What does "p" mean?', 'Pull-off: pluck once, then pull your finger off to sound the lower note', ['Pause', 'Pick only', 'Play piano (soft)']],
      ['What does an "x" in tab mean?', 'A muted, percussive "ghost" note', ['Skip this note', 'Play it twice', 'Open string']],
      ['What does a slanted line (/) between two numbers mean?', 'Slide: keep pressing and glide to the next fret', ['Play the notes together', 'Bend the string', 'Mute the string']],
      ...(tuning.instrument === 'guitar' ? [
        ['A curved arrow labelled "full" means…', 'Bend the string up a whole step (two frets higher in pitch)', ['Play every string', 'Full volume', 'Let it ring fully']],
        ['When strumming, ↑ means…', 'Up-strum: from the thin strings toward the thick ones', ['Play louder', 'Move up the neck', 'Tune up']],
      ] : [
        ['Where should your plucking thumb rest on a bass?', 'On the pickup or the E string', ['In the air', 'On the headstock', 'Under the strings']],
      ]),
    ];
    const [q, correct, wrong] = rng.pick(qs);
    return { q, ...shuffleIn(rng, correct, wrong), explain: correct };
  },

  /** Intervals: fifth and octave shapes. */
  intervals(rng, tuning) {
    const root = rng.pick([4, 9, 2, 7, 0]);
    const kind = rng.pick(['fifth', 'octave', 'third']);
    const semis = { fifth: 7, octave: 12, third: 4 }[kind];
    const correct = pcName(root + semis);
    const shape = tuning.instrument === 'guitar' && kind !== 'third'
      ? (kind === 'fifth' ? 'one string up, two frets up (the power-chord shape)' : 'two strings up, two frets up (on the low strings)')
      : { fifth: 'one string up, two frets up', octave: 'two strings up, two frets up', third: 'one string up, one fret down' }[kind];
    return {
      q: `What is the ${kind === 'third' ? 'major third' : kind} above ${pcName(root)}?`,
      ...shuffleIn(rng, correct, rng.shuffle([0, 2, 4, 5, 7, 9, 11, 3, 10].map((s) => pcName(root + s)))),
      explain: `${kind === 'octave' ? 'An octave is the same note, higher.' : `A ${kind === 'third' ? 'major third' : 'fifth'} is ${semis} half steps up.`} On the neck: ${shape}.`,
    };
  },

  /** Chord spelling. */
  chordTones(rng) {
    const root = rng.pick([0, 7, 2, 9, 4, 5]);
    const q = rng.pick(['maj', 'min']);
    const c = makeChord(root, q);
    const correct = c.tones.map((t) => pcName(t)).join(' – ');
    const other = makeChord(root, q === 'maj' ? 'min' : 'maj').tones.map((t) => pcName(t)).join(' – ');
    const wrong = [other, [root, root + 5, root + 9].map((t) => pcName(t)).join(' – '), [root, root + 2, root + 7].map((t) => pcName(t)).join(' – ')];
    return {
      q: `Which notes make up ${c.name}?`,
      ...shuffleIn(rng, correct, wrong),
      explain: `A ${q === 'maj' ? 'major' : 'minor'} chord is root, ${q === 'maj' ? 'major 3rd (4 half steps)' : 'minor 3rd (3 half steps)'} and 5th (7 half steps). The 3rd decides happy (major) or sad (minor).`,
    };
  },

  /** Which note is in / not in a scale. */
  scaleNotes(rng, tuning, opts = {}) {
    const scaleId = opts.scale || rng.pick(['minorPentatonic', 'majorPentatonic', 'major', 'minor', 'dorian', 'mixolydian']);
    const tonic = rng.pick([9, 4, 7, 2, 0]);
    const key = makeKey(tonic, scaleId);
    const outside = [...Array(12).keys()].map((i) => mod12(tonic + i)).filter((pc) => !key.pcs.includes(pc));
    const correct = pcName(rng.pick(outside), key.flats);
    const wrong = rng.shuffle(key.pcs.slice(1)).map((pc) => pcName(pc, key.flats));
    return {
      q: `Which note is NOT in ${key.tonicName} ${SCALES[scaleId].name.toLowerCase()}?`,
      ...shuffleIn(rng, correct, wrong),
      explain: `${key.tonicName} ${SCALES[scaleId].name.toLowerCase()}: ${key.pcs.map((pc) => pcName(pc, key.flats)).join(' ')}.`,
    };
  },

  /** Progressions: roman numerals → chord names. */
  progressions(rng) {
    const tonic = rng.pick([0, 7, 2, 9]);
    const deg = rng.pick([[3, 'IV'], [4, 'V'], [5, 'vi']]);
    const major = [0, 2, 4, 5, 7, 9, 11];
    const pc = mod12(tonic + major[deg[0]]);
    const correct = pcName(pc) + (deg[1] === 'vi' ? 'm' : '');
    const wrong = [1, 2, 3, 4, 5, 6].filter((d) => d !== deg[0]).map((d) => pcName(tonic + major[d]) + ([1, 2, 5].includes(d) ? 'm' : ''));
    return {
      q: `In the key of ${pcName(tonic)} major, which chord is ${deg[1]}?`,
      ...shuffleIn(rng, correct, rng.shuffle(wrong)),
      explain: `Count up the ${pcName(tonic)} major scale: ${major.map((s) => pcName(tonic + s)).join(' ')}. ${deg[1]} is the ${deg[0] + 1}th note${deg[1] === 'vi' ? ' – lower-case numerals are minor chords' : ''}.`,
    };
  },

  /** Guitar chord shapes. */
  chordShapes(rng) {
    const qs = [
      ['How many strings do you strum for an E5 power chord?', '2 or 3 (low E, A, D)', ['All 6', 'Only 1', 'The top 3']],
      ['Which finger shape is Em?', 'Fret 2 on the A and D strings, everything else open', ['Fret 2 on the G string only', 'Barre at fret 7', 'Fret 3 on the low E']],
      ['What makes Am different from Em?', 'It is the same shape, moved one string over, plus fret 1 on the B string', ['It uses no fingers', 'It needs a barre', 'It is played on the low E only']],
      ['What is a barre chord?', 'Your index finger presses several strings at once, so the shape can move anywhere', ['A chord with no fretted notes', 'A chord played with a slide', 'A chord on one string']],
      ['When should your fingers move to the next chord?', 'Just before the new bar, on the last "&"', ['After beat 1 of the new bar', 'Only when the song ends', 'Whenever it feels right']],
    ];
    const [q, correct, wrong] = rng.pick(qs);
    return { q, ...shuffleIn(rng, correct, wrong), explain: correct };
  },
};

export function makeQuiz(id, rng, tuning, opts) {
  const fn = QUIZZES[id];
  if (!fn) throw new Error(`Unknown quiz ${id}`);
  return fn(rng, tuning, opts);
}

export { noteName };
