// Small seeded random generator (mulberry32). Its state is saved, so a resumed game deals the same stacks.

function makeRng(seed) {
  let s = seed >>> 0;
  const rng = {
    next() {
      s = (s + 0x6D2B79F5) >>> 0;
      let x = s;
      x = Math.imul(x ^ (x >>> 15), x | 1);
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    },
    int(min, max) {
      return min + Math.floor(rng.next() * (max - min + 1));
    },
    pick(list) {
      return list[Math.floor(rng.next() * list.length)];
    },
    weighted(weights) {
      let total = 0;
      for (const w of weights) total += w;
      let r = rng.next() * total;
      for (let i = 0; i < weights.length; i++) {
        r -= weights[i];
        if (r < 0) return i;
      }
      return weights.length - 1;
    },
    get state() { return s; },
    set state(v) { s = v >>> 0; },
  };
  return rng;
}

function seedFor(level, attempt) {
  // Same level and attempt always give the same game.
  let h = 2166136261 >>> 0;
  const str = 'hexa-bloom:' + level + ':' + (attempt || 0);
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}
