import { PIECES, edgeEnds, partsFor, type Part } from './catalog';
import { WALL_T } from './grid';
import type { Piece, Vec3 } from './types';

/**
 * Turn the list of pieces into render/collision parts.
 * Where wall-like pieces meet end to end (corners, T-junctions, straight runs)
 * the walls are shortened by half a thickness and a single corner post fills the
 * joint, so there are no gaps and no overlapping faces that would flicker.
 */
export function buildParts(pieces: Piece[]): Part[] {
  type End = { piece: Piece; idx: 0 | 1; y0: number; y1: number };
  const ends = new Map<string, End[]>();
  const walls: Piece[] = [];
  for (const p of pieces) {
    const def = PIECES[p.kind];
    if (!def.wallLike) continue;
    walls.push(p);
    const e = edgeEnds(p);
    for (const idx of [0, 1] as const) {
      const key = e[idx][0] + ',' + e[idx][1];
      let list = ends.get(key);
      if (!list) ends.set(key, (list = []));
      list.push({ piece: p, idx, y0: p.y, y1: p.y + def.h });
    }
  }

  const trims = new Map<string, { start: number; end: number }>();
  const posts: Part[] = [];
  const half = WALL_T / 2;

  for (const [key, list] of ends) {
    if (list.length < 2) continue;
    // Which ends at this vertex overlap in height with another end?
    const joined: End[] = [];
    for (const a of list) {
      if (list.some((b) => b !== a && b.piece !== a.piece && a.y0 < b.y1 && b.y0 < a.y1)) joined.push(a);
    }
    if (!joined.length) continue;
    for (const j of joined) {
      const t = trims.get(j.piece.id) ?? { start: 0, end: 0 };
      if (j.idx === 0) t.start = half;
      else t.end = half;
      trims.set(j.piece.id, t);
    }
    // Merge the height intervals of the joined ends into posts.
    joined.sort((a, b) => a.y0 - b.y0);
    const [x, z] = key.split(',').map(Number);
    let cur: { y0: number; y1: number; owner: Piece; tall: number } | null = null;
    const flush = () => {
      if (!cur) return;
      const sink = cur.y0 === 0 ? 0.05 : 0;
      posts.push({
        shape: 'box',
        min: [x - half, cur.y0 - sink, z - half],
        max: [x + half, cur.y1, z + half],
        mat: cur.owner.mat,
        color: cur.owner.color,
        pieceId: cur.owner.id,
        dir: 0,
        solid: true,
      });
    };
    for (const j of joined) {
      const h = j.y1 - j.y0;
      // Overlapping ends share one post. Ends that only touch (stacked walls)
      // share it only if they look the same, so a two-tone facade keeps its bands.
      const sameLook = cur && cur.owner.mat === j.piece.mat && cur.owner.color === j.piece.color;
      if (cur && (j.y0 < cur.y1 || (j.y0 === cur.y1 && sameLook))) {
        cur.y1 = Math.max(cur.y1, j.y1);
        if (h > cur.tall) { cur.owner = j.piece; cur.tall = h; }
      } else {
        flush();
        cur = { y0: j.y0, y1: j.y1, owner: j.piece, tall: h };
      }
    }
    flush();
  }

  const parts: Part[] = [];
  for (const p of pieces) {
    const t = trims.get(p.id);
    for (const part of partsFor(p, t)) parts.push(part);
  }
  for (const post of posts) parts.push(post);
  return parts;
}

// ---------------------------------------------------------------------------
// Spatial hash over parts, for picking and walking collision.

const CELL = 4;

export class PartIndex {
  parts: Part[];
  private cells = new Map<number, number[]>();

  constructor(parts: Part[]) {
    this.parts = parts;
    parts.forEach((p, i) => {
      const [x0, z0, x1, z1] = this.range(p.min, p.max);
      for (let cx = x0; cx <= x1; cx++) {
        for (let cz = z0; cz <= z1; cz++) {
          const k = this.key(cx, cz);
          let list = this.cells.get(k);
          if (!list) this.cells.set(k, (list = []));
          list.push(i);
        }
      }
    });
  }

  private key(cx: number, cz: number) {
    return (cx + 512) * 1024 + (cz + 512);
  }

  private range(min: Vec3, max: Vec3): [number, number, number, number] {
    return [
      Math.floor(min[0] / CELL),
      Math.floor(min[2] / CELL),
      Math.floor(max[0] / CELL),
      Math.floor(max[2] / CELL),
    ];
  }

  /** Parts whose xz cells touch the given box. */
  query(min: Vec3, max: Vec3, out: Part[] = []): Part[] {
    const [x0, z0, x1, z1] = this.range(min, max);
    const seen = new Set<number>();
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const list = this.cells.get(this.key(cx, cz));
        if (!list) continue;
        for (const i of list) {
          if (seen.has(i)) continue;
          seen.add(i);
          out.push(this.parts[i]);
        }
      }
    }
    return out;
  }

  /**
   * Walk the grid cells along a ray (2D DDA in xz) and test parts in each.
   * Returns the nearest hit within maxDist.
   */
  raycast(origin: Vec3, dir: Vec3, maxDist: number): RayHit | null {
    let best: RayHit | null = null;
    const tested = new Set<Part>();
    let cx = Math.floor(origin[0] / CELL);
    let cz = Math.floor(origin[2] / CELL);
    const stepX = dir[0] > 0 ? 1 : -1;
    const stepZ = dir[2] > 0 ? 1 : -1;
    const tDeltaX = dir[0] !== 0 ? Math.abs(CELL / dir[0]) : Infinity;
    const tDeltaZ = dir[2] !== 0 ? Math.abs(CELL / dir[2]) : Infinity;
    const nextX = (cx + (stepX > 0 ? 1 : 0)) * CELL;
    const nextZ = (cz + (stepZ > 0 ? 1 : 0)) * CELL;
    let tMaxX = dir[0] !== 0 ? (nextX - origin[0]) / dir[0] : Infinity;
    let tMaxZ = dir[2] !== 0 ? (nextZ - origin[2]) / dir[2] : Infinity;
    let t = 0;
    for (let guard = 0; guard < 400 && t <= maxDist; guard++) {
      const list = this.cells.get(this.key(cx, cz));
      if (list) {
        for (const i of list) {
          const part = this.parts[i];
          if (tested.has(part)) continue;
          tested.add(part);
          const h = rayPart(origin, dir, part);
          if (h && h.dist <= maxDist && (!best || h.dist < best.dist)) best = h;
        }
      }
      // A hit inside the cells walked so far cannot be beaten by later cells.
      const tNext = Math.min(tMaxX, tMaxZ);
      if (best && best.dist <= tNext) break;
      t = tNext;
      if (tMaxX < tMaxZ) { cx += stepX; tMaxX += tDeltaX; }
      else { cz += stepZ; tMaxZ += tDeltaZ; }
    }
    return best;
  }
}

export interface RayHit {
  dist: number;
  point: Vec3;
  normal: Vec3;
  part: Part;
}

/** Ray against an axis-aligned box. Returns entry distance and normal. */
export function rayBox(o: Vec3, d: Vec3, min: Vec3, max: Vec3): { dist: number; normal: Vec3 } | null {
  let tmin = -Infinity;
  let tmax = Infinity;
  let axis = -1;
  let sign = 0;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) {
      if (o[i] < min[i] || o[i] > max[i]) return null;
      continue;
    }
    let t1 = (min[i] - o[i]) / d[i];
    let t2 = (max[i] - o[i]) / d[i];
    let s = -1;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
    if (t1 > tmin) { tmin = t1; axis = i; sign = s; }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  if (tmax < 0 || axis < 0 || tmin < 0) return null;
  const normal: Vec3 = [0, 0, 0];
  normal[axis] = sign;
  return { dist: tmin, normal };
}

function rayPart(o: Vec3, d: Vec3, part: Part): RayHit | null {
  if (part.shape !== 'wedge') {
    const h = rayBox(o, d, part.min, part.max);
    if (!h) return null;
    return { dist: h.dist, normal: h.normal, part, point: [o[0] + d[0] * h.dist, o[1] + d[1] * h.dist, o[2] + d[2] * h.dist] };
  }
  // Wedge: test the bounding box first, then the slope plane.
  const h = rayBox(o, d, part.min, part.max);
  if (!h) return null;
  const { a, n } = wedgePlane(part);
  // The slope's plane passes through point a with (upward) normal n.
  const denom = n[0] * d[0] + n[1] * d[1] + n[2] * d[2];
  const p0: Vec3 = [o[0] + d[0] * h.dist, o[1] + d[1] * h.dist, o[2] + d[2] * h.dist];
  const above = (p: Vec3) => (p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1] + (p[2] - a[2]) * n[2];
  if (above(p0) <= 1e-6) {
    // Entered the box at a face that is under the slope: a real hit.
    return { dist: h.dist, normal: h.normal, part, point: p0 };
  }
  if (Math.abs(denom) < 1e-9) return null;
  const t = ((a[0] - o[0]) * n[0] + (a[1] - o[1]) * n[1] + (a[2] - o[2]) * n[2]) / denom;
  if (t < h.dist || t < 0) return null;
  const p: Vec3 = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
  const eps = 1e-4;
  for (let i = 0; i < 3; i++) if (p[i] < part.min[i] - eps || p[i] > part.max[i] + eps) return null;
  return { dist: t, normal: n, part, point: p };
}

/** Rising direction of a wedge in world xz. */
export function wedgeRise(dir: number): [number, number] {
  switch (dir) {
    case 0: return [0, 1];
    case 1: return [1, 0];
    case 2: return [0, -1];
    default: return [-1, 0];
  }
}

function wedgePlane(part: Part): { a: Vec3; n: Vec3 } {
  const [rx, rz] = wedgeRise(part.dir);
  const h = part.max[1] - part.min[1];
  const run = rx !== 0 ? part.max[0] - part.min[0] : part.max[2] - part.min[2];
  // low edge point
  const a: Vec3 = [
    rx > 0 ? part.min[0] : rx < 0 ? part.max[0] : part.min[0],
    part.min[1],
    rz > 0 ? part.min[2] : rz < 0 ? part.max[2] : part.min[2],
  ];
  const len = Math.hypot(h, run);
  const n: Vec3 = [(-rx * h) / len, run / len, (-rz * h) / len];
  return { a, n };
}

/** Height of a wedge's slope at world x, z (clamped to the wedge). */
export function wedgeHeightAt(part: Part, x: number, z: number): number {
  const [rx, rz] = wedgeRise(part.dir);
  const h = part.max[1] - part.min[1];
  let f: number;
  if (rx > 0) f = (x - part.min[0]) / (part.max[0] - part.min[0]);
  else if (rx < 0) f = (part.max[0] - x) / (part.max[0] - part.min[0]);
  else if (rz > 0) f = (z - part.min[2]) / (part.max[2] - part.min[2]);
  else f = (part.max[2] - z) / (part.max[2] - part.min[2]);
  f = Math.max(0, Math.min(1, f));
  return part.min[1] + f * h;
}
