// A small deterministic random source so a seed always replays the same
// garden: the same pests, the same rain, the same weeds.

/** Mulberry32: a tiny seeded generator with a long, even period. */
export function createRandom(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  return {
    /** A float in [0, 1). */
    next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let value = state;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    },
    /** An integer in [0, max). */
    int(max) {
      return Math.floor(this.next() * max);
    },
    /** True with the given probability. */
    chance(probability) {
      return this.next() < probability;
    },
    /** Pick one element of an array. */
    pick(list) {
      return list[this.int(list.length)];
    },
  };
}
