import { PIECES } from '../core/catalog';
import { newId } from '../core/grid';
import { FRAME_WIDTH } from '../core/placement';
import { emptyDoc } from '../core/serialize';
import type {
  ArtRecord, EnvId, Face, Fixture, FixtureKind, FrameStyle, GalleryDoc, MaterialId, Painting, Piece, PieceKind, Rot, Vec3,
} from '../core/types';
import ART from './art.json';

// A small construction kit for the preset galleries. Coordinates are metres
// on the build grid; walls and slabs use 2 m modules, so keep x and z even.

interface ArtJson {
  qid: string; title: string; artist?: string; date?: string; file: string;
  realW: number | null; realH: number | null; thumb: string; full: string; pageUrl: string; aspect: number; license?: string;
}
const art = ART as unknown as Record<string, ArtJson>;
export type ArtKey = string;

export const hasArt = (key: string): key is ArtKey => !!art[key]?.thumb;

/** Corrections for labels that are wrong or vandalised on Wikidata. */
const TITLE_FIX: Record<string, string> = {
  wanderer: 'Wanderer above the Sea of Fog',
};

export function artRecord(key: ArtKey): ArtRecord {
  const a = art[key];
  return {
    qid: a.qid, file: a.file, title: TITLE_FIX[key] ?? a.title, artist: a.artist, date: a.date, license: a.license,
    thumb: a.thumb, full: a.full, pageUrl: a.pageUrl, realW: a.realW, realH: a.realH, aspect: a.aspect,
  };
}

/**
 * Long side in metres for works Wikidata has no size for: ukiyo-e sheets are
 * standard ōban prints, and Kuniyoshi's Takiyasha is a three-sheet triptych.
 */
const LONG_SIDE: Record<string, number> = {
  thunder: 0.38, ejiri: 0.38, shower: 0.38, plum: 0.38, fireworks: 0.38, kambara: 0.38, beauties: 0.38,
  takiyasha: 1.08, stvictoire: 0.92, rubensparis: 1.94,
  // Later presets.
  cranes: 1.38, fuchun: 6.37, rezalovers: 0.18, suprem: 0.89, yusuf: 0.3, brides: 0.98, riverbank: 2.21, xiaoxiang: 1.41,
};

/** Size a work hangs at: real size when known, else a typical size for it, else 1 m on the long side. */
export function artSize(key: ArtKey, scale = 1): { w: number; h: number } {
  const a = art[key];
  if (!a.realW && !a.realH && LONG_SIDE[key]) {
    const l = LONG_SIDE[key] * scale;
    return a.aspect >= 1 ? { w: l, h: l / a.aspect } : { w: l * a.aspect, h: l };
  }
  if (a.realW && a.realH) return { w: a.realW * scale, h: a.realH * scale };
  if (a.realW) return { w: a.realW * scale, h: (a.realW / a.aspect) * scale };
  if (a.realH) return { w: a.realH * a.aspect * scale, h: a.realH * scale };
  return a.aspect >= 1 ? { w: scale, h: scale / a.aspect } : { w: scale * a.aspect, h: scale };
}

interface Style { mat?: MaterialId; color?: string }

/** One face of a wall line: the plane is at `at` on the given axis; `side` picks the face. */
export interface WallFace {
  /** 'z': wall runs along x at z = at. 'x': wall runs along z at x = at. */
  line: 'x' | 'z';
  at: number;
  side: 1 | -1;
  /** Floor height below this face. */
  floor: number;
}

export function faceOf(w: WallFace): Face {
  if (w.line === 'z') return w.side > 0 ? 'pz' : 'nz';
  return w.side > 0 ? 'px' : 'nx';
}

export class Builder {
  doc: GalleryDoc;
  /** Lights added automatically above hung works. */
  autoPictureLights = true;

  constructor(name: string, env: EnvId, time: number) {
    this.doc = emptyDoc(name);
    this.doc.environment = env;
    this.doc.time = time;
  }

  piece(kind: PieceKind, x: number, y: number, z: number, rot: Rot = 0, style: Style = {}) {
    const d = PIECES[kind];
    this.doc.pieces.push({ id: newId('p'), kind, x, y, z, rot, mat: style.mat ?? d.defaultMat, color: style.color ?? d.defaultColor });
  }

  /** Fill a rectangle with floor slabs (top at y), skipping holes. `size` picks 2, 3 or 4 m tiles. */
  floor(x0: number, z0: number, x1: number, z1: number, y: number, style: Style = {}, holes: [number, number, number, number][] = [], size: 2 | 3 | 4 = 2) {
    this.slab(size === 4 ? 'floor4' : size === 3 ? 'floor3' : 'floor', size, x0, z0, x1, z1, y, style, holes);
  }

  ceiling(x0: number, z0: number, x1: number, z1: number, y: number, style: Style = {}, holes: [number, number, number, number][] = [], size: 2 | 3 | 4 = 2) {
    this.slab(size === 4 ? 'ceiling4' : size === 3 ? 'ceiling3' : 'ceiling', size, x0, z0, x1, z1, y, style, holes);
  }

  private slab(kind: PieceKind, size: number, x0: number, z0: number, x1: number, z1: number, y: number, style: Style, holes: [number, number, number, number][]) {
    for (let x = x0; x < x1; x += size) {
      for (let z = z0; z < z1; z += size) {
        // A tile is skipped if it overlaps a hole at all.
        const inHole = holes.some(([a, b, c, d]) => x < c && x + size > a && z < d && z + size > b);
        if (!inHole) this.piece(kind, x, y, z, 0, style);
      }
    }
  }

  /**
   * A straight wall from (x0, z0) to (x1, z1) along one axis, `levels` × 2 m
   * tall from y. `openings` maps a segment start (along the run) to the piece
   * used on the lowest level there (door, window, glass, or 'none').
   */
  wall(x0: number, z0: number, x1: number, z1: number, y: number, levels: number, style: Style = {}, openings: Record<number, PieceKind | 'none'> = {}, upper: Record<number, PieceKind | 'none'> = {}, size: 2 | 4 = 2) {
    const alongX = z0 === z1;
    const a = alongX ? Math.min(x0, x1) : Math.min(z0, z1);
    const b = alongX ? Math.max(x0, x1) : Math.max(z0, z1);
    const plain: PieceKind = size === 4 ? 'wall4' : 'wall';
    for (let s = a; s < b; s += size) {
      for (let l = 0; l < levels; l++) {
        const o = l === 0 ? openings[s] : upper[s];
        if (o === 'none') continue;
        const kind: PieceKind = o ?? plain;
        const st = kind === 'glass' || kind === 'railing' ? {} : style;
        if (alongX) this.piece(kind, s, y + l * size, z0, 0, st);
        else this.piece(kind, x0, y + l * size, s, 1, st);
      }
    }
  }

  /** Four walls around a rectangle. `open` lists sides left out entirely. */
  box(x0: number, z0: number, x1: number, z1: number, y: number, levels: number, style: Style = {}, open: ('n' | 's' | 'e' | 'w')[] = [], openings: Partial<Record<'n' | 's' | 'e' | 'w', Record<number, PieceKind | 'none'>>> = {}) {
    if (!open.includes('s')) this.wall(x0, z0, x1, z0, y, levels, style, openings.s);
    if (!open.includes('n')) this.wall(x0, z1, x1, z1, y, levels, style, openings.n);
    if (!open.includes('w')) this.wall(x0, z0, x0, z1, y, levels, style, openings.w);
    if (!open.includes('e')) this.wall(x1, z0, x1, z1, y, levels, style, openings.e);
  }

  railing(x0: number, z0: number, x1: number, z1: number, y: number, skip: number[] = [], style: Style = {}) {
    const alongX = z0 === z1;
    const a = alongX ? Math.min(x0, x1) : Math.min(z0, z1);
    const b = alongX ? Math.max(x0, x1) : Math.max(z0, z1);
    for (let s = a; s < b; s += 2) {
      if (skip.includes(s)) continue;
      if (alongX) this.piece('railing', s, y, z0, 0, style);
      else this.piece('railing', x0, y, s, 1, style);
    }
  }

  /** A column `levels` × 2 m tall on the 1 m cell at (x, z). */
  column(x: number, z: number, y: number, levels: number, style: Style = {}) {
    for (let l = 0; l < levels; l++) this.piece('column', x, y + l * 2, z, 0, style);
  }

  // ---------------------------------------------------------------- art

  /** Hang one work centred at `u` along the face. */
  hang(key: ArtKey, f: WallFace, u: number, frame: FrameStyle = 'black', opts: { scale?: number; cy?: number; light?: boolean } = {}): Painting | null {
    if (!hasArt(key)) {
      console.warn(`[preset] missing artwork ${key}`);
      return null;
    }
    const { w, h } = artSize(key, opts.scale ?? 1);
    const fw = FRAME_WIDTH[frame];
    const cy = opts.cy ?? f.floor + Math.max(1.5, h / 2 + fw + 0.35);
    const plane = f.at + f.side * (f.line === 'z' ? 0.1 : 0.1);
    const pos: Vec3 = f.line === 'z' ? [u, round(cy), plane] : [plane, round(cy), u];
    const p: Painting = { ...artRecord(key), id: newId('a'), pos, face: faceOf(f), w: round(w), h: round(h), frame };
    this.doc.paintings.push(p);
    if (this.autoPictureLights && (opts.light ?? true) && w < 2.2) {
      // Small works need much less light, or they wash out.
      const intensity = round(Math.min(1, Math.max(0.18, w * 0.55)));
      this.fixture('picture', [pos[0], round(cy + h / 2 + fw + 0.06), pos[2]], faceOf(f), { span: round(Math.min(1.6, Math.max(0.3, w * 0.6))), kelvin: 2900, intensity });
    }
    return p;
  }

  /** Hang several works evenly between u0 and u1 on one face. */
  row(keys: ArtKey[], f: WallFace, u0: number, u1: number, frame: FrameStyle = 'black', opts: { scale?: number; light?: boolean; align?: 'centre' | 'line' } = {}) {
    keys = keys.filter(hasArt);
    const fw = FRAME_WIDTH[frame];
    const sizes = keys.map((k) => artSize(k, opts.scale ?? 1));
    const total = sizes.reduce((s, z) => s + z.w + fw * 2, 0);
    const free = u1 - u0 - total;
    if (free < 0.2 * (keys.length + 1)) console.warn(`[preset] row too tight on ${f.line}=${f.at}: ${keys.join(', ')}`);
    const gap = free / (keys.length + 1);
    // Faces whose tangent runs against the axis list works right to left.
    let u = u0 + gap;
    keys.forEach((k, i) => {
      const w = sizes[i].w + fw * 2;
      this.hang(k, f, round(u + w / 2), frame, opts);
      u += w + gap;
    });
  }

  // ---------------------------------------------------------------- lights

  fixture(kind: FixtureKind, pos: Vec3, face: Face, extra: Partial<Fixture> = {}) {
    this.doc.fixtures.push({ id: newId('l'), kind, pos: pos.map(round) as Vec3, face, axis: 0, kelvin: 3000, intensity: 1, ...extra });
  }

  /** Downlights in a grid under a ceiling at height y. */
  downlights(x0: number, z0: number, x1: number, z1: number, y: number, step = 4, extra: Partial<Fixture> = {}) {
    for (let x = x0 + step / 2; x < x1; x += step) for (let z = z0 + step / 2; z < z1; z += step) this.fixture('downlight', [x, y, z], 'ny', extra);
  }

  /** Strip lights along a ceiling edge next to a wall line, washing that wall. */
  wash(f: WallFace, u0: number, u1: number, ceilingY: number, extra: Partial<Fixture> = {}) {
    const inset = 0.15;
    // One 2 m strip every 4 m: each real light covers more wall, so the
    // limited pool of nearby lights reaches further.
    for (let u = u0 + 2; u < u1 - 1; u += 4) {
      const pos: Vec3 = f.line === 'z' ? [u + 1, ceilingY, f.at + f.side * inset] : [f.at + f.side * inset, ceilingY, u + 1];
      this.fixture('strip', pos, 'ny', { axis: f.line === 'z' ? 0 : 1, kelvin: 3500, intensity: 1.35, ...extra });
    }
  }

  spawn(pos: Vec3, yaw: number, pitch = 0) {
    this.doc.spawn = { pos, yaw, pitch };
  }
}

const round = (v: number) => Math.round(v * 1000) / 1000;

export type { Piece };
