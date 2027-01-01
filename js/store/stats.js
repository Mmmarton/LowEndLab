// Practice log: seconds played per day → "today" and streak in the top bar (per profile).
import { scopedKey } from './profiles.js';

const KEY = () => scopedKey('lowEndLab.stats.v1');
const listeners = new Set();

const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function read() {
  try { return JSON.parse(localStorage.getItem(KEY()) || '{"days":{}}'); } catch { return { days: {} }; }
}

export { dayKey };

/** Days (keys) with at least `minSec` of practice. */
export function practiceDays(minSec = 60) {
  const { days } = read();
  return Object.keys(days).filter((k) => days[k] >= minSec);
}

export function addPractice(seconds) {
  if (!(seconds > 1)) return;
  const s = read();
  const k = dayKey();
  s.days[k] = (s.days[k] || 0) + Math.min(seconds, 1800);
  try { localStorage.setItem(KEY(), JSON.stringify(s)); } catch { /* ignore */ }
  listeners.forEach((fn) => fn());
}

export function practiceSummary() {
  const { days } = read();
  const today = days[dayKey()] || 0;
  let streak = 0;
  const d = new Date();
  if (!days[dayKey(d)]) d.setDate(d.getDate() - 1); // streak still alive if you practised yesterday
  while (days[dayKey(d)] >= 60) { streak++; d.setDate(d.getDate() - 1); }
  return { todayMin: Math.round(today / 60), streak };
}

export const onStats = (fn) => (listeners.add(fn), () => listeners.delete(fn));
