// Style catalogue. Each style is pure data, so adding a new feel = adding an entry.
//
// Per difficulty:
//   scales   – scale ids to draw from
//   tonics   – pitch classes that sit nicely on the bass for this style
//   bpm      – [min, max] suggested tempo
//   cells    – rhythm cells {pattern: weight}. A pattern is 16th-note steps:
//              'x' = new note, '-' = hold, '.' = rest. 4 chars = 1 beat.
//   first    – optional cells for the start of a bar (e.g. reggae's empty "one")
// Shared:
//   motion   – melodic step weights {0: repeat, 1: step, 2: skip, 3: jump, leap: to chord tone}
//   tech     – technique probabilities {ghost, slide, legato, octave}
//   swing    – 0 straight … 1 full shuffle
//   words    – [adjectives, nouns] for fun titles

export const STYLES = {
  funk: {
    name: 'Funk',
    blurb: 'Tight 16th-note pocket, octave pops and ghost notes.',
    swing: 0,
    motion: { 0: 2, 1: 5, 2: 2, 3: 1, leap: 2 },
    tech: { ghost: 0.28, slide: 0.12, legato: 0.12, octave: 0.35 },
    beginner: {
      scales: ['minorPentatonic', 'dorian'],
      tonics: [4, 9, 2, 7],
      bpm: [76, 92],
      cells: { 'x-x-': 4, 'x---': 2, '..x-': 2, 'x-.x': 2, 'x.x.': 2 },
    },
    intermediate: {
      scales: ['dorian', 'minorPentatonic', 'blues', 'mixolydian'],
      tonics: [4, 9, 2, 7, 5, 0, 11],
      bpm: [88, 108],
      cells: { 'x.xx': 3, '.xx.': 2, 'x..x': 3, 'xx.x': 2, 'x-.x': 3, '.x.x': 2, 'x.x.': 2, 'x-x-': 2 },
    },
    words: [['Greasy', 'Velvet', 'Rubber', 'Slinky', 'Sticky', 'Midnight', 'Chrome'], ['Pocket', 'Strut', 'Bounce', 'Hustle', 'Slink', 'Pop']],
    tips: ['Mute the strings you are not playing – funk lives in the silence.', 'Ghost notes (x) are percussive: rest your fretting fingers lightly on the string.'],
  },
  blues: {
    name: 'Blues shuffle',
    blurb: 'Swung eighths, lazy and deep, with that ♭5 grit.',
    swing: 1,
    motion: { 0: 2, 1: 5, 2: 3, 3: 1, leap: 2 },
    tech: { ghost: 0, slide: 0.22, legato: 0.12, octave: 0.1 },
    beginner: {
      scales: ['minorPentatonic', 'mixolydian'],
      tonics: [4, 9, 7, 0],
      bpm: [66, 84],
      cells: { 'x-x-': 6, 'x---': 2, 'x-------': 1 },
    },
    intermediate: {
      scales: ['blues', 'mixolydian', 'minorPentatonic'],
      tonics: [4, 9, 7, 0, 10, 2],
      bpm: [78, 104],
      cells: { 'x-x-': 6, '..x-': 2, 'x---': 2, 'x-.-': 1 },
    },
    words: [['Rusty', 'Crossroad', 'Smoky', 'Back-porch', 'Muddy', 'Whiskey', 'Delta'], ['Shuffle', 'Walk', 'Boogie', 'Turnaround', 'Ramble', 'Blues']],
    tips: ['Feel the shuffle: long-short, long-short – like a heartbeat.', 'Slide into target notes from a fret or two below for a vocal sound.'],
  },
  rock: {
    name: 'Rock',
    blurb: 'Driving eighths, pedal tones and gallops.',
    swing: 0,
    motion: { 0: 5, 1: 4, 2: 2, 3: 1, leap: 2 },
    tech: { ghost: 0, slide: 0.15, legato: 0.08, octave: 0.12 },
    beginner: {
      scales: ['minorPentatonic', 'majorPentatonic', 'minor'],
      tonics: [4, 9, 2, 7],
      bpm: [90, 116],
      cells: { 'x-x-': 8, 'x---': 2, 'x-------': 1 },
    },
    intermediate: {
      scales: ['minorPentatonic', 'minor', 'blues', 'mixolydian'],
      tonics: [4, 9, 2, 7, 0, 11],
      bpm: [104, 136],
      cells: { 'x-x-': 5, 'x-xx': 4, 'xxxx': 2, 'xx-x': 1, 'x---': 1 },
    },
    words: [['Thunder', 'Iron', 'Highway', 'Neon', 'Overdrive', 'Gravel', 'Electric'], ['Riff', 'Drive', 'Run', 'Stomp', 'Rumble', 'Charge']],
    tips: ['Lock in with the kick drum: steady, even eighths with no gaps.', 'Use alternate plucking (index–middle) to keep the drive even.'],
  },
  soul: {
    name: 'Motown soul',
    blurb: 'Melodic, syncopated and singing – think classic soul records.',
    swing: 0,
    motion: { 0: 1, 1: 6, 2: 3, 3: 1, leap: 2 },
    tech: { ghost: 0.08, slide: 0.2, legato: 0.15, octave: 0.12 },
    beginner: {
      scales: ['majorPentatonic', 'major'],
      tonics: [7, 0, 2, 9, 5],
      bpm: [84, 104],
      cells: { 'x--x': 3, 'x-x-': 4, 'x---': 2, 'x-..': 1 },
    },
    intermediate: {
      scales: ['majorPentatonic', 'major', 'mixolydian'],
      tonics: [7, 0, 2, 9, 5, 10, 3],
      bpm: [96, 120],
      cells: { 'x-.x': 3, 'x--x': 3, '.xx-': 2, 'xx-x': 2, 'x-x-': 3, '..xx': 1 },
    },
    words: [['Sweet', 'Golden', 'Uptown', 'Sunday', 'Silky', 'Satin', 'Sugar'], ['Soul', 'Shake', 'Glide', 'Step', 'Sway', 'Strut']],
    tips: ['Let each note ring for its full value – these lines sing.', 'Use one finger per fret so the hand barely moves.'],
  },
  reggae: {
    name: 'Reggae',
    blurb: 'Deep, round and spacious. The rests are part of the groove.',
    swing: 0.25,
    motion: { 0: 2, 1: 6, 2: 2, 3: 1, leap: 1 },
    tech: { ghost: 0, slide: 0.18, legato: 0.1, octave: 0.05 },
    beginner: {
      scales: ['minorPentatonic', 'minor'],
      tonics: [9, 2, 7, 4, 0],
      bpm: [66, 80],
      cells: { 'x---': 3, '..x-': 3, 'x-x-': 2, 'x-..': 2, 'x-------': 1 },
      first: { '....': 2, '..x-': 2, 'x---': 2 },
    },
    intermediate: {
      scales: ['minor', 'dorian', 'minorPentatonic'],
      tonics: [9, 2, 7, 4, 0, 5],
      bpm: [70, 88],
      cells: { 'x---': 2, '..x-': 3, 'x-xx': 1, 'x..x': 2, '.xx-': 2, 'x-..': 2 },
      first: { '....': 2, '..x-': 2, '..xx': 1 },
    },
    words: [['Island', 'Dub', 'Roots', 'Sunset', 'Deep', 'Rocksteady', 'Harbour'], ['Skank', 'Drop', 'Riddim', 'Sway', 'Tide', 'Step']],
    tips: ['Pluck near the neck with the fleshy part of your finger for a round, deep tone.', 'Count the rests out loud – leaving space IS the groove.'],
  },
  disco: {
    name: 'Disco',
    blurb: 'Octave-jumping dance-floor energy.',
    swing: 0,
    motion: { 0: 2, 1: 4, 2: 2, 3: 1, leap: 2 },
    tech: { ghost: 0.1, slide: 0.08, legato: 0.06, octave: 0.65 },
    beginner: {
      scales: ['minorPentatonic', 'dorian', 'majorPentatonic'],
      tonics: [4, 9, 2, 7],
      bpm: [100, 116],
      cells: { 'x-x-': 8, 'x---': 1 },
    },
    intermediate: {
      scales: ['dorian', 'minorPentatonic', 'mixolydian', 'majorPentatonic'],
      tonics: [4, 9, 2, 7, 0, 5],
      bpm: [110, 124],
      cells: { 'x-x-': 4, 'xxxx': 2, 'x.x.': 2, '.x.x': 2, 'x-xx': 2 },
    },
    words: [['Mirror-ball', 'Glitter', 'Roller', 'Starlight', 'Boogie', 'Platform', 'Disco'], ['Pump', 'Fever', 'Strut', 'Hustle', 'Night', 'Bounce']],
    tips: ['Octaves: index finger on the root, pinky (or ring) on the octave, two strings up.', 'Keep the octaves short and bouncy.'],
  },
};

export const STYLE_IDS = Object.keys(STYLES);
