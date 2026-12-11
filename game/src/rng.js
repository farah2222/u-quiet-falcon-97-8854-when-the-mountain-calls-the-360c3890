// Seeded random numbers for When the Mountain Calls.
// mulberry32: small, fast, deterministic. One seed drives the whole run:
// the pass, the quest, the enemies and every roll, so a seed always replays
// the same mountain.
export function hashSeed(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A tiny RNG bundle: next() in [0,1), int(n), pick(array), chance(p). */
export function makeRng(seed) {
  const next = mulberry32(typeof seed === 'number' ? seed : hashSeed(String(seed)));
  return {
    next,
    int(n) {
      return Math.floor(next() * n);
    },
    range(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    },
    pick(array) {
      return array[Math.floor(next() * array.length)];
    },
    chance(p) {
      return next() < p;
    },
    shuffle(array) {
      const copy = array.slice();
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(next() * (i + 1));
        const tmp = copy[i];
        copy[i] = copy[j];
        copy[j] = tmp;
      }
      return copy;
    },
  };
}
