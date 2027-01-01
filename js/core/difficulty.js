// Difficulty rating: one number (0–10) computed from what a lick actually asks
// of your hands, so "beginner" always means beginner no matter which generator
// made it. Generators retry until the rating falls inside the requested band
// (see gen/registry.js); transcriptions get a level from it too.

import { LEVELS } from './lick.js';

/** Rating bands per level [min, max). */
export const BANDS = {
  entry: [0, 0.8],
  beginner: [0.8, 2.3],
  intermediate: [2.3, 4.3],
  advanced: [4.3, 10.01],
};

const EPS = 1e-6;
const isOff8 = (t) => Math.abs(t * 2 - Math.round(t * 2)) > EPS; // on an "e" or "a"
const isOffBeat = (t) => Math.abs(t - Math.round(t)) > EPS;

/** Feature breakdown – handy for tests and for tuning the weights. */
export function lickFeatures(lick) {
  const bpb = lick.timeSig ? lick.timeSig[0] : 4;
  const len = lick.bars * bpb;
  // chords count as one "event"
  const events = [];
  for (const n of lick.notes) {
    const last = events[events.length - 1];
    if (last && Math.abs(last.t - n.t) < EPS) last.notes.push(n);
    else events.push({ t: n.t, notes: [n] });
  }
  const secPerBeat = 60 / (lick.bpm || 90);
  const nps = events.length / (len * secPerBeat);
  let minGap = Infinity;
  for (let i = 1; i < events.length; i++) minGap = Math.min(minGap, events[i].t - events[i - 1].t);
  const minGapSec = minGap === Infinity ? 1 : minGap * secPerBeat;
  const sixteenths = events.filter((e) => isOff8(e.t)).length / Math.max(1, events.length);
  // syncopation: offbeat attacks with nothing on the beat before them
  const starts = new Set(events.map((e) => Math.round(e.t * 4)));
  const synco = events.filter((e) => isOffBeat(e.t) && !starts.has(Math.floor(e.t + EPS) * 4)).length / Math.max(1, events.length);
  const tech = { x: 0.5, '/': 0.7, '\\': 0.7, h: 0.7, p: 0.8, b: 1.1 };
  const techLoad = lick.notes.reduce((s, n) => s + (tech[n.tech] || 0), 0) / Math.max(1, events.length);
  const mono = events.filter((e) => e.notes.length === 1 && e.notes[0].tech !== 'x').map((e) => e.notes[0]);
  const fretted = lick.notes.filter((n) => n.fret > 0).map((n) => n.fret);
  const span = fretted.length ? Math.max(...fretted) - Math.min(...fretted) : 0;
  const maxFret = fretted.length ? Math.max(...fretted) : 0;
  let shifts = 0, skips = 0;
  for (let i = 1; i < mono.length; i++) {
    const a = mono[i - 1], b = mono[i];
    if (a.fret > 0 && b.fret > 0 && Math.abs(a.fret - b.fret) > 4) shifts++;
    if (Math.abs(a.string - b.string) >= 2) skips++;
  }
  const emptyOne = [...Array(lick.bars).keys()].filter((b) => !starts.has(b * bpb * 4)).length / lick.bars;
  const chordEvents = events.filter((e) => e.notes.length > 1);
  const chordNames = new Set((lick.chords || []).map((c) => c.name));
  const changes = (lick.chords || []).filter((c, i, a) => i > 0 && c.name !== a[i - 1].name).length;
  const changesPerSec = chordEvents.length ? changes / (len * secPerBeat) : 0;
  return {
    nps, minGapSec, sixteenths, synco, techLoad, span, maxFret, shifts, skips, emptyOne,
    swing: lick.swing || 0, bars: lick.bars, chordEvents: chordEvents.length, chordShapes: chordNames.size,
    changesPerSec, barre: lick.meta?.barre || 0, distinct: new Set(lick.notes.map((n) => n.midi)).size,
  };
}

/** 0 (open strings, slow quarters) … 10 (fast 16ths with techniques all over the neck). */
export function rateLick(lick) {
  const f = lickFeatures(lick);
  let r = 0;
  r += Math.min(3.2, Math.max(0, f.nps - 1) * 0.85); // speed
  r += f.minGapSec < 0.13 ? 1.4 : f.minGapSec < 0.2 ? 0.8 : f.minGapSec < 0.3 ? 0.35 : 0;
  r += f.sixteenths * 2.2;
  r += f.synco * 1.6;
  r += Math.min(2, f.techLoad * 3.2);
  r += Math.max(0, f.span - 3) * 0.28;
  r += f.maxFret > 12 ? 0.8 : f.maxFret > 8 ? 0.45 : f.maxFret > 5 ? 0.15 : 0;
  r += Math.min(1, f.shifts * 0.3);
  r += Math.min(0.8, f.skips * 0.08);
  r += f.emptyOne * 0.5;
  r += f.swing * 0.35;
  r += Math.max(0, Math.min(f.bars, 8) - 2) * 0.06; // more to remember
  r += Math.max(0, f.distinct - 6) * 0.04;
  // chords: shapes to learn, how fast they change, barres
  if (f.chordEvents) {
    r += Math.max(0, Math.min(5, f.chordShapes) - 1) * 0.3 + Math.min(1.4, f.changesPerSec * 1.4) + f.barre * 1.1;
  }
  return Math.round(Math.max(0, Math.min(10, r)) * 10) / 10;
}

export function levelFor(rating) {
  return LEVELS.find((l) => rating < BANDS[l][1]) || 'advanced';
}

/** 0 when inside the band, otherwise how far outside. */
export function bandDistance(rating, level) {
  const [lo, hi] = BANDS[level] || BANDS.beginner;
  return rating < lo ? lo - rating : rating >= hi ? rating - hi + EPS : 0;
}
