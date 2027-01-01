import test from 'node:test';
import assert from 'node:assert/strict';
import { detectPitch, analyzeBuffer } from '../js/analysis/pitch.js';
import { scoreTake } from '../js/analysis/scoring.js';
import { midiToFreq } from '../js/core/theory.js';
import { generate } from '../js/gen/index.js';

const SR = 48000;
/** Bass-like tone: weak fundamental, strong 2nd/3rd harmonics, plucked decay. */
export function bassTone(midi, sec, { sr = SR, weakFundamental = true, noise = 0.01 } = {}) {
  const f = midiToFreq(midi);
  const n = Math.round(sec * sr);
  const out = new Float32Array(n);
  const amps = weakFundamental ? [0.35, 1, 0.6, 0.3, 0.15] : [1, 0.5, 0.25, 0.12];
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    let s = 0;
    amps.forEach((a, k) => { s += a * Math.sin(2 * Math.PI * f * (k + 1) * t + k); });
    out[i] = 0.25 * s * Math.exp(-t * 1.5) + noise * (Math.random() * 2 - 1);
  }
  return out;
}

test('detects bass pitches across the range (E1 to G3), incl. weak fundamentals', () => {
  for (const midi of [28, 31, 33, 36, 40, 45, 48, 52, 55]) {
    for (const weak of [false, true]) {
      const buf = bassTone(midi, 0.1, { weakFundamental: weak }).subarray(0, 4096);
      const p = detectPitch(buf, SR);
      assert.ok(p, `no pitch for ${midi}`);
      assert.ok(Math.abs(p.midi - midi) < 0.3, `midi ${midi} weak=${weak}: got ${p.midi.toFixed(2)}`);
    }
  }
  assert.equal(detectPitch(new Float32Array(4096), SR), null);
  // a high pure tone (e.g. a whistle or 1 kHz test tone) must not be reported as a low subharmonic
  const hi = new Float32Array(4096).map((_, i) => 0.3 * Math.sin(2 * Math.PI * 1000 * i / SR));
  assert.equal(detectPitch(hi, SR), null);
});

test('works at 44.1 kHz and is fast enough', () => {
  const buf = bassTone(33, 0.1, { sr: 44100 }).subarray(0, 4096);
  assert.ok(Math.abs(detectPitch(buf, 44100).midi - 33) < 0.3);
  const t0 = performance.now();
  for (let i = 0; i < 100; i++) detectPitch(buf, 44100);
  const per = (performance.now() - t0) / 100;
  assert.ok(per < 4, `too slow: ${per.toFixed(2)} ms/frame`);
});

test('scoring: perfect, sloppy and silent takes', () => {
  const lick = generate('groove-licks', { seed: 12, style: 'rock' });
  const bpm = lick.bpm;
  const frameAt = (beat, midi) => ({ beat, midi, clarity: 0.9, rms: 0.1 });
  const perfect = [];
  for (const n of lick.notes) for (let b = n.t + 0.01; b < n.t + n.d - 0.01; b += 0.05) perfect.push(frameAt(b, n.midi));
  const r1 = scoreTake(lick.notes, perfect, { bpm });
  assert.equal(r1.score, 100);
  assert.equal(r1.missed, 0);

  const octave = perfect.map((f) => ({ ...f, midi: f.midi + 12 }));
  assert.equal(scoreTake(lick.notes, octave, { bpm }).score, 100);
  assert.ok(scoreTake(lick.notes, octave, { bpm, octaveLenient: false }).score < 20);

  const lateTake = perfect.map((f) => ({ ...f, beat: f.beat + 0.25 }));
  const r2 = scoreTake(lick.notes, lateTake, { bpm: 120 });
  assert.ok(r2.avgOffsetMs > 60, `avg ${r2.avgOffsetMs}`);

  const r3 = scoreTake(lick.notes, [], { bpm });
  assert.equal(r3.score, 0);
  assert.ok(r3.marks.filter(Boolean).every((m) => m === 'miss'));
  // partial judging
  const r4 = scoreTake(lick.notes, perfect, { bpm, upTo: 2 });
  assert.ok(r4.judged < lick.notes.filter((n) => n.tech !== 'x').length);
});

test('analyzeBuffer yields frames over time', () => {
  const a = bassTone(33, 0.4), b = bassTone(40, 0.4);
  const all = new Float32Array(a.length + b.length);
  all.set(a); all.set(b, a.length);
  const frames = analyzeBuffer(all, SR);
  const early = frames.filter((f) => f.time < 0.3 && f.midi != null);
  const late = frames.filter((f) => f.time > 0.5 && f.midi != null);
  assert.ok(early.every((f) => Math.abs(f.midi - 33) < 0.5));
  assert.ok(late.every((f) => Math.abs(f.midi - 40) < 0.5));
});

import { renderLickAudio } from './helpers.js';

test('end to end: synthesised performance of a lick scores high', () => {
  for (const [id, opts] of [['groove-licks', { style: 'soul' }], ['scale-runs', {}], ['chord-grooves', { pattern: 'rootFifth' }]]) {
    const lick = generate(id, { seed: 21, ...opts });
    const { samples, sr, leadIn } = renderLickAudio(lick);
    const frames = analyzeBuffer(samples, sr).map((f) => ({ ...f, beat: (f.time - leadIn) * lick.bpm / 60 }));
    const r = scoreTake(lick.notes, frames, { bpm: lick.bpm });
    assert.ok(r.score >= 85, `${id}: score ${r.score} (missed ${r.missed}/${r.judged})`);
    // detuned by a whole tone → should fail
    const bad = renderLickAudio(lick, { detune: 2 });
    const fb = analyzeBuffer(bad.samples, sr).map((f) => ({ ...f, beat: (f.time - leadIn) * lick.bpm / 60 }));
    assert.ok(scoreTake(lick.notes, fb, { bpm: lick.bpm }).score < 40, `${id}: wrong notes scored too high`);
  }
});

import { INSTRUMENTS } from '../js/core/theory.js';
test('guitar range: high notes are detected accurately', async () => {
  const { detectPitch } = await import('../js/analysis/pitch.js');
  const sr = 48000;
  for (const midi of [40, 52, 64, 76, 84]) {
    const f = 440 * Math.pow(2, (midi - 69) / 12);
    const buf = new Float32Array(4096);
    for (let i = 0; i < buf.length; i++) buf[i] = 0.3 * Math.sin(2 * Math.PI * f * i / sr) + 0.12 * Math.sin(4 * Math.PI * f * i / sr);
    const p = detectPitch(buf, sr, INSTRUMENTS.guitar.pitch);
    assert.ok(p && Math.abs(p.midi - midi) < 0.15, `midi ${midi}: got ${p?.midi}`);
  }
});

test('verification is strict: wrong notes, wrong chords and pitchless noise do not pass', async () => {
  const { generate } = await import('../js/gen/index.js');
  const { soundingMidi } = await import('../js/core/lick.js');
  const framesFor = (lick, shift = 0, pitched = true) => {
    const out = [];
    for (let b = 0; b < lick.bars * 4; b += 0.05) {
      const n = lick.notes.find((x) => b >= x.t && b < x.t + x.d * 0.9);
      if (n) out.push({ beat: b, midi: pitched ? soundingMidi(n) + shift : null, clarity: pitched ? 0.9 : 0, rms: 0.2, env: 0.2 });
    }
    return out;
  };
  for (const [id, opts] of [['groove-licks', { seed: 4 }], ['chord-strums', { seed: 4, difficulty: 'beginner', tuning: 'guitar6' }]]) {
    const lick = generate(id, opts);
    const right = scoreTake(lick.notes, framesFor(lick), { bpm: lick.bpm });
    assert.ok(right.score >= 90, `${id}: right notes ${right.score}`);
    const wrong = scoreTake(lick.notes, framesFor(lick, 1), { bpm: lick.bpm, octaveLenient: true });
    assert.ok(wrong.score <= 30, `${id}: a half step off scored ${wrong.score}`);
    const noise = scoreTake(lick.notes, framesFor(lick, 0, false), { bpm: lick.bpm });
    assert.equal(noise.score, 0, `${id}: pitchless noise scored ${noise.score}`);
    assert.equal(scoreTake(lick.notes, [], { bpm: lick.bpm }).score, 0, `${id}: silence`);
  }
});
