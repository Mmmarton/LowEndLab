// Player profiles ("accounts"): several people can share one browser, each with
// their own settings, library, practice log and campaign progress. Everything stays
// in localStorage, nothing is sent anywhere. The first profile ('default') keeps
// the original storage keys, so existing data simply becomes that profile's.

const KEY = 'lowEndLab.profiles.v1';
const store = () => (typeof localStorage !== 'undefined' ? localStorage : null);

export const AVATARS = ['🎸', '🎵', '🥁', '🎹', '🦊', '🐼', '🦉', '🐙', '🚀', '⭐', '🔥', '🌊'];

function read() {
  try {
    const d = JSON.parse(store()?.getItem(KEY) || 'null');
    if (d?.list?.length) return d;
  } catch { /* fall through */ }
  return { current: 'default', list: [{ id: 'default', name: 'Player 1', avatar: '🎸', created: Date.now() }] };
}

function write(d) {
  try { store()?.setItem(KEY, JSON.stringify(d)); } catch { /* storage blocked */ }
}

export const listProfiles = () => read().list;
export const currentProfile = () => {
  const d = read();
  return d.list.find((p) => p.id === d.current) || d.list[0];
};

/** Storage key for the current profile (unchanged for the first profile). */
export function scopedKey(base) {
  const id = currentProfile().id;
  return id === 'default' ? base : `${base}@${id}`;
}

export function createProfile(name, avatar = '🎸') {
  const d = read();
  const p = { id: 'p' + Date.now().toString(36), name: name.trim().slice(0, 24) || `Player ${d.list.length + 1}`, avatar, created: Date.now() };
  d.list.push(p);
  write(d);
  return p;
}

export function updateProfile(id, patch) {
  const d = read();
  const p = d.list.find((x) => x.id === id);
  if (p) Object.assign(p, patch, { name: (patch.name ?? p.name).trim().slice(0, 24) || p.name });
  write(d);
}

/** Switch profile. The page reloads so every store re-reads its data. */
export function switchProfile(id, { reload = true } = {}) {
  const d = read();
  if (!d.list.some((p) => p.id === id)) return;
  d.current = id;
  write(d);
  if (reload && typeof location !== 'undefined') location.reload();
}

const SCOPED = ['lowEndLab.settings.v1', 'lowEndLab.library.v1', 'lowEndLab.stats.v1', 'lowEndLab.campaign.v1'];

export function deleteProfile(id) {
  const d = read();
  if (d.list.length < 2) return false;
  d.list = d.list.filter((p) => p.id !== id);
  for (const base of SCOPED) store()?.removeItem(id === 'default' ? base : `${base}@${id}`);
  const wasCurrent = d.current === id;
  if (wasCurrent) d.current = d.list[0].id;
  write(d);
  return wasCurrent;
}

/** Everything a profile owns, as one JSON backup. */
export function exportProfile() {
  const p = currentProfile();
  const data = {};
  for (const base of SCOPED) data[base] = store()?.getItem(scopedKey(base)) ?? null;
  return JSON.stringify({ app: 'low-end-lab', kind: 'profile', version: 1, exported: new Date().toISOString(), profile: p, data }, null, 1);
}

/** Restore a backup as a new profile; returns it. */
export function importProfile(json) {
  const b = typeof json === 'string' ? JSON.parse(json) : json;
  if (b?.kind !== 'profile' || !b.data) throw new Error('Not a Low End Lab profile backup');
  const p = createProfile(b.profile?.name || 'Imported', b.profile?.avatar || '🎸');
  for (const base of SCOPED) if (b.data[base] != null) store()?.setItem(`${base}@${p.id}`, b.data[base]);
  return p;
}
