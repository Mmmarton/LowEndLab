import test from 'node:test';
import assert from 'node:assert/strict';
import { generate } from '../js/gen/index.js';
import { analyzeBuffer } from '../js/analysis/pitch.js';
import { transcribe, segmentNotes, estimateTempo, quantize } from '../js/analysis/transcribe.js';
import { validateLick } from '../js/core/lick.js';
import { renderLickAudio } from './helpers.js';

function compare(expected, got) {
  // fraction of expected (non-ghost) notes found with same onset and pitch class
  const exp = expected.filter((n) => n.tech !== 'x');
  const found = exp.filter((n) => got.some((g) => Math.abs(g.t - n.t) < 1e-6 && (g.midi - n.midi) % 12 === 0));
  return found.length / exp.length;
}

test('transcribes synthesised licks accurately (known tempo)', () => {
  const cases = [['groove-licks', { style: 'soul' }], ['groove-licks', { style: 'rock' }], ['scale-runs', {}], ['chord-grooves', { pattern: 'rootFifthOctave', difficulty: 'intermediate' }], ['speed-bursts', { pattern: 'sequence' }]];
  for (const [id, opts] of cases) {
    const accs = [];
    for (const seed of [3, 8]) {
      const lick = generate(id, { seed, ...opts });
      const { samples, sr, leadIn } = renderLickAudio(lick);
      const frames = analyzeBuffer(samples, sr);
      const { lick: out } = transcribe(frames, { bpm: lick.bpm, startTime: leadIn, grid: 0.25 });
      assert.ok(out, `${id}: nothing transcribed`);
      assert.deepEqual(validateLick(out), [], `${id}`);
      const acc = compare(lick.notes, out.notes);
      // repeated same-pitch notes are the transcriber's weak spot: allow one rough take
      assert.ok(acc >= 0.7, `${id} seed ${seed}: accuracy ${(acc * 100).toFixed(0)}%`);
      accs.push(acc);
      assert.ok(out.info.find((i) => i.label === 'Key (detected)'));
    }
    const mean = accs.reduce((s, a) => s + a, 0) / accs.length;
    assert.ok(mean >= 0.8, `${id}: mean accuracy ${(mean * 100).toFixed(0)}%`);
  }
});

test('repeated notes on the same pitch are split', () => {
  const lick = generate('chord-grooves', { seed: 1, pattern: 'roots', progression: 'rock' });
  const { samples, sr, leadIn } = renderLickAudio(lick);
  const segs = segmentNotes(analyzeBuffer(samples, sr));
  assert.ok(segs.length >= lick.notes.length * 0.85, `${segs.length} segments for ${lick.notes.length} notes`);
});

test('tempo estimate and quantize basics', () => {
  const segs = [];
  for (let i = 0; i < 12; i++) segs.push({ start: 1 + i * 0.5, end: 1 + i * 0.5 + 0.4, midi: 40 });
  const bpm = estimateTempo(segs);
  assert.ok([60, 120].includes(bpm) || Math.abs(bpm - 120) <= 2 || Math.abs(bpm - 60) <= 1, `bpm ${bpm}`);
  const q = quantize([{ start: 1.02, end: 1.48, midi: 40 }, { start: 1.51, end: 1.6, midi: 43 }, { start: 1.52, end: 1.55, midi: 45 }], { bpm: 120, startTime: 1, grid: 0.25 });
  assert.equal(q.length, 2);
  assert.deepEqual(q[0], { t: 0, d: 1, midi: 40 });
  assert.equal(transcribe([], {}).lick, null);
});
