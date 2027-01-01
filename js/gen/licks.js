// "Groove licks": short call-and-response riffs in a chosen style.
// The musical trick: repetition with variation. Bar 1 asks a question (ends on a
// tension note), bar 2 repeats part of it and answers by landing on the root.

import { makeKey, TUNINGS } from '../core/theory.js';
import { createLick, isEasy } from '../core/lick.js';
import { STYLES, STYLE_IDS } from './styles.js';
import { registerGenerator, DIFFICULTY_OPTION, KEY_OPTION, BARS_OPTION } from './registry.js';
import { choosePosition, startRootIndex, buildBarPattern, parsePattern, choosePitches, eventsToNotes, applyTechniques } from './phrase.js';
import { pickTonic, pickBpm, titleFrom, baseInfo, byLevel } from './common.js';

function phraseCtx(style, key, box, startIdx, difficulty) {
  const startMidi = box[startIdx].midi;
  const span = byLevel(difficulty, { entry: 7, beginner: 12, intermediate: 15, advanced: 19 });
  let maxIdx = box.length - 1;
  while (maxIdx > 0 && box[maxIdx].midi > startMidi + span) maxIdx--;
  // beginners stay close to the start note: little or no reaching below it
  const minIdx = difficulty === 'entry' ? startIdx : difficulty === 'beginner' ? Math.max(0, startIdx - 1) : 0;
  const motion = difficulty === 'entry' ? { 0: 3, 1: 6, 2: 1 } : style.motion;
  return { box, key, motion, octave: isEasy(difficulty) ? 0 : style.tech.octave, maxIdx, minIdx };
}

/** Entry level: the style's beginner settings, slowed down, quarters and halves only, no techniques. */
function entryLevel(style) {
  const b = style.beginner;
  return { ...b, scales: b.scales.slice(0, 1), bpm: [Math.max(50, b.bpm[0] - 16), Math.max(60, b.bpm[0] - 4)], cells: { 'x---': 5, 'x-------': 2, 'x-x-': 1 }, first: null, tech: 0 };
}

export function generateGrooveLick(opts, rng) {
  const styleId = opts.style === 'random' || !STYLES[opts.style] ? rng.pick(STYLE_IDS) : opts.style;
  const style = STYLES[styleId];
  const difficulty = opts.difficulty;
  const sd = difficulty === 'entry' ? entryLevel(style) : style[difficulty] || style.intermediate;
  const tuning = TUNINGS[opts.tuning] || TUNINGS.bass4;
  const key = makeKey(pickTonic(rng, opts.key, sd.tonics), rng.pick(sd.scales));
  const position = choosePosition(rng, tuning, key, difficulty);
  const box = position.box;
  const start = startRootIndex(rng, box, key, tuning);
  const ctx = phraseCtx(style, key, box, start, difficulty);
  const bars = Number(opts.bars) || 2;
  const barPattern = () => buildBarPattern(rng, sd.cells, { first: sd.first, minNotes: isEasy(difficulty) ? 3 : 4, maxNotes: byLevel(difficulty, { entry: 4, beginner: 6, intermediate: 9, advanced: 16 }) });

  // Phrase A – the "call"
  const evA = parsePattern(barPattern());
  const idxA = choosePitches(rng, evA, { ...ctx, startIdx: start, end: bars === 1 ? 'root' : 'tension', contour: rng.pick(['arch', 'up', 'wave']) });
  const phrases = [{ ev: evA, idx: idxA }];

  // A variation of A: same rhythm, same opening, new ending.
  const varyA = (end) => {
    const keep = evA.filter((e) => e.t < 2).length;
    const idx = choosePitches(rng, evA, { ...ctx, prefix: idxA.slice(0, Math.max(1, Math.min(keep, evA.length - 1))), end, contour: 'down' });
    return { ev: evA, idx };
  };
  // A fresh answer phrase starting near where we left off.
  const answer = (prevIdx) => {
    const ev = parsePattern(barPattern());
    const s = Math.max(0, Math.min(ctx.maxIdx, prevIdx + rng.pick([-1, 0, 1])));
    return { ev, idx: choosePitches(rng, ev, { ...ctx, startIdx: s, end: 'root', contour: rng.pick(['down', 'arch']) }) };
  };

  if (bars === 2) {
    phrases.push(rng.chance(0.6) ? varyA('root') : answer(idxA[idxA.length - 1]));
  } else if (bars >= 4) {
    phrases.push(varyA('tension'));
    phrases.push({ ev: evA, idx: idxA.slice() });
    phrases.push(answer(idxA[idxA.length - 1]));
  }

  let notes = [];
  phrases.forEach((p, bar) => {
    notes = notes.concat(eventsToNotes(p.ev, p.idx, box, bar * 4));
  });
  applyTechniques(rng, notes, style.tech, tuning, sd.tech ?? 1, key);

  return createLick({
    title: titleFrom(rng, style.words),
    topic: 'licks',
    style: styleId,
    difficulty,
    tuning: tuning.id,
    key,
    bpm: pickBpm(rng, sd.bpm),
    swing: style.swing,
    bars: phrases.length,
    notes,
    info: baseInfo({ key, position, difficulty, swing: style.swing, notes, extra: [{ label: 'Style', value: style.name }] }),
    tips: (tuning.instrument === 'guitar' ? style.guitarTips || style.tips : style.tips).concat(phrases.length > 1 ? ['Listen for the question-and-answer: the first bar leaves you hanging, the last one lands home on the root.'] : []),
    meta: { box, position: { name: position.name, lo: position.lo, hi: position.hi } },
  });
}

registerGenerator({
  id: 'groove-licks',
  topic: 'licks',
  name: 'Groove licks',
  description: 'Call-and-response riffs in a style of your choice.',
  options: [
    { id: 'style', label: 'Style', choices: [{ value: 'random', label: '🎲 Surprise me' }, ...STYLE_IDS.map((id) => ({ value: id, label: STYLES[id].name }))], default: 'random' },
    DIFFICULTY_OPTION,
    BARS_OPTION,
    KEY_OPTION,
  ],
  generate: generateGrooveLick,
});
