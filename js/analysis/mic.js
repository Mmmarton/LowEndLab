// Microphone input → pitch frames every 20 ms, on the same AudioContext clock as playback.

import { engine } from '../audio/engine.js';
import { detectPitch, rms } from './pitch.js';

export class Mic {
  constructor() {
    this.stream = null;
    this.listeners = new Set();
    this.timer = null;
    this.lastFrame = null;
    this.range = {}; // { minFreq, maxFreq } – set from the instrument (see main.js)
  }

  get active() {
    return !!this.stream;
  }

  async start() {
    if (this.stream) return;
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Microphone not available in this browser (open the app via http://localhost).');
    const ctx = engine.ensure();
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    this.source = ctx.createMediaStreamSource(this.stream);
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = ctx.sampleRate < 32000 ? 2048 : 4096;
    this.source.connect(this.analyser);
    this.buf = new Float32Array(this.analyser.fftSize);
    this.timer = setInterval(() => this._poll(), 20);
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.source?.disconnect();
    this.stream = null;
    this.lastFrame = null;
  }

  _poll() {
    const ctx = engine.ctx;
    this.analyser.getFloatTimeDomainData(this.buf);
    const sr = ctx.sampleRate;
    const p = detectPitch(this.buf, sr, this.range);
    const recent = this.buf.subarray(this.buf.length - 1024);
    const frame = {
      time: ctx.currentTime - this.buf.length / 2 / sr, // centre of the analysis window
      midi: p ? p.midi : null,
      clarity: p ? p.clarity : 0,
      rms: p ? p.rms : rms(this.buf),
      recentRms: rms(recent), // short window for onset detection
      recentTime: ctx.currentTime - 512 / sr,
    };
    // short-window level aligned with the frame centre (for onset / re-attack detection)
    this.levels = (this.levels || []).concat([{ t: frame.recentTime, v: frame.recentRms }]).slice(-12);
    frame.env = this.levels.reduce((best, l) => (Math.abs(l.t - frame.time) < Math.abs(best.t - frame.time) ? l : best)).v;
    this.lastFrame = frame;
    this.listeners.forEach((fn) => fn(frame));
  }

  onFrame(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}

export const mic = new Mic();
