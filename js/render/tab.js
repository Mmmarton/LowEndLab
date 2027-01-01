// Canvas tab renderer. Two modes:
//   scroll – one long line; playhead glides to 30% of the width, then the tab scrolls
//            under it (loops are drawn back-to-back so the next pass is always visible)
//   page   – bars wrap into rows like sheet music; a cursor moves through them
// When stopped/paused a dimmer cursor shows where playback will start; drawTab
// returns beatAt(x, y) so clicks on the tab can move it.
// The same drawing code is used for PNG export (render/exportImage.js).

import { tuningOf, beatsPerBar, totalBeats } from '../core/lick.js';
import { mod12 } from '../core/theory.js';

export const THEMES = {
  dark: {
    bg: '#14161c', panel: '#14161c', string: '#3a3f4d', bar: '#5b6275', beat: '#252a35', label: '#8b93a7',
    note: '#f2f4f8', noteBg: '#14161c', root: '#ffb347', ghost: '#7d8597', sustain: 'rgba(242,244,248,0.22)', rootSustain: 'rgba(255,179,71,0.35)',
    active: '#4fd1c5', activeText: '#0b0d12', next: '#4fd1c5', playhead: '#4fd1c5', chord: '#c4a7ff', key: '#4fd1c5', count: '#6c7489', countActive: '#f2f4f8',
    hit: '#3ecf6e', late: '#f5c542', miss: '#ff5c6c', past: 0.4, overlay: 'rgba(20,22,28,0.72)',
  },
  light: {
    bg: '#ffffff', panel: '#ffffff', string: '#b9bfcc', bar: '#6b7385', beat: '#eef0f4', label: '#5b6275',
    note: '#14161c', noteBg: '#ffffff', root: '#d9730d', ghost: '#8b93a7', sustain: 'rgba(20,22,28,0.16)', rootSustain: 'rgba(217,115,13,0.3)',
    active: '#0f9d8f', activeText: '#ffffff', next: '#0f9d8f', playhead: '#0f9d8f', chord: '#6b3fd6', key: '#0f9d8f', count: '#8b93a7', countActive: '#14161c',
    hit: '#1f9d4f', late: '#c99400', miss: '#d93848', past: 0.45, overlay: 'rgba(255,255,255,0.75)',
  },
};

const STRING_GAP = 26;
const TOP = 52;
const BOTTOM = 34;
const LEFT = 34;
const INSET = 18;
const ROW_SPACING = 18;

export function rowHeight(lick) {
  return TOP + (tuningOf(lick).strings.length - 1) * STRING_GAP + BOTTOM;
}

/** Pixels per beat: enough room for the densest notes. */
export function pixelsPerBeat(lick, zoom = 1) {
  let minGap = 1;
  const ns = lick.notes;
  for (let i = 1; i < ns.length; i++) {
    const g = ns[i].t - ns[i - 1].t;
    if (g > 1e-6) minGap = Math.min(minGap, g);
  }
  return Math.max(84, Math.min(170, 40 / minGap)) * zoom;
}

/** Page layout: bars per row and row count for a given width. */
export function pageLayout(lick, width, zoom = 1) {
  const bpb = beatsPerBar(lick);
  let ppb = pixelsPerBeat(lick, zoom);
  const avail = width - LEFT - 12;
  const barsPerRow = Math.max(1, Math.min(lick.bars, Math.floor(avail / (bpb * ppb))));
  ppb = avail / (barsPerRow * bpb); // stretch to fill the row
  const rows = Math.ceil(lick.bars / barsPerRow);
  const rh = rowHeight(lick) + ROW_SPACING;
  return { ppb, barsPerRow, rows, rowH: rh, height: rows * rh + 8 };
}

function countSyllable(t, bpb) {
  const frac = t - Math.floor(t + 1e-6);
  const beat = (Math.floor(t + 1e-6) % bpb) + 1;
  if (Math.abs(frac) < 1e-3) return String(beat);
  if (Math.abs(frac - 0.5) < 1e-3) return '&';
  if (Math.abs(frac - 0.25) < 1e-3) return 'e';
  if (Math.abs(frac - 0.75) < 1e-3) return 'a';
  return '·';
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Draw one horizontal strip of tab.
 * s = { lick, theme, y0, xOf(beat), fromBeat, toBeat, copies: [k...], beat, cursor, marks, markLoop, xMin, xMax }
 *   beat = live playback position (null when stopped); cursor = where playback starts (idle)
 */
function drawStrip(ctx, s) {
  const { lick, theme: th, y0, xOf } = s;
  const tuning = tuningOf(lick);
  const nStr = tuning.strings.length;
  const bpb = beatsPerBar(lick);
  const len = totalBeats(lick);
  const yOf = (string) => y0 + TOP + (nStr - 1 - string) * STRING_GAP;
  const yBottom = yOf(0);
  const yTop = yOf(nStr - 1);
  const xMin = s.xMin, xMax = s.xMax;

  // strings
  ctx.strokeStyle = th.string;
  ctx.lineWidth = 1.2;
  for (let i = 0; i < nStr; i++) {
    ctx.beginPath();
    ctx.moveTo(xMin, yOf(i) + 0.5);
    ctx.lineTo(xMax, yOf(i) + 0.5);
    ctx.stroke();
  }

  const beat = s.beat;
  for (const k of s.copies) {
    const off = k * len;
    const ghostCopy = s.ghostFrom != null && k >= s.ghostFrom;
    ctx.globalAlpha = ghostCopy ? 0.35 : 1;
    // beat grid + bar lines
    for (let b = Math.max(0, Math.floor(s.fromBeat - off)); b <= Math.min(len, Math.ceil(s.toBeat - off)); b++) {
      const x = xOf(off + b) - INSET * 0.55;
      if (x < xMin - 2 || x > xMax + 2) continue;
      if (b % bpb === 0) {
        ctx.strokeStyle = th.bar;
        ctx.lineWidth = b === 0 || b === len ? 2.2 : 1.4;
        ctx.beginPath();
        ctx.moveTo(x + 0.5, yTop);
        ctx.lineTo(x + 0.5, yBottom);
        ctx.stroke();
        if (b < len && off + b < s.toBeat - 1e-6) {
          ctx.fillStyle = th.label;
          ctx.font = '10px system-ui, sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(String(b / bpb + 1), x + 3, yTop - 6);
        }
      } else {
        ctx.strokeStyle = th.beat;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + 0.5, yTop);
        ctx.lineTo(x + 0.5, yBottom);
        ctx.stroke();
      }
    }
    // key changes & chords
    ctx.textAlign = 'left';
    for (const kc of lick.keyChanges || []) {
      const x = xOf(off + kc.t) - 6;
      if (x < xMin - 200 || x > xMax || off + kc.t >= s.toBeat - 1e-6) continue;
      ctx.font = 'bold 11px system-ui, sans-serif';
      const label = `KEY: ${kc.key.name.toUpperCase()}`;
      const w = ctx.measureText(label).width + 10;
      ctx.fillStyle = th.key;
      roundRect(ctx, x, y0 + 2, w, 16, 4);
      ctx.fill();
      ctx.fillStyle = th.activeText;
      ctx.fillText(label, x + 5, y0 + 14);
    }
    for (const c of lick.chords || []) {
      const x = xOf(off + c.t) - 6;
      if (x < xMin - 100 || x > xMax || off + c.t >= s.toBeat - 1e-6) continue;
      const active = beat != null && beat >= off + c.t && beat < off + c.t + c.d;
      ctx.font = `bold ${active ? 15 : 14}px system-ui, sans-serif`;
      ctx.fillStyle = th.chord;
      ctx.fillText(c.name, x, y0 + 36);
      if (c.roman) {
        const w = ctx.measureText(c.name).width;
        ctx.font = '11px system-ui, sans-serif';
        ctx.fillStyle = th.label;
        ctx.fillText(c.roman, x + w + 5, y0 + 36);
      }
    }
    // notes
    const notes = lick.notes;
    // "next" = every note of the next attack (a whole chord lights up together)
    let nextT = null;
    if (!ghostCopy) {
      if (beat != null) nextT = notes.find((n) => off + n.t > beat + 1e-6)?.t ?? null;
      else if (s.cursor != null && k === 0) nextT = notes.find((n) => n.t >= s.cursor - 1e-6)?.t ?? null;
    }
    const strumAt = new Map((lick.meta?.strums || []).map((st) => [st.t, st]));
    let countedT = null;
    notes.forEach((n, i) => {
      const start = off + n.t;
      if (start < s.fromBeat - 4 || start >= s.toBeat - 1e-6) return;
      const x = xOf(start);
      if (x < xMin - 40 || x > xMax + 40) return;
      const y = yOf(n.string);
      const isRoot = mod12(n.midi) === lick.key.tonic && n.tech !== 'x';
      const active = beat != null && beat >= start && beat < start + n.d;
      const past = beat != null && beat >= start + n.d && !ghostCopy;
      const mark = s.marks && (s.markLoop == null || s.markLoop === k) ? s.marks[i] : null;
      const label = n.tech === 'x' ? 'x' : String(n.fret);
      ctx.font = `bold ${active ? 17 : 15}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      const tw = ctx.measureText(label).width;
      const bw = Math.max(18, tw + 8), bh = active ? 22 : 19;
      const alpha = ghostCopy ? 0.35 : past && !mark ? th.past : 1;
      ctx.globalAlpha = alpha;
      // sustain bar
      const xEnd = xOf(start + n.d) - INSET * 0.55 - 4;
      if (n.tech !== 'x' && xEnd - (x + bw / 2) > 6) {
        ctx.strokeStyle = active ? th.active : isRoot ? th.rootSustain : th.sustain;
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x + bw / 2 + 4, y + 0.5);
        ctx.lineTo(xEnd, y + 0.5);
        ctx.stroke();
        ctx.lineCap = 'butt';
      }
      // technique connectors
      const prev = notes[i - 1];
      if (prev && n.tech && n.tech !== 'x' && n.tech !== 'b' && prev.string === n.string) {
        const px = xOf(off + prev.t);
        const py = yOf(prev.string);
        ctx.strokeStyle = th.label;
        ctx.fillStyle = th.label;
        ctx.lineWidth = 1.5;
        if (n.tech === 'h' || n.tech === 'p') {
          const mid = (px + x) / 2;
          ctx.beginPath();
          ctx.moveTo(px + 6, y - 12);
          ctx.quadraticCurveTo(mid, y - 24, x - 6, y - 12);
          ctx.stroke();
          ctx.font = 'bold 11px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(n.tech, mid, y - 22);
        } else {
          const up = n.tech === '/';
          ctx.beginPath();
          ctx.moveTo(px + 13, py + (up ? 5 : -5));
          ctx.lineTo(x - bw / 2 - 2, y + (up ? -5 : 5));
          ctx.stroke();
        }
      }
      // fret number box
      let bg = th.noteBg, fg = n.tech === 'x' ? th.ghost : isRoot ? th.root : th.note;
      if (mark) { bg = th[mark] || bg; fg = th.activeText; }
      if (active) { bg = th.active; fg = th.activeText; }
      ctx.fillStyle = bg;
      roundRect(ctx, x - bw / 2, y - bh / 2, bw, bh, 5);
      ctx.fill();
      const isNext = nextT != null && Math.abs(n.t - nextT) < 1e-6;
      if (isNext && !active) {
        ctx.strokeStyle = th.next;
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (isRoot && !active && !mark) {
        ctx.strokeStyle = th.root;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.fillStyle = fg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x, y + 1);
      ctx.textBaseline = 'alphabetic';
      if (n.tech === 'b') drawBend(ctx, th, x + bw / 2, y, n.bend || 2);
      // counting syllable (once per attack; strummed chords get ↓/↑)
      if (countedT !== n.t) {
        countedT = n.t;
        const st = strumAt.get(n.t);
        ctx.font = `${active ? 'bold ' : ''}12px system-ui, sans-serif`;
        ctx.fillStyle = active ? th.countActive : th.count;
        ctx.fillText((st ? (st.dir === 'U' ? '↑' : '↓') : '') + countSyllable(n.t, bpb), x, yBottom + 24);
      }
      ctx.globalAlpha = 1;
    });
    ctx.globalAlpha = 1;
  }
}

/** Bend arrow: curves up from the note, labelled "full" (whole step) or "½". */
function drawBend(ctx, th, x, y, semis) {
  ctx.strokeStyle = th.label;
  ctx.fillStyle = th.label;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x + 2, y);
  ctx.quadraticCurveTo(x + 14, y, x + 14, y - 16);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + 10, y - 12);
  ctx.lineTo(x + 14, y - 19);
  ctx.lineTo(x + 18, y - 12);
  ctx.closePath();
  ctx.fill();
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(semis >= 2 ? 'full' : '½', x + 14, y - 22);
}

function drawLabels(ctx, lick, th, y0) {
  const tuning = tuningOf(lick);
  const nStr = tuning.strings.length;
  ctx.fillStyle = th.panel;
  ctx.fillRect(0, y0, LEFT - 4, rowHeight(lick));
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = th.label;
  for (let i = 0; i < nStr; i++) ctx.fillText(tuning.labels[i], LEFT / 2 - 2, y0 + TOP + (nStr - 1 - i) * STRING_GAP);
  ctx.textBaseline = 'alphabetic';
}

/**
 * Main entry. view = { mode, zoom, beat (live position or null), cursor (idle start position),
 *                      countIn (1..4 while counting in, else 0), loop, marks, markLoop, theme }
 * Returns { rowY, ppb, beatAt(x, y) }: rowY = y of the current row (page mode, for
 * auto-scroll); beatAt maps a click to a beat inside the lick (or null).
 */
export function drawTab(ctx, lick, width, height, view) {
  const th = view.theme || THEMES.dark;
  ctx.fillStyle = th.bg;
  ctx.fillRect(0, 0, width, height);
  if (!lick) return { rowY: 0, ppb: 1, beatAt: () => null };
  const len = totalBeats(lick);
  const bpb = beatsPerBar(lick);
  const beat = view.beat != null && view.beat < 0 ? null : view.beat; // negative = count-in (legacy callers)
  const cursor = beat == null ? view.cursor ?? null : null;
  const countIn = view.countIn || (view.beat != null && view.beat < 0 ? Math.floor(view.beat + bpb) + 1 : 0);
  let currentRowY = 0;

  if (view.mode === 'page') {
    const L = pageLayout(lick, width, view.zoom);
    const local = beat == null ? null : beat % len;
    const pos = local ?? cursor;
    for (let r = 0; r < L.rows; r++) {
      const fromBeat = r * L.barsPerRow * bpb;
      const toBeat = Math.min(len, fromBeat + L.barsPerRow * bpb);
      const y0 = r * L.rowH + 4;
      const xOf = (b) => LEFT + INSET + (b - fromBeat) * L.ppb;
      drawStrip(ctx, {
        lick, theme: th, y0, xOf, fromBeat, toBeat, copies: [0], beat: local, cursor, marks: view.marks, markLoop: null,
        xMin: LEFT, xMax: xOf(toBeat) - INSET * 0.55,
      });
      drawLabels(ctx, lick, th, y0);
      if (pos != null && pos >= fromBeat && (pos < toBeat || (r === L.rows - 1 && pos <= toBeat))) {
        currentRowY = y0;
        drawPlayhead(ctx, th, xOf(pos), y0 + TOP - 14, y0 + rowHeight(lick) - 12, local == null);
      }
    }
    if (countIn) drawCountIn(ctx, th, width, Math.min(height, L.rowH), countIn);
    const beatAt = (x, y) => {
      const r = Math.max(0, Math.min(L.rows - 1, Math.floor((y - 4) / L.rowH)));
      const fromBeat = r * L.barsPerRow * bpb;
      const toBeat = Math.min(len, fromBeat + L.barsPerRow * bpb);
      return Math.max(fromBeat, Math.min(toBeat - 1e-3, fromBeat + (x - LEFT - INSET) / L.ppb));
    };
    return { rowY: currentRowY, ppb: L.ppb, beatAt };
  }

  // scroll mode
  const ppb = pixelsPerBeat(lick, view.zoom);
  const phX = Math.max(LEFT + INSET + 40, width * 0.3);
  const b = beat ?? cursor ?? 0;
  const camBeat = Math.max(0, b - (phX - LEFT - INSET) / ppb);
  const xOf = (x) => LEFT + INSET + (x - camBeat) * ppb;
  const fromBeat = camBeat - 1;
  const toBeat = camBeat + (width - LEFT) / ppb + 1;
  const copies = [];
  const lastCopy = view.loop ? Math.floor(toBeat / len) : 0;
  for (let k = Math.max(0, Math.floor(fromBeat / len)); k <= lastCopy; k++) copies.push(k);
  const y0 = Math.max(4, (height - rowHeight(lick)) / 2);
  const xMax = view.loop ? width : Math.min(width, xOf(len) - INSET * 0.55);
  drawStrip(ctx, {
    lick, theme: th, y0, xOf, fromBeat, toBeat, copies, beat, cursor, marks: view.marks, markLoop: view.markLoop,
    xMin: LEFT, xMax,
  });
  drawLabels(ctx, lick, th, y0);
  if (beat != null || cursor != null) drawPlayhead(ctx, th, xOf(b), y0 + TOP - 14, y0 + rowHeight(lick) - 12, beat == null);
  if (countIn) drawCountIn(ctx, th, width, height, countIn);
  const beatAt = (x) => {
    const raw = camBeat + (x - LEFT - INSET) / ppb;
    if (raw < 0) return 0;
    if (!view.loop && raw > len) return len - 1e-3;
    return ((raw % len) + len) % len;
  };
  return { rowY: y0, ppb, beatAt };
}

function drawPlayhead(ctx, th, x, y1, y2, idle = false) {
  ctx.strokeStyle = th.playhead;
  ctx.lineWidth = idle ? 2 : 2.5;
  ctx.globalAlpha = idle ? 0.55 : 0.85;
  if (idle) ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(x, y1);
  ctx.lineTo(x, y2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  ctx.fillStyle = th.playhead;
  ctx.beginPath();
  ctx.moveTo(x - 6, y1 - 6);
  ctx.lineTo(x + 6, y1 - 6);
  ctx.lineTo(x, y1 + 2);
  ctx.closePath();
  ctx.fill();
}

function drawCountIn(ctx, th, width, height, n) {
  ctx.fillStyle = th.overlay;
  ctx.fillRect(width / 2 - 60, height / 2 - 40, 120, 80);
  ctx.fillStyle = th.active;
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(n), width / 2, height / 2 + 2);
  ctx.textBaseline = 'alphabetic';
}
