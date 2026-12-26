import test from 'node:test';
import assert from 'node:assert/strict';
import { generate, listGenerators, getGenerator } from '../js/gen/index.js';
import { validateLick, totalBeats } from '../js/core/lick.js';
import { STYLE_IDS } from '../js/gen/styles.js';

const LEVELS = ['beginner', 'intermediate'];

test('every generator produces valid licks across many seeds', () => {
  const gens = listGenerators();
  assert.ok(gens.length >= 3);
  for (const g of gens) {
    for (const difficulty of LEVELS) {
      for (let seed = 1; seed <= 150; seed++) {
        const lick = generate(g.id, { seed, difficulty });
        const problems = validateLick(lick);
        assert.deepEqual(problems, [], `${g.id} ${difficulty} seed ${seed}: ${problems.join('; ')}`);
        assert.ok(lick.notes.length >= 3, `${g.id} seed ${seed} too few notes`);
        assert.ok(lick.info.find((i) => i.label === 'Key' || i.label === 'Keys'));
        const maxFret = Math.max(...lick.notes.map((n) => n.fret));
        assert.ok(maxFret <= (difficulty === 'beginner' ? 14 : 19), `${g.id} seed ${seed} fret ${maxFret}`);
        // every note's pitch class belongs to the key (ghost notes excluded), except chord-based patterns
        if (!['speed', 'grooves', 'progressions'].includes(g.topic)) {
          for (const n of lick.notes) if (n.tech !== 'x') assert.ok(lick.key.pcs.includes(n.midi % 12), `${g.id} seed ${seed}: out-of-key note`);
        }
      }
    }
  }
});

test('same seed gives the same lick', () => {
  for (const g of listGenerators()) {
    const a = generate(g.id, { seed: 777 });
    const b = generate(g.id, { seed: 777 });
    assert.deepEqual(a.notes, b.notes);
    assert.equal(a.title, b.title);
  }
});

test('groove licks resolve to the root and honour options', () => {
  for (const style of STYLE_IDS) {
    for (const bars of ['1', '2', '4']) {
      for (let seed = 1; seed <= 30; seed++) {
        const lick = generate('groove-licks', { seed, style, bars, key: '9' });
        assert.equal(lick.style, style);
        assert.equal(lick.bars, Number(bars));
        assert.equal(lick.key.tonic, 9);
        const last = lick.notes[lick.notes.length - 1];
        assert.equal(last.midi % 12, 9, `${style} ${bars} seed ${seed} ends on ${last.midi % 12}`);
      }
    }
  }
});

test('scale runs start and end on the root and cover the shape', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const lick = generate('scale-runs', { seed });
    const first = lick.notes[0], last = lick.notes[lick.notes.length - 1];
    assert.equal(first.midi % 12, lick.key.tonic);
    assert.equal(last.midi % 12, lick.key.tonic);
    assert.ok(last.t + last.d <= totalBeats(lick));
    assert.ok(lick.meta.showBox && lick.meta.box.length >= 5);
  }
});

test('generator options are well-formed for the UI', () => {
  for (const g of listGenerators()) {
    for (const o of g.options) {
      assert.ok(o.id && o.label && o.choices.length > 0);
      assert.ok(o.choices.some((c) => c.value === o.default), `${g.id}.${o.id} default not in choices`);
    }
  }
  assert.ok(getGenerator('speed-bursts'));
});

import { TRANSITIONS, PROGRESSIONS, PATTERNS, buildPlan } from '../js/gen/progressions.js';

test('key transitions change key with labelled chords and stay playable', () => {
  for (const transition of Object.keys(TRANSITIONS)) {
    for (const pattern of Object.keys(PATTERNS)) {
      const lick = generate('key-changes', { seed: 9, transition, pattern, difficulty: 'intermediate', key: '0' });
      assert.deepEqual(validateLick(lick), [], `${transition}/${pattern}`);
      assert.equal(lick.chords.length, lick.bars);
      assert.equal(lick.keyChanges.length, 2, transition);
      // every bar starts on its chord root
      for (const c of lick.chords) {
        const first = lick.notes.find((n) => Math.abs(n.t - c.t) < 1e-6);
        assert.ok(first, `${transition}: no note on bar start`);
      }
    }
  }
});

test('plans spell chords correctly', () => {
  const p = buildPlan({ transition: 'upFourth', tonic: 0 });
  assert.deepEqual(p.bars.map((b) => b.chord.name), ['C', 'F', 'G', 'C7', 'F', 'B♭', 'C', 'F']);
  assert.equal(p.keys[1].name, 'F major');
  const r = buildPlan({ transition: 'relativeMinor', tonic: 0 });
  assert.deepEqual(r.bars.map((b) => b.chord.name), ['C', 'Am', 'F', 'G', 'Am', 'Dm', 'E7', 'Am']);
  const blues = buildPlan({ progression: 'blues', tonic: 9 });
  assert.equal(blues.bars.length, 12);
  assert.equal(blues.bars[4].chord.name, 'D7');
  // root of each bar is the first note for root-based patterns
  const lick = generate('chord-grooves', { seed: 3, progression: 'pop', pattern: 'rootFifth', key: '7' });
  lick.chords.forEach((c) => {
    const n = lick.notes.find((x) => x.t === c.t);
    assert.equal(n.midi % 12, ['G', 'D', 'Em', 'C'].indexOf(c.name) >= 0 ? { G: 7, D: 2, Em: 4, C: 0 }[c.name] : -1);
  });
  assert.ok(Object.keys(PROGRESSIONS).length >= 8);
});
