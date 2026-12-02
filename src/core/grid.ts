import type { Face, Vec3 } from './types';

/** The build volume is 120 × 120 × 120 m, one grid square per metre. */
export const GRID_SIZE = 120;
export const HALF = GRID_SIZE / 2;
export const MIN_X = -HALF;
export const MAX_X = HALF;
export const MIN_Z = -HALF;
export const MAX_Z = HALF;
export const MIN_Y = 0;
export const MAX_Y = GRID_SIZE;

/** Wall thickness. */
export const WALL_T = 0.2;
/** Floor and ceiling slab thickness. */
export const SLAB_T = 0.2;
/** Thin panels (glass, railings). */
export const THIN_T = 0.06;

export const FACE_VEC: Record<Face, Vec3> = {
  px: [1, 0, 0],
  nx: [-1, 0, 0],
  py: [0, 1, 0],
  ny: [0, -1, 0],
  pz: [0, 0, 1],
  nz: [0, 0, -1],
};

export function faceFromNormal(n: { x: number; y: number; z: number }): Face {
  const ax = Math.abs(n.x);
  const ay = Math.abs(n.y);
  const az = Math.abs(n.z);
  if (ay >= ax && ay >= az) return n.y >= 0 ? 'py' : 'ny';
  if (ax >= az) return n.x >= 0 ? 'px' : 'nx';
  return n.z >= 0 ? 'pz' : 'nz';
}

export const isVerticalFace = (f: Face) => f !== 'py' && f !== 'ny';

/**
 * Two tangents for a face, so that (t1, t2, normal) spans space.
 * For vertical faces t1 is horizontal and t2 is up.
 */
export function faceTangents(f: Face): [Vec3, Vec3] {
  switch (f) {
    case 'px':
      return [[0, 0, -1], [0, 1, 0]];
    case 'nx':
      return [[0, 0, 1], [0, 1, 0]];
    case 'pz':
      return [[1, 0, 0], [0, 1, 0]];
    case 'nz':
      return [[-1, 0, 0], [0, 1, 0]];
    case 'py':
      return [[1, 0, 0], [0, 0, -1]];
    case 'ny':
      return [[1, 0, 0], [0, 0, 1]];
  }
}

/** Y rotation (radians) that turns local +Z to face f, for vertical faces. */
export function faceYaw(f: Face): number {
  switch (f) {
    case 'pz':
      return 0;
    case 'px':
      return Math.PI / 2;
    case 'nz':
      return Math.PI;
    case 'nx':
      return -Math.PI / 2;
    default:
      return 0;
  }
}

export const snap = (v: number, step: number) => Math.round(v / step) * step;
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const round3 = (v: number) => Math.round(v * 1000) / 1000;

let idCounter = 0;
export function newId(prefix = ''): string {
  idCounter = (idCounter + 1) % 1e6;
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7) + idCounter.toString(36);
}
