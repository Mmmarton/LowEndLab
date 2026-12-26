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
        assert.ok(lick.info.find((i) => i.label === 'Key'));
        const maxFret = Math.max(...lick.notes.map((n) => n.fret));
        assert.ok(maxFret <= (difficulty === 'beginner' ? 14 : 19), `${g.id} seed ${seed} fret ${maxFret}`);
        // every note's pitch class belongs to the key (ghost notes excluded), except chord-based patterns
        if (g.topic !== 'speed') {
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
