import test from 'node:test';
import assert from 'node:assert/strict';

function memStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), keys: () => [...m.keys()] };
}

test('profiles keep data apart; the first profile keeps the original keys', async () => {
  globalThis.localStorage = memStorage();
  const P = await import('../js/store/profiles.js');
  assert.equal(P.currentProfile().id, 'default');
  assert.equal(P.scopedKey('lowEndLab.library.v1'), 'lowEndLab.library.v1');
  localStorage.setItem('lowEndLab.campaign.v1', '{"xp":40}');
  const p = P.createProfile('  Sam  ', '🦊');
  assert.equal(p.name, 'Sam');
  P.switchProfile(p.id, { reload: false });
  assert.equal(P.currentProfile().name, 'Sam');
  assert.equal(P.scopedKey('lowEndLab.campaign.v1'), `lowEndLab.campaign.v1@${p.id}`);
  const { getProgress, recordResult } = await import('../js/campaign/progress.js');
  assert.equal(getProgress().xp, 0, 'new profile starts fresh');
  recordResult({ lessonId: 'b-meet', stars: 2, xp: 15, kind: 'lesson', instrument: 'bass' });
  assert.equal(getProgress().xp, 15);
  // backup round trip creates a new profile with the same progress
  const backup = P.exportProfile();
  const copy = P.importProfile(backup);
  P.switchProfile(copy.id, { reload: false });
  assert.equal(getProgress().xp, 15);
  P.switchProfile('default', { reload: false });
  assert.equal(getProgress().xp, 40, 'default profile untouched');
  assert.equal(P.deleteProfile(p.id), false);
  assert.equal(localStorage.getItem(`lowEndLab.campaign.v1@${p.id}`), null);
  assert.equal(P.listProfiles().length, 2);
  delete globalThis.localStorage;
});
