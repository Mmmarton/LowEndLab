// Play & Check scoring: compare detected pitch frames with the expected notes.
// Pure function – frames come in with `beat` positions already latency-corrected.
// Bent notes are judged on the pitch you bend to. Chords (several notes starting
// together) are judged on timing plus pitch: most pitches heard must belong to the chord.

import { soundingMidi } from '../core/lick.js';

const EPS = 1e-6;

/**
 * @param notes   lick.notes (one loop, beats)
 * @param frames  [{ beat, midi|null, clarity, rms }]   beats relative to the loop start
 * @param opts    { bpm, octaveLenient, goodMs, okMs, upTo }  upTo: only judge notes ending before this beat
 * @returns { marks: [status|null], score, hits, late, missed, judged, avgOffsetMs, perNote }
 */
export function scoreTake(notes, frames, { bpm, octaveLenient = true, goodMs = 90, okMs = 200, upTo = Infinity } = {}) {
  const msPerBeat = 60000 / bpm;
  const early = okMs / msPerBeat; // beats we accept a note early
  const marks = new Array(notes.length).fill(null);
  const perNote = [];
  let points = 0, judged = 0, hits = 0, late = 0, missed = 0;
  const offsets = [];
  const usable = frames.filter((f) => f.midi != null && f.clarity > 0.55);

  const chordOf = notes.map((n, i) => notes.filter((m, j) => j !== i && Math.abs(m.t - n.t) < EPS).length > 0);
  notes.forEach((n, i) => {
    if (n.tech === 'x') return; // ghost notes are percussive – not pitch-checked
    if (chordOf[i]) {
      // judge a chord once, on its first note; copy the mark to the others
      const first = notes.findIndex((m) => Math.abs(m.t - n.t) < EPS && m.tech !== 'x');
      if (first !== i) { marks[i] = marks[first]; return; }
      const group = notes.filter((m) => Math.abs(m.t - n.t) < EPS);
      const winEnd = n.t + Math.max(n.d, 0.5) * 0.95;
      if (winEnd > upTo + EPS) return;
      // like single notes: never look earlier than the middle of the previous attack (it may still ring)
      const prevAttack = notes.filter((m) => m.t < n.t - EPS).pop();
      const winStart = Math.max(n.t - early, prevAttack ? prevAttack.t + prevAttack.d * 0.5 : -Infinity);
      const pcs = group.map((m) => soundingMidi(m) % 12);
      const inChord = (f) => pcs.some((pc) => { const d = ((f.midi - pc) % 12 + 12) % 12; return d < 0.6 || d > 11.4; });
      // a strum only counts when the pitches heard belong to the chord (a wrong chord or a muted scrape fails)
      const inWin = frames.filter((f) => f.beat >= winStart && f.beat <= winEnd);
      const pitched = inWin.filter((f) => f.midi != null && f.clarity > 0.35);
      const matching = pitched.filter(inChord);
      const hitFrame = matching.length >= 2 && matching.length >= pitched.length * 0.5 ? matching[0] : null;
      judged++;
      if (!hitFrame) { marks[i] = 'miss'; missed++; perNote.push({ i, status: 'miss' }); return; }
      // same chord strummed again: the pitch does not change, so time it by the attack (level jump) if we see one
      const prevGroup = prevAttack ? notes.filter((m) => Math.abs(m.t - prevAttack.t) < EPS) : [];
      const repeated = prevAttack && Math.abs(prevAttack.t + prevAttack.d - n.t) < 0.3 && prevGroup.every((m) => pcs.includes(soundingMidi(m) % 12));
      let onsetBeat = hitFrame.beat;
      if (repeated) {
        const attack = inWin.find((f, j) => j > 0 && (f.env ?? 0) > 1.4 * (inWin[j - 1].env ?? Infinity) && (f.env ?? 0) > 0.02);
        onsetBeat = attack ? attack.beat : n.t;
      }
      const offsetMs = (onsetBeat - n.t) * msPerBeat;
      const status = Math.abs(offsetMs) <= goodMs * 1.3 ? 'hit' : 'late';
      marks[i] = status;
      offsets.push(offsetMs);
      if (status === 'hit') { hits++; points += 1; } else { late++; points += 0.6; }
      perNote.push({ i, status, offsetMs });
      return;
    }
    const winEnd = n.t + Math.max(n.d, 0.5) * 0.95;
    if (winEnd > upTo + EPS) return;
    const before = notes[i - 1];
    // never look earlier than the middle of the previous note (avoids catching it still ringing)
    const winStart = Math.max(n.t - early, before ? before.t + before.d * 0.5 : -Infinity);
    const target = soundingMidi(n);
    const matches = (f) => {
      const diff = f.midi - target;
      const dist = octaveLenient ? Math.abs(diff - 12 * Math.round(diff / 12)) : Math.abs(diff);
      return dist < 0.6;
    };
    const inWin = usable.filter((f) => f.beat >= winStart && f.beat <= winEnd);
    const good = inWin.filter(matches);
    judged++;
    const needed = n.d * msPerBeat < 120 ? 1 : 2;
    if (good.length < needed) {
      marks[i] = 'miss';
      missed++;
      perNote.push({ i, status: 'miss', heard: inWin.length ? median(inWin.map((f) => f.midi)) : null });
      return;
    }
    // onset = first matching frame; if the same pitch was already ringing (repeated note) we can't see the attack, so trust it
    const prev = notes[i - 1];
    const repeated = prev && soundingMidi(prev) === target && Math.abs(prev.t + prev.d - n.t) < EPS;
    const offsetMs = repeated ? 0 : (good[0].beat - n.t) * msPerBeat;
    const status = Math.abs(offsetMs) <= goodMs ? 'hit' : 'late';
    marks[i] = status;
    if (!repeated) offsets.push(offsetMs);
    if (status === 'hit') { hits++; points += 1; } else { late++; points += 0.6; }
    perNote.push({ i, status, offsetMs });
  });
  const avgOffsetMs = offsets.length ? offsets.reduce((s, x) => s + x, 0) / offsets.length : 0;
  return { marks, score: judged ? Math.round((points / judged) * 100) : 0, hits, late, missed, judged, avgOffsetMs, perNote };
}

function median(a) {
  const s = a.slice().sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)];
}

export function feedback(result) {
  const out = [];
  if (!result.judged) return ['Play along and your result shows up here.'];
  if (result.score >= 95) out.push('Nailed it! 🔥 Bump the tempo up a notch.');
  else if (result.score >= 80) out.push('Very solid – a couple of spots to clean up.');
  else if (result.score >= 55) out.push('Getting there. Try it at 75% tempo.');
  else out.push('Slow it down to 50–60% and loop it until it feels natural.');
  if (result.avgOffsetMs < -45) out.push(`You tend to rush (≈${Math.round(-result.avgOffsetMs)} ms early). Relax and sit on the click.`);
  else if (result.avgOffsetMs > 45) out.push(`You tend to drag (≈${Math.round(result.avgOffsetMs)} ms late) – or raise the latency compensation in ⚙ Settings.`);
  if (result.missed > result.judged / 3) out.push('Many notes not heard: check the mic level meter and play a bit louder.');
  return out;
}

export function stars(score) {
  return score >= 95 ? 5 : score >= 85 ? 4 : score >= 70 ? 3 : score >= 50 ? 2 : score > 0 ? 1 : 0;
}
