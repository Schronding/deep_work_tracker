// Repeatable random numbers for the tests: the same seed always gives the same history.
// (mulberry32. A simpler "multiply and add" generator repeats itself in the low bits, and
// tests built on it looked random but kept trying the same few cases.)
export function randomFrom(seed: number) {
  return (n: number): number => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };
}
