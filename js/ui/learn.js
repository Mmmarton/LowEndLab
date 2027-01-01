// Learn page: the guided campaign. A path of units and lessons per instrument,
// XP, levels, stars, streak, daily goal and badges. Lessons mix short explanations,
// quizzes and play-alongs (scored with the mic when it is on, self-checked otherwise).
// Nothing is ever locked and there are no lives – any lesson, any time.

import { h, toast, fitCanvas, segmented } from './dom.js';
import { Player, currentTheme } from './player.js';
import { micPanel } from './micpanel.js';
import { mic } from '../analysis/mic.js';
import { scoreTake } from '../analysis/scoring.js';
import { engine } from '../audio/engine.js';
import { drawFretboard } from '../render/fretboard.js';
import { settings, saveSettings, onSettings } from '../store/settings.js';
import { TUNINGS, INSTRUMENTS, instrumentOf } from '../core/theory.js';
import { totalBeats, levelName, cloneLick } from '../core/lick.js';
import { createRng, newSeed } from '../core/rng.js';
import { courseFor, nextLesson, expandSteps, flatLessons } from '../campaign/course.js';
import { makeQuiz } from '../campaign/quiz.js';
import {
  getProgress, onProgress, recordResult, levelInfo, todayXp, streak, BADGES, starsFor, markSeen, setDailyGoal,
} from '../campaign/progress.js';
import { TakeTracker } from '../campaign/verify.js';
import { currentProfile } from '../store/profiles.js';
import { addToLibrary } from '../store/library.js';
import { sendToPractice } from './lickview.js';

const XP = { learn: 5, quizFirst: 6, quizRetry: 2, playBase: 8, finish: 10 };

/** "**bold** text" → nodes */
function rich(text) {
  return text.split(/(\*\*[^*]+\*\*)/).map((part) => (part.startsWith('**') ? h('b', {}, part.slice(2, -2)) : part));
}

function starsText(n, max = 3) {
  return '★'.repeat(n) + '☆'.repeat(Math.max(0, max - n));
}

export function initLearn(root) {
  const state = { runner: null };
  const view = h('div', { class: 'learn' });
  root.append(view);

  const tuning = () => TUNINGS[settings.tuning] || TUNINGS.bass4;
  const instrument = () => instrumentOf(settings.tuning);

  // ---------------------------------------------------------------- path view

  function renderPath() {
    if (state.runner) return;
    const p = getProgress();
    const inst = instrument();
    const units = courseFor(inst);
    const lv = levelInfo(p.xp);
    const next = nextLesson(inst, p);
    const today = todayXp(p);
    const st = streak(p);
    const prof = currentProfile();
    const doneCount = flatLessons(inst).filter(({ lesson }) => p.lessons[lesson.id]?.done).length;
    const total = flatLessons(inst).length;

    const hud = h('div', { class: 'card hud' },
      h('div', { class: 'hud-who' },
        h('span', { class: 'avatar big' }, prof.avatar),
        h('div', {},
          h('div', { class: 'hud-name' }, prof.name),
          h('div', { class: 'muted small' }, `Level ${lv.level} · ${lv.title}`),
          h('div', { class: 'xpbar', title: `${lv.into} / ${lv.need} XP to level ${lv.level + 1}` }, h('div', { class: 'xpfill', style: { width: `${(lv.into / lv.need) * 100}%` } })),
          h('div', { class: 'muted small' }, `${p.xp} XP total · ${lv.need - lv.into} to next level`))),
      h('div', { class: 'hud-stats' },
        stat('🔥', st, st === 1 ? 'day streak' : 'days streak'),
        stat('🎯', `${Math.min(today, p.dailyGoal)}/${p.dailyGoal}`, 'XP today', today >= p.dailyGoal),
        stat('📈', `${doneCount}/${total}`, 'lessons'),
        stat('🏅', Object.keys(p.badges).length, 'badges', false, () => showBadges())),
      h('div', { class: 'hud-actions' },
        next ? h('button', { class: 'btn primary big', onclick: () => startLesson(next.lesson, next.unit) }, `▶ ${doneCount ? 'Continue' : 'Start'}: ${next.lesson.title}`) : h('div', { class: 'muted' }, '🎉 Course complete! Replay anything to keep sharp.'),
        h('button', { class: 'btn', onclick: startPractice, title: 'A quick mixed review of lessons you have done' }, '🔁 Practice round'),
        h('button', { class: 'btn small', onclick: showWelcome }, '❔ How it works')));

    const path = units.map((unit, ui) => {
      const unitDone = unit.lessons.every((l) => p.lessons[l.id]?.done);
      const unitStars = unit.lessons.reduce((s, l) => s + (p.lessons[l.id]?.stars || 0), 0);
      return h('section', { class: 'unit' + (unitDone ? ' done' : ''), id: `unit-${unit.id}` },
        h('div', { class: 'unit-head' },
          h('span', { class: 'unit-icon' }, unit.icon),
          h('div', {},
            h('h3', {}, `Unit ${ui + 1}: ${unit.title} `, unitDone ? h('span', { title: 'Unit complete' }, '👑') : null),
            h('div', { class: 'muted small' }, unit.blurb)),
          h('span', { class: `level-chip lv-${unit.level}` }, levelName(unit.level)),
          h('span', { class: 'muted small unit-stars' }, `${unitStars}/${unit.lessons.length * 3} ★`)),
        h('div', { class: 'nodes' }, unit.lessons.map((lesson, li) => {
          const ls = p.lessons[lesson.id];
          const isNext = next?.lesson.id === lesson.id;
          return h('button', {
            class: `node${ls?.done ? ' done' : ''}${isNext ? ' next' : ''}${lesson.kind === 'challenge' ? ' challenge' : ''}`,
            style: `--off: ${Math.round(Math.sin(li * 1.1) * 70)}px`,
            onclick: () => startLesson(lesson, unit),
            title: `${lesson.title}${ls ? ` · best ${ls.stars}★` : ''}`,
          },
          h('span', { class: 'node-icon' }, lesson.icon),
          h('span', { class: 'node-title' }, lesson.title),
          h('span', { class: 'node-stars' }, ls ? starsText(ls.stars) : isNext ? 'START' : ''));
        })));
    });

    view.replaceChildren(
      h('div', { class: 'learn-top' },
        h('h2', {}, `${INSTRUMENTS[inst].name} course`),
        h('span', { class: 'muted small' }, 'Every lesson is always open – replay anything, any time. No lives, no waiting.')),
      hud, ...path);
  }

  function stat(icon, value, label, good = false, onclick = null) {
    return h(onclick ? 'button' : 'div', { class: 'hud-stat' + (good ? ' good' : ''), onclick }, h('span', { class: 'hud-ic' }, icon), h('b', {}, String(value)), h('small', {}, label));
  }

  function showWelcome() {
    if (document.querySelector('dialog.welcome')) return;
    const p = getProgress();
    const dlg = h('dialog', { class: 'settings welcome' },
      h('h2', {}, '👋 Welcome to the campaign'),
      h('p', {}, 'A guided path from your very first note to advanced grooves. Here is how it works:'),
      h('ul', {},
        h('li', {}, rich('**Lessons** mix short explanations, quick quizzes and play-alongs. Each takes a few minutes.')),
        h('li', {}, rich('**Play-alongs** are most of every lesson. Press 👂 **Listen**, then 🎯 **Play along**: the lick loops and the **mic checks every pass** – right notes, in time. Pass it a couple of times cleanly to move on. As many tries as you like.')),
        h('li', {}, rich('You need a **microphone** (a laptop mic is fine). Headphones help, but the guide sound is off while you play anyway.')),
        h('li', {}, rich('**XP & levels**: everything you do earns XP. Keep a **streak** by practising every day and hit your **daily goal**.')),
        h('li', {}, rich('**Nothing is locked** and there are **no lives**. Wrong answers just show you the explanation. Replay any lesson whenever you like.')),
        h('li', {}, rich('**Challenges** end each unit: the same groove at three tempos.'))),
      h('div', { class: 'opt' }, h('label', {}, 'Instrument'),
        segmented(Object.values(INSTRUMENTS).map((i) => ({ value: i.id, label: i.name })), instrument(), (v) => switchInstrument(v))),
      h('div', { class: 'opt' }, h('label', {}, 'Daily goal'),
        segmented([{ value: 20, label: 'Casual · 20 XP' }, { value: 30, label: 'Regular · 30 XP' }, { value: 60, label: 'Serious · 60 XP' }], p.dailyGoal, (v) => setDailyGoal(Number(v)))),
      h('div', { class: 'opt' }, h('label', {}, 'Where do you want to start?'),
        h('div', { class: 'row' }, courseFor(instrument()).slice(0, 5).map((u) => h('button', { class: 'btn small', onclick: () => { dlg.close(); document.getElementById(`unit-${u.id}`)?.scrollIntoView({ behavior: 'smooth' }); } }, `${u.icon} ${u.title} (${levelName(u.level)})`)))),
      h('form', { method: 'dialog' }, h('button', { class: 'btn primary' }, "Let's go!")));
    document.body.append(dlg);
    dlg.addEventListener('close', () => { dlg.remove(); markSeen('welcome'); renderPath(); });
    dlg.showModal();
  }

  function showBadges() {
    const p = getProgress();
    const dlg = h('dialog', { class: 'settings' },
      h('h2', {}, '🏅 Badges'),
      h('div', { class: 'badges' }, Object.entries(BADGES).map(([id, b]) => h('div', { class: 'badge' + (p.badges[id] ? ' got' : '') },
        h('span', { class: 'badge-ic' }, b.icon), h('div', {}, h('b', {}, b.name), h('div', { class: 'muted small' }, b.desc))))),
      h('form', { method: 'dialog' }, h('button', { class: 'btn primary' }, 'Close')));
    document.body.append(dlg);
    dlg.addEventListener('close', () => dlg.remove());
    dlg.showModal();
  }

  function switchInstrument(inst) {
    if (inst === instrument()) return;
    const tuningId = settings.tuningBy?.[inst] || INSTRUMENTS[inst].defaultTuning;
    saveSettings({ tuning: tuningId, tuningBy: { ...settings.tuningBy, [instrumentOf(settings.tuning)]: settings.tuning } });
  }

  // ---------------------------------------------------------------- lesson runner

  function startLesson(lesson, unit, { kind = lesson.kind || 'lesson', steps = null, title = null } = {}) {
    const all = steps || expandSteps(lesson);
    // challenges: each tempo is its own round with the same groove
    const flat = [];
    const seed = newSeed();
    all.forEach((s, i) => {
      if (s.type === 'play' && s.tempos) s.tempos.forEach((tempo, r) => flat.push({ ...s, tempo, round: r + 1, rounds: s.tempos.length, seed: seed + i }));
      else flat.push({ ...s, seed: s.seed ?? seed + i * 7919 });
    });
    state.runner = { lesson, unit, kind, steps: flat, i: 0, results: [], xp: 0, title: title || lesson.title };
    renderStep();
  }

  /** Tear down the current play step's player and mic subscriptions. */
  function releaseStep() {
    const r = state.runner;
    if (!r) return;
    r.player?.destroy();
    r.unsub?.();
    r.mp?.destroy();
    r.player = r.unsub = r.mp = null;
  }

  function closeRunner() {
    releaseStep();
    state.runner = null;
    renderPath();
  }

  function frame(content, { footer = null } = {}) {
    const r = state.runner;
    const pct = (r.i / r.steps.length) * 100;
    view.replaceChildren(h('div', { class: 'runner' },
      h('div', { class: 'runner-top' },
        h('button', { class: 'icon-btn', onclick: () => { if (r.i === 0 || confirm('Leave this lesson? Your XP so far is not saved.')) closeRunner(); }, title: 'Back to the path' }, '✕'),
        h('div', { class: 'runner-bar' }, h('div', { class: 'runner-fill', style: { width: pct + '%' } })),
        h('span', { class: 'runner-xp' }, `+${r.xp} XP`)),
      h('div', { class: 'runner-title muted small' }, `${r.lesson.icon || '🔁'} ${r.title} · step ${r.i + 1} of ${r.steps.length}`),
      h('div', { class: 'card step' }, content),
      footer ? h('div', { class: 'step-foot' }, footer) : null));
  }

  function nextStep(result) {
    const r = state.runner;
    releaseStep();
    r.results.push(result);
    r.xp += result.xp;
    r.i++;
    if (r.i >= r.steps.length) finish();
    else renderStep();
  }

  function renderStep() {
    const r = state.runner;
    const step = r.steps[r.i];
    if (step.type === 'learn') renderLearn(step);
    else if (step.type === 'quiz') renderQuiz(step);
    else renderPlay(step);
  }

  function renderLearn(step) {
    const parts = [h('h2', {}, step.title), ...step.body.map((p) => h('p', {}, rich(p)))];
    if (step.board) parts.push(boardCanvas(step.board(tuning())));
    frame(parts, { footer: h('button', { class: 'btn primary big', onclick: () => nextStep({ type: 'learn', stars: 3, xp: XP.learn }) }, 'Continue') });
  }

  function boardCanvas(marks) {
    const t = tuning();
    const c = h('canvas', { class: 'board' });
    const wrap = h('div', { class: 'board-wrap' }, c);
    const box = marks.map((m) => ({ ...m, midi: t.strings[m.string] + m.fret }));
    const roots = new Set(box.map((n) => n.midi % 12));
    const pseudo = { tuning: t.id, notes: [], key: { tonic: roots.size > 2 ? box[0].midi % 12 : -1, flats: false }, meta: { box, showBox: true } };
    requestAnimationFrame(() => {
      const w = Math.min(760, wrap.clientWidth || 600);
      const hgt = t.strings.length * 22 + 40;
      drawFretboard(fitCanvas(c, w, hgt), w, hgt, { lick: pseudo, theme: currentTheme(), labels: 'name' });
      c.style.width = w + 'px';
    });
    return wrap;
  }

  function renderQuiz(step) {
    const q = makeQuiz(step.quiz, createRng(step.seed), tuning(), step.opts);
    let tries = 0;
    const feedback = h('div', { class: 'quiz-feedback' });
    const cont = h('button', { class: 'btn primary big', disabled: true }, 'Continue');
    const buttons = q.choices.map((c, i) => h('button', {
      class: 'choice',
      onclick: (e) => {
        tries++;
        if (i === q.answer) {
          e.currentTarget.classList.add('right');
          buttons.forEach((b) => { b.disabled = true; });
          feedback.replaceChildren(h('b', { class: 'good' }, tries === 1 ? `✔ Correct! +${XP.quizFirst} XP` : '✔ Got it!'), ' ', h('span', {}, q.explain));
          cont.disabled = false;
          cont.onclick = () => nextStep({ type: 'quiz', stars: tries === 1 ? 3 : tries === 2 ? 2 : 1, xp: tries === 1 ? XP.quizFirst : XP.quizRetry });
          cont.focus();
        } else {
          e.currentTarget.classList.add('wrong');
          e.currentTarget.disabled = true;
          feedback.replaceChildren(h('b', { class: 'bad' }, '✖ Not quite – try again.'), ' ', h('span', { class: 'muted' }, q.explain));
        }
      },
    }, c));
    frame([
      h('div', { class: 'muted small' }, `Quick question${step.of > 1 ? ` ${step.n}/${step.of}` : ''}`),
      h('h2', {}, q.q),
      q.tab ? h('pre', { class: 'quiz-tab' }, q.tab) : null,
      h('div', { class: 'choices' }, buttons),
      feedback,
    ], { footer: cont });
  }

  /**
   * A verified play-along: 👂 Listen plays it with sound (not scored); 🎯 Play along
   * loops it silently while the mic scores every pass. The step is passed after
   * enough clean passes – every loop is another chance, no limit, no lives.
   */
  function renderPlay(step) {
    const r = state.runner;
    const t = tuning();
    const base = step.lick({ tuning: t, seed: step.seed });
    const lick = cloneLick(base, { id: base.id });
    const targetBpm = Math.max(40, Math.round(lick.bpm * (step.tempo || 1)));
    const tracker = new TakeTracker({ level: step.level || lick.difficulty, passesNeeded: step.passes ?? (step.round ? 1 : 2) });
    const take = { frames: [], judged: new Set(), listening: false };
    let ready = false; // the player calls back before the controls below exist

    const status = h('div', { class: 'play-status' });
    const attemptsEl = h('div', { class: 'attempts' });
    const help = h('div', { class: 'play-help' });
    const contBtn = h('button', { class: 'btn primary big', disabled: true }, `Play it right ${tracker.passesNeeded}× to continue`);
    const player = new Player({
      trainer: false,
      pausable: false, // a scored pass always starts from the top
      seekable: false,
      forceSoundOff: true, // the mic must hear you, not the app
      onStart: () => {
        take.frames = [];
        take.judged = new Set();
        player.setMarks(null);
        if (!take.listening && !mic.active) {
          player.stop();
          toast('Turn on the microphone first – this exercise listens to you play.', 'error');
          mp.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        render();
      },
      onLoop: (k) => judge(k - 1),
      onStop: () => {
        if (take.listening) {
          take.listening = false;
          player.opts.forceSoundOff = true;
          player.loop = true;
          player._syncToggles();
        } else judgeLast();
        render();
      },
    });
    player.loop = true;
    r.player = player;
    player.setLick(lick);
    player.setBpm(targetBpm);

    const mp = micPanel({ title: '🎤 Microphone (needed)' });
    r.mp = mp;
    r.unsub = mic.onFrame((f) => {
      if (!player.isPlaying() || take.listening) return;
      take.frames.push({ beat: engine.timeToBeat(f.time - (settings.latencyMs || 0) / 1000), midi: f.midi, clarity: f.clarity, rms: f.rms, env: f.env });
    });
    const micTimer = setInterval(() => { if (!state.runner || state.runner.player !== player) clearInterval(micTimer); else render(); }, 700);

    const listenBtn = h('button', { class: 'btn', title: 'Hear how it goes (not scored)', onclick: () => {
      take.listening = true;
      player.opts.forceSoundOff = false;
      player.loop = false;
      player.play({ loop: false });
    } }, '👂 Listen');
    const goBtn = h('button', { class: 'btn primary', title: 'Play along – the mic checks every pass', onclick: () => {
      if (player.isPlaying()) player.stop();
      if (!mic.active) { mp.enable().then((ok) => ok && player.play()); return; }
      player.play();
    } }, '🎯 Play along');
    const stopBtn = h('button', { class: 'btn', title: 'Stop', onclick: () => player.stop() }, '■ Stop');

    function judge(k) {
      if (k < 0 || take.listening || !mic.active || take.judged.has(k) || tracker.done) return;
      take.judged.add(k);
      const len = totalBeats(lick);
      const frames = take.frames.filter((f) => f.beat >= k * len - 1 && f.beat < (k + 1) * len + 1).map((f) => ({ ...f, beat: f.beat - k * len }));
      const res = scoreTake(lick.notes, frames, { bpm: player.bpm, octaveLenient: settings.octaveLenient });
      player.setMarks(res.marks, k);
      const pitched = frames.filter((f) => f.midi != null && f.clarity > 0.5).length;
      tracker.add(res, player.bpm / targetBpm, pitched >= 5);
      if (tracker.done) {
        player.stop();
        toast('✔ Nailed it!');
      }
      render();
    }
    function judgeLast() {
      const b = take.frames[take.frames.length - 1]?.beat;
      if (b == null) return;
      const len = totalBeats(lick);
      const k = Math.floor(Math.max(0, b - 0.25) / len);
      if (b - k * len > len * 0.92) judge(k);
    }

    function render() {
      if (!ready) return;
      const playing = player.isPlaying();
      const passes = tracker.passes;
      if (tracker.done) {
        status.replaceChildren(h('b', { class: 'good' }, `✔ Passed! ${starsText(tracker.stars())}`), ` Best ${tracker.best.score}%. You can keep playing or continue.`);
      } else if (!mic.active) {
        status.replaceChildren(h('b', { class: 'warn' }, '🎤 Turn on the microphone'), ' – this exercise listens to you play. Use headphones or keep the speaker quiet.');
      } else if (take.listening) {
        status.replaceChildren(h('b', {}, '👂 Listening…'), ' just listen this time, then press 🎯 Play along.');
      } else if (playing) {
        status.replaceChildren(h('b', {}, '🎯 Your turn!'), ` It loops – every pass is a new chance. Clean passes: ${passes}/${tracker.passesNeeded} (need ${tracker.goal}%).`);
      } else {
        status.replaceChildren(`Press 🎯 Play along and play with the tab. Get ${tracker.passesNeeded} clean pass${tracker.passesNeeded > 1 ? 'es' : ''} of ${tracker.goal}% or more. The guide sound is off while you play, so the mic hears only you.`);
      }
      attemptsEl.replaceChildren(...tracker.attempts.slice(-12).map((a, i) => h('span', {
        class: 'attempt ' + (a.passed ? 'ok' : a.silent ? 'silent' : 'no'),
        title: a.silent ? 'Could not hear you on this pass' : `${a.score}%${a.tempo < 0.999 ? ` at ${Math.round(a.tempo * 100)}% tempo` : ''}`,
      }, a.silent ? '🔇' : `${a.passed ? '✔' : '✖'} ${a.score}%`)),
      h('span', { class: 'muted small' }, tracker.attempts.length ? ` ${passes}/${tracker.passesNeeded} clean` : ''));
      const last = tracker.attempts[tracker.attempts.length - 1];
      const helpItems = [];
      if (last?.silent) helpItems.push(h('span', {}, '🔇 I could not hear you on that pass – check the level meter moves when you play, and play a little louder.'));
      if (!tracker.done && tracker.recentFails >= 3) {
        const slower = Math.max(Math.round(targetBpm * 0.6), player.bpm - Math.round(targetBpm * 0.1));
        helpItems.push(h('span', {}, '💡 Tricky one? Listen again, or slow it down (max ★★ when slower). '),
          player.bpm > Math.round(targetBpm * 0.6) ? h('button', { class: 'btn small', onclick: () => { player.stop(); player.setBpm(slower); render(); } }, `🐢 Slow down to ${slower} BPM`) : null,
          player.bpm < targetBpm ? h('button', { class: 'btn small', onclick: () => { player.stop(); player.setBpm(targetBpm); render(); } }, `↺ Back to ${targetBpm} BPM`) : null);
      }
      help.replaceChildren(...helpItems);
      listenBtn.disabled = playing && !take.listening;
      stopBtn.hidden = !playing;
      goBtn.textContent = playing && !take.listening ? '↺ Restart' : '🎯 Play along';
      contBtn.disabled = !tracker.done;
      contBtn.textContent = tracker.done ? `Continue (${tracker.best.score}%) →` : `Play it right ${tracker.passesNeeded}× to continue (${passes}/${tracker.passesNeeded})`;
    }

    contBtn.onclick = () => {
      if (!tracker.done) return;
      const best = tracker.best.score;
      nextStep({ type: 'play', stars: tracker.stars(), score: best, mic: true, xp: XP.playBase + Math.round(best / 10) + Math.max(0, 6 - tracker.attempts.length) });
    };

    const roundInfo = step.round ? h('div', { class: 'round-chip' }, `Round ${step.round}/${step.rounds} · ${Math.round(step.tempo * 100)}% tempo · ${targetBpm} BPM`) : null;
    const guide = settings.guide && ['entry', 'beginner'].includes(lick.difficulty) ? h('p', { class: 'muted small' }, '💡 New to this? Press 👂 Listen first. Then 🎯 Play along – it keeps looping, so take your time. ⛶ Focus makes the tab big.') : null;
    frame([
      h('h2', {}, step.title), roundInfo,
      ...step.body.map((p) => h('p', {}, rich(p))),
      guide,
      h('div', { class: 'play-actions' }, listenBtn, goBtn, stopBtn, status),
      attemptsEl,
      help,
      player.el,
      mp.el,
    ], { footer: contBtn });
    ready = true;
    render();
  }

  function finish() {
    const r = state.runner;
    const stepStars = r.results.filter((x) => x.type !== 'learn');
    const stars = starsFor(stepStars.length ? stepStars : r.results);
    const scores = r.results.filter((x) => x.score != null).map((x) => x.score);
    const score = scores.length ? Math.round(scores.reduce((s, x) => s + x, 0) / scores.length) : null;
    let xp = r.xp + XP.finish + (stars === 3 ? 5 : 0);
    if (r.kind === 'challenge') xp = Math.round(xp * 1.5);
    const outcome = recordResult({
      lessonId: r.kind === 'practice' ? null : r.lesson.id, stars, score, mic: r.results.some((x) => x.mic), xp, kind: r.kind, instrument: instrument(), unit: r.unit?.id,
    }, r.unit ? r.unit.lessons.map((l) => l.id) : []);
    const p = getProgress();
    const inst = instrument();
    const next = nextLesson(inst, p);
    const lv = levelInfo(p.xp);
    view.replaceChildren(h('div', { class: 'runner' }, h('div', { class: 'card result-card' },
      h('div', { class: 'confetti', 'aria-hidden': 'true' }, Array.from({ length: 18 }, (_, i) => h('span', { style: `--i: ${i}` }, ['🎉', '⭐', '🎵', '✨'][i % 4]))),
      h('h2', {}, r.kind === 'challenge' ? 'Challenge complete! 🏆' : r.kind === 'practice' ? 'Practice round done! 🔁' : 'Lesson complete! 🎉'),
      h('div', { class: 'big-stars' }, starsText(stars)),
      h('div', { class: 'xp-gain' }, `+${outcome.xpGained} XP`),
      score != null ? h('div', { class: 'muted' }, `Average play-along score: ${score}%`) : null,
      outcome.levelUp ? h('div', { class: 'levelup' }, `⬆ Level ${outcome.levelUp.level}! You are now a "${outcome.levelUp.title}".`) : null,
      outcome.goalReached ? h('div', { class: 'levelup' }, `🎯 Daily goal reached (${p.dailyGoal} XP)!`) : null,
      outcome.newBadges.length ? h('div', { class: 'badges' }, outcome.newBadges.map((id) => h('div', { class: 'badge got' }, h('span', { class: 'badge-ic' }, BADGES[id].icon), h('div', {}, h('b', {}, `New badge: ${BADGES[id].name}`), h('div', { class: 'muted small' }, BADGES[id].desc))))) : null,
      h('div', { class: 'xpbar' }, h('div', { class: 'xpfill', style: { width: `${(lv.into / lv.need) * 100}%` } })),
      h('div', { class: 'muted small' }, `Level ${lv.level} · ${lv.into}/${lv.need} XP · today ${todayXp(p)}/${p.dailyGoal} XP · 🔥 ${streak(p)}`),
      h('div', { class: 'row center' },
        next ? h('button', { class: 'btn primary big', onclick: () => startLesson(next.lesson, next.unit) }, `Next: ${next.lesson.title} ▶`) : null,
        r.kind !== 'practice' ? h('button', { class: 'btn', onclick: () => startLesson(r.lesson, r.unit) }, '↺ Replay') : h('button', { class: 'btn', onclick: startPractice }, '🔁 Another round'),
        h('button', { class: 'btn', onclick: closeRunner }, 'Back to the path')))));
  }

  /** Practice round: a few play-alongs and quizzes from lessons you have done (or the current unit). */
  function startPractice() {
    const p = getProgress();
    const inst = instrument();
    const all = flatLessons(inst);
    let pool = all.filter(({ lesson }) => p.lessons[lesson.id]?.done);
    if (!pool.length) pool = all.filter(({ unit }) => unit === (nextLesson(inst, p)?.unit || all[0].unit));
    const rng = createRng(newSeed());
    const plays = pool.flatMap(({ lesson }) => lesson.steps.filter((s) => s.type === 'play').map((s) => ({ ...s, tempos: undefined })));
    const quizzes = pool.flatMap(({ lesson }) => lesson.steps.filter((s) => s.type === 'quiz').map((s) => ({ ...s, count: 1, n: 1, of: 1 })));
    const steps = [...rng.shuffle(plays).slice(0, 2), ...rng.shuffle(quizzes).slice(0, 3)];
    if (!steps.length) { toast('Nothing to practise yet – start a lesson!'); return; }
    startLesson({ id: 'practice', title: 'Practice round', icon: '🔁', steps }, null, { kind: 'practice', steps: rng.shuffle(steps), title: 'Practice round' });
  }

  onProgress(() => { if (!state.runner) renderPath(); });
  onSettings((s, patch) => {
    if ('tuning' in patch && !state.runner) renderPath();
    if ('theme' in patch && !state.runner) renderPath();
  });

  renderPath();
  return {
    get player() { return state.runner?.player || null; },
    enter() {
      if (state.runner) return;
      renderPath();
      if (!getProgress().seen.welcome) showWelcome();
    },
    leave() { state.runner?.player?.stop(); },
  };
}

