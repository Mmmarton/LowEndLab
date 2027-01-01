// Player widget: scrolling tab + transport (play/pause/stop, cursor, tempo, loop, sound,
// speed trainer) + fretboard. Every page that shows a lick uses one of these; only one
// plays at a time.
//
// The cursor is where playback (re)starts: pausing leaves it where you stopped, clicking
// or dragging the tab (or the position slider, or ←/→) moves it. ⛶ Focus shows the
// player full screen with big tab.

import { h, fitCanvas, segmented } from './dom.js';
import { engine } from '../audio/engine.js';
import { drawTab, pageLayout, rowHeight, THEMES } from '../render/tab.js';
import { drawFretboard } from '../render/fretboard.js';
import { settings, saveSettings, onSettings } from '../store/settings.js';
import { totalBeats, beatsPerBar, tuningOf } from '../core/lick.js';
import { addPractice } from '../store/stats.js';

const players = new Set();
export const activePlayer = () => [...players].find((p) => p.isPlaying()) || null;
/** The player currently shown in focus (full screen) mode, if any. */
export const focusedPlayer = () => [...players].find((p) => p.focus) || null;

export function currentTheme() {
  return THEMES[document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'];
}

export class Player {
  /**
   * opts: { trainer: true, pausable: true, seekable: true, onTick(beat), onStart(), onStop(), onLoop(k), forceSoundOff, emptyText }
   */
  constructor(opts = {}) {
    this.opts = { pausable: true, seekable: true, ...opts };
    this.lick = null;
    this.bpm = 90;
    this.loop = true;
    this.marks = null;
    this.markLoop = null;
    this.cursor = 0;
    this.paused = false;
    this.focus = false;
    this.trainer = { on: false, step: 4, every: 2, target: 140, count: 0 };
    this._raf = null;
    this._lastActive = '';
    this._hit = null;
    this.el = this._build();
    players.add(this);
    this._ro = new ResizeObserver(() => {
      const w = this.tabWrap.clientWidth, hgt = this.focus ? this.tabWrap.clientHeight : 0;
      if (w === this._roWidth && hgt === this._roHeight) return;
      this._roWidth = w;
      this._roHeight = hgt;
      requestAnimationFrame(() => !this.isPlaying() && this.redraw());
    });
    this._ro.observe(this.tabWrap);
    this._unsubSettings = onSettings((s, patch) => {
      if ('view' in patch || 'zoom' in patch || 'labels' in patch || 'theme' in patch) this.redraw();
      this._syncToggles();
    });
    this._onFs = () => {
      if (this.focus && document.fullscreenElement !== this.el) this.setFocus(false);
    };
    document.addEventListener('fullscreenchange', this._onFs);
  }

  /** Release everything (for short-lived players, e.g. campaign steps). */
  destroy() {
    this.stop();
    if (this.focus) this.setFocus(false);
    players.delete(this);
    this._ro.disconnect();
    this._unsubSettings();
    document.removeEventListener('fullscreenchange', this._onFs);
  }

  _build() {
    this.tabCanvas = h('canvas', { class: 'tab-canvas', title: 'Click to move the cursor · drag to scrub' });
    this.tabWrap = h('div', { class: 'tab-wrap' }, this.tabCanvas);
    if (this.opts.seekable) this._bindSeek();
    this.fbCanvas = h('canvas', { class: 'fb-canvas' });
    this.playBtn = h('button', { class: 'btn primary play', onclick: () => this.toggle(), title: 'Play / pause (Space)' }, '▶ Play');
    this.stopBtn = h('button', { class: 'btn stop', onclick: () => this.stop({ rewind: true }), title: 'Stop and go back to the start (Home)' }, '■');
    this.bpmInput = h('input', { type: 'range', min: 30, max: 240, value: 90, oninput: (e) => this.setBpm(Number(e.target.value)) });
    this.bpmLabel = h('span', { class: 'bpm-val' }, '90');
    this.loopBtn = h('button', { class: 'toggle', onclick: () => { this.loop = !this.loop; this._syncToggles(); }, title: 'Loop (L)' }, '⟲ Loop');
    this.bassBtn = h('button', { class: 'toggle', onclick: () => this._toggleSetting('bassOn'), title: 'Play-along sound (B)' }, '🔊 Sound');
    this.clickBtn = h('button', { class: 'toggle', onclick: () => this._toggleSetting('clickOn'), title: 'Metronome click (M)' }, '🥁 Click');
    this.countBtn = h('button', { class: 'toggle', onclick: () => this._toggleSetting('countIn'), title: 'One-bar count-in' }, '1-2-3-4');
    this.focusBtn = h('button', { class: 'toggle focus-btn', onclick: () => this.setFocus(!this.focus), title: 'Focus mode: full screen tab (F)' }, '⛶ Focus');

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

    this.posInput = h('input', { type: 'range', class: 'pos-range', min: 0, max: 4, step: 0.25, value: 0, oninput: (e) => this.seek(Number(e.target.value)), title: 'Playback position (← → move, Shift for a bar)' });
    this.posLabel = h('span', { class: 'pos-label muted small' }, 'Bar 1 · beat 1');
    this.focusTitle = h('div', { class: 'focus-title' });
    const parts = [
      h('div', { class: 'focus-bar' }, this.focusTitle, h('button', { class: 'btn small', onclick: () => this.setFocus(false), title: 'Exit focus mode (Esc)' }, '✕ Exit focus')),
      this.tabWrap,
      this.opts.seekable ? h('div', { class: 'seek-row' }, this.posLabel, this.posInput) : null,
      h('div', { class: 'transport' }, this.playBtn, this.stopBtn, this.loopBtn, tempo,
        h('div', { class: 'toggles' }, this.bassBtn, this.clickBtn, this.countBtn),
        h('div', { class: 'view-opts' }, h('span', { class: 'muted' }, 'View'), viewSeg, zoomSeg, this.focusBtn)),
    ].filter(Boolean);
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

  /** Click = move the cursor there; drag = scrub (scroll view: pull the tab like tape). */
  _bindSeek() {
    let drag = null;
    const local = (e) => {
      const r = this.tabCanvas.getBoundingClientRect();
      const s = this._scale || 1;
      return { x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s };
    };
    this.tabCanvas.addEventListener('pointerdown', (e) => {
      if (!this.lick || !this._hit || e.button !== 0) return;
      const p = local(e);
      drag = { x0: p.x, cursor0: this.isPlaying() ? this._localBeat() : this.cursor, moved: false, wasPlaying: this.isPlaying() };
      try { this.tabCanvas.setPointerCapture(e.pointerId); } catch { /* synthetic or already released */ }
    });
    this.tabCanvas.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const p = local(e);
      if (!drag.moved && Math.abs(p.x - drag.x0) < 5) return;
      if (!drag.moved) {
        drag.moved = true;
        if (drag.wasPlaying) this.pause();
      }
      const len = totalBeats(this.lick);
      const b = settings.view === 'page' ? this._hit.beatAt(p.x, p.y) : drag.cursor0 - (p.x - drag.x0) / this._hit.ppb;
      this.cursor = Math.max(0, Math.min(len - 0.25, b));
      this.redraw();
    });
    const end = (e) => {
      if (!drag) return;
      const d = drag;
      drag = null;
      if (!d.moved) {
        const p = local(e);
        this.seek(this._snap(this._hit.beatAt(p.x, p.y)));
      } else {
        this.cursor = this._snap(this.cursor);
        if (d.wasPlaying) this.play({ countIn: false });
        else this.redraw();
      }
    };
    this.tabCanvas.addEventListener('pointerup', end);
    this.tabCanvas.addEventListener('pointercancel', () => { drag = null; });
  }

  /** Snap to a nearby note start, otherwise to the 16th grid. */
  _snap(b) {
    if (b == null || !this.lick) return 0;
    const near = this.lick.notes.reduce((best, n) => (Math.abs(n.t - b) < Math.abs(best - b) ? n.t : best), Infinity);
    const len = totalBeats(this.lick);
    const v = Math.abs(near - b) <= 0.3 ? near : Math.round(b * 4) / 4;
    return Math.max(0, Math.min(len - 0.25, v));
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
    this.focusBtn.classList.toggle('on', this.focus);
    if (this.trainerBtn) this.trainerBtn.classList.toggle('on', this.trainer.on);
  }

  _syncPlayBtn() {
    const playing = this.isPlaying();
    const pausable = this.opts.pausable;
    this.playBtn.textContent = playing ? (pausable ? '⏸ Pause' : '■ Stop') : this.cursor > 0 && this.paused ? '▶ Resume' : '▶ Play';
    this.playBtn.classList.toggle('playing', playing);
    this.stopBtn.hidden = !pausable;
    this.stopBtn.disabled = !playing && this.cursor === 0;
  }

  setLick(lick, { keepTempo = false } = {}) {
    this.stop({ rewind: true });
    this.lick = lick;
    this.marks = null;
    this.cursor = 0;
    this.paused = false;
    if (!keepTempo && lick) this.setBpm(lick.bpm);
    if (this.trainer) this.trainer.target = Math.max(this.trainer.target, lick ? lick.bpm : 0);
    this._lastActive = '';
    if (lick) this.posInput.max = totalBeats(lick) - 0.25;
    this.focusTitle.textContent = lick ? `${lick.title} · ${lick.key.name}` : '';
    this._syncPlayBtn();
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

  /** Space: play/pause (or play/stop when the page doesn't allow pausing). */
  toggle() {
    if (!this.isPlaying()) this.play();
    else if (this.opts.pausable) this.pause();
    else this.stop();
  }

  play(extra = {}) {
    if (!this.lick) return;
    players.forEach((p) => p !== this && p.isPlaying() && p.stop());
    engine.bassOn = settings.bassOn && !this.opts.forceSoundOff && extra.sound !== false;
    engine.clickOn = settings.clickOn;
    engine.instrument = tuningOf(this.lick).instrument;
    if (!this.paused) this.trainer.count = 0;
    const len = totalBeats(this.lick);
    const startBeat = this.opts.seekable ? Math.min(this.cursor, len - 0.25) : 0;
    const countIn = extra.countIn === false ? 0 : settings.countIn || extra.countIn ? beatsPerBar(this.lick) : 0;
    engine.play(this.lick, {
      bpm: this.bpm,
      loop: extra.loop ?? this.loop,
      countIn,
      startBeat,
      owner: this,
      onLoop: (k) => this._onLoop(k),
      onEnd: () => this._stopped({ rewind: true }),
    });
    this.paused = false;
    this._syncPlayBtn();
    this._playStart = this._playStart || performance.now();
    this.opts.onStart?.();
    cancelAnimationFrame(this._raf);
    this._frame();
  }

  /** Stop but remember the position: the next play resumes from here. */
  pause() {
    if (!this.isPlaying()) return;
    const b = this._localBeat();
    engine.stop();
    this.cursor = b;
    this.paused = true;
    this._stopped({ rewind: false });
  }

  /** Stop; with rewind (default) the cursor goes back to the start. */
  stop({ rewind = true } = {}) {
    if (this.isPlaying()) engine.stop();
    this._stopped({ rewind });
  }

  /** Move the cursor; while playing, playback jumps there immediately. */
  seek(beat) {
    if (!this.lick || !this.opts.seekable) return;
    const len = totalBeats(this.lick);
    this.cursor = Math.max(0, Math.min(len - 0.25, beat || 0));
    if (this.isPlaying()) this.play({ countIn: false });
    else {
      this.paused = this.cursor > 0;
      this._syncPlayBtn();
      this.redraw();
    }
  }

  /** ←/→: move by beats (Shift: a bar). */
  nudge(beats) {
    if (!this.lick) return;
    const len = totalBeats(this.lick);
    const from = this.isPlaying() ? this._localBeat() : this.cursor;
    this.seek(((Math.round((from + beats) * 4) / 4) % len + len) % len);
  }

  _localBeat() {
    const b = engine.currentBeat();
    if (b == null || !this.lick) return this.cursor;
    if (b < engine.startBeat) return engine.startBeat; // still counting in
    return b % totalBeats(this.lick);
  }

  _stopped({ rewind = true } = {}) {
    if (this._playStart) {
      addPractice((performance.now() - this._playStart) / 1000);
      this._playStart = null;
    }
    cancelAnimationFrame(this._raf);
    this._raf = null;
    if (rewind) {
      this.cursor = 0;
      this.paused = false;
    }
    if (this.trainerStatus && rewind) this.trainerStatus.textContent = '';
    this._syncPlayBtn();
    this.redraw();
    this.opts.onStop?.({ paused: !rewind });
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

  /** Beat → indices of sounding notes and of the next attack (within one loop). */
  _activeNotes(beat) {
    if (!this.lick) return { active: [], next: [] };
    const notes = this.lick.notes;
    const len = totalBeats(this.lick);
    const live = beat != null;
    const b = live ? beat % len : this.cursor;
    const active = live ? notes.map((n, i) => (b >= n.t && b < n.t + n.d ? i : -1)).filter((i) => i >= 0) : [];
    let nextT = notes.find((n) => (live ? n.t > b + 1e-6 : n.t >= b - 1e-6))?.t;
    if (nextT == null && this.loop && notes.length) nextT = notes[0].t;
    const next = nextT == null ? [] : notes.map((n, i) => (Math.abs(n.t - nextT) < 1e-6 ? i : -1)).filter((i) => i >= 0);
    return { active, next };
  }

  /** Focus mode: player fills the screen (real fullscreen when the browser allows it). */
  setFocus(on) {
    if (on === this.focus) return;
    this.focus = on;
    this.el.classList.toggle('focus', on);
    document.body.classList.toggle('has-focus', on);
    if (on) this.el.requestFullscreen?.().catch(() => { /* CSS overlay still works */ });
    else if (document.fullscreenElement === this.el) document.exitFullscreen?.().catch(() => {});
    this._syncToggles();
    this._roWidth = null;
    requestAnimationFrame(() => this.redraw(this.isPlaying() ? engine.currentBeat() : null));
  }

  /**
   * Page view: keep the row being played in view. When playback moves to a new row,
   * that row goes to the top (so the next one shows underneath); looping back scrolls up.
   */
  _followRow(rowY, rowH, live) {
    const wrap = this.tabWrap;
    wrap.dataset.row = `${Math.round(rowY)}:${Math.round(rowH)}`; // for tests
    const view = wrap.clientHeight;
    if (!view || wrap.scrollHeight <= view + 2) { this._row = null; return; }
    const row = Math.round(rowY / Math.max(1, rowH));
    const visible = rowY >= wrap.scrollTop - 1 && rowY + rowH <= wrap.scrollTop + view + 1;
    if (row === this._row && visible) return;
    if (!live && visible) { this._row = row; return; } // idle: only scroll if the cursor is hidden
    this._row = row;
    const top = Math.max(0, Math.min(wrap.scrollHeight - view, rowY - 8));
    if (Math.abs(wrap.scrollTop - top) > 1) wrap.scrollTo({ top, behavior: live ? 'smooth' : 'auto' });
  }

  redraw(beat = null) {
    const width = this.tabWrap.clientWidth || 800;
    const lick = this.lick;
    const mode = settings.view;
    const playing = beat != null && this.isPlaying();
    const countIn = playing ? engine.countInNumber(beat) : 0;
    const liveBeat = playing && !countIn ? beat : null;
    // focus mode: draw the same tab scaled up to fill the screen
    let s = 1;
    if (this.focus && lick) {
      const availH = this.tabWrap.clientHeight || 400;
      s = mode === 'page' ? Math.max(1, Math.min(1.8, width / 760)) : Math.max(1, Math.min(2.2, availH / (rowHeight(lick) + 16), width / 560));
    }
    this._scale = s;
    const lw = width / s;
    let lh = 170;
    if (lick) lh = mode === 'page' ? pageLayout(lick, lw, settings.zoom).height : rowHeight(lick) + 16;
    let height = lh * s;
    if (this.focus && mode !== 'page') height = Math.max(height, this.tabWrap.clientHeight || height);
    const ctx = fitCanvas(this.tabCanvas, width, height);
    this.tabCanvas.style.width = width + 'px';
    ctx.scale(s, s);
    const theme = currentTheme();
    const hit = drawTab(ctx, lick, lw, height / s, {
      mode, zoom: settings.zoom, beat: liveBeat, cursor: lick && this.opts.seekable ? this.cursor : null, countIn,
      loop: this.loop, marks: this.marks, markLoop: this.markLoop, theme,
    });
    this._hit = hit;
    if (mode === 'page' && lick) this._followRow(hit.rowY * s, rowHeight(lick) * s, liveBeat != null);
    if (!lick) {
      ctx.fillStyle = theme.label;
      ctx.font = '15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(this.opts.emptyText || 'Nothing loaded yet – generate something!', lw / 2, lh / 2);
    }
    // position slider + label
    if (lick && this.opts.seekable) {
      const len = totalBeats(lick);
      const pos = liveBeat != null ? liveBeat % len : this.cursor;
      if (document.activeElement !== this.posInput) this.posInput.value = pos;
      const bpb = beatsPerBar(lick);
      const label = `Bar ${Math.floor(pos / bpb) + 1} · beat ${Math.floor(pos % bpb) + 1}${countIn ? ` · count-in ${countIn}` : ''}`;
      if (this.posLabel.textContent !== label) this.posLabel.textContent = label;
    }
    const { active, next } = this._activeNotes(liveBeat);
    const key = active.join(',') + '|' + next.join(',');
    if (key !== this._lastActive || beat == null || this._fbWidth !== width) {
      this._lastActive = key;
      this._fbWidth = width;
      const fbH = Math.max(110, Math.min(150, (lick ? tuningOf(lick).strings.length : 4) * 24 + 40));
      const fctx = fitCanvas(this.fbCanvas, width, fbH);
      this.fbCanvas.style.width = width + 'px';
      drawFretboard(fctx, width, fbH, { lick, active, next, theme, labels: settings.labels, highlightMidi: this.highlightMidi ?? null });
    }
  }
}
