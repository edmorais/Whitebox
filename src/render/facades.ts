import * as THREE from 'three';
import { rng } from './textures';

// Procedural building facades. Each style is one repeating tile drawn on a
// canvas, plus an emissive map (lit windows at night) and a roughness map
// (glass is glossy, walls are matte), so towers mirror the sky only in their
// windows.

export type FacadeId =
  | 'glassBlue' | 'glassTeal' | 'glassBronze' | 'glassDark' | 'glassSilver'
  | 'ribbon' | 'office' | 'grid' | 'limestone' | 'deco'
  | 'brickRed' | 'brickBrown' | 'stucco' | 'residential' | 'balcony'
  | 'shop' | 'lobby' | 'stone';

export interface FacadeSpec {
  /** Tile size in metres (width along the wall, height). */
  tileW: number;
  tileH: number;
  wall: string;
  /** Masonry pattern drawn on the wall. */
  texture?: 'brick' | 'stone' | 'panel' | 'none';
  /** Glass tones, top and bottom of a pane. */
  glass: [string, string];
  bays: number;
  floors: number;
  /** Window size as a fraction of the bay and of the floor. */
  winW: number;
  winH: number;
  /** Bottom of the window above the floor line, as a fraction of the floor. */
  sill: number;
  /** Vertical glazing bars per window. */
  bars: number;
  frame: string;
  /** Floor-to-floor glass with spandrel bands. */
  curtain?: boolean;
  spandrel?: string;
  /** Vertical piers between bays (art deco, limestone). */
  piers?: string;
  /** Horizontal slab edges (balconies, ribbon windows). */
  slab?: string;
  /** Fraction of windows lit at night. */
  lit: number;
  /** Glass metalness for reflections. */
  metal: number;
}

const F = 3.5; // storey height

export const FACADES: Record<FacadeId, FacadeSpec> = {
  glassBlue: { tileW: 12, tileH: 4 * F, wall: '#2d3a46', glass: ['#7f9bb3', '#2f4458'], bays: 4, floors: 4, winW: 0.96, winH: 0.84, sill: 0.04, bars: 1, frame: '#1f262c', curtain: true, spandrel: '#3a4b5a', lit: 0.32, metal: 0.55 },
  glassTeal: { tileW: 12, tileH: 4 * F, wall: '#24403f', glass: ['#86b3b0', '#2c4f50'], bays: 6, floors: 4, winW: 0.94, winH: 0.9, sill: 0.02, bars: 0, frame: '#1b2a2a', curtain: true, spandrel: '#2f4a49', lit: 0.3, metal: 0.55 },
  glassBronze: { tileW: 12, tileH: 4 * F, wall: '#3a2f25', glass: ['#a08868', '#3b2f22'], bays: 4, floors: 4, winW: 0.95, winH: 0.8, sill: 0.06, bars: 1, frame: '#2a221b', curtain: true, spandrel: '#4a3c2e', lit: 0.28, metal: 0.6 },
  glassDark: { tileW: 12, tileH: 4 * F, wall: '#1c1f23', glass: ['#5d6873', '#16191d'], bays: 8, floors: 4, winW: 0.92, winH: 0.92, sill: 0.02, bars: 0, frame: '#111316', curtain: true, spandrel: '#22262b', lit: 0.25, metal: 0.65 },
  glassSilver: { tileW: 12, tileH: 4 * F, wall: '#8a929a', glass: ['#b9c6d1', '#5a6774'], bays: 4, floors: 4, winW: 0.9, winH: 0.72, sill: 0.12, bars: 2, frame: '#9aa3ab', curtain: true, spandrel: '#a7afb6', lit: 0.3, metal: 0.5 },
  ribbon: { tileW: 12, tileH: 4 * F, wall: '#e4e1da', texture: 'panel', glass: ['#7c94a8', '#34465a'], bays: 1, floors: 4, winW: 0.98, winH: 0.46, sill: 0.3, bars: 8, frame: '#3a4046', slab: '#f2efe8', lit: 0.3, metal: 0.4 },
  office: { tileW: 12, tileH: 4 * F, wall: '#b7b2a8', texture: 'panel', glass: ['#7088a0', '#2c3b4c'], bays: 4, floors: 4, winW: 0.72, winH: 0.56, sill: 0.22, bars: 1, frame: '#55595e', lit: 0.32, metal: 0.35 },
  grid: { tileW: 12, tileH: 4 * F, wall: '#cfcac0', texture: 'panel', glass: ['#6f8496', '#2a3644'], bays: 6, floors: 4, winW: 0.62, winH: 0.62, sill: 0.18, bars: 0, frame: '#9a958c', lit: 0.3, metal: 0.3 },
  limestone: { tileW: 12, tileH: 4 * F, wall: '#d6c8ad', texture: 'stone', glass: ['#6d7f8e', '#27323d'], bays: 6, floors: 4, winW: 0.5, winH: 0.58, sill: 0.2, bars: 1, frame: '#3d3d3a', piers: '#e1d5bd', lit: 0.3, metal: 0.25 },
  deco: { tileW: 12, tileH: 4 * F, wall: '#c9b48e', texture: 'stone', glass: ['#5f7183', '#222b34'], bays: 4, floors: 4, winW: 0.42, winH: 0.7, sill: 0.14, bars: 2, frame: '#2e2b26', piers: '#d8c6a2', spandrel: '#8c7656', lit: 0.3, metal: 0.25 },
  brickRed: { tileW: 12, tileH: 4 * F, wall: '#8e4636', texture: 'brick', glass: ['#6b7d8c', '#26303a'], bays: 4, floors: 4, winW: 0.42, winH: 0.56, sill: 0.2, bars: 1, frame: '#ece6da', lit: 0.36, metal: 0.2 },
  brickBrown: { tileW: 12, tileH: 4 * F, wall: '#6a4a38', texture: 'brick', glass: ['#6b7d8c', '#26303a'], bays: 5, floors: 4, winW: 0.46, winH: 0.58, sill: 0.2, bars: 2, frame: '#d9d2c4', lit: 0.36, metal: 0.2 },
  stucco: { tileW: 12, tileH: 4 * F, wall: '#e2d6bf', texture: 'none', glass: ['#6f8291', '#2a343e'], bays: 4, floors: 4, winW: 0.38, winH: 0.55, sill: 0.22, bars: 1, frame: '#5f4a3a', lit: 0.38, metal: 0.2 },
  residential: { tileW: 12, tileH: 4 * F, wall: '#d8d2c6', texture: 'panel', glass: ['#7688a0', '#2c3848'], bays: 4, floors: 4, winW: 0.55, winH: 0.5, sill: 0.25, bars: 1, frame: '#f4f2ee', slab: '#c3bdb2', lit: 0.4, metal: 0.25 },
  balcony: { tileW: 12, tileH: 4 * F, wall: '#e9e5dd', texture: 'panel', glass: ['#7f93a8', '#33445a'], bays: 3, floors: 4, winW: 0.8, winH: 0.66, sill: 0.08, bars: 3, frame: '#4a4e53', slab: '#f6f4ef', lit: 0.4, metal: 0.3 },
  shop: { tileW: 12, tileH: 4.5, wall: '#2d2b29', texture: 'none', glass: ['#8fa2b0', '#2c3036'], bays: 3, floors: 1, winW: 0.86, winH: 0.62, sill: 0.08, bars: 1, frame: '#1c1b1a', lit: 0.75, metal: 0.4 },
  lobby: { tileW: 12, tileH: 4.5, wall: '#1f2328', texture: 'none', glass: ['#a7b6c2', '#3a4550'], bays: 4, floors: 1, winW: 0.96, winH: 0.86, sill: 0.04, bars: 0, frame: '#14171a', lit: 0.85, metal: 0.5 },
  stone: { tileW: 6, tileH: 6, wall: '#cfc6b6', texture: 'stone', glass: ['#000', '#000'], bays: 0, floors: 0, winW: 0, winH: 0, sill: 0, bars: 0, frame: '#000', lit: 0, metal: 0 },
};

const W = 512;

function noise(g: CanvasRenderingContext2D, w: number, h: number, r: () => number, amount: number) {
  const img = g.getImageData(0, 0, w, h);
  for (let i = 0; i < img.data.length; i += 4) {
    const k = 1 + (r() - 0.5) * amount;
    img.data[i] *= k;
    img.data[i + 1] *= k;
    img.data[i + 2] *= k;
  }
  g.putImageData(img, 0, 0);
}

function shade(hex: string, k: number) {
  const c = new THREE.Color(hex);
  return `rgb(${Math.min(255, c.r * 255 * k) | 0},${Math.min(255, c.g * 255 * k) | 0},${Math.min(255, c.b * 255 * k) | 0})`;
}

function drawWall(g: CanvasRenderingContext2D, s: FacadeSpec, w: number, h: number, r: () => number) {
  g.fillStyle = s.wall;
  g.fillRect(0, 0, w, h);
  const pxPerM = w / s.tileW;
  if (s.texture === 'brick') {
    const bw = 0.24 * pxPerM, bh = 0.075 * pxPerM;
    for (let y = 0, row = 0; y < h; y += bh, row++) {
      for (let x = row % 2 ? -bw / 2 : 0; x < w; x += bw) {
        g.fillStyle = shade(s.wall, 0.85 + r() * 0.3);
        g.fillRect(x + 0.6, y + 0.6, bw - 1.2, bh - 1.2);
      }
    }
  } else if (s.texture === 'stone') {
    const bh = 0.6 * pxPerM;
    for (let y = 0, row = 0; y < h; y += bh, row++) {
      const bw = (1.2 + r() * 0.6) * pxPerM;
      for (let x = row % 2 ? -bw / 3 : 0; x < w; x += bw) {
        g.fillStyle = shade(s.wall, 0.93 + r() * 0.12);
        g.fillRect(x + 0.7, y + 0.7, bw - 1.4, bh - 1.4);
      }
    }
  } else if (s.texture === 'panel') {
    const pw = 1.5 * pxPerM;
    g.fillStyle = shade(s.wall, 0.86);
    for (let x = 0; x < w; x += pw) g.fillRect(x, 0, 1, h);
  }
  noise(g, w, h, r, 0.08);
}

export interface FacadeTextures {
  map: THREE.Texture;
  emissive: THREE.Texture;
  rough: THREE.Texture;
}

const cache = new Map<string, FacadeTextures>();

export function facadeTextures(id: FacadeId, seed: number): FacadeTextures {
  const key = id + ':' + seed;
  const hit = cache.get(key);
  if (hit) return hit;
  const s = FACADES[id];
  const h = Math.round((W * s.tileH) / s.tileW);
  const mk = () => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = h;
    return { c, g: c.getContext('2d', { willReadFrequently: true })! };
  };
  const base = mk(), em = mk(), ro = mk();
  const r = rng(seed * 7919 + id.length * 31);
  drawWall(base.g, s, W, h, r);
  em.g.fillStyle = '#000';
  em.g.fillRect(0, 0, W, h);
  ro.g.fillStyle = 'rgb(225,225,225)';
  ro.g.fillRect(0, 0, W, h);

  const bw = s.bays ? W / s.bays : W;
  const fh = s.floors ? h / s.floors : h;

  if (s.curtain) {
    // Spandrel band at every floor line, glass between.
    base.g.fillStyle = s.spandrel ?? s.wall;
    base.g.fillRect(0, 0, W, h);
  }
  if (s.slab) {
    base.g.fillStyle = s.slab;
    for (let f = 0; f < s.floors; f++) base.g.fillRect(0, f * fh + fh - fh * 0.07, W, fh * 0.07);
  }

  for (let f = 0; f < s.floors; f++) {
    // Lit windows cluster by floor at night, and some floors are dark.
    const floorLit = r() < 0.28 ? 0.02 : s.lit * 0.75 * (0.3 + r() * 1.3);
    const coolFloor = r() < (s.curtain || s.texture === 'panel' ? 0.55 : 0.12);
    for (let b = 0; b < s.bays; b++) {
      const ww = bw * s.winW, wh = fh * s.winH;
      const x0 = b * bw + (bw - ww) / 2;
      // Canvas y grows downward; the floor line is at the bottom of each row.
      const y1 = (f + 1) * fh - fh * s.sill;
      const y0 = y1 - wh;
      const tone = 0.82 + r() * 0.36;
      const grad = base.g.createLinearGradient(0, y0, 0, y1);
      grad.addColorStop(0, shade(s.glass[0], tone));
      grad.addColorStop(1, shade(s.glass[1], tone));
      base.g.fillStyle = grad;
      base.g.fillRect(x0, y0, ww, wh);
      // Blinds and curtains: a lighter band at the top of some panes.
      if (r() < (s.curtain ? 0.2 : 0.35)) {
        base.g.fillStyle = `rgba(${200 + r() * 30},${192 + r() * 30},${180 + r() * 30},${0.12 + r() * 0.28})`;
        base.g.fillRect(x0, y0, ww, wh * (0.15 + r() * 0.6));
      }
      // Glazing bars and frame.
      base.g.fillStyle = s.frame;
      const fw = Math.max(1.2, bw * 0.012);
      for (let k = 1; k <= s.bars; k++) base.g.fillRect(x0 + (ww * k) / (s.bars + 1) - fw / 2, y0, fw, wh);
      base.g.strokeStyle = s.frame;
      base.g.lineWidth = fw * 1.4;
      base.g.strokeRect(x0, y0, ww, wh);
      ro.g.fillStyle = 'rgb(28,28,28)';
      ro.g.fillRect(x0, y0, ww, wh);
      if (r() < floorLit) {
        const warm = coolFloor ? r() < 0.15 : r() < 0.85;
        const k = 0.45 + r() * 0.55;
        em.g.fillStyle = warm ? `rgb(${255 * k},${(168 + r() * 50) * k},${(92 + r() * 50) * k})` : `rgb(${(185 + r() * 30) * k},${(205 + r() * 30) * k},${255 * k})`;
        em.g.fillRect(x0, y0, ww, wh);
        // Blinds dim part of a lit window.
        if (r() < 0.4) {
          em.g.fillStyle = 'rgba(0,0,0,0.55)';
          em.g.fillRect(x0, y0, ww, wh * (0.2 + r() * 0.5));
        }
      }
    }
  }
  if (s.piers) {
    base.g.fillStyle = s.piers;
    const pw = bw * 0.14;
    for (let b = 0; b <= s.bays; b++) base.g.fillRect(b * bw - pw / 2, 0, pw, h);
    ro.g.fillStyle = 'rgb(225,225,225)';
    for (let b = 0; b <= s.bays; b++) ro.g.fillRect(b * bw - pw / 2, 0, pw, h);
  }
  if (s.curtain) {
    // Mullions.
    base.g.fillStyle = s.frame;
    for (let b = 0; b <= s.bays; b++) base.g.fillRect(b * bw - 1.5, 0, 3, h);
  }

  const tex = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const out = { map: tex(base.c, true), emissive: tex(em.c, true), rough: tex(ro.c, false) };
  cache.set(key, out);
  return out;
}
