import test from 'node:test';
import assert from 'node:assert/strict';
import { generate, listGenerators } from '../js/gen/index.js';
import { validateLick, LEVELS, isPolyphonic } from '../js/core/lick.js';
import { variationSuggestions, progressionSuggestions, keyMoveSuggestions, practiceHints } from '../js/suggest/suggest.js';
import * as T from '../js/suggest/transforms.js';

test('all variations of all generator outputs stay valid', () => {
  for (const g of listGenerators()) {
    for (let seed = 1; seed <= 20; seed++) {
      for (const difficulty of LEVELS) {
        const lick = generate(g.id, { seed, difficulty, tuning: g.instruments?.includes('guitar') ? 'guitar6' : seed % 2 ? 'bass4' : 'guitar6' });
        const vars = variationSuggestions(lick);
        assert.ok(vars.length >= (isPolyphonic(lick) ? 1 : 3), `${g.id} seed ${seed}: only ${vars.length} variations`);
        for (const v of vars) {
          const out = v.make();
          assert.deepEqual(validateLick(out), [], `${g.id} seed ${seed} ${v.id}: ${validateLick(out).join('; ')}`);
          assert.notEqual(out.id, lick.id);
          assert.ok(out.info.find((i) => i.label === 'Variation'));
        }
      }
    }
  }
});

test('transpose shifts pitches and renames key and chords', () => {
  const lick = generate('key-changes', { seed: 4, transition: 'upFourth', key: '0' });
  const up = T.transpose(lick, 2);
  lick.notes.forEach((n, i) => assert.equal(up.notes[i].midi, n.midi + 2));
  assert.equal(up.key.name, 'D major');
  assert.equal(up.chords[0].name, 'D');
  assert.equal(up.keyChanges[1].key.name, 'G major');
});

test('parallel mode flips the 3rd', () => {
  const lick = generate('scale-runs', { seed: 2, scale: 'minor', key: '9', pattern: 'straight' });
  const maj = T.parallelMode(lick);
  assert.equal(maj.key.name, 'A major');
  assert.ok(maj.notes.some((n) => n.midi % 12 === 1)); // C♯ appears
  assert.ok(!maj.notes.some((n) => n.midi % 12 === 0)); // no C natural
});

test('progression and key-move suggestions are spelled in the key', () => {
  const lick = generate('groove-licks', { seed: 3, key: '9', style: 'rock' });
  const progs = progressionSuggestions(lick);
  assert.ok(progs.length >= 2);
  assert.ok(progs.every((p) => p.chords.startsWith('A')));
  const moves = keyMoveSuggestions(lick);
  assert.ok(moves.length >= 1 && moves.every((m) => m.keys.includes('→')));
  assert.ok(practiceHints(lick).length >= 1);
});
