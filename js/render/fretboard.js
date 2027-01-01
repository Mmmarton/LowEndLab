// Fretboard diagram: shows the shape (box) faintly, the current note bright and
// the next note as a ring – so you see where your hand goes before it goes there.

import { tuningOf } from '../core/lick.js';
import { mod12, degreeLabel, noteName } from '../core/theory.js';
import { THEMES } from './tab.js';

const INLAYS = [3, 5, 7, 9, 15, 17];

/**
 * active / next: note index or array of indices (chords light up together).
 * labels: 'degree' | 'name' | 'finger' (which finger to use – for newcomers).
 */
export function drawFretboard(ctx, width, height, { lick, active = -1, next = -1, theme = THEMES.dark, labels = 'degree', highlightMidi = null }) {
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, width, height);
  if (!lick) return;
  const tuning = tuningOf(lick);
  const nStr = tuning.strings.length;
  const maxNoteFret = Math.max(0, ...lick.notes.map((n) => n.fret), ...(lick.meta?.box || []).map((n) => n.fret));
  const frets = Math.max(12, Math.min(20, maxNoteFret + 2));
  const left = 46, right = 10, top = 16, bottom = 22;
  const fw = (width - left - right) / frets;
  const sg = (height - top - bottom) / (nStr - 1);
  const yOf = (s) => top + (nStr - 1 - s) * sg;
  const xOf = (f) => (f === 0 ? left - 15 : left + (f - 0.5) * fw);

  // inlays
  ctx.fillStyle = theme.beat;
  const midY = top + ((nStr - 1) * sg) / 2;
  for (const f of INLAYS) if (f <= frets) { ctx.beginPath(); ctx.arc(left + (f - 0.5) * fw, midY, 5, 0, Math.PI * 2); ctx.fill(); }
  if (frets >= 12) {
    for (const dy of [-sg, sg]) { ctx.beginPath(); ctx.arc(left + 11.5 * fw, midY + dy, 5, 0, Math.PI * 2); ctx.fill(); }
  }
  // frets
  for (let f = 0; f <= frets; f++) {
    ctx.strokeStyle = f === 0 ? theme.note : theme.string;
    ctx.lineWidth = f === 0 ? 4 : 1.5;
    ctx.beginPath();
    ctx.moveTo(left + f * fw, top - 4);
    ctx.lineTo(left + f * fw, yOf(0) + 4);
    ctx.stroke();
    if (f > 0 && (INLAYS.includes(f) || f === 12 || f === 1)) {
      ctx.fillStyle = theme.label;
      ctx.font = '10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(f), left + (f - 0.5) * fw, height - 5);
    }
  }
  // strings
  for (let s = 0; s < nStr; s++) {
    ctx.strokeStyle = theme.bar;
    ctx.lineWidth = 1 + (nStr - s) * 0.35;
    ctx.beginPath();
    ctx.moveTo(left, yOf(s));
    ctx.lineTo(width - right, yOf(s));
    ctx.stroke();
    ctx.fillStyle = theme.label;
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tuning.labels[s], 10, yOf(s));
    ctx.textBaseline = 'alphabetic';
  }

  const handLo = Math.max(1, Math.min(...lick.notes.filter((n) => n.fret > 0).map((n) => n.fret).concat([99])));
  const label = (n) => {
    if (labels === 'finger') return n.fret === 0 ? 'o' : String(Math.max(1, Math.min(4, n.fret - handLo + 1)));
    return labels === 'name' ? noteName(n.midi, lick.key.flats, false) : degreeLabel(mod12(n.midi), lick.key.tonic);
  };
  const dot = (n, r, fill, stroke, text, textColor) => {
    const x = xOf(n.fret), y = yOf(n.string);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
    if (text) {
      ctx.fillStyle = textColor;
      ctx.font = `bold ${r > 10 ? 11 : 9}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x, y + 0.5);
      ctx.textBaseline = 'alphabetic';
    }
  };

  // shape: box notes if known, otherwise every distinct spot in the lick
  const seen = new Set();
  const shape = (lick.meta?.box?.length ? lick.meta.box : lick.notes.filter((n) => n.tech !== 'x')).filter((n) => {
    const k = n.string + ':' + n.fret;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const used = new Set(lick.notes.map((n) => n.string + ':' + n.fret));
  for (const n of shape) {
    const isRoot = mod12(n.midi) === lick.key.tonic;
    const inLick = used.has(n.string + ':' + n.fret);
    ctx.globalAlpha = inLick || lick.meta?.showBox ? 1 : 0.45;
    dot(n, 9, theme.beat, isRoot ? theme.root : theme.string, label(n), isRoot ? theme.root : theme.label);
  }
  ctx.globalAlpha = 1;
  if (highlightMidi != null) {
    for (let s = 0; s < nStr; s++) {
      const f = Math.round(highlightMidi) - tuning.strings[s];
      if (f >= 0 && f <= frets) dot({ string: s, fret: f, midi: Math.round(highlightMidi) }, 11, theme.late, null, label({ midi: Math.round(highlightMidi) }), theme.activeText);
    }
  }
  const act = [].concat(active).filter((i) => i >= 0);
  for (const i of [].concat(next)) {
    const nn = lick.notes[i];
    if (nn && !act.includes(i) && nn.tech !== 'x') dot(nn, 12, null, theme.next, null);
  }
  for (const i of act) {
    const an = lick.notes[i];
    if (an) dot(an, 13, an.tech === 'x' ? theme.ghost : theme.active, null, an.tech === 'x' ? 'x' : label(an), theme.activeText);
  }
}
