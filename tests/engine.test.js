import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioEngine, swingBeat, unswingBeat } from '../js/audio/engine.js';
import { generate } from '../js/gen/index.js';
import { totalBeats } from '../js/core/lick.js';

test('swing mapping round-trips and delays offbeats', () => {
  for (const s of [0, 0.25, 1]) {
    for (let b = 0; b < 4; b += 0.125) assert.ok(Math.abs(unswingBeat(swingBeat(b, s), s) - b) < 1e-9);
  }
  assert.ok(Math.abs(swingBeat(0.5, 1) - 2 / 3) < 1e-9);
  assert.equal(swingBeat(1, 1), 1);
});

test('scheduler plays every note exactly once per loop, clicks on every beat', () => {
  const lick = generate('groove-licks', { seed: 5, bars: '2', style: 'blues' });
  const e = new AudioEngine();
  const notes = [], clicks = [];
  e.playNote = (time, midi) => notes.push({ time, midi });
  e._click = (time, accent, countIn) => clicks.push({ time, countIn });
  Object.assign(e, { lick, bpm: 120, loop: true, len: totalBeats(lick), anchorTime: 0, anchorBeat: -4, bassOn: true, clickOn: true });
  // schedule in irregular chunks, like the real look-ahead timer does
  let from = -4;
  for (const step of [0.37, 1.1, 0.05, 2.9, 0.6, 3.3, 0.8, 7.11, 2.2, 1.57]) {
    e._scheduleRange(from, from + step);
    from += step;
  }
  const loops = Math.floor(from / e.len);
  const expected = lick.notes.length * loops + lick.notes.filter((n) => n.t < from - loops * e.len).length;
  assert.equal(notes.length, expected);
  assert.equal(clicks.filter((c) => c.countIn).length, 4);
  assert.equal(clicks.length, 4 + Math.ceil(from));
  // times are increasing per loop and swung offbeats land later than straight time
  const off = lick.notes.findIndex((n) => Math.abs(n.t % 1 - 0.5) < 1e-9);
  if (off >= 0) assert.ok(notes[off].time > lick.notes[off].t * 0.5 + 2);
});

test('playback can start mid-lick: count-in before the start beat, earlier notes skipped', () => {
  const lick = generate('groove-licks', { seed: 5, bars: '2', style: 'rock' });
  const e = new AudioEngine();
  const notes = [], clicks = [];
  e.playNote = (time, midi) => notes.push({ time, midi });
  e._click = (time, accent, countIn) => clicks.push({ time, accent, countIn });
  const start = 3;
  Object.assign(e, { lick, bpm: 120, loop: false, len: totalBeats(lick), anchorTime: 0, startBeat: start, countIn: 4, anchorBeat: start - 4, bassOn: true, clickOn: false });
  e._scheduleRange(start - 4, e.len);
  assert.equal(clicks.length, 4);
  assert.ok(clicks.every((c) => c.countIn));
  assert.ok(clicks[0].accent && !clicks[1].accent);
  assert.equal(notes.length, lick.notes.filter((n) => n.t >= start).length);
  assert.equal(e.countInNumber(start - 4 + 0.1), 1);
  assert.equal(e.countInNumber(start - 0.1), 4);
  assert.equal(e.countInNumber(start + 0.1), 0);
});
