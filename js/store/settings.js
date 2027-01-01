// User settings persisted in localStorage (per profile).
import { scopedKey } from './profiles.js';

const KEY = scopedKey('lowEndLab.settings.v1');

const DEFAULTS = {
  tuning: 'bass4', // the instrument follows the tuning (bass or guitar)
  tuningBy: { bass: 'bass4', guitar: 'guitar6' }, // last tuning used per instrument
  guide: true, // step-by-step guidance for entry/beginner exercises
  theme: 'dark',
  labels: 'degree', // fretboard labels: 'degree' | 'name'
  view: 'scroll', // tab view: 'scroll' | 'page'
  zoom: 1,
  bassOn: true,
  clickOn: true,
  countIn: true,
  volume: 0.8,
  latencyMs: 120, // mic input latency compensation for Play & Check
  octaveLenient: true, // accept right note in another octave when checking
};

function load() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return { ...DEFAULTS };
  }
}

export const settings = load();
const listeners = new Set();

export function saveSettings(patch) {
  Object.assign(settings, patch);
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* storage full/blocked */ }
  listeners.forEach((fn) => fn(settings, patch));
}

export function onSettings(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
