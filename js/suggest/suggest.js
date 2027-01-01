// Suggestions engine: given any lick, propose variations to try, progressions to
// play it over and key moves. Pure data – the UI decides how to present it.

import * as T from './transforms.js';
import { PROGRESSIONS, TRANSITIONS, buildPlan } from '../gen/progressions.js';
import { makeKey, mod12 } from '../core/theory.js';
import { isPolyphonic } from '../core/lick.js';

/**
 * Variation suggestions: [{ id, label, why, make() → lick|null }]
 * Only variations that actually produce something are returned.
 */
export function variationSuggestions(lick) {
  // chord licks: the note-by-note transforms would break the shapes
  if (isPolyphonic(lick)) return [{ id: 'swing', label: lick.swing ? 'Straighten it' : 'Swing it', why: lick.swing ? 'Even 8ths: rock/pop feel.' : 'Long-short 8ths: blues/shuffle feel.', make: () => T.toggleSwing(lick) }];
  const has16ths = lick.notes.some((n) => Math.abs(n.t * 2 - Math.round(n.t * 2)) > 1e-6);
  const isLine = !['progressions', 'grooves'].includes(lick.topic);
  const cands = [
    { id: 'up2', label: 'Up a whole step', why: 'Same shape, new key – the "truck driver" lift. Great for learning that shapes are movable.', make: () => T.transpose(lick, 2) },
    { id: 'up5', label: 'Up a fourth', why: 'Move it like a song moving to the IV chord.', make: () => T.transpose(lick, 5) },
    { id: 'down5', label: 'Down a fourth', why: 'Lower and heavier – try it with the root on the A string.', make: () => T.transpose(lick, -5) },
    { id: 'neck', label: 'Same notes, new position', why: 'Find the exact same pitches elsewhere on the neck – builds fretboard knowledge.', make: () => T.moveUpNeck(lick) },
    { id: 'oct', label: 'Up an octave', why: 'Brighter, more melodic register.', make: () => T.octave(lick, 1) },
    { id: 'disp', label: 'Rhythmic displacement', why: 'Start everything an 8th later. Same notes, totally new groove.', make: () => T.displace(lick, 0.5) },
    { id: 'appr', label: 'Add approach notes', why: 'Slide in from a fret below – the classic Motown move.', make: () => T.addApproachNotes(lick) },
    { id: 'ghost', label: 'Add ghost notes', why: 'Fill long notes with a percussive "x" for funk.', make: () => T.addGhostNotes(lick) },
    { id: 'oct-pop', label: 'Octave pops', why: 'Jump offbeat roots up an octave for disco/funk bounce.', make: () => T.octavePops(lick) },
    { id: 'par', label: lick.key.family === 'minor' ? 'Make it major' : 'Make it minor', why: 'Same melody in the parallel key: hear the mood flip.', make: () => (isLine ? T.parallelMode(lick) : null) },
    { id: 'simp', label: 'Simplify', why: 'Drop the 16ths and ghosts to nail the skeleton first.', make: () => (has16ths ? T.simplify(lick) : null) },
    { id: 'swing', label: lick.swing ? 'Straighten it' : 'Swing it', why: lick.swing ? 'Even 8ths: rock/pop feel.' : 'Long-short 8ths: blues/shuffle feel.', make: () => T.toggleSwing(lick) },
  ];
  return cands.filter((c) => {
    try {
      const out = c.make();
      if (!out) return false;
      c.make = () => out;
      return true;
    } catch {
      return false;
    }
  });
}

/** Progressions that fit the lick's key, spelled out: [{ id, name, chords, gen, opts }] */
export function progressionSuggestions(lick, max = 4) {
  const key = lick.key;
  const mode = key.family === 'minor' ? 'minor' : 'major';
  const prefer = { dorian: ['dorianVamp'], mixolydian: ['mixoRock', 'blues'], blues: ['blues', 'minorBlues'], minorPentatonic: ['minorPop', 'minorGroove'], phrygian: ['phrygianVamp'], phrygianDominant: ['phrygianVamp', 'andalusian'], harmonicMinor: ['andalusian', 'minorJazz'], lydian: ['lydianVamp'], melodicMinor: ['minorJazz'], majorBlues: ['blues'] }[key.scale] || [];
  const ids = [...new Set([...prefer, ...Object.keys(PROGRESSIONS).filter((id) => PROGRESSIONS[id].mode === mode && !/blues/i.test(id))])];
  const current = lick.meta?.plan?.progression;
  if (current && ids.includes(current)) ids.splice(ids.indexOf(current), 1);
  return ids.slice(0, max).map((id) => {
    const p = PROGRESSIONS[id];
    const plan = buildPlan({ progression: id, tonic: key.tonic });
    return {
      id,
      name: p.name,
      chords: plan.bars.slice(0, 4).map((b) => b.chord.name).join(' – ') + (plan.bars.length > 4 ? ' …' : ''),
      gen: 'chord-grooves',
      opts: { progression: id, key: String(key.tonic), difficulty: lick.difficulty },
    };
  });
}

/** Key moves to explore from this key: [{ id, name, keys, gen, opts }] */
export function keyMoveSuggestions(lick, max = 3) {
  const fam = lick.key.family === 'minor' ? 'minor' : 'major';
  const already = lick.meta?.plan?.transition;
  return Object.entries(TRANSITIONS)
    .filter(([id, t]) => t.mode === fam && id !== already)
    .slice(0, max)
    .map(([id, t]) => {
      const plan = buildPlan({ transition: id, tonic: lick.key.tonic });
      return { id, name: t.name, keys: plan.keys.map((k) => k.name).join(' → '), gen: 'key-changes', opts: { transition: id, key: String(lick.key.tonic), difficulty: lick.difficulty } };
    });
}

/** Practice-plan style hints based on what's in the lick. */
export function practiceHints(lick) {
  const hints = [];
  const nps = lick.notes.length / (lick.bars * 4) * (lick.bpm / 60);
  const frets = lick.notes.map((n) => n.fret);
  const span = Math.max(...frets) - Math.min(...frets.filter((f) => f > 0).concat([Math.max(...frets)]));
  if (nps > 4) hints.push(`Dense: ≈${nps.toFixed(1)} notes/sec. Start at 70% tempo and let the speed trainer bring you up.`);
  if (span > 5) hints.push('This lick shifts position – practise the shift on its own, slowly, until it is automatic.');
  if (lick.notes.some((n) => n.tech === '/' || n.tech === '\\')) hints.push('Slides: keep finger pressure all the way through the slide so the note keeps ringing.');
  if (lick.notes.some((n) => n.tech === 'h' || n.tech === 'p')) hints.push('Hammer-ons/pull-offs: only pluck the first note; the fretting hand makes the second one.');
  if (!hints.length) hints.push('Once it feels easy, try the variations – they turn one lick into a whole vocabulary.');
  return hints;
}

export function relatedKeys(key) {
  const rel = key.family === 'minor' ? makeKey(mod12(key.tonic + 3), 'major') : makeKey(mod12(key.tonic + 9), 'minor');
  return { relative: rel };
}
