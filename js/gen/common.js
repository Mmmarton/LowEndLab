// Helpers shared by generators: picking keys/tempos, titles and the info panel.

import { techniquesUsed } from './phrase.js';
import { levelName } from '../core/lick.js';

/** Per-level value: pick(level, { beginner, intermediate, advanced }) */
export const byLevel = (difficulty, table) => table[difficulty] ?? (difficulty === 'entry' ? table.beginner : null) ?? table.intermediate ?? table.beginner;

export const pickTonic = (rng, opt, tonics) => (opt == null || opt === 'random' ? rng.pick(tonics) : Number(opt));

export const pickBpm = (rng, [lo, hi]) => Math.round(rng.int(lo, hi) / 2) * 2;

export const titleFrom = (rng, [adjs, nouns]) => `${rng.pick(adjs)} ${rng.pick(nouns)}`;

export function feelLabel(swing) {
  if (swing >= 0.8) return 'Shuffle (swung 8ths)';
  if (swing > 0) return 'Light swing';
  return 'Straight';
}

/** Standard facts shown above every exercise. Generators can append their own. */
export function baseInfo({ key, position, difficulty, swing = 0, notes = [], extra = [] }) {
  const info = [
    { label: 'Key', value: key.name },
    { label: 'Scale', value: key.scaleName },
  ];
  if (position) info.push({ label: 'Shape', value: `${position.name} · ${position.detail}` });
  info.push({ label: 'Feel', value: feelLabel(swing) });
  info.push({ label: 'Level', value: levelName(difficulty) });
  const tech = techniquesUsed(notes);
  if (tech.length) info.push({ label: 'Techniques', value: tech.join(', ') });
  return info.concat(extra);
}

/** Extend the last note so a phrase ends with a satisfying ring instead of a gap. */
export function sustainLast(notes, endBeat, maxLen = 2) {
  const last = notes[notes.length - 1];
  if (last) last.d = Math.min(maxLen, Math.max(last.d, endBeat - last.t));
  return notes;
}
