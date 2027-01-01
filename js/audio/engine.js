// Audio engine: look-ahead scheduler, tiny synth bass/guitar and metronome (pure WebAudio).
//
// Timeline is in *beats*. Loop k of the lick occupies [k*len, (k+1)*len).
// Playback may start anywhere (startBeat, for pause/resume and seeking); the
// count-in occupies the bar before it: [startBeat - countIn, startBeat).
// currentBeat() maps the audio clock to beats so visuals stay locked to what you hear.

import { midiToFreq } from '../core/theory.js';
import { totalBeats, beatsPerBar } from '../core/lick.js';

const LOOKAHEAD = 0.12; // seconds of audio scheduled ahead
const TICK_MS = 25;

/** Swing maps straight beat positions to swung ones (offbeat 8ths delayed toward a triplet). */
export function swingBeat(b, swing) {
  if (!swing) return b;
  const base = Math.floor(b), f = b - base;
  const s = 0.5 + swing / 6;
  return base + (f < 0.5 ? f * (s / 0.5) : s + (f - 0.5) * ((1 - s) / 0.5));
}
export function unswingBeat(b, swing) {
  if (!swing) return b;
  const base = Math.floor(b), f = b - base;
  const s = 0.5 + swing / 6;
  return base + (f < s ? f * (0.5 / s) : 0.5 + (f - s) * (0.5 / (1 - s)));
}

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.bassOn = true; // play-along sound (bass or guitar)
    this.instrument = 'bass';
    this.startBeat = 0;
    this.countIn = 4;
    this.clickOn = true;
    this.volume = 0.8;
    this.playing = false;
    this.owner = null;
    this._timer = null;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC({ latencyHint: 'interactive' });
      this.comp = this.ctx.createDynamicsCompressor();
      this.comp.threshold.value = -14;
      this.comp.ratio.value = 4;
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.comp).connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }

  /**
   * Start playback.
   * opts: { bpm, loop, countIn (beats), startBeat, owner, onLoop(k), onEnd() }
   */
  play(lick, opts = {}) {
    this.stop();
    const ctx = this.ensure();
    this.lick = lick;
    this.bpm = opts.bpm || lick.bpm;
    this.loop = !!opts.loop;
    this.countIn = opts.countIn ?? beatsPerBar(lick);
    this.onLoop = opts.onLoop || null;
    this.onEnd = opts.onEnd || null;
    this.owner = opts.owner || null;
    this.len = totalBeats(lick);
    this.startBeat = Math.max(0, Math.min(this.len - 1e-6, opts.startBeat || 0));
    this.anchorTime = ctx.currentTime + 0.08;
    this.anchorBeat = this.startBeat - this.countIn;
    this.scheduledUntil = this.anchorBeat;
    this.lastLoop = 0;
    this.playing = true;
    this._voices = [];
    this._tick();
    this._timer = setInterval(() => this._tick(), TICK_MS);
  }

  stop() {
    if (this._timer) clearInterval(this._timer);
    this._timer = null;
    if (this.playing && this.ctx) {
      const t = this.ctx.currentTime;
      for (const v of this._voices || []) {
        try {
          v.gain.gain.cancelScheduledValues(t);
          v.gain.gain.setTargetAtTime(0, t, 0.015);
          v.stop(t + 0.1);
        } catch { /* already stopped */ }
      }
    }
    this._voices = [];
    const wasPlaying = this.playing;
    this.playing = false;
    this.owner = null;
    return wasPlaying;
  }

  beatToTime(b) {
    return this.anchorTime + (b - this.anchorBeat) * 60 / this.bpm;
  }

  /** Count-in beat number (1..countIn) while counting in, else 0. */
  countInNumber(beat = this.currentBeat()) {
    if (beat == null || !this.countIn || beat >= this.startBeat) return 0;
    return Math.max(1, Math.min(this.countIn, Math.floor(beat - (this.startBeat - this.countIn)) + 1));
  }

  /** Straight (un-swung) beat position matching what is being heard right now. */
  currentBeat() {
    if (!this.playing) return null;
    return this.timeToBeat(this.ctx.currentTime);
  }

  /** Audio-clock time → straight beat position on the current timeline. */
  timeToBeat(time) {
    const raw = this.anchorBeat + (time - this.anchorTime) * this.bpm / 60;
    if (raw < 0 || !this.lick) return raw;
    const k = Math.floor(raw / this.len);
    return k * this.len + unswingBeat(raw - k * this.len, this.lick.swing || 0);
  }

  setBpm(bpm) {
    if (this.playing) {
      const now = this.ctx.currentTime;
      this.anchorBeat = this.anchorBeat + (now - this.anchorTime) * this.bpm / 60;
      this.anchorTime = now;
    }
    this.bpm = bpm;
  }

  _tick() {
    if (!this.playing) return;
    const ctx = this.ctx;
    const horizon = this.anchorBeat + (ctx.currentTime + LOOKAHEAD - this.anchorTime) * this.bpm / 60;
    const from = this.scheduledUntil;
    const to = this.loop ? horizon : Math.min(horizon, this.len);
    if (to > from) {
      this._scheduleRange(from, to);
      this.scheduledUntil = to;
    }
    const now = this.anchorBeat + (ctx.currentTime - this.anchorTime) * this.bpm / 60;
    if (this.loop && now >= 0) {
      const k = Math.floor(now / this.len);
      if (k > this.lastLoop) {
        this.lastLoop = k;
        this.onLoop?.(k);
      }
    }
    if (!this.loop && now >= this.len + 0.05) {
      const cb = this.onEnd;
      this.stop();
      cb?.();
    }
  }

  _scheduleRange(from, to) {
    const lick = this.lick;
    const swing = lick.swing || 0;
    const bpb = beatsPerBar(lick);
    // metronome / count-in clicks
    const ciStart = this.startBeat - this.countIn;
    for (let b = Math.ceil(from - 1e-9); b < to; b++) {
      const counting = b < this.startBeat - 1e-9;
      if (counting || this.clickOn) {
        const inBar = counting ? Math.round(b - ciStart) % bpb : ((b % bpb) + bpb) % bpb;
        this._click(this.beatToTime(b), inBar === 0, counting);
      }
    }
    if (!this.bassOn) return;
    const kStart = Math.max(0, Math.floor(from / this.len));
    const kEnd = Math.floor((to - 1e-9) / this.len);
    for (let k = kStart; k <= kEnd; k++) {
      const offset = k * this.len;
      lick.notes.forEach((n, i) => {
        const t = offset + n.t;
        if (t >= from && t < to && t >= this.startBeat - 1e-9) {
          // strummed chords: each string a few ms after the last
          const start = this.beatToTime(offset + swingBeat(n.t, swing)) + (n.roll || 0) * 0.012;
          const end = this.beatToTime(offset + swingBeat(n.t + n.d, swing));
          const prev = lick.notes[i - 1];
          this.playNote(start, n.midi, Math.max(0.05, end - start), { tech: n.tech, fromMidi: prev?.midi, bend: n.bend });
        }
      });
    }
  }

  /** Synth voice: saw + sine (bass) or saw + square (guitar) through a plucked low-pass filter. */
  playNote(time, midi, dur, { tech = null, fromMidi = null, bend = 2 } = {}) {
    const ctx = this.ensure();
    const guitar = this.instrument === 'guitar';
    const f = midiToFreq(midi);
    const out = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 2;
    const saw = ctx.createOscillator();
    saw.type = 'sawtooth';
    const sub = ctx.createOscillator();
    sub.type = guitar ? 'square' : 'sine';
    if (guitar) sub.detune.value = 6;
    const sawGain = ctx.createGain();
    sawGain.gain.value = guitar ? 0.5 : 0.35;
    saw.connect(sawGain).connect(filter);
    sub.connect(filter);
    filter.connect(out).connect(this.master);

    const ghost = tech === 'x';
    const legato = tech === 'h' || tech === 'p';
    const slide = (tech === '/' || tech === '\\') && fromMidi != null;
    for (const o of [saw, sub]) {
      if (slide) {
        o.frequency.setValueAtTime(midiToFreq(fromMidi), time);
        o.frequency.exponentialRampToValueAtTime(f, time + Math.min(0.09, dur * 0.5));
      } else if (tech === 'b') {
        // bend: start on the fretted pitch, push up to the target and hold
        o.frequency.setValueAtTime(f, time);
        o.frequency.setValueAtTime(f, time + Math.min(0.06, dur * 0.2));
        o.frequency.exponentialRampToValueAtTime(midiToFreq(midi + (bend || 2)), time + Math.min(0.22, dur * 0.6));
      } else o.frequency.setValueAtTime(f, time);
    }
    const peak = (ghost ? 0.22 : legato ? 0.45 : 0.6) * (guitar ? 0.55 : 1);
    const len = ghost ? 0.06 : dur;
    filter.frequency.setValueAtTime(ghost ? (guitar ? 900 : 260) : guitar ? Math.min(9000, 1800 + f * 6) : legato ? f * 4 : 200 + f * 14, time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, f * (guitar ? 3.5 : 2.2)), time + (ghost ? 0.04 : guitar ? 0.5 : 0.25));
    out.gain.setValueAtTime(0, time);
    out.gain.linearRampToValueAtTime(peak, time + (legato ? 0.012 : 0.004));
    out.gain.setTargetAtTime(peak * (guitar ? 0.35 : 0.55), time + 0.02, guitar ? 0.35 : 0.2);
    const rel = time + Math.max(0.04, len - 0.03);
    out.gain.setTargetAtTime(0, rel, 0.025);
    const stopAt = rel + 0.2;
    saw.start(time);
    sub.start(time);
    saw.stop(stopAt);
    sub.stop(stopAt);
    const voice = { gain: out, stop: (t) => { saw.stop(t); sub.stop(t); } };
    this._voices.push(voice);
    saw.onended = () => {
      const i = this._voices.indexOf(voice);
      if (i >= 0) this._voices.splice(i, 1);
      out.disconnect();
    };
  }

  _click(time, accent, countIn) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'square';
    o.frequency.value = countIn ? (accent ? 1760 : 1320) : accent ? 1500 : 1000;
    g.gain.setValueAtTime(0, time);
    g.gain.linearRampToValueAtTime(accent ? 0.18 : 0.11, time + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.04);
    o.connect(g).connect(this.master);
    o.start(time);
    o.stop(time + 0.05);
  }

  /** Preview a single note (e.g. clicking the fretboard). */
  previewNote(midi, dur = 0.5) {
    this.ensure();
    if (!this._voices) this._voices = [];
    this.playNote(this.ctx.currentTime + 0.01, midi, dur);
  }
}

export const engine = new AudioEngine();
