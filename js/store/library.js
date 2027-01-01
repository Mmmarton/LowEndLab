// Saved licks, persisted in localStorage. Each item wraps a lick with extras
// (best score, rating, note). Storage is injectable so tests can run in Node.

import { validateLick } from '../core/lick.js';
import { scopedKey } from './profiles.js';

const BASE = 'lowEndLab.library.v1';
let storage = typeof localStorage !== 'undefined' ? localStorage : null;
let memory = '[]';

export function setStorage(s) {
  storage = s;
}

function read() {
  try {
    return JSON.parse((storage ? storage.getItem(scopedKey(BASE)) : memory) || '[]');
  } catch {
    return [];
  }
}

function write(items) {
  const json = JSON.stringify(items);
  if (storage) storage.setItem(scopedKey(BASE), json);
  else memory = json;
  listeners.forEach((fn) => fn(items));
}

const listeners = new Set();
export const onLibrary = (fn) => (listeners.add(fn), () => listeners.delete(fn));

export const listLibrary = () => read().sort((a, b) => b.savedAt - a.savedAt);
export const getItem = (id) => read().find((i) => i.id === id) || null;
export const isSaved = (lickId) => read().some((i) => i.lick.id === lickId);

export function addToLibrary(lick, extra = {}) {
  const items = read();
  const existing = items.find((i) => i.lick.id === lick.id);
  if (existing) {
    existing.lick = lick;
    Object.assign(existing, extra);
    write(items);
    return existing;
  }
  const item = { id: lick.id, savedAt: Date.now(), lick, best: null, rating: 0, note: '', ...extra };
  items.push(item);
  write(items);
  return item;
}

export function updateItem(id, patch) {
  const items = read();
  const it = items.find((i) => i.id === id);
  if (!it) return null;
  Object.assign(it, patch);
  write(items);
  return it;
}

/** Record a Play & Check score; keeps the best one. Returns true if it's a new best. */
export function recordScore(lickId, score, bpm) {
  const items = read();
  const it = items.find((i) => i.lick.id === lickId);
  if (!it) return false;
  const better = !it.best || score > it.best.score || (score === it.best.score && bpm > it.best.bpm);
  if (better) {
    it.best = { score, bpm, date: Date.now() };
    write(items);
  }
  return better;
}

export function removeFromLibrary(id) {
  write(read().filter((i) => i.id !== id));
}

export function exportLibrary() {
  return JSON.stringify({ app: 'low-end-lab', version: 1, exported: new Date().toISOString(), items: read() }, null, 1);
}

/** Merge items from an exported file. Returns { added, skipped }. */
export function importLibrary(json) {
  const data = typeof json === 'string' ? JSON.parse(json) : json;
  const incoming = Array.isArray(data) ? data : data.items || [];
  const items = read();
  let added = 0, skipped = 0;
  for (const it of incoming) {
    if (!it?.lick || validateLick(it.lick).length || items.some((x) => x.id === it.id)) { skipped++; continue; }
    items.push({ best: null, rating: 0, note: '', ...it });
    added++;
  }
  write(items);
  return { added, skipped };
}
