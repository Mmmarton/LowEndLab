// Campaign courses: a guided path per instrument, from "never held one" to advanced.
// Units group lessons by level; every unit ends with a challenge. Everything is
// always open – the path only *recommends* an order.
//
// Lesson steps:
//   { type: 'learn', title, body: [paragraphs], board?: (tuning) => [{string, fret}], listen?: lickFn }
//   { type: 'quiz', quiz: id (see quiz.js), count, opts? }
//   { type: 'play', title, body, lick: lickFn, tempos?: [0.7, 0.85, 1], passes? }
//     play-along, verified with the mic: the lick loops until `passes` clean passes (default 2)
// Most of every lesson is playing; quizzes are a short break, not the main thing.
// lickFn = ({ tuning, seed }) => lick. Strings in fixed exercises count from the lowest
// string of a standard 4-string bass / 6-string guitar; extended-range instruments shift up.
// Paragraphs may use **bold**.

import { generate } from '../gen/index.js';
import { createLick, levelName } from '../core/lick.js';
import { makeKey } from '../core/theory.js';
import { rateLick, levelFor } from '../core/difficulty.js';
import { listPositions } from '../gen/phrase.js';

// ---------------------------------------------------------------- helpers

const base = (tuning) => (tuning.instrument === 'guitar' ? 6 : 4);
const S = (tuning, s) => s + tuning.strings.length - base(tuning);

/** A generated exercise. */
const gen = (id, opts = {}) => ({ tuning, seed }) => generate(id, { ...opts, tuning: tuning.id, seed });

/**
 * A hand-written exercise. notes: [t, d, string, fret, tech?, bend?]
 * meta: { title, bpm, bars, tonic, scale, tips }
 */
const fixed = (meta, notes) => ({ tuning }) => {
  const key = makeKey(meta.tonic ?? 4, meta.scale || 'minorPentatonic');
  const lick = createLick({
    title: meta.title,
    topic: 'campaign',
    tuning: tuning.id,
    key,
    bpm: meta.bpm || 60,
    bars: meta.bars || 1,
    swing: meta.swing || 0,
    notes: notes.map(([t, d, s, fret, tech = null, bend]) => {
      const string = S(tuning, s);
      return { t, d, string, fret, midi: tuning.strings[string] + fret, tech, ...(bend ? { bend } : {}) };
    }),
    chords: meta.chords || [],
    tips: meta.tips || [],
    meta: meta.strums ? { strums: meta.strums } : {},
  });
  lick.rating = rateLick(lick);
  lick.difficulty = levelFor(lick.rating);
  lick.info = [{ label: 'Key', value: key.name }, { label: 'Level', value: `${levelName(lick.difficulty)} · ${lick.rating.toFixed(1)}/10` }];
  return lick;
};

/** Strum a fixed chord shape (frets low→high, -1 = muted) on beats. */
const strumFixed = (meta, shapes) => ({ tuning }) => {
  const notes = [], chords = [], strums = [];
  shapes.forEach(({ name, frets, beats, t0 }) => {
    chords.push({ t: t0, d: beats.length ? Math.max(...beats.map((b) => b[0] + b[1])) - t0 : 4, name });
    for (const [t, d] of beats) {
      strums.push({ t, dir: 'D' });
      let roll = 0;
      frets.forEach((f, s) => { if (f >= 0) notes.push([t, d, s, f, null, undefined, roll++]); });
    }
  });
  const fn = fixed({ ...meta, chords, strums }, notes.map((n) => n.slice(0, 6)));
  const lick = fn({ tuning });
  // keep strum order (low → high) for the audio roll
  lick.notes.forEach((n) => { n.roll = n.string; });
  return lick;
};

const boardOpen = (tuning) => tuning.strings.map((_, string) => ({ string, fret: 0 }));
const boardFrets = (s, frets) => (tuning) => frets.map((fret) => ({ string: S(tuning, s), fret }));
const boardBox = (tonic, scale, idx = 0) => (tuning) => {
  const key = makeKey(tonic, scale);
  const pos = listPositions(tuning, key, 12).filter((p) => p.index === idx)[0] || listPositions(tuning, key, 12)[0];
  return pos.box;
};
const boardShape = (frets) => (tuning) => frets.map((fret, s) => (fret >= 0 ? { string: S(tuning, s), fret } : null)).filter(Boolean);

const learn = (title, body, extra = {}) => ({ type: 'learn', title, body, ...extra });
const quiz = (id, count = 1, opts) => ({ type: 'quiz', quiz: id, count, opts });
const play = (title, body, lick, extra = {}) => ({ type: 'play', title, body, lick, ...extra });
const LADDER = [0.7, 0.85, 1];

// ---------------------------------------------------------------- shared lessons

const countingLesson = (instrument) => ({
  id: 'counting', title: 'Counting & rhythm', icon: '🥁',
  intro: 'Music is notes in time. Counting out loud is the secret every good player uses.',
  steps: [
    learn('Beats and the count', [
      'Songs have a steady pulse called the **beat** – the thing you tap your foot to. We count it in groups of four: **1, 2, 3, 4**.',
      'A **quarter note** lasts one beat. A **half note** lasts two. Two **8th notes** share one beat and are counted **"1 &, 2 &"**.',
      'In this app the count is written under every note, and the bar after a number shows how long it rings.',
      'Turn on 🥁 **Click** (the metronome) and the **1-2-3-4** count-in. Count along out loud – it feels silly for a week, then it becomes automatic.',
    ]),
    play('Quarter notes', ['One note on every count: **1, 2, 3, 4**. Count out loud while you play.'], fixed({ title: 'Quarter notes', bpm: 64, bars: 2 }, [0, 1, 2, 3, 4, 5, 6, 7].map((t) => [t, 1, 1, 0]))),
    play('Half notes', ['Play the open string on **1** and on **3**. Let each note ring for two beats.'], fixed({ title: 'Half notes', bpm: 64, bars: 2 }, [[0, 2, 0, 0], [2, 2, 0, 0], [4, 2, 0, 0], [6, 2, 0, 0]])),
    quiz('rhythm'),
    play('Eighth notes', [`Now two notes per beat: **"1 & 2 & 3 & 4 &"**. ${instrument === 'guitar' ? 'Pick down on the numbers and up on the "&".' : 'Alternate index and middle finger.'}`], fixed({ title: 'Eighth notes', bpm: 60, bars: 2 }, [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 7].map((t, i, a) => [t, i === a.length - 1 ? 1 : (a[i + 1] - t), 0, 0]))),
    play('Mixing them', ['Quarters, 8ths and a long note at the end – the rhythm of a real riff.'], fixed({ title: 'Mixed rhythm', bpm: 64, bars: 2 }, [[0, 1, 0, 0], [1, 0.5, 0, 0], [1.5, 0.5, 0, 0], [2, 1, 1, 0], [3, 1, 0, 0], [4, 1, 0, 0], [5, 0.5, 0, 0], [5.5, 0.5, 0, 0], [6, 2, 1, 0]])),
  ],
});

// ---------------------------------------------------------------- bass course

const BASS = [
  {
    id: 'b-first', title: 'First steps', icon: '👋', level: 'entry',
    blurb: 'Never held a bass? Start here. We go slowly and explain everything.',
    lessons: [
      {
        id: 'b-meet', title: 'Meet your bass', icon: '🎸',
        intro: 'Welcome! In five minutes you will know your way around the instrument.',
        steps: [
          learn('The parts', [
            'Your bass has a **body** (the big part), a **neck** with metal strips called **frets**, and a **headstock** with the tuning pegs.',
            'A standard bass has **four strings**. From the thickest to the thinnest they are **E, A, D, G**. Memory trick: **E**at **A**ll **D**ay, **G**uys.',
            'The thickest string sounds the lowest. The thinnest sounds the highest.',
          ], { board: boardOpen }),
          learn('Holding it', [
            'Sit up straight with the bass on your right leg (left leg if you are left-handed), or use a strap so it hangs at the same height standing or sitting.',
            'Rest your plucking **thumb** on the pickup (the black bar under the strings) or on the E string.',
            'Pluck with the **index and middle finger**, alternating like walking: index, middle, index, middle. Pull the string toward your thumb so the finger lands on the next string – that is a **rest stroke**.',
          ]),
          learn('Tuning first', [
            'An out-of-tune bass makes everything sound wrong, even when you play it right.',
            'Open **Play & Check**, enable the mic and use the tuner: play each open string and turn its peg until the needle is in the middle and the note name matches (E, A, D, G).',
            'Do this every time you pick up your bass. It takes 30 seconds.',
          ]),
          play('Your very first notes', ['Pluck the thickest string (E) once on every count. Press 👂 **Listen** first, then 🎯 **Play along** – the mic checks you.'], fixed({ title: 'First pluck', bpm: 56, bars: 2, tonic: 4 }, [0, 2, 4, 6].map((t) => [t, 2, 0, 0]))),
          quiz('strings'),
        ],
      },
      {
        id: 'b-tab', title: 'Reading tab', icon: '📜',
        intro: 'Tab is a picture of your strings. No music theory needed.',
        steps: [
          learn('Lines are strings', [
            'Tab has one line per string. The **top line is the G string** (the thinnest), the **bottom line is the E string** (the thickest) – as if you look down at your bass on your lap.',
            'A **number** on a line tells you which **fret** to press. **0** means play the string **open** – no finger at all.',
            'Read from left to right, like text. Under each note you see the count (1 & 2 &…).',
          ]),
          play('Read and play: open strings', ['Follow the numbers on the lines – all zeros, so no fingers needed. Watch which line each 0 is on.'], fixed({ title: 'Reading open strings', bpm: 60, bars: 2, tonic: 4 }, [[0, 1, 0, 0], [1, 1, 0, 0], [2, 1, 1, 0], [3, 1, 1, 0], [4, 1, 2, 0], [5, 1, 2, 0], [6, 2, 0, 0]])),
          quiz('readTab'),
          learn('Root notes are orange', [
            'In this app, the **root** – the "home" note of the key – is orange. Bass lines love to start and end on it.',
            'The fretboard under the tab shows the shape. The filled circle is the note to play now; the ring is the next one.',
            'Tip: in ⚙ Settings, set **Fretboard labels** to **Finger** to see which finger to use for every note.',
          ]),
          play('Read and play: a riff', ['Now with fret numbers. The fretboard below shows where each note is – and which one comes next.'], fixed({ title: 'Reading a riff', bpm: 60, bars: 2, tonic: 9 }, [[0, 1, 1, 0], [1, 1, 1, 0], [2, 1, 1, 3], [3, 1, 1, 5], [4, 1, 1, 0], [5, 1, 1, 0], [6, 2, 1, 3]])),
        ],
      },
      {
        id: 'b-open', title: 'Open strings', icon: '🎵',
        intro: 'Your first real notes – no left hand needed yet.',
        steps: [
          learn('How to pluck', [
            'Place your thumb on the pickup. Pluck the **E string** with your index finger, pulling it toward you so your finger stops on the A string.',
            'Now pluck again with your middle finger. Keep alternating. Aim for every note to sound **equally loud**.',
            'Press ▶ **Play** to hear the exercise first. You can **pause** any time, click the tab to start from another spot, and lower the tempo with the slider.',
          ], { board: boardOpen }),
          play('The E string', ['Four slow notes per bar on the open E string. Count **1, 2, 3, 4** out loud.'], fixed({ title: 'Open E', bpm: 60, bars: 2, tonic: 4 }, [0, 1, 2, 3, 4, 5, 6, 7].map((t) => [t, 1, 0, 0]))),
          play('E and A', ['Two notes on E, two on A. Move your plucking fingers to the next string – your thumb can stay on the pickup.'], fixed({ title: 'E and A', bpm: 60, bars: 2, tonic: 4 }, [[0, 1, 0, 0], [1, 1, 0, 0], [2, 1, 1, 0], [3, 1, 1, 0], [4, 1, 0, 0], [5, 1, 0, 0], [6, 2, 1, 0]])),
          play('All four strings', ['E, A, D, G – up and back down. Rest each finger on the next string after you pluck.'], fixed({ title: 'Open-string walk', bpm: 60, bars: 2, tonic: 4 }, [[0, 1, 0, 0], [1, 1, 1, 0], [2, 1, 2, 0], [3, 1, 3, 0], [4, 1, 2, 0], [5, 1, 1, 0], [6, 2, 0, 0]])),
        ],
      },
      {
        id: 'b-fret', title: 'Your first fretted notes', icon: '☝️',
        intro: 'Time for the left hand. One finger per fret makes it easy.',
        steps: [
          learn('Pressing a fret', [
            'Press the string with your **fingertip just behind the metal fret** (on the side toward the body). Not on top of it, not in the middle.',
            'Use only as much pressure as you need for a clean note. Your thumb rests behind the neck, roughly behind your middle finger.',
            '**One finger per fret**: index on fret 1, middle on 2, ring on 3, pinky on 4. Your hand barely needs to move.',
          ], { board: boardFrets(1, [0, 2, 3, 5]) }),
          play('A string: 0 – 3 – 5', ['Open A, then fret 3 (ring finger), then fret 5 (pinky, or move your hand up). These are the notes A, C and D.'], fixed({ title: 'First fretted notes', bpm: 60, bars: 2, tonic: 9 }, [[0, 1, 1, 0], [1, 1, 1, 3], [2, 1, 1, 5], [3, 1, 1, 3], [4, 1, 1, 0], [5, 1, 1, 3], [6, 2, 1, 5]])),
          play('Two strings', ['E string fret 5 is the same note as the open A string! Play both and listen.'], fixed({ title: 'Same note, two places', bpm: 60, bars: 2, tonic: 9, scale: 'minorPentatonic' }, [[0, 1, 0, 5], [1, 1, 1, 0], [2, 1, 0, 5], [3, 1, 1, 0], [4, 1, 0, 3], [5, 1, 0, 5], [6, 2, 1, 0]])),
          play('Walking up the E string', ['Open, fret 3, fret 5, fret 3. Keep your thumb behind the neck.'], fixed({ title: 'E string walk', bpm: 60, bars: 2, tonic: 4, scale: 'minorPentatonic' }, [[0, 1, 0, 0], [1, 1, 0, 3], [2, 1, 0, 5], [3, 1, 0, 3], [4, 1, 0, 0], [5, 1, 0, 3], [6, 2, 0, 0]])),
        ],
      },
      countingLesson('bass'),
      {
        id: 'b-first-challenge', title: 'First steps challenge', icon: '🏆', kind: 'challenge',
        intro: 'Play a real little bass line at three tempos. Every tempo you play earns stars.',
        steps: [
          play('Your first groove', ['A real groove, made for you. Listen once, then play along. The tempo goes up a little each round.'], gen('groove-licks', { difficulty: 'entry', bars: '2' }), { tempos: LADDER }),
        ],
      },
    ],
  },
  {
    id: 'b-grooves', title: 'First grooves', icon: '🔁', level: 'beginner',
    blurb: 'Roots, fifths and octaves – the three moves behind thousands of bass lines.',
    lessons: [
      {
        id: 'b-roots', title: 'Root notes', icon: '🌳',
        intro: 'The bass player\'s first job: play the root of each chord, in time.',
        steps: [
          learn('What is a root?', [
            'Every chord has a **root** – the note it is named after. A **C** chord\'s root is C, an **Am** chord\'s root is A.',
            'When you play the roots in time with the drums, the whole band suddenly sounds solid. That is why bass players are loved.',
            'The chord names are shown above the tab. Try to say them out loud as they go by.',
          ]),
          play('Roots over a pop progression', ['One root per beat, changing with the chords.'], gen('chord-grooves', { difficulty: 'entry', pattern: 'roots', progression: 'pop' })),
          play('Roots over a rock progression', ['Same idea, new chords. Glance at the next chord name while you play.'], gen('chord-grooves', { difficulty: 'entry', pattern: 'roots', progression: 'rock' })),
          play('Long roots', ['Two beats per note – listen to how the chord changes feel.'], gen('chord-grooves', { difficulty: 'entry', pattern: 'halves', progression: 'fifties' })),
        ],
      },
      {
        id: 'b-fifth', title: 'Root & fifth', icon: '✌️',
        intro: 'The most useful shape in bass playing.',
        steps: [
          learn('The fifth shape', [
            'From any root, the **fifth** is **one string up and two frets up**. Example: root on E string fret 5 (A) → fifth on A string fret 7 (E).',
            'Root–fifth works over almost any chord, major or minor. Country, rock, pop – it is everywhere.',
          ], { board: (t) => [{ string: S(t, 0), fret: 5 }, { string: S(t, 1), fret: 7 }] }),
          quiz('intervals'),
          play('Root–fifth', ['Root on 1 and 3, fifth on 2 and 4.'], gen('chord-grooves', { difficulty: 'beginner', pattern: 'rootFifth', progression: 'rock' })),
          play('Boom-chick', ['Country style: the fifth is played **below** the root.'], gen('chord-grooves', { difficulty: 'beginner', pattern: 'boomChick', progression: 'pop' })),
          play('Root–fifth halves', ['Slow and long: root for two beats, fifth for two.'], gen('chord-grooves', { difficulty: 'entry', pattern: 'halves', progression: 'minorGroove' })),
        ],
      },
      {
        id: 'b-octave', title: 'Octaves', icon: '🪀',
        intro: 'Same note, higher: the disco and funk secret.',
        steps: [
          learn('The octave shape', [
            'The **octave** is the same note 12 frets higher, but there is a closer spot: **two strings up, two frets up**.',
            'Use your index finger for the root and your ring finger or pinky for the octave. Mute the string in between by letting your fingers touch it lightly.',
          ], { board: (t) => [{ string: S(t, 0), fret: 5 }, { string: S(t, 2), fret: 7 }] }),
          play('Slow octaves', ['Root on beat 1, octave on beat 3. Mute the string in between.'], fixed({ title: 'Slow octaves', bpm: 60, bars: 2, tonic: 9 }, [[0, 2, 0, 5], [2, 2, 2, 7], [4, 2, 0, 5], [6, 2, 2, 7]])),
          play('Octave pump', ['Root, octave, root, octave – bouncy and even.'], gen('speed-bursts', { difficulty: 'beginner', pattern: 'octaves' })),
          play('Disco octaves', ['Octaves through a progression – instant dance floor.'], gen('chord-grooves', { difficulty: 'intermediate', pattern: 'octaves', progression: 'minorPop' })),
        ],
      },
      {
        id: 'b-penta', title: 'The minor pentatonic box', icon: '📦',
        intro: 'Five notes that sound good over almost anything.',
        steps: [
          learn('Box 1', [
            'The **minor pentatonic** scale has only five notes, and none of them clash. That is why rock, blues and funk use it constantly.',
            'Box 1 starts on the root with your index finger. Use one finger per fret. The orange circles are roots.',
          ], { board: boardBox(9, 'minorPentatonic', 0) }),
          play('Up and down the box', ['Slowly, one note per beat. Say the note names if you can.'], gen('scale-runs', { difficulty: 'entry', scale: 'minorPentatonic', key: '9' })),
          play('A real lick from the box', ['Same notes, now with rhythm. Listen first, then play along.'], gen('groove-licks', { difficulty: 'beginner', style: 'rock', key: '9' })),
          play('Another one', ['A funky one from the same box.'], gen('groove-licks', { difficulty: 'beginner', style: 'funk', key: '9' })),
        ],
      },
      {
        id: 'b-grooves-challenge', title: 'Groove challenge', icon: '🏆', kind: 'challenge',
        intro: 'A beginner groove at three tempos.',
        steps: [play('Beginner groove', ['Lock in with the click.'], gen('groove-licks', { difficulty: 'beginner', bars: '2' }), { tempos: LADDER })],
      },
    ],
  },
  {
    id: 'b-chords', title: 'Chords & progressions', icon: '🎼', level: 'beginner',
    blurb: 'Hear and follow chord changes: triads, I–IV–V and the 12-bar blues.',
    lessons: [
      {
        id: 'b-triads', title: 'What is a chord?', icon: '🔺',
        intro: 'Bass plays one note at a time – but those notes come from the chord.',
        steps: [
          learn('Triads', [
            'A chord is notes played together. The simplest is a **triad**: root, **3rd** and **5th**.',
            'The 3rd decides the mood: a **major 3rd** (4 frets up) sounds happy, a **minor 3rd** (3 frets up) sounds sad.',
            'Playing a chord\'s notes one after another is called an **arpeggio** – a bass player\'s way to play chords.',
          ]),
          quiz('chordTones'),
          play('Arpeggios through the changes', ['1 – 3 – 5 – 3 for every chord. Listen to how major and minor chords sound different.'], gen('chord-grooves', { difficulty: 'beginner', pattern: 'arpeggio', progression: 'fifties' })),
          play('Minor arpeggios', ['Same pattern over a minor progression.'], gen('chord-grooves', { difficulty: 'beginner', pattern: 'arpeggio', progression: 'minorPop' })),
        ],
      },
      {
        id: 'b-145', title: 'I – IV – V', icon: '🎯',
        intro: 'Three chords, a million songs.',
        steps: [
          learn('Numbers instead of names', [
            'Chords are numbered by their place in the key: in C major, **I = C, IV = F, V = G**. Lower-case numerals (ii, vi) are minor chords.',
            'Learn the shape, not the names: on the bass, IV is one string up from I (same fret), and V is two frets above IV.',
          ]),
          play('Rock roots', ['I – IV – V – IV, roots only.'], gen('chord-grooves', { difficulty: 'entry', progression: 'rock', pattern: 'roots' })),
          play('Rock progression', ['I – IV – V – IV with root and fifth.'], gen('chord-grooves', { difficulty: 'beginner', progression: 'rock', pattern: 'rootFifth' })),
          quiz('progressions'),
        ],
      },
      {
        id: 'b-blues', title: 'The 12-bar blues', icon: '🎷',
        intro: 'The most famous song form in popular music.',
        steps: [
          learn('Twelve bars', [
            'Four bars of I, two of IV, two of I, then V – IV – I – V. Then it starts again.',
            'Count the bars out loud the first few times. Once the form is in your ears, you can jam with anyone.',
          ]),
          play('Blues in halves', ['Root and fifth, two beats each.'], gen('chord-grooves', { difficulty: 'entry', progression: 'blues', pattern: 'halves' })),
          play('Blues walking up', ['Now four notes per bar.'], gen('chord-grooves', { difficulty: 'beginner', progression: 'blues', pattern: 'rootFifth' }), { passes: 1 }),
          play('Blues shuffle lick', ['A lick to play over the blues.'], gen('groove-licks', { difficulty: 'beginner', style: 'blues' })),
        ],
      },
      {
        id: 'b-minor', title: 'Minor progressions', icon: '🌙',
        intro: 'Darker colours: i – ♭VI – ♭III – ♭VII and friends.',
        steps: [
          play('Minor pop', ['The progression from countless modern hits.'], gen('chord-grooves', { difficulty: 'beginner', progression: 'minorPop' })),
          play('Andalusian cadence', ['Walking down: i – ♭VII – ♭VI – V. Flamenco meets rock.'], gen('chord-grooves', { difficulty: 'beginner', progression: 'andalusian' })),
        ],
      },
      {
        id: 'b-chords-challenge', title: 'Changes challenge', icon: '🏆', kind: 'challenge',
        intro: 'Follow a progression at three tempos.',
        steps: [play('Follow the changes', ['Read the chord names ahead.'], gen('chord-grooves', { difficulty: 'beginner' }), { tempos: LADDER })],
      },
    ],
  },
  {
    id: 'b-tech', title: 'Techniques', icon: '🛠', level: 'intermediate',
    blurb: 'Slides, hammer-ons, pull-offs, ghost notes and swing – the spice.',
    lessons: [
      {
        id: 'b-slides', title: 'Slides', icon: '↗️',
        intro: 'Glide between notes for a vocal, singing sound.',
        steps: [
          learn('How to slide', [
            'Pluck the first note, then **keep pressing** and glide along the string to the next fret. Do not pluck again.',
            'In tab a slide is a slanted line between two numbers. The second note sounds because your finger keeps the string ringing.',
          ]),
          play('Slide up, slide down', ['Fret 5 → 7 and back on the A string.'], fixed({ title: 'Slides', bpm: 66, bars: 2, tonic: 9, scale: 'minor' }, [[0, 1, 1, 5], [1, 1, 1, 7, '/'], [2, 1, 1, 5, '\\'], [3, 1, 0, 5], [4, 1, 1, 5], [5, 1, 1, 7, '/'], [6, 2, 1, 5, '\\']])),
          play('Slides in a soul line', ['Slides make it sing.'], gen('groove-licks', { difficulty: 'intermediate', style: 'soul' })),
        ],
      },
      {
        id: 'b-legato', title: 'Hammer-ons & pull-offs', icon: '🔨',
        intro: 'Two notes, one pluck.',
        steps: [
          learn('Legato', [
            '**Hammer-on (h)**: pluck a note, then slam another finger down on a higher fret. The new note sounds without plucking.',
            '**Pull-off (p)**: with both fingers down, pluck, then pull the higher finger off sideways – it plucks the string for you.',
          ]),
          quiz('techniques'),
          play('Hammer and pull', ['5 h 7, 7 p 5 on the D string.'], fixed({ title: 'Legato', bpm: 66, bars: 2, tonic: 7, scale: 'minorPentatonic' }, [[0, 0.5, 2, 5], [0.5, 1.5, 2, 7, 'h'], [2, 0.5, 2, 7], [2.5, 1.5, 2, 5, 'p'], [4, 0.5, 1, 5], [4.5, 1.5, 1, 7, 'h'], [6, 2, 0, 5]])),
          play('Legato groove', ['A laid-back line with hammer-ons.'], gen('groove-licks', { difficulty: 'intermediate', style: 'neosoul' })),
        ],
      },
      {
        id: 'b-ghost', title: 'Ghost notes', icon: '👻',
        intro: 'The percussive "x" that makes funk feel funky.',
        steps: [
          learn('Muted notes', [
            'A ghost note is a pluck on a **muted** string: rest your fretting fingers lightly on the string without pressing it down.',
            'You hear a short "thud" instead of a note. It keeps the 16th-note pulse going between real notes.',
          ]),
          play('Funk with ghosts', ['Note – ghost – note. Keep the plucking hand moving evenly.'], fixed({ title: 'Ghost notes', bpm: 72, bars: 2, tonic: 4, scale: 'minorPentatonic' }, [[0, 0.5, 0, 0], [0.75, 0.25, 0, 0, 'x'], [1, 0.5, 2, 2], [1.75, 0.25, 2, 2, 'x'], [2, 0.5, 0, 0], [2.75, 0.25, 0, 0, 'x'], [3, 1, 1, 2], [4, 0.5, 0, 0], [4.75, 0.25, 0, 0, 'x'], [5, 0.5, 2, 2], [5.75, 0.25, 2, 2, 'x'], [6, 2, 0, 0]])),
          play('Funk lick', ['Ghost notes in a real funk lick.'], gen('groove-licks', { difficulty: 'intermediate', style: 'funk' })),
        ],
      },
      {
        id: 'b-swing', title: 'Swing & shuffle', icon: '🕺',
        intro: 'Long-short, long-short – the heartbeat of blues and jazz.',
        steps: [
          learn('Swung 8ths', [
            'In a **shuffle**, 8th notes are not even: the first of each pair is longer, the second shorter – like "**doo**-ba **doo**-ba".',
            'The tab looks the same; the feel is different. Listen to the play-along sound a few times before you join in.',
          ]),
          play('Blues shuffle', ['Feel the bounce.'], gen('groove-licks', { difficulty: 'beginner', style: 'blues' })),
          play('Jazz swing', ['Swing in a jazz line.'], gen('groove-licks', { difficulty: 'intermediate', style: 'jazz' })),
        ],
      },
      {
        id: 'b-tech-challenge', title: 'Technique challenge', icon: '🏆', kind: 'challenge',
        intro: 'An intermediate lick full of techniques.',
        steps: [play('Funk lick', ['Ghosts, slides and octaves.'], gen('groove-licks', { difficulty: 'intermediate', style: 'funk' }), { tempos: LADDER })],
      },
    ],
  },
  {
    id: 'b-styles', title: 'Groove styles', icon: '🎶', level: 'intermediate',
    blurb: 'Rock, Motown, reggae, funk, disco, latin and more.',
    lessons: ['rock', 'soul', 'reggae', 'funk', 'disco', 'latin', 'country'].map((style) => ({
      id: `b-style-${style}`, title: { rock: 'Rock', soul: 'Motown soul', reggae: 'Reggae', funk: 'Funk', disco: 'Disco', latin: 'Latin', country: 'Country' }[style], icon: { rock: '🤘', soul: '💜', reggae: '🌴', funk: '🕶', disco: '🪩', latin: '💃', country: '🤠' }[style],
      intro: 'Two licks in this style: first a gentle one, then the real thing.',
      steps: [
        play('Warm-up', ['A simpler lick in this style.'], gen('groove-licks', { difficulty: 'beginner', style })),
        play('The real thing', ['Now at intermediate level.'], gen('groove-licks', { difficulty: 'intermediate', style })),
        play('The long version', ['Four bars: call, answer, repeat, resolve.'], gen('groove-licks', { difficulty: 'intermediate', style, bars: '4' }), { passes: 1 }),
      ],
    })).concat([{
      id: 'b-styles-challenge', title: 'Style challenge', icon: '🏆', kind: 'challenge',
      intro: 'A surprise style at three tempos.',
      steps: [play('Surprise style', ['Which style is it? Look at the info chips.'], gen('groove-licks', { difficulty: 'intermediate', bars: '4' }), { tempos: LADDER })],
    }]),
  },
  {
    id: 'b-scales', title: 'Scales & modes', icon: '🪜', level: 'intermediate',
    blurb: 'Major, minor, Dorian, Mixolydian, blues – and the moods they create.',
    lessons: [
      ['major', 'Major scale', '☀️', 'The do-re-mi scale. Bright and happy.'],
      ['minor', 'Natural minor', '🌧', 'The sad cousin of major.'],
      ['dorian', 'Dorian mode', '🌆', 'Minor with a bright 6th – funk and soul love it.'],
      ['mixolydian', 'Mixolydian mode', '🌅', 'Major with a flat 7th – rock and blues.'],
      ['blues', 'Blues scale', '🎷', 'Minor pentatonic plus the gritty ♭5.'],
    ].map(([scale, title, icon, intro]) => ({
      id: `b-scale-${scale}`, title, icon, intro,
      steps: [
        learn(title, [intro, 'Look at the shape on the fretboard first, then play it slowly. The orange notes are roots.'], { board: boardBox(7, scale, 0) }),
        play('Slow run', ['One octave, even 8ths.'], gen('scale-runs', { difficulty: 'beginner', scale })),
        play('Scale run', ['Up and down the shape.'], gen('scale-runs', { difficulty: 'intermediate', scale })),
        quiz('scaleNotes', 1, { scale }),
      ],
    })).concat([{
      id: 'b-scales-challenge', title: 'Scale challenge', icon: '🏆', kind: 'challenge',
      intro: 'An advanced scale pattern.',
      steps: [play('Scale sequence', ['Groups and leaps.'], gen('scale-runs', { difficulty: 'advanced' }), { tempos: LADDER })],
    }]),
  },
  {
    id: 'b-walk', title: 'Walking & approach notes', icon: '🚶', level: 'advanced',
    blurb: 'Connect the chords like a jazz player.',
    lessons: [
      {
        id: 'b-approach', title: 'Approach notes', icon: '🧲',
        intro: 'A half step away from the next root makes every change feel inevitable.',
        steps: [
          learn('Leading into the next chord', ['On beat 4, play a note **one fret below or above** the next chord\'s root. Your ear hears the pull.']),
          play('Root–fifth + approach', ['Watch the last note of each bar.'], gen('chord-grooves', { difficulty: 'intermediate', pattern: 'approach' })),
          play('Motown bounce', ['Approach notes, Motown style.'], gen('chord-grooves', { difficulty: 'advanced', pattern: 'motown', progression: 'soul' })),
        ],
      },
      {
        id: 'b-walking', title: 'Walking bass', icon: '🎩',
        intro: 'Four notes a bar: 1 – 3 – 5 – approach.',
        steps: [
          play('Walking through a ii–V–I', ['Quarter notes, smooth and even.'], gen('chord-grooves', { difficulty: 'advanced', pattern: 'walking', progression: 'jazz' })),
          play('Walking the blues', ['The 12-bar blues, jazz style.'], gen('chord-grooves', { difficulty: 'advanced', pattern: 'walking', progression: 'blues' })),
        ],
      },
      {
        id: 'b-keys', title: 'Key changes', icon: '🔑',
        intro: 'Songs that lift into a new key.',
        steps: [play('Key change', ['Watch the KEY label above the tab.'], gen('key-changes', { difficulty: 'intermediate' }), { passes: 1 }), play('Another key change', ['A different move.'], gen('key-changes', { difficulty: 'advanced' }), { passes: 1 })],
      },
      {
        id: 'b-walk-challenge', title: 'Jazz challenge', icon: '🏆', kind: 'challenge',
        intro: 'Walk a progression at three tempos.',
        steps: [play('Walk it', ['Stay relaxed.'], gen('chord-grooves', { difficulty: 'advanced', pattern: 'walking' }), { tempos: LADDER })],
      },
    ],
  },
  {
    id: 'b-speed', title: 'Speed & 16ths', icon: '⚡', level: 'advanced',
    blurb: 'Clean, fast fingers and dense grooves.',
    lessons: [
      { id: 'b-speed-seq', title: 'Scale sequences', icon: '🏃', intro: 'Four-note groups climbing and falling.', steps: [play('Warm-up', ['8th notes first.'], gen('speed-bursts', { difficulty: 'intermediate', pattern: 'sequence' })), play('Sequence', ['Now in 16ths.'], gen('speed-bursts', { difficulty: 'advanced', pattern: 'sequence' }))] },
      { id: 'b-gallop', title: 'Gallops', icon: '🐎', intro: 'The metal rhythm: 8th + two 16ths.', steps: [play('Root–fifth–octave', ['String crossing warm-up.'], gen('speed-bursts', { difficulty: 'intermediate', pattern: 'arpeggio' })), play('Gallop', ['Even and tight.'], gen('speed-bursts', { difficulty: 'advanced', pattern: 'gallop' }))] },
      { id: 'b-funk16', title: '16th funk', icon: '🕺', intro: 'Dense, syncopated, ghosted.', steps: [play('16th funk line', ['Over the changes.'], gen('chord-grooves', { difficulty: 'advanced', pattern: 'funk16', progression: 'dorianVamp' })), play('Advanced funk', ['Count "1 e & a".'], gen('groove-licks', { difficulty: 'advanced', style: 'funk' }))] },
      { id: 'b-metal', title: 'Metal & Phrygian', icon: '🤘', intro: 'Dark modes, fast pedal tones.', steps: [play('Phrygian vamp', ['i – ♭II.'], gen('chord-grooves', { difficulty: 'advanced', progression: 'phrygianVamp' })), play('Metal lick', ['Pedal on the low root.'], gen('groove-licks', { difficulty: 'advanced', style: 'metal' }))] },
      {
        id: 'b-speed-challenge', title: 'Final challenge', icon: '🏆', kind: 'challenge',
        intro: 'An advanced lick at three tempos. You have come a long way!',
        steps: [play('The final boss', ['Breathe. Relax. Groove.'], gen('groove-licks', { difficulty: 'advanced', bars: '4' }), { tempos: LADDER })],
      },
    ],
  },
];

// ---------------------------------------------------------------- guitar course

const POWER_E = [0, 2, 2, -1, -1, -1], POWER_A = [-1, 0, 2, 2, -1, -1];
const EM = [0, 2, 2, 0, 0, 0], AM = [-1, 0, 2, 2, 1, 0];

const GUITAR = [
  {
    id: 'g-first', title: 'First steps', icon: '👋', level: 'entry',
    blurb: 'Never held a guitar? Start here. We go slowly and explain everything.',
    lessons: [
      {
        id: 'g-meet', title: 'Meet your guitar', icon: '🎸',
        intro: 'Welcome! In five minutes you will know your way around the instrument.',
        steps: [
          learn('The parts', [
            'Your guitar has a **body**, a **neck** with metal strips called **frets**, and a **headstock** with the tuning pegs.',
            'It has **six strings**. From the thickest to the thinnest: **E A D G B E**. Memory trick: **E**ddie **A**te **D**ynamite, **G**ood **B**ye **E**ddie.',
            'There are two E strings: the thick low **E** and the thin high **e**. Tab writes the high one in lower case.',
          ], { board: boardOpen }),
          learn('Holding it', [
            'Sit with the guitar on your right leg (left leg if you are left-handed), body close to you, neck pointing slightly up.',
            'Hold the **pick** between the side of your index finger and your thumb, with just the tip showing. Strum from the wrist, not the elbow.',
            'Your fretting thumb rests behind the neck. Keep your wrist relaxed and slightly bent.',
          ]),
          learn('Tuning first', [
            'Open **Play & Check**, enable the mic and use the tuner: play each open string and turn its peg until the needle is centred on E, A, D, G, B, E.',
            'New strings go out of tune quickly – check every time you play.',
          ]),
          play('Your very first notes', ['Pick the thinnest string (high e) once every two beats. Press 👂 **Listen** first, then 🎯 **Play along** – the mic checks you.'], fixed({ title: 'First notes', bpm: 56, bars: 2, tonic: 4 }, [0, 2, 4, 6].map((t) => [t, 2, 5, 0]))),
          quiz('strings'),
        ],
      },
      {
        id: 'g-tab', title: 'Reading tab', icon: '📜',
        intro: 'Tab is a picture of your strings. No music theory needed.',
        steps: [
          learn('Lines are strings', [
            'Tab has six lines. The **top line is the thin high e string**, the **bottom line the thick low E** – as if you look down at the guitar on your lap.',
            'A **number** tells you which **fret** to press. **0** means play the string **open**.',
            'Numbers stacked on top of each other are played **together** – that is a chord.',
          ]),
          play('Read and play: open strings', ['All zeros – watch which line each one is on.'], fixed({ title: 'Reading open strings', bpm: 60, bars: 2, tonic: 4 }, [[0, 1, 5, 0], [1, 1, 5, 0], [2, 1, 4, 0], [3, 1, 4, 0], [4, 1, 3, 0], [5, 1, 3, 0], [6, 2, 5, 0]])),
          quiz('readTab'),
          learn('Help on screen', [
            'Orange numbers are **root** notes. The fretboard below the tab shows the current note (filled) and the next (ring).',
            'In ⚙ Settings set **Fretboard labels** to **Finger** to see which finger to use for each note.',
          ]),
          play('Read and play: a melody', ['Now with fret numbers on the high e string.'], fixed({ title: 'Reading a melody', bpm: 60, bars: 2, tonic: 4, scale: 'minor' }, [[0, 1, 5, 0], [1, 1, 5, 2], [2, 1, 5, 3], [3, 1, 5, 2], [4, 1, 5, 0], [5, 1, 5, 2], [6, 2, 5, 0]])),
        ],
      },
      {
        id: 'g-open', title: 'Open strings & picking', icon: '🎵',
        intro: 'Your first notes – just the picking hand.',
        steps: [
          learn('Down-strokes', [
            'Pick each string with a small, relaxed **down-stroke**. Aim for even volume.',
            'Press ▶ **Play** to hear it first. You can **pause**, click the tab to start somewhere else, and slow it down with the tempo slider.',
          ], { board: boardOpen }),
          play('High e and B', ['Four notes on the high e, four on B.'], fixed({ title: 'Open e and B', bpm: 60, bars: 2, tonic: 4 }, [[0, 1, 5, 0], [1, 1, 5, 0], [2, 1, 5, 0], [3, 1, 5, 0], [4, 1, 4, 0], [5, 1, 4, 0], [6, 2, 4, 0]])),
          play('All six strings', ['Low E up to high e. Keep the pick close to the strings.'], fixed({ title: 'Open-string walk', bpm: 60, bars: 2, tonic: 4 }, [[0, 1, 0, 0], [1, 1, 1, 0], [2, 1, 2, 0], [3, 1, 3, 0], [4, 1, 4, 0], [5, 1, 5, 0], [6, 2, 0, 0]])),
        ],
      },
      {
        id: 'g-fret', title: 'Your first fretted notes', icon: '☝️',
        intro: 'Time for the fretting hand.',
        steps: [
          learn('Pressing a fret', [
            'Press with your **fingertip just behind the fret**. Arch your finger so you do not touch the string below.',
            '**One finger per fret**: index on 1, middle on 2, ring on 3, pinky on 4.',
          ], { board: boardFrets(5, [0, 1, 3]) }),
          play('High e: 0 – 1 – 3', ['E, F, G – your first melody notes.'], fixed({ title: 'First fretted notes', bpm: 60, bars: 2, tonic: 4, scale: 'phrygian' }, [[0, 1, 5, 0], [1, 1, 5, 1], [2, 1, 5, 3], [3, 1, 5, 1], [4, 1, 5, 0], [5, 1, 5, 1], [6, 2, 5, 3]])),
          play('B string melody', ['B, C, D on the B string, then back to the open e.'], fixed({ title: 'B string melody', bpm: 60, bars: 2, tonic: 0, scale: 'major' }, [[0, 1, 4, 1], [1, 1, 4, 3], [2, 1, 4, 1], [3, 1, 4, 0], [4, 1, 4, 1], [5, 1, 4, 3], [6, 2, 5, 0]])),
          play('Low string riff', ['Thick strings now: open E, fret 3, open A, fret 2.'], fixed({ title: 'Low riff', bpm: 60, bars: 2, tonic: 4, scale: 'minorPentatonic' }, [[0, 1, 0, 0], [1, 1, 0, 3], [2, 1, 1, 0], [3, 1, 1, 2], [4, 1, 0, 0], [5, 1, 0, 3], [6, 2, 0, 0]])),
        ],
      },
      countingLesson('guitar'),
      {
        id: 'g-first-challenge', title: 'First steps challenge', icon: '🏆', kind: 'challenge',
        intro: 'A tiny melody at three tempos.',
        steps: [play('Your first lick', ['Listen once, then play along.'], gen('groove-licks', { difficulty: 'entry', bars: '2' }), { tempos: LADDER })],
      },
    ],
  },
  {
    id: 'g-chords1', title: 'First chords', icon: '🎶', level: 'entry',
    blurb: 'Power chords, Em and Am, then G, C and D – one at a time.',
    lessons: [
      {
        id: 'g-power', title: 'Power chords', icon: '⚡',
        intro: 'Two fingers, three strings, pure rock.',
        steps: [
          learn('E5 and A5', [
            'A **power chord** is a root and its fifth. **E5**: open low E plus fret 2 on the A and D strings.',
            '**A5** is the same shape one string over: open A plus fret 2 on D and G.',
            'Strum only those strings. Let your fingers lightly touch the others to mute them.',
          ], { board: boardShape(POWER_E) }),
          quiz('chordShapes', 1),
          play('E5 – A5', ['One strum per bar, let it ring.'], strumFixed({ title: 'E5 and A5', bpm: 60, bars: 4, tonic: 4 }, [
            { name: 'E5', frets: POWER_E, t0: 0, beats: [[0, 4]] }, { name: 'A5', frets: POWER_A, t0: 4, beats: [[4, 4]] },
            { name: 'E5', frets: POWER_E, t0: 8, beats: [[8, 4]] }, { name: 'A5', frets: POWER_A, t0: 12, beats: [[12, 4]] },
          ])),
          play('Power-chord riff', ['Now a little riff – two strums per bar.'], gen('chord-strums', { difficulty: 'entry' })),
          play('Another riff', ['New chords, same shape.'], gen('chord-strums', { difficulty: 'entry' })),
        ],
      },
      {
        id: 'g-em-am', title: 'Em and Am', icon: '🌙',
        intro: 'Your first full chords – both minor, both easy.',
        steps: [
          learn('Em', ['Middle finger on fret 2 of the A string, ring finger on fret 2 of the D string. Strum all six strings.'], { board: boardShape(EM) }),
          learn('Am', ['Move both fingers one string over (D and G, fret 2) and add your index finger on fret 1 of the B string. Do not strum the low E.'], { board: boardShape(AM) }),
          play('Em – Am', ['Two strums per bar. Move your fingers on beat 4.'], strumFixed({ title: 'Em and Am', bpm: 60, bars: 4, tonic: 4, scale: 'minor' }, [
            { name: 'Em', frets: EM, t0: 0, beats: [[0, 2], [2, 2]] }, { name: 'Am', frets: AM, t0: 4, beats: [[4, 2], [6, 2]] },
            { name: 'Em', frets: EM, t0: 8, beats: [[8, 2], [10, 2]] }, { name: 'Am', frets: AM, t0: 12, beats: [[12, 2], [14, 2]] },
          ])),
          play('Minor strumming', ['Am, Dm and Em – one strum per beat.'], gen('chord-strums', { difficulty: 'beginner', progression: 'minorGroove' })),
        ],
      },
      {
        id: 'g-gcd', title: 'G, C and D', icon: '🎵',
        intro: 'The three chords behind countless campfire songs.',
        steps: [
          learn('G', ['Middle finger on fret 3 of the low E, index on fret 2 of A, ring (or pinky) on fret 3 of the high e.'], { board: boardShape([3, 2, 0, 0, 0, 3]) }),
          learn('C', ['Ring finger fret 3 on A, middle fret 2 on D, index fret 1 on B. Skip the low E.'], { board: boardShape([-1, 3, 2, 0, 1, 0]) }),
          learn('D', ['Index fret 2 on G, ring fret 3 on B, middle fret 2 on high e. Strum only the top four strings.'], { board: boardShape([-1, -1, 0, 2, 3, 2]) }),
          play('Strumming quarters', ['Down-strums on every beat. Change chords early.'], gen('chord-strums', { difficulty: 'beginner', progression: 'pop' })),
          play('50s progression', ['The doo-wop classic.'], gen('chord-strums', { difficulty: 'beginner', progression: 'fifties' })),
        ],
      },
      {
        id: 'g-chords1-challenge', title: 'Chord challenge', icon: '🏆', kind: 'challenge',
        intro: 'Strum a progression at three tempos.',
        steps: [play('Strum it', ['Smooth changes beat speed.'], gen('chord-strums', { difficulty: 'beginner' }), { tempos: LADDER })],
      },
    ],
  },
  {
    id: 'g-melody', title: 'Melody & riffs', icon: '🎸', level: 'beginner',
    blurb: 'The minor pentatonic box, your first licks and riffs.',
    lessons: [
      {
        id: 'g-penta', title: 'Minor pentatonic box 1', icon: '📦',
        intro: 'The shape every rock and blues guitarist knows.',
        steps: [
          learn('Box 1', ['Five notes, no clashes. Index finger on the root, one finger per fret. Orange dots are roots.'], { board: boardBox(9, 'minorPentatonic', 0) }),
          play('Up and down', ['Slowly, one note per beat.'], gen('scale-runs', { difficulty: 'entry', scale: 'minorPentatonic', key: '9' })),
          play('In 8ths', ['Same box, twice as many notes.'], gen('scale-runs', { difficulty: 'beginner', scale: 'minorPentatonic', key: '9' })),
          play('First lick', ['A real lick from the box.'], gen('groove-licks', { difficulty: 'beginner', style: 'blues', key: '9' })),
        ],
      },
      {
        id: 'g-riff', title: 'Your first riffs', icon: '🤘',
        intro: 'Low-string riffs: the backbone of rock.',
        steps: [
          play('Rock riff', ['Down-picks, steady 8ths.'], gen('groove-licks', { difficulty: 'beginner', style: 'rock' })),
          play('Punk riff', ['Fast and simple.'], gen('groove-licks', { difficulty: 'beginner', style: 'punk' })),
          play('Metal riff', ['Low pedal tones.'], gen('groove-licks', { difficulty: 'beginner', style: 'metal' })),
        ],
      },
      {
        id: 'g-majpenta', title: 'Major pentatonic', icon: '☀️',
        intro: 'The happy, country-flavoured sibling.',
        steps: [
          learn('Major pentatonic', ['Same shape as minor pentatonic, just three frets lower – the root moves.'], { board: boardBox(7, 'majorPentatonic', 0) }),
          play('Up and down', ['The major box.'], gen('scale-runs', { difficulty: 'beginner', scale: 'majorPentatonic', key: '7' })),
          play('Country lick', ['Bright and bouncy.'], gen('groove-licks', { difficulty: 'beginner', style: 'country' })),
        ],
      },
      {
        id: 'g-melody-challenge', title: 'Lick challenge', icon: '🏆', kind: 'challenge',
        intro: 'A beginner lick at three tempos.',
        steps: [play('Lick', ['Listen first.'], gen('groove-licks', { difficulty: 'beginner' }), { tempos: LADDER })],
      },
    ],
  },
  {
    id: 'g-rhythm', title: 'Rhythm guitar', icon: '🔁', level: 'intermediate',
    blurb: '8th-note strumming, 7th chords and the blues.',
    lessons: [
      {
        id: 'g-strum8', title: 'The classic strum', icon: '↕️',
        intro: 'Down – down-up – up-down-up.',
        steps: [
          learn('Keep the hand moving', [
            'Your strumming hand moves **down on every beat and up on every "&"** – all the time. You only hit the strings where the arrows say.',
            'That is the trick behind every strum pattern: the hand is a pendulum, the strings decide.',
          ]),
          quiz('techniques', 1),
          play('8th-note strumming', ['↓ ↓↑ ↑↓↑'], gen('chord-strums', { difficulty: 'intermediate', progression: 'pop' })),
          play('Rock strum', ['Same hand motion, different chords.'], gen('chord-strums', { difficulty: 'intermediate', progression: 'rock' })),
        ],
      },
      {
        id: 'g-sevenths', title: '7th chords', icon: '7️⃣',
        intro: 'E7, A7, D7, G7 – the bluesy, jazzy colours.',
        steps: [
          learn('Dominant 7ths', ['A 7th chord adds a fourth note that wants to move on. E7 is the E chord with one finger lifted.'], { board: boardShape([0, 2, 0, 1, 0, 0]) }),
          play('Blues strum', ['12 bars of 7th chords.'], gen('chord-strums', { difficulty: 'intermediate', progression: 'blues' }), { passes: 1 }),
          play('Mixolydian rock', ['I – ♭VII – IV – I.'], gen('chord-strums', { difficulty: 'intermediate', progression: 'mixoRock' })),
        ],
      },
      {
        id: 'g-jazzchords', title: 'Jazz chords', icon: '🎩',
        intro: 'maj7 and m7: smooth and dreamy.',
        steps: [play('ii – V – I', ['Soft strums.'], gen('chord-strums', { difficulty: 'intermediate', progression: 'jazz' })), play('Circle progression', ['vi – ii – V – I.'], gen('chord-strums', { difficulty: 'intermediate', progression: 'circle' }))],
      },
      {
        id: 'g-rhythm-challenge', title: 'Rhythm challenge', icon: '🏆', kind: 'challenge',
        intro: 'An 8th-note strum at three tempos.',
        steps: [play('Strum', ['Pendulum hand!'], gen('chord-strums', { difficulty: 'intermediate' }), { tempos: LADDER })],
      },
    ],
  },
  {
    id: 'g-lead', title: 'Lead techniques', icon: '🛠', level: 'intermediate',
    blurb: 'Hammer-ons, pull-offs, slides and bends.',
    lessons: [
      {
        id: 'g-legato', title: 'Hammer-ons & pull-offs', icon: '🔨',
        intro: 'Two notes, one pick stroke.',
        steps: [
          learn('Legato', ['**h**: pick, then hammer a finger onto a higher fret. **p**: pick, then pull the finger off sideways to sound the lower note.']),
          play('Legato in box 1', ['5 h 7, 7 p 5 on the G string.'], fixed({ title: 'Legato', bpm: 66, bars: 2, tonic: 9, scale: 'minorPentatonic' }, [[0, 0.5, 3, 5], [0.5, 1.5, 3, 7, 'h'], [2, 0.5, 3, 7], [2.5, 1.5, 3, 5, 'p'], [4, 0.5, 2, 5], [4.5, 1.5, 2, 7, 'h'], [6, 2, 3, 5]])),
          play('Country hammer-ons', ['Hammer-ons in a country lick.'], gen('groove-licks', { difficulty: 'intermediate', style: 'country' })),
        ],
      },
      {
        id: 'g-slides', title: 'Slides', icon: '↗️',
        intro: 'Glide between notes.',
        steps: [play('Slides', ['Keep pressing through the slide.'], fixed({ title: 'Slides', bpm: 66, bars: 2, tonic: 9, scale: 'minorPentatonic' }, [[0, 1, 3, 5], [1, 1, 3, 7, '/'], [2, 1, 3, 9, '/'], [3, 1, 3, 7, '\\'], [4, 1, 4, 8], [5, 1, 4, 10, '/'], [6, 2, 3, 7]])), play('Neo-soul slides', ['Smooth and vocal.'], gen('groove-licks', { difficulty: 'intermediate', style: 'neosoul' }))],
      },
      {
        id: 'g-bends', title: 'Bends', icon: '🌈',
        intro: 'The most expressive sound on the guitar.',
        steps: [
          learn('How to bend', [
            'Fret the note with your **ring finger**, with your middle and index fingers behind it on the same string to help.',
            'Push the string **up toward the ceiling** until the pitch reaches the target. "**full**" means a whole step (the sound of two frets higher); "**½**" a half step.',
            'Check: play the target note first (two frets higher), then bend to match it.',
          ]),
          quiz('techniques', 1),
          play('Full bends', ['G string fret 7, bent to the sound of fret 9.'], fixed({ title: 'Bends', bpm: 60, bars: 2, tonic: 9, scale: 'minorPentatonic' }, [[0, 1, 3, 9], [1, 1, 3, 7, 'b', 2], [2, 1, 3, 7], [3, 1, 3, 5], [4, 2, 4, 8, 'b', 2], [6, 2, 3, 7]])),
          play('Blues lick with bends', ['A real blues lick.'], gen('groove-licks', { difficulty: 'intermediate', style: 'blues' })),
        ],
      },
      {
        id: 'g-lead-challenge', title: 'Lead challenge', icon: '🏆', kind: 'challenge',
        intro: 'An intermediate lick at three tempos.',
        steps: [play('Lick', ['Make it sing.'], gen('groove-licks', { difficulty: 'intermediate', style: 'rock' }), { tempos: LADDER })],
      },
    ],
  },
  {
    id: 'g-styles', title: 'Styles', icon: '🎶', level: 'intermediate',
    blurb: 'Blues, rock, country, funk, reggae, neo-soul and latin licks.',
    lessons: ['blues', 'rock', 'country', 'funk', 'reggae', 'neosoul', 'latin'].map((style) => ({
      id: `g-style-${style}`, title: { blues: 'Blues', rock: 'Rock', country: 'Country', funk: 'Funk', reggae: 'Reggae', neosoul: 'Neo-soul', latin: 'Latin' }[style], icon: { blues: '🎷', rock: '🤘', country: '🤠', funk: '🕶', reggae: '🌴', neosoul: '🌇', latin: '💃' }[style],
      intro: 'A warm-up lick, then the real thing.',
      steps: [
        play('Warm-up', ['A simpler lick in this style.'], gen('groove-licks', { difficulty: 'beginner', style })),
        play('The real thing', ['Intermediate level.'], gen('groove-licks', { difficulty: 'intermediate', style })),
        play('The long version', ['Four bars: call, answer, repeat, resolve.'], gen('groove-licks', { difficulty: 'intermediate', style, bars: '4' }), { passes: 1 }),
      ],
    })).concat([{
      id: 'g-styles-challenge', title: 'Style challenge', icon: '🏆', kind: 'challenge',
      intro: 'A surprise style at three tempos.',
      steps: [play('Surprise style', ['Which style is it?'], gen('groove-licks', { difficulty: 'intermediate', bars: '4' }), { tempos: LADDER })],
    }]),
  },
  {
    id: 'g-barre', title: 'Barre chords', icon: '🏋️', level: 'advanced',
    blurb: 'Movable shapes that play any chord, plus funk strumming.',
    lessons: [
      {
        id: 'g-eshape', title: 'E-shape barre', icon: '🅴',
        intro: 'The E chord, moved up the neck with your index finger as the nut.',
        steps: [
          learn('F major', [
            'Barre fret 1 with your index finger across all strings, then make an E shape with the other fingers one fret higher. That is **F**.',
            'Roll the index finger slightly onto its bony side, keep the thumb low behind the neck, and pull back gently with your arm.',
            'Slide the same shape up: fret 3 = G, fret 5 = A. The root is on the low E string.',
          ], { board: boardShape([1, 3, 3, 2, 1, 1]) }),
          quiz('chordShapes', 1),
          play('Barre progression', ['Movable shapes everywhere.'], gen('chord-strums', { difficulty: 'advanced', progression: 'rock' })),
          play('Pop with barres', ['The four-chord song, anywhere on the neck.'], gen('chord-strums', { difficulty: 'advanced', progression: 'pop' })),
        ],
      },
      {
        id: 'g-ashape', title: 'A-shape barre', icon: '🅰️',
        intro: 'Root on the A string – Bm, C, D anywhere.',
        steps: [
          learn('B minor', ['Barre fret 2 from the A string down, then the Am shape two frets higher. That is **Bm**.'], { board: boardShape([-1, 2, 4, 4, 3, 2]) }),
          play('Minor barres', ['Am → Bm feel.'], gen('chord-strums', { difficulty: 'advanced', progression: 'minorPop' })),
          play('Andalusian barres', ['Walking down the neck.'], gen('chord-strums', { difficulty: 'advanced', progression: 'andalusian' })),
        ],
      },
      {
        id: 'g-funkstrum', title: 'Funk strumming', icon: '🕺',
        intro: '16th strums with muted "chucks".',
        steps: [play('Funk strum', ['x = release the fretting pressure and strum for a percussive chuck.'], gen('chord-strums', { difficulty: 'advanced', progression: 'dorianVamp' })), play('Funk lick', ['Single-note funk to finish.'], gen('groove-licks', { difficulty: 'advanced', style: 'funk' }))],
      },
      {
        id: 'g-barre-challenge', title: 'Barre challenge', icon: '🏆', kind: 'challenge',
        intro: 'Barre chords at three tempos.',
        steps: [play('Barre it', ['Relax the hand between changes.'], gen('chord-strums', { difficulty: 'advanced' }), { tempos: LADDER })],
      },
    ],
  },
  {
    id: 'g-advanced', title: 'Modes, speed & beyond', icon: '⚡', level: 'advanced',
    blurb: 'Modes, speed bursts, metal, jazz and latin.',
    lessons: [
      { id: 'g-modes', title: 'Modes', icon: '🌈', intro: 'Dorian, Mixolydian, Lydian, Phrygian.', steps: [play('Dorian run', ['Minor with a bright 6th.'], gen('scale-runs', { difficulty: 'advanced', scale: 'dorian' })), play('Mixolydian run', ['Major with a ♭7.'], gen('scale-runs', { difficulty: 'advanced', scale: 'mixolydian' })), play('Lydian run', ['Dreamy ♯4.'], gen('scale-runs', { difficulty: 'advanced', scale: 'lydian' })), quiz('scaleNotes')] },
      { id: 'g-speed', title: 'Speed bursts', icon: '🏃', intro: 'Alternate picking at speed.', steps: [play('Warm-up', ['8ths first.'], gen('speed-bursts', { difficulty: 'intermediate', pattern: 'sequence' })), play('Sequence', ['Small motions.'], gen('speed-bursts', { difficulty: 'advanced', pattern: 'sequence' }))] },
      { id: 'g-metal', title: 'Metal', icon: '🤘', intro: 'Palm-muted gallops and Phrygian riffs.', steps: [play('Gallop', ['Down-down-up.'], gen('speed-bursts', { difficulty: 'advanced', pattern: 'gallop' })), play('Metal riff', ['Down-picking.'], gen('groove-licks', { difficulty: 'advanced', style: 'metal' }))] },
      { id: 'g-jazz', title: 'Jazz lines', icon: '🎩', intro: 'Swing and chromatic colour.', steps: [play('Jazz lick', ['Accent the "&".'], gen('groove-licks', { difficulty: 'advanced', style: 'jazz' })), play('Latin lick', ['Anticipations and clave.'], gen('groove-licks', { difficulty: 'advanced', style: 'latin' }))] },
      {
        id: 'g-final-challenge', title: 'Final challenge', icon: '🏆', kind: 'challenge',
        intro: 'An advanced lick at three tempos. You have come a long way!',
        steps: [play('The final boss', ['Breathe. Relax. Play.'], gen('groove-licks', { difficulty: 'advanced', bars: '4' }), { tempos: LADDER })],
      },
    ],
  },
];

// ---------------------------------------------------------------- API

// count lessons are shared templates: give each instrument its own id
for (const [course, prefix] of [[BASS, 'b'], [GUITAR, 'g']]) {
  for (const unit of course) for (const l of unit.lessons) if (!l.id.startsWith(prefix + '-')) l.id = `${prefix}-${l.id}`;
}

export const COURSES = { bass: BASS, guitar: GUITAR };

export function courseFor(instrument) {
  return COURSES[instrument] || BASS;
}

export function findLesson(lessonId) {
  for (const [instrument, units] of Object.entries(COURSES)) {
    for (const unit of units) {
      const lesson = unit.lessons.find((l) => l.id === lessonId);
      if (lesson) return { instrument, unit, lesson };
    }
  }
  return null;
}

/** All lessons of a course in path order. */
export function flatLessons(instrument) {
  return courseFor(instrument).flatMap((unit) => unit.lessons.map((lesson) => ({ unit, lesson })));
}

/** The recommended next lesson: the first one not done yet. */
export function nextLesson(instrument, progress) {
  return flatLessons(instrument).find(({ lesson }) => !progress.lessons[lesson.id]?.done) || null;
}

/** Steps with quizzes expanded into single questions. */
export function expandSteps(lesson) {
  return lesson.steps.flatMap((s) => (s.type === 'quiz' ? Array.from({ length: s.count || 1 }, (_, i) => ({ ...s, n: i + 1, of: s.count || 1 })) : [s]));
}
