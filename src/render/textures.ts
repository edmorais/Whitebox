import * as THREE from 'three';

// Procedural textures drawn on canvases at start-up, so the game ships with no
// image assets of its own. Each tile is designed to repeat seamlessly.

export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 1_000_000) / 1_000_000;
  };
}

function canvas(size: number) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  return { c, g };
}

/** Tileable value noise, octaves summed, written into a Float32Array. */
function tileNoise(size: number, cells: number, octaves: number, seed: number): Float32Array {
  const out = new Float32Array(size * size);
  const r = rng(seed);
  let amp = 1;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    const n = cells << o;
    const lattice = new Float32Array(n * n).map(() => r());
    const at = (x: number, y: number) => lattice[((y % n) + n) % n * n + (((x % n) + n) % n)];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * n;
        const fy = (y / size) * n;
        const ix = Math.floor(fx), iy = Math.floor(fy);
        let tx = fx - ix, ty = fy - iy;
        tx = tx * tx * (3 - 2 * tx);
        ty = ty * ty * (3 - 2 * ty);
        const a = at(ix, iy), b = at(ix + 1, iy), c = at(ix, iy + 1), d = at(ix + 1, iy + 1);
        out[y * size + x] += amp * (a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty);
      }
    }
    total += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

function fromNoise(size: number, noise: Float32Array, map: (v: number, i: number) => [number, number, number]) {
  const { c, g } = canvas(size);
  const img = g.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const [r, gg, b] = map(noise[i], i);
    img.data[i * 4] = r;
    img.data[i * 4 + 1] = gg;
    img.data[i * 4 + 2] = b;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

function toTexture(c: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

const S = 512;

function plaster() {
  const n = tileNoise(S, 8, 5, 11);
  return fromNoise(S, n, (v) => {
    const k = 236 + (v - 0.5) * 22;
    return [k, k, k];
  });
}

function concrete() {
  const n = tileNoise(S, 4, 6, 23);
  const r = rng(5);
  return fromNoise(S, n, (v) => {
    let k = 168 + (v - 0.5) * 70;
    if (r() < 0.004) k -= 50;
    return [k, k - 1, k - 3];
  });
}

function planks(base: [number, number, number], seed: number) {
  // 2 m tile: 10 planks of 20 cm, staggered joints.
  const { c, g } = canvas(S);
  const r = rng(seed);
  const rows = 10;
  const h = S / rows;
  const grain = tileNoise(S, 4, 4, seed + 1);
  const img = g.createImageData(S, S);
  for (let row = 0; row < rows; row++) {
    const shade = 0.86 + r() * 0.24;
    const joint = Math.floor(r() * S);
    for (let y = Math.floor(row * h); y < Math.floor((row + 1) * h); y++) {
      for (let x = 0; x < S; x++) {
        const i = y * S + x;
        const gv = grain[(Math.floor(y * 0.2 + row * 37) % S) * S + x];
        const stripe = Math.sin((y / h) * Math.PI * 6 + gv * 14) * 0.06;
        let k = shade * (0.94 + stripe + (gv - 0.5) * 0.18);
        if (y % h < 1.5 || Math.abs(x - joint) < 1.2) k *= 0.55;
        img.data[i * 4] = Math.min(255, base[0] * k);
        img.data[i * 4 + 1] = Math.min(255, base[1] * k);
        img.data[i * 4 + 2] = Math.min(255, base[2] * k);
        img.data[i * 4 + 3] = 255;
      }
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

function marble() {
  const n = tileNoise(S, 3, 6, 41);
  const n2 = tileNoise(S, 6, 4, 42);
  return fromNoise(S, n, (v, i) => {
    const x = i % S;
    const vein = Math.abs(Math.sin((x / S) * Math.PI * 4 + v * 18 + n2[i] * 6));
    const line = Math.pow(1 - vein, 14);
    const k = 238 - line * 120 - (n2[i] - 0.5) * 16;
    return [k, k - 1, k - 4];
  });
}

function brick() {
  const { c, g } = canvas(S);
  const r = rng(77);
  g.fillStyle = '#b9b2a6';
  g.fillRect(0, 0, S, S);
  // 2 m tile: 9 bricks across, 30 courses.
  const cols = 9, rows = 30;
  const bw = S / cols, bh = S / rows;
  const m = 1.6;
  for (let y = 0; y < rows; y++) {
    const off = y % 2 ? bw / 2 : 0;
    for (let x = -1; x < cols + 1; x++) {
      const hue = 0.92 + r() * 0.2;
      const rr = 150 * hue, gg = 70 * hue, bb = 52 * hue;
      g.fillStyle = `rgb(${rr | 0},${gg | 0},${bb | 0})`;
      g.fillRect(x * bw + off + m, y * bh + m, bw - m * 2, bh - m * 2);
    }
  }
  const n = tileNoise(S, 16, 3, 78);
  const img = g.getImageData(0, 0, S, S);
  for (let i = 0; i < S * S; i++) {
    const k = 0.85 + n[i] * 0.3;
    img.data[i * 4] *= k;
    img.data[i * 4 + 1] *= k;
    img.data[i * 4 + 2] *= k;
  }
  g.putImageData(img, 0, 0);
  return c;
}

function terrazzo() {
  const n = tileNoise(S, 8, 3, 91);
  const c = fromNoise(S, n, (v) => {
    const k = 222 + (v - 0.5) * 14;
    return [k, k - 2, k - 6];
  });
  const g = c.getContext('2d')!;
  const r = rng(92);
  const chips = ['#8f8a80', '#5d5a55', '#c9b8a0', '#a9a39a', '#d8d2c6', '#7a6a5a'];
  for (let i = 0; i < 2200; i++) {
    g.fillStyle = chips[Math.floor(r() * chips.length)];
    const x = r() * S, y = r() * S, s = 1 + r() * 5;
    g.beginPath();
    g.ellipse(x, y, s, s * (0.5 + r() * 0.5), r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  return c;
}

function brushed() {
  const n = tileNoise(S, 64, 2, 101);
  return fromNoise(S, n, (v, i) => {
    const y = Math.floor(i / S);
    const k = 225 + (v - 0.5) * 20 + Math.sin(y * 1.7) * 3;
    return [k, k, k];
  });
}

/** Neutral ground detail; terrain vertex colours give the hue. */
function detail() {
  const n = tileNoise(S, 8, 6, 120);
  const r = rng(121);
  return fromNoise(S, n, (v) => {
    const k = 170 + v * 70 + (r() - 0.5) * 26;
    return [k, k, k];
  });
}

/** Wind ripples for sand. */
function ripples() {
  const n = tileNoise(S, 6, 5, 130);
  const r = rng(131);
  return fromNoise(S, n, (v, i) => {
    const x = i % S, y = Math.floor(i / S);
    const rip = Math.sin((y / S) * Math.PI * 2 * 24 + Math.sin((x / S) * Math.PI * 2 * 2) * 3 + v * 9) * 10;
    const k = 205 + v * 40 + rip + (r() - 0.5) * 14;
    return [k, k, k];
  });
}

function paving() {
  const { c, g } = canvas(S);
  const r = rng(140);
  const n = tileNoise(S, 8, 4, 141);
  const img = g.createImageData(S, S);
  const tiles = 4; // 4 m tile → 1 m slabs
  const t = S / tiles;
  const shades = Array.from({ length: tiles * tiles }, () => 0.9 + r() * 0.16);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = y * S + x;
      const tx = Math.floor(x / t), ty = Math.floor(y / t);
      let k = (170 + n[i] * 40) * shades[ty * tiles + tx];
      if (x % t < 2 || y % t < 2) k *= 0.6;
      img.data[i * 4] = k;
      img.data[i * 4 + 1] = k * 0.98;
      img.data[i * 4 + 2] = k * 0.94;
      img.data[i * 4 + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

function asphalt() {
  const n = tileNoise(S, 32, 3, 150);
  return fromNoise(S, n, (v) => {
    const k = 58 + v * 26;
    return [k, k, k + 2];
  });
}

const cache = new Map<string, THREE.Texture>();

export type TexId =
  | 'plaster' | 'concrete' | 'oak' | 'walnut' | 'marble' | 'brick' | 'terrazzo' | 'metal'
  | 'detail' | 'ripples' | 'paving' | 'asphalt';

export function texture(id: TexId): THREE.Texture {
  let t = cache.get(id);
  if (t) return t;
  const make: Record<TexId, () => HTMLCanvasElement> = {
    plaster, concrete, marble, brick, terrazzo,
    oak: () => planks([196, 150, 104], 61),
    walnut: () => planks([116, 78, 52], 62),
    metal: brushed,
    detail, ripples, paving, asphalt,
  };
  t = toTexture(make[id]());
  cache.set(id, t);
  return t;
}

/** Tileable normal map for water ripples, made from noise. */
export function waterNormals(): THREE.Texture {
  const key = 'waterN';
  const hit = cache.get(key);
  if (hit) return hit;
  const size = 256;
  const h = tileNoise(size, 8, 5, 200);
  const { c, g } = canvas(size);
  const img = g.createImageData(size, size);
  const at = (x: number, y: number) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * 6;
      const dy = (at(x, y + 1) - at(x, y - 1)) * 6;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      img.data[i] = ((-dx / len) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((-dy / len) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = toTexture(c, false);
  cache.set(key, t);
  return t;
}

/**
 * Building facade: a window grid on a wall colour, plus a matching emissive map
 * with some windows lit for the night.
 */
export function facade(style: 'glass' | 'office' | 'brick' | 'stucco', seed: number): { map: THREE.Texture; emissive: THREE.Texture } {
  const key = 'facade:' + style + seed;
  const hit = cache.get(key);
  if (hit) return { map: hit, emissive: cache.get(key + ':e')! };
  const size = 512;
  const { c, g } = canvas(size);
  const e = canvas(size);
  const r = rng(seed);
  // tile = 4 bays × 4 floors
  const bays = 4, floors = 4;
  const bw = size / bays, fh = size / floors;
  const wall = { glass: '#5e6d78', office: '#b8b4ac', brick: '#8a4a3a', stucco: '#d9cdb8' }[style];
  g.fillStyle = wall;
  g.fillRect(0, 0, size, size);
  e.g.fillStyle = '#000';
  e.g.fillRect(0, 0, size, size);
  for (let fy = 0; fy < floors; fy++) {
    for (let bx = 0; bx < bays; bx++) {
      let x0: number, y0: number, w: number, h: number;
      if (style === 'glass') { x0 = bx * bw + 3; y0 = fy * fh + 6; w = bw - 6; h = fh - 14; }
      else if (style === 'office') { x0 = bx * bw + 10; y0 = fy * fh + 22; w = bw - 20; h = fh - 44; }
      else { x0 = bx * bw + 34; y0 = fy * fh + 26; w = bw - 68; h = fh - 52; }
      const sky = 60 + r() * 50;
      const grad = g.createLinearGradient(0, y0, 0, y0 + h);
      grad.addColorStop(0, `rgb(${sky * 0.8},${sky * 0.95},${sky * 1.15})`);
      grad.addColorStop(1, `rgb(${sky * 0.45},${sky * 0.55},${sky * 0.7})`);
      g.fillStyle = grad;
      g.fillRect(x0, y0, w, h);
      if (style !== 'glass') {
        g.fillStyle = 'rgba(255,255,255,0.18)';
        g.fillRect(x0, y0 + h, w, 3);
      }
      if (r() < 0.3) {
        const warm = r() < 0.8;
        const k = 0.55 + r() * 0.45;
        e.g.fillStyle = warm ? `rgb(${255 * k},${(170 + r() * 40) * k},${(90 + r() * 50) * k})` : `rgb(${190 * k},${210 * k},${255 * k})`;
        e.g.fillRect(x0, y0, w, h);
      }
    }
  }
  if (style === 'glass') {
    g.fillStyle = '#2b3238';
    for (let bx = 0; bx <= bays; bx++) g.fillRect(bx * bw - 2, 0, 4, size);
    for (let fy = 0; fy <= floors; fy++) g.fillRect(0, fy * fh - 5, size, 10);
  }
  const map = toTexture(c);
  const emissive = toTexture(e.c);
  cache.set(key, map);
  cache.set(key + ':e', emissive);
  return { map, emissive };
}
