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
export type Category = 'structure' | 'openings' | 'levels' | 'furniture' | 'plants';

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
  /** Toolbar icon (defaults to the kind) and a size badge. */
  icon?: string;
  badge?: string;
}

export const PIECES: Record<PieceKind, PieceDef> = {
  floor: { kind: 'floor', label: 'Floor', hint: '2 × 2 m slab, top at the grid level', category: 'structure', placement: 'cell', cls: 'slab', w: 2, d: 2, h: SLAB_T, slab: 'floor', defaultMat: 'oak', defaultColor: '#ffffff', badge: '2×2' },
  floor3: { kind: 'floor3', label: 'Floor', hint: '3 × 3 m slab, top at the grid level', category: 'structure', placement: 'cell', cls: 'slab', w: 3, d: 3, h: SLAB_T, slab: 'floor', defaultMat: 'oak', defaultColor: '#ffffff', icon: 'floor', badge: '3×3' },
  floor4: { kind: 'floor4', label: 'Floor', hint: '4 × 4 m slab, top at the grid level', category: 'structure', placement: 'cell', cls: 'slab', w: 4, d: 4, h: SLAB_T, slab: 'floor', defaultMat: 'oak', defaultColor: '#ffffff', icon: 'floor', badge: '4×4' },
  floorSmall: { kind: 'floorSmall', label: 'Floor', hint: '1 × 1 m slab for detail', category: 'structure', placement: 'cell', cls: 'slab', w: 1, d: 1, h: SLAB_T, slab: 'floor', defaultMat: 'oak', defaultColor: '#ffffff', badge: '1×1' },
  ceiling: { kind: 'ceiling', label: 'Ceiling', hint: '2 × 2 m slab, underside at the grid level', category: 'structure', placement: 'cell', cls: 'slab', w: 2, d: 2, h: SLAB_T, slab: 'ceiling', defaultMat: 'plaster', defaultColor: '#ffffff', badge: '2×2' },
  ceiling3: { kind: 'ceiling3', label: 'Ceiling', hint: '3 × 3 m slab, underside at the grid level', category: 'structure', placement: 'cell', cls: 'slab', w: 3, d: 3, h: SLAB_T, slab: 'ceiling', defaultMat: 'plaster', defaultColor: '#ffffff', icon: 'ceiling', badge: '3×3' },
  ceiling4: { kind: 'ceiling4', label: 'Ceiling', hint: '4 × 4 m slab, underside at the grid level', category: 'structure', placement: 'cell', cls: 'slab', w: 4, d: 4, h: SLAB_T, slab: 'ceiling', defaultMat: 'plaster', defaultColor: '#ffffff', icon: 'ceiling', badge: '4×4' },
  wall: { kind: 'wall', label: 'Wall', hint: '2 m wide, 2 m tall', category: 'structure', placement: 'edge', cls: 'edge', w: 2, d: WALL_T, h: 2, wallLike: true, defaultMat: 'plaster', defaultColor: '#f4f1ea', stackable: true, badge: '2×2' },
  wall3: { kind: 'wall3', label: 'Wall', hint: '3 m wide, 3 m tall, to go with 3 m doorways and windows', category: 'structure', placement: 'edge', cls: 'edge', w: 3, d: WALL_T, h: 3, wallLike: true, defaultMat: 'plaster', defaultColor: '#f4f1ea', stackable: true, icon: 'wall', badge: '3×3' },
  wall4: { kind: 'wall4', label: 'Wall', hint: '4 m wide, 4 m tall, to go with 4 m doorways and windows', category: 'structure', placement: 'edge', cls: 'edge', w: 4, d: WALL_T, h: 4, wallLike: true, defaultMat: 'plaster', defaultColor: '#f4f1ea', stackable: true, icon: 'wall', badge: '4×4' },
  wallHalf: { kind: 'wallHalf', label: 'Half wall', hint: '2 m wide, 1 m tall', category: 'structure', placement: 'edge', cls: 'edge', w: 2, d: WALL_T, h: 1, wallLike: true, defaultMat: 'plaster', defaultColor: '#f4f1ea', stackable: true },
  wallNarrow: { kind: 'wallNarrow', label: 'Narrow wall', hint: '1 m wide, 2 m tall', category: 'structure', placement: 'edge', cls: 'edge', w: 1, d: WALL_T, h: 2, wallLike: true, defaultMat: 'plaster', defaultColor: '#f4f1ea', stackable: true },
  door: { kind: 'door', label: 'Doorway', hint: '2 × 2 m wall with a 1.1 m opening', category: 'openings', placement: 'edge', cls: 'edge', w: 2, d: WALL_T, h: 2, wallLike: true, defaultMat: 'plaster', defaultColor: '#f4f1ea', badge: '2×2' },
  door3: { kind: 'door3', label: 'Doorway', hint: '3 × 3 m wall with a 1.8 × 2.5 m double opening', category: 'openings', placement: 'edge', cls: 'edge', w: 3, d: WALL_T, h: 3, wallLike: true, defaultMat: 'plaster', defaultColor: '#f4f1ea', icon: 'door', badge: '3×3' },
  door4: { kind: 'door4', label: 'Doorway', hint: '4 × 4 m wall with a 2.4 × 3.2 m grand opening', category: 'openings', placement: 'edge', cls: 'edge', w: 4, d: WALL_T, h: 4, wallLike: true, defaultMat: 'plaster', defaultColor: '#f4f1ea', icon: 'door', badge: '4×4' },
  window: { kind: 'window', label: 'Window', hint: '2 × 2 m wall with a glazed window', category: 'openings', placement: 'edge', cls: 'edge', w: 2, d: WALL_T, h: 2, wallLike: true, defaultMat: 'plaster', defaultColor: '#f4f1ea', stackable: true, badge: '2×2' },
  window3: { kind: 'window3', label: 'Window', hint: '3 × 3 m wall with a two-pane window and transom', category: 'openings', placement: 'edge', cls: 'edge', w: 3, d: WALL_T, h: 3, wallLike: true, defaultMat: 'plaster', defaultColor: '#f4f1ea', icon: 'window', badge: '3×3' },
  window4: { kind: 'window4', label: 'Window', hint: '4 × 4 m wall with a tall three-pane window', category: 'openings', placement: 'edge', cls: 'edge', w: 4, d: WALL_T, h: 4, wallLike: true, defaultMat: 'plaster', defaultColor: '#f4f1ea', icon: 'window', badge: '4×4' },
  glass: { kind: 'glass', label: 'Glass wall', hint: '2 × 2 m framed glass panel', category: 'openings', placement: 'edge', cls: 'edge', w: 2, d: THIN_T, h: 2, defaultMat: 'metal', defaultColor: '#2a2a2a', stackable: true },
  railing: { kind: 'railing', label: 'Railing', hint: '2 m glass balustrade, 1 m tall', category: 'levels', placement: 'edge', cls: 'edge', w: 2, d: THIN_T, h: 1, defaultMat: 'metal', defaultColor: '#bfbfbf' },
  stairs: { kind: 'stairs', label: 'Stairs', hint: '2 × 4 m, rises 2 m', category: 'levels', placement: 'cell', cls: 'object', w: 2, d: 4, h: 2, defaultMat: 'concrete', defaultColor: '#ffffff', badge: '↑2 m' },
  stairs3: { kind: 'stairs3', label: 'Stairs', hint: '3 × 6 m, rises a 3 m storey', category: 'levels', placement: 'cell', cls: 'object', w: 3, d: 6, h: 3, defaultMat: 'concrete', defaultColor: '#ffffff', icon: 'stairs', badge: '↑3 m' },
  stairs4: { kind: 'stairs4', label: 'Stairs', hint: '4 × 8 m grand stair, rises a 4 m storey', category: 'levels', placement: 'cell', cls: 'object', w: 4, d: 8, h: 4, defaultMat: 'concrete', defaultColor: '#ffffff', icon: 'stairs', badge: '↑4 m' },
  ramp: { kind: 'ramp', label: 'Ramp', hint: '2 × 4 m, rises 2 m', category: 'levels', placement: 'cell', cls: 'object', w: 2, d: 4, h: 2, defaultMat: 'concrete', defaultColor: '#ffffff', badge: '↑2 m' },
  ramp3: { kind: 'ramp3', label: 'Ramp', hint: '3 × 6 m, rises a 3 m storey', category: 'levels', placement: 'cell', cls: 'object', w: 3, d: 6, h: 3, defaultMat: 'concrete', defaultColor: '#ffffff', icon: 'ramp', badge: '↑3 m' },
  ramp4: { kind: 'ramp4', label: 'Ramp', hint: '4 × 8 m, rises a 4 m storey', category: 'levels', placement: 'cell', cls: 'object', w: 4, d: 8, h: 4, defaultMat: 'concrete', defaultColor: '#ffffff', icon: 'ramp', badge: '↑4 m' },
  plinth: { kind: 'plinth', label: 'Plinth', hint: '1 × 1 m display stand', category: 'furniture', placement: 'cell', cls: 'object', w: 1, d: 1, h: 1, defaultMat: 'plaster', defaultColor: '#ffffff' },
  bench: { kind: 'bench', label: 'Bench', hint: '2 m gallery bench', category: 'furniture', placement: 'cell', cls: 'object', w: 2, d: 1, h: 0.45, defaultMat: 'oak', defaultColor: '#ffffff' },
  column: { kind: 'column', label: 'Column', hint: '2 m round column', category: 'furniture', placement: 'cell', cls: 'object', w: 1, d: 1, h: 2, defaultMat: 'marble', defaultColor: '#ffffff', stackable: true },
  sofa: { kind: 'sofa', label: 'Sofa', hint: '2 m upholstered gallery sofa; its colour is the upholstery', category: 'furniture', placement: 'cell', cls: 'object', w: 2, d: 1, h: 0.8, defaultMat: 'walnut', defaultColor: '#6e2f2a' },
  vitrine: { kind: 'vitrine', label: 'Vitrine', hint: '2 × 1 m glass display case on a cabinet', category: 'furniture', placement: 'cell', cls: 'object', w: 2, d: 1, h: 1.45, defaultMat: 'walnut', defaultColor: '#ffffff' },
  desk: { kind: 'desk', label: 'Desk', hint: '2 × 1 m reception desk', category: 'furniture', placement: 'cell', cls: 'object', w: 2, d: 1, h: 1.1, defaultMat: 'oak', defaultColor: '#ffffff' },
  plant: { kind: 'plant', label: 'Potted plant', hint: '1 × 1 m pot with a leafy plant; its colour is the foliage', category: 'plants', placement: 'cell', cls: 'object', w: 1, d: 1, h: 1.5, defaultMat: 'terrazzo', defaultColor: '#5d8a45' },
  hedge: { kind: 'hedge', label: 'Hedge', hint: '2 × 1 m planter with a clipped hedge, 1 m tall', category: 'plants', placement: 'cell', cls: 'object', w: 2, d: 1, h: 1, defaultMat: 'concrete', defaultColor: '#4f7a3c' },
  tree: { kind: 'tree', label: 'Tree', hint: '2 × 2 m broadleaf tree, 5 m tall; you can walk under its crown', category: 'plants', placement: 'cell', cls: 'object', w: 2, d: 2, h: 5, defaultMat: 'concrete', defaultColor: '#5f8f45' },
  pine: { kind: 'pine', label: 'Pine', hint: '2 × 2 m conifer, 6 m tall', category: 'plants', placement: 'cell', cls: 'object', w: 2, d: 2, h: 6, defaultMat: 'concrete', defaultColor: '#3e6b3f' },
};

export const PIECE_ORDER: PieceKind[] = [
  'floorSmall', 'floor', 'floor3', 'floor4', 'ceiling', 'ceiling3', 'ceiling4', 'wall', 'wall3', 'wall4', 'wallHalf', 'wallNarrow',
  'door', 'door3', 'door4', 'window', 'window3', 'window4', 'glass',
  'stairs', 'stairs3', 'stairs4', 'ramp', 'ramp3', 'ramp4', 'railing',
  'plinth', 'bench', 'column', 'sofa', 'vitrine', 'desk', 'plant', 'hedge', 'tree', 'pine',
];

// ---------------------------------------------------------------------------
// Parts: every piece breaks down into axis-aligned boxes (plus a few wedges and
// cylinders). Parts are used for rendering (instancing), ray picking and
// collision, so the three always agree.

/** 'ball' (a soft, lumpy sphere for foliage) and 'cone' collide as their boxes, like 'cyl'. */
export type Shape = 'box' | 'wedge' | 'cyl' | 'ball' | 'cone';
/** Besides the paintable materials: glass, metal trim, upholstery, foliage and bark (tinted by the part colour). */
export type PartMat = MaterialId | 'glass' | 'trim' | 'fabric' | 'leaf' | 'bark';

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
    case 'floor3':
    case 'floor4':
    case 'floorSmall':
      add(cellBox(p, def, 0, def.w, -SLAB_T, 0, 0, def.d), p.mat, p.color);
      break;
    case 'ceiling':
    case 'ceiling3':
    case 'ceiling4':
      add(cellBox(p, def, 0, def.w, 0, SLAB_T, 0, def.d), p.mat, p.color);
      break;
    case 'wall':
    case 'wall3':
    case 'wall4':
    case 'wallHalf':
    case 'wallNarrow':
      add(edgeBox(p, s0, s1, -sink, def.h, WALL_T), p.mat, p.color);
      break;
    case 'door':
    case 'door3':
    case 'door4': {
      // Opening width and height by size; the 2 m doorway is open to the top.
      const H = def.h;
      const ow = L >= 4 ? 2.4 : L >= 3 ? 1.8 : 1.1;
      const oh = H >= 4 ? 3.2 : H >= 3 ? 2.5 : H;
      const a = (L - ow) / 2, b = a + ow;
      add(edgeBox(p, s0, a, -sink, H, WALL_T), p.mat, p.color);
      add(edgeBox(p, b, s1, -sink, H, WALL_T), p.mat, p.color);
      if (oh < H) add(edgeBox(p, a, b, oh, H, WALL_T), p.mat, p.color);
      // Jamb and head liners.
      add(edgeBox(p, a, a + 0.04, 0, oh, WALL_T + 0.02), 'trim', TRIM);
      add(edgeBox(p, b - 0.04, b, 0, oh, WALL_T + 0.02), 'trim', TRIM);
      if (oh < H) add(edgeBox(p, a + 0.04, b - 0.04, oh - 0.04, oh, WALL_T + 0.02), 'trim', TRIM);
      break;
    }
    case 'window':
    case 'window3':
    case 'window4': {
      const H = def.h;
      const a = 0.3, b = L - 0.3;
      const sill = H >= 4 ? 0.6 : 0.8, head = H - 0.2;
      add(edgeBox(p, s0, a, -sink, H, WALL_T), p.mat, p.color);
      add(edgeBox(p, b, s1, -sink, H, WALL_T), p.mat, p.color);
      add(edgeBox(p, a, b, -sink, sill, WALL_T), p.mat, p.color);
      add(edgeBox(p, a, b, head, H, WALL_T), p.mat, p.color);
      const f = 0.05, ft = 0.09;
      add(edgeBox(p, a, a + f, sill, head, ft), 'trim', TRIM);
      add(edgeBox(p, b - f, b, sill, head, ft), 'trim', TRIM);
      add(edgeBox(p, a + f, b - f, sill, sill + f, ft), 'trim', TRIM);
      add(edgeBox(p, a + f, b - f, head - f, head, ft), 'trim', TRIM);
      // Wider windows get mullions; taller ones a transom.
      const panes = L >= 4 ? 3 : L >= 3 ? 2 : 1;
      const inner0 = a + f, inner1 = b - f;
      for (let i = 1; i < panes; i++) {
        const m = inner0 + ((inner1 - inner0) * i) / panes;
        add(edgeBox(p, m - 0.03, m + 0.03, sill + f, head - f, ft - 0.02), 'trim', TRIM);
      }
      if (H >= 3) {
        const t = sill + (head - sill) * 0.74;
        add(edgeBox(p, inner0, inner1, t - 0.03, t + 0.03, ft - 0.02), 'trim', TRIM);
      }
      add(edgeBox(p, inner0, inner1, sill + f, head - f, 0.02), 'glass', '#cfe3e8');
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
    case 'stairs':
    case 'stairs3':
    case 'stairs4': {
      // Every step rises 25 cm, whatever the size.
      const steps = Math.round(def.h / 0.25);
      const run = def.d / steps;
      const rise = def.h / steps;
      for (let i = 0; i < steps; i++) {
        add(cellBox(p, def, 0, def.w, -sink, (i + 1) * rise, i * run, (i + 1) * run), p.mat, p.color);
      }
      break;
    }
    case 'ramp':
    case 'ramp3':
    case 'ramp4':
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
    case 'sofa': {
      // A wooden frame (the piece's material) carrying upholstery in the piece's colour.
      add(cellBox(p, def, 0.04, 1.96, 0.08, 0.2, 0.06, 0.94), p.mat, '#ffffff');
      for (const lx of [0.08, 1.86]) for (const lz of [0.1, 0.84]) add(cellBox(p, def, lx, lx + 0.06, -sink, 0.08, lz, lz + 0.06), p.mat, '#ffffff');
      add(cellBox(p, def, 0.16, 1.84, 0.2, 0.44, 0.08, 0.9), 'fabric', p.color);
      add(cellBox(p, def, 0.16, 1.84, 0.2, 0.8, 0.72, 0.94), 'fabric', p.color);
      add(cellBox(p, def, 0.02, 0.18, 0.2, 0.62, 0.06, 0.94), 'fabric', p.color);
      add(cellBox(p, def, 1.82, 1.98, 0.2, 0.62, 0.06, 0.94), 'fabric', p.color);
      break;
    }
    case 'vitrine':
      add(cellBox(p, def, 0.05, 1.95, -sink, 0.85, 0.05, 0.95), p.mat, p.color);
      add(cellBox(p, def, 0.08, 1.92, 0.85, 0.87, 0.08, 0.92), 'trim', '#c9a75d');
      add(cellBox(p, def, 0.1, 1.9, 0.87, 1.45, 0.1, 0.9), 'glass', '#ffffff');
      break;
    case 'desk':
      add(cellBox(p, def, 0.05, 1.95, -sink, 1.02, 0.08, 0.92), p.mat, p.color);
      add(cellBox(p, def, 0.0, 2.0, 1.02, 1.1, 0.0, 0.7), 'trim', '#e8e4dc');
      add(cellBox(p, def, 0.1, 1.9, 0.72, 0.76, 0.5, 0.92), 'trim', '#e8e4dc');
      break;
    case 'plant': {
      // Pot in the piece's material; foliage in the piece's colour.
      add(cellBox(p, def, 0.25, 0.75, -sink, 0.45, 0.25, 0.75), p.mat, '#ffffff', 'cyl');
      add(cellBox(p, def, 0.46, 0.54, 0.45, 0.85, 0.46, 0.54), 'bark', '#6b5038', 'cyl');
      add(cellBox(p, def, 0.12, 0.88, 0.62, 1.38, 0.12, 0.88), 'leaf', p.color, 'ball', false);
      add(cellBox(p, def, 0.05, 0.55, 0.55, 1.05, 0.3, 0.8), 'leaf', p.color, 'ball', false);
      add(cellBox(p, def, 0.42, 0.92, 0.95, 1.5, 0.22, 0.72), 'leaf', p.color, 'ball', false);
      break;
    }
    case 'hedge':
      add(cellBox(p, def, 0.02, 1.98, -sink, 0.35, 0.05, 0.95), p.mat, '#ffffff');
      add(cellBox(p, def, 0.08, 1.92, 0.35, 1.0, 0.1, 0.9), 'leaf', p.color, 'box', false);
      break;
    case 'tree': {
      // Only the trunk is solid: visitors can walk under the crown.
      add(cellBox(p, def, 0.85, 1.15, -sink, 2.9, 0.85, 1.15), 'bark', '#6b5038', 'cyl');
      add(cellBox(p, def, -0.35, 2.35, 2.2, 4.9, -0.35, 2.35), 'leaf', p.color, 'ball', false);
      add(cellBox(p, def, -0.55, 1.15, 2.0, 3.6, 0.35, 2.05), 'leaf', p.color, 'ball', false);
      add(cellBox(p, def, 0.95, 2.45, 2.5, 4.1, -0.25, 1.35), 'leaf', p.color, 'ball', false);
      break;
    }
    case 'pine':
      add(cellBox(p, def, 0.88, 1.12, -sink, 1.4, 0.88, 1.12), 'bark', '#5a4232', 'cyl');
      add(cellBox(p, def, -0.1, 2.1, 0.8, 4.0, -0.1, 2.1), 'leaf', p.color, 'cone', false);
      add(cellBox(p, def, 0.25, 1.75, 2.7, 6.0, 0.25, 1.75), 'leaf', p.color, 'cone', false);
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
