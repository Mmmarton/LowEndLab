// Player widget: scrolling tab + transport (tempo, loop, sound, speed trainer) + fretboard.
// Every page that shows a lick uses one of these; only one plays at a time.

import { h, fitCanvas, segmented } from './dom.js';
import { engine } from '../audio/engine.js';
import { drawTab, pageLayout, rowHeight, THEMES } from '../render/tab.js';
import { drawFretboard } from '../render/fretboard.js';
import { settings, saveSettings, onSettings } from '../store/settings.js';
import { totalBeats, beatsPerBar } from '../core/lick.js';
import { addPractice } from '../store/stats.js';

const players = new Set();
export const activePlayer = () => [...players].find((p) => p.isPlaying()) || null;

export function currentTheme() {
  return THEMES[document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'];
}

export class Player {
  /**
   * opts: { trainer: true, onTick(beat), onStart(), onStop(), onLoop(k), forceSoundOff }
   */
  constructor(opts = {}) {
    this.opts = opts;
    this.lick = null;
    this.bpm = 90;
    this.loop = true;
    this.marks = null;
    this.markLoop = null;
    this.trainer = { on: false, step: 4, every: 2, target: 140, count: 0 };
    this._raf = null;
    this._lastActive = -2;
    this.el = this._build();
    players.add(this);
    this._ro = new ResizeObserver(() => {
      const w = this.tabWrap.clientWidth;
      if (w === this._roWidth) return;
      this._roWidth = w;
      requestAnimationFrame(() => !this.isPlaying() && this.redraw());
    });
    this._ro.observe(this.tabWrap);
    onSettings((s, patch) => {
      if ('view' in patch || 'zoom' in patch || 'labels' in patch || 'theme' in patch) this.redraw();
      this._syncToggles();
    });
  }

  _build() {
    this.tabCanvas = h('canvas', { class: 'tab-canvas' });
    this.tabWrap = h('div', { class: 'tab-wrap' }, this.tabCanvas);
    this.fbCanvas = h('canvas', { class: 'fb-canvas' });
    this.playBtn = h('button', { class: 'btn primary play', onclick: () => this.toggle(), title: 'Play / stop (Space)' }, '▶ Play');
    this.bpmInput = h('input', { type: 'range', min: 30, max: 240, value: 90, oninput: (e) => this.setBpm(Number(e.target.value)) });
    this.bpmLabel = h('span', { class: 'bpm-val' }, '90');
    this.loopBtn = h('button', { class: 'toggle', onclick: () => { this.loop = !this.loop; this._syncToggles(); }, title: 'Loop (L)' }, '⟲ Loop');
    this.bassBtn = h('button', { class: 'toggle', onclick: () => this._toggleSetting('bassOn'), title: 'Play-along bass sound (B)' }, '🔊 Bass');
    this.clickBtn = h('button', { class: 'toggle', onclick: () => this._toggleSetting('clickOn'), title: 'Metronome click (M)' }, '🥁 Click');
    this.countBtn = h('button', { class: 'toggle', onclick: () => this._toggleSetting('countIn'), title: 'One-bar count-in' }, '1-2-3-4');

    const pct = (p) => h('button', { class: 'chip', onclick: () => this.lick && this.setBpm(Math.round(this.lick.bpm * p)) }, `${Math.round(p * 100)}%`);
    const tempo = h('div', { class: 'tempo' },
      h('button', { class: 'chip', onclick: () => this.setBpm(this.bpm - 5), title: 'Slower (−)' }, '−'),
      this.bpmInput,
      h('button', { class: 'chip', onclick: () => this.setBpm(this.bpm + 5), title: 'Faster (+)' }, '+'),
      h('span', { class: 'bpm' }, this.bpmLabel, ' BPM'),
      pct(0.5), pct(0.75), pct(1),
    );

    const viewSeg = segmented([{ value: 'scroll', label: 'Scroll' }, { value: 'page', label: 'Page' }], settings.view, (v) => saveSettings({ view: v }));
    const zoomSeg = segmented([{ value: 0.8, label: 'S' }, { value: 1, label: 'M' }, { value: 1.3, label: 'L' }], settings.zoom, (v) => saveSettings({ zoom: Number(v) }));

    const parts = [
      this.tabWrap,
      h('div', { class: 'transport' }, this.playBtn, this.loopBtn, tempo,
        h('div', { class: 'toggles' }, this.bassBtn, this.clickBtn, this.countBtn),
        h('div', { class: 'view-opts' }, h('span', { class: 'muted' }, 'View'), viewSeg, zoomSeg)),
    ];
    if (this.opts.trainer !== false) parts.push(this._buildTrainer());
    parts.push(h('div', { class: 'fb-wrap' }, this.fbCanvas));
    const root = h('div', { class: 'player' }, parts);
    this._syncToggles();
    return root;
  }

  _buildTrainer() {
    const t = this.trainer;
    const num = (field, min, max, w = '3.4em') => h('input', { type: 'number', min, max, value: t[field], style: { width: w }, onchange: (e) => { t[field] = Number(e.target.value); } });
    this.trainerBtn = h('button', { class: 'toggle', onclick: () => { t.on = !t.on; t.count = 0; if (t.on) this.loop = true; this._syncToggles(); } }, '⚡ Speed trainer');
    this.trainerStatus = h('span', { class: 'muted trainer-status' });
    return h('div', { class: 'trainer' }, this.trainerBtn,
      h('label', {}, '+', num('step', 1, 20), ' BPM every '), num('every', 1, 16), h('label', {}, ' loops, up to '), num('target', 40, 260, '4.2em'), h('span', {}, ' BPM'),
      this.trainerStatus);
  }

  _toggleSetting(k) {
    saveSettings({ [k]: !settings[k] });
    engine.bassOn = settings.bassOn && !this.opts.forceSoundOff;
    engine.clickOn = settings.clickOn;
  }

  _syncToggles() {
    this.loopBtn.classList.toggle('on', this.loop);
    this.bassBtn.classList.toggle('on', settings.bassOn);
    this.clickBtn.classList.toggle('on', settings.clickOn);
    this.countBtn.classList.toggle('on', settings.countIn);
    if (this.trainerBtn) this.trainerBtn.classList.toggle('on', this.trainer.on);
  }

  setLick(lick, { keepTempo = false } = {}) {
    this.stop();
    this.lick = lick;
    this.marks = null;
    if (!keepTempo && lick) this.setBpm(lick.bpm);
    if (this.trainer) this.trainer.target = Math.max(this.trainer.target, lick ? lick.bpm : 0);
    this._lastActive = -2;
    this.redraw();
  }

  setBpm(bpm) {
    this.bpm = Math.max(30, Math.min(260, Math.round(bpm)));
    this.bpmInput.value = this.bpm;
    this.bpmLabel.textContent = this.bpm;
    if (this.isPlaying()) engine.setBpm(this.bpm);
  }

  setMarks(marks, loopK = null) {
    this.marks = marks;
    this.markLoop = loopK;
    if (!this.isPlaying()) this.redraw();
  }

  isPlaying() {
    return engine.playing && engine.owner === this;
  }

  toggle() {
    this.isPlaying() ? this.stop() : this.play();
  }

  play(extra = {}) {
    if (!this.lick) return;
    players.forEach((p) => p !== this && p.isPlaying() && p.stop());
    engine.bassOn = settings.bassOn && !this.opts.forceSoundOff && extra.sound !== false;
    engine.clickOn = settings.clickOn;
    this.trainer.count = 0;
    engine.play(this.lick, {
      bpm: this.bpm,
      loop: extra.loop ?? this.loop,
      countIn: settings.countIn || extra.countIn ? beatsPerBar(this.lick) : 0,
      owner: this,
      onLoop: (k) => this._onLoop(k),
      onEnd: () => this._stopped(),
    });
    this.playBtn.textContent = '■ Stop';
    this.playBtn.classList.add('playing');
    this._playStart = performance.now();
    this.opts.onStart?.();
    this._frame();
  }

  stop() {
    if (this.isPlaying()) engine.stop();
    this._stopped();
  }

  _stopped() {
    if (this._playStart) addPractice((performance.now() - this._playStart) / 1000);
    this._playStart = null;
    cancelAnimationFrame(this._raf);
    this._raf = null;
    this.playBtn.textContent = '▶ Play';
    this.playBtn.classList.remove('playing');
    if (this.trainerStatus) this.trainerStatus.textContent = '';
    this.redraw();
    this.opts.onStop?.();
  }

  _onLoop(k) {
    const t = this.trainer;
    if (t.on) {
      t.count++;
      if (t.count % t.every === 0 && this.bpm < t.target) this.setBpm(Math.min(t.target, this.bpm + t.step));
      this.trainerStatus.textContent = `loop ${t.count} · ${this.bpm} BPM${this.bpm >= t.target ? ' · target reached! 🎉' : ''}`;
    }
    this.opts.onLoop?.(k);
  }

  _frame() {
    if (!this.isPlaying()) return;
    const beat = engine.currentBeat();
    this.redraw(beat);
    this.opts.onTick?.(beat);
    this._raf = requestAnimationFrame(() => this._frame());
  }

  /** Current beat → index of sounding note and the next one (within one loop). */
  _activeNotes(beat) {
    if (beat == null || !this.lick) return { active: -1, next: this.lick ? 0 : -1 };
    const len = totalBeats(this.lick);
    const b = beat < 0 ? -1 : beat % len;
    const notes = this.lick.notes;
    let active = -1, next = -1;
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i];
      if (b >= n.t && b < n.t + n.d) active = i;
      if (n.t > b + 1e-6) { next = i; break; }
    }
    if (next < 0 && this.loop) next = 0;
    return { active, next };
  }

  redraw(beat = null) {
    const width = this.tabWrap.clientWidth || 800;
    const lick = this.lick;
    const mode = settings.view;
    let height = 170;
    if (lick) height = mode === 'page' ? pageLayout(lick, width, settings.zoom).height : rowHeight(lick) + 16;
    const ctx = fitCanvas(this.tabCanvas, width, height);
    this.tabCanvas.style.width = width + 'px';
    const theme = currentTheme();
    const rowY = drawTab(ctx, lick, width, height, {
      mode, zoom: settings.zoom, beat, loop: this.loop, marks: this.marks, markLoop: this.markLoop, theme,
    });
    if (mode === 'page' && beat != null && beat >= 0) {
      const wrap = this.tabWrap;
      const rh = lick ? rowHeight(lick) : 0;
      if (rowY < wrap.scrollTop || rowY + rh > wrap.scrollTop + wrap.clientHeight) wrap.scrollTo({ top: rowY - 8, behavior: 'smooth' });
    }
    if (!lick) {
      ctx.fillStyle = theme.label;
      ctx.font = '15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(this.opts.emptyText || 'Nothing loaded yet – generate something!', width / 2, height / 2);
    }
    const { active, next } = this._activeNotes(beat);
    if (active !== this._lastActive || beat == null || this._fbWidth !== width) {
      this._lastActive = active;
      this._fbWidth = width;
      const fctx = fitCanvas(this.fbCanvas, width, 130);
      this.fbCanvas.style.width = width + 'px';
      drawFretboard(fctx, width, 130, { lick, active, next, theme, labels: settings.labels, highlightMidi: this.highlightMidi ?? null });
    }
  }
}
