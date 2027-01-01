import test from 'node:test';
import assert from 'node:assert/strict';
import { COURSES, expandSteps, nextLesson, findLesson, flatLessons } from '../js/campaign/course.js';
import { makeQuiz, QUIZZES } from '../js/campaign/quiz.js';
import { setStorage, getProgress, recordResult, levelInfo, starsFor } from '../js/campaign/progress.js';
import { validateLick, LEVELS } from '../js/core/lick.js';
import { TUNINGS, tuningsFor } from '../js/core/theory.js';
import { createRng } from '../js/core/rng.js';

test('every campaign exercise is a valid lick on every tuning of its instrument', () => {
  for (const [instrument, units] of Object.entries(COURSES)) {
    for (const tuning of tuningsFor(instrument)) {
      for (const unit of units) {
        assert.ok(LEVELS.includes(unit.level), unit.id);
        for (const lesson of unit.lessons) {
          assert.ok(lesson.steps.length, lesson.id);
          for (const step of lesson.steps) {
            if (step.type !== 'play' && !step.listen) continue;
            for (const seed of [1, 2, 3]) {
              const lick = (step.lick || step.listen)({ tuning, seed });
              assert.deepEqual(validateLick(lick), [], `${tuning.id} ${lesson.id} "${step.title}": ${validateLick(lick).join('; ')}`);
              assert.equal(lick.tuning, tuning.id, `${lesson.id} tuning`);
              assert.ok(lick.notes.length >= 3, `${lesson.id} notes`);
            }
          }
        }
      }
    }
  }
});

test('lesson ids are unique and the course starts at entry level', () => {
  const ids = new Set();
  for (const [instrument, units] of Object.entries(COURSES)) {
    assert.equal(units[0].level, 'entry', instrument);
    for (const unit of units) {
      assert.ok(unit.lessons.some((l) => l.kind === 'challenge'), `${unit.id} has a challenge`);
      for (const l of unit.lessons) {
        assert.ok(!ids.has(l.id), `duplicate ${l.id}`);
        ids.add(l.id);
        assert.equal(findLesson(l.id).instrument, instrument);
      }
    }
  }
});

test('quizzes are well-formed for every tuning', () => {
  for (const tuning of Object.values(TUNINGS)) {
    for (const id of Object.keys(QUIZZES)) {
      for (let seed = 1; seed <= 30; seed++) {
        const q = makeQuiz(id, createRng(seed), tuning);
        assert.ok(q.q && q.explain, `${id}`);
        assert.ok(q.choices.length >= 2 && q.choices.length <= 4, `${id} ${tuning.id}: ${q.choices.length} choices`);
        assert.equal(new Set(q.choices).size, q.choices.length, `${id}: duplicate choices ${q.choices}`);
        assert.ok(q.answer >= 0 && q.answer < q.choices.length, `${id}: answer index`);
      }
    }
  }
  // quiz steps in the course reference existing quizzes
  for (const units of Object.values(COURSES)) for (const u of units) for (const l of u.lessons) for (const s of expandSteps(l)) if (s.type === 'quiz') assert.ok(QUIZZES[s.quiz], s.quiz);
});

function memStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

test('progress: XP, levels, stars, badges, next lesson', () => {
  setStorage(memStorage());
  assert.equal(getProgress().xp, 0);
  const first = flatLessons('bass')[0].lesson;
  assert.equal(nextLesson('bass', getProgress()).lesson.id, first.id);
  const r = recordResult({ lessonId: first.id, stars: 3, score: 92, mic: true, xp: 60, kind: 'lesson', instrument: 'bass' });
  assert.equal(r.xpGained, 60);
  assert.ok(r.levelUp && r.levelUp.level === 2);
  assert.ok(r.newBadges.includes('first') && r.newBadges.includes('perfect') && r.newBadges.includes('sharp'));
  assert.ok(r.goalReached);
  assert.notEqual(nextLesson('bass', getProgress()).lesson.id, first.id);
  // replaying never lowers stars and always gives XP (no lives, no lockout)
  const again = recordResult({ lessonId: first.id, stars: 1, score: 40, xp: 20, kind: 'lesson', instrument: 'bass' });
  assert.equal(again.xpGained, 20);
  assert.equal(getProgress().lessons[first.id].stars, 3);
  assert.equal(getProgress().lessons[first.id].plays, 2);
  recordResult({ lessonId: flatLessons('guitar')[0].lesson.id, stars: 2, xp: 10, kind: 'lesson', instrument: 'guitar' });
  assert.ok(getProgress().badges.both);
  assert.deepEqual(levelInfo(0), { level: 1, into: 0, need: 50, title: 'Fresh strings' });
  assert.equal(levelInfo(150).level, 3);
  assert.equal(starsFor([{ stars: 3 }, { stars: 2 }, { stars: 3 }]), 3);
});

test('lessons are mostly play-along: ≥ 80% of exercises per course, every lesson plays', () => {
  for (const [instrument, units] of Object.entries(COURSES)) {
    let plays = 0, quizzes = 0;
    for (const u of units) for (const l of u.lessons) {
      const steps = expandSteps(l);
      const p = steps.filter((s) => s.type === 'play').length;
      plays += p;
      quizzes += steps.filter((s) => s.type === 'quiz').length;
      assert.ok(p >= 1, `${l.id} has no play-along`);
    }
    assert.ok(plays / (plays + quizzes) >= 0.8, `${instrument}: ${plays} plays vs ${quizzes} quizzes`);
  }
});

test('verified play-alongs: passes need real, accurate playing; silence never counts', async () => {
  const { TakeTracker } = await import('../js/campaign/verify.js');
  const t = new TakeTracker({ level: 'beginner', passesNeeded: 2 });
  const res = (score, heard = 1) => ({ score, judged: 10, hits: Math.round(heard * 10), late: 0, missed: 10 - Math.round(heard * 10) });
  assert.equal(t.add({ score: 0, judged: 10, hits: 0, late: 0, missed: 10 }).silent, true);
  assert.equal(t.add(res(50, 0.6)).passed, false);
  const wrong = t.add({ score: 0, judged: 10, hits: 0, late: 0, missed: 10 }, 1, true);
  assert.ok(!wrong.passed && !wrong.silent, 'wrong notes are a fail, not silence');
  assert.ok(t.add(res(90), 1, false).silent, 'nothing heard: never a pass');
  assert.equal(t.done, false);
  assert.equal(t.stars(), 0);
  t.add(res(80));
  assert.equal(t.done, false, 'one pass is not enough');
  t.add(res(95), 0.8);
  assert.ok(t.done);
  assert.equal(t.stars(), 2, 'slowed down: max 2 stars');
  const u = new TakeTracker({ level: 'entry', passesNeeded: 1 });
  u.add(res(95));
  assert.equal(u.stars(), 3);
});
