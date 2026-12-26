// Test helpers: synthesise audio for licks so pitch/score/transcribe can be tested offline.
import { midiToFreq } from '../js/core/theory.js';

export function renderLickAudio(lick, { sr = 48000, bpm = lick.bpm, leadIn = 0.3, noise = 0.005, detune = 0 } = {}) {
  const spb = 60 / bpm;
  const total = leadIn + lick.bars * 4 * spb + 0.5;
  const out = new Float32Array(Math.round(total * sr));
  for (const n of lick.notes) {
    if (n.tech === 'x') continue;
    const f = midiToFreq(n.midi + detune);
    const start = Math.round((leadIn + n.t * spb) * sr);
    const len = Math.round(n.d * spb * sr * 0.95);
    const amps = [0.4, 1, 0.5, 0.25];
    for (let i = 0; i < len && start + i < out.length; i++) {
      const t = i / sr;
      let s = 0;
      amps.forEach((a, k) => { s += a * Math.sin(2 * Math.PI * f * (k + 1) * t); });
      const env = Math.min(1, t / 0.004) * Math.exp(-t * 2) * Math.min(1, (len - i) / (0.01 * sr));
      out[start + i] += 0.25 * s * env;
    }
  }
  for (let i = 0; i < out.length; i++) out[i] += noise * (Math.random() * 2 - 1);
  return { samples: out, sr, leadIn };
}
