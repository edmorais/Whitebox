import type { Part } from '../core/catalog';
import { HALF } from '../core/grid';
import { fixtureBox, paintingBox, type Hit } from '../core/placement';
import { rayBox } from '../core/structure';
import type { ItemRef, Vec3 } from '../core/types';
import { useGallery } from '../state/gallery';
import { useStructure } from '../state/structure';
import { PLOT_Y } from './env/terrain';

export interface SceneHits {
  part: Hit | null;
  painting: Hit | null;
  fixture: Hit | null;
  plane: Hit | null;
}

/** Everything a ray from the camera touches, nearest of each kind. */
export function raycastScene(o: Vec3, d: Vec3, level: number, maxDist = 400): SceneHits {
  const { index } = useStructure.getState();
  const { paintings, fixtures } = useGallery.getState().doc;
  const ph = index.raycast(o, d, maxDist);
  const part: Hit | null = ph
    ? { kind: 'part', point: ph.point, normal: ph.normal, dist: ph.dist, part: ph.part, pieceId: ph.part.pieceId }
    : null;

  let painting: Hit | null = null;
  for (const p of paintings) {
    const [mn, mx] = paintingBox(p);
    const h = rayBox(o, d, mn, mx);
    if (h && h.dist < maxDist && (!painting || h.dist < painting.dist)) {
      painting = { kind: 'painting', dist: h.dist, normal: h.normal, point: at(o, d, h.dist), paintingId: p.id };
    }
  }
  let fixture: Hit | null = null;
  for (const f of fixtures) {
    const [mn, mx] = fixtureBox(f);
    const h = rayBox(o, d, mn, mx);
    if (h && h.dist < maxDist && (!fixture || h.dist < fixture.dist)) {
      fixture = { kind: 'fixture', dist: h.dist, normal: h.normal, point: at(o, d, h.dist), fixtureId: f.id };
    }
  }
  let plane: Hit | null = null;
  if (Math.abs(d[1]) > 1e-6) {
    const t = (level - o[1]) / d[1];
    if (t > 0 && t < maxDist) {
      const p = at(o, d, t);
      if (Math.abs(p[0]) <= HALF + 1 && Math.abs(p[2]) <= HALF + 1) {
        plane = { kind: 'plane', dist: t, point: p, normal: [0, d[1] < 0 ? 1 : -1, 0] };
      }
    }
  }
  return { part, painting, fixture, plane };
}

const at = (o: Vec3, d: Vec3, t: number): Vec3 => [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];

export function nearest(...hits: (Hit | null)[]): Hit | null {
  let best: Hit | null = null;
  for (const h of hits) if (h && (!best || h.dist < best.dist)) best = h;
  return best;
}

export function refOf(h: Hit | null): ItemRef | null {
  if (!h) return null;
  if (h.kind === 'painting' && h.paintingId) return { type: 'painting', id: h.paintingId };
  if (h.kind === 'fixture' && h.fixtureId) return { type: 'fixture', id: h.fixtureId };
  if (h.kind === 'part' && h.pieceId) return { type: 'piece', id: h.pieceId };
  return null;
}

/** Height of the floor below a point (for hanging paintings at eye level). */
export function floorBelow(p: Vec3): number {
  const { index } = useStructure.getState();
  const h = index.raycast([p[0], p[1], p[2]], [0, -1, 0], 60);
  return h && h.normal[1] > 0.5 ? h.point[1] : Math.max(PLOT_Y, 0);
}

/** Bounding box of an item, for highlights. */
export function itemBounds(ref: ItemRef): [Vec3, Vec3] | null {
  const doc = useGallery.getState().doc;
  if (ref.type === 'painting') {
    const p = doc.paintings.find((x) => x.id === ref.id);
    return p ? paintingBox(p) : null;
  }
  if (ref.type === 'fixture') {
    const f = doc.fixtures.find((x) => x.id === ref.id);
    return f ? fixtureBox(f) : null;
  }
  return partsBounds(useStructure.getState().parts.filter((p) => p.pieceId === ref.id));
}

export function partsBounds(parts: Part[]): [Vec3, Vec3] | null {
  if (!parts.length) return null;
  const mn: Vec3 = [Infinity, Infinity, Infinity];
  const mx: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const p of parts) for (let i = 0; i < 3; i++) {
    mn[i] = Math.min(mn[i], p.min[i]);
    mx[i] = Math.max(mx[i], p.max[i]);
  }
  return [mn, mx];
}

/** Paintings and fixtures mounted on the surfaces of the given pieces. */
export function attachedTo(pieceIds: Set<string>): ItemRef[] {
  const parts = useStructure.getState().parts.filter((p) => pieceIds.has(p.pieceId));
  if (!parts.length) return [];
  const doc = useGallery.getState().doc;
  const e = 0.03;
  const on = (q: Vec3) =>
    parts.some((p) =>
      q[0] >= p.min[0] - e && q[0] <= p.max[0] + e && q[1] >= p.min[1] - e && q[1] <= p.max[1] + e && q[2] >= p.min[2] - e && q[2] <= p.max[2] + e);
  const out: ItemRef[] = [];
  for (const p of doc.paintings) if (on(p.pos)) out.push({ type: 'painting', id: p.id });
  for (const f of doc.fixtures) if (on(f.pos)) out.push({ type: 'fixture', id: f.id });
  return out;
}
