// Map a sequence of pitches to playable string/fret positions (Viterbi search).
// Used by transcription, transposition and "move to another position" variations.

import { findFrets } from './theory.js';

/**
 * @param {number[]} midis   pitch sequence
 * @param {object} tuning    entry of TUNINGS
 * @param {object} opts      { maxFret, anchorFret } – anchorFret biases toward a neck region
 * @returns {{string:number, fret:number, midi:number}[]}
 */
export function fingerMidis(midis, tuning, { maxFret = 15, anchorFret = null } = {}) {
  if (!midis.length) return [];
  const lowest = tuning.strings[0];
  const highest = tuning.strings[tuning.strings.length - 1] + maxFret;
  // Fold out-of-range pitches into range by octaves.
  const pitches = midis.map((m) => {
    let p = m;
    while (p < lowest) p += 12;
    while (p > highest) p -= 12;
    return p;
  });
  const cands = pitches.map((m) => findFrets(tuning, m, maxFret));

  const local = (c) => {
    let cost = c.fret * 0.04 + (c.fret > 12 ? 0.6 : 0);
    if (anchorFret != null && c.fret > 0) cost += Math.abs(c.fret - anchorFret) * 0.35;
    return cost;
  };
  const move = (a, b) => {
    const strings = Math.abs(a.string - b.string) * 0.3;
    if (a.fret === 0 || b.fret === 0) return strings + 0.4;
    const diff = Math.abs(a.fret - b.fret);
    // within a 4-fret hand span movement is cheap, beyond that it's a shift
    return strings + diff * 0.2 + Math.max(0, diff - 3) * 1.2;
  };

  let cost = cands[0].map(local);
  const back = [cands[0].map(() => -1)];
  for (let i = 1; i < cands.length; i++) {
    const next = [], ptr = [];
    for (const b of cands[i]) {
      let best = Infinity, arg = 0;
      cands[i - 1].forEach((a, j) => {
        const c = cost[j] + move(a, b);
        if (c < best) { best = c; arg = j; }
      });
      next.push(best + local(b));
      ptr.push(arg);
    }
    cost = next;
    back.push(ptr);
  }
  let j = cost.indexOf(Math.min(...cost));
  const out = new Array(cands.length);
  for (let i = cands.length - 1; i >= 0; i--) {
    const c = cands[i][j];
    out[i] = { string: c.string, fret: c.fret, midi: pitches[i] };
    j = back[i][j];
  }
  return out;
}
