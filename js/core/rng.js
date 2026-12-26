// Seeded random number generator (mulberry32) with musical helpers.
// Seeds make every generated lick reproducible: same seed + options = same lick.

export function newSeed() {
  return (Math.random() * 2 ** 32) >>> 0;
}

export function createRng(seed = newSeed()) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rng = {
    seed,
    next,
    /** integer in [lo, hi] inclusive */
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    chance: (p) => next() < p,
    /** pairs: [[value, weight], ...] or {value: weight} */
    weighted(pairs) {
      const list = Array.isArray(pairs) ? pairs : Object.entries(pairs);
      const total = list.reduce((s, [, w]) => s + w, 0);
      let r = next() * total;
      for (const [v, w] of list) {
        if ((r -= w) < 0) return v;
      }
      return list[list.length - 1][0];
    },
    shuffle(arr) {
      const a = arr.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    },
  };
  return rng;
}
