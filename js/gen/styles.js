// Style catalogue. Each style is pure data, so adding a new feel = adding an entry.
//
// Per level (beginner / intermediate / advanced):
//   scales   – scale ids to draw from
//   tonics   – pitch classes that sit nicely for this style
//   bpm      – [min, max] suggested tempo
//   cells    – rhythm cells {pattern: weight}. A pattern is 16th-note steps:
//              'x' = new note, '-' = hold, '.' = rest. 4 chars = 1 beat.
//   first    – optional cells for the start of a bar (e.g. reggae's empty "one")
//   tech     – multiplier for the technique probabilities (beginners get few)
// Shared:
//   motion   – melodic step weights {0: repeat, 1: step, 2: skip, 3: jump, leap: to chord tone}
//   tech     – technique probabilities {ghost, slide, legato, octave, bend (guitar only)}
//   swing    – 0 straight … 1 full shuffle
//   words    – [adjectives, nouns] for fun titles
//   tips / guitarTips – practice hints for each instrument
//
// Rule of thumb for the levels: beginner = quarters and 8ths on the beat, slow;
// intermediate = syncopation and the odd 16th; advanced = dense 16ths, fast.
// The difficulty rater (core/difficulty.js) enforces the bands on top of this.

const Q = { 'x---': 3, 'x-x-': 4, 'x-------': 1 }; // safe beginner cells

export const STYLES = {
  rock: {
    name: 'Rock',
    blurb: 'Driving eighths, pedal tones and gallops.',
    swing: 0,
    motion: { 0: 5, 1: 4, 2: 2, 3: 1, leap: 2 },
    tech: { ghost: 0, slide: 0.15, legato: 0.08, octave: 0.12, bend: 0.25 },
    beginner: { scales: ['minorPentatonic', 'majorPentatonic'], tonics: [4, 9, 2, 7], bpm: [76, 96], cells: { 'x-x-': 6, 'x---': 3, 'x-------': 1 }, tech: 0 },
    intermediate: { scales: ['minorPentatonic', 'minor', 'blues'], tonics: [4, 9, 2, 7, 0], bpm: [96, 120], cells: { 'x-x-': 6, 'x-xx': 2, 'x---': 2, 'x--x': 1 }, tech: 0.5 },
    advanced: { scales: ['minorPentatonic', 'minor', 'blues', 'mixolydian'], tonics: [4, 9, 2, 7, 0, 11], bpm: [112, 144], cells: { 'x-x-': 3, 'x-xx': 4, 'xxxx': 3, 'xx-x': 2 }, tech: 1 },
    words: [['Thunder', 'Iron', 'Highway', 'Neon', 'Overdrive', 'Gravel', 'Electric'], ['Riff', 'Drive', 'Run', 'Stomp', 'Rumble', 'Charge']],
    tips: ['Lock in with the kick drum: steady, even eighths with no gaps.', 'Use alternate plucking (index–middle) to keep the drive even.'],
    guitarTips: ['Palm-mute the low notes lightly with the edge of your picking hand for that chug.', 'Alternate picking: down on the beat, up on the "&".'],
  },
  blues: {
    name: 'Blues shuffle',
    blurb: 'Swung eighths, lazy and deep, with that ♭5 grit.',
    swing: 1,
    motion: { 0: 2, 1: 5, 2: 3, 3: 1, leap: 2 },
    tech: { ghost: 0, slide: 0.22, legato: 0.12, octave: 0.1, bend: 0.35 },
    beginner: { scales: ['minorPentatonic'], tonics: [4, 9, 7], bpm: [60, 76], cells: { 'x-x-': 3, 'x---': 3, 'x-------': 2 }, tech: 0 },
    intermediate: { scales: ['minorPentatonic', 'blues', 'mixolydian'], tonics: [4, 9, 7, 0, 2], bpm: [70, 92], cells: { 'x-x-': 6, '..x-': 2, 'x---': 2, 'x-.-': 1 }, tech: 0.6 },
    advanced: { scales: ['blues', 'mixolydian', 'majorBlues'], tonics: [4, 9, 7, 0, 10, 2], bpm: [88, 116], cells: { 'x-x-': 4, '..x-': 2, 'x-xx': 2, 'xxx-': 1, '.xx-': 1 }, tech: 1 },
    words: [['Rusty', 'Crossroad', 'Smoky', 'Back-porch', 'Muddy', 'Whiskey', 'Delta'], ['Shuffle', 'Walk', 'Boogie', 'Turnaround', 'Ramble', 'Blues']],
    tips: ['Feel the shuffle: long-short, long-short, like a heartbeat.', 'Slide into target notes from a fret or two below for a vocal sound.'],
    guitarTips: ['Bend with three fingers behind each other, not one. Push the string toward the ceiling.', 'Check a bend by playing the target note first: your bend should match it.'],
  },
  soul: {
    name: 'Motown soul',
    blurb: 'Melodic, syncopated and singing, like classic soul records.',
    swing: 0,
    motion: { 0: 1, 1: 6, 2: 3, 3: 1, leap: 2 },
    tech: { ghost: 0.08, slide: 0.2, legato: 0.15, octave: 0.12, bend: 0.08 },
    beginner: { scales: ['majorPentatonic', 'major'], tonics: [7, 0, 2, 9, 5], bpm: [72, 92], cells: Q, tech: 0 },
    intermediate: { scales: ['majorPentatonic', 'major'], tonics: [7, 0, 2, 9, 5, 10], bpm: [88, 108], cells: { 'x--x': 3, 'x-x-': 4, 'x---': 2, 'x-.x': 2 }, tech: 0.5 },
    advanced: { scales: ['major', 'mixolydian', 'majorPentatonic'], tonics: [7, 0, 2, 9, 5, 10, 3], bpm: [100, 124], cells: { 'x-.x': 3, '.xx-': 2, 'xx-x': 3, 'x-xx': 2, '..xx': 1 }, tech: 1 },
    words: [['Sweet', 'Golden', 'Uptown', 'Sunday', 'Silky', 'Satin', 'Sugar'], ['Soul', 'Shake', 'Glide', 'Step', 'Sway', 'Strut']],
    tips: ['Let each note ring for its full value. These lines sing.', 'Use one finger per fret so the hand barely moves.'],
    guitarTips: ['Play it clean and let notes ring into each other where you can.', 'Soul guitar is about restraint: fewer notes, perfect timing.'],
  },
  reggae: {
    name: 'Reggae',
    blurb: 'Deep, round and spacious. The rests are part of the groove.',
    swing: 0.25,
    motion: { 0: 2, 1: 6, 2: 2, 3: 1, leap: 1 },
    tech: { ghost: 0, slide: 0.18, legato: 0.1, octave: 0.05, bend: 0.05 },
    beginner: { scales: ['minorPentatonic', 'minor'], tonics: [9, 2, 7, 4, 0], bpm: [64, 78], cells: { 'x---': 4, 'x-x-': 3, 'x-------': 2 }, tech: 0 },
    intermediate: { scales: ['minorPentatonic', 'minor'], tonics: [9, 2, 7, 4, 0, 5], bpm: [68, 84], cells: { 'x---': 3, '..x-': 3, 'x-x-': 2, 'x-..': 2 }, first: { '....': 2, '..x-': 2, 'x---': 2 }, tech: 0.5 },
    advanced: { scales: ['minor', 'dorian', 'minorPentatonic'], tonics: [9, 2, 7, 4, 0, 5], bpm: [72, 92], cells: { '..x-': 3, 'x-xx': 2, 'x..x': 2, '.xx-': 2, 'x-..': 1, '.x.x': 1 }, first: { '....': 2, '..xx': 1, '..x-': 1 }, tech: 1 },
    words: [['Island', 'Dub', 'Roots', 'Sunset', 'Deep', 'Rocksteady', 'Harbour'], ['Skank', 'Drop', 'Riddim', 'Sway', 'Tide', 'Step']],
    tips: ['Pluck near the neck with the fleshy part of your finger for a round, deep tone.', 'Count the rests out loud. Leaving space IS the groove.'],
    guitarTips: ['Keep single notes short and muted; reggae guitar often doubles the bass an octave up.', 'Count the rests out loud. Leaving space IS the groove.'],
  },
  funk: {
    name: 'Funk',
    blurb: 'Tight 16th-note pocket, octave pops and ghost notes.',
    swing: 0,
    motion: { 0: 2, 1: 5, 2: 2, 3: 1, leap: 2 },
    tech: { ghost: 0.28, slide: 0.12, legato: 0.12, octave: 0.35, bend: 0.05 },
    beginner: { scales: ['minorPentatonic'], tonics: [4, 9, 2, 7], bpm: [70, 84], cells: { 'x-x-': 4, 'x---': 3, 'x-.-': 1 }, tech: 0.2 },
    intermediate: { scales: ['minorPentatonic', 'dorian'], tonics: [4, 9, 2, 7, 5], bpm: [80, 96], cells: { 'x-x-': 4, 'x--x': 2, '..x-': 2, 'x-.x': 2, 'x.x.': 2 }, tech: 0.6 },
    advanced: { scales: ['dorian', 'minorPentatonic', 'blues', 'mixolydian'], tonics: [4, 9, 2, 7, 5, 0, 11], bpm: [92, 112], cells: { 'x.xx': 3, '.xx.': 2, 'x..x': 3, 'xx.x': 2, 'x-.x': 2, '.x.x': 2 }, tech: 1 },
    words: [['Greasy', 'Velvet', 'Rubber', 'Slinky', 'Sticky', 'Midnight', 'Chrome'], ['Pocket', 'Strut', 'Bounce', 'Hustle', 'Slink', 'Pop']],
    tips: ['Mute the strings you are not playing. Funk lives in the silence.', 'Ghost notes (x) are percussive: rest your fretting fingers lightly on the string.'],
    guitarTips: ['Keep your strumming hand moving in 16ths even when you do not hit the string.', 'Ghost notes (x): release the fretting pressure but keep touching the string.'],
  },
  disco: {
    name: 'Disco',
    blurb: 'Octave-jumping dance-floor energy.',
    swing: 0,
    motion: { 0: 2, 1: 4, 2: 2, 3: 1, leap: 2 },
    tech: { ghost: 0.1, slide: 0.08, legato: 0.06, octave: 0.65, bend: 0 },
    beginner: { scales: ['minorPentatonic', 'majorPentatonic'], tonics: [4, 9, 2, 7], bpm: [84, 100], cells: { 'x-x-': 5, 'x---': 2 }, tech: 0.3 },
    intermediate: { scales: ['minorPentatonic', 'dorian', 'majorPentatonic'], tonics: [4, 9, 2, 7, 0], bpm: [100, 116], cells: { 'x-x-': 8, 'x-xx': 1, 'x---': 1 }, tech: 0.6 },
    advanced: { scales: ['dorian', 'minorPentatonic', 'mixolydian', 'majorPentatonic'], tonics: [4, 9, 2, 7, 0, 5], bpm: [112, 126], cells: { 'x-x-': 3, 'xxxx': 2, 'x.x.': 2, '.x.x': 2, 'x-xx': 3 }, tech: 1 },
    words: [['Mirror-ball', 'Glitter', 'Roller', 'Starlight', 'Boogie', 'Platform', 'Disco'], ['Pump', 'Fever', 'Strut', 'Hustle', 'Night', 'Bounce']],
    tips: ['Octaves: index finger on the root, pinky (or ring) on the octave, two strings up.', 'Keep the octaves short and bouncy.'],
    guitarTips: ['Octaves on guitar: mute the string between the two notes with your index finger.', 'Keep it light and bouncy, like a hi-hat.'],
  },
  metal: {
    name: 'Metal',
    blurb: 'Low pedal tones, gallops and dark Phrygian colour.',
    swing: 0,
    motion: { 0: 6, 1: 4, 2: 1, 3: 1, leap: 1 },
    tech: { ghost: 0, slide: 0.1, legato: 0.1, octave: 0.05, bend: 0.1 },
    beginner: { scales: ['minor', 'minorPentatonic'], tonics: [4, 2, 9], bpm: [80, 100], cells: { 'x-x-': 6, 'x---': 2 }, tech: 0 },
    intermediate: { scales: ['minor', 'phrygian', 'minorPentatonic'], tonics: [4, 2, 9, 7], bpm: [96, 120], cells: { 'x-x-': 4, 'x-xx': 4, 'x---': 1 }, tech: 0.5 },
    advanced: { scales: ['phrygian', 'harmonicMinor', 'phrygianDominant', 'minor'], tonics: [4, 2, 9, 7, 11], bpm: [120, 160], cells: { 'x-xx': 4, 'xxxx': 4, 'xx-x': 2, 'x-x-': 1 }, tech: 1 },
    words: [['Iron', 'Black', 'Obsidian', 'Venom', 'Storm', 'Grave', 'Steel'], ['Gallop', 'Hammer', 'Fury', 'Crusher', 'Throne', 'March']],
    tips: ['The low E pedal is home: keep returning to it with the same strength.', 'Gallops (8th + two 16ths): practise slowly with a metronome, it is all about evenness.'],
    guitarTips: ['Palm-mute the open low string and use strict down-picking on 8ths.', 'Gallops: down-down-up, wrist relaxed.'],
  },
  country: {
    name: 'Country',
    blurb: 'Bright major-pentatonic lines with a bouncy two-feel.',
    swing: 0,
    motion: { 0: 1, 1: 5, 2: 3, 3: 1, leap: 2 },
    tech: { ghost: 0, slide: 0.2, legato: 0.22, octave: 0.05, bend: 0.2 },
    beginner: { scales: ['majorPentatonic'], tonics: [7, 2, 9, 4, 0], bpm: [80, 100], cells: Q, tech: 0 },
    intermediate: { scales: ['majorPentatonic', 'majorBlues', 'mixolydian'], tonics: [7, 2, 9, 4, 0], bpm: [96, 116], cells: { 'x-x-': 6, 'x---': 2, 'x--x': 2 }, tech: 0.6 },
    advanced: { scales: ['majorBlues', 'mixolydian', 'majorPentatonic', 'major'], tonics: [7, 2, 9, 4, 0, 5], bpm: [112, 140], cells: { 'x-x-': 3, 'xxxx': 3, 'x-xx': 3, 'xx-x': 2 }, tech: 1 },
    words: [['Dusty', 'Honky-tonk', 'Prairie', 'Bluegrass', 'Front-porch', 'Lonesome', 'Sunny'], ['Two-step', 'Pickin\'', 'Ramble', 'Trail', 'Hoedown', 'Waltz']],
    tips: ['Think "boom-chick": the bass plays on 1 and 3, the band answers on 2 and 4.', 'Keep it bright and on top of the beat.'],
    guitarTips: ['Hybrid picking (pick + middle finger) makes country licks pop.', 'Hammer-ons from the ♭3 to the 3 are the signature country sound.'],
  },
  jazz: {
    name: 'Jazz swing',
    blurb: 'Swung lines through Dorian and Mixolydian with chromatic flavour.',
    swing: 1,
    motion: { 0: 0, 1: 7, 2: 3, 3: 1, leap: 2 },
    tech: { ghost: 0.1, slide: 0.12, legato: 0.2, octave: 0, bend: 0 },
    beginner: { scales: ['dorian', 'majorPentatonic'], tonics: [2, 7, 0, 5], bpm: [70, 90], cells: { 'x---': 6, 'x-------': 1, 'x-x-': 1 }, tech: 0 },
    intermediate: { scales: ['dorian', 'mixolydian', 'major'], tonics: [2, 7, 0, 5, 10], bpm: [90, 120], cells: { 'x---': 3, 'x-x-': 4, '..x-': 2 }, tech: 0.6 },
    advanced: { scales: ['dorian', 'mixolydian', 'melodicMinor', 'lydian'], tonics: [2, 7, 0, 5, 10, 3], bpm: [120, 160], cells: { 'x-x-': 6, '..x-': 2, 'x-xx': 1, '.xx-': 1 }, tech: 1 },
    words: [['Blue', 'Cool', 'Smoky', 'After-hours', 'Velvet', 'Midnight', 'Uptown'], ['Swing', 'Bop', 'Walk', 'Standard', 'Changes', 'Lounge']],
    tips: ['Accent the "&" slightly: swing lives on the offbeats.', 'Hear the chord tones on beats 1 and 3, passing notes in between.'],
    guitarTips: ['Jazz tone: neck pickup, tone knob down a little, pick near the neck.', 'Accent the "&" slightly: swing lives on the offbeats.'],
  },
  latin: {
    name: 'Latin',
    blurb: 'Anticipated beats and tumbao syncopation (bossa and salsa feel).',
    swing: 0,
    motion: { 0: 2, 1: 5, 2: 2, 3: 1, leap: 3 },
    tech: { ghost: 0.05, slide: 0.15, legato: 0.1, octave: 0.15, bend: 0 },
    beginner: { scales: ['majorPentatonic', 'minorPentatonic'], tonics: [9, 2, 7, 0], bpm: [72, 90], cells: { 'x-----x-': 3, 'x---': 3, 'x-x-': 2 }, tech: 0 },
    intermediate: { scales: ['minor', 'major', 'dorian'], tonics: [9, 2, 7, 0, 5], bpm: [88, 108], cells: { 'x-----x-': 3, '--x-': 1, 'x--x': 3, 'x-x-': 2 }, tech: 0.5 },
    advanced: { scales: ['harmonicMinor', 'dorian', 'minor', 'major'], tonics: [9, 2, 7, 0, 5, 4], bpm: [100, 126], cells: { 'x--x--x-': 4, '..x-': 2, 'x--x': 2, '.x.x': 2, 'x-xx': 1 }, tech: 1 },
    words: [['Havana', 'Copacabana', 'Midnight', 'Tropical', 'Rio', 'Carnival', 'Sunlit'], ['Tumbao', 'Bossa', 'Clave', 'Samba', 'Montuno', 'Groove']],
    tips: ['Tumbao: the note on the "&" of 2 pushes into the next bar. Feel it as early, not late.', 'Count the clave pattern while you play: 3 + 3 + 2.'],
    guitarTips: ['Use fingers instead of a pick for a softer bossa sound.', 'Count the clave pattern while you play: 3 + 3 + 2.'],
  },
  neosoul: {
    name: 'Neo-soul',
    blurb: 'Laid-back, lush Dorian lines with lazy 16ths.',
    swing: 0.35,
    motion: { 0: 1, 1: 6, 2: 3, 3: 1, leap: 2 },
    tech: { ghost: 0.15, slide: 0.25, legato: 0.25, octave: 0.1, bend: 0.1 },
    beginner: { scales: ['minorPentatonic', 'dorian'], tonics: [2, 9, 4, 5], bpm: [64, 78], cells: { 'x---': 4, 'x-x-': 2, 'x-------': 2 }, tech: 0 },
    intermediate: { scales: ['dorian', 'minorPentatonic', 'major'], tonics: [2, 9, 4, 5, 0], bpm: [70, 86], cells: { 'x---': 2, 'x--x': 3, '..x-': 2, 'x-x-': 2 }, tech: 0.6 },
    advanced: { scales: ['dorian', 'lydian', 'melodicMinor', 'major'], tonics: [2, 9, 4, 5, 0, 3], bpm: [76, 94], cells: { 'x--x': 2, '.x.x': 2, 'x.xx': 2, '..xx': 2, 'x-.x': 2 }, tech: 1 },
    words: [['Lazy', 'Velvet', 'Hazy', 'Golden-hour', 'Mellow', 'Lo-fi', 'Warm'], ['Sunday', 'Vibe', 'Drift', 'Glow', 'Haze', 'Pocket']],
    tips: ['Play slightly behind the beat. Relaxed, never rushed.', 'Slides and hammer-ons make the line sound vocal.'],
    guitarTips: ['Play slightly behind the beat. Relaxed, never rushed.', 'Soft attack: pick with less force and let the amp do the work.'],
  },
  punk: {
    name: 'Punk',
    blurb: 'Fast, simple and loud: straight eighths with attitude.',
    swing: 0,
    motion: { 0: 6, 1: 4, 2: 2, 3: 1, leap: 1 },
    tech: { ghost: 0, slide: 0.15, legato: 0, octave: 0.05, bend: 0.05 },
    beginner: { scales: ['majorPentatonic', 'minorPentatonic'], tonics: [4, 9, 2, 7], bpm: [90, 110], cells: { 'x-x-': 6, 'x---': 2 }, tech: 0 },
    intermediate: { scales: ['majorPentatonic', 'minorPentatonic', 'major'], tonics: [4, 9, 2, 7, 0], bpm: [130, 160], cells: { 'x-x-': 8, 'x---': 1 }, tech: 0.4 },
    advanced: { scales: ['major', 'minor', 'mixolydian'], tonics: [4, 9, 2, 7, 0, 5], bpm: [160, 196], cells: { 'x-x-': 6, 'x-xx': 2, 'xxxx': 1 }, tech: 1 },
    words: [['Riot', 'Safety-pin', 'Garage', 'Basement', 'Loud', 'Snotty', 'Fast'], ['Anthem', 'Blitz', 'Pogo', 'Rant', 'Shout', 'Rush']],
    tips: ['Down-strokes only (or index finger only on bass) for the authentic drive.', 'Stay relaxed at high tempo, tension slows you down.'],
    guitarTips: ['All down-strokes on 8ths. Build stamina slowly with the speed trainer.', 'Mute with the picking palm between notes for punch.'],
  },
};

export const STYLE_IDS = Object.keys(STYLES);
