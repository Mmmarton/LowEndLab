// Plain-text tab (for "copy as text" and quick debugging).
import { tuningOf, beatsPerBar } from '../core/lick.js';

export function asciiTab(lick, { stepsPerBeat = 4 } = {}) {
  const tuning = tuningOf(lick);
  const bpb = beatsPerBar(lick);
  const steps = lick.bars * bpb * stepsPerBeat;
  const cols = steps * 3;
  const rows = tuning.strings.map(() => new Array(cols).fill('-'));
  for (const n of lick.notes) {
    const col = Math.round(n.t * stepsPerBeat) * 3;
    const label = n.tech === 'b' ? `${n.fret}b${n.fret + (n.bend || 2)}` : (n.tech && n.tech !== 'x' ? n.tech : '') + (n.tech === 'x' ? 'x' : String(n.fret));
    const row = rows[n.string];
    for (let i = 0; i < label.length && col + i < cols; i++) row[col + i] = label[i];
  }
  const barCols = new Set();
  for (let b = 1; b < lick.bars; b++) barCols.add(b * bpb * stepsPerBeat * 3);
  const lines = tuning.strings.map((_, s) => {
    const r = rows[s];
    let out = '';
    for (let c = 0; c < cols; c++) out += (barCols.has(c) ? '|' : '') + r[c];
    return `${tuning.labels[s].padEnd(2)}|${out}|`;
  }).reverse();
  const header = `${lick.title} — ${lick.key.name}, ${lick.bpm} BPM`;
  return [header, ...lines].join('\n');
}
