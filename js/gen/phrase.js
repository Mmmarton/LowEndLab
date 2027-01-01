// Building blocks for musical phrases: positions (boxes), rhythms, melodic motion
// and techniques. Generators compose these; they don't care about the UI.

import { positionNotes, fretForPc, SCALES, degreeLabel, mod12 } from '../core/theory.js';

// ---------------------------------------------------------------- positions / shapes

/**
 * All playable positions ("boxes") of a key's scale up to `maxFret`.
 * Pentatonic/blues → "Box 1..5" (4–5 fret span), 7-note scales → "Position 1..7".
 */
export function listPositions(tuning, key, maxFret = 12) {
  const steps = SCALES[key.scale].steps;
  const pent = steps.length <= 6;
  const out = [];
  steps.forEach((s, k) => {
    const pc = mod12(key.tonic + s);
    const f0 = fretForPc(tuning, 0, pc, 0);
    for (const lo of [f0, f0 + 12]) {
      if (lo > maxFret) continue;
      let hi = lo + (pent ? 3 : 4);
      let box = positionNotes(tuning, key.pcs, lo, hi);
      if (pent && tuning.strings.some((_, i) => box.filter((n) => n.string === i).length < 2)) {
        hi += 1;
        box = positionNotes(tuning, key.pcs, lo, hi);
      }
      const label = lo === 0 ? 'Open position' : `${pent ? 'Box' : 'Position'} ${k + 1}`;
      out.push({
        index: k,
        lo,
        hi,
        box,
        name: label,
        detail: `frets ${lo}–${hi}, starts on the ${degreeLabel(pc, key.tonic)} (${tuning.labels[0]} string)`,
        rootLow: box.some((n) => n.midi % 12 === key.tonic && n.string <= 1),
      });
    }
  });
  return out.sort((a, b) => a.lo - b.lo);
}

/** Pick a position suited to the difficulty, preferring ones that start low on a root. */
export function choosePosition(rng, tuning, key, difficulty, { needRootLow = true } = {}) {
  const maxFret = { entry: 5, beginner: 7, intermediate: 10, advanced: 12 }[difficulty] ?? 10;
  let cands = listPositions(tuning, key, maxFret).filter((p) => !needRootLow || p.rootLow);
  if (!cands.length) cands = listPositions(tuning, key, 15);
  const weights = cands.map((p) => {
    let w = 1;
    if (p.index === 0) w += 3; // root-first box: the most "home" shape
    const easy = difficulty === 'entry' || difficulty === 'beginner';
    if (p.lo === 0) w += easy ? 3 : 1;
    if (easy) w *= p.lo <= 5 ? 2 : 1;
    if (difficulty === 'advanced') w *= p.index === 0 ? 0.6 : 1.4; // explore the other boxes
    return [p, w];
  });
  return rng.weighted(weights);
}

export const isRoot = (note, key) => mod12(note.midi) === key.tonic;

/** Index of the lowest root in a box (playing starts from home). */
export function lowestRootIndex(box, key) {
  const i = box.findIndex((n) => isRoot(n, key));
  return i < 0 ? 0 : i;
}

/**
 * Where a phrase starts. Bass: the lowest root. Guitar: usually a root on the
 * middle strings, so licks sit in the singing register instead of rumbling low.
 */
export function startRootIndex(rng, box, key, tuning) {
  const low = lowestRootIndex(box, key);
  if (tuning.instrument !== 'guitar') return low;
  const mids = box.map((n, i) => i).filter((i) => isRoot(box[i], key) && box[i].string >= 2 && box[i].string <= tuning.strings.length - 3 && i < box.length - 3);
  return mids.length && rng.chance(0.75) ? mids[0] : low;
}

// ---------------------------------------------------------------- rhythm

/** 'x-x-..x-' → [{t, d}] (beats, 16th resolution) */
export function parsePattern(pattern, offset = 0) {
  const events = [];
  let cur = null;
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === 'x') {
      cur = { t: offset + i * 0.25, d: 0.25 };
      events.push(cur);
    } else if (ch === '-') {
      if (cur) cur.d += 0.25;
    } else cur = null;
  }
  return events;
}

/** Concatenate weighted rhythm cells into one bar pattern. */
export function buildBarPattern(rng, cells, { beats = 4, minNotes = 3, maxNotes = 16, first = null } = {}) {
  const steps = beats * 4;
  for (let attempt = 0; attempt < 30; attempt++) {
    let s = '';
    while (s.length < steps) {
      const pool = Object.entries(s.length === 0 && first ? first : cells).filter(([c]) => c.length <= steps - s.length);
      s += pool.length ? rng.weighted(pool) : '-'.repeat(steps - s.length);
    }
    const count = [...s].filter((c) => c === 'x').length;
    if (count >= minNotes && count <= maxNotes) return s;
  }
  return 'x-x-'.repeat(beats);
}

export const isOnBeat = (t) => Math.abs(t - Math.round(t)) < 1e-6;

// ---------------------------------------------------------------- melody

function nearestIndex(candidates, target) {
  let best = candidates[0], bd = Infinity;
  for (const c of candidates) {
    const d = Math.abs(c - target);
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}

/**
 * Choose box indices for each rhythm event.
 * ctx: { box, key, motion, octave, startIdx, end: 'root'|'tension'|'free',
 *        contour: 'arch'|'up'|'down'|'wave', prefix: [idx], maxIdx }
 */
export function choosePitches(rng, events, ctx) {
  const { box, key } = ctx;
  const n = events.length;
  const pcOf = (i) => mod12(box[i].midi);
  const chordIdx = box.map((_, i) => i).filter((i) => key.chordPcs.includes(pcOf(i)));
  const rootIdx = box.map((_, i) => i).filter((i) => pcOf(i) === key.tonic);
  const tensionIdx = chordIdx.filter((i) => pcOf(i) !== key.tonic);
  const maxIdx = Math.min(box.length - 1, ctx.maxIdx ?? box.length - 1);
  const prefix = ctx.prefix || [];
  const out = [];
  let idx = ctx.startIdx ?? rootIdx[0] ?? 0;

  for (let i = 0; i < n; i++) {
    if (i < prefix.length) { idx = prefix[i]; out.push(idx); continue; }
    if (i === 0 && ctx.startIdx != null) { out.push(idx); continue; }
    const progress = n > 1 ? i / (n - 1) : 1;
    let dir = ctx.contour === 'up' ? 1 : ctx.contour === 'down' ? -1 : ctx.contour === 'arch' ? (progress < 0.55 ? 1 : -1) : rng.chance(0.5) ? 1 : -1;
    if (rng.chance(0.22)) dir = -dir;
    const ev = events[i];
    const prevIsRoot = pcOf(idx) === key.tonic;
    const octaveUp = box.findIndex((b) => b.midi === box[idx].midi + 12);
    if (prevIsRoot && octaveUp >= 0 && octaveUp <= maxIdx && !isOnBeat(ev.t) && rng.chance(ctx.octave || 0)) {
      idx = octaveUp;
    } else {
      const move = rng.weighted(ctx.motion);
      if (move === 'leap') {
        const targets = chordIdx.filter((j) => Math.sign(j - idx) === dir && Math.abs(j - idx) >= 2 && Math.abs(j - idx) <= 5 && j <= maxIdx && j >= (ctx.minIdx ?? 0));
        idx = targets.length ? rng.pick(targets) : idx + dir;
      } else idx += dir * Number(move);
      const minIdx = ctx.minIdx ?? 0;
      if (idx < minIdx) idx = Math.min(maxIdx, 2 * minIdx - idx);
      if (idx > maxIdx) idx = Math.max(minIdx, 2 * maxIdx - idx);
      // strong beats gravitate to chord tones – this is what makes it sound "right"
      if (isOnBeat(ev.t) && !chordIdx.includes(idx) && rng.chance(0.7)) {
        const near = chordIdx.filter((j) => j <= maxIdx && j >= (ctx.minIdx ?? 0));
        if (near.length) idx = nearestIndex(near, idx + dir * 0.1);
      }
    }
    out.push(idx);
  }
  if (n > prefix.length) {
    const last = out[n - 1];
    const usable = (list) => list.filter((j) => j <= maxIdx && j >= (ctx.minIdx ?? 0));
    if (ctx.end === 'root' && usable(rootIdx).length) out[n - 1] = nearestIndex(usable(rootIdx), last);
    else if (ctx.end === 'tension' && usable(tensionIdx).length) out[n - 1] = nearestIndex(usable(tensionIdx), last);
  }
  return out;
}

export function eventsToNotes(events, idxs, box, offset = 0) {
  return events.map((ev, i) => ({ t: ev.t + offset, d: ev.d, ...box[idxs[i]], tech: null }));
}

// ---------------------------------------------------------------- techniques

/**
 * Decorate notes with ghost notes, slides and hammer-ons/pull-offs.
 * Mutates and returns the list. `scale` shrinks probabilities (beginners).
 */
export function applyTechniques(rng, notes, tech, tuning, scale = 1, key = null) {
  if (tuning.instrument === 'guitar' && key) addBends(rng, notes, tech.bend || 0, tuning, scale, key);
  for (let i = 1; i < notes.length; i++) {
    const a = notes[i - 1], b = notes[i];
    const touching = Math.abs(a.t + a.d - b.t) < 1e-6;
    const isLast = i === notes.length - 1;
    if (!isLast && b.d <= 0.25 && !isOnBeat(b.t) && Math.abs(b.t * 2 - Math.round(b.t * 2)) > 1e-6 && rng.chance((tech.ghost || 0) * scale)) {
      b.string = a.string;
      b.fret = a.fret;
      b.midi = tuning.strings[a.string] + a.fret;
      b.tech = 'x';
      continue;
    }
    if (b.tech === 'b') continue;
    if (a.tech === 'x' || a.tech === 'b' || b.string !== a.string || !touching) continue;
    const diff = b.fret - a.fret;
    const ad = Math.abs(diff);
    if (ad >= 2 && ad <= 5 && a.fret > 0 && rng.chance((tech.slide || 0) * scale)) b.tech = diff > 0 ? '/' : '\\';
    else if (ad >= 1 && ad <= 3 && a.d <= 0.5 && rng.chance((tech.legato || 0) * scale)) b.tech = diff > 0 ? 'h' : 'p';
  }
  return notes;
}

/**
 * Guitar bends: a held note on the upper strings is bent up to the next scale
 * note (a half or whole step), so the bent pitch is always in key.
 */
function addBends(rng, notes, prob, tuning, scale, key) {
  for (let i = 0; i < notes.length - 1; i++) {
    const n = notes[i];
    if (n.d < 0.5 || n.fret < 3 || n.string < 2 || n.tech || !rng.chance(prob * scale)) continue;
    const up = [1, 2].find((s) => key.pcs.includes(mod12(n.midi + s)));
    if (!up || !key.pcs.includes(mod12(n.midi))) continue;
    n.tech = 'b';
    n.bend = up;
  }
}

export const TECH_NAMES = { h: 'hammer-on', p: 'pull-off', '/': 'slide up', '\\': 'slide down', x: 'ghost note', b: 'bend' };

export function techniquesUsed(notes) {
  return [...new Set(notes.map((n) => n.tech).filter(Boolean))].map((t) => TECH_NAMES[t]);
}
