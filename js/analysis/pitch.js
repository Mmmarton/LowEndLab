// Monophonic pitch detection using the YIN algorithm. Default range is bass
// (≈30–420 Hz); pass INSTRUMENTS.guitar.pitch for guitar (≈70–1400 Hz).
// The signal is downsampled first (×4 for bass, ×2 for guitar) so the cost stays
// tiny on any machine while high notes keep enough samples per period.

import { freqToMidi } from '../core/theory.js';

export function rms(buf) {
  let s = 0;
  for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
  return Math.sqrt(s / buf.length);
}

function downsample(buf, factor) {
  const n = Math.floor(buf.length / factor);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < factor; j++) s += buf[i * factor + j];
    out[i] = s / factor;
  }
  return out;
}

/**
 * @returns {{ freq, midi, clarity, rms } | null}  null for silence / no clear pitch
 */
export function detectPitch(buf, sampleRate, { minFreq = 32, maxFreq = 420, threshold = 0.15, gate = 0.008 } = {}) {
  const level = rms(buf);
  if (level < gate) return null;
  // keep ≥ ~16 samples per period of the highest note we look for
  let factor = sampleRate >= 32000 ? 4 : sampleRate >= 16000 ? 2 : 1;
  while (factor > 1 && sampleRate / factor / maxFreq < 16) factor /= 2;
  const x = factor > 1 ? downsample(buf, factor) : buf;
  const sr = sampleRate / factor;
  const maxLag = Math.min(Math.floor(sr / minFreq), Math.floor(x.length / 2));
  const minLag = Math.max(2, Math.floor(sr / maxFreq));
  const W = x.length - maxLag;
  const d = new Float32Array(maxLag + 1);
  for (let tau = 1; tau <= maxLag; tau++) {
    let s = 0;
    for (let j = 0; j < W; j++) {
      const diff = x[j] - x[j + tau];
      s += diff * diff;
    }
    d[tau] = s;
  }
  // cumulative mean normalised difference
  const c = new Float32Array(maxLag + 1);
  c[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= maxLag; tau++) {
    running += d[tau];
    c[tau] = running ? (d[tau] * tau) / running : 1;
  }
  let tau = -1;
  for (let t = minLag; t <= maxLag; t++) {
    if (c[t] < threshold) {
      while (t + 1 <= maxLag && c[t + 1] < c[t]) t++;
      tau = t;
      break;
    }
  }
  if (tau < 0) {
    let best = minLag;
    for (let t = minLag; t <= maxLag; t++) if (c[t] < c[best]) best = t;
    if (c[best] > 0.35) return null;
    tau = best;
  }
  // a dip at tau/2 or tau/3 means the real pitch is above the bass range (we found a subharmonic)
  for (const k of [2, 3]) {
    const sub = Math.round(tau / k);
    if (sub >= 2 && c[sub] < threshold * 0.7) return null;
  }
  // parabolic interpolation for sub-sample accuracy
  let t0 = tau;
  if (tau > 1 && tau < maxLag) {
    const a = c[tau - 1], b = c[tau], cc = c[tau + 1];
    const denom = a - 2 * b + cc;
    if (denom) t0 = tau + (a - cc) / (2 * denom);
  }
  const freq = sr / t0;
  if (freq < minFreq || freq > maxFreq) return null;
  return { freq, midi: freqToMidi(freq), clarity: 1 - c[tau], rms: level };
}

/**
 * Analyse a whole recording (Float32Array) into frames every `hop` seconds.
 * frames: [{ time, midi|null, clarity, rms }]
 */
export function analyzeBuffer(samples, sampleRate, { win = 4096, hopSec = 0.02, ...opts } = {}) {
  const frames = [];
  const hop = Math.max(1, Math.round(hopSec * sampleRate));
  const size = sampleRate < 32000 ? Math.round(win / 2) : win;
  for (let start = 0; start + size <= samples.length; start += hop) {
    const buf = samples.subarray(start, start + size);
    const p = detectPitch(buf, sampleRate, opts);
    const mid = start + size / 2;
    const env = rms(samples.subarray(Math.max(0, mid - 512), mid + 512)); // short-window level for onsets
    frames.push({ time: mid / sampleRate, midi: p ? p.midi : null, clarity: p ? p.clarity : 0, rms: p ? p.rms : rms(buf), env });
  }
  return frames;
}
