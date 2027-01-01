// Campaign progress for the current profile: XP, player level, stars per lesson,
// daily goal, streak and badges. No lives, no timers: every lesson can be replayed
// any time and always earns XP – practice is never blocked.

import { scopedKey } from '../store/profiles.js';
import { dayKey, practiceDays } from '../store/stats.js';

const BASE = 'lowEndLab.campaign.v1';
let storage = typeof localStorage !== 'undefined' ? localStorage : null;
let memory = null;
export function setStorage(s) { storage = s; memory = null; }

const listeners = new Set();
export const onProgress = (fn) => (listeners.add(fn), () => listeners.delete(fn));

const EMPTY = () => ({ xp: 0, lessons: {}, xpDays: {}, badges: {}, dailyGoal: 30, seen: {} });

export function getProgress() {
  try {
    const raw = storage ? storage.getItem(scopedKey(BASE)) : memory;
    return { ...EMPTY(), ...JSON.parse(raw || 'null') };
  } catch {
    return EMPTY();
  }
}

function save(p) {
  const json = JSON.stringify(p);
  try { if (storage) storage.setItem(scopedKey(BASE), json); else memory = json; } catch { /* blocked */ }
  listeners.forEach((fn) => fn(p));
}

// ---------------------------------------------------------------- levels

const TITLES = ['Fresh strings', 'Rookie', 'Groove seeker', 'Pocket finder', 'Riff maker', 'Jammer', 'Session player', 'Band leader', 'Road warrior', 'Studio pro', 'Legend'];

/** Level n needs 50·n XP more than level n-1 (50, 100, 150 …). */
export function levelInfo(xp) {
  let level = 1, need = 50, into = xp;
  while (into >= need) { into -= need; level++; need = 50 * level; }
  return { level, into, need, title: TITLES[Math.min(TITLES.length - 1, level - 1)] };
}

export function todayXp(p = getProgress()) {
  return p.xpDays[dayKey()] || 0;
}

/** Days in a row with campaign XP or a minute of practice (yesterday keeps it alive). */
export function streak(p = getProgress()) {
  const days = new Set([...Object.keys(p.xpDays).filter((k) => p.xpDays[k] > 0), ...practiceDays(60)]);
  let n = 0;
  const d = new Date();
  if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
  while (days.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

// ---------------------------------------------------------------- badges

export const BADGES = {
  first: { icon: '🌱', name: 'First lesson', desc: 'Finish your first lesson.' },
  perfect: { icon: '💎', name: 'Flawless', desc: 'Get 3 stars on a lesson.' },
  sharp: { icon: '🎯', name: 'Sharp ears', desc: 'Score 90% or more with the mic.' },
  challenger: { icon: '🏆', name: 'Challenger', desc: 'Beat a unit challenge.' },
  unit: { icon: '👑', name: 'Unit complete', desc: 'Finish every lesson in a unit.' },
  goal: { icon: '✅', name: 'Daily goal', desc: 'Reach your daily XP goal.' },
  streak3: { icon: '🔥', name: 'On fire', desc: 'Practise 3 days in a row.' },
  streak7: { icon: '🌟', name: 'One week strong', desc: 'Practise 7 days in a row.' },
  xp500: { icon: '⚡', name: '500 XP', desc: 'Collect 500 XP.' },
  both: { icon: '🎸', name: 'Multi-instrumentalist', desc: 'Finish a lesson on bass and on guitar.' },
  practice10: { icon: '🔁', name: 'Practice makes perfect', desc: 'Do 10 practice rounds.' },
};

function award(p, id, out) {
  if (!p.badges[id] && BADGES[id]) {
    p.badges[id] = Date.now();
    out.push(id);
  }
}

// ---------------------------------------------------------------- recording results

/**
 * Record a finished lesson (or practice round).
 * result: { lessonId, stars (0-3), score (0-100 | null), xp, kind: 'lesson'|'challenge'|'practice', instrument, unit }
 * unitLessons: ids of every lesson in that unit (to award the unit badge).
 * Returns { xpGained, levelUp, newBadges, goalReached }.
 */
export function recordResult(result, unitLessons = []) {
  const p = getProgress();
  const before = levelInfo(p.xp).level;
  const goalBefore = todayXp(p) >= p.dailyGoal;
  const newBadges = [];
  const xp = Math.max(0, Math.round(result.xp || 0));
  p.xp += xp;
  const k = dayKey();
  p.xpDays[k] = (p.xpDays[k] || 0) + xp;
  if (result.kind === 'practice') {
    p.practiceRounds = (p.practiceRounds || 0) + 1;
    if (p.practiceRounds >= 10) award(p, 'practice10', newBadges);
  } else if (result.lessonId) {
    const prev = p.lessons[result.lessonId] || { stars: 0, best: null, plays: 0 };
    p.lessons[result.lessonId] = {
      stars: Math.max(prev.stars, result.stars || 0),
      best: result.score == null ? prev.best : Math.max(prev.best ?? 0, result.score),
      plays: prev.plays + 1,
      done: true,
      instrument: result.instrument,
      last: Date.now(),
    };
    award(p, 'first', newBadges);
    if (result.stars >= 3) award(p, 'perfect', newBadges);
    if (result.kind === 'challenge' && result.stars >= 1) award(p, 'challenger', newBadges);
    if (unitLessons.length && unitLessons.every((id) => p.lessons[id]?.done)) award(p, 'unit', newBadges);
    const insts = new Set(Object.values(p.lessons).map((l) => l.instrument).filter(Boolean));
    if (insts.has('bass') && insts.has('guitar')) award(p, 'both', newBadges);
  }
  if (result.score != null && result.score >= 90 && result.mic) award(p, 'sharp', newBadges);
  const goalReached = !goalBefore && todayXp(p) >= p.dailyGoal;
  if (todayXp(p) >= p.dailyGoal) award(p, 'goal', newBadges);
  if (p.xp >= 500) award(p, 'xp500', newBadges);
  save(p);
  const s = streak(p);
  if (s >= 3) award(p, 'streak3', newBadges);
  if (s >= 7) award(p, 'streak7', newBadges);
  if (newBadges.length) save(p);
  return { xpGained: xp, levelUp: levelInfo(p.xp).level > before ? levelInfo(p.xp) : null, newBadges, goalReached };
}

export function setDailyGoal(xp) {
  const p = getProgress();
  p.dailyGoal = xp;
  save(p);
}

export function lessonState(lessonId, p = getProgress()) {
  return p.lessons[lessonId] || null;
}

/** Remember that an intro/tour card was seen (so it is not shown again). */
export function markSeen(id) {
  const p = getProgress();
  p.seen[id] = true;
  save(p);
}

/** Stars for a lesson from its step results (play steps are mic-verified, see verify.js). */
export function starsFor(stepResults) {
  if (!stepResults.length) return 3;
  const avg = stepResults.reduce((s, r) => s + r.stars, 0) / stepResults.length;
  return Math.max(1, Math.min(3, Math.round(avg)));
}
