// Lick transformations ("variations"). Pure functions: lick in → new lick out.
// Each keeps the lick valid (in range, no overlaps) and updates key/info/title.

import { cloneLick, tuningOf, totalBeats } from '../core/lick.js';
import { makeKey, makeChord, mod12, positionNotes, SCALES } from '../core/theory.js';
import { fingerMidis } from '../core/fingering.js';

const EPS = 1e-6;

/** Re-finger all notes for new pitches; ghost notes follow their predecessor. */
function refinger(lick, midis, anchorFret = null) {
  const tuning = tuningOf(lick);
  const real = lick.notes.map((n, i) => ({ n, i, m: midis[i] })).filter((x) => x.n.tech !== 'x');
  const placed = fingerMidis(real.map((x) => x.m), tuning, { maxFret: 17, anchorFret });
  const out = lick.notes.map((n) => ({ ...n }));
  real.forEach((x, j) => Object.assign(out[x.i], placed[j]));
  for (let i = 0; i < out.length; i++) {
    if (out[i].tech === 'x') {
      const p = out[i - 1] || out[i + 1];
      if (p) Object.assign(out[i], { string: p.string, fret: p.fret, midi: tuning.strings[p.string] + p.fret });
    }
    // techniques only make sense on the same string; drop them otherwise
    const prev = out[i - 1];
    if (out[i].tech && out[i].tech !== 'x' && out[i].tech !== 'b' && (!prev || prev.string !== out[i].string || prev.fret === out[i].fret)) out[i].tech = null;
  }
  return out;
}

function shapeFor(lick, notes, key) {
  const frets = notes.filter((n) => n.fret > 0).map((n) => n.fret);
  if (!frets.length || !SCALES[key.scale]) return null;
  const lo = Math.max(0, Math.min(...frets) - (Math.min(...frets) > 1 ? 1 : 0));
  return positionNotes(tuningOf(lick), key.pcs, lo, Math.max(lo + 4, Math.max(...frets)));
}

/** Clone with a variation label, new notes and (optionally) a new key. */
function derive(lick, label, { notes, key, extra = {} }) {
  const out = cloneLick(lick, extra);
  out.notes = notes.sort((a, b) => a.t - b.t);
  if (key) out.key = key;
  out.title = `${lick.title.replace(/ · .*$/, '')} · ${label}`;
  out.info = (lick.info || []).filter((i) => i.label !== 'Variation' && i.label !== 'Shape').map((i) => (i.label === 'Key' ? { ...i, value: out.key.name } : i));
  out.info.push({ label: 'Variation', value: label });
  const box = lick.meta?.box ? shapeFor(out, out.notes, out.key) : null;
  out.meta = { ...lick.meta, box: box || undefined, showBox: lick.meta?.showBox && !!box, derivedFrom: lick.id };
  if (!box) delete out.meta.box;
  return out;
}

function inRange(lick, midis) {
  const t = tuningOf(lick);
  return Math.min(...midis) >= t.strings[0] && Math.max(...midis) <= t.strings[t.strings.length - 1] + 17;
}

export function transpose(lick, semis) {
  const midis = lick.notes.map((n) => n.midi + semis);
  if (!inRange(lick, midis)) return null;
  const tonic = mod12(lick.key.tonic + semis);
  const key = makeKey(tonic, lick.key.scale);
  const frets = lick.notes.filter((n) => n.fret > 0).map((n) => n.fret);
  const anchor = frets.length ? Math.max(1, Math.min(...frets) + semis) : null;
  const out = derive(lick, semis > 0 ? `up ${semis} semitone${semis > 1 ? 's' : ''} (${key.name})` : `down ${-semis} semitone${semis < -1 ? 's' : ''} (${key.name})`, { notes: refinger(lick, midis, anchor), key });
  out.chords = (lick.chords || []).map((c) => (c.root != null ? { ...c, root: mod12(c.root + semis), name: makeChord(c.root + semis, c.quality, key.flats).name } : c));
  out.keyChanges = (lick.keyChanges || []).map((k) => ({ ...k, key: makeKey(mod12(k.key.tonic + semis), k.key.scale) }));
  return out;
}

export function octave(lick, dir) {
  const midis = lick.notes.map((n) => n.midi + 12 * dir);
  if (!inRange(lick, midis)) return null;
  return derive(lick, dir > 0 ? 'up an octave' : 'down an octave', { notes: refinger(lick, midis) });
}

/** Same pitches, different place on the neck. */
export function moveUpNeck(lick) {
  const frets = lick.notes.map((n) => n.fret);
  const current = frets.reduce((s, f) => s + f, 0) / frets.length;
  const anchor = Math.round(current + 5 > 12 ? Math.max(1, current - 5) : current + 5);
  const notes = refinger(lick, lick.notes.map((n) => n.midi), anchor);
  const moved = notes.reduce((s, n) => s + n.fret, 0) / notes.length;
  if (Math.abs(moved - current) < 1.5) return null;
  return derive(lick, moved > current ? 'higher up the neck' : 'lower on the neck', { notes });
}

/** Shift everything by `by` beats, wrapping around the loop. */
export function displace(lick, by = 0.5) {
  const len = totalBeats(lick);
  let notes = lick.notes.map((n) => ({ ...n, t: (n.t + by) % len }));
  notes.sort((a, b) => a.t - b.t);
  notes = notes.map((n, i) => {
    const next = notes[i + 1];
    const end = next ? next.t : len;
    return { ...n, d: Math.max(0.25, Math.min(n.d, end - n.t)) };
  }).filter((n) => n.t + n.d <= len + EPS);
  notes.forEach((n, i) => { if ((i === 0 || notes[i - 1].string !== n.string) && n.tech !== 'b') n.tech = n.tech === 'x' ? 'x' : null; });
  return derive(lick, `displaced by ${by === 0.5 ? 'an 8th' : by === 0.25 ? 'a 16th' : by + ' beats'}`, { notes });
}

/** Chromatic approach notes leading into longer target notes. */
export function addApproachNotes(lick) {
  const tuning = tuningOf(lick);
  const notes = [];
  let added = 0;
  lick.notes.forEach((n, i) => {
    const prev = notes[notes.length - 1];
    if (prev && prev.d >= 1 && n.tech !== 'x' && n.t - (prev.t + prev.d) < EPS && n.fret >= 1) {
      prev.d -= 0.5;
      notes.push({ t: n.t - 0.5, d: 0.5, string: n.string, fret: n.fret - 1, midi: tuning.strings[n.string] + n.fret - 1, tech: null });
      notes.push({ ...n, tech: 'h' });
      added++;
    } else notes.push({ ...n });
  });
  return added ? derive(lick, 'with chromatic approach notes', { notes }) : null;
}

/** Fill 16th gaps with percussive ghost notes. */
export function addGhostNotes(lick) {
  const tuning = tuningOf(lick);
  const out = [];
  let added = 0;
  lick.notes.forEach((n, i) => {
    out.push({ ...n });
    const next = lick.notes[i + 1];
    const end = n.t + n.d;
    if (n.d >= 1 && n.tech !== 'x' && (!next || next.t >= end - EPS)) {
      const last = out[out.length - 1];
      last.d = 0.5;
      out.push({ t: n.t + 0.75, d: 0.25, string: n.string, fret: n.fret, midi: tuning.strings[n.string] + n.fret, tech: 'x' });
      added++;
    }
  });
  return added ? derive(lick, 'with ghost notes', { notes: out }) : null;
}

/** Turn some offbeat roots into octave pops. */
export function octavePops(lick) {
  const tuning = tuningOf(lick);
  let changed = 0;
  const notes = lick.notes.map((n, i) => {
    const c = { ...n };
    const offbeat = Math.abs(n.t - Math.round(n.t)) > EPS;
    if (offbeat && n.tech !== 'x' && mod12(n.midi) === lick.key.tonic && n.string + 2 < tuning.strings.length) {
      const f = n.midi + 12 - tuning.strings[n.string + 2];
      if (f >= 0 && f <= 17 && i % 2 === 1) {
        Object.assign(c, { string: n.string + 2, fret: f, midi: n.midi + 12, tech: null });
        changed++;
      }
    }
    return c;
  });
  return changed ? derive(lick, 'with octave pops', { notes }) : null;
}

/** Same melody in the parallel major/minor: 3rd, 6th, 7th move a half step. */
export function parallelMode(lick) {
  const minor = lick.key.family === 'minor';
  const map = minor ? { 3: 4, 8: 9, 10: 11 } : { 4: 3, 9: 8, 11: 10 };
  const midis = lick.notes.map((n) => {
    const iv = mod12(n.midi - lick.key.tonic);
    return n.midi + ((map[iv] ?? iv) - iv);
  });
  const key = makeKey(lick.key.tonic, minor ? 'major' : 'minor');
  const frets = lick.notes.filter((n) => n.fret > 0).map((n) => n.fret);
  return derive(lick, `parallel ${minor ? 'major' : 'minor'} (${key.name})`, { notes: refinger(lick, midis, frets.length ? Math.min(...frets) : null), key });
}

/** Fewer, longer notes: keep notes on the 8th-note grid, drop ghosts. */
export function simplify(lick) {
  const kept = lick.notes.filter((n) => n.tech !== 'x' && Math.abs(n.t * 2 - Math.round(n.t * 2)) < EPS);
  if (kept.length === lick.notes.length || kept.length < 3) return null;
  const len = totalBeats(lick);
  const notes = kept.map((n, i) => {
    const next = kept[i + 1];
    return { ...n, d: Math.min(Math.max(n.d, 0.5), (next ? next.t : len) - n.t), tech: n.tech === 'b' || (n.tech && kept[i - 1]?.string === n.string) ? n.tech : null };
  });
  return derive(lick, 'simplified rhythm', { notes });
}

export function toggleSwing(lick) {
  const out = derive(lick, lick.swing ? 'straight feel' : 'swung feel', { notes: lick.notes.map((n) => ({ ...n })) });
  out.swing = lick.swing ? 0 : 1;
  out.info = out.info.map((i) => (i.label === 'Feel' ? { ...i, value: out.swing ? 'Shuffle (swung 8ths)' : 'Straight' } : i));
  return out;
}
