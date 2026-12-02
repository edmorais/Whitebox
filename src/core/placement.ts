import { PIECES, boxesOverlap, claimBox, classesConflict, footprint, type Part, type PieceClass } from './catalog';
import {
  FACE_VEC, MAX_X, MAX_Y, MAX_Z, MIN_X, MIN_Y, MIN_Z,
  clamp, faceFromNormal, faceTangents, isVerticalFace, round3,
} from './grid';
import type {
  ArtRecord, Face, Fixture, FixtureKind, FrameStyle, Painting, Piece, PieceKind, Rot, Vec3,
} from './types';

export interface Hit {
  kind: 'part' | 'plane' | 'painting' | 'fixture';
  point: Vec3;
  normal: Vec3;
  dist: number;
  part?: Part;
  pieceId?: string;
  paintingId?: string;
  fixtureId?: string;
}

export interface PieceOpts {
  kind: PieceKind;
  rot: Rot;
  level: number;
  /** Grid snap step: 1 or 2 metres. */
  step: number;
  stack: number;
  mat: Piece['mat'];
  color: string;
}

const add = (a: Vec3, b: Vec3, s = 1): Vec3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function snapTo(v: number, step: number) {
  return Math.round(v / step) * step;
}

/** Base height for a new piece, from what the cursor is pointing at. */
function baseY(kind: PieceKind, hit: Hit, level: number, hitPiece?: Piece): number {
  const def = PIECES[kind];
  if (hit.kind === 'plane') return level;
  const ny = hit.normal[1];
  if (ny > 0.5) return Math.round(hit.point[1]);
  if (ny < -0.5) {
    if (def.cls === 'slab' && hitPiece) return hitPiece.y;
    return Math.round(hit.point[1]) - (def.slab ? 0 : def.h);
  }
  if (hitPiece) return hitPiece.y;
  return Math.floor(hit.point[1]);
}

/** The piece that would be placed with the cursor at `hit`. */
export function pieceFromHit(hit: Hit, o: PieceOpts, hitPiece?: Piece): Piece {
  const def = PIECES[o.kind];
  const p = hit.kind === 'plane' ? hit.point : add(hit.point, hit.normal, 0.02);
  const y = clamp(baseY(o.kind, hit, o.level, hitPiece), MIN_Y, MAX_Y - 1);
  let x: number, z: number;
  let rot = o.rot;
  if (def.placement === 'cell') {
    const [W, D] = footprint(def, rot);
    const sx = W % o.step === 0 ? o.step : 1;
    const sz = D % o.step === 0 ? o.step : 1;
    x = snapTo(p[0] - W / 2, sx);
    z = snapTo(p[2] - D / 2, sz);
  } else {
    rot = (rot % 2) as Rot;
    const L = def.w;
    const along = L % o.step === 0 ? o.step : 1;
    if (rot === 0) {
      x = snapTo(p[0] - L / 2, along);
      z = snapTo(p[2], o.step);
    } else {
      x = snapTo(p[0], o.step);
      z = snapTo(p[2] - L / 2, along);
    }
  }
  return { id: '', kind: o.kind, x, y, z, rot, mat: o.mat, color: o.color };
}

/** Pieces for a drag from `a` to `b` (both single-piece previews). */
export function pieceRun(
  a: Piece, b: Piece, o: PieceOpts, outline = false,
  gA?: [number, number], gB?: [number, number],
): Piece[] {
  const def = PIECES[o.kind];
  const out: Piece[] = [];
  const MAX = 1200;
  if (def.placement === 'cell') {
    const [W, D] = footprint(def, a.rot);
    const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x);
    const z0 = Math.min(a.z, b.z), z1 = Math.max(a.z, b.z);
    for (let x = x0; x <= x1 && out.length < MAX; x += W) {
      for (let z = z0; z <= z1 && out.length < MAX; z += D) {
        out.push({ ...a, x, z });
      }
    }
    return out;
  }
  const L = def.w;
  if (outline && gA && gB) {
    // Walls around the rectangle spanned by the drag (grid points under the cursor).
    const x0 = Math.min(gA[0], gB[0]), x1 = Math.max(gA[0], gB[0]);
    const z0 = Math.min(gA[1], gB[1]), z1 = Math.max(gA[1], gB[1]);
    for (let x = x0; x + L <= x1 + 1e-6; x += L) {
      out.push({ ...a, x, z: z0, rot: 0 });
      if (z1 !== z0) out.push({ ...a, x, z: z1, rot: 0 });
    }
    for (let z = z0; z + L <= z1 + 1e-6; z += L) {
      out.push({ ...a, x: x0, z, rot: 1 });
      if (x1 !== x0) out.push({ ...a, x: x1, z, rot: 1 });
    }
    return out.slice(0, MAX);
  }
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  if (dx === 0 && dz === 0) return [a];
  if (Math.abs(dx) >= Math.abs(dz)) {
    const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x);
    for (let x = x0; x <= x1 && out.length < MAX; x += L) out.push({ ...a, x, z: a.z, rot: 0 });
  } else {
    const z0 = Math.min(a.z, b.z), z1 = Math.max(a.z, b.z);
    for (let z = z0; z <= z1 && out.length < MAX; z += L) out.push({ ...a, x: a.x, z, rot: 1 });
  }
  return out;
}

/** Repeat each piece upward when stacking. */
export function stackPieces(list: Piece[], stack: number): Piece[] {
  if (stack <= 1) return list;
  const out: Piece[] = [];
  for (const p of list) {
    const def = PIECES[p.kind];
    if (!def.stackable) { out.push(p); continue; }
    for (let i = 0; i < stack; i++) out.push({ ...p, y: p.y + i * def.h });
  }
  return out;
}

function inBounds(b: [Vec3, Vec3]) {
  const e = 0.25;
  return (
    b[0][0] >= MIN_X - e && b[1][0] <= MAX_X + e &&
    b[0][2] >= MIN_Z - e && b[1][2] <= MAX_Z + e &&
    b[0][1] >= MIN_Y - 0.25 && b[1][1] <= MAX_Y + e
  );
}

/** Which of the new pieces can be placed (inside the volume, not overlapping). */
export function validatePieces(newPieces: Piece[], existing: Piece[]): boolean[] {
  type Claim = { cls: PieceClass; box: [Vec3, Vec3] };
  const claims: Claim[] = existing.map((p) => ({ cls: PIECES[p.kind].cls, box: claimBox(p) }));
  const accepted: Claim[] = [];
  return newPieces.map((p) => {
    const cls = PIECES[p.kind].cls;
    const box = claimBox(p);
    if (!inBounds(box)) return false;
    for (const c of claims) {
      if (classesConflict(cls, c.cls) && boxesOverlap(box, c.box)) return false;
    }
    for (const c of accepted) {
      if (classesConflict(cls, c.cls) && boxesOverlap(box, c.box)) return false;
    }
    accepted.push({ cls, box });
    return true;
  });
}

// ---------------------------------------------------------------------------
// Paintings

export interface PaintingOpts {
  art: ArtRecord;
  w: number;
  h: number;
  frame: FrameStyle;
  eyeLine: boolean;
  /** Finds the floor height below a point, for the eye-level hanging line. */
  floorBelow: (p: Vec3) => number;
}

export const FRAME_WIDTH: Record<FrameStyle, number> = {
  none: 0, black: 0.025, white: 0.025, gilded: 0.09, oak: 0.05, walnut: 0.05,
};

export const EYE_LINE = 1.5;

export function paintingFromHit(hit: Hit, o: PaintingOpts): Painting | null {
  if (hit.kind !== 'part') return null;
  const face = faceFromNormal({ x: hit.normal[0], y: hit.normal[1], z: hit.normal[2] });
  if (!isVerticalFace(face)) return null;
  const [t1] = faceTangents(face);
  const pt = hit.point;
  const u = dot(pt, t1);
  const uS = snapTo(u, 0.05);
  let pos = add(pt, t1, uS - u);
  if (o.eyeLine) {
    const floor = o.floorBelow(add(pt, FACE_VEC[face], 0.3));
    const fw = FRAME_WIDTH[o.frame];
    const cy = floor + Math.max(EYE_LINE, o.h / 2 + fw + 0.3);
    pos = [pos[0], cy, pos[2]];
  } else {
    pos = [pos[0], snapTo(pos[1], 0.05), pos[2]];
  }
  pos = pos.map(round3) as Vec3;
  return { ...o.art, id: '', pos, face, w: o.w, h: o.h, frame: o.frame };
}

/** Rectangle of a painting (with frame) in its wall's plane. */
function paintingRect(p: Painting) {
  const [t1] = faceTangents(p.face);
  const fw = FRAME_WIDTH[p.frame];
  const u = dot(p.pos, t1);
  const n = FACE_VEC[p.face];
  return {
    plane: dot(p.pos, n),
    u0: u - p.w / 2 - fw, u1: u + p.w / 2 + fw,
    v0: p.pos[1] - p.h / 2 - fw, v1: p.pos[1] + p.h / 2 + fw,
  };
}

export function paintingOverlaps(p: Painting, others: Painting[]): boolean {
  const a = paintingRect(p);
  for (const o of others) {
    if (o.id === p.id || o.face !== p.face) continue;
    const b = paintingRect(o);
    if (Math.abs(a.plane - b.plane) > 0.05) continue;
    if (a.u0 < b.u1 - 0.001 && a.u1 > b.u0 + 0.001 && a.v0 < b.v1 - 0.001 && a.v1 > b.v0 + 0.001) return true;
  }
  return false;
}

/** World AABB of a painting, for picking. */
export function paintingBox(p: Painting): [Vec3, Vec3] {
  const fw = FRAME_WIDTH[p.frame];
  const hw = p.w / 2 + fw;
  const hh = p.h / 2 + fw;
  const d = 0.06;
  const n = FACE_VEC[p.face];
  const [t1] = faceTangents(p.face);
  const c = add(p.pos, n, d / 2);
  const ex: Vec3 = [Math.abs(t1[0]) * hw + Math.abs(n[0]) * d / 2, hh, Math.abs(t1[2]) * hw + Math.abs(n[2]) * d / 2];
  return [[c[0] - ex[0], c[1] - ex[1], c[2] - ex[2]], [c[0] + ex[0], c[1] + ex[1], c[2] + ex[2]]];
}

// ---------------------------------------------------------------------------
// Light fixtures

export interface FixtureOpts {
  kind: FixtureKind;
  kelvin: number;
  intensity: number;
  step: number;
  paintings: Painting[];
}

export const FIXTURE_LABEL: Record<FixtureKind, string> = {
  downlight: 'Downlight',
  panel: 'Ceiling panel',
  pendant: 'Pendant',
  sconce: 'Wall sconce',
  picture: 'Picture light',
  strip: 'Strip light',
};

export const FIXTURE_HINT: Record<FixtureKind, string> = {
  downlight: 'Recessed spot. Aim at a ceiling underside.',
  panel: 'Soft square panel. Aim at a ceiling underside.',
  pendant: 'Hanging lamp. Aim at a ceiling underside.',
  sconce: 'Wall lamp. Aim at a wall.',
  picture: 'Lights one painting. Aim at a painting or a wall.',
  strip: '2 m LED strip. Snaps to the nearest edge of any surface.',
};

export function fixtureFromHit(hit: Hit, o: FixtureOpts): Fixture | null {
  const base = { id: '', kind: o.kind, kelvin: o.kelvin, intensity: o.intensity, axis: 0 as const };
  if (o.kind === 'picture' && hit.kind === 'painting' && hit.paintingId) {
    const p = o.paintings.find((q) => q.id === hit.paintingId);
    if (!p) return null;
    const fw = FRAME_WIDTH[p.frame];
    const pos: Vec3 = [p.pos[0], round3(p.pos[1] + p.h / 2 + fw + 0.06), p.pos[2]];
    return { ...base, pos, face: p.face, span: round3(clamp(p.w * 0.6, 0.3, 1.6)) };
  }
  if (hit.kind !== 'part') return null;
  const face = faceFromNormal({ x: hit.normal[0], y: hit.normal[1], z: hit.normal[2] });
  const pt = hit.point;
  const [t1, t2] = faceTangents(face);
  const u = dot(pt, t1);
  const v = dot(pt, t2);
  const shift = (du: number, dv: number) => add(add(pt, t1, du), t2, dv).map(round3) as Vec3;

  switch (o.kind) {
    case 'downlight':
    case 'pendant':
    case 'panel': {
      if (face !== 'ny') return null;
      const s = o.kind === 'panel' ? 1 : 0.5;
      const off = o.kind === 'panel' ? 0.5 : 0;
      const pos = shift(snapTo(u - off, s) + off - u, snapTo(v - off, s) + off - v);
      return { ...base, pos, face, drop: o.kind === 'pendant' ? 1 : undefined };
    }
    case 'sconce':
    case 'picture': {
      if (!isVerticalFace(face)) return null;
      const pos = shift(snapTo(u, 0.1) - u, snapTo(v, 0.1) - v);
      return { ...base, pos, face, span: o.kind === 'picture' ? 0.6 : undefined };
    }
    case 'strip': {
      const fu = u - Math.round(u);
      const fv = v - Math.round(v);
      const inset = 0.05;
      const center = (c: number) => (o.step === 2 ? Math.floor(c / 2) * 2 + 1 : Math.round(c));
      if (Math.abs(fu) <= Math.abs(fv)) {
        // Edge where u is whole: strip runs along t2.
        const uE = Math.round(u) + (fu >= 0 ? inset : -inset);
        return { ...base, pos: shift(uE - u, center(v) - v), face, axis: 1 };
      }
      const vE = Math.round(v) + (fv >= 0 ? inset : -inset);
      return { ...base, pos: shift(center(u) - u, vE - v), face, axis: 0 };
    }
  }
}

/** World AABB of a fixture, for picking. */
export function fixtureBox(f: Fixture): [Vec3, Vec3] {
  const n = FACE_VEC[f.face];
  const [t1, t2] = faceTangents(f.face);
  let hu = 0.12, hv = 0.12, d0 = 0, d1 = 0.08;
  switch (f.kind) {
    case 'panel': hu = hv = 0.3; d1 = 0.04; break;
    case 'pendant': hu = hv = 0.22; d0 = (f.drop ?? 1) - 0.1; d1 = (f.drop ?? 1) + 0.3; break;
    case 'sconce': hu = 0.08; hv = 0.15; d1 = 0.14; break;
    case 'picture': hu = (f.span ?? 0.6) / 2; hv = 0.05; d1 = 0.3; break;
    case 'strip':
      if (f.axis === 0) { hu = 1; hv = 0.02; } else { hu = 0.02; hv = 1; }
      d1 = 0.03;
      break;
  }
  const corners: Vec3[] = [];
  for (const su of [-hu, hu]) for (const sv of [-hv, hv]) for (const sd of [d0, d1]) {
    corners.push(add(add(add(f.pos, t1, su), t2, sv), n, sd));
  }
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const c of corners) for (let i = 0; i < 3; i++) {
    min[i] = Math.min(min[i], c[i]);
    max[i] = Math.max(max[i], c[i]);
  }
  return [min, max];
}

export function inVolume(p: Vec3): boolean {
  return p[0] >= MIN_X - 0.5 && p[0] <= MAX_X + 0.5 && p[2] >= MIN_Z - 0.5 && p[2] <= MAX_Z + 0.5 && p[1] >= 0 && p[1] <= MAX_Y + 0.5;
}

export type { Face };
