// Step-by-step guidance for newcomers: turns any lick into plain-language
// instructions ("put your index finger on fret 5 of the A string, hold for 1 beat").
// Pure and DOM-free; the UI shows it for entry/beginner exercises (or on request).

import { tuningOf, beatsPerBar, soundingMidi } from './lick.js';
import { noteName } from './theory.js';
import { TECH_NAMES } from '../gen/phrase.js';

const FINGERS = ['index', 'middle', 'ring', 'pinky'];

function stringDesc(tuning, s) {
  const n = tuning.strings.length;
  const label = tuning.labels[s];
  if (s === 0) return `${label} string (thickest)`;
  if (s === n - 1) return `${label} string (thinnest)`;
  return `${label} string`;
}

function lengthWord(d) {
  if (Math.abs(d - 4) < 1e-6) return 'hold for the whole bar (4 beats)';
  if (Math.abs(d - 2) < 1e-6) return 'hold for 2 beats';
  if (Math.abs(d - 1) < 1e-6) return 'hold for 1 beat';
  if (Math.abs(d - 0.5) < 1e-6) return 'short (half a beat)';
  if (Math.abs(d - 0.25) < 1e-6) return 'very short (a 16th)';
  return `ring for ${d} beats`;
}

function countWord(t, bpb) {
  const beat = Math.floor(t + 1e-6);
  const frac = t - beat;
  const bar = Math.floor(beat / bpb) + 1;
  const n = (beat % bpb) + 1;
  const sub = Math.abs(frac) < 1e-3 ? `${n}` : Math.abs(frac - 0.5) < 1e-3 ? `${n} &` : Math.abs(frac - 0.25) < 1e-3 ? `${n} e` : `${n} a`;
  return { bar, sub };
}

/**
 * @returns {{ setup: string[], notes: string[], practice: string[] }}
 * notes: one line per attack for the first `max` attacks.
 */
export function guideFor(lick, { max = 10 } = {}) {
  const tuning = tuningOf(lick);
  const guitar = tuning.instrument === 'guitar';
  const bpb = beatsPerBar(lick);
  const fretted = lick.notes.filter((n) => n.fret > 0).map((n) => n.fret);
  const handLo = fretted.length ? Math.max(1, Math.min(...fretted)) : 1;
  const handHi = fretted.length ? Math.max(...fretted) : 1;
  const strings = [...new Set(lick.notes.map((n) => n.string))].sort((a, b) => b - a).map((s) => tuning.labels[s]);
  const chords = lick.chords?.length && lick.notes.some((n, i) => i && Math.abs(n.t - lick.notes[i - 1].t) < 1e-6);

  const setup = [
    `Tune up first (the tuner is on the Play & Check page).`,
    fretted.length
      ? `Place your hand so your index finger sits at fret ${handLo}${handHi - handLo > 3 ? ` – this line moves up to fret ${handHi}, so you will shift` : ' – one finger per fret covers everything'}.`
      : 'Only open strings – your fretting hand can rest. Focus on clean, even plucking.',
    `Strings used: ${strings.join(', ')}. In tab, the top line is the thinnest string.`,
    `Tempo: ${lick.bpm} BPM. Start at 50–75 % with the tempo buttons; speed comes later.`,
  ];

  const notes = [];
  if (chords) {
    for (const c of lick.chords.slice(0, max)) {
      const { bar } = countWord(c.t, bpb);
      notes.push(`Bar ${bar}: ${c.name}${c.shape ? ` (${c.shape})` : ''}. Strum where the arrows are (↓ down, ↑ up) and change to the next chord just before the bar line.`);
    }
  } else {
    let shown = 0;
    for (let i = 0; i < lick.notes.length && shown < max; i++) {
      const n = lick.notes[i];
      const prev = lick.notes[i - 1];
      const { bar, sub } = countWord(n.t, bpb);
      const where = n.tech === 'x'
        ? `mute the ${stringDesc(tuning, n.string)} with your fretting fingers and pluck: a percussive "x"`
        : n.fret === 0
          ? `play the ${stringDesc(tuning, n.string)} open (no finger)`
          : `${FINGERS[Math.max(0, Math.min(3, n.fret - handLo))]} finger on fret ${n.fret}, ${stringDesc(tuning, n.string)}`;
      const tech = n.tech && n.tech !== 'x' ? ` – ${TECH_NAMES[n.tech]}${n.tech === 'b' ? ` up to ${noteName(soundingMidi(n), lick.key.flats, false)}` : prev ? ' from the previous note, do not pick again' : ''}` : '';
      const repeat = prev && prev.string === n.string && prev.fret === n.fret && !n.tech ? ' (same note again)' : '';
      notes.push(`Bar ${bar}, count "${sub}": ${where}${tech}${repeat}. ${n.tech === 'x' ? '' : lengthWord(n.d)[0].toUpperCase() + lengthWord(n.d).slice(1) + '.'}`.trim());
      shown++;
    }
    if (lick.notes.length > max) notes.push(`…and ${lick.notes.length - max} more. Once these feel easy, the rest follows the same way.`);
  }

  const practice = [
    'Press ▶ Play with the sound on and just listen once. Tap your foot to the click.',
    'Play along slowly. Pause any time (Space) and click the tab to start again from any note.',
    guitar ? 'Use down-strokes on the beat and up-strokes on the "&".' : 'Alternate index and middle finger for every pluck.',
    'When it feels easy three times in a row, raise the tempo by 5 BPM (the + key).',
  ];
  return { setup, notes, practice };
}
