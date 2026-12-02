// Small seeded 2D gradient noise for terrain and prop scattering.

function hash(x: number, y: number, seed: number) {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return h;
}

function grad(ix: number, iy: number, seed: number, x: number, y: number) {
  const h = hash(ix, iy, seed) & 7;
  const gx = [1, -1, 1, -1, 1.4, -1.4, 0, 0][h];
  const gy = [1, 1, -1, -1, 0, 0, 1.4, -1.4][h];
  return gx * (x - ix) + gy * (y - iy);
}

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** Perlin-style noise in about −1..1. */
export function noise2(x: number, y: number, seed = 0): number {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const x1 = x0 + 1, y1 = y0 + 1;
  const u = fade(x - x0), v = fade(y - y0);
  const a = grad(x0, y0, seed, x, y), b = grad(x1, y0, seed, x, y);
  const c = grad(x0, y1, seed, x, y), d = grad(x1, y1, seed, x, y);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 0.9;
}

export function fbm(x: number, y: number, octaves = 4, seed = 0): number {
  let s = 0, a = 0.5, f = 1, n = 0;
  for (let i = 0; i < octaves; i++) {
    s += a * noise2(x * f, y * f, seed + i * 17);
    n += a;
    a *= 0.5;
    f *= 2.03;
  }
  return s / n;
}

export function ridged(x: number, y: number, octaves = 4, seed = 0): number {
  let s = 0, a = 0.5, f = 1, n = 0;
  for (let i = 0; i < octaves; i++) {
    s += a * (1 - Math.abs(noise2(x * f, y * f, seed + i * 31)));
    n += a;
    a *= 0.5;
    f *= 2.1;
  }
  return s / n;
}

export function smoothstep(a: number, b: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Distance outside the flat building plot (a square around the build volume). */
export function plotDistance(x: number, z: number, half = 66): number {
  const dx = Math.max(0, Math.abs(x) - half);
  const dz = Math.max(0, Math.abs(z) - half);
  return Math.hypot(dx, dz);
}
