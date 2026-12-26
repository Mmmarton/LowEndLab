import test from 'node:test';
import assert from 'node:assert/strict';
import { noteName, makeKey, diatonicChord, positionNotes, TUNINGS, detectKey, freqToMidi, midiToFreq, fretForPc } from '../js/core/theory.js';
import { createRng } from '../js/core/rng.js';
import { fingerMidis } from '../js/core/fingering.js';

const T = TUNINGS.bass4;

test('note names and spelling', () => {
  assert.equal(noteName(28), 'E1');
  assert.equal(noteName(33), 'A1');
  assert.equal(makeKey(5, 'major').name, 'F major');
  assert.equal(makeKey(10, 'minor').tonicName, 'B♭');
  assert.equal(makeKey(9, 'minorPentatonic').name, 'A minor');
  assert.equal(makeKey(2, 'dorian').name, 'D dorian');
  assert.ok(Math.abs(freqToMidi(midiToFreq(40)) - 40) < 1e-9);
});

test('diatonic chords and roman numerals', () => {
  const c = [0, 1, 2, 3, 4, 5, 6].map((d) => diatonicChord(0, 'major', d));
  assert.deepEqual(c.map((x) => x.name), ['C', 'Dm', 'Em', 'F', 'G', 'Am', 'B°']);
  assert.deepEqual(c.map((x) => x.roman), ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°']);
  const am = [0, 2, 5, 6].map((d) => diatonicChord(9, 'minor', d));
  assert.deepEqual(am.map((x) => x.roman), ['i', '♭III', '♭VI', '♭VII']);
  assert.equal(diatonicChord(9, 'minor', 4, 'dom7').name, 'E7');
});

test('position box contains only scale notes, sorted, playable', () => {
  const key = makeKey(9, 'minorPentatonic');
  const box = positionNotes(T, key.pcs, 5, 8);
  assert.ok(box.length >= 8);
  for (let i = 0; i < box.length; i++) {
    assert.ok(key.pcs.includes(box[i].midi % 12));
    assert.equal(T.strings[box[i].string] + box[i].fret, box[i].midi);
    if (i) assert.ok(box[i].midi > box[i - 1].midi);
  }
  assert.equal(box[0].midi, 33); // A on E string fret 5
  assert.equal(fretForPc(T, 0, 9), 5);
});

test('rng is deterministic per seed', () => {
  const a = createRng(42), b = createRng(42);
  for (let i = 0; i < 20; i++) assert.equal(a.next(), b.next());
  const r = createRng(1);
  for (let i = 0; i < 200; i++) { const v = r.int(2, 5); assert.ok(v >= 2 && v <= 5); }
});

test('fingering keeps the hand in one region', () => {
  // A minor pentatonic run starting at A1
  const midis = [33, 36, 38, 40, 43, 45, 48, 50];
  const f = fingerMidis(midis, T);
  f.forEach((p, i) => assert.equal(T.strings[p.string] + p.fret, midis[i]));
  const frets = f.filter((p) => p.fret > 0).map((p) => p.fret);
  assert.ok(Math.max(...frets) - Math.min(...frets) <= 5, `spread too big: ${frets}`);
  // out-of-range low note is folded up an octave
  assert.equal(fingerMidis([20], T)[0].midi, 32);
});

test('key detection finds A minor for a typical minor line', () => {
  const notes = [33, 36, 38, 40, 43, 40, 38, 36, 33].map((midi) => ({ midi, d: 1 }));
  const best = detectKey(notes)[0];
  assert.equal(best.tonic, 9);
  assert.equal(best.mode, 'minor');
});
