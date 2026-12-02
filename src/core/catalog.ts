import type { MaterialId, Piece, PieceKind, Rot, Vec3 } from './types';
import { SLAB_T, THIN_T, WALL_T } from './grid';

/**
 * How a piece snaps to the grid.
 * - cell: occupies a footprint of grid squares. Anchor = min corner (x, z) of the
 *   footprint in world space; y = base height. Rotation turns the footprint.
 * - edge: a thin panel standing on a grid line. Anchor = start of the line;
 *   rot 0 runs along +X, rot 1 runs along +Z.
 */
export type Placement = 'cell' | 'edge';
export type PieceClass = 'slab' | 'edge' | 'object';
export type Category = 'structure' | 'openings' | 'levels' | 'furniture';

export interface PieceDef {
  kind: PieceKind;
  label: string;
  hint: string;
  category: Category;
  placement: Placement;
  cls: PieceClass;
  /** cell: local footprint width (X) and depth (Z). edge: length (w) and thickness (d). */
  w: number;
  d: number;
  /** Height. */
  h: number;
  /** Walls that join with corner posts. */
  wallLike?: boolean;
  /** Slabs: whether the anchor y is the top (floor) or the bottom (ceiling). */
  slab?: 'floor' | 'ceiling';
  defaultMat: MaterialId;
  defaultColor: string;
  /** Can the player stack it several high in one click? */
  stackable?: boolean;
}

export const PIECES: Record<PieceKind, PieceDef> = {
  floor: { kind: 'floor', label: 'Floor', hint: '2 × 2 m slab, top at the grid level', category: 'structure', placement: 'cell', cls: 'slab', w: 2, d: 2, h: SLAB_T, slab: 'floor', defaultMat: 'oak', defaultColor: '#ffffff' },
  floorSmall: { kind: 'floorSmall', label: 'Floor 1 m', hint: '1 × 1 m slab for detail', category: 'structure', placement: 'cell', cls: 'slab', w: 1, d: 1, h: SLAB_T, slab: 'floor', defaultMat: 'oak', defaultColor: '#ffffff' },
  ceiling: { kind: 'ceiling', label: 'Ceiling', hint: '2 × 2 m slab, underside at the grid level', category: 'structure', placement: 'cell', cls: 'slab', w: 2, d: 2, h: SLAB_T, slab: 'ceiling', defaultMat: 'plaster', defaultColor: '#ffffff' },
  wall: { kind: 'wall', label: 'Wall', hint: '2 m wide, 2 m tall', category: 'structure', placement: 'edge', cls: 'edge', w: 2, d: WALL_T, h: 2, wallLike: true, defaultMat: 'plaster', defaultColor: '#f4f1ea', stackable: true },
  wallHalf: { kind: 'wallHalf', label: 'Half wall', hint: '2 m wide, 1 m tall', category: 'structure', placement: 'edge', cls: 'edge', w: 2, d: WALL_T, h: 1, wallLike: true, defaultMat: 'plaster', defaultColor: '#f4f1ea', stackable: true },
  wallNarrow: { kind: 'wallNarrow', label: 'Narrow wall', hint: '1 m wide, 2 m tall', category: 'structure', placement: 'edge', cls: 'edge', w: 1, d: WALL_T, h: 2, wallLike: true, defaultMat: 'plaster', defaultColor: '#f4f1ea', stackable: true },
  door: { kind: 'door', label: 'Doorway', hint: '2 × 2 m wall with a 1.1 m opening', category: 'openings', placement: 'edge', cls: 'edge', w: 2, d: WALL_T, h: 2, wallLike: true, defaultMat: 'plaster', defaultColor: '#f4f1ea' },
  window: { kind: 'window', label: 'Window', hint: '2 × 2 m wall with a glazed window', category: 'openings', placement: 'edge', cls: 'edge', w: 2, d: WALL_T, h: 2, wallLike: true, defaultMat: 'plaster', defaultColor: '#f4f1ea', stackable: true },
  glass: { kind: 'glass', label: 'Glass wall', hint: '2 × 2 m framed glass panel', category: 'openings', placement: 'edge', cls: 'edge', w: 2, d: THIN_T, h: 2, defaultMat: 'metal', defaultColor: '#2a2a2a', stackable: true },
  railing: { kind: 'railing', label: 'Railing', hint: '2 m glass balustrade, 1 m tall', category: 'levels', placement: 'edge', cls: 'edge', w: 2, d: THIN_T, h: 1, defaultMat: 'metal', defaultColor: '#bfbfbf' },
  stairs: { kind: 'stairs', label: 'Stairs', hint: '2 × 4 m, rises 2 m', category: 'levels', placement: 'cell', cls: 'object', w: 2, d: 4, h: 2, defaultMat: 'concrete', defaultColor: '#ffffff' },
  ramp: { kind: 'ramp', label: 'Ramp', hint: '2 × 4 m, rises 2 m', category: 'levels', placement: 'cell', cls: 'object', w: 2, d: 4, h: 2, defaultMat: 'concrete', defaultColor: '#ffffff' },
  plinth: { kind: 'plinth', label: 'Plinth', hint: '1 × 1 m display stand', category: 'furniture', placement: 'cell', cls: 'object', w: 1, d: 1, h: 1, defaultMat: 'plaster', defaultColor: '#ffffff' },
  bench: { kind: 'bench', label: 'Bench', hint: '2 m gallery bench', category: 'furniture', placement: 'cell', cls: 'object', w: 2, d: 1, h: 0.45, defaultMat: 'oak', defaultColor: '#ffffff' },
  column: { kind: 'column', label: 'Column', hint: '2 m round column', category: 'furniture', placement: 'cell', cls: 'object', w: 1, d: 1, h: 2, defaultMat: 'marble', defaultColor: '#ffffff', stackable: true },
};

export const PIECE_ORDER: PieceKind[] = [
  'floor', 'floorSmall', 'ceiling', 'wall', 'wallHalf', 'wallNarrow',
  'door', 'window', 'glass',
  'stairs', 'ramp', 'railing',
  'plinth', 'bench', 'column',
];

// ---------------------------------------------------------------------------
// Parts: every piece breaks down into axis-aligned boxes (plus a few wedges and
// cylinders). Parts are used for rendering (instancing), ray picking and
// collision, so the three always agree.

export type Shape = 'box' | 'wedge' | 'cyl';
export type PartMat = MaterialId | 'glass' | 'trim';

export interface Part {
  shape: Shape;
  min: Vec3;
  max: Vec3;
  mat: PartMat;
  color: string;
  /** Owning piece (posts belong to the first wall that made them). */
  pieceId: string;
  /** Wedges: direction the slope rises toward (same convention as piece rot). */
  dir: Rot;
  /** Blocks the walking player. */
  solid: boolean;
}

export interface EdgeTrim {
  start: number;
  end: number;
}

/** Size of a cell piece's footprint in world space after rotation. */
export function footprint(def: PieceDef, rot: Rot): [number, number] {
  return rot % 2 === 0 ? [def.w, def.d] : [def.d, def.w];
}

/** Map a local point of a cell piece (origin = local footprint corner) to world x, z. */
function cellToWorld(p: Piece, def: PieceDef, lx: number, lz: number): [number, number] {
  const [W, D] = footprint(def, p.rot);
  const dx = lx - def.w / 2;
  const dz = lz - def.d / 2;
  let rx: number, rz: number;
  switch (p.rot) {
    case 0: rx = dx; rz = dz; break;
    case 1: rx = dz; rz = -dx; break;
    case 2: rx = -dx; rz = -dz; break;
    default: rx = -dz; rz = dx; break;
  }
  return [p.x + W / 2 + rx, p.z + D / 2 + rz];
}

function cellBox(p: Piece, def: PieceDef, lx0: number, lx1: number, y0: number, y1: number, lz0: number, lz1: number): [Vec3, Vec3] {
  const [ax, az] = cellToWorld(p, def, lx0, lz0);
  const [bx, bz] = cellToWorld(p, def, lx1, lz1);
  return [
    [Math.min(ax, bx), p.y + y0, Math.min(az, bz)],
    [Math.max(ax, bx), p.y + y1, Math.max(az, bz)],
  ];
}

/** Box along an edge piece: s0..s1 along the line, y0..y1 up, thickness t centred on the line. */
function edgeBox(p: Piece, s0: number, s1: number, y0: number, y1: number, t: number): [Vec3, Vec3] {
  if (p.rot % 2 === 0) {
    return [[p.x + s0, p.y + y0, p.z - t / 2], [p.x + s1, p.y + y1, p.z + t / 2]];
  }
  return [[p.x - t / 2, p.y + y0, p.z + s0], [p.x + t / 2, p.y + y1, p.z + s1]];
}

/** Both ends of an edge piece's line. */
export function edgeEnds(p: Piece): [[number, number], [number, number]] {
  const L = PIECES[p.kind].w;
  return p.rot % 2 === 0
    ? [[p.x, p.z], [p.x + L, p.z]]
    : [[p.x, p.z], [p.x, p.z + L]];
}

const SINK = 0.05;

/** Break one piece into parts. `trim` shortens wall-like pieces where a corner post sits. */
export function partsFor(p: Piece, trim: EdgeTrim = { start: 0, end: 0 }): Part[] {
  const def = PIECES[p.kind];
  const out: Part[] = [];
  const sink = p.y === 0 ? SINK : 0;
  const add = (b: [Vec3, Vec3], mat: PartMat, color: string, shape: Shape = 'box', solid = true, dir: Rot = 0) =>
    out.push({ shape, min: b[0], max: b[1], mat, color, pieceId: p.id, dir, solid });
  const L = def.w;
  const s0 = trim.start;
  const s1 = L - trim.end;
  const TRIM = '#3a3734';

  switch (p.kind) {
    case 'floor':
    case 'floorSmall':
      add(cellBox(p, def, 0, def.w, -SLAB_T, 0, 0, def.d), p.mat, p.color);
      break;
    case 'ceiling':
      add(cellBox(p, def, 0, def.w, 0, SLAB_T, 0, def.d), p.mat, p.color);
      break;
    case 'wall':
    case 'wallHalf':
    case 'wallNarrow':
      add(edgeBox(p, s0, s1, -sink, def.h, WALL_T), p.mat, p.color);
      break;
    case 'door': {
      const a = 0.45, b = 1.55;
      add(edgeBox(p, s0, a, -sink, 2, WALL_T), p.mat, p.color);
      add(edgeBox(p, b, s1, -sink, 2, WALL_T), p.mat, p.color);
      // jamb liners
      add(edgeBox(p, a, a + 0.04, 0, 2, WALL_T + 0.02), 'trim', TRIM);
      add(edgeBox(p, b - 0.04, b, 0, 2, WALL_T + 0.02), 'trim', TRIM);
      break;
    }
    case 'window': {
      const a = 0.3, b = 1.7, sill = 0.8, head = 1.8;
      add(edgeBox(p, s0, a, -sink, 2, WALL_T), p.mat, p.color);
      add(edgeBox(p, b, s1, -sink, 2, WALL_T), p.mat, p.color);
      add(edgeBox(p, a, b, -sink, sill, WALL_T), p.mat, p.color);
      add(edgeBox(p, a, b, head, 2, WALL_T), p.mat, p.color);
      const f = 0.05, ft = 0.09;
      add(edgeBox(p, a, a + f, sill, head, ft), 'trim', TRIM);
      add(edgeBox(p, b - f, b, sill, head, ft), 'trim', TRIM);
      add(edgeBox(p, a + f, b - f, sill, sill + f, ft), 'trim', TRIM);
      add(edgeBox(p, a + f, b - f, head - f, head, ft), 'trim', TRIM);
      add(edgeBox(p, a + f, b - f, sill + f, head - f, 0.02), 'glass', '#cfe3e8');
      break;
    }
    case 'glass': {
      const f = 0.045;
      add(edgeBox(p, 0, L, -sink, f, THIN_T), p.mat, p.color);
      add(edgeBox(p, 0, L, def.h - f, def.h, THIN_T), p.mat, p.color);
      add(edgeBox(p, 0, f, f, def.h - f, THIN_T), p.mat, p.color);
      add(edgeBox(p, L - f, L, f, def.h - f, THIN_T), p.mat, p.color);
      add(edgeBox(p, f, L - f, f, def.h - f, 0.02), 'glass', '#cfe3e8');
      break;
    }
    case 'railing': {
      add(edgeBox(p, 0, L, -sink, 0.06, 0.08), p.mat, p.color);
      add(edgeBox(p, 0, L, 0.06, 0.94, 0.02), 'glass', '#cfe3e8');
      add(edgeBox(p, 0, L, 0.94, 1.0, THIN_T), p.mat, p.color);
      break;
    }
    case 'stairs': {
      const steps = 8;
      const run = def.d / steps;
      const rise = def.h / steps;
      for (let i = 0; i < steps; i++) {
        add(cellBox(p, def, 0, def.w, -sink, (i + 1) * rise, i * run, (i + 1) * run), p.mat, p.color);
      }
      break;
    }
    case 'ramp':
      add(cellBox(p, def, 0, def.w, 0, def.h, 0, def.d), p.mat, p.color, 'wedge', true, p.rot);
      break;
    case 'plinth':
      add(cellBox(p, def, 0.1, 0.9, -sink, def.h, 0.1, 0.9), p.mat, p.color);
      break;
    case 'bench': {
      add(cellBox(p, def, 0.1, 1.9, 0.38, 0.45, 0.3, 0.7), p.mat, p.color);
      add(cellBox(p, def, 0.22, 0.28, -sink, 0.38, 0.33, 0.67), 'metal', '#2a2a2a');
      add(cellBox(p, def, 1.72, 1.78, -sink, 0.38, 0.33, 0.67), 'metal', '#2a2a2a');
      break;
    }
    case 'column':
      add(cellBox(p, def, 0.2, 0.8, -sink, def.h, 0.2, 0.8), p.mat, p.color, 'cyl');
      break;
  }
  return out;
}

/**
 * The volume a piece claims, used to stop pieces overlapping.
 * Edge pieces leave room at their ends so walls can meet at corners.
 */
export function claimBox(p: Piece): [Vec3, Vec3] {
  const def = PIECES[p.kind];
  const e = 0.01;
  if (def.placement === 'edge') {
    const inset = WALL_T / 2 + e;
    const [a, b] = edgeBox(p, inset, def.w - inset, e, def.h - e, def.d);
    return [a, b];
  }
  let y0 = 0;
  let y1 = def.h;
  if (def.slab === 'floor') { y0 = -SLAB_T; y1 = 0; }
  const [a, b] = cellBox(p, def, 0, def.w, y0, y1, 0, def.d);
  return [
    [a[0] + e, a[1] + e, a[2] + e],
    [b[0] - e, b[1] - e, b[2] - e],
  ];
}

/** Whether two classes of piece may not overlap. */
export function classesConflict(a: PieceClass, b: PieceClass): boolean {
  if (a === b) return true;
  return (a === 'object' && b === 'slab') || (a === 'slab' && b === 'object');
}

export function boxesOverlap(a: [Vec3, Vec3], b: [Vec3, Vec3]): boolean {
  return (
    a[0][0] < b[1][0] && a[1][0] > b[0][0] &&
    a[0][1] < b[1][1] && a[1][1] > b[0][1] &&
    a[0][2] < b[1][2] && a[1][2] > b[0][2]
  );
}
